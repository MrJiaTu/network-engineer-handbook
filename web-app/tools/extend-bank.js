// extend-bank.js · 给 question-bank.json 追加事实卡，覆盖 top 缺口考点
// 用法：node tools/extend-bank.js
const fs = require('fs');
const path = require('path');
const BANK = path.resolve(__dirname, 'question-bank.json');
const b = JSON.parse(fs.readFileSync(BANK, 'utf-8'));

// 卡：{ s 题干, a 正解, w 干扰 x3, x 解析, d 难度, c 概念类型 }
const C = (s,a,w,x,d=3,c='非G字典')=>({s,a,w,x,d,c});

const ADD = {
  'P-ARCH-TCPIP':[
    C('TCP/IP 参考模型自下向上第 2 层是（）。','网际层',['网络接口层','传输层','应用层'],'四层：接口/网际/传输/应用',2,'G字典'),
    C('下列协议位于 TCP/IP 传输层的是（）。','TCP 和 UDP',['IP 和 ARP','HTTP 和 FTP','Ethernet 和 PPP'],'传输层=TCP/UDP；网际层=IP/ICMP/ARP',1,'非G字典'),
    C('ICMP 在 TCP/IP 模型中位于（）。','网际层',['传输层','应用层','网络接口层'],'ICMP 封装 IP 载荷属网络层/网际层',2,'G字典'),
    C('UDP 段封装在（）中传输。','IP 数据报',['TCP 流','以太网帧','PPP 帧'],'UDP→IP→二层帧，网络层载荷',1,'非G字典'),
    C('TCP/IP 与 OSI 参考模型关系正确的是（）。','TCP/IP 是工程实现，OSI 是理论参考模型',['OSI 更流行','完全一样','OSI 有 4 层'],'事实标准 vs 学术模型',2,'非G字典'),
    C('HTTP 报文在 TCP/IP 中位于（）。','应用层',['传输层','网际层','网络接口层'],'HTTP/DNS/FTP 都属应用层',1,'G字典'),
    C('Ethernet II 帧位于 TCP/IP 的（）。','网络接口层',['网际层','传输层','应用层'],'网卡+二层协议属接口层',1,'G字典'),
    C('TCP/IP 网际层协议号 17 代表（）。','UDP',['TCP','ICMP','OSPF'],'协议号：1 ICMP，6 TCP，17 UDP，89 OSPF',2,'G字典')
  ],
  'P-COMM-SHANNON':[
    C('带宽 4kHz,信噪比 30dB(S/N=1000)，香农极限约（）kbps。','39.8',['16','32','64'],'C=4000×log₂(1001)≈39.8kbps',4,'非G字典'),
    C('奈氏公式 C=2W·log₂M，其中 M 表示（）。','码元的状态数/电平数',['带宽','时延','噪声'],'M 是符号离散级数，如 QAM16 的 16',3,'非G字典'),
    C('无噪声带宽 8kHz，采用 4 电平传输，数据速率是（）kbps。','32',['16','8','64'],'C=2×8000×log₂4=32kbps',3,'非G字典'),
    C('信噪比 20dB 对应的 S/N 线性值是（）。','100',['20','1000','10000'],'S/N=10^(20/10)=100',2,'非G字典'),
    C('波特率 2400Bd 采用 QAM16，比特率是（）bps。','9600',['2400','4800','19200'],'2400×log₂16=2400×4=9600',3,'非G字典'),
    C('香农公式给出的意义是（）。','有噪信道的理论最大比特率上限',['实际吞吐量','符号率上限','传播时延'],'香农是极限，实际达不到',2,'非G字典'),
    C('电话语音 8kHz 采样 13bit 编码，PCM 码率约（）kbps。','64',['32','56','128'],'8000×8=64kbps(E1 TDM 时隙)',3,'非G字典'),
    C('若要求信道速率翻倍，下列最省带宽的做法是（）。','增加码元状态数 M',['加倍带宽','降低噪声','减小 MTU'],'奈氏 C=2W·log₂M，加大 M 比 W 更经济',4,'非G字典')
  ],
  'P-NET-NAT':[
    C('内网 10.0.0.0/24 数百台共享 1 个公网 IP 上网，使用的是（）。','NAPT',['静态 NAT','动态 NAT','NAT Server'],'NAPT 端口复用=多对一',2,'非G字典'),
    C('NAT 转换表 5 元组不包含（）。','源 MAC',['源 IP','目的 IP','源端口'],'NAT 只关心三/四层',3,'非G字典'),
    C('对外发布内网 192.168.1.10:80 供公网访问，用（）。','NAT Server（静态反向）',['NAPT','动态 NAT','Easy IP'],'NAT Server=外网主动访问内网服务器',2,'非G字典'),
    C('动态 NAT 与 NAPT 的核心差别（）。','动态仍 1:1，NAPT 端口复用多对一',['动态用组播','NAPT 需要公网 ippool','完全等价'],'池大小=动态并发上限',3,'非G字典'),
    C('接口动态获公网 IP 时共享上网通常用（）。','Easy IP(nat outbound 不带地址组)',['NAT Server','静态 NAT','NAT 多实例'],'PPPoE 拨号典型',4,'非G字典'),
    C('NAT 最主要的问题（）。','破坏端到端+外网无法主动连入',['降低速度','加密缺失','丢包率上升'],'NAT 让内部服务不可达',2,'非G字典'),
    C('华为查看当前 NAT 转换表命令（）。','display nat session all',['display nat table','show nat translations','display nat translation'],'华为风格',3,'G字典'),
    C('下列 NAT 类型允许一台内网主机固定映射一个公网 IP 是（）。','静态 NAT',['动态 NAT','NAPT','Easy IP'],'静态=永久 1:1',1,'非G字典')
  ],
  'P-SEC-SIGN':[
    C('数字签名主要提供（）。','完整性+源认证+不可否认',['机密性','可用性','抗 DDoS'],'签名不加密数据本身',2,'非G字典'),
    C('RSA 签名过程用（）加密摘要。','发送方私钥',['发送方公钥','接收方私钥','对称密钥'],'私钥签，公钥验',2,'非G字典'),
    C('MD5 摘要长度（）位。','128',['160','256','512'],'MD5=128,SHA-1=160,SHA-256=256',1,'G字典'),
    C('SHA-256 摘要长度（）位。','256',['128','160','512'],'名字即长度',1,'G字典'),
    C('HMAC 与数字签名的最大差别（）。','HMAC 无法提供不可否认（共享密钥）',['HMAC 更慢','签名只用哈希','HMAC 更强'],'双方都能算→不不可否认',4,'非G字典'),
    C('下列不属于哈希函数要求的是（）。','可逆',['抗碰撞','单向','定长输出'],'哈希要求单向不可逆',2,'非G字典'),
    C('报文摘要+非对称加密组合常用于（）。','数字签名',['对称密钥分发','MAC','校验和'],'签名=摘要+私钥加密',1,'非G字典'),
    C('SHA-1 输出（）位。','160',['128','256','512'],'SHA-1=160；已不安全',2,'G字典')
  ],
  'P-SEC-PKI':[
    C('PKI 中负责审核身份+提交申请给 CA 的是（）。','RA',['CA','CRL','OCSP'],'RA=Registration Authority',2,'非G字典'),
    C('X.509 数字证书不包含（）。','持有者私钥',['公钥','有效期','CA 签名'],'证书=公钥+身份+CA 签名',2,'非G字典'),
    C('CRL 的缺点是（）。','列表大+更新滞后',['在线查询慢','不能吊销','无法验证'],'定期发布，实时性差',3,'非G字典'),
    C('OCSP 相比 CRL 优点（）。','在线实时查询吊销状态',['离线更快','不需要网络','加密更强'],'在线状态协议',2,'非G字典'),
    C('信任链根 CA 的证书特点是（）。','自签名',['由上级签发','不需要签名','含私钥'],'根自签，逐级验签到终端',3,'非G字典'),
    C('下列不属于 PKI 组件的是（）。','防火墙',['CA','RA','CRL'],'防火墙不属 PKI',1,'非G字典'),
    C('证书吊销的典型原因不包括（）。','证书持有人换电脑',['私钥泄露','员工离职','证书过期'],'正常换机不需吊销',3,'非G字典'),
    C('X.509 证书版本号 v3 增加的字段主要是（）。','扩展字段（Key Usage/Alternative Name 等）',['序列号','公钥','签名算法'],'v1 基础，v3 加扩展',4,'非G字典')
  ],
  'P-SEC-ATTACK':[
    C('SYN Flood 攻击利用 TCP 的（）。','三次握手半开队列耗尽',['四次挥手','滑动窗口','Nagle 算法'],'只发 SYN 不回 ACK',3,'非G字典'),
    C('DNS 反射放大攻击利用（）。','DNS 应答远大于请求+开放递归解析器',['DNS 加密缺失','区域传送','缓存污染'],'放大比可达 30-50 倍',4,'非G字典'),
    C('SQL 注入根本原因是（）。','用户输入拼接进 SQL 语句',['数据库慢','密码弱','未启 HTTPS'],'参数化查询根治',2,'非G字典'),
    C('XSS 与 CSRF 的核心区别（）。','XSS 塞脚本盗 cookie，CSRF 借登录伪造请求',['完全相同','XSS 需登录','CSRF 只 GET'],'跨站脚本 vs 跨站请求伪造',3,'非G字典'),
    C('APT 攻击的特征（）。','长期潜伏+定向+多阶段',['一次爆发','广播洪水','病毒扩散'],'Advanced Persistent Threat',3,'非G字典'),
    C('防 ARP 欺骗最有效（）。','DAI 动态 ARP 检测+IPSG',['STP','VLAN 划分','DHCP Snooping 单独'],'Snooping 提供绑定表，DAI 校验',4,'非G字典'),
    C('勒索软件混合加密中，非对称主要用于（）。','保护对称密钥（数据本身用对称）',['签名','哈希','压缩'],'对称加密数据，非对称加密对称密钥',4,'非G字典'),
    C('社会工程学攻击主要利用（）。','人的心理弱点',['软件漏洞','协议缺陷','硬件故障'],'钓鱼/ pretexting 都靠人',2,'非G字典')
  ],
  'P-MGMT-FAULT':[
    C('网络故障排查自底向上第一步检查（）。','物理层（线缆/接口状态）',['路由表','ACL','应用'],'OSI 从下往上',2,'非G字典'),
    C('display interface 主要看（）。','接口物理/协议状态、错包、速率',['路由表','MAC 表','ARP'],'接口层排查首选',2,'非G字典'),
    C('Ping 通网关但 Ping 不通公网，最可能（）。','出口路由/NAT/ACL 问题',['网卡坏','网线松','DNS 挂了'],'网关通=二层通，公网不通=三层/边界',3,'非G字典'),
    C('Tracert 到某跳 * 星号表示（）。','该跳不回 ICMP TTL 超时',['网络断开','目标故障','防火墙全封'],'单跳不回不代表全断',3,'非G字典'),
    C('换 DNS 后网站可访问 IP 直连也可，最可能（）。','DNS 被劫持或解析故障',['网卡故障','ARP 欺骗','MTU 问题'],'DNS 症状典型',3,'非G字典'),
    C('display current-configuration 用于（）。','查当前生效配置',['保存配置','清空','比较版本'],'排错常配合 | include 过滤',2,'G字典'),
    C('替换/交叉测试属于哪种排错方法（）。','替换法/部件对换',['分段法','分层法','对比法'],'硬件故障常用',3,'非G字典'),
    C('OSPF 邻居卡在 ExStart 首要怀疑（）。','MTU 不匹配',['认证失败','区域不匹配','网段没宣告','Router ID 冲突'],'ExStart 后 Exchange 需要 DD 分片',4,'非G字典')
  ],
  'P-NEW-WIFI6':[
    C('Wi-Fi 6 的 IEEE 标准号是（）。','802.11ax',['802.11ac','802.11ad','802.11be'],'ax=Wi-Fi 6；ac=Wi-Fi 5；be=Wi-Fi 7',1,'G字典'),
    C('Wi-Fi 6 的 OFDMA 主要解决（）。','多用户并发+小带宽业务占整信道',['加密','覆盖','漫游'],'子载波分 RU 服务多站',3,'非G字典'),
    C('BSS Coloring 用于（）。','识别邻近 BSS 降低同频干扰',['加密','省电','QoS'],'色标区分自己/邻居 BSS',3,'非G字典'),
    C('Wi-Fi 6 相比 Wi-Fi 5 新增支持（）方向的 MU-MIMO。','上行',['下行','双工','广播'],'Wi-Fi 5 只支持下行',3,'非G字典'),
    C('Wi-Fi 6 调制最高可达（）。','1024-QAM',['256-QAM','64-QAM','4096-QAM'],'4096-QAM 是 Wi-Fi 7',2,'G字典'),
    C('TWT 目标唤醒时间主要（）。','省电（协商唤醒时刻）',['提速','抗干扰','扩覆盖'],'延长休眠周期',3,'非G字典'),
    C('Wi-Fi 7 (802.11be) 关键技术（）。','MLO 多链路聚合+320MHz+4096-QAM',['仅 OFDM','只 5GHz','不支持 MU-MIMO'],'比 6 更宽更快更稳',3,'非G字典'),
    C('Wi-Fi 6 理论峰值速率（160MHz+1024QAM 8×8）约（）Gbps。','9.6',['1.3','3.5','6.9'],'ac 3.5/6.9，ax 9.6',2,'G字典')
  ],
  'P-CASE-IP':[
    C('需求 60 台主机的子网最少掩码是（）。','/26',['/25','/27','/28'],'2⁶-2=62 ≥60',2,'非G字典'),
    C('192.168.10.0/23 的可用主机数是（）。','510',['512','254','1022'],'2⁹-2=510',2,'非G字典'),
    C('将 172.16.0.0/16 划 8 个子网，掩码是（）。','/19',['/18','/20','/21'],'16+log₂8=19',2,'非G字典'),
    C('10.1.4.0/24 与 10.1.5.0/24 汇总（）。','10.1.4.0/23',['10.1.0.0/22','10.1.4.0/22','10.0.0.0/8'],'第 3 字节末位不同→/23',3,'非G字典'),
    C('某子网 192.168.1.128/26 的广播地址是（）。','192.168.1.191',['192.168.1.127','192.168.1.255','192.168.1.192'],'/26 步长 64，128-191 广播=.191',3,'非G字典'),
    C('VLSM 分配原则不包括（）。','跳着分配便于记忆',['从大到小','从 0 开始连续','不重叠'],'从大到小连续排',2,'非G字典'),
    C('为 6 台主机的点对点链路最经济的掩码（）。','/29',['/28','/27','/26'],'2³-2=6 刚好',3,'非G字典'),
    C('网络号 10.0.0.0/30 的可用主机（）。','2',['4','1','0'],'/30 主机 2 位，2²-2=2',2,'非G字典')
  ],
  'P-CASE-STP':[
    C('华为交换机全局启用 STP 命令（）。','stp enable',['spanning-tree enable','stp on','spanning-tree'],'华为风格 stp enable',2,'G字典'),
    C('将交换机设为根桥优先级最高（数值最小）命令（）。','stp priority 0',['stp root primary','stp cost 0','stp priority 4096'],'priority 越小越优',3,'非G字典'),
    C('华为端口设为边缘端口命令（）。','stp edged-port enable',['stp portfast','stp boundary access','portfast enable'],'Cisco 用 spanning-tree portfast',3,'G字典'),
    C('RSTP 相比 STP 少了哪两种状态（）。','Listening 和 Learning',['Blocking','Disabled','Forwarding'],'RSTP 只有 Discarding/learning/forwarding',3,'非G字典'),
    C('MSTP 区域名+修订级别+版本号必须一致，配置命令（）。','region-name/revision-level/digest-name',['region-id','mst-instance','vlan-mapping'],'三致才同一 MST 域',4,'非G字典'),
    C('把 VLAN 10 映射到 MST 实例 1 命令（）。','instance 1 vlan 10',['vlan 10 instance 1','map vlan 10 instance 1','mst 1 vlan 10'],'MSTP 实例映射',4,'G字典'),
    C('查看 STP 邻居状态命令（）。','display stp brief',['display stp peer','show stp neighbor','display stp neighbor'],'华为 style',3,'G字典'),
    C('端口路径开销设置命令（）。','stp cost 20000',['stp priority','stp port priority','stp cost-value'],'cost 影响 RP 选优',3,'非G字典')
  ],
  'P-CASE-BGP':[
    C('华为启动 BGP 进程 65001 并设 RID 命令（）。','bgp 65001 → router-id 1.1.1.1',['router bgp 65001','bgp as 65001','router-id 1.1.1.1'],'先 bgp AS，再 router-id',2,'非G字典'),
    C('配 eBGP 邻居 10.0.0.2 AS 65002 命令（）。','peer 10.0.0.2 as-number 65002',['neighbor 10.0.0.2 remote-as 65002','peer 10.0.0.2 as 65002','bgp peer 10.0.0.2 65002'],'华为风格',3,'非G字典'),
    C('BGP 宣告网段 10.1.0.0/16 命令（）。','network 10.1.0.0 255.255.0.0',['advertise 10.1.0.0/16','redistribute 10.1.0.0','route-policy 10.1.0.0'],'需在路由表已存在',3,'非G字典'),
    C('BGP 引入 OSPF 进程 1 命令（）。','import-route ospf 1',['redistribute ospf 1','import ospf 1','aggregate ospf 1'],'在 ipv4-family 下',3,'非G字典'),
    C('阻止 BGP 路由环路属性（）。','AS_Path',['Local_Pref','MED','Origin'],'含己 AS 号即丢',2,'非G字典'),
    C('BGP ORIGIN 优先级由优到劣（）。','IGP > EGP > Incomplete',['EGP > IGP > Incomplete','Incomplete > EGP > IGP','等价'],'0/1/2',4,'G字典'),
    C('BGP 建立邻居状态最终达（）。','Established',['Open','Keepalive','Active'],'BGP FSM Idle→Active→OpenSent→OpenConfirm→Estab',3,'非G字典'),
    C('BGP 保持 alive 的报文（）。','Keepalive',['Hello','Update','Notification'],'TCP 179 周期 Keepalive 默认 60s/180s hold',3,'非G字典')
  ],
  'P-CASE-DHCP':[
    C('华为 DHCP 全局开启命令（）。','dhcp enable',['service dhcp','ip dhcp pool','dhcp server enable'],'先全局开，再接口/池',2,'G字典'),
    C('DHCP 地址池配置网段+网关+DNS 命令顺序（）。','ip pool p1 → network ... mask ... → gateway-list → dns-list',['dhcp pool p1 / range / router / dns','ip dhcp pool / address / gw / dns','pool create → ipprefix → gw → dns'],'华为 ip pool',3,'非G字典'),
    C('接口从全局池分配 IP 命令（）。','dhcp select global',['ip address dhcp','dhcp server global-pool','dhcp allocate global'],'SVLAN 常用',4,'G字典'),
    C('单臂路由配置子接口的封装协议（）。','dot1q termination vid <vlan-id>',['isl encapsulation','802.1ad','q-in-q'],'VLAN 终结+子接口 IP',3,'非G字典'),
    C('三层交换做 VLAN 间路由的核心命令（）。','interface vlanif <id> + ip address',['router-on bridging','ip routing enable','vlan-route enable'],'华为 VLANIF 网关',2,'非G字典'),
    C('DHCP 排除已用地址（）。','dhcp server ip-pool p1 → excluded-ip-address 192.168.1.1 192.168.1.10',['ip dhcp excluded','no dhcp range','reserve ip'],'避免与静态冲突',4,'G字典'),
    C('DHCP 中继的接口命令（）。','dhcp relay interface vlanif ... 或 ip relay address ...',['dhcp enable','dhcp server','dhcp client'],'跨网段中继到 DHCP 服务器',4,'非G字典'),
    C('display dhcp server ip-in-use all 用于（）。','查看已分配地址',['查看池大小','查看客户端配置','查看租期'],'排错常用',3,'G字典')
  ],
  'P-CASE-GRE':[
    C('华为 GRE 隧道接口模式（）。','interface tunnel 0/0/1 → tunnel-protocol gre → source → destination',['interface gre0','interface gr 0','tunnel-create'],'tunnel 接口通用',3,'非G字典'),
    C('GRE keepalive 命令（）。','tunnel keepalive enable',['gre alive','gre heartbeat','tunnel alive'],'防止对端不可达僵持',4,'G字典'),
    C('GRE 相比 IPsec 优点（）。','支持组播+多协议',['加密更强','天然可靠','无需路由'],'IPsec 只加密单播 IP',3,'非G字典'),
    C('MPLS L3VPN 区分多租户相同前缀（）。','RD Route Distinguisher 前缀',['RT','VLAN','MAC'],'RD 8B 使相同前缀唯一',4,'非G字典'),
    C('MPLS L3VPN 跨 PE 导入导出控制（）。','Route Target RT',['RD','Label','LDP'],'BGP extended community 过滤',4,'非G字典'),
    C('VxLAN 相比 VLAN 主要解决（）。','大规模多租户+跨机房二层',['加密','QoS','路由'],'24bit VNID 1600 万段',3,'非G字典'),
    C('VxLAN 封装位置（）。','MAC in UDP，端口 4789',['MAC in IP','IP in GRE','ETH in ETH'],'VTEP 隧道穿三层',3,'非G字典'),
    C('MPLS LDP 会话建立依赖（）。','IGP 已收敛+Loopback 可达',['BGP','OSPF AS','DNS'],'LDP 走 TCP 646 靠 IGP 送达',4,'非G字典')
  ],
  'P-CASE-SERVICE':[
    C('Linux DNS 查询客户端命令（）。','nslookup / dig',['ping','traceroute','netstat'],'测试解析',1,'G字典'),
    C('BIND 主配置文件（）。','/etc/named.conf',['/etc/resolv.conf','/etc/hosts','/etc/dhcpd.conf'],'正向/反向 zone 定义',3,'G字典'),
    C('DHCP 服务器主配置文件（Linux）（）。','/etc/dhcp/dhcpd.conf',['/etc/named.conf','/etc/httpd.conf','/etc/hosts'],'subnet/range/option',3,'G字典'),
    C('vsftpd 匿名访问开关（）。','anonymous_enable=YES',['guest_enable','user_enable','ftp_anon'],'vsftpd.conf',4,'G字典'),
    C('Nginx 反向代理关键指令（）。','proxy_pass',['redirect','forward','reverse'],'upstream+proxy_pass',3,'G字典'),
    C('DNS 记录类型：邮件交换（）。','MX',['A','CNAME','TXT'],'指向邮件服务器',2,'G字典'),
    C('DNS 记录：域名别名（）。','CNAME',['A','MX','PTR'],'域名→域名',2,'G字典'),
    C('PTR 记录用于（）。','IP→域名反向解析',['域名→IP','服务定位','密钥'],'邮件反垃圾常用',3,'非G字典')
  ],
  'P-CASE-AUTH':[
    C('华为 AAA 三种认证模式（）。','AAA/-password/authentication-scheme none',['local/HWTACACS/RADIUS 全等价','AAA 只支持 local','radius 独立于 scheme'],'scheme+authentication-scheme 绑定',3,'G字典'),
    C('创建本地用户 + 密码+服务类型（）。','local-user u1 password cipher xx / local-user u1 service-type telnet ssh',['user add','create user','add-user'],'华为风格',3,'非G字典'),
    C('管理员特权级别（）。','level 15（最高）',['level 1','level 5','level 0'],'0-15，15 最高',2,'G字典'),
    C('HWTACACS+ 认证默认端口（）。','TCP 49',['UDP 1812','TCP 1812','UDP 49'],'RADIUS UDP 1812/1645 常混',4,'G字典'),
    C('RADIUS 认证默认端口（）。','UDP 1812（旧 1645）',['TCP 49','TCP 1812','UDP 49'],'共享密钥',3,'G字典'),
    C('Console 用户界面认证模式（）。','user-interface console 0 → authentication-mode aaa',['user-interface aux 0','authentication login','line con 0'], '华为风格', 3, 'G字典'),
    C('SSH 服务器端 RSA 密钥生成命令（）。','rsa local-key-pair create',['ssh enable','crypto key generate','generate ssh key'],'华为设备生成主机密钥',4,'G字典'),
    C('启用 STelnet（SSH）服务需先（）。','配置 SSH server enable + VTY 入 ssh',['只在 VTY 使能','只需 acl','只配密码'],'三步：scheme+user+vtty protocol',4,'非G字典')
  ]
};

let added = 0;
Object.entries(ADD).forEach(([pt, cards]) => {
  b[pt] = (b[pt] || []).concat(cards);
  added += cards.length;
});
fs.writeFileSync(BANK, JSON.stringify(b), 'utf-8');
console.log(`extend-bank 追加 ${added} 张事实卡，覆盖 ${Object.keys(ADD).length} 个考点`);
