"""Continuous coat strokes around the ribs, spine and hips."""

import numpy as np

from .atlas import mix, smooth


# From the spine, over the side, and into the chest, plus half thickness.
# Independent brush paths allow the ribbons to fan out on the folded leg.
RIBS = {
    'orange': ((363, 382, 423, 19), (438, 472, 503, 23), (497, 558, 584, 20),
               (576, 639, 636, 28), (676, 701, 765, 22), (786, 777, 846, 29),
               (855, 856, 918, 26), (940, 951, 964, 24)),
    'lihua': ((363, 373, 419, 13), (410, 428, 453, 14), (462, 489, 509, 13),
              (531, 537, 566, 12), (576, 599, 634, 13), (632, 661, 685, 12),
              (694, 719, 743, 14), (774, 773, 799, 14), (857, 822, 856, 12),
              (923, 901, 922, 15)),
    'silver': ((379, 427, 435, 29), (478, 522, 529, 26), (597, 614, 681, 25),
               (702, 791, 818, 23), (851, 916, 905, 24)),
    'maine': ((353, 414, 478, 22), (422, 484, 495, 27), (517, 566, 533, 29),
              (600, 650, 602, 34), (693, 736, 675, 32), (798, 816, 742, 35),
              (883, 901, 834, 26), (973, 972, 918, 29)),
    'linuBrown': ((341, 391, 440, 20), (427, 472, 486, 24), (529, 532, 590, 35),
                  (646, 616, 648, 28), (754, 729, 763, 38), (858, 835, 863, 31),
                  (974, 932, 927, 32)),
    'linuGold': ((391, 440, 485, 19), (482, 523, 539, 22), (549, 602, 612, 23),
                 (631, 676, 705, 19), (704, 758, 778, 22), (792, 839, 856, 24),
                 (876, 898, 908, 21), (953, 959, 966, 22)),
}


def guard(x, h):
    """A tapered lock with a swept side and a recessed root."""
    wave = np.cos(x+1.4*np.sin(.32*x+.008*h)+.013*h)
    apex = 1-np.sqrt(np.maximum(0., .5-.5*wave))
    return 1.92*apex-.53+.18*np.sin(2.3*x-.019*h)


def stripes(name, x, h, d, angle):
    side = 2.-angle*(2/np.pi)
    edge = np.minimum(1., side)
    front = np.maximum(0., side-1.)
    if name in ('linuBrown', 'orange', 'lihua'):
        arc = np.sin(edge*np.pi*.5)**1.64
    else:
        arc = np.sin(edge*np.pi*.5)**1.1
    stripe = np.zeros_like(x)
    upper_ribs = -np.inf
    long = name in ('maine', 'linuGold')
    for i, (back, shoulder, chest, radius) in enumerate(RIBS[name]):
        s = .36+1.2*i
        reach = 1.71+.15*np.sin(i*1.97)
        fade = 1-smooth(1.17, reach, side)
        y = back+(shoulder-back)*arc+(chest-shoulder)*smooth(0, .79, front)
        y += np.sin(2*np.pi*edge)*np.sin(s)*(10 if long else 15)
        y += (13 if long else 8)*np.sin(4*side+.8*i)*np.sin(np.pi*edge)
        width = radius*(1+.26*np.sin(4*side+s))*np.sqrt(fade)
        if long:
            lock = guard(23*side+s, h)
            if name == 'maine':
                # Wider arcs and a single pointed lock break up each band
                # where it turns away from the centre of the back.
                y += 25*np.sin(edge*np.pi-.24*i)*np.sin(edge*np.pi) + 11*guard(15*side+s, h)
            else:
                y += 15*lock
            width *= .93+.12*np.cos(15*side+i)
        if name == 'lihua':
            y += 2.7*np.sin(.37*h+.36*x+.04*d)+1.86*np.sin(.45*x+.39*d+.17*h)
        if name == 'linuBrown':
            y += 21*np.sin(edge*np.pi*1.86+1.2)*np.sin(edge*np.pi)
        if name == 'silver' and i < 3:
            upper_ribs = np.maximum(upper_ribs, width-abs(h-y))
        stripe = np.maximum(stripe, fade*(1-smooth(width-2.1, width+2.1, abs(h-y))))
    if name == 'lihua':
        spine = (1-smooth(11, 17, x))*smooth(2.4, 2.84, angle)
        stripe = np.maximum(stripe, spine*(.91+.09*np.sin(.15*h)))
    if name == 'silver':
        return silver_back(x, h, d, angle, stripe, upper_ribs)
    return stripe


