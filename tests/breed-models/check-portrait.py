"""Check the editable Blender cats against their packed front drawings.

Run with the same Python environment as tools/build-cat-breeds.py.
    python tests/breed-models/check-portrait.py [--output <review folder>] [cat ...]

The orthographic camera and the image guide stored in each .blend determine the
registration. This measures the visible pupils in a neutral native render. The
live gaze and motion checks are in tests/pet-motion-alignment.cjs.
"""

import argparse
import math
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import bpy
from bpy_extras.object_utils import world_to_camera_view
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'tools'))
from inkpaw_breeds.features import FEATURES
from inkpaw_breeds.painting import GUIDES


def native_view(name, folder):
    source = ROOT/'assets/blender/breeds'/(name+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(source))
    scene = bpy.context.scene
    camera = scene.camera
    assert camera.data.type == 'ORTHO'
    assert bpy.data.objects['InkPawRig']['breed'] == name
    assert len(bpy.data.actions) >= 4
    images = [i for i in bpy.data.images if i.type == 'IMAGE']
    assert len(images) == 2 and all(i.packed_file for i in images)
    guide, = [o for o in scene.objects if o.type == 'EMPTY' and o.empty_display_type == 'IMAGE']
    original = ROOT/'companion/web/pet-art'/(name+'.png')
    assert guide.data.packed_file.data == original.read_bytes(), f'{name} stale portrait'
    graph = bpy.context.evaluated_depsgraph_get()
    for mesh in (o for o in scene.objects if o.type == 'MESH'):
        assert mesh.parent and mesh.parent.name == 'InkPawRig', mesh.name
        posed = mesh.evaluated_get(graph)
        for v in posed.data.vertices:
            x, y, depth = world_to_camera_view(scene, camera, posed.matrix_world @ v.co)
            assert depth > 0 and 0 < x < 1 and 0 < y < 1, (name, mesh.name, 'off camera')

    file = folder/(name+'-front.png')
    scene.render.filepath = str(file)
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.cycles.device = 'CPU'
    scene.cycles.use_denoising = False
    bpy.ops.render.render(write_still=True)
    source = Image.open(original).convert('RGB')
    model = Image.open(file).convert('RGB')
    # The front drawing is an image empty, centred on the orthographic view.
    # Project it through the saved camera, without centring on the rendered eyes.
    scale = model.height/camera.data.ortho_scale
    dx = guide.empty_display_size*guide.scale.x*scale/max(source.size)
    dy = guide.empty_display_size*guide.scale.y*scale/max(source.size)
    ox = model.width/2+(guide.location.x-camera.location.x)*scale-source.width*.5*dx
    oy = model.height/2-(guide.location.z-camera.location.z)*scale-source.height*.5*dy
    view = model.transform(source.size, Image.Transform.AFFINE, (dx, 0, ox, 0, dy, oy),
                           Image.Resampling.BICUBIC)
    return source, view


def measure(shot, side, orbit):
    cx, cy, radius, gx, gy = orbit.right if side < 0 else orbit.left
    image = np.asarray(shot, float)
    rows, cols = np.indices(image.shape[:2])
    x, y = side*(cols+.5-shot.width/2), rows+.5-35
    glint = np.clip((image.min(2)-192)/53, 0, 1)*(np.hypot(x-gx, y-gy) < 6)
    # Limit the dark mass to the pupil area. Otherwise the upper lid,
    # surrounding black fur or tabby stripe could outweigh the pupil.
    inside = ((x-cx)/radius)**2+((y-cy)/orbit.height)**2 < 1.34
    ink = np.clip((95-image.mean(2))/58, 0, 1)*inside+glint

    def center(weight):
        assert weight.sum() > 0, 'Missing pupil or reflection'
        return np.array([(v*weight).sum()/weight.sum() for v in (x, y)])

    pupil = center(ink)
    spread = [math.sqrt((((v-c)**2)*ink).sum()/ink.sum()) for v, c in zip((x, y), pupil)]
    return pupil, center(glint), np.array(spread)


def check(name, folder):
    reg = GUIDES[name]
    orbit = FEATURES[name].orbit
    bounds = (reg.x-105, reg.eye-35, reg.x+105, reg.eye+45)
    source, model = [shot.crop(bounds) for shot in native_view(name, folder)]
    for side in (-1, 1):
        src, glint, size = measure(source, side, orbit)
        obj, highlight, span = measure(model, side, orbit)
        drift = np.linalg.norm(src-obj)
        spec = np.linalg.norm(glint-highlight)
        width, height = span/size
        print(f'{name:10} {"R" if side < 0 else "L"} pupil {drift:.2f}px  '
              f'glint {spec:.2f}px  spread {width:.3f} × {height:.3f}', flush=True)
        assert drift < 1 and spec < 1, (name, side, 'shifted pupil')
        assert np.max(abs(span/size-1)) < .10, (name, side, 'distorted pupil')
    return source, model


def review(names, folder):
    folder.mkdir(parents=True, exist_ok=True)
    count = min(4, len(names))
    sheet = Image.new('RGB', (count*442, math.ceil(len(names)/count)*345), '#ede7de')
    for index, name in enumerate(names):
        raw, render = check(name, folder)
        x, y = index % count*442+10, index//count*345
        ImageDraw.Draw(sheet).text((x, y+3), name+'   drawing / Blender', fill='#241c1b')
        sheet.paste(raw.resize((420, 160)), (x, y+18))
        sheet.paste(render.resize((420, 160)), (x, y+179))
    sheet.save(folder/'eye-comparison.png')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, help='Keep native renders and the eye comparison')
    parser.add_argument('cats', nargs='*')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:])
    if set(args.cats)-FEATURES.keys():
        parser.error('Unknown breed')
    with TemporaryDirectory() as temp:
        review(args.cats or list(FEATURES), (args.output or Path(temp)).resolve())
