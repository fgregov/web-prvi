"""Packs the recordings into public/voice: one pack per voice and importance, an index for the game and a readable manifest.
usage: python pack.py lines.json <folder with .ogg> public/voice"""
import sys, os, json, subprocess, shutil, collections
J = json.load(open(sys.argv[1])); D, OUT = sys.argv[2], sys.argv[3]; shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT); LIM = 1_500_000
groups = collections.defaultdict(list)
for l in J['lines']:
    f = f"{D}/{l['lineId']}.ogg"
    if os.path.exists(f): groups[(l['tier'], l['voice'])].append((l, open(f, 'rb').read()))
packs, idx, man = 0, [], []; tot = collections.Counter(); size = 0
for (t, v), L in sorted(groups.items()):
    L.sort(key=lambda q: (q[0]['context'], q[0]['lineId'])); buf = b''; ent = []
    def flush():
        global packs, buf, ent, size
        if not ent: return
        open(f'{OUT}/p{packs}.bin', 'wb').write(buf); idx.append(f'#{packs}'); idx.extend(ent); size += len(buf); packs += 1; buf = b''; ent = []
    for l, b in L:
        if len(buf) + len(b) > LIM: flush()
        d = len(b); ent.append(f"{l['lineId']},{d}"); buf += b
        g = b.rfind(b'OggS'); sec = (int.from_bytes(b[g + 6:g + 14], 'little') - int.from_bytes(b[b.find(b'OpusHead') + 10:b.find(b'OpusHead') + 12], 'little')) / 48000
        tot[v] += sec; tot['all'] += sec; man.append(dict(lineId=l['lineId'], characterId=l['characterId'], voice=v, tier=t, context=l['context'], text=l['text'], asset=f'voice/p{packs}.bin', seconds=round(sec, 2)))
    flush()
json.dump({'packs': packs, 'clips': ';'.join(idx)}, open(OUT + '/index.json', 'w'), separators=(',', ':'))
os.makedirs('docs', exist_ok=True)
head = dict(engine='Kokoro-82M v1.0 (Apache-2.0), run offline on the build machine; synthetic voices, no real person was recorded or cloned', locale='en-US', codec='Ogg Opus, mono, about 22 kbit/s', lines=len(J['lines']), recorded=len(man), minutes=round(tot['all'] / 60, 1), bytes=size, voices={k: dict(blend=v['blend'], speed=v['speed'], accent=v['accent'], lines=sum(m['voice'] == k for m in man), minutes=round(tot[k] / 60, 1)) for k, v in J['voices'].items()})
with open('docs/voice-manifest.json', 'w') as f: f.write(json.dumps(head, ensure_ascii=False, indent=1)[:-2] + ',\n "clips": [\n' + ',\n'.join(json.dumps(m, ensure_ascii=False) for m in man) + '\n]}\n')
print('packs', packs, 'recorded', len(man), '/', len(J['lines']), 'minutes', round(tot['all'] / 60, 1), 'MB', round(size / 1e6, 2))
