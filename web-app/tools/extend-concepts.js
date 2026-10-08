// extend-concepts.js · 追加 30 个费曼概念到 concepts.json
// 用法：node tools/extend-concepts.js
const fs = require('fs');
const path = require('path');
const P = path.resolve(__dirname, '..', 'bank', 'concepts.json');
const db = JSON.parse(fs.readFileSync(P, 'utf-8'));

const U = (k, d, pats) => ({ key:k, desc:d, patterns:pats });
const M = (d, trig, fix) => ({ desc:d, triggers:trig, correction:fix });
const C = (id, pt, freq, ct, prompt, ups, ms, mn, ma, cm, vis) =>
  ({ id, point:pt, frequency:freq, conceptType:ct, prompt,
     understanding_points:ups, misconceptions:ms, model_answer:ma, mnemonic:mn,
     common_mistakes:cm, ...(vis?{visual:vis}:{}) });

const NEW = [
C('C-TCP-CC','P-NET-TCP','高频','非G字典','TCP 慢启动/拥塞避免/快重传/快恢复分别在什么阶段触发？cwnd 怎么变？',
  [U('慢启动指数','cwnd 从 1 MSS 起，每 RTT 翻倍',['慢启动','指数','翻倍']),
   U('阈值切换','达 ssthresh 转拥塞避免',['ssthresh','阈值']),
   U('拥塞避免线性','cwnd 每 RTT +1 MSS 线性增',['线性','+1','拥塞避免']),
   U('快重传 3 次 dup ACK','收到 3 个重复 ACK 立即重传丢的段',['3.*ACK','重复 ACK','dup']),
   U('快恢复','ssthresh=cwnd/2，cwnd=ssthresh+3 继续线性',['快恢复','cwnd/2','ssthresh.*2'])],
  [M('慢启动是"慢慢发所以慢"',['慢启动.*慢','慢速启动'],'慢启动=指数增长，起步小但增长快')],
  '慢启动指数→阈值后线性→3 dup 快重传→快恢复',
  '慢启动:cwnd 从 1 起每 RTT 翻倍到 ssthresh；拥塞避免:每 RTT +1 MSS 线性；3 dup ACK 触发快重传+快恢复(ssthresh=cwnd/2,cwnd=ssthresh+3)；超时 RTO 触发 cwnd=1 重新慢启动。',
  ['慢启动理解成慢速发','忘 3 dup ACK 触发快重传']),

C('C-UDP-QUIC','P-NET-UDP','中频','非G字典','UDP 相比 TCP 适合什么场景？QUIC 为什么在 UDP 上重做可靠传输？',
  [U('UDP 无连接快','建连零开销',['无连接','开销小','实时']),
   U('不保证顺序/可靠','无重传无排序',['不.*保证','尽力','丢包']),
   U('典型场景','DNS/DHCP/VoIP/直播/游戏',['DNS','语音','直播','游戏','组播']),
   U('QUIC 用 UDP 因传输层内核难改','内核 TCP 栈更新慢，用户在 UDP 上实现',['内核','用户态','更新慢']),
   U('QUIC 0-RTT+多路复用无队头阻塞','TLS1.3 集成+stream 独立',['0-RTT','多路','队头'])],
  [M('UDP 就是不可靠不能用于文件传输',['UDP.*不能.*文件','UDP.*只能实时'],'TFTP/QUIC 都在 UDP 上做可靠层')],
  'UDP 快但不可靠 · QUIC 在 UDP 上做可靠+0-RTT+多路复用',
  'UDP 无连接+首部 8B+开销小=适合实时/广播/查询类。QUIC 选 UDP 因内核 TCP 栈改动慢，用户态实现拥塞控制/多路复用/0-RTT/无队头阻塞。',
  ['把 UDP 与不可靠等同（TFTP 也可靠）','忘 QUIC 是 HTTP/3 底层']),

C('C-ARP-FREE','P-NET-ARP','高频','非G字典','ARP 工作流程？免费 ARP 用途？怎么防 ARP 欺骗？',
  [U('广播请求','ARP Req 广播查询目标 IP 的 MAC',['广播.*Req','广播.*请求']),
   U('单播应答','ARP Reply 单播回源',['单播.*Reply','单播.*应答']),
   U('缓存老化','绑定表定期老化 20 min',['老化','缓存','TTL']),
   U('免费 ARP 用途','发给自己通告/冲突检测',['免费.*ARP','Gratuitous','通告','冲突检测']),
   U('DAI+IPSG 防欺骗','借 DHCP Snooping 绑定表验 ARP',['DAI','IPSG','Snooping.*绑定'])],
  [M('ARP 请求单播',['ARP.*Req.*单播'],'ARP Req 广播，Reply 单播')],
  '广播问 · 单播答 · 缓存 20 min · 免费 ARP 通告+检测冲突 · DAI+IPSG 防欺骗',
  'ARP：本机广播"谁有 IP X.X.X.X"→持有者单播回 MAC→缓存 20 分钟。免费 ARP 源目 IP 都填自己用于冲突检测/HA 通告。防欺骗：DAI+IPSG+ARP 绑定+端口安全。',
  ['把 ARP 归到链路层（标准归网络层）','混淆免费 ARP 与请求']),

C('C-ICMP-TOOLS','P-NET-ICMP','高频','非G字典','Ping 和 Traceroute/Tracert 分别用哪种 ICMP 报文？工作原理？',
  [U('Ping Type 8/0','Echo Req(8) → Echo Reply(0)',['Type.*8','Echo.*Req','Echo.*Reply']),
   U('Traceroute 递增 TTL','TTL=1 起触发 Type 11 时限超时',['TTL.*递增','Type.*11','Time.*Exceeded']),
   U('UDP/ICMP 载荷','Linux 用 UDP 33434+，Windows tracert 用 ICMP Echo',['UDP.*33434','ICMP.*Echo','载荷']),
   U('达目标返 Type 3/4','目标端口不可达触发停止',['Type.*3','端口不可达','Code.*3']),
   U('* 星号含义','该跳丢/不回 TTL 超时，非全断',['星号','丢包','不回'])],
  [M('Traceroute 用 TCP SYN',['Traceroute.*TCP.*SYN'],'默认 UDP 或 ICMP；TCP traceroute 是 -T 选项')],
  'Ping=8/0 · Tracert=TTL 递增拿 11 · 到目标返 3/4 停',
  'Ping:ICMP Type 8 请求→Type 0 应答，测 RTT+可达。Traceroute(W)/Tracert(L):递增 TTL 探测，中间路由 TTL 归零返 Type 11 Time Exceeded；到目的返 Type 3 Code 3 Port Unreachable。* 表示该跳未响应，非全断。',
  ['把 Type 3 与 Type 11 混','忘 Linux 用 UDP']),

C('C-IPv6-MIG','P-NET-IPV6','高频','非G字典','IPv6 过渡技术双栈/6to4/Teredo/NAT64 分别在什么场景用？',
  [U('双栈','v4+v6 并行，逐步替换',['双栈','dual.?stack','并行']),
   U('隧道 6to4','v6 孤岛跨 v4 主干，2002::/16',['6to4','2002','隧道','孤岛']),
   U('Teredo','v6 主机穿 NAT 到 v6 公网',['Teredo','NAT','穿透']),
   U('NAT64+DNS64','v6 单栈访问 v4 资源',['NAT64','DNS64','v6.*访.*v4']),
   U('GRE 手工隧道','跨 ISP 稳定互联',['GRE','手工隧道'])],
  [M('Teredo 让 v6 访问 v4',['Teredo.*v6.*访问.*v4'],'Teredo 是 v6 穿 v4 NAT 到 v6 公网；NAT64 是 v6 访 v4')],
  '双栈最理想 · 6to4 岛间 · Teredo 穿 NAT · NAT64 v6 访 v4',
  '双栈=同时跑协议栈，最主流；6to4=自动嵌入 IPv4 的 v6 前缀 2002::/16，v6 孤岛跨 v4 云；Teredo=v6 报文封装在 UDP v4 里穿过 NAT；NAT64+DNS64=让纯 v6 客户端访问 v4 服务器（合成 AAAA 记录）。',
  ['混淆 Teredo 和 6to4','忘 NAT64 需 DNS64 配合']),

C('C-ICMPV6-NDP','P-NET-ICMPV6','中频','非G字典','ICMPv6 相比 ICMPv4 多了什么功能？NDP/MLD/SLAAC 分别做什么？',
  [U('合并 ARP','NS/NA 取代 ARP',['合并.*ARP','NS','NA','替代.*ARP']),
   U('合并 IGMP=MLD','组播监听 130/131/132',['MLD','组播监听']),
   U('NDP 邻居发现','类似 ARP+重定向',['NDP','邻居发现','NS.*NA']),
   U('SLAAC 无状态配置','RS/RA+前缀+EUI-64/随机',['SLAAC','RS','RA','无状态']),
   U('PMTU 路径 MTU','Type 2 Too Big',['Too.*Big','PMTU','MTU.*发现'])],
  [M('ICMPv6 有校验和独立字段',['ICMPv6.*校验.*无'],'ICMPv6 也有校验和，且强制')],
  'ICMPv6=ARP+IGMP+PMTU+ND 合体的瑞士军刀',
  'ICMPv6 承担 ARP(ND/NS=135 NA=136)、IGMP(MLD=130/131/132)、Router 发现(RS=133 RA=134)、重定向(137)、PMTU Too Big(2)、Echo(128/129)。SLAAC 用 RA 里的前缀+客户端算接口 ID（EUI-64 或 RFC7217 隐私）。',
  ['忘 ICMPv6 强制校验','RS/RA 编号记错']),

C('C-MPLS-LDP','P-NET-MPLS','中频','非G字典','MPLS 标签分发协议 LDP 会话建立过程？标签分配方式？',
  [U('LDP 基于 TCP 646','会话 TCP 建，UDP 发现',['TCP.*646','LDP','UDP.*发现']),
   [U('会话建立','发现→会话→保活→退出',['发现','会话','保活'])][0],
   U('下游自主 DU','Downstream Unsolicited 主动分发',['DU','Downstream.*Unsolicited','主动分发']),
   U('下游按需 DOD','Downstream on Demand 请求才发',['DOD','on.*Demand']),
   U('标签栈 底层 S=1','栈结构最底 S 位 1',['S.*1','栈底','栈顶'])],
  [M('LDP=路由协议',['LDP.*路由协议'],'LDP 只分发标签，不计算路径')],
  'LDP 靠 IGP 送达 · DU 主动 DOD 按需 · 标签栈 32bit 底 S=1',
  'LDP 用 UDP 947 发现邻居，TCP 646 建会话。标签分发模式：DU=下游主动分发（华为默认），DOD=按需。标签栈 32bit 每项：Label 20+EXP 3(ToS)+S 1(底=1)+TTL 8。LFIB 转发不解析 IP。',
  ['LDP 与 BGP 混','忘 EXP 用于 QoS']),

C('C-QOS','P-NET-QOS','中频','非G字典','IntServ vs DiffServ 差别？RSVP/DSCP/流量 policing/shaping 分别做什么？',
  [U('IntServ 每流预留','RSVP 逐流',['IntServ','RSVP','每流']),
   U('DiffServ 按类','DSCP 64 类，边缘分类',['DiffServ','DSCP','按类','PHB']),
   U('RSVP 建立 PATH/RESV','上下游协商',['PATH','RESV','RSVP']),
   U('Policing 直接丢','超速丢弃',['policing','丢弃','CIR']),
   U('Shaping 缓冲延迟','超速排队不发',['shaping','缓冲','队列'])],
  [M('Policing 就是 Shaping',['Policing.*=.*Shaping'],'Policing=丢，Shaping=缓')],
  'IntServ 精但难扩 · DiffServ 粗但通用 · Policing 丢 Shaping 缓',
  'IntServ 用 RSVP 每流预留，扩展差。DiffServ 用 DSCP 64 值分类，网络按 PHB 转发。Policing 违反契约直接丢包；Shaping 缓存延迟发送保下游不打尖。RED/WRED 随机早丢替代尾丢。',
  ['忘 DSCP 6 位','Policing 与 Shaping 混']),

C('C-APP-PORTS','P-NET-APP','高频','G字典','HTTP/HTTPS/DNS/DHCP/FTP/SMTP/POP3/IMAP/Telnet/SSH/SNMP 的端口和传输协议？',
  [U('HTTP/HTTPS','80/443 TCP',['80','443','HTTP']),
   U('DNS 双用','UDP 53 查询 TCP 53 传送',['DNS','53']),
   U('DHCP','UDP 67 服务端/68 客户端',['DHCP','67','68']),
   U('FTP','21 控制/20 主动数据',['FTP','21','20']),
   U('邮件','SMTP 25/587 POP3 110 IMAP 143',['SMTP','25','POP3','110','IMAP','143']),
   U('远管','Telnet 23 · SSH 22',['22','23','SSH','Telnet']),
   U('SNMP','UDP 161 Get / 162 Trap',['SNMP','161','162'])],
  [M('DNS 只用 UDP',['DNS.*只.*UDP'],'区域传送用 TCP，查询用 UDP')],
  '80/443/53/67-8/21-20/25-110-143/22-23/161-2',
  'HTTP 80 TCP/HTTPS 443/DNS 53 UDP+TCP/DHCP 67-68/FTP 21+20/TFTP 69/SMTP 25 或 587 提交/POP3 110/IMAP 143/Telnet 23/SSH 22/SNMP 161 Get+162 Trap/Netconf 830。',
  ['记反 POP3/IMAP 端口','忘 DNS 区域传送 TCP']),

C('C-FTP-MODES','P-NET-APP','低频','非G字典','FTP 主动 vs 被动模式差别？防火墙后如何选？',
  [U('主动 PORT','服务器 20→客户端高端口',['主动','PORT','20.*客户']),
   U('被动 PASV','客户端→服务器高端口',['被动','PASV','服务器.*高']),
   U('防火墙友好','PASV 更适合客户端在 NAT 后',['PASV.*友好','防火墙.*PASV','NAT.*PASV'])],
  [M('主动模式更安全',['主动.*安全'],'两种都明文口令，安全看 TLS')],
  '主动 20→客户，被动客户→服务器 PASV',
  '主动=客户端开端口告诉服务器"来连"，服务器 20 号口回连；被动=客户端 PASV 让服务器告知高端口，客户端发起数据连接。防火墙后客户端选被动（客户端→服务器方向单一），服务器在防火墙选主动。',
  ['模式记反','忘 FTPS/SFTP 才是加密']),

C('C-SSH-TELNET','P-NET-APP','中频','非G字典','Telnet 和 SSH 主要差别？SSH 建立过程？',
  [U('明文 vs 加密','Telnet 明文口令易嗅探',['明文','嗅探','Sniffer']),
   U('SSH 密钥协商','非对称交换+对称数据',['密钥','协商','对称']),
   U('SSH 端口 22','TCP 22',['22','TCP.*22']),
   [U('SSH 三种认证','口令/公钥/键盘交互',['口令','公钥','键盘'])][0]],
  [M('SSH 只加密数据不验证主机',['SSH.*不验证主机'],'SSH 有主机密钥验证防 MITM')],
  'Telnet=明文=淘汰 · SSH=加密+验证主机=22',
  'Telnet 全明文，口令/数据都可嗅探；SSH 用主机密钥认证服务器（防 MITM）→非对称协商对称会话密钥→对称加密数据+完整性校验。支持口令/公钥/键盘交互 3 种认证。端口 22。',
  ['记 SSH 只对称','忘主机密钥'])
];
db.items = db.items.concat(NEW);
fs.writeFileSync(P, JSON.stringify(db, null, 2), 'utf-8');
console.log(`extend-concepts 追加 ${NEW.length} 条，总 ${db.items.length}`);
