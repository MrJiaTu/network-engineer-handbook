# -*- coding: utf-8 -*-
"""23 集 Uncle_Fu 正课发布门禁：MP3、ASR 指标、清单顺序、b01/a11 契约与 92 考点 p.audio 映射一次核对。"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLAN_PATH = Path(__file__).with_name('audio_plan_23.json')

MAIN_IDS = [f'n{i:02d}' for i in range(1, 24)]
LEGACY_IDS = [f'a{i:02d}' for i in range(1, 11)]
EXPECTED_ITEM_IDS = MAIN_IDS + ['b01'] + LEGACY_IDS


def check_audio_release(root=ROOT):
    root = Path(root)
    errs = []
    try:
        manifest = json.loads((root / 'data/audio.json').read_text(encoding='utf-8'))
        asr_map = json.loads((root / 'data/audio_asr.json').read_text(encoding='utf-8'))
        knowledge = json.loads((root / 'data/knowledge.json').read_text(encoding='utf-8'))
    except Exception as e:
        return [f'读取数据文件失败: {e}']

    items = manifest.get('items') or []
    ids = [it.get('id') for it in items]
    if ids != EXPECTED_ITEM_IDS:
        missing = [x for x in EXPECTED_ITEM_IDS if x not in ids]
        extra = [x for x in ids if x not in EXPECTED_ITEM_IDS]
        errs.append(f'audio.json items 列表不符预期（缺失={missing} 多余={extra} 或顺序不对，共 {len(ids)} 条）')

    by = {it['id']: it for it in items if it.get('id')}
    id_set = set(ids)
    diag_p = root / 'data/diagnostic.json'
    if diag_p.is_file():
        diag = json.loads(diag_p.read_text(encoding='utf-8'))
        for key, pres in (diag.get('prescriptions') or {}).items():
            for aid in (pres.get('audio') or []):
                if aid not in id_set:
                    errs.append(f'diagnostic 处方 {key} 引用了不在播放清单的音频 {aid}')
    arch = {x.get('id'): x for x in (manifest.get('archivedItems') or [])}
    if 'a11' not in arch or not (arch['a11'].get('archivedReason')):
        errs.append('archivedItems 须含 a11 及 archivedReason')
    if 'a11' in by:
        errs.append('a11 不得出现在播放列表 items 中')

    b01 = by.get('b01') or {}
    b_asr = b01.get('asr') or {}
    if b01.get('formatTag') != 'new' or not b_asr.get('verified') or abs((b_asr.get('charDiffPct') or 99) - 1.97) > 1e-6:
        errs.append(f"b01 样集契约异常: formatTag={b01.get('formatTag')} asr={b_asr}")
    if not (root / 'public/audio/b01.mp3').is_file():
        errs.append('public/audio/b01.mp3 不存在')

    for it in items:
        iid = it.get('id')
        if iid in LEGACY_IDS and it.get('formatTag') != 'legacy':
            errs.append(f'{iid} 旧版备查 formatTag 应为 legacy')

    for eid in MAIN_IDS:
        it = by.get(eid)
        if not it:
            continue
        if it.get('formatTag') != 'new':
            errs.append(f'{eid} formatTag 应为 new')
        mp3 = root / 'public' / 'audio' / f'{eid}.mp3'
        if not mp3.is_file() or mp3.stat().st_size < 100_000:
            errs.append(f'{eid} MP3 缺失或体积异常')
        rec = asr_map.get(eid) or {}
        if rec.get('verified') is not True:
            errs.append(f'{eid} ASR 未达标 verified={rec.get("verified")}')
        if rec.get('speaker') != 'Uncle_Fu':
            errs.append(f'{eid} speaker 非 Uncle_Fu: {rec.get("speaker")}')
        cd = rec.get('charDiffPct')
        if not isinstance(cd, (int, float)) or cd > 3.0:
            errs.append(f'{eid} 口播字数偏差超 3%: {cd}')
        rate = rec.get('syllableRateEst') or 0
        if not (200.0 <= rate <= 230.0):
            errs.append(f'{eid} 语速超 200–230 区间: {rate}')
        dur = rec.get('duration') or 0
        if not (390.0 <= dur <= 450.0):
            errs.append(f'{eid} 时长超 390–450 秒区间: {dur}')

    plan = json.loads(PLAN_PATH.read_text(encoding='utf-8'))
    pid_to_group = {}
    for g in plan.get('groups', []):
        for pid in g.get('points', []):
            pid_to_group[pid] = g['id']

    kpoints = knowledge.get('points') or []
    k_ids = {p['id'] for p in kpoints}
    if k_ids != set(pid_to_group) or len(kpoints) != len(pid_to_group):
        errs.append(f'knowledge 考点集合与 23 集排集表不一致（knowledge {len(kpoints)} vs 排集表 {len(pid_to_group)}）')
    for p in kpoints:
        exp = pid_to_group.get(p['id'])
        if exp and p.get('audio') != exp:
            errs.append(f"考点 {p['id']} 的 p.audio={p.get('audio')} 应为 {exp}")
            if sum(1 for e in errs if e.startswith('考点 ')) >= 5:
                errs.append('（p.audio 映射错误过多，其余省略）')
                break
    return errs


def main():
    errs = check_audio_release(ROOT)
    if errs:
        print('RELEASE_GATE_FAIL')
        for e in errs:
            print('  -', e)
        return 1
    print('RELEASE_GATE_OK 23 集正课 MP3 与 ASR 全达标，92 考点 p.audio 全部指向 nXX，b01/a11 契约符合')
    return 0


if __name__ == '__main__':
    sys.exit(main())
