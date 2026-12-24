"""One packed sRGB atlas. All welded body panels sample the same 3D paint."""

from functools import lru_cache
import math

import numpy as np
from PIL import Image

SIZE = 1024
BLEED = 3
TAU = math.tau


def smooth(lo, hi, x):
    t = np.clip((x-lo)/(hi-lo), 0., 1.)
    return t*t*(3.-2.*t)


def mix(a, b, weight):
    t = np.asarray(weight)[..., None]
    return a*(1.-t)+b*t


def wash(rgb, strength):
    return rgb+np.asarray(strength)[..., None]*np.array([1., .958, .908])


def pigment(code):
    return np.asarray(list(bytes.fromhex(code.lstrip('#'))), dtype=float)


def rects(names):
    # Keep eight-pixel alleys, including between the iris and lid islands.
    tiles = {
        'Head': [4, 4, 828, 242], 'Chin': [840, 4, 176, 62],
        'Torso': [4, 254, 464, 258], 'Tail': [836, 674, 178, 222],
        'Mouth': [420, 780, 127, 52], 'Oral cavity': [556, 780, 78, 36],
    }
    for i, side in enumerate('RL'):
        tiles.update({name+'.'+side: [x+i*stride, y, w, h]
                      for name, x, y, w, h, stride in [
                          ('Haunch', 476, 254, 240, 214, 248),
                          ('Axilla', 4, 520, 224, 68, 232),
                          ('Foreleg', 4, 596, 190, 176, 198),
                          ('HindPaw', 400, 694, 160, 77, 168),
                          ('Ear', 472, 520, 236, 146, 244),
                          ('Eye', 4, 780, 144, 100, 152),
                          ('Iris', 308, 780, 48, 33, 56),
                          ('Paw pads', 642, 780, 84, 84, 92),
                          ('Flank', 4, 888, 195, 60, 203),
                          ('Whiskers', 412, 888, 198, 36, 206)]})
    for i, name in enumerate(sorted(set(names) - tiles.keys())):
        assert name.endswith(('.start', '.end')), name
        tiles[name] = [4+i*32, 960, 24, 24]
    slots = np.zeros((SIZE, SIZE), bool)
    for name, (x, y, w, h) in tiles.items():
        slot = slots[y-BLEED:y+h+BLEED, x-BLEED:x+w+BLEED]
        assert slot.shape == (h+6, w+6) and not slot.any(), name
        slot[:] = True
    return tiles


@lru_cache(maxsize=32)
def grid(w, h):
    return np.meshgrid(np.linspace(0., 1., w), np.linspace(0., 1., h))


def put(colors, x, y, w, h, rgb):
    data = np.broadcast_to(np.clip(np.rint(rgb), 0, 255).astype('uint8'), (h, w, 3))
    colors[y-BLEED:y+h+BLEED, x-BLEED:x+w+BLEED] = np.pad(
        data, ((BLEED, BLEED), (BLEED, BLEED), (0, 0)), mode='edge')


class Atlas:
    def __init__(self, template, palette):
        self.tiles = rects(template)
        self.pixels = np.zeros((SIZE, SIZE, 3), dtype='uint8')
        self.palette = {name: pigment(value) for name, value in palette.items()}
        self.pixels[:] = self.palette['fur']

    def add(self, name, color):
        x, y, w, h = self.tiles[name]
        rgb = color(*grid(w, h)) if callable(color) else color
        put(self.pixels, x, y, w, h, rgb)

    def uv(self, name, u, v):
        x, y, w, h = self.tiles[name]
        return (x+.5+(w-1)*u)/SIZE, 1-(y+.5+(h-1)*v)/SIZE

    def save(self, path):
        Image.fromarray(self.pixels).save(path, optimize=True)

    def transfer(self, obj, template):
        """Retain every UV seam, repacking for the dense directional markings.

        Work in the undistorted rest pose. Sample once in template space before
        varying the silhouette or baking correctives to keep both seam banks in
        register as an elbow or a shoulder bends.
        """
        mesh = obj.data
        coords = np.array([v.co[:] for v in mesh.vertices])
        normals = np.array([v.normal[:] for v in mesh.vertices])
        uv_layer = mesh.uv_layers.active.data
        uv = np.array([loop.uv[:] for loop in uv_layer])*[SIZE, -SIZE]+[-.5, SIZE-.5]
        row = np.full(len(uv), -1, dtype=int)
        local = np.empty_like(uv)
        names = list(template)
        for j, name in enumerate(names):
            x, y, w, h = template[name]
            chosen = (np.min(uv-[x, y], axis=1) >= -.001) & (np.min([x+w, y+h]-uv, axis=1) > 0)
            row[chosen] = j
            local[chosen] = np.clip((uv[chosen]-[x, y])/[w-1.125, h-1.125], 0, 1)
        assert np.all(row >= 0)
        for i, loop in enumerate(uv_layer):
            loop.uv = self.uv(names[row[i]], *local[i])
        triangles = {}
        mesh.calc_loop_triangles()
        for triangle in mesh.loop_triangles:
            loops, verts = list(triangle.loops), list(triangle.vertices)
            assert len(set(row[loops])) == 1
            name = names[row[loops[0]]]
            triangles.setdefault(name, []).append((local[loops], coords[verts], normals[verts]))
        fields = {}
        for name, tris in triangles.items():
            w, h = self.tiles[name][2:]
            fields[name] = rasterize(w, h, tris)
        return fields


def rasterize(w, h, triangles):
    """Barycentric field for each texel with a small skirt over all cut edges."""
    positions = np.zeros((h, w, 6), float)
    score = np.full((h, w), -np.inf)
    x, y = grid(w, h)
    for tri, xyz, normals in triangles:
        pixels = tri*[w-1, h-1]
        left, top = np.maximum(np.floor(pixels.min(0)).astype(int)-4, 0)
        right, bottom = np.minimum(np.ceil(pixels.max(0)).astype(int)+5, (w, h))
        sub = np.s_[top:bottom, left:right]
        a, b, c = tri
        ba, ca = b-a, c-a
        det = ba[0]*ca[1]-ca[0]*ba[1]
        if abs(det) < 1.e-10:
            continue
        dx, dy = x[sub]-a[0], y[sub]-a[1]
        u, v = (dx*ca[1]-dy*ca[0])/det, (dy*ba[0]-dx*ba[1])/det
        weights = np.stack([1-u-v, u, v], axis=-1)
        rating = weights.min(2)
        take = rating > score[sub]
        # Clamp projections just beyond a UV boundary to the nearest edge.
        bary = np.maximum(0., weights[take])
        bary /= bary.sum(axis=1, keepdims=True)
        positions[sub][take] = bary @ np.column_stack((xyz, normals))
        score[sub][take] = rating[take]
    mask = np.isfinite(score)
    points = positions[mask]
    x, y, z, nx, ny, nz = points.T
    x, h, d = 400*x, 976-400*z, -400*y
    return mask, (x, h, d, nx, nz, -ny)
