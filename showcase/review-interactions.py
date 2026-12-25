"""Build dense timestamped contact sheets for interaction review."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "showcase" / "work"
FFMPEG = ROOT / "showcase" / "tools" / "node_modules" / "ffmpeg-static" / "ffmpeg.exe"
SCENES = ("grid", "folders", "motion", "themes", "popup", "mobile", "closing")
manifest = json.loads((WORK / "scene-manifest.json").read_text(encoding="utf-8"))
font = ImageFont.load_default(size=18)

for scene_id in SCENES:
    scene = manifest["scenes"][scene_id]
    source = Path(scene["file"])
    duration = float(scene["duration"])
    frame_dir = WORK / "interaction-frames" / scene_id
    frame_dir.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGB", (1440, 1200), "#080d18")
    draw = ImageDraw.Draw(sheet)
    for index in range(12):
        seconds = duration * (index + 0.5) / 12
        target = frame_dir / f"{index:02d}.jpg"
        subprocess.run([
            str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error",
            "-ss", f"{seconds:.3f}", "-i", str(source), "-frames:v", "1",
            "-q:v", "2", str(target),
        ], check=True)
        image = Image.open(target).convert("RGB").resize((480, 270), Image.Resampling.LANCZOS)
        x, y = (index % 3) * 480, (index // 3) * 300
        sheet.paste(image, (x, y))
        draw.text((x + 12, y + 275), f"{scene_id.upper()}  {seconds:05.2f}s", font=font, fill="#cfdbef")
    output = WORK / f"interaction-{scene_id}.jpg"
    sheet.save(output, quality=92)
    print(output)
