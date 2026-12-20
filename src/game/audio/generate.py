"""Render Ghostlink's original audio files. Run with Python 3 and ffmpeg."""

import math
import random
import shutil
import struct
import subprocess
from pathlib import Path


RATE = 24000
TAU = math.tau
CLIPS = Path(__file__).with_name('clips')
rng = random.Random(50241)


def noise(seconds):
    return [rng.uniform(-1, 1) for _ in range(round(seconds * RATE))]


def lowpass(samples, hz):
    amount = 1 - math.exp(-TAU * hz / RATE)
    value = 0
    result = []
    for sample in samples:
        value += amount * (sample - value)
        result.append(value)
    return result


def band(samples, low, high):
    bottom = lowpass(samples, low)
    return lowpass((x - y for x, y in zip(samples, bottom)), high)


def tone(t, hz):
    return math.sin(TAU * hz * t)


def hit(t, attack, decay):
    return (1 - math.exp(-max(t, 0) / attack)) * math.exp(-max(t, 0) / decay) if t >= 0 else 0


def write(name, samples, loop=False):
    if loop:
        overlap = round(0.28 * RATE)
        faded = []
        for i in range(overlap):
            mix = (1 - math.cos(math.pi * i / overlap)) / 2
            faded.append(samples[-overlap + i] * (1 - mix) + samples[i] * mix)
        samples = faded + samples[overlap:-overlap]
    else:
        for i in range(min(360, len(samples))):
            samples[-1 - i] *= i / 360
    data = struct.pack(f'<{len(samples)}h', *(round(32767 * math.tanh(x)) for x in samples))
    subprocess.run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', 'pipe:0',
         '-codec:a', 'libmp3lame', '-b:a', '48k', str(CLIPS / f'{name}.mp3')],
        input=data, check=True,
    )


def ambience(name, gust, motor, airflow):
    seconds = 16.28
    raw = noise(seconds)
    ea = band(raw, 75, 1500)
    air = lowpass(noise(seconds), 200)
    details = band(raw, 550, 2800)
    samples = []
    for i, (movement, wind, texture) in enumerate(zip(ea, air, details)):
        t = i / RATE
        wave = (0.55 + 0.45 * tone(t, 0.32)) ** 3
        swell = 0.65 + 0.19 * tone(t, 0.19) + 0.14 * tone(t, 0.1)
        wake = (0.52 + 0.48 * tone(t + 0.37, 0.32)) ** 6
        lap = movement * (0.18 + wave) + 0.19 * texture * wake
        fan = (tone(t, motor) * 0.68 + tone(t, motor * 2.01) * 0.25 + tone(t, motor * 3) * 0.07)
        tremor = 0.68 + 0.2 * tone(t, 0.67) + 0.08 * tone(t, 1.37)
        value = gust * lap + airflow * (0.85 * wind + 0.15 * texture) * swell
        if motor:
            value += (0.038 if motor > 48 else 0.078) * fan * tremor
        samples.append(value)
    write(name, samples, loop=True)


def score(name, layer):
    samples = []
    for i, grit in enumerate(band(noise(16.28), 280, 2600)):
        t = (i / RATE) % 16
        cell = int(t / 4)
        root = (55, 55, 43.65, 49)[cell]
        warm = 0.7 * tone(t, root) + 0.25 * tone(t, root * 2.002) + 0.17 * tone(t, root * 3)
        beat = (t * 1.5) % 1 / 1.5
        if layer == 'bed':
            envelope = math.sin(math.pi * (t % 4) / 4) ** 0.55
            value = 0.25 * warm * envelope + 0.04 * tone(t, 164.75) * (0.65 + 0.35 * tone(t, 0.19))
        elif layer == 'pulse':
            value = (0.25 * warm + 0.059 * tone(t, root * 4.01)) * hit(beat, 0.022, 0.16)
            value += 0.12 * grit * hit(beat - 0.36, 0.009, 0.07)
        else:
            kick = (t + 0.004) % (4 / 3)
            double = (t + 0.004) % (1 / 3)
            hit_drum = math.sin(TAU * (50 * kick + 0.55 * (1 - math.exp(-30 * kick))))
            value = 0.39 * hit_drum * hit(kick, 0.008, 0.12) + 0.17 * grit * hit(double, 0.006, 0.06)
            value += 0.15 * tone(t, root * 6) * hit(beat, 0.034, 0.12)
        samples.append(value)
    write(name, samples, loop=True)


