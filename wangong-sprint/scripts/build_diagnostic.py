# -*- coding: utf-8 -*-
"""水平诊断构建：quick 12 / full 36 仅从正式科一单选(kind=mcq, subject=1)确定性抽样。"""
import collections
import json
import os
import random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

FULL_QUOTA = {
    'M-NET': 8, 'M-SEC': 5, 'M-LAN': 4, 'M-CS': 4, 'M-MGMT': 3, 'M-NEW': 3,
    'M-COMM': 2, 'M-SE': 2, 'M-ARCH': 2, 'M-WAN': 2, 'M-IP': 1,
}
QUICK_QUOTA = {'M-NET': 4, 'M-SEC': 3, 'M-LAN': 2, 'M-NEW': 2, 'M-COMM': 1}


def _pick_by_quota(pool, quota, seed):
    by_mod = collections.defaultdict(list)
    for q in sorted(pool, key=lambda x: x['id']):
        by_mod[q['module']].append(q)
    picked = []
    used = set()
    for idx, (mid, n) in enumerate(quota.items()):
        cand = list(by_mod[mid])
        random.Random(seed + idx * 97).shuffle(cand)
        take = [q for q in cand if q['id'] not in used][:n]
        picked.extend(take)
        used.update(q['id'] for q in take)
    total_want = sum(quota.values())
    if len(picked) < total_want:
        rest = [q for q in sorted(pool, key=lambda x: x['id']) if q['id'] not in used]
        random.Random(seed + 999).shuffle(rest)
        for q in rest:
            if len(picked) >= total_want:
                break
            picked.append(q)
            used.add(q['id'])
    assert len(picked) == total_want, (len(picked), total_want)
    return [q['id'] for q in picked]


config=[
 dict(id="cfg-vlan", title="VLAN 与接入端口", points=["P-CASE-VLAN"], scenario="SW1 上创建 VLAN 10，把 GigabitEthernet0/0/1 配成 access 口并加入 VLAN 10。",
  tokens=[
   dict(label="进入系统视图", patterns=[r"system-view"]),
   dict(label="创建 VLAN 10", patterns=[r"vlan\s+10"]),
   dict(label="进入接口 G0/0/1", patterns=[r"interface\s+(GigabitEthernet|GE|G)0/0/1"]),
   dict(label="端口类型 access", patterns=[r"port\s+link-type\s+access"]),
   dict(label="加入 VLAN 10", patterns=[r"port\s+default\s+vlan\s+10"]),
  ],
  template=["system-view","vlan 10","quit","interface GigabitEthernet0/0/1","port link-type access","port default vlan 10"]),
 dict(id="cfg-trunk", title="Trunk 放行 VLAN", points=["P-CASE-VLAN"], scenario="把 SW1 的 GigabitEthernet0/0/24 配成 Trunk，允许 VLAN 10 和 20 通过（PVID 保持默认）。",
  tokens=[
   dict(label="进入接口 G0/0/24", patterns=[r"interface\s+(GigabitEthernet|GE|G)0/0/24"]),
   dict(label="端口类型 trunk", patterns=[r"port\s+link-type\s+trunk"]),
   dict(label="放行 VLAN 10 20", patterns=[r"port\s+trunk\s+allow-pass\s+vlan\s+(10\s+20|20\s+10|10\s+to\s+20)"]),
  ],
  template=["interface GigabitEthernet0/0/24","port link-type trunk","port trunk allow-pass vlan 10 20"]),
 dict(id="cfg-static", title="静态路由", points=["P-CASE-STATIC"], scenario="R1 要访问 192.168.20.0/24，下一跳是 10.0.0.2，写一条静态路由。",
  tokens=[
   dict(label="目的网段+掩码+下一跳", patterns=[r"ip\s+route-static\s+192\.168\.20\.0\s+(255\.255\.255\.0|24)\s+10\.0\.0\.2"]),
  ],
  template=["ip route-static 192.168.20.0 255.255.255.0 10.0.0.2"]),
 dict(id="cfg-ospf", title="OSPF 区域 0 宣告", points=["P-CASE-OSPF"], scenario="R1 运行 OSPF 进程 1，Router ID 1.1.1.1，在 area 0 宣告 10.0.0.0/24 和 192.168.10.0/24。",
  tokens=[
   dict(label="启动 OSPF 1 并配 RID", patterns=[r"ospf\s+1\s+router-id\s+1\.1\.1\.1"]),
   dict(label="进入 area 0", patterns=[r"area\s+0"]),
   dict(label="宣告 10.0.0.0/24", patterns=[r"network\s+10\.0\.0\.0\s+0\.0\.0\.255"]),
   dict(label="宣告 192.168.10.0/24", patterns=[r"network\s+192\.168\.10\.0\s+0\.0\.0\.255"]),
  ],
  template=["ospf 1 router-id 1.1.1.1","area 0","network 10.0.0.0 0.0.0.255","network 192.168.10.0 0.0.0.255"]),
 dict(id="cfg-acl", title="高级 ACL 拒绝 Web", points=["P-CASE-ACL"], scenario="用高级 ACL 3000 拒绝 192.168.1.0/24 访问 10.0.0.10 的 TCP 80，其他流量放行。",
  tokens=[
   dict(label="创建 ACL 3000", patterns=[r"acl\s+(number\s+)?3000"]),
   dict(label="拒绝 TCP 80", patterns=[r"rule\s+\d+\s+deny\s+tcp\s+source\s+192\.168\.1\.0\s+0\.0\.0\.255\s+destination\s+10\.0\.0\.10\s+0\s+destination-port\s+eq\s+80"]),
   dict(label="放行其他 IP", patterns=[r"rule\s+\d+\s+permit\s+ip"]),
  ],
  template=["acl number 3000","rule 5 deny tcp source 192.168.1.0 0.0.0.255 destination 10.0.0.10 0 destination-port eq 80","rule 10 permit ip"]),
 dict(id="cfg-nat", title="NAPT 与 NAT Server", points=["P-CASE-NAT"], scenario="内网 192.168.1.0/24 通过 G0/0/1 的 NAPT 上网；同时把公网 202.1.1.10:80 映射到内网 192.168.1.10:80。",
  tokens=[
   dict(label="ACL 放行内网", patterns=[r"acl\s+(number\s+)?2000", r"rule\s+\d+\s+permit\s+source\s+192\.168\.1\.0\s+0\.0\.0\.255"]),
   dict(label="接口启用 NAPT", patterns=[r"nat\s+outbound\s+2000"]),
   dict(label="NAT Server 映射", patterns=[r"nat\s+server\s+protocol\s+tcp\s+global\s+202\.1\.1\.10\s+80\s+inside\s+192\.168\.1\.10\s+80"]),
  ],
  template=["acl number 2000","rule 5 permit source 192.168.1.0 0.0.0.255","interface GigabitEthernet0/0/1","nat outbound 2000","nat server protocol tcp global 202.1.1.10 80 inside 192.168.1.10 80"]),
]

