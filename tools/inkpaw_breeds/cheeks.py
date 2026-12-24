"""Outer cheek locks drawn around the turning point of the skull.

Each arc starts at the named loft ring. Its points are offsets and heights
on the same model sheet as the eye drawings. Recesses between locks blend
into the zygoma in front and the nape behind.
"""
import numpy as np

from .atlas import mix, smooth


EDGES = {
    'black': (6, ((120,136), (130,151), (134,161), (129,159), (136,175), (138,191),
                  (136,203), (131,199), (131,212), (126,229), (119,236), (115,243))),
    'white': (6, ((101,139), (111,153), (116,166), (122,174), (133,180), (118,181),
                  (124,191), (126,207), (121,219), (117,225), (114,210), (111,232), (98,243))),
    'tuxedo': (6, ((97,130), (104,141), (111,156), (109,154), (114,167), (116,177),
                   (116,188), (115,193), (114,199), (109,208), (104,214))),
    'calico': (6, ((119,134), (130,146), (137,155), (128,150), (139,164), (145,181),
                   (146,191), (137,181), (144,197), (143,214), (137,230), (132,216),
                   (126,238), (113,252))),
    'shaded': (5, ((120,128), (133,140), (141,156), (134,155), (144,169), (149,187),
                   (149,198), (144,190), (150,208), (149,225), (147,234), (144,228),
                   (137,249), (125,262), (104,276))),
}


def sculpt(ink, style, x, h, q, t):
    name = ink.name
    if name in EDGES:
        i, path = EDGES[name]
        source = np.array(path)
        # Preserve the poles. The root of a lock sweeps toward the cheek
        # rather than narrowing the eye or disturbing the mouth's binding.
        j = min(i+len(path), len(x)-1)
        rows = slice(i, j)
        sx, sy = ink.scale(style)
        target = source[:j-i, 0]*sx
        height = style.eye.y+(source[:j-i, 1]-ink.guide.eye)*sy
        edge = abs(x[rows]).max(axis=1)
        run = target-edge
        lift = height-h[rows, 0]
        zone = np.exp(-((abs(q[rows])-np.pi*.5)/.452)**2)
        taper = 1-smooth(.755, .955, t[rows])
        x[rows] += np.sign(x[rows])*zone*run[:, None]*taper
        h[rows] += zone**1.5*lift[:, None]*taper


def mandible(name, x, h, d, u, t):
    """Taper the underside of the cheek in the direction of the inclined jaw."""
    a = abs(x)
    onset = 219-.0032*a**2 if name == 'devon' else 250-.00091*a**2
    roll = np.maximum(0., h-.336*d-onset)
    lift = .86*roll+24*np.expm1(-roll/24)
    # Leave the seat for the mouth and moving lower lip intact.
    safe = (1-smooth(54, 92, a))*smooth(218, 254, d)
    taper = .40+.155*smooth(70, 137, a) if name == 'devon' else .32
    h -= lift*(1-safe)*taper*(1-smooth(.87, .986,t))
    if name != 'devon':
        return
    # The crown waves go on after lofting. Sampling a profile at a wavy
    # height would turn the first couple of rings back through each other.
    ripple = 4.7*np.cos(.165*x)+1.9*np.cos(.29*x)
    h += ripple*(1-smooth(.035, .124, t))
    # Two scallops and a smaller turn at the root of the whiskers. The
    # section leans back from the muzzle, leaving room behind the ear.
    cheek = np.array([[114,156], [129,167], [148,178], [159,185], [166,194],
                      [164,206], [152,215], [165,222], [169,235], [158,246], [143,243],
                      [154,254], [152,267], [145,275], [123,278], [102,285]])
    rim = slice(5, 21)
    q = u[rim]
    profile = np.exp(-((abs(q)-1.53)/.61)**6)
    h[rim] += (cheek[:, 1, None]+.23*(d[rim]-146)-h[rim])*profile
    width = np.sign(q)*cheek[:, 0, None]*(1-.52*(abs(q)-1.53)**2)
    x[rim] += (width-x[rim])*profile


