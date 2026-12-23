# Day29 | 5月22日（周五）| 考前最后复盘 ⚡

**后天下午就考试了！** 今天是最后一个学习日，不搞新东西，只做三件事：**科二案例手写 × 命令速查 × G字典终扫**。相信你前面积累的底子，今天稳住就行 💪

---

## 📍 今日策略：保底55+，冲击65+

| 科目 | 保底策略 | 冲刺策略 |
|------|---------|---------|
| 科一 | G字典全对→白捡25分，计算题全对→15分 | 选择题稳住80%+，60分到手 |
| 科二 | 6大套路默写出4个→40分 | 子网划分+故障排查各拿一半→25分 |

**核心原则**：会的不丢分 = 55+，蒙的靠直觉 = 可能65+

---

## 🗺️ Step1：知识图谱终扫

把所有考点在脑中过一遍，说不出的标注出来：

```
7 应用层：  HTTP(80) · DNS(53) · DHCP(67/68) · FTP(20/21) · SMTP(25) · Telnet(23) · Nginx · 统信UOS
6 表示层：  SM2(非对称) · SM3(摘要256) · SM4(对称128) · SSL/TLS · 数据格式转换
5 会话层：  会话建立/维护/终止 · RPC · NetBIOS
4 传输层：  TCP(可靠/6) · UDP(快/17) · 端口号范围(0-65535)
3 网络层：  IPv4 · IPv6 · ARP · ICMP · OSPF(89) · RIP · BGP · ACL · NAT · IPSec · 子网划分
2 数据链路层：VLAN · STP(50s)/RSTP(1-3s) · 802.1Q · PPP · 以太网帧
1 物理层：  奈奎斯特(2Wlog₂V) · 香农(Wlog₂(1+S/N)) · PCM(8kHz) · 编码/调制
```

**说不出来的？→ 直接跳到Step2 G字典**

---

## 📖 Step2：G字典终极速扫（25条，3遍过）

**使用方法**：遮住答案和口诀，能秒出的打✓，卡壳的打✗。3遍之后还有✗的用荧光笔标记，睡前再看一眼。

### 第一遍 □  第二遍 □  第三遍 □

| # | 概念 | 答案 | 口诀 |
|---|------|------|------|
| 1 | SM2 | 非对称加密（椭圆曲线） | **2非** |
| 2 | SM3 | 消息摘要，输出256位 | **3摘** |
| 3 | SM4 | 对称加密，128位分组 | **4对称** |
| 4 | OSPF协议号 | 89 | **89** |
| 5 | Hello/Dead默认 | 10s/40s，4倍 | **死4活** |
| 6 | Type-3谁产生 | ABR | **3=ABR** |
| 7 | Type-5谁产生 | ASBR | **5=ASBR** |
| 8 | Type-7在哪用 | NSSA区域 | **NSSA=7转5** |
| 9 | ACL编号范围 | 基本2000-2999，高级3000-3999 | **2千基本3千高** |
| 10 | 基本ACL过滤条件 | 仅源IP | **基本只看源** |
| 11 | IPSec两种模式 | 传输模式+隧道模式 | **传不换头隧换头** |
| 12 | AH vs ESP | AH只认证，ESP加密+认证 | **AH只认ESP双全** |
| 13 | SA方向性 | 单向，双向需2个SA | **SA单向** |
| 14 | 防火墙区域优先级 | Untrust5 < DMZ50 < Trust85 < Local100 | **5外50服85内100己** |
| 15 | STP收敛时间 | 约50s | **STP=50秒** |
| 16 | RSTP收敛时间 | 1-3s | **RSTP=秒级** |
| 17 | STP定时器 | Hello=2s, MaxAge=20s, FwdDelay=15s | **2-20-15** |
| 18 | SDN南向接口 | OpenFlow | **南开OpenFlow** |
| 19 | 5G三大场景 | eMBB/uRLLC/mMTC | **大低多** |
| 20 | 邻居vs邻接 | 2-Way=邻居，Full=邻接 | **2邻居Full邻接** |
| 21 | NAPT vs NAT | NAPT端口转换多对一，NAT地址一对一 | **NAPT多个口NAT一个头** |
| 22 | GRE特点 | 无加密的隧道封装 | **GRE不加密** |
| 23 | PCM采样频率 | 8kHz | **8K采样** |
| 24 | VxLAN VNI长度 | 24位→约1600万隔离网络 | **VxLAN=1600万** |
| 25 | 零信任核心 | 永不信任，始终验证 | **零默认** |

