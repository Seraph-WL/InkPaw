"""Check the continuous sculpt and the skin shared by all five runtime panels."""
from pathlib import Path
import bpy
import bmesh
import numpy as np

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(root/'assets/blender/inkpaw-full.blend'))
body = bpy.data.objects['Torso']
bm = bmesh.new()
bm.from_mesh(body.data)
assert all(e.is_manifold and e.is_contiguous for e in bm.edges), 'Open or reversed shoulder surface'
pending = [next(iter(bm.verts))]
seen = set(pending)
while pending:
    vertex = pending.pop()
    for edge in vertex.link_edges:
        other = edge.other_vert(vertex)
        if other not in seen:
            seen.add(other)
            pending.append(other)
assert len(seen) == len(bm.verts), 'A limb is a separate island inside the body'
bm.free()
for side in ('L','R'):
    for prefix in ('Scapula','ForeUpper','ForeLower','ForePaw','HindUpper','HindLower'):
        group = body.vertex_groups[prefix+'.'+side].index
        assert any(g.group == group and g.weight > .25 for v in body.data.vertices for g in v.groups)
assert max(len(v.groups) for v in body.data.vertices) <= 4

# Import the shipped GLB with UV/normal splits preserved. All copies of a
# socket vertex must have the same weights (and thus deform identically).
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'companion/web/pet-art/inkpaw-full.glb'), merge_vertices=False)
def samples(name):
    obj = bpy.data.objects[name]
    out = {}
    corner_normals = obj.data.corner_normals
    for loop in obj.data.loops:
        v = obj.data.vertices[loop.vertex_index]
        position = tuple(round(float(x),6) for x in v.co)
        weights = {obj.vertex_groups[g.group].name:g.weight for g in v.groups if g.weight>1e-6}
        out.setdefault(position,[]).append((weights,np.array(corner_normals[loop.index].vector)))
    return out

ribs = samples('Torso')
for name, expected in (('Foreleg.R',12),('Foreleg.L',12),('Haunch.R',20),('Haunch.L',20)):
    limb = samples(name)
    rim = ribs.keys() & limb.keys()
    assert len(rim) == expected, (name, len(rim))
    errors = []
    for position in rim:
        weights,normal = ribs[position][0]
        for other,other_normal in ribs[position]+limb[position]:
            assert weights.keys() == other.keys()
            assert all(abs(other[k]-w)<1e-6 for k,w in weights.items())
            errors.append(np.linalg.norm(normal-other_normal))
    assert max(errors)<.001, (name, max(errors))
    print(f'{name}: {len(rim)} shared positions, identical weights, max normal error {max(errors):.6f}')
