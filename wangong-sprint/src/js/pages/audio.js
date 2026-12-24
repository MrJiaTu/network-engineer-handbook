// 音频讲解
import { DB, audioById } from '../data.js';
import { S } from '../store.js';
import { $, $$, esc, icon, openSheet, closeSheet, toast, fmtDur } from '../ui.js';
import { go } from '../nav.js';
import { playAudio } from '../player.js';

function isMainSeries(a) {
  return a.formatTag === 'new' && /^n\d{2}$/.test(a.id);
}

function sortRank(a) {
  if (isMainSeries(a)) return Number(a.id.slice(1));
  if (a.id === 'b01' || a.formatTag === 'new') return 1000 + (Number((a.id.match(/\d+/) || [0])[0]) || 0);
  return 2000 + (Number((a.id.match(/\d+/) || [0])[0]) || 0);
}

function asrBadge(a) {
  if (a.asr && typeof a.asr.charDiffPct === 'number') {
    const pct = a.asr.charDiffPct.toFixed(2);
    return a.asr.verified
      ? `<span class="chip ok" title="ASR 逐段回读字数偏差 ${pct}%（≤3% 达标）">ASR ${pct}%</span>`
      : `<span class="chip high" title="旧版音频 ASR 回读偏差 ${pct}%，超过 3% 新口径门槛，未重制前如实标注">偏差 ${pct}%</span>`;
  }
  return `<span class="chip" title="尚未跑 ASR 回读">未验</span>`;
}

function itemRow(a, legacyIdx) {
  const fmtChip = isMainSeries(a)
    ? `<span class="chip ok">Uncle_Fu 正课</span>`
    : (a.id === 'b01' ? `<span class="chip ok">新口径样集</span>` : `<span class="chip">旧版串讲</span>`);
  const numTxt = isMainSeries(a) ? String(Number(a.id.slice(1))).padStart(2, '0') : (a.id === 'b01' ? '样' : String(legacyIdx || 1).padStart(2, '0'));
  return `<div class="audio-item" data-audio-row="${a.id}">
    <span class="audio-num">${numTxt}</span>
    <button class="audio-play" data-play-audio="${a.id}" aria-label="播放 ${esc(a.title)}">${icon('play', 15)}</button>
    <button class="audio-info" data-audio-detail="${a.id}" style="text-align:left;background:none;border:0;padding:0">
      <b>${esc(a.title)}</b>
      <span class="sub">${esc(a.subtitle || '')}</span>
      <div class="row wrap" style="gap:4px;margin-top:4px">${fmtChip}${asrBadge(a)}</div>
    </button>
    <span class="audio-dur">${fmtDur(a.duration)}</span>
    <button class="icon-btn" data-audio-detail="${a.id}" aria-label="看文字稿" style="width:28px;height:28px;border:0;background:none">${icon('book',14)}</button>
  </div>`;
}

