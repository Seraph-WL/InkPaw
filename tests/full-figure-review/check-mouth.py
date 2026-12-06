"""Check that the animated lip stays connected and in front of the white chin.

Run with bpy Python and the editable Blender file as the last argument.
"""
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=str(Path(sys.argv[-1]).resolve()))
mouth = bpy.data.objects["Mouth"]
head = bpy.data.objects["Head"]

# The lip and mouth lining share real edges through every shape key.
neighbors = [set() for _ in mouth.data.vertices]
for edge in mouth.data.edges:
    a, b = edge.vertices
    neighbors[a].add(b)
    neighbors[b].add(a)
seen = {0}
pending = [0]
while pending:
    unseen = neighbors[pending.pop()] - seen
    seen.update(unseen)
    pending.extend(unseen)
assert len(seen) == len(neighbors), "Mouth lining is detached from the lips"

# The neutral cream border blends into the cream muzzle. Test the actual
# ink and inner-mouth texels: if the chin crosses them, white specks appear.
atlas = next(n.image for n in mouth.active_material.node_tree.nodes if n.type == 'TEX_IMAGE')
pixels = np.empty(len(atlas.pixels), dtype=np.float32)
atlas.pixels.foreach_get(pixels)
width, height = atlas.size
pixels = pixels.reshape(height, width, 4)

for opening in (0, .25, .5, .75, 1):
    for obj in (mouth, head):
        obj.data.shape_keys.key_blocks["Open"].value = opening
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    jaw = head.evaluated_get(deps)
    surface = mouth.evaluated_get(deps).data
    surface.calc_loop_triangles()
    painted_samples = 0
    for tri in surface.loop_triangles:
        a, b, c = (surface.vertices[i].co for i in tri.vertices)
        center = (a + b + c) / 3
        uvs = [surface.uv_layers.active.data[i].uv for i in tri.loops]
        uv_center = sum(uvs, Vector((0, 0))) / 3
        samples = [(center, uv_center)] + [(center.lerp(v, .6), uv_center.lerp(uv, .6))
                                            for v, uv in zip((a, b, c), uvs)]
        for sample, uv in samples:
            if pixels[int(uv.y * height), int(uv.x * width), :3].mean() >= .5:
                continue
            painted_samples += 1
            origin = Vector((sample.x, -2, sample.z))
            hit, chin, _, _ = jaw.ray_cast(origin, (0, 1, 0))
            assert hit and sample.y < chin.y, f"White chin clips mouth at {opening=}, {sample=}"
    assert painted_samples, "Mouth atlas has no visible ink or lining"
print("Connected lips and visible ink and lining at all five jaw positions")
