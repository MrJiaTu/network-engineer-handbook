# -*- coding: utf-8 -*-
"""唯一正式题库构建器：幂等、答案位均衡、坏题隔离、不写旧输出再读回。

数据源（只读）：
- 上游仓库 repo/web-app/bank/questions.json（Q 开头单选、G- 速记卡、场景/完形/案例/drill）
- scripts/curated_questions.json（56 道精修）
- scripts/curated_extra_2026_12.json（58 道核实补题）

place_options 不变量：按 id 排序后每 4 题一组，用 sha256(seed + 组号) 排出该组 4 个目标槽位；
正解文本放入目标槽，干扰项保持“当前相对顺序”填入剩余槽。第二次运行时正解仍在同一目标槽，
干扰项相对顺序也未变，因此严格幂等；同时保留数值/长度类干扰项原有的逻辑顺序。
"""
import hashlib
import json
import os
import random
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LETTERS = 'ABCD'
SEED = 'wangong-bank-balanced-v2'

KIND_MAP = {
    'scenario-choice': 'scenario',
    'cloze-en': 'cloze',
    'case-mother': 'case',
    'cli-blank': 'drill',
    'param-blank': 'drill',
    'essay': 'drill',
}


def _rng_for(*parts):
    h = hashlib.sha256((':'.join(str(p) for p in (SEED,) + parts)).encode('utf-8')).digest()
    return random.Random(int.from_bytes(h[:8], 'big'))


