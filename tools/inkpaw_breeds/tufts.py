"""Comb the long and curled coats into a continuous silhouette.

A lock curves off the surface and folds back on its next row. The root
and return share vertices, UVs, weights and shape keys with the undercoat.
All offsets follow the portrait axes (400 design units per Blender unit).
"""

import bmesh
import numpy as np
from mathutils import Vector

from .atlas import SIZE, mix, rasterize, smooth
from .cheeks import brush as stroke
from .coat import finish_shoulders


def translate(bm, v, offset):
    v.co += offset
    for name, layer in bm.verts.layers.shape.items():
        if name in ('Loaf', 'SideRest', 'BoardRest'):
            # Keep the outside volume. The hair turns back toward the
            # thigh or breast as it meets the folded forearms.
            v[layer] += Vector((offset.x*.61, offset.y*.33, offset.z*.25))
        else:
            v[layer] += offset*(.76 if name == 'Crouch' else 1.)


def brush(bm, v, shift, power=1.):
    out, fall, forward = shift
    hand = -1. if v.co.x < 0 else 1.
    translate(bm, v, Vector((hand*out, -forward, -fall))*(power/400.))


def pole_fan(bm, pole, chin=False):
    # Each tiny end ring near a pole uses 56 triangles. Spend them on
    # the silhouette, preserving a separate UV at every longitude. The
    # two full manes can also close the 10-unit ring inside the throat.
    verts, uv = bm.verts, bm.loops.layers.uv.active
    sides = 28
    base = 24*sides if chin else 0
    step = -sides if chin else sides
    for k in range(sides):
        i, j = base+k, base+(k+1)%sides
        if chin:
            i, j = j, i
        a, b = verts[i+step], verts[j+step]
        ref = bm.faces.get((verts[i], a, b, verts[j]))
        edge = {loop.vert: loop[uv].uv.copy() for loop in ref.loops}
        edge[pole] = (edge[verts[i]]+edge[verts[j]])*.5
        face = bm.faces.new((a, b, pole), ref)
        for loop in face.loops:
            loop[uv].uv = edge[loop.vert]
    bmesh.ops.delete(bm, geom=list(verts)[base:base+sides], context='VERTS')


# Outer cheek profiles, from the temple down to the last lock on the neck.
# Each section is (ring, spread, downward sweep, turn toward the muzzle).
CHEEKS = {
    'ragdoll': (
        ( 7, 13, -4, 0), ( 8, 21,  2, 2), ( 9, 16,  9, 0), (10, 16,  7, 1),
        (11, 12,  8, 2), (12, 12,  6,-4), (13, 10, 11, 2), (14, 12,  7, 2),
        (15,  8,  1, 2), (16, 15, -4, 3), (17, 14,  6, 1), (18, 18, 19, 1),
        (19,  8, 22, 3), (20,  4, 19, 5), (21, 47, 12, 5), (22, 47, 56, 1),
    ),
    'maine': (
        ( 6, 22, 14, 2), ( 7, 22, 15, 1), ( 8, 31,  4, 0), ( 9, 23, 11, 0),
        (10, 32, 29, 4), (11, 24, 24, 1), (12, 15, 19, 0), (13, 11, 18, 1),
        (14, 10, 21,-4), (15,  9,  4,-3), (16, -2,  9, 3), (17,  1, -1, 3),
        (18, -6, -4, 4),
        (19, -4, -9, 2), (20,  1, -15, 2), (21, -9, -5, 1), (22, 29, 17, 1),
    ),
    'linuGold': (
        ( 8,  4, -2, 2), ( 9, 13,  3, 0), (10,  4,  6, 1), (11,  4,  3, 1),
        (12, -5, -2, 1), (13, -6,  3, 1), (14, -2,  7, 1), (15, -6,  6, 1),
        (16,-22,  9, 2), (17,-21,  6, 4), (18,-11,  9, 2), (19, -9, 10, 2),
        (20,-20, 15, 3), (21,-12,  4, 2), (22,  9,  6, 1),
    ),
    'linuBrown': (
        ( 8,  5,  1, 1), ( 9,  0, -4, 2), (10,  3,  1, 2), (11,  1,  0, 2),
        (12, -4,  6, 3), (13,-14, -9, 0), (14, -4,  0, 2), (15, -7,  2, 3),
        (16, -6,  2, 2), (17,-11,  8, 3), (18,-14, -3, 4), (19,-14,  7, 2),
        (20,-10,  7, 6), (21, -4,  5, 0),
    ),
    'devon': (
        # Short, round curls at the ear base. Turn each one forward,
        # keeping the lower two rows clear of the moving whisker roots.
        (10,  8,  4,  6), (11, 24,  7,  7), (12, 24,  9,  8), (13, 19,  6,  8),
        (14, 16,  1,  7), (15, 31,  7, 10), (16, 31,  6, 11), (17, 17,  8,  9),
        (18, 16, 12,  6), (19, 21, 25,  5), (20, 14, 22,  2),
    ),
}


