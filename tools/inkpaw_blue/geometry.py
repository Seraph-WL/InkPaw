"""Small loft, sweep and skinning helpers for the whale girl's Blender master.

All modelling dimensions are in the portrait's pixel grid. Height increases
upwards from the soles, depth out of the page. Only the mesh boundary converts
into Blender's Z-up frame, so the design curves also describe the exported rig.
"""
import math
from collections import defaultdict

import bpy
from mathutils import Vector as V

from .paint import uv

UNIT = 300
TAU = 2 * math.pi
SIDES = ((-1, 'R'), (1, 'L'))


def point(p):
    x, y, z = p
    return x / UNIT, -z / UNIT, y / UNIT


def sat(x):
    return min(max(0, x), 1)


def smooth(a, b, x):
    t = sat((x - a) / (b - a))
    return t*t*(3 - 2*t)


def mix(a, b, t):
    return a + (b - a) * t


def weights(a, b, t):
    if t <= .01:
        return a
    if t >= .99:
        return b
    return {a: 1 - t, b: t}


def interpolate(rows, y):
    for a, b in zip(rows, rows[1:]):
        if y <= b[0]:
            k = sat((y-a[0])/(b[0]-a[0]))
            return tuple(mix(l, r, k) for l, r in zip(a[1:], b[1:]))
    return rows[-1][1:]


def rounded(rows, after):
    """Add Catmull-Rom midpoints only at the silhouette's sharper turns."""
    result = []
    for i, row in enumerate(rows):
        result.append(row)
        if i in after:
            previous = rows[max(0, i-1)]
            following = rows[min(len(rows)-1, i+2)]
            result.append(tuple((9*(a+b)-p-q)/16
                                for p, a, b, q in zip(previous, row, rows[i+1], following)))
    return result


