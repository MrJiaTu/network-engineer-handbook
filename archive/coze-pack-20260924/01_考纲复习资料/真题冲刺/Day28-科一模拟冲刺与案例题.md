# Day28 | 5月21日（周四）| 科一模拟冲刺 + 案例题 + 命令速查

**距考试仅剩3天！** 昨天诊断13%→G字典速记后60%，说明记忆型知识点提分空间最大。今天集中火力！

---

## 📍 当前形势

| 模块 | 5.20诊断 | 优先级 | 策略 |
|------|---------|--------|------|
| 网络安全 | 最弱 | ⭐⭐⭐⭐⭐ | G字典先背，再做题 |
| OSPF/VLAN | 不稳定 | ⭐⭐⭐⭐ | 高频易错再刷 |
| ACL/NAT | 待验证 | ⭐⭐⭐ | 配置命令默写 |
| 数据通信 | 待验证 | ⭐⭐ | 计算题拿分 |
| 计算机/系统 | 待验证 | ⭐⭐ | 流水线/Cache/进程 |
| 新增技术 | 待验证 | ⭐⭐ | SDN/5G/国密 |
| 配置命令 | 科二核心 | ⭐⭐⭐⭐⭐ | 6大套路默写 |

**今日目标**：G字典正确率→80%+，35题正确率→70%+，2道案例题能写出关键命令

---

## 🗺️ Step1：知识图谱位置

今天覆盖全模块，重点在第2-3层（科一占30题+科二几乎全部）：

```
7 应用层：  HTTP/DNS/DHCP/Nginx/统信UOS
6 表示层：  SM2/SM3/SM4 · SSL/TLS加密
5 会话层：  RPC · NetBIOS
4 传输层：  TCP/UDP · 端口号
3 网络层：  OSPF·ACL·NAT·IPSec·子网划分 ← 最重要！
2 数据链路层：VLAN·STP·以太网帧 ← 配置题核心
1 物理层：  编码/调制/奈奎斯特/香农
```

---

## 📖 Step2：G字典快速过（必背20条，3天冲刺核心）

**先遮住答案，能直接说出的打✓，说不出的打✗，做完再看答案**

| # | 概念 | 答案 | 口诀 |
|---|------|------|------|
| 1 | SM2是什么 | 非对称加密（椭圆曲线） | **2非** |
| 2 | SM3是什么 | 消息摘要（哈希），输出256位 | **3摘** |
| 3 | SM4是什么 | 对称加密（128位分组） | **4对称** |
| 4 | OSPF协议号 | 89 | **OSPF=89** |
| 5 | Hello/Dead间隔 | 10s/40s，4倍关系 | **死是活的4倍** |
| 6 | Type-3 LSA谁产生 | ABR | **3=ABR** |
| 7 | Type-5 LSA谁产生 | ASBR | **5=ASBR** |
| 8 | ACL编号范围 | 基本2000-2999，高级3000-3999 | **2千基本3千高** |
| 9 | IPSec两种模式 | 传输模式+隧道模式 | **传不换头，隧换新头** |
| 10 | AH vs ESP | AH只认证，ESP加密+认证 | **AH只认，ESP双全** |
| 11 | SA方向性 | 单向，双向需2个SA | **SA单向** |
| 12 | 防火墙区域优先级 | Untrust5 < DMZ50 < Trust85 < Local100 | **5外50服85内100己** |
| 13 | STP收敛时间 | 约50s | **STP=50秒** |
| 14 | RSTP收敛时间 | 1-3s | **RSTP=秒级** |
| 15 | STP定时器 | Hello=2s, MaxAge=20s, FwdDelay=15s | **2-20-15** |
| 16 | SDN南向接口 | OpenFlow | **南开OpenFlow** |
| 17 | 5G三大场景 | eMBB/uRLLC/mMTC | **大低多** |
| 18 | 邻居vs邻接 | 2-Way=邻居，Full=邻接 | **2邻居Full邻接** |
| 19 | NAPT vs NAT | NAPT端口转换多对一，NAT地址转换一对一 | **NAPT多个口NAT一个头** |
| 20 | GRE特点 | 无加密的隧道封装协议 | **GRE不加密** |

---

## 🗣️ Step3：非G字典口述验证（理解型，先想再说）

