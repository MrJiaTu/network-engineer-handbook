#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把临考大纲 Markdown 转成带薄弱点配色的单文件 HTML（自包含，手机可直接打开）。

用法：
    python scripts/md2html.py 科一 <配置>
配色依据写在 TIERS 里，来源是 2026-10-21 摸底与 knowledge.json 的 P0/historyWeak 标记；
10-23 的 36 题诊断只给了总分（22/36），没有模块拆解，所以模块级颜色仍是 10-21 口径。
"""
import io
import re
import sys

CSS = """
:root{--bg:#0b1220;--fg:#e6edf3;--dim:#93a1b5;--line:#1e2a3f;
--red:#ff6b6b;--orange:#ffb454;--blue:#6cb6ff;--cyan:#4dd0e1;--gray:#8b98ab;--green:#7ee787}
*{box-sizing:border-box}
body{margin:0;padding:20px 16px 60px;background:var(--bg);color:var(--fg);
font:15px/1.75 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif;overflow-x:hidden}
main{max-width:860px;margin:0 auto;min-width:0}
h1{font-size:22px;margin:0 0 6px;letter-spacing:.5px}
h2{font-size:19px;margin:34px 0 10px;padding-bottom:6px;border-bottom:1px solid var(--line)}
h3{font-size:16.5px;margin:24px 0 8px;padding:8px 12px;border-radius:8px;
border-left:4px solid var(--gray);background:#101a2c}
h3.t-red{border-left-color:var(--red);background:#1a1015}
h3.t-red .h{color:var(--red)}
h3.t-orange{border-left-color:var(--orange);background:#181410}
h3.t-orange .h{color:var(--orange)}
h3.t-blue{border-left-color:var(--blue);background:#0f1626}
h3.t-blue .h{color:var(--blue)}
h3.t-cyan{border-left-color:var(--cyan);background:#0d1a1c}
h3.t-cyan .h{color:var(--cyan)}
h3.t-gray .h{color:var(--gray)}
p{margin:9px 0}
code{background:#16223a;padding:1.5px 5px;border-radius:4px;font-family:ui-monospace,Consolas,monospace;font-size:13.5px}
pre{background:#0a1120;border:1px solid var(--line);border-radius:8px;padding:12px 14px;overflow-x:auto}
pre code{background:none;padding:0;font-size:13.5px;line-height:1.7}
table{border-collapse:collapse;width:100%;margin:12px 0;font-size:13.5px;table-layout:fixed}
.tw{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:12px 0;max-width:100%}
.tw table{margin:0}
th,td{border:1px solid var(--line);padding:7px 9px;text-align:left;vertical-align:top;
word-break:break-word;overflow-wrap:anywhere}
code{overflow-wrap:anywhere}
th{background:#101a2c;color:var(--dim);font-weight:600}
ul,ol{margin:9px 0;padding-left:22px}
li{margin:5px 0}
hr{border:0;border-top:1px solid var(--line);margin:26px 0}
strong{color:#fff}
.w-red{color:var(--red);font-weight:600}
.w-orange{color:var(--orange);font-weight:600}
.w-blue{color:var(--blue);font-weight:600}
.w-cyan{color:var(--cyan);font-weight:600}
.legend{border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin:16px 0 8px;background:#0e1728}
.legend h2{margin:0 0 10px;border:0;font-size:16px}
.legend div{margin:6px 0;font-size:14px}
.dot{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:8px;vertical-align:baseline}
.note{color:var(--dim);font-size:13px}
@media print{body{background:#fff;color:#111}h3,th,pre,table{break-inside:avoid}}
"""

# 模块级配色：t=档位，why=依据（会显示在标题下）
TIERS = {
    "3.1": ("red", "10-21 摸底 0%（数据通信）——今晚必补"),
    "3.2": ("gray", "未单独测过；概念题，分值小"),
    "3.3": ("orange", "10-21 摸底 50%（局域网）；VLAN/STP 单卡 50%"),
    "3.4": ("red", "10-21 摸底 25%（网络互联）；OSPF 0%、ACL/NAT 0%"),
    "3.5": ("orange", "10-21 摸底 67%（安全）；国密/IPSec/防火墙/攻击 历史薄弱卡"),
    "3.6": ("blue", "考纲 P0（Linux/SNMP/RAID），但这次没测到——背表就有分"),
    "3.7": ("cyan", "10-21 摸底 100%，只需保持；5 月曾薄弱"),
    "3.8": ("blue", "未测；纯记忆低垂果实，4~6 分"),
    "3.9": ("cyan", "英语 5 空，目标 3/5，别丢分即可"),
}

# 段内关键词上色（只匹配行首的 **加粗术语**）
KEY = {
    "OSPF": "red", "路由与协议号": "red", "IPv4": "red", "子网速算": "red",
    "ARP": "red", "ICMP": "red", "TCP/UDP": "red", "MPLS": "red", "应用层": "red",
    "奈氏/香农": "red", "复用": "red", "差错控制": "red", "编码调制": "red", "信道/传输": "red",
    "STP 理论": "orange", "VLAN 理论": "orange", "CSMA/CD": "orange", "交换机": "orange",
    "国密": "orange", "对称 vs 非对称": "orange", "数字签名": "orange", "PKI": "orange",
    "IPSec": "orange", "防火墙与检测": "orange", "攻击": "orange",
    "Linux": "blue", "SNMP": "blue", "RAID": "blue", "存储": "blue", "排障方法": "blue",
    "5G 三大场景": "cyan", "SDN": "cyan", "零信任": "cyan", "Wi-Fi 6 四件套": "cyan", "VxLAN": "cyan",
}


def inline(s):
    s = re.sub(r"`([^`]+)`", lambda m: "<code>%s</code>" % esc(m.group(1)), s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    return s


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def color_lead(s):
    """给行首的 **术语** 上档位色。"""
    m = re.match(r"^(\d+\.\s*)?\*\*([^*]+)\*\*(.*)$", s, re.S)
    if not m:
        return s
    pre, term, rest = m.group(1) or "", m.group(2), m.group(3)
    tier = KEY.get(term.strip())
    if not tier:
        return s
    return '%s<span class="w-%s">%s</span>%s' % (pre, tier, term, rest)


def md_to_html(md):
    out, i, lines = [], 0, md.split("\n")
    while i < len(lines):
        ln = lines[i]
        if ln.startswith("```"):
            buf = []
            i += 1
            while i < len(lines) and not lines[i].startswith("```"):
                buf.append(esc(lines[i]))
                i += 1
            i += 1
            out.append("<pre><code>%s</code></pre>" % "\n".join(buf))
            continue
        if re.match(r"^\|", ln):
            rows = []
            while i < len(lines) and re.match(r"^\|", lines[i]):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not re.match(r"^:?-{2,}", cells[0] if cells else "---"):
                    rows.append(cells)
                i += 1
            html = ["<table>"]
            for r, row in enumerate(rows):
                tag = "th" if r == 0 else "td"
                html.append("<tr>%s</tr>" % "".join("<%s>%s</%s>" % (tag, inline(c), tag) for c in row))
            html.append("</table>")
            out.append('<div class="tw">%s</div>' % "".join(html))
            continue
        m = re.match(r"^(#{1,3})\s+(.*)$", ln)
        if m:
            lvl, txt = len(m.group(1)), m.group(2)
            if lvl == 3:
                num = re.match(r"^(\d+\.\d+)", txt)
                tier, why = TIERS.get(num.group(1), ("gray", "")) if num else ("gray", "")
                badge = '<div class="note">%s</div>' % why if why else ""
                out.append('<h3 class="t-%s"><span class="h">%s</span></h3>%s' % (tier, inline(txt), badge))
            elif lvl == 2:
                out.append("<h2>%s</h2>" % inline(txt))
            else:
                out.append("<h1>%s</h1>" % inline(txt))
            i += 1
            continue
        if ln.strip() == "---":
            out.append("<hr>")
            i += 1
            continue
        if re.match(r"^\s*\d+\.\s+", ln):
            items = []
            while i < len(lines) and re.match(r"^\s*\d+\.\s+", lines[i]):
                items.append(color_lead(re.sub(r"^\s*\d+\.\s+", "", lines[i])))
                i += 1
            out.append("<ol>%s</ol>" % "".join("<li>%s</li>" % inline(x) for x in items))
            continue
        if re.match(r"^\s*[-*]\s+", ln):
            items = []
            while i < len(lines) and re.match(r"^\s*[-*]\s+", lines[i]):
                items.append(re.sub(r"^\s*[-*]\s+", "", lines[i]))
                i += 1
            out.append("<ul>%s</ul>" % "".join("<li>%s</li>" % inline(color_lead(x)) for x in items))
            continue
        if ln.strip():
            out.append("<p>%s</p>" % inline(color_lead(ln)))
        i += 1
    return "\n".join(out)


LEGEND = """
<div class="legend">
<h2>颜色怎么看（先读这一段）</h2>
<div><span class="dot" style="background:var(--red)"></span><strong>红 · 今晚必补</strong>——实测 0%~25%，不补就是纯丢分</div>
<div><span class="dot" style="background:var(--orange)"></span><strong>橙 · 半熟</strong>——实测 50%~67%，背口诀就能推到 80%</div>
<div><span class="dot" style="background:var(--blue)"></span><strong>蓝 · 没测过的 P0</strong>——考纲重点但这次诊断没覆盖，背表就有分，性价比最高</div>
<div><span class="dot" style="background:var(--cyan)"></span><strong>青 · 已掌握，保持</strong>——实测 100% 或只需过一遍，别投时间</div>
<div><span class="dot" style="background:var(--gray)"></span><strong>灰 · 常规</strong>——分值小或未单独测，考前扫一眼</div>
<div class="note">依据：2026-10-21 12 题摸底（数据通信 0%、网络互联 25%、局域网 50%、安全 67%、VLAN/STP 50%、OSPF 0%、ACL/NAT 0%、新技术 100%）+ 冲刺台 92 考点里的 30 个 P0 与历史薄弱标记。<strong>你今天 15:36 的 36 题诊断只给了总分 22/36（估 46/75），没给模块拆解</strong>，所以模块颜色仍是 10-21 口径；若报告页里某块已经变绿，把那块时间挪给科二命令。</div>
</div>
"""

if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    md = io.open(src, encoding="utf-8").read()
    body = md_to_html(md)
    title = re.search(r"^#\s+(.*)$", md, re.M).group(1)
    html = ("<!DOCTYPE html><html lang='zh-CN'><head><meta charset='utf-8'>"
            "<meta name='viewport' content='width=device-width,initial-scale=1'>"
            "<title>%s</title><style>%s</style></head><body><main>%s</main></body></html>"
            % (esc(title), CSS, body.replace("<h1>", "<h1>", 1)))
    # 图例插在第一个 h2 之前
    html = html.replace("<hr>", LEGEND + "<hr>", 1)
    io.open(dst, "w", encoding="utf-8").write(html)
    print("wrote", dst, len(html), "bytes")
