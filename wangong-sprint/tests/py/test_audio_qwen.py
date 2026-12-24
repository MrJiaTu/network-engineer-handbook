import importlib.util
import json
from pathlib import Path

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[2]


def load_mod(name, rel):
    spec = importlib.util.spec_from_file_location(name, ROOT / rel)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_trim_silence_and_fade():
    m = load_mod('audio_qwen_synth', 'scripts/audio_qwen_synth.py')
    sr = 24000
    w = np.concatenate([
        np.zeros(sr, dtype=np.float32),
        np.ones(sr, dtype=np.float32) * 0.2,
        np.zeros(sr * 3, dtype=np.float32),
    ])
    t = m.trim_silence(w, sr, thresh=0.002, pad_ms=60)
    assert abs(len(t) / sr - (1.0 + 0.12)) < 0.01
    f = m.fade_edges(t, sr, ms=5)
    assert f[0] == 0.0 and f[-1] == 0.0
    assert np.max(np.abs(f)) == pytest.approx(0.2, abs=1e-3)


def test_split_segments_reconstructs_exact_parts():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')
    spec = json.loads((ROOT / 'scripts/audio_specs/n01.json').read_text(encoding='utf-8'))
    plan = m.build_segment_plan(spec)
    parts = m.assemble_parts(spec)
    for p_idx, p_text in enumerate(parts):
        joined = ''.join(s['text'] for s in plan if s['part'] == p_idx)
        assert joined == p_text
    for s in plan:
        assert len(s['text']) <= 66, f"segment too long: {len(s['text'])}"


def test_validate_spec_rejects_exam_dates_and_bad_script():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')
    spec = json.loads((ROOT / 'scripts/audio_specs/n01.json').read_text(encoding='utf-8'))
    assert m.validate_spec(spec) == []

    bad_date = json.loads(json.dumps(spec, ensure_ascii=False))
    bad_date['blocks'][0]['body'] += '记住考试十月二十四日下午两点半开始。'
    errs = m.validate_spec(bad_date)
    assert any('日期' in e or 'date' in e.lower() for e in errs)

    bad_filler = json.loads(json.dumps(spec, ensure_ascii=False))
    bad_filler['blocks'][0]['body'] += '接下来我们来看这一部分。'
    assert m.validate_spec(bad_filler) != []


def test_merge_extra_items_preserves_b01_and_idempotent():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')
    existing = {'items': [{'id': 'b01', 'title': '样集'}, {'id': 'n02', 'title': '旧二'}]}
    new_item = {'id': 'n01', 'title': '新一'}
    once = m.merge_extra_items(existing, new_item)
    twice = m.merge_extra_items(once, new_item)
    assert once == twice
    ids = [x['id'] for x in once['items']]
    assert ids == ['b01', 'n01', 'n02']
    assert m.pause_between(0, 1) > m.pause_between(1, 1) and m.pause_between(1, 2) > m.pause_between(1, 1)


def test_segment_missing_items_catches_real_token_slips():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')

    # SMTP 被念成 SFTP：中、英识别都只有 SFTP → 必须抓到
    r1 = m.segment_missing_items('发邮件SMTP二十五', ['发邮件SFTP 25'], ['send email SFTP 25'])
    assert r1['ok'] is False and 'SMTP' in r1['missingAcronyms']

    # HTTP 紧跟 HTTPS 被读成 HTTPS 80：HTTP 不能从 HTTPS 里子串匹配放行
    r2 = m.segment_missing_items('HTTP八十、HTTPS四百四十三', ['HTTPS 80、HTTPS 443'], ['HTTPS 80, HTTPS 443'])
    assert 'HTTP' in r2['missingAcronyms'] and 'HTTPS' not in r2['missingAcronyms']

    # FIN 被念成 FAN 抓到；带连字符 F-I-N 或空格 F I N 放行
    r3 = m.segment_missing_items('发FIN收ACK', ['发FAN收ACK'], ['F-A-N ACK'])
    assert r3['ok'] is False and 'FIN' in r3['missingAcronyms']
    r4 = m.segment_missing_items('SYN和FIN各占一个序号', ['SYN和 F-I-N 各占一个序号'], [])
    assert r4['ok'] is True

    # 数字尾字被吞（二十二 → 20）抓到；阿拉伯回写展开后放行
    r5 = m.segment_missing_items('SSH二十二加密，端口四百四十三', ['SZH二十加密，端口443'], [])
    assert r5['ok'] is False and '二十二' in r5['missingNums']
    r6 = m.segment_missing_items('SSH二十二加密，端口四百四十三', ['SSH 22加密，端口443'], [])
    assert r6['ok'] is True
    r7 = m.segment_missing_items('收邮件POP三端口一百一十', ['收邮件POP3端口110'], [])
    assert r7['ok'] is True


