# -*- coding: utf-8 -*-
"""新口径样集 b01：7 分钟 4 个考点块、触发词→答案、零选项自测、零禁词废话。
导入本模块只读 SPEC / assemble_script，不会触发网络或模型加载。
主函数执行：edge-tts 分块合成 → wav 无缝拼接+块间停顿 → 语速实测标定到 200–230 音节/分
→ 成片 mp3 ≤38s 切片 ASR 回读（字数偏差≤3% 硬门槛）→ 写 data/audio_extra.json 与 audio_asr.json。"""
import asyncio
import json
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))

from audio_metrics import syllable_count, audit_new_script_structure, evaluate_asr

VOICE = 'zh-CN-YunxiNeural'
SAMPLE_RATE = 24000

SPEC = json.loads((Path(__file__).with_suffix('.json')).read_text(encoding='utf-8'))


BLOCK_ORD = ('第一块', '第二块', '第三块', '第四块')


def assemble_parts(spec):
    parts = [spec['intro'].strip()]
    for i, b in enumerate(spec['blocks']):
        tr = ''.join(t.rstrip('。') + '。' for t in b['triggers'])
        body = b['body'].strip()
        sec = f"{BLOCK_ORD[i]}，{b['name']}。" + body + b['analogy'].rstrip('。') + '。' + b['counter'].rstrip('。') + '。' + b['parallel'].rstrip('。') + '。' + tr
        parts.append(sec)
    return parts


def assemble_script(spec):
    return '\n'.join(assemble_parts(spec))


def media_duration(p):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(p)], capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


async def _tts_one(text, mp3_path, rate_pct):
    import edge_tts
    rate_str = f'{rate_pct:+d}%'
    for attempt in range(3):
        try:
            await edge_tts.Communicate(text, VOICE, rate=rate_str, volume='+0%').save(str(mp3_path))
            if mp3_path.stat().st_size > 5000:
                return
        except Exception as e:
            print(f'TTS retry {attempt + 1}: {e}', flush=True)
            await asyncio.sleep(2.0)
    raise RuntimeError(f'TTS 合成失败: {mp3_path}')


async def synthesize_parts(parts, work_dir, rate_pct):
    work_dir = Path(work_dir)
    mp3s = []
    for i, t in enumerate(parts):
        mp3 = work_dir / f'part{i}.mp3'
        await _tts_one(t, mp3, rate_pct)
        mp3s.append(mp3)
        await asyncio.sleep(0.3)
    return mp3s


def concat_to_mp3(mp3s, out_mp3, work_dir, pause_sec=0.35):
    work_dir = Path(work_dir)
    arrays = []
    for i, m in enumerate(mp3s):
        wav_p = work_dir / f'part{i}.wav'
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(m), '-ar', str(SAMPLE_RATE), '-ac', '1', '-c:a', 'pcm_s16le', str(wav_p)], check=True)
        with wave.open(str(wav_p), 'rb') as wf:
            data = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16)
        arrays.append(data)
        if i < len(mp3s) - 1:
            arrays.append(np.zeros(int(SAMPLE_RATE * pause_sec), dtype=np.int16))
    full = np.concatenate(arrays)
    full_wav = work_dir / 'full.wav'
    with wave.open(str(full_wav), 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(full.tobytes())
    out_mp3 = Path(out_mp3)
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(full_wav), '-c:a', 'libmp3lame', '-b:a', '64k', str(out_mp3)], check=True)
    return media_duration(out_mp3)


def rate_for_target(current_rate_pct, current_dur, target_dur):
    # 语速线性近似：duration ∝ 1 / (1 + rate_pct/100)
    factor = current_dur / target_dur
    new_r = ((1 + current_rate_pct / 100.0) * factor - 1.0) * 100.0
    return int(round(max(-25, min(25, new_r))))


