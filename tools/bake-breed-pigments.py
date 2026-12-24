"""Bake the optional colour editor masks after building the Blender cats.

Run in the same bpy environment as build-cat-breeds.py, optionally supplying
breed IDs. This reads the master skin and the portrait registrations, without
saving a scene or repacking the GLBs. No mask is needed to show a stock pet.
"""

import argparse
import importlib.util
from pathlib import Path
import sys

import bpy
import numpy as np
from PIL import Image

TOOLS = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS))
spec = importlib.util.spec_from_file_location('breeds', TOOLS/'build-cat-breeds.py')
breeds = importlib.util.module_from_spec(spec)
spec.loader.exec_module(breeds)

# Keep this order in sync with the editor in inkpaw-profile.js. Lashes, outlines,
# eye whites and whiskers are independent ink and do not take any pigment here.
KEYS = ('fur', 'light', 'tabby', 'paw', 'pad', 'inner', 'nose', 'patchA', 'patchB')
NEUTRAL, STEP = 72, 128


def portrait_weights(portrait, palette):
    """Separate the local swatches registered on the brow, chest and arm.

    The painted accents have their own value variation. Use a soft boundary
    between adjacent hues to avoid hard cutouts in a shaded coat.
    """
    colors = portrait.image[..., :3].astype('float32')
    weights = {}
    total = np.zeros(colors.shape[:2], dtype='float32')
    for key in ('fur', 'light', 'tabby', 'patchA', 'patchB', 'ink'):
        if key not in palette:
            continue
        delta = colors-palette[key].astype('float32')
        score = (np.sum(delta**2, axis=-1)+64)**-1.75
        weights[key] = score
        total += score
    return {k: v/total for k, v in weights.items()}


def paint(base, name, channels, weights):
    # Measure the derivative of the *same* paint program that built the GLB.
    # A neutral pass cancels all hand-painted lights and ink. Subsequent passes
    # isolate three pigments at once, even where the visible RGB values match.
    ink = breeds.Painting(breeds.ART, name)
    atlas, rig = breeds.load_template(base, name, ink)
    if weights is None:
        weights = portrait_weights(ink, atlas.palette)
    ink.image[..., :3] = NEUTRAL
    for pigment in atlas.palette.values():
        pigment[:] = NEUTRAL
    for component, key in enumerate(channels):
        if key in atlas.palette:
            atlas.palette[key][component] += STEP
        if key in weights:
            ink.image[..., component] += STEP*weights[key]
    atlas.pixels[:] = atlas.palette['fur']
    model = bpy.data.objects
    template = rig['coatTiles'].to_dict()
    for part in breeds.BODY:
        fields = atlas.transfer(model[part], template)
        breeds.paint_body(atlas, ink, fields)
    breeds.paint_tail(atlas, name, ink)
    breeds.Head(base, atlas, ink, breeds.PORTRAITS[name]).build()
    # Muzzle-to-nape paint follows the sculpted cheek surface. Include
    # the same brush strokes in each channel of the colour editor mask.
    breeds.sculpt_tufts(ink, model, atlas, head_only=True)
    # Leave unused UV space black to compress it and skip it during edits.
    out = np.zeros_like(atlas.pixels)
    for tile, (x, y, w, h) in atlas.tiles.items():
        if tile.startswith(('Eye', 'Iris', 'Oral', 'Whiskers')):
            continue
        region = np.s_[y-3:y+h+3, x-3:x+w+3]
        out[region] = atlas.pixels[region]
    return out, weights


def bake(base, name):
    neutral, weights = paint(base, name, (), None)
    terms = []
    for i in range(0, len(KEYS), 3):
        colored, _ = paint(base, name, KEYS[i:i+3], weights)
        terms.append(np.maximum(0, colored.astype('int16')-neutral))
    influence = np.concatenate(terms, axis=-1)
    # Each byte is an index (high nibble) and weight (low nibble). A third
    # contributor retains the undercoat at the edge of a stripe or a patch.
    order = np.argsort(-influence, axis=2, kind='stable')[..., :3]
    amounts = np.take_along_axis(influence, order, axis=2)
    levels = np.minimum(15, np.rint(15*amounts/STEP)).astype('uint8')
    mask = np.where(levels > 0, (order+1)*16+levels, 0).astype('uint8')
    assert all(np.any(mask//16 == n) for n in (1, 4, 5, 6, 7)), name
    return mask


def matches(target, mask):
    # Compare pigment indices and weights, independent of PNG compression.
    try:
        with Image.open(target) as saved:
            return saved.mode == 'RGB' and np.array_equal(np.asarray(saved), mask)
    except OSError:
        return False


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cats', nargs='*')
    parser.add_argument('--output', type=Path, default=breeds.ART/'figures')
    parser.add_argument('--check', action='store_true',
                        help='Report missing or outdated masks without writing files.')
    options = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:])
    if set(options.cats)-breeds.PORTRAITS.keys():
        parser.error('Unknown cat')
    library = breeds.base_library()
    root = options.output.resolve()
    stale = []
    if not options.check:
        root.mkdir(parents=True, exist_ok=True)
    for breed in options.cats or breeds.PORTRAITS:
        mask = bake(library, breed)
        target = root/(breed+'.coat.png')
        if options.check:
            if not matches(target, mask):
                stale.append(breed)
                continue
            print(f'{breed} — mask matches', flush=True)
        else:
            Image.fromarray(mask).save(target, optimize=True)
            print(f'{breed} — {target.stat().st_size:,} bytes', flush=True)
    if stale:
        sys.exit('Missing or outdated masks in '+str(root)+' for '+', '.join(stale))
