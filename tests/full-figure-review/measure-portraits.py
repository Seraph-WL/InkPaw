"""Measure the silhouettes in a cast.cjs --before gallery, in pupil spacings."""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image


def measure(image, pupils, *, original=False):
    (x0, y0), (x1, y1) = pupils
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    spacing = np.hypot(x1 - x0, y1 - y0)
    if x1 <= x0 or not np.isfinite(spacing):
        raise ValueError(f"Invalid pupils in {image}")
    with Image.open(image) as rgba:
        mask = np.asarray(rgba.convert("RGBA"))[:, :, 3] > 120
    y, x = np.nonzero(mask)
    centre = y[np.abs(x - cx) < .16 * spacing]
    # The original Maine Coon ear tuft reaches the first scanline.
    if not len(centre) or (not original and y.min() == 0):
        raise ValueError(f"Empty or cropped portrait in {image}")
    result = {"top": (cy - y.min()) / spacing, "forehead": (cy - centre.min()) / spacing}
    for name, offset in (("eyes", 0), ("cheeks", .37), ("jaw", .66), ("neck", .97)):
        # Use a narrow band of scanlines. Bridge fine breaks in the fur,
        # discarding detached parts such as a raised tail beside the neck.
        start = round(cy + (offset - .025) * spacing)
        end = round(cy + (offset + .025) * spacing) + 1
        widths = []
        for row in mask[start:end]:
            pixels = np.flatnonzero(row)
            if not len(pixels):
                continue
            parts = np.split(pixels, np.flatnonzero(np.diff(pixels) > .07 * spacing) + 1)
            mid = min(parts, key=lambda p: abs(p.mean() - cx))
            if abs(mid.mean() - cx) < .35 * spacing:
                widths.append((mid[-1] - mid[0] + 1) / spacing)
        if not widths:
            raise ValueError(f"Missing {name} section in {image}")
        result[name] = np.median(widths)
    return {name: round(float(val), 4) for name, val in result.items()}


def report(root):
    frames = root / "renders"
    versions = {key: json.loads((frames / key / "cast.json").read_bytes())
                for key in ("before", "current")}
    pupils = json.loads((frames / "pupils.json").read_bytes())
    originals = Path(__file__).resolve().parents[2] / "companion/web/pet-art"
    portraits = {}
    for guide in pupils:
        pet = guide["id"]
        if pet in portraits or guide["model"] != versions["current"][pet]["pupils"]:
            raise ValueError(f"Check portrait registration for {pet}")
        group = {"original": measure(originals / f"{pet}.png", guide["original"], original=True)}
        for key, cast in versions.items():
            group[key] = measure(frames / key / f"{pet}-portrait.png", cast[pet]["pupils"])
        portraits[pet] = group
    cats = [row for pet, row in portraits.items() if pet not in ("spaniel", "deepseekChan")]
    if len(cats) != 17 or any(set(cast) != set(portraits) for cast in versions.values()):
        raise ValueError("Incomplete cast")
    errors = {}
    for version in versions:
        errors[version] = {
            field: round(sum(abs(row[version][field] - row["original"][field])
                             for row in cats) / len(cats), 4)
            for field in cats[0]["original"]
        }
    return {"unit": "pupil spacing", "portraits": portraits, "catMeanAbsoluteError": errors}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, nargs="?", default=Path("build/cast-review"))
    print(json.dumps(report(parser.parse_args().directory), indent=2, allow_nan=False))
