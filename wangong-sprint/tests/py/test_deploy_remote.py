# -*- coding: utf-8 -*-
import importlib.util
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
MOD_PATH = ROOT / 'deploy' / 'deploy_remote.py'


def load_mod():
    spec = importlib.util.spec_from_file_location('deploy_remote', MOD_PATH)
    m = importlib.util.module_from_spec(spec)
    sys.modules['deploy_remote'] = m
    spec.loader.exec_module(m)
    return m


dr = load_mod()
TMPL = (ROOT / 'deploy' / 'caddy-block.caddy').read_text(encoding='utf-8')


def test_load_env_parses_quotes_and_comments(tmp_path):
    f = tmp_path / '.env'
    f.write_text('# comment\nWANGONG_DOMAIN="wg.jingzheji.cn"\nWANGONG_SSH_PASSWORD=\'abc xyz#1\'\nEMPTY=\n', encoding='utf-8')
    env = dr.load_env(f)
    assert env['WANGONG_DOMAIN'] == 'wg.jingzheji.cn'
    assert env['WANGONG_SSH_PASSWORD'] == 'abc xyz#1'
    assert env['EMPTY'] == ''


def test_build_caddy_block_public_and_bcrypt_only():
    pub = dr.build_caddy_block(TMPL, 'wg.jingzheji.cn', '/opt/wangong-sprint', 'lyl', '')
    assert 'basic_auth' not in pub
    assert 'wg.jingzheji.cn {' in pub
    assert 'reverse_proxy 127.0.0.1:8787' in pub
    assert '/opt/wangong-sprint/current/dist' in pub

    h = dr.local_hash_password('secret-plain-never-shown')
    blk = dr.build_caddy_block(TMPL, 'wg.jingzheji.cn', '/opt/wangong-sprint', 'lyl', h)
    assert 'basic_auth {' in blk and 'lyl $2' in blk
    assert 'secret-plain-never-shown' not in blk

    with pytest.raises(ValueError):
        dr.build_caddy_block(TMPL, 'wg.jingzheji.cn', '/opt/wangong-sprint', 'lyl', 'plaintext-pw')


def test_upsert_marked_block_idempotent_and_preserves_other_sites():
    orig = (
        '{\n\temail admin@jingzheji.cn\n}\n\n'
        'jingzheji.cn {\n\troot * /srv/zhou\n\tfile_server\n}\n\n'
        'lab.jingzheji.cn {\n\troot * /srv/lab\n\tfile_server\n}\n'
    )
    b1 = dr.build_caddy_block(TMPL, 'wg.jingzheji.cn', '/opt/wangong-sprint')
    once = dr.upsert_marked_block(orig, b1, 'wg.jingzheji.cn')
    twice = dr.upsert_marked_block(once, b1, 'wg.jingzheji.cn')
    assert once == twice
    assert once.count(dr.BEGIN_MARK) == 1
    assert 'jingzheji.cn {\n\troot * /srv/zhou' in once
    assert 'lab.jingzheji.cn {\n\troot * /srv/lab' in once
    assert once.index('email admin@jingzheji.cn') < once.index('wg.jingzheji.cn {')

    # 手工已存在的同域块（非本脚本标记）拒绝覆盖
    manual = orig + '\nwg.jingzheji.cn {\n\trespond "manual"\n}\n'
    with pytest.raises(RuntimeError):
        dr.upsert_marked_block(manual, b1, 'wg.jingzheji.cn')


def test_upsert_marked_block_domain_variant_conflict_detected():
    b1 = dr.build_caddy_block(TMPL, 'wg.jingzheji.cn', '/opt/wangong-sprint')
    manual = 'wg.jingzheji.cn, www.wg.jingzheji.cn {\n\tfile_server\n}\n'
    with pytest.raises(RuntimeError):
        dr.upsert_marked_block(manual, b1, 'wg.jingzheji.cn')


def _sample_adapted_routes():
    return [
        {
            'match': [{'host': ['wg.jingzheji.cn']}],
            'handle': [{'handler': 'subroute', 'routes': [{'handle': [{'handler': 'file_server'}]}]}],
        }
    ]


