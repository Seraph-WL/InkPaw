"""Shape the temples, short nasal bridge and lower jaw around the eyes.

Measurements are in the same drawing coordinates as Skull and Pinna.
The open lip must still find the front of the chin as the head tilts.
"""
from typing import NamedTuple

import numpy as np

from .atlas import mix, smooth
from .cheeks import classic_paint, brush, wrapped


class Profile(NamedTuple):
    nose_drop: float
    temple: float
    shorten: float
    bridge_y: float
    bridge: float
    chin: float
    brow: float
    ear_lift: float


PROFILES = {
    'black': Profile(4, 20, 10, 247, 7, 8, 7, 2),
    'white': Profile(6, 17, 12, 245, 7, 8, 3, 0),
    'calico': Profile(4, 16, 12, 247, 5, 5, 6, 0),
    'lihua': Profile(4, 18, 15, 255, 7, 5, 5, -5),
    'linuBrown': Profile(1, 18, 14, 246, 6, 4, 6, 2),
    'linuGold': Profile(5, 20, 13, 256, 10, 14, 7, 12),
    'tuxedo': Profile(4, 15, 16, 243, 7, 14, 1, -5),
    'siamese': Profile(6, 17, 16, 268, 19, 16, 7, 10),
    'devon': Profile(2, 12, 10, 249, 7, 19, -3, 1),
    'golden': Profile(3, 12, 8, 244, 5, 0, 3, -5),
    'shaded': Profile(5, 15, 10, 249, 5, 0, -3, -9),
    'grey': Profile(1, 16, 7, 244, 4, 1, 2, -10),
    'orange': Profile(4, 14, 11, 252, 6, 2, 4, 4),
    'silver': Profile(5, 15, 12, 244, 7, 1, 6, -3),
}


# Right cheek radii from the turn of the skull down to the chin. The
# notches of the silver shaded coat belong to the outer guard hairs.
JOWLS = {
    'golden': (146, 171, 185, 196, 202, 206, 208, 208, 207, 207, 207, 206, 205, 198, 170, 121, 79),
    'shaded': (137, 173, 187, 192, 185, 198, 201, 205, 201, 210, 212, 212, 212, 203, 179, 124, 82),
    'grey': (145, 171, 181, 193, 200, 203, 205, 206, 206, 207, 208, 209, 209, 203, 176, 123, 82),
    'orange': (136, 163, 181, 191, 196, 199, 201, 202, 201, 200, 198, 196, 192, 181, 155, 106, 77),
    'silver': (129, 162, 177, 186, 191, 194, 196, 197, 197, 197, 197, 196, 194, 187, 160, 111, 74),
}


WHISKER_LIFT = {'black': 28, 'white': 47, 'calico': 29, 'lihua': 10, 'golden': 19, 'shaded': 26, 'grey': 30, 'orange': 9, 'silver': 12}


def jowl(name, x, h, d, side, t):
    turn, lift, hollow = {
        'golden': (26, 12, 16), 'shaded': (11, 4, 12), 'grey': (27, 15, 23),
        'orange': (25, 10, 16), 'silver': (24, 14, 16),
    }[name]
    band = slice(4, 21)
    radius = np.max(abs(x[band]), axis=1)
    width = np.array(JOWLS[name])/radius
    x[band] *= 1+(width[:, None]-1)*smooth(.32, 1.37, side[band])
    blend = smooth(.412, 1.28, side)*(1-smooth(1.85, 2.59, side))
    d += turn*blend*smooth(.23, .53, t)*(1-smooth(.85, .977, t))
    rise = np.exp(-((t-.665)/.115)**2)
    drop = np.exp(-((t-.855)/.053)**2)
    h -= lift*(smooth(.36, .706, t)*(1-smooth(.871, .98, t))+.6*rise-.38*drop)*blend
    if name == 'shaded':
        # Round off the return under each small tuft. Keep its edge
        # outside the previous lock when the cheek broadens.
        for k, fall in ((8, 7.), (11, -3.), (12, 17.), (13, 5.)):
            h[k] += fall*np.exp(-((side[k]-1.568)/.339)**2)
    # Ease the two cheek pads into the chin and then into the throat.
    # The centre of the arc is visible even from above the desk.
    h -= hollow*smooth(.85, .982, t)*(1-.66*smooth(205, 280, d))
    lip, cheek, chin = {
        'golden': (4.7, 5.2, 13.5), 'shaded': (4.8, 2.6, 10.5),
        'grey': (4.3, 6.5, 12.5), 'silver': (4.6, 1.7, 10.), 'orange': (7., 0., 0.),
    }[name]
    curve = lip*np.exp(-((abs(x)-78)/46)**2)+cheek*np.exp(-((abs(x)-128)/62)**2)
    h += curve*smooth(.714, .912, t)*(1-smooth(.924, .976, t))*smooth(171, 221, d)
    h += chin*np.exp(-(x/57.)**2)*smooth(.749, .921, t)*smooth(183, 238, d)
    if name != 'orange':
        h += 4.*smooth(.695, .835, t)*(1.-smooth(.859, .973, t))*smooth(.56, 1.38, side)
    h -= .128*np.maximum(0., 190.-d)*smooth(.435, .872, t)
    d += 14.*smooth(.45, .87, t)*(1-smooth(34, 148, d))
    # Round the muzzle between the nose leather and the jaw.
    pad = {'grey': 14., 'golden': 12., 'shaded': 11., 'silver': 7., 'orange': 8.}[name]
    d += pad*np.exp(-((h-304.)/41.)**2-(x/71.)**4)*smooth(196, 254, d)
    h -= 4.*blend*smooth(.9, .97, t)*(1-smooth(.976, 1., t))
    h += 1.8*np.exp(-((t-.91)/.052)**2)*blend
    if name in ('golden', 'grey', 'shaded'):
        # Roll the high forehead forward over the brows. Concentrate
        # the depth on the front half, with a smooth return to the poll.
        front = np.interp(t, [0, .014, .038, .08, .14, .23, .32, .4],
                          [66, 63, 55, 48, 38, 19, 3, 0])
        rear = np.interp(t, [0, .014, .038, .08, .14, .23], [66, 50, 34, 20, 8, 0])
        d += rear+(front-rear)*smooth(65, 171, d)
        x *= 1.+.058*np.exp(-((t-.179)/.13)**2)
        # Round off the chin between the whisker pads. The front of
        # the jaw stays broad while the sides curve up to the cheeks.
        depth = {'golden': 5., 'grey': 4.5, 'shaded': 3.}[name]
        rise = depth*np.exp(-(x/74.)**2)-4.*np.exp(-((abs(x)-139.)/43.)**2)
        h += rise*smooth(.741, .911, t)*smooth(172, 227, d)
        cheek = smooth(.62, 1.4, side)*(1.-smooth(1.8, 2.54, side))
        d += 31.*cheek*smooth(.42,.71,t)*(1.-smooth(.833,.944,t))
        d += 16.*cheek*smooth(1.05,1.6,side)*np.exp(-((t-.74)/.19)**2)
        h -= 7.*cheek*np.exp(-((t-.79)/.066)**2)
        x *= 1.+cheek*(.026*np.exp(-((t-.46)/.13)**2)-.03*np.exp(-((t-.835)/.071)**2))
        if name != 'shaded':
            taper = .32*cheek[14:19]
            for axis in (x, h, d):
                axis[14:19] += taper*(.5*(axis[13:18]+axis[15:20])-axis[14:19])
    # Ease the last broad parallels into the chin. Keep this well below
    # the temple tufts of the silver shaded portrait.
    ease = .33*smooth(.65, 1.35, side[16:20])
    for grid in (x, h, d):
        grid[16:20] += ease*(grid[15:19]+grid[17:21]-2*grid[16:20])