---

## 🗣️ Step3：非G字典口述验证（理解型6题）

**试着用自己的话说，说不出来就看答案，然后重新说一遍**：

1. **OSPF为什么要分区域？** → 减少LSA泛洪范围、缩小路由表、降低SPF计算开销
2. **DR/BDR选举规则？** → 先比接口优先级（默认1，最高当选）；相同比Router ID（最大当选）；优先级0不参与选举
3. **VLAN间路由两种方式？** → ①单臂路由（路由器子接口）②三层交换机VLANIF接口
4. **IPSec隧道模式vs传输模式？** → 隧道=新IP头包住原始包；传输=原IP头不变只保护载荷
5. **子网划分步骤？** → 按需求从大到小排→2^n≥需求+2算主机位→剩余为网络位→挨着排不重叠
6. **状态检测防火墙vs包过滤？** → 包过滤只看单包头部；状态检测跟踪连接状态表

---

## 📝 Step4：考前终极练习（25题 + 3案例）

> 工作日一次性输出。今天是最后一天，案例题尽量**手写命令**！

### 一、G字典速验（8题，Q1-Q8）

**Q1.【科一1分】** SM3算法的输出长度是（ ）
A. 128位　　B. 192位　　C. 256位　　D. 512位

**Q2.【科一1分】** OSPF中，Type-5 LSA由谁产生？（ ）
A. ABR　　B. ASBR　　C. DR　　D. 所有路由器

**Q3.【科一1分】** 华为设备上高级ACL的编号范围是（ ）
A. 1000-1999　　B. 2000-2999　　C. 3000-3999　　D. 4000-4999

**Q4.【科一1分】** 防火墙Trust区域的优先级是（ ）
A. 5　　B. 50　　C. 85　　D. 100

**Q5.【科一1分】** IPSec的ESP协议相比AH协议，增加了什么功能？（ ）
A. 认证　　B. 加密　　C. 路由　　D. 压缩

**Q6.【科一1分】** RSTP相比STP的收敛时间约为（ ）
A. 50s　　B. 30s　　C. 1-3s　　D. 15s

**Q7.【科一1分】** SDN架构中，控制器与交换机之间的南向接口协议是（ ）
A. NETCONF　　B. REST API　　C. OpenFlow　　D. SNMP

**Q8.【科一1分】** 5G网络中，uRLLC场景面向的是（ ）
A. 增强移动宽带　　B. 低时延高可靠通信　　C. 海量机器类通信　　D. 固定无线接入

---

### 二、OSPF/VLAN综合（6题，Q9-Q14）

**Q9.【科一1分】** 两台OSPF路由器建立邻接关系，以下哪项**不需要**相同？（ ）
A. Hello间隔　　B. Dead间隔　　C. Router ID　　D. 区域ID

**Q10.【科一1分】** OSPF NSSA区域允许引入外部路由的方式是（ ）
A. Type-5 LSA　　B. Type-7 LSA　　C. Type-3 LSA　　D. Type-1 LSA

**Q11.【科一1分】** STP中根桥的选举依据是（ ）
A. 最大的MAC地址　　B. 最小的桥ID（优先级+MAC）　　C. 最大的优先级　　D. 最先启动的交换机

**Q12.【科一1分】** 华为交换机查看VLAN信息的命令是（ ）
A. show vlan　　B. display vlan　　C. show vlan brief　　D. display vlan brief

**Q13.【科一1分】** 以下关于Trunk链路的描述，正确的是（ ）
A. Trunk口只能属于一个VLAN
B. Trunk口可以传输多个VLAN的帧
C. Trunk口不需要打VLAN标签
D. Trunk口只能连接终端设备

**Q14.【科一1分】** OSPF中，优先级为0的路由器（ ）
A. 不能建立邻居关系
B. 不参与DR/BDR选举，但可建立邻居
C. 自动成为DR
D. 只能成为BDR

---

### 三、ACL/NAT/安全（5题，Q15-Q19）

