"""Records names again without the little "uh" that the voice puts behind a last consonant: "Rob", not "Robbeh".
  python clean.py <names.txt> <more.txt> <cache dir> [part/parts]

Speaks every name that ends in p, t, k, b, d, g, s, z, f, v, sh, ch or th exactly as make.py did, finds the moment at which that consonant is
over, and fades out there. A name in which the moment cannot be found is left alone. pack.mjs takes these recordings for the names
that have a star behind them in more.txt.
Voice: Kokoro 82M (Apache 2.0), run locally. Nothing is sent anywhere."""
import json, os, re, subprocess, sys, tempfile, time
import numpy as np

SR = 24000; HOP = 96; WIN = 384  # 4 and 16 thousandths of a second
STOP = set('ptkbdɡ'); HISS = set('szʃʒfvθðx')

def bands(a):
    """how loud the voice bar, the middle and the hiss are, every 4 milliseconds, in decibels"""
    a = np.concatenate([np.zeros(WIN // 2), a, np.zeros(WIN)]); w = np.hanning(WIN); n = (len(a) - WIN) // HOP
    x = np.abs(np.fft.rfft(np.stack([a[i * HOP:i * HOP + WIN] * w for i in range(n)]), axis=1)) ** 2; f = np.fft.rfftfreq(WIN, 1 / SR)
    return [np.convolve(np.pad(10 * np.log10(x[:, (f >= lo) & (f < hi)].sum(1) + 1e-7), 2, 'edge'), np.ones(5) / 5, 'valid') for lo, hi in ((90, 900), (700, 3000), (3500, 11500))]

def over(a, last):
    """the second at which the last consonant is over, or None"""
    low, mid, high = bands(a); n = len(low); k = lambda s: int(s * SR / HOP); loud = np.maximum(low, mid); live = np.where(loud > loud.max() - 40)[0]
    if len(live) < 20: return None
    end = live[-1] + 1
    if last in STOP:
        # lips or tongue close, and everything above the voice bar goes away. Then they open again, and that is the consonant
        shut = None
        for i in range(max(k(.12), end - k(.40)), end - k(.035)):
            if mid[i] <= mid[max(0, i - k(.02)):i + k(.02)].min() + 1e-9 and mid[max(0, i - k(.16)):i].max() - mid[i] > 9 and mid[i:i + k(.12)].max() - mid[i] > 5: shut = i
        if shut is None: return None
        peak = mid[shut:shut + k(.12)].max(); i = shut
        while i < n - 1 and mid[i] < mid[shut] + 0.6 * (peak - mid[shut]): i += 1
        return i * HOP / SR + (.050 if last in 'ptk' else .034)
    if last in HISS:
        # the hiss is over where the mouth opens and the middle comes back, or where it dies away
        a0 = max(k(.10), end - k(.45)); a1 = end - k(.02); much = high - mid; i = a0 + int(np.argmax((much + 0.35 * high)[a0:a1])); least = mid[i]; most = high[i]
        for j in range(i, end):
            least = min(least, mid[j]); most = max(most, high[j])
            if mid[j] > least + 6 and much[j] < much[i] - 7 or high[j] < most - 13: return None if j >= end - k(.03) else j * HOP / SR + .014
    return None

if __name__ == '__main__':
    import soundfile as sf, onnxruntime as ort
    from kokoro_onnx import Kokoro
    names, more, cache = sys.argv[1:4]; part, parts = (int(x) for x in sys.argv[4].split('/')) if len(sys.argv) > 4 else (0, 1); os.makedirs(cache, exist_ok=True); model = os.environ.get('KOKORO', '.')
    src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make.py'), encoding='utf8').read(); scope = {'np': np}
    exec(src[src.index('SAY = {'):src.index('\n', src.index('SAY = {'))], scope); exec(src[src.index('def trim('):src.index('done = 0;')], scope); trim, SAY = scope['trim'], scope['SAY']
    opt = ort.SessionOptions(); opt.intra_op_num_threads = 1; opt.inter_op_num_threads = 1
    k = Kokoro.from_session(ort.InferenceSession(f'{model}/kokoro-v1.0.onnx', opt, providers=['CPUExecutionProvider']), f'{model}/voices-v1.0.bin')
    jobs = {}
    for n in open(names, encoding='utf8').read().split('\n'):
        key = re.sub(r'[^a-z ]', '', n.lower()).strip()
        if key: jobs[key.replace(' ', '_')] = (k.tokenizer.phonemize(SAY.get(key, n) + '!', 'en-gb'), '48k')
    for l in open(more, encoding='utf8'):
        key, _, said = l.strip().partition(' ')
        if said and '*' not in key: jobs[key] = (said + '!', '32k')
    jobs = [(n, s, r) for n, (s, r) in jobs.items() if s.rstrip('! ')[-1:] in STOP | HISS][part::parts]; t0 = time.time(); done = left = 0
    for key, said, rate in jobs:
        out = f'{cache}/{key}.mp3'
        if os.path.exists(out) or os.path.exists(out[:-4] + '.no'): continue
        a, sr = k.create(''.join(c for c in said if c in k.tokenizer.vocab), voice='bm_george', speed=1.0, lang='en-gb', is_phonemes=True); a = trim(np.asarray(a, dtype=np.float32), sr)
        t = over(a, said.rstrip('! ')[-1])
        if t is None: open(out[:-4] + '.no', 'w').close(); left += 1; continue
        # as loud as before
        v = np.abs(a) > np.abs(a).max() * .1; rms = float(np.sqrt(np.mean(a[v] ** 2))) if v.any() else .1; a = a * min(.13 / max(rms, 1e-4), .92 / max(1e-4, float(np.abs(a).max())))
        a = a[:int(t * sr)].copy(); f = int(.03 * sr); a[-f:] *= np.linspace(1, 0, f)
        with tempfile.NamedTemporaryFile(suffix='.wav') as w:
            sf.write(w.name, a, sr); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w.name, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', rate, '-write_xing', '1', out + '.tmp.mp3'], check=True)
        with open(out[:-4] + '.len', 'w') as g: g.write(f'{len(a) / sr:.3f}')
        os.replace(out + '.tmp.mp3', out); done += 1
        if done % 50 == 0: print(done, 'of', len(jobs), round(time.time() - t0), 's', flush=True)
    print('finished', done, 'new,', left, 'left alone, of', len(jobs), round(time.time() - t0), 's')
