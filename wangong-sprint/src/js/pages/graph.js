// 知识图谱 + 知识清单
import { DB, modulePoints, moduleQuestionCount, getPoint, getModule, moduleColor, searchPoints, pointQuestions, audioById } from '../data.js';
import { S, getStatus, setStatus, statusCounts, subscribe } from '../store.js';
import { $, $$, esc, icon, ring, bar, openSheet, closeSheet, toast, pointBadges, emptyState } from '../ui.js';
import { go } from '../nav.js';

const POS = {
  'M-CS': [150, 248], 'M-SE': [112, 392], 'M-IP': [142, 526],
  'M-ARCH': [500, 132], 'M-COMM': [298, 192], 'M-WAN': [310, 306],
  'M-LAN': [706, 174], 'M-NET': [512, 344], 'M-SEC': [756, 404],
  'M-MGMT': [298, 444], 'M-NEW': [558, 526], 'M-ENG': [856, 276],
  'M-CASE-DESIGN': [328, 654], 'M-CASE-CFG': [520, 654],
  'M-CASE-SRV': [704, 654], 'M-CASE-SEC': [862, 566],
};
const MOBILE_POS = {
  'M-ARCH': [210, 66], 'M-COMM': [72, 96], 'M-ENG': [348, 96],
  'M-CS': [56, 198], 'M-WAN': [210, 196], 'M-LAN': [350, 198],
  'M-SE': [54, 304], 'M-NET': [210, 314], 'M-SEC': [350, 304],
  'M-IP': [56, 410], 'M-MGMT': [210, 424], 'M-NEW': [350, 410],
  'M-CASE-DESIGN': [72, 528], 'M-CASE-CFG': [210, 548], 'M-CASE-SRV': [348, 528],
  'M-CASE-SEC': [210, 660],
};

let viewMode = 'graph';
let filter = 'all';
let searchQuery = '';
const openModules = new Set();
let suppressPointNav = false;

function matchesFilter(p) {
  if (filter === 'p0') return p.priority === 'P0';
  if (filter === 'high') return p.freq === '高频';
  if (filter === 'weak') return p.historyWeak;
  if (filter === 'todo') return getStatus(p.id) !== 'mastered';
  return true;
}