def wrapped(a, q, v, angles, rings):
    k = np.interp(v, rings, np.arange(len(rings)))
    j = np.interp(q, angles, np.arange(len(angles)))
    i = np.floor(k).astype(int)
    r = np.floor(j).astype(int).clip(0, len(angles)-2)
    e = np.minimum(i+1, len(rings)-1)
    a = np.column_stack([a, a[:, 0]])
    b = a[i, r]+(j-r)*(a[i, r+1]-a[i, r])
    c = a[e, r]+(j-r)*(a[e, r+1]-a[e, r])
    return b+(k-i)*(c-b)


def brush(x, y, strokes, edge=2.6):
    """Pointed brush strokes. Each row gives the ends of a cubic in
    the unrolled coat, two handle heights and the maximum half-width.
    """
    mask = np.zeros_like(y)
    for start, end, y0, y1, y2, y3, width in strokes:
        t = np.clip((x-start)/(end-start), 0., 1.)
        b = 1.-t
        path = y0*b**3 + 3.*y1*b*b*t + 3.*y2*t*t*b + y3*t**3
        w = width*(4.*t*b)**.88
        value = (1.-smooth(w-edge, w+edge, abs(path-y)))*smooth(0., edge, w)
        mask = np.maximum(mask, value)
    return mask


def neck_locks(name, p, coat, h, a):
    """Fan the colours over the bent cheek and out around the nape.

    The centre of the parting lives on the atlas seam. Angles are measured
    from that seam so neither side clips as the head turns in profile.
    """
    s = np.pi-a
    fur, cream, shade = p['fur'], p['light'], p['tabby']
    if name == 'ragdoll':
        # A dark crown gives way to the long cream ruff. The tips bend
        # away from the centre as they sweep into the shoulder.
        edge = 211+15*np.cos(4*s)+8*np.sin(14*s)
        cast = .16*smooth(115, 204, h)+.06*np.cos(14*s)
        brown = mix(fur, shade, cast)
        brown = mix(brown, cream, .47*smooth(.39, 1.18, s)*smooth(130, 218, h))
        rear = mix(brown, cream, smooth(edge-19, edge+44, h))
        tips = brush(s, h, (
            (-.07,.23,174,229,242,261,20), (.07,.51,174,219,248,265,16),
            (.32,.72,176,235,212,244,14), (.54,.98,174,237,211,252,12),
            (.83,1.22,158,208,207,228,9)))
        rear = mix(rear, brown, tips)
        warm = brush(s, h, (
            (.17,.72,251,278,234,270,7), (.33,1.08,239,265,247,278,6),
            (.82,1.45,231,273,207,254,8)))
        rear = mix(rear, fur, .24*warm)
    else:
        # The markings sprout from dark roots at the crown. A smaller
        # stroke at the root of a stripe splits it into a fork.
        rear = mix(shade, fur, .06+.22*smooth(148, 326, h))
        waves = brush(s, h, (
            (.24,1.55,100,176,127,194,12), (.11,1.64,125,224,143,239,15),
            (.17,.43,178,181,181,195,7), (.09,1.53,175,263,181,310,17),
            (.14,.52,208,225,224,248,6), (.03,1.47,239,341,233,361,18)))
        rear = mix(rear, fur, waves)
        flare = brush(s, h, ((.07,.79,224,282,246,271,8), (.42,1.17,170,236,197,222,9)))
        rear = mix(rear, shade, .75*flare)
    join = smooth(1.64, 2.09, a) if name == 'ragdoll' else smooth(1.79, 2.17, a)
    return mix(coat, rear, join*smooth(81, 121, h))


