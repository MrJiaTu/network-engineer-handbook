# 自有服务器部署手册（Caddy + systemd + 本地同步后端）

适用环境：腾讯云轻量应用服务器 Ubuntu（本服务器 `123.207.183.43`）。已实测本机反向代理不是默认 `caddy.service`，而是自定义单元 **`jingzhe-web.service`**（`DynamicUser=yes`）、二进制 **`/usr/local/bin/jingzhe-caddy`**、配置 **`/etc/jingzhe.Caddyfile`**、Admin API **`http://127.0.0.1:2019`**，托管「惊蛰记」根站与十余个子站。**脚本通过 443 监听进程自动反推真实 unit/bin/conf/admin（通用 Caddy 安装同样适用），绝不写死 `/etc/caddy/Caddyfile` 或 `systemctl reload caddy`。** 本方案完全不改动根站与其他子站的站点块。

## 架构与目录

- 站点域名（默认）：`wg.jingzheji.cn`（子域共用根域已备案 `鄂ICP备2026071492号-1`，页面为个人非经营性学习工具；HTTPS 由 Caddy 自动申请并续期 Let's Encrypt 证书）。
- Caddy 配置：在现有 Caddyfile 中插入一对标记包裹的独立站点块（`# BEGIN wangong-sprint (managed by deploy_remote.py)` ~ `# END wangong-sprint`）：
  - `/functions/*` → `reverse_proxy 127.0.0.1:8787`（不剥离路径）。
  - 其余请求 → `file_server`，根目录 `/opt/wangong-sprint/current/dist`，`try_files {path} /index.html` 支持前端路由，`Cache-Control: no-cache`（Etag 304 快速协商，配合 SW network-first 永不拿旧代码）。
- 同步后端：`server/sync-server.mjs` 直接调用项目同一份 `functions/handler.mjs`（规则零漂移），存储用服务器本地文件 `/var/lib/wangong-sync/study_state.json`（原子写入 + fsync + rename，坏文件拒绝启动不覆盖），带按 IP 滑动窗口限流（默认 120 次/分钟）与乐观锁 `rev`。**数据 100% 存在你自己的服务器磁盘上，不依赖 Qoder / Supabase。**
- 运行守护：systemd `wangong-sync.service`（专用无登录用户 `wangong`，`ProtectSystem=strict`、`ReadWritePaths=/var/lib/wangong-sync`、`NoNewPrivileges=true`），仅监听 `127.0.0.1:8787`，公网无法直连后端端口。
- Node 运行时：优先用系统 Node（要求 ≥20）；没有或版本过低时安装官方 Node `22.14.0` 到独立目录 `/opt/wangong-node22`（优先走 npmmirror 国内镜像下载，不动 apt 系统包）。

## 使用步骤

前置准备（只需人工做一次）：
1. DNSPod 给 `jingzheji.cn` 添加 A 记录：主机记录 `wg`、类型 `A`、记录值 `123.207.183.43`。
2. 服务器 SSH 授权（私钥或密码，见下）。

在本地 `wangong-sprint/` 目录：

```bash
# 1) 把 .env.example 复制为 .env 并填入连接方式（.env 已 gitignore）
cp .env.example .env

# 2) 只读盘点服务器（自动反推实际监听 443 的 Caddy 进程，支持自定义二进制/单元名）
.venv/Scripts/python.exe deploy/deploy_remote.py --check

# 2.5) 可选预部署：只装独立 Node、切换 release 并启动仅监听 127.0.0.1:8787 的回环同步后端，
#      并用服务器真 Caddy 二进制离线 validate 合并后的完整配置（不动正式 Caddy 文件，DNS 未就绪也能跑）
.venv/Scripts/python.exe deploy/deploy_remote.py --prestage

# 3) 一键构建、上传、部署并做严格 TLS + 真浏览器线上验收（要求 DNS A 记录已指向服务器）
.venv/Scripts/python.exe deploy/deploy_remote.py --deploy
```

### SSH 认证两种方式（凭证只放本地 `.env`）

