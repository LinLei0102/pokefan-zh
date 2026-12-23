#!/usr/bin/env python3
"""从全量镜像中提取所有含日文的字符串字面量，输出带位置信息的 JSON 清单。"""
import os, re, json, sys, html
sys.path.insert(0, r'C:\Users\Administrator\.workbuddy\skills\game-localization\scripts')
from jslex import scan, decode_js_string

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, 'site')
OUT = os.path.join(ROOT, 'dict', 'in')
os.makedirs(OUT, exist_ok=True)

JP = re.compile(r'[\u3040-\u309f\u30a0-\u30ff]')
CJK = re.compile(r'[\u3005-\u3007\u3400-\u9fff\uf900-\ufaff]')
# 判定为资源路径 / 代码 token 的特征
PATHY = re.compile(r'^(?:/|https?://|\./|\.\./)|(\.(?:webp|png|jpg|jpeg|svg|mp3|ogg|wav|ico|css|js|json)$)')

def collect():
    items = []
    for dirpath, _, filenames in os.walk(SITE):
        for fn in sorted(filenames):
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, SITE).replace('\\', '/')
            if fn.endswith('.js'):
                src = open(full, encoding='utf-8', errors='replace').read()
                strings, comments = scan(src)
                cset = set(comments)
                for s in strings:
                    if any(a <= s['start'] < b for a, b in comments):
                        continue
                    val = decode_js_string(s['raw'], s['quote'])
                    if JP.search(val):
                        items.append(dict(src=rel, start=s['start'], end=s['end'],
                                          quote=s['quote'], raw=s['raw'], value=val,
                                          kind='js'))
            elif fn.endswith(('.html', '.webmanifest')):
                src = open(full, encoding='utf-8', errors='replace').read()
                # HTML 属性与文本节点按引号提取
                for m in re.finditer(r'"([^"]*)"|\'([^\']*)\'|>([^<]+)<', src):
                    val = next((g for g in m.groups() if g), '')
                    val = html.unescape(val)
                    if JP.search(val):
                        items.append(dict(src=rel, start=m.start(), end=m.end(),
                                          quote='html', raw=val, value=val,
                                          kind='html'))
    return items

if __name__ == '__main__':
    items = collect()
    with open(os.path.join(OUT, 'all_raw.json'), 'w', encoding='utf-8') as f:
        json.dump(items, f, ensure_ascii=False, indent=1)
    uniq = {}
    for it in items:
        uniq.setdefault(it['value'], []).append(it['src'])
    paths = sorted(k for k in uniq if PATHY.search(k) or (CJK.search(k) and not JP.search(k)))
    text = sorted(k for k in uniq if not PATHY.search(k) and not (CJK.search(k) and not JP.search(k)))
    json.dump(paths, open(os.path.join(OUT, 'paths.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(text, open(os.path.join(OUT, 'unique_text.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    with open(os.path.join(OUT, 'summary.txt'), 'w', encoding='utf-8') as f:
        f.write(f'total occurrences={len(items)}\nunique={len(uniq)}\npaths={len(paths)}\ntext={len(text)}\n')
        for k, v in sorted(uniq.items(), key=lambda x: -len(x[1]))[:20]:
            f.write(f'{len(v):4} {k[:100]}  [{",".join(sorted(set(v))[:2])}]\n')
    print(open(os.path.join(OUT, 'summary.txt'), encoding='utf-8').read())