def mantle(ink, p, col, x, h, q, style):
    """Curve the hand-drawn locks down to the tips of the cheek."""
    guide = ink.guide
    sx, sy = ink.scale(style)
    row = guide.eye+(h-style.eye.y)/sy
    a = abs(q)
    d = guide.nose
    size = abs(x)/sx
    depth = np.maximum(0., row-d-11)
    lobes = smooth(d-31,d+12,row)
    # The whisker pads wrap over the mouth and turn under a round chin.
    shift = (4 if ink.name=='ragdoll' else 3.)*lobes
    y = row-shift+smooth(266,322,h)*np.maximum(0.,88-size)*.036
    y += 6.*smooth(310,350,h)*(1-smooth(21.,88.,size))
    y += 4.*smooth(312,349,h)*smooth(56,114,size)
    chin = (7. if ink.name == 'maine' else 6.)*smooth(301.,346.,h)
    y -= chin*(1.-smooth(23.,65.,size))
    width = np.interp(y, [guide.eye-77,guide.eye-51,guide.eye-21,guide.eye+15,
                          d+7, d+32, d+71, d+105],
                      [45,77,103,112,127,131,142,139] if ink.name=='maine'
                      else [65,95,112,125,141,146,142,143])
    front = size*(1-.081*smooth(21,116,size))+.08*depth*np.sin(a)
    center = 1.-smooth(42.,105.,size)
    front *= 1.-.17*center*smooth(17.,47.,y-d)
    radius = np.minimum(front,width)
    if ink.name == 'maine':
        side = smooth(.89,1.62,a)*(1.-smooth(1.86,2.43,a))
        guide_x = np.interp(y,[113,144,186,213,244,267,298], [56,83,92,98,106,117,127])
        radius += side*(guide_x-radius)
    radius -= 15*smooth(1.61,2.45,a)
    radius -= 2.*smooth(72,115,size)*smooth(320,359,h)
    weight = (1-smooth(1.68,2.37,a))*np.maximum(smooth(.42,.81,a),lobes)
    weight *= smooth(30,76,y-guide.crown)
    # Open the dark stripes into sweeps following the lower temple.
    curve = smooth(1.02,1.87,a)*(np.maximum(0.,h-205)*.14-6)
    # The original sideburns start at the whisker pads and turn under
    # the ears. Fade out the projection well before the paper edge.
    border = np.interp(row, [146,164,178,192,211,232,255,278,306],
                       [85,98,111,112,124,119,124,127,109] if ink.name == 'maine'
                       else [116,126,134,142,146,143,144,136,125])
    dx = size*(1-.06*smooth(1.03,1.58,a))
    flow = smooth(54,78,size)*(1-smooth(border-22,border,dx))
    flow *= smooth(144,172,row)*(1-smooth(guide.jaw+2,guide.jaw+26,row))
    flow *= 1-smooth(1.41,1.81,a)
    radius += flow*(dx-radius)
    level = (y-curve)*(1-flow)+row*flow
    coat = ink.swatch(guide.x+np.sign(x)*radius, level, col, weight, ink.clean_face())
    if ink.name == 'ragdoll':
        # Re-register the two sides from the bridge outwards, independent
        # of the spread of the shoulder locks. A tapered white forelock
        # parts the seal mask; the little barbs turn out along the grain.
        width = np.interp(y,[96,108,129,150,165,179,184,192,198],
                            [ 0,  3, 10, 16, 15, 15, 17, 27, 43])
        blaze = (1-smooth(width-.8,width+.8,size))*smooth(94,100,y)
        # Two finer side hairs have their own tips. Leave seal pigment
        # between each tip and the white centre until they meet below.
        for top, root, tip in ((115.,10.,16.),(134.,15.,17.5)):
            t = np.clip((y-top)/23,0,1)
            strand = smooth(root-.65-4*t,root+.5-4*t,size)
            edge = root+(tip-root)*t
            strand *= (1-smooth(edge-.65,edge+.65,size))*smooth(top-1,top+3,y)
            blaze = np.maximum(blaze,strand*(1-smooth(top+16,top+29,y)))
        shade = smooth(103,153,y)*(1-smooth(175,217,y))
        seal = mix(p['fur'],p['tabby'],.44+.56*shade)
        white = mix(p['light'],np.array([255.,252.,251.]),.37)
        center = (1-smooth(22,36,size))*smooth(88,98,y)*(1-smooth(185,199,y))
        coat = mix(coat, mix(seal,white,blaze),center)
        edge = 263+23*np.cos(a*3.8)
        tint = .29*np.exp(-((h-edge+31)/42)**2)
        curl = mix(p['fur'], p['tabby'], tint)
        curl = mix(curl, p['light'], smooth(edge-40,edge+14,h))
        coat = mix(coat, curl, smooth(1.08,1.71,a)*smooth(137,190,h))
        tips = brush(h, a, (
            (177,298,1.41,1.78,1.84,1.74,.089),
            (218,320,1.20,1.48,1.61,1.53,.075),
            (241,304,1.07,1.34,1.32,1.44,.050)), .017)
        coat = mix(coat, p['fur'], .55*tips)
    else:
        # Each creamy sideburn follows the chestnut overcoat, curling
        # upwards at its root and downwards again beside the ruff.
        tips = brush(h, a, (
            (274,367,.87,1.34,1.57,1.41,.152),
            (252,342,1.02,1.63,1.84,1.59,.143),
            (216,305,1.24,1.52,2.04,1.83,.106)), .016)
        part = smooth(.76,1.62,a)*smooth(220,275,h)
        cream = mix(p['light'], p['fur'], .18+.37*(1.-smooth(1.13,1.77,a)))
        under = mix(p['tabby'], p['fur'], .24+.68*smooth(247,314,h))
        curl = smooth(287,349,h)*(1-smooth(1.56,1.91,a))
        layer = mix(under, cream, tips+.53*curl*(1.-tips))
        coat = mix(coat, layer, part)
        # A pale orbital crescent continues around the mobile ink lids.
        above = brush(y, size, ((164.,195.,31.,23.,16.,17.,5.7),), 1.2)
        lower = np.interp(size, [19,26,34,41,49,56,62,67,72],
                          [196,200,202,201,199,194,188,181,174])
        width = np.interp(size, [20,29,46,59,68,73], [0,3.0,3.0,4.0,3.8,0])
        below = (1-smooth(width-.8,width+1.,abs(y-lower)))*smooth(.0,1.2,width)
        shell = mix(p['light'], p['fur'], .16)
        coat = mix(coat, shell, .93*np.maximum(above, below))
    coat = neck_locks(ink.name, p, coat, h, a)
    bib = smooth(300,345,h)*(1-smooth(67,170,abs(x)))
    coat = mix(coat, p['light'], .47*bib)
    return coat


