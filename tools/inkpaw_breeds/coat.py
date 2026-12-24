"""Sculpt the welded skin, taking the bind shape through all contact poses."""

import numpy as np

from inkpaw_coat import shoulder_ink, toe_ink, wrist_ink, volume_fit
from .atlas import grid, mix, smooth, wash, TAU
from .markings import calico, guard, mantle, plume, rex, stripes


# Half-width across the withers at successive rings of the welded torso.
# Keep the last 3 rows of the forearm and the shoulder bones on the common
# action rig. A longer neck is sculpted above the pectoral girdle.
WITHERS = {
    'black':     (127, 149, 161, 176, 194, 202, 208, 202, 182),
    'white':     (100, 111, 132, 152, 169, 177, 181, 181, 169),
    'orange':    (140, 173, 191, 201, 219, 226, 227, 226, 209),
    'tuxedo':    (115, 129, 138, 153, 171, 174, 176, 181, 164),
    'grey':      (146, 175, 194, 210, 224, 230, 232, 234, 219),
    'calico':    (125, 155, 171, 188, 206, 217, 219, 219, 202),
    'ragdoll':   (182, 215, 230, 232, 238, 239, 236, 229, 215),
    'maine':     (177, 205, 221, 224, 224, 222, 219, 216, 210),
    'siamese':   (105, 108, 122, 144, 163, 170, 172, 169, 157),
    'devon':     (51, 56, 70, 103, 128, 135, 143, 148, 141),
    'golden':    (151, 180, 196, 211, 225, 229, 233, 236, 218),
    'shaded':    (143, 170, 189, 201, 213, 218, 219, 223, 212),
    'silver':    (130, 157, 174, 187, 203, 210, 210, 213, 196),
    'lihua':     (143, 163, 177, 193, 206, 216, 217, 216, 194),
    'linuBrown': (141, 158, 181, 200, 214, 222, 224, 225, 213),
    'linuGold':  (143, 167, 177, 191, 198, 208, 211, 214, 198),
}


def coords(block):
    return np.array([v.co[:] for v in block.data])


def write(block, points):
    block.data.foreach_set('co', np.asarray(points, 'f').ravel())


def neck_profile(ob):
    """Measure the three rings that intersect the sloping collar in bind space."""
    xyz = coords(ob.data.shape_keys.key_blocks['Basis'])
    edges = np.asarray([pair.vertices[:] for pair in ob.data.edges])
    a, b = xyz[edges[:, 0]], xyz[edges[:, 1]]

    def section(row):
        z = (976-row)/400
        cross = (a[:, 2] > z) != (b[:, 2] > z)
        start, end = a[cross], b[cross]
        factor = (z-start[:, 2])/(end[:, 2]-start[:, 2])
        return start+factor[:, None]*(end-start)

    # The strap sits 0.05 below the Neck joint and another 0.027 lower
    # at the front. Its centre follows a 0.009 rearward translation.
    width = np.max(np.abs(section(395.)[:, 0]))
    axis = 89/400-.009
    front = -np.min(section(405.8)[:, 1])-axis
    back = axis+np.max(section(384.2)[:, 1])
    return np.array([width, front, back])


def chest_locks(ob, breed):
    """Sweep the ruff out of the welded neck, axilla and pectoral panels."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    key_layers = [bm.verts.layers.shape[k.name] for k in ob.data.shape_keys.key_blocks]
    original = len(bm.verts)
    edges = []
    samples = []
    shifts = []
    roots = {}
    skin = bm.verts.layers.deform.active
    # Adjacent samples describe the back and exposed tip of a brush stroke
    # in portrait units. Lay the chin layers over the breast and shoulder.
    strokes = (
        (52, 68, (4, -1, 2), (16, -2, 3)),
        (68, 84, (10, 4, 4), (26, 10, 10)),
        (84, 100, (6, 3, 4), (18, 10, 10)),
        (85, 101, (9, 6, 6), (19, 14, 14)),
        (117, 118, (3, 13, 5), (0, 1, 1)),
        (118, 119, (3, 11, 7), (-1, 1, 1)),
        (119, 120, (-5, 9, 4), (-3, 3, 3)),
        (133, 134, (4, 3, 5), (-6, 11, 8)),
        (144, 145, (-7, 10, 6), (1, 2, 0)),
    )

    def opposite(i):
        # The shoulder has sixteen vertices per ring, the axilla twelve.
        if i <= 124:
            return 16*(i//16+1)-i%16
        return 268-i if i <= 135 else 290-i

    strength = 1. if breed == 'maine' else .86
    for left, right, first, second in strokes:
        for sign in (-1, 1):
            a, b = [bm.verts[i if sign < 0 else opposite(i)] for i in (left, right)]
            edges.append(bm.edges.get((a, b)))
            for f, offset in ((1/3, first), (2/3, second)):
                # Anchor the inner end of the shoulder tuft to the breast.
                # Linear subdivision otherwise drags it with the scapula.
                if left == 117 and f > .5:
                    roots[len(samples)] = dict(b[skin])
                samples.append(np.array(a.co.lerp(b.co, f)))
                x, h, front = offset
                shifts.append(np.array([x*sign, -front, -h])*strength/400)
    bmesh.ops.subdivide_edges(bm, edges=edges, cuts=2, use_grid_fill=True, smooth=0.)
    bm.verts.index_update()
    samples = np.asarray(samples)
    # BMesh may visit the cut vertices in either direction.
    for v in list(bm.verts)[original:]:
        j = np.argmin(np.linalg.norm(samples-np.array(v.co), axis=1))
        shift = shifts[j]
        if j in roots:
            v[skin].clear()
            for group, weight in roots[j].items():
                v[skin][group] = weight
        for axis in range(3):
            v.co[axis] += shift[axis]
            for layer in key_layers:
                free = layer.name not in ('Loaf', 'SideRest', 'BoardRest')
                v[layer][axis] += shift[axis]*(1 if free else .1)
    finish_shoulders(ob, bm, original, 2)


def curl_shoulders(ob, breed):
    """Loft the small exposed curls from the existing chest strip."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    original = len(bm.verts)
    band = []
    rex = breed == 'devon'
    starts = (32, 48, 64, 80) if rex else (32, 48, 64)
    cuts = 5 if rex else 2
    # Only the three meridians on each side of the neck need extra rings.
    for i in (3, 4, 5, 11, 12, 13):
        for start in starts:
            a, b = bm.verts[start+i], bm.verts[start+i+16]
            band.append(bm.edges.get((a, b)))
    layers = [bm.verts.layers.shape[k.name] for k in ob.data.shape_keys.key_blocks]
    bmesh.ops.subdivide_edges(bm, edges=band, cuts=cuts, use_grid_fill=True, smooth=0)
    bm.verts.index_update()
    if rex:
        heights, knots = [328, 370, 399, 440, 470], [0, 6, 12, 18, 24]
        wave = [0,3,7,5,0,2,0,4,8,10,7,3,0,3,8,9,6,3,0,-1,4,7,5,2,0]
        shift = [0,-3,-6,-3,1,0,0,-2,-4,-1,0,1,0,-2,-4,-1,0,1,0,-2,-4,-1,0,1,0]
    else:
        # Two longer locks grow out of each shoulder. Their back edges
        # share the shape keys and can never be exposed by a head turn.
        heights, knots = [340, 372, 401, 444], [0, 3, 6, 9]
        wave = [0,9,15,0,5,0,0,12,23,0]
        shift = [0,1,4,0,-1,1,0,1,3,0]
    station = np.arange(len(wave))
    for v in list(bm.verts)[original:]:
        x, y, z = v.co
        side = 1 if x > 0 else -1
        t = np.interp(976-400*z, heights, knots)
        amount = np.interp(t, station, wave)
        lift = np.interp(t, station, shift)
        if rex:
            factors = .53+.47*np.exp(-((y*400+68)/46)**2)
        else:
            factors = .326+.674*np.exp(-((y*400+44)/51)**2)
            factors *= {'maine': 1.14, 'ragdoll': 1., 'linuGold': .84}[breed]
        dx = side*factors*amount/400
        dy = -factors*amount/(1750 if rex else 980)
        dz = -factors*lift/400
        v.co.x += dx
        v.co.y += dy
        v.co.z += dz
        for layer in layers:
            v[layer].x += dx
            v[layer].y += dy
            v[layer].z += dz

    finish_shoulders(ob, bm, original, cuts)


