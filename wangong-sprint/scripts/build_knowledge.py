# -*- coding: utf-8 -*-
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from kd1 import D1
from kd2 import D2
from kd3 import D3

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from upstream_paths import find_bank_dir
COV = str(find_bank_dir(ROOT) / 'coverage.json')
cov = json.load(open(COV, encoding='utf-8'))
D = {}
D.update(D1); D.update(D2); D.update(D3)

MODULES = [
 dict(id="M-CS", name="计算机系统知识", short="计算机", subject=1, examRange="约9~12题", color="#8EA2FF", group="公共基础", desc="进制/流水线/Cache/可靠性/操作系统/软件工程"),
 dict(id="M-SE", name="系统开发和运行", short="系统开发", subject=1, examRange="约2~4题", color="#A78BFA", group="公共基础", desc="生命周期/开发模型/内聚耦合/项目管理"),
 dict(id="M-IP", name="知识产权与法规", short="法规", subject=1, examRange="约2题", color="#F472B6", group="公共基础", desc="著作权/专利/商标/网络安全法/等保"),
 dict(id="M-ARCH", name="网络体系结构", short="体系结构", subject=1, examRange="约2题", color="#38BDF8", group="网络原理", desc="OSI/TCP-IP/封装/性能指标"),
 dict(id="M-COMM", name="数据通信基础", short="数据通信", subject=1, examRange="约4~6题", color="#22D3EE", group="网络原理", desc="奈氏/香农/编码调制/复用/差错控制"),
 dict(id="M-WAN", name="广域网与接入网", short="广域接入", subject=1, examRange="约2~3题", color="#2DD4BF", group="网络原理", desc="PPP/HDLC/SDH/PON/xDSL/交换方式"),
 dict(id="M-LAN", name="局域网技术", short="局域网", subject=1, examRange="约6~10题", color="#34D399", group="网络原理", desc="以太网/交换机/VLAN/STP/WLAN/布线"),
 dict(id="M-NET", name="网络互联与因特网", short="网络互联", subject=1, examRange="约20~25题", color="#A3E635", group="网络原理", desc="IP/子网/路由/OSPF/BGP/ACL/NAT/TCP/IPv6"),
 dict(id="M-SEC", name="网络安全", short="网络安全", subject=1, examRange="约5~8题", color="#FB923C", group="安全与管理", desc="密码/国密/签名/PKI/IPSec/防火墙/攻击"),
 dict(id="M-MGMT", name="网络管理与规划", short="管理规划", subject=1, examRange="约5~8题", color="#FACC15", group="安全与管理", desc="Linux/SNMP/RAID/存储/排障/规划设计"),
 dict(id="M-NEW", name="网络新技术", short="新技术", subject=1, examRange="约6~8题", color="#F87171", group="安全与管理", desc="5G/SDN/NFV/零信任/Wi-Fi6/云/IoT"),
 dict(id="M-ENG", name="计算机专业英语", short="英语", subject=1, examRange="约5题", color="#C084FC", group="安全与管理", desc="网络与安全术语/完形填空"),
 dict(id="M-CASE-DESIGN", name="网络系统分析与设计", short="规划设计", subject=2, examRange="约20分", color="#60A5FA", group="科二案例", desc="拓扑设计/IP规划/介质/多出口/验收"),
 dict(id="M-CASE-CFG", name="网络设备配置", short="设备配置", subject=2, examRange="约25分", color="#4ADE80", group="科二案例", desc="VLAN/STP/静态/OSPF/BGP/ACL/NAT/DHCP"),
 dict(id="M-CASE-SRV", name="网络服务器配置", short="服务器", subject=2, examRange="约10分", color="#FBBF24", group="科二案例", desc="Linux/Nginx/DNS/DHCP/FTP"),
 dict(id="M-CASE-SEC", name="网络安全配置", short="安全配置", subject=2, examRange="约20分", color="#F97316", group="科二案例", desc="AAA/VPN/防火墙/攻击防护"),
]
MOD = {m['id']: m for m in MODULES}

# 模块级图谱边
MODULE_EDGES = [
 ("M-CS","M-ARCH"),("M-SE","M-ARCH"),("M-IP","M-SEC"),("M-ARCH","M-COMM"),
 ("M-COMM","M-LAN"),("M-ARCH","M-NET"),("M-WAN","M-NET"),("M-LAN","M-NET"),
 ("M-NET","M-SEC"),("M-NET","M-MGMT"),("M-NEW","M-NET"),("M-NEW","M-SEC"),
 ("M-NEW","M-MGMT"),("M-ENG","M-NET"),("M-CASE-DESIGN","M-NET"),("M-CASE-DESIGN","M-LAN"),
 ("M-CASE-CFG","M-LAN"),("M-CASE-CFG","M-NET"),("M-CASE-SRV","M-MGMT"),("M-CASE-SEC","M-SEC"),
]

P0 = set("""P-NET-SUBNET P-NET-OSPF P-NET-ACL P-NET-NAT P-NET-TCP P-NET-IPV4 P-NET-ROUTE-BASIC P-NET-APP
P-LAN-VLAN P-LAN-STP P-SEC-SM P-SEC-IPSEC P-SEC-FW P-SEC-ATTACK P-MGMT-RAID P-MGMT-LINUX P-MGMT-SNMP
P-NEW-SDN P-NEW-5G P-NEW-ZT P-CASE-VLAN P-CASE-OSPF P-CASE-ACL P-CASE-NAT P-CASE-IP P-CASE-FW
P-CASE-DHCP P-CASE-STATIC P-CASE-STP P-CASE-VPN""".split())