def devon_paint(ink, paint, col, x, h, q, v, angles, rings, surface):
    """Carry the illustrated curls around a cheek with a recessed edge."""
    chin = 335-.0021*x**2
    apron = (1-smooth(chin-1., chin+1., h))*smooth(276, 290, h)
    line = 1-smooth(.9, 2.26, abs(h-chin))
    opaque = 1-smooth(.74, 1.31, abs(q))
    col = mix(col, paint['light'], .9*apron*opaque)
    col = mix(col, paint['ink'], line*opaque*.09)
    side = smooth(.68, 1.19, abs(q))*(1-smooth(1.59, 1.89, abs(q)))
    side *= smooth(181, 216, h)*(1-smooth(268, 302, h))
    arc = np.hypot((abs(x)-133)/22., (h-236)/22.)
    gap = np.hypot((abs(x)-136)/20., (h-244)/21.)
    wave = (1-smooth(.89, 1.02, arc))*smooth(.81, 1., gap)
    col = mix(col, paint['tabby'], wave*side)

    # Interpolate the final sculpt in UV space. The outer cheek deviates
    # enough from the ellipsoid that a flat projection would stretch across it.
    width, height, depth = (wrapped(grid, q, v, angles, rings) for grid in surface)
    dx = .731*width
    y = .711*(height-.348*depth)+97
    lim = np.interp(y, [148,169,185,194,201,210,215,223,230,239,249,256,277],
                    [83,102,112,120,118,113,113,105,97,84,69,40,7])
    dx = np.sign(dx)*np.minimum(lim-5, abs(dx))
    side = smooth(.91, 1.24, abs(q))*(1-smooth(1.85, 2.39, abs(q)))
    side *= smooth(145, 191, h)*(1-smooth(318, 334, h))
    col = mix(col, paint['fur'], .9*side)
    for a, b, c in ((170, 209, 1.), (128, 225, .83), (155, 238, .71)):
        arc = np.hypot((depth-a)/(24*c), (y-b)/(19*c))
        gap = np.hypot((depth-a-7)/(25*c), (y-b-4)/(23*c))
        curl = (1-smooth(.91, 1.05, arc))*smooth(.81, .952, gap)
        col = mix(col, paint['tabby'], curl*side)
    layer = smooth(.61, .967, abs(q))*(1-smooth(1.1, 1.4, abs(q)))
    layer *= smooth(161, 183, y)*(1-smooth(242, 259, y))
    col = ink.swatch(ink.guide.x+dx, y, col, layer, ink.clean_face())
    curls = brush(height, abs(q), ((190,224,1.12,1.28,.85,1.08,.084),
                                  (218,251,1.06,.92,1.30,1.10,.082),
                                  (234,277,1.18,1.01,1.48,1.11,.069)), .027)
    return mix(col, paint['tabby'], curls*.9)


