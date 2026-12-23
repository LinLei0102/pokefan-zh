#!/usr/bin/env node
// 同源静态语料校验：直接加载成品脚本，使用与页面完全一致的 translate 实现
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..');
const code = fs.readFileSync(path.join(root, 'pokefan-zh.user.js'), 'utf8');
const dict = JSON.parse(fs.readFileSync(path.join(root, 'dict', 'zh.json'), 'utf8'));
const raw = JSON.parse(fs.readFileSync(path.join(root, 'dict', 'in', 'all_raw.json'), 'utf8'));
const KANA = /[\u3040-\u309e\u30a0-\u30fa\u30fc-\u30ff]/;

const store = {};
const sandbox = {
  console, setTimeout, clearTimeout, performance: { now: () => 0 },
  localStorage: { getItem: k => k in store ? store[k] : null, setItem: (k, v) => store[k] = String(v) },
  document: {
    documentElement: null,
    createTreeWalker: () => ({ nextNode: () => null }),
    addEventListener: () => {},
    querySelector: () => null,
    title: ''
  },
  NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1, FILTER_REJECT: 2, FILTER_ACCEPT: 1 },
  MutationObserver: class { observe() {} disconnect() {} },
  requestAnimationFrame: () => 0,
  addEventListener: () => {}
};
sandbox.window = sandbox;
sandbox.unsafeWindow = sandbox;
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'pokefan-zh.user.js' });
const tr = sandbox.window.__pokefanZH.translate;
if (typeof tr !== 'function') throw new Error('API 未暴露');
console.log('engine version:', sandbox.window.__pokefanZH.version,
            'dictSize:', sandbox.window.__pokefanZH.dictSize,
            'default lang:', sandbox.window.__pokefanZH.lang);

let total = 0, converted = 0, residual = [], placeholderBad = [];
const seen = new Set();
for (const it of raw) {
  const s = it.value;
  if (s.includes('self.__next_f.push') || s.startsWith('/game/') || s.startsWith('/icons/') || s.length > 400) continue;
  if (seen.has(s)) continue;
  seen.add(s);
  total++;
  const out = tr(s);
  if (out !== s) converted++;
  if (KANA.test(out)) residual.push({ ja: s, zh: out });
  const p1 = (s.match(/\{[a-zA-Z_]+\}|%|¥/g) || []).sort().join();
  const p2 = (out.match(/\{[a-zA-Z_]+\}|%|¥/g) || []).sort().join();
  if (p1 !== p2) placeholderBad.push({ ja: s, zh: out });
}
console.log(`corpus total=${total} translated=${converted} (${(converted/total*100).toFixed(2)}%) kana_residual=${residual.length} placeholder_mismatch=${placeholderBad.length}`);
residual.slice(0, 25).forEach(x => console.log('  RESIDUAL', JSON.stringify(x.ja), '=>', JSON.stringify(x.zh)));
placeholderBad.slice(0, 10).forEach(x => console.log('  PLACEHOLDER', JSON.stringify(x.ja), '=>', JSON.stringify(x.zh)));

// 动态拼接串验收
const cases = [
  ['たいまつを1本 手に入れた（3本）', '获得火把 1 根（已持有 3 根）'],
  ['レリックを3こ獲得しました', '获得了 3 个遗物'],
  ['まものを2000体たおす', '击败2000只魔物'],
  ['条件に合うギルドを最大20件まで表示します。', '最多显示 20 个符合条件的公会。'],
  ['Lv30の強さ', 'Lv30 的强度'],
  ['Lv30の強さ', null],
  ['ポケットファンタジー', '口袋幻想'],
  ['TAP TO START', '点击开始'],
  ['宿屋モモザ', '旅馆莫莫莎'],
  ['まものの餌 ×2', '魔物饵食 ×2'],
  ['ログインボーナスです。', '这是登录奖励。'],
  ['期限 残り23時間', '期限 剩余23小时'],
  ['地下迷宮のカギ ×1', '地下迷宫之钥 ×1'],
  ['つり老師の交換所: ジェム×150', '钓鱼老师兑换所: 宝石×150'],
  ['報酬: まなびのおまもり ×1', '奖励： 学习护符 ×1'],
  ['報酬: ジェム ×50', '奖励： 宝石 ×50'],
  ['報酬: 前綴詞「百戦の」', '奖励： 前缀词「百战的」'],
  ['報酬: 後綴詞「待人」', '奖励： 后缀词「待人」'],
  ['報酬: フレーム「炎の」', '奖励： 边框「炎之」'],
  ['報酬: 後綴詞「救世主」', '奖励： 后缀词「救世主」'],
  ['あと3匹だ.門を出てすぐの平原にいるぞ。', '还剩3只。就在出了门不远的那片平原上。'],
  ['あと12匹だ。門を出てすぐの平原にいるぞ。', '还剩12只。就在出了门不远的那片平原上。'],
  ['さすがリンだ。', '不愧是リン。'],
  ['よう、リン。...やっと、少し落ち着いたな。', '哟，リン。……总算缓过来些了啊。'],
  ['0', '0'],
  ['1', '1'],
  ['2', '2'],
  ['0/1', '0/1'],
  ['……おめえ, さっきからおれのウキばかり見てるな。', '……你呀，打刚才起就一直盯着我这浮标看呢。'],
  ['わかばのロッド', '嫩叶魔杖'],
  ['回復力+4%', '恢复力+4%'],
  ['若葉のローブ', '嫩叶长袍'],
  ['平原の奥に、オヤダマが居座っててな。', '平原深处盘踞着蛋宝宝。'],
  ['わかばのつえ', '嫩叶法杖'],
  ['わかばのかぶと', '嫩叶头盔'],
  ['わかばのつるぎ', '嫩叶之剑'],
  ['攻撃魔力+4%', '攻击魔力+4%'],
  ['攻撃力+4%', '攻击力+4%'],
  ['仲間は主人公が強くなるほど強くなり、ここでは主人公が Lv100 の時の値を出しています。', '主角越强，伙伴也会越强，此处显示的是主角 Lv100 时的数值。']
];
console.log('\nDYNAMIC COMPOSITION CHECK:');
for (const [s, expect] of cases) {
  const out = tr(s);
  const ok = expect ? out === expect : !KANA.test(out);
  console.log(' ', ok ? 'PASS' : 'FAIL', JSON.stringify(s), '=>', JSON.stringify(out));
  if (!ok) process.exitCode = 1;
}
if (residual.length || placeholderBad.length) process.exitCode = 1;
