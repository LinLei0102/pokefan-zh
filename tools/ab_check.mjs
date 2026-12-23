#!/usr/bin/env node
// A/B 回归：日文模式逐字还原 + 切语言后继续点击交互无 React 异常
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
const ROOT = path.resolve(import.meta.dirname, '..');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const code = fs.readFileSync(path.join(ROOT, 'pokefan-zh.user.js'), 'utf8');
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 460, height: 820 }, locale: 'ja-JP' });
await ctx.addInitScript({ content: code });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto('https://pokefan.app/', { waitUntil: 'domcontentloaded', timeout: 60000 });
const SEL = 'button,[role=button],a';
for (let attempt = 0; attempt < 3; attempt++) {
  for (let t = 0; t < 20; t++) {
    const n = await page.evaluate(s => [...document.querySelectorAll(s)].filter(b => b.offsetParent !== null).length, SEL);
    if (n > 2) break;
    await page.waitForTimeout(700);
  }
  const n = await page.evaluate(s => [...document.querySelectorAll(s)].filter(b => b.offsetParent !== null).length, SEL);
  if (n > 2) break;
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
}
console.log('visible buttons before entry:', await page.evaluate(s => [...document.querySelectorAll(s)].filter(b => b.offsetParent !== null).length, SEL));
await page.getByText('立即免费开始', { exact: false }).first().click({ force: true, timeout: 3000 }).catch(() => {});
await page.waitForTimeout(900);
const readBtns = () => page.evaluate(s => [...document.querySelectorAll(s)]
  .filter(b => b.offsetParent !== null)
  .map(b => ((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')).trim().replace(/\s+/g, ' ')).filter(Boolean), SEL);
const zhTexts = await readBtns();
await page.screenshot({ path: path.join(ROOT, 'report', 'screenshots', 'AB_zh.png') });

await page.evaluate(() => window.__pokefanZH.setLang('ja'));
await page.waitForTimeout(300);
const jaTexts = await readBtns();
await page.screenshot({ path: path.join(ROOT, 'report', 'screenshots', 'AB_ja.png') });
// 日文模式下点击一个选项，然后再切回中文并点击另一个选项
await page.locator('button').filter({ hasText: 'とじる' }).first().click({ force: true, timeout: 2000 }).catch(() => {});
await page.evaluate(() => window.__pokefanZH.setLang('zh'));
await page.waitForTimeout(300);
await page.locator('button').filter({ hasText: '取消' }).first().click({ force: true, timeout: 2000 }).catch(() => {});
await page.waitForTimeout(300);

const KANA = /[\u3040-\u309e\u30a0-\u30fa\u30fc-\u30ff]/;
console.log('ZH buttons:', JSON.stringify(zhTexts));
console.log('JA buttons:', JSON.stringify(jaTexts));
console.log('JA has kana:', jaTexts.some(t => KANA.test(t)), 'ZH has kana:', zhTexts.some(t => KANA.test(t)));
console.log('pageerrors after A/B interactions:', errs.length, errs.slice(0, 3));
const canvasOk = await page.evaluate(() =>
  CanvasRenderingContext2D.prototype.fillText.toString().includes('trString') &&
  CanvasRenderingContext2D.prototype.strokeText.toString().includes('trString'));
console.log('canvas fillText/strokeText hook:', canvasOk ? 'OK' : 'MISSING');

// 打字机回归：同一文本节点逐字增长，最终必须翻成中文（不能被首帧的「お」冻住缓存）
const typewriter = await page.evaluate(async () => {
  const div = document.createElement('div');
  div.setAttribute('data-zh-test', '1');
  const node = document.createTextNode('');
  div.appendChild(node);
  document.body.appendChild(div);
  const frames = [];
  const full = 'おかえり.ひと休みしていく？';
  for (let i = 1; i <= full.length; i++) {
    node.nodeValue = full.slice(0, i);
    await new Promise(r => setTimeout(r, 20));
    frames.push(node.nodeValue);
  }
  await new Promise(r => setTimeout(r, 120));
  const out = node.nodeValue;
  div.remove();
  return { out, frames };
});
console.log('typewriter frames:', JSON.stringify(typewriter.frames));
console.log('typewriter final:', JSON.stringify(typewriter.out));
const twOk = typewriter.out.includes('欢迎回来') && !KANA.test(typewriter.out) &&
  typewriter.frames.every(f => !KANA.test(f)) &&
  typewriter.frames.some(f => f.length > 0 && f.length < typewriter.out.length);

// 复用节点回归：节点先被预填整句（打字机开关不会触发），再逐字重播罗伊台词
const reused = await page.evaluate(async () => {
  const full = 'あと3匹だ.門を出てすぐの平原にいるぞ。';
  const div = document.createElement('div');
  const node = document.createTextNode(full);
  div.appendChild(node);
  document.body.appendChild(div);
  await new Promise(r => setTimeout(r, 80));
  const frames = [];
  for (let i = 1; i <= full.length; i++) {
    node.nodeValue = full.slice(0, i);
    await new Promise(r => setTimeout(r, 20));
    frames.push(node.nodeValue);
  }
  await new Promise(r => setTimeout(r, 120));
  const out = node.nodeValue;
  div.remove();
  return { out, frames };
});
console.log('reused-node mid frames:', JSON.stringify(reused.frames.slice(14, 18)));
console.log('reused-node final:', JSON.stringify(reused.out));
const reusedOk = reused.out.includes('还剩3只') && !KANA.test(reused.out) &&
  reused.frames.slice(2).every(f => !KANA.test(f));

// 标点变体 + 前缀失配回归：全文用全角句号（词典键为半角 .），逐帧不得闪回日文
const punct = await page.evaluate(async () => {
  const full = 'あと3匹だ。門を出てすぐの平原にいるぞ。';
  const div = document.createElement('div');
  const node = document.createTextNode('');
  div.appendChild(node);
  document.body.appendChild(div);
  const frames = [];
  for (let i = 1; i <= full.length; i++) {
    node.nodeValue = full.slice(0, i);
    await new Promise(r => setTimeout(r, 20));
    frames.push(node.nodeValue);
  }
  await new Promise(r => setTimeout(r, 120));
  const out = node.nodeValue;
  div.remove();
  return { out, frames };
});
console.log('punct-variant frames:', JSON.stringify(punct.frames));
console.log('punct-variant final:', JSON.stringify(punct.out));
const punctOk = punct.out.includes('还剩3只') && !KANA.test(punct.out) &&
  punct.frames.every(f => !KANA.test(f));

// 纯数值回归：以数字开头的长词典句不得把 HP / 进度数字预测成「请」「使」
const nums = await page.evaluate(async () => {
  const div = document.createElement('div');
  const node = document.createTextNode('0');
  div.appendChild(node);
  document.body.appendChild(div);
  await new Promise(r => setTimeout(r, 80));
  const out = [];
  for (const v of ['0', '1', '2', '0/1', '3/3', '100/100']) {
    node.nodeValue = v;
    await new Promise(r => setTimeout(r, 40));
    out.push([v, node.nodeValue]);
  }
  div.remove();
  return out;
});
console.log('numeric nodes:', JSON.stringify(nums));
const numsOk = nums.every(([a, b]) => a === b);

// 前导省略号 + 标点变体回归：服务端把「……おめえ、」发成「……おめえ, 」，
// 不得因首字符非假名而被前缀索引排除，中文须随打字机逐字出现且无假名残留
const lead = await page.evaluate(async () => {
  const full = '……おめえ, さっきからおれのウキばかり見てるな。';
  const div = document.createElement('div');
  const node = document.createTextNode('');
  div.appendChild(node);
  document.body.appendChild(div);
  const frames = [];
  for (let i = 1; i <= full.length; i++) {
    node.nodeValue = full.slice(0, i);
    await new Promise(r => setTimeout(r, 20));
    frames.push(node.nodeValue);
  }
  const out = node.nodeValue;
  div.remove();
  return { out, frames };
});
console.log('leading-ellipsis final:', JSON.stringify(lead.out));
const leadOk = lead.out.includes('你呀') && lead.out.includes('浮标') && !KANA.test(lead.out) &&
  lead.frames.every(f => !KANA.test(f));
await browser.close();
if (errs.length || !jaTexts.some(t => KANA.test(t)) || zhTexts.some(t => KANA.test(t)) || !canvasOk || !twOk || !reusedOk || !punctOk || !numsOk || !leadOk) process.exitCode = 1;