def test_segment_missing_items_numeral_value_equivalence():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')

    # 点分地址首段逐位读（二二四）与 ASR 阿拉伯回写（224.0.0.9 展开为二百二十四…）等价
    ok1 = m.segment_missing_items('组播地址二二四点零点零点九', ['组播地址224.0.0.9'], ['224.0.0.9'])
    assert ok1 == {'ok': True, 'missingAcronyms': [], 'missingNums': []}
    ok2 = m.segment_missing_items('环回地址一百二十七点零点零点一', ['环回地址127.0.0.1'], [])
    assert ok2['ok'] is True
    # 前导“点”小数值读与阿拉伯小数等价
    ok3 = m.segment_missing_items('子网起点是点零、点六十四、点一百二十八', ['子网起点是.0、.64、.128'], [])
    assert ok3['ok'] is True
    # 十六进制段逐位读 FE八零 与 ASR 写 FE80 等价
    ok4 = m.segment_missing_items('链路本地地址FE八零开头', ['链路本地地址FE80开头'], [])
    assert ok4['ok'] is True
    # 值读逐段与逐位读混写展开等价（一六 vs 十六）
    ok5 = m.segment_missing_items('掩码是二百五十五点二百五十五点二百五十五点零', ['掩码是255.255.255.0'], [])
    assert ok5['ok'] is True

    # 真念错数字仍须抓到：二十二念成二十、四百四十三念成四百四十四、点六十四念成点六十五
    bad1 = m.segment_missing_items('端口二十二', ['端口二十'], [])
    assert bad1['ok'] is False and bad1['missingNums'] == ['二十二']
    bad2 = m.segment_missing_items('端口四百四十三', ['端口444'], [])
    assert bad2['ok'] is False
    bad3 = m.segment_missing_items('起点是点六十四', ['起点是点六十五', '起点65'], ['start 65'])
    assert bad3['ok'] is False
    # 64 不能误配到 164 中
    bad4 = m.segment_missing_items('块大小六十四', ['块大小164'], [])
    assert bad4['ok'] is False


def test_segment_missing_items_punctuated_acronyms_and_ike_spacing():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')

    # ASR 在逐字母读音间加点号/顿号：净字符完全相同（cdiff 0%）不应判缺缩写
    ok1 = m.segment_missing_items('五类由ASBR出，三类由ABR转', ['五类由A.S.B.R出，三类由A、B、R转'], [])
    assert ok1['ok'] is True and ok1['missingAcronyms'] == []
    ok2 = m.segment_missing_items('国密SM二是非对称', ['国密S.M.2是非对称'], [])
    assert ok2['ok'] is True

    # 仍不能跨字母偷配或子串偷配
    neg1 = m.segment_missing_items('发FIN收ACK', ['发F.A.N收A.C.K'], [])
    assert neg1['ok'] is False and 'FIN' in neg1['missingAcronyms']
    neg2 = m.segment_missing_items('HTTP八十、HTTPS四百四十三', ['HTTPS 80、HTTPS 443'], [])
    assert 'HTTP' in neg2['missingAcronyms'] and 'HTTPS' not in neg2['missingAcronyms']

    # IKE 易被读成人名“艾克”，送 TTS 拆成 I K E；script 原文不变；不拆长词内部
    t = m.tts_input_text('密钥协商靠IKE走UDP，BIKE与SMTP正常。')
    assert 'I K E' in t and '密钥协商靠IKE' not in t
    assert 'BIKE' in t and 'S M T P' in t


