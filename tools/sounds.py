"""Builds assets/audio from the CC0 recordings listed in assets/audio/sources.json.

usage: python tools/sounds.py <folder with the downloaded recordings>
needs: NumPy, and ffmpeg on PATH

Each effect is softened (harsh bands pulled down, highs rolled off, attack rounded, dynamics
squeezed) and then set to a fixed loudness, so no single sound can jump out of the mix.
"""
import glob, os, subprocess, sys
import numpy as np

SR = 44100
SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'audio')
os.makedirs(OUT, exist_ok=True)


def load(name, start=0, length=None, ch=1):
    f = glob.glob(os.path.join(SRC, '*', name))[0]
    c = ['ffmpeg', '-v', 'error', '-ss', str(start)] + (['-t', str(length)] if length else [])
    c += ['-i', f, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-']
    x = np.frombuffer(subprocess.run(c, capture_output=True, check=True).stdout, np.float32).astype(float)
    return x.reshape(-1, ch) if ch > 1 else x


def db(v): return 20 * np.log10(np.maximum(v, 1e-9))
def gain(v): return 10 ** (v / 20)


def shape(x, fn):
    n = 2 ** int(np.ceil(np.log2(len(x) + SR // 2)))
    f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(np.fft.rfft(x, n) * fn(np.maximum(f, 1)), n)[: len(x)]


def low(x, fc): return shape(x, lambda f: 1 / np.sqrt(1 + (f / fc) ** 6))
def high(x, fc): return shape(x, lambda f: 1 / np.sqrt(1 + (fc / f) ** 4))


def loudness(x):
    """Loudest 400 ms, K-weighted as in ITU-R BS.1770 (approximated in the frequency domain)."""
    k = shape(x, lambda f: gain(4 / (1 + (1500 / f) ** 4)) / (1 + (38 / f) ** 2))
    w = min(len(x), int(0.4 * SR))
    c = np.cumsum(np.concatenate([[0], k * k]))
    return 10 * np.log10(((c[w:] - c[:-w]) / w).max() + 1e-12) - 0.69


def tame(x, amount=0.75, cap=14, top=7000):
    n = max(len(x), SR)
    f = np.fft.rfftfreq(n, 1 / SR)
    p = np.abs(np.fft.rfft(x, n)) ** 2
    bands = np.geomspace(60, 18000, 50)
    level = np.array([10 * np.log10(p[(f > b / 1.08) & (f < b * 1.08)].mean() + 1e-12) for b in bands])
    ref = level[(bands > 200) & (bands < 1000)].mean()
    limit = ref - 4.5 * np.log2(np.maximum(bands, 1000) / 1000)
    cut = np.where(bands > 1000, np.clip((level - limit) * amount, 0, cap), 0)
    x = shape(x, lambda q: gain(-np.interp(np.log(q), np.log(bands), cut)))
    return high(low(x, top), 45)


def squeeze(x, ratio=3.0):
    w = int(0.03 * SR)
    e = db(np.sqrt(np.convolve(x * x, np.hanning(w) / np.hanning(w).sum(), 'same')))
    over = np.maximum(0, e - (e.max() - 14))
    return x * gain(-over * (1 - 1 / ratio))


def fade(x, a=0.008, b=0.15):
    x = x.copy()
    i, o = max(1, int(a * SR)), min(int(b * SR), len(x) // 2)
    x[:i] *= np.sin(np.linspace(0, np.pi / 2, i)) ** 2
    x[-o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2
    return x


def level(x, target, peak=-9):
    x = x * gain(target - loudness(x))
    c = gain(peak)
    return c * np.tanh(x / c)


def steady(x, xf=0.35):
    w = int(0.25 * SR)
    pad = np.pad(x * x, w, 'reflect')
    e = np.sqrt(np.convolve(pad, np.hanning(w) / np.hanning(w).sum(), 'same')[w:-w])
    x = x / (e + 0.15 * e.max())
    n = int(xf * SR)
    k = np.sin(np.linspace(0, np.pi / 2, n))
    y = x[n:].copy()
    y[-n:] = y[-n:] * k[::-1] + x[:n] * k
    return y


def rate(x, r): return np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x)


def mix(*parts):
    y = np.zeros(max(int(o * SR) + len(x) for o, x in parts))
    for o, x in parts:
        i = int(o * SR)
        y[i:i + len(x)] += x
    return y


def write(name, x, q=4, bits=None):
    ch = x.shape[1] if x.ndim > 1 else 1
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-',
                    '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', str(q), os.path.join(OUT, name + '.ogg')],
                   input=x.astype(np.float32).tobytes(), check=True)
    m = x.mean(1) if ch > 1 else x
    print(f'{name:12} {len(x) / SR:6.1f}s  loudest {loudness(m):6.1f} LUFS  peak {db(np.abs(x).max()):5.1f} dB')


# Loops: engines and tyres run constantly, so they sit lowest.
write('engine-fast', level(steady(tame(load('R20-37*', 3, 12), top=5200)), -26))
write('engine-v8', level(steady(tame(load('G13-16*', 3, 10), top=5200)), -26))
write('skid', level(steady(tame(load('VEHSkid_Car_skids_in_under*', 8, 4.6), 0.6, 11, 4800)), -28))
write('skid-hard', level(steady(tame(load('VEHSkid_Big*', 11, 4), 0.6, 11, 4800)), -28))

# Boost: a slow fireball recording squeezed into a whoosh, over a low thump.
whoosh = rate(load('SCIMisc*', 9, 20), 8)
thump = low(load('G33-21*', 1.08, 1.5), 240)
whoosh, thump = whoosh / np.abs(whoosh).max(), thump / np.abs(thump).max()
write('boost', level(fade(squeeze(mix((0, tame(whoosh, 0.9, 16, 5000)), (0, thump * 0.7))), 0.02, 0.5), -21))
for i, n in enumerate((1, 3, 6), 1):
    write(f'charge{i}', level(fade(tame(load(f'phaser_up_{n}.ogg'), 0.8, 14, 5000), 0.012, 0.08), -26))

for name, src, a, b, lufs in [
    ('crash1', 'VEHCar-CRASH_Heavy_auto*', 0.3, 2.6, -20),
    ('crash2', 'DESTRCrsh_Big_auto*', 0, 2.8, -20),
    ('hit1', 'VEHCar-CRASH_Heavy_short*', 0.3, 1.1, -21),
    ('hit2', 'VEHCar-CRASH_Heavy_short*', 1.3, 0.9, -21),
    ('scrape', 'DESTRCrsh_Various*', 15.8, 1.3, -23),
    ('tyres', 'DESTRCrsh_Car_drives*', 6.9, 1.7, -22),
    ('blast', 'G33-21*', 1.08, 1.5, -20),
]:
    write(name, level(fade(squeeze(tame(load(src, a, b), top=6000)), 0.006, 0.45), lufs))
write('land', level(fade(squeeze(low(load('VEHCar-CRASH_Heavy_short*', 0.3, 0.6), 420)), 0.006, 0.35), -23))
write('trick', level(fade(rate(tame(load('WHSH_Scifi*', 12, 3), 0.9, 16, 4500), 1.9), 0.08, 0.35), -26))

for name, src, lufs in [
    ('pickup', 'power_up_1.ogg', -25), ('coin', 'power_up_4.ogg', -25), ('shield', 'power_up_11.ogg', -25),
    ('lap', 'three_tone_1.ogg', -24), ('shot1', 'laser_4.ogg', -25), ('shot2', 'laser_7.ogg', -25),
    ('nav', 'tick_002.wav', -31), ('select', 'select_002.wav', -29), ('start', 'select_006.wav', -28),
]:
    x = load(src)
    write(name, level(fade(tame(x, 0.7, 12, 5500), 0.006, min(0.08, len(x) / SR / 3)), lufs))
write('horn', level(fade(tame(load('R12-43*', 16.4, 0.9), 0.8, 14, 4000), 0.03, 0.12), -25))

# Songs keep their own tone and are only matched in loudness. Three of them fade out, so the
# quiet tail is dropped to let the loop come straight back in.
for name, src, end in [('song1', '*19_-_Cat_Race*', None), ('song2', '*Level_1*', 1), ('song3', '*20_Road_3*', None),
                       ('final', '*04_-_Action_Ch*', 1), ('menu', '*01_Roller*', 1)]:
    x = load(src, ch=2)
    m = x.mean(1)
    if end:
        w = SR // 20
        e = np.array([np.sqrt((m[i:i + w] ** 2).mean()) for i in range(0, len(m) - w, w)])
        stop = (np.nonzero(db(e) > -34)[0][-1] + 1) * w
        x = x[:stop].copy()
        n = SR // 10
        x[-n:] *= np.linspace(1, 0, n)[:, None]
    k = shape(x.mean(1), lambda f: gain(4 / (1 + (1500 / f) ** 4)) / (1 + (38 / f) ** 2))
    b = np.array([(k[i:i + int(.4 * SR)] ** 2).mean() for i in range(0, len(k) - SR, SR // 10)])
    b = b[b > b.mean() * 0.1]
    x = x * gain(-20 - (10 * np.log10(b.mean()) - 0.69))
    x = gain(-6) * np.tanh(x / gain(-6))
    write(name, x, 3)
