"""Y-up modelling helpers for the illustrated spaniel.

x is screen right, y is height and z points towards the viewer. Convert to
Blender's Z-up only once when making a mesh. All paint coordinates start
from the top left of the corresponding tile.
"""
from math import cos, pi, sin, tau

import bpy
import numpy as np
from PIL import Image


def ease(lo, hi, x):
    t = np.clip((x-lo)/(hi-lo), 0, 1)
    return t*t*(3-2*t)


def mix(a, b, t):
    factor = np.asarray(t)[..., None]
    return a*(1-factor)+b*factor


def rgb(code):
    return np.array(list(bytes.fromhex(code)), float)


def tint(base, color, opacity):
    return mix(base, rgb(color), np.clip(opacity, 0, 1))


def spot(x, y, cx, cy, rx, ry, tilt=0):
    xx, yy = x-cx, y-cy
    return np.hypot((xx*cos(tilt)+yy*sin(tilt))/rx, (yy*cos(tilt)-xx*sin(tilt))/ry)


def curve(col, x, y, knots, color, opacity=1, edge=.75):
    """Stroke a variable-width cubic through a series of (x, y, radius) knots."""
    data = np.array(knots)
    x0, y0 = data[:, :2].min(axis=0)-data[:, 2].max()-edge-1
    x1, y1 = data[:, :2].max(axis=0)+data[:, 2].max()+edge+1
    mask = (x >= x0) & (x <= x1) & (y >= y0) & (y <= y1)
    xx, yy = x[mask], y[mask]
    m = np.gradient(data, axis=0)
    samples = []
    for i, (a, b) in enumerate(zip(data, data[1:])):
        for t in np.arange(0, 1, .125):
            samples.append(a+(b-a)*(3-2*t)*t*t+t*(1-t)*(m[i]*(1-t)-m[i+1]*t))
    samples.append(data[-1])
    field = np.full_like(xx, np.inf)
    for (u,v,r), (u1,v1,r1) in zip(samples, samples[1:]):
        dx, dy = u1-u, v1-v
        s = np.clip(((xx-u)*dx+(yy-v)*dy)/max(dx*dx+dy*dy, 1e-8), 0, 1)
        field = np.minimum(field, np.hypot(xx-u-s*dx, yy-v-s*dy)-r-s*(r1-r))
    col[mask] = tint(col[mask], color, opacity*(1-ease(-edge, edge, field)))
    return col


class Atlas:
    """Explicit shelves keep the eye, muzzle, ear and foot seams reproducible."""

    def __init__(self):
        self.image = Image.new("RGB", (2048, 1024), "#AC451D")
        self.tiles = {}
        self.shelf(4, [('Head', 1168, 592), ('Ear.R', 424, 592), ('Ear.L', 424, 592)])
        self.shelf(604, [('Torso', 344, 196), ('Foreleg.R', 157, 188), ('Foreleg.L', 157, 188),
                         ('Haunch.R', 158, 145), ('Haunch.L', 158, 145),
                         ('Eye.R', 216, 196), ('Eye.L', 216, 196), ('Nose', 308, 191),
                         ('Mouth', 232, 137)])
        self.shelf(808, [('Paw pads.R', 90, 90), ('Paw pads.L', 90, 90),
                         ('HindPaw.R', 131, 82), ('HindPaw.L', 131, 82),
                         ('Hind pads.R', 73, 73), ('Hind pads.L', 73, 73),
                         ('Axilla.R', 118, 64), ('Axilla.L', 118, 64), ('Chin', 90, 90),
                         ('Flank.R', 46, 33), ('Flank.L', 46, 33),
                         ('Iris.R', 42, 42), ('Iris.L', 42, 42),
                         ('Foot.R', 204, 97), ('Foot.L', 204, 97),
                         ('Tongue', 120, 100), ('Tail', 163, 171)])
        self.next_cap = 4

    def shelf(self, y, tiles):
        x = 4
        for name, width, height in tiles:
            self.tiles[name] = (x, y, width, height)
            x += width+8
        assert x <= 2052, ('Shelf overflow', y, x)

    def paint(self, name, painter):
        if name not in self.tiles:
            self.tiles[name] = (self.next_cap, 918, 19, 19)
            self.next_cap += 27
            assert self.next_cap <= 2052
        x, y, width, height = self.tiles[name]
        u, v = np.meshgrid(np.linspace(0, 1, width), np.linspace(0, 1, height))
        pixels = np.asarray(painter(u, v) if callable(painter) else rgb(painter))
        image = np.broadcast_to(pixels, (*u.shape, 3))
        image = np.clip(np.rint(image), 0, 255).astype('uint8')
        self.image.paste(Image.fromarray(np.pad(image, ((3, 3), (3, 3), (0, 0)), mode="edge")), (x-3, y-3))

    def cap(self, name, tile, end):
        x, y, w, h = self.tiles[tile]
        row = np.asarray(self.image)[y+(h-1 if end else 0), x:x+w]
        self.paint(name, lambda u, v: row[np.rint((np.arctan2(v-.5,u-.5)/tau % 1)*(w-1)).astype(int)])

    def uv(self, tile, u, v):
        x, y, w, h = self.tiles[tile]
        return ((x+.5+(w-1)*u)/self.image.width, 1-(y+.5+(h-1)*v)/self.image.height)


