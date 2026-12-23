// 全真模拟：真倒计时到点自动交卷、sessionStorage 断点续考、严格评分与完整逐空复盘
import { DB } from '../data.js';
import { S, mutate, recordExamAttempts } from '../store.js';
import { $, $$, esc, icon, ring, bar, toast, confirmDialog, fmtDur, fmtDate, levelOf } from '../ui.js';
import { go } from '../nav.js';
import { buildPaper1, remainingSec, formatClock, caseFullScore, serializeExamSession, parseExamSession, optionAnswerKey, encodeOptionAnswer, decodeOptionAnswer } from '../core/exam-core.js';
import { scorePaper2, passRatioOk } from '../core/grading.js';

const P2_IDS = ['CASE-D21-1', 'CASE-D21-2', 'CASE-D21-3', 'CASE-D21-4'];
const SS_KEY = 'wg-exam-session-v1';
const LIMITS = { p1: 120 * 60, p2: 120 * 60, demo: 60 * 60 };

let E = null;
let timerId = null;
let busySubmit = false;


function persistSession() {
  if (!E) return;
  try { sessionStorage.setItem(SS_KEY, serializeExamSession(E)); } catch {}
}
function clearSession() {
  try { sessionStorage.removeItem(SS_KEY); } catch {}
}
function readSavedSession() {
  try { return parseExamSession(sessionStorage.getItem(SS_KEY)); } catch { return null; }
}
function stopTimer() {
  if (timerId) clearInterval(timerId);
  timerId = null;
}
function curLeft() {
  return E ? remainingSec(E.startedAt, E.limitSec, Date.now()) : 0;
}

function bindExamTimer(view, onExpire) {
  stopTimer();
  const renderTick = () => {
    if (!E) return;
    const left = curLeft();
    const t = $('#examTimer', view);
    if (t) {
      t.textContent = formatClock(left);
      t.style.color = left <= 300 ? 'var(--red)' : '';
    }
    if (left <= 0 && !busySubmit) {
      busySubmit = true;
      onExpire();
    }
  };
  renderTick();
  timerId = setInterval(renderTick, 1000);
}

function renderOpts(q, chosen, keyPrefix = '') {
  return q.options.map((o, i) => {
    const L = 'ABCD'[i] || 'E';
    return `<button class="opt ${chosen === L ? 'selected' : ''}" data-ans="${encodeOptionAnswer(keyPrefix, L)}"><span class="letter">${L}</span><span>${esc(o)}</span></button>`;
  }).join('');
}

function mcqScreen(s) {
  const q = s.q; const chosen = E.answers[q.id];
  return `<div class="exam-screen-head"><span class="chip">第 ${E.idx + 1} / ${E.screens.length} 屏</span><span class="chip ${q.freq === '高频' ? 'high' : 'mid'}">${esc(q.freq || '')}</span><span class="chip">${esc(DB.moduleMap[q.module]?.short || '')}</span></div>
    <div class="q-stem">${esc(q.stem)}</div>
    <div class="opt-list">${renderOpts(q, chosen, optionAnswerKey(q.id))}</div>`;
}

function scenarioScreen(s) {
  const q = s.q;
  return `<div class="exam-screen-head"><span class="chip">第 ${E.idx + 1} / ${E.screens.length} 屏</span><span class="chip high">材料 · ${q.blanks.length} 小问</span></div>
    <div class="exam-material">${esc(q.material)}</div>
    ${q.blanks.map((b, i) => {
      const key = optionAnswerKey(q.id, i); const chosen = E.answers[key];
      return `<div class="exam-sub"><div class="exam-sub-label">${esc(b.label)}</div><div class="opt-list">${b.options.map((o, oi) => `<button class="opt ${chosen === 'ABCD'[oi] ? 'selected' : ''}" data-ans="${encodeOptionAnswer(key, 'ABCD'[oi])}"><span class="letter">${'ABCD'[oi]}</span><span>${esc(o)}</span></button>`).join('')}</div></div>`;
    }).join('')}`;
}

