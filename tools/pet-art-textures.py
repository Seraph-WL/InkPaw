"""Build local script-carried artwork for opaque-origin WebKit and WebView2 file pages."""
import base64
from io import BytesIO
from pathlib import Path
import sys

directory = Path(__file__).resolve().parents[1] / "companion/web/pet-art"
sources = [Path(p) for p in sys.argv[1:]] or sorted(directory.glob("*.png"))
try:
    from PIL import Image
except ImportError:
    Image = None

for source in sources:
    raw = source.read_bytes()
    mime = "png"
    if Image:
        with Image.open(source) as image:
            target = BytesIO()
            art = image.convert("RGBA")
            art.save(target, format="WEBP", lossless=True, method=6, exact=True)
        if len(target.getvalue()) < len(raw):
            raw, mime = target.getvalue(), "webp"
    name = source.stem
    if not name.isascii() or not name.isalnum():
        raise ValueError(f"Unexpected pet ID: {name}")
    encoded = base64.b64encode(raw).decode("ascii")
    source.with_suffix(".texture.js").write_text(
        f'K.petArtPayload("{name}","data:image/{mime};base64,{encoded}");\n'
    )