# Round the leading edge into a narrow return, one control point per
# exposed edge. In each pair the lock begins at the given skull latitude.
TURNS = {
    'devon': ((10, 1), (11, 3), (12, 2), (13, 3), (14, 2), (15, 6),
              (16, 4), (17, 5), (18, 6), (19, 6)),
    'ragdoll': ((14, 1), (15, -4)),
    'linuBrown': ((10, 2), (11, 3), (14, 3), (15, 3), (16, 3), (17, 3)),
    'linuGold': ((10, 1), (11, 3), (13, 2), (14, 3), (15, 4), (17, 2), (18, 4), (19, 3)),
}


def round_locks(bm, cuts):
    """Give the swept edge a curved back, retaining a single pointed tip."""
    original = len(bm.verts)
    offsets = {frozenset(v.index for v in edge.verts): shift for edge, shift in cuts.items()}
    bmesh.ops.subdivide_edges(bm, edges=list(cuts), cuts=1, use_grid_fill=True)
    bm.verts.index_update()
    for mid in list(bm.verts)[original:]:
        ends = frozenset(e.other_vert(mid).index for e in mid.link_edges)
        brush(bm, mid, offsets[ends])
        # Each edge has a different combination of triangles and quads.
        # Fan from the midpoint to avoid any collinear UV triangles.
        for face in list(mid.link_faces):
            loops = list(face.loops)
            i = next(i for i, loop in enumerate(loops) if loop.vert == mid)
            arc = loops[i+1:]+loops[:i]
            for start, end in zip(arc, arc[1:]):
                tri = bm.faces.new((mid, start.vert, end.vert), face)
                for loop, old in zip(tri.loops, (loops[i], start, end)):
                    loop.copy_from(old)
            bm.faces.remove(face)
    bm.verts.ensure_lookup_table()


def smooth_temples(bm, name):
    """Blend the stepped side of each tabby cheek around the whisker roots."""
    if name == 'linuGold':
        # Carry the last two locks inward under the jaw. Draw the root
        # of the second lock clear of the overhanging first one.
        for side in (-1, 1):
            for row, inset in enumerate((3, 8, 11, 8, 9, 7), 15):
                for k in (8, 10):
                    brush(bm, bm.verts[28*row+14+side*k], (-inset, 0, 0))
            for k, fall in ((7, 7), (8, 8)):
                brush(bm, bm.verts[28*13+14+side*k], (1, fall, -4))

    # One simultaneous smoothing pass along the hair. Keep meridian nine
    # sharp, and stop the inner arc short of the jaw hinge.
    offsets = []
    for side in (-1, 1):
        for k in (6, 7, 8, 10):
            for row in range(9, 18 if k == 6 else 21):
                i = 28*row+14+side*k
                v = bm.verts[i]
                delta = (bm.verts[i-28].co+bm.verts[i+28].co)*.5-v.co
                offsets.append((v, delta*(.31 if k == 6 else .66)))
    for v, offset in offsets:
        translate(bm, v, offset)


