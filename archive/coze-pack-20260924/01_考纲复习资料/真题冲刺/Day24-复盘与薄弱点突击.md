# Day24 | 5月17日（周日）| 错题复盘 + 薄弱点突击

**距考试仅剩6天！** 今天是复盘日，不做新卷子，集中火力攻克历史薄弱点 🔥

---

## 📍 当前形势

| 模块 | 历史正确率 | 评级 | 今日优先级 |
|------|-----------|------|-----------|
| 网络安全 | 25%（Day8） | 🔴 最弱 | ⭐⭐⭐⭐⭐ |
| VLAN/STP | 40-80%（Day13-14） | 🟡 不稳定 | ⭐⭐⭐⭐ |
| OSPF | 80%（Day14） | 🟡 差5%达标 | ⭐⭐⭐ |
| ACL/NAT | 推送未完成 | ⚪ 待验证 | ⭐⭐⭐ |
| 配置命令 | 0练习（科二） | 🔴 零基础 | ⭐⭐⭐⭐⭐ |

**今日目标**：网络安全→85%、VLAN/STP→85%、OSPF→85%、手写1道配置案例题

---

## 🗺️ Step1：知识图谱位置

今天复习的薄弱点在OSI七层中的分布：

```
7 应用层：  HTTP/DNS/DHCP ← 命令语法记忆
6 表示层：  SM2/SM3/SM4加密 ← G字典
5 会话层：  SSL/TLS会话
4 传输层：  TCP/UDP端口 ← ACL过滤基础
3 网络层：  OSPF·ACL·NAT·IPSec ← 三大薄弱集中层！
2 数据链路层：VLAN·STP ← 不稳定模块
1 物理层：  编码/调制
```

**重点区域**：第2-3层是今天的核心战场，占科一约30题、科二几乎全部配置题。

---

## 📖 Step2：G字典快速过（记忆型，直接看答案+口诀）

### 🔴 网络安全G字典（历史25%，必过！）

| # | 概念 | 答案 | 口诀 |
|---|------|------|------|
| 1 | SM2是什么 | 非对称加密（椭圆曲线） | **2非** |
| 2 | SM3是什么 | 消息摘要（哈希），输出256位 | **3摘** |
| 3 | SM4是什么 | 对称加密（128位分组） | **4对称** |
| 4 | DES密钥长度 | 56位（有效） | **DES=56** |
| 5 | AES密钥长度 | 128/192/256位三档 | **AES三档** |
| 6 | 数字签名用什么密钥 | 发送方**私钥**签名，接收方**公钥**验证 | **私签公验** |
| 7 | 数字证书含什么 | 公钥+身份信息+CA签名（**不含私钥！**） | **证书有公无私** |
| 8 | IPSec工作层 | 网络层（第3层） | **三层安全** |
| 9 | AH vs ESP | AH只认证不加密，ESP加密+认证 | **AH只认，ESP双全** |
| 10 | SA方向性 | 单向！双向通信需2个SA | **SA单向** |
| 11 | IKE端口 | UDP 500 | **IKE=UDP500** |
| 12 | GRE特点 | 无加密的隧道封装协议 | **GRE不加密** |
| 13 | 防火墙区域优先级 | Untrust5 < DMZ50 < Trust85 < Local100 | **5外50服85内100己** |
| 14 | IDS vs IPS | IDS只检测报警，IPS检测+阻断 | **IDS报警，IPS拦住** |
| 15 | VxLAN封装 | UDP封装，VNI=24位，支持约1600万隔离 | **VxLAN=UDP+1600万** |
| 16 | IPSec两种模式 | 传输模式（原IP头不变）+隧道模式（新IP头封装） | **传不换头，隧换新头** |
| 17 | 零信任核心 | 永不信任，始终验证 | **零信任=零默认** |

### 🟡 OSPF高频易错G字典