def silver_back(x, h, d, angle, stripe, upper_ribs):
    """Join the silver tabby's three dorsal stripes to the ribs and hip whorls."""
    # The lower two bands turn down and taper over the folded thigh.
    sweep = smooth(41, 158, x)
    hook = 21-10*sweep-np.hypot(h-697-55*sweep, np.maximum(0, x-127))
    hem = h-813-65*smooth(62, 182, x)
    ribs = np.maximum(upper_ribs, np.maximum(hook, hem))

    # Round the outside junctions, then trim the inner edge to one curve
    # so no rib can protrude into the pale channels beside the spine.
    offset = x-60-13*np.sin(.022*h)
    width = (16+2.5*np.cos(.028*h))*smooth(315, 400, h)-1
    blade = width-offset
    radius = 32
    join = np.maximum(0, radius-abs(ribs-blade))
    outer = np.maximum(blade, ribs)+join**2/(4*radius)
    spine = 15+2*np.cos(.023*h)-x
    back = np.maximum(spine, np.minimum(outer, width+offset))

    # Fit the spiral to the seated thigh. At the rear, interpolate signed
    # stroke distances before inking to keep the edge of the whorl crisp.
    u, v = (d+172)/157, (h-751)/178
    r = np.hypot(u, v)
    spiral = np.cos(r*9.7+np.arctan2(v, u)+.47)
    whorl = np.maximum((.139-r)/.031, (spiral-.28)/.11)
    mask = smooth(111, 192, x)*smooth(533, 621, h)
    side = (1-mask)*stripe+mask*smooth(-1, 1, whorl)
    bridge = (1-mask)*back+mask*2*whorl
    rear = smooth(1.8, 2.11, angle)
    return side*(1-rear)+rear*smooth(-2.4, 2.4, bridge)


def rex(x, y):
    """Individual asymmetrical crescents over a wavy coat."""
    x = x+.29*y+9*np.sin(.057*y)+11*np.sin(.013*y+.041*x)
    y = y+17*np.cos(.041*x)+6*np.cos(.061*y+.03*x)
    u, v = x/68, y/53
    j = np.floor(v+.5)
    i = np.floor(u+.5*j+.5)
    local = u+.5*j-i
    height = v-j
    phase = (i*8.123+j*14.573)
    angle = np.sin(phase)*2.3
    a = local*np.cos(angle)-height*np.sin(angle)
    b = local*np.sin(angle)+height*np.cos(angle)
    size = .365+.056*np.cos(phase*17.8)
    curl = 1-smooth(size-.04, size+.03, np.hypot(a, b))
    cut = smooth(size-.055, size+.01, np.hypot(a+.142, b-.152))
    return curl*cut*(.43+.47*np.cos(phase*4.1)**2)


def mantle(col, name, p, h, d, angle):
    """Continue the ruff from the front sheet over the shoulder blades."""
    dark, light = p['tabby'], p['light']
    t = angle/np.pi
    if name == 'ragdoll':
        layer = guard(38*t+1.4, h)
        hem = 623-89*t-55*np.sin(t*np.pi)+38*layer
        underfur = 1-smooth(hem-5, hem+5, h)
        shade = (.236+.185*smooth(492, 489+49*layer+85, h))*smooth(.271, .818, t)
        col = mix(col, mix(light, p['fur'], shade), underfur)
        second = 638+39*guard(30*t-2, h)-44*t
        tuft = (1-smooth(second-8, second+6, h))*(1-underfur)
        col = mix(col, light, .54*tuft)
        # A second, warmer ruff lies above the white mantle.
        collar = 379+74*t-45*np.sin(t*2.4)+35*guard(46*t-2., h)
        col = mix(col, p['fur'], (1-smooth(collar-14, collar+8, h))*smooth(.41, .92, t))
        v = h-40*guard(t*32+31, h)+69*t
        col = mix(col, light, .25*(1-smooth(675, 685, v)))
        col = mix(col, dark, .17*smooth(731, 740, v)+.26*smooth(835, 858, v))
        col = mane(col, name, p, angle, h)
    elif name == 'maine':
        edge = .49-.31*smooth(391, 625, h)+.043*guard(h*.118, d)
        bib = 1-smooth(edge-.015, edge+.011, t)
        col = mix(col, light, bib)
        fringe = (1-smooth(edge+.04, edge+.052, t))*(1-bib)
        col = mix(col, light, .58*fringe)
        col = mane(col, name, p, angle, h)
    elif name in ('linuGold', 'linuBrown'):
        col = mix(col, dark, .31*(1-smooth(419, 536, h))*smooth(.53, .95, t))
    elif name in ('golden', 'shaded'):
        wisps = 41*guard(31*t, h)
        tip = smooth(612+wisps, 633+wisps, h)*smooth(.7, .93, t)
        col = mix(col, p['fur'], .63*tip)
        col = mix(col, light, .14*smooth(737, 846, h-32*guard(43*t, h)))
    return col