def classic_paint(ink, paint, col, x, y, q, v):
    """Follow the parted temple stripes around both sides of the jaw."""
    gold = ink.name == 'linuGold'
    a, side = abs(x), abs(q)
    fur, dark, tip = paint['fur'], paint['tabby'], paint['light']
    # Preserve the original pads and eye masks on the front. As the
    # cheek widens, turn the brush with the temple instead of dragging
    # the last column of the drawing over the whole side of the neck.
    radius = a*(1-.12*smooth(63,136,a))
    if gold:
        chin = smooth(221,264,y)*(1-smooth(37,83,a))
        radius *= 1-.22*chin
        y += chin*5.5+5*smooth(239,277,y)
    front = np.maximum(smooth(.42,.81,side)*smooth(117,155,y),smooth(156,196,y))
    front *= (1-smooth(92,126,radius))*(1-smooth(1.04,1.55,side))
    face = ink.swatch(ink.guide.x+np.sign(x)*radius,y,col,front,ink.clean_face())
    if not gold:
        # The chin of the old copper cat stays russet up to its dark rim.
        copper = tip+np.array([9., -7., -13.])
        pad = np.hypot(a/61.,(y-222)/45.)
        face = mix(face,copper,(1-smooth(.92,1.,pad))*smooth(192,216,y)*front)

    # The chisel end of each stroke is tucked behind the next lock.
    # Project the line in angular coordinates, including the back slope.
    arc = side
    row = y+(22 if gold else 7)*smooth(.71,1.58,side)
    row += (17 if gold else 13)*smooth(.68,.94,v)
    if gold:
        lashes = ((.39,1.92,160,128,235,179,10), (.56,1.14,153,138,175,169,6),
                  (.37,1.74,200,156,258,216,10), (.48,.91,198,182,189,166,5),
                  (.39,1.21,220,194,244,243,8), (.86,.36,231,236,254,257,6))
        locks = ((.49,1.16,248,255,229,251,10), (.74,1.37,244,279,241,238,9),
                 (.81,1.72,226,258,221,235,7), (1.18,1.98,219,247,201,219,6))
    else:
        lashes = ((.44,1.91,154,122,219,173,10), (.51,1.02,153,130,170,164,5),
                  (.39,.79,194,190,185,168,6.9), (.48,1.81,204,163,247,208,9),
                  (1.16,1.56,206,210,222,232,6))
        locks = ((.33,.76,244,279,246,267,9), (.51,.96,243,278,256,264,10),
                 (.72,1.36,245,269,227,246,10), (1.04,1.82,231,249,208,242,11))
    field = mix(fur,tip,(.51 if gold else .085)*smooth(157,240,row))
    edge = 253-21*smooth(.46,1.5,side)+4*np.cos(15*side)
    shade = smooth(edge-1.4,edge+1.8,row)
    field = mix(field,tip,.78*shade)
    field = mix(field,dark,brush(arc,row,lashes,1.5))
    # Long, curved points of underfur lean towards the chin.
    lock = brush(arc,row,locks,1.6)
    field = mix(field,fur,lock)
    fringe = brush(arc,row,(
        (1.05,.34,216,248,247,278,12), (1.15,.49,208,240,254,275,10),
        (1.47,.68,204,243,236,266,9), (1.76,.82,196,237,239,258,8)),1.6)
    collar = mix(dark,tip,smooth(.59,.74,side)*.3)
    field = mix(field,collar,smooth(edge+11,edge+26,row))
    field = mix(field,tip,fringe*(.94 if gold else .76))

    lower = smooth(249,286,row)*(1-smooth(.46,1.45,side))
    field = mix(field, dark if not gold else tip, lower)
    strength = smooth(.52,.914,side)*smooth(128,161,row)*(1-smooth(1.66,2.21,side))
    strength = np.maximum(strength, smooth(.39,.72,side)*smooth(218,250,row)*(1-smooth(1.4,1.91,side)))
    return mix(face,field,strength)