def finish_shoulders(ob, bm, original, cuts):
    # At each outer column, fan the new segments onto the two opposite
    # corners. An automatic cut could join three collinear UVs.
    size = 4+cuts
    sides = [f for f in bm.faces if len(f.verts) == size and any(v.index >= original for v in f.verts)]
    spans = [(8,0,1), (8,1,2), (8,2,3), (8,3,7), (7,3,4), (7,4,5), (7,5,6)]
    if cuts == 2:
        spans = [(5,0,1), (5,1,4), (4,1,2), (4,2,3)]
    for polygon in sides:
        loops = list(polygon.loops)
        first = next(i for i, edge in enumerate(loops)
                     if edge.vert.index < original <= loops[(i+1)%size].vert.index)
        loops = loops[first:]+loops[:first]
        for ids in spans:
            triangle = bm.faces.new([loops[i].vert for i in ids], polygon)
            for loop, i in zip(triangle.loops, ids):
                loop.copy_from(loops[i])
        bm.faces.remove(polygon)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def join_neck(ob):
    """Taper the influence of the skull into the chest over three neck rings."""
    head = ob.vertex_groups.get('Head') or ob.vertex_groups.new(name='Head')
    for i, influence in enumerate((.93, .47, .13)):
        for v in ob.data.vertices[i*16:i*16+16]:
            for g in v.groups:
                ob.vertex_groups[g.group].add([v.index], g.weight*(1-influence), 'REPLACE')
            head.add([v.index], influence, 'REPLACE')


def sculpt_body(ob, breed, style):
    blocks = ob.data.shape_keys.key_blocks
    original = coords(blocks['Basis'])
    x, y, z = original.T
    h = 976-400*z
    depth = -400*y
    arm = np.zeros(len(x))
    for f in ob.data.polygons:
        if ob.data.attributes['coat_panel'].data[f.index].value in (1, 2):
            arm[list(f.vertices)] = 1
    arm *= smooth(520, 679, h)
    torso = (1-arm)*smooth(389, 493, h)
    thigh = smooth(516, 710, h)
    t = style.body
    side = np.sign(x)
    ax = np.abs(x)
    # Protect the neckwear band and the part of the hock seated on the pad.
    bulk = np.interp(h, [390, 501, 627, 742, 829, 952], [1, t.breast, t.flank, t.hip, t.hip, 1])
    dx = x*(bulk-1)*torso
    dy = (y-.11)*(t.depth-1)*torso*(1-smooth(674, 896, h))
    dx += np.sign(x)*.021*(t.hip-1)*thigh
    center = np.where(x < 0, -.19, .132)+side*.071*(1-smooth(694, 870, h))
    wrist = np.interp(h, [665, 739, 850, 903, 941], [.15, .187, .261, .312, .368])
    scale = np.interp(h, [647, 794, 864, 929, 965, 975], [t.arm, t.arm, t.arm, t.paw, t.paw, 1.])
    dx += arm*(x-center)*(scale-1)
    dy += arm*(y+wrist)*(scale-1)
    levels = [323, 340, 370, 399, 440, 470, 481, 525, 580]
    rest = np.interp(h, levels, [131, 156, 172, 183, 206, 211, 215, 215, 192])
    shaped = np.interp(h, levels, WITHERS[breed])
    mass = (1-smooth(520, 658, h))*smooth(276, 323, h)
    dx += (x*(shaped/rest-1)-dx)*mass
    tuck = np.clip(1-shaped/rest, -.07, .58)
    dy -= (y+.236)*tuck*mass*.74
    # Sculpt a tapering mantle over both shoulder blades. The loose tufts
    # stay above the foreleg and do not rotate with a raised paw.
    ruff = smooth(369, 450, h)*(1-smooth(538, 622, h))*smooth(.217, .454, ax)
    lock = .34+.54*np.cos((h-412)*.068+depth*.017)
    dx += side*t.ruff/870*ruff*lock
    dz = -ruff*t.ruff/1670*(1-lock)
    if breed in ('maine', 'ragdoll', 'linuGold'):
        # The low shoulder ring turns back inwards directly below each
        # outward stroke. Keep the underside of the arm on the welded skin.
        contour = [0, 5, 3, -4, 12, -3, 8, -6] if breed == 'linuGold' else [0, 0, 0, -8, 2, 0, 3, -4]
        edge = np.interp(h, [333, 370, 399, 440, 470, 481, 525, 581], contour)
        margin = smooth(.25, .45, ax)*(1-smooth(542, 602, h))
        strength = .64 if breed == 'linuGold' else 1.
        dx += side*edge*margin*strength/400
        dz -= .43*edge*margin*strength/400
        dy -= (14 if breed == 'maine' else 11)*smooth(76, 151, depth)*(1-smooth(400, 514, h))/400

    if breed in ('maine', 'ragdoll'):
        # Long bibs overlap the shoulder and fall into a V at the sternum.
        strand = smooth(397, 489, h)*(1-smooth(546, 661, h))
        centerline = 1-smooth(.08, .46, ax)
        front = smooth(38, 111, depth)
        dy -= strand*front*(.027+.024*centerline)
        dz -= strand*front*(.015+.023*centerline)
        taper = smooth(426, 560, h)*(1-smooth(594, 687, h))
        breast = (1-smooth(.08, .35, ax))*smooth(8, 87, depth)
        tuft = np.exp(-(ax/.14)**2)
        dy -= taper*(.044*breast+.032*tuft*smooth(11, 54, depth))
        dz -= taper*(.012*breast+.059*tuft*smooth(11, 54, depth))
        # Carry the soft shoulder edge down into the outer forearm.
        sweep = arm*smooth(578, 691, h)*(1-smooth(739, 902, h))
        dx += side*sweep*smooth(.18, .37, ax)*(.046 if breed == 'ragdoll' else .021)

    # Pull a little more nape under the jaw, so a long, narrow neck stays
    # continuously attached when the chin lifts.
    dz += np.maximum(0., tuck)*.105*(1-smooth(305, 376, h))
    if breed == 'siamese':
        # Tuck the upper ring inside the wedge as it turns. Round off
        # the visible join between the narrower neck and the shoulder.
        support = 1.-smooth(300, 366, h)
        dz += .064*support
        dy -= .017*support
    if breed == 'devon':
        support = 1.-smooth(308, 353, h)
        dz += support*.065
        dy -= support*.028
        wave = np.sin(.111*h+.023*depth)*np.cos(.046*depth+27*x)
        # Fade a curl before the tiny rings closing the seat. A full
        # wave there can turn the last pair of quads inside out.
        waves = torso*(1-smooth(795, 874, h))
        # Keep the hidden fold behind the wrists smooth. A full curl
        # is wider than the spacing between the inner two columns here.
        waves *= 1-smooth(658, 754, h)*(1-smooth(.21, .33, ax))*smooth(-83, -24, depth)
        dx += side*.022*wave*waves
        dy += .016*np.sin(.132*h+13*x)*waves
    if breed in ('devon', 'linuBrown'):
        back = 1.-smooth(14, 130, depth)
        cap = 1.-smooth(300, 339, h)
        dz += cap*(.033+.035*back)
        dy -= cap*(.003+.078*back)
    shift = np.column_stack((dx, dy, dz))
    for block in blocks:
        weight = 1
        if block.name in {'Loaf', 'SideRest', 'BoardRest'}:
            # Fullness belongs to the ribs and the hip, with a softer
            # transition into the forearm, bib and underside of the paw.
            guard = smooth(67, 134, depth)*(1-smooth(.255, .518, ax))
            freedom = smooth(320, 448, h)*(1-smooth(849, 967, h))*(1-guard)*(1-arm)
            weight = (.46+.54*freedom)[:, None]
            if breed in ('maine', 'ragdoll'):
                # The breast rests on the forearms. Settle the long
                # hair against the ribs, clear of the folding wrists.
                fold = smooth(65, 140, depth)*(1-smooth(559, 639, h))
                weight *= (1-.86*fold)[:, None]
        write(block, coords(block)+shift*weight)
    ob.data.vertices.foreach_set('co', (original+shift).astype('f').ravel())
    ob.data.update()
    if breed in ('maine', 'ragdoll'):
        chest_locks(ob, breed)
    elif breed in ('devon', 'linuGold'):
        curl_shoulders(ob, breed)


