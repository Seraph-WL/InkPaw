"""Feline wide gape. This is a corrective on top of the normal Open jaw."""

import math

from mathutils.bvhtree import BVHTree
import numpy as np


def smooth(low, high, value):
    t = np.clip((value-low)/(high-low), 0., 1.)
    return t*t*(3-2*t)


def lining(u, v):
    def tint(a, b, w):
        t = np.asarray(w)[..., None]
        return np.asarray(a)*(1-t)+np.asarray(b)*t

    x = abs(u-.5)
    shade = smooth(.17, .48, x)+.44*(1-smooth(.09, .41, v))
    roof = tint([91, 38, 51], [154, 56, 79], np.minimum(shade, 1))
    tip = np.hypot(x/.313, (v-.926)/.48)
    groove = (1-smooth(.006, .031, x))*(1-smooth(.65, .96, v))
    pink = tint([254, 162, 168], [215, 93, 119], .73*groove+.21*smooth(.64, .95, tip))
    rose = tint(roof, pink, 1-smooth(.95, 1.04, tip))
    # Two small warm tips under the upper lip, inside the oral island.
    fang = abs(x-.254+.043*v)+v*.209
    return tint(rose, [255, 240, 213], 1-smooth(.053, .073, fang))


def fold_gape(base, jaw, cx, top):
    """Turn the coat inward between the muzzle and the tip of the mandible."""
    # Both head lofts have 28 meridians. Pick the row by its actual
    # position on the open jaw so short faces and deep muzzles can share it.
    stride = 28
    rings = np.arange(stride//2, len(base)-stride, stride)
    rings = rings[(base[rings, 1] < -.608) & (base[rings, 2] > top-.068) & (base[rings, 2] < top+.001)]
    if not len(rings):
        raise ValueError('Missing jaw ring behind the lower lip')
    gap = top-jaw[:, 2].min()-.055
    center = rings[np.argmin(abs(jaw[rings, 2]-top+.50*gap))]
    # Tall chin hair should stay under the lip. Stop the lining at
    # the next curve of the mandible, before it rolls underneath.
    gap = min(gap, top-jaw[center+stride, 2]-.004)
    depth = base[center-stride, 1]
    for row, shift in [(center-stride, 0.), (center, .155+.235*gap), (center+stride, .030+.452*gap)]:
        ids = np.arange(row-6, row+7)
        offset = abs(base[ids, 0]-cx)
        influence = (1-smooth(.138, .258, offset))*smooth(.47, .635, -base[ids, 1])
        y = depth+shift+.62*offset**2
        influence *= 1-smooth(3.8, 6., abs(ids-row))
        if row == center-stride:
            # Unroll the upper lip just below the nose. The nose itself
            # stays with the fixed face, even on a deep muzzle.
            jaw[ids, 2] += influence*np.maximum(0, top-.009-jaw[ids, 2])
            jaw[ids, 1] += influence*.70*(base[ids, 1]-jaw[ids, 1])
        elif row == center:
            jaw[ids, 1] += influence*(y-jaw[ids, 1])
            jaw[ids, 2] += influence*(top-gap*.495-jaw[ids, 2])
        else:
            jaw[ids, 1] += influence*np.clip(y-jaw[ids, 1], -.043, .037)
            jaw[ids, 2] += influence*np.clip(top-1.02*gap-jaw[ids, 2], 0, .018)

    # A wide gape shortens the projected muzzle. Ease the chin back
    # towards the joint, carrying the adjacent rings with it.
    depth_gap = jaw[center+stride, 1]-depth
    setback = np.clip(.43*gap+.024-depth_gap, .006, .055)
    pull = smooth(.45, 1.08, (top-jaw[:, 2])/gap)*smooth(.44, .72, -jaw[:, 1])
    jaw[:, 1] += pull*setback
    return gap


def sculpt(head, mouth):
    """Hinge the chin; keep the nose bridge, muzzle hinge and skull rigid."""
    def points(obj, key):
        return np.asarray([p.co[:] for p in obj.data.shape_keys.key_blocks[key].data])

    def corrective(obj, goal):
        key = obj.shape_key_add(name='Yawn', from_mix=False)
        key.value = 0
        target = points(obj, 'Basis')+goal-points(obj, 'Open')
        key.data.foreach_set('co', target.astype('f').ravel())

    base = points(head, 'Basis')
    jaw = points(head, 'Open')
    closed = points(mouth, 'Basis')
    lips = points(mouth, 'Open')
    # Both mouths have two ink strips around two rows of oral lining.
    if len(lips) not in (85, 124):
        raise ValueError('Unrecognised feline lip topology')
    master = len(lips) == 85
    count = 17 if master else 13
    step = 5
    lines = closed[-count*step:].reshape(count, step, 3)
    rim = lips[-count*step:].reshape(count, step, 3)
    cx, _, top = lines[count//2, 1]
    weight = np.linalg.norm(jaw-base, axis=1)
    lateral = 1-smooth(.007, .307, abs(base[:, 0]-cx))
    hinge = smooth(.286, .625, -base[:, 1])
    angle = .264*smooth(.008, .078, weight)*lateral*hinge
    hy, hz = -.245, top+.027
    dy, dz = jaw[:, 1]-hy, jaw[:, 2]-hz
    jaw[:, 1] = hy+dy*np.cos(angle)-dz*np.sin(angle)
    jaw[:, 2] = hz+dy*np.sin(angle)+dz*np.cos(angle)
    gap = fold_gape(base, jaw, cx, top)
    corrective(head, jaw)
    head.data.calc_loop_triangles()
    triangles = [t.vertices[:] for t in head.data.loop_triangles]
    hull = BVHTree.FromPolygons(jaw, triangles, all_triangles=True)
    half = .089+.193*(lines[-1, 0, 0]-lines[0, 0, 0])
    for i, u in enumerate(np.linspace(-1., 1., count)):
        # The corners pull back alongside the whisker pads. The lower
        # lip forms one continuous arc across the centre of the chin.
        f = math.sin(math.pi*.425*u)/math.sin(math.pi*.425)
        arc = math.sqrt(max(0, 1-f*f))
        x = cx+half*f
        edge = top-.108
        upper = edge+.090*arc**.67+.012*max(0, 1-7*abs(u))
        lower = edge-.001-(gap-.108)*arc**1.25
        z = [upper+.009, upper, (upper+lower)/2, lower, lower-(.014 if master else .009)]
        for k, height in enumerate(z):
            point = hull.ray_cast((x, -2, height), (0, 1, 0))[0]
            if not point:
                raise ValueError(f'Lip beyond chin {i} / {k}')
            depth = point.y-.008-.006*arc-(.011*arc if k == 2 else 0)
            rim[i, k] = x, depth, height
    # Find the shallowest safe lip for the full gape. Interpolate a
    # second correction through the changing convexity during the swing.
    shape = mouth.data
    shape.calc_loop_triangles()
    start = len(lips)-count*step
    tris = np.array([t.vertices[:] for t in shape.loop_triangles if min(t.vertices) >= start])
    tris = tris[np.isin((tris.min(1)-start) % step, [1, 2])]
    # A column may pass close to the cheek at its corner only. Distribute
    # each clearance to the vertices of the contacted triangle, otherwise
    # the far end of the tongue floats over the chin in profile.
    basis = np.array([[i, j, 15-i-j] for i in range(16) for j in range(16-i)])/15
    influence = basis/np.sum(basis*basis, axis=1, keepdims=True)

    open_head = points(head, 'Open')-base
    open_lips = points(mouth, 'Open')-closed

    def support(phase, extra=0.):
        skull = base+(jaw-base)*phase+extra*open_head
        tree = BVHTree.FromPolygons(skull, triangles, all_triangles=True)
        verts = closed+(lips-closed)*phase+extra*open_lips
        sample = np.einsum('abc,db->adc', verts[tris], basis)
        guard = np.zeros(count*step)
        for ids, tri in zip(tris, sample):
            for (x, y, z), shares in zip(tri, influence):
                hit = tree.ray_cast((x, -2., z), (0, 1, 0))[0]
                if hit is None:
                    raise ValueError(f'No chin under lip at opening {phase:.3f}')
                margin = .0045+y-hit.y
                if margin > 0:
                    guard[ids-start] = np.maximum(guard[ids-start], margin*shares)
        offsets = guard.reshape(count, step)
        offsets[:, 0] = offsets[:, 1]
        offsets[:, -1] = offsets[:, -2]
        return offsets

    rim[:, :, 1] -= support(1.)
    corrective(mouth, lips)
    arc = .0035*np.sin(np.linspace(0, math.pi, count))[:, None]
    for phase in np.arange(1, 12)/12:
        # On interruption a lick or a hiss may hold the lower jaw open
        # as the wide corrective fades. Fit both limits of that blend.
        clear = np.maximum(support(phase), support(phase, 1-phase))
        arc = np.maximum(arc, clear/(4*phase*(1-phase)))
    middle = mouth.shape_key_add(name='LipArc', from_mix=False)
    middle.value = 0.
    lift = closed.copy()
    lift[start:, 1] -= arc.ravel()
    middle.data.foreach_set('co', lift.astype('f').ravel())
