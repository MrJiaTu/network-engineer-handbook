# -*- coding: utf-8 -*-
"""Qwen3-TTS（Uncle_Fu）新口径音频编排与验收：在 canonical .venv 运行。
流程：结构/日期硬校验 → 切句分段 → GPU 批量合成（子进程调 uv TTS 环境）→ 逐段 16kHz ASR 与时长校验
→ 仅对缺陷段定向补合成（最多 3 次尝试，择优保留）→ 拼接与语速/时长标定（必要时小范围 atempo 微调）
→ 最终 mp3 整片 ASR + 自然块切片 ASR + 拼音音节吻合度 → 默认只写指定输出目录，--publish 才写 public/ 与 data/。
"""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
import wave

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
_SCRIPTS = str(Path(__file__).resolve().parent)
if _SCRIPTS not in sys.path:
    sys.path.insert(0, _SCRIPTS)

from audio_metrics import syllable_count, audit_new_script_structure  # noqa: E402
from audio_sample_b01 import assemble_parts, assemble_script, media_duration  # noqa: E402,F401
from audio_text_norm import spoken_char_diff_pct, spoken_evaluate_asr, expand_arabic_to_cn  # noqa: E402

try:
    from audio_pinyin import pinyin_similarity  # noqa: E402
except Exception:  # pragma: no cover - pypinyin 可选，干净环境仍可构建
    pinyin_similarity = None

SPEAKER = 'Uncle_Fu'
DEFAULT_INSTRUCT = '语速适中，每分钟约二百三十字，吐字清晰、语气沉稳专业，像老师讲课，数字读准，英文缩写逐字母读准。'
SR_TTS = 24000
PAUSE_AFTER_INTRO = 0.45
PAUSE_BETWEEN_BLOCKS = 0.55
PAUSE_IN_BLOCK = 0.20

DATE_PATTERNS = (
    re.compile(r'\d{4}\s*年'),
    re.compile(r'二[零〇][一二三四五六七八九零〇]{2}\s*年'),
    re.compile(r'(?:[一二三四五六七八九十]{1,3}|\d{1,2})\s*月\s*(?:[一二三四五六七八九十]{1,3}|\d{1,2})\s*[日号]'),
)


def validate_spec(spec):
    errors = list(audit_new_script_structure(spec)['errors'])
    full_text = assemble_script(spec)
    for pat in DATE_PATTERNS:
        for m in pat.finditer(full_text):
            errors.append(f'讲稿含写死日期（音频禁写日历/考期日期）: {m.group(0)}')
    return errors


def _split_long_token(tok, max_chars):
    if len(tok) <= max_chars:
        return [tok]
    pieces = [p for p in re.findall(r'[^，；：]*[，；：]|[^，；：]+$', tok) if p]
    out = []
    cur = ''
    for p in pieces:
        if cur and len(cur) + len(p) > max_chars:
            out.append(cur)
            cur = p
        else:
            cur += p
    if cur:
        out.append(cur)
    final = []
    for s in out:
        while len(s) > max_chars:
            final.append(s[:max_chars])
            s = s[max_chars:]
        if s:
            final.append(s)
    return final


def split_text_segments(text, max_chars=62):
    text = text or ''
    if not text:
        return []
    toks = [t for t in re.findall(r'[^。！？]*[。！？]|[^。！？]+$', text) if t]
    atomic = []
    for t in toks:
        atomic.extend(_split_long_token(t, max_chars))
    segs = []
    cur = ''
    for a in atomic:
        if cur and len(cur) + len(a) > max_chars:
            segs.append(cur)
            cur = a
        else:
            cur += a
    if cur:
        segs.append(cur)
    if len(segs) >= 2 and len(segs[-1]) < 14 and len(segs[-2]) + len(segs[-1]) <= 66:
        segs[-2] += segs[-1]
        segs.pop()
    return segs


