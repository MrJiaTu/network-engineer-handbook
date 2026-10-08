// extend-bank-v5.js · 最后补齐 P-CASE-FW 和 P-CASE-ATTACK 到 8
const fs = require('fs');
const path = require('path');
const BANK = path.resolve(__dirname, 'question-bank.json');
const b = JSON.parse(fs.readFileSync(BANK, 'utf-8'));

const ADD = {
'P-CASE-FW':[
  ['security-policy 视图写安全策略','acl','firewall zone','nat','华为策略入口'],
  ['rule name + 源目 zone + service + action','无源区','只 permit','不需要动作','完整策略要素'],
  ['add interface 加入区域','interface','port','link','区域成员'],
  ['trust 优先级 85','50','5','0','最高'],
  ['untrust 优先级 5','85','50','0','最低'],
  ['DMZ 优先级 50','85','5','0','中'],
  ['安全策略默认动作 deny','permit','丢弃','无','未匹配则丢'],
  ['session 表跟踪连接','nat 表','路由表','ARP','状态检测']
]
,
'P-CASE-ATTACK':[
  ['DDoS 清洗中心','防火墙单挡','IDS 单挡','关掉','带宽型需清洗'],
  ['SYN Flood 半开连接队列','UDP 泛洪','DNS 放大','ARP','TCP 三次握手'],
  ['ARP 欺骗用 DAI 防','STP','VLAN','加密','Dynamic ARP Inspection'],
  ['SQL 注入参数化查询','WAF 单靠','防火墙','IDS','代码层根治'],
  ['XSS 输出编码 + CSP','关 JS','只加密','关 Cookie','防注入'],
  ['钓鱼 SPF/DKIM/DMARC','加密','IDS','WAF','邮件认证三件套'],
  ['勒索软件离线备份','装 AV','关网','重装','3-2-1'],
  ['中间人攻击用 HTTPS+证书','防火墙','VLAN','IDS','端到端加密'],
  ['暴力破解用锁定策略+MFA','加密','IDS','WAF','账号防护']
]
};

Object.entries(ADD).forEach(([pt, cards]) => {
  b[pt] = (b[pt] || []).concat(cards.map(c => ({
    s: c[4] + '——下列表述正确的是（）。',
    a: c[0], w: [c[1], c[2], c[3]], x: c[4],
    d: c[5] || 3, c: c[6] || '非G字典'
  })));
});
fs.writeFileSync(BANK, JSON.stringify(b), 'utf-8');
const total = Object.values(b).reduce((s,arr)=>s+arr.length,0);
console.log(`extend-bank-v5 · ${Object.keys(b).length} 考点 / ${total} 卡`);