WEAK = set("""P-SEC-CRYPTO P-SEC-SM P-SEC-SIGN P-SEC-PKI P-SEC-ATTACK P-SEC-IDS P-SEC-IPSEC P-SEC-FW
P-LAN-VLAN P-LAN-STP P-NET-OSPF P-NET-ACL P-NET-NAT P-NEW-5G P-NEW-SDN P-NEW-ZT P-NEW-WIFI6
P-COMM-SHANNON P-COMM-ECC P-COMM-MUX P-CASE-VLAN P-CASE-STP P-CASE-OSPF P-CASE-ACL P-CASE-NAT
P-CASE-FW P-CASE-VPN P-CASE-AUTH P-CASE-ATTACK""".split())

AUDIO = {
 "P-NET-IPV4":"a01","P-NET-SUBNET":"a01","P-CASE-IP":"a01",
 "P-NET-OSPF":"a02","P-CASE-OSPF":"a02","P-CASE-BFD":"a02",
 "P-LAN-VLAN":"a03","P-LAN-STP":"a03","P-CASE-VLAN":"a03","P-CASE-STP":"a03",
 "P-NET-ACL":"a04","P-NET-NAT":"a04","P-CASE-ACL":"a04","P-CASE-NAT":"a04",
 "P-SEC-CRYPTO":"a05","P-SEC-SM":"a05","P-SEC-SIGN":"a05","P-SEC-PKI":"a05",
 "P-SEC-IPSEC":"a06","P-SEC-FW":"a06","P-SEC-IDS":"a06","P-CASE-FW":"a06","P-CASE-VPN":"a06",
 "P-NET-TCP":"a07","P-NET-UDP":"a07","P-NET-APP":"a07",
 "P-COMM-SHANNON":"a08","P-COMM-MOD":"a08","P-COMM-MUX":"a08","P-COMM-ECC":"a08",
 "P-MGMT-RAID":"a09","P-MGMT-STORAGE":"a09","P-MGMT-SNMP":"a09","P-MGMT-LINUX":"a09",
 "P-NEW-SDN":"a09","P-NEW-5G":"a09","P-NEW-ZT":"a09","P-NEW-WIFI6":"a09","P-NEW-CLOUD":"a09",
 "P-CASE-STATIC":"a10","P-CASE-DHCP":"a10","P-CASE-GRE":"a10","P-CASE-SERVICE":"a10","P-CASE-LINUX":"a10",
}

# 新正课 23 集覆盖全部 92 考点：p.audio 默认指向对应 nXX（排集表版本化在 scripts/audio_plan_23.json）
_plan_audio_p = os.path.join(os.path.dirname(__file__), 'audio_plan_23.json')
if os.path.isfile(_plan_audio_p):
    with open(_plan_audio_p, encoding='utf-8') as _fp:
        for _g in json.load(_fp).get('groups', []):
            for _pid in _g.get('points', []):
                AUDIO[_pid] = _g['id']

BOOK_CHAPTER = {
 "M-ARCH":"第1章","M-COMM":"第2章","M-WAN":"第3章","M-LAN":"第3章","M-NET":"第4~6章","M-SEC":"第7章",
}

points=[]; missing=[]
for p in cov['points']:
    d=D.get(p['id'])
    if not d:
        missing.append(p['id']); d=dict(one=p['name'],keys=[],trap='',mnemonic='',book='',rel=[])
    item=dict(
        id=p['id'], module=p['module'], moduleName=MOD[p['module']]['name'],
        name=p['name'], freq=p['freq'], star={'高频':3,'中频':2,'低频':1}.get(p['freq'],2),
        priority='P0' if p['id'] in P0 else ('P2' if p['freq']=='低频' else 'P1'),
        historyWeak=p['id'] in WEAK,
        one=d['one'], keys=d['keys'], trap=d['trap'], mnemonic=d.get('mnemonic',''),
        book=d.get('book') or BOOK_CHAPTER.get(p['module'],'考纲'),
        rel=[x for x in d.get('rel',[]) if any(q['id']==x for q in cov['points'])],
        audio=d.get('audio') or AUDIO.get(p['id'],''),
    )
    points.append(item)

# 补 audio 映射
for p in points:
    if not p['audio']:
        p['audio']=AUDIO.get(p['id'],'')

extra=set(D)-{p['id'] for p in cov['points']}
print('points',len(points),'missing',missing,'extra',sorted(extra))
assert not missing, missing

meta=dict(
 examDate="2027-05-22T14:30:00+08:00",
 examName="2027年上半年 网络工程师（中级）（暂定考期）",
 syllabus="《网络工程师考试大纲》（2024年审定）",
 textbook="《网络工程师教程》（第6版）",
 book={"title":"深入浅出计算机网络（高军等，清华大学出版社）","pages":434,
       "note":"书覆盖第1~7章网络原理；配置、管理、法规、英语按考纲与题库补齐。"},
 note="模块题量为约数，按 2024 审定大纲与历年分布估算，用于分配复习精力，不是官方承诺。",
 totalPoints=len(points),
)
out=dict(meta=meta, modules=MODULES, moduleEdges=MODULE_EDGES, points=points)
os.makedirs(os.path.join(ROOT,'data'),exist_ok=True)
with open(os.path.join(ROOT,'data','knowledge.json'),'w',encoding='utf-8',newline='\n') as f:
    json.dump(out,f,ensure_ascii=False,indent=1)
print('written', os.path.getsize(os.path.join(ROOT,'data','knowledge.json')))
print('P0',sum(1 for p in points if p['priority']=='P0'),'weak',sum(1 for p in points if p['historyWeak']))