# Width of the cheek from the top of the temple to its return beneath
# the whiskers. The chestnut portrait has two additional rows of tufts.
CHEEKS = {
    'black': (140, 156, 169, 176, 167, 178, 184, 186, 176, 180, 182, 176, 165, 134, 103, 68),
    'white': (143, 158, 164, 166, 175, 191, 163, 176, 181, 180, 175, 165, 169, 156, 117, 76),
    'calico': (148, 158, 175, 182, 170, 183, 191, 196, 183, 194, 198, 197, 183, 159, 123, 77),
    'lihua': (154, 167, 179, 189, 191, 191, 192, 192, 192, 191, 189, 184, 170, 137, 104, 70),
    'linuBrown': (148, 165, 184, 197, 199, 202, 205, 207, 203, 194, 199, 183, 173, 158, 149, 136, 121, 78),
}


def temples(name, x, h, d, side, t):
    # Bring the high part of the forehead forwards. The volume is above
    # the brow line in profile, clear of the eyes and their upper lids.
    rise = np.interp(t, [0.,.014,.038,.08,.14,.23,.32,.4], [38,37,36,32,25,14,2,0])
    d += rise*(.31+.69*smooth(72,180,d))
    width = np.array(CHEEKS[name])
    band = slice(5, 5+len(width))
    radius = np.max(abs(x[band]), axis=1)
    x[band] *= 1+(width/radius-1)[:, None]*smooth(.31, 1.34, side[band])
    fullness = smooth(.62, 1.43, side)*(1-smooth(1.77, 2.48, side))
    roll = smooth(.27, .52, t)*(1-smooth(.829, .949, t))
    reach = {'black': 43., 'white': 47., 'calico': 46., 'lihua': 37., 'linuBrown': 29.}[name]
    d += reach*fullness*roll
    h -= 8.*smooth(.86, .967, t)
    if name == 'linuBrown':
        # A succession of shorter locks turns under the wide cheek.
        arc = side[band]-np.pi*.5
        taper = np.exp(-(arc/.74)**6)
        swept = np.sign(x[band])*width[:,None]*np.cos(arc)
        x[band] += taper*(swept-x[band])
        height = np.array([143,166,186,205,206,219,235,248,266,267,282,
                           296,308,317,318,326,335,341])
        h[band] += taper*(height[:,None]+.15*(d[band]-146)-h[band])
        h -= 6.*smooth(.783, .973, t)
        # Carry three curved tips down to the edge of the pale beard.
        for row, turn, length in ((20, 1.25, 11.), (21, 1.043, 15.), (22, .836, 16.)):
            lobe = np.exp(-((side[row]-turn)/.324)**2)
            h[row] += length*lobe
            d[row] += .82*length*lobe
        h[23] += 4.*np.exp(-((side[23]-.96)/.52)**2)
    else:
        h -= .073*np.maximum(0., 197.-d)*smooth(.47, .88, t)
        if name in ('white', 'calico'):
            h -= 13.*np.exp(-((abs(x)-113)/63)**2)*smooth(.69,.905,t)*smooth(142,219,d)
        if name == 'black':
            h += 4.*fullness*smooth(.65,.815,t)*(1.-smooth(.89,.96,t))
    if name in ('black', 'calico', 'white'):
        # Ease the grooves between tufts after spreading the temple.
        i = {'black': (9,13), 'white': (11,16), 'calico': (9,13)}[name]
        for k in i:
            h[k] += (5. if k < 12 else 12.)*np.exp(-((side[k]-1.57)/.381)**2)
    if name == 'lihua':
        # A chunkier muzzle with a broad flat chin.
        d += 8.*np.exp(-((h-311)/42)**2-(x/78.)**4)*smooth(197,264,d)
    # Let the cheek turn under the cheekbone, smoothing the return at
    # the throat. Keep the lowest point in the centre of the chin.
    if name != 'linuBrown':
        gain = smooth(.69, .85, t)*smooth(.65, 1.47, side)
        h -= 4.*gain*(1-smooth(.91, .986, t))
        x *= 1.-.027*gain*(1-smooth(.9,.97,t))
    if name == 'calico':
        h[17] += 21.*np.exp(-((side[17]-1.56)/.391)**2)
        h[18] += 7.*np.exp(-((side[18]-1.56)/.44)**2)
        h += 4.*np.exp(-((abs(x)-106)/67)**2)*smooth(.737,.907,t)
    # Ease the roots between tufts into the near and far sides of each temple.
    for row in {'white': (10,), 'calico': (8,12), 'linuBrown': (8,13)}.get(name, ()):
        peak = np.exp(-((side[row]-1.57)/.414)**4)
        h[row] -= 3.1*peak
        h[row+1] += 3.1*peak
        x[row+1] += np.sign(x[row+1])*2.3*peak
    if name in ('black','calico','white'):
        groove = 15 if name=='white' else 13
        sweep = np.exp(-((side[groove]-1.56)/.39)**4)
        h[groove] -= 2.*sweep
        h[groove+1] += 4.*sweep
        # A crease rolls into the moving cheek instead of cutting
        # straight through it when the nose turns away.
        grooves = {'black': (9,13), 'white': (11,16), 'calico': (9,13)}[name]
        for row in grooves:
            turn = .24*np.exp(-((side[row]-1.32)/.44)**4)
            for axis in (x, h, d):
                axis[row] += turn*(.5*(axis[row-1]+axis[row+1])-axis[row])
        if name == 'white':
            arc = np.exp(-((side-1.56)/.47)**4)
            h[9] += arc[9]
            h[10] += 9*arc[10]
            h[11] -= 6*arc[11]
            h[12] += 6*arc[12]
            h[15] += 12*arc[15]
            h[16] += 4*arc[16]
            h[17] += 8*arc[17]
            turn = np.exp(-((side[17]-1.41)/.596)**4)
            for axis in (x, h, d):
                axis[17] += .48*turn*(.5*(axis[16]+axis[18])-axis[17])
        h += 4.*smooth(.743,.919,t)*np.exp(-(x/78.)**2)
    h += 4.*smooth(.74, .93, t)*smooth(191,247,d)


