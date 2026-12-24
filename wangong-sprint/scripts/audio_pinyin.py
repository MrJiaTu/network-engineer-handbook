# -*- coding: utf-8 -*-
"""拼音音节比对（忽略声调与数字格式），用于衡量 TTS 实际发音音节完整度；pypinyin 按需导入。"""
import difflib
import re
import sys
from pathlib import Path

_SCRIPTS = str(Path(__file__).resolve().parent)
if _SCRIPTS not in sys.path:
    sys.path.insert(0, _SCRIPTS)

from audio_text_norm import expand_arabic_to_cn  # noqa: E402


def pinyin_syllables(text):
    from pypinyin import Style, lazy_pinyin
    t = expand_arabic_to_cn(text or '')
    t = re.sub(r'[A-Z]{2,}', lambda m: ' '.join(ch for ch in m.group(0)), t)
    out = []
    for tok in lazy_pinyin(t, style=Style.NORMAL):
        low = tok.strip().lower()
        if re.fullmatch(r'[a-z]+', low):
            out.append(low)
    return out


def pinyin_similarity(script, asr_text):
    s = pinyin_syllables(script)
    a = pinyin_syllables(asr_text)
    if not s and not a:
        return 100.0
    if not s or not a:
        return 0.0
    return round(difflib.SequenceMatcher(None, s, a, autojunk=False).ratio() * 100, 2)