function graphSVG() {
  const mobile = window.matchMedia('(max-width: 900px)').matches;
  const pos = mobile ? MOBILE_POS : POS;
  const nodes = DB.modules.map(m => {
    const pts = modulePoints(m.id);
    const filtered = pts.filter(matchesFilter);
    const r = mobile ? 16 + Math.min(6, pts.length * 0.42) : 22 + Math.min(9, pts.length * 0.62);
    const [x, y] = pos[m.id] || [210, 380];
    return { m, pts, filtered, r, x, y };
  });
  const nodeMap = Object.fromEntries(nodes.map(n => [n.m.id, n]));
  const edges = DB.moduleEdges.map(([a, b]) => {
    const A = nodeMap[a], B = nodeMap[b];
    if (!A || !B) return '';
    const dx = B.x - A.x, dy = B.y - A.y;
    const mx = (A.x + B.x) / 2 + dy * 0.08;
    const my = (A.y + B.y) / 2 - dx * 0.08;
    const active = A.filtered.length && B.filtered.length;
    return `<path class="g-edge ${active ? 'hl' : ''}" d="M${A.x} ${A.y} Q${mx} ${my} ${B.x} ${B.y}" stroke="${moduleColor(a)}"/>`;
  }).join('');
  const circles = nodes.map(({ m, pts, filtered, r, x, y }) => {
    const dim = filter !== 'all' && !filtered.length;
    const mastered = pts.filter(p => getStatus(p.id) === 'mastered').length;
    const pct = pts.length ? mastered / pts.length : 0;
    const c = moduleColor(m.id);
    return `<g class="g-node ${dim ? 'dim' : ''}" data-module="${m.id}" transform="translate(${x},${y})" tabindex="0" role="button" aria-label="${esc(m.name)}">
      <circle class="core" r="${r + 7}" fill="${c}" opacity=".055"/>
      <circle class="core" r="${r}" style="fill:var(--graph-node)" stroke="${c}" stroke-width="1.4" opacity=".96"/>
      <circle r="${r - 5}" fill="none" stroke="${c}" stroke-width=".6" opacity=".28" stroke-dasharray="2 4"/>
      <text y="3" style="font-size:${mobile ? 9 : (pts.length > 10 ? 10 : 9)}px;fill:var(--text);font-family:var(--mono);font-weight:600">${filtered.length || pts.length}</text>
      <text y="${r + (mobile ? 13 : 15)}" style="font-size:${mobile ? 12 : 10.5}px;fill:var(--text)">${esc(m.short)}</text>
      <circle cx="${r * .72}" cy="${-r * .72}" r="3.2" fill="${pct >= .8 ? 'var(--mint)' : pct > 0 ? 'var(--amber)' : 'var(--line-2)'}"/>
    </g>`;
  }).join('');
  return `<div class="graph-shell ${mobile ? 'mobile' : ''}">
    <div class="graph-hint">${mobile ? '点击模块展开 · 全图已适配手机' : (filter === 'all' ? '点击模块展开' : '已按筛选淡化无关模块')}</div>
    <svg class="graph-svg" viewBox="${mobile ? '0 0 420 740' : '0 0 1000 760'}" role="img" aria-label="16 个模块的知识图谱">
      ${edges}${circles}
    </svg>
    <div class="g-legend">
      <span><i style="background:var(--mint)"></i>80%+ 已掌握</span>
      <span><i style="background:var(--amber)"></i>有进展</span>
      <span><i style="background:var(--line-2)"></i>未开始</span>
      <span><i style="background:transparent;border:1px solid var(--cyan)"></i>模块 = 点击展开考点</span>
    </div>
  </div>`;
}

function moduleSheet(mid) {
  const m = getModule(mid);
  if (!m) return;
  const pts = modulePoints(mid).filter(matchesFilter);
  const all = modulePoints(mid);
  const mastered = all.filter(p => getStatus(p.id) === 'mastered').length;
  const rows = pts.length ? pts.map(p => {
    const st = getStatus(p.id);
    return `<button class="check-row ${st}" data-point="${p.id}" style="width:100%;text-align:left">
      <span class="st">${icon('check',10)}</span>
      <span class="ct"><b>${esc(p.name)}</b><small>${esc(p.one)}</small></span>
      <span class="badges">${p.priority === 'P0' ? '<span class="chip p0">P0</span>' : ''}<span class="chip ${p.freq === '高频' ? 'high' : p.freq === '中频' ? 'mid' : 'low'}">${esc(p.freq)}</span><span class="chip">${pointQuestions(p.id).length}题</span></span>
    </button>`;
  }).join('') : emptyState(filter === 'all' ? '暂无考点' : '当前筛选下没有考点');
  openSheet({
    title: m.name,
    sub: `${m.subject === 2 ? '科二案例' : '科一基础知识'} · ${m.examRange} · ${all.length} 个考点`,
    body: `<div class="row wrap" style="gap:8px;margin-bottom:12px">
        <span class="chip" style="color:${m.color};border-color:${m.color}44">${esc(m.group)}</span>
        ${ring(all.length ? mastered / all.length : 0, { size: 52, stroke: 5, color: m.color, label: `${mastered}`, sub: `/${all.length}` })}
        <span class="small dim" style="flex:1;min-width:140px">${esc(m.desc)}</span>
      </div>
      <div class="point-block" style="margin-top:0"><h5>模块说明</h5><p>${esc(m.desc)}。筛选：${filter === 'all' ? '全部' : filter === 'p0' ? '只看 P0' : filter === 'high' ? '只看高频' : filter === 'weak' ? '只看 5 月薄弱' : '只看未掌握'}。</p></div>
      <div style="margin-top:10px;display:flex;flex-direction:column;gap:1px">${rows}</div>`,
    actions: `<button class="btn btn-primary btn-sm" data-prac-module="${mid}">${icon('bolt',13)} 刷本模块题</button><button class="btn btn-sm" data-check-view>去清单勾选</button>`,
    onMount(root) {
      $$('[data-point]', root).forEach(el => el.addEventListener('click', () => { closeSheet(); setTimeout(() => openPointSheet(el.dataset.point), 60); }));
      $('[data-prac-module]', root)?.addEventListener('click', () => { closeSheet(); go('practice', { start: 'module', module: mid }); });
      $('[data-check-view]', root)?.addEventListener('click', () => { closeSheet(); viewMode = 'check'; renderGraph($('#view')); });
    }
  });
}