def build_segment_plan(spec):
    plan = []
    for p_idx, p_text in enumerate(assemble_parts(spec)):
        segs = split_text_segments(p_text)
        assert ''.join(segs) == p_text, f'分段未精确还原第 {p_idx} 部分原文'
        for s in segs:
            plan.append({'idx': len(plan), 'part': p_idx, 'text': s})
    return plan


def pause_between(prev_part, next_part):
    if prev_part == 0:
        return PAUSE_AFTER_INTRO
    if prev_part != next_part:
        return PAUSE_BETWEEN_BLOCKS
    return PAUSE_IN_BLOCK


def merge_extra_items(existing_extra, new_item):
    items = [dict(it) for it in (existing_extra or {}).get('items', []) if it.get('id') != new_item['id']]
    items.append(dict(new_item))
    items.sort(key=lambda x: (0 if not str(x['id']).startswith('n') else 1, str(x['id'])))
    return {'items': items}


def _norm_num_text(s):
    return re.sub(r'[\W_]+', '', expand_arabic_to_cn(s))


TTS_INPUT_ACRONYM_SPACING = {
    # 实测 Qwen3-TTS 对连写 SMTP 稳定误读为 SFTP/SFDP，拆成逐字母独立 token 后 4/4 准确
    'SMTP': 'S M T P',
    'IKE': 'I K E',
    # 第2波实测：这些缩写被当英文单词连读，6 次尝试 ASR 全部回写成别的词
    # （VLAN→VLA音/VLN/乌兰、REST→Race/Rust/Rise、PERT→PRT/PRET、DRAM→DIM/DAM、
    #   FIFO→FIO/FSO、LRU→L2优、SRAM→S2AM），拆读后逐字母边界可稳定匹配
    'VLAN': 'V L A N',
    'REST': 'R E S T',
    'PERT': 'P E R T',
    'DRAM': 'D R A M',
    'SRAM': 'S R A M',
    'FIFO': 'F I F O',
    'LRU': 'L R U',
    # QUIC 读作 quick，Whisper 回写英文单词 quick 时尾字母 k 触发缩写边界拒绝
    'QUIC': 'Q U I C',
    # 第5波实测：EVPN 首字母 E 被读成中文“易/以”（回写 易VPN 缺 E）；LORA 尾字母 A 被读成“2/I”
    # （回写 L-O-O-2/LOLI 不稳定），拆逐字母后稳定
    'EVPN': 'E V P N',
    'LORA': 'L O R A',
}


def tts_input_text(text):
    t = text or ''
    for src, dst in TTS_INPUT_ACRONYM_SPACING.items():
        t = re.sub(r'(?<![A-Za-z])' + re.escape(src) + r'(?![A-Za-z])', dst, t)
    return t


def rate_stats_for_duration(dur_sec, text):
    syl = syllable_count(text)
    rate = round(syl / (dur_sec / 60.0), 1) if dur_sec > 0 else 0.0
    # 段级缺陷启发式下限：音节估算按口径只计汉字+数字+大写字母，专业英语段的小写英文词
    # 不计音节会拉低表观语速，故含小写英文词的段放宽下限到 70（仍拦截近静音）；整片 200–230 口径不动
    floor = 70.0 if re.search(r'[a-z]{2,}', text or '') else 115.0
    ok = floor <= rate <= 315.0 and not (syl >= 10 and dur_sec < 1.0)
    return syl, rate, ok


def target_duration_for_syllables(total_syl):
    return min(max(total_syl / 214.0 * 60.0, 400.0), 444.0)


_CN_DIGIT_MAP = {'零': 0, '一': 1, '二': 2, '两': 2, '幺': 1, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9}
_CN_SMALL_UNIT = {'十': 10, '百': 100, '千': 1000}
_NUM_TOKEN_RE = re.compile(r'\d+(?:\.\d+)*|[零一二三四五六七八九十百千万亿两幺]+(?:点[零一二三四五六七八九十百千万亿两幺]+)*')


def _fold_num_homophones(s):
    # TTS 发的是声音：十(shí)被识别成同音“时”、零(líng)被识别成“灵”（全灵/补灵/捕灵）时，仅在数字语境归一
    t = re.sub(r'(?<=[全补捕A-Za-z零一二三四五六七八九十百千万点0-9])灵', '零', s or '')
    t = re.sub(r'(?<=[A-Za-z零一二三四五六七八九十百千万点0-9])时', '十', t)
    return t


