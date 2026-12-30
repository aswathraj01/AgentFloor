"""Fixed recipes. Treat the brief as data, never executable input."""
import json, sys, time

slot, uid = sys.argv[1:]
brief = json.dumps(json.load(sys.stdin))
recipes = [
    ('card.js', 'export function card(text){const el=document.createElement("article"); el.textContent=text; return el}'),
    ('store.py', 'def index(rows):\n    return {row["id"]: row for row in rows}'),
    ('theme.css', ':root { --ink:#212342; --accent:#86efce; }'),
    ('metrics.py', 'def mean(values):\n    return sum(values)/len(values) if values else None'),
    ('brief.md', '# Prototype\n\n## Core loop\n\n## Win condition\n\n## Playtest criteria'),
    ('motion.js', 'export function step(x, velocity, dt){return x + velocity * dt}'),
    ('sprite.css', '@keyframes hop {50% {transform:translateY(-8px)}}\n.sprite {animation:hop .6s infinite}'),
    ('playtest.py', 'def check_bounds(positions, width):\n    assert all(0 <= x < width for x in positions)')
]
name, body = recipes[int(slot)]
prefix = {'py':'# ', 'js':'// ', 'md':'Brief: ', 'css':'/* '}.get(name.split('.')[-1])
code = prefix + brief.replace('*/','* /') + (' */' if prefix=='/* ' else '') + '\n' + body + '\n'
print(json.dumps(dict(message='Selected recipe · '+name)))
for i in range(1, len(code.splitlines())+1):
    time.sleep(1)
    print(json.dumps(dict(message='Rendered line '+str(i), file=uid+'-'+name,
                          code='\n'.join(code.splitlines()[:i])+'\n')))
time.sleep(1)