export function openPointSheet(pid) {
  const p = getPoint(pid);
  if (!p) return;
  const st = getStatus(pid);
  const qs = pointQuestions(pid);
  const a = audioById(p.audio);
  const rel = (p.rel || []).map(getPoint).filter(Boolean);
  openSheet({
    title: '',
    body: `<div class="point-hero">
      <div class="row wrap" style="gap:5px"><span class="chip" style="color:${moduleColor(p.module)};border-color:${moduleColor(p.module)}44">${esc(p.moduleName)}</span>${pointBadges(p)}<span class="chip">${qs.length} 道题</span></div>
      <div class="point-title">${esc(p.name)}</div>
      <p class="small muted">${esc(p.one)}</p>
    </div>
    <div class="status-picker" data-status-picker>
      <button data-set-status="unknown" class="${st === 'unknown' ? 'on unknown' : ''}">未掌握</button>
      <button data-set-status="fuzzy" class="${st === 'fuzzy' ? 'on fuzzy' : ''}">模糊</button>
      <button data-set-status="mastered" class="${st === 'mastered' ? 'on' : ''}">已掌握</button>
    </div>
    <div class="point-block"><h5>一句话考点</h5><p>${esc(p.one)}</p></div>
    ${p.keys?.length ? `<div class="point-block"><h5>必背</h5><ul>${p.keys.map(k => `<li>${esc(k)}</li>`).join('')}</ul></div>` : ''}
    ${p.trap ? `<div class="point-block trap"><h5>易错 / 陷阱</h5><p>${esc(p.trap)}</p></div>` : ''}
    ${p.mnemonic ? `<div class="point-block mnemonic"><h5>口诀</h5><p>${esc(p.mnemonic)}</p></div>` : ''}
    <div class="point-block"><h5>出处</h5><p>${esc(p.book)}</p></div>
    ${rel.length ? `<div class="point-block"><h5>相关考点</h5><div class="rel-chips">${rel.map(r => `<button class="chip clickable" data-rel="${r.id}">${esc(r.name)}</button>`).join('')}</div></div>` : ''}`,
    actions: `<button class="btn btn-primary btn-sm" data-prac-point="${pid}">${icon('bolt',13)} 刷这个考点</button>
      ${a ? `<button class="btn btn-sm" data-play-audio="${p.audio}">${icon('headphones',13)} ${esc(a.title.slice(0, 14))}…</button>` : ''}
      <button class="btn btn-ghost btn-sm" data-sheet-close>关闭</button>`,
    onMount(root) {
      $$('[data-set-status]', root).forEach(btn => btn.addEventListener('click', () => {
        setStatus(pid, btn.dataset.setStatus);
        closeSheet();
        setTimeout(() => openPointSheet(pid), 50);
        toast(btn.dataset.setStatus === 'mastered' ? '已标记掌握' : btn.dataset.setStatus === 'fuzzy' ? '已标记模糊' : '已重置', 'ok');
      }));
      $$('[data-rel]', root).forEach(btn => btn.addEventListener('click', () => { closeSheet(); setTimeout(() => openPointSheet(btn.dataset.rel), 50); }));
      $('[data-prac-point]', root)?.addEventListener('click', () => { closeSheet(); go('practice', { start: 'point', point: pid }); });
      $('[data-play-audio]', root)?.addEventListener('click', () => { closeSheet(); go('audio', { play: p.audio }); });
    }
  });
}

