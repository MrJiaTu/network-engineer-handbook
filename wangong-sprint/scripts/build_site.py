# -*- coding: utf-8 -*-
"""将 src/ + public/ + data/ 发布白名单构建到 dist/，并按内容哈希自动版本化 SW 缓存。"""
import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

DATA_ALLOWLIST = (
    'knowledge.json',
    'questions.json',
    'diagnostic.json',
    'cases.json',
    'plan.json',
    'audio.json',
)


def build_site(src_dir=None, public_dir=None, data_dir=None, dist_dir=None):
    src_dir = Path(src_dir or ROOT / 'src')
    public_dir = Path(public_dir or ROOT / 'public')
    data_dir = Path(data_dir or ROOT / 'data')
    dist_dir = Path(dist_dir or ROOT / 'dist')

    # 先校验输入存在，再清理 dist，避免失败时留下空产物目录
    for must in (src_dir / 'index.html', src_dir / 'sw.js'):
        if not must.is_file():
            raise FileNotFoundError(f'缺少必要源文件: {must}')
    sw_template = (src_dir / 'sw.js').read_text(encoding='utf-8')
    if '__CACHE_NAME__' not in sw_template or '__PRECACHE_JSON__' not in sw_template:
        raise ValueError('src/sw.js 缺少 __CACHE_NAME__ 或 __PRECACHE_JSON__ 占位符')

    if dist_dir.exists():
        shutil.rmtree(dist_dir)
    dist_dir.mkdir(parents=True)

    for p in sorted(src_dir.rglob('*')):
        if p.is_dir():
            continue
        rel = p.relative_to(src_dir)
        if rel.as_posix() == 'sw.js' or '__pycache__' in rel.parts or p.name.startswith('.'):
            continue
        dst = dist_dir / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dst)

    if public_dir.is_dir():
        for p in sorted(public_dir.rglob('*')):
            if p.is_dir() or '__pycache__' in p.parts or p.name.startswith('.'):
                continue
            rel = p.relative_to(public_dir)
            dst = dist_dir / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, dst)

    for name in DATA_ALLOWLIST:
        src_f = data_dir / name
        if src_f.is_file():
            dst = dist_dir / 'data' / name
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_f, dst)

    # 预缓存：源码、样式、HTML、小图标与题库 JSON；不含 sw.js 自身与大体积音频
    files_for_hash = []
    precache = ['./']
    for p in sorted(dist_dir.rglob('*'), key=lambda x: x.relative_to(dist_dir).as_posix()):
        if p.is_dir():
            continue
        rel = p.relative_to(dist_dir).as_posix()
        if rel == 'sw.js':
            continue
        parts = rel.split('/')
        if parts[0] == 'audio' or (parts[0] == 'icons' and p.stat().st_size > 200_000):
            continue
        precache.append('./' + rel)
        files_for_hash.append((rel, p.read_bytes()))

    h = hashlib.sha256()
    for rel, b in files_for_hash:
        h.update(rel.encode('utf-8'))
        h.update(b'\x00')
        h.update(b)
        h.update(b'\x00')
    cache_name = 'wg-sprint-' + h.hexdigest()[:12]

    rendered = sw_template.replace('__CACHE_NAME__', cache_name).replace('__PRECACHE_JSON__', json.dumps(precache, ensure_ascii=False))
    (dist_dir / 'sw.js').write_text(rendered, encoding='utf-8', newline='\n')

    return {
        'cacheName': cache_name,
        'precacheCount': len(precache),
        'totalFiles': sum(1 for p in dist_dir.rglob('*') if p.is_file()),
        'distDir': str(dist_dir),
    }


if __name__ == '__main__':
    info = build_site()
    print(f"site built: {info['cacheName']} precache={info['precacheCount']} files={info['totalFiles']}")
