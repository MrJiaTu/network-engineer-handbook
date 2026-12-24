# -*- coding: utf-8 -*-
"""口播字数归一化：把 ASR 回写的阿拉伯数字按中文数值/小数读法展开后再比字数偏差，消除“256 vs 二百五十六”格式误差。纯标准库。"""
import re
import sys
from pathlib import Path

_SCRIPTS = str(Path(__file__).resolve().parent)
if _SCRIPTS not in sys.path:
    sys.path.insert(0, _SCRIPTS)

from audio_metrics import normalize_for_count, syllable_count  # noqa: E402

DIG = '零一二三四五六七八九'
_SMALL_UNITS = ((1000, '千'), (100, '百'), (10, '十'), (1, ''))


def _four(n, short_ten=True):
    out = []
    zero_pending = False
    for unit, name in _SMALL_UNITS:
        d = (n // unit) % 10
        if d == 0:
            if out:
                zero_pending = True
        else:
            if zero_pending:
                out.append('零')
                zero_pending = False
            if not (unit == 10 and d == 1 and not out and short_ten):
                out.append(DIG[d])
            out.append(name)
    return ''.join(out)


def int_to_cn(n):
    n = int(n)
    if n < 0:
        raise ValueError(f'int_to_cn 只接受非负整数: {n}')
    if n == 0:
        return '零'
    groups = []
    while n:
        groups.append(n % 10000)
        n //= 10000
    names = ('', '万', '亿', '万亿')
    out = ''
    prev_group = None
    for idx in range(len(groups) - 1, -1, -1):
        g = groups[idx]
        if g == 0:
            continue
        sec = _four(g, short_ten=not out) + names[idx]
        if out:
            if prev_group is None or (g < 1000) or (prev_group % 10 == 0):
                if not out.endswith('零'):
                    out += '零'
        out += sec
        prev_group = g
    return out


def _digitwise(s):
    return ''.join(DIG[int(c)] for c in s)


def _repl_dotted(m):
    parts = m.group(0).split('.')
    head = int_to_cn(parts[0])
    tail = [_digitwise(p) for p in parts[1:]]
    return '点'.join([head] + tail)


def expand_arabic_to_cn(text):
    t = (text or '').replace('兩', '两').replace('點', '点')
    t = re.sub(r'两(?=[十百千])', '二', t)
    t = re.sub(r'\d+(?:\.\d+)+', _repl_dotted, t)
    t = re.sub(r'\d+', lambda m: int_to_cn(m.group(0)), t)
    return t


def spoken_char_diff_pct(script, asr_text):
    s = len(normalize_for_count(expand_arabic_to_cn(script)))
    a = len(normalize_for_count(expand_arabic_to_cn(asr_text)))
    if not s:
        return 0.0 if a == 0 else 100.0
    return round(abs(a - s) / s * 100, 2)


def spoken_evaluate_asr(script, asr_text, duration_sec, model_name='faster-whisper-small (int8 cpu)', extra=None):
    s_norm = normalize_for_count(expand_arabic_to_cn(script))
    a_norm = normalize_for_count(expand_arabic_to_cn(asr_text))
    s_raw = len(normalize_for_count(script))
    a_raw = len(normalize_for_count(asr_text))
    raw_diff = round(abs(a_raw - s_raw) / s_raw * 100, 2) if s_raw else (0.0 if not a_raw else 100.0)
    dur = duration_sec or 0.0
    dur_min = dur / 60.0
    diff = round(abs(len(a_norm) - len(s_norm)) / len(s_norm) * 100, 2) if s_norm else (0.0 if not a_norm else 100.0)
    out = {
        'charDiffPct': diff,
        'rawCharDiffPct': raw_diff,
        'scriptChars': len(s_norm),
        'asrChars': len(a_norm),
        'duration': round(dur, 1),
        'syllableRateEst': round(syllable_count(script) / dur_min, 1) if dur_min > 0 else 0,
        'verified': diff <= 3.0,
        'model': model_name,
    }
    if extra:
        out.update(extra)
    return out
