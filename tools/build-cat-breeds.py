"""Build the sixteen companion cats from their sculpt, ink and rig sources.

Run in a clean bpy process with NumPy and Pillow.
    python tools/build-cat-breeds.py
    blender -b --python tools/build-cat-breeds.py -- black calico
The master armature, its hand-authored actions, and welded corrective shapes
live in assets/blender/inkpaw-full.blend. Rebuild it before the breed files
when the common skin changes.
"""

import argparse
import importlib.util
import json
from pathlib import Path
import struct
import sys
from tempfile import TemporaryDirectory

import bpy
from mathutils import Matrix
import numpy as np

TOOLS = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS))
from inkpaw_coat import STANCES, rest_curl, seated_coat
from inkpaw_breeds.atlas import Atlas
from inkpaw_breeds.coat import fit_coat, neck_profile, paint_body, paint_tail, sculpt_body, sculpt_hind_paw, sculpt_tail
from inkpaw_breeds.face import CX, Head
from inkpaw_breeds.profiles import PORTRAITS
from inkpaw_breeds.painting import GUIDES, Painting
from inkpaw_breeds.tufts import sculpt_tufts

ROOT = TOOLS.parent
BLENDER = ROOT/'assets/blender'
ART = ROOT/'companion/web/pet-art'
BODY = ('Torso', 'HindPaw.L', 'HindPaw.R')
RIG = 'InkPawRig'


def base_library():
    spec = importlib.util.spec_from_file_location('inkpaw_full', TOOLS/'build-inkpaw-full.py')
    base = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(base)
    return base


def load_template(base, name, ink):
    if bpy.ops.wm.open_mainfile(filepath=str(BLENDER/'inkpaw-full.blend')) != {'FINISHED'}:
        raise RuntimeError('The shared rig could not be opened')
    bpy.context.preferences.filepaths.save_version = 0
    rig = bpy.data.objects[RIG]
    skin = bpy.data.objects['Torso'].data.materials[0]
    base.IRIS_MATERIAL = bpy.data.objects['Iris.R'].data.materials[0]
    base.MATERIAL = skin
    base.OBJECTS.clear()
    # Remove only the replaceable facial geometry from this in-memory copy.
    for obj in list(bpy.data.objects):
        if obj.type == 'MESH' and obj.name not in BODY+('Tail',):
            data = obj.data
            bpy.data.objects.remove(obj, do_unlink=True)
            if not data.users:
                bpy.data.meshes.remove(data)
        elif obj.type == 'EMPTY' and obj.empty_display_type == 'IMAGE':
            if obj.name.startswith('Front'):
                guide = bpy.data.images.load(str(ART/(name+'.png')), check_existing=False)
                guide.pack()
                guide.filepath = '//'+name+'.png'
                obj.data = guide
                trace = GUIDES[name]
                eye = PORTRAITS[name].eye
                sx, sy = ink.scale(PORTRAITS[name])
                obj.empty_display_size = 800*sy/400
                obj.scale.x = sx/sy
                obj.location.x = (CX-350+(300-trace.x)*sx)/400
                obj.location.z = (976-eye.y-(400-trace.eye)*sy)/400
                obj.empty_image_depth = 'BACK'
                obj.hide_render = True
                obj.name = PORTRAITS[name].title+' • front reference'
            else:
                bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.collections['Model guides • front, side, back'].name = 'Model guides • '+name
    atlas = Atlas(rig['coatTiles'].to_dict(), PORTRAITS[name].palette())
    rig['breed'] = name
    rig['breedPalette'] = PORTRAITS[name].palette()
    return atlas, rig


def bind(base, rig, landmarks):
    for obj in base.OBJECTS:
        obj.parent = rig
        mod = obj.modifiers.new('Full-body skin', 'ARMATURE')
        mod.object = rig
    bpy.context.view_layer.update()
    for label, target in landmarks.items():
        bpy.data.objects[label].matrix_world = Matrix.Translation(base.point(*target))
    bpy.context.view_layer.update()


