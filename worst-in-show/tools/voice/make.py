"""Records the announcer.   python make.py names|lines|sounds <what to say> <cache dir> [workers]
  names   names.txt, one name per line; how it is said is left to the speech tool
  lines   pieces.json, which lines.mjs writes
  sounds  more.txt: a name and exactly how it sounds, because the speech tool guesses many names wrong

Reads what has to be said, skips whatever is already in the cache, writes one trimmed mp3 per piece.
Voices: Kokoro 82M (Apache 2.0), run locally. Nothing is sent anywhere."""
import json, os, re, subprocess, sys, tempfile, threading, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
import onnxruntime as ort

mode, src, cache = sys.argv[1], sys.argv[2], sys.argv[3]
workers = int(sys.argv[4]) if len(sys.argv) > 4 else 2
model = os.environ.get('KOKORO', '.')
os.makedirs(cache, exist_ok=True)
opt = ort.SessionOptions(); opt.intra_op_num_threads = 1; opt.inter_op_num_threads = 1
k = Kokoro.from_session(ort.InferenceSession(f'{model}/kokoro-v1.0.onnx', opt, providers=['CPUExecutionProvider']), f'{model}/voices-v1.0.bin')
CAST = {'r': ('bm_george', 1.0, 'en-gb'), 'd': ('af_bella', 1.1, 'en-us')}
SAY = {'gma': 'Gee-ma', 'gpa': 'Gee-pa', 'cuz': 'Cuzz', 'aj': 'A. J.', 'bj': 'B. J.', 'cj': 'C. J.', 'dj': 'D. J.', 'ej': 'E. J.', 'jb': 'J. B.', 'jc': 'J. C.', 'jd': 'J. D.', 'jj': 'J. J.', 'jp': 'J. P.', 'jr': 'J. R.', 'jt': 'J. T.', 'kc': 'K. C.', 'kj': 'K. J.', 'lj': 'L. J.', 'mj': 'M. J.', 'pj': 'P. J.', 'rj': 'R. J.', 'tj': 'T. J.', 'tk': 'T. K.'}

def trim(a, sr):
    e = np.abs(a); w = int(sr * .008); m = np.convolve(e, np.ones(w) / w, 'same'); on = np.where(m > max(.006, m.max() * .022))[0]
    if not len(on): return a
    a = a[max(0, on[0] - int(sr * .012)):min(len(a), on[-1] + int(sr * .07))].copy()
    f = int(sr * .02); a[-f:] *= np.linspace(1, 0, f); g = int(sr * .004); a[:g] *= np.linspace(0, 1, g); return a

done = 0; lock = threading.Lock(); t0 = time.time()
def one(job):
    global done
    key, who, text = job; out = f'{cache}/{key}.mp3'
    if os.path.exists(out): return
    voice, speed, lang = CAST[who]
    try:
        a, sr = k.create(''.join(c for c in text if c in k.tokenizer.vocab), voice=voice, speed=speed, lang=lang, is_phonemes=True) if mode == 'sounds' else k.create(text, voice=voice, speed=speed, lang=lang)
    except Exception as e: print('FAILED', key, text, e, flush=True); return
    a = trim(np.asarray(a, dtype=np.float32), sr)
    # even loudness: match the level of the voiced part, then stay clear of clipping
    v = np.abs(a) > np.abs(a).max() * .1; rms = float(np.sqrt(np.mean(a[v] ** 2))) if v.any() else .1
    a = a * min(.13 / max(rms, 1e-4), .92 / max(1e-4, float(np.abs(a).max())))
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        sf.write(t.name, a, sr); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '32k' if mode == 'sounds' else '48k', '-write_xing', '1', out + '.tmp.mp3'], check=True)
    os.replace(out + '.tmp.mp3', out)
    with open(f'{cache}/{key}.len', 'w') as f: f.write(f'{len(a) / sr:.3f}')
    with lock:
        done += 1
        if done % 100 == 0: print(done, 'of', len(jobs), round(time.time() - t0), 's', flush=True)

if mode == 'names':
    jobs = []
    for n in open(src).read().split('\n'):
        key = re.sub(r'[^a-z ]', '', n.lower()).strip()
        if key: jobs.append((key.replace(' ', '_'), 'r', SAY.get(key, n) + '!'))
elif mode == 'sounds': jobs = [(l.split(' ', 1)[0], 'r', l.split(' ', 1)[1].strip() + '!') for l in open(src) if ' ' in l]
else: jobs = [tuple(j[:3]) for j in json.load(open(src))]
with ThreadPoolExecutor(workers) as ex: list(ex.map(one, jobs))
print('finished', done, 'new of', len(jobs), round(time.time() - t0), 's')