def _cn_value_int(part):
    total = 0
    section = 0
    number = 0
    for ch in part:
        if ch in _CN_DIGIT_MAP:
            number = _CN_DIGIT_MAP[ch]
        elif ch in _CN_SMALL_UNIT:
            section += (number if number else 1) * _CN_SMALL_UNIT[ch]
            number = 0
        elif ch == '万':
            total += (section + number) * 10000
            section = 0
            number = 0
        elif ch == '亿':
            total = (total + section + number) * 100000000
            section = 0
            number = 0
    return total + section + number


def _cn_plain_part_ints(part):
    # 无十百千万亿单位的纯数字段：逐位数字串整体成一个整数（二二四→224、五一→51）；
    # 但“两”作为量词读二时单独成数（六两块 = 六 + 两 → [6, 2]），避免“六两”被粘成 62
    out = []
    buf = []

    def flush():
        if buf:
            out.append(int(''.join(str(_CN_DIGIT_MAP[c]) for c in buf)))
            buf.clear()

    for ch in part:
        if ch == '两':
            flush()
            out.append(2)
        elif ch in _CN_DIGIT_MAP:
            buf.append(ch)
    flush()
    return out


def _cn_part_ints(part):
    if not part:
        return []
    if any(u in part for u in ('十', '百', '千', '万', '亿')):
        return [_cn_value_int(part)]
    return _cn_plain_part_ints(part)


def _token_ints(tok):
    if tok.isdigit() or '.' in tok:
        return [int(p) for p in tok.split('.') if p != '']
    out = []
    for part in tok.split('点'):
        out.extend(_cn_part_ints(part))
    return out


def _to_num_list(s):
    t = (s or '').replace('兩', '两').replace('點', '点')
    t = _fold_num_homophones(t)
    out = []
    for m in _NUM_TOKEN_RE.finditer(t):
        out.extend(_token_ints(m.group(0)))
    return out


def _contains_num_seq(hay, needle):
    if not needle:
        return True
    n = len(needle)
    return any(hay[i:i + n] == needle for i in range(len(hay) - n + 1))


def _contains_needle(stream, needle):
    if not needle:
        return True
    if _contains_num_seq(stream, needle):
        return True
    if len(needle) == 1 and needle[0] >= 10:
        digits = [int(c) for c in str(needle[0])]
        return _contains_num_seq(stream, digits)
    return False


def segment_missing_items(text, zh_asrs, en_asrs=None):
    zh_list = [z for z in (zh_asrs or []) if z]
    en_list = [e for e in (en_asrs or []) if e]
    letter_corpus = zh_list + en_list

    acrs = set()
    for mt in re.finditer(r'[A-Z]{2,}', text or ''):
        nxt = text[mt.end()] if mt.end() < len(text) else ''
        # 混合大小写协议名（IPv6/IPSec）的极大写串后跟小写字母，整体不当独立缩写校验，
        # 否则从 IPv 抓出的 IP 在 ASR“IPv6”里因 P 后紧跟 v 被边界拒绝造成误报
        if not re.match(r'[a-z]', nxt):
            acrs.add(mt.group(0))
    acrs = sorted(acrs)
    missing_acr = []
    for ac in acrs:
        pat = r'(?<![A-Za-z])' + r'[^A-Za-z]{0,4}'.join(re.escape(ch) for ch in ac) + r'(?![A-Za-z])'
        if not any(re.search(pat, tx, re.I) for tx in letter_corpus):
            missing_acr.append(ac)

    t_script = (text or '').replace('兩', '两').replace('點', '点')
    num_phrases = sorted({
        m.group(0) for m in _NUM_TOKEN_RE.finditer(t_script)
        if m.group(0) not in ('一', '点', '百', '千', '万', '亿') and _token_ints(m.group(0))
    })
    num_streams = [_to_num_list(z) for z in (zh_list + en_list)]
    missing_nums = []
    for np_ in num_phrases:
        needle = _token_ints(np_)
        if needle and not any(_contains_needle(stream, needle) for stream in num_streams):
            missing_nums.append(np_)

    return {
        'ok': not missing_acr and not missing_nums,
        'missingAcronyms': missing_acr,
        'missingNums': missing_nums,
    }


