"""Closed skulls, pinnae, inlaid corneas and individually tracked portrait marks."""

import math

import numpy as np
from mathutils.bvhtree import BVHTree

from .atlas import TAU, mix, smooth, wash, pigment
from . import cheeks, contours
from .coat import TABBY, fleck
from .markings import guard, rex
from .features import FEATURES, OPENINGS, filament, lip_curve

CX = 353.
STATIONS = (0., .08, .23, .4, .54, .68, .8, .9, .97, 1.)
RINGS = (0., .014, .038, .08, .14, .23, .32, .4, .465, .54, .592, .638, .68,
         .716, .745, .774, .8, .846, .90, .94, .97, .987, 1.)
SECTORS = np.array([0, .092, .213, .345, .48, .625, .806, 1.04, 1.3, math.pi*.5, 1.85, 2.14, 2.465, 2.8, math.pi])
ANGLES = np.r_[-SECTORS[:0:-1], SECTORS[:-1]]


def radial_profile(q, knots, values):
    """Shape-preserving cubic interpolation of a sculpted cross section."""
    xs, ys = np.asarray(knots), np.asarray(values)
    secant = np.diff(ys)/np.diff(xs)
    before, after = secant[:-1], secant[1:]
    rise = np.where(before*after <= 0, 0., 2*before*after/np.where(before+after == 0, 1, before+after))
    slopes = np.r_[secant[0], rise, secant[-1]]
    j = np.clip(np.searchsorted(xs, q)-1, 0, len(xs)-2)
    span = xs[j+1]-xs[j]
    t = np.clip((q-xs[j])/span, 0, 1)
    return (ys[j]+(ys[j+1]-ys[j])*t*t*(3-2*t)
            +span*t*(1-t)*(slopes[j]*(1-t)-slopes[j+1]*t))


def head_radius(t, widths):
    r = radial_profile(t, STATIONS, widths)
    t0 = np.maximum(0., np.minimum(1., t/.08))
    t1 = np.maximum(0., np.minimum(1., (1-t)/.03))
    r = np.where(t < .08, widths[0]+(widths[1]-widths[0])*np.sqrt(t0), r)
    return np.where(t > .97, widths[-1]+(widths[-2]-widths[-1])*np.sqrt(t1), r)


def mesh_points(x, y, d):
    return np.column_stack(((x-350)/400, -d/400, (976-y)/400))


def morph(obj, name, xyz):
    key = obj.shape_key_add(name=name, from_mix=False)
    key.value = 0.
    if name == 'EyeSize':
        key.slider_min = -1.
    key.data.foreach_set('co', np.asarray(xyz, 'f').ravel())


def strip_faces(rows, sides, flip=False):
    faces = []
    for j in range(rows-1):
        for i in range(sides):
            a, b = j*sides+i, j*sides+(i+1) % sides
            face = [a, a+sides, b+sides, b]
            faces.append(face[::-1] if flip else face)
    return faces