function checklist() {
  const counts = statusCounts();
  const modules = DB.modules;
  const html = modules.map(m => {
    const all = modulePoints(m.id);
    const pts = all.filter(matchesFilter);
    if (!pts.length) return '';
    const mastered = all.filter(p => getStatus(p.id) === 'mastered').length;
    const open = openModules.has(m.id) || all.some(p => p.priority === 'P0' && getStatus(p.id) !== 'mastered');
    const rows = pts.map(p => {
      const st = getStatus(p.id);
      return `<div class="check-row ${st}" data-row="${p.id}">
        <button class="st" data-cycle="${p.id}" aria-label="切换 ${esc(p.name)} 状态">${icon('check',10)}</button>
        <button class="ct" data-open="${p.id}" style="text-align:left;background:none;border:0;padding:0">
          <b>${esc(p.name)}</b><small>${esc(p.one)}</small>
        </button>
        <span class="badges">${p.priority === 'P0' ? '<span class="chip p0">P0</span>' : ''}<span class="chip ${p.freq === '高频' ? 'high' : p.freq === '中频' ? 'mid' : 'low'}">${esc(p.freq)}</span></span>
      </div>`;
    }).join('');
    return `<details class="mod-acc" data-acc="${m.id}" ${open ? 'open' : ''}>
      <summary><span class="mod-dot" style="background:${m.color};color:${m.color}"></span><b>${esc(m.name)}</b><small>${mastered}/${all.length}</small><span class="chev">${icon('chevron-right',13)}</span></summary>
      <div class="mod-acc-body">${rows}</div>
    </details>`;
  }).join('');
  return `<div class="checklist-head">
    ${ring(counts.total ? counts.mastered / counts.total : 0, { size: 62, stroke: 5, color: 'var(--mint)', label: `${counts.mastered}`, sub: `/${counts.total}` })}
    <div style="flex:1;min-width:150px"><div class="small" style="color:var(--text)">清单掌握度</div><div class="tiny dim">已掌握 ${counts.mastered} · 模糊 ${counts.fuzzy} · 未掌握 ${counts.unknown} · 点状态块循环切换</div></div>
  </div>
  ${html || emptyState('当前筛选下没有考点')}`;
}