def _write_wav16(path, samples_float, sr=SR_TTS):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = np.clip(samples_float * 32768.0, -32768, 32767).astype(np.int16)
    with wave.open(str(path), 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())
    return path


def _read_wav_f32(path):
    with wave.open(str(path), 'rb') as wf:
        sr = wf.getframerate()
        data = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    return data, sr


def _wav_to_16k_float(wav_path, cache_dir):
    cache_dir = Path(cache_dir)
    cache_dir.mkdir(parents=True, exist_ok=True)
    target = cache_dir / (Path(wav_path).stem + '_16k.wav')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(wav_path), '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', str(target)], check=True)
    x, _ = _read_wav_f32(target)
    return x


def _transcribe_array(model, samples_16k, language='zh', beam_size=1, initial_prompt=None):
    if len(samples_16k) < 1600:
        return ''
    segs, _ = model.transcribe(
        samples_16k, language=language, beam_size=beam_size, vad_filter=False,
        condition_on_previous_text=False, initial_prompt=initial_prompt,
    )
    return ''.join(s.text for s in segs).strip()


def _rec_from_wav(seg_index, attempt, wav_path, seg_text):
    with wave.open(str(wav_path), 'rb') as wf:
        sr = wf.getframerate()
        frames = wf.getnframes()
    dur = frames / sr
    syl, rate, rate_ok = rate_stats_for_duration(dur, seg_text)
    return {
        'seg_index': seg_index,
        'attempt': attempt,
        'out_wav': str(wav_path),
        'trim_dur_sec': round(dur, 3),
        'syl_rate': rate,
        'rate_ok': rate_ok,
    }


def _score_wav_candidate(rec, seg_text, asr_model, seg_16k_cache):
    x16 = _wav_to_16k_float(rec['out_wav'], seg_16k_cache)
    seg_asr = _transcribe_array(asr_model, x16, language='zh', beam_size=1)
    has_ascii = bool(re.search(r'[A-Za-z]', seg_text))
    en5 = _transcribe_array(asr_model, x16, language='en', beam_size=5) if has_ascii else ''
    cheap = _score_segment(rec, seg_text, seg_asr, has_ascii, zh_v='', en_v=en5)
    if not cheap['is_defect']:
        return cheap
    # 便宜路未过时才用无提示词 beam5 中文复核，并集逻辑与三路全跑完全等价
    zh5 = _transcribe_array(asr_model, x16, language='zh', beam_size=5)
    full = _score_segment(rec, seg_text, seg_asr, has_ascii, zh_v=zh5, en_v=en5)
    return full if full['_rank'] < cheap['_rank'] else cheap


def _score_segment(rec, text, seg_asr, has_ascii, zh_v='', en_v=''):
    cdiff = spoken_char_diff_pct(text, seg_asr)
    py_sim = pinyin_similarity(text, seg_asr) if pinyin_similarity else None
    cdiff_limit = 20.0 if has_ascii else 14.0
    missing = segment_missing_items(text, [x for x in (seg_asr, zh_v) if x], [en_v] if en_v else [])
    is_defect = (not rec['rate_ok']) or (cdiff > cdiff_limit) or (not missing['ok'])
    rank = (1 if is_defect else 0, len(missing['missingAcronyms']) + len(missing['missingNums']), round(cdiff, 2), -(py_sim if py_sim is not None else 0.0))
    return {
        'seg_index': rec['seg_index'],
        'attempt': rec['attempt'],
        'out_wav': rec['out_wav'],
        'trim_dur_sec': rec['trim_dur_sec'],
        'syl_rate': rec['syl_rate'],
        'rate_ok': rec['rate_ok'],
        'seg_asr': seg_asr,
        'char_diff': cdiff,
        'py_sim': py_sim,
        'missing_acronyms': missing['missingAcronyms'],
        'missing_nums': missing['missingNums'],
        'is_defect': is_defect,
        '_rank': rank,
    }


