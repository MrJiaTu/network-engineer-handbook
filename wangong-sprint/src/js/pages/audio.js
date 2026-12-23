// 音频讲解
import { DB, audioById, getPoint } from '../data.js';
import { S } from '../store.js';
import { $, $$, esc, icon, openSheet, closeSheet, toast, fmtDur } from '../ui.js';
import { go } from '../nav.js';
import { playAudio } from '../player.js';

function asrBadge(a) {
  if (a.asr && typeof a.asr.charDiffPct === 'number') {
    const pct = a.asr.charDiffPct.toFixed(2);
    return a.asr.verified
      ? `<span class="chip ok" title="ASR 逐段回读字数偏差 ${pct}%（≤3% 达标）">ASR ${pct}%</span>`
      : `<span class="chip high" title="旧版音频 ASR 回读偏差 ${pct}%，超过 3% 新口径门槛，未重制前如实标注">偏差 ${pct}%</span>`;
  }
  return `<span class="chip" title="尚未跑 ASR 回读">未验</span>`;
}

function itemRow(a, i) {
  const fmtChip = a.formatTag === 'new'
    ? `<span class="chip ok">新口径样集</span>`
    : `<span class="chip">旧版串讲</span>`;
  return `<div class="audio-item" data-audio-row="${a.id}">
    <span class="audio-num">${a.formatTag === 'new' ? '样' : String(i).padStart(2, '0')}</span>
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
  const items = [...(DB.audio || [])].sort((a, b) => {
    const na = a.formatTag === 'new' ? 0 : 1, nb = b.formatTag === 'new' ? 0 : 1;
    return na - nb || String(a.id).localeCompare(String(b.id));
  });
  const totalSec = items.reduce((a, b) => a + (b.duration || 0), 0);
  if (!items.length) {
    view.innerHTML = `<div class="page-head"><div><h1>音频讲解</h1><p>音频清单暂未加载，请稍后刷新。</p></div></div><div class="panel pad">${icon('headphones',30)}<p class="small dim mt12">没有找到 data/audio.json。运行构建脚本生成音频清单后会显示在这里。</p></div>`;
    return;
  }
  const verifiedCount = items.filter(a => a.asr?.verified).length;
  view.innerHTML = `<div class="page-head">
    <div><h1>音频讲解</h1><p>${items.length} 段原创讲解，约 ${Math.round(totalSec / 60)} 分钟。ASR 逐段回读偏差 ≤3% 标绿；旧版串讲超过 3% 的如实标出，不冒充新口径成片。</p></div>
    <span class="chip high">${items.length} 段 · ${Math.round(totalSec / 60)} 分钟 · 达标 ${verifiedCount}</span>
  </div>
  <div class="audio-hero mb16">
    <span class="ah-icon">${icon('headphones',22)}</span>
    <div style="flex:1;min-width:180px"><h2>高频考点 · 记忆点 · 案例套路</h2><p>云希男声 · ${S.state.settings.autoplay ? '已开启连播' : '默认单集播放'} · 可 0.8~1.5 倍速</p></div>
    ${items.find(a => a.formatTag === 'new') ? `<button class="btn btn-amber btn-sm" data-play-audio="${items.find(a => a.formatTag === 'new').id}">${icon('spark',13)} 试听新口径样集</button>` : `<button class="btn btn-primary btn-sm" data-play-audio="${items[0].id}">${icon('play',13)} 从第 1 集开始</button>`}
    <button class="btn btn-sm" data-audio-tips>${icon('info',13)} 怎么听</button>
  </div>
  <div class="audio-list">${items.map(itemRow).join('')}</div>
  <div class="grid g2 mt16">
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:8px">听音频的正确姿势</h3>
      <div class="weak-list">
        <div class="memo">${icon('headphones',15)}<div><b>通勤听框架</b><p>第 1 遍只记 3 个关键词，不暂停；第 2 遍回到考点卡看细节。</p></div></div>
        <div class="memo">${icon('bolt',15)}<div><b>听完立刻刷</b><p>每集对应考点，听完做 5~10 题，正确率低于 60% 再听一遍。</p></div></div>
        <div class="memo">${icon('clock',15)}<div><b>睡前只听过口诀</b><p>a05/a06（安全）、a03（VLAN/STP）、a04（ACL/NAT）最适合睡前。</p></div></div>
      </div>
    </div>
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:8px">音频清单</h3>
      <div class="source-list">${items.map(a => `<button class="link-btn" data-play-audio="${a.id}" style="justify-content:space-between;width:100%"><span>${esc(a.id.toUpperCase())} · ${esc(a.title)}</span><span class="mono dim">${fmtDur(a.duration)}</span></button>`).join('')}</div>
      <p class="tiny dim mt8">文稿为原创备考讲解，不逐字引用教材。音频文件在站内，首次播放需联网。</p>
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
    title: '怎么听最有效', sub: '给只有碎片时间的你',
    body: `<div class="point-block"><h5>通勤 20 分钟</h5><p>顺序听 a03（VLAN/STP）→ a04（ACL/NAT）→ a02（OSPF）。只求建立框架，不暂停。</p></div>
      <div class="point-block"><h5>睡前 10 分钟</h5><p>听 a05（密码学）或 a06（防火墙/IPSec），听完在脑子里过一遍“2双3散4对齐 / AH认证、ESP加密”。</p></div>
      <div class="point-block"><h5>考前 1 小时</h5><p>只听 a11（最后一课），不要在考场外开新知识点。</p></div>`
  }));
  if (params.play) setTimeout(() => playAudio(params.play), 120);
}

function openTranscript(id) {
  const a = audioById(id);
  if (!a) return;
  const asrInfo = a.asr && typeof a.asr.charDiffPct === 'number'
    ? `<div class="panel pad mb12" style="font-size:12px"><b>ASR 回读验收：${a.asr.verified ? '达标（≤3%）' : '未达标（如实保留旧版）'}</b><p class="small dim" style="margin-top:4px">模型 ${esc(a.asr.model || 'faster-whisper')} · 文稿净字数 ${esc(a.asr.scriptChars ?? '?')} · 识别净字数 ${esc(a.asr.asrChars ?? '?')} · 字数偏差 ${a.asr.charDiffPct.toFixed(2)}%${a.asr.syllableRateEst ? ` · 估算语速 ${a.asr.syllableRateEst.toFixed(1)} 音节/分` : ''}${a.asr.rateTag ? ` · TTS 语速档位 ${esc(a.asr.rateTag)}` : ''}</p>${Array.isArray(a.asr.blockDiffPct) ? `<p class="tiny dim" style="margin-top:4px">四个考点块单独切片复测偏差：${a.asr.blockDiffPct.map((x, i) => `块${i + 1} ${Number(x).toFixed(2)}%`).join(' · ')}（固定 38 秒切片会切断句尾字，成片验收以整片≤3%口径为准）。</p>` : ''}${a.formatTag === 'legacy' ? '<p class="tiny dim" style="margin-top:4px">旧版串讲：时长约 2~3 分钟，不满足新版 7 分钟 4 块口径，仅 ASR 字数偏差单独标色。</p>' : '<p class="tiny dim" style="margin-top:4px">新口径样集：7 分钟 4 考点块、触发词→答案、零 A/B/C/D 自测、零禁词废话。</p>'}</div>`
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
