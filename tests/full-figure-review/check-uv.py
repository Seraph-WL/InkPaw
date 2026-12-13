"""Check the whole paint atlas, including pairs on different mesh objects.
Use the actual triangulation, so thin faces between raster samples count too.
"""
from collections import defaultdict
from pathlib import Path
import math
import bpy

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(root/'assets/blender/inkpaw-full.blend'))


def intersects(a, b):
    # Each edge normal is a separating axis candidate. Shared vertices and
    # touching edges have no area in common and are allowed.
    for polygon, other in ((a,b),(b,a)):
        for i, (x,y) in enumerate(polygon):
            dx, dy = polygon[i-1][0]-x, polygon[i-1][1]-y
            def side(point):
                return dx*(point[1]-y)-dy*(point[0]-x)
            sign = 1 if side(polygon[(i+1)%3]) > 0 else -1
            if all(sign*side(point) <= 1e-14 for point in other):
                return False
    return True


cells = defaultdict(set)
triangles = {}
for obj in bpy.context.scene.objects:
    if obj.type != 'MESH' or obj.hide_render:
        continue
    mesh = obj.data
    layer = mesh.uv_layers.active.data
    mesh.calc_loop_triangles()
    for tri in mesh.loop_triangles:
        key = obj.name, tri.index
        points = [tuple(layer[i].uv) for i in tri.loops]
        a, b, c = points
        area2 = (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        assert abs(area2) > 1e-14, ('collapsed UV triangle', key)
        spans = []
        for coords in zip(*points):
            assert min(coords) >= 0 and max(coords) <= 1, ('outside atlas', key)
            spans.append(range(math.floor(min(coords)*64), math.floor(max(coords)*64)+1))
        neighbours = set()
        for x in spans[0]:
            for y in spans[1]:
                neighbours.update(cells[x,y])
                cells[x,y].add(key)
        for candidate in neighbours:
            assert not intersects(points,triangles[candidate]), ('UV overlap',key,candidate)
        triangles[key] = points
assert triangles
print(f'{len(triangles)} UV triangles, no overlap, collapsed faces or out-of-bounds coordinates')