试着用自己的话说一遍，说不出来就看答案：

1. **OSPF为什么要分区域？** → 减少LSA泛洪范围、缩小路由表、降低SPF计算开销
2. **DR/BDR选举过程？** → 先比接口优先级（默认1），优先级最高者当选DR；优先级相同则比Router ID，最大的当选。优先级为0不参与选举
3. **IPSec隧道模式和传输模式区别？** → 隧道=新IP头包住整个原始包；传输=原IP头不变只保护载荷
4. **状态检测防火墙vs包过滤？** → 包过滤只看单个包头部；状态检测跟踪连接状态表
5. **VLAN间路由的两种方式？** → ①单臂路由（路由器子接口）②三层交换机VLANIF接口
6. **子网划分步骤？** → 按需求从大到小排→2^n≥需求+2算主机位→剩余为网络位→挨着排不重叠

---

## 📝 Step4：模拟练习（35题 + 2案例）

> 工作日一次性全部输出，做完后对答案。每题标注科一/科二贡献分值。

### 一、网络安全（6题，Q1-Q6）

**Q1.【科一1分】** 以下关于国密算法的描述，正确的是（ ）
A. SM2是对称加密算法，密钥长度128位
B. SM3是消息摘要算法，输出256位哈希值
C. SM4是非对称加密算法，用于数字签名
D. SM2和SM4都属于非对称加密

**Q2.【科一1分】** IPSec VPN中，ESP协议与AH协议的主要区别是（ ）
A. AH工作在传输模式，ESP工作在隧道模式
B. AH只提供认证，ESP提供加密和认证
C. AH使用UDP封装，ESP使用TCP封装
D. AH支持NAT穿越，ESP不支持

**Q3.【科一1分】** 下列关于防火墙安全区域的描述，正确的是（ ）
A. Trust区域优先级为50
B. Untrust区域优先级为85
C. DMZ区域优先级高于Trust区域
D. Local区域优先级最高，为100

**Q4.【科一1分】** 零信任架构的核心原则是（ ）
A. 内网流量默认可信
B. 基于边界的安全防护
C. 永不信任，始终验证
D. 一次性认证，全程通行

**Q5.【科一1分】** VxLAN的VNI长度为24位，可支持约（ ）个隔离网络。
A. 4096　　B. 1600万　　C. 65535　　D. 100万

**Q6.【科一1分】** 下列关于IDS和IPS的描述，正确的是（ ）
A. IDS能主动阻断攻击流量
B. IPS只能检测不能阻断
C. IDS只检测报警，IPS检测并阻断
D. IDS和IPS功能完全相同

---

### 二、OSPF（6题，Q7-Q12）

**Q7.【科一1分】** OSPF协议中，优先级为0的路由器（ ）
A. 不能建立邻居关系
B. 不参与DR/BDR选举，但可建立邻居
C. 只能成为BDR
D. 自动成为DR

**Q8.【科一1分】** OSPF中Type-4 LSA（ASBR Summary LSA）由谁产生？（ ）
A. 所有OSPF路由器　　B. DR　　C. ABR　　D. ASBR

**Q9.【科一1分】** OSPF Stub区域和Totally Stub区域的主要区别是（ ）
A. Stub区域不允许Type-3 LSA，Totally Stub允许
B. Stub区域允许Type-3 LSA通过，Totally Stub阻止Type-3 LSA
C. Stub区域允许外部路由，Totally Stub不允许
D. 两者没有区别

**Q10.【科一1分】** 两台OSPF路由器Hello间隔分别为10s和30s，它们（ ）
A. 能建立邻居但不能建立邻接
B. 能正常建立邻接关系
C. 无法建立邻居关系
D. 只能在NBMA网络中建立邻居

**Q11.【科一1分】** OSPF协议中，NSSA区域允许的LSA类型是（ ）
A. Type-5 LSA
B. Type-7 LSA
C. Type-3 LSA不允许
D. 不允许任何外部路由信息

**Q12.【科一1分】** 以下关于OSPF邻接建立条件的描述，错误的是（ ）
A. Hello/Dead间隔必须相同
B. 区域ID必须相同
C. Router ID必须相同
D. 认证密钥必须匹配

---