def fit_coat(ob, breed):
    """Fit the completed silhouette before reweighting the neck seam."""
    volume_fit(ob, breed)
    if breed in ('devon', 'linuBrown'):
        join_neck(ob)


def sculpt_hind_paw(ob, style):
    verts = np.array([v.co[:] for v in ob.data.vertices])
    center = np.mean(verts[:, 0])
    shoulder = smooth(0, .064, verts[:, 2])
    verts[:, 0] += (verts[:, 0]-center)*(style.body.paw-1)*shoulder
    # Turn the toes in under the slimmer hocks, keeping the heel and
    # plantar plane fixed through the step, tuck and turnaround.
    lean = 1-smooth(.797, .952, style.body.hip)
    verts[:, 0] -= np.sign(center)*.048*lean*(1-smooth(.265,.475,verts[:,1]))
    verts[:, 1] += (verts[:, 1]-.105)*(style.body.paw-1)*shoulder*.5
    ob.data.vertices.foreach_set('co', verts.astype('f').ravel())
    ob.data.update()


def round_tip(rings, shaped, widths, plume):
    # Use the same taper when the tail uncurls behind a reclining cat.
    # Sample by distance along the last bend, leaving the contact disc in
    # place. Measuring from ring 16 in a straight line flattens that bend.
    center = rings.mean(axis=1)
    radius = rings-center[:, None]
    length = np.linalg.norm(radius, axis=2)
    start = length[16]*widths[16]
    reach = start.mean()*(1.32 if plume else 1.14)
    curve = center[13:]
    arc = np.r_[0., np.cumsum(np.linalg.norm(np.diff(curve, axis=0), axis=1))]

    def sample(u):
        return np.array([np.interp(u, arc, c) for c in curve.T])

    # Spread out a long interval before the cap, especially on fine tails.
    levels = (.538, .153)
    gap = np.linalg.norm(sample(arc[-1]-reach*levels[0])-center[16])
    slide = np.clip(gap-.119, 0., .113)
    for i in range(14, 17):
        shaped[i] += sample(arc[i-13]+slide*smooth(13, 17, i))-center[i]
    for index, t in enumerate(levels, start=17):
        # Adjust the radius of each arc instead of inflating its inside
        # as the compression of the curl eases out at the very end.
        mid = sample(arc[-1]-reach*t)
        r = (start*.82+start.mean()*.18)*np.sqrt(1-(1-t)**2)
        shaped[index] = mid+radius[index]*(r/length[index])[:, None]


def plume_locks(ob, breed):
    """Shape the guard hairs on the outside of the brush on the same skin."""
    import bmesh

    # Ring, longitude, (height, sweep) on the shaft, then the same
    # pair for the seated curl. Sweep is in ring intervals. Overhangs
    # pull in as the tail lands, so a lock cannot snag the next ring.
    back = breed == 'maine'
    if back:
        brush = (
            (9, 8, .144, -.083, .169, -.15), (11, 8, .175, -.263, .134, -.39),
            (13, 9, .248, -.23, .158, -.40), (15, 8, .207, -.32, .102, -.51),
            (10, 10, .117, -.044, .154, -.14), (12, 7, .20, -.23, .21, -.47),
            (14, 11, .20, -.23, .186, -.36), (16, 9, .19, .995, .095, .49))
    else:
        brush = (
            (9, 8, .149, 1.24, .158, 1.42), (11, 8, .238, 1.39, .207, 1.38),
            (13, 9, .21, 1.07, .22, 1.102), (15, 9, .315, 1.31, .164, 1.14),
            (10, 10, .21, 1.14, .20, 1.32), (12, 7, .18, 1.14, .19, 1.38),
            (16, 8, .21, .995, .15, 1.04))
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    bm.verts.ensure_lookup_table()
    deform = bm.verts.layers.deform.active
    tex = bm.loops.layers.uv.active
    targets = [(bm.faces[ring*12+angle], ring, angle, *profile)
               for ring, angle, *profile in brush]
    blocks = {key.name: coords(key).reshape(-1, 12, 3) for key in ob.data.shape_keys.key_blocks}
    for face, ring, angle, height, sweep, crest, curl in targets:
        # The tips follow the painted strip as they swing over the shaft.
        strip = [loop[tex].uv.y for loop in face.loops]
        v = bmesh.ops.poke(bm, faces=[face], center_mode='MEAN')['verts'][0]
        bm.verts.ensure_lookup_table()
        w0, w1 = [bm.verts[i*12][deform] for i in [ring, ring+1]]
        support = .16 if sweep < 0 else .82
        for loop in v.link_loops:
            loop[tex].uv.y = (1-support)*max(strip)+support*min(strip)
        for g in set(w0.keys()) | set(w1.keys()):
            v[deform][g] = (1-support)*w0.get(g, 0.)+support*w1.get(g, 0.)
        for name, rings in blocks.items():
            a = rings[ring:ring+2]
            mid = a.mean(1)
            rim = a[:, [angle, (angle+1)%12]].mean(1)
            if name == 'Coil':
                length, tilt = crest, curl
            elif name in ('Tap', 'ShortTap') and ring <= 13:
                length, amount = 1.14*height, .78 if ring == 13 else .94
                if ring == 10:
                    length = (2.38 if back else 1.66)*height
                elif ring == 9 and back:
                    length, amount = .76*height, .42
                # Shorten the overhang as the brush rolls away from a
                # neighbouring key. These locks face in opposite directions.
                if (back and ring in (10, 11)) or (not back and ring == 9):
                    amount = .65
                tilt = support+amount*(sweep-support)
            elif name in ('Tap', 'ShortTap') and not back and ring == 15:
                length, tilt = .022, support
            elif name == 'Plume':
                # At minimum volume the skin slides back under the guard
                # hair as the tapped tail begins to curl again.
                if not back and ring == 15:
                    # This lock bridges the last joint of the Ragdoll.
                    length, tilt = .21*height, support+.14*(sweep-support)
                else:
                    length, tilt = .29*height, support+.038*(sweep-support)
            elif name in ('Basis', 'Reach'):
                length, tilt = .32*height, support
            else:
                length, tilt = .25*height, support
                if ring==11 and not back:
                    tilt = .55
            tips = rim+length*(rim-mid)
            p = tips[0]*(1-tilt)+tips[1]*tilt
            v[bm.verts.layers.shape[name]] = p
            if name == 'Basis':
                v.co = p
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def shape_coil(shaped, breed):
    """Distribute the bend over the rings above the desk-contact arc.

    These are local XYZ offsets in portrait units (400 per Blender unit)
    on the Coil key. Both ends, the skeleton and tap targets stay fixed.
    """
    if breed in ('ragdoll', 'maine', 'linuBrown', 'linuGold'):
        # Spread the weight of the resting arc lengthwise across the
        # desk. Let the first bend turn behind the hock and lift the
        # thicker plume over a broad curve instead of a single ring.
        rest = [(-1, -6, -1), (-2, -14, -10), (-2, -11, 0), (-2, 1, -3),
                (-2, 14, -7), (-2, 17, -6), (-1, 12, -3), (0, 4, 0)]
        shaped[3:11] += np.array(rest)[:, None, :]/400
        shaped[3:9] += .16*(shaped[2:8]+shaped[4:10]-2*shaped[3:9])
        if breed == 'ragdoll':
            # Settle the long underside of the brush across three
            # adjoining meridians on the desk.
            contact = np.array([-4., 0., -6., 3.])
            shaped[4:8, 8:11, 2] += contact[:, None]*[.48, 1., .64]/400
    if breed in ('white', 'tuxedo'):
        x = [-2, -7, -11, -12, -6, -3, 1, 2, 2, 1, 0]
        y = [1, 2, 2, 0, -4, -3, -3, -4, -3, -1, 0]
        z = [1, 2, 8, 9, 8, 6, 5, 4, 3, 1, 0]
    elif breed == 'siamese':
        x = [-2, -7, -13, -13, -5, 0, 3, 4, 3, 1, 0]
        y = [1, 2, 3, 1, -2, -2, -1, 0, 2, 3, 3]
        z = [1, 4, 9, 8, 4, 2, 0, -2, -3, -1, 0]
    elif breed in ('golden', 'shaded'):
        x = [-2, -5, -10, -18, -25, -21, -13, -6, -2, 0, 0]
        y = [1, 2, 3, 5, 5, 6, 5, 3, 1, 0, 0]
        z = [-1, -1, 1, 0, -2, -5, -5, -3, -1, 0, 0]
    elif breed == 'ragdoll':
        x = [-1, -2, -3, -11, -21, -23, -20, -18, -15, -10, -5]
        y = [1, 1, 2, 4, 7, 8, 7, 6, 5, 3, 1]
        z = [0, -1, -2, -1, -4, -7, -6, -4, -2, -1, 1]
    elif breed == 'maine':
        x = [-3, -7, -10, -15, -21, -19, -16, -12, -8, -5, -2]
        y = [1, 2, 4, 7, 10, 12, 11, 9, 7, 4, 2]
        z = [-1, -2, -4, -8, -15, -19, -17, -13, -9, -5, -2]
    else:
        return
    shaped[5:16] += np.column_stack((x, y, z))[:, None, :]/400
    # Stagger the two outer meridians to round off the silhouette between
    # cross sections. For the long coats they also support the swept locks.
    if breed in ('white', 'siamese', 'tuxedo', 'golden', 'shaded'):
        if breed in ('golden', 'shaded'):
            stagger = (
                (14, -4, 0), (26, -8, 1), (28, -8, 7), (18, -12, 17),
                (3, -15, 22), (-7, -9, 15), (-6, -3, 5))
        else:
            stagger = (
                (9, -4, 2), (17, -7, 8), (11, -8, 13), (6, -11, 15),
                (-3, -11, 18), (-8, -6, 12), (-5, -2, 4))
        shaped[6:13, 8] += np.asarray(stagger)/400
        edge = {
            'white': ([-1, 0, 1, 1, 1, 0, 0, 2], [-4, -4, -3, -2, -2, 2, 1, 1]),
            'siamese': ([0, 2, 4, 2, 2, -1, 0, 2], [-4, -4, -3, -2, -2, 2, 2, 1]),
            'tuxedo': ([-2, -2, -1, 0, 1, 0, 0, 1], [-2, -2, -3, -3, -2, 3, 3, 2]),
            'golden': ([-1, 2, 1, 1, 1, 0, -1, 0], [-7, -8, -4, -4, -3, 3, 6, 4]),
            'shaded': ([0, 4, 6, 3, 2, 0, -1, 1], [-7, -9, -5, -3, -3, 4, 6, 3]),
        }
        shaped[7:15, 9, (0, 2)] += np.array(edge[breed]).T/400
    elif breed == 'ragdoll':
        shaped[8:17, 8] += np.array((
            (7, -3, 2), (4, -3, 6), (1, 3, -4), (5, 2, -3),
            (-7, 5, -6), (-5, 2, -2), (-5, 1, -1), (-11, 1, 4),
            (-11, 1, 5)))/400
        shaped[8:17, 9] += np.array((
            (-4, 1, 1), (-4, 2, -2), (-1, 9, -16), (13, 9, -20),
            (19, 9, -26), (8, 4, -9), (-3, 4, -7), (-8, -1, 3),
            (-8, 4, -3)))/400
    else:
        shaped[8:17, 8] += np.array((
            (5, -1, 4), (-1, 1, -1), (-4, 0, 4), (6, -3, 6),
            (-2, 4, -5), (3, 1, 0), (0, -1, 3), (0, -4, 11),
            (-5, -1, 4)))/400
        shaped[8:17, 9] += np.array((
            (-3, 0, 4), (-6, 2, -4), (-10, 7, -11), (10, 7, -20),
            (-4, 1, 1), (6, 0, -3), (7, 2, -6), (-2, -5, 10),
            (0, 0, 1)))/400


