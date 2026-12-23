# -*- coding: utf-8 -*-
"""音频验收纯函数：字数偏差（硬门槛≤3%）、音节估算、新口径讲稿结构检查。无外部依赖。"""
import re

FORBIDDEN_FILLERS = ('接下来', '我们来看', '非常重要', '总结一下', '这一集', '下面我们来', '话不多说')
PARALLEL_VERBS = (
    '划', '配', '看', '查', '算', '写', '关', '开', '改', '记', '分', '禁', '放', '抓',
    '用', '先', '再', '设', '启', '验', '测', '封', '拆', '选', '找', '删', '加', '掩',
)
OPTION_TOKEN_RE = re.compile(r'(?<![A-Za-z])[A-D](?![A-Za-z])')


def normalize_for_count(text):
    return ''.join(ch.lower() for ch in (text or '') if ('\u4e00' <= ch <= '\u9fff') or ch.isalnum())


def char_diff_pct(script, asr_text):
    s = len(normalize_for_count(script))
    a = len(normalize_for_count(asr_text))
    if not s:
        return 0.0 if a == 0 else 100.0
    return round(abs(a - s) / s * 100, 2)


def syllable_count(text):
    """音节估算：汉字数 + 阿拉伯数字字符数 + 大写拉丁字母数（OSPF/VLAN 等逐字母读）。"""
    n = 0
    for ch in text or '':
        if '\u4e00' <= ch <= '\u9fff':
            n += 1
        elif '0' <= ch <= '9':
            n += 1
        elif 'A' <= ch <= 'Z':
            n += 1
    return n


def script_profile(text):
    fillers = [w for w in FORBIDDEN_FILLERS if w in (text or '')]
    opts = OPTION_TOKEN_RE.findall(text or '')
    has_opt_word = bool(re.search(r'选项\s*[A-DＡＢＣＤ]|(?:^|[\s，。；、：:（(])[A-D]\s*[、．.]|(?:选|是)\s*[A-D]\s*还是\s*(?:选)?\s*[A-D]', text or ''))
    return {
        'normChars': len(normalize_for_count(text)),
        'hanChars': len(re.findall(r'[\u4e00-\u9fff]', text or '')),
        'syllables': syllable_count(text or ''),
        'fillersFound': fillers,
        'standaloneOptionTokens': sorted(set(opts)),
        'optionMention': has_opt_word,
    }


def _clean_len(s):
    return len(re.sub(r'[^\w]', '', s or ''))


def audit_new_script_structure(ep):
    errors = []
    blocks = ep.get('blocks') or []
    intro = ep.get('intro') or ''
    full_text = intro + ''.join(
        b.get('name', '') + b.get('analogy', '') + b.get('counter', '') + b.get('parallel', '') + b.get('body', '') + ''.join(b.get('triggers') or [])
        for b in blocks
    )

    if len(blocks) != 4:
        errors.append(f'考点块数须为 4，实际 {len(blocks)}')

    prof = script_profile(full_text)
    for f in prof['fillersFound']:
        errors.append(f'filler 禁废话词出现: {f}')
    if prof['optionMention']:
        errors.append(f'option 选项自测或孤立 A-D 字母出现: {prof["standaloneOptionTokens"]}')

    if not intro.strip() or _clean_len(intro) > 48:
        errors.append(f'报幕 intro 须为非空且 ≤48 字（当前 {_clean_len(intro)}）')

    for i, b in enumerate(blocks, 1):
        tag = f'第{i}块({b.get("name", "")})'
        if '像' not in b.get('analogy', ''):
            errors.append(f'{tag} 缺具象类比句（含“像”）')
        c = b.get('counter', '')
        if '不是' not in c or '而是' not in c:
            errors.append(f'{tag} 缺反直觉句（不是…而是…）')
        parts = [p for p in re.split(r'[，,；;。]', b.get('parallel', '')) if p.strip()]
        if len(parts) != 2:
            errors.append(f'{tag} parallel 对称句须为两句，实际 {len(parts)}')
        else:
            lens = [_clean_len(p) for p in parts]
            for p, ln in zip(parts, lens):
                if ln > 15 or ln < 4:
                    errors.append(f'{tag} parallel 对称句每句须 4–15 字，实际 {ln}: {p}')
                if p.strip()[0] not in PARALLEL_VERBS:
                    errors.append(f'{tag} parallel 对称句须动词开头，首字 {p.strip()[0]}')
            if abs(lens[0] - lens[1]) > 2:
                errors.append(f'{tag} parallel 对称句字数不对仗: {lens}')
        tr = b.get('triggers') or []
        if not tr:
            errors.append(f'{tag} 缺触发词判定句 triggers')
        for s in tr:
            if '看到' not in s or ('选' not in s and '写' not in s):
                errors.append(f'{tag} trigger 非“看到…选/写…”句式: {s}')
                continue
            idx_x = s.find('看到')
            idx_xuan = s.find('选', idx_x)
            idx_xie = s.find('写', idx_x)
            idxs = [i for i in (idx_xuan, idx_xie) if i > 0]
            if idxs:
                ans = s[min(idxs) + 1:]
                if _clean_len(ans) > 28 or _clean_len(ans) == 0:
                    errors.append(f'{tag} trigger 答案超 28 字或为空（{_clean_len(ans)}字）: {s}')

    return {
        'ok': len(errors) == 0,
        'errors': errors,
        'scriptChars': len(normalize_for_count(full_text)),
        'syllablesEst': syllable_count(full_text),
        'blockCount': len(blocks),
    }


def evaluate_asr(script, asr_text, duration_sec, model_name='faster-whisper-small', extra=None):
    s_norm = normalize_for_count(script)
    a_norm = normalize_for_count(asr_text)
    sc, ac = len(s_norm), len(a_norm)
    diff = round(abs(ac - sc) / sc * 100, 2) if sc else (0.0 if not ac else 100.0)
    dur_min = (duration_sec or 0) / 60.0
    out = {
        'charDiffPct': diff,
        'scriptChars': sc,
        'asrChars': ac,
        'duration': round(duration_sec or 0, 1),
        'syllableRateEst': round(syllable_count(script) / dur_min, 1) if dur_min > 0 else 0,
        'verified': bool(diff <= 3.0),
        'model': model_name,
    }
    if extra:
        out.update(extra)
    return out