def footsteps():
    for surface, ring, grit, body in (
        ('asphalt', 194, 1.35, 0.49), ('concrete', 225, 0.63, 0.67),
        ('metal', 465, 0.5, 0.61), ('wood', 180, 0.59, 0.79),
    ):
        for take in range(1, 4):
            color = ring * rng.uniform(0.87, 1.12)
            scuff = rng.uniform(0.035, 0.067)
            samples = []
            for i, x in enumerate(band(noise(0.24), 125, 4000)):
                t = i / RATE
                heel = hit(t, 0.0025, 0.036)
                toe = hit(t - scuff, 0.006, 0.028)
                thump = (tone(t, color * 0.45) + 0.3 * tone(t, color)) * heel * body
                tail = 0.16 * tone(t, color * 2.37) * hit(t, 0.001, 0.065) if surface == 'metal' else 0
                samples.append(0.63 * (thump + x * grit * (heel + toe) + tail))
            write(f'step-{surface}-{take}', samples)


def synth_effects():
    def lock(t, x, _bass):
        return (0.74 * x + 0.2 * tone(t, 545)) * hit(t, 0.002, 0.055) + 0.25 * x * hit(t - 0.12, 0.003, 0.033)

    def shot(t, x, bass):
        return 1.4 * (x + 0.36 * bass + 0.6 * tone(t, 77)) * hit(t, 0.001, 0.062) + 0.6 * x * hit(t - 0.08, 0.007, 0.13)

    def blast(t, x, bass):
        sweep = math.sin(TAU * (39 * t + 2.6 * (1 - math.exp(-9 * t))))
        return (1.1 * sweep + 1.23 * bass + 0.95 * x) * hit(t, 0.002, 0.23) + 0.45 * x * hit(t - 0.2, 0.024, 0.31)

    def chime(t, first, second):
        shimmer = lambda hz: tone(t, hz) + 0.13 * tone(t, 2.03 * hz)
        return 0.34 * (shimmer(first) * hit(t, 0.005, 0.067) + shimmer(second) * hit(t - 0.09, 0.005, 0.09))

    effects = {
        'door': (0.42, lock), 'dart': (0.24, lambda t, x, b: (x + 0.3 * tone(t, 328)) * hit(t, 0.0015, 0.028)),
        'shot': (0.60, shot), 'blast': (1.24, blast),
        'strike': (0.28, lambda t, x, b: (0.72 * tone(t, 88) + x) * hit(t, 0.003, 0.04)),
        'throw': (0.25, lambda t, x, b: 0.76 * x * hit(t, 0.022, 0.065)),
        'place': (0.26, lambda t, x, b: 0.7 * x * hit(t, 0.002, 0.04) + 0.2 * tone(t, 925) * hit(t - 0.08, 0.002, 0.043)),
        'emp': (0.63, lambda t, x, b: (0.67 * math.sin(TAU * (118 * t + 31 * (1 - math.exp(-13 * t)))) + 0.73 * x) * hit(t, 0.006, 0.137)),
        'decoy': (0.8, lambda t, x, b: sum((0.49 * x + 0.28 * tone(t, hz)) * hit(t - start, 0.004, 0.05) for start, hz in ((0, 610), (0.13, 780), (0.32, 620), (0.48, 490)))),
        'drop': (0.39, lambda t, x, b: (0.6 * tone(t, 71) + 0.55 * x) * hit(t, 0.004, 0.07)),
        'cloth': (0.24, lambda t, x, b: (0.21 * b + 0.56 * x) * hit(t, 0.017, 0.055)),
        'pickup': (0.36, lambda t, x, b: chime(t, 925, 1244)),
        'uplink': (0.35, lambda t, x, b: chime(t, 454, 681)),
        'success': (0.39, lambda t, x, b: chime(t, 587, 880)),
        'warning': (0.38, lambda t, x, b: chime(t, 374, 271)),
        'extract': (0.8, lambda t, x, b: sum(0.25 * tone(t, hz) * hit(t - start, 0.009, 0.16) for start, hz in ((0, 220), (0.15, 329.63), (0.30, 440)))),
    }
    for name, (seconds, shape) in effects.items():
        raw = noise(seconds)
        samples = [shape(i / RATE, x, b) for i, (x, b) in enumerate(zip(band(raw, 190, 3700), lowpass(raw, 180))) ]
        write(name, samples)


