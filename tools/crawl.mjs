#!/usr/bin/env node
// 真浏览器爬屏验收：注入成品油猴脚本 -> 遍历可见界面 -> 残留假名扫描 + 截图 + 中日往返测试
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(import.meta.dirname, '..');
const URL = 'https://pokefan.app/';
const USERJS = path.join(ROOT, 'pokefan-zh.user.js');
const OUT = path.join(ROOT, 'report', 'screenshots');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const KANA = /[\u3040-\u309e\u30a0-\u30fa\u30fc-\u30ff]/;
const WHITELIST = /\.webp$|\.mp3$|^・$/;

const JS_SCAN = `() => {
  const skip = {SCRIPT:1, STYLE:1, NOSCRIPT:1, TEXTAREA:1, CODE:1};
  const out = {texts: [], attrs: []};
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = tw.nextNode())) {
    let el = n.parentElement, bad = false;
    while (el) { if (skip[el.tagName] || el.hasAttribute('data-zh-skip')) { bad = true; break; } el = el.parentElement; }
    if (bad) continue;
    const t = (n.nodeValue || '').trim();
    if (t) out.texts.push(t.slice(0, 300));
  }
  for (const el of document.querySelectorAll('[title],[placeholder],[alt],[aria-label]')) {
    for (const a of ['title','placeholder','alt','aria-label']) {
      const v = el.getAttribute(a);
      if (v && v.trim()) out.attrs.push(a + '=' + v.trim().slice(0, 200));
    }
  }
  return out;
}`;

const JS_BUTTONS = `() => [...document.querySelectorAll('button,[role=button],a')]
  .filter(b => b.offsetParent !== null && !b.disabled)
  .map((b, i) => ({i, txt: ((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '')).trim().replace(/\\s+/g, ' ').slice(0, 50)}))
  .filter(x => x.txt)`;

fs.mkdirSync(OUT, { recursive: true });
const code = fs.readFileSync(USERJS, 'utf8');
const errors = [], consoleErrors = [], shots = [];
const allResidual = new Set();
let screens = 0;

const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const ctx = await browser.newContext({
  viewport: { width: 460, height: 820 }, deviceScaleFactor: 1, locale: 'ja-JP',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
});
await ctx.addInitScript({ content: code });
const page = await ctx.newPage();
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
const failedReqs = [];
page.on('requestfailed', r => failedReqs.push(r.url() + ' :: ' + (r.failure()?.errorText || '')));

async function snap(tag) {
  screens++;
  const data = await page.evaluate('(' + JS_SCAN + ')()');
  const bad = [...new Set([...data.texts, ...data.attrs])]
    .filter(s => KANA.test(s) && !WHITELIST.test(s)).sort();
  bad.forEach(s => allResidual.add(s));
  const shot = path.join(OUT, `${String(screens).padStart(2, '0')}_${tag}.png`);
  try { await page.screenshot({ path: shot }); shots.push(shot); } catch (_) {}
  console.log(`[${String(screens).padStart(2, '0')}] ${tag}: texts=${data.texts.length} attrs=${data.attrs.length} residual=${bad.length}`);
  bad.slice(0, 8).forEach(b => console.log('     RES', JSON.stringify(b)));
}

try {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (let attempt = 0; attempt < 3; attempt++) {
    try { await page.waitForLoadState('networkidle', { timeout: 20000 }); } catch (_) {}
    for (let t = 0; t < 20; t++) {
      const n = (await page.evaluate('(' + JS_BUTTONS + ')()')).length;
      if (n >= 2) break;
      await page.waitForTimeout(700);
    }
    if ((await page.evaluate('(' + JS_BUTTONS + ')()')).length >= 2) break;
    console.log('retry load attempt', attempt + 1, 'failedReqs=', failedReqs.slice(-3));
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
  }
  await page.waitForTimeout(1200);
  console.log('visible buttons at entry:', (await page.evaluate('(' + JS_BUTTONS + ')()')).length);
  await snap('entry');

  const visited = new Set();
  for (let step = 1; step <= 20; step++) {
    const btns = await page.evaluate('(' + JS_BUTTONS + ')()');
    const cand = btns.filter(b => !visited.has(b.txt)).slice(0, 12);
    if (!cand.length) break;
    const b = cand[0];
    visited.add(b.txt);
    try {
      await page.getByText(b.txt, { exact: false }).first().click({ timeout: 1800, force: true });
      await page.waitForTimeout(450);
      await snap('click_' + b.txt.replace(/[^A-Za-z0-9\u4e00-\u9fff]+/g, '_').slice(0, 24));
    } catch (_) {}
  }

  const rt = {};
  rt.lang_initial = await page.evaluate(() => window.__pokefanZH && window.__pokefanZH.lang);
  rt.title_zh = await page.title();
  rt.html_lang_zh = await page.evaluate(() => document.documentElement.lang);
  await page.evaluate(() => window.__pokefanZH.setLang('ja'));
  await page.waitForTimeout(250);
  rt.title_ja = await page.title();
  rt.html_lang_ja = await page.evaluate(() => document.documentElement.lang);
  rt.ja_has_kana = KANA.test(rt.title_ja);
  await page.evaluate(() => window.__pokefanZH.setLang('zh'));
  await page.waitForTimeout(250);
  rt.title_back = await page.title();
  rt.roundtrip_ok = rt.title_zh === rt.title_back && rt.ja_has_kana;
  rt.version = await page.evaluate(() => window.__pokefanZH && window.__pokefanZH.version);
  rt.dictSize = await page.evaluate(() => window.__pokefanZH && window.__pokefanZH.dictSize);
  console.log('ROUNDTRIP:', JSON.stringify(rt));
  fs.writeFileSync(path.join(ROOT, 'report', 'crawl.json'), JSON.stringify({
    url: URL, screens, residual: [...allResidual].sort(), residual_count: allResidual.size,
    pageerrors: errors, console_errors: consoleErrors.slice(0, 30), failed_requests: failedReqs.slice(0, 30), screenshots: shots, roundtrip: rt
  }, null, 1), 'utf8');
  console.log(`\nSUMMARY screens=${screens} residual=${allResidual.size} pageerrors=${errors.length} console_errors=${consoleErrors.length}`);
} finally {
  await browser.close();
}
