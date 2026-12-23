# -*- coding: utf-8 -*-
"""兼容包装：旧的题库重建脚本已废弃，统一委托 build_questions.py。"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from build_questions import build_bank  # noqa: E402

if __name__ == '__main__':
    out = build_bank(ROOT, os.path.join(ROOT, 'data'), write=True)
    print('delegated to build_questions.py:', out['meta']['note'])
