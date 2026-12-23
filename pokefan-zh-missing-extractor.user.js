// ==UserScript==
// @name         口袋幻想 漏翻提取器
// @namespace    https://pokefan.app/zh-cn/extractor
// @version      1.0.0
// @description  在已登录的《口袋幻想》页面中收集残留日文文案（含服务端下发内容），导出 JSON 供补译
// @author       Pokefan ZH
// @match        https://pokefan.app/*
// @run-at       document-idle
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @noframes
// ==/UserScript==
(() => {
  'use strict';
  const KEY = 'pokefan_zh_missing_texts';
  const KANA = /[\u3040-\u309e\u30a0-\u30fa\u30fc-\u30ff]/;
  const PATH = /^\/game\/|^\/icons\/|\.(?:webp|png|mp3|ico|js|css)$/;
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE']);
  const get = (k, d) => { try { return GM_getValue(k, d); } catch (_) { return d; } };
  const set = (k, v) => { try { GM_setValue(k, v); } catch (_) {} };

  let collected = new Set();
  try { collected = new Set(JSON.parse(get(KEY, '[]') || '[]')); } catch (_) {}
  let skipNames = [];
  try { skipNames = JSON.parse(localStorage.getItem('pokefan_zh_skip_names') || '[]'); } catch (_) {}

  function scan() {
    const out = new Set();
    const add = s => {
      if (typeof s !== 'string') return;
      const t = s.trim();
      if (t.length < 1 || t.length > 600) return;
      if (!KANA.test(t) || PATH.test(t) || skipNames.includes(t)) return;
      out.add(t);
    };
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = tw.nextNode())) {
      let el = n.parentElement, bad = false;
      while (el) { if (SKIP_TAGS.has(el.tagName)) { bad = true; break; } el = el.parentElement; }
      if (!bad) add(n.nodeValue);
    }
    for (const el of document.querySelectorAll('[title],[placeholder],[alt],[aria-label]')) {
      for (const a of ['title', 'placeholder', 'alt', 'aria-label']) add(el.getAttribute(a));
    }
    add(document.title);
    for (const t of out) collected.add(t);
    set(KEY, JSON.stringify([...collected].sort()));
    return [...out].sort();
  }

  // 捕获 canvas 内日文（战斗飘字、NPC 气泡、名字）
  const proto = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
  if (proto) {
    for (const fn of ['fillText', 'strokeText']) {
      const orig = proto[fn];
      if (typeof orig === 'function') {
        proto[fn] = function (text, ...rest) {
          if (typeof text === 'string' && KANA.test(text) && !PATH.test(text) && !skipNames.includes(text.trim())) {
            collected.add(text.trim());
            set(KEY, JSON.stringify([...collected].sort()));
          }
          return orig.call(this, text, ...rest);
        };
      }
    }
  }

  function exportJSON(data, filename) {
    const text = JSON.stringify({ url: location.href, time: new Date().toISOString(), items: data }, null, 1);
    try {
      const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (_) {}
    try { navigator.clipboard.writeText(text); } catch (_) {}
    console.log('[口袋幻想漏翻提取器] 已导出 ' + data.length + ' 条：\n' + text);
  }

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('扫描当前页面漏翻并导出', () => exportJSON(scan(), 'pokefan-missing-current.json'));
    GM_registerMenuCommand('导出累计漏翻清单（跨页面）', () => exportJSON([...collected].sort(), 'pokefan-missing-all.json'));
    GM_registerMenuCommand('清空累计漏翻清单', () => { collected = new Set(); set(KEY, '[]'); });
  }
  window.__pokefanMissing = { scan, all: () => [...collected].sort(), clear: () => { collected = new Set(); set(KEY, '[]'); } };
})();
