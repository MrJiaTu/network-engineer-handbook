# -*- coding: utf-8 -*-
"""定位上游 web-app/bank 目录：支持独立目录并列 repo/、项目作为仓库子目录、显式指定三种方式。"""
from pathlib import Path


def find_bank_dir(root, explicit=None):
    if explicit is not None:
        p = Path(explicit).resolve()
        if (p / 'questions.json').is_file():
            return p
        raise FileNotFoundError(f'显式指定的题库目录缺少 questions.json: {p}')
    root_p = Path(root).resolve()
    candidates = [
        root_p.parent / 'web-app' / 'bank',        # 项目位于 repo/wangong-sprint（私有仓库子目录）
        root_p.parent / 'repo' / 'web-app' / 'bank',  # 项目与 repo/ 并列（本地开发桌面布局）
    ]
    for c in candidates:
        if (c / 'questions.json').is_file():
            return c
    raise FileNotFoundError(f'未找到上游题库目录（尝试: {", ".join(str(c) for c in candidates)}），请用 bank_dir 参数显式指定')
