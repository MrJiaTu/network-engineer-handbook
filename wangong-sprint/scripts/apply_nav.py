#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""给一个已生成的 HTML 注入页内分页导航（幂等，重复运行不会叠加）。

    python scripts/apply_nav.py 临考大纲-科一-2026-10-24.html
"""
import io
import re
import sys

from nav_embed import NAV_CSS, NAV_JS

CSS_BEG, CSS_END = "/*NAV-CSS*/", "/*END-NAV-CSS*/"
JS_BEG, JS_END = "/*NAV-JS*/", "/*END-NAV-JS*/"


def strip_legacy(html):
    """清掉早期版本（无标记）注入的导航，避免重复叠加。"""
    if CSS_BEG in html:
        return html
    n = 0
    new = re.sub(r"#nav\{position:sticky.*?</style>", "</style>", html, count=1, flags=re.S)
    n += (new != html); html = new
    new = re.sub(r"<script>\s*\(function\(\)\{[\s\S]*?querySelector\('main'\)[\s\S]*?</script>(\s*</body>)",
                 r"\1", html, count=1)
    n += (new != html); html = new
    if n:
        print("  legacy nav stripped")
    return html


def apply(path):
    html = io.open(path, encoding="utf-8").read()
    html = strip_legacy(html)
    css = "%s\n%s\n%s" % (CSS_BEG, NAV_CSS, CSS_END)
    js = "%s\n%s\n%s" % (JS_BEG, NAV_JS, JS_END)
    if CSS_BEG in html and JS_BEG in html:          # 已注入 → 原地替换（脚本更新后可重跑）
        html = re.sub(re.escape(CSS_BEG) + r".*?" + re.escape(CSS_END), lambda m: css, html, flags=re.S)
        html = re.sub(re.escape(JS_BEG) + r".*?" + re.escape(JS_END), lambda m: js, html, flags=re.S)
        mode = "refreshed"
    else:
        if "</style>" not in html or "</body>" not in html:
            print("skip (not a full html doc):", path)
            return
        html = html.replace("</style>", css + "\n</style>", 1)
        html = html.replace("</body>", "<script>" + js + "</script>\n</body>", 1)
        mode = "nav applied"
    io.open(path, "w", encoding="utf-8").write(html)
    print(mode + ":", path, len(html), "bytes")


if __name__ == "__main__":
    for p in sys.argv[1:]:
        apply(p)
