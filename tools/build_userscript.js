#!/usr/bin/env node
// 把 dict/zh.json 内联进 build/engine.js，产出自包含单文件油猴脚本
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const version = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
const dict = JSON.parse(fs.readFileSync(path.join(root, 'dict', 'zh.json'), 'utf8'));
let engine = fs.readFileSync(path.join(root, 'build', 'engine.js'), 'utf8');
engine = engine.replace('__VERSION__', version).replace('__VERSION__', version);
engine = engine.replace('__DICT__', JSON.stringify(dict));
if (engine.includes('__DICT__') || engine.includes('__VERSION__')) {
  console.error('placeholder left in engine'); process.exit(1);
}
// 元数据头自检：脚本管理器要求 // ==UserScript== 且每行 // @key
const header = engine.split('// ==/UserScript==')[0];
if (!engine.startsWith('// ==UserScript==\n') || !engine.includes('// ==/UserScript==')) {
  console.error('invalid userscript metadata header'); process.exit(1);
}
for (const key of ['@name', '@namespace', '@version', '@description', '@match', '@run-at']) {
  if (!new RegExp('^// ' + key + '\\s+\\S', 'm').test(header)) {
    console.error('missing or malformed metadata line: ' + key); process.exit(1);
  }
}
const out = path.join(root, 'pokefan-zh.user.js');
fs.writeFileSync(out, engine, 'utf8');
console.log(`BUILT ${path.relative(root, out)} v${version} dict=${Object.keys(dict).length} size=${Buffer.byteLength(engine)}B`);