def comb_mane(bm, name, crown):
    """Bend the exposed locks over the cheek, jaw and back of the neck."""
    # The cheek is meridian 9. The rear tufts on meridian 12 also need
    # a curved return, visible from the side beneath each ear.
    rolls = (
        ((7, -3, 4, 0), (8,  1, 3, 0), (9, 1, -2, 0),
         (12,  1,  2, 1), (13,  2,  0, 0), (16,  1,  4, 1), (17,  0, -6, 0),
         (18,  3, -1, 0), (19, -3,  2, 0), (20, -5,  7, 0), (21, 10,  7, 0)) if name == 'ragdoll' else
        (( 9, -6,  3, 0), (10,  1,  7, 0), (13, 2, -6, 1),
         (14,  1, -5, 1), (19, -3,  3, 0), (20,  7,  9, 1), (21,  0,  0, 0))
    )
    # Lower the back of the curl behind the swept edge. This keeps the
    # upward turn visible in front as well as in the three-quarter view.
    back = ((12, (1, -1, 0)), (7, (3, -1, -3)), (11, (1, 1, -2)))
    if name == 'ragdoll':
        bank = ((16, 12, -2), (20, 6, -4), (21, 31, -6))
        back = ((8, (0, -1, 1)),) + back
        tip_row, bends = 21, ((2, 0, 0), (1, 3, 0))
    else:
        bank = ((10, 8, -1), (11, 5, 1), (12, 2, 0), (20, 4, -2))
        tip_row, bends = 20, ((3, 1, 0),)
    for side in (-1, 1):
        for row, fall, turn in bank:
            brush(bm, bm.verts[28*row+14+side*10], (0, fall, turn))
        jaw = bm.verts[28*21+14+side*8]
        # The previous pass split the bank between meridians 7 and 8.
        # Its midpoint follows both poles in the vertex list.
        root = next(e.other_vert(jaw).index for e in jaw.link_edges
                    if e.other_vert(jaw).index > crown+1)
        edges = [(28*row+14+side*9, 28, (out, fall, sweep)) for row, out, fall, sweep in rolls]
        edges.extend((28*row+14+side*12, 28, shift) for row, shift in back)
        edges.extend(((jaw.index-28, 28, (4, -2, 5)), (jaw.index, side, (-2, -4, -1)),
                      (jaw.index, root-jaw.index, (-4, 3, 3))))
        # Adjacent edges share faces. Split them in sequence so no
        # triangulation bridges across the return of a lock.
        tip = 28*tip_row+14+side*9
        for i, step, shift in edges:
            edge = bm.edges.get((bm.verts[i], bm.verts[i+step]))
            round_locks(bm, {edge: shift})
            if i == tip and step == 28:
                arc = len(bm.verts)-1
        # Round just the exposed return. Use indices because splitting
        # an adjacent edge can invalidate a saved BMesh vertex.
        for k, shift in enumerate(bends):
            edge = bm.edges.get((bm.verts[tip+28*k], bm.verts[arc]))
            round_locks(bm, {edge: shift})


def cheek_locks(name, head):
    bm = bmesh.new()
    bm.from_mesh(head.data)
    bm.verts.ensure_lookup_table()
    for row, out, down, sweep in CHEEKS[name]:
        # The painted mask sits ahead of the longest tips. Taper them
        # towards the corner of the eye before reaching the whiskers.
        taper = (0., .22, 1., .40, .12) if row >= 18 else (.17, .5, 1., .40, .12)
        for side in (-1, 1):
            for k, gain in enumerate(taper, 7):
                v = bm.verts[28*row+14+side*k]
                brush(bm, v, (out, down, sweep+(9-k)*out*.35), gain)
    if name in ('linuGold', 'linuBrown'):
        smooth_temples(bm, name)
    arcs = {}
    for row, gain in TURNS.get(name, ()):
        for side in (-1, 1):
            i = 28*row+14+side*9
            arcs[bm.edges.get((bm.verts[i], bm.verts[i+28]))] = (gain, 0, 0)
    if name in ('ragdoll', 'maine'):
        # Turn successive locks down under the whiskers and back into
        # the neck, staggering the tips across three meridians. Leave
        # clearance for the moving jaw behind the innermost lock.
        inner_drop = 22 if name == 'ragdoll' else 35
        for side in (-1, 1):
            # Sweep the two locks behind the ear down the nape. Comb
            # their leading edges back before turning the ends down.
            for row, fall, turn in (
                (6, 1, -4), (7, 11, -14), (8, 35, -9), (9, 1, 4),
                (10, 6, -25), (11, 12, -30), (12, 33, -9), (13, 1, -1),
                (14, 7, -13), (15, 7, -12), (16, 9, 1),
            ):
                for k, gain in ((11, .49), (12, 1.), (13, .12)):
                    brush(bm, bm.verts[28*row+14+side*k], (0, fall, turn), gain)
            # Release the folds at both edges of the mid-cheek lock.
            # The central meridian stays pointed but its two neighbours
            # taper back into the face at the whiskers and at the nape.
            ledge = 12 if name == 'ragdoll' else 14
            for k, gain in ((7, .4), (8, 1.), (10, 1.), (11, .5)):
                for row, shift in ((ledge, (-4, -5, 0)), (ledge+1, (2, 4, 2))):
                    brush(bm, bm.verts[28*row+14+side*k], shift, gain)
            for row, k, out, fall, turn in (
                (18, 7, 0, 2, 7), (19, 7,  3,  9, 15), (19, 8,  0,  4,  8),
                (20, 6, 4, 4, 3), (20, 7, 11, inner_drop, 9), (20, 8,  3, 10,  7),
                (21, 7, 8, 1, 3), (21, 8, 14, 44,  3), (21, 9, -7,  0,  2),
                (22, 7, 1, 1, 2), (22, 8,  6,  7,-20), (22, 9, -6,  7, -3),
            ):
                brush(bm, bm.verts[28*row+14+side*k], (out, fall, turn))
            for row, k, shift in ((20, 7, (-4, -3, 4)), (21, 8, (-4, 4, 3))):
                i = 28*row+14+side*k
                arcs[bm.edges.get((bm.verts[i-side], bm.verts[i]))] = shift
    crown = len(bm.verts)-2
    if arcs:
        round_locks(bm, arcs)
    if name in ('ragdoll', 'maine'):
        comb_mane(bm, name, crown)
        pole_fan(bm, bm.verts[crown+1], chin=True)
        bm.verts.ensure_lookup_table()
        crown -= 28
    pole_fan(bm, bm.verts[crown])
    bm.to_mesh(head.data)
    bm.free()
    head.data.update()


