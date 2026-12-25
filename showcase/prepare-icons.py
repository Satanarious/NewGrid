"""Prepare deterministic local vector artwork for the NewGrid showcase."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from html import escape
from pathlib import Path
import re
import urllib.request

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "assets" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

BRANDS = {
    "youtube": ("youtube", "#e52d27", "▶"),
    "gmail": ("gmail", "#ea4335", "M"),
    "calendar": ("googlecalendar", "#4285f4", "31"),
    "notion": ("notion", "#f4f4f2", "N"),
    "github": ("github", "#24292f", "GH"),
    "figma": ("figma", "#a259ff", "F"),
    "drive": ("googledrive", "#34a853", "D"),
    "stackoverflow": ("stackoverflow", "#e87e24", "S"),
    "mdn": ("mdnwebdocs", "#1b1b1b", "M"),
    "codepen": ("codepen", "#111318", "C"),
    "spotify": ("spotify", "#1db954", "S"),
    "reddit": ("reddit", "#ff4500", "R"),
    "wikipedia": ("wikipedia", "#f8f9fa", "W"),
    "chatgpt": ("openai", "#10a37f", "AI"),
    "vercel": ("vercel", "#111111", "▲"),
    "twitch": ("twitch", "#9146ff", "T"),
    "linkedin": ("linkedin", "#0a66c2", "in"),
    "pinterest": ("pinterest", "#bd081c", "P"),
    "dribbble": ("dribbble", "#ea4c89", "D"),
    "behance": ("behance", "#1769ff", "Bē"),
    "unsplash": ("unsplash", "#17202a", "U"),
    "fonts": ("googlefonts", "#f8f9fa", "Aa"),
    "colorhunt": ("colorhunt", "#f15b5d", "CH"),
    "removebg": ("removebg", "#4553e4", "RB"),
    "spline": ("spline", "#e86aa9", "S"),
    "framer": ("framer", "#0055ff", "F"),
    "webflow": ("webflow", "#146ef5", "W"),
    "awwwards": ("awwwards", "#222222", "A"),
    "canva": ("canva", "#00c4cc", "C"),
    "photopea": ("photopea", "#18a497", "P"),
    "hackernews": ("ycombinator", "#ff6600", "Y"),
    "medium": ("medium", "#202020", "M"),
    "producthunt": ("producthunt", "#da552f", "P"),
    "smashing": ("smashingmagazine", "#d33a2c", "S"),
    "css-tricks": ("css3", "#f3652c", "CSS"),
    "devto": ("devdotto", "#1c1c1c", "DEV"),
    "ars": ("arstechnica", "#ff4e00", "A"),
    "theverge": ("theverge", "#5b46df", "V"),
    "readwise": ("readwise", "#6874e8", "R"),
    "calm-software": ("headspace", "#f47d31", "C"),
    "webgl": ("webgl", "#990000", "W"),
    "knowledge": ("obsidian", "#7c3aed", "K"),
}


def luminance(color: str) -> float:
    rgb = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb]
    return sum(v * w for v, w in zip(linear, (0.2126, 0.7152, 0.0722)))


def lighten(color: str, amount: float) -> str:
    values = [int(color[i:i + 2], 16) for i in (1, 3, 5)]
    values = [round(v + (255 - v) * amount) for v in values]
    return "#" + "".join(f"{v:02x}" for v in values)


def darken(color: str, amount: float) -> str:
    values = [int(color[i:i + 2], 16) for i in (1, 3, 5)]
    values = [round(v * (1 - amount)) for v in values]
    return "#" + "".join(f"{v:02x}" for v in values)


def fetch_paths(slug: str) -> list[str]:
    url = f"https://cdn.simpleicons.org/{slug}"
    try:
        request = urllib.request.Request(url, headers={"User-Agent": "NewGrid-Showcase/1.2"})
        with urllib.request.urlopen(request, timeout=15) as response:
            svg = response.read().decode("utf-8")
        return re.findall(r'<path[^>]+d="([^"]+)"', svg)
    except Exception:
        return []


def render(item: tuple[str, tuple[str, str, str]]) -> str:
    icon_id, (slug, color, fallback) = item
    paths = fetch_paths(slug)
    ink = "#111522" if luminance(color) > 0.48 else "#ffffff"
    if paths:
        artwork = "".join(f'<path d="{escape(path)}"/>' for path in paths)
        mark = f'<g transform="translate(45 45) scale(4.25)" fill="{ink}">{artwork}</g>'
        source = "brand"
    else:
        size = 48 if len(fallback) > 2 else 62
        mark = (
            f'<text x="96" y="99" text-anchor="middle" dominant-baseline="middle" '
            f'fill="{ink}" font-family="Arial,Helvetica,sans-serif" font-size="{size}" '
            f'font-weight="700" letter-spacing="-2">{escape(fallback)}</text>'
        )
        source = "monogram"
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192">
<defs>
  <linearGradient id="bg" x1="24" y1="16" x2="166" y2="182" gradientUnits="userSpaceOnUse">
    <stop stop-color="{lighten(color, .18)}"/><stop offset=".52" stop-color="{color}"/><stop offset="1" stop-color="{darken(color, .24)}"/>
  </linearGradient>
  <linearGradient id="shine" x1="40" y1="20" x2="128" y2="160" gradientUnits="userSpaceOnUse">
    <stop stop-color="#fff" stop-opacity=".24"/><stop offset=".52" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
</defs>
<circle cx="96" cy="96" r="94" fill="{darken(color, .3)}"/>
<circle cx="96" cy="96" r="91" fill="url(#bg)"/>
<circle cx="96" cy="96" r="90" fill="url(#shine)"/>
<circle cx="96" cy="96" r="90" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>
{mark}
</svg>'''
    (OUT / f"{icon_id}.svg").write_text(svg, encoding="utf-8")
    return f"{icon_id}: {source}"


if __name__ == "__main__":
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(render, BRANDS.items()))
    print("\n".join(results))
    print(f"Prepared {len(results)} local icons in {OUT}")
