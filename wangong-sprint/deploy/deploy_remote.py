# -*- coding: utf-8 -*-
"""自有服务器（Caddy + systemd + 本地同步后端）安全部署器。

凭证只从本地 .env 或环境变量读取（WANGONG_SSH_PASSWORD / WANGONG_SSH_KEY / WANGONG_SSH_SUDO_PASSWORD / WANGONG_SITE_PASSWORD），
绝不通过命令行参数接收密钥，也不打印密钥。
用法（在 wangong-sprint 目录，用 .venv Python）：
  .venv/Scripts/python.exe deploy/deploy_remote.py --check     # 只读盘点服务器现状
  .venv/Scripts/python.exe deploy/deploy_remote.py --deploy    # 构建 + 上传 + 部署 + 严格 HTTPS 验收
"""
import argparse
import base64
import copy
import json
import os
import re
import socket
import ssl
import subprocess
import sys
import tarfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BEGIN_MARK = '# BEGIN wangong-sprint (managed by deploy_remote.py)'
END_MARK = '# END wangong-sprint'
DEFAULT_NODE_VER = '22.14.0'


def load_env(path=None):
    p = Path(path or (ROOT / '.env'))
    env = dict(os.environ)
    if p.is_file():
        for raw in p.read_text(encoding='utf-8-sig').splitlines():
            line = raw.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            k, v = line.split('=', 1)
            k = k.strip()
            v = v.strip()
            if len(v) >= 2 and v[0] == v[-1] and v[0] in ('"', "'"):
                v = v[1:-1]
            env[k] = v
    return env


def dns_a_records(domain):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    req = urllib.request.Request(f'https://223.5.5.5/resolve?name={domain}&type=A', headers={'accept': 'application/dns-json'})
    with opener.open(req, timeout=10) as r:
        data = json.loads(r.read().decode('utf-8'))
    return sorted({a['data'] for a in data.get('Answer', []) if a.get('type') == 1})


def build_caddy_block(template, domain, root, auth_user='lyl', password_hash='', upstream='127.0.0.1:8787'):
    if password_hash:
        if not password_hash.startswith('$2') or ' ' in password_hash:
            raise ValueError('Basic Auth 必须传 bcrypt 哈希，禁止明文')
        auth_lines = (
            '\tbasic_auth {\n'
            f'\t\t{auth_user} {password_hash}\n'
            '\t}\n\n'
        )
    else:
        auth_lines = ''
    text = (template
            .replace('__DOMAIN__', domain)
            .replace('__ROOT__', root.rstrip('/'))
            .replace('__BASIC_AUTH__', auth_lines)
            .replace('__SYNC_UPSTREAM__', upstream))
    if text.count('{') != text.count('}'):
        raise ValueError('Caddy block 大括号不配对')
    return text.strip() + '\n'


def upsert_marked_block(caddyfile_text, block, domain):
    wrapped = f'{BEGIN_MARK}\n{block.rstrip()}\n{END_MARK}'
    pat = re.compile(re.escape(BEGIN_MARK) + r'[\s\S]*?' + re.escape(END_MARK))
    outside = pat.sub('', caddyfile_text)
    if re.search(r'(?m)^[ \t]*' + re.escape(domain) + r'[ \t]*(?:,|\{)', outside):
        raise RuntimeError(f'Caddyfile 中存在非本脚本管理的 {domain} 站点块，已拒绝覆盖')
    if pat.search(caddyfile_text):
        return pat.sub(lambda _: wrapped, caddyfile_text, count=1).rstrip() + '\n'
    return caddyfile_text.rstrip() + '\n\n' + wrapped + '\n'


def local_hash_password(pw):
    import bcrypt
    return bcrypt.hashpw(pw.encode('utf-8'), bcrypt.gensalt(rounds=12)).decode('ascii')