| # | 概念 | 答案 | 口诀 |
|---|------|------|------|
| 1 | OSPF协议号 | 89 | **OSPF=89** |
| 2 | Hello/Dead间隔 | 10s/40s（广播网），4倍关系 | **Hello 10 Dead 40** |
| 3 | Type1 LSA | Router LSA，所有OSPF路由器产生 | **1=自己** |
| 4 | Type2 LSA | Network LSA，DR产生 | **2=DR** |
| 5 | Type3 LSA | Summary LSA，ABR产生 | **3=ABR** |
| 6 | Type5 LSA | AS External LSA，ASBR产生 | **5=ASBR** |
| 7 | Type7 LSA | NSSA External LSA，NSSA内ASBR产生 | **7=NSSA里的ASBR** |
| 8 | DR选举规则 | 优先级最高→Router ID最大 | **先优先级后ID** |
| 9 | 优先级为0 | 不参与DR选举（但可建立邻居） | **0=弃权** |
| 10 | 邻居vs邻接 | 2-Way=邻居，Full=邻接 | **2邻居Full邻接** |
| 11 | Stub区域 | 不允许Type-5 LSA，ABR下放默认路由 | **Stub=拒5** |
| 12 | NSSA区域 | 允许Type-7 LSA，ABR转Type-5 | **NSSA=7转5** |
| 13 | 邻接建立条件 | Hello/Dead相同、区域ID相同、认证匹配、子网掩码匹配、**Router ID不同** | **五同+一不同** |

### 🟡 VLAN/STP G字典

| # | 概念 | 答案 | 口诀 |
|---|------|------|------|
| 1 | STP端口状态 | Blocking→Listening→Learning→Forwarding | **BLLF** |
| 2 | RSTP端口状态 | Discarding→Learning→Forwarding（3种） | **DLF三态** |
| 3 | 根桥选举 | 最小桥ID（优先级+MAC） | **最小为根** |
| 4 | 根端口选举 | 到根桥路径开销最小 | **根端口=最小开销** |
| 5 | STP收敛时间 | 约50s（15s Listening+15s Learning+20s Max Age） | **STP=50秒** |
| 6 | RSTP收敛时间 | 约1-3s | **RSTP=秒级** |
| 7 | 华为Trunk命令 | port link-type trunk; port trunk allow-pass vlan X Y | **华为trunk两步走** |
| 8 | 华为查看VLAN | display vlan（非show vlan） | **华为display非show** |
| 9 | Access口命令 | port link-type access; port default vlan X | **Access=default** |
| 10 | STP定时器 | Hello=2s, Max Age=20s, Forward Delay=15s | **2-20-15** |
| 11 | LACP优先级 | 值越小优先级越高 | **LACP小=高** |

### 🟡 ACL/NAT G字典

| # | 概念 | 答案 | 口诀 |
|---|------|------|------|
| 1 | 基本ACL编号 | 2000-2999，仅匹配源IP | **基本=2千+源IP** |
| 2 | 高级ACL编号 | 3000-3999，匹配五元组 | **高级=3千+五元组** |
| 3 | ACL匹配顺序 | 规则号从小到大 | **小号优先** |
| 4 | ACL默认规则 | 最后隐含deny any | **末尾暗拒** |
| 5 | 静态NAT | 一对一，公私IP固定映射 | **静态一对一** |
| 6 | NAPT | 多对一，用端口号区分 | **NAPT用端口** |
| 7 | NAT Server | 公网IP+端口→内网IP+端口（服务器发布） | **Server=发布** |
| 8 | Easy IP | 出接口IP做NAT，无需地址池 | **Easy=接口IP** |

---

## 🗣️ Step3：非G字典口述验证（理解型，先想再说）

试着不看答案，用自己的话说一遍，然后再对照：

**1. OSPF为什么要分区域？**
→ 减少LSA泛洪范围、缩小路由表规模、降低SPF计算频率、提高网络稳定性

**2. IPSec隧道模式和传输模式的区别？**
→ 隧道=新增IP头封装整个原始包（网关到网关）；传输=原IP头不变只保护载荷（端到端）

**3. 状态检测防火墙和包过滤的区别？**
→ 包过滤只看单个包的头部信息；状态检测跟踪连接状态表，能识别属于同一会话的关联包

**4. 为什么SA是单向的？**
→ 一个SA只定义一个方向的流量保护参数（加密算法、密钥、SPI等），双向通信需要建立两个SA分别保护两个方向

**5. STP端口从Blocking到Forwarding的完整过程？**
→ Blocking（接收BPDU不转发）→ Listening（参与选举，不学习MAC，15s）→ Learning（学习MAC表，不转发数据，15s）→ Forwarding（正常转发）。总计约30s过渡期

**6. NAPT和NAT Server的本质区别？**
→ NAPT=多对一出方向转换（内网主动访问外网）；NAT Server=一对一入方向映射（外网主动访问内网服务器）

