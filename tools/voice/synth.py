"""Speaks the collected lines with Kokoro-82M (Apache-2.0), offline. One Ogg Opus file per line, kept between runs.
usage: python synth.py lines.json <folder with k.onnx and voices.bin> <out folder> [shard/of] [max tier]"""
import sys, os, json, re, subprocess, time, zlib
import numpy as np
SR = 24000
# espeak's own phonemes were understood better than the remapped ones (word error 0.09 against 0.15 with an offline recogniser)
ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(); TENS = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
def num(n): return ONES[n] if n < 20 else TENS[n // 10] + ('-' + ONES[n % 10] if n % 10 else '') if n < 100 else ONES[n // 100] + ' hundred' + (' and ' + num(n % 100) if n % 100 else '') if n < 1000 else num(n // 1000) + ' thousand' + (' ' + num(n % 1000) if n % 1000 else '')
def words(t):  # money and hours the way a person says them
    def money(m): d, c = int(m[1].replace(',', '')), int(m[2] or 0); p = ([num(d) + (' dollar' if d == 1 else ' dollars')] if d else []) + ([num(c) + ' cents'] if c else []); return ' and '.join(p)
    t = re.sub(r'\$([\d,]+)(?:\.(\d\d))?', money, t); t = re.sub(r'\b(\d{1,2}):00\b', lambda m: num(int(m[1])) + " o'clock", t); return t
def phon(k, text, drawl, seed):
    p = k.tokenizer.phonemize(words(text), 'en-us')
    if drawl:  # "-ing" loses its g in relaxed speech: always for the broad voices, now and then for the others
        n = [0]
        def ing(m): n[0] += 1; return 'ɪn' if drawl == 2 or (seed + n[0]) % 3 else 'ɪŋ'
        p = re.sub(r'(?<=[a-zɹðθʃʒŋɡɾəɪʊɛæɑɔʌː])ɪŋ(?=[\s,.;:!?—"]|$)', ing, p) if not re.fullmatch(r'\W*\w{1,3}ɪŋ\W*', p) else p
    return p
def finish(x, sr):
    e = np.abs(x) > .012; i = np.flatnonzero(e); x = x[max(0, i[0] - int(.03 * sr)): i[-1] + int(.12 * sr)] if len(i) else x
    f = np.sqrt(np.convolve(x ** 2, np.ones(1200) / 1200, 'same')); loud = np.sqrt((f[f > f.max() * .25] ** 2).mean()); x = x * (.115 / loud); pk = np.abs(x).max()  # same loudness for everybody
    if pk > .93: x = np.tanh(x / .8) * .8; x = x * min(1, .93 / np.abs(x).max())
    n = int(.012 * sr); x[:n] *= np.linspace(0, 1, n); m = int(.05 * sr); x[-m:] *= np.linspace(1, 0, m); return x.astype(np.float32)
if __name__ == '__main__':
    from kokoro_onnx import Kokoro
    import onnxruntime as ort
    J = json.load(open(sys.argv[1])); D, OUT = sys.argv[2], sys.argv[3]; sh, of = map(int, (sys.argv[4] if len(sys.argv) > 4 else '0/1').split('/')); mx = int(sys.argv[5]) if len(sys.argv) > 5 else 3; os.makedirs(OUT, exist_ok=True)
    so = ort.SessionOptions(); so.intra_op_num_threads = 1; so.inter_op_num_threads = 1; k = Kokoro.from_session(ort.InferenceSession(D + '/k.onnx', so, providers=['CPUExecutionProvider']), D + '/voices.bin')
    style = {n: sum(np.asarray(k.get_voice_style(q)) * w for q, w in v['blend'].items()) for n, v in J['voices'].items()}
    todo = [l for l in sorted(J['lines'], key=lambda l: (l['tier'], l['lineId'])) if zlib.crc32(l['lineId'].encode()) % of == sh and l['tier'] <= mx and not os.path.exists(f"{OUT}/{l['lineId']}.ogg")]; t0 = time.time(); sec = 0
    for i, l in enumerate(todo):
        v = J['voices'][l['voice']]; p = phon(k, l['text'], v['drawl'], zlib.crc32(l['lineId'].encode()))
        x, sr = k.create(p, voice=style[l['voice']], speed=v['speed'], is_phonemes=True); x = finish(np.asarray(x, np.float32).ravel(), sr); sec += len(x) / sr
        f = f"{OUT}/{l['lineId']}.ogg"; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', '22k', '-vbr', 'on', '-application', 'voip', '-frame_duration', '60', '-f', 'ogg', f + '.tmp'], input=x.tobytes(), check=True); os.replace(f + '.tmp', f)
        if i % 50 == 49: print(f'{i + 1}/{len(todo)} {sec / 60:.1f} min of speech, x{sec / (time.time() - t0):.2f}', flush=True)
    print('done', len(todo), round(sec / 60, 1), flush=True)