def merge_caddy_json_config(current_cfg, adapted_routes, domain):
    if not isinstance(adapted_routes, list) or not adapted_routes or not all(isinstance(r, dict) and r.get('handle') for r in adapted_routes):
        raise ValueError('adapted_routes 必须是非空且含 handle 的路由列表')
    cfg = copy.deepcopy(current_cfg) if isinstance(current_cfg, dict) else {}
    apps = cfg.setdefault('apps', {})
    http = apps.setdefault('http', {})
    servers = http.setdefault('servers', {})
    if not isinstance(servers, dict):
        raise ValueError('当前 Caddy JSON 配置 apps.http.servers 不是对象')

    tagged = []
    for i, r in enumerate(adapted_routes):
        rr = copy.deepcopy(r)
        rr['@id'] = f'wangong-sprint-route-{i}'
        # 安全不变量：确保每条路由都带精确 host 匹配，绝不误伤同监听端口上的其他域名
        m = rr.get('match')
        if not isinstance(m, list) or not m:
            rr['match'] = [{'host': [domain]}]
        elif not any(isinstance(x, dict) and x.get('host') for x in m):
            rr['match'] = [{'host': [domain]}] + m
        tagged.append(rr)

    target_name = None
    for name, srv in servers.items():
        if not isinstance(srv, dict):
            continue
        routes = srv.get('routes') or []
        srv['routes'] = [r for r in routes if not str(r.get('@id', '')).startswith('wangong-sprint-route')]
        if target_name is None and any(str(l) == '443' or str(l).endswith(':443') for l in (srv.get('listen') or [])):
            target_name = name

    if target_name is not None:
        servers[target_name]['routes'] = tagged + servers[target_name]['routes']
    else:
        new_name = 'srv_wangong'
        idx = 1
        while new_name in servers:
            idx += 1
            new_name = f'srv_wangong_{idx}'
        servers[new_name] = {'listen': [':443'], 'routes': tagged}
    return cfg


def https_request_via_ip(ip, domain, method='GET', path='/', body=None, basic=None, timeout=25):
    ctx = ssl.create_default_context()
    raw = socket.create_connection((ip, 443), timeout=timeout)
    ss = ctx.wrap_socket(raw, server_hostname=domain)
    headers = [
        f'Host: {domain}',
        'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
        'Connection: close',
        'Accept: */*',
    ]
    payload = b''
    if body is not None:
        payload = json.dumps(body, ensure_ascii=False).encode('utf-8')
        headers.append('Content-Type: application/json')
        headers.append(f'Content-Length: {len(payload)}')
    if basic:
        tok = base64.b64encode(f'{basic[0]}:{basic[1]}'.encode('utf-8')).decode('ascii')
        headers.append(f'Authorization: Basic {tok}')
    req = f'{method} {path} HTTP/1.1\r\n' + '\r\n'.join(headers) + '\r\n\r\n'
    ss.sendall(req.encode('utf-8') + payload)
    buf = b''
    while True:
        chunk = ss.recv(16384)
        if not chunk:
            break
        buf += chunk
    ss.close()
    head, _, resp_body = buf.partition(b'\r\n\r\n')
    status = int(head.split(b' ')[1])
    return status, resp_body.decode('utf-8', errors='replace')