def embed_atlas(base, atlas, path):
    atlas.save(path)
    image = bpy.data.images.load(str(path), check_existing=False)
    image.pack()
    image.filepath = '//'+path.name
    texture = next(n for n in base.MATERIAL.node_tree.nodes if n.type == 'TEX_IMAGE')
    texture.image = image
    for unused in list(bpy.data.images):
        if not unused.users:
            bpy.data.images.remove(unused)
    rgb = atlas.palette['eye']/255
    linear = np.where(rgb <= .04045, rgb/12.92, ((rgb+.055)/1.055)**2.4)
    tree = base.IRIS_MATERIAL.node_tree
    eye = next(n for n in tree.nodes if n.type == 'RGB')
    output = next(n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL')
    tree.nodes.remove(eye)
    shade = tree.nodes.new('ShaderNodeTexImage')
    shade.location = (-670, 145)
    shade.image = image
    multiply = tree.nodes.new('ShaderNodeMix')
    multiply.data_type = 'RGBA'
    multiply.blend_type = 'MULTIPLY'
    multiply.location = (-285, 50)
    multiply.inputs[0].default_value = 1.
    tree.links.new(shade.outputs['Color'], multiply.inputs[6])
    multiply.inputs[7].default_value = (*linear, 1.)
    tree.links.new(multiply.outputs[2], output.inputs['Surface'])
    base.IRIS_MATERIAL.diffuse_color = (*linear, 1.)


def finish_iris(path, color):
    """Preserve the iris multiplier in Blender versions that drop it.

    The unlit exporter may omit the constant in a texture × colour node.
    The viewer needs it as a separate, editable tint. Keep the common
    atlas bound once, including when the exporter duplicates its sampler.
    """
    data = path.read_bytes()
    length, tag = struct.unpack_from('<I4s', data, 12)
    assert tag == b'JSON'
    meta = json.loads(data[20:20+length])
    iris = next(m for m in meta['materials'] if m['name'] == 'InkPaw Iris')
    surface = iris['pbrMetallicRoughness']
    surface['baseColorFactor'] = list(color)
    if len(meta['textures']) == 2 and meta['textures'][0] == meta['textures'][1]:
        for material in meta['materials']:
            material['pbrMetallicRoughness']['baseColorTexture']['index'] = 0
        meta['textures'].pop()
    encoded = json.dumps(meta, separators=(',', ':')).encode()
    encoded += b' '*(-len(encoded) % 4)
    tail = data[20+length:]
    header = struct.pack('<4sIII4s', b'glTF', 2, 20+len(encoded)+len(tail), len(encoded), tag)
    path.write_bytes(header+encoded+tail)


def build(base, name, path, output):
    style = PORTRAITS[name]
    ink = Painting(ART, name)
    atlas, rig = load_template(base, name, ink)
    template = rig['coatTiles'].to_dict()
    ob = bpy.data.objects
    for part in BODY:
        fields = atlas.transfer(ob[part], template)
        paint_body(atlas, ink, fields)
    # The tail's UVs use path length around the curl.
    atlas.transfer(ob['Tail'], template)
    paint_tail(atlas, name, ink)
    collar = neck_profile(ob['Torso'])
    rig['portraitStance'] = STANCES[name].rig()
    seated_coat(ob['Torso'], name)
    sculpt_body(ob['Torso'], name, style)
    for part in BODY[1:]:
        sculpt_hind_paw(ob[part], style)
    rest_curl(ob['Tail'], style.tail)
    sculpt_tail(ob['Tail'], name, style)
    landmarks = Head(base, atlas, ink, style).build()
    base.YAWN['sculpt'](ob['Head'], ob['Mouth'])
    bind(base, rig, landmarks)
    sculpt_tufts(ink, ob, atlas)
    fit_coat(ob['Torso'], name)
    width, front, back = neck_profile(ob['Torso'])/collar
    rig['neckFit'] = [round(float(width), 4), round(float(max(front, back)), 4)]
    rig['coatTiles'] = atlas.tiles
    embed_atlas(base, atlas, path/(name+'-coat.png'))
    bpy.ops.object.select_all(action='DESELECT')
    for obj in ob:
        if obj.type in ('MESH', 'ARMATURE') or obj.parent == rig:
            obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.context.view_layer.update()
    triangles = sum(len(obj.data.loop_triangles) for obj in ob if obj.type == 'MESH')
    if triangles > 6000:
        raise ValueError(f'{name} has {triangles} triangles')
    blend = output/'assets/blender/breeds'/(name+'.blend')
    glb = output/'companion/web/pet-art/figures'/(name+'.glb')
    for file in (blend, glb):
        file.parent.mkdir(parents=True, exist_ok=True)
    # Frame the actual silhouette, including a long plume or high lynx tips.
    xyz = np.array([v.co[:] for obj in ob if obj.type == 'MESH' for v in obj.data.vertices])
    lo, hi = xyz.min(0), xyz.max(0)
    bpy.context.scene.cycles.samples = 24
    camera = bpy.context.scene.camera
    camera.location.x, camera.location.z = .5*(lo+hi)[[0, 2]]
    camera.data.ortho_scale = 1.10*max(hi[2]-lo[2], (hi[0]-lo[0])*4/3)
    if bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True,
                                   relative_remap=False) != {'FINISHED'}:
        raise RuntimeError(f'Unable to save {blend}')
    base.split_runtime_panels(ob['Torso'])
    result = bpy.ops.export_scene.gltf(
        filepath=str(glb), export_format='GLB', use_selection=True,
        export_animations=False, export_cameras=False, export_lights=False,
        export_yup=True, export_extras=True, export_morph=True,
        export_image_format='AUTO', export_vertex_color='NONE')
    if result != {'FINISHED'}:
        raise RuntimeError(f'Unable to export {glb}')
    finish_iris(glb, base.IRIS_MATERIAL.diffuse_color)
    print(f'{style.title} ({name})  {triangles} tris  {glb.stat().st_size:,} bytes GLB  '
          f'{blend.stat().st_size:,} bytes Blender', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('breeds', nargs='*')
    parser.add_argument('--output', type=Path, default=ROOT)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:])
    unknown = set(args.breeds)-PORTRAITS.keys()
    if unknown:
        parser.error(f'Unknown cats {sorted(unknown)}')
    tools = base_library()
    with TemporaryDirectory() as directory:
        for breed in (args.breeds or PORTRAITS):
            build(tools, breed, Path(directory), args.output.resolve())