# Section of each outer lock in model units, from the root of the ear
# down to the underside of the cheek. Draw this contour directly on the
# head skin. The inner and outer edges cannot separate during a turn.
MANTLES = {
    'ragdoll': (
        (156,141), (175,167), (188,189), (205,200), (194,201), (207,216),
        (216,232), (223,246), (214,243), (214,255), (218,272), (226,277),
        (211,282), (220,297), (226,318), (198,300), (151,322), (93,335)),
    'maine': (
        (143,144), (159,171), (151,172), (161,198), (173,211), (190,216),
        (173,218), (193,235), (205,249), (215,267), (197,265), (213,281),
        (214,302), (217,317), (238,339), (208,333), (161,310), (105,334)),
    'linuBrown': (
        (134,143), (151,168), (175,188), (184,205), (176,198), (186,217),
        (189,235), (188,247), (181,271), (172,257), (174,272), (162,292),
        (146,310), (130,320), (127,310), (117,327), (95,332), (73,341)),
    'linuGold': (
        (146,135), (160,156), (176,178), (198,202), (169,189), (187,205),
        (195,221), (209,244), (186,231), (195,242), (202,259), (203,282),
        (185,265), (182,282), (179,292), (171,306), (146,312), (122,316)),
}


def ruff(name, x, h, d, u):
    """Roll the cheek coat around the jaw in overlapping locks."""
    band = slice(5, 24)
    profile = np.vstack([MANTLES[name], [45, 350]])
    angle = abs(u[band])
    arc = angle-np.pi*.5
    weight = np.exp(-(arc/.614)**4)
    tuft = np.array([0, 0, 0, 12, 0, 0, 1, 5, 0, 2, 5, 16, 0, 3, 15, 8, 5, 5, 0])
    if name == 'maine':
        tuft = np.array([0, 12, 0, 1, 6, 18, 0, 3, 5, 15, 0, 2, 6, 6, 16, 9, 7, 5, 0])
    if name == 'linuGold':
        tuft = np.array([0, 0, 0, 6, 0, 0, 1, 7, 0, 2, 2, 4, 0, 1, 3, 5, 4, 3, 0])
    # The roots stay round in the turning plane. Every tuft follows
    # the changing depth of the lower jaw towards the ruff.
    flare = tuft[:,None]*(1-np.exp(-(arc/.24)**2))
    width = profile[:,0,None]-flare
    x[band] += weight*(np.sign(u[band])*width*np.cos(arc)-x[band])
    depth = np.array([124,125,125,121,122,121,117,113,114,112,109,103,105,103, 93,112,139,158,172])[:,None]
    if name == 'linuGold':
        depth = np.array([156,157,159,158,164,155,149,148,153,149,144,136,142,140,137,129,118,102,153])[:,None]
    r = np.where(arc>0, depth+10., np.minimum(156., 309-depth))
    r *= np.clip(width/164, .28, 1.)
    z = depth-r*np.sin(arc)
    d[band] += weight*(z-d[band])
    # Let the neck tuck up behind the cheeks. Comb the underside
    # of the last lock in the direction of the long shoulder fur.
    slope = np.interp(profile[:,1], [135,234,277,337], [10,25,31,12])[:,None]
    y = profile[:,1,None]-slope*np.sin(arc)-.23*flare
    y -= np.maximum(arc,0.)*smooth(281.,330.,y)*17.
    h[band] += weight*(y-h[band])

    # Five rows across the base of the locks, from the lower
    # whiskers to the nape. The low points wrap the shoulder
    # instead of forming a continuous ledge under the face.
    lower = np.array([
        [[164,310,194], [206,298,149], [220,297,103], [206,286,70], [163,297,56]],
        [[149,324,176], [202,313,132], [226,318, 90], [218,303,57], [150,311,49]],
        [[127,340,165], [196,334,125], [230,340, 78], [210,325,53], [136,321,61]],
        [[100,336,169], [162,336,135], [219,358, 78], [184,339,57], [106,327,79]],
        [[ 73,333,175], [ 92,340,151], [169,340, 95], [139,335,78], [ 76,328,85]],
    ], dtype=float)
    if name == 'maine':
        lower = np.array([
            [[161,321,191], [199,311,145], [221,323, 90], [206,306,61], [156,312,47]],
            [[148,333,172], [208,330,124], [228,342, 76], [212,323,51], [148,321,45]],
            [[129,348,155], [201,343,117], [243,357, 66], [218,341,45], [138,332,56]],
            [[104,340,165], [172,356,127], [218,353, 75], [194,349,59], [113,333,74]],
            [[ 71,341,178], [120,346,147], [204,374, 87], [153,338,75], [ 95,337,86]],
        ], dtype=float)
    elif name == 'linuGold':
        h[17] += 13.*np.exp(-((abs(u[17])-1.04)/.17)**2)
        # Three shorter, rounder locks fan out over the amber bib.
        lower = np.array([
            [[148,305,203], [168,287,171], [182,282,140], [162,256,103], [135,264,71]],
            [[137,321,185], [163,301,161], [179,292,137], [164,270,99], [129,281,66]],
            [[122,329,167], [158,317,142], [171,306,129], [159,285,88], [117,298,69]],
            [[103,333,161], [143,329,124], [146,312,118], [142,299,82], [102,309,74]],
            [[ 74,330,172], [105,330,126], [122,316,110], [116,306,82], [ 81,319,89]],
        ], dtype=float)
    for sign in (-1, 1):
        sector = 14+sign*np.arange(7,12)
        x[18:23,sector] = lower[...,0]*sign
        h[18:23,sector] = lower[...,1]
        d[18:23,sector] = lower[...,2]

    if name in ('ragdoll', 'maine'):
        # The outer fibres sweep out towards the ear, then bend up
        # at the tip. Keep the back of the head full between locks.
        root = abs(u[5:22])
        sweep = np.array([0., .21, .52, 1.04, .45, .51, .68, 1.16, .53,
                          .61, .75, 1.02, .76, .88, 1.05, .69, .34])[:, None]
        turn = np.array([0., -3, -2, -6, -8, -9, -7, -9, -8,
                          -6, -6, 0, 2, 4, 6, 5, 2])[:, None]
        locks = sweep*np.exp(-((root-2.425)/.33)**2)
        strength = 1. if name == 'maine' else .91
        d[5:22] -= 55.*strength*locks
        x[5:22] += 21.*strength*np.sign(x[5:22])*locks
        h[5:22] += turn*np.exp(-((root-2.56)/.59)**2)
        # Round the brow into the short bridge without pulling the outer
        # corners of the eyes back around the side of the head.
        if name == 'ragdoll':
            bend = np.interp(h, [93, 143, 162, 185, 208, 228, 243, 255, 267, 289, 310],
                                 [0., -4, -7, -6, -2, 4, 8, 6, -5, -2, 0])
            d += bend*smooth(200, 283, d)
        else:
            bend = np.interp(h, [123, 182, 204, 221, 243, 256, 269, 282, 305],
                                 [0., -3, -2, 1, 6, 3, -3, -2, 0])
            d += bend*smooth(203, 280, d)

        # Leave a rounded platform beneath the moving lip. Maintain
        # the same throat diameter at the neck and between the paws.
        chin = smooth(176, 248, d)*(1-smooth(28, 94, abs(x)))
        jaw = 12. if name == 'ragdoll' else 17.
        h += chin*jaw*smooth(282., 344., h)
        d += chin*6.*smooth(291., 340., h)

    # Roll the last parallels into the throat and leave skin under
    # the moving lower lip. The rear of the skull stays convex.
    front = 1-smooth(.66, 1.28, abs(u[17:23]))
    h[17:23] -= front*np.array([0,0,1,3,7,12])[:,None]*.91
    d[17:23] -= front*np.array([0,0,3,9,15,24])[:,None]
    h[-2:] -= np.array([16,19])[:,None]*.91
    fold = np.exp(-((abs(u[-2])-1.47)/.49)**2)
    x[-2] *= 1+.74*fold
    d[-2] -= 22*(1-smooth(1.47, 2.42, abs(u[-2])))+13*fold


