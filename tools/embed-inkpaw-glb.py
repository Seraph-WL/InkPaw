"""Embed the Blender export for local WebKit and WebView2 file pages."""
import base64
from pathlib import Path
import struct


def embed():
    asset = Path(__file__).resolve().parents[1] / "companion/web/pet-art/inkpaw-full.glb"
    data = asset.read_bytes()
    if len(data) < 20 or struct.unpack_from("<4sII", data) != (b"glTF", 2, len(data)):
        raise ValueError(f"Invalid GLB 2.0 export: {asset}")
    encoded = base64.b64encode(data).decode("ascii")
    asset.with_suffix(".glb.js").write_text(
        "// Generated from inkpaw-full.glb by tools/embed-inkpaw-glb.py\n"
        f"window.INKPAW_FULL_GLB='{encoded}';\n", encoding="ascii"
    )


if __name__ == "__main__":
    embed()
