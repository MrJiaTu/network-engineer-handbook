// seed-v3.js · 把 3 类新题型的 seed 追加到 questions.json（若 id 已存在则覆盖）
// 用法：node tools/seed-v3.js
const fs = require('fs');
const path = require('path');
const P = path.resolve(__dirname, '..', 'bank', 'questions.json');
const db = JSON.parse(fs.readFileSync(P, 'utf-8'));

const SEEDS = [
  // ===== 科目一 · scenario-choice =====
  {
    id:'SC001', review:'approved', subject:1, type:'scenario-choice',
    point:'P-NET-OSPF', difficulty:4, conceptType:'非G字典',
    material:'某广播型网络中所有路由器运行 OSPF：R1 接口优先级=0，R2 接口优先级=0，R3 接口优先级=100，R4 接口优先级=101。',
    blanks:[
      { label:'(a) DR 是谁',   options:['R1','R2','R4','R3'], answer:'C' },
      { label:'(b) R1 邻居状态', options:['Down','Init','2-Way','Full'], answer:'C' },
      { label:'(c) R4 邻居状态（与其他非 0 路由器之间）', options:['Down','2-Way','Full','Exchange'], answer:'C' }
    ],
    analysis:'优先级 0=弃权不参与 DR 选举，只能与 DR/BDR 到 2-Way；R4=101 最大→DR。R4 与其他非 0 路由器（R3）建 Full。',
    source:'generated'
  },
  {
    id:'SC002', review:'approved', subject:1, type:'scenario-choice',
    point:'P-NET-SUBNET', difficulty:3, conceptType:'非G字典',
    material:'某公司分配 192.168.10.0/24，需要划分 VLAN10 支持 60 主机、VLAN20 支持 25 主机、VLAN30 支持 12 主机，从 .0 起按 VLSM 从大到小连续分配。',
    blanks:[
      { label:'(a) VLAN10 网络号', options:['192.168.10.0','192.168.10.64','192.168.10.128','192.168.10.96'], answer:'A' },
      { label:'(b) VLAN20 掩码',   options:['/26','/27','/28','/25'], answer:'B' },
      { label:'(c) VLAN30 广播地址', options:['192.168.10.95','192.168.10.127','192.168.10.111','192.168.10.79'], answer:'C' }
    ],
    analysis:'VLAN10 需 60→借 2 位→/26 覆盖 .0-.63，广播 .63；VLAN20 需 25→/27 覆盖 .64-.95 掩码 /27；VLAN30 需 12→/28 覆盖 .96-.111 广播 .111。',
    source:'generated'
  },

  // ===== 科目一 · cloze-en（Day21 Q71-75 合并）=====
  {
    id:'EN001', review:'approved', subject:1, type:'cloze-en',
    point:'P-ENG-VOCAB', difficulty:2, conceptType:'G字典',
    passage:'Computer Network (1) refers to the strategies and efforts undertaken to secure data and information within a computer network. It involves implementing security measures and conducting security awareness and training programs to protect against potential (2). Many different cyber security solutions can contribute to your organization\'s CND including (3), VPNs, access control systems, and more. CND involves protection, detection, and reaction. (4) provides a foundation for the program. It is the base of operation, from the base, and detected incidents, the (5) includes taking immediate steps to stop an incident in progress.',
    blanks:[
      { n:1, options:['Description','Defection','Detection','Defense'],       answer:'D' },
      { n:2, options:['Actions','Access','Operations','Attacks'],              answer:'D' },
      { n:3, options:['Firewalls','Gateways','Routers','Switches'],             answer:'A' },
      { n:4, options:['Defense','Protection','Reaction','Detection'],           answer:'B' },
      { n:5, options:['Attack','Protection','Detection','Reaction'],            answer:'D' }
    ],
    analysis:'CND=Computer Network Defense 网络防御。against potential attacks 防攻击。firewalls 与 VPN/ACL 并列安全方案。Protection=基础/Detection=监测/Reaction=响应。',
    source:'Day21-Q71-75'
  },

  // ===== 科目二 · case-mother 演示（10 小问覆盖全 10 型）=====
  {
    id:'CASE-DEMO-10', review:'approved', subject:2, type:'case-mother',
    point:'P-CASE-VLAN', score:30,
    background:'某企业新建 3 层园区网，核心 CS1/CS2 双机堆叠，接入 SW1-SW4，出口 AR1 做 NAPT。VLAN10=研发（60 主机），VLAN20=财务（25 主机），VLAN30=服务器（12 主机）。骨干万兆单模光纤跨建筑 300m，楼层 90m 内。VLAN 间走三层交换，接入到核心 Eth-Trunk 负载分担。',
    topologySvg:null,
    subquestions:[
      { n:1, type:'cli-blank', score:4,
        prompt:'SW1 上把 G0/0/1 划到 VLAN10，G0/0/24 配 Trunk 放行 10/20/30',
        code:'[SW1] ____\n[SW1] interface g0/0/1\n[SW1-Gi0/0/1] ____\n[SW1-Gi0/0/1] ____\n[SW1-Gi0/0/1] quit\n[SW1] interface g0/0/24\n[SW1-Gi0/0/24] port link-type trunk\n[SW1-Gi0/0/24] ____',
        blanks:[
          { expected:'vlan batch 10 20 30', aliases:['vlan batch 10 to 30'] },
          { expected:'port link-type access' },
          { expected:'port default vlan 10', aliases:['port access vlan 10'] },
          { expected:'port trunk allow-pass vlan 10 20 30' }
        ] },
      { n:2, type:'param-blank', score:3,
        prompt:'CS1 上给 VLAN10 配三层子接口做网关，IP 用 192.168.10.62/26',
        template:'[CS1] interface ____\n[CS1-Vlanif10] ip address ____ ____',
        blanks:[
          { expected:'vlanif 10', type:'string' },
          { expected:'192.168.10.62', type:'ipv4' },
          { expected:'255.255.255.192', type:'mask' }
        ] },
      { n:3, type:'pool-choice', score:5,
        prompt:'楼层弱电间到办公室属于（a）子系统，线缆长度不超过（b）m；建筑之间属于（c）子系统，采用（d）介质；骨干万兆跨 300m 用（e）标准。',
        pool:{ A:'水平', B:'90', C:'建筑群', D:'单模光纤', E:'10GBase-LR', F:'多模光纤', G:'500', H:'10GBase-SR', I:'50' },
        blanks:[
          { label:'(a)', expected:'A' }, { label:'(b)', expected:'B' },
          { label:'(c)', expected:'C' }, { label:'(d)', expected:'D' },
          { label:'(e)', expected:'E' }
        ] },
      { n:4, type:'calc', score:4,
        prompt:'VLAN20 财务 25 台主机，从 192.168.10.64/26 起继续按 VLSM 分配，写出 VLAN20 的网络号',
        given:'基线 192.168.10.0/24；VLAN10 用 .0/26 占 .0-.63；VLAN20 需 25 主机',
        checkType:'ipv4',
        expected:'192.168.10.64',
        step:['25 主机→/27 (2^5-2=30≥25)','网络=64','范围 .64-.95'] },
      { n:5, type:'essay', score:6,
        prompt:'为什么本项目路由选 OSPF 而不选 BGP？至少答 3 点。',
        keywordGroups:[
          ['单一 AS','同一个 AS','企业内','内部网关'],
          ['收敛快','收敛速度快'],
          ['BGP 用于跨 AS','BGP 用在 AS 间','外部网关'],
          ['配置简单','配置复杂度'],
          ['OSPF 支持 VLSM','OSPF 无类']
        ],
        minGroups:3 },
      { n:6, type:'topology-q', score:3,
        topologySvg:'lab-3tier',
        prompt:'如果 AR1 上游是运营商，AR1 与运营商之间应跑什么？为什么？',
        answerHint:'eBGP（跨 AS 边界协议）',
        keywordGroups:[['eBGP','BGP','跨 AS','外部']] },
      { n:7, type:'errfix', score:4,
        prompt:'以下是 AR1 的 NAPT 配置，指出 2 处错误并改正',
        code:'[AR1] acl number 2000\n[AR1-acl-basic-2000] rule permit source 192.168.10.0 0.0.0.255\n[AR1-acl-basic-2000] rule deny\n[AR1-acl-basic-2000] quit\n[AR1] interface g0/0/0    // 内网口\n[AR1-GigabitEthernet0/0/0] nat outbound 2000\n[AR1-GigabitEthernet0/0/0] quit\n[AR1] ip route-static 0.0.0.0 0.0.0.0 192.168.10.1',
        errors:[
          { loc:'rule deny',                 reason:'ACL 末尾已隐含 deny any，多余且易误伤', fix:'删除' },
          { loc:'interface g0/0/0（内网口）', reason:'nat outbound 应绑在外网口',           fix:'改绑 G0/0/1 外网口' },
          { loc:'下一跳 192.168.10.1',       reason:'默认路由下一跳应是运营商公网 IP，不是内网', fix:'改为公网侧对端 IP' }
        ],
        minFound:2 },
      { n:8, type:'order', score:2,
        prompt:'DHCP 客户端获取 IP 过程的报文顺序',
        items:['DHCP Discover','DHCP Offer','DHCP Request','DHCP ACK'],
        shuffled:['DHCP Offer','DHCP ACK','DHCP Discover','DHCP Request'],
        expectedOrder:[2,0,3,1] },
      { n:9, type:'compare', score:4,
        prompt:'把三种路由协议的关键属性填进表格',
        rows:['RIPv2','OSPF','BGP'],
        cols:['度量','算法','传输','防环'],
        expected:{
          'RIPv2':['跳数','DV 距离矢量','UDP 520','16=无穷'],
          'OSPF':['Cost','SPF/Dijkstra','IP 89','区域划分'],
          'BGP':['属性','路径向量','TCP 179','AS_PATH'] } },
      { n:10, type:'design', score:5,
        prompt:'给 VLAN30（服务器 12 台）做子网规划，基线 192.168.10.0/24，VLAN10 用 .0/26、VLAN20 用 .64/27',
        requirement:'12 主机 · VLSM 从大到小连续分配 · 网关取最后一个可用 IP',
        fields:[
          { label:'VLAN30 网络号',    expected:'192.168.10.96' },
          { label:'VLAN30 子网掩码',   expected:'/28' },
          { label:'VLAN30 可用主机数', expected:'14' },
          { label:'VLAN30 广播地址',   expected:'192.168.10.111' },
          { label:'VLAN30 网关',       expected:'192.168.10.110' }
        ] }
    ],
    analysis:'10 小问覆盖 case-mother 全部子题型：VLAN 命令 / 参数 / 布线备选池 / 子网计算 / 简答理由 / 拓扑分析 / 配置改错 / DHCP 顺序 / 协议对比 / 网络规划。',
    source:'generated'
  },

  // ===== 科目二 · Day21 试题一（真实案例）=====
  {
    id:'CASE-D21-1', review:'approved', subject:2, type:'case-mother',
    point:'P-CASE-DESIGN', score:20,
    background:'某企业计划新建生产研发中心，包括办公、研发、数据中心、生产车间等区域。网络拓扑采用三层结构，数据中心 2 台核心交换机+路由器，办公大楼/研发中心/生产车间各 2 台汇聚交换机+每楼层 2 台接入交换机，按业务划分 VLAN。骨干万兆、配置简单、路由收敛快、管理便捷。',
    subquestions:[
      { n:1, type:'pool-choice', score:4,
        prompt:'六阶段：需求分析、（a）、（b）、（c）、（d）和监测及性能优化',
        pool:{ A:'逻辑设计', B:'物理设计', C:'设计优化', D:'实施及测试', E:'验收', F:'运维' },
        blanks:[
          { label:'(a)', expected:'A' }, { label:'(b)', expected:'B' },
          { label:'(c)', expected:'C' }, { label:'(d)', expected:'D' }
        ] },
      { n:2, type:'essay', score:6,
        prompt:'需求分析阶段，带宽和无线接入分别应收集哪些内容（每部分至少 3 点）',
        keywordGroups:[
          ['业务类型','每种业务带宽'],
          ['用户数量','每用户带宽'],
          ['峰值流量','平均流量'],
          ['扩展','未来需求'],
          ['覆盖','面积'],
          ['并发','同时在线'],
          ['认证方式'],
          ['漫游'],
          ['频段','信道']
        ],
        minGroups:6 },
      { n:3, type:'pool-choice', score:5,
        prompt:'楼层弱电间→办公室=（a）子系统，长度≤（b）m；建筑之间=（c）子系统，采用（d）介质，可用（e）以太网标准',
        pool:{ A:'水平', B:'90', C:'建筑群', D:'光纤', E:'10GBase-L', F:'200', G:'500', H:'10GBase-S', I:'多模光纤' },
        blanks:[
          { label:'(a)', expected:'A' }, { label:'(b)', expected:'B' },
          { label:'(c)', expected:'C' }, { label:'(d)', expected:'D' },
          { label:'(e)', expected:'E' }
        ] },
      { n:4, type:'essay', score:5,
        prompt:'OSPF vs BGP 选哪个方案合理？说明理由（≥3 点）',
        keywordGroups:[
          ['OSPF'],
          ['单一 AS','企业内部','同一 AS'],
          ['收敛快','收敛速度'],
          ['BGP 用于跨 AS','BGP 用于 AS 之间','ISP'],
          ['配置简单']
        ],
        minGroups:3 }
    ],
    analysis:'Day21 试题一原文改造。四小问覆盖：pool-choice · essay ×2 · pool-choice。',
    source:'Day21-试题一'
  }
];

// 合并到 db.items（按 id 去重覆盖）
const byId = {};
db.items.forEach(q => byId[q.id] = q);
let added = 0, replaced = 0;
SEEDS.forEach(s => {
  if (byId[s.id]) { Object.assign(byId[s.id], s); replaced++; }
  else { db.items.push(s); added++; }
});
db.meta.version = '3.0';
db.meta.types_supported = ['choice','scenario-choice','cloze-en','case-mother','cli-blank','param-blank','pool-choice','calc','essay','topology-q','errfix','order','compare','design'];
fs.writeFileSync(P, JSON.stringify(db, null, 2), 'utf-8');
console.log(`seed v3：新增 ${added} 覆盖 ${replaced} · 总 ${db.items.length} 题 · types: ${new Set(db.items.map(q=>q.type)).size}`);
