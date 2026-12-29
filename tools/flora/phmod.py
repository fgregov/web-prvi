import json,sys,os,subprocess
from concurrent.futures import ThreadPoolExecutor
jobs=[]
for m in sys.argv[1:]:
    p=f'ph/f_{m}.json'
    if not os.path.exists(p) or os.path.getsize(p)<50: subprocess.run(['curl','-sf',f'https://api.polyhaven.com/files/{m}','-o',p])
    f=json.load(open(p)); g=f['gltf']; q=g['1k' if '1k' in g else list(g)[0]]['gltf']
    jobs.append((q['url'],f'phm/{m}/{m}.gltf')); jobs+=[(v['url'],f'phm/{m}/{k}') for k,v in q['include'].items()]
    for k,v in f.items():
        if 'lpha' in k or 'pacity' in k:
            r=v.get('1k') or v[list(v)[0]]; e=r.get('png') or r.get('jpg') or list(r.values())[0]; jobs.append((e['url'],f'phm/{m}/'+e['url'].split('/')[-1])); print(m,k,e['url'].split('/')[-1])
def get(j):
    u,p=j
    if os.path.exists(p) and os.path.getsize(p): return
    os.makedirs(os.path.dirname(p),exist_ok=True); r=subprocess.run(['curl','-sf','--retry','3',u,'-o',p]); 
    if r.returncode: print('fail',u)
with ThreadPoolExecutor(8) as e: list(e.map(get,jobs))