export function renderAudio(view, params = {}) {
  const all = [...(DB.audio || [])].sort((a, b) => sortRank(a) - sortRank(b));
  const mainItems = all.filter(isMainSeries);
  const sampleItems = all.filter(a => !isMainSeries(a) && a.formatTag === 'new');
  const legacyItems = all.filter(a => a.formatTag === 'legacy');
  const mainSec = mainItems.reduce((s, a) => s + (a.duration || 0), 0);
  const totalSec = all.reduce((s, a) => s + (a.duration || 0), 0);
  if (!all.length) {
    view.innerHTML = `<div class="page-head"><div><h1>音频讲解</h1><p>音频清单暂未加载，请稍后刷新。</p></div></div><div class="panel pad">${icon('headphones',30)}<p class="small dim mt12">没有找到 data/audio.json。运行构建脚本生成音频清单后会显示在这里。</p></div>`;
    return;
  }
  const mainVerified = mainItems.filter(a => a.asr?.verified).length;
  const firstPlayId = mainItems[0]?.id || all[0].id;
  view.innerHTML = `<div class="page-head">
    <div><h1>音频讲解</h1><p>${mainItems.length} 集 Uncle_Fu 新正课（每集约 7 分钟、4 个考点块），另有样集与 ${legacyItems.length} 集旧版备查。新正课 ASR 口播字数偏差 ≤3% 且逐段核对缩写与数字后标绿；旧版超标的如实标出。</p></div>
    <span class="chip high">${mainItems.length} 集正课 · 约 ${Math.round(mainSec / 60)} 分钟 · 达标 ${mainVerified}</span>
  </div>
  <div class="audio-hero mb16">
    <span class="ah-icon">${icon('headphones',22)}</span>
    <div style="flex:1;min-width:180px"><h2>触发词→答案 · 通勤与睡前听写</h2><p>正课男声 Uncle_Fu · ${S.state.settings.autoplay ? '已开启连播' : '默认单集播放'} · 可 0.8~1.5 倍速</p></div>
    <button class="btn btn-amber btn-sm" data-play-audio="${firstPlayId}">${icon('spark',13)} ${mainItems.length ? '从第 1 集正课开始' : '开始播放'}</button>
    ${sampleItems[0] ? `<button class="btn btn-sm" data-play-audio="${sampleItems[0].id}">${icon('play',13)} 样集 b01</button>` : ''}
    <button class="btn btn-sm" data-audio-tips>${icon('info',13)} 怎么听</button>
  </div>
  <div class="audio-list">${mainItems.map(a => itemRow(a, 0)).join('')}</div>
  ${sampleItems.length ? `<div class="mt16 mb8 row between center"><h3 style="font-size:13px;margin:0">新口径样集（保留对照）</h3></div><div class="audio-list">${sampleItems.map(a => itemRow(a, 0)).join('')}</div>` : ''}
  ${legacyItems.length ? `<details class="panel pad mt16" id="legacyAudioFold">
    <summary data-legacy-summary style="cursor:pointer;font-weight:600;font-size:13px">旧版串讲备查（${legacyItems.length} 集 · 约 2~3 分钟短讲 · 保留原 ASR 偏差标注，点击展开）</summary>
    <p class="tiny dim" style="margin:6px 0 10px">旧版含云希音色短串讲；其中一集口播写死了已过期的考期时间（旧 a11），已撤入后台存档不再展示。正课已全部覆盖对应考点，日常优先听上方 Uncle_Fu 正课。</p>
    <div class="audio-list">${legacyItems.map((a, idx) => itemRow(a, idx + 1)).join('')}</div>
  </details>` : ''}
  <div class="grid g2 mt16">
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:8px">听音频的正确姿势</h3>
      <div class="weak-list">
        <div class="memo">${icon('headphones',15)}<div><b>通勤听框架</b><p>第 1 遍只记每块的触发词，不暂停；第 2 遍回到考点卡看细节。</p></div></div>
        <div class="memo">${icon('bolt',15)}<div><b>听完立刻刷</b><p>每集对应 4 个考点，听完做 5~10 题，正确率低于 60% 再听一遍对应块。</p></div></div>
        <div class="memo">${icon('clock',15)}<div><b>睡前听触发段</b><p>每集结尾是“看到…选/写…”触发口令，睡前只听各块末尾触发段，脑中过判定不费眼。</p></div></div>
      </div>
    </div>
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:8px">正课清单</h3>
      <div class="source-list">${(mainItems.length ? mainItems : all).map(a => `<button class="link-btn" data-play-audio="${a.id}" style="justify-content:space-between;width:100%"><span>${esc(a.id.toUpperCase())} · ${esc(a.title)}</span><span class="mono dim">${fmtDur(a.duration)}</span></button>`).join('')}</div>
      <p class="tiny dim mt8">文稿为原创备考讲解，不逐字引用教材。音频文件在站内，首次播放需联网。当前清单共 ${Math.round(totalSec / 60)} 分钟。</p>
    </div>
  </div>`;

  view._cleanup = null;
  const onPlayer = e => {
    const { id, playing } = e.detail;
    $$('.audio-item', view).forEach(row => row.classList.toggle('playing', row.dataset.audioRow === id));
    $$('[data-play-audio]', view).forEach(b => {
      if (b.closest('.audio-item')) b.innerHTML = icon(b.closest('.audio-item').dataset.audioRow === id && playing ? 'pause' : 'play', 15);
    });
  };
  window.addEventListener('wg-player', onPlayer);
  view._cleanup = () => window.removeEventListener('wg-player', onPlayer);

  $$('[data-play-audio]', view).forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    playAudio(b.dataset.playAudio);
  }));
  $$('[data-audio-detail]', view).forEach(b => b.addEventListener('click', () => openTranscript(b.dataset.audioDetail)));
  $('[data-audio-tips]', view)?.addEventListener('click', () => openSheet({
    title: '怎么听最有效', sub: '碎片时间记忆法',
    body: `<div class="point-block"><h5>通勤 20 分钟</h5><p>顺序听 1 集正课里的 4 个考点块（约 7 分钟 1 集），每块记住“看到什么 → 写/选什么”。只求建立条件反射，不暂停。</p></div>
      <div class="point-block"><h5>睡前 10 分钟</h5><p>挑一集对应考点（如安全防火墙、加密 VPN、国密或 OSPF），只听每块末尾的触发词口令，在脑子里接答案。</p></div>
      <div class="point-block"><h5>听完马上做题</h5><p>回到考点图谱或刷题页做对应考点 5~10 题，错得多的块用 1.0 倍速重听正文，别直接背 ASR 文本。</p></div>`
  }));
  if (params.play) setTimeout(() => playAudio(params.play), 120);
}