# Stations along the torso atlas. The same latitudes mark the roots and
# tips on both sides, but each breed has different cuts in its undercoat.
# Columns are collar to hem, lateral spread and downward sweep.
MANE = (
    (323, 340, 370, 380, 389, 399, 413, 426, 440, 450, 460, 470, 481, 525),
    (  0,   0,  -5,  -9, -16, -13,  10,   0,  -2,  11,  -2, -11,  -9, -10),
    (  1,   1,   1,   1,  -3,   2,   4,  28,   3,  16,  38,   3,   8,   8),
)
TABBY = (
    (323, 340, 350, 360, 370, 380, 389, 399, 413, 426, 440, 470, 481, 525),
    ( 10,  15,  22,  29,   7,  13,  38,   2,  15,   9,   2,   8,   3,  -6),
    (  1,   4,   5,   5,   5,   4,  27,   4,  10,  25,   4,  13,   9,   4),
)
CURL = (
    # Each of the four long spans has five intermediate knots.
    np.interp(np.arange(27), [0, 6, 12, 18, 24, 25, 26], [340, 370, 399, 440, 470, 481, 525]),
    (0, 1, 3, 5, 6, 4, 1, 6, 11, 11, 8, 5, 3, 8, 12, 14, 13, 8, 0, 9, 16, 21, 21, 18, 13, 6, 9),
    (0, 0, 0, 0, 0, 0, 1, 0,  0,  1, 2, 3, 1,-1,  0,  1,  3, 5, 2, 1,  2,  3,  4,  7,  8, 3,  8),
)
# Shoulder profile, fullness, bib length, strength of the hip and breast locks.
COATS = {
    'maine':     (MANE,  1.,  1.,  1.),
    'ragdoll':   (MANE, .88, .96, .78),
    'linuGold':  (TABBY, .94, .70, .75),
    'linuBrown': (TABBY, .87, .68, .63),
    'devon':     (CURL,  1.,  0., .71),
}


def shoulder_stations(bm, atlas):
    # Read the atlas before posing. This also locates the points created
    # by the existing breed-specific shoulder and breast subdivisions.
    x, y, w, h = atlas.tiles['Torso']
    uv = bm.loops.layers.uv.active
    for v in bm.verts:
        for loop in v.link_loops:
            u, t = loop[uv].uv
            px, py = SIZE*u-x-.5, SIZE*(1-t)-y-.5
            if -.01 <= px < w and -.01 <= py < h:
                # The chest loft has 16 meridians, with 8 at the sternum.
                k = abs(16*px/(w-1)-8)
                row = 303+(899-303)*py/(h-1)
                if k <= 6.1 and 318 <= row <= 590:
                    yield v, row, k
                break