def test_segment_missing_items_identity_and_homophone_numeric_guard():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')

    # 黄金不变量：任意讲稿文本与自身比对，数字门禁绝不能误报
    samples = [
        '两千到两千九百九十九是基本列表，只看源地址；三千到三千九百九十九是高级列表',
        '看到配单台目的主机地址，写目的反掩码全零。看到要禁整个网段源地址，写反掩码末段二百五十五。',
        '记口诀：零条带、一镜像、五一块校验、六两块校验、十先镜后条。',
        '看到高读写性能又兼顾冗余，写RAID十先镜后条。看到纯条带无冗余，写RAID零坏一块全丢。',
        '组播地址二二四点零点零点九，端口两万零一十',
    ]
    for t in samples:
        r = m.segment_missing_items(t, [t], [t])
        assert r['ok'] is True, (t, r)

    # 实测真实 ASR 输出（同音字 + R.AID 点号 + 中文数字混写）应通过内容门禁
    t25 = '记口诀：零条带、一镜像、五一块校验、六两块校验、十先镜后条。'
    assert m.segment_missing_items(t25, ['寄口学零条带已净项五一块教宴六两块教宴十先进后条'], [])['ok'] is True
    t29 = '看到高读写性能又兼顾冗余，写RAID十先镜后条。看到纯条带无冗余，写RAID零坏一块全丢。'
    assert m.segment_missing_items(t29, ['看到高读写性能又兼顾荣誉写R.AID时先进后条,看到纯条带无荣誉写R.AID零坏一块全丢。'], [])['ok'] is True
    t15 = '看到配单台目的主机地址，写目的反掩码全零。看到要禁整个网段源地址，写反掩码末段二百五十五。'
    assert m.segment_missing_items(t15, ['看到佩丹台目的主机地址写目的反研码全灵。看到要进整个网段源地址写反研码末段255。'], [])['ok'] is True

    # 真数字错仍拦截：六十四读成164、二十二读成二十、RAID十读成RAID四
    assert m.segment_missing_items('块大小六十四', ['块大小164'], [])['ok'] is False
    assert m.segment_missing_items('端口二十二', ['端口二十'], [])['missingNums'] == ['二十二']
    assert m.segment_missing_items('写RAID十先镜后条', ['写RAID四先镜后条'], [])['ok'] is False


def test_segment_missing_items_percentage_and_bu_ling_homophone():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')

    # 实测 n13：TTS 正确读“百分之五十”，Whisper 回写 50%；裸“百”是百分比词素不是独立数字，不得误报
    ok = m.segment_missing_items('看到问曼彻斯特编码效率，写百分之五十可自同步。', ['看到问曼彻斯特编码效率写50%可自同步'], [])
    assert ok['ok'] is True, ok
    assert m.segment_missing_items('写百分之一百', ['写100%'], [])['ok'] is True
    # 真百分比错仍拦截：五十读成六十
    bad = m.segment_missing_items('写百分之五十', ['写60%'], [])
    assert bad['ok'] is False and '五十' in bad['missingNums']
    # 带数字的百/千/万照常校验，不受裸单位豁免影响
    assert m.segment_missing_items('两千到两千九百九十九', ['两千到两千九百九十八'], [])['ok'] is False
    assert m.segment_missing_items('反掩码末段二百五十五', ['反掩码末段255'], [])['ok'] is True

    # 实测 n13：补零被听成“捕灵/补灵”，同音归一须覆盖补/捕语境
    ok2 = m.segment_missing_items('循环冗余校验CRC在信息位末尾补零，补零个数就是生成多项式最高次幂',
                                  ['循环戎于教宴CRC在信息位莫为捕灵捕灵个数就是生成多项式最高次密'], [])
    assert ok2['ok'] is True, ok2
    assert m.segment_missing_items('末尾补零', ['末尾补灵'], [])['ok'] is True
    # 非数字语境的“灵”不得归一（避免 phantom 零放行真缺失）
    assert m.segment_missing_items('末尾补零', ['末尾补充灵感'], [])['ok'] is False
    # 原有“全灵”归一仍有效
    assert m.segment_missing_items('反掩码全零', ['反掩码全灵'], [])['ok'] is True