**Q15.【科一1分】** NAPT（网络地址端口转换）的核心特点是（ ）
A. 一对一地址转换
B. 多个内网主机共用一个公网IP的不同端口
C. 只转换IP不转换端口
D. 只能用于TCP协议

**Q16.【科一1分】** 华为设备在外网接口上配置NAPT的命令关键字是（ ）
A. nat server　　B. nat outbound　　C. nat static　　D. nat mapping

**Q17.【科一1分】** ACL的默认隐式规则是（ ）
A. permit any　　B. deny any　　C. permit tcp　　D. 无默认规则

**Q18.【科一1分】** 以下关于IDS和IPS的描述，正确的是（ ）
A. IDS能主动阻断攻击
B. IPS只能检测不能阻断
C. IDS只检测报警，IPS检测并阻断
D. IDS和IPS功能完全相同

**Q19.【科一1分】** VxLAN的VNI长度为24位，可支持约多少个隔离网络？（ ）
A. 4096　　B. 1600万　　C. 65535　　D. 100万

---

### 四、数据通信/计算机/新增技术（6题，Q20-Q25）

**Q20.【科一1分】** 奈奎斯特定理：信道带宽4kHz，采用32种离散状态，最大数据传输速率为（ ）
A. 8kbps　　B. 20kbps　　C. 40kbps　　D. 80kbps

**Q21.【科一1分】** 香农公式：信道带宽3kHz，信噪比30dB（S/N=1000），最大数据传输速率为（ ）
A. 30kbps　　B. 10kbps　　C. 20kbps　　D. 15kbps

**Q22.【科一1分】** 指令流水线三段耗时3Δt、2Δt、4Δt，执行10条指令的时间为（ ）
A. 45Δt　　B. 43Δt　　C. 90Δt　　D. 47Δt

**Q23.【科一1分】** Linux中chmod 754 file表示（ ）
A. 所有者rwx、同组r-x、其他r--
B. 所有者rwx、同组r--、其他r-x
C. 所有者rw-、同组rwx、其他r--
D. 所有者rwx、同组rw-、其他r--

**Q24.【科一1分】** Wi-Fi 6（802.11ax）引入的关键技术**不包括**（ ）
A. OFDMA　　B. MU-MIMO　　C. BSS着色　　D. CDMA

**Q25.【科一1分】** GRE隧道协议的特点是（ ）
A. 提供加密功能
B. 仅封装不加密
C. 只支持IP协议
D. 需要PKI证书

---

### 五、案例题（3道，手写命令！）

---

**案例一【科二约20分】：VLAN + 三层交换 + OSPF + NAPT综合配置**

**拓扑：**
```
                    ┌──────────┐
                    │  R1(AR)   │─── G0/0/1: 202.100.1.1/24 ──→ 外网
                    │  Area 0   │─── G0/0/0: 10.1.1.1/30
                    └─────┬────┘
                          │
                    ┌─────┴────┐
                    │  SW(L3)   │
                    │  G0/0/24: 10.1.1.2/30
                    │  Vlanif10: 192.168.10.254/24
                    │  Vlanif20: 192.168.20.254/24
                    └──┬─────┬─┘
              G0/0/1(Access10) G0/0/2(Access20)
                    │          │
                  PC1        PC2
               (VLAN10)    (VLAN20)
```

**需求：**
1. SW上创建VLAN10和VLAN20，G0/0/1划入VLAN10，G0/0/2划入VLAN20
2. 配置VLANIF接口实现VLAN间路由
3. SW与R1之间通过OSPF Area 0互联
4. R1配置NAPT让内网用户访问外网（地址池202.100.1.2）

**问题1（6分）：** 写出SW上VLAN + VLANIF的完整配置。

**问题2（4分）：** 写出SW和R1的OSPF配置（SW需宣告3个网段，R1需宣告2个网段）。

**问题3（5分）：** 写出R1的NAPT完整配置。

**问题4（5分）：** 若R1的G0/0/0接口OSPF未生效，给出两条可能的排查命令及排查思路。

---

**案例二【科二约18分】：ACL + 防火墙安全策略 + NAT Server**

**场景：** 企业部署华为防火墙，接口分配如下：
- G1/0/1 → 内网（Trust）192.168.1.0/24
- G1/0/2 → 外网（Untrust）
- G1/0/3 → DMZ区，Web服务器172.16.1.100

