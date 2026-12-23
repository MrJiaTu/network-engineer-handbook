// 通用 UI 工具
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(s = '') {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function nl2br(s = '') {
  return esc(s).replace(/\n/g, '<br>');
}
export function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
export function fmtNum(n) { return Number(n || 0).toLocaleString('zh-CN'); }
export function fmtDur(sec) {
  sec = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
export function fmtDate(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export function fmtDay(ts) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function countdownParts(target) {
  const diff = Math.max(0, target - Date.now());
  return {
    diff,
    days: Math.floor(diff / 86400000),
    hours: Math.floor(diff % 86400000 / 3600000),
    mins: Math.floor(diff % 3600000 / 60000),
    secs: Math.floor(diff % 60000 / 1000),
  };
}
export function debounce(fn, wait = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
}
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('已复制', 'ok');
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('已复制', 'ok'); return true; }
    catch { toast('复制失败，请手动选择', 'err'); return false; }
    finally { ta.remove(); }
  }
}
export function statusMeta(status) {
  return {
    mastered: { label: '已掌握', cls: 'mastered', chip: 'ok', icon: 'check' },
    fuzzy: { label: '模糊', cls: 'fuzzy', chip: 'fuzzy', icon: 'minus' },
    unknown: { label: '未掌握', cls: 'unknown', chip: 'unknown', icon: 'circle' },
  }[status] || { label: '未掌握', cls: 'unknown', chip: 'unknown', icon: 'circle' };
}
export function levelOf(score) {
  if (score >= 0.8) return { cls: 'ok', color: 'var(--mint)' };
  if (score >= 0.6) return { cls: 'mid', color: 'var(--amber)' };
  return { cls: 'low', color: 'var(--red)' };
}
export function scoreBand(percent) {
  const p = percent * 100;
  if (p >= 66) return { label: '稳过区', color: 'var(--mint)', desc: '科一有较大概率 45+，继续保高频、补案例。' };
  if (p >= 56) return { label: '临界偏稳', color: 'var(--cyan)', desc: '离 45 分不远，把 P0 高频和案例默写再收紧一轮。' };
  if (p >= 45) return { label: '危险区', color: 'var(--amber)', desc: '基础题能拿一部分，薄弱模块会拖分；优先攻 P0 高频。' };
  return { label: '高风险区', color: 'var(--red)', desc: '先按 45 分保底：高频题 + 案例套路闭卷，逐项补齐短板。' };
}

const I = {
  home: '<path d="M3 10.8 12 3l9 7.8V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V10.8Z"/>',
  graph: '<circle cx="5" cy="6" r="2.2"/><circle cx="19" cy="6" r="2.2"/><circle cx="12" cy="18" r="2.2"/><path d="M7.2 6h9.6M6 8l4.8 8M18 8l-4.8 8"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 9-12h-7l1-8Z"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>',
  headphones: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="7" rx="2"/><rect x="17" y="13" width="4" height="7" rx="2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="m4 12.5 5 5L20 6.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  minus: '<path d="M5 12h14"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  'chevron-right': '<path d="m9 5 7 7-7 7"/>',
  'chevron-down': '<path d="m5 9 7 7 7-7"/>',
  'arrow-left': '<path d="m15 5-7 7 7 7"/>',
  'arrow-right': '<path d="m9 5 7 7-7 7"/>',
  play: '<path d="m7 4 13 8-13 8V4Z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/>',
  sync: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 9a7 7 0 0 1 11.7-2.2L20 12M4 12l2.2 5.2A7 7 0 0 0 18 15"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 8.5a4.5 4.5 0 0 1 .5 9H7Z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  flame: '<path d="M12 22c4 0 7-2.8 7-6.7 0-3.2-2.2-5.2-3.8-7.3-.8-1-1.5-2-1.7-3.5-2.2 1.6-3.4 4.2-3.4 6.2 0 1.3.4 2.3.9 3.1-1.2-.2-2.2-1.2-2.6-2.7C7.2 12.4 5 14.6 5 17.3 5 20 8 22 12 22Z"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22V4.5Z"/><path d="M8 7h8M8 11h6"/>',
  flag: '<path d="M5 21V4m0 1h12l-2.5 4L17 13H5"/>',
  spark: '<path d="m12 2 2.2 6.2L20 10l-5.2 2.4L13 19l-2.2-6.6L5 10l5.6-1.8L12 2Z"/>',
  download: '<path d="M12 3v12m0 0 5-5m-5 5-5-5M4 21h16"/>',
  upload: '<path d="M12 21V9m0 0 5 5m-5-5-5 5M4 3h16"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  alert: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5M12 17h.01"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 9a7 7 0 0 1 11.7-2.2L20 12M4 12l2.2 5.2A7 7 0 0 0 18 15"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  external: '<path d="M14 3h7v7M10 14 21 3M21 14v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>',
  wifi: '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1" fill="currentColor"/>',
  server: '<rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/><path d="M7 7h.01M7 17h.01"/>',
  route: '<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h5a4 4 0 0 0 4-4V9a3 3 0 0 1 3-3"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l2 2M18 5l2 2"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z"/>',
  save: '<path d="M4 4h14l2 2v14H4V4Z"/><path d="M8 4v6h8V4M8 20v-6h8v6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  'arrow-up-right': '<path d="M7 17 17 7M8 7h9v9"/>',
  'rotate-ccw': '<path d="M3 4v6h6"/><path d="M3.5 13a9 9 0 1 0 2.6-7.5L3 10"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5M3 17l9 5 9-5"/>',
  activity: '<path d="M3 12h4l2-7 4 14 2-7h6"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
};

