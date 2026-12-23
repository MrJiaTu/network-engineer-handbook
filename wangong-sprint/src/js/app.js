// 应用入口 / 路由 / 顶栏（动态考期、抢救门控、SW 单次更新刷新）
import { DB, loadAll } from './data.js';
import {
  S, loadLocal, stats, subscribe, SYNC, pushCloud, pullCloud, initSync,
  startPeriodicSync, ensureCode, effectiveExamTs, shouldUseRescue,
} from './store.js';
import { $, $$, esc, icon, hydrateIcons, countdownParts, toast, closeSheet } from './ui.js';
import { isProvisionalExamDate, studyPhase } from './core/study-plan.js';
import { initPlayer } from './player.js';
import { go } from './nav.js';
import { renderHome } from './pages/home.js';
import { renderRescue } from './pages/rescue.js';
import { renderGraph } from './pages/graph.js';
import { renderDiag } from './pages/diag.js';
import { renderPractice } from './pages/practice.js';
import { renderCases } from './pages/cases.js';
import { renderAudio } from './pages/audio.js';
import { renderMe } from './pages/me.js';
import { renderExam } from './pages/exam.js';

function currentExamTs() {
  return effectiveExamTs(S.state.settings, DB.examTs);
}
function useRescueNow() {
  return shouldUseRescue(S.state.settings, currentExamTs(), Date.now());
}

const pages = {
  home: (view, params) => {
    if (useRescueNow()) renderRescue(view, params);
    else renderHome(view, params);
  },
  graph: renderGraph, diagnostic: renderDiag, practice: renderPractice,
  cases: renderCases, audio: renderAudio, me: renderMe, exam: renderExam,
};

function fmtExamShort(ts) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const THEME_KEY = 'wg-theme';
const THEME_BG = { light: '#F4F6F9', dark: '#0D131E' };

function getTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function applyTheme(t) {
  const theme = t === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch {}
  const meta = $('#metaThemeColor');
  if (meta) meta.setAttribute('content', THEME_BG[theme]);
  const btn = $('#themeToggle');
  if (btn) {
    const label = theme === 'dark' ? '切换到浅色主题' : '切换到深色主题';
    btn.setAttribute('aria-label', label);
    btn.title = label;
  }
}

function metaFor(route) {
  const daysLeft = Math.ceil((currentExamTs() - Date.now()) / 86400000);
  const s1Mcq = DB.mcq.filter(q => q.subject !== 2).length;
  switch (route) {
    case 'home': {
      if (useRescueNow()) return ['科二抢救', '闭卷提取优先 · 只写不逛'];
      return ['今日指挥台', daysLeft > 0 ? `当前阶段：${studyPhase(daysLeft).name}` : '考后复盘与日常积累'];
    }
    case 'graph': return ['知识图谱', `${DB.modules.length} 模块 · ${DB.points.length} 考点`];
    case 'diagnostic': return ['水平诊断', '正式单选抽样 · 科二配置单独限时测'];
    case 'practice': return ['刷题与错题', `${s1Mcq} 道科一单选 · 选项均衡打乱`];
    case 'cases': return ['案例默写', '闭卷最佳独立保留 · 6+3 套'];
    case 'exam': return ['全真模拟', '科一 75 空 · 科二 4 案例 · 真倒计时'];
    case 'audio': return ['音频讲解', `${(DB.audio || []).length} 段 · ASR 回读状态如实标注`];
    case 'me': return ['同步与设置', '事件合并 · 备份兜底 · 考期与复盘'];
    default: return ['今日指挥台', ''];
  }
}

let currentRoute = 'home';

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '') || 'home';
  const [path, qs] = raw.split('?');
  const route = path.split('/')[0] || 'home';
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  return { route: pages[route] ? route : 'home', params };
}

function setActiveNav(route) {
  $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === route));
}

function updateCountdown() {
  const ts = currentExamTs();
  const c = countdownParts(ts);
  const diff = ts - Date.now();
  const top = $('#topCountdown');
  const side = $('#sideCountdown');
  const sideLabel = $('#sideExamLabel');
  const sideSub = $('#sideExamSub');
  const duringExam = diff <= 0 && Math.abs(diff) < 4 * 3600 * 1000;
  const prov = isProvisionalExamDate(ts);
  if (top) {
    top.innerHTML = diff > 0 ? `<b>${c.days}天${c.hours}时</b><span>距目标</span>` : (duringExam ? `<b>考试中</b><span>加油</span>` : `<b>考期已过</b><span>设置新考期</span>`);
    top.title = diff > 0 ? (prov ? '暂定目标考期（以官方通告与准考证为准），点击修改' : '点击修改目标考期') : '点击前往设置下一次考期或录入真实成绩';
  }
  if (side) side.textContent = diff > 0 ? `${c.days} 天 ${c.hours} 时` : (duringExam ? '考试中' : '考期已过');
  if (sideLabel) sideLabel.textContent = diff > 0 ? (prov ? '目标倒计时 · 暂定' : '目标倒计时') : '考期状态';
  if (sideSub) sideSub.textContent = `${fmtExamShort(ts)}${prov ? '（暂定）' : ''}`;

  const footExam = $('#siteFootExam');
  if (footExam) footExam.textContent = `目标考期 ${fmtExamShort(ts)}${prov ? '（暂定）' : ''} · 现行考纲（2025 起施行）`;
  const footBank = $('#siteFootBank');
  if (footBank) footBank.textContent = `题库：正式单选 ${DB.mcq.length} 道（科一 ${DB.mcq.filter(q => q.subject !== 2).length} 道，选项均衡打乱）+ 材料/完形/案例母题；速记卡不进刷题与模拟。`;
}

