from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "store-assets" / "chrome" / "source"
FINAL = ROOT / "store-assets" / "chrome" / "final"
FINAL.mkdir(parents=True, exist_ok=True)

WIDTH, HEIGHT = 1280, 800
FRAME_X, FRAME_Y = 48, 114
FRAME_W, FRAME_H = 1184, 666
OUTFIT = ROOT / "fonts" / "Outfit.ttf"
INTER = ROOT / "fonts" / "Inter.ttf"

SLIDES = [
    {
        "source": "01-personalised-grid.png",
        "output": "01-personalised-grid.png",
        "tag": "YOUR NEW TAB, REIMAGINED",
        "title": "Your favourite sites. Beautifully organised.",
        "subtitle": "Folders, flexible layouts and a search bar that works your way.",
        "accent": "#b9a7ff",
    },
    {
        "source": "02-command-palette.png",
        "output": "02-command-palette.png",
        "tag": "COMMAND PALETTE",
        "title": "Everything is a keystroke away.",
        "subtitle": "Launch sites, switch workspaces, calculate and convert with Ctrl K or ⌘ K.",
        "accent": "#8ed8ff",
    },
    {
        "source": "03-themes-and-wallpapers.png",
        "output": "03-themes-and-wallpapers.png",
        "tag": "PERSONALISATION",
        "title": "Make it unmistakably yours.",
        "subtitle": "12 curated themes, custom palettes, wallpapers and subtle ambient motion.",
        "accent": "#d9a8ff",
    },
    {
        "source": "04-workspaces.png",
        "output": "04-workspaces.png",
        "tag": "WORKSPACES",
        "title": "Make space for every part of life.",
        "subtitle": "Keep work, personal projects and everything else beautifully separated.",
        "accent": "#7de2d1",
    },
]


def rgb(hex_colour):
    value = hex_colour.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def font(path, size, weight=400):
    result = ImageFont.truetype(str(path), size)
    try:
        result.set_variation_by_axes([weight])
    except (AttributeError, OSError, ValueError):
        pass
    return result


def tracked_text(draw, position, text, text_font, fill, spacing=1.4):
    x, y = position
    for character in text:
        draw.text((x, y), character, font=text_font, fill=fill, anchor="lt")
        x += draw.textlength(character, font=text_font) + spacing


def background(accent):
    yy, xx = np.mgrid[0:HEIGHT, 0:WIDTH]
    vertical = yy / HEIGHT
    base_top = np.array([8, 13, 26], dtype=np.float32)
    base_bottom = np.array([13, 21, 38], dtype=np.float32)
    pixels = base_top[None, None, :] * (1 - vertical[..., None]) + base_bottom[None, None, :] * vertical[..., None]

    glow = np.exp(-(((xx - 1090) / 470) ** 2 + ((yy + 60) / 340) ** 2))
    accent_rgb = np.array(rgb(accent), dtype=np.float32)
    pixels += glow[..., None] * accent_rgb[None, None, :] * 0.105

    cool = np.exp(-(((xx - 40) / 390) ** 2 + ((yy - 790) / 390) ** 2))
    pixels += cool[..., None] * np.array([28, 74, 140], dtype=np.float32)[None, None, :] * 0.12
    return Image.fromarray(np.uint8(np.clip(pixels, 0, 255)), "RGB").convert("RGBA")


def rounded(image, radius):
    mask = Image.new("L", image.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, image.width - 1, image.height - 1), radius=radius, fill=255)
    output = image.convert("RGBA")
    output.putalpha(mask)
    return output


def compose(slide):
    accent = slide["accent"]
    accent_rgb = rgb(accent)
    canvas = background(accent)

    # Quiet precision grid, intentionally visible only around the product frame.
    grid = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    grid_draw = ImageDraw.Draw(grid)
    for x in range(0, WIDTH, 40):
        grid_draw.line((x, 0, x, HEIGHT), fill=(149, 176, 224, 8), width=1)
    for y in range(0, HEIGHT, 40):
        grid_draw.line((0, y, WIDTH, y), fill=(149, 176, 224, 8), width=1)
    canvas = Image.alpha_composite(canvas, grid)

    glow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow)
    glow_draw.rounded_rectangle(
        (FRAME_X - 14, FRAME_Y + 6, FRAME_X + FRAME_W + 14, FRAME_Y + FRAME_H + 18),
        radius=32,
        fill=(*accent_rgb, 52),
    )
    glow = glow.filter(ImageFilter.GaussianBlur(30))
    canvas = Image.alpha_composite(canvas, glow)

    shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle(
        (FRAME_X - 4, FRAME_Y + 7, FRAME_X + FRAME_W + 4, FRAME_Y + FRAME_H + 14),
        radius=25,
        fill=(0, 0, 0, 170),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(16))
    canvas = Image.alpha_composite(canvas, shadow)

    draw = ImageDraw.Draw(canvas)
    draw.ellipse((48, 20, 54, 26), fill=accent)
    tracked_text(draw, (62, 17), slide["tag"], font(OUTFIT, 10, 650), (*accent_rgb, 255), 1.35)
    draw.text((48, 38), slide["title"], font=font(OUTFIT, 34, 630), fill=(246, 248, 255, 255), anchor="lt")
    draw.text((48, 80), slide["subtitle"], font=font(INTER, 13, 430), fill=(166, 179, 204, 255), anchor="lt")

    logo = Image.open(ROOT / "icons" / "icon128.png").convert("RGBA").resize((30, 30), Image.Resampling.LANCZOS)
    brand_font = font(OUTFIT, 17, 620)
    brand_width = draw.textlength("NewGrid", font=brand_font)
    brand_x = WIDTH - 48 - brand_width
    logo_x = brand_x - 39
    canvas.alpha_composite(logo, (round(logo_x), 34))
    draw = ImageDraw.Draw(canvas)
    draw.text((brand_x, 36), "NewGrid", font=brand_font, fill=(236, 241, 253, 255), anchor="lt")
    tracked_text(draw, (logo_x + 1, 70), "LOCAL  •  PRIVATE", font(OUTFIT, 8, 560), (135, 151, 181, 255), 1.0)

    screenshot = Image.open(SOURCE / slide["source"]).convert("RGBA")
    if screenshot.size != (1600, 900):
        raise ValueError(f"Unexpected capture dimensions: {slide['source']} {screenshot.size}")
    screenshot = screenshot.resize((FRAME_W, FRAME_H), Image.Resampling.LANCZOS)
    canvas.alpha_composite(rounded(screenshot, 19), (FRAME_X, FRAME_Y))

    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle(
        (FRAME_X, FRAME_Y, FRAME_X + FRAME_W - 1, FRAME_Y + FRAME_H - 1),
        radius=19,
        outline=(213, 225, 255, 56),
        width=1,
    )
    draw.line((FRAME_X + 22, FRAME_Y, FRAME_X + FRAME_W - 22, FRAME_Y), fill=(*accent_rgb, 120), width=1)

    destination = FINAL / slide["output"]
    canvas.convert("RGB").save(destination, "PNG", optimize=True)
    with Image.open(destination) as result:
        if result.size != (WIDTH, HEIGHT):
            raise ValueError(f"Unexpected final dimensions: {destination} {result.size}")
    print(f"{destination.name}: {WIDTH} x {HEIGHT}, {destination.stat().st_size:,} bytes")


for slide in SLIDES:
    compose(slide)
