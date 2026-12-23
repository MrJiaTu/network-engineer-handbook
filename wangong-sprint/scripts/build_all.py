# -*- coding: utf-8 -*-
"""全链路可复现构建（不重跑 TTS）：考点 → 题库 → 诊断 → 案例 → 音频清单(保留 ASR/样集) → dist 站点。"""
import importlib.util
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _load(name, rel):
    spec = importlib.util.spec_from_file_location(name, ROOT / rel)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main():
    py = sys.executable
    steps = [
        ('build_knowledge.py', '考点与知识图谱'),
        ('build_questions.py', '正式题库与均衡选项'),
        ('build_diagnostic.py', '水平诊断抽样'),
        ('build_cases.py', '案例闭卷题库'),
    ]
    for script, label in steps:
        print(f'==> [{label}] {script}', flush=True)
        subprocess.run([py, str(ROOT / 'scripts' / script)], cwd=str(ROOT), check=True)

    print('==> [音频清单合并] 保留样集与 ASR 结果，不重新合成语音', flush=True)
    am = _load('build_audio_manifest', 'scripts/build_audio_manifest.py')
    am.build_audio_manifest(ROOT, write=True)

    print('==> [站点产物构建] src + public + data → dist，SW 内容哈希版本化', flush=True)
    bs = _load('build_site', 'scripts/build_site.py')
    info = bs.build_site(
        src_dir=ROOT / 'src', public_dir=ROOT / 'public',
        data_dir=ROOT / 'data', dist_dir=ROOT / 'dist',
    )
    print(f"BUILD OK: cache={info['cacheName']} precache={info['precacheCount']} files={info['totalFiles']}", flush=True)
    return info


if __name__ == '__main__':
    main()
