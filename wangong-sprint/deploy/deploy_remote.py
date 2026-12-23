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
        key_path = os.path.expanduser((env.get('WANGONG_SSH_KEY') or '').strip())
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


def posix_dirname(p):
    idx = p.rstrip('/').rfind('/')
    return '/' if idx <= 0 else p[:idx]


def ssh_users(env):
    pref = (env.get('WANGONG_SSH_USER') or '').strip()
    users = []
    for u in ([pref] if pref else []) + ['root', 'ubuntu']:
        if u and u not in users:
            users.append(u)
    return users



import shlex


def parse_caddy_runtime(ss_text, procs, default_admin='127.0.0.1:2019'):
    pid = None
    for line in (ss_text or '').splitlines():
        if re.search(r'\S+:443\s+\S+', line):
            m = re.search(r'pid=(\d+)', line)
            if m:
                pid = m.group(1)
                break

    def norm_admin(val):
        v = (val or default_admin).strip()
        if ':' not in v:
            v = v + ':2019'
        host, prt = v.rsplit(':', 1)
        host = host.strip('[]')
        if host in ('', 'localhost', '0.0.0.0', '::'):
            host = '127.0.0.1'
        return f'http://{host}:{prt}'

    if not pid or str(pid) not in procs:
        return {
            'pid': None, 'unit': 'caddy.service', 'bin': 'caddy',
            'conf': '/etc/caddy/Caddyfile', 'adapter': 'caddyfile', 'is_json': False,
            'admin_base': norm_admin(default_admin),
        }

    pinfo = procs[str(pid)]
    try:
        args = shlex.split(pinfo.get('cmdline', '').strip())
    except ValueError:
        args = pinfo.get('cmdline', '').split()
    bin_path = args[0] if args else 'caddy'

    def flag_val(name, default=None):
        for i, a in enumerate(args):
            if a == name and i + 1 < len(args):
                return args[i + 1]
            if a.startswith(name + '='):
                return a.split('=', 1)[1]
        return default

    conf = flag_val('--config', '/etc/caddy/Caddyfile')
    adapter = flag_val('--adapter', 'json' if conf.endswith('.json') else 'caddyfile')
    admin = flag_val('--admin', default_admin)
    cgroup = pinfo.get('cgroup', '')
    units = re.findall(r'/([^/\n]+\.service)', cgroup)
    unit = units[-1] if units else 'caddy.service'
    is_json = conf.endswith('.json') or adapter == 'json'
    return {
        'pid': int(pid), 'unit': unit, 'bin': bin_path, 'conf': conf,
        'adapter': 'json' if is_json else adapter, 'is_json': is_json,
        'admin_base': norm_admin(admin),
    }


def extract_route_hosts(obj):
    hosts = set()
    if isinstance(obj, dict):
        if 'match' in obj and isinstance(obj['match'], list):
            for m in obj['match']:
                if isinstance(m, dict) and isinstance(m.get('host'), list):
                    hosts.update(h for h in m['host'] if isinstance(h, str))
        for v in obj.values():
            hosts |= extract_route_hosts(v)
    elif isinstance(obj, list):
        for item in obj:
            hosts |= extract_route_hosts(item)
    return hosts