def sculpt(name, style, x, h, d, u, t):
    if name not in PROFILES:
        return
    model = PROFILES[name]
    a, side = abs(x), abs(u)
    y = style.eye.y
    # Turn each orbital arch out towards the temple. The far corner
    # stays visible both at the level of the desk and in profile.
    outer = smooth(41, 112, a)*(1-smooth(.83, 1.36, side))
    d += model.temple*outer*np.exp(-((h-y)/55)**2)
    d -= model.shorten*smooth(y+10, y+54, h)*smooth(187, 259, d)
    d += model.bridge*np.exp(-((h-model.bridge_y)/18)**2)*smooth(194, 273, d)
    if name == 'linuGold':
        d[-1] = 166.+10*np.cos(u[-1])
    elif name == 'tuxedo':
        # Broad at the temple, narrow below the sideburn.
        swell = np.exp(-((h-178)/67)**2)
        taper = smooth(205, 279, h)
        x *= 1+(.083*swell-.115*taper)*smooth(.35, 1., side)
        d += 21*smooth(.58, 1.45, side)*(1-smooth(1.75, 2.48, side))*np.exp(-((h-239)/67)**2)
        d -= 24.*smooth(.68, .92, t)*(1-smooth(.94, .996, t))*smooth(.54, 1.12, side)*(1-smooth(1.46, 2.25, side))
        h -= 10.*smooth(.65, .93, t)*smooth(.52, 1.14, side)*(1-smooth(.937, .986, t))
        h -= 4.*smooth(.84, .99, t)+6.*smooth(.836, .98, t)
        d += 13.*smooth(.85, 1., t)
    elif name == 'siamese':
        jaw = smooth(191, 294, h)
        x *= 1+(.14*jaw+.017)*smooth(.51, 1.17, side)
        d += 26*smooth(.58, 1.46, side)*(1-smooth(1.75, 2.14, side))*np.exp(-((h-236)/64)**2)
        # Let the mask turn under the cheek in a single arc. Taper
        # the nasal plane separately from the outer whisker roots.
        cheek = smooth(.48, 1.28, side)
        x *= 1-.104*smooth(218, 264, h)*(1-smooth(266, 306, h))*(1-cheek)
        x *= 1+cheek*np.interp(h, [142, 199, 220, 239, 259, 281, 305, 336],
                                [.0, .067, .016, -.043, -.018, .148, .239, .0])
        h -= 7*smooth(.84, 1., t)
        x *= 1-.082*smooth(.72, .94, t)
        h -= .19*np.maximum(0., 181.-d)*smooth(.72, .89, t)
        h += 12*cheek*smooth(.65, .86, t)*(1-smooth(.89, .98, t))
        h -= 5.*smooth(34, 72, a)*smooth(.73, .89, t)
        d += 9.*smooth(.67, .86, t)*(1-smooth(21, 95, d))
        d -= 3.*smooth(.63, .787, t)*(1-smooth(.889, .97, t))
    elif name == 'devon':
        x *= 1-.048*smooth(236, 288, h)*smooth(.61, .98, side)
        d -= 14*smooth(.7, 1.1, side)*(1-smooth(.91, .995, t))*(1-smooth(1.62, 2.4, side))*smooth(.7, .95, t)
        h -= 16*smooth(.8, 1., t)
        d -= 5*smooth(.69, .8, t)*(1-smooth(.92, .98, t))
        h += 5*np.exp(-((side-1.45)/.49)**2)*smooth(.72, .905, t)*(1-smooth(.945, .987, t))
    elif name in CHEEKS:
        temples(name, x, h, d, side, t)
    elif name in JOWLS:
        jowl(name, x, h, d, side, t)
    # Support the moving lip across the full Open range. Keep the extra
    # height on the front arc so it does not broaden the throat or jowls.
    support = smooth(176, 249, d)*(1-smooth(38, 91, abs(x)))*smooth(.763, .938, t)
    h += model.chin*support
    d += 9.*support
    # Lift the back edge of the lower ring toward the throat.
    h -= 11.*smooth(.924, .996, t)*(1-smooth(185, 239, d))
    # The crown turns over above the brow, clear of the eye sockets.
    crown = 1-smooth(.06, .28, t)
    h -= model.brow*crown
    x *= 1+.055*crown


