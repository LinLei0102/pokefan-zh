#!/usr/bin/env python3
"""清洗提取结果 -> 稳定编号的待译清单 dict/in/strings.json"""
import json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IN = os.path.join(ROOT, 'dict', 'in')
items = json.load(open(os.path.join(IN, 'all_raw.json'), encoding='utf-8'))

def skip(v):
    if 'self.__next_f.push' in v or '\\"metadata\\"' in v:
        return True
    if v.startswith(('/game/', '/icons/', 'http')):
        return True
    if len(v) > 400:
        return True
    return False

seen = {}
for it in items:
    v = it['value']
    if skip(v) or v in seen:
        continue
    seen[v] = dict(count=0, src=it['src'], start=it['start'], quote=it['quote'])
    seen[v]['count'] = 1
for it in items:
    v = it['value']
    if v in seen and not skip(v):
        seen[v]['count'] += 1

out = [dict(i=i, ja=v, **seen[v]) for i, v in enumerate(seen.keys())]
json.dump(out, open(os.path.join(IN, 'strings.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, indent=1)
print('clean unique strings:', len(out), 'total occurrences:', sum(x['count'] for x in out))
# 分片：每片 240 条
CHUNK = 240
for k in range(0, len(out), CHUNK):
    part = out[k:k+CHUNK]
    n = k // CHUNK + 1
    with open(os.path.join(IN, f'part{n:02d}.jsonl'), 'w', encoding='utf-8') as f:
        for x in part:
            f.write(json.dumps(dict(i=x['i'], ja=x['ja']), ensure_ascii=False) + '\n')
    print(f'part{n:02d}: {part[0]["i"]}-{part[-1]["i"]} ({len(part)})')