def inventory(r: Remote):
    script = r'''set +e
echo "USER=$(id -un)"
echo "OS=$(. /etc/os-release && echo "$PRETTY_NAME") ARCH=$(uname -m)"
command -v node >/dev/null 2>&1 && echo "SYS_NODE=$(command -v node) $(node -v)" || echo "SYS_NODE=NONE"
echo "--- ports listening ---"
ss -ltnp 2>/dev/null | head -n 30
echo "PORT_8787_HTTP=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:8787/functions/v1/app?action=health)"
echo "ROOT_SITE_HTTPS=$(curl -s -m 8 -o /dev/null -w '%{http_code}' --resolve jingzheji.cn:443:127.0.0.1 https://jingzheji.cn/)"
ls -la /opt/wangong-sprint 2>/dev/null || echo "OPT_WANGONG=none"
df -h / | tail -n 1
free -m | head -n 2
'''
    out, _, _ = r.root_exec(script)
    print(out)
    info = detect_caddy(r)
    print('DETECT_CADDY =', json.dumps(info, ensure_ascii=False))
    if info.get('unit'):
        u_out, _, _ = r.root_exec(f'systemctl cat {info["unit"]} 2>/dev/null || true\n')
        print('UNIT FILE:\n' + u_out)
    conf_out, _, _ = r.root_exec(f'if [ -f {shlex.quote(info["conf"])} ]; then ls -la {shlex.quote(info["conf"])}; sed -E "s/\\$2[aby]\\$[0-9]+\\$[A-Za-z0-9./]+/<HASH>/g" {shlex.quote(info["conf"])} | head -n 40; fi\n')
    print('CONF HEAD:\n' + conf_out)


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
    raw, _, _ = r.root_exec(r'''set +e
echo "===SS==="
ss -ltnp 2>/dev/null
echo "===PROCS==="
PIDS=$(ss -ltnp 2>/dev/null | grep -E '\S+:443\s' | grep -oE 'pid=[0-9]+' | cut -d= -f2 | sort -u)
for pid in $PIDS; do
  echo "PID=$pid"
  echo -n "CMD="
  tr '\0' ' ' < /proc/$pid/cmdline 2>/dev/null; echo ""
  echo -n "CG="
  tr '\n' ' ' < /proc/$pid/cgroup 2>/dev/null; echo ""
done
''')
    ss_part, _, rest = raw.partition('===PROCS===')
    ss_text = ss_part.split('===SS===')[-1]
    procs = {}
    cur = None
    for line in rest.splitlines():
        if line.startswith('PID='):
            cur = line[4:].strip()
            procs[cur] = {'cmdline': '', 'cgroup': ''}
        elif cur and line.startswith('CMD='):
            procs[cur]['cmdline'] = line[4:]
        elif cur and line.startswith('CG='):
            procs[cur]['cgroup'] = line[3:]
    info = parse_caddy_runtime(ss_text, procs)
    chk = r.root_exec(f"curl -fsS -m 3 {info['admin_base']}/config/ >/dev/null 2>&1 && echo ADMIN_OK || echo ADMIN_NO\n", check=False)[0]
    info['admin_ok'] = 'ADMIN_OK' in chk
    return info


def stage_backend(r: Remote, do_build=True):
    if do_build:
        print('[backend] 本地执行 build_all.py ...')
        subprocess.run([sys.executable, str(ROOT / 'scripts' / 'build_all.py')], cwd=str(ROOT), check=True)
    dist_sw = (ROOT / 'dist' / 'sw.js').read_text(encoding='utf-8')
    expected_cache = re.search(r'wg-sprint-[0-9a-f]{12}', dist_sw).group(0)

    ts = time.strftime('%Y%m%d%H%M%S') + '-' + os.urandom(2).hex()
    tar_path = make_local_tarball(ts)
    remote_tar = f'/tmp/wg-release-{ts}.tar.gz'
    r.sftp_put_file(tar_path, remote_tar)

    print('[backend] 准备独立 Node 运行时（不动系统 Node）...')
    node_bin = ensure_node(r)
    unit_tmpl = (ROOT / 'deploy' / 'wangong-sync.service').read_text(encoding='utf-8')
    unit_text = unit_tmpl.replace('__NODE_BIN__', node_bin)
    r.put_text_as_root(unit_text, '/etc/systemd/system/wangong-sync.service', mode='0644')

    print('[backend] 原子切换 release 并启动仅监听 127.0.0.1:8787 的同步服务...')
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
curl -fsS http://127.0.0.1:8787/functions/v1/app?action=health
echo ""
echo "SYNC_BACKEND_HEALTH_OK"
ss -ltnp | grep ':8787' || true
'''
    out, _, _ = r.root_exec(stage_script, timeout=240)
    for line in out.splitlines():
        if 'HEALTH' in line or 'service' in line or ':8787' in line:
            print('[backend]', line)
    return {'ts': ts, 'node_bin': node_bin, 'expected_cache': expected_cache}


def caddy_block_for(env, domain):
    basic_pw = env.get('WANGONG_SITE_PASSWORD') or ''
    basic_user = env.get('WANGONG_SITE_AUTH_USER') or 'lyl'
    pw_hash = local_hash_password(basic_pw) if basic_pw else ''
    tmpl = (ROOT / 'deploy' / 'caddy-block.caddy').read_text(encoding='utf-8')
    block = build_caddy_block(tmpl, domain, '/opt/wangong-sprint', basic_user, pw_hash)
    return block, basic_user, basic_pw


def build_and_validate_caddyfile_candidate(r: Remote, info: dict, block: str, domain: str, ts: str):
    conf = info['conf']
    current_text = r.sftp_read_text(conf)
    new_text = upsert_marked_block(current_text, block, domain)
    cand_dir = posix_dirname(conf)
    cand_path = f'{cand_dir}/.wg-candidate-{ts}'
    r.put_text_as_root(new_text, cand_path, mode='0644')
    b = shlex.quote(info['bin'])
    script = f'''set -e