def shoulders(name, bm, atlas):
    """Turn the ends down at the shoulder and comb the bib into a low V."""
    (heights, out, drop), strength, bib, _ = COATS[name]
    rex = name == 'devon'
    taper = (.07, .66, 1., .52) if rex else (0., .63, 1., .37)
    loaf = bm.verts.layers.shape['Loaf']
    for v, row, k in shoulder_stations(bm, atlas):
        if name in ('ragdoll', 'maine') and v.co.x > 0 and k > 1.5:
            # The loaf pose curls to one side. Lay the thick shoulder
            # against the ribs so it passes behind the cheek on that
            # side. Stop before the elbow and leave the wrist planted.
            fold = np.interp(row, [323, 340, 370, 399, 440, 470, 481, 525, 581],
                             [.35, .60, .85, 1., 1., .94, .75, .30, 0.])
            fold *= np.interp(k, [2., 3., 4., 5., 6.], [.05, .46, 1., .85, .37])
            v[loaf] += Vector((-.143, .018, -.187))*fold
        if bib and row > 480 and k < .5:
            fall = 6 if row < 494 else 18 if row < 550 else 30
            power = np.interp(k, [0., 1/3, 2/3], [.9, .48, 0.])
            brush(bm, v, (0., fall, 5), power*bib)
            if name in ('ragdoll', 'maine') and row > 519:
                # Curl the centre lock back under the sternum in Sit.
                curl = (-5, 5, 8) if row < 540 else (-8, 15, 24)
                v[bm.verts.layers.shape['Sit']] += Vector(curl)*(power/400.)
        elif row < 535 and 2 <= round(k) <= 5:
            spread = np.interp(row, heights, out)
            fall = np.interp(row, heights, drop)
            if name in ('ragdoll', 'maine') and abs(k-4.) < .1:
                # Turn the outer tip without shifting the inside fold
                # of the shoulder as it rolls back over the foreleg.
                spread += np.interp(row, [399, 413, 426, 440, 450, 460, 470], [0, -4, 4, 0, -2, 0, 0])
                fall += np.interp(row, [399, 413, 426, 440], [0, 3, -2, 0])
            sweep = spread*(.48 if rex else .5)
            if name in ('ragdoll', 'maine') and abs(k-3.) < .1 and 445 < row < 483:
                # Sweep the inside bank up so the shoulder ends in a point.
                spread -= np.interp(row, [450, 460, 470, 481], [5, 16, 3, 4])
                fall -= np.interp(row, [450, 460, 470, 481], [12, 26, 4, 3])
            brush(bm, v, (spread, fall, sweep), taper[round(k)-2]*strength)


def round_shoulders(name, bm, atlas):
    # Each lock spans two stations on the lateral meridian. The long
    # fringes already have intermediate stations in the breed loft.
    if name == 'devon':
        return
    if name == 'linuBrown':
        arcs = ((370, 399, (2, 0, 1)), (440, 470, (7, 2, 1)))
    elif name == 'linuGold':
        arcs = ((380, 389, (8, -4, 1)), (413, 426, (8, -4, 1)), (440, 470, (7, 2, 1)))
    else:
        arcs = ((413, 426, (5, 1, 2)), (450, 460, (4, 1, 2)))
    outer = {(v.co.x > 0, round(row)): v for v, row, k in shoulder_stations(bm, atlas)
             if abs(k-4.) < .01}
    cuts = {}
    for side in (False, True):
        for a, b, shift in arcs:
            edge = bm.edges.get((outer[side, a], outer[side, b]))
            cuts[edge] = shift
    round_locks(bm, cuts)


def strokes(name):
    """Yield each edge to cut and the two control points along its length."""
    power = COATS[name][3]
    # Paired meridians on the left and right haunch. The rear meridian
    # trails the outside one so the tip sweeps around the leg. Stop well
    # before the hock and the tail insertion, even on a full coat.
    for side, start in ((-1, 476), (1, 759)):
        for ring in (0, 2, 4):
            if name == 'devon':
                stroke = ((18, -1, 2), (20, 0, 5))
            else:
                stroke = ((15, 2, -1), (15 if ring == 4 else 20, 27, -5))
            # Taper the last lock to a single ridge on the full manes.
            narrow = ring == 4 and name in ('ragdoll', 'maine')
            for k in range(1 if narrow else 2):
                i = start+7*ring-side*k
                yield i, i+7, stroke, power*(.38 if k else 1.)
    # Two round waves on the Devon's chest, three overlapping locks
    # towards the bib on the longer coats.
    if name == 'devon':
        for i in (72, 88):
            yield i, i+16, ((0, 1, 6), (0, -1, 7)), 1.
        return
    if name == 'linuBrown':
        # This coat has a plain shoulder grid. Add both rows of locks.
        for ring in (2, 4):
            for column in (3, 4, 5, 11, 12, 13):
                i = 16*ring+column
                yield i, i+16, ((20, 7, 3), (26, 25, 2)), .92 if column in (4, 12) else .3
    for i in range(87, 90):
        j = abs(i-88)
        yield i, i+16, ((1, 2, 6), (-1, 12-j*8, 15-j*10)), power