function clozeScreen(s) {
  const q = s.q;
  return `<div class="exam-screen-head"><span class="chip">第 ${E.idx + 1} / ${E.screens.length} 屏</span><span class="chip high">英语完形 · ${q.blanks.length} 空</span></div>
    <div class="exam-material en">${esc(q.passage)}</div>
    ${q.blanks.map((b, i) => {
      const key = optionAnswerKey(q.id, i); const chosen = E.answers[key];
      return `<div class="exam-sub"><div class="exam-sub-label">(${b.n || i + 1}) 第 ${i + 1} 空</div><div class="opt-list">${b.options.map((o, oi) => `<button class="opt ${chosen === 'ABCD'[oi] ? 'selected' : ''}" data-ans="${encodeOptionAnswer(key, 'ABCD'[oi])}"><span class="letter">${'ABCD'[oi]}</span><span>${esc(o)}</span></button>`).join('')}</div></div>`;
    }).join('')}`;
}

function isScreenAnswered(s) {
  if (s.kind === 'mcq') return !!E.answers[s.q.id];
  return (s.q.blanks || []).every((b, i) => !!E.answers[optionAnswerKey(s.q.id, i)]);
}

function renderPaper1(view) {
  if (!E || !E.screens.length) return renderExamIntro(view);
  const s = E.screens[E.idx];
  const answered = Object.keys(E.answers).length;
  const totalBlanks = E.screens.reduce((a, x) => a + (x.kind === 'mcq' ? 1 : (x.q.blanks?.length || 0)), 0);
  view.innerHTML = `<div class="page-head">
    <div><h1>科一全真模拟</h1><p>共 ${totalBlanks} 空（正式单选 + 材料多小问 + 英语完形，不含速记卡与科二题）。限时 ${Math.round(E.limitSec / 60)} 分钟，到时自动交卷；刷新可续考。</p></div>
    <div class="timer">${icon('clock',14)}<span class="tiny dim">剩余</span><span id="examTimer">${formatClock(curLeft())}</span></div>
  </div>
  <div class="diag-paper">
    <div class="diag-head"><span class="chip">${answered} 空已答</span><span class="chip">${esc(DB.moduleMap[s.q.module]?.name || '')}</span></div>
    <div class="diag-q">${s.kind === 'mcq' ? mcqScreen(s) : s.kind === 'scenario' ? scenarioScreen(s) : clozeScreen(s)}</div>
    <div class="diag-nav">
      <button class="btn btn-sm" data-prev ${E.idx === 0 ? 'disabled' : ''}>${icon('arrow-left',13)} 上一屏</button>
      <div class="palette">${E.screens.map((x, i) => `<button class="${isScreenAnswered(x) ? 'done' : ''} ${i === E.idx ? 'cur' : ''}" data-jump="${i}">${i + 1}</button>`).join('')}</div>
      <button class="btn btn-primary btn-sm" data-next>${E.idx === E.screens.length - 1 ? '已到最后一屏' : '下一屏'} ${icon('arrow-right',13)}</button>
    </div>
  </div>
  <div class="diag-footer">
    <div class="row wrap">
      <button class="btn btn-ghost btn-sm" data-exit>${icon('x',13)} 放弃本次</button>
      <button class="btn btn-amber btn-sm" data-submit-paper>交卷</button>
    </div>
    <span class="tiny dim">答题卡 1–${E.screens.length} 屏，可任意跳转；随时点「交卷」。</span>
  </div>`;
  view._cleanup = () => stopTimer();

  $$('[data-ans]', view).forEach(b => b.addEventListener('click', () => {
    const { key, letter } = decodeOptionAnswer(b.dataset.ans);
    E.answers[key] = letter;
    $$('[data-ans]', view).forEach(x => {
      const dx = decodeOptionAnswer(x.dataset.ans);
      if (dx.key === key) x.classList.toggle('selected', dx.letter === letter);
    });
    persistSession();
  }));
  $('[data-prev]', view)?.addEventListener('click', () => { if (E.idx > 0) { E.idx--; persistSession(); renderPaper1(view); } });
  $('[data-next]', view)?.addEventListener('click', () => { if (E.idx < E.screens.length - 1) { E.idx++; persistSession(); renderPaper1(view); } });
  $$('[data-jump]', view).forEach(b => b.addEventListener('click', () => { E.idx = Number(b.dataset.jump); persistSession(); renderPaper1(view); }));
  $('[data-submit-paper]', view)?.addEventListener('click', () => submitPaper1(view, false));
  $('[data-exit]', view)?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: '放弃本次模拟？', body: '会清除本次未交卷的作答进度（已交卷的历史成绩不受影响）。', okText: '放弃并退出', danger: true });
    if (ok) { stopTimer(); clearSession(); E = null; renderExamIntro(view); }
  });
  bindExamTimer(view, () => submitPaper1(view, true));
}