prescriptions={
 "SEC": dict(id="rx-sec", title="网络安全：先把送分题锁死", why="5 月历史 0%，且本科目约 5~8 题；密码学/防火墙/攻击是高频且题型稳定。",
   actions=["背 2双3散4对齐；AH 51 认证、ESP 50 加密；IKE 500/4500","防火墙区域 Trust 85 / Untrust 5 / DMZ 50，策略五要素","刷安全 20 题；错题口头复述原因","听正课 n05 / n06 对应考点块（每块约 1.7 分钟）"], minutes=40, audio=["n05","n06"]),
 "LAN": dict(id="rx-lan", title="VLAN/STP：用一张图串起来", why="5 月 VLAN/STP 33%，且是科一和科二共同高频。",
   actions=["画 Access/Trunk 收发光标签规则图","背根桥选举：优先级+MAC 最小；P/A 秒收敛、边缘端口","默写 VLAN + Trunk 配置各 1 遍","刷 VLAN/STP 20 题；听正课 n02 与 n03"], minutes=40, audio=["n02","n03"]),
 "NET": dict(id="rx-net", title="网络互联：子网+OSPF+ACL/NAT 三件套", why="占比最高（约 20~25 题），你的 OSPF 诊断 0%、ACL/NAT 0%。",
   actions=["子网速算 10 题：块大小=256-掩码末字节","OSPF：7 状态、DR 选举、Type3/5/7、Hello 10/Dead 40","ACL：2千基本/3千高级、末尾隐含 deny；NAT：NAPT vs Server","刷 30 题；听正课 n02/n03/n04 对应考点块"], minutes=60, audio=["n02","n03","n04"]),
 "NEW": dict(id="rx-new", title="新技术：只背三句话+三组关键词", why="5 月 0%，但题目多是概念判断，投入产出比高。",
   actions=["SDN：控转分离、北向 REST、南向 OpenFlow","5G：大低多（eMBB/uRLLC/mMTC）+ 切片","零信任：永不信任、始终验证、最小权限；Wi-Fi6：OFDMA/MU-MIMO/着色/TWT","刷 15 题；听正课 n08 与 n06 零信任块"], minutes=25, audio=["n08","n06"]),
 "COMM": dict(id="rx-comm", title="数据通信：两个公式+一个海明", why="5 月 50%，公式题会了就是满分。",
   actions=["奈氏 C=2Wlog2M；香农 C=Wlog2(1+S/N)；30dB=1000","海明 2^r ≥ k+r+1；CRC 模 2 除法","刷 12 题；听正课 n13"], minutes=25, audio=["n13"]),
 "MGMT": dict(id="rx-mgmt", title="管理/存储：背表比理解快", why="RAID、SNMP、Linux 命令都是稳定送分题。",
   actions=["RAID 0/1/5/6/10 一张表：最少盘数、容量、容错","SNMP 161/162、v3 安全；Linux 权限与目录","刷 15 题；听正课 n07"], minutes=25, audio=["n07"]),
 "CS": dict(id="rx-cs", title="计算机基础：公式+概念两头抓", why="约 9~12 题，流水线/可靠性/Cache 是计算高频。",
   actions=["流水线=(k+n-1)×max段；可靠性串乘并补","Cache 按块、32 位地址 4GB；进程三态/死锁四条件","刷 15 题；听正课 n09 / n10"], minutes=25, audio=["n09","n10"]),
 "CASE": dict(id="rx-case", title="科二：6 大套路必须能默写", why="案例题不会写命令，科一再高也可能单科不过；两科必须同次 45+。",
   actions=["VLAN / Trunk / 静态路由 / OSPF / ACL / NAPT 各默写 1 遍","每题先写“目的+关键命令”，再补全参数","用案例模考限时 30 分钟；听正课 n03 / n04 / n08 配置块"], minutes=45, audio=["n03","n04","n08"]),
 "DEFAULT": dict(id="rx-default", title="保持手感：高频+错题+案例", why="当前没有明显塌陷模块，重点是把已会变成考场得分。",
   actions=["每天 20 题高频 + 错题重刷","6 大配置套路每天 2 套","听正课 n01 高频主干（IP/路由/TCP/应用）"], minutes=30, audio=["n01"]),
}