def comb_curl(shaped, r):
    """Round the resting plume between the hock and the contact disc."""
    w = (.23*smooth(4, 10, r)*(1-smooth(15, 19, r)))[..., None]
    for _ in range(3):
        shaped += w*(np.roll(shaped, 1, 0)+np.roll(shaped, -1, 0)-2*shaped)
    # Recover the fullness and height lost to smoothing the outer curve.
    shaped += (shaped-shaped.mean(1, keepdims=True))*.33*w
    shaped[..., 2] += .071*smooth(5, 14, r)*(1-smooth(15, 19, r))
    # Align the last sections with the bend so a long tip stays round.
    mid = shaped.mean(1, keepdims=True)
    axis = np.gradient(mid, axis=0)
    axis /= np.linalg.norm(axis, axis=2, keepdims=True)
    skew = ((shaped-mid)*axis).sum(axis=2, keepdims=True)
    shaped -= .60*smooth(9, 13, r)[..., None]*skew*axis


def plume_offset(shaped, pose):
    """Keep the long guard hairs rounded as they turn from shaft to tip."""
    r = np.arange(len(shaped))[:, None, None]
    mid = shaped.mean(1, keepdims=True)
    rim = shaped-mid
    full = smooth(5., 8., r)*(1-smooth(15., 19., r))
    # Use a cross section that follows the coil. The two opposite
    # meridians carry the painted edge and the raised guard hairs.
    width = shaped[:, 9:10]-shaped[:, 3:4]
    rise = shaped[:, :1]-shaped[:, 6:7]
    width /= np.linalg.norm(width, axis=2, keepdims=True)
    rise /= np.linalg.norm(rise, axis=2, keepdims=True)
    flat = (rim*width).sum(axis=2, keepdims=True)
    high = (rim*rise).sum(axis=2, keepdims=True)
    if pose in ('Loaf', 'SideRest'):
        # Brush the fur up against the flank and spread it over the
        # outer bend, clear of the floor and the folded thigh.
        squeeze = smooth(3., 6., r)*(1-smooth(8., 11., r))
        offset = .13*full*rim
        if pose == 'Loaf':
            base = smooth(.5, 3., r)*(1-smooth(4., 7., r))
            offset += .216*base*rim
            offset += .057*base*high*rise
            offset += .115*squeeze*(high+.257)*rise
            offset -= (.326*squeeze+.111*base)*flat*width
            offset -= .112*squeeze*np.maximum(0, flat)*width
            # The hock starts to rotate before the outer curl opens
            # on wake. Turn the inner fur out from the preceding ring.
            tuck = smooth(5.5, 9., r)*(1-smooth(13., 16., r))
            offset -= .225*tuck*np.minimum(0, flat)*width
            # The pile pressed down by the cheek spreads along the
            # free edge, away from the tucked paw and the desktop.
            fan = smooth(6.75, 11., r)*(1-smooth(13., 16.5, r))
            offset += .30*fan*np.maximum(0, flat)*width
            # Flatten the underside where the long locks meet the desk.
            # This lets the distal joint settle down beside the cheek.
            support = smooth(6., 8., r)*(1-smooth(12., 15., r))
            offset += .018*support*rise
            cheek = .186*full*smooth(9., 13., r)
            cheek += .182*smooth(13., 15., r)*(1-smooth(16., 18., r))
            offset -= cheek*np.maximum(0, high)*rise
        else:
            offset += .24*squeeze*(high+.205)*rise
            offset -= .25*squeeze*flat*width
            end = smooth(13., 15., r)*(1-smooth(16., 18., r))
            offset -= .115*end*np.minimum(0, flat)*width
    else:
        # A 16.5% wider brush through the middle of the curl. Ease the
        # coat back to the existing tip before it touches the spacebar.
        along = .009*full*rim
        brush = .156*full*flat*width
        if pose == 'BoardRest':
            arch = smooth(4., 7., r)*(1-smooth(9., 12., r))
            # The straighter section behind the keyboard needs less
            # flare than the seated curl.
            brush -= .082*full*flat*width
            brush -= .21*arch*np.minimum(0, flat)*width
            along += .045*arch*high*rise
        offset = along+brush
        if pose == 'Coil':
            # Round the change of tangent at the third tail joint. Move
            # whole rings in portrait units, retaining their cross section.
            bend = [(-1, -1, 0), (-3, -1, 1), (-15, -6, 3), (-6, -2, -3), (-1, 0, -1)]
            offset[7:12] += np.array(bend)[:, None, :]/400
    return offset


