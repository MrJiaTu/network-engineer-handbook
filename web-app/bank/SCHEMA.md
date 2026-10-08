# 题型 Schema · v3

真实软考网工（中级）机考的题型映射，覆盖 2024-2026 全部小问形态。

## 科目一 · 基础知识（3 型）

```jsonc
// 1. choice —— 一干四选，现有默认
{ "id":"Q001", "subject":1, "type":"choice",
  "stem":"…", "options":["A…","B…","C…","D…"], "answer":"D",
  "point":"P-XXX", "review":"approved", "conceptType":"非G字典", "difficulty":3,
  "analysis":"…", "source":"Day21-Q1" }

// 2. scenario-choice —— 材料+多小问（真实近年占比 20%+，Q26/Q42/Q66 等）
{ "id":"SC001", "subject":1, "type":"scenario-choice",
  "material":"某网络拓扑：R1(优先级100)、R2(优先级0)、R3(优先级120) 同广播网…",
  "blanks":[
    { "label":"DR 是谁", "options":["R1","R2","R3","无"], "answer":"C" },
    { "label":"R2 邻居状态", "options":["Down","Init","2-Way","Full"], "answer":"C" }
  ],
  "point":"P-NET-OSPF", "review":"approved", "difficulty":4, "conceptType":"非G字典",
  "analysis":"优先级 0 弃权→只能到 2-Way；R3=120 最大→DR", "source":"generated" }

// 3. cloze-en —— 英语 5 空完形
{ "id":"EN001", "subject":1, "type":"cloze-en",
  "passage":"Computer Network (1) refers to strategies to secure data ... potential (2). ... including (3), VPNs ... (4) provides a foundation ... the (5) includes taking immediate steps.",
  "blanks":[
    { "n":1, "options":["Description","Defection","Detection","Defense"], "answer":"D" },
    { "n":2, "options":["Actions","Access","Operations","Attacks"], "answer":"D" },
    { "n":3, "options":["Firewalls","Gateways","Routers","Switches"], "answer":"A" },
    { "n":4, "options":["Defense","Protection","Reaction","Detection"], "answer":"B" },
    { "n":5, "options":["Attack","Protection","Detection","Reaction"], "answer":"D" }
  ],
  "point":"P-ENG-VOCAB", "review":"approved", "difficulty":2, "conceptType":"G字典",
  "analysis":"CND=Computer Network Defense…", "source":"Day21-Q71-75" }
```

## 科目二 · 应用技术（case-mother + 10 小问 type）

**母题**是容器（背景+拓扑+4-8 小问）；**小问**才有题型。

```jsonc
// case-mother —— 母题容器
{ "id":"CASE-D21-1", "subject":2, "type":"case-mother",
  "point":"P-CASE-DESIGN", "score":20, "review":"approved",
  "background":"某企业新建研发中心，三层网络结构…骨干万兆、路由收敛快、管理便捷",
  "topologySvg": null,                  // svgs.json 里的 key，或 null
  "subquestions":[
    { "n":1, "type":"cli-blank",  "score":4, ... },
    { "n":2, "type":"essay",      "score":6, ... },
    { "n":3, "type":"pool-choice", "score":5, ... },
    { "n":4, "type":"essay",      "score":5, ... }
  ],
  "analysis":"…", "source":"Day21-试题一" }
```

### 10 小问 type 数据结构

