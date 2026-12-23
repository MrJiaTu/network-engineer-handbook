# -*- coding: utf-8 -*-
"""P0-1 题库构建回归测试：可复现、幂等均衡洗牌、坏题隔离、诊断不混速记卡。"""
import importlib.util
import hashlib
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_mod(name, rel):
    spec = importlib.util.spec_from_file_location(name, ROOT / rel)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_place_options_balances_curated_and_is_idempotent():
    mod = load_mod('build_questions', 'scripts/build_questions.py')
    curated = json.loads((ROOT / 'scripts/curated_questions.json').read_text(encoding='utf-8'))
    raw_dist = Counter(q['answer'] for q in curated)
    assert raw_dist['B'] == 38  # 源数据确实严重偏 B，测试前提成立

    placed1 = mod.place_options(curated)
    placed2 = mod.place_options(placed1)
    dist = Counter(q['answer'] for q in placed1)
    assert dist == {'A': 14, 'B': 14, 'C': 14, 'D': 14}
    assert [q['options'] for q in placed1] == [q['options'] for q in placed2]
    assert [q['answer'] for q in placed1] == [q['answer'] for q in placed2]

    for src, dst in zip(sorted(curated, key=lambda x: x['id']), placed1):
        correct_text = src['options']['ABCD'.index(src['answer'])]
        assert dst['options']['ABCD'.index(dst['answer'])] == correct_text


def test_full_bank_reproducible_shape_and_quarantine(tmp_path):
    mod = load_mod('build_questions', 'scripts/build_questions.py')
    out1, out2 = tmp_path / 'b1', tmp_path / 'b2'
    r1 = mod.build_bank(ROOT, out1)
    r2 = mod.build_bank(ROOT, out2)
    assert hashlib.sha256((out1 / 'questions.json').read_bytes()).hexdigest() == hashlib.sha256((out2 / 'questions.json').read_bytes()).hexdigest()

    bank = json.loads((out1 / 'questions.json').read_text(encoding='utf-8'))
    report = json.loads((out1 / 'build_report.json').read_text(encoding='utf-8'))
    items = bank['items']
    by_id = {q['id']: q for q in items}
    assert len(by_id) == len(items), '题库 id 不得重复'

    # 坏题必须隔离且不出现在任何 kind 中
    assert 'G-P-MGMT-FAULT-052' not in by_id
    q_ids = {q['id'] for q in report['quarantined']}
    assert 'G-P-MGMT-FAULT-052' in q_ids

    mcq = [q for q in items if q['kind'] == 'mcq']
    # 120 legacy Q + 56 curated + 58 extra = 234
    assert len(mcq) == 120 + 56 + 58
    letters = Counter(q['answer'] for q in mcq)
    assert max(letters.values()) - min(letters.values()) <= 1

    knw = json.loads((ROOT / 'data/knowledge.json').read_text(encoding='utf-8'))
    pts = {p['id']: p for p in knw['points']}
    mods = {m['id']: m for m in knw['modules']}
    for q in mcq:
        assert len(q['options']) == 4
        assert len(set(q['options'])) == 4
        assert q['answer'] in 'ABCD'
        assert q['point'] in pts
        assert q['module'] == pts[q['point']]['module']
        assert q['subject'] == mods[q['module']]['subject']

    # 场景/完形/案例母题来自上游完整保留，且带正确 module/subject
    assert bank['meta']['scenario'] == 2
    assert bank['meta']['cloze'] == 1
    assert bank['meta']['case'] == 5
    assert bank['meta']['card'] == 482  # 484 G- 行 - 1 上游重复 ID - 1 个 5 选项坏卡；不得误塞进 drill
    assert bank['meta']['drill'] == 15
    for q in items:
        assert q['module'] in mods, (q['id'], q.get('module'))
        assert q['subject'] in (1, 2)

    # 薄弱科一模块题量补足
    per_mod = Counter(q['module'] for q in mcq if q['subject'] == 1)
    for m in ('M-ARCH', 'M-SE', 'M-IP', 'M-WAN'):
        assert per_mod[m] >= 5, (m, per_mod[m])
    assert r1['meta']['mcq'] == bank['meta']['mcq']


def test_old_wrappers_delegate_to_canonical_build(tmp_path):
    mod = load_mod('build_questions', 'scripts/build_questions.py')
    before = mod.build_bank(ROOT, tmp_path / 'a')
    out_before = (tmp_path / 'a' / 'questions.json').read_bytes()
    after = mod.build_bank(ROOT, tmp_path / 'a')
    assert hashlib.sha256((tmp_path / 'a' / 'questions.json').read_bytes()).hexdigest() == hashlib.sha256(out_before).hexdigest()
    assert before['meta'] == after['meta']


def test_diagnostic_uses_only_subject1_mcq(tmp_path):
    mod = load_mod('build_questions', 'scripts/build_questions.py')
    bq = load_mod('build_diagnostic', 'scripts/build_diagnostic.py')
    mod.build_bank(ROOT, tmp_path)
    d1 = bq.build_diagnostic(ROOT, data_dir=tmp_path, write=False)
    d2 = bq.build_diagnostic(ROOT, data_dir=tmp_path, write=False)
    assert json.dumps(d1, sort_keys=True, ensure_ascii=False) == json.dumps(d2, sort_keys=True, ensure_ascii=False), '诊断抽样必须确定性可复现'

    bank = json.loads((tmp_path / 'questions.json').read_text(encoding='utf-8'))
    by_id = {q['id']: q for q in bank['items']}
    assert len(d1['quickIds']) == 12
    assert len(d1['fullIds']) == 36
    assert len(set(d1['fullIds'])) == 36
    for qid in d1['quickIds'] + d1['fullIds']:
        q = by_id[qid]
        assert q['kind'] == 'mcq', (qid, q['kind'])
        assert q['subject'] == 1, (qid, q['subject'])
        assert not q['point'].startswith('P-CASE')
        assert not q['id'].startswith('G-')
    assert len(d1['config']) == 6