def silhouette(name, x, h, d, u):
    if name not in MANTLES:
        return
    if name in ('ragdoll', 'maine', 'linuGold'):
        ruff(name, x, h, d, u)
        return
    a = abs(u)
    curve = np.asarray(MANTLES[name])
    n = len(curve)
    # The whisker roots remain on the short muzzle while the outer
    # locks arch over them and follow the turning plane of the cheek.
    band = slice(5, n+5)
    angle = a[band]
    weight = np.exp(-((angle-1.57)/.58)**4)
    reach = 1-.47*(angle-1.57)**2
    # Narrow each tip in depth as well as in profile. A tuft ends in
    # a point with its roots still rounded over the zygoma.
    edge = curve[:, 0]
    tooth = np.maximum(0., edge-.5*(np.roll(edge, 1)+np.roll(edge,-1)))
    tooth[[0, -1]] = 0.
    weight *= 1-.63*smooth(2., 17., tooth[:, None])*smooth(.01, .39, abs(angle-1.57))
    width = curve[:,0,None]*np.sign(u[band])*reach
    x[band] += weight*(width-x[band])
    h[band] += weight**1.3*(curve[:,1,None]-h[band])
    # Align the undersides of longer locks near the base of each ear.
    guard = np.array([0, 0, -1, -3, 0, -1, -1, -2, -3, 0,
                       1, 1, 4, 12, 16, 22, 29, 31])[:,None]
    d[band] -= guard*weight
    h[band] += np.clip(.16*(d[band]-130),-12,14)*weight
    # Round the lower return towards the jaw. The deepest row of the
    # fringe recedes from the whisker pads, clear of the folded paws.
    cut = smooth(279, 341, h[band])
    h[band] -= cut*(2+3*smooth(89, 168, d[band]))*weight
    if name == 'maine':
        d[band] -= 14*cut*weight
