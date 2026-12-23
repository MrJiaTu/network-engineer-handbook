// 全局音频播放器
import { DB } from './data.js';
import { S, setSetting } from './store.js';
import { $, esc, icon, toast, fmtDur } from './ui.js';

let currentId = null;
let initialized = false;
const audio = () => document.getElementById('audioEl');
let els = {};

function emit() { window.dispatchEvent(new CustomEvent('wg-player', { detail: { id: currentId, playing: !audio().paused } })); }

function renderPlayer() {
  const root = $('#playerRoot');
  root.innerHTML = `<div class="player" id="playerBar" hidden>
    <div class="player-top">
      <button class="player-btn" id="pToggle" type="button" aria-label="播放/暂停">${icon('play', 14)}</button>
      <div class="pt"><b id="pTitle">—</b><span id="pSub">—</span></div>
      <button class="player-close" id="pClose" type="button" aria-label="关闭播放器">${icon('x', 13)}</button>
    </div>
    <div class="player-progress">
      <span class="player-time" id="pCur">0:00</span>
      <div class="bar" id="pBar"><i style="width:0%"></i></div>
      <span class="player-time" id="pDur">0:00</span>
    </div>
    <div class="player-tools">
      <button id="pBack" type="button">−15s</button>
      <button id="pFwd" type="button">+15s</button>
      <button id="pRate" class="rate" type="button">${(S.state.settings.rate || 1).toFixed(1)}×</button>
      <button id="pAuto" type="button">连播 ${S.state.settings.autoplay ? '开' : '关'}</button>
      <span class="player-note">音频需联网</span>
    </div>
  </div>`;
  els = {
    bar: $('#playerBar'), toggle: $('#pToggle'), title: $('#pTitle'), sub: $('#pSub'),
    close: $('#pClose'), cur: $('#pCur'), dur: $('#pDur'), progress: $('#pBar'),
    back: $('#pBack'), fwd: $('#pFwd'), rate: $('#pRate'), auto: $('#pAuto'),
  };
  els.toggle.addEventListener('click', toggle);
  els.close.addEventListener('click', closePlayer);
  els.back.addEventListener('click', () => seekBy(-15));
  els.fwd.addEventListener('click', () => seekBy(15));
  els.rate.addEventListener('click', () => {
    const rates = [0.8, 1, 1.25, 1.5];
    const cur = S.state.settings.rate || 1;
    const next = rates[(rates.indexOf(cur) + 1) % rates.length] || 1;
    setSetting('rate', next);
    audio().playbackRate = next;
    els.rate.textContent = `${next.toFixed(1)}×`;
    toast(`语速 ${next.toFixed(1)}×`, 'ok');
  });
  els.auto.addEventListener('click', () => {
    const next = !S.state.settings.autoplay;
    setSetting('autoplay', next);
    els.auto.textContent = `连播 ${next ? '开' : '关'}`;
  });
  els.progress.addEventListener('click', e => {
    const r = e.currentTarget.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const a = audio();
    if (a.duration) a.currentTime = p * a.duration;
  });
}

function updatePlayIcon(playing) {
  if (!els.toggle) return;
  els.toggle.innerHTML = icon(playing ? 'pause' : 'play', 14);
}
function updateProgress() {
  const a = audio();
  if (!els.bar || !a.duration) return;
  const p = a.currentTime / a.duration;
  els.progress.querySelector('i').style.width = `${p * 100}%`;
  els.cur.textContent = fmtDur(a.currentTime);
  els.dur.textContent = fmtDur(a.duration);
}
function seekBy(s) {
  const a = audio();
  if (!a.duration) return;
  a.currentTime = Math.max(0, Math.min(a.duration, a.currentTime + s));
}

export function playAudio(id) {
  const item = DB.audio.find(x => x.id === id);
  if (!item) { toast('没有这段音频', 'warn'); return; }
  initPlayer();
  const a = audio();
  if (currentId !== id) {
    currentId = id;
    a.src = item.file;
    a.playbackRate = S.state.settings.rate || 1;
    els.title.textContent = item.title;
    els.sub.textContent = `${item.subtitle || ''} · ${fmtDur(item.duration)}`;
    els.bar.hidden = false;
    els.dur.textContent = fmtDur(item.duration);
    els.cur.textContent = '0:00';
    els.progress.querySelector('i').style.width = '0%';
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: item.title, artist: '网工冲刺台', album: '2026 网络工程师冲刺', artwork: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] });
      try {
        navigator.mediaSession.setActionHandler('play', () => a.play());
        navigator.mediaSession.setActionHandler('pause', () => a.pause());
        navigator.mediaSession.setActionHandler('seekbackward', () => seekBy(-15));
        navigator.mediaSession.setActionHandler('seekforward', () => seekBy(15));
      } catch {}
    }
  }
  a.play().catch(() => toast('音频文件还没生成或网络不可用', 'err'));
  updatePlayIcon(true);
  emit();
}
export function toggle() {
  const a = audio();
  if (!currentId) { if (DB.audio[0]) playAudio(DB.audio[0].id); return; }
  if (a.paused) { a.play().catch(() => {}); updatePlayIcon(true); }
  else { a.pause(); updatePlayIcon(false); }
  emit();
}
export function closePlayer() {
  const a = audio();
  a.pause();
  currentId = null;
  if (els.bar) els.bar.hidden = true;
  emit();
}
function playNext() {
  if (!currentId) return;
  const i = DB.audio.findIndex(x => x.id === currentId);
  const next = DB.audio[i + 1];
  if (next) playAudio(next.id);
}
export function initPlayer() {
  if (initialized) return;
  initialized = true;
  renderPlayer();
  const a = audio();
  a.addEventListener('timeupdate', updateProgress);
  a.addEventListener('play', () => { updatePlayIcon(true); emit(); });
  a.addEventListener('pause', () => { updatePlayIcon(false); emit(); });
  a.addEventListener('error', () => toast('音频加载失败，检查网络或文件', 'err'));
  a.addEventListener('ended', () => {
    updatePlayIcon(false);
    if (S.state.settings.autoplay) playNext();
    else emit();
  });
}