function updateStats() {
  const st = stats();
  const m = $('#sideMastery'), barEl = $('#sideMasteryBar');
  if (m) m.textContent = `${st.mastered} / ${st.totalPoints || DB.points.length}`;
  if (barEl) barEl.style.width = `${DB.points.length ? st.mastered / DB.points.length * 100 : 0}%`;
}

function updateSyncUI() {
  const pill = $('#syncPill');
  const side = $('#sideSync');
  const label = { ok: '已同步', busy: '同步中', err: '同步异常', local: '本地' }[SYNC.status] || SYNC.text;
  if (pill) {
    pill.className = `sync-pill ${SYNC.status === 'ok' ? 'ok' : SYNC.status === 'busy' ? 'busy' : SYNC.status === 'err' ? 'err' : ''}`;
    const t = $('#syncPillText');
    if (t) t.textContent = label;
    pill.title = SYNC.text;
  }
  if (side) {
    side.className = `sync-mini ${SYNC.status === 'ok' ? 'ok' : SYNC.status === 'err' ? 'err' : ''}`;
    side.innerHTML = `<span class="dot"></span><span>${esc(SYNC.text)}</span>`;
  }
}

function updateEnvBanner() {
  const b = $('#envBanner');
  if (!b) return;
  const inIframe = window.self !== window.top;
  b.hidden = !inIframe;
  if (inIframe && !b.dataset.bound) {
    b.dataset.bound = '1';
    b.innerHTML = `<span>当前在嵌入式预览窗口：进度可能只留在本容器。请用 Chrome/Edge 打开站点，或到设置页复制备份。</span><button type="button" data-go-backup>去备份/同步设置</button>`;
    b.querySelector('[data-go-backup]')?.addEventListener('click', () => go('me'));
  }
}

function renderRoute() {
  const { route, params } = parseHash();
  currentRoute = route;
  const useR = useRescueNow();
  document.body.classList.toggle('rescue-mode', useR);
  const view = $('#view');
  if (view._cleanup) { try { view._cleanup(); } catch {} view._cleanup = null; }
  closeSheet();
  setActiveNav(route);
  try {
    pages[route](view, params);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="panel pad"><h2 style="font-size:16px">页面加载出错</h2><p class="small dim mt8">${esc(e.message || '未知错误')}</p><button class="btn btn-primary btn-sm mt12" data-go-home>回首页</button></div>`;
    view.querySelector('[data-go-home]')?.addEventListener('click', () => go('home'));
  }
  const [title, crumb] = metaFor(route);
  const pt = $('#pageTitle'), pc = $('#pageCrumb');
  if (pt) pt.textContent = title;
  if (pc) pc.textContent = crumb;
  document.title = `${title} · 网工冲刺台`;
  window.scrollTo({ top: 0, behavior: 'auto' });
  setTimeout(() => view.focus({ preventScroll: true }), 30);
}

function registerSW() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      if (!sw) return;
      sw.addEventListener('statechange', () => {
        if (sw.state === 'installed' && navigator.serviceWorker.controller) {
          toast('新版本已就绪，正在切换到最新代码', 'ok');
        }
      });
    });
  }).catch(() => {});
  const hadController = !!navigator.serviceWorker.controller;
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    location.reload();
  });
}

async function boot() {
  applyTheme(getTheme());
  hydrateIcons();
  try {
    await loadAll();
    loadLocal();
    ensureCode();
    initPlayer();
    updateStats();
    updateCountdown();
    updateSyncUI();
    updateEnvBanner();
    $('#boot')?.classList.add('hide');
    $('#app').hidden = false;
    if (!location.hash) location.replace('#/home');
    renderRoute();
    window.addEventListener('hashchange', renderRoute);
    setInterval(updateCountdown, 30000);
    subscribe((state, detail) => {
      updateStats();
      updateSyncUI();
      updateCountdown();
      if (detail?.type === 'merge' && ['home', 'graph', 'cases'].includes(currentRoute)) {
        if (!document.querySelector('.overlay')) renderRoute();
      }
    });
    $('#topCountdown')?.addEventListener('click', () => go('me'));
    $('#topCountdown')?.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go('me'); } });
    $('#themeToggle')?.addEventListener('click', () => applyTheme(getTheme() === 'dark' ? 'light' : 'dark'));

    document.addEventListener('click', e => {
      const syncBtn = e.target.closest('#syncPill[data-sync-now]');
      if (syncBtn) {
        e.preventDefault();
        syncBtn.disabled = true;
        pushCloud({ silent: false }).then(ok => {
          syncBtn.disabled = false;
          updateSyncUI();
          toast(ok ? '同步成功' : '同步未完成，去「同步与设置」看状态或先备份', ok ? 'ok' : 'err');
        });
      }
      if (e.target.closest('[data-open-me]')) go('me');
    });
    initSync();
    startPeriodicSync();
    registerSW();
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__deferredPrompt = e; });
    window.addEventListener('offline', () => toast('网络已断开，已缓存内容仍可看', 'warn'));
    window.addEventListener('online', () => toast('网络恢复，自动同步中', 'ok'));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && S.state.autoSync) pullCloud({ silent: true }).catch(() => {});
    });
    setTimeout(() => {
      if (S.state.code && SYNC.status === 'local' && currentRoute === 'home') pullCloud({ silent: true }).catch(() => {});
    }, 1200);
  } catch (e) {
    console.error(e);
    const bootEl = $('#boot');
    if (bootEl) {
      bootEl.innerHTML = `<div class="boot-title">装载失败</div><div class="boot-sub">${esc(e.message || '数据加载失败')}</div><button class="btn btn-primary mt16" onclick="location.reload()">重试</button>`;
    }
  }
}
boot();