def portrait_head(name, style, p, x, h, q, nose_y):
    """Paint from the midline around the zygoma to the nape."""
    a, theta = abs(x), abs(q)
    sk, eye = style.skull, style.eye
    fur, light, tabby = p['fur'], p['light'], p['tabby']
    front = 1-smooth(1.29, 1.74, theta)
    col = np.broadcast_to(fur, (*x.shape, 3))
    under = smooth(sk.chin-68, sk.chin-7, h)
    brow = .27*np.exp(-((h-eye.y+27)/33)**2-((a-eye.x)/52)**2)*front
    if name == 'black':
        col = mix(col, light, .68*smooth(1.3, 2.72, theta)*(1-under))
        col = mix(col, light, .68*(1-smooth(sk.crown+8, sk.crown+34, h)))
    elif name == 'white':
        col = mix(col, tabby, .22*smooth(1.21, 2.04, theta))
    elif name == 'grey':
        col = mix(col, tabby, .56*smooth(1.14, 2.16, theta))
        col = mix(col, light, .24*(1-smooth(sk.crown+8, sk.crown+26, h)))
    elif name == 'tuxedo':
        blaze = 2+(.142+.00048*(h-153))*np.maximum(0., h-144)
        white = (1-smooth(blaze-1.3, blaze+1.3, a))*smooth(138, 171, h)
        white *= 1-smooth(.72, 1.21, theta)
        col = mix(col, light, white)
        col = mix(col, light, smooth(314+13*theta, 320+13*theta, h)*(1-smooth(.52, .90, theta)))
    elif name == 'calico':
        seam = -11+18*np.sin((h-114)*.033)+9*np.sin(.063*h)
        seam += 31*np.exp(-((h-101)/17)**2)
        # The two patches are split high on the forehead and join the
        # orange blanket on just one side of the nose.
        col = mix(p['patchA'], p['patchB'], smooth(seam-1.6, seam+1.6, x))
        blaze = 3+.185*(h-168)+6*np.sin(.031*h)
        gap = smooth(151, 172, h)*(1-smooth(blaze-2, blaze+2, abs(x-9*np.sin(.055*h))))
        chin = smooth(264+theta*50, 269+theta*50, h)
        col = mix(col, fur, np.maximum(gap*front, chin))
    elif name == 'siamese':
        arch = sk.crown+26+59*(a/107)**1.36
        edge = 1-smooth(1.03, 1.34, theta)
        mask = smooth(arch-6, arch+7, h)*edge
        col = mix(col, tabby, mask)
        col = mix(col, p['ink'], .31*brow+.23*np.exp(-(x/28)**2)*mask)
    elif name == 'ragdoll':
        v = 2+np.maximum(0., h-139)*(.21+.002*np.maximum(0., h-177))
        blaze = (1-smooth(v-4, v+4, a+fleck(h, a, 2.3)))*smooth(131, 158, h)
        mask = (1-smooth(75, 200, a))*np.exp(-((h-201)/100)**2)*front
        col = mix(col, tabby, .96*mask)
        jaw = smooth(250+.31*a+fleck(a, h, 4), 285+.31*a+fleck(a, h, 4), h)
        col = mix(col, light, np.maximum(blaze*front, jaw*front))
        neck = 232+31*guard(8*theta, h)+26*np.sin(theta*2)
        col = mix(col, light, smooth(neck-6, neck+21, h)*smooth(1.36, 2.48, theta))
    elif name == 'devon':
        col = mix(col, tabby, rex(x+51*np.cos(q), h)*.95)
        col = mix(col, light, .29*np.exp(-((h-nose_y)/51)**2)*front)
        chin = np.hypot(a/69, (h-nose_y-19)/44)
        lower = 1-smooth(.91, 1.06, chin)
        col = mix(col, light, .88*lower*front)
    elif name in ('shaded', 'golden'):
        coat = (160+37*np.cos(.031*a)+28*np.sin(.014*a))
        crest = .5+.5*np.cos(.14*a-.024*h)
        edge = 15*crest+fleck(a, h, 4)
        shaded = 1-smooth(coat-54+edge, coat+41+edge, h)
        tip = (.18+.73*shaded)*(.63+.37*smooth(.7, 2., theta))
        if name == 'golden':
            # Continue the darker wedge up over the crown, above the
            # upper edge of the projected markings between the ears.
            tip = np.maximum(tip, (1.-smooth(104., 146., h))*(1.-smooth(34., 87., a)))
        col = mix(col, tabby, tip)
        col = mix(col, light, smooth(216+33*theta, 316+34*theta, h))
        col = mix(col, light, .78*brow)
    if name in TABBY:
        # Separate the curved temple marks from the M and carry each
        # forehead stripe over the dome into the longitudinal nape marks.
        behind = smooth(1.24, 1.95, theta)
        crest = 1-smooth(eye.y-18, eye.y+34, h)
        active = np.maximum(behind, crest)
        w = {'orange': .068, 'silver': .092, 'maine': .074, 'lihua': .042,
             'linuBrown': .083, 'linuGold': .069}[name]
        long = name in ('maine', 'linuGold', 'lihua')
        wiggle = .008*fleck(h, a) if long else 0.
        front_arc = theta+.029*np.sin(.054*h)+wiggle
        line = np.abs(front_arc-.212-.118*smooth(146, 211, h))
        side = np.abs(front_arc-.451-.094*smooth(136, 180, h))
        high = 1-smooth(eye.y-62, eye.y-31, h)
        center = (1-smooth(.04, .069, theta))*high
        v = abs(a-30*(1-smooth(eye.y-73, eye.y-18, h)))
        middle = (1-smooth(6, 9, v))*smooth(eye.y-79, eye.y-56, h)
        horn = 1-smooth(w-.009, w+.011, np.minimum(line, side))
        forehead = np.maximum.reduce([horn, center, middle])*front*active
        curve = .96*np.sin(.028*h+theta*2)+.44*np.sin(.047*h+.6)
        band_width = .16+.43*np.sin(.037*h-.1)
        turns = 10 if name in ('linuBrown', 'maine', 'orange') else 12
        nape = smooth(band_width-.09, band_width+.14, np.cos(turns*theta-curve))*behind
        if name in ('maine', 'linuGold', 'linuBrown'):
            flow = 245-42*np.cos(theta*2)+23*guard(8*theta, h)
            bottom = smooth(flow-5, flow+6, h)
            nape = nape*(1-bottom)+behind*bottom*(1-smooth(flow+22, flow+30, h))
        else:
            nape *= 1-smooth(sk.chin-101, sk.chin-32, h)
        temple = np.zeros_like(h)
        # The short-haired portraits wrap their own stripes around the cheeks.
        offsets = () if name in ('silver', 'orange', 'lihua') else (-21, 12, 51)
        for i, offset in enumerate(offsets):
            sweep = (theta-.51)
            curve = eye.y+offset+21*np.sin(4.25*sweep-1.62)-8*np.sin(.13*offset)
            span = smooth(.42+.07*i, .81+.014*i, theta)*(1-smooth(1.90, 2.55, theta))
            thickness = 13.3*span
            stripe = (1-smooth(thickness-1.6, thickness+1.6,
                               abs(h-curve-(fleck(a, h, 1.7) if long else 0.))))*span
            temple = np.maximum(temple, stripe)
        col = mix(col, tabby, np.maximum.reduce([forehead, nape, temple]))
        if name in ('orange', 'lihua', 'silver', 'maine'):
            band = 296+31*theta+(fleck(a, h, 4) if long else 0)
            col = mix(col, light, smooth(band-2.7, band+2.7, h)*front)
    # Taper the fur under the jaw, leaving the inked nose and whisker
    # dots on the same surface as the moving muzzle.
    if name in ('ragdoll', 'maine'):
        rise = 295+18*theta-39*np.exp(-((theta-1.75)/.7)**2)
        col = mix(col, light, smooth(rise-18, rise+19, h)*(1-smooth(1.1, 1.83, theta)))
    if name in ('linuBrown', 'linuGold'):
        pad = np.hypot(a/84, (h-nose_y-34)/53)
        col = mix(col, light, (1-smooth(.994, 1.064, pad))*front)
    col = wash(col, 6*np.cos(q-.42)-16*under-10*smooth(.85, 1.73, theta))
    if name not in ('black', 'white', 'siamese'):
        pad = np.hypot((a-.77*sk.pad)/sk.pad, (h-nose_y-13)/(sk.pad*.735))
        apron = 1-smooth(.91, 1.06, pad)
        base = light
        if name == 'calico':
            base = fur
        col = mix(col, base, apron*front*.97)
        if name not in ('tuxedo', 'golden', 'linuBrown', 'grey', 'orange', 'shaded'):
            for dx, dy in [(.75, .09), (.94, .35), (1.22, .14), (1.29, .51)]:
                dots = np.hypot(a-dx*sk.pad, h-nose_y-dy*sk.pad)
                col = mix(col, p['ink'], (1-smooth(.95, 2.5, dots))*front*.79)
    return col


