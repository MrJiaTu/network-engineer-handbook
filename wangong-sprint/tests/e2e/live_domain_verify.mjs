// 自有域名线上真浏览器验收（严格 TLS 证书校验，host-resolver-rules 指定服务器 IP 并禁用代理）
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const defaultPw = path.join(ROOT, 'work/pw/node_modules/playwright-core');
const pwPath = process.env.PLAYWRIGHT_CORE_PATH || (fs.existsSync(defaultPw) ? defaultPw : 'playwright-core');
const { chromium } = require(pwPath);

const BASE = process.env.LIVE_URL.replace(/\/$/, '');
const IP = process.env.LIVE_IP;
const EXPECT_HASH = process.env.LIVE_SW_HASH;
const AUTH_USER = process.env.LIVE_AUTH_USER || '';
const AUTH_PASS = process.env.LIVE_AUTH_PASSWORD || '';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-proxy-server', `--host-resolver-rules=MAP ${new URL(BASE).hostname} ${IP}, EXCLUDE localhost`],
});
try {
  const context = await browser.newContext({
    serviceWorkers: 'allow',
    ignoreHTTPSErrors: false,
    ...(AUTH_USER && AUTH_PASS ? { httpCredentials: { username: AUTH_USER, password: AUTH_PASS } } : {}),
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e.message || e)));

  await page.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('#app:not([hidden])', { timeout: 20000 });
  const footBank = await page.locator('#siteFootBank').innerText();
  assert.match(footBank, /234/);
  const heroText = await page.locator('.hero').innerText();
  assert.ok(heroText.includes('2027') && heroText.includes('暂定'), `unexpected hero copy: ${heroText.slice(0, 140)}`);
  await page.waitForSelector('#themeToggle', { timeout: 10000 });
  const themeBefore = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.click('#themeToggle');
  const themeAfter = await page.evaluate(() => document.documentElement.dataset.theme);
  assert.notEqual(themeAfter, themeBefore, 'theme toggle did not switch data-theme');
  await page.click('#themeToggle');

  const sideCheck = await page.evaluate(() => {
    const card = document.querySelector('.side-count');
    const box = card.getBoundingClientRect();
    const strong = document.querySelector('#sideCountdown').getBoundingClientRect();
    const brand = document.querySelector('.brand').getBoundingClientRect();
    return { cardH: box.height, strongInside: strong.top >= box.top - 1 && strong.bottom <= box.bottom + 1, brandInside: brand.top >= 0 && brand.bottom <= innerHeight };
  });
  assert.ok(sideCheck.cardH >= 70 && sideCheck.strongInside && sideCheck.brandInside, `sidebar layout broken at ${page.viewportSize()?.width}x${page.viewportSize()?.height}: ${JSON.stringify(sideCheck)}`);

  const fn = await page.evaluate(async () => {
    const h = await fetch('/functions/v1/app?action=health');
    return { status: h.status, json: await h.json() };
  });
  assert.equal(fn.status, 200);
  assert.equal(fn.json.ok, true);

  await page.goto(`${BASE}/#/audio`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('[data-audio-row="b01"]', { timeout: 20000 });
  const b01 = await page.locator('[data-audio-row="b01"]').innerText();
  assert.match(b01, /ASR 1\.97%/);
  await page.waitForSelector('[data-audio-row="n01"]', { timeout: 20000 });
  const n01 = await page.locator('[data-audio-row="n01"]').innerText();
  assert.match(n01, /Uncle_Fu 正课/);
  assert.match(n01, /ASR \d+\.\d+%/);
  assert.equal(await page.locator('.audio-item[data-audio-row^="n"]').count(), 23);
  assert.equal(await page.locator('[data-audio-row="a11"]').count(), 0);
  await page.waitForTimeout(250);
  assert.equal(await page.locator('.side-nav a.active').getAttribute('data-nav'), 'audio');

  const swInfo = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const keys = await caches.keys();
    return { active: !!reg.active, keys };
  });
  assert.ok(swInfo.active);
  assert.ok(swInfo.keys.includes(EXPECT_HASH), `caches=${JSON.stringify(swInfo.keys)} expected=${EXPECT_HASH}`);
  assert.deepEqual(pageErrors, []);

  const shotDir = process.env.WG_SHOT_DIR || path.join(os.tmpdir(), 'wg-shots');
  fs.mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: `${shotDir}/domain-live-audio.png`, fullPage: false });

  // 等新 SW 稳定控制后再截一张首页/设置页证明页面已完全渲染
  await page.goto(`${BASE}/#/home`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('#app:not([hidden])', { timeout: 20000 });
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.side-nav a.active').getAttribute('data-nav'), 'home');
  await page.screenshot({ path: `${shotDir}/domain-live-home.png`, fullPage: false });
  await page.click('#themeToggle');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shotDir}/domain-live-home-dark.png`, fullPage: false });
  await page.click('#themeToggle');

  console.log(JSON.stringify({ ok: true, url: BASE, footBank: footBank.slice(0, 40), themeChecked: true, swKeys: swInfo.keys, pageErrors }, null, 2));
} finally {
  await browser.close();
}