export function renderGraph(view, params = {}) {
  if (params.view === 'check') viewMode = 'check';
  if (params.view === 'graph') viewMode = 'graph';
  if (params.filter) filter = params.filter;
  const counts = statusCounts();
  const p0 = DB.points.filter(p => p.priority === 'P0').length;
  const query = searchQuery;
  const results = query ? searchPoints(query) : [];
  view.innerHTML = `
    <div class="page-head">
      <div><h1>知识图谱与清单</h1><p>16 个模块 / 92 个考点。颜色=频率，右下小点=掌握度；P0 是优先突破的 30 个核心点。</p></div>
      <div class="seg">
        <button data-v="graph" class="${viewMode === 'graph' ? 'on' : ''}">${icon('graph',13)} 图谱</button>
        <button data-v="check" class="${viewMode === 'check' ? 'on' : ''}">${icon('list',13)} 清单</button>
      </div>
    </div>
    <div class="graph-toolbar">
      <div class="search-box" style="position:relative">${icon('search',15)}<input class="input" id="graphSearch" placeholder="搜考点：OSPF / 子网 / 零信任…" value="${esc(query)}" autocomplete="off">
        ${results.length ? `<div class="panel" style="position:absolute;left:0;right:0;top:44px;z-index:20;max-height:320px;overflow:auto;padding:5px">${results.map(p => `<button class="check-row" data-result="${p.id}" style="width:100%;text-align:left;border-top:0"><span class="st" style="background:${moduleColor(p.module)}22;border-color:${moduleColor(p.module)}55"></span><span class="ct"><b>${esc(p.name)}</b><small>${esc(p.moduleName)}</small></span><span class="badges"><span class="chip ${p.freq === '高频' ? 'high' : 'mid'}">${esc(p.freq)}</span></span></button>`).join('')}</div>` : ''}
      </div>
      <div class="graph-stats">
        <span>已掌握 <b>${counts.mastered}</b>/92</span>
        <span>P0 <b>${p0}</b></span>
        <span>5月薄弱 <b>${DB.points.filter(p => p.historyWeak).length}</b></span>
        <div class="filter-row">
          <button class="chip ${filter === 'all' ? 'ok' : ''}" data-filter="all">全部</button>
          <button class="chip ${filter === 'p0' ? 'p0' : ''}" data-filter="p0">P0</button>
          <button class="chip ${filter === 'high' ? 'high' : ''}" data-filter="high">高频</button>
          <button class="chip ${filter === 'weak' ? 'weak' : ''}" data-filter="weak">5月薄弱</button>
          <button class="chip ${filter === 'todo' ? 'ok' : ''}" data-filter="todo">未掌握</button>
        </div>
      </div>
    </div>
    ${viewMode === 'graph' ? graphSVG() : checklist()}
    <div class="mt16 panel pad">
      <div class="row between" style="margin-bottom:8px"><h3 style="font-size:12.5px">怎么用这张图</h3><span class="chip">阶段重点</span></div>
      <div class="grid g3" style="gap:8px">
        <div class="memo">${icon('target',15)}<div><b>先 P0</b><p>30 个 P0 覆盖高频和你的历史薄弱点，先把它们刷到 80%+。</p></div></div>
        <div class="memo">${icon('graph',15)}<div><b>看关联</b><p>OSPF → 静态路由 → 案例配置；VLAN → STP → 单臂路由。</p></div></div>
        <div class="memo">${icon('check',15)}<div><b>勾清单</b><p>“模糊”和“未掌握”都会进入弱项抽题；不要全点已掌握。</p></div></div>
      </div>
    </div>`;

  view._cleanup = null;
  $$('.seg button', view).forEach(b => b.addEventListener('click', () => { viewMode = b.dataset.v; renderGraph(view); }));
  $$('[data-filter]', view).forEach(b => b.addEventListener('click', () => { filter = b.dataset.filter; renderGraph(view); }));
  $$('.g-node', view).forEach(node => {
    node.addEventListener('click', () => moduleSheet(node.dataset.module));
    node.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); moduleSheet(node.dataset.module); } });
  });
  $$('[data-cycle]', view).forEach(btn => btn.addEventListener('click', e => {
    e.stopPropagation();
    const pid = btn.dataset.cycle;
    const cur = getStatus(pid);
    setStatus(pid, cur === 'unknown' ? 'fuzzy' : cur === 'fuzzy' ? 'mastered' : 'unknown');
    renderGraph(view);
  }));
  $$('[data-open]', view).forEach(btn => btn.addEventListener('click', () => openPointSheet(btn.dataset.open)));
  $$('[data-result]', view).forEach(btn => btn.addEventListener('click', () => { closeSheet(); openPointSheet(btn.dataset.result); }));
  $$('.mod-acc', view).forEach(d => d.addEventListener('toggle', () => {
    if (d.open) openModules.add(d.dataset.acc); else openModules.delete(d.dataset.acc);
  }));
  const input = $('#graphSearch', view);
  if (input) {
    input.addEventListener('input', () => {
      searchQuery = input.value;
      const pos = input.selectionStart;
      renderGraph(view);
      const el = $('#graphSearch', view);
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    });
  }
  if (params.point) setTimeout(() => openPointSheet(params.point), 80);
  else if (params.module) setTimeout(() => moduleSheet(params.module), 80);
}