class Remote:
    def __init__(self, env, ssh_host, ssh_port, users):
        import paramiko
        self.paramiko = paramiko
        self.ssh = paramiko.SSHClient()
        self.ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        pw = env.get('WANGONG_SSH_PASSWORD') or ''
        self.sudo_pw = env.get('WANGONG_SSH_SUDO_PASSWORD') or ''
        self.sudo_n = False
        last_err = None
        key_path = (env.get('WANGONG_SSH_KEY') or '').strip()
        for u in users:
            try:
                self.ssh = paramiko.SSHClient()
                self.ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
                kw = dict(hostname=ssh_host, port=ssh_port, username=u, timeout=15, banner_timeout=15, auth_timeout=15, allow_agent=False, look_for_keys=False)
                if key_path and os.path.isfile(key_path):
                    kw['key_filename'] = key_path
                if pw:
                    kw['password'] = pw
                self.ssh.connect(**kw)
                self.user = u
                self.is_root = (u == 'root')
                out, _, _ = self.exec('sudo -n true >/dev/null 2>&1 && echo SUDO_N_OK || echo SUDO_N_NO', check=False)
                self.sudo_n = 'SUDO_N_OK' in out
                if not self.sudo_pw and not self.is_root:
                    self.sudo_pw = pw
                return
            except Exception as e:
                last_err = e
                try:
                    self.ssh.close()
                except Exception:
                    pass
        raise RuntimeError(f'SSH 连接失败（已尝试用户 {users}）：{type(last_err).__name__}: {last_err}')

    def exec(self, cmd, timeout=120, check=True):
        _, stdout, stderr = self.ssh.exec_command(cmd, timeout=timeout)
        out = stdout.read().decode('utf-8', errors='replace')
        err = stderr.read().decode('utf-8', errors='replace')
        rc = stdout.channel.recv_exit_status()
        if check and rc != 0:
            raise RuntimeError(f'远程命令失败 (rc={rc})\nstdout: {out[-1500:]}\nstderr: {err[-1500:]}')
        return out, err, rc

    def root_exec(self, script, timeout=300, check=True):
        if self.is_root:
            prefix = 'bash -se'
            pre_input = None
        elif self.sudo_n:
            prefix = 'sudo -n bash -se'
            pre_input = None
        elif self.sudo_pw:
            prefix = "sudo -S -p '' bash -se"
            pre_input = self.sudo_pw + '\n'
        else:
            raise RuntimeError('非 root 用户且 sudo 非免密：请在 .env 填 WANGONG_SSH_SUDO_PASSWORD 或用 root 密钥登录')
        stdin, stdout, stderr = self.ssh.exec_command(prefix, timeout=timeout)
        stdin.write((pre_input or '') + script)
        stdin.channel.shutdown_write()
        out = stdout.read().decode('utf-8', errors='replace')
        err = stderr.read().decode('utf-8', errors='replace')
        rc = stdout.channel.recv_exit_status()
        if check and rc != 0:
            raise RuntimeError(f'远程脚本失败 (rc={rc})\nstdout: {out[-2000:]}\nstderr: {err[-2000:]}')
        return out, err, rc

    def sftp_put_file(self, local_path, remote_tmp):
        sftp = self.ssh.open_sftp()
        try:
            sftp.put(str(local_path), remote_tmp)
            sftp.chmod(remote_tmp, 0o600)
        finally:
            sftp.close()

    def put_text_as_root(self, text, remote_path, mode='0644', owner='root:root'):
        sftp = self.ssh.open_sftp()
        tmp = f'/tmp/wg-up-{int(time.time()*1000)}-{os.urandom(3).hex()}.tmp'
        try:
            with sftp.file(tmp, 'w') as f:
                f.write(text)
            sftp.chmod(tmp, 0o600)
        finally:
            sftp.close()
        u, g = owner.split(':')
        self.root_exec(f"install -m {mode} -o {u} -g {g} {tmp} {remote_path} && rm -f {tmp}\n")

    def put_atomic_as_root(self, text, remote_path, mode='0644', owner='root:root'):
        d = posix_dirname(remote_path)
        name = remote_path.rstrip('/').split('/')[-1]
        tmp_stage = f'{d}/.{name}.wangong-tmp-{int(time.time()*1000)}'
        self.put_text_as_root(text, tmp_stage, mode=mode, owner=owner)
        self.root_exec(f"mv -f {tmp_stage} {remote_path}\n")


def posix_dirname(p):
    idx = p.rstrip('/').rfind('/')
    return '/' if idx <= 0 else p[:idx]

    def sftp_write_text(self, remote_tmp, text):
        sftp = self.ssh.open_sftp()
        try:
            with sftp.file(remote_tmp, 'w') as f:
                f.write(text)
            sftp.chmod(remote_tmp, 0o600)
        finally:
            sftp.close()

    def sftp_read_text(self, remote_path):
        sftp = self.ssh.open_sftp()
        try:
            with sftp.open(remote_path, 'r') as f:
                return f.read().decode('utf-8')
        finally:
            sftp.close()


def ssh_users(env):
    pref = (env.get('WANGONG_SSH_USER') or '').strip()
    users = []
    for u in ([pref] if pref else []) + ['root', 'ubuntu']:
        if u and u not in users:
            users.append(u)
    return users


