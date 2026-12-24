// 真实浏览器端到端验收（Chrome + playwright-core，拦截 service worker 避免旧缓存干扰）
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = path.join(ROOT, 'dist');
const SHOTS = process.env.WG_SHOT_DIR || path.join(os.tmpdir(), 'wg-shots');
fs.mkdirSync(SHOTS, { recursive: true });

const require = createRequire(import.meta.url);
const pwCoreEntry = process.env.PLAYWRIGHT_CORE_PATH
  || (fs.existsSync(path.join(ROOT, 'work/pw/node_modules/playwright-core')) ? path.join(ROOT, 'work/pw/node_modules/playwright-core') : 'playwright-core');
const { chromium } = require(pwCoreEntry);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
};

function startServer() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      let pathname = decodeURIComponent(u.pathname);
      if (pathname.includes('/functions/') || pathname.startsWith('/functions')) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'e2e-local-mode' }));
        return;
      }
      if (pathname === '/test-embed.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><html><body style="margin:0"><iframe src="/?from=embed" style="width:1280px;height:900px;border:0"></iframe></body></html>');
        return;
      }
      if (pathname === '/') pathname = '/index.html';
      const fp = path.resolve(DIST, '.' + pathname);
      if (!fp.startsWith(DIST) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not found');
        return;
      }
      const ext = path.extname(fp).toLowerCase();
      const type = MIME[ext] || 'application/octet-stream';
      const buf = fs.readFileSync(fp);
      const range = req.headers.range;
      if (range && ext === '.mp3') {
        const m = /bytes=(\d+)-(\d*)/.exec(range);
        const start = m ? Number(m[1]) : 0;
        const end = m && m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1;
        res.writeHead(206, {
          'content-type': type, 'content-range': `bytes ${start}-${end}/${buf.length}`,
          'accept-ranges': 'bytes', 'content-length': end - start + 1,
        });
        res.end(buf.subarray(start, end + 1));
        return;
      }
      res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes' });
      res.end(buf);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

const LS_KEY = 'wg-sprint-state-v1';
const readState = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), LS_KEY);