**7. import-route static后发生了什么？**
→ R1成为ASBR，生成Type-5 LSA（AS External LSA），在除Stub/NSSA区域外的整个OSPF域内泛洪；ABR会生成Type-4 LSA帮助其他区域找到ASBR

---

## 📝 Step4：出题练习

### 第一批：网络安全（15题）

**Q1.** 【网络安全·科一1分】
以下关于国密SM2算法的描述，不正确的是（ ）
A. SM2基于椭圆曲线密码体制
B. SM2可用于数字签名和密钥交换
C. SM2是一种对称加密算法
D. SM2的密钥长度为256位

**Q2.** 【网络安全·科一1分】
SM3算法的输出长度为（ ）位。
A. 128　　B. 160　　C. 256　　D. 512

**Q3.** 【网络安全·科一1分】
在IPSec VPN中，ESP协议与AH协议的主要区别是（ ）
A. AH工作在传输模式，ESP工作在隧道模式
B. AH只提供认证和完整性，ESP提供加密和认证
C. AH使用UDP封装，ESP使用TCP封装
D. AH支持NAT穿越，ESP不支持

**Q4.** 【网络安全·科一1分】
IPSec中，建立双向安全通信需要（ ）个SA。
A. 1　　B. 2　　C. 3　　D. 4

**Q5.** 【网络安全·科一1分】
华为防火墙默认Trust区域的安全级别为（ ）
A. 5　　B. 50　　C. 85　　D. 100

**Q6.** 【网络安全·科一1分】
以下关于零信任架构的描述，不正确的是（ ）
A. 零信任的核心是"永不信任，始终验证"
B. 零信任要求对所有访问请求进行身份验证和授权
C. 零信任架构下，内网流量默认可信
D. 零信任采用最小权限原则

**Q7.** 【网络安全·科一1分】
以下关于PKI体系的描述，不正确的是（ ）
A. CA负责签发和管理数字证书
B. CRL用于公布已撤销的证书
C. 数字证书中包含用户的私钥信息
D. RA负责验证用户身份

**Q8.** 【网络安全·科一1分】
GRE隧道协议的特点是（ ）
A. 提供数据加密功能
B. 是一种隧道封装协议，不提供加密
C. 只能封装IP协议
D. 工作在传输层

**Q9.** 【网络安全·科一1分】
以下关于防火墙安全策略的描述，正确的是（ ）
A. 华为防火墙默认所有区域间流量放行
B. 高安全级别区域可以主动访问低安全级别区域，默认放行
C. DMZ区域的安全级别最高
D. 同一安全级别的区域间默认允许通信

**Q10.** 【网络安全·科一1分】
VxLAN的VNI长度为24位，最多可支持约（ ）个虚拟网络隔离。
A. 4094　　B. 4096　　C. 1600万　　D. 65535

**Q11.** 【网络安全·科一1分】
IDS与IPS的本质区别是（ ）
A. IDS部署在内网，IPS部署在外网
B. IDS只检测报警，IPS检测并阻断
C. IDS基于特征检测，IPS基于异常检测
D. IDS处理速度更快

**Q12.** 【网络安全·科一1分】
IPSec的IKE协商使用的传输层协议和端口是（ ）
A. TCP 443　　B. UDP 500　　C. TCP 500　　D. UDP 4500

**Q13.** 【网络安全·科一1分】
等保2.0中，第三级安全要求适用于（ ）
A. 一般网络和信息系统
B. 受到破坏后会对社会秩序和公共利益造成严重损害的系统
C. 个人网站
D. 国家安全关键信息系统

**Q14.** 【网络安全·科一1分】
数字签名的实现过程是（ ）
A. 发送方用接收方公钥签名，接收方用自己私钥验证
B. 发送方用自己私钥签名，接收方用发送方公钥验证
C. 发送方用自己公钥签名，接收方用自己私钥验证
D. 发送方用对称密钥签名，接收方用同一密钥验证

**Q15.** 【网络安全·科一1分】
IPSec传输模式与隧道模式相比（ ）
A. 传输模式新增IP头部，开销更大
B. 隧道模式保留原始IP头部，安全性更低
C. 传输模式不改变原始IP头部，适用于端到端通信
D. 两种模式的加密范围完全相同

---

### 第二批：OSPF + VLAN/STP（15题）

