from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
import base64
import hashlib
import re
import subprocess
import tempfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "site"
PAGES = ("index.html", "portfolio.html", "privacy.html", "404.html")
MIRRORS = (*PAGES, "sitemap.xml", "security.txt", ".nojekyll")

class Page(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.ids, self.links, self.errors = set(), [], []
        self.csp, self.canonical = "", ""
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get("id"):
            if a["id"] in self.ids:
                self.errors.append(f"Duplicate id: {a['id']}")
            self.ids.add(a["id"])
        if any(k.startswith("on") for k in a):
            self.errors.append("Inline event handler")
        if tag == "script" and a.get("src"):
            self.errors.append("External script")
        if tag == "meta" and a.get("http-equiv", "").lower() == "content-security-policy":
            self.csp = a.get("content", "")
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href", "")
        if tag == "a":
            self.links.append(a.get("href", ""))
            if a.get("target") == "_blank" and not {"noopener", "noreferrer"} <= set(a.get("rel", "").split()):
                self.errors.append("Unprotected external link")

def require(condition, message):
    if not condition:
        raise SystemExit(message)

for name in MIRRORS:
    require((SITE / name).is_file(), f"Missing site/{name}")
    require((ROOT / name).is_file(), f"Missing root {name}")
    require((SITE / name).read_bytes() == (ROOT / name).read_bytes(), f"Mirror mismatch: {name}")

require((SITE / '.nojekyll').read_bytes() == b'', 'The .nojekyll marker must be empty')
for path in SITE.rglob('*'):
    relative = path.relative_to(SITE)
    if any(part.startswith('.') for part in relative.parts):
        require(relative.as_posix() == '.nojekyll', f'Unexpected hidden file in deployment: {relative}')
    require(not path.is_symlink(), f'Symlink is not allowed in deployment: {relative}')

pages = {}
for name in PAGES:
    source = (SITE / name).read_text(encoding="utf-8")
    page = pages[name] = Page(source)
    require(not page.errors, f"{name}: {page.errors}")
    require("default-src 'none'" in page.csp, f"{name}: missing restrictive CSP")
    scripts = re.findall(r"<script(?:\s[^>]*)?>([\s\S]*?)</script>", source, re.I)
    hashes = set(re.findall(r"'sha256-([^']+)'", page.csp))
    actual = {base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() for s in scripts}
    require(hashes == actual, f"{name}: CSP hash mismatch")
    if name != "404.html":
        expected = "https://kelvenapk.github.io/kelvenapk/" + ("" if name == "index.html" else name)
        require(page.canonical == expected, f"{name}: invalid canonical")
    if name in ('index.html', 'portfolio.html'):
        require(len(scripts) == 1 and 'let motionOff = false;' in scripts[0] and 'applyMotion(false);' in scripts[0], f'{name}: Motion must start on')
        require('videoUrl: null,' in scripts[0] or (SITE / 'edit.mp4').is_file(), f'{name}: configured video is missing')
    for script in scripts:
        with tempfile.NamedTemporaryFile(suffix=".js", mode="w", encoding="utf-8") as temp:
            temp.write(script)
            temp.flush()
            subprocess.run(["node", "--check", temp.name], check=True)

for name, page in pages.items():
    for href in page.links:
        if not href:
            continue
        parsed = urlsplit(href)
        if parsed.scheme or parsed.netloc:
            continue
        target = unquote(parsed.path)
        if target.startswith("/kelvenapk/"):
            target = target[len("/kelvenapk/"):] or "index.html"
        elif not target:
            target = name
        else:
            target = target.removeprefix("./")
        require(target in pages or (SITE / target).is_file(), f"{name}: invalid local link {href}")
        if parsed.fragment and target in pages:
            require(unquote(parsed.fragment) in pages[target].ids, f"{name}: missing anchor {href}")

ET.parse(SITE / "sitemap.xml")
print("Verified mirrored files, HTML links, CSP hashes, JavaScript syntax and sitemap.")