async def run_generation():
    from faster_whisper import WhisperModel
    from audio_audit import find_snapshot, transcribe_file

    audit = audit_new_script_structure(SPEC)
    if not audit['ok']:
        raise RuntimeError(f'讲稿结构未达标，拒绝合成: {audit["errors"]}')
    parts = assemble_parts(SPEC)
    full_text = assemble_script(SPEC)
    total_syl = syllable_count(full_text)
    print(f'Script OK: syllables={total_syl} blocks={len(SPEC["blocks"])} chars={len(full_text)}', flush=True)

    out_mp3 = ROOT / 'public' / 'audio' / 'b01.mp3'
    rate_pct = -2
    with tempfile.TemporaryDirectory(prefix='wg-b01-') as td:
        td = Path(td)
        dur = 0.0
        mp3s = []
        for it in range(3):
            print(f'TTS pass {it + 1} at rate {rate_pct:+d}%...', flush=True)
            mp3s = await synthesize_parts(parts, td, rate_pct)
            dur = concat_to_mp3(mp3s, out_mp3, td)
            syl_rate = total_syl / (dur / 60.0)
            print(f'  duration={dur:.1f}s ({dur / 60:.2f}min) syllableRateEst={syl_rate:.1f}/min', flush=True)
            if 200.0 <= syl_rate <= 230.0 and 390.0 <= dur <= 450.0:
                break
            target_dur = total_syl / 215.0 * 60.0
            rate_pct = rate_for_target(rate_pct, dur, target_dur)
            print(f'  tuning next rate to {rate_pct:+d}%', flush=True)
        else:
            raise RuntimeError(f'语速标定 3 轮后仍未落入 200–230/分（当前 {syl_rate:.1f}）')

        rate_str = f'{rate_pct:+d}%'
        print('Loading local Whisper for final mp3 ASR...', flush=True)
        model = WhisperModel(find_snapshot(), device='cpu', compute_type='int8', local_files_only=True)

        final_asr_text, _ = transcribe_file(model, out_mp3, chunk_sec=38, log_prefix='b01-final')
        asr = evaluate_asr(full_text, final_asr_text, dur, model_name='faster-whisper-small (int8 cpu)', extra={
            'rateTag': rate_str,
            'syllableCount': total_syl,
        })

        # 逐块 ASR 检查（按自然块边界而非固定秒切断句）
        block_diffs = []
        for idx, (mp3_p, part_text) in enumerate(zip(mp3s, parts)):
            if idx == 0:
                continue  # 报幕太短，不单独占比考核，已含在整片里
            p_asr, p_dur = transcribe_file(model, mp3_p, chunk_sec=38, log_prefix=f'b01-b{idx}')
            r = evaluate_asr(part_text, p_asr, p_dur)
            block_diffs.append(r['charDiffPct'])
        asr['blockDiffPct'] = block_diffs

        print(f"FINAL b01 ASR: charDiff={asr['charDiffPct']}% verified={asr['verified']} blockDiffs={block_diffs} rate={asr['syllableRateEst']}/min dur={dur:.1f}s", flush=True)
        if not asr['verified'] or asr['charDiffPct'] > 3.0:
            # 保留音频供排查但不写“达标”记录
            (ROOT / 'data/audio_asr.json').write_text(json.dumps({**json.loads((ROOT / 'data/audio_asr.json').read_text(encoding='utf-8')), 'b01': asr}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
            raise RuntimeError(f'b01 成片 ASR 字数偏差 {asr["charDiffPct"]}% 超过 3% 门槛，未写入发布样集清单')

    extra = {
        'items': [{
            'id': 'b01',
            'title': '新口径样集 · 子网 / VLAN / OSPF / ACL与NAT 触发听写',
            'subtitle': f'约 {dur / 60:.1f} 分钟 · 4 考点块 · 触发词→答案 · 语速 {asr["syllableRateEst"]:.0f}/分 · ASR 偏差 {asr["charDiffPct"]}%',
            'points': SPEC['points'],
            'file': 'audio/b01.mp3',
            'duration': round(dur, 1),
            'chars': len(full_text),
            'script': full_text,
            'formatTag': 'new',
        }],
    }
    (ROOT / 'data/audio_extra.json').write_text(json.dumps(extra, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    asr_path = ROOT / 'data/audio_asr.json'
    all_asr = json.loads(asr_path.read_text(encoding='utf-8')) if asr_path.is_file() else {}
    all_asr['b01'] = asr
    asr_path.write_text(json.dumps(all_asr, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    print('b01 样集生成并验收完成 → 已写 data/audio_extra.json 与 audio_asr.json', flush=True)


if __name__ == '__main__':
    asyncio.run(run_generation())
