// extend-bank-v4.js · 补 P-CASE-VPN 高频 8 题
const fs = require('fs');
const path = require('path');
const BANK = path.resolve(__dirname, 'question-bank.json');
const b = JSON.parse(fs.readFileSync(BANK, 'utf-8'));

const ADD = {
'P-CASE-VPN':[
  ['IPSec 提议→IKE SA→IPSec SA 三步','一步','二步','四步','IKE v1 主模式'],
  ['IKE v2 首次交换建 IKE SA','不建','只建 IPSec','无关','两阶段'],
  ['GRE 隧道 source/destination 定端点','ACL','路由','VLAN','接口配置'],
  ['VxLAN VNI 24bit','12','8','32','16M 段'],
  ['L2TP 只隧道不加密','加密','认证','压缩','需配 IPSec'],
  ['DMVPN 多点动态','单点','静态','无','mGRE+IPSec+NHRP'],
  ['SSL VPN 应用层','网络层','链路','物','浏览器'],
  ['IPSec PSK 预共享','证书','口令','无','小网常见']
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
console.log(`extend-bank-v4 · ${Object.keys(b).length} 考点 / ${total} 卡`);