def test_tts_input_text_spaces_word_read_acronyms():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')
    t = m.tts_input_text('做VLAN终结，常用REST风格；选DRAM做主存、SRAM做缓存，FIFO与LRU，PERT三点估算，QUIC协议。')
    for spaced in ('V L A N', 'R E S T', 'D R A M', 'S R A M', 'F I F O', 'L R U', 'P E R T', 'Q U I C'):
        assert spaced in t, (spaced, t)
    for word in ('VLAN', 'REST', 'DRAM', 'SRAM', 'FIFO', 'LRU', 'PERT', 'QUIC'):
        assert word not in t, (word, t)
    # 边界保护：长词内部不拆
    assert m.tts_input_text('VLANIF与RESTful及BIKE') == 'VLANIF与RESTful及BIKE'
    # 口播字数统计不受拆读空格影响
    import sys
    from importlib import import_module
    sp = str(ROOT / 'scripts')
    if sp not in sys.path:
        sys.path.insert(0, sp)
    am = import_module('audio_metrics')
    src = '做VLAN终结常用REST风格'
    assert am.syllable_count(m.tts_input_text(src)) == am.syllable_count(src)


def test_segment_missing_items_mixed_case_protocol_not_false_acronym():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')

    # 实测 n16 段26：讲稿“IPv六”被提取器抓出 IP，但 ASR 回写 IPv6 里 P 后紧跟 v，边界拒绝→误报缺 IP。
    # IPv6 是混合大小写协议名（同 OpenFlow/WiFi），不当独立缩写校验；NS 仍须校验。
    t = '看到重复地址检测的报文，写NS邻居请求报文。看到IPv六网络取消广播，写邻居发现改用组播。'
    asr = '看到重复地址检测的报文,写NS0G请求报文,看到IPv6网络取消广播,写0G发现改用主播。'
    r = m.segment_missing_items(t, [asr], [])
    assert r['ok'] is True, r
    # 全大写 IPV 仍按缩写校验：IPv6 含 I-P-V 放行，缺 V 拦截
    assert m.segment_missing_items('IPV六网络', ['IPv6网络'], [])['ok'] is True
    assert m.segment_missing_items('IPV六网络', ['IP六网络'], [])['ok'] is False
    # 独立 IP 仍须校验，不能被 IPv6 里的 IP 子串冒充放行
    bad = m.segment_missing_items('配IP地址', ['配IPV6地址'], [])
    assert bad['ok'] is False and 'IP' in bad['missingAcronyms']
    # 混合大小写 IPSec 的极大写串 IPS 后跟小写 e，整体跳过（不泄漏出 IP/IPS）
    assert m.segment_missing_items('用IPSec加密', ['用IPSEC加密'], [])['ok'] is True
    # 恒等不变量对含 IPv六 的文本仍成立
    assert m.segment_missing_items(t, [t], [t])['ok'] is True