function openTranscript(id) {
  const a = audioById(id);
  if (!a) return;
  const pyTxt = typeof a.asr?.pinyinSimPct === 'number' ? ` · 拼音音节吻合 ${a.asr.pinyinSimPct.toFixed(1)}%` : '';
  const blkLabel = isMainSeries(a) ? '四个考点块按自然块边界单独复测偏差' : '四个考点块单独切片复测偏差';
  const blkTail = isMainSeries(a) ? '' : '（固定 38 秒切片会切断句尾字，成片验收以整片≤3%口径为准）';
  const fmtNote = isMainSeries(a)
    ? '<p class="tiny dim" style="margin-top:4px">新正课：Uncle_Fu 本地合成 · 4 考点块、触发词→答案、零 A/B/C/D 自测、零禁词。整片字数偏差已将 ASR 回写的阿拉伯数字按中文读音展开对齐；另经逐段缩写逐字母与数字完整性校验。</p>'
    : (a.formatTag === 'legacy' ? '<p class="tiny dim" style="margin-top:4px">旧版串讲：时长约 2~3 分钟，不满足新版 7 分钟 4 块口径，仅 ASR 字数偏差单独标色，供备查。</p>' : '<p class="tiny dim" style="margin-top:4px">新口径样集：7 分钟 4 考点块、触发词→答案、零 A/B/C/D 自测、零禁词废话。</p>');
  const asrInfo = a.asr && typeof a.asr.charDiffPct === 'number'
    ? `<div class="panel pad mb12" style="font-size:12px"><b>ASR 回读验收：${a.asr.verified ? '达标（≤3%）' : '未达标（如实保留旧版）'}</b><p class="small dim" style="margin-top:4px">模型 ${esc(a.asr.model || 'faster-whisper')} · 文稿净字数 ${esc(a.asr.scriptChars ?? '?')} · 识别净字数 ${esc(a.asr.asrChars ?? '?')} · 字数偏差 ${a.asr.charDiffPct.toFixed(2)}%${a.asr.syllableRateEst ? ` · 估算语速 ${a.asr.syllableRateEst.toFixed(1)} 音节/分` : ''}${a.asr.rateTag ? ` · 合成标定 ${esc(a.asr.rateTag)}` : ''}${pyTxt}</p>${Array.isArray(a.asr.blockDiffPct) ? `<p class="tiny dim" style="margin-top:4px">${blkLabel}：${a.asr.blockDiffPct.map((x, i) => `块${i + 1} ${Number(x).toFixed(2)}%`).join(' · ')}${blkTail}。</p>` : ''}${fmtNote}</div>`
    : `<div class="panel pad mb12" style="font-size:12px;color:var(--dim)">尚未做 ASR 回读验收。</div>`;
  openSheet({
    title: a.title, sub: `${a.subtitle || ''} · ${fmtDur(a.duration)}`,
    body: `${asrInfo}<div class="transcript">${esc(a.script || '文字稿生成中')}</div>`,
    actions: `<button class="btn btn-primary btn-sm" data-play-audio="${a.id}">${icon('play',13)} 播放</button><button class="btn btn-sm" data-play-points>${icon('graph',13)} 相关考点</button>`,
    onMount(root) {
      $('[data-play-audio]', root)?.addEventListener('click', () => { closeSheet(); playAudio(a.id); });
      $('[data-play-points]', root)?.addEventListener('click', () => { closeSheet(); go('graph'); });
    }
  });
}
