# -*- coding: utf-8 -*-
"""对 public/audio 下音频逐段（≤38s 重编码切片，避免拼接缝）跑 faster-whisper-small 本地 ASR，
按既定口径 |ASR净字数 - 文稿净字数| / 文稿净字数 <= 3% 判定 verified，并附讲稿文本体检。
用法：.venv/Scripts/python.exe scripts/audio_audit.py [a01 a02 ...]"""
import json
import subprocess
import sys
import tempfile
import time
import wave
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audio_metrics import evaluate_asr, script_profile

ROOT = Path(__file__).resolve().parents[1]
SNAP_ROOT = Path.home() / '.cache/huggingface/hub/models--Systran--faster-whisper-small/snapshots'
MODEL_NAME = 'faster-whisper-small (int8 cpu)'


def find_snapshot():
    if not SNAP_ROOT.is_dir():
        raise FileNotFoundError(f'未找到本地模型缓存目录 {SNAP_ROOT}（要求离线 local_files_only）')
    snaps = sorted(p for p in SNAP_ROOT.iterdir() if (p / 'model.bin').is_file() or (p / 'model.safetensors').is_file() or any(p.glob('*.bin')) or list(p.iterdir()))
    snaps = [p for p in SNAP_ROOT.iterdir() if p.is_dir()]
    if not snaps:
        raise FileNotFoundError('模型 snapshots 目录为空')
    return str(snaps[0])


def media_duration(p):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(p)], capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


def transcribe_file(model, mp3_path, chunk_sec=38, log_prefix=''):
    dur = media_duration(mp3_path)
    texts = []
    n_chunks = max(1, int((dur + chunk_sec - 1) // chunk_sec))
    with tempfile.TemporaryDirectory(prefix='wg-asr-') as td:
        td = Path(td)
        for i in range(n_chunks):
            start = i * chunk_sec
            length = min(chunk_sec, max(1.0, dur - start))
            wav = td / f'c{i:03d}.wav'
            subprocess.run([
                'ffmpeg', '-y', '-v', 'error', '-ss', f'{start:.2f}', '-t', f'{length:.2f}',
                '-i', str(mp3_path), '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', str(wav),
            ], check=True)
            with wave.open(str(wav), 'rb') as wf:
                pcm = wf.readframes(wf.getnframes())
            samples = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
            segs, _info = model.transcribe(
                samples, language='zh', beam_size=1, vad_filter=False,
                condition_on_previous_text=False,
            )
            t = ''.join(s.text for s in segs)
            texts.append(t)
            print(f'{log_prefix} chunk {i + 1}/{n_chunks} ({start:.0f}s) -> {len(t)} chars', flush=True)
    return ''.join(texts), dur


def refresh_saved_metrics():
    out_path = ROOT / 'data/audio_asr.json'
    existing = json.loads(out_path.read_text(encoding='utf-8'))
    manifest = json.loads((ROOT / 'data/audio.json').read_text(encoding='utf-8'))
    scripts = {it['id']: it.get('script', '') for it in manifest.get('items', [])}
    for aid, rec in existing.items():
        if aid not in scripts or 'asrText' not in rec:
            continue
        prof = script_profile(scripts[aid])
        fresh = evaluate_asr(scripts[aid], rec['asrText'], rec['duration'], model_name=rec.get('model', MODEL_NAME), extra={
            'scriptNormChars': prof['normChars'],
            'fillersFound': prof['fillersFound'],
            'standaloneOptionTokens': prof['standaloneOptionTokens'],
            'optionMention': prof['optionMention'],
            'durationMin': round(rec['duration'] / 60.0, 2),
            'asrText': rec['asrText'],
        })
        existing[aid] = fresh
    out_path.write_text(json.dumps(existing, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    print('refreshed saved ASR metrics (no model run):', len(existing), flush=True)


def main():
    if '--refresh-only' in sys.argv:
        refresh_saved_metrics()
        return
    from faster_whisper import WhisperModel
    targets = sys.argv[1:]
    manifest = json.loads((ROOT / 'data/audio.json').read_text(encoding='utf-8'))
    items = manifest.get('items', [])
    if targets:
        items = [it for it in items if it['id'] in targets]

    out_path = ROOT / 'data/audio_asr.json'
    existing = json.loads(out_path.read_text(encoding='utf-8')) if out_path.is_file() else {}

    print('Loading local Whisper snapshot (offline)...', flush=True)
    t0 = time.time()
    model = WhisperModel(find_snapshot(), device='cpu', compute_type='int8', local_files_only=True)
    print(f'Model loaded in {time.time() - t0:.1f}s', flush=True)

    for it in items:
        aid = it['id']
        mp3 = ROOT / 'public' / it.get('file', f'audio/{aid}.mp3')
        if not mp3.is_file():
            print(f'SKIP {aid}: missing {mp3}', flush=True)
            continue
        ts = time.time()
        asr_text, dur = transcribe_file(model, mp3, log_prefix=aid)
        prof = script_profile(it.get('script', ''))
        res = evaluate_asr(it.get('script', ''), asr_text, dur, model_name=MODEL_NAME, extra={
            'scriptNormChars': prof['normChars'],
            'fillersFound': prof['fillersFound'],
            'standaloneOptionTokens': prof['standaloneOptionTokens'],
            'optionMention': prof['optionMention'],
            'durationMin': round(dur / 60.0, 2),
            'asrText': asr_text,
        })
        existing[aid] = res
        out_path.write_text(json.dumps(existing, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
        print(f"DONE {aid}: charDiff={res['charDiffPct']}% verified={res['verified']} dur={dur:.1f}s rate={res['syllableRateEst']}/min ({time.time() - ts:.1f}s elapsed)", flush=True)


if __name__ == '__main__':
    main()