def sculpt_tail(ob, breed, style):
    tail = style.tail
    plume = breed in BRUSH_GUIDES
    blocks = ob.data.shape_keys.key_blocks
    for key in blocks:
        rings = coords(key).reshape(-1, 12, 3)
        centers = rings.mean(1, keepdims=True)
        t = np.linspace(0, 1, len(rings))[:, None]
        free = key.name in ('Basis', 'Plume')
        tap = key.name in ('Tap', 'ShortTap')
        coil = key.name == 'Coil'
        gain = .12 if tap else .71 if free and plume else 1.
        radius = np.interp(t, [0, .18, .46, .75, .88, 1],
                           [1, tail.root, tail.brush, tail.brush, tail.tip, 1])
        arc = smooth(.12, .58, t)*(1-smooth(.74, 1, t))
        phase = np.arange(12)[None]/12*TAU
        tuft = {'ragdoll': .075, 'maine': .111, 'linuGold': .043, 'devon': .061}.get(breed, 0)
        fur = tuft*arc*np.cos(phase*3-37*t-.8)
        # The visible edge of the plume fans outward. On the other half
        # of the cross section the fur compresses through the tight bend.
        # The coil's actual curvature is applied by the live tail joints.
        inner = smooth(-.61, .45, np.sin(phase-.105))
        fold = smooth(.28, .48, t)*(1 if coil else 1-smooth(.80, .982, t))*inner
        width = 1+gain*(radius-1+fur)
        if plume:
            width = width*(1-fold)+(1.033 if coil else .967)*fold
            # Flatten only the rear-facing lock at the hock as the
            # proximal joint swings past the thigh during a desk tap.
            tucked = smooth(.36, .85, np.cos(phase-2.22))
            socket = smooth(.021, .107, t)*(1-smooth(.18, .32, t))*tucked
            width = width*(1-socket)+.853*socket
        if key.name == 'Plume' and breed not in ('white', 'siamese', 'devon'):
            # Keep the full volume slider along the outside of the brush.
            # The inner fur compresses where the distal joints flex, or
            # it folds through a neighbouring ring during a flick.
            volume = .5*smooth(0., .18, t)*(1-smooth(.78, 1., t))
            contact = np.maximum(socket, fold) if plume else fold
            width /= 1+volume*contact
            if plume:
                press = smooth(.46, .9, np.sin(phase+.28))
                tail_end = smooth(.68, .92, t)*smooth(.3, .95, np.cos(phase-.17))
                width /= 1+.39*volume*np.maximum(press, tail_end)
        if plume and tap:
            # The same shaft twists outward between the hip and the space
            # bar. Fan the guard hairs over its back without widening the
            # contact surface at the keyboard or the underside of the curl.
            top = np.array([1.4, 1.25, 1.30, 1.24, 1.06, .64, -.62, -1.12, -1.36, -1.80, -2.23, -2.95])
            brush = np.array([.04, .20, .52, .84, 1.45, 1.83, 1.49, 1.26, 1.12, .88, .51, .15])
            dorsal = smooth(-.20, .76, np.cos(phase-top[:, None]*TAU/12))
            dorsal[:5, 8:11] = 0.
            dorsal[3, 1] *= .86
            dorsal[4, 1] *= .90
            dorsal[np.arange(5, 8), [0, 11, 11]] += [.20, .10, .13]
            # Roll the long outer guard hairs over the bend between
            # the sixth and seventh rings without thinning the brush.
            dorsal[2, 0] *= .68
            dorsal[3:5, 11] *= [.55, .77]
            hem = np.array([.28, .38, .53, .50, .30])[:, None]
            across = np.array([7.2, 6.8, 6.1, 5.5, 5.2])[:, None]
            width[8:13] += hem*smooth(.16, .92, np.cos(phase-across*TAU/12))
            dorsal[2:5, 3:6] *= .45
            dorsal[5:8, 2:5] *= .37
            dorsal[5:7, 1] *= .48
            dorsal[8:11, 0:3] *= .68
            width[3:15] += (.93 if breed == 'ragdoll' else 1.08)*brush[:, None]*dorsal
        if not tap and not free:
            low = smooth(.12, .27, t)*(1-smooth(.28, .42, t))
            width = width*(1-low)+np.minimum(width, 1.32)*low
        if key.name in ('Loaf','SideRest'):
            folded = smooth(.42, .93, np.sin(phase+.19))*smooth(.10,.21,t)*(1-smooth(.55,.67,t))
            width /= 1+.14*folded
            if breed == 'ragdoll':
                # The Ragdoll's lower ruff fills the space inside the
                # tail sweep. Lay the fur flat against the outer hock.
                hock = smooth(4, 6.5, t*19)*(1-smooth(7, 9, t*19))
                width /= 1+.29*hock*folded
            if key.name=='SideRest' and plume:
                shaped_back = smooth(.12,.29,t)*(1-smooth(.39,.52,t))
                width /= 1+.136*shaped_back*smooth(.32,.91,np.sin(phase+.13))
        if not tap and not free and plume:
            # Keep the low outer hairs clear on the first frame of the
            # desk swipe, when the support rotation starts to release.
            hock = np.exp(-((t-.301)/.059)**2)*smooth(.64, .97, -np.sin(phase))
            width -= .059*hock
            scallop = np.array([.52, .1, .79, .08, .88, -.06, .97, .14, .37])
            width[8:17] += .142*scallop[:, None]*smooth(.43, .95, -np.sin(phase))
            if breed == 'maine':
                comb = [.1, -.8, .7, -.8, .7, -.8, .8, -.6, .45]
            else:
                comb = [.1, .6, -.6, .6, -.6, .5, .4, -.4, .6]
            width[8:17] += .073*np.array(comb)[:, None]*smooth(.67, .97, -np.sin(phase))
        # A small offset over the full free arc keeps the uncurled pose
        # individual while preserving its shaped tangent at both ends.
        shaped = centers + (rings-centers)*width[..., None]
        if not tap and not free:
            round_tip(rings, shaped, width, plume)
            if coil:
                shape_coil(shaped, breed)
            if plume:
                # Comb the last four sections toward the fixed tip.
                falloff = np.array([.048, .132, .285, .23])
                under = .54+.46*smooth(-.54, .64, np.sin(phase))
                shaped[15:19] += (centers[15:19]-shaped[15:19])*(falloff[:, None]*under)[..., None]
                # Broaden the outer arc, far from the hock and the support
                # contact. Keep the inside bend short as the tip rolls in.
                r = np.arange(len(shaped))[:, None]
                crest = smooth(6., 10., r)*(1-smooth(14., 19., r))
                comb = smooth(-.58, .80, -np.sin(phase+.12))
                boost = .40 if breed == 'ragdoll' else .26
                if not coil:
                    boost = .17 if breed == 'ragdoll' else .23
                width = boost*crest*(.18+.82*comb)
                shaped += (shaped-shaped.mean(1, keepdims=True))*width[..., None]
                if coil:
                    comb_curl(shaped, r)
            shaped[-1] = rings[-1]
        if key.name in ('Loaf','SideRest','BoardRest','Crouch','Reach'):
            # Brush the tip back slightly on cats with a tighter curl.
            if breed in ('golden','grey','shaded','silver','siamese','devon','tuxedo','white'):
                gain = .954 if key.name in ('Loaf','SideRest') else .976
                shaped += (shaped-centers)*(gain-1)
        if free:
            falloff = .093*np.sin(t*np.pi)**2
            shaped += np.array([tail.spread, -tail.sweep, tail.lift])/400*falloff[..., None]
        if tap:
            shaped += (rings-shaped)*smooth(.48, .76, t)[..., None]
            if plume:
                # Tuck the inner coat around the thigh while the opposite
                # paw leans over the space bar. The outside still fans out.
                # Offsets follow the twist of each section, in portrait units.
                unit = (1. if breed == 'maine' else .92)/400
                shaped[3:5, 4:7] += np.array([-2, 3, -1])/400
                shaped[6, 3] += unit*np.array([5, 1, -3])
                shaped[7, 1:5] += unit*np.array(((10, 19, 0), (25, 42, -11), (22, -2, -17), (7, -1, -3)))
                shaped[8, 1:4] += unit*np.array(((22, 4, -6), (34, -6, -14), (14, -6, -9)))
                shaped[9, [11, 0, 1, 2, 3]] += unit*np.array((
                    (10, 11, 0), (31, -18, -2), (34, -20, -6), (15, -15, -2), (4, -3, -1)))
                shaped[10, [11, 0, 1, 2]] += unit*np.array((
                    (1, 5, 0), (31, -32, 5), (31, -34, 1), (9, -9, 0)))
                shaped[11, :2] += unit*np.array(((8, -10, 0), (10, -10, 3)))
        if plume and not tap:
            if key.name == 'Plume':
                # The custom size key is additive over Basis. Reserve room
                # for the working forearm at the largest slider setting.
                shaped += .18*base_brush
                # Plume also runs in reverse for a narrow custom tail.
                # An inward offset here would expand the inner bend as
                # the tip curls back from Space, folding the fur over itself.
                basis = coords(blocks['Basis']).reshape(-1, 12, 3)
                normal = basis-basis.mean(1, keepdims=True)
                normal /= np.maximum(np.linalg.norm(normal, axis=2, keepdims=True), 1e-8)
                inward = np.maximum(0., ((basis-shaped)*normal).sum(axis=2))
                arch = smooth(10., 13., 19*t)*(1-smooth(16., 18., 19*t))
                shaped += normal*(.76*inward*arch*smooth(.10, .80, np.sin(phase)))[..., None]
            else:
                offset = plume_offset(shaped, key.name)
                if key.name == 'Basis':
                    base_brush = offset
                shaped += offset
                if coil:
                    # Ease into a soft upturn before the tip. Move
                    # whole rings, keeping their radii and the end cap.
                    shaped[14:19, :, 2] -= np.array([1., 4., 7., 7., 3.])[:, None]/400
                    # Give the long fur a round crown under the swept tips.
                    # Keep the inside of the bend and the contact cap fixed.
                    rise = ([.009, .018, .032, .036, .026, .014] if breed == 'maine'
                            else [.010, .031, .07, .143, .105, .044])
                    curl = shaped[12:18]
                    rim = curl-curl.mean(1, keepdims=True)
                    brush = smooth(.33, 1., -np.sin(phase))
                    curl += rim*(np.array(rise)[:, None]*brush)[..., None]
        write(key, shaped)
    if breed == 'devon':
        # The fine Rex tail turns sharply at the second joint. Comb the
        # extra fur across the bend instead of down the shaft. Plume is
        # additive in both poses, so share the roll with the uncurled pose.
        basis, coil, grown = (coords(blocks[k]).reshape(-1, 12, 3)
                              for k in ('Basis', 'Coil', 'Plume'))
        for j in range(4, 17):
            rim = coil[j]-coil[j].mean(0)
            axis = np.cross(rim[0], rim[3])
            axis /= np.linalg.norm(axis)
            tuft = grown[j]-basis[j]
            phase = smooth(3, 7, j)*(1-smooth(14, 17, j))
            grown[j] -= .69*phase*np.outer(tuft@axis, axis)
        write(blocks['Plume'], grown)
    ob.data.vertices.foreach_set('co', coords(blocks['Basis']).astype('f').ravel())
    ob.data.update()
    if plume:
        plume_locks(ob, breed)


