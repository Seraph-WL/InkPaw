"""Check bind geometry and evaluate each editable gesture on the actual skin."""
from pathlib import Path
import bpy
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(root / 'assets/blender/inkpaw-full.blend'))
scene = bpy.context.scene
body = scene.objects['Torso']
rig = body.find_armature()


def intersections(mesh):
    mesh.calc_loop_triangles()
    faces = [tri.vertices[:] for tri in mesh.loop_triangles]
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], faces, all_triangles=True)
    return [(i, j) for i, j in tree.overlap(tree)
            if i < j and set(faces[i]).isdisjoint(faces[j])]


for obj in scene.objects:
    if obj.type != 'MESH' or obj.hide_render:
        continue
    for v in obj.data.vertices:
        weights = [g.weight for g in v.groups if g.weight > 0]
        assert 1 <= len(weights) <= 4 and abs(sum(weights)-1) < 1e-4, (obj.name, v.index, weights)
    hits = intersections(obj.data)
    assert not hits, (obj.name, 'bind pose intersections', hits[:5])

animation = rig.animation_data_create()
actions = [a for a in bpy.data.actions if a.name.startswith('InkPaw - ')]
assert len(actions) == 4
for action in actions:
    animation.action = action
    for frame in range(int(action.frame_start), int(action.frame_end)+1):
        scene.frame_set(frame)
        graph = bpy.context.evaluated_depsgraph_get()
        evaluated = body.evaluated_get(graph).data
        hits = intersections(evaluated)
        assert not hits, (action.name, frame, hits[:5])
    drift = max((a.co-b.co).length for a, b in zip(evaluated.vertices, body.data.vertices))
    assert drift < 1e-5, (action.name, 'did not return to bind', drift)
    print(action.name, 'checked through frame', frame)