### 三、VLAN/STP（5题，Q13-Q17）

**Q13.【科一1分】** STP中，端口从Blocking到Forwarding需要经历的状态依次是（ ）
A. Listening → Learning → Forwarding
B. Learning → Listening → Forwarding
C. Listening → Forwarding → Learning
D. Forwarding → Learning → Listening

**Q14.【科一1分】** 华为交换机上查看VLAN信息的命令是（ ）
A. show vlan　　B. display vlan　　C. show vlan all　　D. display vlan all

**Q15.【科一1分】** RSTP相比STP快速收敛的主要原因是（ ）
A. 减少了端口状态数量
B. 使用P/A机制快速协商和边缘端口
C. 增加了BPDU发送频率
D. 取消了根桥选举

**Q16.【科一1分】** 以下关于Trunk链路的描述，正确的是（ ）
A. Trunk口只能属于一个VLAN
B. Trunk口可以传输多个VLAN的帧
C. Trunk口不需要打VLAN标签
D. Trunk口只能连接终端设备

**Q17.【科一1分】** 以下VLAN间路由方式中，需要路由器子接口的是（ ）
A. 三层交换机VLANIF
B. 单臂路由
C. 多层交换
D. SVI接口

---

### 四、ACL/NAT（5题，Q18-Q22）

**Q18.【科一1分】** 华为设备上，高级ACL的编号范围是（ ）
A. 1000-1999　　B. 2000-2999　　C. 3000-3999　　D. 4000-4999

**Q19.【科一1分】** NAPT（网络地址端口转换）与NAT的主要区别是（ ）
A. NAPT不转换端口，NAT转换端口
B. NAPT允许多个内网主机共用一个公网IP的不同端口
C. NAT可以实现一对多转换
D. NAPT只能一对一转换

**Q20.【科一1分】** 华为设备配置NAPT时，在外网接口上使用的命令是（ ）
A. nat server protocol tcp global
B. nat outbound 2000 address-group 1
C. nat static global
D. nat mapping

**Q21.【科一1分】** 以下关于ACL匹配规则的描述，正确的是（ ）
A. ACL按规则编号从大到小匹配
B. ACL匹配到一条规则后继续匹配后续规则
C. ACL按规则编号从小到大匹配，匹配到即停止
D. ACL默认最后一条是permit

**Q22.【科一1分】** 基本ACL（2000-2999）只能基于什么条件过滤？（ ）
A. 源IP地址
B. 目的IP地址
C. 源IP+目的IP
D. 源IP+协议类型+端口

---

### 五、数据通信基础（4题，Q23-Q26）

**Q23.【科一1分】** 奈奎斯特定理：无噪声信道带宽为4kHz，采用16种离散状态，最大数据传输速率为（ ）
A. 8kbps　　B. 16kbps　　C. 32kbps　　D. 64kbps

**Q24.【科一1分】** 香农公式：信道带宽为3kHz，信噪比为30dB（即S/N=1000），信道最大数据传输速率为（ ）
A. 30kbps　　B. 10kbps　　C. 20kbps　　D. 15kbps

**Q25.【科一1分】** 海明码中，若信息位为8位，要纠正1位错误，则需要的监督位至少为（ ）位。
A. 3　　B. 4　　C. 5　　D. 6

**Q26.【科一1分】** PCM编码的采样频率为（ ）
A. 4kHz　　B. 8kHz　　C. 16kHz　　D. 44.1kHz

---

### 六、计算机/操作系统/系统开发（5题，Q27-Q31）

**Q27.【科一1分】** 某系统由3个部件串联组成，各部件可靠度分别为0.9、0.8、0.7，则系统可靠度为（ ）
A. 0.504　　B. 0.800　　C. 0.900　　D. 0.972

**Q28.【科一1分】** 指令流水线由取指、分析、执行三段组成，各段耗时分别为3Δt、2Δt、4Δt，则执行10条指令的流水线执行时间为（ ）Δt。
A. 45　　B. 43　　C. 90　　D. 47

**Q29.【科一1分】** 以下关于虚拟存储器的描述，正确的是（ ）
A. 虚拟存储器由硬件实现，不需要操作系统支持
B. 虚拟存储器的访问速度接近主存，容量接近辅存
C. 虚拟存储器可以完全替代物理内存
D. 虚拟存储器只能采用页式管理

