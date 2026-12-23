import importlib.util
from pathlib import Path
import pytest

ROOT = Path(__file__).resolve().parents[2]


def load_paths():
    spec = importlib.util.spec_from_file_location('upstream_paths', ROOT / 'scripts' / 'upstream_paths.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_find_bank_dir_supports_sibling_repo_and_nested_repo(tmp_path):
    up = load_paths()
    # 布局 1：独立目录与私有仓库 repo/ 并列（桌面现状）
    sibling_root = tmp_path / 'ws'
    sib_bank = tmp_path / 'repo' / 'web-app' / 'bank'
    sib_bank.mkdir(parents=True)
    (sib_bank / 'questions.json').write_text('[]')
    assert up.find_bank_dir(sibling_root) == sib_bank

    # 布局 2：项目作为私有仓库子目录 repo/wangong-sprint
    nested_repo = tmp_path / 'my-repo'
    nested_root = nested_repo / 'wangong-sprint'
    nested_bank = nested_repo / 'web-app' / 'bank'
    nested_bank.mkdir(parents=True)
    (nested_bank / 'questions.json').write_text('[]')
    assert up.find_bank_dir(nested_root) == nested_bank


def test_find_bank_dir_explicit_and_missing(tmp_path):
    up = load_paths()
    explicit = tmp_path / 'custom-bank'
    explicit.mkdir()
    (explicit / 'questions.json').write_text('[]')
    assert up.find_bank_dir(tmp_path / 'empty-proj', explicit=explicit) == explicit
    with pytest.raises(FileNotFoundError):
        up.find_bank_dir(tmp_path / 'nowhere')