def expression(name, x, h, d, u, t):
    """Work around the registered eyes and mouth in portrait units.

    The outer cheek and the plane behind the whisker roots have different
    slopes. In particular, a descending mantle must keep its width as it
    turns back towards the neck, well past the horizontal silhouette.
    """
    side, a = abs(u), abs(x)
    arc = smooth(.35, 1.22, side)*(1-smooth(1.95, 2.84, side))
    front = 1-smooth(.50,1.28,side)
    upper = 1-smooth(.045,.43,t)
    lower = smooth(.46,.8,t)*(1-smooth(.895,.991,t))
    if name in JOWLS:
        swell = {'orange': 9, 'silver': 10, 'grey': 9, 'golden': 11, 'shaded': 11}[name]
        x += np.sign(x)*swell*arc*lower
        d += (6*arc+3*front)*lower
        h += 4*lower*arc+6*upper
        # Round the two halves of the lower arc independently. The
        # underside dips below the mouth between two soft cheek pads.
        chin = {'orange': 9, 'silver': 4, 'grey': 6, 'golden': 6, 'shaded': 7}[name]
        muzzle = np.exp(-((a-74)/52)**2)
        h += chin*(.38+.62*muzzle)*smooth(.724,.921,t)*smooth(148,238,d)
        if name == 'shaded':
            x *= 1-.034*arc*smooth(.12,.39,t)*(1-smooth(.76,.98,t))
    elif name in ('ragdoll','maine','linuBrown','linuGold'):
        forest = name == 'maine'
        classic = name in ('linuBrown','linuGold')
        h += (20 if forest else 14)*upper
        # The long hair falls off the zygoma onto the shoulder. The
        # kitten's mantle is nearly straight. The classical cats keep a
        # wide under-jaw and heavier nape below their swept cheek locks.
        drape = smooth(.54,.89,t)*(1-smooth(.934,.995,t))
        angle = smooth(.48,1.14,side)*(1-smooth(2.09,2.74,side))
        flare = angle*drape
        if classic:
            x -= np.sign(x)*6*arc*np.exp(-((t-.56)/.16)**2)
            x += np.sign(x)*(11*flare+4*lower*arc)
            h += (18 if name == 'linuGold' else 15)*flare
            d += 11*lower*arc
            d -= 12*lower*smooth(1.81,2.72,side)
        else:
            # Slim the upper temple and carry the mass lower. This
            # brings the outside of the cheek into the pale chest locks.
            x *= 1-.043*arc*np.exp(-((t-.493)/.187)**2)
            x += np.sign(x)*(6 if forest else 5)*flare
            h += (15 if forest else 19)*flare
            d += 9*flare*np.cos(side-.56)
            # At the underside of a full ruff, the muzzle should dip in
            # the centre and turn up before the longer cheek locks fall.
            jaw = smooth(.81,.942,t)*smooth(174,226,d)
            h += (5.5-16.0*smooth(3.,87.,a))*jaw
            if forest:
                # A Maine Coon's lower muzzle ends in a broad shelf,
                # independently of the fringe along the jaw.
                pads = smooth(.61,.76,t)*(1-smooth(.90,.997,t))*front
                x *= 1+.11*pads
                d += 11*pads*smooth(18,58,a)+6*lower*arc
                h += 6*pads*smooth(33,78,a)
    elif name == 'siamese':
        # A long straight nasal bridge, narrowing into a fine wedge.
        temple = np.exp(-((t-.591)/.155)**2)
        x *= 1-arc*(.026+.053*smooth(.42,.82,t)-.083*temple)
        h += 8*smooth(.60,.94,t)+13*upper
        # Draw the widest arc of the mask around the outer eye. Curve the
        # underside up from the point of the chin towards the whisker pad.
        h += 5*arc*temple
        h -= 6*smooth(11,51,a)*smooth(172,244,d)*smooth(.77,.942,t)
        h -= (8+3*np.exp(-((a-44)/32)**2))*smooth(.74,.946,t)
        d += 5*front*smooth(.54,.73,t)*(1-smooth(.78,.98,t))
    elif name == 'devon':
        # Leave the orbital shelf broad. Draw the point of the jaw in
        # below it, tapering the muzzle in depth as well as across.
        x *= 1-(.072+.095*arc)*smooth(.44,.84,t)
        # A short point at the centre, with a little curl at either side
        # of the whisker pad. Keep the moving mouth on its support.
        h -= 10*np.exp(-((a-39)/20)**2)*smooth(.79,.937,t)
        h += 13*smooth(62,109,a)*smooth(.48,.724,t)*(1-smooth(.928,.99,t))
        x += np.sign(x)*6*lower*arc
        # Keep the top of the wavy hairline clear of the eye sockets.
        h += 2.*upper
        d -= 5*front*lower
    elif name == 'tuxedo':
        # Taper the temple without pulling the bottom of the cheek into
        # the whiskers. The black sideburn lies beside the white muzzle.
        x *= 1-.048*arc*smooth(.24,.56,t)+.124*lower*arc
        h += 4*smooth(.50,.92,t)
        h += 22*lower*arc
        h -= (1+9*smooth(4,38,a))*(1-smooth(51,95,a))*smooth(.73,.936,t)
    elif name in ('black','white','calico','lihua'):
        x += np.sign(x)*5*lower*arc
        h += 3.5*lower*arc+5*upper