def inventory(r: Remote):
    script = r'''set +e
echo "USER=$(id -un) SUDO_N=$([ "$(id -u)" = "0" ] && echo root || sudo -n true >/dev/null 2>&1 && echo yes || echo no)"
echo "OS=$(. /etc/os-release && echo "$PRETTY_NAME") ARCH=$(uname -m)"
command -v node >/dev/null 2>&1 && echo "SYS_NODE=$(command -v node) $(node -v)" || echo "SYS_NODE=NONE"
echo "CADDY_BIN=$(command -v caddy || echo NONE)"
caddy version 2>/dev/null | head -n 1 | sed 's/^/CADDY_VER=/'
echo "CADDY_ACTIVE=$(systemctl is-active caddy 2>/dev/null)"
systemctl cat caddy 2>/dev/null | grep -E 'ExecStart=' | sed 's/^/CADDY_EXEC=/'
echo "--- /etc/caddy listing ---"
ls -la /etc/caddy 2>/dev/null
echo "--- ports listening ---"
ss -ltnp 2>/dev/null | head -n 30
echo "PORT_8787_HTTP=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:8787/functions/v1/app?action=health)"
echo "ROOT_SITE_HTTPS=$(curl -s -m 8 -o /dev/null -w '%{http_code}' --resolve jingzheji.cn:443:127.0.0.1 https://jingzheji.cn/)"
CADDY_CONF=$(systemctl cat caddy 2>/dev/null | sed -n 's/.*--config[= ]\([^ ]*\).*/\1/p' | head -n 1)
CADDY_CONF=${CADDY_CONF:-/etc/caddy/Caddyfile}
echo "CADDY_CONF_PATH=$CADDY_CONF"
echo "--- Caddy config head (first 160 lines) ---"
head -n 160 "$CADDY_CONF" 2>/dev/null
echo "--- /opt/wangong-sprint ---"
ls -la /opt/wangong-sprint 2>/dev/null || echo "(none yet)"
df -h / | tail -n 1
free -m | head -n 2
'''
    out, _, _ = r.root_exec(script)
    print(out)


def ensure_node(r: Remote):
    out, _, _ = r.exec("if command -v node >/dev/null 2>&1; then node -v; fi", check=False)
    ver = out.strip().splitlines()[0] if out.strip() else ''
    m = re.match(r'^v(\d+)\.', ver)
    if m and int(m.group(1)) >= 20:
        node_bin = r.exec('command -v node')[0].strip()
        print(f'[node] 使用系统 Node {ver} -> {node_bin}')
        return node_bin

    arch_raw = r.exec('uname -m')[0].strip()
    arch = {'x86_64': 'x64', 'amd64': 'x64', 'aarch64': 'arm64', 'arm64': 'arm64'}[arch_raw]
    node_dir = '/opt/wangong-node22'
    target_bin = f'{node_dir}/bin/node'
    chk = r.root_exec(f"if [ -x {target_bin} ]; then {target_bin} -v; fi\n", check=False)[0].strip()
    if chk.startswith('v22.') or chk.startswith('v24.'):
        print(f'[node] 复用已安装 {target_bin} ({chk})')
        return target_bin

    print(f'[node] 安装 Node v{DEFAULT_NODE_VER} 到 {node_dir}（独立目录，不动系统 apt 包）')
    tar_name = f'node-v{DEFAULT_NODE_VER}-linux-{arch}.tar.xz'
    url1 = f'https://npmmirror.com/mirrors/node/v{DEFAULT_NODE_VER}/{tar_name}'
    url2 = f'https://nodejs.org/dist/v{DEFAULT_NODE_VER}/{tar_name}'
    script = f'''set -e
mkdir -p {node_dir} /tmp/wg-node-dl
curl -fsSL --connect-timeout 15 -m 300 "{url1}" -o /tmp/wg-node-dl/{tar_name} || curl -fsSL --connect-timeout 15 -m 300 "{url2}" -o /tmp/wg-node-dl/{tar_name}
tar -xJf /tmp/wg-node-dl/{tar_name} -C {node_dir} --strip-components=1
rm -rf /tmp/wg-node-dl
{target_bin} -v
'''
    out, _, _ = r.root_exec(script, timeout=420)
    print('[node] 安装完成:', out.strip().splitlines()[-1])
    return target_bin


def make_local_tarball(ts):
    work = ROOT / 'work' / 'deploy'
    work.mkdir(parents=True, exist_ok=True)
    tar_path = work / f'wangong-release-{ts}.tar.gz'
    with tarfile.open(tar_path, 'w:gz') as tf:
        for p in sorted((ROOT / 'dist').rglob('*')):
            if p.is_file():
                tf.add(p, arcname=str(Path('dist') / p.relative_to(ROOT / 'dist')).replace('\\', '/'))
        tf.add(ROOT / 'server' / 'sync-server.mjs', arcname='server/sync-server.mjs')
        tf.add(ROOT / 'functions' / 'handler.mjs', arcname='functions/handler.mjs')
        tf.add(ROOT / 'deploy' / 'wangong-sync.service', arcname='deploy/wangong-sync.service')
    return tar_path