def place_options(items):
    """返回按 id 排序的新列表；正解槽位按组均衡且与输入当前选项排列无关（幂等）。"""
    ordered = [dict(q, options=list(q['options'])) for q in sorted(items, key=lambda x: x['id'])]
    for g in range(0, len(ordered), 4):
        group = ordered[g:g + 4]
        slots = list(LETTERS)
        _rng_for('slots', g // 4).shuffle(slots)
        target_slots = slots[:len(group)]
        for item, target in zip(group, target_slots):
            opts = item['options']
            ai = LETTERS.index(item['answer'])
            correct = opts[ai]
            distractors = [o for idx, o in enumerate(opts) if idx != ai]
            out = []
            di = 0
            for L in LETTERS[:len(opts)]:
                if L == target:
                    out.append(correct)
                else:
                    out.append(distractors[di])
                    di += 1
            item['options'] = out
            item['answer'] = target
    return ordered


def _valid_mcq_shape(q):
    opts = q.get('options')
    if not isinstance(opts, list) or len(opts) != 4:
        return 'options_not_4'
    if any(not isinstance(o, str) or not o.strip() for o in opts):
        return 'empty_option'
    if len(set(opts)) != 4:
        return 'duplicate_options'
    if q.get('answer') not in LETTERS:
        return 'bad_answer_letter'
    if not isinstance(q.get('stem'), str) or len(q['stem'].strip()) < 8:
        return 'short_stem'
    return None


def build_bank(root=ROOT, out_dir=None, write=True, bank_dir=None):
    root = os.fspath(root)
    out_dir = os.fspath(out_dir or os.path.join(root, 'data'))
    knw = json.load(open(os.path.join(root, 'data', 'knowledge.json'), encoding='utf-8'))
    point_map = {p['id']: p for p in knw['points']}
    mod_map = {m['id']: m for m in knw['modules']}

    from upstream_paths import find_bank_dir
    repo_path = str(find_bank_dir(root, explicit=bank_dir) / 'questions.json')
    repo_items = json.load(open(repo_path, encoding='utf-8'))['items']

    raw_mcqs = []
    cards = []
    extras = []  # scenario / cloze / case / drill
    quarantined = []

    def decorate(q, kind):
        q = dict(q)
        q['kind'] = kind
        pid = q.get('point')
        if pid in point_map:
            p = point_map[pid]
            q['module'] = p['module']
            q['freq'] = p['freq']
            q['subject'] = mod_map[p['module']]['subject']
        else:
            mid = q.get('module') or 'M-NET'
            if mid not in mod_map:
                mid = 'M-NET'
            q['module'] = mid
            q['subject'] = mod_map[mid]['subject']
            q.setdefault('freq', '中频')
        return q

    duplicate_upstream = []
    seen_repo_ids = set()
    for src in repo_items:
        q = dict(src)
        qid = q.get('id')
        if qid in seen_repo_ids:
            duplicate_upstream.append({'id': qid, 'reason': 'duplicate_upstream_id_keep_first'})
            continue
        seen_repo_ids.add(qid)
        t = q.get('type')
        if t == 'choice':
            if q.get('point') not in point_map:
                quarantined.append({'id': qid, 'reason': 'unknown_point'})
                continue
            err = _valid_mcq_shape(q)
            if err:
                quarantined.append({'id': qid, 'reason': err})
                continue
            if qid.startswith('G-'):
                q['review'] = 'approved'
                cards.append(decorate(q, 'card'))
            else:
                cards_kind = 'mcq'
                q['review'] = 'approved'
                raw_mcqs.append(decorate(q, cards_kind))
        else:
            kind = KIND_MAP.get(t, 'drill')
            dq = decorate(q, kind)
            extras.append(dq)

    curated_sources = [
        (os.path.join(root, 'scripts', 'curated_questions.json'), 'curated-2026'),
        (os.path.join(root, 'scripts', 'curated_extra_2026_12.json'), 'curated-verified-2026-12'),
    ]
    for path, tag in curated_sources:
        for c in json.load(open(path, encoding='utf-8')):
            q = dict(c)
            q['source'] = tag
            q['review'] = 'approved'
            err = _valid_mcq_shape(q)
            if err:
                quarantined.append({'id': q.get('id'), 'reason': err})
                continue
            if q.get('point') not in point_map:
                quarantined.append({'id': q.get('id'), 'reason': 'unknown_point'})
                continue
            raw_mcqs.append(decorate(q, 'mcq'))

    # id 唯一性硬校验（上游卡片重复已按首次出现去重）
    seen = {}
    for gname, group in (('mcq', raw_mcqs), ('card', cards), ('extra', extras)):
        for q in group:
            if q['id'] in seen:
                raise ValueError(f"duplicate id {q['id']} ({seen[q['id']]} vs {gname})")
            seen[q['id']] = gname

    mcq = place_options(raw_mcqs)
    cards_out = [dict(q) for q in sorted(cards, key=lambda x: x['id'])]
    extras_out = [dict(q) for q in sorted(extras, key=lambda x: x['id'])]

    items = sorted(mcq + cards_out + extras_out, key=lambda x: x['id'])
    mcq_s1 = sum(1 for q in mcq if q['subject'] == 1)
    meta = {
        'count': len(items),
        'mcq': len(mcq),
        'mcqSubject1': mcq_s1,
        'card': len(cards_out),
        'cards': len(cards_out),
        'scenario': sum(1 for q in items if q['kind'] == 'scenario'),
        'cloze': sum(1 for q in items if q['kind'] == 'cloze'),
        'case': sum(1 for q in items if q['kind'] == 'case'),
        'drill': sum(1 for q in items if q['kind'] == 'drill'),
        'quarantined': len(quarantined),
        'note': f"正式单选 {len(mcq)} 道（其中科一 {mcq_s1} 道），选项按组均衡打乱；速记卡 {len(cards_out)} 张不进刷题/诊断/模拟；隔离坏题 {len(quarantined)} 道。",
    }

    per_mod = Counter(q['module'] for q in mcq)
    report = {
        'meta': meta,
        'mcqAnswerDist': dict(sorted(Counter(q['answer'] for q in mcq).items())),
        'mcqByModule': dict(sorted(per_mod.items())),
        'quarantined': sorted(quarantined, key=lambda x: str(x['id'])),
        'duplicateUpstreamDropped': duplicate_upstream,
    }

    if write:
        os.makedirs(out_dir, exist_ok=True)
        with open(os.path.join(out_dir, 'questions.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump({'meta': meta, 'items': items}, f, ensure_ascii=False, indent=1)
        with open(os.path.join(out_dir, 'build_report.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(report, f, ensure_ascii=False, indent=1)
    return {'meta': meta, 'items': items, 'report': report}


if __name__ == '__main__':
    out = build_bank(ROOT, os.path.join(ROOT, 'data'), write=True)
    m = out['meta']
    print(f"built questions: total={m['count']} mcq={m['mcq']} (s1={m['mcqSubject1']}) cards={m['card']} case={m['case']} quarantined={m['quarantined']}")