**Q16.** 【OSPF·科一1分】
OSPF协议中，两台路由器形成邻接关系必须满足的条件不包括（ ）
A. Hello间隔和Dead间隔相同
B. 区域ID相同
C. Router ID相同
D. 认证信息匹配

**Q17.** 【OSPF·科一1分】
OSPF协议中，NSSA区域的特点是（ ）
A. 允许Type-5 LSA泛洪
B. 不允许任何外部路由引入
C. 允许引入外部路由但以Type-7 LSA形式存在
D. 只能作为骨干区域

**Q18.** 【OSPF·科一1分】
以下关于OSPF DR选举的描述，正确的是（ ）
A. Router ID最大的路由器一定成为DR
B. 优先级为0的路由器不能建立邻居关系
C. 先比较优先级，优先级最高的成为DR；优先级相同时比较Router ID
D. DR选举是非抢占式的，新加入的高优先级路由器会立即抢占

**Q19.** 【OSPF·科一1分】
OSPF中，ASBR引入外部路由后生成的LSA类型是（ ）
A. Type-3　　B. Type-4　　C. Type-5　　D. Type-7

**Q20.** 【OSPF·科一1分】
OSPF路由器R1执行`import-route static`后，R1的路由器类型变为（ ）
A. IR　　B. ABR　　C. ASBR　　D. Backbone Router

**Q21.** 【OSPF·科一1分】
OSPF Area 1被配置为Totally Stub区域，则该区域中（ ）
A. 允许Type-3和Type-5 LSA
B. 只允许Type-1和Type-2 LSA，以及ABR下放的默认路由（Type-3）
C. 允许Type-7 LSA
D. 不允许任何LSA

**Q22.** 【VLAN·科一1分】
在华为交换机上，将端口G0/0/1配置为Trunk端口并允许VLAN 10和20通过的命令是（ ）
A. port link-type trunk; port trunk allow-pass vlan 10 20
B. port link-type trunk; port trunk allow-pass vlan 10-20
C. port mode trunk; switchport trunk allowed vlan 10,20
D. port link-type trunk; port default vlan 10 20

**Q23.** 【STP·科一1分】
STP中，根桥上的所有端口角色都是（ ）
A. 根端口　　B. 指定端口　　C. 替代端口　　D. 备份端口

**Q24.** 【STP·科一1分】
STP端口从Blocking到Forwarding需要经过的状态转换是（ ）
A. Listening → Learning
B. Learning → Listening
C. Listening → Learning → Forwarding
D. 直接从Blocking到Forwarding

**Q25.** 【STP·科一1分】
RSTP相比STP的改进不包括（ ）
A. 增加了替代端口和备份端口角色
B. 收敛时间大幅缩短至秒级
C. 端口状态简化为3种
D. 取消了BPDU Guard功能

**Q26.** 【VLAN·科一1分】
在VLAN间路由中，单臂路由器的子接口需要配置的命令不包括（ ）
A. dot1q termination vid
B. ip address
C. arp broadcast enable
D. port link-type access

**Q27.** 【VLAN·科一1分】
华为设备上查看VLAN信息的命令是（ ）
A. show vlan　　B. display vlan　　C. show interface vlan　　D. display interface vlan

**Q28.** 【ACL·科一1分】
以下关于ACL的描述，正确的是（ ）
A. 基本ACL可以基于源IP和目的IP进行过滤
B. 高级ACL可以基于源IP、目的IP、协议类型和端口号进行过滤
C. ACL的规则匹配是按照规则号从大到小匹配
D. ACL默认最后有一条允许所有流量的规则

**Q29.** 【NAT·科一1分】
以下关于NAT的描述，不正确的是（ ）
A. NAPT可以实现多个内部主机共享一个公网IP地址
B. 静态NAT是一对一的地址映射
C. NAT转换会修改IP报文中的源IP和目的IP地址
D. NAT可以隐藏内部网络的真实IP地址

**Q30.** 【ACL·科一1分】
华为路由器上，高级ACL的编号范围是（ ）
A. 1000-1999　　B. 2000-2999　　C. 3000-3999　　D. 4000-4999

---

### 第三批：配置命令手写 + 案例题（1道综合案例）

**案例题：OSPF + VLAN + ACL综合配置（科二 20分）**