def detect_caddy(r: Remote):
    out, _, _ = r.root_exec('systemctl cat caddy 2>/dev/null || true\n')
    m = re.search(r'--config(?:=|\s+)(\S+)', out)
    conf = m.group(1) if m else '/etc/caddy/Caddyfile'
    adapter = 'caddyfile'
    am = re.search(r'--adapter(?:=|\s+)(\S+)', out)
    if am:
        adapter = am.group(1)
    admin = '127.0.0.1:2019'
    adm = re.search(r'--admin(?:=|\s+)(\S+)', out)
    if adm:
        admin = adm.group(1)
    admin_host = admin.split(':')[0]
    if admin_host in ('localhost', ''):
        admin_host = '127.0.0.1'
    admin_base = f'http://{admin_host}:{admin.split(":")[-1]}'
    chk = r.root_exec(f"curl -fsS -m 3 {admin_base}/config/ >/dev/null 2>&1 && echo ADMIN_OK || echo ADMIN_NO\n", check=False)[0]
    admin_ok = 'ADMIN_OK' in chk
    is_json = conf.endswith('.json') or adapter == 'json'
    return {'conf': conf, 'adapter': adapter, 'admin_base': admin_base, 'admin_ok': admin_ok, 'is_json': is_json}


def caddy_json_apply(r: Remote, info: dict, block: str, domain: str, ts: str):
    conf = info['conf']
    # 在服务器上用 caddy adapt 把本站点块编译成标准路由 JSON（纯静态编译，不触碰证书/网络）
    tmp_site = f'/tmp/wg-site-{ts}.Caddyfile'
    r.put_text_as_root(block, tmp_site, mode='0644')
    adapt_out, _, _ = r.root_exec(f'caddy adapt --config {tmp_site} --adapter caddyfile 2>/tmp/wg-adapt-{ts}.err; rc=$?; rm -f {tmp_site}; if [ $rc -ne 0 ]; then cat /tmp/wg-adapt-{ts}.err >&2; fi; rm -f /tmp/wg-adapt-{ts}.err; exit $rc\n')
    adapted = json.loads(adapt_out)
    adapted_routes = []
    for srv in adapted.get('apps', {}).get('http', {}).get('servers', {}).values():
        adapted_routes.extend(srv.get('routes') or [])

    if info['admin_ok']:
        live_json = r.root_exec(f"curl -fsS -m 10 {info['admin_base']}/config/\n")[0]
        current_cfg = json.loads(live_json) if live_json.strip() and live_json.strip() != 'null' else {}
        merged = merge_caddy_json_config(current_cfg, adapted_routes, domain)
        merged_text = json.dumps(merged, ensure_ascii=False)
        # 先备份并落盘（同目录临时文件原子 mv），再 /load；Caddy 若判定配置非法会保留旧运行配置，脚本随即恢复磁盘备份与运行态
        r.put_text_as_root(merged_text, conf + f'.wg-pending-{ts}', mode='0644')
        script = f'''set -euo pipefail
CONF={conf}
BAK="${{CONF}}.bak-wangong-{ts}"
PEND="${{CONF}}.wg-pending-{ts}"
[ -f "$CONF" ] && cp -a "$CONF" "$BAK" || true
chmod --reference="$PEND" "$PEND" || true
mv -f "$PEND" "$CONF"
code=$(curl -sS -m 60 -o /tmp/wg-load-{ts}.out -w '%{{http_code}}' -X POST -H 'Content-Type: application/json' --data-binary @"$CONF" {info['admin_base']}/load)
if [ "$code" != "200" ]; then
  echo "Caddy /load rejected (http $code), restoring disk backup & running config" >&2
  cat /tmp/wg-load-{ts}.out >&2 || true
  rm -f /tmp/wg-load-{ts}.out
  if [ -f "$BAK" ]; then cp -a "$BAK" "$CONF"; fi
  curl -fsS -m 30 -X POST -H 'Content-Type: application/json' --data-binary @"$BAK" {info['admin_base']}/load >/dev/null 2>&1 || true
  exit 1
fi
rm -f /tmp/wg-load-{ts}.out
echo "CADDY_JSON_ADMIN_LOAD_OK"
'''
        out, _, _ = r.root_exec(script, timeout=120)
        print('  JSON Admin API 模式:', [l for l in out.splitlines() if 'OK' in l][-1])
        return

    # 兜底：JSON 配置但 Admin API 未开放 → 离线 validate + reload，失败恢复备份
    current_cfg = json.loads(r.sftp_read_text(conf))
    merged_text = json.dumps(merge_caddy_json_config(current_cfg, adapted_routes, domain), ensure_ascii=False)
    cand = f'/tmp/wg-cfg-cand-{ts}.json'
    r.sftp_write_text(cand, merged_text)
    script = f'''set -euo pipefail
CONF={conf}
BAK="${{CONF}}.bak-wangong-{ts}"
CAND={cand}
cp -a "$CONF" "$BAK"
install -m 644 "$CAND" "$CONF"
chown --reference="$BAK" "$CONF" || true
rm -f "$CAND"
if ! caddy validate --config "$CONF" || ! systemctl reload caddy || [ "$(systemctl is-active caddy)" != "active" ]; then
  echo "JSON caddy validate/reload failed, restoring backup" >&2
  cp -a "$BAK" "$CONF"
  systemctl reload caddy || true
  exit 1
fi
echo "CADDY_JSON_RELOAD_OK"
'''
    out, _, _ = r.root_exec(script, timeout=120)
    print('  JSON reload 模式:', [l for l in out.splitlines() if 'OK' in l][-1])