```jsonc
// 1. cli-blank —— 命令行填空（多行）
{ "type":"cli-blank", "code":"[SW] vlan 10\n[SW] interface g0/0/1\n[SW-Gi0/0/1] ____\n[SW-Gi0/0/1] ____",
  "blanks":[
    { "expected":"port link-type access", "aliases":["port link-type access"] },
    { "expected":"port default vlan 10",  "aliases":["port default vlan 10","port access vlan 10"] }
  ] }

// 2. param-blank —— 单参数填空（IP/掩码/端口号等）
{ "type":"param-blank", "template":"ip route-static 0.0.0.0 0.0.0.0 ____",
  "blanks":[{ "expected":"10.0.0.1", "type":"ipv4" }] }

// 3. pool-choice —— 备选池选字母（多空共用一池）
{ "type":"pool-choice",
  "pool":{ "A":"水平","B":"90","C":"建筑群","D":"光纤","E":"10GBase-L" },
  "blanks":[
    { "label":"(5) 楼层弱电间到办公室", "expected":"A" },
    { "label":"(6) 线缆长度", "expected":"B" },
    { "label":"(7) 建筑之间", "expected":"C" },
    { "label":"(8) 传输介质", "expected":"D" },
    { "label":"(9) 以太网标准", "expected":"E" }
  ] }

// 4. calc —— 计算题（子网/带宽/时延/可靠度）
{ "type":"calc",
  "given":"主机 IP 10.10.216.18/20，求网络地址",
  "expected":"10.10.208.0",
  "tolerance": null,
  "checkType":"cidr",        // number | cidr | bandwidth | time
  "step":[ "216 AND 240 = 208" ] }

// 5. essay —— 简答/说明
{ "type":"essay",
  "prompt":"为什么这个项目选 OSPF 不选 BGP？至少 3 点",
  "keywordGroups":[
    ["单一 AS","同一个 AS","企业内"],
    ["收敛快","收敛速度"],
    ["BGP 用于 AS 间","BGP 跨 AS"],
    ["配置简单"],
    ["OSPF 适合内部"]
  ],
  "minGroups":3 }

// 6. topology-q —— 带图问答
{ "type":"topology-q", "topologySvg":"lab-3tier",
  "prompt":"图中 R1-R2 之间应配置什么协议？为什么？", "answerHint":"OSPF" }

// 7. errfix —— 判断改错
{ "type":"errfix",
  "code":"acl number 2000\n rule 5 permit source 192.168.1.0 0.0.0.255\n rule 10 deny\nquit\ninterface g0/0/1\n traffic-filter outbound acl 2000",
  "errors":[
    { "loc":"rule 10 deny",  "reason":"末尾隐含 deny any，多余", "fix":"删除该行" },
    { "loc":"outbound",      "reason":"ACL 应绑 inbound 过滤进入流量", "fix":"改为 inbound" }
  ],
  "minFound":2 }

// 8. order —— 排序
{ "type":"order",
  "prompt":"OSPF 邻居状态从初次到邻接",
  "items":["Down","Init","2-Way","ExStart","Exchange","Loading","Full"],
  "shuffled":["Exchange","Init","Full","Down","Loading","2-Way","ExStart"],
  "expectedOrder":[3,1,5,6,0,2,4] }

// 9. compare —— 对比表格
{ "type":"compare",
  "rows":["RIPv2","OSPF","BGP"],
  "cols":["度量","算法","传输","防环"],
  "expected":{
    "RIPv2":["跳数","DV","UDP 520","16 无穷"],
    "OSPF":["Cost","SPF/Dijkstra","IP 89","区域划分"],
    "BGP":["属性","路径向量","TCP 179","AS_PATH"] } }

// 10. design —— 多参数一次填
{ "type":"design",
  "requirement":"给 VLAN 10 规划子网：需求 60 主机，基线 192.168.0.0/24",
  "fields":[
    { "label":"VLAN ID",       "expected":"10" },
    { "label":"子网掩码",       "expected":"/26" },
    { "label":"网关 IP",       "expected":"192.168.0.62" },
    { "label":"可用主机数",     "expected":"62" },
    { "label":"广播地址",       "expected":"192.168.0.63" }
  ] }
```

## 评分规则摘要

| type | 全对给分 | 部分给分 | 备注 |
|---|---|---|---|
| choice / scenario-choice / cloze-en | 1 分/空 | — | 独立判每空 |
| cli-blank | 空 ×1 | 前缀部分匹配 0.5 | 支持 aliases 多写法 |
| param-blank | 空 ×1 | — | 支持类型校验（ipv4/cidr/number）|
| pool-choice | 空 ×1 | 每空独立 | 一池多空 |
| calc | 1 分 | 步骤分（可选）| `checkType` 决定容差 |
| essay | 命中 group 数 / minGroups × 满分 | 部分分 | 忽略大小写、中英标点 |
| topology-q | 依小问题型判定 | — | 通常嵌 essay/calc |
| errfix | 找出错误数 / minFound | 部分分 | 位置+改正都对才算 |
| order | 全序对才给分 | 部分分（逆序数）| |
| compare | 单元格命中率 | 部分分 | 单元格模糊匹配 |
| design | 字段命中率 | 部分分 | |

## 现有 171 题的迁移

- `choice` 保持不动（156 题）
- `blank` → 逐题重分类为 `cli-blank` 或 `param-blank`（12 题）
- `case` → 归入 `essay` 或 `design`（3 题）
- Day21 英语 Q71-Q75 → 合并为 1 道 `cloze-en`
- Day21 试题一-四 → 转为 4 道 `case-mother`（每道含 3-4 小问）
- Q26/Q42/Q66 等长题干单选 → 保留 `choice`，未来新增题按 `scenario-choice` 出

## 待补

- 目前只有 UI 渲染器 + 评分器落地，`import-questions.js` 需要扩展支持自动识别 Day23-29 里的 `pool-choice`（备选答案 A/B/C/D/E）和 case-mother（"试题一/二/三" 分节）。
