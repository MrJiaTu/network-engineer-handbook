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