**Q30.【科一1分】** Linux中，chmod 754 file 表示（ ）
A. 所有者读写执行、同组读执行、其他读
B. 所有者读写执行、同组读、其他读执行
C. 所有者读写、同组读写执行、其他读
D. 所有者读写执行、同组读执行、其他读写

**Q31.【科一1分】** 在软件开发过程中，需求分析阶段产生的核心文档是（ ）
A. 概要设计说明书　　B. 软件需求规格说明书　　C. 详细设计说明书　　D. 测试计划

---

### 七、新增技术/网络管理/专业英语（4题，Q32-Q35）

**Q32.【科一1分】** SDN架构中，南向接口协议主要是（ ）
A. OpenFlow　　B. NETCONF　　C. REST API　　D. SNMP

**Q33.【科一1分】** 5G网络切片技术中，uRLLC场景主要面向（ ）
A. 增强移动宽带　　B. 低时延高可靠通信　　C. 海量机器类通信　　D. 固定无线接入

**Q34.【科一1分】** Wi-Fi 6（802.11ax）引入的关键技术不包括（ ）
A. OFDMA　　B. MU-MIMO　　C. BSS着色　　D. CDMA

**Q35.【科一1分】** The protocol that operates at the Network Layer and provides logical addressing is（ ）
A. TCP　　B. UDP　　C. IP　　D. ARP

---

### 八、案例题（2道）

---

**案例一【科二约18分】：VLAN + 三层交换 + OSPF + ACL综合配置**

**网络拓扑：**
```
         ┌─────────┐
         │  R1(AR)  │─── G0/0/1: 202.100.1.1/24 ──→ 外网
         │ Area 0   │─── G0/0/0: 10.1.1.1/30
         └────┬─────┘
              │ G0/0/0
         ┌────┴─────┐
         │  SW(L3)   │
         │ Vlanif10: 192.168.10.254/24
         │ Vlanif20: 192.168.20.254/24
         └────┬─────┘
         G0/0/1(Access VLAN10)  G0/0/2(Access VLAN20)
           │                      │
         PC1(VLAN10)           PC2(VLAN20)
```

**需求：**
1. 在SW上创建VLAN10和VLAN20，G0/0/1划入VLAN10，G0/0/2划入VLAN20
2. 配置VLANIF接口实现VLAN间路由
3. SW与R1之间通过OSPF Area 0互联，使全网互通
4. 用高级ACL禁止VLAN20访问VLAN10，但允许其他所有流量
5. R1配置NAPT让内网用户访问外网（地址池202.100.1.2-202.100.1.2）

**问题1（5分）：** 写出SW上VLAN+VLANIF的完整配置命令。

**问题2（4分）：** 写出SW和R1上OSPF配置命令。

**问题3（5分）：** 写出高级ACL配置命令并在接口上应用。

**问题4（4分）：** 写出R1上NAPT配置命令。

---

**案例二【科二约18分】：OSPF故障排查 + 防火墙安全策略**

**场景：** 某企业网络使用OSPF协议，R1和R2通过G0/0/1直连，都在Area 0。管理员发现两台路由器无法建立邻接关系。同时企业部署了华为防火墙，需要配置安全策略。

**R1相关配置：**
```
[R1] interface g0/0/1
[R1-G0/0/1] ip address 10.1.1.1 30
[R1-G0/0/1] ospf timer hello 10
[R1-G0/0/1] ospf timer dead 40
[R1] ospf 1
[R1-ospf-1] area 0
[R1-ospf-1-area-0] network 10.1.1.0 0.0.0.3
```

**R2相关配置：**
```
[R2] interface g0/0/1
[R2-G0/0/1] ip address 10.1.1.2 30
[R2-G0/0/1] ospf timer hello 30
[R2-G0/0/1] ospf timer dead 120
[R2] ospf 1
[R2-ospf-1] area 0
[R2-ospf-1-area-0] network 10.1.1.0 0.0.0.3
```

**防火墙接口：**
- G1/0/1 → 内网（Trust）
- G1/0/2 → 外网（Untrust）
- G1/0/3 → DMZ区（Web服务器172.16.1.100）