class Mesh:
    """Accumulate neighbouring volumes with the same material / morphs."""
    def __init__(self, name, bind):
        self.name, self.bind = name, bind
        self.vertices, self.faces, self.uvs, self.groups = [], [], [], []
        self.keys = defaultdict(dict)

    def add_vertex(self, p, group, keys):
        i = len(self.vertices)
        self.vertices.append(V(p))
        self.groups.append(group if group is not None else self.bind)
        for name, value in keys.items():
            self.keys[name][i] = V(value)
        return i

    def loft(self, n, sides, tile, surface, *, skin=None, morph=None, paint=None):
        """Closed volume with longitudinal UV seam and triangle end fans.

        The surface takes a row index and angular coordinate in [-π,π].
        Correct winding here, before generating shape keys or splitting UVs.
        """
        first, face0 = len(self.vertices), len(self.faces)
        rings, rings_uv = [], []
        for j in range(n):
            ring, tex = [], []
            for k in range(sides):
                u, v = k/sides, j/(n-1)
                a = (u-.5)*TAU
                p = V(surface(j, a))
                w = skin(j, a, p) if skin else None
                keys = morph(j, a, p) if morph else {}
                ring.append(self.add_vertex(p, w, keys))
                tex.append(uv(tile, *(paint(j, a, p, u, v) if paint else (u, v))))
            tex.append(uv(tile, *(paint(j, math.pi, self.vertices[ring[0]], 1, v) if paint else (1, v))))
            rings.append(ring)
            rings_uv.append(tex)
        for j in range(n-1):
            for k in range(sides):
                l = (k+1) % sides
                r, s = rings[j], rings[j+1]
                self.faces.append([r[k], r[l], s[l], s[k]])
                r, s = rings_uv[j], rings_uv[j+1]
                self.uvs.append([r[k], r[k+1], s[k+1], s[k]])
        for j in (0, n-1):
            ring, tex = rings[j], rings_uv[j]
            center = sum((self.vertices[k] for k in ring), V()) / sides
            keys = {name: sum((data.get(k, self.vertices[k]) for k in ring), V()) / sides
                    for name, data in self.keys.items() if ring[0] in data}
            mid = self.add_vertex(center, self.groups[ring[0]], keys)
            cap = uv(tile, .499, .041 if not j else .959)
            for k in range(sides):
                l = (k + 1) % sides
                self.faces.append([mid, ring[l], ring[k]] if not j else [mid, ring[k], ring[l]])
                self.uvs.append([cap, tex[k+1], tex[k]] if not j else [cap, tex[k], tex[k+1]])
        volume = 0
        for f in self.faces[face0:]:
            a, b = self.vertices[f[0]], self.vertices[f[1]]
            for k in f[2:]:
                c = self.vertices[k]
                volume += (a - center).dot((b - center).cross(c - center))
                b = c
        if volume < 0:
            for f, tex in zip(self.faces[face0:], self.uvs[face0:]):
                f.reverse()
                tex.reverse()
        return first

    def section(self, rows, sides, tile, *, adjust=None, **kwargs):
        """Horizontal elliptical rings through (x,y,z,half-width,half-depth)."""
        def pos(i, a):
            x, y, z, w, d = rows[i]
            p = V((x+w*math.sin(a), y, z+d*math.cos(a)))
            return adjust(i, a, p) if adjust else p
        return self.loft(len(rows), sides, tile, pos, **kwargs)

    def sweep(self, rows, sides, tile, *, width=(1, 0, 0), facing=None, adjust=None, **kwargs):
        """Sweep an elliptic section. Transport its transverse axis along curves."""
        centers = [V(r[:3]) for r in rows]
        axes = []
        side = V(width)
        for i, center in enumerate(centers):
            tangent = (centers[min(i+1, len(rows)-1)] - centers[max(0, i-1)]).normalized()
            if facing is not None:
                side = tangent.cross(V(facing))
            side = (side - tangent*side.dot(tangent)).normalized()
            if side.length < .5:
                side = tangent.orthogonal().normalized()
            if axes and side.dot(axes[-1][0]) < 0:
                side = -side
            normal = side.cross(tangent)
            axes.append((side, normal))

        def pos(i, a):
            r = rows[i]
            w, d = r[3], r[-1]
            x, z = axes[i]
            p = centers[i] + w*math.sin(a)*x + d*math.cos(a)*z
            return adjust(i, a, p) if adjust else p
        return self.loft(len(rows), sides, tile, pos, **kwargs)

    def oval(self, center, radii, tile, *, sides=10, rows=7, **kwargs):
        x, y, z = center
        rx, ry, rz = radii
        angles = [1.48*(2*i/(rows-1)-1) for i in range(rows)]
        return self.section([(x, y+ry*math.sin(a), z, rx*math.cos(a), rz*math.cos(a))
                             for a in angles], sides, tile, **kwargs)

    def front_depth(self, x, y):
        """Seat a small decorative stroke on the existing curved surface."""
        depth = None
        for face in self.faces:
            a = self.vertices[face[0]]
            b = self.vertices[face[1]]
            for j in face[2:]:
                c = self.vertices[j]
                ab, ac = b-a, c-a
                cross = ab.x*ac.y - ab.y*ac.x
                if abs(cross) > .0001:
                    u = ((x-a.x)*ac.y-(y-a.y)*ac.x)/cross
                    v = (ab.x*(y-a.y)-ab.y*(x-a.x))/cross
                    if min(u, v, 1-u-v) >= -.0001:
                        z = a.z+u*ab.z+v*ac.z
                        depth = z if depth is None else max(z, depth)
                b = c
        if depth is None:
            raise ValueError(f'No surface on {self.name} at {(x, y)}')
        return depth

    def finish(self, collection, rig, mat):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata([point(v) for v in self.vertices], [], self.faces)
        data.update()
        ob = bpy.data.objects.new(self.name, data)
        collection.objects.link(ob)
        data.materials.append(mat)
        layer = data.uv_layers.new(name='Illustration')
        for poly, tex in zip(data.polygons, self.uvs):
            poly.use_smooth = True
            for i, coord in zip(poly.loop_indices, tex):
                layer.data[i].uv = coord
        groups = {}
        for i, weights in enumerate(self.groups):
            if isinstance(weights, str):
                weights = {weights: 1}
            for name, weight in weights.items():
                if not weight:
                    continue
                if name not in groups:
                    assert name in rig.data.bones, (name, self.name)
                    groups[name] = ob.vertex_groups.new(name=name)
                groups[name].add([i], weight, 'REPLACE')
        if self.keys:
            ob.shape_key_add(name='Basis', from_mix=False)
            for label, points in self.keys.items():
                key = ob.shape_key_add(name=label, from_mix=False)
                key.value = 0
                for i, position in points.items():
                    key.data[i].co = point(position)
        ob.parent = rig
        mod = ob.modifiers.new('Whale girl skin', 'ARMATURE')
        mod.object = rig
        return ob