export function icon(name, size = 16, cls = '') {
  const body = I[name] || I.circle;
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export function hydrateIcons(root = document) {
  $$('[data-icon]', root).forEach(el => {
    el.innerHTML = icon(el.dataset.icon, el.dataset.size || 16);
  });
}

export function toast(msg, type = '') {
  const root = $('#toastRoot');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-4px)';
    el.style.transition = 'all .25s';
    setTimeout(() => el.remove(), 300);
  }, 2600);
}

let sheetCloser = null;
export function openSheet({ title = '', sub = '', body = '', actions = '', onMount = null, cls = '' }) {
  closeSheet();
  const root = $('#sheetRoot');
  root.innerHTML = `
    <div class="overlay" data-sheet-backdrop>
      <section class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title || '详情')}">
        <div class="sheet-head">
          <div><div class="sheet-title">${esc(title)}</div>${sub ? `<div class="sheet-sub">${esc(sub)}</div>` : ''}</div>
          <button class="sheet-close" type="button" data-sheet-close aria-label="关闭">${icon('x', 15)}</button>
        </div>
        <div class="sheet-body">${body}</div>
        ${actions ? `<div class="sheet-actions">${actions}</div>` : ''}
      </section>
    </div>`;
  const overlay = $('.overlay', root);
  const close = () => closeSheet();
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  $$('[data-sheet-close]', root).forEach(btn => btn.addEventListener('click', close));
  const onKey = e => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); } };
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  sheetCloser = () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; root.innerHTML = ''; sheetCloser = null; };
  if (onMount) onMount(root);
  const focusEl = $('button, [href], input, textarea, select', root);
  if (focusEl) setTimeout(() => focusEl.focus({ preventScroll: true }), 40);
}
export function closeSheet() {
  if (sheetCloser) sheetCloser();
}

export function confirmDialog({ title = '确认', body = '', okText = '确定', cancelText = '取消', danger = false }) {
  return new Promise(resolve => {
    openSheet({
      title,
      body: `<div style="font-size:12.5px;line-height:1.7;color:var(--muted)">${body}</div>`,
      actions: `<button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(okText)}</button><button class="btn btn-ghost" data-cancel>${esc(cancelText)}</button>`,
      onMount(root) {
        $('[data-ok]', root).addEventListener('click', () => { closeSheet(); resolve(true); });
        $('[data-cancel]', root).addEventListener('click', () => { closeSheet(); resolve(false); });
        $('[data-sheet-backdrop]', root).addEventListener('click', e => { if (e.target === e.currentTarget) resolve(false); });
        $('[data-sheet-close]', root).addEventListener('click', () => resolve(false));
      }
    });
  });
}

export function ring(percent, { size = 92, stroke = 7, color = 'var(--mint)', label = '', sub = '', track = 'var(--ring-track)' } = {}) {
  const p = clamp(Number(percent) || 0, 0, 1);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:${track}" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:${color};transition:stroke-dashoffset .7s ease" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/>
    </svg>
    <div class="ring-txt"><b style="color:${color}">${label}</b><span>${sub}</span></div>
  </div>`;
}

export function bar(percent, color = '', cls = '') {
  const p = clamp(Number(percent) || 0, 0, 1);
  return `<div class="bar ${cls}"><i class="${color}" style="width:${p * 100}%"></i></div>`;
}

export function emptyState(text, iconName = 'info') {
  return `<div class="empty">${icon(iconName, 34)}<div>${esc(text)}</div></div>`;
}

export function pointBadges(p) {
  const freqCls = p.freq === '高频' ? 'high' : p.freq === '中频' ? 'mid' : 'low';
  return `<span class="chip ${freqCls}">${esc(p.freq)}</span>
    ${p.priority === 'P0' ? '<span class="chip p0">P0</span>' : ''}
    ${p.historyWeak ? '<span class="chip weak">5月薄弱</span>' : ''}`;
}

export function normalizeCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}
export function displayCode(code) {
  const c = normalizeCode(code);
  return c.replace(/(.{4})/g, '$1-').replace(/-$/, '');
}

export function download(filename, text) {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try { a.remove(); } catch {}
    URL.revokeObjectURL(url);
  }, 60000);
  return true;
}

export async function saveBackup(filename, text) {
  if (typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'JSON 备份文件', accept: { 'application/json': ['.json'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(text);
      await writable.close();
      return { ok: true, method: 'file-picker' };
    } catch (err) {
      if (err && err.name === 'AbortError') return { ok: false, method: 'cancelled', cancelled: true };
    }
  }
  download(filename, text);
  return { ok: true, method: 'anchor' };
}