def pinna(name, sign, x, h, d, q, t):
    if name not in PROFILES:
        return
    h -= PROFILES[name].ear_lift*(1-smooth(.045, .87, t))
    if name in ('linuBrown', 'linuGold'):
        # Broad, low cups above the continuous shoulder mantle.
        tip = 1-smooth(.025,.84,t)
        h += (18 if name == 'linuGold' else 15)*tip
        x += (6 if name == 'linuBrown' else 4)*tip*np.sin(q)
        d += 8*np.cos(q)*np.sin(np.pi*t)
    if name in CHEEKS:
        spread, roll, forward, gather = {
            'black': (6, 14, 19, 12), 'white': (3, 10, 18, 14),
            'calico': (7, 14, 18, 13), 'lihua': (8, 2, 11, 6),
            'linuBrown': (7, 5, 6, 4),
        }[name]
        tip = 1.-smooth(.05,.88,t)
        outside = smooth(.12, .93, sign*np.sin(q))
        inside = 1.-smooth(-.86,.18,sign*np.sin(q))
        x += sign*(spread*tip+(roll*outside-gather*inside)*np.sin(np.pi*t))
        # The folded flanks of the pinna continue the forward dome of
        # the forehead and keep the base tucked into the temple.
        d += 19.*(1.-smooth(.72,1.,t))+forward*tip
        d -= .82*gather*inside*np.sin(np.pi*t)
        return
    if name == 'devon':
        # A scalloped outer rim above the downy, lighter lining.
        outer = smooth(.41, .91, sign*np.sin(q))
        roll = np.interp(t, [0, .24, .34, .45, .56, .639, .694, .76, .824, .882, .946, 1],
                         [0, 0, -4, -6, 5, -5, 8, -1, 6, -5, -1, 0])
        x += sign*(outer*roll+4.*(1-t))
        h += 4*t*outer*np.sin(30*t)
        # Roll the rounded tip over the shell, away from the face.
        tip = np.exp(-((t-.087)/.086)**2)
        h -= 1.5*outer*tip
        x += sign*2.*outer*tip
        x += sign*(8*(1-t)-2*outer)
        h += 21*smooth(.26,.93,t)+10*(1-t)
        lobe = np.exp(-((t-.81)/.133)**2)*outer
        x += sign*7*lobe
        h += 4*lobe
        d += 6*np.cos(q)*np.sin(np.pi*t)
    elif name in ('ragdoll','maine'):
        # A padded, rolled helix growing into the head at both ends.
        ear = np.sin(np.pi*t)**.72
        outer = smooth(.46,.88,sign*np.sin(q))
        x -= sign*((10 if name=='ragdoll' else 7)-2*t)
        d += ear*(13*np.cos(q)+5*outer)
        x += 3.4*ear*np.sin(q)
        h += 5*(1-t)
    elif name in ('tuxedo','linuGold'):
        x += sign*(6. if name=='tuxedo' else 9.)*(1-t)
        if name == 'tuxedo':
            x += 5*np.sin(q)*np.sin(np.pi*t)
    elif name == 'siamese':
        # Rounded outer ear, tapering into the temple.
        roll = smooth(.18, .84, sign*np.sin(q))
        x += sign*(5.*smooth(.08, .71, t)+12.*roll*np.sin(np.pi*t)+5.*roll*np.exp(-((t-.181)/.158)**2))
        d += 7*np.cos(q)*np.sin(np.pi*t)
        h += 10*(1-t)
    elif name in JOWLS:
        roll, spread, tip = {
            'golden': (6, 1, 9), 'shaded': (4, 7, 4), 'grey': (7, 4, 7),
            'orange': (6, 0, 9), 'silver': (5, 4, 6),
        }[name]
        outside = smooth(.16, .88, sign*np.sin(q))
        curve = np.exp(-((t-.24)/.238)**2)
        x += sign*(spread*(1-t)+roll*outside*curve)
        h -= tip*outside*curve
        top = outside*np.exp(-((t-.128)/.113)**2)
        h -= 2.*top
        x += sign*5.*top
        if name == 'orange':
            h += 14*(1-smooth(.03,.93,t))
        if name in ('golden', 'grey', 'shaded'):
            # A wider root grows into the raised temple.
            arc = np.sin(np.pi*t)
            x += 8.*np.sin(q)*arc+sign*(2.*(1.-t)-5.*top)
            h += outside*(tip-3.)*curve
            # A softly rounded rim above a wide concha. Carry a little
            # width all the way to the cap without lifting the tip.
            x += np.sin(q)*(1-smooth(.0,.18,t))*6.
            h += top*2.3
            d += 42.*(1.-smooth(.35, .99, t))+8.*np.cos(q)*arc


