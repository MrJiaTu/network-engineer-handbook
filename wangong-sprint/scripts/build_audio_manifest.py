# -*- coding: utf-8 -*-
"""确定性合并音频清单：正式新正课(nXX) + 新口径样集(b01) + 旧版备查(a01–a10) + ASR 审计结果(audio_asr.json)。
a11 因口播写死已过期考期撤入 archivedItems 存档，不进默认播放列表。"""
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]

ASR_PUBLIC_KEYS = (
    'charDiffPct', 'scriptChars', 'asrChars', 'duration', 'syllableRateEst',
    'verified', 'model', 'fillersFound', 'optionMention', 'durationMin',
    'blockDiffPct', 'rateTag', 'pinyinSimPct', 'speaker',
)

ARCHIVED_LEGACY_IDS = ('a11',)
ARCHIVE_REASONS = {
    'a11': '口播稿写死 2026 年 10 月考期时间，已过期；为免误导撤下主列表存档（文件与验收记录保留）。',
}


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
    cur_items = {x['id']: x for x in cur.get('archivedItems', []) if isinstance(x, dict) and x.get('id')}
    cur_items.update({x['id']: x for x in cur.get('items', []) if isinstance(x, dict) and x.get('id')})

    # 若 data/audio.json 被外部清空，回退到 audio_scripts 里的旧版文稿
    if not any(re.fullmatch(r'a\d{2,}', k) for k in cur_items):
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
    extra_list = extra_raw['items'] if isinstance(extra_raw, dict) else extra_raw

    def _with_asr(it):
        it = dict(it)
        eid = it['id']
        if eid in asr_map:
            it['asr'] = _compact_asr(asr_map[eid])
        else:
            it.pop('asr', None)
        return it

    def _file_exists(it, default_name):
        mp3_name = Path(it.get('file', f'audio/{default_name}.mp3')).name
        return pub_audio.is_dir() and (pub_audio / mp3_name).is_file()

    # extra 去重并保持幂等：nXX 正式正课 → bXX 样集 → 其它 extra
    extra_by_id = {}
    for it in sorted(extra_list, key=lambda x: x.get('id', '')):
        eid = it.get('id')
        if eid and eid not in extra_by_id and _file_exists(it, eid):
            extra_by_id[eid] = it

    def _extra_sort_key(eid):
        if eid.startswith('n'):
            return (0, eid)
        if eid.startswith('b'):
            return (1, eid)
        return (2, eid)

    merged = []
    for eid in sorted(extra_by_id, key=_extra_sort_key):
        it = _with_asr(extra_by_id[eid])
        it['formatTag'] = 'new'
        merged.append(it)

    legacy_ids = sorted(k for k in cur_items if re.fullmatch(r'a\d{2,}', k) and k not in ARCHIVED_LEGACY_IDS)
    for lid in legacy_ids:
        it = cur_items[lid]
        if not _file_exists(it, lid):
            continue
        it = _with_asr(it)
        it['formatTag'] = 'legacy'
        merged.append(it)

    archived_items = []
    for aid in ARCHIVED_LEGACY_IDS:
        it = cur_items.get(aid)
        if not it:
            continue
        rec = _with_asr(it)
        rec['archivedReason'] = ARCHIVE_REASONS.get(aid, '历史旧版存档。')
        archived_items.append(rec)

    out = {
        'meta': {
            'voice': '新正课 n 系列：Uncle_Fu（Qwen3-TTS 本地离线合成）；样集 b01 与旧版备查：云希（云端 TTS）',
            'rate': '新正课语速标定 200–230 音节/分；旧版保持原速并如实标注',
            'note': '原创备考讲解；新正课每集 4 个考点块、触发词→答案、零选项零废话，口播字数偏差按中文数字展开后 ≤3% 且逐段核对英文缩写与数字；旧版与 b01 保留原口径供对照。',
        },
        'items': merged,
        'archivedItems': archived_items,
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
    print('audio manifest:', len(res['items']), tags, 'archived:', len(res['archivedItems']))
