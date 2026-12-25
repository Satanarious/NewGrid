"""Create visual review sheets from recorded scenes and the finished film."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "showcase" / "work"
FFMPEG = ROOT / "showcase" / "tools" / "node_modules" / "ffmpeg-static" / "ffmpeg.exe"
FINAL = ROOT / "showcase" / "output" / "NewGrid-1.2.0-Showcase.mp4"
manifest = json.loads((WORK / "scene-manifest.json").read_text(encoding="utf-8"))
font = ImageFont.load_default(size=20)
small = ImageFont.load_default(size=15)


def grab(source: Path, seconds: float, target: Path) -> None:
    subprocess.run([
        str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{seconds:.3f}",
        "-i", str(source), "-frames:v", "1", "-q:v", "2", str(target),
    ], check=True)


thumbs = WORK / "review-thumbs"
thumbs.mkdir(exist_ok=True)
cell_w, cell_h, label_h = 480, 270, 62
columns = 3
rows = (len(manifest["order"]) + columns - 1) // columns
sheet = Image.new("RGB", (cell_w * columns, (cell_h + label_h) * rows), "#090d18")
draw = ImageDraw.Draw(sheet)
for index, scene_id in enumerate(manifest["order"]):
    scene = manifest["scenes"][scene_id]
    thumb = thumbs / f"{index:02d}-{scene_id}.jpg"
    grab(Path(scene["file"]), scene["duration"] * 0.64, thumb)
    image = Image.open(thumb).convert("RGB").resize((cell_w, cell_h), Image.Resampling.LANCZOS)
    x = (index % columns) * cell_w
    y = (index // columns) * (cell_h + label_h)
    sheet.paste(image, (x, y))
    draw.text((x + 14, y + cell_h + 8), f"{index:02d}  {scene_id.upper()}", font=font, fill="#eef4ff")
    draw.text((x + 14, y + cell_h + 35), f"{scene['duration']:.1f} seconds", font=small, fill="#9aabc6")
sheet.save(WORK / "scene-overview.jpg", quality=91)

if FINAL.exists():
    probe = json.loads(subprocess.run([
        str(ROOT / "showcase" / "tools" / "node_modules" / "ffprobe-static" / "bin" / "win32" / "x64" / "ffprobe.exe"),
        "-v", "error", "-show_entries", "format=duration", "-of", "json", str(FINAL),
    ], check=True, capture_output=True, text=True).stdout)
    duration = float(probe["format"]["duration"])
    frame_dir = WORK / "final-frames"
    frame_dir.mkdir(exist_ok=True)
    times = [duration * (i + 0.5) / 24 for i in range(24)]
    final_sheet = Image.new("RGB", (384 * 4, 240 * 6), "#090d18")
    final_draw = ImageDraw.Draw(final_sheet)
    for index, seconds in enumerate(times):
        frame = frame_dir / f"timeline-{index:02d}.jpg"
        grab(FINAL, seconds, frame)
        image = Image.open(frame).convert("RGB").resize((384, 216), Image.Resampling.LANCZOS)
        x, y = (index % 4) * 384, (index // 4) * 240
        final_sheet.paste(image, (x, y))
        final_draw.text((x + 9, y + 218), f"{int(seconds // 60):02d}:{int(seconds % 60):02d}", font=small, fill="#c5d3e9")
    final_sheet.save(WORK / "final-contact.jpg", quality=91)
    print(f"Final timeline: {duration:.2f} seconds")
print(WORK / "scene-overview.jpg")
