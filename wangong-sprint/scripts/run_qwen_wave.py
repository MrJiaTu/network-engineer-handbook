# -*- coding: utf-8 -*-
"""按波次串行执行 Qwen3-TTS 新正课生产：每集独立验收，已发布且达标的自动跳过，单集失败不拖死整波。
用法（canonical .venv）: python scripts/run_qwen_wave.py --label w1 n02 n03 n04 n05 n06 n07
"""
import argparse
import json
from pathlib import Path
import sys
import traceback

ROOT = Path(__file__).resolve().parents[1]
_SCRIPTS = str(Path(__file__).resolve().parent)
if _SCRIPTS not in sys.path:
    sys.path.insert(0, _SCRIPTS)

from build_audio_qwen import produce_episode  # noqa: E402


def _load_json(p, default):
    p = Path(p)
    return json.loads(p.read_text(encoding='utf-8')) if p.is_file() else default


def should_skip_episode(ep_id, extra_items, asr_map, pub_audio_dir):
    item = next((x for x in extra_items if x.get('id') == ep_id), None)
    if not item:
        return False
    mp3 = Path(pub_audio_dir) / Path(item.get('file', f'audio/{ep_id}.mp3')).name
    if not mp3.is_file() or mp3.stat().st_size < 100_000:
        return False
    rec = asr_map.get(ep_id) or {}
    return rec.get('verified') is True and rec.get('speaker') == 'Uncle_Fu'


def quarantine_defect_segments(out_dir, defect_idxs):
    seg_dir = Path(out_dir) / 'seg_wavs'
    quar_dir = Path(out_dir) / 'quarantined_wavs'
    moved = 0
    for idx in defect_idxs or []:
        for f in sorted(seg_dir.glob(f'seg_{int(idx):03d}_a*.wav')):
            quar_dir.mkdir(parents=True, exist_ok=True)
            dest = quar_dir / f.name
            k = 1
            while dest.exists():
                dest = quar_dir / f'{f.stem}_q{k}{f.suffix}'
                k += 1
            f.rename(dest)
            moved += 1
    return moved


def run_wave(ep_ids, label='wave', root=ROOT, publish=True):
    root = Path(root)
    pub_audio = root / 'public' / 'audio'
    summaries = []
    ok_cnt = 0
    fail_cnt = 0

    for ep_id in ep_ids:
        extra = _load_json(root / 'data' / 'audio_extra.json', {'items': []})
        extra_items = extra.get('items', []) if isinstance(extra, dict) else extra
        asr_map = _load_json(root / 'data' / 'audio_asr.json', {})
        if should_skip_episode(ep_id, extra_items, asr_map, pub_audio):
            print(f'WAVE_SKIP {ep_id}（已发布且 Uncle_Fu ASR 验收通过）', flush=True)
            rj = _load_json(root / 'work' / 'audio_build' / ep_id / 'result.json', {})
            summaries.append({
                'id': ep_id, 'status': 'skipped_verified', 'ok': True,
                'duration': rj.get('duration'), 'syllableRateEst': rj.get('syllableRateEst'),
                'charDiffPct': rj.get('charDiffPct'), 'pinyinSimPct': rj.get('pinyinSimPct'),
            })
            ok_cnt += 1
            continue

        spec_p = root / 'scripts' / 'audio_specs' / f'{ep_id}.json'
        if not spec_p.is_file():
            print(f'WAVE_EP_FAIL {ep_id}：缺少讲稿 {spec_p}', flush=True)
            summaries.append({'id': ep_id, 'status': 'missing_spec', 'ok': False})
            fail_cnt += 1
            continue

        print(f'WAVE_EP_START {ep_id}', flush=True)
        out_dir = root / 'work' / 'audio_build' / ep_id
        rescue_done = False
        r = None
        last_exc = None
        tb = ''
        while True:
            try:
                r = produce_episode(spec_p, out_dir, out_dir / f'{ep_id}.mp3', publish=publish)
                last_exc = None
                tb = ''
            except Exception as e:
                last_exc = e
                tb = traceback.format_exc()
                r = _load_json(out_dir / 'result.json', {})
            if r and r.get('verified'):
                break
            idxs = (r or {}).get('defectSegIdx') or []
            if not rescue_done and idxs:
                moved = quarantine_defect_segments(out_dir, idxs)
                if moved:
                    rescue_done = True
                    print(f'WAVE_EP_RESCUE {ep_id}：隔离 {moved} 个顽固坏段文件（段号 {idxs}），仅重补这些段后复测', flush=True)
                    continue
            break

        if r and r.get('verified'):
            row = {
                'id': ep_id,
                'ok': True,
                'status': 'published' if publish else 'verified_unpublished',
                'duration': r['duration'],
                'syllableRateEst': r['syllableRateEst'],
                'charDiffPct': r['charDiffPct'],
                'rawCharDiffPct': r['rawCharDiffPct'],
                'pinyinSimPct': r['pinyinSimPct'],
                'blockDiffPct': r['blockDiffPct'],
                'tempoFactor': r['tempoFactor'],
                'defectSegIdx': r['defectSegIdx'],
                'extraSegmentAttempts': r.get('extraSegmentAttempts'),
                'wall_sec': r['total_wall_sec'],
                'rescued': rescue_done,
            }
            summaries.append(row)
            ok_cnt += 1
            print(f'WAVE_EP_OK {json.dumps(row, ensure_ascii=False)}', flush=True)
        else:
            err_log = root / 'work' / 'audio_build' / f'{ep_id}_error.log'
            err_log.parent.mkdir(parents=True, exist_ok=True)
            content = tb if last_exc is not None else f"gates failed: {json.dumps((r or {}).get('gates'), ensure_ascii=False)}"
            err_log.write_text(content, encoding='utf-8', newline='\n')
            fail_cnt += 1
            summaries.append({
                'id': ep_id, 'status': 'exception' if last_exc is not None else 'gates_failed',
                'ok': False, 'error': str(last_exc) if last_exc is not None else 'gates_failed',
                'gates': (r or {}).get('gates'), 'defectSegIdx': (r or {}).get('defectSegIdx'),
                'charDiffPct': (r or {}).get('charDiffPct'), 'syllableRateEst': (r or {}).get('syllableRateEst'),
                'duration': (r or {}).get('duration'), 'err_log': str(err_log),
            })
            print(f'WAVE_EP_FAIL {ep_id}: {content.splitlines()[-1] if content else "unknown"}（详见 {err_log}）', flush=True)

    out_summary = root / 'work' / f'wave_summary_{label}.json'
    out_summary.parent.mkdir(parents=True, exist_ok=True)
    out_summary.write_text(json.dumps(summaries, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f'WAVE_DONE label={label} ok={ok_cnt} fail={fail_cnt} summary={out_summary}', flush=True)
    return 0 if fail_cnt == 0 else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('ep_ids', nargs='+')
    ap.add_argument('--label', default='wave')
    ap.add_argument('--no-publish', action='store_true')
    args = ap.parse_args()
    return run_wave(args.ep_ids, label=args.label, publish=not args.no_publish)


if __name__ == '__main__':
    sys.exit(main())