def deploy(r: Remote, env, domain, ssh_host, do_build=True, verify=True):
    if do_build:
        print('[1/7] 本地执行 build_all.py ...')
        subprocess.run([sys.executable, str(ROOT / 'scripts' / 'build_all.py')], cwd=str(ROOT), check=True)
    dist_sw = (ROOT / 'dist' / 'sw.js').read_text(encoding='utf-8')
    expected_cache = re.search(r'wg-sprint-[0-9a-f]{12}', dist_sw).group(0)
    print(f'[1/7] 本地 dist 就绪，SW 缓存哈希 {expected_cache}')

    print('[2/7] 校验域名 DNS 真实 A 记录...')
    records = dns_a_records(domain)
    print(f'[2/7] {domain} A 记录 = {records}')
    if ssh_host not in records:
        raise RuntimeError(f'{domain} 尚未解析到服务器 {ssh_host}（当前 A={records}）。请先在 DNSPod 添加主机记录 {domain.split(".")[0]} 类型 A 值 {ssh_host}，生效后重跑。')

    ts = time.strftime('%Y%m%d%H%M%S')
    tar_path = make_local_tarball(ts)
    remote_tar = f'/tmp/wg-release-{ts}.tar.gz'
    r.sftp_put_file(tar_path, remote_tar)

    print('[3/7] 上传版本并准备 Node 运行时...')
    node_bin = ensure_node(r)

    unit_tmpl = (ROOT / 'deploy' / 'wangong-sync.service').read_text(encoding='utf-8')
    unit_text = unit_tmpl.replace('__NODE_BIN__', node_bin)

    basic_pw = env.get('WANGONG_SITE_PASSWORD') or ''
    basic_user = env.get('WANGONG_SITE_AUTH_USER') or 'lyl'
    pw_hash = local_hash_password(basic_pw) if basic_pw else ''
    tmpl = (ROOT / 'deploy' / 'caddy-block.caddy').read_text(encoding='utf-8')
    block = build_caddy_block(tmpl, domain, '/opt/wangong-sprint', basic_user, pw_hash)
    caddy_info = detect_caddy(r)
    caddy_conf = caddy_info['conf']
    is_caddyfile_mode = not caddy_info['is_json']
    if is_caddyfile_mode:
        current_conf_text = r.sftp_read_text(caddy_conf)
        new_conf_text = upsert_marked_block(current_conf_text, block, domain)
        tmp_caddy = f'/tmp/wg-caddy-{ts}.conf'
        r.sftp_write_text(tmp_caddy, new_conf_text)

    print('[4/7] 切换发布目录与 systemd 同步服务...')
    stage_script = f'''set -euo pipefail
id -u wangong >/dev/null 2>&1 || useradd --system --home-dir /var/lib/wangong-sync --shell /usr/sbin/nologin wangong
install -d -m 700 -o wangong -g wangong /var/lib/wangong-sync
install -d -m 755 /opt/wangong-sprint /opt/wangong-sprint/releases
REL=/opt/wangong-sprint/releases/{ts}
install -d -m 755 "$REL"
tar -xzf {remote_tar} -C "$REL"
rm -f {remote_tar}
chmod -R a+rX "$REL"
chown -R root:root "$REL"
ln -s /opt/wangong-sprint/releases/{ts} /opt/wangong-sprint/.current.tmp.{ts}
mv -Tf /opt/wangong-sprint/.current.tmp.{ts} /opt/wangong-sprint/current

if [ -f /var/lib/wangong-sync/study_state.json ]; then
  cp -a /var/lib/wangong-sync/study_state.json /var/lib/wangong-sync/study_state.json.bak-{ts}
fi
chown -R wangong:wangong /var/lib/wangong-sync
chmod 700 /var/lib/wangong-sync

systemctl daemon-reload
systemctl enable wangong-sync >/dev/null 2>&1 || true
systemctl restart wangong-sync
OK=0
for i in $(seq 1 30); do
  if curl -fsS -m 3 http://127.0.0.1:8787/functions/v1/app?action=health >/dev/null 2>&1; then OK=1; break; fi
  sleep 0.5
done
if [ "$OK" != "1" ]; then
  echo "wangong-sync failed to become healthy" >&2
  journalctl -u wangong-sync -n 40 --no-pager >&2 || true
  exit 1
fi
echo "SYNC_BACKEND_HEALTH_OK"
'''
    # 先写 unit 文件再执行 stage_script（重启时即读取新 unit）
    r.put_text_as_root(unit_text, '/etc/systemd/system/wangong-sync.service', mode='0644')
    out, _, _ = r.root_exec(stage_script, timeout=180)
    print('[4/7]', [l for l in out.splitlines() if 'HEALTH' in l][-1])

    print('[5/7] 应用 Caddy 站点配置（先备份，原子校验/失败自动回滚）...')
    if not is_caddyfile_mode:
        caddy_json_apply(r, caddy_info, block, domain, ts)
    else:
        caddy_script = f'''set -euo pipefail
CONF={caddy_conf}
BAK="${{CONF}}.bak-wangong-{ts}"
CAND=/tmp/wg-caddy-{ts}.conf
cp -a "$CONF" "$BAK"
install -m 644 "$CAND" "$CONF"
chown --reference="$BAK" "$CONF" || true
chmod --reference="$BAK" "$CONF" || true
rm -f "$CAND"
CADDY_BIN=$(command -v caddy)
if ! "$CADDY_BIN" validate --config "$CONF" --adapter caddyfile; then
  echo "caddy validate failed, restoring backup" >&2
  cp -a "$BAK" "$CONF"
  exit 1
fi
if ! systemctl reload caddy; then
  echo "systemctl reload caddy failed, restoring backup" >&2
  cp -a "$BAK" "$CONF"
  systemctl reload caddy || true
  exit 1
fi
sleep 1
if [ "$(systemctl is-active caddy)" != "active" ]; then
  echo "caddy not active after reload, restoring backup" >&2
  cp -a "$BAK" "$CONF"
  systemctl reload caddy || true
  exit 1
fi
echo "CADDY_RELOAD_OK backup=$BAK"
'''
        try:
            out, err, _ = r.root_exec(caddy_script, timeout=120)
        except Exception:
            r.root_exec(f'if [ -f {caddy_conf}.bak-wangong-{ts} ]; then cp -a {caddy_conf}.bak-wangong-{ts} {caddy_conf} && systemctl reload caddy || true; fi\n', check=False)
            raise
        print('[5/7]', [l for l in out.splitlines() if 'CADDY_RELOAD_OK' in l][-1])

    print('[6/7] 服务器本机验证新站 HTTPS（等待自动申请 Let\'s Encrypt 证书）...')
    basic_user_local = basic_user if basic_pw else ''
    # 服务器本机先用 loopback 直连后端 + Caddy 本地代理验证
    local_verify = f'''set -e
for i in $(seq 1 30); do
  code=$(curl -s -m 5 -o /dev/null -w '%{{http_code}}' --resolve {domain}:443:127.0.0.1 https://{domain}/)
  if [ "$code" = "200" ] || [ "$code" = "401" ]; then echo "LOCAL_CADDY_HTTPS_READY http=$code"; break; fi
  sleep 3
done
echo "ROOT_REGRESSION_HTTP=$(curl -s -m 10 -o /dev/null -w '%{{http_code}}' --resolve jingzheji.cn:443:127.0.0.1 https://jingzheji.cn/)"
'''
    out, _, _ = r.root_exec(local_verify, timeout=150)
    print('[6/7]', out.strip())
    if 'ROOT_REGRESSION_HTTP=200' not in out:
        raise RuntimeError('现有根站 https://jingzheji.cn/ 回归检查未返回 200，请立即检查！')

    if not verify:
        return

    print('[7/7] 本地严格 TLS 校验 + 真 Chrome 浏览器线上验收（指定 IP 直连绕过本机 fake-ip DNS）...')
    basic = (basic_user_local, basic_pw) if basic_pw else None
    # 公网 ACME 证书就绪轮询（严格证书链与域名验证）
    last = None
    ready = False
    for _ in range(30):
        try:
            st, body = https_request_via_ip(ssh_host, domain, 'GET', '/functions/v1/app?action=health', basic=basic)
            if st == 200 and json.loads(body).get('ok') is True:
                ready = True
                break
            last = f'{st} {body[:120]}'
        except Exception as e:
            last = f'{type(e).__name__}: {e}'
        time.sleep(3)
    if not ready:
        raise RuntimeError(f'公网 HTTPS 严格校验在 90 秒内未就绪，最后观察: {last}')

    st_root, body_root = https_request_via_ip(ssh_host, 'jingzheji.cn', 'GET', '/')
    if st_root != 200 or '惊蛰记' not in body_root:
        raise RuntimeError(f'根站惊蛰记严格校验异常: {st_root}')

    st_sw, sw_txt = https_request_via_ip(ssh_host, domain, 'GET', '/sw.js', basic=basic)
    live_hash = re.search(r'wg-sprint-[0-9a-f]{12}', sw_txt).group(0)
    if live_hash != expected_cache:
        raise RuntimeError(f'线上 sw.js 缓存哈希 {live_hash} 与本地 {expected_cache} 不一致')

    import random, string
    rc_code = ''.join(random.choice(string.ascii_uppercase + string.digits) for _ in range(12))
    st_ld, ld_body = https_request_via_ip(ssh_host, domain, 'POST', '/functions/v1/app?action=load', body={'code': rc_code}, basic=basic)
    ld_j = json.loads(ld_body)
    if st_ld != 200 or ld_j.get('exists') is not False or ld_j.get('rev') != 0:
        raise RuntimeError(f'只读 load 返回异常: {st_ld} {ld_body[:150]}')

    # 真 Chrome（指定 host-resolver-rules 直连服务器 IP，并禁用代理）
    env_b = dict(os.environ)
    env_b.update({
        'LIVE_URL': f'https://{domain}',
        'LIVE_IP': ssh_host,
        'LIVE_SW_HASH': expected_cache,
    })
    if basic_pw:
        env_b['LIVE_AUTH_USER'] = basic_user
        env_b['LIVE_AUTH_PASSWORD'] = basic_pw
    subprocess.run(['node', str(ROOT / 'tests' / 'e2e' / 'live_domain_verify.mjs')], cwd=str(ROOT), env=env_b, check=True)
    print('[7/7] 全部线上验收通过！站点地址: https://' + domain)


