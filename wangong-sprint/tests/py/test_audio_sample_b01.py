import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_sample():
    spec = importlib.util.spec_from_file_location('audio_sample_b01', ROOT / 'scripts' / 'audio_sample_b01.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_b01_script_meets_new_spec_structure_and_length_budget():
    import sys
    if str(ROOT / 'scripts') not in sys.path:
        sys.path.insert(0, str(ROOT / 'scripts'))
    from audio_metrics import audit_new_script_structure, syllable_count
    mod = load_sample()
    s = mod.SPEC
    text = mod.assemble_script(s)
    audit = audit_new_script_structure(s)
    assert audit['ok'] is True, audit['errors']

    syl = syllable_count(text)
    assert 1460 <= syl <= 1600, f'音节预算偏离 7 分钟目标区间: {syl}'
    for b in s['blocks']:
        assert len(b['triggers']) >= 4, f"{b['name']} 触发句少于 4 条"

    k = json.loads((ROOT / 'data' / 'knowledge.json').read_text(encoding='utf-8'))
    known = {p['id'] for p in k['points']}
    assert set(s['points']) <= known, f'无效考点ID: {set(s["points"]) - known}'
