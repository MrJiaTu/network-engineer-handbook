// seed-v3-day21.js · 把 Day21 试题二/三/四 转成 case-mother 追加到 questions.json
// 用法：node tools/seed-v3-day21.js
const fs = require('fs');
const path = require('path');
const P = path.resolve(__dirname, '..', 'bank', 'questions.json');
const db = JSON.parse(fs.readFileSync(P, 'utf-8'));

const SEEDS = [
  {
    id:'CASE-D21-2', review:'approved', subject:2, type:'case-mother',
    point:'P-CASE-ATTACK', score:20,
    background:'某单位企业网部署 WEB 网站+邮件系统+防火墙+WAF+上网行为管理。网工小李在个人电脑装远程控制软件从外部 telnet 登录管理所有设备，Admin123 作各设备口令。\n\n事件一：员工小王收到"系统升级通知"邮件要求点击链接改密码，小王输入旧密码后起疑联系小李，得知邮件系统未升级也未发通知。\n\n事件二：多名员工反馈在知名网站登录页输用户名密码后点击登录无反应，更换终端 DNS 后登录正常，直接输入 IP 也能登录。',
    subquestions:[
      { n:1, type:'essay', score:5,
        prompt:'分析事件一的攻击类型 + 防护措施（≥3 点）',
        keywordGroups:[
          ['钓鱼','Phishing','社会工程'],
          ['反垃圾邮件','反钓鱼','邮件网关'],
          ['SPF','DKIM','DMARC'],
          ['安全意识','培训'],
          ['防火墙','IPS','恶意链接']
        ], minGroups:3 },
      { n:2, type:'essay', score:5,
        prompt:'分析事件二的攻击类型 + 防护措施（≥3 点）',
        keywordGroups:[
          ['DNS 劫持','DNS 欺骗','DNS 篡改','DNS 污染'],
          ['DNSSEC','DNS 安全'],
          ['可信 DNS','固定 DNS'],
          ['HTTPS','加密'],
          ['防火墙 DNS 过滤','DNS 过滤'],
          ['防病毒','终端检测']
        ], minGroups:3 },
      { n:3, type:'errfix', score:4,
        prompt:'小李运维中的不规范行为和安全隐患 ≥2 点 + 整改措施',
        code:'1. 从个人电脑远程控制软件直连内网设备\n2. telnet 登录管理\n3. Admin123 作为所有设备口令\n4. 未启 HTTPS/密钥',
        errors:[
          { loc:'telnet', reason:'telnet 明文传输口令易嗅探', fix:'改用 SSH' },
          { loc:'Admin123 所有设备相同', reason:'弱口令 + 一把开所有', fix:'强口令 + 每设备独立 + 定期更换' },
          { loc:'个人电脑远程控制软件', reason:'外网直连内网绕过审计', fix:'VPN + 堡垒机统一入口' }
        ], minFound:2 },
      { n:4, type:'design', score:6,
        prompt:'新增文件服务器 + 数据库服务器，各 2 块 480GB 系统盘 + 10 块 2TB 数据盘，规划 RAID 填空',
        requirement:'系统盘：高容错单盘故障不影响 → RAID(a), 可用容量(b)。文件服务器数据盘：支持任意双盘故障且容量最大化 → RAID(c), 容量(d)。数据库：写入效率高且安全 → RAID(e), 容量(f)',
        fields:[
          { label:'(a) 系统盘 RAID 级别', expected:'1' },
          { label:'(b) 系统盘可用容量',   expected:'480GB' },
          { label:'(c) 文件 RAID 级别',   expected:'6' },
          { label:'(d) 文件可用容量',     expected:'16TB' },
          { label:'(e) 数据库 RAID 级别', expected:'10' },
          { label:'(f) 数据库可用容量',   expected:'10TB' }
        ] }
    ],
    analysis:'Day21 试题二原文改造：钓鱼+DNS 劫持 双简答 · 运维改错 · RAID 规划设计。',
    source:'Day21-试题二'
  },

  {
    id:'CASE-D21-3', review:'approved', subject:2, type:'case-mother',
    point:'P-CASE-OSPF', score:20,
    background:'公司总部 R2-R3 之间运行 OSPF；总部与分部之间运行 BGP。所有接口 IP 已配。',
    subquestions:[
      { n:1, type:'cli-blank', score:4,
        prompt:'R2 (Router-ID 2.2.2.2) 配 OSPF，宣告 R2-R3 网段 10.0.12.0/24 到 Area 0',
        code:'[R2] ____\n[R2-ospf-1] area 0\n[R2-ospf-1-area-0.0.0.0] ____\n[R2-ospf-1-area-0.0.0.0] quit\n[R2-ospf-1] quit',
        blanks:[
          { expected:'ospf 1 router-id 2.2.2.2', aliases:['ospf 1','router-id 2.2.2.2'] },
          { expected:'network 10.0.12.0 0.0.0.255', aliases:['network 10.0.12.0 0.0.0.255 area 0'] }
        ] },
      { n:2, type:'cli-blank', score:10,
        prompt:'R1 配 EBGP 邻居 + 宣告分部网段；R2 把 OSPF 引入 BGP',
        code:'[R1] bgp 65008\n[R1-bgp] router-id 1.1.1.1\n[R1-bgp] peer ____ as-number ____\n[R1-bgp] ipv4-family unicast\n[R1-bgp-af-ipv4] network ____ 255.255.255.0\n[R1-bgp-af-ipv4] quit\n[R2-bgp] ipv4-family unicast\n[R2-bgp-af-ipv4] ____ ospf 1',
        blanks:[
          { expected:'10.0.12.2' },
          { expected:'65009' },
          { expected:'分部网段地址', aliases:['10.0.13.0','10.0.12.0','分部网段'] },
          { expected:'import-route', aliases:['import-route ospf 1'] }
        ] },
      { n:3, type:'compare', score:6,
        prompt:'填写 OSPF 路由器类型 + LSA 类型对照表',
        rows:['IR','ABR','ASBR','Backbone'],
        cols:['定义','典型 LSA'],
        expected:{
          'IR':['所有接口在同一区域','Type 1/2'],
          'ABR':['连接不同区域','Type 3/4'],
          'ASBR':['引入外部路由','Type 5'],
          'Backbone':['至少一接口在 Area 0','Type 1/2/3'] } }
    ],
    analysis:'Day21 试题三原文：OSPF 基础配置 · BGP 邻居+引入 · 类型对照表。',
    source:'Day21-试题三'
  },

  {
    id:'CASE-D21-4', review:'approved', subject:2, type:'case-mother',
    point:'P-CASE-AUTH', score:15,
    background:'新购交换机做初始配置：日期时间+Console AAA 认证+VLAN10 管理 VLAN 172.16.100.1（G0/0/24 管理接口）+Telnet 服务 AAA+管理员 adminxyz/xyz@789##',
    subquestions:[
      { n:1, type:'pool-choice', score:5,
        prompt:'初始连接与视图选择：用 PC 的 (1) 接口连交换机 (2) 口，仿真软件设 (3)、流控、停止位、数据位；(4) 视图下用 (5) 命令配日期',
        pool:{ A:'COM/串口', B:'Console', C:'波特率', D:'用户', E:'clock datetime', F:'系统', G:'ip address', H:'以太网' },
        blanks:[
          { label:'(1)', expected:'A' },
          { label:'(2)', expected:'B' },
          { label:'(3)', expected:'C' },
          { label:'(4)', expected:'D' },
          { label:'(5)', expected:'E' }
        ] },
      { n:2, type:'cli-blank', score:10,
        prompt:'补齐配置片段',
        code:'[Switch] vlan 10\n[Switch-vlan10] ____\n[Switch-vlan10] quit\n[Switch] interface vlanif 10\n[Switch-Vlanif10] ip address ____ 24\n[Switch-Vlanif10] quit\n[Switch] interface GigabitEthernet 0/0/24\n[Switch-Gi0/0/24] port link-type ____\n[Switch-Gi0/0/24] port default ____\n[Switch] telnet server ____\n[Switch] user-interface ____ 0 4\n[Switch-ui-vty0-4] authentication-mode aaa\n[Switch] aaa\n[Switch-aaa] local-user adminxyz password ____ xyz@789##\n[Switch-aaa] local-user adminxyz privilege level ____\n[Switch-aaa] local-user adminxyz service-type ____',
        blanks:[
          { expected:'description management-vlan', aliases:['name management','description management'] },
          { expected:'172.16.100.1' },
          { expected:'access' },
          { expected:'vlan 10' },
          { expected:'enable' },
          { expected:'vty' },
          { expected:'cipher' },
          { expected:'15' },
          { expected:'telnet' }
        ] }
    ],
    analysis:'Day21 试题四：Console 备选池 + 华为交换机完整初始配置 cli-blank 9 空。',
    source:'Day21-试题四'
  }
];

const byId = {}; db.items.forEach(q=>byId[q.id]=q);
let added=0,replaced=0;
SEEDS.forEach(s=>{ if(byId[s.id]){Object.assign(byId[s.id],s);replaced++;} else {db.items.push(s);added++;} });
db.meta.version='3.1';
fs.writeFileSync(P, JSON.stringify(db,null,2), 'utf-8');
console.log(`Day21 案例：新增 ${added} 覆盖 ${replaced} · 总 ${db.items.length} · case-mother 数 ${db.items.filter(q=>q.type==='case-mother').length}`);