def comb_bib(name, bm, fringe):
    """Ease the throat into the chest as the cat raises its head to sit."""
    if name == 'devon':
        return
    # Front meridian of the torso loft, from throat to sternum. Keep
    # the collar station close to its rest fit. The extra arc lives on
    # Sit so it can fold away as the cat lowers its head to the bowl.
    # Per coat: forward reach by row, throat rise, collar allowance,
    # curve of the two segments and reach of the lock below the collar.
    lead, rise, collar, arcs, lock = {
        'ragdoll':   ((11, 25, 45, 10, 12,  6, 2),  6,  8, (-2, -5), ( 8,  2)),
        'maine':     ((11, 25, 62, 16, 12,  6, 2), -5,  5, ( 1, -5), ( 8,  0)),
        'linuBrown': ((11, 32, 67, 15, 17, 13, 6),  0, 14, (-3, -1), (12,  6)),
        'linuGold':  ((11, 63, 37,  8, 17, 13, 6),  0,  9, (-2, -1), (12, -1)),
    }[name]
    sit = bm.verts.layers.shape['Sit']
    for row, reach in enumerate(lead, 1):
        i = 16*row+8
        lift = 8 if i == 56 else rise if i == 72 else 0
        for k in range(-2, 3):
            power = (1., .56, .17)[abs(k)]
            v = bm.verts[i+k]
            if i == 72:
                brush(bm, v, (0, 0, collar), power)
            v[sit] += Vector((0, -reach, lift))*(power/400.)
            if name == 'linuBrown' and i >= 104:
                # Tuck the lower bib inside the leading wrist on descent.
                v[bm.verts.layers.shape['Loaf']] += Vector((0, reach*.32, 0))*(power/400.)

    # The two ends of the centre lock sweep back to meet the breast.
    for v, reach in zip(fringe, lock):
        v[sit] += Vector((0, -reach/400., 0))
    for i, reach in zip((56, 72), arcs):
        edge = bm.edges.get((bm.verts[i], bm.verts[i+16]))
        round_locks(bm, {edge: (0, 0, 0)})
        bm.verts[-1][sit] += Vector((0, -reach/400., 0))


def chest_and_hips(name, body, atlas):
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.verts.ensure_lookup_table()
    shoulders(name, bm, atlas)
    round_shoulders(name, bm, atlas)
    original = len(bm.verts)
    edges, samples = [], []
    fringe = [None, None]
    for i, j, shifts, power in strokes(name):
        a, b = bm.verts[i], bm.verts[j]
        edges.append(bm.edges.get((a, b)))
        for k, shift in enumerate(shifts):
            samples.append((a.co.lerp(b.co, (k+1)/3), shift, power, i, k))
    # A cut inherits UVs, weights and the entire shape stack. Match against
    # the uncombed locations as BMesh can split either end of an edge first.
    bmesh.ops.subdivide_edges(bm, edges=edges, cuts=2, use_grid_fill=True, smooth=0.)
    bm.verts.index_update()
    for v in list(bm.verts)[original:]:
        _, shift, power, i, k = min(samples, key=lambda s: (s[0]-v.co).length_squared)
        brush(bm, v, shift, power)
        if i == 88:
            fringe[k] = v
    bm.verts.ensure_lookup_table()
    comb_bib(name, bm, fringe)
    finish_shoulders(body, bm, original, 2)


