# Copies each step's pass criteria from docs/plan/qa.md into data.json, so the progress page shows them.
import json, re, pathlib
here = pathlib.Path(__file__).parent
qa = (here.parent / 'qa.md').read_text(encoding='utf-8')
d = json.loads((here / 'data.json').read_text(encoding='utf-8'))
clean = lambda s: re.sub(r'\*\*|`', '', s).strip()
common = [clean(l[2:]) for l in qa.split('**全部步驟共用的條件**', 1)[1].split('\n## ', 1)[0].splitlines() if l.startswith('- ')]
sec = {}
for block in re.split(r'\n## ', qa)[1:]:
    head, _, body = block.partition('\n')
    m = re.match(r'(\w+)\u3000', head)
    if not m: continue
    items, cur = [], None
    for l in body.splitlines():
        if re.match(r'\d+\. ', l): cur = re.sub(r'^\d+\. ', '', l); items.append(cur)
        elif l.startswith('   ') and items and l.strip(): items[-1] += ' ' + l.strip()
    sec[m.group(1)] = [clean(x) for x in items]
d['qaCommon'] = common
for s in d['steps']:
    s['qa'] = sec.get(str(s['n']), [])
(here / 'data.json').write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
print('common', len(common), 'steps with criteria', sum(1 for s in d['steps'] if s['qa']), 'of', len(d['steps']), 'missing', [s['n'] for s in d['steps'] if not s['qa']])