def _run_tts_job(out_dir, job_name, items, instruct, batch_size, model_dir, tts_python):
    job_p = Path(out_dir) / f'{job_name}.json'
    res_p = Path(out_dir) / f'{job_name}_result.json'
    log_p = Path(out_dir) / f'{job_name}.log'
    job = {
        'model_dir': model_dir,
        'speaker': SPEAKER,
        'language': 'Chinese',
        'instruct': instruct,
        'temperature': 0.7,
        'batch_size': batch_size,
        'max_new_tokens': 1600,
        'seed_base': 20261223,
        'items': items,
        'out_json': str(res_p),
    }
    job_p.write_text(json.dumps(job, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    env = dict(os.environ)
    env['HF_HOME'] = os.environ.get('QWEN_TTS_HF_HOME') or r'D:\AI-cache\hf'
    env['HF_HUB_OFFLINE'] = '1'
    env['TRANSFORMERS_OFFLINE'] = '1'
    env['PYTHONIOENCODING'] = 'utf-8'
    env['PYTHONUTF8'] = '1'
    r = subprocess.run(
        [tts_python, str(Path(__file__).resolve().parent / 'audio_qwen_synth.py'), '--job', str(job_p)],
        env=env, capture_output=True, text=True, encoding='utf-8', errors='replace',
    )
    log_p.write_text((r.stdout or '') + '\n--- STDERR ---\n' + (r.stderr or ''), encoding='utf-8', newline='\n')
    if r.returncode != 0 or not res_p.is_file():
        tail = ((r.stdout or '') + '\n' + (r.stderr or ''))[-2000:]
        raise RuntimeError(f'TTS worker 失败 rc={r.returncode}（日志 {log_p}）:\n{tail}')
    res = json.loads(res_p.read_text(encoding='utf-8'))
    print(f"TTS {job_name}: {len(items)} 段耗时 {res['gen_wall_sec']}s（含加载 {res['load_sec']}s），峰值显存 {res['peak_vram_gb']}GB", flush=True)
    return res['results']


def produce_episode(spec_path, out_dir, final_mp3, publish=False, batch_size=4, instruct=DEFAULT_INSTRUCT):
    spec_path = Path(spec_path)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    spec = json.loads(spec_path.read_text(encoding='utf-8'))
    ep_id = spec['id']
    errors = validate_spec(spec)
    if errors:
        raise RuntimeError(f'讲稿结构/日期校验未通过，拒绝合成: {errors}')

    plan = build_segment_plan(spec)
    full_text = assemble_script(spec)
    parts = assemble_parts(spec)
    total_syl = syllable_count(full_text)
    print(f"[{ep_id}] 结构通过：分段 {len(plan)} 个，总音节 {total_syl}，净字数 {audit_new_script_structure(spec)['scriptChars']}", flush=True)

    tts_python = os.environ.get('QWEN_TTS_PYTHON') or r'D:\AI-envs\qwen3-tts\Scripts\python.exe'
    model_dir = os.environ.get('QWEN_TTS_MODEL_DIR') or r'D:\AImodel\Qwen3-TTS-12Hz-1.7B-CustomVoice'

    from audio_audit import find_snapshot, transcribe_file
    from faster_whisper import WhisperModel

    t_all = time.time()
    max_attempts_per_seg = 3
    seg_wav_dir = out_dir / 'seg_wavs'
    seg_wav_dir.mkdir(parents=True, exist_ok=True)
    seg_16k_cache = out_dir / 'seg16k'
    asr_model = None

    def get_asr_model():
        nonlocal asr_model
        if asr_model is None:
            asr_model = WhisperModel(find_snapshot(), device='cpu', compute_type='int8', local_files_only=True, cpu_threads=4)
        return asr_model

    candidates = {s['idx']: [] for s in plan}
    for f in sorted(seg_wav_dir.glob('seg_*_a*.wav')):
        mfile = re.fullmatch(r'seg_(\d+)_a(\d+)\.wav', f.name)
        if not mfile:
            continue
        idx, att = int(mfile.group(1)), int(mfile.group(2))
        if idx not in candidates:
            continue
        rec = _rec_from_wav(idx, att, f, plan[idx]['text'])
        candidates[idx].append(_score_wav_candidate(rec, plan[idx]['text'], get_asr_model(), seg_16k_cache))

    best = {idx: min(cands, key=lambda c: c['_rank']) for idx, cands in candidates.items() if cands}
    reused = sum(1 for idx in best if not best[idx]['is_defect'])

    for wave_idx in range(max_attempts_per_seg):
        todo = [
            s for s in plan
            if (s['idx'] not in best or best[s['idx']]['is_defect'])
            and len(candidates[s['idx']]) < max_attempts_per_seg
        ]
        if not todo:
            break
        job_items = []
        for s in todo:
            att = max((c['attempt'] for c in candidates[s['idx']]), default=-1) + 1
            job_items.append({
                'seg_index': s['idx'],
                'attempt': att,
                'text': tts_input_text(s['text']),
                'out_wav': str(seg_wav_dir / f"seg_{s['idx']:03d}_a{att}.wav"),
            })
        print(f'[{ep_id}] 补段波次 {wave_idx}：待合成 {len(todo)} 段（复用已合格 {reused} 段）...', flush=True)
        results = _run_tts_job(out_dir, f'synth_wave_{wave_idx}', job_items, instruct, batch_size, model_dir, tts_python)
        by_idx = {r['seg_index']: r for r in results}
        for s in todo:
            rec = by_idx[s['idx']]
            cand = _score_wav_candidate(rec, s['text'], get_asr_model(), seg_16k_cache)
            candidates[s['idx']].append(cand)
            cur = best.get(s['idx'])
            if cur is None or cand['_rank'] < cur['_rank']:
                best[s['idx']] = cand
        ok_now = sum(1 for i in candidates if i in best and not best[i]['is_defect'])
        print(f'[{ep_id}] 补段波次 {wave_idx} 后累计合格分段 {ok_now}/{len(plan)}', flush=True)

    seg_all_ok = all(i in best and not best[i]['is_defect'] for i in range(len(plan)))
    defect_idxs = [i for i in range(len(plan)) if i not in best or best[i]['is_defect']]
    extra_attempts = sum(max(0, len(candidates[i]) - 1) for i in candidates)

    # 拼接最优分段
    full_chunks = []
    block_raw_spans = {}
    cur_samples = 0
    cur_part_open = None
    for k, s in enumerate(plan):
        w, sr = _read_wav_f32(best[k]['out_wav'])
        assert sr == SR_TTS
        p = s['part']
        if p != cur_part_open:
            cur_part_open = p
            if p >= 1:
                block_raw_spans.setdefault(p, [cur_samples, cur_samples])[0] = cur_samples
        full_chunks.append(w)
        cur_samples += len(w)
        if k < len(plan) - 1:
            gap = int(SR_TTS * pause_between(p, plan[k + 1]['part']))
            full_chunks.append(np.zeros(gap, dtype=np.float32))
            cur_samples += gap
        if p >= 1:
            block_raw_spans[p][1] = cur_samples

    raw_full = np.concatenate(full_chunks) if full_chunks else np.zeros(0, dtype=np.float32)
    raw_wav_p = _write_wav16(out_dir / 'full_raw.wav', raw_full, SR_TTS)
    raw_dur = len(raw_full) / SR_TTS
    raw_rate = total_syl / (raw_dur / 60.0)

    if 200.0 <= raw_rate <= 230.0 and 390.0 <= raw_dur <= 450.0:
        tempo = 1.0
        final_wav_p = raw_wav_p
    else:
        target_dur = target_duration_for_syllables(total_syl)
        tempo = raw_dur / target_dur
        print(f'[{ep_id}] 原始时长 {raw_dur:.1f}s / 语速 {raw_rate:.1f} 越界，用 atempo={tempo:.4f} 微调至目标 {target_dur:.1f}s', flush=True)
        if not (0.88 <= tempo <= 1.14):
            raise RuntimeError(f'语速偏差过大需改讲稿字数而非拉伸音频：raw_dur={raw_dur:.1f}s tempo={tempo:.3f}')
        final_wav_p = out_dir / 'full_final.wav'
        subprocess.run([
            'ffmpeg', '-y', '-v', 'error', '-i', str(raw_wav_p), '-af', f'atempo={tempo:.5f}',
            '-ar', str(SR_TTS), '-ac', '1', '-c:a', 'pcm_s16le', str(final_wav_p),
        ], check=True)

    final_mp3 = Path(final_mp3)
    final_mp3.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        'ffmpeg', '-y', '-v', 'error', '-i', str(final_wav_p), '-ar', str(SR_TTS), '-ac', '1',
        '-c:a', 'libmp3lame', '-b:a', '64k', str(final_mp3),
    ], check=True)

    dur = media_duration(final_mp3)
    asr_model = get_asr_model()
    final_asr, _ = transcribe_file(asr_model, final_mp3, chunk_sec=38, log_prefix=f'{ep_id}-final')
    rate_tag = f'{SPEAKER} · 目标230字/分' + (f' · atempo {tempo:.3f}' if abs(tempo - 1.0) > 1e-6 else ' · 原速')

    extra = {
        'rateTag': rate_tag,
        'syllableCount': total_syl,
        'durationMin': round(dur / 60.0, 2),
        'engine': 'Qwen3-TTS-12Hz-1.7B-CustomVoice',
        'speaker': SPEAKER,
        'tempoFactor': round(tempo, 4),
    }
    if pinyin_similarity:
        extra['pinyinSimPct'] = pinyin_similarity(full_text, final_asr)

    asr = spoken_evaluate_asr(full_text, final_asr, dur, model_name='faster-whisper-small (int8 cpu)', extra=extra)

    # 按自然块切片复测（在最终 wav 上按比例映射样本边界）
    fin_x, fin_sr = _read_wav_f32(final_wav_p)
    scale = len(fin_x) / max(1, len(raw_full))
    block_diffs = []
    for b in range(1, len(spec['blocks']) + 1):
        s0, s1 = block_raw_spans[b]
        i0, i1 = max(0, int(s0 * scale)), min(len(fin_x), int(s1 * scale))
        b_wav = _write_wav16(out_dir / f'block_{b}_final.wav', fin_x[i0:i1], fin_sr)
        b_x16 = _wav_to_16k_float(b_wav, seg_16k_cache)
        b_asr = _transcribe_array(asr_model, b_x16)
        block_diffs.append(spoken_char_diff_pct(parts[b], b_asr))
    asr['blockDiffPct'] = block_diffs

    gates = {
        'structureOk': True,
        'rateOk': 200.0 <= asr['syllableRateEst'] <= 230.0,
        'durOk': 390.0 <= dur <= 450.0,
        'charDiffOk': asr['charDiffPct'] <= 3.0,
        'segAllOk': seg_all_ok,
    }
    asr['verified'] = all(gates.values())

    item = {
        'id': ep_id,
        'title': spec['title'],
        'subtitle': f"约 {dur / 60:.1f} 分钟 · 4 考点块 · 触发词→答案 · 语速 {asr['syllableRateEst']:.0f}/分 · ASR 偏差 {asr['charDiffPct']}%",
        'points': spec['points'],
        'file': f'audio/{ep_id}.mp3',
        'duration': round(dur, 1),
        'chars': len(full_text),
        'script': full_text,
    }

    seg_summary = []
    for k, s in enumerate(plan):
        b = best[k]
        seg_summary.append({
            'idx': k, 'part': s['part'], 'text': s['text'], 'attempt': b['attempt'],
            'dur': b['trim_dur_sec'], 'rate': b['syl_rate'], 'charDiff': b['char_diff'],
            'pySim': b['py_sim'], 'is_defect': b['is_defect'],
            'missingAcronyms': b.get('missing_acronyms', []), 'missingNums': b.get('missing_nums', []),
        })

    result = {
        'id': ep_id,
        'title': spec['title'],
        'verified': asr['verified'],
        'gates': gates,
        'duration': round(dur, 2),
        'raw_duration': round(raw_dur, 2),
        'syllableRateEst': asr['syllableRateEst'],
        'charDiffPct': asr['charDiffPct'],
        'rawCharDiffPct': asr['rawCharDiffPct'],
        'pinyinSimPct': asr.get('pinyinSimPct'),
        'blockDiffPct': block_diffs,
        'tempoFactor': round(tempo, 4),
        'defectSegIdx': defect_idxs,
        'extraSegmentAttempts': extra_attempts,
        'total_wall_sec': round(time.time() - t_all, 1),
        'final_mp3': str(final_mp3),
        'item': item,
        'asr': asr,
        'final_asr_text': final_asr,
        'segments': seg_summary,
    }
    (out_dir / 'result.json').write_text(json.dumps(result, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')

    if publish:
        publish_result(result, root=ROOT)
        print(f'[{ep_id}] 已发布写入 public/audio/{ep_id}.mp3 并合并 audio_extra.json / audio_asr.json', flush=True)

    print('EPISODE_RESULT ' + json.dumps({k: result[k] for k in ('id', 'verified', 'gates', 'duration', 'syllableRateEst', 'charDiffPct', 'rawCharDiffPct', 'pinyinSimPct', 'blockDiffPct', 'tempoFactor', 'total_wall_sec')}, ensure_ascii=False), flush=True)
    return result


def publish_result(result, root=ROOT):
    root = Path(root)
    if not result.get('verified'):
        raise RuntimeError(f"{result.get('id')} 未通过全部硬门槛 {result.get('gates')}，拒绝发布写入 data/ 与 public/")
    ep_id = result['id']
    item = dict(result['item'])
    asr = dict(result['asr'])
    pub_mp3 = root / 'public' / 'audio' / f'{ep_id}.mp3'
    pub_mp3.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(result['final_mp3'], pub_mp3)
    extra_p = root / 'data' / 'audio_extra.json'
    existing_extra = json.loads(extra_p.read_text(encoding='utf-8')) if extra_p.is_file() else {'items': []}
    new_extra = merge_extra_items(existing_extra, {**item, 'formatTag': 'new'})
    extra_p.write_text(json.dumps(new_extra, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    asr_path = root / 'data' / 'audio_asr.json'
    all_asr = json.loads(asr_path.read_text(encoding='utf-8')) if asr_path.is_file() else {}
    all_asr[ep_id] = asr
    asr_path.write_text(json.dumps(all_asr, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    return pub_mp3


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('spec', nargs='?', help='讲稿 JSON 路径')
    ap.add_argument('--out-dir', help='中间产物与 result.json 输出目录（如 work/audio_build/n01）')
    ap.add_argument('--out-mp3', help='成片 MP3 输出路径')
    ap.add_argument('--batch-size', type=int, default=4)
    ap.add_argument('--publish', action='store_true', help='仅在全部硬门槛达标后写入 public/audio 与 data/')
    ap.add_argument('--publish-result', help='直接发布一份已验收的 result.json（不重跑 TTS/ASR）')
    args = ap.parse_args()
    if args.publish_result:
        res = json.loads(Path(args.publish_result).read_text(encoding='utf-8'))
        p = publish_result(res, root=ROOT)
        print(f'已直接发布 {res["id"]} → {p}', flush=True)
        return
    if not (args.spec and args.out_dir and args.out_mp3):
        ap.error('正常合成模式必须提供 spec、--out-dir 和 --out-mp3')
    produce_episode(args.spec, args.out_dir, args.out_mp3, publish=args.publish, batch_size=args.batch_size)


if __name__ == '__main__':
    main()