class Head:
    def __init__(self, base, atlas, ink, style):
        name = ink.name
        self.base, self.atlas, self.name, self.style = base, atlas, name, style
        self.ink = ink
        self.marks = FEATURES[name]
        self.sx, self.sy = ink.scale(style)
        self.nose_y = style.eye.y+(ink.guide.nose-ink.guide.eye)*self.sy
        if name in ('ragdoll', 'maine'):
            self.nose_y += 6 if name == 'ragdoll' else 4.
        if name in contours.PROFILES:
            self.nose_y += contours.PROFILES[name].nose_drop
        self.lip = self.nose_y+self.marks.muzzle.join*self.sy
        self.paint = atlas.palette

    def make(self, name, points, faces, uvs, bone='Head'):
        return self.base.mesh_object(name, points, faces, uvs, [{bone: 1.}]*len(points))

    def rings(self, name, points, angles, bands, bone='Head'):
        count, sides = len(bands), len(angles)
        faces = strip_faces(count, sides)
        longitudes = angles+.58*np.sin(angles) if name == 'Head' else angles
        s = np.r_[longitudes/TAU+.5, 1]
        uvs = [[self.atlas.uv(name, u, v) for u, v in
                ((s[k], a), (s[k], b), (s[k+1], b), (s[k+1], a))]
               for a, b in zip(bands, bands[1:]) for k in range(sides)]
        for j, cap in [(0, '.start'), (count-1, '.end')]:
            tile = 'Chin' if name == 'Head' and j else name+cap
            strip = self.atlas.tiles[name]
            x, y, w, h = strip
            row = self.atlas.pixels[y+(h-1 if j else 0), x:x+w].copy()

            def end_disk(u, v):
                a = np.arctan2(v-.5, u-.5)/TAU % 1
                rim = row[(a*(w-1)).astype(int)]
                return mix(row.mean(0), rim, smooth(.03, .44, np.hypot(u-.5, v-.5)))

            self.atlas.add(tile, end_disk)
            loop = list(range(sides))
            if j:
                loop.reverse()
            center = len(points)
            points.append(np.mean(points[j*sides:(j+1)*sides], axis=0))
            for a, b in zip(loop, loop[1:]+loop[:1]):
                faces.append([j*sides+a, j*sides+b, center])
                uvs.append([self.atlas.uv(tile, .5-.48*math.cos(angles[k]), .5-.48*math.sin(angles[k]))
                            for k in (a, b)]+[self.atlas.uv(tile, .5, .5)])
        if self.name == 'maine' and name.startswith('Ear.'):
            sign = 1 if name.endswith('L') else -1
            self.lynx_tips(points, faces, uvs, sign)
        return self.make(name, points, faces, uvs, bone)

    def lynx_tips(self, points, faces, uvs, sign):
        # Four fine plumes curl above the rim, one bends back down.
        # Triangular sections reserve a fifth ring for each long arc.
        ear = self.style.ear
        label = 'Ear.'+('L' if sign == 1 else 'R')
        locks = (
            ((104,61,8), (117,48,5.7), (127,38,4.2), (130,32,3.3), (130,25,1.3), (126,19,0)),
            ((109,58,8), (121,51,6.4), (135,44,4.7), (143,36,3.3), (145,28,1.3), (144,18,0)),
            ((110,56,7), (124,53,5.2), (136,49,3.7), (146,45,2.7), (152,39,1.1), (155,31,0)),
            ((110,54,7), (132,55,5.4), (146,53,4.1), (156,48,1.8), (162,38,0)),
            ((112,58,7), (131,58,6.4), (142,61,4.3), (150,66,1.8), (153,73,0)),
        )
        winds = ((1, 3, 8, 11, 13, 10), (0, -5, -8, -11, -12, -12),
                 (0, -2, -1, 3, 9, 16), (-1, 6, 13, 19, 25), (-5, -1, 5, 11, 14))
        for i, curve in enumerate(locks):
            base = len(points)
            def center(j):
                x, y, _ = curve[j]
                h = self.style.eye.y+self.sy*(y-self.ink.guide.eye)
                return np.array([self.sx*x-6, h+5, 145+ear.lean+winds[i][j]])
            filaments = []
            sections = curve[:-1]
            for j, (_, _, width) in enumerate(sections):
                c = center(j)
                v = center(j+1)-center(max(0, j-1))
                # Keep each section perpendicular to its lock as the four
                # tips separate in depth above the rolled ear rim.
                tangent = v/np.linalg.norm(v)
                edge = np.array([-v[1], v[0], 0.])/np.linalg.norm(v[:2])
                binormal = np.cross(tangent, edge)
                for q in [0, -TAU/3, -2*TAU/3]:
                    r = (1.16-.58*j/len(sections))*width*math.sin(q)
                    x, h, z = c+r*edge+(.84-.35*j/len(sections))*width*math.cos(q)*binormal
                    points.append(self.base.point(CX+sign*x, h, z))
            tip = len(points)
            x, y, d = center(len(sections))
            points.append(self.base.point(CX+sign*x, y, d))
            for f in strip_faces(len(sections), 3):
                filaments.append([base+i for i in f])
            filaments.append([base, base+1, base+2])
            filaments.extend([[tip-3+(k+1)%3, tip-3+k, tip] for k in range(3)])
            if sign == -1:
                filaments = [f[::-1] for f in filaments]
            for j, f in enumerate(filaments):
                faces.append(f)
                uvs.append([self.atlas.uv(label, .014+(j%5+u)*.017, .018+(j//5+v)*.034)
                            for u, v in ((.05,.05), (.05,.95), (.95,.95), (.95,.05))[:len(f)]])

    def skull(self):
        style, name = self.style, self.name
        sk, gaze = style.skull, style.eye
        span = sk.chin-sk.crown
        widths = (7, *sk.widths, 9)
        # A distinct brow break gives way to a short bridge. Keep volume in
        # the cheeks and the lower jaw, especially with the head tilted up.
        flat = name in ('grey', 'golden', 'shaded', 'devon')
        snout = (sk.nose-sk.brow)*(.51 if flat else .58)
        if name in ('siamese', 'white', 'black'):
            snout *= .71
        if name == 'maine':
            snout *= .87
        forehead = sk.brow+8
        nose = forehead+snout
        heights = (sk.crown, sk.crown+span*.036, sk.crown+span*.18, gaze.y-29,
                   gaze.y+5, self.nose_y-26, self.nose_y-6, self.nose_y+13,
                   self.lip+6, sk.chin-10, sk.chin)
        front = (133, 198, 255, forehead-1, forehead-3, forehead+3,
                 nose, nose+1, nose-6, max(sk.jaw-16, nose-43), 156)
        g = np.asarray(RINGS)
        if name in cheeks.MANTLES:
            g = np.sort(np.r_[g, .82, .871])
        u, t = np.meshgrid(ANGLES, g)
        h = sk.crown+t*span
        x = np.sin(u)*head_radius(t, widths)
        cheeks.sculpt(self.ink, style, x, h, u, t)
        a = abs(x)
        c = np.cos(u)
        forward = radial_profile(h, heights, front)
        aft = 123+16*t-(sk.nape+7)*(4*t*(1-t))**.47
        tip = snout*np.exp(-((h-self.nose_y-10)/35)**2)
        # Keep the turning point of the cheek independent of the nose's
        # depth, so a muzzle cannot produce a ridge all around the cranium.
        mid = 127+14*t-8*np.sin(t*math.pi)
        relief = np.maximum(0., c)
        d = np.where(c > 0, mid+(forward-mid)*relief**1.12, mid+(mid-aft)*c)
        socket = np.exp(-((a-gaze.x)/gaze.rx)**2-((h-gaze.y)/30)**2)
        bridge = np.exp(-(x/(sk.nose_width*1.58))**2)
        pad = np.exp(-((a-sk.pad*.81)/(sk.pad*.85))**2-((h-self.nose_y-16)/24)**2)
        d -= (tip*(1-bridge)*.69+5*socket)*relief
        d += 20*pad*relief
        if name == 'maine':
            d += 13*np.exp(-((h-self.lip)/32)**2-(x/63)**4)*relief
        if name == 'devon':
            d -= 9*np.exp(-((h-gaze.y-16)/19)**2)*relief**3
        if name in ('devon', 'linuBrown'):
            cheeks.mandible(name, x, h, d, u, t)

        if name in ('maine', 'ragdoll', 'linuGold'):
            # Give the coat behind each ear a continuous sweep into the
            # nape. A lifted head exposes the underside of this curve.
            rear = np.exp(-((abs(u)-2.42)/.515)**2)
            bow = np.interp(t, [.40, .54, .64, .68, .716, .745, .774, .80, .846, .9],
                              [0, .19, .45, .59, .75, .91, 1., .77, .43, 0])
            plume = rear*bow
            x += 11*plume*np.sign(x)
            h += 21*plume
            d -= 11*plume
        # Round the forehead and the pads beneath the whiskers. Use
        # the undeformed latitude for the lower rim: cheek locks should
        # not drag the middle of the jaw back up when the head tilts.
        plush = name in ('grey', 'silver', 'golden', 'orange', 'shaded')
        long = name in ('ragdoll', 'maine', 'linuBrown', 'linuGold')
        upper = np.exp(-((h-gaze.y+61)/57)**2)
        d += (12 if plush else 9)*upper*relief**1.25
        # Tuck the underside into the throat, with a shorter cut under
        # the Rex and a low skirt of guard hairs on the forest cats.
        lower = smooth(.56,.986,t)
        under = (14 if long else 22)*lower
        h -= under*(1-smooth(63,244,d))*(1-smooth(.965,1.,t))
        bridge = np.interp(t,[.56,.68,.78,.8,.88,.95,1.],[0.,0.,.01,.06,.64,1.,1.])
        origin = 121+58*smooth(.46, .94,t)
        q = np.clip((sk.crown+t*span-self.lip+8)/(sk.chin-self.lip+8),0,1)
        rim = 172+(nose-172)*np.sqrt(np.maximum(0.,1-q*q))
        tip = origin+(rim-origin)*relief**1.05
        neck = origin+(origin-aft)*np.minimum(c,0.)
        d += (np.where(c>=0,tip,neck)-d)*bridge
        chin = (11 if plush else 9)*np.exp(-((a-(64 if plush else 56))/54)**2-((h-self.lip)/39)**2)
        d += chin*relief
        # The broad jaws fall in two lobes to either side of the chin.
        turn = np.exp(-((a-81)/71)**2)*smooth(.70,.89,t)*(1-smooth(.94,.998,t))
        turn *= smooth(121, 211, d)
        amount = 10 if plush else 8 if name not in ('devon', 'siamese') else 6
        h += amount*turn
        if name in ('grey', 'golden', 'silver', 'black', 'orange', 'shaded', 'tuxedo'):
            h -= 6*smooth(.77, .96, t)
            # Cut a continuous curve under the lower pad, across
            # the turn toward the ear, and back around the nape.
            fall = smooth(.73, .89, t)*(1-smooth(.94, .997,t))
            h += 6*fall*smooth(66, 126, a)*smooth(68, 154, d)
            h -= 7*smooth(.68, .80, t)*smooth(.72, .98, a/max(sk.widths))
        d += (6 if plush else 3)*turn
        if name in ('ragdoll', 'maine'):
            brow = 1-smooth(.05,.34,t)
            x *= 1+.096*brow
            h -= 9.*brow
        cheeks.silhouette(name, x, h, d, u)
        # The last parallel is a small ellipse under the jaw. Keep
        # the front of the ring ahead of its centre as the jaw opens.
        pivot = 166 if name in ('ragdoll', 'maine') else 182
        d[-1] = pivot+10*np.cos(u[-1])
        contours.sculpt(name, style, x, h, d, u, t)
        contours.expression(name, x, h, d, u, t)
        surface = x, h, d
        points = mesh_points(CX+x.ravel(), h.ravel(), d.ravel()).tolist()

        def texture(u, v):
            angles = np.r_[ANGLES, math.pi]
            q = np.interp(u, (angles+.58*np.sin(angles))/TAU+.5, angles)
            x = head_radius(v, widths)*np.sin(q)
            h = sk.crown+span*v
            base = portrait_head(name, style, self.paint, x, h, q, self.nose_y)
            col = self.ink.face(x, h, q, style, base)
            if name in ('ragdoll', 'maine'):
                xx, yy, _ = (cheeks.wrapped(grid, q, v, angles, g) for grid in surface)
                return cheeks.mantle(self.ink, self.paint, col, xx, yy, q, self.style)
            if name == 'devon':
                col = cheeks.devon_paint(self.ink, self.paint, col, x, h, q, v, angles, g, surface)
            if name in contours.PROFILES:
                return contours.portrait(self.ink, style, self.paint, col, q, v, angles, g, surface)
            # Warm reflected light under the jaw. Trace the contour
            # of the cheek instead of stamping a flat arc over the neck.
            if name in ('grey', 'white', 'black', 'silver', 'tuxedo', 'orange', 'golden', 'shaded', 'siamese'):
                arc = np.exp(-((abs(x)-91)/61)**2)
                shadow = smooth(.87+.064*arc,.905+.064*arc,v)
                ink = self.paint['tabby'] if name in ('grey', 'white') else self.paint['ink']
                gain = .73 if name in ('white', 'grey') else .24 if name in ('black', 'tuxedo') else .10
                col = mix(col, ink, gain*shadow)
            return col

        self.atlas.add('Head', texture)
        ob = self.rings('Head', points, ANGLES, g)
        ob.data.calc_loop_triangles()
        tree = BVHTree.FromPolygons([v.co for v in ob.data.vertices],
                                    [t.vertices[:] for t in ob.data.loop_triangles], all_triangles=True)
        self.base.HEAD_SURFACE = tree
        ob.shape_key_add(name='Basis')
        jaw_limit = len(ANGLES)*len(g)+2
        morph(ob, 'Open', [self.jaw(v.co) if v.index < jaw_limit else v.co for v in ob.data.vertices])

    def jaw(self, p):
        x, y, z = p
        row = 976-400*z
        t = smooth(self.lip-10, self.lip+19, row)*smooth(70, 181, -400*y)
        angle = .16*t
        y0, z0 = -.245, (976-self.lip+11)/400
        return (x, y0+(y-y0)*math.cos(angle)-(z-z0)*math.sin(angle),
                z0+(y-y0)*math.sin(angle)+(z-z0)*math.cos(angle))

    def ear(self, side):
        name, ear, p = self.name, self.style.ear, self.paint
        sign = 1 if side == 'L' else -1
        label = 'Ear.'+side
        guide = self.ink.guide
        bands = np.array([0., .014, .048, .094, .145, .23, .31, .417, .52, .636, .75, .815, .88, 1.])
        if name == 'maine':
            bands = np.delete(bands, [1, 3, 5, 11])
        elif name == 'devon':
            # More rings through the rolled tip and the scalloped inner helix,
            # trading two radial samples per ring for a smoother silhouette.
            bands = np.array([0., .011, .041, .087, .142, .207, .28, .36, .453, .545,
                              .639, .694, .76, .824, .882, .946, 1.])
        angles = np.linspace(-math.pi, math.pi, 12 if name == 'devon' else 14, endpoint=False)
        profile = bands if name == 'devon' else (0., .048, .145, .31, .52, .75, .88, 1.)

        def edge(t):
            inner = radial_profile(t, profile, (ear.tip_x-2., *ear.medial))
            outer = radial_profile(t, profile, (ear.tip_x+2., *ear.outer))
            if name != 'devon':
                rounding = np.sqrt(np.minimum(t/.048, 1.))
                inner = np.where(t < .048, ear.tip_x-2-(ear.tip_x-2-ear.medial[0])*rounding, inner)
                outer = np.where(t < .048, ear.tip_x+2+(ear.outer[0]-ear.tip_x-2)*rounding, outer)
            y = ear.tip_y+(ear.join_y-ear.tip_y)*t
            if name == 'maine':
                inner -= 4*np.sin(np.pi*t)
            return (inner+outer)*.5, (outer-inner)*.5, y

        q, t = np.meshgrid(angles, bands)
        center, radius, y = edge(t)
        width = radius/np.max(radius)
        x = self.sx*(sign*center+radius*np.sin(q))
        h = self.style.eye.y+self.sy*(y-guide.eye)
        # The swept helix rolls over a hollow concha. A thick root is
        # embedded into the temple, clear of its outermost tufts.
        rim = np.exp(-((np.abs(q)-1.09)/.37)**2)
        depth = 145+ear.lean*(1-t)-45*smooth(.61, 1, t)
        d = depth+width*(46*np.cos(q)+ear.fold*rim-16*np.maximum(0, np.cos(q))**3)
        d -= sign*19*np.sin(q)*width
        if name in ('ragdoll', 'maine'):
            d += (23 if name == 'maine' else 15)*smooth(.18, .79, t)
        if name == 'ragdoll':
            # A low, outward cup with the forward curl of the helix
            # continuing past the eye into the long temple coat.
            x += sign*(6.-3.*smooth(.12, .76, t))
            h += 8.*(1.-t)
            d -= 12.*(1.-t)
        if name == 'maine':
            x += sign*(3.8+2.2*smooth(.35,.86,t))
            x -= sign*4.6*smooth(.13, .78, t)*smooth(.25, .8, np.sin(q)*sign)
            d += 8.*width
        if name in ('ragdoll', 'maine'):
            curl = smooth(.52,.93,sign*np.sin(q))*(.56+.44*smooth(-.08,.21,np.cos(q)))
            if name == 'ragdoll':
                lock = .48*np.interp(t, [.42,.52,.636,.75,.815,.88,1.], [0.,0.,-2.,12.,0.,5.,0.])
            else:
                # A cream hair rolls over the far edge of the helix.
                lock = np.interp(t, [.31,.417,.52,.636,.75,.88,1.], [0.,-2.,20.,-3.,11.,1.,0.])
                curl *= smooth(.27,.96,np.sin(q)*sign)
                fall = np.interp(t,[.31,.417,.52,.636,.75,.88],[0.,22.,6.,-9.,-7.,0.])
                h += curl*(fall-5*np.exp(-((t-.52)/.05)**2)*smooth(.85,1.,np.sin(q)*sign))
            x += sign*curl*lock
            h -= 3.*curl*smooth(.42,.76,t)
        if name == 'devon':
            d += 9*np.sin(h*.131)*np.maximum(0, np.cos(q))
            # The shortened cheek uncovers the bottom of the concha.
            # Seat its base higher without shifting the outer rim or tip.
            root = smooth(.56, 1., t)
            h -= 13*root
            d += 8*root
            x *= 1-.063*root
        contours.pinna(name, sign, x, h, d, q, t)
        points = mesh_points(CX+x.ravel(), h.ravel(), d.ravel()).tolist()

        def lining(u, v):
            theta = sign*(u-.5)*TAU
            fur = p['fur']
            if name == 'calico':
                fur = p['patchA' if side == 'R' else 'patchB']
            if name in ('siamese', 'ragdoll', 'maine'):
                fur = p['tabby']
            dark = mix(fur, p['ink'], .59*(1-smooth(.81, 1.15, abs(theta))))
            concha = wash(p['inner'], 18*np.sin(v*5)-17*theta)
            bound = .73*(smooth(.056, .249, v)*(1-smooth(.705, .93, v)))**.49
            mask = 1-smooth(bound-.045, bound+.045, abs(theta-.079))
            out = mix(dark, concha, mask)
            center, radius, y = edge(v)
            depth = .89*np.sin(theta)
            dx = center+radius*depth
            source_x = guide.x+sign*dx
            if name == 'linuBrown':
                # The ear pair is centred left of the copper muzzle in
                # the drawing. Keep its pale sticker outside the rim.
                source_x -= 7*(1-smooth(.42, .87, v))
            # The tiny inner flyaways belong to the original folded edge
            # and rotate with the pinna rather than remaining on the skull.
            gate = smooth(.01, .065, v)*(1-smooth(.70+.109*depth, .912+.1*depth, v))
            gate *= 1-smooth(.96, 1.41, abs(theta))
            out = self.ink.swatch(source_x, y+2., out, gate)
            if name in contours.PROFILES:
                rim = smooth(.82,1.04,abs(theta))*(1-smooth(1.27,1.6,abs(theta)))
                if name in contours.CHEEKS:
                    tip = .48*(1-smooth(.017,.063,v))
                    rim *= .60+.4*(1.-smooth(.87,1.27,abs(theta)))
                else:
                    tip = 1-smooth(.07,.108,v)
                rim = np.maximum(rim,tip)*(1-smooth(.62,.917,v))
                out = mix(out,p['ink'],rim*(.45 if name=='devon' else .6))
            if name == 'maine':
                # The arc at the outer rim carries a pale sweep across
                # the dark rolled edge, ending just before its tip.
                rim = smooth(.45,.93,theta)*(1-smooth(1.32,1.59,theta))
                fan = 1-smooth(.019,.047,abs(v-.505-.043*np.sin(2.9*theta)))
                out = mix(out, p['light'], .82*fan*rim)
                overlap = .46+.08*np.sin(theta*3)+.17*np.cos(theta)
                band = smooth(overlap-.08, overlap-.045, v)*(1-smooth(overlap+.09, overlap+.13, v))
                out = mix(out, p['fur'], .82*band*smooth(1.45,2.2,abs(theta)))
                rim = smooth(1.33,1.7,abs(theta))*(1-smooth(1.86,2.43,abs(theta)))
                out = mix(out,p['fur'], .73*rim*smooth(.06,.53,v))
            if name == 'ragdoll':
                root = smooth(1.23,1.86,abs(theta))*smooth(.56,.94,v)
                out = mix(out,p['fur'], .60*root)
                wisps = .56+.034*np.sin(11*theta+.25)+.027*np.cos(17*theta)
                wisps += .14*smooth(.12,1.21,abs(theta))
                tufts = smooth(wisps-.023,wisps+.020,v)*(1-smooth(.752,.866,v))
                tufts *= 1-smooth(.34,.925,abs(theta))
                out = mix(out,p['light'],.68*tufts)
            if name in ('golden', 'grey', 'shaded'):
                # The outer coat grows darker as it turns into the nape.
                # Only the front edge of the cup has a dark tip.
                base = {'golden': .82, 'grey': .08, 'shaded': .71}[name]
                shade = base+(.98-base)*smooth(1.91,2.91,abs(theta))
                shell = mix(fur, p['tabby'], shade*(.29+.71*smooth(.14,.678,v)))
                sleeve = smooth(1.01,1.58,abs(theta))
                out = mix(out,shell,sleeve)
            return wash(out, -4*np.cos(theta+2.71))

        self.atlas.add(label, lining)
        self.rings(label, points, angles, bands, label)

    def eye(self, side):
        e = self.style.eye
        sign = 1 if side == 'L' else -1
        label = 'Eye.'+side
        p = self.paint
        orbit = self.marks.orbit
        cx, cy, rx, gleam_x, gleam_y = orbit.right if sign < 0 else orbit.left
        opening = OPENINGS[self.name]
        top, bottom, iris = opening.shape(orbit, sign, np.array([cx,cy]))
        rx *= opening.pupil
        ry = orbit.height*(1+.78*(opening.pupil-1))
        glint_radius = orbit.reflex*opening.glint
        ink = mix(p['ink'], pigment('100a09'), .58)
        if self.name in ('white','ragdoll','siamese','tuxedo','calico','lihua','devon'):
            ink = pigment('16121a')
        self.atlas.add(label, lambda u, v: mix(ink, pigment('fffefd'), smooth(.82, .88, u)))
        def tint(u, v):
            if self.name == 'ragdoll':
                # Ice blue at the lower rim, indigo under the curled lid.
                light = .71*smooth(.14,.98,v)+.29*smooth(.25,.38,v)
                iris = mix(pigment('656281'), pigment('cbd6e6'), light)
                radial = np.hypot((u-.50)*2., (v-.42)*1.95)
                crescent = smooth(.62,.85,radial)*(1-smooth(.965,1.08,radial))
                gleam = smooth(.735,.80,u)*(1-smooth(.88,.93,u))*smooth(.17,.36,v)
                return mix(iris, pigment('ffffff'), np.maximum(gleam,.58*crescent*smooth(.31,.59,v)))
            if self.name == 'siamese':
                return mix(pigment('6a6d9d'), pigment('fbffff'), smooth(.03,.65,v))
            return wash(pigment('ffffff'),
                        -57*(1-smooth(.12, .42, v))-13*smooth(.29, .55, abs(u-.5)))
        self.atlas.add('Iris.'+side, tint)
        # Contours are measured from the centre line to each temple. They
        # sit on the skin, with a true curved hole in each coloured iris.
        width = len(top)-1
        height = 6
        u, v = np.meshgrid(np.linspace(0., 1., width+1), np.linspace(0., 1., height+1))
        patch = mix(top, bottom, v).reshape((-1, 2))
        uu = np.linspace(0, TAU, 10, endpoint=False)
        reflex = np.vstack([[0., 0.], glint_radius*np.column_stack([np.cos(uu), np.sin(uu)])])
        eye_uv = [self.atlas.uv(label, .04+.71*s, t) for s, t in zip(u.ravel(), v.ravel())]
        eye_uv += [self.atlas.uv(label, .936+.046*s/glint_radius, .5+.27*t/glint_radius) for s, t in reflex]
        eye_faces = []
        for i in range(height):
            for j in range(width):
                a = i*(width+1)+j
                eye_faces.append([a, a+width+1, a+width+2, a+1])
        start = len(patch)
        eye_faces += [[start, start+1+(i+1) % len(uu), start+i+1] for i in range(len(uu))]
        angles = np.linspace(0, TAU, 32, endpoint=False)
        rays = np.column_stack([np.cos(angles), np.sin(angles)])
        rings = np.array([0., .46, 1.])[:, None]
        iris_faces = [f[::-1] for f in strip_faces(3, len(angles))]
        if sign == -1:
            eye_faces = [f[::-1] for f in eye_faces]
            iris_faces = [f[::-1] for f in iris_faces]
        curves = {}
        iris_mid = .5*(iris.max(0)+iris.min(0))
        half = .5*(iris.max(0)-iris.min(0))
        # Shorten the upward saccade where the pupil is already tucked
        # against the upper eyelid. The larger open eyes can look farther.
        large = self.name in ('golden', 'orange', 'ragdoll')
        upward = 5.5 if large else 3.2 if self.name in ('maine', 'linuGold') else 3.8
        # The American Shorthair has a deep upper lid and a relatively
        # tall pupil. Leave room for it to emerge when it follows a key.
        downward = 11.2 if self.name == 'silver' else 10.3 if large else 7.6
        for key, dx, dy, dilate in [
                ('Basis', 0, 0, 1), ('Blink', 0, 0, 1), ('LookLeft', -6, 0, 1),
                ('LookRight', 6, 0, 1), ('LookUp', 0, -upward, 1), ('LookDown', 0, downward, 1),
                ('Dilate', 0, 0, 1.32), ('Constrict', 0, 0, .53), ('EyeSize', 0, 0, 1)]:
            center = np.array([cx+sign*dx, cy+dy])
            # Intersect polar rays with the traced iris, retaining the
            # illustration's skew and non-symmetric corners as the eye moves.
            tangent = np.roll(iris, -1, axis=0)-iris
            normals = np.column_stack((tangent[:, 1], -tangent[:, 0]))
            distance = np.sum((iris-center)*normals, axis=1)
            dot = rays@normals.T
            hit = distance/np.maximum(dot, 1e-6)
            along = (center+hit[..., None]*rays[:, None, :]-iris)*tangent
            fraction = np.sum(along, axis=2)/np.sum(tangent*tangent, axis=1)
            valid = (dot > 1e-6) & (fraction >= -1e-6) & (fraction <= 1.000001)
            outer = np.min(np.where(valid, hit, np.inf), axis=1)
            if not np.all(np.isfinite(outer)) or np.min(outer) < .2:
                raise ValueError(f'Pupil leaves the aperture of {self.name}, {key}')
            inner = 1/np.linalg.norm(rays/[rx*dilate, ry], axis=1)
            inner = np.minimum(inner, .967*outer)
            radius = inner+(outer-inner)*rings
            iris_points = center+(radius[..., None]*rays).reshape((-1, 2))

            def surface(coords, clearance):
                factor = 1.30 if key == 'EyeSize' else 1.
                off = (coords[:, 0]-self.ink.guide.pupil_offset)*self.sx*factor
                px = CX+sign*(e.x+off)
                py = e.y+self.sy*coords[:, 1]*factor
                xy = (coords-iris_mid)/half
                bulge = 6.*np.maximum(0., 1-.78*np.sum(xy*xy, axis=1))
                if key == 'Blink':
                    py = e.y+e.ry*(.136+.194*(off/e.rx)**2)+coords[:, 1]*.014
                    bulge *= .16
                return mesh_points(px, py, self.base.feature_depth(px, py)+clearance+bulge)

            socket = surface(patch, 1.84)
            glint_y = max(gleam_y-cy, -.72*outer[24]+.21*glint_radius)
            glint_x = (gleam_x-cx)*min(dilate, 1.)
            highlight = center+[glint_x, glint_y]+reflex*(.84+.16*dilate)
            curves[key] = (np.vstack((socket, surface(highlight, 4.35))), surface(iris_points, 3.24))
            if key == 'Basis':
                iris_uv = [self.atlas.uv('Iris.'+side, .5+.48*s, .5+.48*t)
                           for s, t in (iris_points-iris_mid)/half]
        for i, (part, faces, uv) in enumerate([(label, eye_faces, eye_uv), ('Iris.'+side, iris_faces, iris_uv)]):
            obj = self.make(part, curves['Basis'][i], faces, [[uv[k] for k in f] for f in faces])
            if i:
                obj.data.materials[0] = self.base.IRIS_MATERIAL
            obj.shape_key_add(name='Basis')
            for key, shapes in curves.items():
                if key != 'Basis':
                    morph(obj, key, shapes[i])

    def mouth(self):
        # Nose leather, philtrum and lip share the same surface. Only the
        # lower lip and oral lining open. The nose stays on the bridge.
        m, p = self.marks.muzzle, self.paint
        x0, y0 = CX, self.nose_y
        verts, opened, faces, uvs = [], [], [], []

        def color(u, v):
            tint = wash(p['nose'], 19-33*v)
            if self.name in ('linuBrown', 'maine'):
                tint = mix(tint, p['ink'], .42 if self.name == 'linuBrown' else .22)
            highlights = np.hypot((u-.253)/.238, (v-.221)/.061)
            tint = wash(tint, 24*(1-smooth(.71, 1.14, highlights)))
            indent = np.hypot((abs(u-.337)-.204)/.073, (v-.56)/.16)
            tint = mix(tint, p['ink'], .91*(1-smooth(.59, 1.1, indent)))
            crease = (1-smooth(.008, .015, abs(u-.336)))*smooth(.59, .84, v)
            return mix(tint, p['ink'], np.maximum(crease, smooth(.678, .72, u)))

        self.atlas.add('Mouth', color)
        self.atlas.add('Oral cavity', self.base.YAWN['lining'])
        # Give the dark linework its own UV islands. A moving lip cannot
        # read pixels from the cheek or from the instep of a paw.
        def stroke(i):
            col, row = i % 7, i//7
            return [self.atlas.uv('Mouth', .75+.032*(col+u), .023+.118*(row+v))
                    for u, v in ((.09, .09), (.09, .91), (.91, .91), (.91, .09))]

        outline = [(-1, -.23), (-.94, -.71), (-.59, -1.), (0, -.91), (.59, -1.),
                   (.94, -.71), (1, -.23), (.85, .09), (.55, .23), (.36, .64),
                   (.17, .91), (0, 1.), (-.17, .91), (-.36, .64), (-.55, .23), (-.85, .09)]
        length = len(outline)
        nose_uv = []
        for j, (radius, height) in enumerate([(1, 1.8), (.811, 4.), (.44, 8.)]):
            for i, (a, b) in enumerate(outline):
                x = x0+m.width*self.sx*radius*a
                y = y0+self.sy*radius*b*(m.base if b > 0 else -m.top)
                verts.append(self.base.point(x, y, self.base.feature_depth(x, y)+height))
                nose_uv.append(self.atlas.uv('Mouth', .337+.325*radius*a, .5+.48*radius*b))
                if j:
                    k = len(verts)-1
                    n = k+1 if i+1 < length else k+1-length
                    faces.append([k-length, k, n, n-length])
                    outlined = j == 1 and (self.name != 'ragdoll' or 6 <= i <= 13)
                    uvs.append(stroke(i) if outlined else None)
        for i, face in enumerate(faces):
            if uvs[i] is None:
                uvs[i] = [nose_uv[m] for m in face]
        end = len(verts)
        verts.append(self.base.point(x0, y0, self.base.feature_depth(x0, y0)+8.6))
        nose_uv.append(self.atlas.uv('Mouth', .337, .5))
        for i in range(length):
            f = [end-length+i, end, end-length+(i+1) % length]
            faces.append(f)
            uvs.append([nose_uv[k] for k in f])
        philtrum = m.weight*self.sx*.58
        for j, y in enumerate(np.linspace(y0+self.sy*m.base*.78, self.lip+1, 5)):
            for x in [x0-philtrum, x0+philtrum]:
                verts.append(self.base.point(x, y, self.base.feature_depth(x, y)+2.))
            if j:
                a = len(verts)-4
                faces.append([a, a+2, a+3, a+1])
                uvs.append(stroke(15+j))
        opened.extend(verts)
        # A centre row folds the oral lining in behind the whisker pads.
        # Twelve spans with four strips use the same 96 triangles as the
        # old sixteen spans with a single straight bridge across the bite.
        spans = 12
        for i, s in enumerate(np.linspace(-1., 1., spans+1)):
            x = x0+self.sx*m.lip*s
            lip = y0+self.sy*lip_curve(m, s)
            rim = self.sy*.59*m.weight*(1-.67*abs(s)**5)
            drop = 25*(1-s*s)**(2.3 if m.lip > 35 else 1.)
            for delta, amount in [(-rim, -1.), (-.18, 0.), (0., .38), (.18, .76), (rim, .76)]:
                y = lip+delta
                verts.append(self.base.point(x, y, self.base.feature_depth(x, y)+2.74))
                target = y+(drop*amount if amount > 0 else amount)
                surface = self.base.feature_depth(x, target)+2.74+5*(1-s*s)
                opened.append(self.jaw(self.base.point(x, target, surface)))
            if not i:
                continue
            for k in range(4):
                a = len(verts)-10+k
                faces.append([a, a+1, a+6, a+5])
                if k in (1, 2):
                    uvs.append([self.atlas.uv('Oral cavity', u/spans, v/2)
                                for u, v in [(i-1, k-1), (i-1, k), (i, k), (i, k-1)]])
                else:
                    uvs.append(stroke(20+2*(i-1)+k//3))
        obj = self.make('Mouth', verts, faces, uvs)
        obj.shape_key_add(name='Basis')
        morph(obj, 'Open', opened)

    def whiskers(self, side):
        sign = 1 if side == 'L' else -1
        label = 'Whiskers.'+side
        self.atlas.add(label, self.paint['whisker'])
        points, faces = [], []
        for stroke in self.marks.vibrissae:
            start = len(points)
            root = CX+sign*stroke[0]*self.sx
            root_d = self.base.feature_depth(root, self.nose_y+stroke[1]*self.sy)
            for j, t in enumerate([0., .129, .285, .45, .627, .812, 1.]):
                radius = np.interp(t, [0, .145, .41, .82, 1], [.69, 1.68, 1.64, 1.04, 0])
                a, b = filament(stroke, t)
                x, y = CX+sign*self.sx*a, self.nose_y+self.sy*b
                # A whisker sweeps around the cheek and leaves the fur
                # tangentially. Keep the far whiskers behind the muzzle.
                if self.name in ('devon', 'linuBrown', 'siamese'):
                    # Continue across the recess between the cheek curls.
                    turn = 32. if self.name == 'linuBrown' else 56.
                    d = root_d+6.-20*t-turn*t**1.35
                else:
                    skin = self.base.feature_depth(x, y)
                    reach = np.clip(.68*skin+.32*root_d, root_d-131., root_d)
                    d = max(skin+3.1, reach+5.-12*t)
                    d = min(d, root_d+6.-27*t)
                    # Once a stroke leaves the cheek, continue along
                    # its tangent, clear of the far side of the head.
                    sweep = smooth(.14,.83,t)
                    d += sweep*(root_d+6.-21*t-63*t**1.32-d)
                    # Keep the shallow whisker arc clear of a round cheek.
                    d += contours.WHISKER_LIFT.get(self.name, 0.)*sweep*t
                if j < 6:
                    points.extend([self.base.point(x, y-radius, d), self.base.point(x, y+radius, d),
                                   self.base.point(x, y, d+radius*1.35)])
                else:
                    points.append(self.base.point(x, y, d))
                if j == 0:
                    faces.append([start+2, start+1, start])
                    continue
                base = start+(j-1)*3
                for m in range(3):
                    a, b = base+m, base+(m+1) % 3
                    faces.append([a, b, b+3, a+3] if j < 6 else [a, b, base+3])
        if side == 'L':
            faces = [f[::-1] for f in faces]
        coords = [[self.atlas.uv(label, (i+u)/len(faces), v)
                   for u, v in ((.08, 0), (.92, 0), (.92, 1), (.08, 1))[:len(f)]]
                  for i, f in enumerate(faces)]
        whiskers = self.base.whisker_fan(self.make(label, points, faces, coords), side)
        if side == 'R':
            # The near fan yields against the supporting wrist in a nap.
            # Keep its roots fixed as the outer ends fold up the cheek.
            brushed = np.array(points)
            x = -brushed[:, 0]
            reach = smooth(x.min(), x.min()+.66*np.ptp(x), x)
            lift = .215 if self.name == 'devon' else .174
            brushed += reach[:, None]*[.016, -.016, lift]
            morph(whiskers, 'Brush', brushed)

    def build(self):
        self.skull()
        for side in 'RL':
            self.ear(side)
            self.eye(side)
            self.whiskers(side)
        self.mouth()
        return {
            'Mount.Crown': (CX, self.style.skull.crown, 159),
            'Mark.Eyes': (CX, self.style.eye.y, self.style.skull.brow),
            'Mark.Mouth': (CX, self.lip+5, self.base.feature_depth(CX, self.lip+5)),
        }
