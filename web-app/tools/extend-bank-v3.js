// extend-bank-v3.js · 补最后 3 考点：P-CASE-LINUX/P-CASE-NGINX/P-NEW-IOT
// 用法：node tools/extend-bank-v3.js
const fs = require('fs');
const path = require('path');
const BANK = path.resolve(__dirname, 'question-bank.json');
const b = JSON.parse(fs.readFileSync(BANK, 'utf-8'));

// [correct, w1, w2, w3, 白话描述, 难度, 类型]
const ADD = {
'P-CASE-LINUX':[
  ['cat /etc/fstab 查开机自动挂载','cat /etc/mtab','mount 无参','df -h','fstab 是永久挂载；mtab 是当前'],
  ['ss -tlnp 查监听 TCP 端口','ss -uan','ifconfig','netstat -i','-t 仅 TCP -l 监听 -n 数字 -p 进程'],
  ['systemctl start nginx 启动服务','service nginx start 唯一','nginx start','启动','systemd 系统统一 systemctl'],
  ['ip a / ip addr 看网卡 IP','ifconfig 也可','netstat -r','route -n','新推荐 ip 命令，ifconfig 已弃用'],
  ['SSH 服务端主配置 /etc/ssh/sshd_config','/etc/ssh/ssh_config','/etc/passwd','/etc/hosts','sshd 是服务端；ssh_config 客户端'],
  ['ip route add default via 192.168.1.1','ip route show','route del','ifup','添加默认路由'],
  ['chmod +x script.sh 加执行','chmod 400','chown','chattr','+x 加执行位'],
  ['journalctl -u nginx 看服务日志','tail /var/log/syslog 唯一','dmesg','last','systemd 日志首选 journalctl']
],
'P-CASE-NGINX':[
  ['upstream + proxy_pass 组合做反向代理','location','listen','server_name','upstream 定义后端池，proxy_pass 引用'],
  ['location /api/ { proxy_pass http://backend; }','location =','root','alias','前缀匹配 + 反代'],
  ['listen 443 ssl 支持 HTTPS','listen 443','listen ssl','proxy_ssl','443+ssl 组合'],
  ['worker_processes auto 自动 CPU 数','固定 1','1024','off','按 CPU 数'],
  ['统信 UOS 属于国产 Linux 桌面','Windows 内核','iOS','Anroid','UOS 基于 Deepin/Debian'],
  ['root 静态资源目录','alias 唯一','home','index','root 拼 URI'],
  ['Nginx 采用事件驱动异步非阻塞','多进程阻塞','单线程','CGI','epoll/kqueue 高并发'],
  ['Nginx 可作负载均衡','只能 Web','只反代','只静态','upstream+加权轮询']
],
'P-NEW-IOT':[
  ['NB-IoT 窄带低功耗大连接','高速','大带宽','低时延','蜂窝 LPWA 典型'],
  ['物联网三层：感知/网络/应用','二','四','五','传感器→通信→应用'],
  ['区块链特征：去中心化+不可篡改+可追溯','中心化','可编辑','无信任','区块+链+共识'],
  ['MQTT 发布订阅轻量','FTP','SMTP','P2P','IoT 常见'],
  ['Zigbee 低速短距 WPAN','远距离','高速','只蜂窝','802.15.4'],
  ['LoRa 远距离低速率','短','高速','高功耗','非授权频扩频']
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
console.log(`extend-bank-v3 完成 · ${Object.keys(b).length} 考点 / ${total} 卡`);
