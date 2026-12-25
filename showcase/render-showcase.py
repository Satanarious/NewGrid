"""Compose an original electronic score and assemble the NewGrid showcase."""
from __future__ import annotations

import json
import math
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SHOWCASE = ROOT / "showcase"
WORK = SHOWCASE / "work"
OUTPUT = SHOWCASE / "output"
MANIFEST = WORK / "scene-manifest.json"
FFMPEG = SHOWCASE / "tools" / "node_modules" / "ffmpeg-static" / "ffmpeg.exe"
FFPROBE = SHOWCASE / "tools" / "node_modules" / "ffprobe-static" / "bin" / "win32" / "x64" / "ffprobe.exe"
FINAL = OUTPUT / "NewGrid-1.2.0-Showcase.mp4"
SAMPLE_RATE = 48_000
BPM = 124
BEAT = 60 / BPM
BAR = BEAT * 4
RNG = np.random.default_rng(12025)


def midi(note: float) -> float:
    return 440.0 * 2.0 ** ((note - 69.0) / 12.0)


def compose(duration: float, boundaries: list[tuple[float, str]]) -> Path:
    """Punchy melodic electronica with original synthesis and chapter-aware dynamics."""
    count = int(math.ceil(duration * SAMPLE_RATE))
    mix = np.zeros((count, 2), dtype=np.float32)

    def add(signal: np.ndarray, start: float, gain: float = 1.0, pan: float = 0.0) -> None:
        offset = int(round(start * SAMPLE_RATE))
        if offset >= count or offset + len(signal) <= 0:
            return
        source_start = max(0, -offset)
        offset = max(0, offset)
        length = min(len(signal) - source_start, count - offset)
        if length <= 0:
            return
        angle = (pan + 1.0) * math.pi / 4.0
        mix[offset:offset + length, 0] += signal[source_start:source_start + length] * (math.cos(angle) * gain)
        mix[offset:offset + length, 1] += signal[source_start:source_start + length] * (math.sin(angle) * gain)

    def energy(at: float) -> float:
        scene = "intro"
        for boundary, name in boundaries:
            if at >= boundary:
                scene = name
        return {
            "intro": 0.28, "grid": 0.76, "folders": 0.70, "motion": 1.08,
            "layout": 0.76, "wallpaper": 0.54, "search": 0.76, "themes": 1.02,
            "power": 0.92, "workspaces": 0.82, "popup": 0.74, "later": 0.52,
            "insights": 0.64, "sessions": 0.56, "boards": 0.70, "backup": 0.58,
            "mobile": 1.04, "closing": 0.88,
        }.get(scene, 0.65)

    # D major / B minor: an optimistic, unobtrusive four-bar loop.
    chords = [
        ([50, 54, 57, 61, 64], 38),  # Dmaj9
        ([47, 54, 57, 59, 62], 35),  # Bm9
        ([43, 50, 54, 57, 59], 31),  # Gmaj9
        ([45, 52, 57, 59, 64], 33),  # Aadd9
    ]
    bars = int(math.ceil(duration / BAR))
    for bar in range(bars):
        start = bar * BAR
        notes, bass_note = chords[bar % len(chords)]
        length = BAR + 0.65
        t = np.arange(int(length * SAMPLE_RATE), dtype=np.float32) / SAMPLE_RATE
        attack = np.minimum(1.0, t / 0.72)
        release = np.minimum(1.0, np.maximum(0.0, (length - t) / 0.9))
        envelope = np.sin(attack * math.pi / 2) * np.sin(release * math.pi / 2)
        for index, note in enumerate(notes):
            frequency = midi(note)
            phase = RNG.uniform(0, math.tau)
            left = (
                np.sin(math.tau * frequency * 0.9985 * t + phase)
                + 0.22 * np.sin(math.tau * frequency * 2 * t + phase * 0.4)
                + 0.08 * np.sin(math.tau * frequency * 3 * t + phase * 0.7)
            )
            right = (
                np.sin(math.tau * frequency * 1.0015 * t + phase + 0.12)
                + 0.22 * np.sin(math.tau * frequency * 2.002 * t + phase * 0.4)
                + 0.08 * np.sin(math.tau * frequency * 3.003 * t + phase * 0.7)
            )
            pad_envelope = envelope * (0.022 if index < 3 else 0.016)
            add((left * pad_envelope).astype(np.float32), start, pan=-0.36 + index * 0.12)
            add((right * pad_envelope).astype(np.float32), start, pan=0.36 - index * 0.10)

        # A tight four-beat bass sequence gives the soundtrack a defined low-end pulse.
        for beat_index in range(4):
            note_start = start + beat_index * BEAT
            level = energy(note_start)
            if level < 0.3:
                continue
            length_b = BEAT * (0.82 if beat_index != 3 else 0.68)
            t_b = np.arange(int(length_b * SAMPLE_RATE), dtype=np.float32) / SAMPLE_RATE
            attack_b = np.minimum(1.0, t_b / 0.008)
            env = attack_b * np.minimum(1.0, np.maximum(0.0, (length_b - t_b) / 0.07)) * np.exp(-t_b * 2.0)
            freq = midi(bass_note + (12 if beat_index == 3 and bar % 2 else 0))
            bass = (
                np.sin(math.tau * freq * t_b)
                + 0.24 * np.sin(math.tau * freq * 2 * t_b)
                + 0.07 * np.sin(math.tau * freq * 3 * t_b)
            ) * env
            add(bass.astype(np.float32), note_start, gain=0.13 * min(level, 1.0))

    # Bright eighth-note arpeggios answer the bass without crowding the interface.
    arp_pattern = [0, 2, 4, 1, 3, 2, 1, 4]
    steps = int(math.ceil(duration / (BEAT / 2)))
    for step in range(steps):
        start = step * BEAT / 2
        level = energy(start)
        if level < 0.45 or (step % 2 and level < 0.60):
            continue
        chord_index = int(start // BAR) % len(chords)
        notes = chords[chord_index][0]
        note = notes[arp_pattern[step % len(arp_pattern)] % len(notes)] + 12
        length = 0.38
        t = np.arange(int(length * SAMPLE_RATE), dtype=np.float32) / SAMPLE_RATE
        env = np.minimum(1.0, t / 0.004) * np.exp(-t * 10.5)
        freq = midi(note)
        pluck = (
            np.sin(math.tau * freq * t)
            + 0.34 * np.sin(math.tau * freq * 2.005 * t) * np.exp(-t * 6)
            + 0.14 * np.sin(math.tau * freq * 3.01 * t) * np.exp(-t * 10)
        ) * env
        add(pluck.astype(np.float32), start, gain=0.059 * level, pan=0.46 * math.sin(step * 0.7))

    # Punchy electronic drums with a four-on-the-floor lift in hero chapters.
    for beat_index in range(int(math.ceil(duration / BEAT))):
        start = beat_index * BEAT
        level = energy(start)
        if level >= 0.5 and (level >= 0.90 or beat_index % 2 == 0):
            t = np.arange(int(0.38 * SAMPLE_RATE), dtype=np.float32) / SAMPLE_RATE
            phase = math.tau * (48 * t + 47 * 0.018 * (1 - np.exp(-t / 0.018)))
            body = np.sin(phase) * np.exp(-t * 11.5) * np.minimum(1.0, t / 0.002)
            click_t = np.arange(int(0.018 * SAMPLE_RATE), dtype=np.float32) / SAMPLE_RATE
            click_noise = RNG.standard_normal(len(click_t)).astype(np.float32) * np.exp(-click_t * 190)
            kick = body.copy(); kick[:len(click_t)] += click_noise * 0.12
            add(kick.astype(np.float32), start, gain=0.235 * min(level, 1.04))
        if level >= 0.55 and beat_index % 4 in (1, 3):
            t = np.arange(int(0.28 * SAMPLE_RATE), dtype=np.float32) / SAMPLE_RATE
            noise = RNG.standard_normal(len(t)).astype(np.float32)
            noise = np.concatenate(([0], np.diff(noise))).astype(np.float32)
            snap = noise * np.exp(-t * 18) * (0.76 + 0.24 * np.sin(math.tau * 31 * t) ** 2)
            tone = np.sin(math.tau * 185 * t) * np.exp(-t * 24) * 0.24
            add((snap + tone).astype(np.float32), start, gain=0.048 * level, pan=0.06)
        for half in (0, 1):
            hat_start = start + half * BEAT / 2
            hat_level = energy(hat_start)
            if hat_level < 0.55:
                continue
            length_h = 0.14 if half and hat_level >= 0.90 else 0.065
            t = np.arange(int(length_h * SAMPLE_RATE), dtype=np.float32) / SAMPLE_RATE
            noise = RNG.standard_normal(len(t)).astype(np.float32)
            hat = np.concatenate(([0], np.diff(noise))).astype(np.float32) * np.exp(-t * (34 if length_h > 0.1 else 72))
            add(hat, hat_start, gain=0.0125 * hat_level, pan=(-0.34 if half else 0.34))

    # Tonal chapter markers, with extra transition lifts for the high-energy scenes.
    for index, (start, scene) in enumerate(boundaries[1:], start=1):
        note = [74, 76, 78, 81][index % 4]
        t = np.arange(int(0.82 * SAMPLE_RATE), dtype=np.float32) / SAMPLE_RATE
        freq = midi(note)
        env = np.minimum(1.0, t / 0.008) * np.exp(-t * 6.0)
        chime = (np.sin(math.tau * freq * t) + 0.34 * np.sin(math.tau * freq * 2.01 * t)) * env
        add(chime.astype(np.float32), start + 0.04, gain=0.048, pan=(-0.2 if index % 2 else 0.2))
        if scene in {"motion", "themes", "mobile", "closing"}:
            rise_length = 0.9
            t_r = np.arange(int(rise_length * SAMPLE_RATE), dtype=np.float32) / SAMPLE_RATE
            noise = RNG.standard_normal(len(t_r)).astype(np.float32)
            noise = np.concatenate(([0], np.diff(noise))).astype(np.float32)
            rise = noise * (t_r / rise_length) ** 2.2 * np.minimum(1.0, (rise_length - t_r) / 0.035)
            add(rise, start - rise_length, gain=0.011, pan=0.15)
            t_i = np.arange(int(0.55 * SAMPLE_RATE), dtype=np.float32) / SAMPLE_RATE
            impact = np.sin(math.tau * 58 * t_i) * np.exp(-t_i * 9.0)
            add(impact.astype(np.float32), start, gain=0.15)

    # Gentle master bus, long musical fades, and 16-bit stereo PCM.
    fade_in = min(int(1.2 * SAMPLE_RATE), count)
    fade_out = min(int(2.8 * SAMPLE_RATE), count)
    mix[:fade_in] *= np.linspace(0, 1, fade_in, dtype=np.float32)[:, None]
    mix[-fade_out:] *= np.linspace(1, 0, fade_out, dtype=np.float32)[:, None]
    mix = np.tanh(mix * 1.32)
    peak = float(np.max(np.abs(mix)))
    if peak:
        mix *= 0.89 / peak
    pcm = (np.clip(mix, -1, 1) * 32767).astype("<i2")

    OUTPUT.mkdir(parents=True, exist_ok=True)
    soundtrack = WORK / "newgrid-original-score.wav"
    with wave.open(str(soundtrack), "wb") as wav:
        wav.setnchannels(2)
        wav.setsampwidth(2)
        wav.setframerate(SAMPLE_RATE)
        wav.writeframes(pcm.tobytes())
    return soundtrack


def main() -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    order = manifest["order"]
    missing = [scene for scene in order if scene not in manifest["scenes"] or not Path(manifest["scenes"][scene]["file"]).exists()]
    if missing:
        raise SystemExit(f"Missing recorded scenes: {', '.join(missing)}")

    duration = sum(float(manifest["scenes"][scene]["duration"]) for scene in order)
    boundaries: list[tuple[float, str]] = []
    elapsed = 0.0
    for scene in order:
        boundaries.append((elapsed, scene))
        elapsed += float(manifest["scenes"][scene]["duration"])
    soundtrack = compose(duration, boundaries)

    concat = WORK / "showcase.ffconcat"
    lines = ["ffconcat version 1.0"]
    for scene in order:
        clip = Path(manifest["scenes"][scene]["file"]).as_posix().replace("'", "'\\''")
        lines.append(f"file '{clip}'")
    concat.write_text("\n".join(lines) + "\n", encoding="utf-8")

    OUTPUT.mkdir(parents=True, exist_ok=True)
    command = [
        str(FFMPEG), "-y", "-hide_banner", "-loglevel", "warning",
        "-f", "concat", "-safe", "0", "-i", str(concat), "-i", str(soundtrack),
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-profile:v", "high",
        "-pix_fmt", "yuv420p", "-r", str(manifest["fps"]),
        "-c:a", "aac", "-b:a", "192k", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000",
        "-movflags", "+faststart", "-shortest",
        "-metadata", "title=NewGrid 1.2.0 — Showcase",
        "-metadata", "comment=Original procedurally composed soundtrack. No sampled audio.",
        str(FINAL),
    ]
    subprocess.run(command, check=True)

    probe = subprocess.run([
        str(FFPROBE), "-v", "error", "-show_entries",
        "format=duration,size,bit_rate:stream=index,codec_name,profile,codec_type,width,height,pix_fmt,r_frame_rate,sample_rate,channels,duration",
        "-of", "json", str(FINAL),
    ], check=True, capture_output=True, text=True)
    (WORK / "final-probe.json").write_text(probe.stdout, encoding="utf-8")
    decode = subprocess.run([str(FFMPEG), "-v", "error", "-i", str(FINAL), "-f", "null", "-"], capture_output=True, text=True)
    if decode.returncode or decode.stderr.strip():
        raise RuntimeError(f"Final decode check failed: {decode.stderr}")
    print(probe.stdout)
    print(f"FINAL={FINAL}")
    print(f"DECODE=OK")


if __name__ == "__main__":
    main()
