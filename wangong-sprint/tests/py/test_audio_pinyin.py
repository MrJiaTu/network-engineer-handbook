import importlib.util
from pathlib import Path

import pytest

pytest.importorskip('pypinyin')

ROOT = Path(__file__).resolve().parents[2]


def load_mod():
    spec = importlib.util.spec_from_file_location('audio_pinyin', ROOT / 'scripts' / 'audio_pinyin.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_pinyin_normalizes_digits_and_acronyms_and_punct():
    m = load_mod()
    a = m.pinyin_syllables('掩码斜杠二十六，写可用主机六十二台')
    b = m.pinyin_syllables('掩码斜杠26写可用主机62台')
    assert a == b
    ac = m.pinyin_syllables('DNS端口53')
    assert len(ac) == len(m.pinyin_syllables('D N S端口五十三'))
    assert all(tok.isalpha() and tok.isascii() for tok in ac)


def test_pinyin_similarity_scores_spoken_equivalence():
    m = load_mod()
    assert m.pinyin_similarity('掩码斜杠二十六', '掩码斜杠26') == 100.0
    assert m.pinyin_similarity('看到掩码写三十台', '看到掩码写30台') == 100.0
    assert m.pinyin_similarity('掩码斜杠二十六', '完全无关的内容') < 40.0