- 私钥方式（推荐，聊天里不用发密码）：本地私钥路径填 `WANGONG_SSH_KEY`，服务器 `authorized_keys` 里有对应公钥即可。
- 密码方式：`WANGONG_SSH_PASSWORD` 填入密码；若非 root 用户 sudo 要密码，可再填 `WANGONG_SSH_SUDO_PASSWORD`（或通过脚本 stdin 传递，不拼进命令行参数）。用密码部署完成后建议修改密码并改用密钥。

### 安全护栏（脚本强制行为）

- 部署前用阿里 DoH 查真实 A 记录，若未指向目标服务器 IP，**在改动服务器之前直接拒绝执行**。
- Caddyfile 若已存在同名非本脚本管理的 `wg.jingzheji.cn` 块，拒绝覆盖；若 Caddy 使用 JSON 配置（`.json`）且 Admin API 可达，脚本用 `caddy adapt` 把站点块编译成带精确 `host` 匹配的 `@id` 路由插入现有 `:443` server 最前，再走 **Caddy Admin API `/load` 原子校验热更新**（Caddy 若判定配置非法会保留旧运行配置，脚本随即恢复磁盘备份与运行态），并原子回写磁盘 JSON 保证重启后保留；若 Admin API 未开放则走原生 `caddy validate --config`（不带 `--adapter`，已用真 Caddy 二进制实测）+ `reload` 失败回滚。
- 改 Caddy 配置前备份 `<实际配置文件>.bak-wangong-<时间戳>`；先在 `/etc` 同目录生成 `.wg-candidate-*` 候选文件用服务器真二进制（隔离临时 HOME）`validate` 离线校验，通过后才原子替换磁盘文件；应用运行态优先走 **Admin API `/load`**（Caddy 在运行进程内原子校验，非法则保留旧运行配置），零停机、**不重启 `jingzhe-web.service`**，并硬性比对热加载前后的全部 `host` 路由集合与 443 监听进程 PID 不变，任一异常自动恢复磁盘备份（**其余子站不会被打断或丢路由**）。
- 每次重启 `wangong-sync` 前先备份 `study_state.json` 为 `study_state.json.bak-<时间戳>`。
- 上线后自动做回归验证：现有根站 `https://jingzheji.cn/` 必须仍返回 200 且含「惊蛰记」，否则报错。

## 数据迁移、备份与回滚

- **从 Qoder 旧站把学习进度迁到新域名**：
  1. 在旧 Qoder 站点用 Chrome/Edge 打开「同步与设置 → 数据与备份 → 导出备份 JSON」（或复制备份 JSON）。
  2. 在新域名 `https://wg.jingzheji.cn/#/me` 点「导入备份」选该文件（本地立即恢复，含进度/错题/闭卷/考后真实成绩）。
  3. 新站会显示一个新的 12 位同步码，开启「自动同步」后约 2 秒推到你自己服务器的库；手机端输入这个同步码点「连接」即可合并同步。
- **服务器数据备份**：直接备份 `/var/lib/wangong-sync/study_state.json`（部署时也会自动生成 `.bak-*`）。
- **应用版本回滚**：历史 release 保留在 `/opt/wangong-sprint/releases/<时间戳>`（确认回滚稳定后可手动清理不需要的旧目录），切回软链并重启同步服务即可：
  ```bash
  sudo ln -s /opt/wangong-sprint/releases/<旧时间戳> /opt/wangong-sprint/.current.new
  sudo mv -Tf /opt/wangong-sprint/.current.new /opt/wangong-sprint/current
  sudo systemctl restart wangong-sync
  ```
  配置回滚：`sudo cp -a /etc/caddy/Caddyfile.bak-wangong-<时间戳> /etc/caddy/Caddyfile && sudo systemctl reload caddy`（具体配置文件路径以 `systemctl cat caddy` 的 `--config` 为准）。
- **旧 Qoder 站点**：本部署脚本不删除、不修改 Qoder 云端站点或其数据库；上线新站后可继续留作备用，也可由你在 Qoder 控制台自行处理。
