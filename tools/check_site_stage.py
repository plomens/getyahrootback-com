#!/usr/bin/env python3
"""Stage-only gate: site manifest must match the newest staged builds."""
import hashlib, json, sys
from pathlib import Path
SITE=Path(__file__).resolve().parent.parent
ONE=Path('/home/plomens/Desktop/Unbolt One')
d=json.loads((SITE/'public/assets/versions.json').read_text())
expect={'unbolt-hub':'0.17.17','polyqon':'0.9.419','polyqon-xposed':'0.9.78',
        'unbolt-manager':'1.1.65','unbolt-home':'0.21.52','rootforge':'3.4.41'}
fails=[]
for k,v in expect.items():
    got=d['tools'][k]['version']
    if got!=v: fails.append(f'{k}: manifest {got} != staged {v}')
    print(('PASS ' if got==v else 'FAIL ')+k,got)
for k,v in d['tools'].items():
    for key in ('apk','deb','exe'):
        f=v.get(key)
        if isinstance(f,dict) and f.get('file'):
            p=SITE/'public'/f['file']
            if not p.exists(): fails.append(f'{k}.{key} missing {f["file"]}')
            else:
                h=hashlib.sha256(p.read_bytes()).hexdigest()
                if f.get('sha256') and f['sha256']!=h: fails.append(f'{k}.{key} hash mismatch')
print('manifest files:', 'ALL PASS' if not fails else 'FAILED')
for x in fails[:10]: print(' ',x)
sys.exit(1 if fails else 0)