**问题1（5分）：** R1和R2无法建立邻接关系的原因是什么？如何修复？写出修复命令。

**问题2（5分）：** 写出防火墙接口加区域的配置命令。

**问题3（5分）：** 写出允许内网用户访问DMZ区Web服务器（HTTP）的安全策略配置命令。

**问题4（3分）：** 写出NAT Server配置，使外网用户能通过202.100.1.100的80端口访问DMZ区Web服务器172.16.1.100的80端口。

---

## ✅ 答案与解析

### 选择题答案

| 题号 | 答案 | 概念类型 | 解析 |
|------|------|---------|------|
| Q1 | **B** | G字典 | SM2非对称，SM3摘要，SM4对称。口诀：2非3摘4对称 |
| Q2 | **B** | G字典 | AH只认不加密，ESP加密+认证。口诀：AH只认ESP双全 |
| Q3 | **D** | G字典 | Untrust5 < DMZ50 < Trust85 < Local100。口诀：5外50服85内100己 |
| Q4 | **C** | G字典 | 零信任核心：永不信任始终验证。口诀：零信任=零默认 |
| Q5 | **B** | G字典 | VNI=24位→2^24≈1600万。口诀：VxLAN=UDP+1600万 |
| Q6 | **C** | G字典 | IDS检测报警，IPS检测+阻断。口诀：IDS报警IPS拦住 |
| Q7 | **B** | 非G字典 | 优先级0=弃权不参选，但仍可建邻居（2-Way），只是不当DR/BDR |
| Q8 | **C** | G字典 | Type-4由ABR产生，告知其他区域如何到达ASBR。口诀：3=ABR转3，4也ABR |
| Q9 | **B** | 非G字典 | Stub允许Type-3（区域间路由）通过，Totally Stub连Type-3都阻止，只有默认路由 |
| Q10 | **C** | 非G字典 | Hello/Dead不同→无法建立邻居（连2-Way都到不了），更别说Full邻接 |
| Q11 | **B** | G字典 | NSSA用Type-7代替Type-5引入外部路由，ABR将7转5。口诀：NSSA=7转5 |
| Q12 | **C** | 非G字典 | Router ID必须**不同**！相同会导致邻居无法建立。五同+一不同（RID不同） |
| Q13 | **A** | G字典 | BLLF：Blocking→Listening→Learning→Forwarding |
| Q14 | **B** | G字典 | 华为用display，非show。口诀：华为display非show |
| Q15 | **B** | 非G字典 | P/A（Proposal/Agreement）快速握手+边缘端口跳过 Listening/Learning |
| Q16 | **B** | 非G字典 | Trunk口传输多VLAN帧（带802.1Q标签），连接交换机或路由器 |
| Q17 | **B** | 非G字典 | 单臂路由=路由器一个物理接口划分子接口，每个子接口对应一个VLAN |
| Q18 | **C** | G字典 | 2千基本3千高。基本=2000-2999只过滤源IP，高级=3000-3999可过滤五元组 |
| Q19 | **B** | 非G字典 | NAPT=端口地址转换，多对一（多个内网主机→一个公网IP不同端口）；NAT=一对一 |
| Q20 | **B** | G字典 | 口诀：ACL抓内网→建地址池→进外网口→nat outbound |
| Q21 | **C** | 非G字典 | ACL按编号从小到大匹配，命中一条即停止。默认最后是deny any（隐式拒绝） |
| Q22 | **A** | G字典 | 基本ACL只看源IP；高级ACL看源IP+目的IP+协议+端口 |
| Q23 | **C** | 非G字典 | 奈奎斯特：C=2W×log₂(V)=2×4000×log₂(16)=2×4000×4=32kbps |
| Q24 | **A** | 非G字典 | 香农：C=W×log₂(1+S/N)=3000×log₂(1001)≈3000×9.97≈30kbps |
| Q25 | **B** | 非G字典 | 海明码：2^r ≥ m+r+1 → 2^4=16 ≥ 8+4+1=13 ✅，r=4 |
| Q26 | **B** | G字典 | PCM采样=8kHz（电话语音标准） |
| Q27 | **A** | 非G字典 | 串联=各可靠度相乘：0.9×0.8×0.7=0.504 |
| Q28 | **A** | 非G字典 | 流水线时间=(3+2+4)+(10-1)×4=9+36=45Δt |
| Q29 | **B** | 非G字典 | 虚拟存储器速度接近主存（因为有Cache和页表映射），容量接近辅存 |
| Q30 | **A** | 非G字典 | 7=111(rwx)，5=101(r-x)，4=100(r--)，即所有者rwx、同组r-x、其他r-- |
| Q31 | **B** | G字典 | 需求分析→需求规格说明书；概要设计→概要设计说明书；测试→测试计划 |
| Q32 | **A** | G字典 | SDN南向=OpenFlow（控制面→数据面），北向=REST API |
| Q33 | **B** | G字典 | uRLLC=低时延高可靠；eMBB=增强宽带；mMTC=海量连接。口诀：大低多 |
| Q34 | **D** | 非G字典 | CDMA是3G技术；Wi-Fi 6引入OFDMA+MU-MIMO+BSS着色 |
| Q35 | **C** | 专业英语 | IP operates at Network Layer, provides logical addressing |