def test_rate_stats_relaxes_segment_floor_for_english_vocab():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')
    # n23 专业英语段：小写英文按既定口径不计音节，段级下限须放宽，否则正确音频被误判
    t = 'subnet mask 是子网掩码，default gateway 是默认网关，routing table 是路由表。'
    syl, rate, ok = m.rate_stats_for_duration(8.86, t)
    assert syl == 14 and ok is True, (syl, rate, ok)
    # 纯中文段下限 115 不变
    assert m.rate_stats_for_duration(10.0, '一二三四五六七八九十' * 2)[2] is True   # rate 120
    assert m.rate_stats_for_duration(20.0, '一二三四五六七八九十' * 2)[2] is False  # rate 60
    # 英文段近静音仍拦截
    assert m.rate_stats_for_duration(40.0, t)[2] is False  # rate ~21


def test_tts_input_text_spaces_evpn_and_lora():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')
    t = m.tts_input_text('EVPN做控制面分发MAC，LORA用非授权频谱。')
    assert 'E V P N' in t and 'L O R A' in t
    assert 'EVPN' not in t and 'LORA' not in t
    # MAC 已验证可读，不拆；边界保护
    assert 'MAC' in t
    assert m.tts_input_text('EVPNX与LORAX') == 'EVPNX与LORAX'


def test_group_items_by_instruct_keeps_batches_homogeneous():
    m = load_mod('audio_qwen_synth', 'scripts/audio_qwen_synth.py')
    items = [
        {'seg_index': 0, 'text': 'a'},
        {'seg_index': 1, 'text': 'b', 'instruct': '重读缩写'},
        {'seg_index': 2, 'text': 'c'},
    ]
    groups = m.group_items_by_instruct(items, '默认语速')
    assert [g[0] for g in groups] == ['默认语速', '重读缩写']
    assert [[x['seg_index'] for x in g[1]] for g in groups] == [[0, 2], [1]]


def test_tts_input_text_and_rate_stats():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')
    t = m.tts_input_text('发邮件SMTP二十五，DHCP与OSPF正常。')
    assert 'S M T P' in t and 'SMTP' not in t
    assert 'DHCP' in t and 'OSPF' in t
    # 空格不改变口播字数统计
    from importlib import import_module
    sys_path_added = str(ROOT / 'scripts')
    import sys
    if sys_path_added not in sys.path:
        sys.path.insert(0, sys_path_added)
    am = import_module('audio_metrics')
    assert am.syllable_count(t) == am.syllable_count('发邮件SMTP二十五，DHCP与OSPF正常。')

    syl, rate, ok = m.rate_stats_for_duration(10.0, '一二三四五六七八九十' * 2)
    assert syl == 20 and rate == 120.0 and ok is True
    _, fast_rate, fast_ok = m.rate_stats_for_duration(2.0, '一二三四五六七八九十' * 2)
    assert fast_rate == 600.0 and fast_ok is False


def test_target_duration_and_spec_validator():
    m = load_mod('build_audio_qwen', 'scripts/build_audio_qwen.py')
    assert m.target_duration_for_syllables(1510) == pytest.approx(423.36, abs=0.1)
    assert m.target_duration_for_syllables(1200) == 400.0
    assert m.target_duration_for_syllables(2000) == 444.0

    v = load_mod('validate_audio_spec', 'scripts/validate_audio_spec.py')
    plan = json.loads((ROOT / 'scripts/audio_plan_23.json').read_text(encoding='utf-8'))
    valid = json.loads((ROOT / 'scripts/audio_specs/n01.json').read_text(encoding='utf-8'))
    errs = v.check_spec_against_plan(valid, plan)
    assert errs == [], errs

    bad_dig = json.loads(json.dumps(valid, ensure_ascii=False))
    bad_dig['blocks'][0]['body'] += '端口443。'
    errs_d = v.check_spec_against_plan(bad_dig, plan)
    assert any('阿拉伯数字' in e for e in errs_d)

    bad_pts = json.loads(json.dumps(valid, ensure_ascii=False))
    bad_pts['points'][0] = 'P-NET-ARP'
    assert v.check_spec_against_plan(bad_pts, plan) != []