def calico(p, x, h, d):
    """Wrap the asymmetrical markings over the neck, ribs and both knees.

    All regions use the same rest-space coordinates. A spot that straddles
    an elbow, a UV seam or the edge of a flank keeps an unbroken outline.
    """
    side = x+6*np.sin(.043*h+.029*d)+3*np.cos(.082*d+.052*x)
    row = h+8*np.cos(.038*x-.018*d)+4*np.sin(.069*d+.038*h)
    depth = d+5*np.sin(.066*x+.032*h)+9*np.cos(.035*h-.041*d)

    def spot(cx, cy, cd, rx, ry, rd, slope=0.):
        z = row-cy
        r = ((side-cx-z*slope)/rx)**2+(z/ry)**2+((depth-cd)/rd)**2
        return 1-smooth(.942, 1.058, r)

    # Clear the white forelegs with one curve through the armpit. It
    # bends over the raised knee and continues across the flank seam.
    arc = row+.55*(abs(side)-205)-.32*(depth+60)
    lower = smooth(622, 630, arc)
    front = smooth(-195, -158, depth)
    knee = 1-front*(1-lower)
    ginger = np.maximum.reduce((
        spot(-159, 395, 36, 80, 84, 124, -.16),       # shoulder cap
        spot(-122, 472, -164, 112, 119, 129, -.29),   # over the withers
        knee*spot(-232, 858, -95, 108, 129, 164, .27),
        spot(-116, 763, -315, 133, 96, 125, .19),
        knee*spot(203, 652, -72, 125, 145, 181, .17),
        knee*spot(235, 590, -213, 115, 103, 116, .22),
    ))
    charcoal = np.maximum.reduce((
        spot(165, 465, 68, 72, 83, 104, -.10),
        spot(79, 467, -151, 114, 142, 128, .22),     # two linked lobes
        spot(53, 570, -268, 152, 112, 134, -.51),
        knee*spot(-210, 719, -66, 129, 129, 164, -.16),
        knee*spot(-205, 729, -230, 101, 93, 124, .28),
        spot(245, 854, -88, 84, 96, 149, -.49),
        spot(194, 843, -256, 114, 64, 101, -.21),
    ))
    return mix(mix(p['fur'], p['patchB'], ginger), p['patchA'], charcoal)


def mane(col, name, p, angle, h):
    """A row of overlapping curved locks combed away from the face."""
    t = angle/np.pi
    if name == 'ragdoll':
        layers = ((415, 362, 409, 38), (501, 451, 470, 52), (605, 507, 554, 56))
        tint = p['fur']
    else:
        layers = ((415, 362, 363, 48), (516, 417, 405, 58), (649, 498, 459, 51))
        tint = p['fur']
    side = smooth(.173, .45, t)
    for i, (front, flank, back, length) in enumerate(layers):
        s = h*(.0019+.00022*i)+i*.74
        u = (t*(6.3-i*.38)+s+.123*np.sin(t*14.7+i))%1
        v = np.abs(u-.5)*2
        sweep = np.sqrt(np.maximum(0., 1-(1-v)**1.66))
        hem = np.interp(t, [0, .47, 1], [front, flank, back])
        height = hem+length*(.5-sweep)+16*np.sin(t*9+2.8*i)
        heavy = smooth(.06, .45, v)*(1-smooth(.68, .998, v))
        width = 4+heavy*15
        shade = smooth(height-2, height+2, h)*(1-smooth(height+width, height+width+4, h))
        if name == 'ragdoll':
            col = mix(col, p['light'], .63*side*(1-smooth(height-4, height+4, h))
                      *smooth(hem-length-9, hem-.48*length, h))
            col = mix(col, tint, .32*shade*side)
        else:
            edge = .71-.09*i
            transition = 1-smooth(edge-.13, edge, t)
            pale = (1-smooth(height-3, height+4, h))*smooth(hem-length-6, hem-.5*length, h)
            col = mix(col, p['light'], side*transition*pale)
            col = mix(col, tint, .51*shade*side*transition)
    return col


def plume(p, name, angle, v):
    """Sweep the long hairs over the curl, with light on the outside edge."""
    d = angle-np.pi+.17*np.sin(10*v)
    outside = np.sin(d+.27)
    point = 2*np.abs((2.73*v+.25*np.sin(d)+.12)%1-.5)
    crest = np.sqrt(np.maximum(0., 1-(1-point)**1.14))
    quill = .051*np.cos(2*d-.45)+.014*np.sin(7*d+.55)+.007*np.sin(10*d-9*v)
    stroke = v+.013*np.sin(21*v+3*d)-quill
    if name == 'maine':
        dark = smooth(-.119,.078,np.cos((stroke-.043)*np.pi*7.62))
        dark = np.maximum(dark, smooth(.911, .927, stroke))
        col = mix(p['fur'], p['tabby'], dark)
        tip = .815-.187*(1-crest)+.125*np.sin(32*v+2*d)
        sun = smooth(tip-.025, tip+.04, outside)
        sun *= smooth(.18, .29, v)*(1-smooth(.74, .89, v))
        return mix(col, p['light'], .80*sun*(1-dark*.74))
    t = .63*smooth(-.16, .87, np.cos((stroke+.08)*np.pi*8.66))
    t += .37*smooth(.61, .84, outside+.14*(1-crest))
    return mix(p['fur'], p['tabby'], smooth(.045, .18, v)*(.62+.38*t))