async function freshExamIntro(page, base) {
  if (!page.url().includes('#/exam')) await page.goto(base + '/#/exam', { waitUntil: 'networkidle' });
  await page.evaluate(() => sessionStorage.removeItem('wg-exam-session-v1'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-start="p1"]');
}

async function main() {
  const { server, base } = await startServer();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const pageErrors = [];
  const results = [];
  let passed = 0;

  async function run(name, fn) {
    try {
      await fn();
      passed++;
      results.push({ name, ok: true });
      console.log(`PASS ${name}`);
    } catch (e) {
      results.push({ name, ok: false, err: String(e.message || e) });
      console.error(`FAIL ${name}: ${e.message}`);
    }
  }

  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    serviceWorkers: 'block',
    acceptDownloads: true,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  ctx.setDefaultTimeout(10000);
  const page = await ctx.newPage();
  page.on('pageerror', e => pageErrors.push(String(e.stack || e.message || e)));

  // 预置关闭自动同步，避免本地测试打到 404 /functions 污染状态
  const seedOffline = async () => {
    await page.addInitScript(() => {
      // 仅本地模式；保留已有 localStorage
    });
  };
  await seedOffline();

  await run('1. 默认首页为 2027 上目标备考视图、现行考纲标签与深浅主题切换持久化', async () => {
    await page.goto(base + '/#/home', { waitUntil: 'networkidle' });
    await page.waitForSelector('#app:not([hidden])');
    await page.waitForSelector('#topCountdown b');
    const bodyCls = await page.evaluate(() => document.body.className);
    if (bodyCls.includes('rescue-mode')) throw new Error('默认不应进入抢救模式');
    const topTxt = await page.locator('#topCountdown').innerText();
    if (!topTxt.includes('天') || topTxt.includes('考期已过')) throw new Error('2027 默认目标考期应显示倒计时天数而非考期已过: ' + topTxt);
    const heroTxt = await page.locator('#view .hero').innerText();
    if (!heroTxt.includes('2027') || !heroTxt.includes('暂定')) throw new Error('首页 hero 未标明 2027 与暂定考期: ' + heroTxt.slice(0, 120));
    if (!(await page.locator('[data-phase-card]').count())) throw new Error('缺少按剩余天数计算的备考阶段卡 [data-phase-card]');
    const disc = await page.locator('.side-disc').innerText();
    if (!disc.includes('现行考纲')) throw new Error('侧栏未标明现行考纲: ' + disc);
    const theme0 = await page.evaluate(() => document.documentElement.dataset.theme || 'light');
    if (theme0 !== 'light') throw new Error('默认主题应为浅色 light: ' + theme0);
    await page.click('#themeToggle');
    await page.waitForTimeout(120);
    const theme1 = await page.evaluate(() => document.documentElement.dataset.theme);
    if (theme1 !== 'dark') throw new Error('点击主题按钮后未切到深色: ' + theme1);
    await page.screenshot({ path: `${SHOTS}/01-home-2027-dark.png`, fullPage: false });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#app:not([hidden])');
    const theme2 = await page.evaluate(() => document.documentElement.dataset.theme);
    if (theme2 !== 'dark') throw new Error('深色主题刷新后未保持: ' + theme2);
    await page.click('#themeToggle');
    await page.waitForTimeout(150);
    if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== 'light') throw new Error('切回浅色失败');
    await page.screenshot({ path: `${SHOTS}/01-home-2027-light.png`, fullPage: true });
  });

  await run('2. 修改未来考期 → 顶栏倒计时与首页联动，刷新后持久化；改回历史考期', async () => {
    await page.click('.side-nav a[data-nav="me"]');
    await page.waitForSelector('#examDateInput');
    const future = new Date(Date.now() + 40 * 86400000);
    const p = n => String(n).padStart(2, '0');
    const val = `${future.getFullYear()}-${p(future.getMonth() + 1)}-${p(future.getDate())}T14:30`;
    await page.fill('#examDateInput', val);
    await page.click('[data-save-examdate]');
    await page.waitForTimeout(200);
    const topTxt = await page.locator('#topCountdown').innerText();
    if (!topTxt.includes('天')) throw new Error('未来考期顶栏未显示天数: ' + topTxt);
    await page.reload({ waitUntil: 'networkidle' });
    const topAfter = await page.locator('#topCountdown').innerText();
    if (!topAfter.includes('天')) throw new Error('刷新后未来考期未保持: ' + topAfter);
    const savedIso = (await readState(page)).settings.examDate;
    if (!savedIso) throw new Error('settings.examDate 未持久化');

    // 改回 2026-10-24 以验证考后复盘链路
    await page.fill('#examDateInput', '2026-10-24T14:30');
    await page.click('[data-save-examdate]');
    await page.waitForTimeout(200);
  });

  await run('3. 考后真实成绩录入（含 XSS 备注不执行）→ 首页显示双科过线 → 刷新仍在', async () => {
    await page.fill('#reDate', '2026-10-24');
    await page.fill('#reP1', '48');
    await page.fill('#reP2', '52');
    await page.fill('#reNotes', '<img src=x onerror="window.__xssRe=1">子网划分错题多');
    await page.click('[data-save-realexam]');
    await page.waitForSelector('[data-real-exam-row="2026-10-24"]');
    const rowTxt = await page.locator('[data-real-exam-row="2026-10-24"]').innerText();
    if (!rowTxt.includes('双科过线') || !rowTxt.includes('48')) throw new Error('考后记录行内容不符: ' + rowTxt);

    // 越界校验：科一 99 分拒绝保存且不覆盖已存 48
    await page.fill('#reP1', '99');
    await page.click('[data-save-realexam]');
    await page.waitForTimeout(200);
    const stAfterBad = await readState(page);
    if (stAfterBad.realExam.p1 !== 48) throw new Error('越界成绩覆盖了已保存成绩');

    await page.click('.side-nav a[data-nav="home"]');
    await page.waitForSelector('#view .hero-title');
    const homeTxt = await page.locator('#view').innerText();
    if (!homeTxt.includes('真实成绩') || !homeTxt.includes('双科过线')) throw new Error('首页未展示真实成绩复盘卡');
    await page.reload({ waitUntil: 'networkidle' });
    const homeTxt2 = await page.locator('#view').innerText();
    if (!homeTxt2.includes('双科过线')) throw new Error('刷新后首页真实成绩丢失');
    const xss = await page.evaluate(() => window.__xssRe || 0);
    if (xss) throw new Error('XSS 脚本被执行了');
    await page.screenshot({ path: `${SHOTS}/02-home-real-exam.png`, fullPage: true });

    // 恢复默认 2027 上目标考期，保证后续页面处于未来备考状态
    await page.click('.side-nav a[data-nav="me"]');
    await page.waitForSelector('[data-reset-examdate]');
    await page.click('[data-reset-examdate]');
    await page.waitForTimeout(200);
    await page.click('.side-nav a[data-nav="home"]');
    await page.waitForSelector('#view .hero');
    const topAfterReset = await page.locator('#topCountdown').innerText();
    if (!topAfterReset.includes('天')) throw new Error('恢复默认考期后未回到 2027 倒计时: ' + topAfterReset);
  });

  await run('4. 刷题：答错进错题、bookmarkWrong 书签不伪造答题流水、清除错题墓碑', async () => {
    await page.click('.side-nav a[data-nav="practice"]');
    await page.waitForSelector('[data-start="high"]');
    await page.click('.mode-card[data-start="high"]');
    await page.waitForSelector('[data-opt]');
    const bank = JSON.parse(fs.readFileSync(path.join(DIST, 'data/questions.json'), 'utf8')).items;
    const byStem = new Map(bank.map(q => [q.stem, q]));

    // 第 1 题：故意选错 → 自动进错题
    const stem1 = (await page.locator('.q-stem').innerText()).trim();
    const q1 = byStem.get(stem1);
    if (!q1) throw new Error('题库中找不到当前题 stem: ' + stem1.slice(0, 30));
    const wrongLetter = ['A', 'B', 'C', 'D'].find(l => l !== q1.answer);
    await page.click(`[data-opt="${wrongLetter}"]`);
    await page.click('[data-submit]');
    await page.waitForSelector('[data-next]');
    let st = await readState(page);
    const attemptsAfter1 = st.attempts.length;
    if (attemptsAfter1 !== 1) throw new Error('第 1 题流水数不为 1: ' + attemptsAfter1);
    if (!st.wrong || !st.wrong[q1.id]) throw new Error('答错题未进入错题本');

    // 第 2 题：故意答对 → 不在错题本；再点“加入错题”书签 → 进错题但流水数不变
    await page.click('[data-next]');
    await page.waitForSelector('[data-opt]:not([disabled])');
    const stem2 = (await page.locator('.q-stem').innerText()).trim();
    const q2 = byStem.get(stem2);
    await page.click(`[data-opt="${q2.answer}"]`);
    await page.click('[data-submit]');
    await page.waitForSelector('[data-wrong-add]');
    await page.click('[data-wrong-add]');
    await page.waitForTimeout(200);
    st = await readState(page);
    if (st.attempts.length !== attemptsAfter1 + 1) throw new Error('bookmarkWrong 伪造了答题流水: ' + st.attempts.length);
    if (!st.wrongAdded || !(q2.id in st.wrongAdded)) throw new Error('bookmarkWrong 未写入 wrongAdded 书签');

    // 退出刷题并移出第 2 题错题（墓碑），验证不再出现
    await page.click('[data-exit]');
    await page.click('.overlay [data-ok]');
    await page.waitForSelector('[data-start="wrong"]');
    await page.waitForTimeout(200);
    const beforeClearWrongCount = (await readState(page)).wrongCleared || {};
    void beforeClearWrongCount;
    // 点错题行 → 弹窗“移出错题本”
    await page.locator('.wrong-row').first().click();
    await page.waitForSelector('[data-rq-clear]');
    await page.click('[data-rq-clear]');
    await page.waitForTimeout(200);
    st = await readState(page);
    if (!st.wrongCleared || Object.keys(st.wrongCleared).length !== 1) throw new Error('清除错题未写墓碑: ' + JSON.stringify(st.wrongCleared));
  });

  await run('5. 案例闭卷：满分闭卷过关 → 看模板练习不覆盖 → 看完答案直接再改须重新闭卷', async () => {
    await page.click('.side-nav a[data-nav="cases"]');
    await page.waitForSelector('[data-case="cfg-vlan"]');
    const casesData = JSON.parse(fs.readFileSync(path.join(DIST, 'data/cases.json'), 'utf8')).items;
    const c = casesData.find(x => x.id === 'cfg-vlan');
    const tpl = c.template.join('\n');

    await page.click('[data-case="cfg-vlan"]');
    await page.waitForSelector('#caseInput');
    await page.fill('#caseInput', tpl);
    await page.click('[data-case-check]');
    await page.waitForSelector('#caseResult .token-row');
    let st = await readState(page);
    if (!st.cases['cfg-vlan'].closed || st.cases['cfg-vlan'].passed !== c.tokens.length) {
      throw new Error('首次闭卷满分未记录为 closed: ' + JSON.stringify(st.cases['cfg-vlan']));
    }
    const closedBestTs = st.cases['cfg-vlan'].ts;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // 重新打开 → 看模板 → 写 0 分内容 → 闭卷最佳不能被覆盖
    await page.click('[data-case="cfg-vlan"]');
    await page.waitForSelector('#caseInput');
    await page.click('[data-case-template]');
    await page.fill('#caseInput', 'display version');
    await page.click('[data-case-check]');
    await page.waitForTimeout(250);
    st = await readState(page);
    if (st.cases['cfg-vlan'].passed !== c.tokens.length || !st.cases['cfg-vlan'].closed || st.cases['cfg-vlan'].ts !== closedBestTs) {
      throw new Error('看模板低分覆盖了闭卷最佳: ' + JSON.stringify(st.cases['cfg-vlan']));
    }

    // 点“重新闭卷” → 答对闭卷 → 不重新闭卷直接改错再检查 → 最后一次 attempt.closed 必须为 false
    await page.click('[data-case-reclose]');
    await page.fill('#caseInput', tpl);
    await page.click('[data-case-check]');
    await page.fill('#caseInput', 'vlan 999');
    await page.click('[data-case-check]');
    await page.waitForTimeout(250);
    st = await readState(page);
    const myAttempts = st.caseAttempts.filter(a => a.id === 'cfg-vlan');
    const lastA = myAttempts[myAttempts.length - 1];
    if (lastA.closed !== false) throw new Error('看过答案后未重新闭卷的检查仍被记为闭卷!');
    if (st.cases['cfg-vlan'].passed !== c.tokens.length || !st.cases['cfg-vlan'].closed) {
      throw new Error('闭卷最佳被后续非闭卷覆盖');
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  });

  await run('6. 科一模拟：倒计时真递减、刷新续考同卷同答案、首屏手动交卷', async () => {
    await freshExamIntro(page, base);
    await page.click('[data-start="p1"]');
    await page.waitForSelector('#examTimer');
    const t1Txt = await page.locator('#examTimer').innerText();
    const [m1, s1] = t1Txt.split(':').map(Number);
    const sec1 = m1 * 60 + s1;
    if (!(sec1 >= 7140 && sec1 <= 7200)) throw new Error('计时器不是 120 分钟倒计时: ' + t1Txt);
    const firstOptKey = await page.locator('[data-ans]').first().getAttribute('data-ans');
    await page.locator('[data-ans]').first().click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/03-exam-paper1-countdown.png`, fullPage: false });

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#examTimer');
    const sel = await page.locator(`[data-ans="${firstOptKey}"]`).evaluate(el => el.classList.contains('selected'));
    if (!sel) throw new Error('刷新后已选答案未恢复');
    const t2Txt = await page.locator('#examTimer').innerText();
    const [m2, s2] = t2Txt.split(':').map(Number);
    const sec2 = m2 * 60 + s2;
    if (!(sec2 <= 7200 && sec2 >= sec1 - 15 && sec2 > 7000)) throw new Error('刷新后倒计时异常: ' + t2Txt);

    await page.click('[data-submit-paper]');
    await page.waitForSelector('.overlay [data-ok]');
    await page.click('.overlay [data-ok]');
    await page.waitForSelector('#view h1');
    const h1 = await page.locator('#view h1').innerText();
    if (!h1.includes('科一模拟成绩')) throw new Error('未进入科一成绩页: ' + h1);
    const st = await readState(page);
    const last = st.examHistory[0];
    if (last.mode !== 'p1' || last.full !== 75 || last.auto !== false) throw new Error('科一 examHistory 记录不符: ' + JSON.stringify({ mode: last.mode, full: last.full, auto: last.auto }));
  });

  await run('7. 科一模拟：会话过期后刷新自动交卷并标 auto:true，不留残留 session', async () => {
    await freshExamIntro(page, base);
    await page.click('[data-start="p1"]');
    await page.waitForSelector('#examTimer');
    await page.evaluate(() => {
      const k = 'wg-exam-session-v1';
      const o = JSON.parse(sessionStorage.getItem(k));
      o.startedAt = Date.now() - 7210 * 1000;
      sessionStorage.setItem(k, JSON.stringify(o));
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => {
      const el = document.querySelector('#view');
      return el && el.innerText.includes('到时自动交卷');
    }, null, { timeout: 8000 });
    const st = await readState(page);
    const last = st.examHistory[0];
    if (last.auto !== true) throw new Error('自动交卷未标 auto:true');
    const ssLeft = await page.evaluate(() => sessionStorage.getItem('wg-exam-session-v1'));
    if (ssLeft !== null) throw new Error('自动交卷后 sessionStorage 未清空');
  });

  await run('8. 科二模拟（十类演示）：XSS 输入转义与严格评分渲染', async () => {
    await freshExamIntro(page, base);
    await page.click('[data-start="demo"]');
    await page.waitForSelector('[data-blank]');
    await page.fill('textarea[data-blank]', '<img src=x onerror="window.__xssExam=1">测试作答');
    await page.click('[data-submit-paper]');
    await page.waitForSelector('.overlay [data-ok]');
    await page.click('.overlay [data-ok]');
    await page.waitForSelector('#view h1');
    await page.waitForTimeout(200);
    const xss = await page.evaluate(() => window.__xssExam || 0);
    if (xss) throw new Error('科二结果页 XSS 被执行');
    const st = await readState(page);
    const last = st.examHistory[0];
    if (last.subject !== 2) throw new Error('科二模拟未写入 examHistory');
  });

  await run('9. 备份：禁用 showSaveFilePicker 后导出仍拿到有效 JSON；文本框与复制兜底可用', async () => {
    await page.click('.side-nav a[data-nav="me"]');
    await page.waitForSelector('[data-export]');
    await page.evaluate(() => { window.showSaveFilePicker = undefined; });
    const dlPromise = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await page.click('[data-export]');
    const dl = await dlPromise;
    await page.waitForTimeout(300);
    const taVal = await page.locator('#backupText').inputValue();
    const parsed = JSON.parse(taVal);
    if (!parsed.settings || !parsed.realExam || parsed.realExam.p1 !== 48) throw new Error('文本框备份 JSON 内容不完整');
    if (dl) {
      const p = await dl.path();
      const diskJson = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (diskJson.realExam.p1 !== 48) throw new Error('下载落盘文件内容不对');
      console.log('   download event OK:', dl.suggestedFilename());
    } else {
      console.log('   download event not captured, textarea fallback verified');
    }

    await page.click('[data-copy-json]');
    await page.waitForTimeout(300);
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    JSON.parse(clip);
    if (JSON.parse(clip).realExam.p1 !== 48) throw new Error('剪贴板备份 JSON 不正确');
    await page.screenshot({ path: `${SHOTS}/04-me-backup-realexam.png`, fullPage: true });
  });

  await run('10. 配置诊断：12 分钟真倒计时、看过模板的小题不计闭卷且标签提示', async () => {
    await page.click('.side-nav a[data-nav="diagnostic"]');
    await page.waitForSelector('[data-start="config"]');
    await page.click('[data-start="config"]');
    await page.waitForSelector('#cfgTimer');
    const txt = await page.locator('#cfgTimer').innerText();
    const [m, s] = txt.split(':').map(Number);
    const left = m * 60 + s;
    if (!(left >= 700 && left <= 720)) throw new Error('配置诊断计时不是 12 分钟倒计时: ' + txt);
    const firstBtn = page.locator('[data-cfg-show]').first();
    const cid = await firstBtn.getAttribute('data-cfg-show');
    await firstBtn.click();
    const modeTxt = await page.locator(`[data-cfg-mode="${cid}"]`).innerText();
    if (!modeTxt.includes('已看模板')) throw new Error('看过模板未切换标签: ' + modeTxt);
    await page.click('[data-cfg-submit]');
    await page.waitForSelector('#cfgResult .token-row');
    const st = await readState(page);
    if (st.configDiag.openItems !== 1) throw new Error('openItems 未统计看过模板的题: ' + st.configDiag.openItems);
    const diagData = JSON.parse(fs.readFileSync(path.join(DIST, 'data/diagnostic.json'), 'utf8'));
    const allTok = diagData.config.reduce((a, c) => a + c.tokens.length, 0);
    const thisTok = diagData.config.find(c => c.id === cid).tokens.length;
    if (st.configDiag.total !== allTok || st.configDiag.closedTotal !== allTok - thisTok) {
      throw new Error('闭卷统计分母未扣除看过模板的小题: ' + JSON.stringify({ total: st.configDiag.total, closedTotal: st.configDiag.closedTotal, allTok, thisTok }));
    }
    const cAtt = st.caseAttempts.filter(a => a.id === cid);
    if (cAtt[cAtt.length - 1].closed !== false) throw new Error('peeked 小题流水未标 closed:false');
    // Test 5 已在 cfg-vlan 取得真实闭卷最佳，peeked 0 分不能覆盖它
    const bestTok = JSON.parse(fs.readFileSync(path.join(DIST, 'data/cases.json'), 'utf8')).items.find(c => c.id === cid).tokens.length;
    if (cid === 'cfg-vlan' && (!st.cases[cid].closed || st.cases[cid].passed !== bestTok)) {
      throw new Error('peeked 0 分覆盖了第 5 步已取得的闭卷最佳: ' + JSON.stringify(st.cases[cid]));
    }
  });

  await run('11. 内嵌预览 iframe 显示 #envBanner 提醒且可跳转到备份设置', async () => {
    const p2 = await ctx.newPage();
    p2.on('pageerror', e => pageErrors.push(String(e.stack || e.message || e)));
    await p2.goto(base + '/test-embed.html');
    const frame = p2.frameLocator('iframe');
    await frame.locator('#app:not([hidden])').waitFor({ timeout: 10000 });
    await frame.locator('#envBanner:not([hidden])').waitFor({ timeout: 5000 });
    const bTxt = await frame.locator('#envBanner').innerText();
    if (!bTxt.includes('嵌入式预览窗口')) throw new Error('envBanner 文案缺失: ' + bTxt);
    await frame.locator('[data-go-backup]').click();
    await frame.locator('#realExamPanel').waitFor({ timeout: 5000 });
    await p2.close();
  });

  await run('12. 音频页如实展示 ASR 徽标与新旧口径标签', async () => {
    await page.click('.side-nav a[data-nav="audio"]');
    await page.waitForSelector('.audio-item');
    const count = await page.locator('.audio-item').count();
    if (count !== 34) throw new Error('音频条目应为 34（23 正课 + 1 样集 + 10 旧版备查）: ' + count);
    const nCount = await page.locator('.audio-item[data-audio-row^="n"]').count();
    if (nCount !== 23) throw new Error('新正课应有 23 集: ' + nCount);
    const a11Count = await page.locator('[data-audio-row="a11"]').count();
    if (a11Count !== 0) throw new Error('含过期考期口播的 a11 不应出现在列表: ' + a11Count);
    const n01Loc = page.locator('[data-audio-row="n01"]');
    if (!(await n01Loc.isVisible())) throw new Error('n01 正课默认应直接可见');
    const n01Txt = await n01Loc.innerText();
    if (!n01Txt.includes('Uncle_Fu 正课') || !/ASR \d+\.\d+%/.test(n01Txt)) throw new Error('n01 新正课徽标未正确渲染: ' + n01Txt);
    const nChips = await n01Loc.locator('.chip').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { w: r.width, y: r.top }; }));
    if (nChips.length !== 2 || nChips.some(c => c.w > 170) || Math.abs(nChips[0].y - nChips[1].y) > 4) throw new Error('n01 徽标排版异常: ' + JSON.stringify(nChips));
    const b01Loc = page.locator('[data-audio-row="b01"]');
    if (!(await b01Loc.isVisible())) throw new Error('b01 样集应默认可见（不需展开旧版折叠）');
    const b01Txt = await b01Loc.innerText();
    if (!b01Txt.includes('新口径样集') || !b01Txt.includes('ASR 1.97%')) throw new Error('b01 样集徽标未正确渲染: ' + b01Txt);
    const chipBoxes = await b01Loc.locator('.chip').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { w: r.width, y: r.top }; }));
    if (chipBoxes.some(c => c.w > 170)) throw new Error('音频徽标宽度异常被拉成全宽: ' + JSON.stringify(chipBoxes));
    if (Math.abs(chipBoxes[0].y - chipBoxes[1].y) > 4) throw new Error('音频徽标未并排显示: ' + JSON.stringify(chipBoxes));
    // 点开 b01 文稿弹窗看 ASR 验收详情
    await page.click('[data-audio-detail="b01"]');
    await page.waitForSelector('.sheet');
    const sheetTxt = await page.locator('.sheet').innerText();
    if (!sheetTxt.includes('1.97%') && !sheetTxt.includes('1.97')) throw new Error('文稿弹窗缺少 ASR 详情');
    await page.keyboard.press('Escape');
    // 展开旧版备查折叠组，确认旧版超标偏差仍如实标出，再收起截图
    await page.click('[data-legacy-summary]');
    const a01Loc = page.locator('[data-audio-row="a01"]');
    if (!(await a01Loc.isVisible())) throw new Error('展开后 a01 旧版备查应可见');
    const a01Txt = await a01Loc.innerText();
    if (!a01Txt.includes('偏差 6.37%')) throw new Error('a01 未达标 ASR 徽标未如实标出: ' + a01Txt);
    await page.click('[data-legacy-summary]');
    await page.screenshot({ path: `${SHOTS}/05-audio.png`, fullPage: true });
  });


  await run('13. 真 Service Worker 注册（不拦截）：内容哈希缓存名生效且无循环刷新', async () => {
    const ctx2 = await browser.newContext({ serviceWorkers: 'allow' });
    try {
      const p = await ctx2.newPage();
      const errs = [];
      p.on('pageerror', e => errs.push(String(e.message || e)));
      let loads = 0;
      p.on('load', () => { loads++; });
      await p.goto(base + '/#/home', { waitUntil: 'networkidle' });
      await p.evaluate(() => navigator.serviceWorker.ready);
      await p.waitForTimeout(1800);
      const keys = await p.evaluate(() => caches.keys());
      const hashed = keys.filter(k => /^wg-sprint-[0-9a-f]{12}$/.test(k));
      if (hashed.length !== 1) throw new Error('SW 缓存名非唯一内容哈希版本: ' + JSON.stringify(keys));
      const expectedCache = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8').match(/wg-sprint-[0-9a-f]{12}/)[0];
      if (hashed[0] !== expectedCache) throw new Error('运行缓存名与构建产物不一致');
      if (loads !== 1) throw new Error('首次安装 SW 不应刷新页面（且不得出现 controllerchange 循环）: loads=' + loads);
      if (errs.length) throw new Error('SW 页面异常: ' + errs.join('; '));
      await ctx2.close();
    } finally {
      await ctx2.close().catch(() => {});
    }
  });


  await run('14. 移动端 390px 视口：首页/刷题/音频/设置/模拟无横向溢出且底部导航可用', async () => {
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    try {
      const mp = await mctx.newPage();
      const merrs = [];
      mp.on('pageerror', e => merrs.push(String(e.message || e)));
      for (const route of ['home', 'practice', 'audio', 'me']) {
        await mp.goto(base + '/#/' + route, { waitUntil: 'networkidle' });
        await mp.waitForSelector('#app:not([hidden])');
        await mp.waitForTimeout(250);
        const over = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 1) throw new Error(`移动端 ${route} 横向溢出 ${over}px`);
      }
      await mp.goto(base + '/#/home', { waitUntil: 'networkidle' });
      await mp.waitForSelector('#app:not([hidden])');
      await mp.click('#themeToggle');
      await mp.waitForTimeout(200);
      for (const route of ['home', 'practice', 'audio', 'me']) {
        await mp.goto(base + '/#/' + route, { waitUntil: 'networkidle' });
        await mp.waitForTimeout(200);
        const overDark = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (overDark > 1) throw new Error(`深色移动端 ${route} 横向溢出 ${overDark}px`);
      }
      await mp.goto(base + '/#/home', { waitUntil: 'networkidle' });
      await mp.click('#themeToggle');
      await mp.waitForTimeout(200);
      await mp.screenshot({ path: `${SHOTS}/06-mobile-home.png` });
      await mp.goto(base + '/#/exam', { waitUntil: 'networkidle' });
      await mp.waitForSelector('[data-start="p1"]');
      await mp.click('[data-start="p1"]');
      await mp.waitForSelector('#examTimer');
      const overExam = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overExam > 1) throw new Error(`移动端 exam 横向溢出 ${overExam}px`);
      await mp.screenshot({ path: `${SHOTS}/07-mobile-exam.png` });
      if (merrs.length) throw new Error('移动端页面异常: ' + merrs.join('; '));
    } finally {
      await mctx.close();
    }

    const dctx = await browser.newContext({ viewport: { width: 1366, height: 680 }, serviceWorkers: 'block' });
    try {
      const dp = await dctx.newPage();
      await dp.goto(base + '/#/home', { waitUntil: 'networkidle' });
      await dp.waitForSelector('#app:not([hidden])');
      await dp.waitForTimeout(200);
      const sideFit = await dp.evaluate(() => {
        const card = document.querySelector('.side-count').getBoundingClientRect();
        const strong = document.querySelector('#sideCountdown').getBoundingClientRect();
        const foot = document.querySelector('.side-foot').getBoundingClientRect();
        return { cardH: Math.round(card.height), strongInside: strong.top >= card.top - 1 && strong.bottom <= card.bottom + 1, footInside: foot.bottom <= innerHeight + 1 };
      });
      if (!(sideFit.cardH >= 68 && sideFit.strongInside && sideFit.footInside)) throw new Error('1366x680 矮屏侧栏挤压/裁切: ' + JSON.stringify(sideFit));
      await dp.screenshot({ path: `${SHOTS}/08-laptop-680-home.png` });
    } finally {
      await dctx.close();
    }
  });

  await browser.close();
  server.close();

  console.log(`\nE2E SUMMARY: ${passed}/${results.length} passed`);
  if (pageErrors.length) {
    console.error('PAGE ERRORS (' + pageErrors.length + '):');
    pageErrors.forEach(e => console.error('  -', e));
  }
  const failed = results.filter(r => !r.ok);
  if (failed.length || pageErrors.length) process.exit(1);
}

main().catch(e => { console.error('E2E FATAL:', e); process.exit(2); });