**【说明】**
某企业网络拓扑如下：
- 核心交换机SW1（三层交换机）连接两个接入交换机SW2和SW3
- SW1上配置VLAN 10（办公，192.168.10.0/24）和VLAN 20（研发，192.168.20.0/24）
- SW1的VLANIF接口作为用户网关
- SW1通过G0/0/24连接出口路由器R1（10.1.1.0/30网段）
- 全网运行OSPF，Area 0包含SW1-R1链路，Area 1包含用户网段
- 要求：研发网段（VLAN 20）禁止访问外网，办公网段（VLAN 10）可以访问外网

**【问题1】**（6分）
在SW1上创建VLAN并配置Trunk链路，补全以下配置：

```
[SW1] vlan batch （1）
[SW1] interface gigabitethernet 0/0/1
[SW1-GigabitEthernet0/0/1] port link-type （2）
[SW1-GigabitEthernet0/0/1] port trunk allow-pass vlan （3）
[SW1-GigabitEthernet0/0/1] quit
```

**【问题2】**（6分）
在SW1上配置VLANIF接口和OSPF，补全以下配置：

```
[SW1] interface vlanif 10
[SW1-Vlanif10] ip address （4）
[SW1-Vlanif10] quit
[SW1] interface vlanif 20
[SW1-Vlanif20] ip address （5）
[SW1-Vlanif20] quit
[SW1] ospf 1 router-id 1.1.1.1
[SW1-ospf-1] area 0
[SW1-ospf-1-area-0.0.0.0] network （6）
[SW1-ospf-1-area-0.0.0.0] quit
[SW1-ospf-1] area 1
[SW1-ospf-1-area-0.0.0.1] network 192.168.10.0 0.0.0.255
[SW1-ospf-1-area-0.0.0.1] network 192.168.20.0 0.0.0.255
[SW1-ospf-1-area-0.0.0.1] quit
```

**【问题3】**（4分）
在R1上配置ACL，禁止VLAN 20网段访问外网，补全以下配置：

```
[R1] acl 3000
[R1-acl-adv-3000] rule 5 deny ip source （7） （8） destination any
[R1-acl-adv-3000] rule 10 permit ip source any destination any
[R1-acl-adv-3000] quit
[R1] interface gigabitethernet 0/0/0
[R1-GigabitEthernet0/0/0] traffic-filter （9） acl 3000
```

**【问题4】**（4分）
1. SW1属于OSPF的哪种路由器类型？说明理由。
2. 如果将Area 1配置为Stub区域，有什么影响？是否适合该场景？

---

## ✅ Step5：批改区（答题后对照）

### 第一批答案（Q1-Q15 网络安全）

| 题号 | 答案 | 考点 | 概念类型 |
|------|------|------|----------|
| Q1 | C | SM2是非对称加密，不是对称加密 | G字典 |
| Q2 | C | SM3输出256位哈希值 | G字典 |
| Q3 | B | AH只认，ESP双全 | G字典 |
| Q4 | B | SA单向，双向需2个 | G字典 |
| Q5 | C | Trust=85, Local=100 | G字典 |
| Q6 | C | 零信任下内网不默认可信 | G字典 |
| Q7 | C | 证书有公无私 | G字典 |
| Q8 | B | GRE不加密 | G字典 |
| Q9 | B | 高→低默认放行，低→高默认拒绝 | 非G字典 |
| Q10 | C | VNI 24位≈1600万 | G字典 |
| Q11 | B | IDS报警，IPS拦住 | G字典 |
| Q12 | B | IKE=UDP500 | G字典 |
| Q13 | B | 三级=严重损害社会秩序 | G字典 |
| Q14 | B | 私签公验 | G字典 |
| Q15 | C | 传不换头，隧换新头 | G字典 |

### 第二批答案（Q16-Q30 OSPF+VLAN/STP+ACL/NAT）

| 题号 | 答案 | 考点 | 概念类型 |
|------|------|------|----------|
| Q16 | C | Router ID必须不同（非相同） | G字典 |
| Q17 | C | NSSA=7转5 | G字典 |
| Q18 | C | 先优先级后ID | G字典 |
| Q19 | C | ASBR→Type-5 LSA | G字典 |
| Q20 | C | import-route→ASBR | G字典 |
| Q21 | B | Totally Stub=只留1/2+默认路由 | 非G字典 |
| Q22 | A | 华为trunk两步走 | G字典 |
| Q23 | B | 根桥所有端口=指定端口 | G字典 |
| Q24 | C | BLLF | G字典 |
| Q25 | D | BPDU Guard未被取消 | 非G字典 |
| Q26 | D | 子接口不需要port link-type access | 非G字典 |
| Q27 | B | 华为display非show | G字典 |
| Q28 | B | 高级ACL=五元组 | G字典 |
| Q29 | C | NAPT只改源IP+端口，不改目的IP | 非G字典 |
| Q30 | C | 高级ACL=3000-3999 | G字典 |