**需求：**
1. 将各接口加入对应安全区域
2. 配置安全策略允许内网用户访问DMZ区Web服务器（HTTP）
3. 配置安全策略允许内网用户访问外网
4. 配置NAT Server使外网用户通过202.100.1.100:80访问DMZ的172.16.1.100:80
5. 配置NAPT使内网用户可访问外网

**问题1（3分）：** 写出防火墙接口加区域配置。

**问题2（4分）：** 写出Trust→DMZ的安全策略（仅允许HTTP访问172.16.1.100）。

**问题3（3分）：** 写出Trust→Untrust的安全策略。

**问题4（4分）：** 写出NAT Server配置。

**问题5（4分）：** 写出NAPT配置（公网地址池202.100.1.2）。

---

**案例三【科二约15分】：子网划分 + OSPF故障排查**

**场景A：子网划分**
某企业获得地址块192.168.1.0/24，需要划分以下子网：
- 子网A：需要50台主机
- 子网B：需要25台主机
- 子网C：需要10台主机

**问题1（6分）：** 写出每个子网的网络地址、子网掩码、可用IP范围。

**场景B：OSPF故障排查**
```
[R1] display ospf peer  → 无邻居
[R1] display ospf interface G0/0/1
  Interface: 10.1.1.1 (G0/0/1)
  Hello: 10s, Dead: 40s, Area: 0
  Network Type: Broadcast, Cost: 1
  
[R2] display ospf interface G0/0/1
  Interface: 10.1.1.2 (G0/0/1)
  Hello: 30s, Dead: 120s, Area: 0
  Network Type: Broadcast, Cost: 1
```

**问题2（3分）：** R1和R2无法建立邻居的原因是什么？

**问题3（3分）：** 写出修复命令（以修改R2为R1参数为准）。

**问题4（3分）：** 除Hello/Dead不匹配外，再列出2种导致OSPF邻居无法建立的常见原因。

---

## ✅ Step5：答案与批改

### 选择题答案

| 题号 | 答案 | 类型 | 解析 |
|------|------|------|------|
| Q1 | **C** | G字典 | SM3=摘要256位。口诀：3摘 |
| Q2 | **B** | G字典 | Type-5由ASBR产生。口诀：5=ASBR |
| Q3 | **C** | G字典 | 高级ACL=3000-3999。口诀：2千基本3千高 |
| Q4 | **C** | G字典 | Trust=85。口诀：5外50服85内100己 |
| Q5 | **B** | G字典 | ESP增加加密功能。口诀：AH只认ESP双全 |
| Q6 | **C** | G字典 | RSTP=1-3s。口诀：RSTP=秒级 |
| Q7 | **C** | G字典 | 南向=OpenFlow。口诀：南开OpenFlow |
| Q8 | **B** | G字典 | uRLLC=低时延高可靠。口诀：大低多 |
| Q9 | **C** | 非G字典 | Router ID必须**不同**！Hello/Dead/区域ID/认证需相同 |
| Q10 | **B** | G字典 | NSSA用Type-7代替Type-5。口诀：NSSA=7转5 |
| Q11 | **B** | 非G字典 | 桥ID=优先级(默认32768)+MAC，最小的当选 |
| Q12 | **B** | G字典 | 华为用display非show。口诀：华为display非show |
| Q13 | **B** | 非G字典 | Trunk传输多VLAN帧（带802.1Q标签） |
| Q14 | **B** | 非G字典 | 优先级0=弃权不参选，但可建邻居（2-Way） |
| Q15 | **B** | 非G字典 | NAPT=端口地址转换，多对一 |
| Q16 | **B** | G字典 | nat outbound。口诀：ACL抓内网→建地址池→进外网口→nat outbound |
| Q17 | **B** | 非G字典 | ACL默认隐式deny any（拒绝所有） |
| Q18 | **C** | G字典 | IDS报警IPS拦住 |
| Q19 | **B** | G字典 | VNI=24位→2^24≈1600万 |
| Q20 | **C** | 非G字典 | C=2W×log₂(V)=2×4000×log₂(32)=2×4000×5=40kbps |
| Q21 | **A** | 非G字典 | C=W×log₂(1+S/N)=3000×log₂(1001)≈3000×9.97≈30kbps |
| Q22 | **A** | 非G字典 | 流水线=(3+2+4)+(10-1)×4=9+36=45Δt |
| Q23 | **A** | 非G字典 | 7=rwx，5=r-x，4=r-- |
| Q24 | **D** | 非G字典 | CDMA是3G技术；Wi-Fi 6用OFDMA+MU-MIMO+BSS着色 |
| Q25 | **B** | G字典 | GRE=只封装不加密。口诀：GRE不加密 |