VAL_HOME=$(mktemp -d /tmp/wg-val-home.XXXXXX)
trap 'rm -rf "$VAL_HOME"' EXIT
HOME="$VAL_HOME" {b} validate --config {shlex.quote(cand_path)} --adapter caddyfile
echo "OFFLINE_VALIDATE_OK"
'''
    try:
        r.root_exec(script, timeout=90)
    except Exception:
        r.root_exec(f'rm -f {shlex.quote(cand_path)}\n', check=False)
        raise
    return cand_path


def apply_caddy(r: Remote, domain: str, block: str, info: dict, ts: str):
    print(f'[caddy] 发现运行实例: bin={info["bin"]} unit={info["unit"]} conf={info["conf"]} pid={info["pid"]} admin={info["admin_base"]} admin_ok={info["admin_ok"]}')
    conf = info['conf']
    b = shlex.quote(info['bin'])
    unit = shlex.quote(info['unit'])
    admin_base = info['admin_base']

    before_hosts = set()
    before_pid = info['pid']
    if info['admin_ok']:
        live_txt, _, _ = r.root_exec(f'curl -fsS -m 10 {admin_base}/config/\n')
        before_hosts = extract_route_hosts(json.loads(live_txt))

    if not info['is_json']:
        cand_path = build_and_validate_caddyfile_candidate(r, info, block, domain, ts)
        if info['admin_ok']:
            adapted_json = f'/tmp/wg-adapted-{ts}.json'
            script = f'''set -euo pipefail
CONF={shlex.quote(conf)}
BAK="${{CONF}}.bak-wangong-{ts}"
CAND={shlex.quote(cand_path)}
AJ={shlex.quote(adapted_json)}
VAL_HOME=$(mktemp -d /tmp/wg-val-home.XXXXXX)
trap 'rm -rf "$VAL_HOME"' EXIT
HOME="$VAL_HOME" {b} adapt --config "$CAND" --adapter caddyfile > "$AJ"

cp -a "$CONF" "$BAK"
chown --reference="$BAK" "$CAND" || true
chmod --reference="$BAK" "$CAND" || true
mv -f "$CAND" "$CONF"

code=$(curl -sS -m 60 -o /tmp/wg-load-{ts}.out -w '%{{http_code}}' -X POST -H 'Content-Type: application/json' --data-binary @"$AJ" {admin_base}/load) || code="000"
rm -f "$AJ"
if [ "$code" != "200" ]; then
  echo "Admin /load 拒绝新配置(http $code)，运行中配置未变，正在恢复磁盘备份" >&2
  tail -c 500 /tmp/wg-load-{ts}.out >&2 || true
  rm -f /tmp/wg-load-{ts}.out
  cp -a "$BAK" "$CONF"
  exit 1
