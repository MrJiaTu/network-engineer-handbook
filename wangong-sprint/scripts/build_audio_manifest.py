# -*- coding: utf-8 -*-
"""确定性合并音频清单：旧版基线 + 新口径样集(audio_extra.json) + ASR 审计结果(audio_asr.json)。"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

ASR_PUBLIC_KEYS = (
    'charDiffPct', 'scriptChars', 'asrChars', 'duration', 'syllableRateEst',
    'verified', 'model', 'fillersFound', 'optionMention', 'durationMin',
    'blockDiffPct', 'rateTag',
)


def _compact_asr(rec):
    return {k: rec[k] for k in ASR_PUBLIC_KEYS if k in rec}



def _read_json(p, default=None):
    p = Path(p)
    if not p.is_file():
        return default
    return json.loads(p.read_text(encoding='utf-8'))


def build_audio_manifest(root=ROOT, write=True):
    root = Path(root)
    data_dir = root / 'data'
    pub_audio = root / 'public' / 'audio'
    cur = _read_json(data_dir / 'audio.json', {}) or {}
    cur_items = {x['id']: x for x in cur.get('items', []) if isinstance(x, dict) and x.get('id')}

    # 若 data/audio.json 被外部清空，回退到 audio_scripts 里的文稿（时长以文件探测或 0 标注）
    if not any(i.startswith('a') for i in cur_items):
        import sys
        sys.path.insert(0, str(root / 'scripts'))
        from audio_scripts import AUDIO
        for ep in AUDIO:
            cur_items[ep['id']] = {
                'id': ep['id'], 'title': ep['title'], 'subtitle': ep.get('subtitle', ''),
                'points': ep.get('points', []), 'file': f"audio/{ep['id']}.mp3",
                'duration': 0, 'chars': len(ep.get('script', '')), 'script': ep.get('script', ''),
            }

    asr_map = _read_json(data_dir / 'audio_asr.json', {}) or {}
    extra_raw = _read_json(data_dir / 'audio_extra.json', {'items': []}) or {'items': []}
    extra_items = extra_raw['items'] if isinstance(extra_raw, dict) else extra_raw

    merged = []
    legacy_ids = sorted(k for k in cur_items if not k.startswith('b'))
    for lid in legacy_ids:
        it = dict(cur_items[lid])
        # 只用磁盘上确实存在的音频文件
        mp3_name = Path(it.get('file', f'audio/{lid}.mp3')).name
        if pub_audio.is_dir() and not (pub_audio / mp3_name).is_file():
            continue
        it['formatTag'] = 'legacy'
        if lid in asr_map:
            it['asr'] = _compact_asr(asr_map[lid])
        elif 'asr' not in it:
            it.pop('asr', None)
        merged.append(it)

    extra_ids = set()
    for it in sorted(extra_items, key=lambda x: x.get('id', '')):
        it = dict(it)
        eid = it.get('id')
        if not eid or eid in extra_ids:
            continue
        extra_ids.add(eid)
        mp3_name = Path(it.get('file', f'audio/{eid}.mp3')).name
        if pub_audio.is_dir() and not (pub_audio / mp3_name).is_file():
            continue
        it['formatTag'] = 'new'
        if eid in asr_map:
            it['asr'] = _compact_asr(asr_map[eid])
        merged.append(it)

    # 合并回写：同一批文件再跑幂等（extra 项不依赖当前 audio.json）
    out = {
        'meta': {
            'voice': '云希（男声）',
            'rate': '旧版 +6%（原稿）/ 新口径样集单独标定语速',
            'note': '原创备考讲解；新口径要求 7 分钟 4 考点块、触发词→答案、零选项零废话、语速 200–230 音节/分且 ASR 回读字数偏差 ≤3%。未达标的旧版如实标注。',
        },
        'items': merged,
    }
    if write:
        (data_dir / 'audio.json').write_text(
            json.dumps(out, ensure_ascii=False, indent=1) + '\n',
            encoding='utf-8', newline='\n',
        )
    return out


if __name__ == '__main__':
    res = build_audio_manifest()
    tags = {}
    for x in res['items']:
        tags[x['formatTag']] = tags.get(x['formatTag'], 0) + 1
    print('audio manifest:', len(res['items']), tags)
