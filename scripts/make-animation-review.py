from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
source = root / "screenshots" / "animations"
paths = sorted(source.glob("*.png"))
cell_w, cell_h, label_h = 480, 300, 30
cols = 4
rows = (len(paths) + cols - 1) // cols
sheet = Image.new("RGB", (cols * cell_w, rows * (cell_h + label_h)), "#111521")
draw = ImageDraw.Draw(sheet)
font = ImageFont.load_default(size=16)
for index, path in enumerate(paths):
    image = Image.open(path).convert("RGB")
    image.thumbnail((cell_w, cell_h), Image.Resampling.LANCZOS)
    x = (index % cols) * cell_w
    y = (index // cols) * (cell_h + label_h)
    sheet.paste(image, (x + (cell_w - image.width) // 2, y))
    draw.text((x + 10, y + cell_h + 5), path.stem.replace("_", " ").title(), fill="#f3f6fb", font=font)
out = root / "screenshots" / "animations-contact-sheet.jpg"
sheet.save(out, quality=90, optimize=True)
print(f"{out} ({out.stat().st_size} bytes, {len(paths)} frames)")