VOWELS = {
    'ah': (700, 1130, 2450), 'uh': (480, 1080, 2340), 'eh': (530, 1750, 2460),
    'ee': (310, 2260, 2920), 'oh': (415, 920, 2450), 'mm': (280, 980, 2130),
}


def murmur(name, pitch, syllables, force):
    samples = [0.0] * 720
    phase = 0
    for index, (vowel, seconds, bend) in enumerate(syllables):
        f1, f2, f3 = VOWELS[vowel]
        count = round(seconds * RATE)
        consonant = band(noise(seconds), 480, 2300)
        weights = [
            sum(gain * math.exp(-((k * pitch - center) / width) ** 2) for center, width, gain in (
                (f1, 115, 1), (f2, 220, 0.48), (f3, 310, 0.11))) / (1 + k * 0.1)
            for k in range(1, 25)
        ]
        for i in range(count):
            t = i / count
            phrase = pitch * (1 + bend * (t - 0.4) + 0.034 * tone(i / RATE, 7 + index))
            phase += TAU * phrase / RATE
            vowel_wave = sum(weight * math.sin(phase * k) for k, weight in enumerate(weights, 1))
            envelope = min(1, t * 7, (1 - t) * 5) ** 0.65
            breath = consonant[i] * (0.18 + 0.82 * math.exp(-t * 11))
            samples.append(force * (0.39 * vowel_wave * envelope + 0.65 * breath * envelope))
        samples.extend([0.0] * round(RATE * (0.014 if index % 3 != 1 else 0.033)))
    samples.extend([0.0] * 1440)
    write(name, band(samples, 170, 2200))


def main():
    if not shutil.which('ffmpeg'):
        raise SystemExit('ffmpeg is required to encode the clips')
    CLIPS.mkdir(exist_ok=True)
    ambience('dock', 0.58, 0, 0.36)
    ambience('grounds', 0.037, 0, 0.68)
    ambience('house', 0.0, 60, 0.23)
    ambience('warehouse', 0.06, 42, 0.42)
    ambience('pumps', 0.16, 37, 0.37)
    ambience('duct', 0.10, 49, 0.6)
    for layer in ('bed', 'pulse', 'pressure'):
        score(f'score-{layer}', layer)
    footsteps()
    synth_effects()
    patterns = {
        'low': [('mm', 0.20, 0.02), ('uh', 0.18, -0.14), ('eh', 0.16, 0.07), ('oh', 0.27, -0.28)],
        'question': [('eh', 0.14, 0.13), ('uh', 0.13, -0.09), ('ee', 0.29, 0.27)],
        'search': [('ah', 0.16, 0.12), ('eh', 0.18, -0.15), ('uh', 0.12, 0.08), ('oh', 0.21, -0.23)],
        'urgent': [('ah', 0.22, -0.11), ('eh', 0.12, -0.02), ('oh', 0.16, 0.1), ('ah', 0.25, -0.31)],
    }
    for index, (name, pattern) in enumerate(patterns.items()):
        murmur(f'voice-{name}-1', 88 + 11 * index, pattern, 0.93)
        other = [(vowel, seconds * (0.88 if i % 2 else 1.16), bend * 0.8) for i, (vowel, seconds, bend) in enumerate(pattern)]
        murmur(f'voice-{name}-2', 115 + 9 * index, other, 1.03)
    write('squelch', [0.7 * x * (hit(i / RATE, 0.003, 0.033) + 0.7 * hit(i / RATE - 0.082, 0.001, 0.023))
                     for i, x in enumerate(band(noise(0.18), 490, 3100))])


if __name__ == '__main__':
    main()