def test_merge_caddy_json_config_prepends_host_scoped_routes_idempotently():
    orig = {
        'apps': {
            'http': {
                'servers': {
                    'srv0': {
                        'listen': [':443'],
                        'routes': [
                            {'@id': 'wangong-sprint-route-9', 'match': [{'host': ['wg.jingzheji.cn']}], 'handle': [{'handler': 'static_response', 'body': 'old'}]},
                            {'match': [{'host': ['jingzheji.cn']}], 'handle': [{'handler': 'file_server', 'root': '/srv/zhou'}]},
                            {'handle': [{'handler': 'static_response', 'body': 'catchall'}]},
                        ],
                    },
                    'srv1': {'listen': [':80'], 'routes': [{'handle': [{'handler': 'static_response'}]}]},
                }
            }
        }
    }
    routes = _sample_adapted_routes()
    merged1 = dr.merge_caddy_json_config(orig, routes, 'wg.jingzheji.cn')
    merged2 = dr.merge_caddy_json_config(merged1, routes, 'wg.jingzheji.cn')
    assert merged1 == merged2
    assert orig['apps']['http']['servers']['srv0']['routes'][0]['handle'][0]['body'] == 'old'  # 原 dict 不被修改

    r0 = merged1['apps']['http']['servers']['srv0']['routes']
    assert r0[0].get('@id') == 'wangong-sprint-route-0'
    assert r0[0]['match'] == [{'host': ['wg.jingzheji.cn']}]
    # 其余原有路由（包括旧的手动标记 @id 非本命名格式的保留，属于本命名格式的已清掉）仍在且顺序不变
    assert r0[1]['match'] == [{'host': ['jingzheji.cn']}]
    assert r0[2]['handle'][0]['body'] == 'catchall'
    assert merged1['apps']['http']['servers']['srv1'] == orig['apps']['http']['servers']['srv1']


def test_merge_caddy_json_config_creates_server_when_no_443_exists():
    merged = dr.merge_caddy_json_config({'apps': {'http': {'servers': {}}}}, _sample_adapted_routes(), 'wg.jingzheji.cn')
    servers = merged['apps']['http']['servers']
    found = [s for s in servers.values() if ':443' in s.get('listen', [])]
    assert len(found) == 1
    assert found[0]['routes'][0]['match'] == [{'host': ['wg.jingzheji.cn']}]

    with pytest.raises(ValueError):
        dr.merge_caddy_json_config({}, [], 'wg.jingzheji.cn')


def test_caddy_validate_native_json_never_uses_adapter_json_flag():
    # 实测 Caddy v2.11：原生 JSON 没有名为 json 的 adapter，--adapter json 报 unrecognized config adapter: json
    src = MOD_PATH.read_text(encoding='utf-8')
    assert '--adapter json' not in src


def test_parse_caddy_runtime_custom_binary_unit_and_conf():
    ss_text = (
        'State Recv-Q Send-Q Local Address:Port Peer Address:Port Process\n'
        'LISTEN 0 4096 *:80 *:* users:(("jingzhe-caddy",pid=3981110,fd=13))\n'
        'LISTEN 0 4096 *:443 *:* users:(("jingzhe-caddy",pid=3981110,fd=11))\n'
    )
    procs = {
        '3981110': {
            'cmdline': '/usr/local/bin/jingzhe-caddy run --adapter caddyfile --config /etc/jingzhe.Caddyfile ',
            'cgroup': '0::/system.slice/jingzhe-web.service\n',
        }
    }
    info = dr.parse_caddy_runtime(ss_text, procs, default_admin='127.0.0.1:2019')
    assert info['pid'] == 3981110
    assert info['unit'] == 'jingzhe-web.service'
    assert info['bin'] == '/usr/local/bin/jingzhe-caddy'
    assert info['conf'] == '/etc/jingzhe.Caddyfile'
    assert info['adapter'] == 'caddyfile'
    assert info['is_json'] is False
    assert info['admin_base'] == 'http://127.0.0.1:2019'


def test_parse_caddy_runtime_fallback_when_no_ss_match():
    info = dr.parse_caddy_runtime('', {}, default_admin='127.0.0.1:2019')
    assert info['unit'] == 'caddy.service'
    assert info['conf'] == '/etc/caddy/Caddyfile'
    assert info['bin'] == 'caddy'


def test_parse_caddy_runtime_json_and_custom_admin():
    ss_text = 'LISTEN 0 4096 *:443 *:* users:(("caddy",pid=2222,fd=5))\n'
    procs = {'2222': {'cmdline': '/usr/bin/caddy run --config /etc/caddy/caddy.json --admin 127.0.0.1:2020', 'cgroup': '0::/system.slice/caddy.service'}}
    info = dr.parse_caddy_runtime(ss_text, procs, default_admin='127.0.0.1:2019')
    assert info['is_json'] is True
    assert info['adapter'] == 'json'
    assert info['admin_base'] == 'http://127.0.0.1:2020'


def test_remote_class_has_all_required_sftp_methods():
    for m in ('exec', 'root_exec', 'sftp_put_file', 'put_text_as_root', 'put_atomic_as_root', 'sftp_write_text', 'sftp_read_text'):
        assert hasattr(dr.Remote, m), f'Remote missing method {m}'
    assert dr.posix_dirname('/etc/jingzhe.Caddyfile') == '/etc'
