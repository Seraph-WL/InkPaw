"""Flex both elbows in the editable figure and measure the skinned hinge section."""
from pathlib import Path
import math

import bpy
import numpy as np
from mathutils import Matrix, Quaternion

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(root/'assets/blender/inkpaw-full.blend'))
body = bpy.data.objects['Torso']
rig = body.find_armature()
rig.animation_data_clear()
for bone in rig.pose.bones:
    bone.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()


def section_area(vertices):
    centered = vertices - vertices.mean(axis=0)
    return .5*np.linalg.norm(np.cross(centered,np.roll(centered,-1,axis=0)).sum(axis=0))


for side in ('L','R'):
    lower = rig.pose.bones['ForeLower.'+side]
    group = body.vertex_groups['ElbowFold.'+side]
    ring = [v for v in body.data.vertices
            if any(g.group == group.index and g.weight > .94 for g in v.groups)]
    assert len(ring) == 12, (side,len(ring))
    pivot = lower.bone.head_local
    ring.sort(key=lambda v: math.atan2(v.co.y-pivot.y,v.co.x-pivot.x))
    rest = np.array([v.co[:] for v in ring])
    assert np.linalg.norm(rest.mean(axis=0)-pivot[:]) < .015, 'Hinge outside ring center'
    for degrees in (40,80,110):
        lower.rotation_quaternion = Quaternion((1,0,0), math.radians(degrees))
        bpy.context.view_layer.update()
        mesh = body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        posed = np.array([mesh.vertices[v.index].co[:] for v in ring])
        area_ratio = section_area(posed)/section_area(rest)
        assert .95 < area_ratio < 1.05, (side,degrees,area_ratio)
        print(f'{side} at {degrees}° flexion: {area_ratio:.3f} of bind section area')
    lower.rotation_quaternion = Quaternion()
