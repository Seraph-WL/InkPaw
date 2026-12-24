"""Build Blue's illustrated, independently rigged GLB and editable Blender master.

Run with Blender 5.2's Python or a Python environment with bpy, numpy and Pillow.
Set INKPAW_BLUE_OUT to redirect both files to a review directory.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from inkpaw_blue import actions, costume, packing, paint, portrait, skeleton
from inkpaw_blue.geometry import SIDES, smooth


def gallery(scene):
    camera = bpy.data.objects.new('Blue • front', bpy.data.cameras.new('Portrait'))
    scene.collection.objects.link(camera)
    camera.location = (.15, -10, 2.12)
    camera.rotation_euler = (Vector((.15, 0, 1.26))-camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 3.
    scene.camera = camera
    scene.render.resolution_x = scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    scene.render.fps = 30
    scene.render.film_transparent = True
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 4
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.region_3d.view_perspective = 'CAMERA'
            space.shading.light = 'FLAT'
            space.shading.color_type = 'TEXTURE'
            space.overlay.show_overlays = False


def shapes():
    yield from portrait.face()
    yield from portrait.hair()
    yield from costume.bodice()
    yield from costume.skirt()
    for s, side in SIDES:
        yield from costume.feet(s, side)
        yield from costume.arms(s, side)
    yield from costume.tail()


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    gallery(scene)
    collection = bpy.data.collections.new('Blue • Whale girl')
    scene.collection.children.link(collection)
    with TemporaryDirectory() as scratch:
        ink = paint.material(Path(scratch))
    rig = skeleton.make_rig(collection)
    figures = []
    details = {'Wheat pocket', 'Sailor braid'}
    adjustable = {'Skirt', 'Apron', 'Bib', 'Bodice', 'Embroidered bowl', 'Necktie'} | details
    for shape in (*shapes(), *costume.outfits()):
        if shape.name in adjustable:
            # Share the same radial field across the apron seams and trim.
            for i, p in enumerate(shape.vertices):
                t = .115*smooth(385, 317, p.y)*smooth(0, 105, p.y)
                shape.keys['Girth'][i] = (p.x*(1+t), p.y, p.z*(1+t*.34))
        figures.append(shape.finish(collection, rig, ink))
    pins = list(skeleton.markers(collection, rig))
    actions.install(rig)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [rig, *figures, *pins]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    out = os.environ.get('INKPAW_BLUE_OUT')
    master = Path(out) if out else ROOT / 'assets/blender'
    web = Path(out) if out else ROOT / 'companion/web/pet-art/figures'
    for directory in (master, web):
        directory.mkdir(parents=True, exist_ok=True)
    accessories = [ob for ob in figures if ob.name in details]
    for ob in accessories:
        ob.hide_set(True)
        ob.hide_render = True
    saved = bpy.ops.wm.save_as_mainfile(
        filepath=str(master / 'deepseekChan.blend'), compress=True)
    if 'FINISHED' not in saved:
        raise RuntimeError('Could not save the editable model')
    for ob in accessories:
        ob.hide_set(False)
        ob.hide_render = False
        ob.select_set(True)
    exported = bpy.ops.export_scene.gltf(
        filepath=str(web / 'deepseekChan.glb'), use_selection=True,
        export_format='GLB', export_animations=False, export_cameras=False,
        export_lights=False, export_yup=True, export_extras=True, export_morph=True,
        export_morph_normal=False, export_normals=True,
        export_image_format='AUTO', export_vertex_color='NONE')
    if 'FINISHED' not in exported:
        raise RuntimeError('Could not export the companion')
    packing.compact(web / 'deepseekChan.glb')
    print('Blue', sum(len(ob.data.vertices) for ob in figures), 'vertices',
          sum(len(ob.data.loop_triangles) for ob in figures), 'triangles',
          len(figures), 'meshes', len(rig.data.bones), 'bones')


if __name__ == '__main__':
    build()
