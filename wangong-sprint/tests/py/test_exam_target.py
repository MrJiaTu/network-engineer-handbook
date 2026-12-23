# -*- coding: utf-8 -*-
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope='module')
def built_data():
    env = dict(os.environ, PYTHONIOENCODING='utf-8')
    subprocess.run(
        [sys.executable, str(ROOT / 'scripts' / 'build_all.py')],
        cwd=str(ROOT), check=True, capture_output=True, encoding='utf-8', errors='replace', env=env,
    )
    return ROOT / 'data'


def test_default_target_exam_meta_is_2027_h1_provisional(built_data):
    meta = json.loads((built_data / 'knowledge.json').read_text(encoding='utf-8'))['meta']
    assert meta['examDate'] == '2027-05-22T14:30:00+08:00'
    assert '2027' in meta['examName'] and '暂定' in meta['examName']


def test_data_and_dist_json_written_with_lf_across_platforms(built_data):
    files = sorted(built_data.glob('*.json'))
    assert len(files) >= 6
    for p in files:
        assert b'\r\n' not in p.read_bytes(), f'{p.name} 含 CRLF，Windows/Linux 构建产物会不一致'
    for p in sorted((built_data.parent / 'dist' / 'data').glob('*.json')):
        assert b'\r\n' not in p.read_bytes(), f'dist/{p.name} 含 CRLF'


def test_manifest_and_shell_reflect_2027_and_current_syllabus():
    manifest = json.loads((ROOT / 'src' / 'manifest.webmanifest').read_text(encoding='utf-8'))
    assert '2027' in manifest['name']
    assert '604' not in manifest.get('description', '')
    assert manifest['theme_color'].lower() == '#f4f6f9'
    html = (ROOT / 'src' / 'index.html').read_text(encoding='utf-8')
    assert '现行考纲' in html
    assert '基于 2024 审定大纲' not in html
    assert 'id="themeToggle"' in html
