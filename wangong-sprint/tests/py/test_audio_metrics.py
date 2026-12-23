import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_metrics():
    spec = importlib.util.spec_from_file_location('audio_metrics', ROOT / 'scripts' / 'audio_metrics.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_char_diff_and_verified_threshold():
    m = load_metrics()
    assert m.char_diff_pct('子网掩码二十四', '子网掩码二十四') == 0.0
    # 100 字文稿，ASR 102 字 → 2.0%，达标；103 → 3.0% 达标；104 → 4.0% 不达标
    s100 = '网' * 100
    assert m.char_diff_pct(s100, '网' * 102) == 2.0
    assert m.char_diff_pct(s100, '网' * 103) == 3.0
    assert m.char_diff_pct(s100, '网' * 104) == 4.0
    r = m.evaluate_asr(s100, '网' * 104, 120.0)
    assert r['verified'] is False and r['charDiffPct'] == 4.0
    r2 = m.evaluate_asr(s100, '网' * 102, 120.0)
    assert r2['verified'] is True and r2['asrChars'] == 102 and r2['scriptChars'] == 100
    # 标点、空白、英文大小写差异不计入字数偏差
    assert m.char_diff_pct('IP 地址：192.168.1.1', 'ip地址19216811。') == 0.0


def test_syllable_estimate_counts_digits_and_upper_letters():
    m = load_metrics()
    # 掩、码、位、十 = 4 汉字；2、4 = 2 数字；V,L,A,N = 4 大写字母 → 10 音节
    assert m.syllable_count('掩码24位VLAN十') == 10


def _good_block(name):
    return {
        'name': name,
        'analogy': '它像小区快递柜按格口分件，每个格口只收自己编号的包裹。',
        'counter': '反直觉的是，子网掩码不是越长越省地址，而是划错边界让两台同网段主机互相找不到。',
        'parallel': '先算块大小，再划子网位',
        'triggers': [
            '看到掩码二十六，写可用主机六十二台',
            '看到地址一百九十二点一六八点一点十斜杠二十六，写网络号一百九十二点一六八点一点零',
        ],
        'body': '掩码决定网络位占多少位，主机位决定每个子网能容纳多少终端。' * 8,
    }


def test_new_episode_structure_audit_pass_and_fail():
    m = load_metrics()
    intro = '网工冲刺听写，四个高频触发块：子网、虚拟局域网、路由协议与访问控制。'
    blocks = [_good_block('子网'), _good_block('虚拟局域网'), _good_block('路由协议'), _good_block('访问控制')]
    ep = {'intro': intro, 'blocks': blocks}
    ok = m.audit_new_script_structure(ep)
    assert ok['ok'] is True, ok['errors']

    bad1 = {'intro': intro, 'blocks': [dict(b) for b in blocks]}
    bad1['blocks'][1] = dict(bad1['blocks'][1], body='接下来我们来看虚拟局域网。' * 5)
    r1 = m.audit_new_script_structure(bad1)
    assert r1['ok'] is False
    assert any('filler' in e or '废话' in e or '接下来' in e for e in r1['errors']), r1

    bad2 = {'intro': intro, 'blocks': [dict(b) for b in blocks]}
    bad2['blocks'][0] = dict(bad2['blocks'][0], triggers=['看到掩码，选 A 还是选 B'])
    r2 = m.audit_new_script_structure(bad2)
    assert r2['ok'] is False
    assert any('option' in e.lower() or '选项' in e for e in r2['errors']), r2

    bad3 = {'intro': intro, 'blocks': [dict(b) for b in blocks]}
    bad3['blocks'][0] = dict(bad3['blocks'][0], parallel='先拿纸笔把这道题的所有地址段全部认认真真算清楚，再回头看选项')
    r3 = m.audit_new_script_structure(bad3)
    assert r3['ok'] is False
    assert any('parallel' in e or '对称' in e or '15' in e for e in r3['errors']), r3


def test_option_detection_ignores_tech_terms_and_catches_real_options():
    m = load_metrics()
    p1 = m.script_profile('边缘端口不等延，P/A 握手秒收敛；编码用四 B 五 B 与曼彻斯特。')
    assert p1['optionMention'] is False
    p2 = m.script_profile('下面做自测：看到掩码怎么选，A. 选 24 位，B. 选 26 位。')
    assert p2['optionMention'] is True
    p3 = m.script_profile('你选 A 还是选 B 想清楚再答。')
    assert p3['optionMention'] is True
