import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_wave():
    spec = importlib.util.spec_from_file_location('run_qwen_wave', ROOT / 'scripts/run_qwen_wave.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_should_skip_episode_requires_verified_mp3_and_asr(tmp_path):
    w = load_wave()
    pub = tmp_path / 'audio'
    pub.mkdir()
    mp3 = pub / 'n02.mp3'
    mp3.write_bytes(b'x' * 200_000)
    extra = [{'id': 'n02', 'file': 'audio/n02.mp3'}]
    asr_map = {'n02': {'verified': True, 'speaker': 'Uncle_Fu'}}
    assert w.should_skip_episode('n02', extra, asr_map, pub) is True

    asr_bad = {'n02': {'verified': False, 'speaker': 'Uncle_Fu'}}
    assert w.should_skip_episode('n02', extra, asr_bad, pub) is False
    asr_other_voice = {'n02': {'verified': True, 'speaker': '云希'}}
    assert w.should_skip_episode('n02', extra, asr_other_voice, pub) is False
    assert w.should_skip_episode('n03', extra, asr_map, pub) is False

    mp3.unlink()
    assert w.should_skip_episode('n02', extra, asr_map, pub) is False


def test_manifest_new_series_order_archive_and_idempotency(tmp_path):
    m = importlib.util.spec_from_file_location('build_audio_manifest', ROOT / 'scripts/build_audio_manifest.py')
    am = importlib.util.module_from_spec(m)
    m.loader.exec_module(am)

    data = tmp_path / 'data'
    pub = tmp_path / 'public' / 'audio'
    data.mkdir(parents=True)
    pub.mkdir(parents=True)
    for aid in ('a01', 'a11', 'b01', 'n01', 'n02'):
        (pub / f'{aid}.mp3').write_bytes(b'x' * 2048)

    cur = {'meta': {}, 'items': [
        {'id': 'a01', 'title': '旧一', 'file': 'audio/a01.mp3', 'duration': 160},
        {'id': 'a11', 'title': '旧末课', 'file': 'audio/a11.mp3', 'duration': 150},
        {'id': 'b01', 'title': '样集', 'file': 'audio/b01.mp3', 'duration': 428},
        {'id': 'n01', 'title': '新正课一（上次构建已写入）', 'file': 'audio/n01.mp3', 'duration': 438},
    ]}
    (data / 'audio.json').write_text(json.dumps(cur, ensure_ascii=False), encoding='utf-8')
    extra = {'items': [
        {'id': 'b01', 'title': '样集', 'file': 'audio/b01.mp3', 'duration': 428},
        {'id': 'n01', 'title': '新正课一', 'file': 'audio/n01.mp3', 'duration': 438},
        {'id': 'n02', 'title': '新正课二', 'file': 'audio/n02.mp3', 'duration': 425},
    ]}
    (data / 'audio_extra.json').write_text(json.dumps(extra, ensure_ascii=False), encoding='utf-8')
    asr = {
        'n01': {'charDiffPct': 0.13, 'verified': True, 'speaker': 'Uncle_Fu', 'pinyinSimPct': 98.2, 'asrText': '不应公开'},
        'b01': {'charDiffPct': 1.97, 'verified': True},
        'a01': {'charDiffPct': 6.37, 'verified': False},
    }
    (data / 'audio_asr.json').write_text(json.dumps(asr, ensure_ascii=False), encoding='utf-8')

    out1 = am.build_audio_manifest(tmp_path, write=True)
    out2 = am.build_audio_manifest(tmp_path, write=True)
    assert out1 == out2, '重复构建必须幂等'
    ids = [it['id'] for it in out1['items']]
    assert ids == ['n01', 'n02', 'b01', 'a01'], ids
    assert len(ids) == len(set(ids))
    by = {it['id']: it for it in out1['items']}
    assert by['n01']['formatTag'] == 'new' and by['n02']['formatTag'] == 'new'
    assert by['b01']['formatTag'] == 'new'
    assert by['a01']['formatTag'] == 'legacy'
    assert by['n01']['asr']['pinyinSimPct'] == 98.2 and 'asrText' not in by['n01']['asr']
    arch = [x['id'] for x in out1.get('archivedItems', [])]
    assert arch == ['a11'] and out1['archivedItems'][0].get('archivedReason')
    assert 'Uncle_Fu' in out1['meta']['voice']


def test_audio_release_gate_checks_full_23_and_92_mapping(tmp_path):
    spec = importlib.util.spec_from_file_location('verify_audio_release', ROOT / 'scripts/verify_audio_release.py')
    vr = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(vr)

    know = json.loads((ROOT / 'data/knowledge.json').read_text(encoding='utf-8'))
    plan = json.loads((ROOT / 'scripts/audio_plan_23.json').read_text(encoding='utf-8'))

    def make_good(root):
        (root / 'data').mkdir(parents=True, exist_ok=True)
        (root / 'public/audio').mkdir(parents=True, exist_ok=True)
        items = []
        asr = {}
        for i in range(1, 24):
            eid = f'n{i:02d}'
            dur = 425.0 + i
            it = {
                'id': eid, 'title': f'正课{i}', 'file': f'audio/{eid}.mp3', 'duration': dur,
                'formatTag': 'new', 'asr': {'charDiffPct': 0.2, 'verified': True},
            }
            items.append(it)
            asr[eid] = {
                'verified': True, 'speaker': 'Uncle_Fu', 'charDiffPct': 0.2,
                'syllableRateEst': 214.0, 'duration': dur,
            }
            (root / f'public/audio/{eid}.mp3').write_bytes(b'x' * 120_000)
        b01 = {'id': 'b01', 'title': '样集', 'file': 'audio/b01.mp3', 'duration': 427.8, 'formatTag': 'new', 'asr': {'charDiffPct': 1.97, 'verified': True}}
        items.append(b01)
        (root / 'public/audio/b01.mp3').write_bytes(b'x' * 120_000)
        for i in range(1, 11):
            aid = f'a{i:02d}'
            items.append({'id': aid, 'title': '旧', 'file': f'audio/{aid}.mp3', 'duration': 160, 'formatTag': 'legacy', 'asr': {'charDiffPct': 6.37, 'verified': False}})
        (root / 'data/audio.json').write_text(json.dumps({
            'items': items, 'archivedItems': [{'id': 'a11', 'archivedReason': '口播含过期考期'}],
        }, ensure_ascii=False), encoding='utf-8')
        (root / 'data/audio_asr.json').write_text(json.dumps(asr, ensure_ascii=False), encoding='utf-8')
        new_know = json.loads(json.dumps(know, ensure_ascii=False))
        (root / 'data/knowledge.json').write_text(json.dumps(new_know, ensure_ascii=False), encoding='utf-8')
        (root / 'data/diagnostic.json').write_text(json.dumps({
            'prescriptions': {'DEFAULT': {'audio': ['n01']}, 'SEC': {'audio': ['n05', 'n06']}},
        }, ensure_ascii=False), encoding='utf-8')
        return new_know

    good = make_good(tmp_path)
    assert vr.check_audio_release(tmp_path) == []

    # 少一集正课 → 报错
    bad_dir = tmp_path / 'bad'
    bad_dir.mkdir()
    nk = make_good(bad_dir)
    dj_p = bad_dir / 'data/audio.json'
    dj = json.loads(dj_p.read_text(encoding='utf-8'))
    dj['items'] = [x for x in dj['items'] if x['id'] != 'n23']
    dj_p.write_text(json.dumps(dj, ensure_ascii=False), encoding='utf-8')
    errs = vr.check_audio_release(bad_dir)
    assert any('n23' in e for e in errs), errs

    # 某集语速或时长或 verified 不达标 → 报错
    bad_dir2 = tmp_path / 'bad2'
    bad_dir2.mkdir()
    make_good(bad_dir2)
    ap = bad_dir2 / 'data/audio_asr.json'
    amap = json.loads(ap.read_text(encoding='utf-8'))
    amap['n05']['syllableRateEst'] = 185.0
    amap['n07']['verified'] = False
    ap.write_text(json.dumps(amap, ensure_ascii=False), encoding='utf-8')
    errs2 = vr.check_audio_release(bad_dir2)
    assert any('n05' in e for e in errs2) and any('n07' in e for e in errs2), errs2

    # 知识点 p.audio 未指向对应 nXX → 报错
    bad_dir3 = tmp_path / 'bad3'
    bad_dir3.mkdir()
    nk3 = make_good(bad_dir3)
    nk3['points'][0]['audio'] = 'a01'
    (bad_dir3 / 'data/knowledge.json').write_text(json.dumps(nk3, ensure_ascii=False), encoding='utf-8')
    errs3 = vr.check_audio_release(bad_dir3)
    assert any('knowledge' in e or nk3['points'][0]['id'] in e for e in errs3), errs3

    # a11 混进播放列表 → 报错
    bad_dir4 = tmp_path / 'bad4'
    bad_dir4.mkdir()
    make_good(bad_dir4)
    dj4p = bad_dir4 / 'data/audio.json'
    dj4 = json.loads(dj4p.read_text(encoding='utf-8'))
    dj4['items'].append({'id': 'a11', 'file': 'audio/a11.mp3', 'formatTag': 'legacy'})
    dj4p.write_text(json.dumps(dj4, ensure_ascii=False), encoding='utf-8')
    assert vr.check_audio_release(bad_dir4), 'a11 不应通过门禁'

    # 诊断处方引用已下架音频 ID（产生死按钮）→ 报错
    bad_dir5 = tmp_path / 'bad5'
    bad_dir5.mkdir()
    make_good(bad_dir5)
    (bad_dir5 / 'data/diagnostic.json').write_text(json.dumps({
        'prescriptions': {'DEFAULT': {'audio': ['a11']}},
    }, ensure_ascii=False), encoding='utf-8')
    errs5 = vr.check_audio_release(bad_dir5)
    assert any('diagnostic' in e or 'a11' in e for e in errs5), errs5


def test_quarantine_defect_segments_moves_only_bad_attempts(tmp_path):
    w = load_wave()
    seg = tmp_path / 'seg_wavs'
    seg.mkdir()
    for name in ('seg_001_a0.wav', 'seg_001_a2.wav', 'seg_002_a0.wav', 'seg_010_a0.wav'):
        (seg / name).write_bytes(b'RIFF')
    (seg / 'keep.txt').write_text('not wav', encoding='utf-8')

    moved = w.quarantine_defect_segments(tmp_path, [1])
    assert moved == 2
    assert sorted(p.name for p in seg.iterdir()) == ['keep.txt', 'seg_002_a0.wav', 'seg_010_a0.wav']
    quar = tmp_path / 'quarantined_wavs'
    assert sorted(p.name for p in quar.iterdir()) == ['seg_001_a0.wav', 'seg_001_a2.wav']
    assert w.quarantine_defect_segments(tmp_path, [1]) == 0
    (seg / 'seg_001_a0.wav').write_bytes(b'RIFF2')
    assert w.quarantine_defect_segments(tmp_path, [1]) == 1
    assert len(list(quar.iterdir())) == 3