def main():
    ap = argparse.ArgumentParser(description='wangong-sprint 自有服务器部署器（凭证只读本地 .env）')
    ap.add_argument('--check', action='store_true', help='只读盘点服务器现状')
    ap.add_argument('--deploy', action='store_true', help='执行完整部署与线上验收')
    ap.add_argument('--skip-build', action='store_true', help='复用当前 dist 不重新构建')
    ap.add_argument('--no-verify', action='store_true', help='部署后跳过本地严格验收（不建议）')
    args = ap.parse_args()
    if not (args.check or args.deploy):
        ap.error('请指定 --check 或 --deploy')

    env = load_env()
    ssh_host = (env.get('WANGONG_SSH_HOST') or '').strip()
    domain = (env.get('WANGONG_DOMAIN') or 'wg.jingzheji.cn').strip()
    ssh_port = int(env.get('WANGONG_SSH_PORT') or 22)
    if not ssh_host:
        raise SystemExit('缺少 WANGONG_SSH_HOST（请在 .env 配置）')
    if not ((env.get('WANGONG_SSH_KEY') or '').strip() or (env.get('WANGONG_SSH_PASSWORD') or '')):
        raise SystemExit('缺少认证凭证：请在 .env 填 WANGONG_SSH_KEY（私钥路径）或 WANGONG_SSH_PASSWORD')

    r = Remote(env, ssh_host, ssh_port, ssh_users(env))
    try:
        print(f'[ssh] 已连接 {r.user}@{ssh_host}（is_root={r.is_root}, sudo_n={r.sudo_n}）')
        if args.check:
            inventory(r)
        if args.deploy:
            deploy(r, env, domain, ssh_host, do_build=not args.skip_build, verify=not args.no_verify)
    finally:
        r.ssh.close()


if __name__ == '__main__':
    main()