def short_stripes(name, p, coat, side, y):
    """Sweep the cheek stripes over the zygoma and fade their tips
    into the longitudinal nape stripes behind each ear.
    """
    if name == 'silver':
        waves = [(-34, 17, 1.41, 7, 1.87), (4, 15, 1.37, 9, 2.04),
                 (39, 10, 1.32, 8, 1.97)]
    elif name == 'lihua':
        waves = [(-31, 20, 1.30, 8, 1.87), (4, 14, 1.31, 10, 2.08),
                 (40, 15, 1.36, 9, 1.91)]
    else:
        waves = [(-5, 13, 1.37, 9, 1.97), (20, 15, 1.45, 10, 1.94)]
    mask = np.zeros_like(y)
    for origin, crest, turn, width, stop in waves:
        center = origin+crest*np.cos(3.75*(side-turn))
        width *= (.58+.44*smooth(.76,1.39,side))*(1-smooth(1.48,stop,side))
        if origin < -20 and name != 'lihua':
            width *= smooth(.87, 1.35, side)
        stripe = 1-smooth(width-1.1, width+1.5, abs(y-center))
        mask = np.maximum(mask, stripe*smooth(0., 1.8, width))
    # Hide the edge of the painted registration as the face turns
    # beyond the outermost sample of the front drawing.
    wrap = smooth(.78,1.11,side)*smooth(-81,-53,y)*(1-smooth(56,86,y))
    under = mix(p['fur'], coat, smooth(1.57,1.84,side))
    return mix(coat, mix(under, p['tabby'], mask), wrap)


def rounded_face(ink, p, reg, col, x, h, a, dx, y, depth, side, v):
    # Keep the central pad faintly lighter than the cheek coat. Carry the
    # drawn markings down to the undercut at the base of the muzzle.
    lift = smooth(reg.eye+9, reg.eye+71, y)
    y = y+.093*lift*(294-depth)
    width = np.interp(y-reg.eye, [-47, -21, 9, 40, 70, 91, 106, 121, 128],
                      [88, 111, 138, 138, 122, 96, 65, 32, 0])
    weight = smooth(reg.eye-13, reg.eye+24, y)*(1-smooth(.81, 1.45, side))
    weight *= 1-smooth(width-19, width, dx)
    weight *= 1-smooth(reg.jaw-18, reg.jaw-5, y)
    if ink.name in ('silver', 'orange'):
        # Keep the raised swept stripes intact up to the temples.
        high = smooth(reg.eye-36, reg.eye-9, y)*(1-smooth(reg.eye+78, reg.eye+117, y))
        extent = np.minimum(dx, np.maximum(width-4, 0.))
        dx += high*(extent-dx)
        weight = np.maximum(weight, high*(1-smooth(1.2, 1.83, side)))
    col = ink.swatch(reg.x+np.sign(x)*dx, y, col, weight, ink.clean_face())
    if ink.name in ('silver', 'orange'):
        col = short_stripes(ink.name, p, col, side, y-reg.eye)
    # The jaw curves back towards the throat. Trace its turning plane in
    # portrait units so the stroke stays on the two cheek pads as they move.
    reach = 1-smooth(.98,1.46,side)
    if ink.name == 'grey':
        # Keep the pale reflection from the rim of the ear off the temple.
        flank = smooth(.82, 1.19, side)*(1-smooth(1.54, 2.08, side))
        col = mix(col, p['fur'], flank*(1-smooth(reg.eye+5, reg.eye+51, y)))
    if ink.name == 'shaded':
        # The shaded cat has lighter locks at the underside, each curving
        # outwards to a fine point as it approaches the edge of the face.
        lock = (a/41.-.6*np.maximum(0.,v-.81))%1
        curl = np.sqrt(np.maximum(0., 4.*lock*(1.-lock)))
        edge = .856+.038*curl-.053*smooth(63,132,a)
        tuft = smooth(edge-.005,edge+.009,v)*(1-smooth(edge+.013,edge+.036,v))
        col = mix(col, p['tabby'], .44*tuft*reach*smooth(24,42,a))
    else:
        bottom, turn, gain = {
            'grey':   (373., .0067, .94), 'silver': (360., .0086, .96),
            'orange': (369., .0079, .94), 'golden': (376., .0072, .88)
        }[ink.name]
        edge = bottom-turn*np.maximum(0.,a-57.)**2
        if ink.name in ('grey','silver'):
            edge -= (8. if ink.name == 'grey' else 6.)*np.exp(-((a-32.)/22.)**2)
        dist = h-edge
        taper = 1. if ink.name == 'silver' else smooth(21,56,a)
        band = smooth(-2.,2.,dist)*reach
        stroke = (1-smooth(1.1*taper,2.85*taper+.7,abs(dist)))*taper
        stroke *= reach*smooth(.65,.82,v)*(1-smooth(.921,.962,v))
        if ink.name == 'grey':
            col = mix(col,p['tabby'],.89*band)
        elif ink.name == 'silver':
            col = mix(col,p['light']*.92,band*.76)
        else:
            col = mix(col,p['light'],band*.81)
        col = mix(col,p['ink'],stroke*gain)
    if ink.name in ('shaded','orange','golden'):
        # A single crescent in reflected colour below the round chin.
        w = np.maximum(0.,1-(a/32)**2)
        ridge = {'orange': 348., 'shaded': 366., 'golden': 368.}[ink.name]-10*(1-w)
        if ink.name == 'orange':
            col = mix(col,p['light'],smooth(321,330,h)*(1-smooth(30,41,a))*reach)
        crescent = 1-smooth(3.8*w,5.5*w+1.,abs(h-ridge))
        gain = {'shaded': .45, 'orange': .66, 'golden': .39}[ink.name]
        col = mix(col, p['tabby'],gain*crescent*smooth(0,.4,w)*reach)
    base = p['tabby'] if ink.name == 'grey' else p['light']
    return mix(col,base,.86*smooth(.931,.983,v))