fi
rm -f /tmp/wg-load-{ts}.out
sleep 1
if [ "$(systemctl is-active {unit})" != "active" ]; then
  echo "unit 非 active，恢复备份" >&2
  cp -a "$BAK" "$CONF"
  HOME="$VAL_HOME" {b} reload --config "$CONF" --adapter caddyfile --address {admin_base.replace("http://", "")} || true
  exit 1
fi
if ! ss -ltnp 2>/dev/null | grep -E ':443 ' | grep -q "pid={before_pid}"; then
  echo "Caddy 进程 PID 发生变化（{before_pid} 不在 443 监听中），检查中" >&2
fi
echo "CADDY_ZERO_DOWNTIME_APPLY_OK backup=$BAK"
'''
            try:
                out, _, _ = r.root_exec(script, timeout=120)
            except Exception:
                r.root_exec(f'if [ -f {shlex.quote(conf)}.bak-wangong-{ts} ]; then cp -a {shlex.quote(conf)}.bak-wangong-{ts} {shlex.quote(conf)}; fi; rm -f {shlex.quote(cand_path)} {shlex.quote(adapted_json)}\n', check=False)
                raise
            live_after, _, _ = r.root_exec(f'curl -fsS -m 10 {admin_base}/config/\n')
            after_cfg = json.loads(live_after)
            after_hosts = extract_route_hosts(after_cfg)
            missing = before_hosts - after_hosts
            if missing or domain not in after_hosts:
                # 极端兜底：恢复原配置
                bak = f'{conf}.bak-wangong-{ts}'
                r.root_exec(f'cp -a {shlex.quote(bak)} {shlex.quote(conf)} && HOME=/tmp {b} reload --config {shlex.quote(conf)} --adapter caddyfile --address {admin_base.replace("http://", "")}\n')
                raise RuntimeError(f'热加载后路由 host 集合异常，已自动回滚：missing={sorted(missing)} new_present={domain in after_hosts}')
            print('[caddy] 零停机热加载成功：进程未重启，原 host 全部保留，新域已生效。host 数', len(before_hosts), '->', len(after_hosts))
            return

        # 无 Admin API 兜底：原子覆盖 + systemctl reload（无 ExecReload 则 restart 需用户确认，不在自动流程里重启别人的服务）
        r.put_text_as_root('', f'{conf}.wg-cleanup-{ts}', mode='0644')  # 确保目录可写
        script = f'''set -euo pipefail
CONF={shlex.quote(conf)}
BAK="${{CONF}}.bak-wangong-{ts}"
CAND={shlex.quote(cand_path)}
cp -a "$CONF" "$BAK"
mv -f "$CAND" "$CONF"
if systemctl cat {unit} | grep -q 'ExecReload='; then
  systemctl reload {unit}
else
  HOME=/tmp {b} reload --config "$CONF" --adapter caddyfile || {{ cp -a "$BAK" "$CONF"; exit 1; }}
fi
systemctl is-active {unit}
'''
        r.root_exec(script, timeout=120)
        return

    # JSON 原生配置模式
    caddy_json_apply(r, info, block, domain, ts)


def caddy_json_apply(r: Remote, info: dict, block: str, domain: str, ts: str):
    conf = info['conf']
    b = shlex.quote(info['bin'])
    unit = shlex.quote(info['unit'])
    tmp_site = f'/tmp/wg-site-{ts}.Caddyfile'
    r.put_text_as_root(block, tmp_site, mode='0644')
    adapt_out, _, _ = r.root_exec(f'{b} adapt --config {tmp_site} --adapter caddyfile 2>/tmp/wg-adapt-{ts}.err; rc=$?; rm -f {tmp_site}; if [ $rc -ne 0 ]; then cat /tmp/wg-adapt-{ts}.err >&2; fi; rm -f /tmp/wg-adapt-{ts}.err; exit $rc\n')
    adapted = json.loads(adapt_out)
    adapted_routes = []
    for srv in adapted.get('apps', {}).get('http', {}).get('servers', {}).values():
        adapted_routes.extend(srv.get('routes') or [])

    if info['admin_ok']:
        live_json = r.root_exec(f"curl -fsS -m 10 {info['admin_base']}/config/\n")[0]
        current_cfg = json.loads(live_json) if live_json.strip() and live_json.strip() != 'null' else {}
        merged = merge_caddy_json_config(current_cfg, adapted_routes, domain)
        merged_text = json.dumps(merged, ensure_ascii=False)
        r.put_text_as_root(merged_text, conf + f'.wg-pending-{ts}', mode='0644')
        script = f'''set -euo pipefail
