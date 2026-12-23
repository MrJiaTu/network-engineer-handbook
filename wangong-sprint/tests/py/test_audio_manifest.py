import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_audio_manifest_keeps_compact_asr_summary_without_full_transcript(tmp_path):
    spec = importlib.util.spec_from_file_location('build_audio_manifest', ROOT / 'scripts/build_audio_manifest.py')
    am = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(am)
    out = am.build_audio_manifest(ROOT, write=False)
    # 用真实根目录验证紧凑字段（不写盘），若已有 ASR 结果则校验结构
    asr_items = [it for it in out['items'] if 'asr' in it]
    if asr_items:
        for it in asr_items:
            assert 'charDiffPct' in it['asr']
            assert 'verified' in it['asr']
            assert 'asrText' not in it['asr'], '发布 audio.json 不应塞入整段 ASR 原文'
