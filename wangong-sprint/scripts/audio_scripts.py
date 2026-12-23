# -*- coding: utf-8 -*-
# 音频讲解文稿（原创备考讲解，不逐字引用教材）
AUDIO = [
dict(id="a01", title="子网划分：4 天里最该拿满的计算分", subtitle="块大小、网络号、广播地址、VLSM", points=["P-NET-SUBNET","P-NET-IPV4","P-CASE-IP"], script="""
这里是网工冲刺台，今天讲子网划分。先给你一句话：块大小等于二百五十六减去掩码最后一个字节。把这句话用熟，科一至少多拿两三分，科二的 IP 规划表也不会写错。
第一个考点，看前缀。斜杠后面的数字，就是网络位。斜杠二十四，掩码是二五五点二五五点二五五点零。斜杠二十六，最后一个字节是二五六减六十四，等于一九二，所以掩码是二五五点二五五点二五五点一九二。斜杠二十，第三个字节是二四零，块大小十六。你不要背整张表，记住块大小怎么来。
第二个考点，网络地址和广播地址。网络地址是块起点，广播地址是下一块起点减一。比如一零点一零点二一六点一八，斜杠二十。第三个字节二一六，除以块大小十六，向下取整，得到二〇八，所以网络地址是一零点一零点二〇八点零。广播地址是下一块二二四点零减一，也就是一零点一零点二二三点二五五。再比如一九二点一六八点一点一二三，斜杠二十六，块大小六十四。一二三落在六十四到一百二十七这一段，网络地址是点六四点零，广播地址是点一二七。这两个例子，考试最爱换数字考。
第三个考点，可用主机数。主机位是 h，可用地址是二的 h 次方减二。斜杠二十四，主机位八，可用二五四。斜杠二十六，主机位六，可用六十二。斜杠三十，主机位二，可用二，专门给点对点互联。斜杠三十一和斜杠三十二是特殊情况，不要套减二。
第四个考点，VLSM。先满足最大的子网，再分小的。比如一个部门要一百二十台，至少斜杠二十五；要六十台，斜杠二十六；要二十台，斜杠二十七；互联链路用斜杠三十。从大到小切蛋糕，才不会把大块切碎。
第五个考点，CIDR 汇总。把多个连续网段合成一条路由，找公共前缀。比如四个斜杠二十四，可以汇总成一条斜杠二十二，前提是它们正好对齐。汇总写错，最容易造成路由黑洞。
最后三个陷阱。第一，网络地址和广播地址不能配给主机。第二，掩码必须连续的一，不能写成二五五点零点二五五点零。第三，题目问“可用主机数”还是“地址总数”，差二。
听完别只过耳朵。打开刷题，做十道子网题，把块大小写在草稿纸上。下一集讲 OSPF。
"""),
dict(id="a02", title="OSPF：邻居、DR、LSA 一网打尽", subtitle="7 状态 / Hello 10-40 / 5 出 3 转 / 优先级 0 弃权", points=["P-NET-OSPF","P-CASE-OSPF","P-CASE-BFD"], script="""
这里是网工冲刺台，今天讲 OSPF。先背总口诀：死是活的四倍，五出三转，二 Way 只是认识，Full 才是真爱，优先级零就弃权。
第一块，邻居状态机。七个状态按顺序是：Down、Init、Two-Way、ExStart、Exchange、Loading、Full。Down 是没收到 Hello；Init 是收到了对方 Hello，但自己不在对方邻居表里；Two-Way 是双向通信，广播网在这里选 DR 和 BDR；ExStart 选主从；Exchange 交换数据库摘要；Loading 请求缺失的 LSA；Full 是数据库同步完成。考试常问：卡在 Init 是什么原因？通常是单向通信、认证或掩码不匹配。卡在 ExStart 多半是 MTU 不一致。卡在 Two-Way 可能是优先级为零，不参与选举。
第二块，Hello 和 Dead。广播网和点对点网络默认 Hello 十秒，Dead 四十秒，正好四倍。NBMA 和点对多点网络默认 Hello 三十秒，Dead 一百二十秒。两端 Hello、Dead、区域、认证、掩码必须匹配，否则邻居起不来。
第三块，DR 和 BDR。优先级越大越优先，默认是一；优先级为零表示弃权，不参加选举，状态停在 Two-Way。优先级相同，比 Router ID，越大越优先。DR 负责广播网中所有路由器的 LSA 同步，减少邻接数量。DR 不是“性能最好的路由器”，是选出来的。
第四块，LSA 类型。一类是路由器 LSA，每台路由器都发；二类是网络 LSA，DR 发；三类是区域间 LSA，由 ABR 转换；四类是 ASBR 汇总，由 ABR 发；五类是外部 LSA，由 ASBR 发；七类是 NSSA 区域的外部 LSA，在 NSSA 内部用七类，出了区域由 ABR 转成五类。口诀是五出三转：五类由 ASBR 出，三类由 ABR 转。看到 Type 三就选 ABR，看到 Type 五就选 ASBR，看到 Type 七就选 NSSA。
第五块，区域和开销。骨干区域是零，其他区域必须跟骨干区域相连。ABR 连接多个区域，ASBR 引入外部路由。开销等于参考带宽除以接口带宽，默认参考一百兆。千兆口开销是一，百兆口是十，十兆口是一百。考试常问为什么选某条路径，先比开销。
最后讲配置。华为命令：ospf 一，router-id 一点一点一点一；area 零；network 一零点零点零点零，零点零点零点二五五。注意 network 后面是反掩码，不是子网掩码。Router ID 必须唯一。两条命令写错，案例题就丢分。
下一集讲 VLAN 和 STP。
"""),
dict(id="a03", title="VLAN 与 STP：Access、Trunk、根桥、P/A", subtitle="打标签规则 / Native VLAN / 根桥选举 / 边缘端口", points=["P-LAN-VLAN","P-LAN-STP","P-CASE-VLAN","P-CASE-STP"], script="""
这里是网工冲刺台，今天讲 VLAN 和 STP。先背：Access 打一个，Trunk 认标签；Native 不打标签，两端要一致；根桥选小，根端口选近；边缘端口不等延，P/A 握手秒收敛。
第一块，VLAN 的作用。VLAN 在二层隔离广播域。不同 VLAN 默认不能通信，必须经过三层：单臂路由或者三层交换机的 VLANIF 接口。VLAN 一到四〇九四是可用范围，其中一和一千零一到一千零二十四有特殊用途。
第二块，Access 和 Trunk 的收发光规则。Access 口收到无标签帧，打上 PVID，发出去的时候去掉标签。Trunk 口收到无标签帧，打上 PVID；收到带标签帧，如果在允许列表里就保留标签转发，不在就丢弃。发出去的时候，Native VLAN 不打标签，其他 VLAN 带标签。这就是常说的“Trunk 认一不认十”，一默认是 Native，不打标签，十要打标签。两端 Native VLAN 不一致，会导致 VLAN 一环路或通信异常。
第三块，VLAN 间路由。两种方案：单臂路由，路由器一个物理口划多个子接口，每个子接口 dot1q termination vid 对应 VLAN；三层交换，直接配 VLANIF 接口，配 IP 当网关。案例题常考：PC 的网关应该指向 VLANIF 地址，不是交换机管理地址。
第四块，STP 根桥。桥 ID 等于优先级加 MAC 地址。优先级默认三万二千七百六十八，越小越优先，必须是四千零九十六的倍数。根桥选桥 ID 最小的。根端口选到根桥路径开销最小的；指定端口选每条链路上到根桥开销最小的。端口状态从 Blocking、Listening、Learning 到 Forwarding。RSTP 简化为 Discarding、Learning、Forwarding。
第五块，RSTP 快速收敛。边缘端口直接进入 Forwarding，不参与生成树；P/A 握手，也就是 Proposal 和 Agreement，在点对点链路上快速切换。MSTP 把多个 VLAN 映射到不同实例，实现负载分担。
最后讲配置。VLAN：system-view，vlan 十，interface GigabitEthernet 零杠零杠一，port link-type access，port default vlan 十。Trunk：port link-type trunk，port trunk allow-pass vlan 十 二十。STP：stp mode rstp，stp root primary，接口下 stp edged-port enable，全局 stp bpdu-protection。
陷阱有三个：Trunk 不放行 VLAN，VLANIF 也不通；边缘端口收到 BPDU 会失去边缘属性；根桥优先级要写四千零九十六的倍数。
下一集讲 ACL 和 NAT。
"""),
dict(id="a04", title="ACL 与 NAT：2 千基本、3 千高级、NAPT 和 Server", subtitle="通配符 / 方向 / 隐含拒绝 / 源 NAT / 反向映射", points=["P-NET-ACL","P-NET-NAT","P-CASE-ACL","P-CASE-NAT"], script="""
这里是网工冲刺台，今天讲 ACL 和 NAT。先背：两千基本，三千高级；从上往下，命中即停，末尾全拒；NAPT 多个口，NAT 一个头；Server 反过来，外网进内网。
第一块，ACL 编号。华为基本 ACL 是两千到二九九九，只匹配源 IP；高级 ACL 是三千到三九九九，能匹配协议、源、目的、端口、TCP 标志。Cisco 的标准 ACL 是一到九十九，扩展是一百到一百九十九，别混。
第二块，通配符。通配符里的零表示必须匹配，一表示忽略。反掩码等于二五五点二五五点二五五点二五五减去子网掩码。比如匹配一九二点一六八点一点零斜杠二十四，源写一九二点一六八点一点零，通配符写零点零点零点二五五。匹配单个主机，通配符写四个零。
第三块，方向和默认动作。ACL 要应用到接口，并指定 inbound 或 outbound。写反方向等于没配。末尾隐含 deny any，所以放行必要的流量后，最好显式写 permit ip。ACL 也常被 NAT、路由策略、防火墙策略引用。
第四块，NAT 类型。静态 NAT 一对一；动态 NAT 从地址池分配；NAPT 同时转换 IP 和端口，多个内网地址共享一个公网地址；NAT Server 是外网主动访问内网服务器，做公网地址和端口的反向映射。NAT 转换表不包含 MAC 地址，只关心三层和四层。
第五块，配置。源 NAT：acl number 二〇〇〇；rule 五 permit source 一九二点一六八点一点零 零点零点零点二五五；interface GigabitEthernet 零杠零杠一；nat outbound 二〇〇〇。NAT Server：nat server protocol tcp global 二〇二点一点一点十 八十 inside 一九二点一六八点一点十 八十。
三个陷阱。第一，ACL 不生效，先看有没有应用到接口、方向对不对。第二，NAT Server 写反方向，外网访问不了。第三，只配 NAT 不配安全策略，防火墙还是不通。
下一集讲密码学和国密。
"""),
dict(id="a05", title="密码学与国密：2 双 3 散 4 对齐", subtitle="对称/非对称、SM2/SM3/SM4、签名、证书", points=["P-SEC-CRYPTO","P-SEC-SM","P-SEC-SIGN","P-SEC-PKI"], script="""
这里是网工冲刺台，今天讲密码学。先背：对称快，非对称巧；私钥签名，公钥验证；二双三散四对齐；CA 担保公钥，证书链到根。
第一块，对称加密。同一个密钥加密和解密，速度快，适合大数据。DES 密钥五十六位，已经不安全；3DES 是三次 DES；AES 支持一二八、一九二、二五六位；国密 SM4 分组和密钥都是一二八位。对称加密的难点是密钥怎么安全分发。
第二块，非对称加密。公钥加密、私钥解密，或者私钥签名、公钥验证。RSA 基于大数分解，ECC 基于椭圆曲线，SM2 也是椭圆曲线。非对称速度慢，所以实际用混合加密：用非对称传一个对称会话密钥，再用对称加密数据。TLS 就是这么做的。
第三块，哈希和签名。哈希是单向摘要，不能还原，MD5 一二八位已不安全，SHA-1 不安全，SHA-256 和 SM3 常用。数字签名的流程是：先对报文做哈希，再用发送方私钥加密摘要，附在报文后面；接收方用发送方公钥解密摘要，再自己算一遍比对。签名保证完整性、身份认证和不可否认，但不保证机密性。
第四块，国密。SM2 是非对称，用于签名和密钥交换；SM3 是摘要，输出二五六位；SM4 是对称分组，分组和密钥都是一二八位；SM9 是基于标识的密码。口诀：二双，非对称签名；三散，摘要；四对齐，对称一二八。不要选反：SM2 不是哈希，SM3 不是加密，SM4 不是非对称。
第五块，PKI。CA 签发证书，RA 审核身份，证书把公钥和身份绑定。证书里有主体、公钥、有效期、签发者、序列号和 CA 签名。吊销状态看 CRL 或 OCSP，OCSP 实时性更好。信任链从终端到中间 CA 再到根 CA，根证书是自签名的。
三个陷阱：证书不加密数据，只证明公钥归属；签名不加密报文；哈希不是加密。下一集讲防火墙、IPSec 和 VPN。
"""),
dict(id="a06", title="防火墙、IPSec、VPN：区域、AH/ESP、隧道", subtitle="Trust 85 / Untrust 5 / DMZ 50 / AH 51 / ESP 50 / IKE 500", points=["P-SEC-IPSEC","P-SEC-FW","P-SEC-IDS","P-CASE-FW","P-CASE-VPN"], script="""
这里是网工冲刺台，今天讲防火墙、IPSec 和 VPN。先背：包过滤看头，状态检测看表，应用层看内容；Trust 八十五，Untrust 五，DMZ 五十；AH 认证，ESP 加密；传输护端，隧道护网关；IKE 五百，NAT 穿越四五零零。
第一块，防火墙三代。包过滤看五元组，速度快，但不懂会话；状态检测维护连接表，回包自动放行；应用层代理深度检测内容，安全但性能开销大。华为 USG 的安全区域默认优先级：Trust 八十五，DMZ 五十，Untrust 五，Local 一百。优先级高的访问低的，默认放行；反方向要写策略。
第二块，安全策略。五要素：源区域、目的区域、源地址、目的地址、服务，再加动作。默认拒绝。配置顺序是从上往下，命中即停。只配 NAT 不配策略，流量还是不通。外网访问 DMZ 服务器，要做 NAT Server 并放行 Untrust 到 DMZ。
第三块，IPSec。工作在网络层。AH 协议号五十一，只认证不加密；ESP 协议号五十，加密加认证。传输模式保护端到端，隧道模式保护网关到网关，VPN 常用隧道模式。IKE 用 UDP 五百，NAT 穿越用四五零零。IKE 两个阶段：第一阶段建 ISAKMP SA，第二阶段建 IPSec SA。感兴趣流用 ACL 定义，写反或漏网段是 VPN 不通的第一原因。
第四块，SSL VPN 和 GRE。SSL VPN 用四四三端口，适合移动办公；GRE 本身不加密，要配合 IPSec；L2TP over IPSec 适合拨号接入。MPLS VPN 用 VRF、RD、RT 隔离路由。
第五块，IDS、IPS、WAF。IDS 旁路检测，只告警；IPS 串联，能阻断；WAF 专防 Web 的 SQL 注入、XSS、CC 攻击；堡垒机做运维审计；漏洞扫描找已知漏洞。别把 IDS 说成能阻断。
三个陷阱：AH 不加密；IPSec 不是应用层；防火墙只配 NAT 不配策略不通。下一集讲 TCP 和应用层。
"""),
dict(id="a07", title="TCP/UDP 与应用层：握手、2MSL、端口表", subtitle="三次握手 / 四次挥手 / 流量控制 vs 拥塞控制 / 常用端口", points=["P-NET-TCP","P-NET-UDP","P-NET-APP"], script="""
这里是网工冲刺台，今天讲 TCP、UDP 和应用层。先背：三次握手，SYN、SYN-ACK、ACK；四次挥手，FIN、ACK、FIN、ACK；TIME_WAIT 等二倍 MSL；流量控制看接收窗口，拥塞控制看网络。
第一块，三次握手。客户端发 SYN，序号 x；服务器回 SYN 加 ACK，序号 y，确认号 x 加一；客户端再回 ACK，确认号 y 加一。为什么不能两次？因为服务器无法确认客户端收到了自己的 SYN，也无法确认客户端还有发送意愿。SYN 和 FIN 各占一个序号。
第二块，四次挥手。主动关闭方发 FIN；对方回 ACK；对方处理完再发 FIN；主动方回 ACK。主动关闭方进入 TIME_WAIT，等二倍 MSL，也就是两个最大报文生存期。目的有两个：确保最后一个 ACK 能到达，以及让老连接的重复报文自然消亡。
第三块，流量控制和拥塞控制。流量控制是接收方告诉发送方“我还能收多少”，用滑动窗口。拥塞控制是发送方根据网络状态调整，四个阶段：慢启动、拥塞避免、快重传、快恢复。慢启动窗口指数增长，到阈值后线性增长；超时就把阈值减半，窗口回到一；收到三个重复 ACK 就快重传。
第四块，UDP。无连接、不可靠、首部只有八个字节。适合 DNS、DHCP、视频、语音和 QUIC 的底层。UDP 可以广播和组播，TCP 只能单播。
第五块，端口表。DNS 五十三，UDP 查询、TCP 区域传送；DHCP 客户端六十八、服务器六十七；HTTP 八十，HTTPS 四四三；FTP 控制二十一，主动数据二十；SMTP 二十五，POP3 一百一十，IMAP 一百四十三；Telnet 二十三，SSH 二十二；SNMP 一百六十一，Trap 一百六十二。
第六块，DHCP 四步：Discover、Offer、Request、Ack，记 DORA。DNS 查询：客户端到本地 DNS 是递归，本地 DNS 到根、顶级、权威是迭代。
三个陷阱：流量控制不是拥塞控制；TCP 的窗口字段是接收窗口；DNS 大响应会转 TCP 五十三。下一集讲数据通信公式。
"""),
dict(id="a08", title="数据通信：奈氏、香农、海明、CRC", subtitle="30dB=1000 / 2Wlog2M / Wlog2(1+S/N) / 2^r≥k+r+1", points=["P-COMM-SHANNON","P-COMM-MOD","P-COMM-MUX","P-COMM-ECC"], script="""
这里是网工冲刺台，今天讲数据通信，内容不多，但都是计算送分题。先背：奈氏数电平，香农看信噪；三十 dB 是一千倍；海明纠一位，CRC 看余数；频分同时、时分轮流、波分多色、码分不同码。
第一块，奈奎斯特。无噪声、带宽 W、每个码元 M 个电平，最大数据率等于二 W 乘以 log 二 M。比如带宽八千赫兹，四电平，二乘八千乘二，等于三十二 kbps。
第二块，香农。有噪声，最大数据率等于 W 乘以 log 二括号一加信噪比。注意信噪比是比值，不是 dB。三十 dB 等于十的三次方，也就是一千。带宽四千赫兹、三十 dB，就是四千乘以 log 二一千零一，约等于三十九点八 kbps。二十 dB 是一百，十 dB 是十。
第三块，编码和调制。数字到数字用编码，常见 NRZ、曼彻斯特、差分曼彻斯特、四 B 五 B。曼彻斯特编码每个比特中间跳变，自带时钟，但效率只有百分之五十。数字到模拟用调制：ASK 调幅、FSK 调频、PSK 调相、QAM 幅相联合。波特率乘每个码元的比特数等于比特率。
第四块，复用。FDM 频分，同时不同频；TDM 时分，同频不同时；WDM 波分，光纤里多个波长；CDMA 码分，用正交码区分用户。统计时分复用按需分配时隙，效率更高。
第五块，差错控制。奇偶校验只能检错，不能纠错。海明码，信息位 k，监督位 r，要满足二的 r 次方大于等于 k 加 r 加一；k 等于四时，r 等于三。CRC 把信息位补 r 个零，模二除以生成多项式，余数就是校验位。生成多项式最高次幂是几，余数就是几位。
三个陷阱：公式别混，给信噪比用香农，给电平数用奈氏；W 的单位是赫兹，结果单位是 bps；CRC 只检错，海明能纠一位。
下一集讲网络管理和新技术。
"""),
dict(id="a09", title="管理、存储与新技术：背表拿分", subtitle="RAID / SNMP / Linux / SDN / 5G / 零信任 / Wi-Fi 6", points=["P-MGMT-RAID","P-MGMT-STORAGE","P-MGMT-SNMP","P-MGMT-LINUX","P-NEW-SDN","P-NEW-5G","P-NEW-ZT","P-NEW-WIFI6","P-NEW-CLOUD"], script="""
这里是网工冲刺台，今天讲网络管理、存储和新技术。这部分概念多，但考题直接，背表就能拿分。
第一块，RAID。RAID 零是条带，没有冗余，利用率百分百，坏一块全丢。RAID 一是镜像，利用率百分之五十，允许坏一块。RAID 五至少三块盘，一块校验，容量是 n 减一，允许坏一块。RAID 六至少四块，两块校验，容量 n 减二，允许坏两块。RAID 十至少四块，先镜像再条带，利用率百分之五十。记住：RAID 不是备份。
第二块，存储。DAS 直连，NAS 是文件级，走 NFS 或 SMB；SAN 是块级，走 FC 或 iSCSI；分布式存储靠多副本或纠删码横向扩展。备份三二一：三份数据、两种介质、一份异地。
第三块，SNMP。管理站、代理、MIB。Get 和 Set 用 UDP 一百六十一，Trap 用一百六十二。v1 和 v2c 用 community 明文，v3 增加认证和加密。FCAPS 是故障、配置、计费、性能、安全。
第四块，Linux。grep 搜文件内容，find 找文件，df 看文件系统，du 看目录，ps 和 top 看进程，ss 和 netstat 看端口，systemctl 管服务。配置在 etc，日志在 var，用户在家目录。
第五块，SDN 和 NFV。SDN 控制面和数据面分离，控制器集中管理，北向 REST 给应用，南向 OpenFlow 管设备。NFV 把防火墙、路由器等功能软件化，跑在通用服务器上。一个换大脑，一个换硬件。
第六块，5G。三大场景：eMBB 大带宽、uRLLC 低时延、mMTC 大连接，口诀大低多。关键技术 OFDMA、大规模 MIMO、网络切片。SA 独立组网，NSA 非独立组网。
第七块，零信任和 Wi-Fi 6。零信任：永不信任、始终验证，以身份为中心，最小权限，微隔离。Wi-Fi 6 是 802.11ax，关键 OFDMA、MU-MIMO、BSS 着色、TWT，最高一千零二十四 QAM；Wi-Fi 6E 用六吉赫兹；Wi-Fi 7 是 802.11be，增加三百二十兆带宽、四零九六 QAM、多链路。
第八块，云网。IaaS 给虚机，PaaS 给平台，SaaS 给软件。VXLAN 用 VNI 二十四位，UDP 四七八九，解决 VLAN 四〇九四的限制。
下一集讲科二六大套路。
"""),
dict(id="a10", title="科二六大套路：考场能默写的命令", subtitle="VLAN / Trunk / 静态 / OSPF / ACL / NAPT", points=["P-CASE-VLAN","P-CASE-STP","P-CASE-STATIC","P-CASE-OSPF","P-CASE-ACL","P-CASE-NAT"], script="""
这里是网工冲刺台，今天讲科二案例的六大套路。案例题不是让你背整本书，是让你在有限时间里写出关键命令。先记住答题顺序：先读需求，列地址表，再写配置，最后验证。
套路一，VLAN。system-view；vlan 十；quit；interface GigabitEthernet 零杠零杠一；port link-type access；port default vlan 十。如果是 Trunk：port link-type trunk；port trunk allow-pass vlan 十 二十。三层网关：interface Vlanif 十；ip address 一九二点一六八点一点一 二十四。
套路二，静态路由。ip route-static 一九二点一六八点二零点零 二五五点二五五点二五五点零 下一跳。默认路由：ip route-static 零点零点零点零 零点零点零点零 下一跳。主备就改优先级。
套路三，OSPF。ospf 一 router-id 一点一点一点一；area 零；network 一零点零点零点零 零点零点零点二五五。注意是反掩码，不是子网掩码。引入外部路由用 import-route。
套路四，ACL。acl number 三千；rule 五 deny tcp source 源网段 反掩码 destination 目的地址 零 destination-port eq 八十；rule 十 permit ip。然后接口下 traffic-filter inbound acl 三千。末尾隐含拒绝，别忘了放行。
套路五，NAPT。acl number 两千；rule 五 permit source 内网网段 反掩码；interface 出接口；nat outbound 两千。NAT Server 反过来：nat server protocol tcp global 公网地址 端口 inside 内网地址 端口。
套路六，DHCP 和单臂路由。dhcp enable；ip pool 十；network 网段 mask 掩码；gateway-list 网关；dns-list。interface Vlanif 十；dhcp select global。单臂路由：interface 子接口；dot1q termination vid 十；ip address；arp broadcast enable。
最后三个考场动作。第一，先写会的，不要在一道小题上卡十分钟。第二，命令写不全也要写关键词，按点给分。第三，写完用 display 命令验证，比如 display ip routing-table、display vlan、display ospf peer。
案例题 75 分，45 分过线。六大套路每个都默写一遍，比看十遍强。下一集是考前最后一课。
"""),
dict(id="a11", title="考前最后一课：10 个陷阱与考场策略", subtitle="两科同次 45+ / 时间分配 / 机考 / 证件", points=[], script="""
这里是网工冲刺台，考前最后一课。先说最重要的一句：两科必须同一次都到四十五分，单科成绩不保留。所以不要只刷科一，科二的命令必须动手写。
第一，时间。考试十月二十四日下午两点半到六点半，两科连考，总时长二百四十分钟。科一七十五道单选，建议九十到一百分钟；科二四道案例，建议一百二十到一百三十分钟；留十分钟检查。先易后难，不会的先标记。
第二，机考。全程计算机作答，案例题要打字，可能还要画拓扑或填表。十月二十三日下午五点官方模拟平台关闭，之前一定去熟悉界面。准考证多打印两份，身份证带好，提前一小时到考点。
第三，十个高频陷阱。第一，子网网络地址和广播地址不能用。第二，OSPF 的 network 是反掩码。第三，OSPF 优先级零不参选。第四，Type 三由 ABR，Type 五由 ASBR。第五，Trunk 不放行 VLAN，VLANIF 也不通。第六，ACL 末尾隐含拒绝。第七，NAPT 多个口，NAT Server 外进内。第八，SM2 非对称、SM3 摘要、SM4 对称。第九，AH 不加密，ESP 加密。第十，TCP 的 TIME_WAIT 等二倍 MSL。
第四，送分题不要丢。知识产权大约两题，专业英语五题，网络新技术七题。英语先抓主谓宾，不要逐词翻译；新技术背关键词就能选。
第五，今晚和明晚怎么过。不要再开新资料。只做三件事：错题重刷、六大套路默写、高频口诀过一遍。每科用一套整卷找手感，但不要熬夜。
第六，考场心态。你不需要考六十五，你只需要四十五。遇到不会的题，先排除明显错误项；案例题先写框架和关键词，能拿的分先拿。考完一科不对答案，直接进入下一科。
最后，检查清单：准考证、身份证、笔、水、考点路线、闹钟。今晚早点睡。祝你一次双过。
"""),
]