CONF={shlex.quote(conf)}
BAK="${{CONF}}.bak-wangong-{ts}"
PEND="${{CONF}}.wg-pending-{ts}"
[ -f "$CONF" ] && cp -a "$CONF" "$BAK" || true
chmod --reference="$PEND" "$PEND" || true
mv -f "$PEND" "$CONF"
code=$(curl -sS -m 60 -o /tmp/wg-load-{ts}.out -w '%{{http_code}}' -X POST -H 'Content-Type: application/json' --data-binary @"$CONF" {info['admin_base']}/load) || code="000"
if [ "$code" != "200" ]; then
  echo "Caddy /load rejected candidate (http $code)" >&2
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

    current_cfg = json.loads(r.sftp_read_text(conf))
    merged_text = json.dumps(merge_caddy_json_config(current_cfg, adapted_routes, domain), ensure_ascii=False)
    cand = f'/tmp/wg-cfg-cand-{ts}.json'
    r.sftp_write_text(cand, merged_text)
    script = f'''set -euo pipefail
CONF={shlex.quote(conf)}
BAK="${{CONF}}.bak-wangong-{ts}"
CAND={cand}
cp -a "$CONF" "$BAK"
install -m 644 "$CAND" "$CONF"
chown --reference="$BAK" "$CONF" || true
rm -f "$CAND"
if ! {b} validate --config "$CONF"; then
  cp -a "$BAK" "$CONF"
  exit 1
fi
if systemctl cat {unit} | grep -q 'ExecReload='; then
  systemctl reload {unit}
else
  {b} reload --config "$CONF" || {{ cp -a "$BAK" "$CONF"; exit 1; }}
fi
echo "CADDY_JSON_RELOAD_OK"
'''
    out, _, _ = r.root_exec(script, timeout=120)
    print('  JSON reload 模式:', [l for l in out.splitlines() if 'OK' in l][-1])


def prestage(r: Remote, env, domain, do_build=True):
    st = stage_backend(r, do_build=do_build)
    block, _, _ = caddy_block_for(env, domain)
    info = detect_caddy(r)
    print('[prestage] 离线预校验完整候选配置（不安装到正式配置路径、不触碰运行中 Caddy）...')
    if not info['is_json']:
        cand_path = build_and_validate_caddyfile_candidate(r, info, block, domain, st['ts'])
        r.root_exec(f'rm -f {shlex.quote(cand_path)}\n', check=False)
        print('[prestage] 真二进制离线 validate 通过，临时候选文件已清理（正式 Caddy 配置未动）。')
    else:
        print('[prestage] 当前 Caddy 为 JSON 配置，留待 DNS 就绪后走 /load 原子校验。')
    print('[prestage] 完成！后端已在 127.0.0.1:8787 就绪并自启，待 DNS A 记录生效后只需运行 --deploy 完成域名挂载。')


