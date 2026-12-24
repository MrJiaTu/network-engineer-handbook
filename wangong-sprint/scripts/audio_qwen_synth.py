# -*- coding: utf-8 -*-
"""Qwen3-TTS 本地 GPU 分段合成 worker：在独立 uv 虚拟环境（含 qwen-tts/torch）中执行，按批并行生成并逐段裁头尾静音。离线运行。"""
import argparse
import json
import os
from pathlib import Path
import sys
import time

os.environ.setdefault('HF_HUB_OFFLINE', '1')
os.environ.setdefault('TRANSFORMERS_OFFLINE', '1')

import numpy as np  # noqa: E402

_SCRIPTS = str(Path(__file__).resolve().parent)
if _SCRIPTS not in sys.path:
    sys.path.insert(0, _SCRIPTS)

from audio_metrics import syllable_count  # noqa: E402


def trim_silence(wav, sr, thresh=0.002, pad_ms=60):
    w = np.asarray(wav, dtype=np.float32).reshape(-1)
    idx = np.where(np.abs(w) > thresh)[0]
    if not len(idx):
        return w.copy()
    pad = int(sr * pad_ms / 1000)
    lo = max(0, int(idx[0]) - pad)
    hi = min(len(w), int(idx[-1]) + pad + 1)
    return w[lo:hi]


def fade_edges(wav, sr, ms=5):
    f = np.array(wav, dtype=np.float32, copy=True)
    n = min(int(sr * ms / 1000), len(f) // 2)
    if n > 1:
        f[:n] *= np.linspace(0.0, 1.0, n)
        f[-n:] *= np.linspace(1.0, 0.0, n)
    return f


def group_items_by_instruct(items, default_instruct):
    groups = {}
    order = []
    for it in items:
        ins = it.get('instruct') or default_instruct
        if ins not in groups:
            groups[ins] = []
            order.append(ins)
        groups[ins].append(it)
    return [(ins, groups[ins]) for ins in order]


def run_job(job_path):
    import soundfile as sf
    import torch
    from qwen_tts import Qwen3TTSModel

    job_p = Path(job_path)
    job = json.loads(job_p.read_text(encoding='utf-8'))
    t0 = time.time()
    model = Qwen3TTSModel.from_pretrained(
        job['model_dir'],
        device_map='cuda:0',
        dtype=torch.bfloat16,
        attn_implementation='sdpa',
        local_files_only=True,
    )
    load_sec = round(time.time() - t0, 2)
    torch.manual_seed(int(job.get('seed_base', 20261223)))
    model.generate_custom_voice(
        text='网工考点。', speaker=job['speaker'], language=job.get('language', 'Chinese'),
        instruct='语速适中，吐字清晰。', temperature=0.7, non_streaming_mode=True, max_new_tokens=64,
    )
    torch.cuda.synchronize()

    items = job['items']
    batch_size = int(job.get('batch_size', 4))
    results = []
    t_gen = time.time()
    for eff_instruct, group_items in group_items_by_instruct(items, job['instruct']):
        for start in range(0, len(group_items), batch_size):
            chunk = group_items[start:start + batch_size]
            first = chunk[0]
            torch.manual_seed(int(job.get('seed_base', 20261223)) + int(first['seg_index']) * 131 + int(first.get('attempt', 0)) * 10007)
            tb = time.time()
            wavs, sr = model.generate_custom_voice(
                text=[it['text'] for it in chunk],
                speaker=job['speaker'],
                language=job.get('language', 'Chinese'),
                instruct=eff_instruct,
                temperature=float(job.get('temperature', 0.7)),
                non_streaming_mode=True,
                max_new_tokens=int(job.get('max_new_tokens', 1600)),
            )
            torch.cuda.synchronize()
            wall = round(time.time() - tb, 2)
            for it, w in zip(chunk, wavs):
                raw_d = len(w) / sr
                tw = fade_edges(trim_silence(w, sr), sr)
                dur = len(tw) / sr
                out_wav = Path(it['out_wav'])
                out_wav.parent.mkdir(parents=True, exist_ok=True)
                sf.write(str(out_wav), tw, sr, subtype='PCM_16')
                syl = syllable_count(it['text'])
                rate = round(syl / (dur / 60.0), 1) if dur > 0 else 0.0
                rate_ok = 115.0 <= rate <= 315.0 and not (syl >= 10 and dur < 1.0)
                rec = {
                    'seg_index': int(it['seg_index']),
                    'attempt': int(it.get('attempt', 0)),
                    'out_wav': str(out_wav),
                    'raw_dur_sec': round(raw_d, 3),
                    'trim_dur_sec': round(dur, 3),
                    'syllables': syl,
                    'syl_rate': rate,
                    'rate_ok': rate_ok,
                    'batch_wall_sec': wall,
                    'peak_vram_gb': round(torch.cuda.max_memory_allocated() / 1024**3, 2),
                }
                results.append(rec)
                print('SEG_OK ' + json.dumps(rec, ensure_ascii=False), flush=True)

    out = {
        'load_sec': load_sec,
        'gen_wall_sec': round(time.time() - t_gen, 2),
        'peak_vram_gb': round(torch.cuda.max_memory_allocated() / 1024**3, 2),
        'results': results,
    }
    Path(job['out_json']).write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    print('JOB_DONE ' + json.dumps({'count': len(results), 'gen_wall_sec': out['gen_wall_sec'], 'peak_vram_gb': out['peak_vram_gb']}), flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--job', required=True)
    args = ap.parse_args()
    run_job(args.job)


if __name__ == '__main__':
    main()