def blender(points):
    return np.asarray(points)[..., [0, 2, 1]]*[1,-1,1]


def shape(ob, name, positions, signed=False):
    if not ob.data.shape_keys:
        ob.shape_key_add(name='Basis')
    key = ob.shape_key_add(name=name, from_mix=False)
    if signed:
        key.slider_min = -1
    key.value = 0
    key.data.foreach_set('co', blender(positions).astype('f').ravel())
    return key


class Surface:
    """An editable skin with explicitly unwrapped seams and per-point weights."""

    def __init__(self, name, atlas, joint='Head'):
        self.name, self.atlas = name, atlas
        self.joint = joint
        self.points, self.weights = [], []
        self.faces, self.tex, self.panels = [], [], []

    def point(self, xyz, weights=None):
        index = len(self.points)
        self.points.append(tuple(xyz))
        self.weights.append(weights if weights is not None else {self.joint: 1.0})
        return index

    def face(self, ids, tex, tile=None, reverse=False, panel=None):
        coords = [self.atlas.uv(tile or self.name, *uv) for uv in tex]
        self.faces.append(ids[::-1] if reverse else ids)
        self.tex.extend(coords[::-1] if reverse else coords)
        if panel is not None:
            self.panels.append(panel)

    def band(self, a, b, top, bottom, tile=None, reverse=False, panel=None):
        n = len(a)
        assert len(b) == n
        for k in range(n):
            j = (k+1) % n
            self.face((a[k],b[k],b[j],a[j]),
                      ((k/n,top), (k/n,bottom), ((k+1)/n,bottom), ((k+1)/n,top)),
                      tile, reverse, panel)

    def cap(self, ring, end, center=None, *, tile=None, reverse=False, panel=None):
        n = len(ring)
        if center is None:
            center = np.mean([self.points[i] for i in ring], axis=0)
        joint = {}
        for i in ring:
            for key, w in self.weights[i].items():
                joint[key] = joint.get(key, 0)+w/n
        mid = self.point(center, joint)
        if tile is None:
            tile = self.name + ('.end' if end else '.start')
            self.atlas.cap(tile, self.name, end)
        for i in range(n):
            uv = [(.5+.48*cos(tau*k/n), .5+.48*sin(tau*k/n)) for k in [i,i+1]]
            self.face((mid,ring[i],ring[(i+1)%n]), [(.5,.5), *uv], tile, reverse != end, panel)
        return mid

    def mesh(self, material):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(blender(self.points).tolist(), [], self.faces)
        data.update()
        ob = bpy.data.objects.new(self.name, data)
        bpy.context.collection.objects.link(ob)
        data.materials.append(material)
        layer = data.uv_layers.new(name='Paint')
        layer.data.foreach_set('uv', np.asarray(self.tex, dtype='f').ravel())
        data.polygons.foreach_set('use_smooth', np.ones(len(data.polygons), dtype=bool))
        if self.panels:
            assert len(self.panels) == len(self.faces)
            attr = data.attributes.new('coat_panel', 'INT', 'FACE')
            attr.data.foreach_set('value', np.asarray(self.panels, dtype='i'))
        groups = {}
        for i, entry in enumerate(self.weights):
            weights = [(key,v) for key,v in entry.items() if v > .00001]
            weights.sort(key=lambda item: -item[1])
            total = sum(w for _,w in weights[:4])
            assert total > 0
            for key, value in weights[:4]:
                if key not in groups:
                    groups[key] = ob.vertex_groups.new(name=key)
                groups[key].add([i], float(value/total), 'REPLACE')
        return ob