def verify_public(r: Remote, domain, ssh_host, expected_cache, env, timeout_s=90):
    print(f'[verify] 服务器本机验证新站 HTTPS（等待 Let\'s Encrypt 证书签发，最多 {timeout_s}s）...')
    local_verify = f'''set -e
READY=0
for i in $(seq 1 {max(1, timeout_s // 3)}); do
  code=$(curl -s -m 5 -o /dev/null -w '%{{http_code}}' --resolve {domain}:443:127.0.0.1 https://{domain}/ || true)
  if [ "$code" = "200" ] || [ "$code" = "401" ]; then echo "LOCAL_CADDY_HTTPS_READY http=$code"; READY=1; break; fi
  sleep 3
done
echo "LOCAL_HTTPS_READY_FLAG=$READY"
echo "ROOT_REGRESSION_HTTP=$(curl -s -m 10 -o /dev/null -w '%{{http_code}}' --resolve jingzheji.cn:443:127.0.0.1 https://jingzheji.cn/)"
'''
    out, _, _ = r.root_exec(local_verify, timeout=timeout_s + 30)
    print('[verify]', out.strip())
    if 'ROOT_REGRESSION_HTTP=200' not in out:
        raise RuntimeError('现有根站 https://jingzheji.cn/ 回归检查未返回 200，请立即检查！')

    basic_pw = env.get('WANGONG_SITE_PASSWORD') or ''
    basic_user = env.get('WANGONG_SITE_AUTH_USER') or 'lyl'
    basic = (basic_user, basic_pw) if basic_pw else None

    last = None
    ready = False
    for _ in range(max(1, timeout_s // 3)):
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
        raise RuntimeError(f'公网 HTTPS 严格校验在 {timeout_s} 秒内未就绪，最后观察: {last}')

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

    env_b = dict(os.environ)
    env_b.update({'LIVE_URL': f'https://{domain}', 'LIVE_IP': ssh_host, 'LIVE_SW_HASH': expected_cache})
    if basic_pw:
        env_b['LIVE_AUTH_USER'] = basic_user
        env_b['LIVE_AUTH_PASSWORD'] = basic_pw
    subprocess.run(['node', str(ROOT / 'tests' / 'e2e' / 'live_domain_verify.mjs')], cwd=str(ROOT), env=env_b, check=True)


def deploy(r: Remote, env, domain, ssh_host, do_build=True, verify=True):
    records = dns_a_records(domain)
    print(f'[dns] {domain} A 记录 = {records}')
    if ssh_host not in records:
        raise RuntimeError(f'{domain} 尚未解析到服务器 {ssh_host}（当前 A={records}）。请先在 DNSPod 添加主机记录 {domain.split(".")[0]} 类型 A 值 {ssh_host}，生效后重跑 --deploy。')

    st = stage_backend(r, do_build=do_build)
    block, _, _ = caddy_block_for(env, domain)
    info = detect_caddy(r)
    apply_caddy(r, domain, block, info, st['ts'])
    if verify:
        verify_public(r, domain, ssh_host, st['expected_cache'], env)
    print(f'[done] 部署完成：https://{domain}')


def main():
    ap = argparse.ArgumentParser(description='wangong-sprint 自有服务器部署器（凭证只读本地 .env）')
    ap.add_argument('--check', action='store_true', help='只读盘点服务器现状')
    ap.add_argument('--prestage', action='store_true', help='预部署回环同步后端并离线预校验 Caddy（DNS 未就绪也可执行，不改现有站点）')
    ap.add_argument('--deploy', action='store_true', help='完整部署并做严格 HTTPS 与真浏览器线上验收（要求 DNS 已解析）')
    ap.add_argument('--skip-build', action='store_true', help='复用当前 dist 不重新构建')
    ap.add_argument('--no-verify', action='store_true', help='部署后跳过本地严格验收（不建议）')
    args = ap.parse_args()
    if not (args.check or args.prestage or args.deploy):
        ap.error('请指定 --check、--prestage 或 --deploy')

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
        if args.prestage:
            prestage(r, env, domain, do_build=not args.skip_build)
        if args.deploy:
            deploy(r, env, domain, ssh_host, do_build=not args.skip_build, verify=not args.no_verify)
    finally:
        r.ssh.close()


if __name__ == '__main__':
    main()