def fleck(x, y, size=1.):
    return size*(np.sin(.29*x+.07*y)+.43*np.sin(.61*x-.13*y)+.27*np.sin(1.07*x+.29*y))


def waved(x, y):
    # Pairs of short nested crescents describe the Rex's marcel waves.
    u = (x+.28*y+9*np.sin(.061*y))/48
    v = y/39+.10*np.cos(u*4)
    a = (u+.5*np.floor(v+.5)+.5) % 1-.5
    b = (v+.5) % 1-.5
    crescent = 1-smooth(.29, .39, np.hypot(a, b))
    notch = smooth(.29, .36, np.hypot(a+.093, b-.14))
    return crescent*notch


def bars(height, period, width, tip=1):
    distance = np.abs((height+period*.5) % period-period*.5)
    return (1-smooth(width-1.7, width+1.7, distance))*tip


TABBY = {'orange', 'silver', 'lihua', 'maine', 'linuBrown', 'linuGold'}
PLUSH = {'ragdoll', 'maine', 'shaded', 'devon', 'linuBrown', 'linuGold'}


def painted_ruff(ink, x, h, d, col, light):
    """Place the portrait's nested breast tufts across the welded shoulder."""
    coon = ink.name == 'maine'
    y = np.interp(h, [303, 350, 383, 425, 480, 525, 580, 620, 653, 700],
                  [286, 289, 304, 340, 384, 439, 490, 529, 553, 588] if coon else
                  [270, 275, 300, 339, 382, 429, 483, 524, 554, 581])
    # The raised sternum carries the central lock over the upper
    # sleeves. Follow that arc, leaving the two lateral locks longer.
    rise = np.interp(h, [350, 399, 455, 483, 525, 565, 620],
                     [0, 3, 9, 13, 13, 7, 0] if coon else [0, 2, 8, 13, 18, 10, 0])
    y += rise*(1-smooth(24, 144, abs(x)))
    y -= smooth(477, 595, h)*smooth(30, 90, abs(x))*(1-smooth(585, 676, h))*22
    anchor = np.interp(y, [266, 338, 432, 562], [283, 279, 269, 265])
    edge = np.interp(y, [277, 306, 336, 375, 419, 463, 512, 562],
                     [126, 130, 139, 138, 136, 138, 144, 151] if coon else
                     [147, 153, 161, 157, 151, 150, 159, 168])
    width = np.interp(h, [317, 340, 370, 399, 440, 481, 525, 580, 620, 662],
                      [121, 156, 172, 183, 206, 215, 215, 207, 191, 158])
    f = np.clip(x/width, -1., 1.)
    offset = f*edge
    weight = smooth(309, 348, h)*(1-smooth(613, 675, h))
    depth = np.interp(h, [340, 370, 399, 440, 481, 525, 580, 637],
                      [74, 59, 39, 7, -20, -39, -49, -71])
    weight *= smooth(depth-48, depth+55, d)
    coat = ink.swatch(anchor+offset, y, col, weight)
    if not coon:
        # Let the long white bib continue over the forearm instead
        # of carrying a second pointed layer from the dark flanks.
        sleeve = smooth(476, 544, h)*(1-smooth(614, 681, h))
        sleeve *= smooth(-94, 38, d)*(1-smooth(106, 202, abs(x)))
        coat = mix(coat, light, .47*sleeve*smooth(10, 63, abs(x)))
    return coat