async function submitPaper1(view, auto = false) {
  if (!E || busySubmit && !auto) return;
  busySubmit = true;
  const unanswered = E.screens.filter(s => !isScreenAnswered(s)).length;
  if (!auto && unanswered) {
    const ok = await confirmDialog({ title: `还有 ${unanswered} 屏未答完`, body: '未答按错处理，确定交卷？', okText: '仍然交卷', danger: true });
    if (!ok) { busySubmit = false; return; }
  }
  stopTimer();
  const screens = E.screens, answers = E.answers, startedAt = E.startedAt;
  let correct = 0, total = 0;
  const mods = new Map(), types = new Map(), wrong = [], mcqAttempts = [];
  const bump = (map, key, ok, name) => {
    if (!map.has(key)) map.set(key, { id: key, name: name || key, correct: 0, total: 0 });
    const m = map.get(key); m.total++; if (ok) m.correct++;
  };
  for (const s of screens) {
    if (s.kind === 'mcq') {
      const q = s.q; total++;
      const ok = answers[q.id] === q.answer;
      if (ok) correct++;
      else {
        const ci = 'ABCD'.indexOf(q.answer);
        const ui = 'ABCD'.indexOf(answers[q.id] || '');
        wrong.push({
          id: q.id, stem: q.stem, point: q.point,
          chosen: answers[q.id] || '未答', answer: q.answer,
          chosenText: ui >= 0 ? q.options[ui] : '未作答',
          answerText: ci >= 0 ? q.options[ci] : '',
          analysis: q.analysis || '',
        });
      }
      mcqAttempts.push({ q, ok });
      bump(mods, q.module, ok, DB.moduleMap[q.module]?.name);
      bump(types, '四选一', ok);
    } else if (s.kind === 'scenario') {
      const q = s.q;
      (q.blanks || []).forEach((b, i) => {
        total++;
        const ok = answers[optionAnswerKey(q.id, i)] === b.answer;
        if (ok) correct++;
        bump(mods, q.module || 'M-NET', ok, DB.moduleMap[q.module]?.name);
        bump(types, '材料多小问', ok);
      });
    } else {
      const q = s.q;
      (q.blanks || []).forEach((b, i) => {
        total++;
        const ok = answers[optionAnswerKey(q.id, i)] === b.answer;
        if (ok) correct++;
        bump(mods, 'M-ENG', ok, '专业英语');
        bump(types, '英语完形', ok);
      });
    }
  }
  const result = {
    id: `${Date.now()}-p1-${Math.floor(Math.random() * 1e4)}`, date: new Date().toISOString(), mode: 'p1', subject: 1,
    auto, score: correct, full: total, correct, total,
    modules: Array.from(mods.values()).map(m => ({ ...m, pct: m.total ? m.correct / m.total : 0 })),
    types: Array.from(types.values()).map(t => ({ ...t, pct: t.total ? t.correct / t.total : 0 })),
    wrong, elapsed: Math.round((Date.now() - startedAt) / 1000),
  };
  mutate(st => { st.examHistory = [result, ...(st.examHistory || [])]; });
  recordExamAttempts(mcqAttempts);
  clearSession(); E = null; busySubmit = false;
  renderExamResult(view, result);
  toast(auto ? '时间到，已自动交卷' : '科一已交卷', auto ? 'warn' : 'ok');
}

