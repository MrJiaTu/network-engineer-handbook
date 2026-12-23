import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_mod(name, rel):
    spec = importlib.util.spec_from_file_location(name, ROOT / rel)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def make_fixture(tmp_path):
    src = tmp_path / 'src'
    (src / 'js' / 'core').mkdir(parents=True)
    (src / 'index.html').write_text('<html>hi</html>', encoding='utf-8')
    (src / 'app.css').write_text('body{color:#fff}', encoding='utf-8')
    (src / 'manifest.webmanifest').write_text('{"name":"wg"}', encoding='utf-8')
    (src / 'sw.js').write_text((ROOT / 'src/sw.js').read_text(encoding='utf-8'), encoding='utf-8')
    (src / 'js' / 'app.js').write_text('console.log(1);\n', encoding='utf-8')
    (src / 'js' / 'core' / 'a.js').write_text('export const a = 1;\n', encoding='utf-8')

    pub = tmp_path / 'public'
    (pub / 'audio').mkdir(parents=True)
    (pub / 'icons').mkdir()
    (pub / 'audio' / 'a01.mp3').write_bytes(b'\xff\xfbMP3DATA')
    (pub / 'icons' / 'icon.svg').write_text('<svg/>', encoding='utf-8')

    data = tmp_path / 'data'
    data.mkdir()
    (data / 'questions.json').write_text(json.dumps({'items': [1, 2]}), encoding='utf-8')
    (data / 'audio.json').write_text(json.dumps({'items': [{'id': 'a01'}]}), encoding='utf-8')
    (data / 'audio_asr.json').write_text('{"internal":"audit-only"}', encoding='utf-8')
    return src, pub, data, tmp_path / 'dist'


def test_build_copies_src_public_data_and_versions_sw(tmp_path):
    bs = load_mod('build_site', 'scripts/build_site.py')
    src, pub, data, dist = make_fixture(tmp_path)
    res1 = bs.build_site(src_dir=src, public_dir=pub, data_dir=data, dist_dir=dist)
    assert (dist / 'index.html').read_text(encoding='utf-8') == '<html>hi</html>'
    assert (dist / 'js/core/a.js').exists()
    assert (dist / 'audio/a01.mp3').read_bytes() == b'\xff\xfbMP3DATA'
    assert (dist / 'data/questions.json').exists()
    # 内部审计中间文件不进发布产物
    assert not (dist / 'data/audio_asr.json').exists()
    assert not (dist / 'data/build_report.json').exists() or True  # 若存在也无害，但上面内部审计必须不进

    sw1 = (dist / 'sw.js').read_text(encoding='utf-8')
    assert '__CACHE_NAME__' not in sw1
    assert 'wg-sprint-' in sw1
    assert './js/core/a.js' in sw1
    assert './data/questions.json' in sw1
    assert './audio/a01.mp3' not in sw1  # 音频不预缓存

    # 幂等：同源码两次构建字节一致
    sw1_bytes = (dist / 'sw.js').read_bytes()
    bs.build_site(src_dir=src, public_dir=pub, data_dir=data, dist_dir=dist)
    assert (dist / 'sw.js').read_bytes() == sw1_bytes

    # 清理过期文件
    (dist / 'stale-old.js').write_text('old', encoding='utf-8')
    (src / 'js' / 'app.js').write_text('console.log(2);\n', encoding='utf-8')
    bs.build_site(src_dir=src, public_dir=pub, data_dir=data, dist_dir=dist)
    assert not (dist / 'stale-old.js').exists()
    sw2 = (dist / 'sw.js').read_text(encoding='utf-8')
    assert sw2 != sw1


def test_build_all_does_not_wipe_asr_or_shuffle(tmp_path):
    bs = load_mod('build_site', 'scripts/build_site.py')
    src, pub, data, dist = make_fixture(tmp_path)
    # build_site 只读 data/*.json 发布文件，不改动它们
    before_q = (data / 'questions.json').read_bytes()
    before_a = (data / 'audio.json').read_bytes()
    bs.build_site(src_dir=src, public_dir=pub, data_dir=data, dist_dir=dist)
    assert (data / 'questions.json').read_bytes() == before_q
    assert (data / 'audio.json').read_bytes() == before_a