def cat_body(ink, p, tile, x, h, d, nx, nz, nd):
    name = ink.name
    a = np.abs(x)
    # The longitudinal coordinate follows the spine down to the haunch.
    back = np.interp(h, [300, 431, 550, 700, 838, 965], [32, -12, -57, -119, -145, -97])
    fwd = d-back
    angle = np.abs(np.arctan2(a, fwd))
    fur, light, dark = p['fur'], p['light'], p['tabby']
    col = np.broadcast_to(fur, x.shape+(3,))
    fore = tile.startswith(('Axilla.', 'Foreleg.'))
    hind = tile.startswith('HindPaw.')
    sole = tile.startswith('Paw pads.')
    if hind or sole:
        col = np.broadcast_to(p['paw'], x.shape+(3,))
    else:
        frontal = 1-smooth(1.27, 1.67, angle)
        # Keep the white bib under the mandible and give the edge a stepped
        # series of locks descending from the cheek toward the sternum.
        plume = 18*np.sin(h*.095+.009*a)+fleck(h, a, 2)
        hem = np.interp(h, [303, 357, 431, 532, 616, 703, 790, 899],
                           [113, 146, 169, 147, 102, 61, 42, 13])
        if name == 'tuxedo':
            hem *= .84
        if name == 'maine':
            hem += 32
        if name == 'lihua':
            hem *= .81
        if name == 'ragdoll':
            hem += 55
        if name in PLUSH or name in ('white', 'tuxedo', 'orange'):
            hem += plume*smooth(337, 420, h)*(1-smooth(600, 731, h))
        bib = (1-smooth(hem-2.1, hem+2.1, a))*frontal
        if fore:
            bib *= 1-smooth(523, 651, h)
        if name == 'black':
            shine = (1-smooth(14, 22, np.abs(a-156-38*np.sin((h-406)*.014))))*frontal
            shine *= smooth(399, 440, h)*(1-smooth(519, 575, h))
            col = mix(col, light, .71*shine)
        elif name in ('white', 'grey'):
            fall = np.interp(h, [353, 421, 524, 641], [110, 170, 99, 0])
            if name == 'white':
                hem = fall+13*np.sin(.096*h+.25)
                ruff = (1-smooth(hem-3, hem+4, a))*smooth(374, 449, h)*(1-smooth(543, 628, h))
                inner = (1-smooth(hem-15, hem-12, a))*(1-smooth(515, 633, h))
                col = mix(col, dark, (ruff-inner).clip(0, 1)*frontal*.65)
            else:
                col = mix(col, light, .09*frontal)
        elif name == 'tuxedo':
            col = mix(col, light, bib)
        elif name == 'calico':
            col = calico(p, x, h, d)
        elif name == 'siamese':
            col = mix(col, light, .68*bib)
        elif name in ('golden', 'shaded', 'ragdoll'):
            tipped = smooth(.95, 2.99, angle)*(.67+.24*np.sin(.013*h))
            f = fleck(a-.4*h, d, .026)
            col = mix(col, dark, np.clip(tipped+f, 0, 1))
            ruff = (1-smooth(hem-20, hem+20, a))*frontal
            col = mix(col, light, .4*ruff+.60*bib)
        elif name == 'devon':
            shade = rex(a-.63*d, h)
            col = mix(col, dark, shade)
            col = mix(col, light, bib*(.95-.64*shade))
        elif name in TABBY:
            stripe = stripes(name, a, h, d, angle)
            col = mix(col, dark, stripe)
            if name == 'silver':
                col = mix(col, light, bib*.28)
            elif name == 'linuBrown':
                col = mix(col, dark, bib*(1-smooth(461, 572, h)))
                col = mix(col, light, bib*.52*smooth(426, 508, h)*(1-stripe))
            elif name == 'linuGold':
                col = mix(col, light, (.28+.56*bib)*(1-stripe)*frontal)
            else:
                col = mix(col, light, bib)
        col = mantle(col, name, p, h, d, angle)
    # Preserve the toes on the underside of the feet as well as in front.
    if fore:
        lr = -1 if tile.endswith('.R') else 1
        cx = np.interp(h, [614, 687, 780, 859, 937], [107, 102, 84, 72, 65])
        local = lr*(x+15)-cx
        sleeve = smooth(658, 719, h) if name == 'calico' else smooth(587, 666, h)
        base = np.broadcast_to(fur, x.shape+(3,))
        if name in TABBY:
            period = 61 if name not in ('lihua', 'maine') else 49
            stroke = bars(h-638-.0054*local**2-.13*d, period, 10+2*np.cos(local*.047))
            base = mix(base, dark, stroke)
        if name == 'devon':
            base = mix(base, dark, .52*rex(local+.38*d, h))
        if name in ('ragdoll', 'golden', 'shaded', 'calico'):
            base = mix(base, light, .77)
        col = mix(col, base, sleeve)
        cuff = dict(tuxedo=817, siamese=716, golden=794, shaded=803, ragdoll=693).get(name, 902)
        if name == 'siamese':
            cuff = cuff-.36*local+.08*d
        if name == 'tuxedo':
            cuff = cuff-.003*local**2
        col = mix(col, p['paw'], smooth(cuff-2, cuff+2, h))
    if not (hind or sole):
        if name not in ('maine', 'ragdoll', 'calico'):
            col = ink.chest(x, h, angle, col)
        if name == 'calico':
            # Bind the warm triangular shadow to the throat. Copying it
            # under the jaw a second time splits it as the head tilts.
            tip = np.interp(a,[0,18,56,99,130],[395,380,363,350,335])
            top = (1-smooth(tip-2,tip+3,h))*(1-smooth(.56,.86,angle))
            col = mix(col, dark, top)
        if name == 'tuxedo' and not tile.startswith('Foreleg.'):
            # The throat leans forward. Shorten the top lock at the sides
            # without shifting the painted point between the whisker pads.
            limit = 147-43*smooth(294, 321, h)
            nape = (1-smooth(317, 392, h))*(1-smooth(limit-15, limit+7, d))
            col = mix(col, fur, nape)
            # Continue the tip of the white bib down the sternum. Fading
            # the registration of black arms across a white chest leaves
            # a pair of grey smudges where those surfaces part on reach.
            tuck = smooth(485, 536, h)*(1-smooth(817, 870, h))
            tuck *= 1-smooth(.80, 1.23, angle)
            edge = np.interp(h, [480, 544, 581, 627, 688, 749, 819], [95, 62, 47, 36, 27, 23, 20])
            tip = 1-smooth(edge-2, edge+3, np.abs(x+5))
            col = mix(col, mix(fur, light, tip), tuck)
        if name == 'maine':
            # Carry the rib markings over the shoulder into the pale ruff.
            turn = .129*guard(.104*h-.022*d-2., d)
            shade = smooth(.977+turn, 1.24+turn, angle)*(1-smooth(1.91, 2.49, angle))
            shade *= smooth(314, 338, h)*(1-smooth(423, 510, h))
            tone = mix(fur, dark, .78*stripe)
            col = mix(col, tone, shade*.915)
    if tile.startswith(('Haunch.', 'Flank.', 'Torso')):
        if name in ('white', 'siamese'):
            edge = 192+.44*(h-752)+29*np.cos((h-680)*.022)
            contour = (1-smooth(edge-15, edge+9, a))*smooth(604, 713, h)*smooth(-84, 17, d)
            tint = dark if name == 'white' else wash(fur, -26.)
            # Keep blue-violet in the flank, with a softer reflection
            # between the forelegs, clear of the two wrist strokes.
            strength = .30+.39*smooth(61,118,a) if name == 'white' else .69
            col = mix(col, tint, strength*contour)
        elif name != 'calico':
            col = ink.haunch(x, h, d, col)
    if fore and name not in ('tuxedo', 'siamese', 'white', 'calico'):
        col = ink.foreleg(tile, x, h, d, col)
    if name in ('maine', 'ragdoll') and not (hind or sole):
        col = painted_ruff(ink, x, h, d, col, light)
    if hind:
        center = np.where(x < 0, -178, 153)
        front = smooth(-2, 27, d)
        t = np.clip((h-919)/52, 0, 1)
        for shift in (-20, 21):
            stroke = abs(x-center-shift+4*np.sin(t*2.4))
            width = (np.sin(t*np.pi)**.7)*2.6
            col = mix(col, p['ink'], (1-smooth(width, width+1.6, stroke))*front*smooth(0, .15, t))
    # A quiet rim on the shadow side follows the actual volume. This same
    # swatch also wraps the narrow strips joining the ribs to legs.
    shadow = 1-smooth(-.62, .18, -.38*nx+.65*nz+.56*nd)
    shine = smooth(.35, .79, -.65*nx+.72*nz+.34*nd)
    weight = smooth(39, 131, col.mean(axis=-1))
    col = wash(col, shine*(2+4*(1-weight))-shadow*(1+2*weight))
    if not sole:
        col = mix(col, dark, .125*shadow*(1-weight*.91))
    return col


def paint_body(atlas, ink, fields):
    p = atlas.palette
    for tile, (mask, args) in fields.items():
        if tile.startswith('Paw pads.'):
            def pads(u, v):
                x, z = (u-.5)*2, (v-.5)*2
                palm = np.minimum(np.hypot(x/.31, (z+.18)/.245),
                                  np.hypot((abs(x)-.19)/.17, (z+.30)/.175))
                toes = np.minimum(np.hypot(x/.16, (z-.45)/.18),
                                  np.hypot((abs(x)-.43)/.16, (z-.28)/.18))
                d = np.minimum(palm, toes)
                pad = wash(p['pad'], 13-31*smooth(.22, .97, d))
                paw = mix(p['paw'], pad, 1-smooth(.91, 1.04, d))
                return mix(paw, p['ink'], toe_ink(u, v, tile[-1], sole=True))
            atlas.add(tile, pads)
            continue
        plane = np.zeros((*mask.shape, 3))
        plane[:] = p['fur']
        plane[mask] = cat_body(ink, p, tile, *args)
        if tile.startswith('Axilla.') and ink.name in ('grey','white','shaded','calico','golden','siamese','ragdoll'):
            u, v = grid(*atlas.tiles[tile][2:])
            plane = mix(plane, p['ink'], .31*shoulder_ink(u, v, tile[-1]))
        if tile.startswith('Foreleg.'):
            u, v = grid(*atlas.tiles[tile][2:])
            plane = mix(plane, p['ink'], wrist_ink(u, v, tile[-1]))
            plane = mix(plane, p['ink'], toe_ink(u, v, tile[-1]))
        atlas.add(tile, plane)


