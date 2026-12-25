from __future__ import annotations

import hashlib
import io
import json
import struct
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RELEASE = ROOT / "release"
VERSION = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))["version"]

CHROME = RELEASE / f"NewGrid-{VERSION}.zip"
CRX = RELEASE / f"NewGrid-{VERSION}.crx"
FIREFOX = RELEASE / f"NewGrid-{VERSION}-firefox.zip"
XPI = RELEASE / f"NewGrid-{VERSION}-firefox.xpi"
SOURCE = RELEASE / f"NewGrid-{VERSION}-firefox-source.zip"
ARCHIVES = [CHROME, CRX, FIREFOX, XPI, SOURCE]

REQUIRED_MODULES = {
    "newtab/js/workspaces-ui.js",
    "newtab/js/command.js",
    "newtab/js/later-ui.js",
    "newtab/js/insights-ui.js",
    "newtab/js/palette-studio.js",
    "newtab/js/living.js",
    "newtab/js/boards-ui.js",
    "newtab/js/release-notes.js",
    "shared/workspaces.js",
    "shared/commands.js",
    "shared/later.js",
    "shared/insights.js",
    "shared/palette.js",
    "shared/boards.js",
    "shared/wallpaper.js",
}


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def files(archive: zipfile.ZipFile) -> dict[str, bytes]:
    return {name: archive.read(name) for name in archive.namelist() if not name.endswith("/")}


def open_verified(path: Path) -> zipfile.ZipFile:
    archive = zipfile.ZipFile(path)
    assert archive.testzip() is None, f"CRC failure in {path.name}"
    return archive


with open_verified(CHROME) as chrome_zip, open_verified(FIREFOX) as firefox_zip:
    chrome_files = files(chrome_zip)
    firefox_files = files(firefox_zip)
    assert "manifest.json" in chrome_files and "manifest.json" in firefox_files
    assert not any(name.startswith("NewGrid/") for name in chrome_files), "Chrome archive has an unwanted top-level folder"
    assert not any(name.startswith("NewGrid/") for name in firefox_files), "Firefox archive has an unwanted top-level folder"
    assert chrome_files.keys() == firefox_files.keys(), "Chrome and Firefox runtime file sets differ"
    assert REQUIRED_MODULES <= chrome_files.keys(), "A feature module is missing from the runtime packages"
    assert b"export function displayLayout" in chrome_files["shared/settings.js"], "Responsive layout helper is missing"
    assert b"Phone presentation reflows imported desktop pages" in chrome_files["newtab/newtab.css"], "Mobile layout fix is missing"

    chrome_manifest = json.loads(chrome_files["manifest.json"])
    assert chrome_manifest["version"] == VERSION == "1.2.0"
    assert chrome_manifest["background"]["service_worker"] == "background.js"
    assert {"storage", "unlimitedStorage", "activeTab", "search"} <= set(chrome_manifest["permissions"])

    firefox_manifest = json.loads(firefox_files["manifest.json"])
    assert firefox_manifest["version"] == VERSION == "1.2.0"
    assert firefox_manifest["background"]["scripts"] == ["background.js"]
    assert "service_worker" not in firefox_manifest["background"]
    gecko = firefox_manifest["browser_specific_settings"]["gecko"]
    assert gecko["id"] == "{e5ad6c4e-e78e-4644-80c1-726eadd24e04}"
    assert gecko["strict_min_version"] == "142.0"
    assert gecko["data_collection_permissions"]["required"] == ["none"]
    assert "search" not in firefox_manifest["permissions"]
    assert "unlimitedStorage" not in firefox_manifest["permissions"]

    crx = CRX.read_bytes()
    assert crx[:4] == b"Cr24" and struct.unpack_from("<I", crx, 4)[0] == 3, "CRX is not CRX3"
    header_size = struct.unpack_from("<I", crx, 8)[0]
    with open_verified(io.BytesIO(crx[12 + header_size:])) as crx_zip:
        assert files(crx_zip) == chrome_files, "Signed CRX payload differs from the Chrome ZIP"

assert FIREFOX.read_bytes() == XPI.read_bytes(), "Firefox ZIP and XPI differ"

with open_verified(SOURCE) as source_zip:
    source_files = files(source_zip)
    assert all(name.startswith("NewGrid/") for name in source_files), "Source archive should unpack into one NewGrid folder"
    required_source = {
        "NewGrid/AMO-REVIEW.md",
        "NewGrid/README.md",
        "NewGrid/PRIVACY.md",
        "NewGrid/package-lock.json",
        "NewGrid/newtab/js/release-notes.js",
        "NewGrid/tests/e2e-release-notes.mjs",
        "NewGrid/tests/e2e-mobile-layout.mjs",
        "NewGrid/scripts/make-firefox.mjs",
        "NewGrid/scripts/verify-release.py",
    }
    assert required_source <= source_files.keys(), "Firefox source package is incomplete"
    assert not any(name.startswith("NewGrid/tests/artifacts/") for name in source_files), "Generated test artifacts leaked into the source package"

for path in [CHROME, FIREFOX, XPI, SOURCE]:
    with open_verified(path) as archive:
        archived = files(archive)
        assert not any("/node_modules/" in f"/{name}" or "/release/" in f"/{name}" or "/.keys/" in f"/{name}" for name in archived), f"Local-only files in {path.name}"
        assert not any(name.lower().endswith((".pem", ".key")) for name in archived), f"Private key file in {path.name}"
        pem_markers = [b"-----BEGIN " + label + b" PRIVATE KEY-----" for label in (b"", b"RSA ", b"EC ")]
        assert not any(marker in data for marker in pem_markers for data in archived.values()), f"Private key material in {path.name}"

checksums = "".join(f"{digest(path)}  {path.name}\n" for path in ARCHIVES)
(RELEASE / "SHA256SUMS.txt").write_text(checksums, encoding="utf-8")
for path in ARCHIVES:
    print(f"{path.name}\t{path.stat().st_size / 1024:.1f} KiB\tsha256 {digest(path)}")
print("verified: archive CRCs, manifests, all feature modules, CRX3 payload, Firefox ZIP/XPI equality, source contents, and private-key exclusion")
