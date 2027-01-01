#!/usr/bin/env python3
"""合并分片译文 -> dict/zh.json，并执行全局体检。"""
import json, os, re, glob, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IN = os.path.join(ROOT, 'dict', 'in')
OUT = os.path.join(ROOT, 'dict')
src = json.load(open(os.path.join(IN, 'strings.json'), encoding='utf-8'))
merged = {}
for p in sorted(glob.glob(os.path.join(OUT, 'out', 'part*.json'))):
    d = json.load(open(p, encoding='utf-8'))
    merged.update(d)
# 人工修订覆盖（按日文原文键），解决动态拼接片段的语序问题
fix = json.load(open(os.path.join(OUT, 'fix.json'), encoding='utf-8'))
for x in src:
    if x['ja'] in fix:
        merged[str(x['i'])] = fix[x['ja']]

KANA = re.compile(r'[\u3040-\u309e\u30a0-\u30fa\u30fc-\u30ff]')  # 允许中文也用的中点 ・
PLACEHOLDER = re.compile(r'\{[a-zA-Z_]+\}|%|¥|\$\{[^}]+\}')

errors = collections.defaultdict(list)
for x in src:
    i, ja = str(x['i']), x['ja']
    zh = merged.get(i)
    if zh is None:
        errors['missing'].append((i, ja)); continue
    if not zh.strip():
        errors['empty'].append((i, ja))
    if KANA.search(zh):
        errors['kana'].append((i, ja, zh))
    ph1 = collections.Counter(PLACEHOLDER.findall(ja))
    ph2 = collections.Counter(PLACEHOLDER.findall(zh))
    if ph1 != ph2:
        errors['placeholder'].append((i, ja, zh, ph1, ph2))
    if ja.count('\n') != zh.count('\n'):
        errors['newline'].append((i, ja, zh))
    # 日文中数字直接接量词，中文拼接片段常需补前导/尾随空格；仅提示
    if (ja[0] in ' \u3000') != (zh[0] in ' \u3000'):
        errors.setdefault('note_lead_space', []).append((i, ja, zh))
    if (ja[-1] in ' \u3000') != (zh[-1] in ' \u3000'):
        errors.setdefault('note_trail_space', []).append((i, ja, zh))

for k, v in errors.items():
    print(f'ERROR {k}: {len(v)}')
    for e in v[:12]:
        print('   ', repr(e)[:220])

# 术语漂移检查：每个术语在包含该词的日文中，译文是否一致包含定译词
GLOSSARY = json.load(open(os.path.join(ROOT, 'tools', 'glossary_check.json'), encoding='utf-8'))
drift = collections.defaultdict(set)
for ja, zh in zip([x['ja'] for x in src], [merged.get(str(x['i']), '') for x in src]):
    for jp, cn in GLOSSARY.items():
        if jp in ja and cn not in zh:
            drift[jp].add((ja, zh))
print('\nTERM DRIFT:')
for jp, s in sorted(drift.items(), key=lambda x: -len(x[1])):
    print(f'  {jp}->{GLOSSARY[jp]}: {len(s)} misses')
    for a, b in list(s)[:3]:
        print('      ', repr(a[:70]), '=>', repr(b[:70]))

hard = {k: v for k, v in errors.items() if not k.startswith('note_')}
if not hard:
    final = {x['ja']: merged[str(x['i'])] for x in src}
    # 追加人工修订表中的派生条目（外观部件名等，未在静态字面量中单独出现）
    final.update(fix)
    # 追加新版本卡牌系统译表（静态新增词条 + 效果拼接模板），不允许覆盖既有译法
    cg_path = os.path.join(OUT, 'card_game.json')
    if os.path.exists(cg_path):
        cg = json.load(open(cg_path, encoding='utf-8'))
        for ja, zh in cg.items():
            if ja in final and final[ja] != zh:
                raise SystemExit(f'card_game conflict: {ja!r} existing={final[ja]!r} new={zh!r}')
            if KANA.search(zh):
                raise SystemExit(f'card_game kana residue: {ja!r} -> {zh!r}')
            if ja.count('\n') != zh.count('\n'):
                raise SystemExit(f'card_game newline mismatch: {ja!r} -> {zh!r}')
            final[ja] = zh
    # 额外插入绝对不译的路径与代码 token 自身映射，避免误伤
    final['/game/images/fishes/ギンレイブナ.webp'] = '/game/images/fishes/ギンレイブナ.webp'
    json.dump(final, open(os.path.join(OUT, 'zh.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    print(f'\nBUILT dict/zh.json: {len(final)} entries, {os.path.getsize(os.path.join(OUT,"zh.json"))} bytes')
else:
    print('\nBUILD ABORTED due to errors')
