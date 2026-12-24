import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_mod():
    spec = importlib.util.spec_from_file_location('audio_text_norm', ROOT / 'scripts' / 'audio_text_norm.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_int_to_cn_values():
    m = load_mod()
    cases = {
        0: '零', 5: '五', 9: '九', 10: '十', 11: '十一', 15: '十五', 20: '二十', 26: '二十六',
        30: '三十', 60: '六十', 62: '六十二', 64: '六十四', 89: '八十九',
        100: '一百', 105: '一百零五', 110: '一百一十', 120: '一百二十',
        200: '二百', 255: '二百五十五', 256: '二百五十六', 443: '四百四十三',
        1000: '一千', 1024: '一千零二十四', 10000: '一万', 10001: '一万零一', 10010: '一万零一十',
        123456: '十二万三千四百五十六',
    }
    for n, exp in cases.items():
        assert m.int_to_cn(n) == exp, f'{n}: got {m.int_to_cn(n)} expected {exp}'


def test_expand_arabic_to_cn_dotted_and_liang():
    m = load_mod()
    assert m.expand_arabic_to_cn('用256减255') == '用二百五十六减二百五十五'
    assert m.expand_arabic_to_cn('172.16到31') == '一百七十二点一六到三十一'
    assert m.expand_arabic_to_cn('169.254') == '一百六十九点二五四'
    assert m.expand_arabic_to_cn('443端口') == '四百四十三端口'
    assert m.expand_arabic_to_cn('两百和一千两百') == '二百和一千二百'
    assert m.expand_arabic_to_cn('两个人') == '两个人'
    assert m.expand_arabic_to_cn('兩百點五') == '二百点五'


def test_spoken_char_diff_pct_ignores_digit_format():
    m = load_mod()
    s = '看到掩码斜杠二十六写可用主机六十二台，块大小六十四'
    a = '看到掩码斜杠26写可用主机62台，块大小64'
    assert m.spoken_char_diff_pct(s, a) == 0.0
    r = m.spoken_evaluate_asr('子网掩码二十六', '子网掩码26', 60.0)
    assert r['charDiffPct'] == 0.0 and r['verified'] is True
    assert 'rawCharDiffPct' in r