---

### 案例一参考答案

**问题1（5分）：VLAN + VLANIF配置**
```
[SW] vlan batch 10 20
[SW] interface g0/0/1
[SW-G0/0/1] port link-type access
[SW-G0/0/1] port default vlan 10
[SW] interface g0/0/2
[SW-G0/0/2] port link-type access
[SW-G0/0/2] port default vlan 20
[SW] interface vlanif 10
[SW-Vlanif10] ip address 192.168.10.254 24
[SW] interface vlanif 20
[SW-Vlanif20] ip address 192.168.20.254 24
```
口诀：**建VLAN→设类型→划进去→VLANIF当网关→配IP**

**问题2（4分）：OSPF配置**
```
[SW] ospf 1
[SW-ospf-1] area 0
[SW-ospf-1-area-0] network 192.168.10.0 0.0.0.255
[SW-ospf-1-area-0] network 192.168.20.0 0.0.0.255
[SW-ospf-1-area-0] network 10.1.1.0 0.0.0.3

[R1] ospf 1
[R1-ospf-1] area 0
[R1-ospf-1-area-0] network 10.1.1.0 0.0.0.3
[R1-ospf-1-area-0] network 202.100.1.0 0.0.0.255
```
口诀：**进进程→进区域→宣网段（反掩码！）**

**问题3（5分）：高级ACL配置**
```
[SW] acl 3000
[SW-acl-3000] rule deny ip source 192.168.20.0 0.0.0.255 destination 192.168.10.0 0.0.0.255
[SW-acl-3000] rule permit ip
[SW] interface vlanif 20
[SW-Vlanif20] traffic-filter inbound acl 3000
```
口诀：**建ACL→deny源到目的→permit放行其他→绑到接口**

**问题4（4分）：NAPT配置**
```
[R1] acl 2000
[R1-acl-2000] rule permit source 192.168.10.0 0.0.0.255
[R1-acl-2000] rule permit source 192.168.20.0 0.0.0.255
[R1] nat address-group 1 202.100.1.2 202.100.1.2
[R1] interface g0/0/1
[R1-G0/0/1] nat outbound 2000 address-group 1
```
口诀：**ACL抓内网→建地址池→进外网口→nat outbound**

---

### 案例二参考答案

**问题1（5分）：OSPF故障原因与修复**

**原因**：R1和R2的G0/0/1接口Hello/Dead间隔不一致。R1是10s/40s，R2是30s/120s。OSPF要求建立邻接的接口Hello/Dead必须相同。

**修复**：将R2的G0/0/1改为与R1一致：
```
[R2] interface g0/0/1
[R2-G0/0/1] ospf timer hello 10
[R2-G0/0/1] ospf timer dead 40
```
或直接恢复默认值（删除ospf timer配置）。

**问题2（5分）：防火墙接口加区域**
```
[FW] firewall zone trust
[FW-zone-trust] add interface g1/0/1
[FW] firewall zone untrust
[FW-zone-untrust] add interface g1/0/2
[FW] firewall zone dmz
[FW-zone-dmz] add interface g1/0/3
```
口诀：**进区域→加接口**