def paint_locks(ink, atlas, head):
    """Wrap shadow and cream strokes around the actual sculpted locks."""
    name = ink.name
    x, y, w, h = atlas.tiles['Head']
    mesh = head.data
    mesh.calc_loop_triangles()
    xyz = np.array([v.co[:] for v in mesh.vertices])
    normals = np.array([v.normal[:] for v in mesh.vertices])
    uv = np.array([l.uv[:] for l in mesh.uv_layers.active.data])
    uv[:, 1] = 1.-uv[:, 1]
    uv = (uv*SIZE-(x+.5, y+.5))/(w-1, h-1)

    def locks():
        for tri in mesh.loop_triangles:
            coords = uv[list(tri.loops)]
            # Start below the crown and leave the chin tile alone.
            if not .33 <= coords[:, 1].max() <= 1.001:
                continue
            pts = xyz[list(tri.vertices)]
            yield coords, pts, normals[list(tri.vertices)]

    # Draw from the whiskers down the swept cheek. Unroll toward the
    # nape so a lock curving away also reads in a three-quarter view.
    mask, (a, t, d, _, _, forward) = rasterize(w, h, locks())
    if name == 'linuBrown':
        # Register each copper tuft after sculpting the jaw. The outer
        # edge of the drawing sits slightly left of the muzzle. Fade
        # into the painted nape before reaching the sticker border.
        spread = abs(a-3)
        level = 160.+(t-212.)*.755
        span = .728*spread+.016*(222.-d)
        reach = np.interp(level, [145, 164, 180, 197, 222, 234, 252, 268, 281],
                                  [134, 139, 146, 144, 145, 136, 125, 132, 140])
        arc = smooth(79, 110, spread)*smooth(112, 177, d)
        arc *= smooth(151, 190, level)*(1.-smooth(279, 299, level))
        arc *= 1.-smooth(reach-12, reach, span)
        arc *= smooth(.06, .51, forward)
        col = atlas.pixels[y:y+h, x:x+w]
        mid = ink.guide.x-8.*smooth(69, 128, span)
        lookup = mid+np.sign(a-3)*np.minimum(reach, span)
        tone = ink.swatch(lookup, level, col[mask], arc, ink.clean_face())
        col[mask] = np.rint(tone)
        atlas.add('Head', col)
        return
    # The portrait midline is 353, three units from the rig origin.
    s = abs(a-3)-.42*(d-120)
    if name == 'maine':
        t -= 16
    under = stroke(t, s, (
        (331, 375, 57, 111, 119, 122, 6.4),
        (330, 397, 106, 172, 173, 175, 8.3),
        (320, 359, 124, 166, 174, 176, 4.2),
        (315, 374, 152, 204, 194, 218, 6.8),
        (307, 378, 169, 233, 212, 262, 9.),
        (284, 342, 231, 268, 249, 275, 6.0),
        (275, 341, 258, 298, 280, 306, 8.),
    ), 4.)
    light = stroke(t, s, (
        (321, 367, 61, 107, 118, 136, 9.),
        (329, 386, 92, 135, 153, 165, 12.),
        (312, 373, 134, 190, 180, 209, 8.2),
        (302, 368, 148, 195, 204, 239, 10.),
        (276, 332, 218, 256, 246, 280, 9.),
    ), 4.)
    p = atlas.palette
    col = atlas.pixels[y:y+h, x:x+w]
    # Sweep the pigment from the cheek to the nape in the depth
    # direction. A band in UV space would cross the locks out of
    # phase where they overlap in profile.
    back = 200-d
    side = smooth(99, 160, abs(a-3))*smooth(-50, 28, back)*(1.-smooth(159, 258, back))
    side *= smooth(161, 212, t)*(1.-smooth(306, 365, t))
    if name == 'ragdoll':
        base = mix(p['tabby'], p['fur'], .42+.57*smooth(-15, 106, back))
        boundary = 251+13*np.cos(back*.016)-.19*back
        fur = mix(base, p['light'], smooth(boundary+9, boundary+43, t))
        tips = stroke(back, t, (
            (-31, 100, 190, 171, 226, 221, 11), (-22, 132, 204, 177, 251, 247, 13),
            (-19, 105, 229, 226, 242, 284, 13), ( 10, 106, 253, 250, 263, 303, 9),
            ( 51, 153, 240, 225, 260, 284, 10), (103, 225, 209, 212, 241, 245, 11)), 3.)
        fur = mix(fur, base, .80*tips)
        shadows = stroke(back, t, (
            (-56, 42, 193, 165, 212, 214, 10), (-55, 60, 214, 175, 227, 251, 11),
            (-29, 66, 227, 218, 240, 271, 8), (2, 75, 236, 229, 251, 287, 7)), 2.9)
        fur = mix(fur, p['tabby'], .43*shadows)
        parting = stroke(back, t, (
            (-65, 23, 258, 208, 244, 268, 7), (-41, 64, 267, 214, 268, 288, 10),
            (-13, 79, 278, 246, 287, 295, 5), (25, 151, 216, 182, 218, 242, 6),
            (47, 117, 245, 223, 255, 266, 5)), 2.4)
        fur = mix(fur, p['light'], .34*parting)
    else:
        base = mix(p['tabby'], p['fur'], .61+.31*smooth(212, 294, t))
        stripes = stroke(back, t, (
            (-18, 202, 179, 161, 265, 215, 11), (-34, 184, 207, 171, 254, 242, 9),
            (-33, 133, 236, 194, 272, 264, 10), ( 28, 138, 205, 201, 222, 249, 4)), 3.)
        tips = stroke(back, t, (
            (-9, 148, 261, 229, 295, 329, 9), (15, 115, 268, 266, 300, 338, 11),
            (48, 170, 264, 254, 301, 322, 8), (87, 212, 261, 258, 304, 281, 6)), 3.)
        fur = mix(base, p['tabby'], .94*stripes)
        fur = mix(fur, p['light'], .62*tips)
    # Preserve the front's swept markings into the turn under the ear.
    col[mask] = np.rint(mix(col[mask], fur, (.22+.73*smooth(73,145,back))*side))
    shadow, low, high = (p['fur'], .24, .63) if name == 'ragdoll' else (p['tabby'], .17, .27)
    tone = mix(col[mask], shadow, under*low)
    tone = mix(tone, p['light'], light*high)
    if name == 'maine':
        # Expose the soft undercoat between the long chestnut tips.
        turn = s-.52*(t-325)
        hem = np.interp(turn, [-12, 12, 28, 38, 46, 58, 65, 78, 96, 108, 116, 127, 156],
                       [350, 338, 330, 344, 329, 341, 364, 338, 354, 379, 366, 377, 405])
        part = smooth(hem-2, hem+3, t)
        part *= smooth(-11, 14, s)*(1-smooth(142, 178, s))*smooth(131, 161, d)
        tone = mix(tone, p['light'], .98*part)
    # Register the outer streaks after bending the tips, on the cheek
    # facing the viewer. Roll them back into the side coat at the nape.
    # Sample clean fur so no part of an animated feature gets baked twice.
    spread = abs(a-3)
    if name == 'maine':
        level = 180.+(t-203.)*.72
        reach = np.interp(level, [154,183,202,221,244,271,288,314],
                                 [122,126,140,146,144,151,146,142])
    else:
        level = 168.+(t-208.)*.72
        reach = np.interp(level, [145,164,190,220,265,286,319],
                                 [132,143,152,155,161,160,166])
    span = .71*spread+.025*(196.-d)
    edge = smooth(reach-21, reach, span)
    field = smooth(89, 137, spread)*smooth(62, 165, d)
    field *= smooth(146, 186, level)*(1.-smooth(273, 330, level))
    field *= (1.-.75*edge)*(1.-smooth(reach+1, reach+12, span))
    lookup = ink.guide.x+np.sign(a-3)*np.minimum(reach, span)
    tone = ink.swatch(lookup, level, tone, .97*field, ink.clean_face())
    # Lock tips carry the same mark around the turn instead of ending at
    # the cheek's widest point. Fade the tapers on the back of the neck.
    bend = spread+.48*(143.-d)
    if name == 'ragdoll':
        tips = stroke(bend, t, (
            (152, 229, 191, 184, 213, 196,  4.3),
            (160, 238, 221, 213, 222, 259,  4.9),
            (195, 255, 258, 295, 292, 290,  4.2),
            (174, 237, 253, 248, 270, 312,  7.3)), 2.)
        accent = mix(p['fur'], p['tabby'], .85-.70*smooth(211, 345, t))
    else:
        tips = stroke(bend, t, (
            (135, 212, 177, 163, 226, 217,  7.),
            (158, 197, 194, 186, 207, 219,  5.),
            (167, 237, 227, 224, 248, 284,  6.)), 2.)
        accent = p['tabby']
    tint = .59 if name == 'ragdoll' else .42
    tone = mix(tone, accent, tint*tips*smooth(38, 97, d)*(1.-smooth(244, 318, t)))
    col[mask] = np.rint(tone)
    atlas.add('Head', col)


