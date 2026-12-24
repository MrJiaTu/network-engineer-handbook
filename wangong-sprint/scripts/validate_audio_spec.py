# -*- coding: utf-8 -*-
"""新正课讲稿（audio_specs/nXX.json）秒级纯 CPU 校验：结构、日期、阿拉伯数字禁用、排集点 ID 对齐与音节预算。"""
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
_SCRIPTS = str(Path(__file__).resolve().parent)
if _SCRIPTS not in sys.path:
    sys.path.insert(0, _SCRIPTS)

from audio_metrics import syllable_count  # noqa: E402
from audio_sample_b01 import assemble_parts, assemble_script  # noqa: E402
from build_audio_qwen import validate_spec  # noqa: E402

TOTAL_SYL_MIN = 1470
TOTAL_SYL_MAX = 1590
PART_SYL_MIN = 320
PART_SYL_MAX = 440


def check_spec_against_plan(spec, plan):
    errors = list(validate_spec(spec))
    groups = {g['id']: g for g in plan.get('groups', [])}
    ep_id = spec.get('id')
    grp = groups.get(ep_id)
    if grp is None:
        errors.append(f'id {ep_id} 不在 23 集排集表中')
    else:
        if spec.get('points') != grp['points']:
            errors.append(f"points 须与排集表完全一致且同序：期望 {grp['points']}，实际 {spec.get('points')}")
        b_pts = [b.get('point') for b in spec.get('blocks', [])]
        if b_pts != grp['points']:
            errors.append(f'各块 point 字段须与排集表 4 点同序：期望 {grp["points"]}，实际 {b_pts}')

    spoken_fields = [spec.get('intro', '')]
    for b in spec.get('blocks', []):
        nm = b.get('name', '')
        if re.search(r'[A-Za-z]', nm):
            errors.append(f'块名须为纯中文（不含英文字母）: {nm}')
        if not (b.get('body') or '').rstrip().endswith('。'):
            errors.append(f"块 {nm} 的 body 必须以中文句号结尾（否则与 analogy 粘连）")
        if len(b.get('triggers') or []) != 4:
            errors.append(f"块 {nm} 的 triggers 必须恰好 4 条，实际 {len(b.get('triggers') or [])}")
        spoken_fields.extend([nm, b.get('body', ''), b.get('analogy', ''), b.get('counter', ''), b.get('parallel', '')])
        spoken_fields.extend(b.get('triggers') or [])
    joined = ''.join(spoken_fields)
    if re.search(r'\d', joined):
        errors.append('讲稿含阿拉伯数字（须全部改写为中文值读汉字，如 443→四百四十三）')

    total_syl = syllable_count(assemble_script(spec))
    if not (TOTAL_SYL_MIN <= total_syl <= TOTAL_SYL_MAX):
        errors.append(f'整集音节数 {total_syl} 越界（须 {TOTAL_SYL_MIN}–{TOTAL_SYL_MAX}，推荐 1490–1550）')

    parts = assemble_parts(spec)
    for i, ptxt in enumerate(parts[1:], 1):
        ps = syllable_count(ptxt)
        if not (PART_SYL_MIN <= ps <= PART_SYL_MAX):
            errors.append(f'第{i}块总音节 {ps} 越界（须 {PART_SYL_MIN}–{PART_SYL_MAX}）')
    return errors


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    plan_p = Path(__file__).with_name('audio_plan_23.json')
    plan = json.loads(plan_p.read_text(encoding='utf-8'))
    if not args:
        print('用法: python scripts/validate_audio_spec.py scripts/audio_specs/n02.json [...]', file=sys.stderr)
        return 2
    bad = 0
    for a in args:
        p = Path(a)
        spec = json.loads(p.read_text(encoding='utf-8'))
        errs = check_spec_against_plan(spec, plan)
        syl = syllable_count(assemble_script(spec))
        if errs:
            bad += 1
            print(f'SPEC_FAIL {p} (syllables={syl})')
            for e in errs:
                print(f'  - {e}')
        else:
            print(f'SPEC_OK {p} (syllables={syl})')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
