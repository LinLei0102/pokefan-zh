// ==UserScript==
// @name         口袋幻想 简体中文汉化
// @namespace    https://pokefan.app/zh-cn
// @version      __VERSION__
// @description  为《口袋幻想》(pokefan.app) 提供全量简体中文覆盖层；脚本管理器菜单或 Alt+L 切换中日文
// @author       Pokefan ZH
// @icon         https://pokefan.app/icons/icon-192.png
// @match        https://pokefan.app/*
// @run-at       document-start
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @noframes
// ==/UserScript==
(() => {
  'use strict';
  const VERSION = '__VERSION__';
  const DICT = __DICT__;
  const DICT_SIG = VERSION + ':' + Object.keys(DICT).length;
  const STORE_KEY = 'pokefan_zh_lang';
  const SKIP_KEY = 'pokefan_zh_skip_names';

  // 日本语检出：假名（允许的「・」是中英文通用中点，不算残留）
  const KANA = /[\u3040-\u309e\u30a0-\u30fa\u30fc-\u30ff]/;
  const CJK_OR_KANA = /[\u3040-\u309f\u30a0-\u30ff\u3400-\u9fff]/;
  const NUM_RUN = /(\d[\d,]*(?:\.\d+)?%?)/g;
  const SPLIT_PARTS = /\s*(?:·|｜|\|)\s*/;

  const norm = (s) => s
    .replace(/[\uFF10-\uFF19]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[\uFF05]/g, '%')
    .replace(/[\u00A0\u3000]/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/…+/g, '…').replace(/\.{3,}/g, '…')
    .replace(/。/g, '.').replace(/？/g, '?').replace(/！/g, '!')
    .replace(/、/g, ',').replace(/,\s+/g, ',').replace(/…\s+/g, '…')
    .replace(/\s+/g, ' ').trim();

  // 精确词典 + 归一化索引，入口即构建（禁止懒初始化）
  const EXACT = Object.create(null);
  const NORM = Object.create(null);
  const LC = Object.create(null);
  for (const k in DICT) {
    EXACT[k] = DICT[k];
    const nk = norm(k);
    if (nk) {
      if (!(nk in NORM)) NORM[nk] = DICT[k];
      const lk = nk.toLowerCase();
      if (!(lk in LC)) LC[lk] = DICT[k];
    }
  }
  // 长词优先的短语表，用于兜底替换（仅 >= 2 字符的键，避免单字误伤）
  const PHRASES = Object.keys(DICT)
    .filter(k => k.length >= 2 && CJK_OR_KANA.test(k) && !/^[\s\d\W_]+$/.test(k))
    .sort((a, b) => b.length - a.length);

  // 数字模板：把词典中带数字的动态文案泛化为正则，支持 Lv30 / 6つ 等运行时数值
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const NUM_TOKEN = /(\d[\d,]*(?:\.\d+)?)/g;
  const TPL = [];
  for (const k in DICT) {
    if (!/\d/.test(k) || !KANA.test(k)) continue;
    const zh = DICT[k];
    const na = k.match(NUM_TOKEN), nb = zh.match(NUM_TOKEN);
    if (!na || !nb || na.length !== nb.length || na.length > 4) continue;
    let g = 0;
    const pat = k.split(NUM_TOKEN).map(p => /^\d/.test(p) ? '(\\d[\\d,]*(?:\\.\\d+)?)' : escRe(p)).join('');
    let i = 0;
    const tpl = zh.replace(NUM_TOKEN, () => '$' + (++i));
    TPL.push({ re: new RegExp('^' + pat + '$'), tpl });
  }
  TPL.sort((a, b) => b.re.source.length - a.re.source.length);

  // 占位符模板：把 {name} / {count} 词条泛化，接住服务端已填好值的对话
  const normPunct = s => s
    .replace(/…+/g, '…')
    .replace(/\.{3,}/g, '…')
    .replace(/。/g, '.')
    .replace(/？/g, '?')
    .replace(/！/g, '!')
    .replace(/、/g, ',')
    .replace(/,\s+/g, ',')
    .replace(/…\s+/g, '…');
  // 前导标点/空白不参与前缀匹配，台词以 …… / 「 / ( 开头也能走打字机预测
  const LEAD_PUNCT_RE = /^[\s….,、。!?！？「」『』（《(【\[:：;；\-—~〜'"*]+/;
  const indexKey = s => normPunct(s).replace(LEAD_PUNCT_RE, '');
  const PH_TPL = [];
  for (const k in DICT) {
    if (!/\{(?:name|count)\}/.test(k) || KANA.test(DICT[k])) continue;
    let g = 0;
    const pat = normPunct(k).split(/(\{name\}|\{count\})/g).map(p => {
      if (p === '{name}') { g++; return '(.+?)'; }
      if (p === '{count}') { g++; return '(\\d[\\d,]*(?:\\.\\d+)?)'; }
      return escRe(p);
    }).join('');
    let i = 0;
    const tpl = DICT[k].replace(/\{(?:name|count)\}/g, () => '$' + (++i));
    PH_TPL.push({ re: new RegExp('^' + pat + '$'), tpl });
  }
  PH_TPL.sort((a, b) => b.re.source.length - a.re.source.length);

  // 子串短语兜底：服务端下发的「已知词 + 数量 / 动态值」拼接串
  // 仅收长度 >=3 的词条与少量经过核对的安全两字短词；按长词优先单次扫描替换
  const SAFE_SHORT = new Set(['残り', '期限', '報酬', '宿屋', '時間', '魚を', '入手', '効果', '出現', '変更', '合成', '図鑑', '称号', '炎の', '秒）', '分）', '個）', '回）', '本）',
    '登場', '遺言', '継続', '進化時', '共鳴', '速攻', '突進', '守護', '成長']);
  const SUB_KEYS = Object.keys(DICT)
    .filter(k => (k.length >= 3 || SAFE_SHORT.has(k)) && CJK_OR_KANA.test(k))
    .sort((a, b) => b.length - a.length);
  const SUB_RE = new RegExp('(' + SUB_KEYS.map(escRe).join('|') + ')', 'g');
  const KANA_G = /[\u3040-\u309e\u30a0-\u30fa\u30fc-\u30ff]/g;
  const CJK_OR_KANA_G = /[\u3040-\u309f\u30a0-\u30ff\u3400-\u9fff]/g;

  // 前缀索引：打字机逐字显示时，用已完成的前缀预测整句并按比例同步揭示中文
  // 索引键与匹配串都做标点归一化，半角 . / 全角 。 不会打断前缀链
  const PREFIX1 = new Map(), PREFIX2 = new Map();
  const seenNK = new Set();
  for (const k of SUB_KEYS) {
    // 剥掉前导标点后首字必须是假名/汉字：纯数值/拉丁长句不能进前缀索引，否则 HP/进度会被误判
    if (k.length < 4 || KANA.test(DICT[k])) continue;
    const ik = indexKey(k);
    if (ik.length < 3 || !CJK_OR_KANA.test(ik[0])) continue;
    if (seenNK.has(ik)) continue; // 标点变体归一化后去重，避免误判为多候选
    seenNK.add(ik);
    const a = ik[0], b = ik.slice(0, 2);
    if (!PREFIX1.has(a)) PREFIX1.set(a, []);
    PREFIX1.get(a).push({ k: ik, zh: DICT[k] });
    if (!PREFIX2.has(b)) PREFIX2.set(b, []);
    PREFIX2.get(b).push({ k: ik, zh: DICT[k] });
  }
  function prefixCandidates(s) {
    const ik = indexKey(s);
    if (!ik) return [];
    const cand = ik.length >= 2 ? (PREFIX2.get(ik.slice(0, 2)) || []) : (PREFIX1.get(ik[0]) || []);
    return { ik, matches: cand.filter(x => x.k.startsWith(ik)) };
  }
  function hasPrefixCandidate(s) {
    const r = prefixCandidates(s);
    return r.matches.some(x => x.k.length > r.ik.length);
  }
  function commonPrefix(arr) {
    if (!arr.length) return '';
    let p = arr[0];
    for (let i = 1; i < arr.length; i++) {
      let j = 0;
      while (j < p.length && j < arr[i].length && p[j] === arr[i][j]) j++;
      p = p.slice(0, j);
      if (!p) break;
    }
    return p;
  }
  // 返回 null 表示无可用前缀候选（交给常规管线）；否则返回当前应显示的中文前缀
  function progressiveTranslate(s) {
    if (!s) return '';
    const hit = exactLookup(s);
    if (hit !== null) return hit;
    // 纯数字/纯拉丁/符号（HP、进度 0/1、Lv 等）绝不进入前缀预测
    if (!CJK_OR_KANA.test(s)) return null;
    const { ik, matches } = prefixCandidates(s);
    if (!matches.length) return null;
    // 标点变体归一化后的整句命中（如半角逗号 + 空格 vs 全角顿号）
    const eq = matches.find(x => x.k === ik);
    if (eq) return eq.zh;
    const longer = matches.filter(x => x.k.length > ik.length);
    if (!longer.length) return null;
    if (longer.length === 1) {
      const k = longer[0].k, z = longer[0].zh;
      const n = Math.min(z.length, Math.max(1, Math.ceil(z.length * ik.length / k.length)));
      return z.slice(0, n);
    }
    return commonPrefix(longer.map(x => x.zh));
  }

  const rawGet = (k, def) => {
    try {
      if (typeof GM_getValue === 'function') return GM_getValue(k, def);
    } catch (_) {}
    try { const v = localStorage.getItem(k); return v === null ? def : v; } catch (_) { return def; }
  };
  const rawSet = (k, v) => {
    try { if (typeof GM_setValue === 'function') GM_setValue(k, v); } catch (_) {}
    try { localStorage.setItem(k, String(v)); } catch (_) {}
  };

  // 前缀预测在水合完成后才启用，避免改动 Next.js 首屏文本触发 React #418
  let hydrated = false;
  function enableProgressive() { hydrated = true; }
  if (document.readyState === 'complete') setTimeout(enableProgressive, 600);
  else {
    window.addEventListener('load', () => setTimeout(enableProgressive, 600), { once: true });
    setTimeout(enableProgressive, 4000);
  }

  let lang = rawGet(STORE_KEY, 'zh');
  if (lang !== 'zh' && lang !== 'ja') lang = 'zh';
  let skipNames = [];
  try { skipNames = JSON.parse(rawGet(SKIP_KEY, '[]') || '[]'); } catch (_) {}

  const hasKana = s => KANA.test(s);
  const clean = (s) => !hasKana(s);

  function exactLookup(s) {
    if (s in EXACT) return EXACT[s];
    const n = norm(s);
    if (n in NORM) return NORM[n];
    const l = n.toLowerCase();
    if (l in LC) return LC[l];
    return null;
  }

  // 数字交错的分段翻译： React 常把 "たいまつを" + 1 + "本 手に入れた（" + 3 + "本）"
  // 拆成多个相邻文本节点或单个含数字节点，逐段查词典后保留数字。
  function numberSplitPass(s) {
    if (!/\d/.test(s)) return null;
    const parts = s.split(NUM_RUN);
    let translated = 0;
    let japanese = 0;
    const out = parts.map(p => {
      if (!p || /^[\d,]+%?$/.test(p)) return p;
      if (!CJK_OR_KANA.test(p)) return p;
      japanese++;
      const t = exactLookup(p);
      if (t !== null) { translated++; return t; }
      return p;
    });
    if (!japanese || translated !== japanese) return null;
    const res = out.join('');
    return clean(res) ? res : null;
  }

  // 分隔符复合串：逐段翻译
  function compoundPass(s) {
    if (!SPLIT_PARTS.test(s)) return null;
    const parts = s.split(SPLIT_PARTS);
    if (parts.length < 2) return null;
    let changed = 0;
    const out = parts.map(p => {
      const t = trString(p);
      if (t !== p) changed++;
      return t;
    });
    return changed ? out.join(' · ') : null;
  }

  // 短语级兜底：只对含假名的串做长词替换，要求结果无假名才放行
  function phrasePass(s) {
    let out = s;
    for (let i = 0; i < PHRASES.length; i++) {
      const k = PHRASES[i];
      if (out.includes(k)) out = out.split(k).join(DICT[k]);
    }
    return (out !== s && clean(out)) ? out : null;
  }

  // 子串短语兜底：处理服务端动态拼接的「已知词 + ×N / : 值」等，
  // 日文残留超过 25% 时拒绝输出，避免半日半中
  function substringPass(s) {
    SUB_RE.lastIndex = 0;
    let hits = 0;
    const out = s.replace(SUB_RE, m => {
      const t = EXACT[m];
      if (t && t !== m) { hits++; return t; }
      return m;
    });
    if (!hits) return null;
    // 子串兜底不允许残留任何假名（如「嫩叶の长袍」），宁可留原文等精确词条
    if (KANA.test(out)) return null;
    return out;
  }

  // 卡牌多效果逐段翻译：按「、/。」切分，要求每段都完整命中精确词典或数字模板
  function matchEffectSeg(seg) {
    const hit = exactLookup(seg);
    if (hit !== null) return hit;
    for (let i = 0; i < TPL.length; i++) {
      if (TPL[i].re.test(seg)) {
        const out = seg.replace(TPL[i].re, TPL[i].tpl);
        if (clean(out)) return out;
      }
    }
    return null;
  }
  function effectListPass(s) {
    if (!/[、。]/.test(s)) return null;
    const parts = s.split(/([、。])/);
    let out = '', n = 0;
    for (const p of parts) {
      if (p === '、' || p === '。') { out += p === '、' ? '，' : '。'; continue; }
      if (!p.trim()) { out += p; continue; }
      const t = matchEffectSeg(p.trim());
      if (t === null) return null;
      out += t;
      n++;
    }
    return n >= 2 && clean(out) ? out : null;
  }

  function trString(s) {
    if (typeof s !== 'string' || s.length === 0) return s;
    if (!CJK_OR_KANA.test(s)) {
      // 纯拉丁/数字/符号仅做精确查表（如 TAP TO START），不做模糊替换
      const t = exactLookup(s);
      return t !== null ? t : s;
    }
    if (skipNames.includes(s)) return s;
    if (!hasKana(s) && !/\d/.test(s)) {
      // 纯汉字/汉字复合串（有償/無償/報酬: 後綴詞「待人」等）
      const t = exactLookup(s);
      if (t !== null) return t;
      const sub = substringPass(s);
      return sub !== null ? sub : s;
    }
    // 1. 精确词典
    const exact = exactLookup(s);
    if (exact !== null) return exact;
    // 1b. 数字模板
    for (let i = 0; i < TPL.length; i++) {
      if (TPL[i].re.test(s)) {
        const out = s.replace(TPL[i].re, TPL[i].tpl);
        if (clean(out)) return out;
      }
    }
    // 1b2. 卡牌多效果拼接（「AにNダメージ、次のターン攻撃できない」等）：
    // 每段都必须由精确词典或数字模板无假名译出，否则放弃，避免误伤普通对话
    const list = effectListPass(s);
    if (list !== null) return list;
    // 1c. 占位符模板（服务端已填值的 {name} / {count} 对话）
    const ns = normPunct(s);
    for (let i = 0; i < PH_TPL.length; i++) {
      const m = ns.match(PH_TPL[i].re);
      if (m) {
        if (m.slice(1).some(x => !x)) continue;
        // 捕获组优先按词典精确翻译已知专名（卡牌/魔物/NPC）；
        // 未命中的视为玩家自建名，原样保留（符合术语表「绝对保留原文」）
        const groups = m.slice(1).map(x => {
          const hit = exactLookup(x);
          return hit !== null ? hit : x;
        });
        return PH_TPL[i].tpl.replace(/\$(\d+)/g, (_, n) => groups[+n - 1]);
      }
    }
    // 2. 数字交错
    const num = numberSplitPass(s);
    if (num !== null) return num;
    // 3. 复合分隔符
    const comp = compoundPass(s);
    if (comp !== null) return comp;
    // 4. 短语兜底
    const phrase = phrasePass(s);
    if (phrase !== null) return phrase;
    // 5. 子串短语兜底（服务端动态拼接）
    const sub = substringPass(s);
    if (sub !== null) return sub;
    return s; // 宁可留原文，绝不输出大面积半日半中
  }

  // ---- DOM 节点安全：只改 Text.nodeValue，绝不重建节点 ----
  const origText = new WeakMap(); // textNode -> {sig, orig}
  const origAttr = new WeakMap(); // element -> {sig, attr: orig}
  const ATTRS = ['title', 'placeholder', 'alt', 'aria-label', 'content'];
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT', 'SVG', 'MATH', 'TITLE']);

  function shouldSkipNode(node) {
    if (!node || node.nodeType !== 3) return true;
    const p = node.parentElement;
    if (!p) return true;
    if (SKIP_TAGS.has(p.tagName)) return true;
    if (p.isContentEditable || p.closest('[contenteditable="true"],[data-zh-skip]')) return true;
    const v = node.nodeValue;
    if (!v || !v.trim()) return true;
    if (skipNames.includes(v.trim())) return true;
    return false;
  }

  function applyText(node) {
    if (shouldSkipNode(node)) return;
    const cur = node.nodeValue;
    let rec = origText.get(node);
    if (!rec || rec.sig !== DICT_SIG) {
      // 单个假名节点几乎必然是打字机首帧，提前进入逐字模式以免露出日文
      rec = { sig: DICT_SIG, orig: cur, last: null, typing: cur.length <= 1 && KANA.test(cur) };
      origText.set(node, rec);
    } else if (cur !== rec.last) {
      // 游戏侧改写了文本（打字机逐字显示 / 数值刷新），以当前值作为新原文基准
      if (lang === 'zh' && cur.length > rec.orig.length && cur.startsWith(rec.orig)) {
        rec.typing = true;
      }
      rec.orig = cur;
    }
    let target;
    if (lang === 'zh') {
      // 打字机模式不依赖「增长」检测：节点被复用/预填过时，只要当前串能锁定
      // 唯一词典候选，照样按比例同步揭示中文；不确定时再回退常规管线
      const prog = (rec.typing || hydrated) ? progressiveTranslate(rec.orig) : null;
      const normal = trString(rec.orig);
      if (prog !== null && prog !== '') target = prog;
      else if (rec.typing && prog === '') target = '';
      else if (CJK_OR_KANA.test(rec.orig) && normal === rec.orig && rec.last && !KANA.test(rec.last) && (rec.typing || hydrated) && hasPrefixCandidate(rec.orig)) {
        // 打字机中途前缀失配时保持上一帧中文，绝不闪回日文原文
        target = rec.last;
      } else target = normal;
    } else {
      target = rec.orig;
    }
    rec.last = target;
    if (node.nodeValue !== target) node.nodeValue = target;
  }

  function applyAttrs(el) {
    if (!el || el.nodeType !== 1 || SKIP_TAGS.has(el.tagName)) return;
    if (el.closest('[data-zh-skip]')) return;
    let rec = origAttr.get(el);
    if (!rec || rec.sig !== DICT_SIG) {
      rec = { sig: DICT_SIG, vals: Object.create(null) };
      origAttr.set(el, rec);
    }
    for (const a of ATTRS) {
      if (!(a in rec.vals)) rec.vals[a] = el.getAttribute(a);
      const orig = rec.vals[a];
      if (orig === null) continue;
      if (a === 'content' && el.tagName !== 'META') continue;
      const target = lang === 'zh' ? trString(orig) : orig;
      if (el.getAttribute(a) !== target) el.setAttribute(a, target);
    }
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { applyText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) {
      if (SKIP_TAGS.has(root.tagName)) return;
      applyAttrs(root);
    }
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(n) {
        if (n.nodeType === 3) return shouldSkipNode(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        if (SKIP_TAGS.has(n.tagName) || n.hasAttribute('data-zh-skip')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === 3) applyText(n);
      else applyAttrs(n);
    }
  }

  function applyDocumentTitle() {
    const el = document.querySelector('title');
    if (!el) return;
    let rec = origText.get(el);
    if (!rec || rec.sig !== DICT_SIG) { rec = { sig: DICT_SIG, orig: el.textContent }; origText.set(el, rec); }
    const target = lang === 'zh' ? trString(rec.orig) : rec.orig;
    if (el.textContent !== target) el.textContent = target;
    if (document.title !== target) document.title = target;
  }

  // ---- canvas 文本钩子：战斗飘字 / NPC 气泡 / 名字 ----
  let canvasHooked = false;
  function hookCanvas() {
    if (canvasHooked) return;
    const Ctor = (typeof unsafeWindow !== 'undefined' ? unsafeWindow.CanvasRenderingContext2D : window.CanvasRenderingContext2D);
    const proto = Ctor && Ctor.prototype;
    if (!proto) return;
    canvasHooked = true;
    for (const fn of ['fillText', 'strokeText']) {
      const original = proto[fn];
      if (typeof original !== 'function') continue;
      proto[fn] = function (text, ...rest) {
        let v = text;
        if (lang === 'zh' && typeof v === 'string') {
          const t = trString(v);
          if (t !== v) v = t;
        }
        return original.call(this, v, ...rest);
      };
    }
  }

  // ---- 调度：MutationObserver 微任务内同步补翻 + 同帧 rAF + 短时快速补扫 ----
  let burstUntil = 0;
  let burstTimer = null;
  function sweepBurst() {
    if (performance.now() < burstUntil) {
      walk(document.documentElement);
      applyDocumentTitle();
      burstTimer = setTimeout(sweepBurst, 50);
    } else burstTimer = null;
  }
  function kickBurst() {
    burstUntil = Math.max(burstUntil, performance.now() + 1000);
    if (!burstTimer) sweepBurst();
  }

  function startObserver() {
    const mo = new MutationObserver((mutations) => {
      if (lang !== 'zh') return;
      let hit = false;
      for (const m of mutations) {
        if (m.type === 'characterData') { if (shouldSkipNode(m.target)) continue; applyText(m.target); hit = true; }
        else if (m.type === 'childList') {
          for (const n of m.addedNodes) {
            if (n.nodeType === 3) { applyText(n); hit = true; }
            else if (n.nodeType === 1) { walk(n); hit = true; }
          }
        } else if (m.type === 'attributes' && m.target.nodeType === 1) {
          applyAttrs(m.target); hit = true;
        }
      }
      applyDocumentTitle();
      if (hit) kickBurst();
    });
    mo.observe(document.documentElement, {
      subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ATTRS
    });
    document.addEventListener('animationend', () => { if (lang === 'zh') walk(document.documentElement); }, true);
    document.addEventListener('transitionend', () => { if (lang === 'zh') walk(document.documentElement); }, true);
  }

  function setLang(next, rescan = true) {
    lang = next === 'ja' ? 'ja' : 'zh';
    rawSet(STORE_KEY, lang);
    document.documentElement.setAttribute('lang', lang === 'zh' ? 'zh-CN' : 'ja');
    if (rescan) {
      walk(document.documentElement);
      applyDocumentTitle();
    }
    refreshMenu();
    return lang;
  }

  let menuRegistered = false;
  function refreshMenu() {
    if (!menuRegistered || typeof GM_registerMenuCommand !== 'function') return;
    // 菜单项文本无法原地改写，首次注册两个固定入口并在快捷键切换时给出明确提示
  }
  function registerMenus() {
    if (typeof GM_registerMenuCommand !== 'function') return;
    menuRegistered = true;
    GM_registerMenuCommand('切换语言：当前 ' + (lang === 'zh' ? '简体中文（点此切回日文）' : '日文（点此切为中文）'), () => {
      setLang(lang === 'zh' ? 'ja' : 'zh');
    });
    GM_registerMenuCommand('重新扫描并补翻当前页面', () => {
      setLang('zh', true);
      kickBurst();
    });
    GM_registerMenuCommand('添加玩家名到不译名单', () => {
      const name = prompt('输入需要保持原文的名字：');
      if (name && name.trim() && !skipNames.includes(name.trim())) {
        skipNames.push(name.trim());
        rawSet(SKIP_KEY, JSON.stringify(skipNames));
        setLang('zh', true);
      }
    });
    GM_registerMenuCommand('清空不译名单', () => {
      skipNames = [];
      rawSet(SKIP_KEY, '[]');
      setLang('zh', true);
    });
  }

  function boot() {
    if (window.__pokefanBooted) return;
    window.__pokefanBooted = true;
    document.documentElement.setAttribute('lang', lang === 'zh' ? 'zh-CN' : 'ja');
    hookCanvas();
    if (lang === 'zh') { walk(document.documentElement); applyDocumentTitle(); }
    startObserver();
    registerMenus();
    document.addEventListener('keydown', (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        setLang(lang === 'zh' ? 'ja' : 'zh');
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        setLang('zh', true);
        kickBurst();
      }
    }, true);
    requestAnimationFrame(() => { if (lang === 'zh') { walk(document.documentElement); applyDocumentTitle(); } });
    window.addEventListener('load', () => { if (lang === 'zh') kickBurst(); });
  }

  const API = {
    version: VERSION,
    dictSize: Object.keys(DICT).length,
    get lang() { return lang; },
    setLang,
    translate: trString,
    addSkip(name) { if (name && !skipNames.includes(name)) { skipNames.push(name); rawSet(SKIP_KEY, JSON.stringify(skipNames)); } },
    get skipList() { return skipNames.slice(); },
    clearSkip() { skipNames = []; rawSet(SKIP_KEY, '[]'); setLang('zh', true); },
    rescan() { setLang('zh', true); kickBurst(); },
    bootAt: typeof unsafeWindow !== 'undefined' && unsafeWindow.__pokefanZH ? 'document-start' : 'document-start'
  };
  window.__pokefanZH = API;
  try { if (typeof unsafeWindow !== 'undefined') unsafeWindow.__pokefanZH = API; } catch (_) {}

  function ensureBoot() {
    if (document.documentElement) { boot(); return; }
    const mo = new MutationObserver(() => {
      if (document.documentElement) { mo.disconnect(); boot(); }
    });
    try { mo.observe(document, { childList: true }); } catch (_) {}
    document.addEventListener('readystatechange', boot, { once: true });
    document.addEventListener('DOMContentLoaded', boot, { once: true });
    requestAnimationFrame(boot);
  }
  ensureBoot();
})();