def short_cheeks(head):
    """Curl the white cat's cheek tips back under the whiskers."""
    skull = head.data
    bm = bmesh.new()
    bm.from_mesh(skull)
    bm.verts.ensure_lookup_table()
    for row, out, down in ((7, -1, 0), (8, -1, 1), (9, -2, 3), (10, 1, 4),
                           (11, 2, -2), (12, 2, -1), (13, 1, 0), (14, 2, 1),
                           (15, 0, 4), (16, 2, -1), (17, 3, 2), (18, 2, 3)):
        for side in (-1, 1):
            i = 28*row + 14 + side*9
            edge = bm.edges.get((bm.verts[i], bm.verts[i+28]))
            round_locks(bm, {edge: (out, down, 0)})
    bm.to_mesh(skull)
    bm.free()
    skull.update()


def sculpt_tufts(ink, ob, atlas, *, head_only=False):
    """Extend the painted locks using the two skinned meshes already in the rig."""
    name = ink.name
    if name == 'white':
        short_cheeks(ob['Head'])
    if name in COATS:
        cheek_locks(name, ob['Head'])
        if name in ('ragdoll', 'maine', 'linuBrown'):
            paint_locks(ink, atlas, ob['Head'])
        if not head_only:
            chest_and_hips(name, ob['Torso'], atlas)
