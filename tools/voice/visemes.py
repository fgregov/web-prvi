"""Mouth shapes for every recording. The speech model decides itself how long each phoneme lasts; the same part of the model
is run again (without the slow synthesis) and its durations are written next to the voice packs.
usage: python visemes.py lines.json <folder with k.onnx and voices.bin> <folder with .ogg> public/voice
visemes.bin: for every clip, in the order of index.json, one byte with the number of steps (255 = more follow) and one byte per
step: shape in the upper four bits, length in 25 ms frames minus one in the lower four."""
import sys, os, json, zlib, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from synth import phon
SIL, PP, FF, TH, DD, KK, CH, SS, RR, AA, EH, IH, OH, OU, UH = range(15)
MAP = {}
for s, v in (('pbm', PP), ('fv', FF), ('θð', TH), ('tdnlɾʔ', DD), ('kɡgŋhx', KK), ('ʃʒʧʤ', CH), ('sz', SS), ('ɹɚɝɜrT', RR), ('ɑæaʌɐAIWY', AA), ('ɛe', EH), ('iɪjᵻ', IH), ('ɔoOɒ', OH), ('uʊw', OU), ('əᵊ', UH)):
    for c in s: MAP[c] = v
def steps(ph, dur):
    """Phonemes with their frames, stress marks given to the sound they belong to."""
    out, carry = [], 0
    for c, d in zip(ph, dur):
        d = int(d)
        if c in 'ˈˌ': carry += d; continue
        if c in 'ːʲ' and out: out[-1][1] += d; continue
        v = MAP.get(c, SIL)
        if c == ' ' and d < 4 and out: out[-1][1] += d; continue
        d += carry; carry = 0
        if out and out[-1][0] == v: out[-1][1] += d
        else: out.append([v, d])
    # t + sh and d + zh are one shape; a sound of no length is not a shape
    r = []
    for v, d in out:
        if d <= 0: continue
        if v == CH and r and r[-1][0] == DD: r[-1] = [CH, r[-1][1] + d]
        else: r.append([v, d])
    return r
def main():
    from kokoro_onnx import Kokoro
    import onnx.utils, onnxruntime as ort
    J = json.load(open(sys.argv[1])); D, OGG, OUT = sys.argv[2:5]; cut = D + '/dur.onnx'
    if not os.path.exists(cut): onnx.utils.extract_model(D + '/k.onnx', cut, ['input_ids', 'style', 'speed'], ['/encoder/Clip_output_0'], check_model=False)
    so = ort.SessionOptions(); so.intra_op_num_threads = 4; S = ort.InferenceSession(cut, so, providers=['CPUExecutionProvider']); k = Kokoro.from_session(ort.InferenceSession(D + '/k.onnx', so, providers=['CPUExecutionProvider']), D + '/voices.bin')
    ty = {i.name: i.type for i in S.get_inputs()}; ft = np.float32 if 'float' in ty['speed'] else np.int64
    style = {n: sum(np.asarray(k.get_voice_style(q)) * w for q, w in v['blend'].items()) for n, v in J['voices'].items()}; by = {l['lineId']: l for l in J['lines']}
    ids = [c.split(',')[0] for c in json.load(open(OUT + '/index.json'))['clips'].split(';') if not c.startswith('#')]; blob = bytearray(); off = []; t0 = time.time()
    for n, i in enumerate(ids):
        l = by[i]; v = J['voices'][l['voice']]; p = ' '.join(phon(k, l['text'], v['drawl'], zlib.crc32(i.encode())).split()); seq = []
        for part in k._split_phonemes(p, 510):
            q = [c for c in part if c in k.tokenizer.vocab]; tok = k._tokenize(''.join(q)); st = style[l['voice']]; st = st[min(len(tok), len(st)) - 1]
            d = np.asarray(S.run(None, {'input_ids': np.array([[0, *tok, 0]], np.int64), 'style': np.asarray(st, np.float32).reshape(1, -1), 'speed': np.array([v['speed']], ft)})[0]).ravel()
            if seq: seq.append([SIL, 8])
            seq += steps(q, d[1:-1])
        while seq and seq[0][0] == SIL: seq.pop(0)
        while seq and seq[-1][0] == SIL: seq.pop()
        b = open(f'{OGG}/{i}.ogg', 'rb').read(); g = b.rfind(b'OggS'); sec = (int.from_bytes(b[g + 6:g + 14], 'little') - int.from_bytes(b[b.find(b'OpusHead') + 10:b.find(b'OpusHead') + 12], 'little')) / 48000
        off.append(sec - .15 - sum(d for _, d in seq) * .025)
        by_ = [(SIL << 4) | 1]  # measured: speech starts two frames into the trimmed recording
        if seq: seq[-1][1] = min(seq[-1][1], 5)  # the model lets the last sound run into the silence
        for s, d in seq:
            while d > 16: by_.append(s << 4 | 15); d -= 16
            by_.append(s << 4 | (d - 1))
        m = len(by_)
        while m >= 255: blob.append(255); m -= 255
        blob.append(m); blob += bytes(by_)
        if n % 500 == 499: print(n + 1, f'{time.time() - t0:.0f} s', flush=True)
        if len(sys.argv) > 5 and n > int(sys.argv[5]): break
    open(OUT + '/visemes.bin', 'wb').write(bytes(blob)); print('clips', len(off), 'bytes', len(blob), 'recording minus model, seconds: median %.3f, 5-95 %% %.3f..%.3f' % (np.median(off), *np.percentile(off, [5, 95])))
if __name__ == '__main__': main()
