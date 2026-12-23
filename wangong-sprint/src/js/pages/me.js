// 同步与设置：跨设备状态、考期配置、考后真实成绩复盘、多路径可靠备份
import { DB } from '../data.js';
import {
  S, SYNC, stats, ensureCode, mutate, connectCode, pushCloud, pullCloud,
  exportState, importState, resetProgress, setSetting, subscribe,
  saveRealExam, effectiveExamTs,
} from '../store.js';
import { $, $$, esc, icon, ring, openSheet, toast, confirmDialog, copyText, saveBackup, fmtDate, displayCode, normalizeCode, scoreBand } from '../ui.js';
import { go } from '../nav.js';

function toLocalInputValue(ts) {
  const d = new Date(ts);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function toLocalDateStr(ts) {
  return toLocalInputValue(ts).slice(0, 10);
}

function syncStatusText() {
  if (SYNC.status === 'ok') return `已同步 · ${fmtDate(SYNC.lastSync || S.state.lastSync)}`;
  if (SYNC.status === 'busy') return '同步中…';
  if (SYNC.status === 'err') return `同步异常：${SYNC.lastError ? SYNC.lastError + ' · ' : ''}${SYNC.text}`;
  return '本地模式 · 数据只在这台设备';
}

function syncBlock() {
  const code = ensureCode();
  const online = SYNC.status === 'ok';
  const inIframe = typeof window !== 'undefined' && window.self !== window.top;
  return `<div class="sync-card">
    ${inIframe ? `<div class="panel pad mb12" style="border-color:rgba(255,180,84,.45);background:rgba(255,180,84,.07)">
      <b style="color:var(--amber);font-size:12px">你正在内嵌预览窗口中</b>
      <p class="small dim" style="margin-top:4px">内嵌预览容器的数据可能只留在当前容器内、云端同步和浏览器下载都可能受限。请用 Chrome/Edge 直接打开站点网址使用同步；或在本页下方点「复制备份 JSON」/文本框手动复制留底。</p>
    </div>` : ''}
    <div class="row between"><div><h3 style="font-size:14px">跨设备同步</h3><p class="tiny dim" style="margin-top:2px">手机和电脑输入同一个同步码自动合并：闭卷最佳、错题删除和计划勾选都按事件/时间戳收敛，不会互相复活旧状态。</p></div><span class="sync-status ${online ? 'ok' : SYNC.status === 'err' ? 'err' : ''}" id="meSyncStatus"><span class="dot"></span>${esc(syncStatusText())}</span></div>
    <div class="sync-code"><code id="myCode">${esc(displayCode(code))}</code><button class="btn btn-sm" data-copy-code>${icon('copy',13)} 复制</button><button class="btn btn-sm" data-sync-now>${icon('sync',13)} 立即同步</button><button class="btn btn-sm" data-pull-now>拉取云端</button></div>
    <div class="field-label" style="margin-top:8px">在另一台设备输入同步码</div>
    <div class="row" style="gap:6px;flex-wrap:wrap"><input class="input" id="connectInput" placeholder="例如 AB12-CD34-EF56" autocomplete="off" style="flex:1;min-width:180px;text-transform:uppercase"><button class="btn btn-amber btn-sm" data-connect>${icon('link',13)} 连接</button></div>
    <div class="sync-actions">
      <label class="settings-row" style="border:0;padding:4px 0;flex:1"><span><b style="font-size:11px">自动同步</b><p>答题/勾选后约 2 秒自动上传</p></span><span class="switch"><input type="checkbox" id="autoSync" ${S.state.autoSync ? 'checked' : ''}><span></span></span></label>
    </div>
    <p class="tiny dim" style="margin-top:6px">同步码是访问凭证（12 位随机字符），别公开；连接前会自动在本机留一份合并前快照。网页关闭后浏览器不再跑定时器。</p>
  </div>`;
}

function statsBlock() {
  const st = stats();
  return `<div class="practice-stats">
    <div class="pstat"><b>${st.attempted}</b><span>练过题数</span></div>
    <div class="pstat"><b style="color:${st.accuracy >= .7 ? 'var(--mint)' : st.accuracy >= .5 ? 'var(--amber)' : 'var(--red)'}">${Math.round(st.accuracy * 100)}%</b><span>累计正确率</span></div>
    <div class="pstat"><b>${st.mastered}<span class="dim" style="font-size:10px">/${st.totalPoints || DB.points.length}</span></b><span>清单已掌握</span></div>
    <div class="pstat"><b>${st.wrong}</b><span>错题本</span></div>
  </div>`;
}

function historyBlock() {
  const h = S.state.diagHistory || [];
  if (!h.length) return `<div class="panel pad"><div class="row between"><h3 style="font-size:13px">诊断记录</h3><button class="link-btn" data-go="diagnostic">去诊断 ${icon('chevron-right',12)}</button></div><p class="small dim mt8">还没有记录。先做快速摸底。</p></div>`;
  return `<div class="panel pad">
    <div class="row between" style="margin-bottom:8px"><h3 style="font-size:13px">诊断记录</h3><button class="link-btn" data-go="diagnostic">去诊断 ${icon('chevron-right',12)}</button></div>
    <div class="diag-history">${h.slice(0, 6).map(d => {
      const pct = d.total ? d.correct / d.total : 0;
      const band = scoreBand(pct);
      return `<div class="hist-row"><span>${fmtDate(Date.parse(d.date))} · ${d.total}题</span><b style="color:${band.color}">${d.correct}/${d.total} · ${Math.round(d.score)}/75</b><span class="chip" style="color:${band.color};border-color:${band.color}44">${band.label}</span></div>`;
    }).join('')}</div>
    ${S.state.configDiag ? `<div class="hist-row mt8"><span>科二配置 · ${fmtDate(S.state.configDiag.ts)}</span><b>闭卷 ${S.state.configDiag.closedPassed ?? S.state.configDiag.passed}/${S.state.configDiag.closedTotal ?? S.state.configDiag.total}</b><span class="chip ${(S.state.configDiag.closedPct ?? S.state.configDiag.pct) >= .6 ? 'ok' : 'p0'}">${Math.round((S.state.configDiag.closedPct ?? S.state.configDiag.pct) * 100)}%</span></div>` : ''}
  </div>`;
}

function realExamBlock() {
  const re = S.state.realExam || {};
  const defaultExamDate = re.examDate || toLocalDateStr(effectiveExamTs(S.state.settings, DB.examTs) - 1);
  const hist = S.state.realExamHistory || [];
  return `<div class="panel pad" id="realExamPanel">
    <div class="row between" style="margin-bottom:8px"><h3 style="font-size:14px">考后真实成绩与复盘</h3><span class="chip ok">纳入云同步与备份</span></div>
    <p class="tiny dim" style="margin-bottom:10px">录入真实机考分数（45/75 过线、单科不保留），与模拟估分分开保存，用来检验这套训练到底有没有用。</p>
    <div class="settings-row"><span><b style="font-size:12px">参加了本场考试</b><p>未参加可取消勾选并保存缺考记录</p></span><span class="switch"><input type="checkbox" id="reTaken" ${re.taken !== false ? 'checked' : ''}><span></span></span></div>
    <div class="field-label mt8">考试日期</div>
    <input type="date" class="input" id="reDate" value="${esc(defaultExamDate)}">
    <div class="grid g2 mt8" style="gap:8px">
      <div><div class="field-label">科一成绩（0–75）</div><input type="number" min="0" max="75" step="1" class="input" id="reP1" placeholder="如 52" value="${re.p1 !== null && re.p1 !== undefined ? esc(re.p1) : ''}"></div>
      <div><div class="field-label">科二成绩（0–75）</div><input type="number" min="0" max="75" step="1" class="input" id="reP2" placeholder="如 43" value="${re.p2 !== null && re.p2 !== undefined ? esc(re.p2) : ''}"></div>
    </div>
    <div class="field-label mt8">失分原因 / 复盘备注</div>
    <textarea class="input" id="reNotes" rows="3" placeholder="例如：科二 VLAN 类型判断丢分，OSPF 邻居状态记混……">${esc(re.notes || '')}</textarea>
    <div class="row wrap mt12">
      <button class="btn btn-primary btn-sm" data-save-realexam>${icon('check',13)} 保存真实成绩</button>
    </div>
    ${hist.length ? `<div class="diag-history mt12">${hist.map(h => {
      const bothPass = h.taken && h.p1 !== null && h.p2 !== null && h.p1 >= 45 && h.p2 >= 45;
      return `<div class="hist-row" data-real-exam-row="${esc(h.examDate)}"><span>${esc(h.examDate)} · ${h.taken ? '实考' : '未考'}</span><b style="color:${bothPass ? 'var(--mint)' : 'var(--amber)'}">${h.taken ? `${h.p1 ?? '?'} / ${h.p2 ?? '?'}` : '缺考'}</b><span class="chip ${bothPass ? 'ok' : 'high'}">${!h.taken ? '未参加' : bothPass ? '双科过线' : '未双过线'}</span></div>` + (h.notes ? `<p class="tiny dim" style="margin:2px 0 6px">备注：${esc(h.notes)}</p>` : '');
    }).join('')}</div>` : ''}
  </div>`;
}

export function renderMe(view, params = {}) {
  ensureCode();
  const examTs = effectiveExamTs(S.state.settings, DB.examTs);
  const backupJson = exportState();
  view.innerHTML = `<div class="page-head">
    <div><h1>同步与设置</h1><p>本站数据默认保存在本机；开启自动同步后按事件合并。考试前后建议导出备份。</p></div>
    <span class="chip ${SYNC.status === 'ok' ? 'ok' : ''}" id="meTopSyncChip">${esc(SYNC.text)}</span>
  </div>
  ${syncBlock()}
  <div class="section-title"><h2>你的进度</h2><button class="link-btn" data-go="practice">去刷题 ${icon('chevron-right',12)}</button></div>
  ${statsBlock()}
  <div class="grid g2 mt16">
    ${historyBlock()}
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:8px">设置</h3>
      <div class="field-label">下一次/当前考试开考时间</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">
        <input type="datetime-local" class="input" id="examDateInput" value="${esc(toLocalInputValue(examTs))}" style="flex:1;min-width:190px">
        <button class="btn btn-primary btn-sm" data-save-examdate>保存考期</button>
        <button class="btn btn-ghost btn-sm" data-reset-examdate>恢复默认</button>
      </div>
      <p class="tiny dim" style="margin:4px 0 8px">默认目标为 <b>2027 上半年</b>：${toLocalInputValue(DB.examTs).replace('T', ' ')}（<b>暂定</b>，官方日期与具体场次以软考办批次通告和准考证为准）。「恢复默认」即回到该暂定考期；修改后顶栏倒计时、首页与备考阶段路线立即重算。</p>
      <div class="settings-row"><span><b style="font-size:11px">每 30 分钟同步</b><p>页面开着时定时上传</p></span><span class="switch"><input type="checkbox" id="periodicSync" ${S.state.settings.periodicSync !== false ? 'checked' : ''}><span></span></span></div>
      <div class="settings-row"><span><b style="font-size:11px">科二抢救模式</b><p>考试开始前手动开启，首屏聚焦闭卷默写</p></span><span class="switch"><input type="checkbox" id="rescueToggle" ${S.state.settings.rescueMode ? 'checked' : ''}><span></span></span></div>
      <div class="settings-row"><span><b style="font-size:11px">音频语速</b><p>影响全局播放器</p></span><select class="input" id="rateSelect" style="width:96px;padding:6px 8px;font-size:11px">${[0.8, 1, 1.25, 1.5].map(r => `<option value="${r}" ${Number(S.state.settings.rate) === r ? 'selected' : ''}>${r.toFixed(1)}×</option>`).join('')}</select></div>
      <div class="settings-row"><span><b style="font-size:11px">音频连播</b><p>一集结束自动下一集</p></span><span class="switch"><input type="checkbox" id="autoplayToggle" ${S.state.settings.autoplay ? 'checked' : ''}><span></span></span></div>
      <div class="settings-row"><span><b style="font-size:11px">本机标识</b><p>仅本机保留，不被云端覆盖</p></span><span class="mono dim">${esc(S.state.deviceId)}</span></div>
    </div>
  </div>
  <div class="section-title"><h2>考后复盘</h2><span class="hint">真实分数检验训练效果</span></div>
  ${realExamBlock()}
  <div class="section-title"><h2>数据与备份</h2><span class="hint">三条路径保证拿得走</span></div>
  <div class="panel pad">
    <div class="row wrap">
      <button class="btn btn-primary btn-sm" data-export>${icon('download',13)} 导出备份 JSON</button>
      <button class="btn btn-sm" data-copy-json>${icon('copy',13)} 复制备份 JSON</button>
      <button class="btn btn-sm" data-import>${icon('upload',13)} 导入备份</button>
      <button class="btn btn-sm" data-install>${icon('plus',13)} 安装到桌面</button>
      <button class="btn btn-danger btn-sm" data-reset>${icon('trash',13)} 清空进度</button>
      <input type="file" id="importFile" accept="application/json,.json" class="hidden">
    </div>
    <p class="tiny dim mt8">支持浏览器原生“另存为”时直接选位置写盘；不支持时用下载链接，并在下方常驻文本框兜底——任何环境都能全选复制，不会被困在预览面板里。</p>
    <details id="backupDetails" class="mt12">
      <summary style="cursor:pointer;font-size:12px;color:var(--mint)">手动复制备份全文（文本框兜底）</summary>
      <textarea id="backupText" class="input code-input mt8" rows="8" readonly style="width:100%;font-size:11px">${esc(backupJson)}</textarea>
    </details>
  </div>
  <div class="grid g2 mt16">
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:8px">考试规则与当前考期</h3>
      <div class="about-text">
        <p><b style="color:var(--text)">网络工程师（中级）· 计算机化考试</b><br>当前生效考期：${esc(toLocalInputValue(examTs).replace('T', ' '))}</p>
        <p class="mt8">科一《基础知识》75 道单选、75 分；科二《应用技术》案例题、75 分；各 45 分过线，单科成绩不保留。连考安排与时长以当次官方准考证/考试通知为准。</p>
        <p class="mt8">现行考纲与教材：《网络工程师考试大纲》（<b>2024 年审定通过，自 2025 年上半年起施行，2026 年仍沿用此版</b>）与《网络工程师教程》（第 6 版）。“2024”是审定年份，不是过期年份；官方目前未发布中级网工 2026/2027 新审定大纲。2027 上半年具体考试日期以官方通告为准。</p>
      </div>
    </div>
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:8px">来源与边界</h3>
      <div class="about-text">
        <p>题库：上游私有题库筛选 + 精修与核实补题，当前正式四选一 ${DB.mcq.length} 道（其中科一 ${DB.mcq.filter(q => q.subject !== 2).length} 道，选项已均衡打乱），另有材料题、英语完形与案例母题。坏题已隔离；个别争议以大纲/教材/真题为准。</p>
        <p class="mt8">评分：命令 token 加边界匹配；填空/计算按精确值（掩码支持等价前缀）；简答按关键词组命中。诊断与模拟均不是官方成绩。</p>
      </div>
    </div>
  </div>`;

  view._cleanup = null;

  const updateSync = () => {
    const card = $('#meSyncStatus', view);
    if (card) {
      card.className = `sync-status ${SYNC.status === 'ok' ? 'ok' : SYNC.status === 'err' ? 'err' : ''}`;
      card.innerHTML = `<span class="dot"></span>${esc(syncStatusText())}`;
    }
    const chip = $('#meTopSyncChip', view);
    if (chip) chip.textContent = SYNC.text;
  };
  const unsub = subscribe((state, detail) => {
    if (detail?.type === 'sync') updateSync();
  });
  const prevCleanup = view._cleanup;
  view._cleanup = () => { unsub(); if (prevCleanup) prevCleanup(); };

  $('[data-copy-code]', view)?.addEventListener('click', () => copyText(displayCode(ensureCode())));
  $('[data-sync-now]', view)?.addEventListener('click', async e => {
    e.currentTarget.disabled = true;
    const ok = await pushCloud({ silent: false });
    e.currentTarget.disabled = false;
    updateSync();
    toast(ok ? '同步成功' : '同步未完成，看状态提示或先导出备份', ok ? 'ok' : 'err');
  });
  $('[data-pull-now]', view)?.addEventListener('click', async () => {
    const ok = await pullCloud({ silent: false });
    renderMe(view);
    toast(ok ? '已拉取并合并云端进度' : '拉取未完成，本地数据未丢', ok ? 'ok' : 'err');
  });
  $('[data-connect]', view)?.addEventListener('click', async () => {
    const raw = $('#connectInput', view)?.value || '';
    const normalized = normalizeCode(raw);
    if (normalized.length < 8) { toast('同步码至少 8 位', 'warn'); return; }
    if (normalized === S.state.code) { toast('这就是当前同步码', 'warn'); return; }
    const ok = await confirmDialog({ title: '连接这个同步码？', body: `本地进度会与 ${esc(displayCode(normalized))} 的云端进度合并。本机已自动保留合并前快照。`, okText: '连接并合并' });
    if (!ok) return;
    try {
      await connectCode(normalized);
      toast('已连接并合并进度', 'ok');
      renderMe(view);
    } catch (e) {
      toast(e.message || '连接失败', 'err');
    }
  });
  $('#periodicSync', view)?.addEventListener('change', e => setSetting('periodicSync', e.target.checked));
  $('#autoSync', view)?.addEventListener('change', async e => {
    const v = e.target.checked;
    mutate(st => { st.autoSync = v; st.settingsMeta.autoSync = Date.now(); });
    toast(v ? '已开启自动同步' : '已关闭自动同步', 'ok');
    if (v) await pushCloud({ silent: true });
  });
  $('#rateSelect', view)?.addEventListener('change', e => { setSetting('rate', Number(e.target.value)); toast(`语速 ${e.target.value}×`, 'ok'); });
  $('#rescueToggle', view)?.addEventListener('change', e => {
    setSetting('rescueMode', e.target.checked);
    toast(e.target.checked ? '已开启科二抢救模式（考试日过后不会强制停留在抢救页）' : '已关闭科二抢救模式', 'ok');
    go('home');
  });
  $('#autoplayToggle', view)?.addEventListener('change', e => { setSetting('autoplay', e.target.checked); toast(e.target.checked ? '已开启连播' : '已关闭连播', 'ok'); });

  $('[data-save-examdate]', view)?.addEventListener('click', () => {
    const raw = $('#examDateInput', view)?.value || '';
    if (!raw) { toast('请选择开考时间，或点「恢复默认」', 'warn'); return; }
    const t = Date.parse(raw);
    if (!Number.isFinite(t)) { toast('考试时间格式无效', 'err'); return; }
    const d = new Date(t);
    const p = n => String(n).padStart(2, '0');
    const offsetMin = -d.getTimezoneOffset();
    const sign = offsetMin >= 0 ? '+' : '-';
    const off = `${sign}${p(Math.floor(Math.abs(offsetMin) / 60))}:${p(Math.abs(offsetMin) % 60)}`;
    const iso = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${off}`;
    setSetting('examDate', iso);
    toast('考期已更新', 'ok');
    renderMe(view);
  });
  $('[data-reset-examdate]', view)?.addEventListener('click', () => {
    setSetting('examDate', '');
    toast('已恢复默认考期', 'ok');
    renderMe(view);
  });

  $('[data-save-realexam]', view)?.addEventListener('click', () => {
    const taken = $('#reTaken', view)?.checked !== false;
    const examDate = ($('#reDate', view)?.value || '').trim();
    const n1 = ($('#reP1', view)?.value || '').trim();
    const n2 = ($('#reP2', view)?.value || '').trim();
    const notes = $('#reNotes', view)?.value || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate)) { toast('请选择有效的考试日期', 'warn'); return; }
    if (taken) {
      if (!n1 && !n2) { toast('请填写两科成绩；若未参加考试请取消勾选', 'warn'); return; }
      for (const [label, raw] of [['科一', n1], ['科二', n2]]) {
        const v = Number(raw);
        if (!raw || !Number.isFinite(v) || v < 0 || v > 75) {
          toast(`${label}成绩须在 0–75 之间`, 'err'); return;
        }
      }
    }
    saveRealExam({
      examDate, taken,
      p1: taken && n1 ? Number(n1) : null,
      p2: taken && n2 ? Number(n2) : null,
      notes, ts: Date.now(),
    });
    toast('真实成绩已保存', 'ok');
    renderMe(view);
  });

  const refreshBackupBox = () => { const ta = $('#backupText', view); if (ta) ta.value = exportState(); };
  $('[data-export]', view)?.addEventListener('click', async () => {
    const json = exportState();
    refreshBackupBox();
    const name = `wangong-progress-${new Date().toISOString().slice(0, 10)}.json`;
    const r = await saveBackup(name, json);
    if (r.cancelled) { toast('已取消另存为；可在下方文本框复制', 'warn'); return; }
    const det = $('#backupDetails', view);
    if (det) det.open = true;
    toast(r.method === 'file-picker' ? '备份文件已直接写入磁盘' : '已触发下载；若未落盘请用文本框或复制按钮', 'ok');
  });
  $('[data-copy-json]', view)?.addEventListener('click', async () => {
    refreshBackupBox();
    const det = $('#backupDetails', view);
    if (det) det.open = true;
    const ok = await copyText(exportState());
    toast(ok ? '完整备份 JSON 已复制到剪贴板' : '自动复制失败，请全选文本框手动复制', ok ? 'ok' : 'warn');
  });
  $('[data-import]', view)?.addEventListener('click', () => $('#importFile', view)?.click());
  $('#importFile', view)?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try { importState(String(reader.result)); toast('已导入备份', 'ok'); renderMe(view); }
      catch (err) { toast('导入失败：' + err.message, 'err'); }
    };
    reader.readAsText(file);
  });
  $('[data-install]', view)?.addEventListener('click', async () => {
    if (window.__deferredPrompt) {
      window.__deferredPrompt.prompt();
      const r = await window.__deferredPrompt.userChoice;
      if (r.outcome === 'accepted') toast('已添加到桌面', 'ok');
      window.__deferredPrompt = null;
      return;
    }
    openSheet({
      title: '安装到桌面', sub: '手机 / 电脑都可以',
      body: `<div class="point-block"><h5>iPhone / iPad</h5><p>用 Safari 打开本站 → 分享 → “添加到主屏幕”。</p></div>
        <div class="point-block"><h5>Android / 电脑</h5><p>用 Chrome/Edge 打开 → 浏览器菜单 → “安装应用/添加到主屏幕”。</p></div>`
    });
  });
  $('[data-reset]', view)?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: '清空进度？', body: '会清空本机清单、答题、诊断、错题和勾选；同步码保留且当前云端版本号已知，若继续自动同步会用空进度覆盖云端。请先导出备份！', okText: '我已备份，确认清空', danger: true });
    if (ok) { resetProgress({ keepCode: true }); toast('已清空进度', 'ok'); renderMe(view); }
  });
  $$('[data-go]', view).forEach(b => b.addEventListener('click', () => go(b.dataset.go)));

  if (params.focus === 'realExam') {
    setTimeout(() => $('#realExamPanel', view)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  }
}