# Each entry records the ring number and three points in the original
# portrait. The inner arc, stripe and outer curl follow the same stroke
# all the way around the moving 3D brush.
BRUSH_GUIDES = {
    'maine': [
        (4, 441, 704, 462, 724, 450, 753),
        (6, 463, 672, 490, 710, 499, 741),
        (7, 470, 646, 510, 687, 526, 727),
        (8, 477, 616, 533, 655, 551, 703),
        (9, 478, 585, 537, 620, 572, 668),
        (10, 480, 565, 531, 585, 566, 619),
        (11, 474, 546, 524, 537, 571, 546),
        (12, 468, 524, 524, 503, 574, 495),
        (13, 464, 503, 518, 479, 569, 448),
        (14, 459, 490, 504, 450, 543, 412),
        (15, 456, 479, 489, 436, 496, 403),
        (16, 453, 474, 467, 438, 466, 413),
        (17, 448, 473, 465, 448, 443, 437),
        (18, 443, 476, 456, 462, 436, 454),
        (19, 440, 476, 440, 476, 440, 476),
    ],
    'ragdoll': [
        (4, 467, 713, 467, 727, 468, 740),
        (6, 476, 670, 497, 695, 510, 714),
        (7, 477, 653, 504, 688, 523, 712),
        (8, 479, 635, 512, 661, 541, 694),
        (9, 482, 602, 525, 628, 562, 662),
        (10, 483, 574, 531, 593, 570, 613),
        (11, 482, 553, 530, 574, 574, 557),
        (12, 475, 536, 527, 537, 573, 497),
        (13, 467, 522, 517, 503, 550, 454),
        (14, 461, 515, 505, 476, 517, 432),
        (15, 456, 513, 491, 467, 489, 441),
        (16, 453, 513, 480, 474, 470, 448),
        (17, 450, 513, 469, 484, 455, 464),
        (18, 447, 513, 459, 497, 442, 478),
        (19, 444, 510, 444, 510, 444, 510),
    ]
}


# The short coats use the same landmarks as the long ones, but keep
# only the stroke values so their highlights follow the custom palette.
SHADE_GUIDES = {
    'golden': [
        (4, 463, 683, 469, 700, 461, 716),
        (6, 478, 667, 497, 684, 500, 703),
        (8, 511, 634, 532, 648, 547, 665),
        (10, 524, 607, 548, 614, 569, 620),
        (12, 529, 565, 555, 564, 580, 565),
        (14, 520, 541, 547, 517, 568, 509),
        (16, 517, 521, 523, 505, 524, 484),
        (19, 499, 515, 499, 515, 499, 515),
    ],
    'shaded': [
        (4, 447, 682, 459, 699, 454, 712),
        (6, 461, 663, 489, 676, 499, 704),
        (8, 501, 626, 526, 645, 547, 669),
        (10, 512, 595, 540, 608, 568, 620),
        (12, 515, 559, 546, 557, 573, 552),
        (14, 505, 534, 537, 510, 551, 501),
        (16, 489, 523, 503, 501, 511, 483),
        (19, 487, 513, 487, 513, 487, 513),
    ],
    'white': [
        (4, 422, 694, 434, 712, 435, 730),
        (6, 455, 681, 471, 695, 480, 706),
        (8, 480, 649, 507, 655, 518, 666),
        (10, 495, 603, 525, 614, 550, 621),
        (12, 493, 563, 521, 557, 543, 555),
        (14, 482, 530, 500, 512, 522, 504),
        (16, 458, 519, 470, 499, 468, 480),
        (19, 447, 511, 447, 511, 447, 511),
    ]
}


def paint_plume(ink, angle, v, base):
    r = v*19
    layer = None
    if ink.name in BRUSH_GUIDES:
        guide = np.array(BRUSH_GUIDES[ink.name]).T
        t = r+.26*smooth(.68, .99, -np.sin(angle))*smooth(10., 14., r)*(1-smooth(15., 17., r))
        # Draw the stripes forward over the crest, then back toward
        # the shaft. The rear of the plume shows the longer brushstroke.
        t += .54*np.cos(angle)*smooth(6, 9, r)*(1-smooth(12, 16, r))
        s = -.986*np.sin(angle+.19)
    else:
        guide = np.array(SHADE_GUIDES[ink.name]).T
        tilt = np.cos(angle+.04)*1.05-.38*np.sin(2*angle+.085*r)
        t = r+tilt*smooth(4., 8., r)*(1-smooth(14., 18., r))
        s = -.83*np.sin(angle-.09+.12*np.sin(t*.60))
        # Reject the dark flank contour where the tail passes behind it.
        cutoff, tone = {'white': (165, 248), 'golden': (119, 178), 'shaded': (146, 198)}[ink.name]
        layer = np.empty_like(ink.image)
        layer[..., :3] = ink.values[..., None]
        layer[..., 3] = ink.image[..., 3]*(ink.values > cutoff)
        base = np.full_like(base, tone)
    x0, y0, cx, cy, x1, y1 = [np.interp(t, guide[0], line) for line in guide[1:]]
    x = cx+np.where(s < 0, cx-x0, x1-cx)*s
    y = cy+np.where(s < 0, cy-y0, y1-cy)*s
    if ink.name == 'maine':
        # Avoid the gap between the two pale outer tufts of the portrait.
        hem = np.interp(y, [543, 558, 565, 574, 600], [576, 562, 552, 560, 575])
        x = np.minimum(x, hem)
    opacity = smooth(4, 6.7, r)
    # Filter across one texel of the cylindrical unwrap to avoid
    # breaking the narrow painted tips into flecks in oblique views.
    if v.ndim != 2 or np.ptp(v) == 0:
        return ink.swatch(x, y, base, opacity, layer)
    a, b = np.gradient(x)
    c, d = np.gradient(y)
    samples = [ink.swatch(x+i*a+j*b, y+i*c+j*d, base, opacity, layer)
               for i in (-.32, 0., .32) for j in (-.32, 0., .32)]
    return np.mean(samples, axis=0)


def paint_tail(atlas, name, ink):
    p = atlas.palette

    def paint(u, v):
        q = u*TAU
        shade = np.sin(q+.72-.76*v)
        col = np.broadcast_to(p['fur'], (*u.shape, 3))
        if name in BRUSH_GUIDES:
            col = paint_plume(ink, q, v, plume(p, name, q, v))
        elif name in TABBY:
            t = v+.012*np.sin(q-5*v)+.0021*np.sin(q*8+17*v)
            if name in ('linuGold', 'lihua'):
                t += .0045*np.sin(q*21+12*v)
            if name == 'linuGold':
                t += .024*guard(9*q-21*v, 62*v)
            count = {'silver': 5, 'lihua': 6, 'orange': 5}.get(name, 5)
            stroke = smooth(-.04, .11, np.cos((t-.075)*TAU*count))
            if name == 'orange':
                stroke *= 1-smooth(.89, .94, v)
            else:
                stroke = np.maximum(stroke, smooth(.902, .925, t))
            col = mix(col, p['tabby'], stroke)
        elif name == 'calico':
            t = v+.054*np.sin(q+v*9)
            col = mix(col, p['patchB'], np.maximum(smooth(.77, .79, t), 1-smooth(.23, .25, t)))
            col = mix(col, p['patchA'], smooth(.31, .33, t)*(1-smooth(.54, .56, t)))
        elif name == 'siamese':
            col = mix(col, p['tabby'], smooth(.03, .13, v))
        elif name == 'devon':
            col = mix(col, p['tabby'], rex(61*np.sin(q), 580*v)*.95)
        elif name in SHADE_GUIDES:
            # Trace the painted light and dark sweeps, using the live palette
            # for both the figure and the custom pigment masks.
            tone = paint_plume(ink, q, v, col)[..., 0]
            if name == 'white':
                dark = 1-smooth(201, 237, tone)
                light = 0.
            elif name == 'golden':
                dark = 1-smooth(140, 182, tone)
                light = .56*smooth(184, 220, tone)
            else:
                dark = .79*(1-smooth(167, 206, tone))
                light = .66*smooth(202, 232, tone)
            # Keep a small number of paint levels in both atlas and masks.
            dark = np.round(dark*6)/6
            light = np.round(light*5)/5
            col = mix(mix(col, p['tabby'], dark), p['light'], light)
            shade = np.round(shade*4)/4
        return wash(col, 7.5*shade+6*smooth(.72, .78, shade))

    atlas.add('Tail', paint)
    for cap, v in [('start', 0.), ('end', 1.)]:
        atlas.add('Tail.'+cap, lambda u, y: paint(np.arctan2(y-.5, u-.5)/TAU, v+0*u))