/* ---------------- 科二渲染 ---------------- */
function codeInputs(code, keyPrefix) {
  let i = 0;
  return esc(code).replace(/____/g, () => {
    const key = `${keyPrefix}:${i}`;
    const val = E.answers[key] || '';
    i++;
    return `<input class="blank-input" data-blank="${esc(key)}" value="${esc(val)}" spellcheck="false" autocomplete="off">`;
  });
}

function renderSub(caseId, s) {
  const kp = `${caseId}:${s.n}`;
  const head = `<div class="exam-sub-head"><b>第 ${s.n} 问</b><span class="chip">${esc(s.type)}</span><span class="chip">${s.score || 0} 分</span></div><p class="exam-prompt">${esc(s.prompt || '')}</p>`;
  if (s.type === 'cli-blank') return head + `<pre class="exam-code">${codeInputs(s.code, kp)}</pre>`;
  if (s.type === 'param-blank') return head + `<pre class="exam-code">${codeInputs(s.template, kp)}</pre>`;
  if (s.type === 'pool-choice') {
    const pool = Object.entries(s.pool || {}).map(([k, v]) => `<span class="pool-item"><b>${esc(k)}</b> ${esc(v)}</span>`).join('');
    return head + `<div class="exam-pool">${pool}</div>` + s.blanks.map((b, i) => {
      const key = `${kp}:${i}`; const val = E.answers[key] || '';
      return `<div class="exam-sub-line"><span>${esc(b.label)}</span><select class="input blank-select" data-blank="${esc(key)}"><option value="">--</option>${Object.keys(s.pool || {}).map(k => `<option value="${esc(k)}" ${val === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></div>`;
    }).join('');
  }
  if (s.type === 'calc') {
    const key = `${kp}:c`; const val = E.answers[key] || '';
    return head + (s.given ? `<div class="exam-material">${esc(s.given)}</div>` : '') + `<div class="exam-sub-line"><span>作答</span><input class="input blank-input-lg" data-blank="${esc(key)}" value="${esc(val)}" placeholder="填精确结果"></div>`;
  }
  if (s.type === 'essay' || s.type === 'topology-q') {
    const key = `${kp}:e`; const val = E.answers[key] || '';
    return head + `<textarea class="input code-input" data-blank="${esc(key)}" placeholder="闭卷分点作答，每点一行（作答时不显示关键词提示）">${esc(val)}</textarea>`;
  }
  if (s.type === 'errfix') {
    const key = `${kp}:e`; const val = E.answers[key] || '';
    return head + `<pre class="exam-code">${esc(s.code || '')}</pre><textarea class="input code-input" data-blank="${esc(key)}" placeholder="指出具体错误位置并改正，一行一处">${esc(val)}</textarea>`;
  }
  if (s.type === 'order') {
    return head + `<div class="exam-order">${(s.shuffled || []).map((item, i) => {
      const key = `${kp}:o${i}`; const val = E.answers[key] || '';
      return `<div class="exam-sub-line"><span>${esc(item)}</span><select class="input blank-select" data-blank="${esc(key)}"><option value="">序</option>${s.items.map((_, n) => `<option value="${n + 1}" ${Number(val) === n + 1 ? 'selected' : ''}>${n + 1}</option>`).join('')}</select></div>`;
    }).join('')}</div>`;
  }
  if (s.type === 'compare') {
    return head + `<div class="exam-compare">${(s.rows || []).map(row => `<div class="exam-compare-row"><b>${esc(row)}</b>${(s.cols || []).map((col, ci) => {
      const key = `${kp}:t${row}:${ci}`; const val = E.answers[key] || '';
      return `<label class="exam-cell"><small>${esc(col)}</small><input class="input" data-blank="${esc(key)}" value="${esc(val)}"></label>`;
    }).join('')}</div>`).join('')}</div>`;
  }
  if (s.type === 'design') {
    return head + (s.requirement ? `<div class="exam-material">${esc(s.requirement)}</div>` : '') + (s.fields || []).map((f, i) => {
      const key = `${kp}:d${i}`; const val = E.answers[key] || '';
      return `<div class="exam-sub-line"><span>${esc(f.label)}</span><input class="input blank-input-lg" data-blank="${esc(key)}" value="${esc(val)}"></div>`;
    }).join('');
  }
  return head;
}

function renderPaper2(view) {
  if (!E || !E.caseMothers.length) return renderExamIntro(view);
  const c = E.caseMothers[E.idx];
  const cmTotal = E.caseMothers.reduce((a, x) => a + caseFullScore(x), 0);
  view.innerHTML = `<div class="page-head">
    <div><h1>${E.mode === 'demo' ? '十类小问演示' : '科二全真模拟'}</h1><p>${E.caseMothers.length} 道案例大题，共 ${cmTotal} 分，限时 ${Math.round(E.limitSec / 60)} 分钟，到时自动交卷。含配置填空、参数填空、备选池、计算、简答、改错、排序、对比、规划。</p></div>
    <div class="timer">${icon('clock',14)}<span class="tiny dim">剩余</span><span id="examTimer">${formatClock(curLeft())}</span></div>
  </div>
  <div class="diag-paper">
    <div class="diag-head"><span class="chip">第 ${E.idx + 1} / ${E.caseMothers.length} 题</span><span class="chip high">${esc(c.id)}</span><span class="chip">${caseFullScore(c)} 分</span></div>
    <div class="diag-q">
      <div class="exam-material">${esc(c.background || '')}</div>
      ${(c.subquestions || []).map(s => renderSub(c.id, s)).join('')}
    </div>
    <div class="diag-nav">
      <button class="btn btn-sm" data-prev ${E.idx === 0 ? 'disabled' : ''}>${icon('arrow-left',13)} 上一题</button>
      <button class="btn btn-primary btn-sm" data-next>${E.idx < E.caseMothers.length - 1 ? '下一题' : '最后一题'} ${icon('arrow-right',13)}</button>
    </div>
  </div>
  <div class="diag-footer">
    <div class="row wrap">
      <button class="btn btn-ghost btn-sm" data-exit>${icon('x',13)} 放弃本次</button>
      <button class="btn btn-amber btn-sm" data-submit-paper>交卷</button>
    </div>
    <span class="tiny dim">输入即时自动保存，刷新可续考；评分按精确空位与关键词组计。</span>
  </div>`;
  view._cleanup = () => stopTimer();

  $$('[data-blank]', view).forEach(inp => {
    const ev = inp.tagName === 'SELECT' ? 'change' : 'input';
    inp.addEventListener(ev, () => { E.answers[inp.dataset.blank] = inp.value; persistSession(); });
  });
  $('[data-prev]', view)?.addEventListener('click', () => { if (E.idx > 0) { E.idx--; persistSession(); renderPaper2(view); } });
  $('[data-next]', view)?.addEventListener('click', () => { if (E.idx < E.caseMothers.length - 1) { E.idx++; persistSession(); renderPaper2(view); } });
  $('[data-submit-paper]', view)?.addEventListener('click', () => submitPaper2(view, false));
  $('[data-exit]', view)?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: '放弃本次模拟？', body: '会清除本次未交卷的作答进度。', okText: '放弃并退出', danger: true });
    if (ok) { stopTimer(); clearSession(); E = null; renderExamIntro(view); }
  });
  bindExamTimer(view, () => submitPaper2(view, true));
}

async function submitPaper2(view, auto = false) {
  if (!E || busySubmit && !auto) return;
  busySubmit = true;
  if (!auto) {
    const ok = await confirmDialog({ title: '交卷？', body: '交卷后显示逐问得分和参考答案要点。', okText: '交卷' });
    if (!ok) { busySubmit = false; return; }
  }
  stopTimer();
  const r = scorePaper2(E.caseMothers, E.answers);
  const mode = E.mode;
  const result = {
    id: `${Date.now()}-p2-${Math.floor(Math.random() * 1e4)}`, date: new Date().toISOString(),
    mode: mode === 'demo' ? 'p2' : mode, kind: mode === 'demo' ? 'demo' : 'p2', subject: 2,
    auto, score: r.got, full: r.max, cases: r.cases,
    elapsed: Math.round((Date.now() - E.startedAt) / 1000),
  };
  mutate(st => { st.examHistory = [result, ...(st.examHistory || [])]; });
  clearSession(); E = null; busySubmit = false;
  renderExamResult(view, result);
  toast(auto ? '时间到，已自动交卷' : '科二已交卷', auto ? 'warn' : 'ok');
}

/* ---------------- 结果与入口 ---------------- */
function renderExamResult(view, r) {
  const pct = r.full ? r.score / r.full : 0;
  const lv = levelOf(pct);
  const pass = passRatioOk(r.score, r.full);
  const passPts = Math.ceil(r.full * 45 / 75 * 10) / 10;
  const titleName = r.subject === 1 ? '科一模拟成绩' : (r.kind === 'demo' ? '十类小问演示成绩' : '科二模拟成绩');
  const countLabel = r.subject === 1 ? `${r.full} 空` : (r.kind === 'demo' ? '1 个综合演示案例' : '4 道案例');
  view.innerHTML = `<div class="page-head"><div><h1>${titleName}</h1><p>${fmtDur(r.elapsed)} · ${countLabel}${r.auto ? ' · 到时自动交卷' : ''} · 参考过线线 ${passPts}/${r.full}</p></div><span class="chip ${pass ? 'ok' : 'p0'}">${Math.round(r.score * 10) / 10} / ${r.full}</span></div>
  <div class="panel score-hero panel-glow">${ring(pct, { size: 118, stroke: 8, color: lv.color, label: `${Math.round(r.score)}`, sub: `/${r.full}` })}<div><h2>${pass ? `达到 ${passPts} 分参考线` : `未到 ${passPts} 分参考线`}</h2><p class="small dim">${r.full !== 75 ? '本卷满分非 75 分，过线按正式考试 45/75（60%）等比例折算。' : '按 75 分制 45 分过线判定。'}</p><div class="row wrap mt12"><button class="btn btn-primary btn-sm" data-wrong-go>去刷错题</button><button class="btn btn-sm" data-again>再考一次（重新抽题/清空重答）</button><button class="btn btn-ghost btn-sm" data-back>返回模拟首页</button></div></div></div>
  ${r.subject === 1 ? `<div class="panel pad mt16"><h3 style="font-size:13px;margin-bottom:8px">模块拆解</h3><div class="module-bars">${(r.modules || []).map(m => `<div class="module-bar-row"><span class="mn">${esc(m.name || m.id)}</span>${bar(m.pct, levelOf(m.pct).cls)}<b>${m.correct}/${m.total}</b></div>`).join('')}</div></div>` : ''}
  ${r.subject === 1 && (r.wrong || []).length ? `<div class="panel pad mt16"><h3 style="font-size:13px;margin-bottom:8px">答错题目回顾（共 ${r.wrong.length} 题）</h3><div class="wrong-list">${r.wrong.map(w => `<div class="point-block" style="margin-top:8px">
    <p style="font-weight:600;color:var(--text)">${esc(w.stem)}</p>
    <p class="tiny" style="margin-top:4px">你的答案：<span style="color:var(--red)">${esc(w.chosen)}${w.chosenText ? ' · ' + esc(w.chosenText) : ''}</span>　正确答案：<span style="color:var(--mint)">${esc(w.answer)}${w.answerText ? ' · ' + esc(w.answerText) : ''}</span></p>
    ${w.analysis ? `<p class="tiny dim" style="margin-top:4px">解析：${esc(w.analysis)}</p>` : ''}
  </div>`).join('')}</div></div>` : ''}
  ${r.subject === 2 ? `<div class="panel pad mt16"><h3 style="font-size:13px;margin-bottom:8px">逐案例逐空明细</h3><div class="token-list">${(r.cases || []).map(c => `<div style="margin-top:10px"><b style="font-size:13px">${esc(c.id)} · ${c.score}/${c.full}</b>${c.subs.map(s => `<div style="margin-top:8px"><div class="token-row ${s.got >= s.max * 0.8 ? 'ok' : 'bad'}">${icon(s.got >= s.max ? 'check' : 'x',13)}<span>第${s.n}问 ${esc(s.type)} · ${s.got}/${s.max} 分</span></div><div class="tiny dim" style="margin:2px 0 4px 20px">${esc(s.prompt || '')}</div>${s.detail.map(d => `<div class="token-row ${d.ok ? 'ok' : 'bad'}" style="font-size:11px"><span class="tiny">${d.ok ? '✓' : '✗'} ${esc(d.label)}：你的「${esc(d.got || '空')}」 / 参考「${esc(d.expected || '')}」</span></div>`).join('')}</div>`).join('')}</div>`).join('')}</div></div>` : ''}
  <p class="tiny dim mt12">模拟卷为题型对齐练习，不是官方真题；评分对命令/参数/计算按精确值与等价写法判定，简答按关键词组命中给分，主观题最终以阅卷标准为准。</p>`;
  view._cleanup = null;
  $('[data-back]', view)?.addEventListener('click', () => renderExamIntro(view));
  $('[data-again]', view)?.addEventListener('click', () => start(r.subject === 1 ? 'p1' : (r.kind === 'demo' ? 'demo' : 'p2'), view));
  $('[data-wrong-go]', view)?.addEventListener('click', () => go('practice', { start: 'wrong' }));
}

function start(mode, view) {
  stopTimer();
  clearSession();
  busySubmit = false;
  if (mode === 'p1') {
    const qs = buildPaper1(DB.mcq, DB.scenarios, DB.clozes);
    E = { mode, screens: qs.map(q => ({ kind: q.kind === 'mcq' ? 'mcq' : q.kind, q, blanks: q.blanks || [] })), caseMothers: [], idx: 0, answers: {}, startedAt: Date.now(), limitSec: LIMITS.p1 };
  } else {
    const ids = mode === 'demo' ? ['CASE-DEMO-10'] : P2_IDS;
    const cases = ids.map(id => DB.caseMothers.find(c => c.id === id)).filter(Boolean);
    E = { mode, screens: [], caseMothers: cases, idx: 0, answers: {}, startedAt: Date.now(), limitSec: LIMITS[mode] || LIMITS.p2 };
  }
  persistSession();
  if (E.mode === 'p1') renderPaper1(view); else renderPaper2(view);
}

function renderExamIntro(view) {
  stopTimer();
  clearSession();
  E = null;
  busySubmit = false;
  const hist = (S.state.examHistory || []).slice(0, 10);
  const p1Count = DB.mcq.filter(q => q.subject !== 2).length;
  const demoCase = DB.caseMothers.find(c => c.id === 'CASE-DEMO-10');
  const demoFull = demoCase ? caseFullScore(demoCase) : 40;
  view.innerHTML = `<div class="page-head">
    <div><h1>全真模拟</h1><p>科一 75 空（64 道科一正式单选 + 材料 6 空 + 英语完形 5 空，科一单选池共 ${p1Count} 道随机抽题）；科二 4 道案例（固定母题，考后自评逐空复盘）。</p></div>
    <span class="chip high">真倒计时 · 刷新续考</span>
  </div>
  <div class="grid g2">
    <div class="diag-option featured">
      <span class="chip ok">科一</span><h3>基础知识 · 75 空 / 120 分钟</h3>
      <p>从 ${p1Count} 道科一正式四选一按模块配额抽 64 题，加材料多小问与英语完形。到时自动交卷，退出需确认，刷新自动恢复同一份卷。</p>
      <div class="meta"><span>${icon('clock',12)} 建议 90~100 分钟</span><span>${icon('target',12)} 75 分</span></div>
      <button class="btn btn-primary btn-block" data-start="p1">开始科一模拟</button>
    </div>
    <div class="diag-option featured">
      <span class="chip ok">科二</span><h3>应用技术 · 4 案例 / 120 分钟</h3>
      <p>规划设计、网络安全、OSPF 配置、AAA 认证 4 道固定母题，共 75 分。含配置填空、参数、备选池、计算、简答、排障、排序、对比、设计。</p>
      <div class="meta"><span>${icon('clock',12)} 建议 110~120 分钟</span><span>${icon('target',12)} 75 分</span></div>
      <button class="btn btn-primary btn-block" data-start="p2">开始科二模拟</button>
    </div>
  </div>
  <div class="panel pad mt12">
    <div class="row between" style="margin-bottom:6px"><h3 style="font-size:13px">十类小问演示</h3><span class="chip">${demoFull} 分</span></div>
    <p class="tiny dim" style="margin-bottom:8px">一个综合案例把 10 类小问全部走一遍，限时 60 分钟，满分 ${demoFull} 分（过线参考线按 60% 折算）。</p>
    <button class="btn btn-sm" data-start="demo">${icon('terminal',13)} 打开十类小问演示</button>
  </div>
  ${hist.length ? `<div class="section-title"><h2>模拟记录</h2><span class="hint">最近 ${Math.min(10, hist.length)} 次</span></div><div class="panel pad"><div class="diag-history">${hist.map(h => {
    const pass = passRatioOk(h.score, h.full);
    return `<div class="hist-row"><span>${fmtDate(Date.parse(h.date))} · ${h.subject === 1 ? '科一' : (h.kind === 'demo' ? '演示' : '科二')}${h.auto ? '（到时交卷）' : ''}</span><b style="color:${pass ? 'var(--mint)' : 'var(--red)'}">${h.score}/${h.full}</b><span class="chip">${pass ? '达参考线' : '未达'}</span></div>`;
  }).join('')}</div></div>` : ''}
  <div class="panel pad mt16"><div class="row" style="gap:10px;align-items:flex-start">${icon('info',16)}<div class="small dim">说明：科二 4 道母题固定不变，二刷会受记忆影响，分数用于找没写出的空，不等于真实新题得分；科一每次随机抽题但题池有限，间隔复习后再测更有参考价值。</div></div></div>`;
  view._cleanup = null;
  $$('[data-start]', view).forEach(b => b.addEventListener('click', () => start(b.dataset.start, view)));
}

export function renderExam(view, params = {}) {
  if (params.start === 'p1' || params.start === 'p2' || params.start === 'demo') { start(params.start, view); return; }
  const saved = readSavedSession();
  if (saved) {
    E = saved;
    busySubmit = false;
    if (curLeft() <= 0) {
      busySubmit = true;
      if (E.mode === 'p1') submitPaper1(view, true); else submitPaper2(view, true);
      return;
    }
    if (E.mode === 'p1') renderPaper1(view); else renderPaper2(view);
    return;
  }
  renderExamIntro(view);
}