def portrait(ink, style, p, col, q, v, angles, rings, surface):
    x, h, depth = (wrapped(a, q, v, angles, rings) for a in surface)
    sx, sy = ink.scale(style)
    reg = ink.guide
    a, side = abs(x)/sx, abs(q)
    y = reg.eye+(h-style.eye.y)/sy
    y -= PROFILES[ink.name].nose_drop*smooth(reg.eye, reg.nose, y)/sy
    dx = a*(1-.035*smooth(.61, 1.18, side))
    if ink.name in ('linuBrown', 'linuGold'):
        return classic_paint(ink, p, col, x/sx, y, q, v)
    if ink.name in CHEEKS:
        # Follow the registered nose across the broad cheek without
        # sampling the stroke around the lower edge of the drawing.
        weight = smooth(reg.eye-11, reg.eye+22, y)*(1-smooth(.64, 1.14, side))
        weight *= 1-smooth(reg.jaw-17,reg.jaw-3,y+.0032*a*a)
        if ink.name == 'calico':
            z = y+.128*(287-depth)
            span = np.interp(z, [170,193,210,218,229,238,258,275,291], [12,17,29,38,43,50,86,117,142])
            edge = np.where((x<0)[...,None], p['patchA'], p['patchB'])
            bib = 1-smooth(span-1.5,span+1.7,a)
            chin = smooth(253,272,z)*smooth(.785,.92,v)
            patch = mix(edge,p['fur'],np.maximum(bib,chin))
            part = np.maximum(smooth(.64,1.22,side),smooth(188,222,y))
            part = np.maximum(part,smooth(36.,63.,a)*(1.-smooth(122.,153.,y)))
            col = mix(col,patch,part*(1-smooth(1.68,2.35,side)))
        if ink.name == 'white':
            rim = .884-.065*smooth(23,115,a)
            cast = .81*smooth(rim-.011,rim+.007,v)+.11*smooth(1.02,1.82,side)
            coat = mix(p['fur'],p['tabby'],cast)
            col = mix(col,coat,np.maximum(smooth(.63,1.26,side),smooth(219,257,y)))
            # Two tapering hooks follow the side of the head, turning with
            # the coat as the jaw opens.
            hooks = brush(h, side, ((208,238,1.10,1.15,1.19,1.59,.036),
                                    (257,307,1.17,1.28,1.28,1.19,.033)),.019)
            col = mix(col,p['ink'],.66*hooks)
        if ink.name == 'black':
            # A quiet cool reflected edge below each black ear.
            lock = brush(h, side, ((158,239,1.04,1.23,1.36,1.59,.142),
                                  (210,308,1.44,1.22,1.31,1.13,.09)),.075)
            col = mix(col,p['light'],lock*.47)
        if ink.name == 'lihua':
            # Continue the lifted stripes around the cheek, clear of the ear lining.
            span = np.interp(y, [145,172,200,221,238,248,267,283], [128,135,131,124,110,90,62,19])
            dx = np.minimum(dx,span)
            upper = smooth(133,164,y)*(1.-smooth(220,247,y))
            weight = np.maximum(weight,upper*(1.-smooth(1.18,1.62,side)))
            col = ink.swatch(reg.x+np.sign(x)*dx,y,col,weight,ink.clean_face())
            col = short_stripes(ink.name,p,col,side,y-reg.eye)
            # The cream whisker pads turn to warm umber at the throat.
            rim = .94-.069*smooth(.11,.63,side)
            jaw = smooth(rim-.007,rim+.012,v)*(1.-smooth(rim+.039,rim+.071,v))
            jaw *= 1.-smooth(.52,.93,side)
            return mix(col,p['fur']*.74,.88*jaw)
        col = ink.swatch(reg.x+np.sign(x)*dx,y,col,weight,ink.clean_face())
        if ink.name == 'calico':
            rim = .894-.056*smooth(36,124,a)
            col = mix(col,p['tabby'],.81*smooth(rim-.006,rim+.007,v)*(1-smooth(.80,1.28,side)))
        return col
    if ink.name in JOWLS:
        return rounded_face(ink, p, reg, col, x, h, a, dx, y, depth, side, v)
    if ink.name == 'tuxedo':
        dx *= 1+.22*(1-smooth(15,39,dx))*(1-smooth(175,207,y))
        dx = np.minimum(dx, 96.)
        weight = smooth(146, 167, y)*(1-smooth(1.05, 1.78, side))
        weight *= 1-smooth(211, 227, y)*smooth(47, 82, dx)
    elif ink.name == 'siamese':
        # Let the cocoa mask turn below the temple. A clamped projection
        # here would repeat one column of the brow all the way to the ear.
        rise = y+.105*(style.skull.brow-depth)
        spread = np.interp(rise, [121, 135, 148, 161, 176, 197, 218, 235, 247, 263, 274, 280, 285],
                           [0, 24, 46, 80, 96, 102, 93, 81, 64, 44, 34, 13, -6])
        soft = 7.+6.*smooth(144,220,y)
        mask = 1-smooth(spread-soft, spread+soft, a)
        mask *= smooth(124, 148, y)*(1-smooth(1.03, 1.35, side))
        chin = smooth(146, 182, depth)*(1-smooth(21, 48, a))
        mask = np.maximum(mask, chin*smooth(238, 261, y))
        edge = p['fur']*(1.-.054*smooth(1.12, 1.88, side))[..., None]
        coat = mix(edge, p['tabby'], mask)
        col = mix(coat, p['fur'], smooth(1.53, 2.26, side)*(1-smooth(155, 184, depth)))
        # Preserve the individual bangs and eye surrounds of the drawing.
        span = np.interp(y, [105, 120, 135, 156, 186, 217, 256, 272], [6, 31, 50, 72, 89, 74, 43, 19])
        weight = smooth(112, 124, y)*(1-smooth(span-14, span, a))
        weight *= (1-smooth(248, 266, y))*(1-smooth(.92, 1.46, side))
        weight *= .34+.66*smooth(2,23,spread-a)
    else:
        dx = np.minimum(dx*.94, 95.)
        weight = smooth(207, 232, y)*(1-smooth(.59, 1.01, side))
        y += 4.*smooth(236, 271, y)
    col = ink.swatch(reg.x+np.sign(x)*dx, y, col, weight, ink.clean_face())
    if ink.name == 'tuxedo':
        # Finish the bib over the jaw. Follow the curve of the chin with
        # a warm shadow. Reserve the blaze for the illustration.
        z = y+.14*(288-depth)
        spread = np.interp(z, [186, 196, 210, 220, 228, 238, 249, 260],
                            [24, 32, 39, 38, 36, 26, 20, 15])
        shade = smooth(242-.008*a*a, 246-.008*a*a, z)
        bib = mix(p['light'], p['tabby'], .15*shade)
        edge = mix(bib, p['fur'], smooth(spread-2., spread+2., a))
        volume = smooth(92, 159, depth)
        col = mix(col, edge, smooth(194, 215, z)*volume)
    elif ink.name == 'devon':
        shape = np.hypot(a/43., (y-reg.nose-13.)/28.)
        clear = (1-smooth(.88, 1.03, shape))*smooth(-4, 6, y-reg.nose)
        col = mix(col, p['light'], .52*clear)
    if ink.name in ('tuxedo','devon'):
        # Whisker follicles sit on the rounded pad beneath the mobile hairs.
        for xx, yy in ((24, 3), (32, -1), (33, 8), (23, 11), (28, 6)):
            r = np.hypot(a-xx, y-reg.nose-yy)
            dot = (1-smooth(.76, 1.98, r))*(.49 if ink.name=='tuxedo' else .24)
            col = mix(col, p['ink'], dot*(1-smooth(.65, 1., side)))
    if ink.name == 'siamese':
        under = smooth(.92, .976, v)
        col = mix(col, mix(p['fur'], p['tabby'], smooth(125, 206, depth)), under)
    if ink.name == 'tuxedo':
        # The bib meets the underside of the jaw only between the two
        # whisker pads. Keep a dark return around the side of the head.
        arc = v-.112*smooth(18,72,a)
        chin = smooth(.92, .968, arc)*smooth(179, 218, depth)
        col = mix(col, p['fur'], smooth(.89, .961, v)*(1-smooth(153, 190, depth)))
        col = mix(col, mix(p['light'], p['tabby'], .15), chin)
    if ink.name == 'devon':
        # Continue the pale muzzle under the moving lip. At the pole the
        # chin sees the warm colour of the throat beneath it.
        arc = y+.126*(255-depth)+.0047*a*a
        cover = smooth(241, 261, y)*(1-smooth(.73, 1.28, side))
        shade = smooth(274, 289, arc)
        chin = mix(p['light'], p['fur'], .54*shade)
        col = mix(col, chin, cover)
        col = mix(col, mix(p['light'], p['fur'], .54), smooth(.908, .973, v))
    return col
