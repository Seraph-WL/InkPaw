"""Render the saved scene from its authored camera, then orbit it around the rig.
Usage: python blender_views.py path/to/figure.blend output-dir  (requires bpy)
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector, Matrix


def main(model, output):
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(model.resolve()))
    scene = bpy.context.scene
    camera = scene.camera
    if not camera or camera.data.type != 'ORTHO':
        raise ValueError('The authored scene needs an active orthographic camera')
    meshes = [obj for obj in scene.objects if obj.type == 'MESH' and not obj.hide_render]
    rigged = [obj for obj in meshes if obj.find_armature() is not None]
    if not rigged:
        raise ValueError('No renderable mesh is attached to an armature')
    if len(rigged) != len(meshes):
        raise ValueError('Unexpected unrigged render geometry in figure-only reference scene')
    tree = getattr(scene, 'compositing_node_group', None) or getattr(scene, 'node_tree', None)
    if tree and any(n.bl_idname in {'CompositorNodeImage','CompositorNodeMovieClip'} for n in tree.nodes):
        raise ValueError('Standalone compositor images cannot be used for the model comparison')
    scene.render.use_sequencer = False
    # Preserve the original lens, shift, material, armature pose and color transform.
    # CPU rendering works with headless macOS bpy, which lacks a Metal window.
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.resolution_x = 768
    scene.render.resolution_y = 1024
    scene.render.resolution_percentage = 100
    rest_matrix = camera.matrix_world.copy()
    # Rotating along the character's vertical axis also exposes depth in asymmetric geometry.
    bounds = [obj.matrix_world @ Vector(p) for obj in rigged for p in obj.bound_box]
    center = Vector([(min(p[i] for p in bounds)+max(p[i] for p in bounds))/2 for i in range(3)])
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = [obj.evaluated_get(depsgraph) for obj in rigged]
    vertices = [obj.matrix_world @ vertex.co for obj in evaluated for vertex in obj.data.vertices]
    # Preserve the character's baseline and original frontal framing across angles.
    for angle in (0, 45, 90, 135, 180, 270):
        turn = Matrix.Translation(center) @ Matrix.Rotation(math.radians(angle), 4, 'Z') @ Matrix.Translation(-center)
        camera.matrix_world = turn @ rest_matrix
        bpy.context.view_layer.update()
        if angle:
            # The curled tail projects beyond the portrait canvas in three-quarter
            # view. Keep the same vertical field and pixel scale as the front.
            scene.render.resolution_x = 960
            # Preserve lens scale. Asymmetry of the tail can move its tip out
            # of the portrait frame when the camera orbits the rig center.
            right = camera.matrix_world.to_quaternion() @ Vector((1,0,0))
            extent = [right.dot(v-camera.location) for v in vertices]
            midpoint = (min(extent)+max(extent))/2
            camera.location += right*midpoint
        scene.render.filepath = str((output / f'view-{angle:03d}.png').resolve())
        bpy.ops.render.render(write_still=True)
        print('Rendered', angle, 'degrees from', camera.name, flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[-2]), Path(sys.argv[-1]))
