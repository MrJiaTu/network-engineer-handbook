# -*- coding: utf-8 -*-
import json, os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
diag=json.load(open(os.path.join(ROOT,'data','diagnostic.json'),encoding='utf-8'))
base={c['id']:c for c in diag['config']}
extra=[
 dict(id="cfg-dhcp", title="DHCP 全局地址池", points=["P-CASE-DHCP"], level="加练",
  scenario="SW1 作为 DHCP 服务器，为 VLAN 10（192.168.10.0/24，网关 .1，DNS 223.5.5.5）分配地址。",
  tokens=[
   dict(label="全局开启 DHCP", patterns=[r"dhcp\s+enable"]),
   dict(label="创建地址池 vlan10", patterns=[r"ip\s+pool\s+vlan10"]),
   dict(label="配置网段和掩码", patterns=[r"network\s+192\.168\.10\.0\s+mask\s+255\.255\.255\.0"]),
   dict(label="配置网关", patterns=[r"gateway-list\s+192\.168\.10\.1"]),
   dict(label="配置 DNS", patterns=[r"dns-list\s+223\.5\.5\.5"]),
   dict(label="VLANIF 选择全局池", patterns=[r"dhcp\s+select\s+global"]),
  ],
  template=["dhcp enable","ip pool vlan10","network 192.168.10.0 mask 255.255.255.0","gateway-list 192.168.10.1","dns-list 223.5.5.5","quit","interface Vlanif10","dhcp select global"]),
 dict(id="cfg-fw", title="防火墙安全策略", points=["P-CASE-FW"], level="加练",
  scenario="USG 上把 G0/0/1 划入 Trust、G0/0/2 划入 Untrust；允许 Trust 访问 Untrust 的 HTTP，其他默认拒绝。",
  tokens=[
   dict(label="Trust 区域加接口", patterns=[r"firewall\s+zone\s+trust", r"add\s+interface\s+(GigabitEthernet|GE|G)0/0/1"]),
   dict(label="Untrust 区域加接口", patterns=[r"firewall\s+zone\s+untrust", r"add\s+interface\s+(GigabitEthernet|GE|G)0/0/2"]),
   dict(label="安全策略规则", patterns=[r"security-policy", r"rule\s+name\s+\S+"]),
   dict(label="源/目的区域", patterns=[r"source-zone\s+trust", r"destination-zone\s+untrust"]),
   dict(label="服务 HTTP 且放行", patterns=[r"service\s+http", r"action\s+permit"]),
  ],
  template=["firewall zone trust","add interface GigabitEthernet0/0/1","quit","firewall zone untrust","add interface GigabitEthernet0/0/2","quit","security-policy","rule name allow_http","source-zone trust","destination-zone untrust","service http","action permit"]),
 dict(id="cfg-bgp", title="BGP 邻居与宣告", points=["P-CASE-BGP"], level="加练",
  scenario="R1 属于 AS 65001，Router ID 1.1.1.1，与 10.0.0.2（AS 65002）建 eBGP，宣告 192.168.10.0/24。",
  tokens=[
   dict(label="启动 BGP 65001", patterns=[r"bgp\s+65001"]),
   dict(label="配置 Router ID", patterns=[r"router-id\s+1\.1\.1\.1"]),
   dict(label="配置 eBGP 邻居", patterns=[r"peer\s+10\.0\.0\.2\s+as-number\s+65002"]),
   dict(label="宣告网段", patterns=[r"network\s+192\.168\.10\.0\s+(255\.255\.255\.0|24)"]),
  ],
  template=["bgp 65001","router-id 1.1.1.1","peer 10.0.0.2 as-number 65002","network 192.168.10.0 255.255.255.0"]),
]
items=[]
levels={'cfg-vlan':'基础6套','cfg-trunk':'基础6套','cfg-static':'基础6套','cfg-ospf':'基础6套','cfg-acl':'基础6套','cfg-nat':'基础6套'}
for c in diag['config']:
    c=dict(c); c['level']=levels.get(c['id'],'基础6套'); items.append(c)
items+=extra
meta=dict(title="科二案例默写", note="华为 VRP 语法；答案不唯一，token 只检查关键命令。考试以题干要求为准。", total=len(items))
with open(os.path.join(ROOT,'data','cases.json'),'w',encoding='utf-8',newline='\n') as f:
    json.dump(dict(meta=meta,items=items),f,ensure_ascii=False,indent=1)
print('cases',len(items),'tokens',sum(len(c['tokens']) for c in items))
