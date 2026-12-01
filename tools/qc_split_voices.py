#!/usr/bin/env python3
"""Split ElevenLabs batch takes into mono 56k mp3s, loudness-matched to -18 LUFS."""
import json, os, re, subprocess, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
W = Path(os.environ.get('ATQ_VOICES', '/workspace/atq-sayvoices-audio'))
RAW = W / 'raw'
OUT_PUB = ROOT / 'public' / 'sfx'
B = json.loads((W / 'batches.json').read_text())

def silences(p, d):
    e = subprocess.run(['ffmpeg', '-i', str(p), '-af', f'silencedetect=noise=-42dB:d={d}', '-f', 'null', '-'], capture_output=True, text=True).stderr
    st = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', e)]
    en = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', e)]
    m = re.search(r'Duration: (\d+):(\d+):([\d.]+)', e)
    dur = 0.0
    if m:
        dur = int(m.group(1))*3600 + int(m.group(2))*60 + float(m.group(3))
    return list(zip(st, en + [dur] * max(0, len(st)-len(en)))), dur

def post(src, dest, ss, to):
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = W / '_seg.wav'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{ss:.3f}', '-to', f'{to:.3f}', '-i', str(src),
                    '-af', 'silenceremove=start_periods=1:start_threshold=-46dB:start_silence=0.04:detection=peak,areverse,silenceremove=start_periods=1:start_threshold=-46dB:start_silence=0.08:detection=peak,areverse',
                    '-ac', '1', '-ar', '44100', str(tmp)], check=True)
    pr = subprocess.run(['ffmpeg', '-nostats', '-i', str(tmp), '-af', 'loudnorm=I=-18:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True)
    js = re.findall(r'\{[^{}]+\}', pr.stderr)
    if not js:
        af = 'loudnorm=I=-18:TP=-1.5:LRA=11,alimiter=limit=0.89:attack=2:release=40:level=disabled'
    else:
        j = json.loads(js[-1])
        af = (f"loudnorm=I=-18:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:"
              f"measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true,"
              f"alimiter=limit=0.89:attack=2:release=40:level=disabled")
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(tmp), '-af', af, '-ac', '1', '-ar', '22050', '-b:a', '48k', str(dest)], check=True)

def split_one(b):
    src = RAW / f"{b['id']}.mp3"
    if not src.exists():
        return (b['id'], 'missing raw')
    n = len(b['lines'])
    if n == 1:
        dest = OUT_PUB / b['lines'][0]['out']
        post(src, dest, 0, 1e9)
        return (b['id'], 'ok', 1, dest.stat().st_size)
    ok = None
    for d in (1.8, 1.5, 2.2, 1.2, 2.6, 1.0, 0.8, 0.6, 0.5, 0.4):
        sil, dur = silences(src, d)
        inner = [s for s in sil if s[0] > .15 and s[1] < dur - .05]
        if len(inner) == n - 1:
            ok = (inner, dur)
            break
    if not ok:
        sil, dur = silences(src, 0.8)
        return (b['id'], f'split mismatch: want {n-1} gaps, got {len([s for s in sil if s[0]>.15 and s[1]<dur-.05])}')
    inner, dur = ok
    cuts = [0.0] + [(a+e)/2 for a,e in inner] + [dur]
    for i, ln in enumerate(b['lines']):
        post(src, OUT_PUB / ln['out'], cuts[i], cuts[i+1])
    return (b['id'], 'ok', n)

def alias_defaults():
    # male -> miles, female -> sia
    qc = OUT_PUB / 'qc'
    n = 0
    if not qc.exists():
        return 0
    for src in qc.glob('miles_*.mp3'):
        dest = qc / src.name.replace('miles_', 'male_', 1)
        subprocess.run(['cp', '-f', str(src), str(dest)], check=True); n += 1
    for src in qc.glob('sia_*.mp3'):
        dest = qc / src.name.replace('sia_', 'female_', 1)
        subprocess.run(['cp', '-f', str(src), str(dest)], check=True); n += 1
    return n

if __name__ == '__main__':
    only = set(sys.argv[1:]) or None
    for b in B:
        if only and b['id'] not in only: continue
        print(*split_one(b), flush=True)
    if not only:
        print('aliases', alias_defaults())