def build_diagnostic(root=ROOT, data_dir=None, write=True):
    root = os.fspath(root)
    data_dir = os.fspath(data_dir or os.path.join(root, 'data'))
    knw = json.load(open(os.path.join(root, 'data', 'knowledge.json'), encoding='utf-8'))
    mods = {m['id']: m for m in knw['modules']}
    items = json.load(open(os.path.join(data_dir, 'questions.json'), encoding='utf-8'))['items']
    qs = {q['id']: q for q in items}
    s1_mcq = [
        q for q in items
        if q.get('kind') == 'mcq' and q.get('subject') == 1 and q.get('module') in mods
        and mods[q['module']]['subject'] == 1 and not q['point'].startswith('P-CASE')
    ]

    full = _pick_by_quota(s1_mcq, FULL_QUOTA, 20261223)
    high_pool = [q for q in s1_mcq if q.get('freq') == '高频']
    quick = _pick_by_quota(high_pool if len(high_pool) >= 12 else s1_mcq, QUICK_QUOTA, 20261020)

    assert len(full) == 36 and len(set(full)) == 36
    assert len(quick) == 12 and len(set(quick)) == 12
    for qid in quick + full:
        assert qs[qid]['kind'] == 'mcq' and qs[qid]['subject'] == 1 and not qid.startswith('G-')

    data = dict(
        meta=dict(
            title="网络工程师中级 · 真实水平诊断",
            quickMinutes=10, fullMinutes=28, configMinutes=12,
            examDate="2026-10-24T14:30:00+08:00",
            passLine=45, fullScore=75,
            note="quick 12 题 / full 36 题均仅从正式科一单选按模块配额确定性抽样（不含速记卡与科二题）；估分为样本比例折算，误差约 ±6~8 分。",
            bands=[
                dict(min=66, label="稳过区", desc="按这个状态，科一有较大概率 45+；继续保高频与案例。"),
                dict(min=56, label="临界偏稳", desc="接近或超过 45 线，继续把 P0 考点和案例默写补上。"),
                dict(min=45, label="危险区", desc="基础题能拿一部分，但薄弱模块会拖分；优先攻 P0。"),
                dict(min=0, label="高风险区", desc="先不要铺开，按“45 分保底”路线：高频+案例套路。"),
            ],
            targets=dict(high=0.8, mid=0.65, low=0.5),
        ),
        quickIds=quick,
        fullIds=full,
        config=config,
        prescriptions=prescriptions,
    )
    if write:
        os.makedirs(data_dir, exist_ok=True)
        with open(os.path.join(data_dir, 'diagnostic.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
    return data


if __name__ == '__main__':
    out = build_diagnostic()
    print('written diagnostic', len(out['fullIds']), 'full', len(out['quickIds']), 'quick')