### 第三批答案（案例题）

**问题1**（6分）：
- （1）10 20
- （2）trunk
- （3）10 20

**问题2**（6分）：
- （4）192.168.10.254 24（VLAN 10网关IP+掩码）
- （5）192.168.20.254 24（VLAN 20网关IP+掩码）
- （6）10.1.1.0 0.0.0.3（Area 0网段+反掩码）

**问题3**（4分）：
- （7）192.168.20.0
- （8）0.0.0.255
- （9）inbound（入方向过滤）

**问题4**（4分）：
1. SW1是ABR（区域边界路由器），因为SW1同时连接Area 0和Area 1，在两个区域都有接口
2. Stub区域会阻止Type-5 LSA进入，ABR下放默认路由。由于该场景没有外部路由引入需求，配置Stub区域可以减少Area 1的LSA数量，是适合的。但如果Area 1内有ASBR需要引入外部路由，则不能配置为Stub，应考虑NSSA

---

## 🗺️ Step6：图谱位置梳理

做完题后，把错题放回知识图谱：

```
3 网络层：
  ├─ OSPF：邻接条件 / LSA类型 / DR选举 / Stub区域 / import-route
  ├─ ACL：基本vs高级 / 规则匹配顺序 / traffic-filter方向
  ├─ NAT：NAPT / NAT Server / Easy IP / 转换方向
  └─ IPSec：AH vs ESP / SA方向 / 隧道vs传输

2 数据链路层：
  ├─ VLAN：Trunk/Access命令 / 单臂路由 / VLANIF
  └─ STP：端口状态BLLF / RSTP改进 / 根桥选举 / 定时器

6 表示层：
  └─ 加密：SM2非对称 / SM3摘要 / SM4对称 / 数字签名私签公验
```

---

## 🔄 Step7：历史薄弱点回顾

### G字典快速过（1秒1个，看到口诀能说出答案就过）

**网络安全**：2非 3摘 4对称 | DES=56 AES三档 | 私签公验 | 证书有公无私 | 三层安全 | AH只认ESP双全 | SA单向 | IKE=UDP500 | GRE不加密 | 5外50服85内100己 | IDS报警IPS拦住 | VxLAN=UDP+1600万 | 传不换头隧换新头 | 零信任=零默认

**OSPF**：OSPF=89 | Hello 10 Dead 40 | 1=自己 2=DR 3=ABR 5=ASBR 7=NSSA里的ASBR | 先优先级后ID | 0=弃权 | 2邻居Full邻接 | Stub=拒5 | NSSA=7转5 | 五同+一不同

**VLAN/STP**：BLLF | DLF三态 | 最小为根 | 根端口=最小开销 | STP=50秒 | RSTP=秒级 | 华为trunk两步走 | 华为display非show | Access=default | 2-20-15 | LACP小=高

**ACL/NAT**：基本=2千+源IP | 高级=3千+五元组 | 小号优先 | 末尾暗拒 | 静态一对一 | NAPT用端口 | Server=发布 | Easy=接口IP

---

## 📊 今日正确率统计

| 模块 | 题数 | 答对 | 正确率 | 达标(≥85%) |
|------|------|------|--------|-----------|
| 网络安全 | 15 | __/15 | __% | ✅/❌ |
| OSPF | 6 | __/6 | __% | ✅/❌ |
| VLAN/STP | 6 | __/6 | __% | ✅/❌ |
| ACL/NAT | 3 | __/3 | __% | ✅/❌ |
| 案例题 | 20分 | __/20 | __% | ✅/❌ |

**低于85%的模块需要加练5题再走！**

---

> ⏰ **提醒**：距离考试6天，今天这30题+1案例是针对性突击。明天5.18做第3套真题全真模拟，今天把薄弱点打牢固！
> 
> 🎯 **做题方式**：周末分3批做，每批10-15题。做完一批对一批答案，统计正确率。案例题手写配置命令！