---

### 案例一参考答案

**问题1（6分）：VLAN + VLANIF**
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
[SW] interface g0/0/24
[SW-G0/0/24] ip address 10.1.1.2 30
```

**问题2（4分）：OSPF**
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
⚠️ **反掩码！** network后面跟的是反掩码，不是子网掩码！

**问题3（5分）：NAPT**
```
[R1] acl 2000
[R1-acl-2000] rule permit source 192.168.10.0 0.0.0.255
[R1-acl-2000] rule permit source 192.168.20.0 0.0.0.255
[R1] nat address-group 1 202.100.1.2 202.100.1.2
[R1] interface g0/0/1
[R1-G0/0/1] nat outbound 2000 address-group 1
```
口诀：**ACL抓内网→建地址池→进外网口→nat outbound**

**问题4（5分）：OSPF排查**
- 排查命令1：`display ospf peer` — 查看邻居状态，确认是否卡在Init/2-Way
- 排查命令2：`display ospf interface g0/0/0` — 查看接口OSPF参数（Hello/Dead/区域/网络类型）
- 排查思路：检查①network是否正确宣告了接口网段 ②接口是否up ③双方参数是否匹配

---

### 案例二参考答案

**问题1（3分）：接口加区域**
```
[FW] firewall zone trust
[FW-zone-trust] add interface g1/0/1
[FW] firewall zone untrust
[FW-zone-untrust] add interface g1/0/2
[FW] firewall zone dmz
[FW-zone-dmz] add interface g1/0/3
```

**问题2（4分）：Trust→DMZ安全策略**
```
[FW] security-policy
[FW-policy-security] rule name trust_to_dmz
[FW-policy-security-rule-trust_to_dmz] source-zone trust
[FW-policy-security-rule-trust_to_dmz] destination-zone dmz
[FW-policy-security-rule-trust_to_dmz] destination-address 172.16.1.100 32
[FW-policy-security-rule-trust_to_dmz] service http
[FW-policy-security-rule-trust_to_dmz] action permit
```

**问题3（3分）：Trust→Untrust安全策略**
```
[FW] security-policy
[FW-policy-security] rule name trust_to_untrust
[FW-policy-security-rule-trust_to_untrust] source-zone trust
[FW-policy-security-rule-trust_to_untrust] destination-zone untrust
[FW-policy-security-rule-trust_to_untrust] action permit
```
注意：Trust→Untrust默认允许，但考试中明确要求配就写上。

**问题4（4分）：NAT Server**
```
[FW] nat server protocol tcp global 202.100.1.100 80 inside 172.16.1.100 80
```
口诀：**nat server + 协议 + global公网IP端口 + inside内网IP端口**

**问题5（4分）：NAPT**
```
[FW] nat address-group 1 202.100.1.2 202.100.1.2
[FW] nat-policy
[FW-policy-nat] rule name nat_out
[FW-policy-nat-rule-nat_out] source-zone trust
[FW-policy-nat-rule-nat_out] destination-zone untrust
[FW-policy-nat-rule-nat_out] action source-nat address-group 1
```

---

### 案例三参考答案

**问题1（6分）：子网划分**

| 子网 | 需求 | 主机位 | 掩码 | 网络地址 | 可用IP范围 | 可用主机数 |
|------|------|--------|------|---------|-----------|-----------|
| A | 50台 | 6位(2^6-2=62) | /26 | 192.168.1.0 | 192.168.1.1 - 192.168.1.62 | 62 |
| B | 25台 | 5位(2^5-2=30) | /27 | 192.168.1.64 | 192.168.1.65 - 192.168.1.94 | 30 |
| C | 10台 | 4位(2^4-2=14) | /28 | 192.168.1.96 | 192.168.1.97 - 192.168.1.110 | 14 |

⚠️ **关键**：从大到小排！A占0-63，B从64开始占64-95，C从96开始占96-111

**问题2（3分）：** Hello/Dead间隔不匹配。R1是10s/40s，R2是30s/120s。OSPF要求直连接口Hello/Dead必须相同。

**问题3（3分）：**
```
[R2] interface g0/0/1
[R2-G0/0/1] ospf timer hello 10
[R2-G0/0/1] ospf timer dead 40
```

**问题4（3分）：** 其他常见原因：
1. **区域ID不匹配** — 两端不在同一个OSPF区域
2. **认证密钥不匹配** — 一端配了认证另一端没配，或密码不同
3. **network宣告错误** — 宣告的网段不包含接口IP（反掩码写错）
4. **MTU不匹配** — 能建邻居但到不了Full状态
（答出2种即可）

---

## 🗺️ Step6：图谱位置梳理

做完题后，把错题归位：

| 错题层 | 模块 | 薄弱概念 | 补救 |
|--------|------|---------|------|
| 6 表示层 | 网络安全 | SM2/3/4、IPSec模式 | G字典口诀再过2遍 |
| 3 网络层 | OSPF | LSA类型、区域类型 | 口述验证 |
| 3 网络层 | ACL/NAT | 编号范围、命令语法 | 手写命令1遍 |
| 2 数据链路层 | VLAN/STP | 端口状态、Trunk | 看流程图回顾 |
| 1 物理层 | 数据通信 | 奈奎斯特/香农 | 记公式：2Wlog₂V / Wlog₂(1+S/N) |

---

## 🔄 Step7：6大套路终扫 + 考前提醒

### 6大配置套路速记（每套读一遍口诀）

| # | 套路 | 口诀 |
|---|------|------|
| 1 | VLAN配置 | **建VLAN→设类型→划进去/放行** |
| 2 | VLAN间路由 | **建VLAN→VLANIF当网关→配IP** |
| 3 | OSPF配置 | **进进程→进区域→宣网段（反掩码！）** |
| 4 | ACL过滤 | **建ACL→deny源到目的→permit放行其他→绑到接口** |
| 5 | NAPT | **ACL抓内网→建地址池→进外网口→nat outbound** |
| 6 | 防火墙 | **进区域→加接口 / 命名→源区→目的区→动作 / nat server+协议+global+inside** |

### 子网划分速算表

| 需求 | 子网掩码 | 可用主机 |
|------|---------|---------|
| 60台 | /26 (255.255.255.192) | 62 |
| 30台 | /27 (255.255.255.224) | 30 |
| 14台 | /28 (255.255.255.240) | 14 |
| 6台 | /29 (255.255.255.248) | 6 |

### 计算题公式

| 公式 | 适用 | 记忆 |
|------|------|------|
| C=2W×log₂(V) | 奈奎斯特（无噪声） | 2W乘以状态数log |
| C=W×log₂(1+S/N) | 香农（有噪声） | W乘以log(1+信噪比) |
| 流水线=(t₁+t₂+...+tₖ)+(n-1)×tₘₐₓ | 流水线执行时间 | 总段+n-1倍最长段 |
| 2^r ≥ m+r+1 | 海明码监督位 | 2的r次方≥总位+1 |
| 串联可靠度=R₁×R₂×...×Rₙ | 系统可靠性 | 串联相乘 |
| 并联可靠度=1-(1-R₁)(1-R₂)... | 系统可靠性 | 并联1减各(1-R)之积 |

### 考试当天提醒 ⏰

1. **考试时间**：5月24日（周日）下午，两科连考240分钟
2. **科一策略**：先做会做的，不会的标记后跳，G字典题不能丢
3. **科二策略**：配置题先写口诀框架再填命令，子网划分从大到小排
4. **华为命令**：display不是show，commit别忘了（部分设备需要）
5. **反掩码**：OSPF的network和ACL的source都用反掩码！
6. **时间分配**：科一不超过90分钟，留足时间给科二案例

---

**你准备好了。** 后天考场上，G字典题稳拿、计算题稳拿、6大套路能写出4个，55+就到手了。再蒙对几道，65+不是梦。加油！🔥