**问题3（5分）：安全策略配置**
```
[FW] security-policy
[FW-policy-security] rule name trust_to_dmz
[FW-policy-security-rule-trust_to_dmz] source-zone trust
[FW-policy-security-rule-trust_to_dmz] destination-zone dmz
[FW-policy-security-rule-trust_to_dmz] destination-address 172.16.1.100 32
[FW-policy-security-rule-trust_to_dmz] service http
[FW-policy-security-rule-trust_to_dmz] action permit
```
口诀：**命名→源区→目的区→动作(+service)**

**问题4（3分）：NAT Server配置**
```
[FW] nat server protocol tcp global 202.100.1.100 80 inside 172.16.1.100 80
```
口诀：**nat server + 协议 + global公网IP端口 + inside内网IP端口**

---

## 🗺️ Step6：图谱位置梳理

做完全部题目后，把错题放回知识图谱：

| 错题所在层 | 模块 | 薄弱概念 |
|-----------|------|---------|
| 6 表示层 | 网络安全 | 国密SM2/3/4、IPSec |
| 3 网络层 | OSPF | Hello/Dead匹配、LSA类型、区域类型 |
| 3 网络层 | ACL/NAT | 编号范围、配置命令语法 |
| 2 数据链路层 | VLAN/STP | 端口状态、华为命令 |
| 1 物理层 | 数据通信 | 奈奎斯特/香农计算 |
| 7 应用层 | 计算机/系统 | 流水线、chmod、虚拟存储 |

---

## 🔄 Step7：历史薄弱点回顾

**重点回顾G字典（3遍快速过）**：

第1遍 □ 第2遍 □ 第3遍 □

| # | 概念 | 答案 | 口诀 |
|---|------|------|------|
| 1 | SM2 | 非对称 | 2非 |
| 2 | SM3 | 摘要256位 | 3摘 |
| 3 | SM4 | 对称128位 | 4对称 |
| 4 | OSPF协议号 | 89 | 89 |
| 5 | Hello/Dead | 10/40 | 死4活 |
| 6 | Type3=ABR | 3转 | 3=ABR |
| 7 | Type5=ASBR | 5生 | 5=ASBR |
| 8 | ACL编号 | 基本2千/高级3千 | 2千基本3千高 |
| 9 | IPSec模式 | 传输+隧道 | 传不换头隧换头 |
| 10 | AH/ESP | 认/加密+认证 | AH只认ESP双全 |
| 11 | SA方向 | 单向 | SA单向 |
| 12 | 防火墙优先级 | 5/50/85/100 | 5外50服85内100己 |
| 13 | STP收敛 | 50s | STP=50秒 |
| 14 | RSTP收敛 | 1-3s | RSTP=秒级 |
| 15 | SDN南向 | OpenFlow | 南开OpenFlow |
| 16 | 5G三场景 | 大低多 | eMBB/uRLLC/mMTC |
| 17 | 2Way/FULL | 邻居/邻接 | 2邻居Full邻接 |
| 18 | NAPT/NAT | 端口/地址 | NAPT多个口NAT一个头 |
| 19 | GRE | 不加密隧道 | GRE不加密 |
| 20 | PCM采样 | 8kHz | 8K采样 |

---

## 📌 6大配置套路速记卡（考前默写3遍）

| 套路 | 口诀 | 关键命令 |
|------|------|---------|
| VLAN | 建VLAN→设类型→划进去 | `vlan X` → `port link-type access` → `port default vlan X` |
| VLAN间路由 | 建VLAN→VLANIF当网关→配IP | `interface vlanif X` → `ip address X.X.X.X 24` |
| OSPF | 进进程→进区域→宣网段 | `ospf 1` → `area 0` → `network X.X.X.X 反掩码` |
| ACL | 建ACL→deny→permit→绑接口 | `acl 3000` → `rule deny/permit` → `traffic-filter inbound` |
| NAPT | ACL抓→建池→进外网口→outbound | `acl 2000` → `nat address-group` → `nat outbound` |
| 防火墙 | 进区域→加接口→命名策略→源→目→动作 | `firewall zone` → `security-policy` → `rule name` |

---

> 💪 距考试仅3天！今天这35题+2案例做完，明天（5.22）科二案例专项3道+命令速查+错题回顾，5.23考前最终复盘。咬牙冲完这3天！
