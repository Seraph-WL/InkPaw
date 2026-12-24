"""Puffed sleeves, a gathered apron, crossed ankles and working hands."""
from math import sin, cos, pi
from .geometry import Mesh, V, SIDES, mix, weights, smooth
from .skeleton import arm, leg, digits, TAIL
from .portrait import fluke


def _body(i, a, p):
    return weights('Spine', 'Chest', smooth(258, 326, p.y))


def bodice():
    dress = Mesh('Bodice', 'Chest')
    dress.section([(0, y, z, w, d) for y, z, w, d in [
        (204, 2, 49, 40), (225, 3, 66, 53), (252, 6, 69, 60),
        (281, 10, 82, 63), (315, 11, 102, 68), (339, 12, 98, 60),
        (356, 15, 76, 50), (367, 15, 48, 37), (369, 17, 27, 19)
    ]], 20, 'dress', skin=_body)
    dress.section([(0, y, z, w, d) for y, z, w, d in [
        (330, 22, 30, 32), (351, 28, 42, 42), (368, 23, 36, 36),
        (387, 21, 37, 39), (411, 21, 43, 42), (433, 23, 20, 20)
    ]], 14, 'skin', skin=lambda i, a, p: weights('Chest', 'Neck', smooth(348, 383, p.y)))
    yield dress

    shirt = Mesh('Bib', 'Chest')
    bib = [(232, 58, 39), (245, 65, 49), (263, 76, 53),
           (283, 83.5, 56), (313, 87, 57), (335, 81, 62),
           (348, 72, 65), (358, 56, 52), (361, 49, 36)]
    shirt.section([(0, y, z, w, 6) for y, z, w in bib], 20, 'white',
                  adjust=lambda i, a, p: (p.x, p.y, p.z-.0038*p.x*p.x), skin=_body)
    for s, side in SIDES:
        def pleats(i, a, p):
            wave = sin(2.55*i-.4)*sin(a)*s
            return p.x+s*1.7*wave, p.y+1.6*wave, p.z+1.8*wave
        shirt.sweep([(s*x, y, z, w, d) for x, y, z, w, d in [
            (47, 246, 55, 6, 5), (56, 254, 60, 12, 8), (65, 264, 64, 14, 11),
            (62, 272, 65, 12, 8), (68, 281, 67, 17, 12), (68, 291, 69, 13, 9),
            (72, 298, 71, 17, 13), (71, 307, 71, 15, 10), (74, 317, 68, 18, 14),
            (73, 326, 65, 16, 11), (75, 334, 60, 18, 13), (74, 341, 55, 16, 11),
            (72, 349, 48, 17, 15), (70, 354, 35, 15, 10), (66, 356, 20, 12, 8),
            (62, 357, 2, 5, 5)]],
            10, 'frill', adjust=pleats, skin=_body,
            paint=lambda i, a, p, u, v: (u if s>0 else 1-u, v))
        shirt.sweep([(s*(w-9), y, z-2, 1.8) for y, z, w in bib[1:-1]],
                    6, 'ink', skin=_body)
        shirt.sweep([(s*x, y, z, w, d) for x, y, z, w, d in [
            (1, 347, 79, 7, 5), (17, 350, 80, 11, 6),
            (33, 358, 68, 16, 7), (39, 364, 53, 10, 5), (41, 365, 24, 5, 6)]],
            10, 'linen', width=(0, 1, 0))
    yield shirt

    bow = Mesh('Necktie', 'Chest')
    for s, side in SIDES:
        bow.sweep([(s*x, y, z, w, d) for x, y, z, w, d in [
            (4, 335, 94, 8, 8), (14, 336, 98, 12, 11), (27, 335, 95, 17, 12),
            (38, 332, 93, 19, 12), (45, 329, 89, 15, 9), (48, 328, 86, 6, 5)]],
            10, 'bow', width=(0, 1, 0))
        bow.section([(s*x, y, z, w, d) for x, y, z, w, d in [
            (7, 329, 93, 5, 6), (10, 318, 96, 11, 6), (17, 303, 96, 12, 5),
            (21, 285, 92, 12, 5), (22, 276, 88, 10, 5)]], 8, 'bow',
            adjust=lambda i, a, p: (p.x, p.y+5*sin(a)*s if i==4 else p.y, p.z), skin=_body)
    bow.oval((0, 335, 105), (11, 13, 11), 'dress')
    yield bow


def skirt():
    # Hem follows the two knees in front. Only the top rings of the skirt
    # deform with the waist, leaving the seated lower half as a stable support.
    def bind(i, a, p):
        return weights('Pelvis', 'Spine', smooth(199, 253, p.y))

    def pleat(i, a, p):
        k = smooth(220, 53, p.y)
        tilt = cos(a)
        frill = sin(9*a+.28)+.18*sin(14*a-.43)
        # The fabric rolls outward below the wrists, then turns back
        # around each knee to let the forearms pass during a pivot.
        lap = smooth(.19, .45, tilt)*smooth(.83, .54, tilt)
        x = p.x*(1+k*(.013+.015*frill-.055*lap))
        z = p.z*(1+k*(.009+.045*frill-.032*lap))
        # The hem arches above the rounded knees and drops between them.
        arch = smooth(.14, .67, tilt)*smooth(.987, .813, tilt)
        y = p.y+k*(5.7*frill + 56*arch + 28*max(0, tilt)**1.5)
        # Draw the hem forward in front of the ankles, then let it rise to
        # meet the knees, leaving a strip of blue under the white apron.
        z += (24-8*arch)*k*smooth(.24, .82, tilt)
        z += 14*smooth(.91, .968, tilt)*smooth(108, 67, p.y)
        return x, y, z

    skirt = Mesh('Skirt', 'Pelvis')
    skirt.section([(0, y, z, w, d) for y, z, w, d in [
        (43, 1, 96, 85), (46, 1, 175, 128), (55, 2, 209, 143),
        (63, 4, 211, 149), (78, 6, 199, 145), (110, 6, 176, 138),
        (146, 6, 151, 122), (175, 7, 127, 106), (204, 6, 101, 85),
        (222, 3, 76, 65), (235, 4, 71, 52), (240, 4, 50, 42)]],
        52, 'dress', adjust=pleat, skin=bind)
    def scallops(i, a, p):
        x, y, z = pleat(i, a, p)
        wave = cos(16*a+.21)
        return x*(1+.014*wave), y+6.8*wave, z*(1+.022*wave)

    skirt.section([(0, y, z, w, d) for y, z, w, d in [
        (22, 1, 169, 110), (28, 2, 204, 145), (36, 3, 215, 154),
        (47, 3, 216, 156), (56, 3, 209, 151), (61, 4, 184, 127)
    ]], 96, 'hem', adjust=scallops)
    def underskirt(i, a, p):
        x, y, z = pleat(i, a, p)
        return x, y, z-52*smooth(.3, .91, cos(a))

    skirt.section([(0, y, z, w, d) for y, z, w, d in [
        (14, 1, 144, 100), (19, 1, 185, 129), (23, 2, 209, 141),
        (33, 3, 201, 144), (42, 4, 184, 126)
    ]], 48, 'hem', adjust=underskirt, paint=lambda i, a, p, u, v: (u, v*.24))
    skirt.section([(0, y, z, w, d) for y, z, w, d in [
        (218, 2, 71, 61), (222, 3, 81, 68), (242, 4, 77, 66),
        (248, 4, 69, 61), (249, 5, 61, 51)]], 20, 'white', skin=bind)
    for s, side in SIDES:
        skirt.sweep([(s*x, y, z, w, d) for x, y, z, w, d in [
            (38, 221, -69, 15, 14), (71, 197, -54, 21, 15), (94, 204, 4, 17, 14),
            (104, 193, 35, 18, 12), (99, 182, 57, 13, 11), (124, 168, 57, 15, 11),
            (139, 153, 52, 16, 10), (135, 135, 49, 6, 5)]],
            10, 'linen', width=(0, 1, 0), skin=bind)
    # A tied sash on the back sits between the swinging locks and the tail.
    for s, _ in SIDES:
        skirt.sweep([(s*x, y, z, w, d) for x, y, z, w, d in [
            (2, 168, -159, 8, 8), (16, 170, -165, 17, 10), (38, 174, -165, 27, 15),
            (52, 173, -163, 32, 13), (65, 173, -158, 25, 9), (72, 172, -151, 8, 5)
        ]], 10, 'white', width=(0, 1, 0))
        skirt.section([(s*x, y, z, w, d) for x, y, z, w, d in [
            (8, 165, -152, 6, 6), (16, 147, -155, 15, 7), (30, 125, -158, 21, 8),
            (43, 96, -163, 23, 7), (57, 81, -167, 24, 5)
        ]], 8, 'linen', adjust=lambda i, a, p: (p.x, p.y+(11*s*sin(a) if i == 4 else 0), p.z))
    skirt.oval((0, 168, -166), (15, 16, 16), 'linen')
    yield skirt

    apron = Mesh('Apron', 'Pelvis')
    bib = [(225, 72, 48), (215, 89, 62), (202, 111, 72),
           (187, 133, 84), (169, 146, 93), (154, 157, 99), (141, 165, 101),
           (136, 166, 85), (130, 166, 60), (125, 166, 24)]
    apron.section([(0, y, z, w, 9) for y, z, w in bib], 24, 'apron',
                  adjust=lambda i, a, p: (p.x, p.y+.002*p.x*p.x,
                                           p.z-.0021*p.x*p.x+3*cos(6*a)*smooth(8, 5, i)), skin=bind,
                  paint=lambda i, a, p, u, v: (.5+p.x/208+.002*cos(a), v))
    for s, side in SIDES:
        apron.sweep([(s*x, y, z, w, d) for x, y, z, w, d in [
            (44, 217, 74, 5, 6), (57, 210, 86, 13, 7), (68, 202, 97, 10, 8),
            (81, 197, 110, 16, 9), (89, 190, 117, 12, 7), (96, 184, 124, 16, 9),
            (100, 177, 130, 11, 7), (105, 170, 135, 16, 9), (109, 157, 146, 12, 8),
            (113, 149, 146, 10, 8)]],
            9, 'frill', facing=(0, 0, 1), skin=bind,
            paint=lambda i, a, p, u, v: (1-u if s>0 else u, v))

    def flounce(i, a):
        x = (i-16)*6.875
        wave = cos(.3125*pi*(i-16))
        y = 122+.002*x*x+12*sin(a)-(3.6-1.2*sin(a))*wave
        z = 174-.0024*x*x+9*cos(a)+1.5*wave
        return x, y, z
    apron.loft(33, 8, 'flounce', flounce)
    yield apron

    rice = Mesh('Embroidered bowl', 'Pelvis')
    # Tip the dark rim and foot with the slope of the gathered apron.
    rice.section([(51, 153, 166, 8, 5), (51, 156, 166, 14, 6),
                  (51, 162, 166, 19, 6), (51, 168, 166, 21, 6)], 14, 'sea')
    rice.oval((51, 152, 167.6), (9.5, 2.4, 6.5), 'sole', sides=8, rows=3)
    rice.oval((51, 168, 167), (22, 2.1, 9), 'ink', sides=10, rows=4)
    for x, y, r in ((37, 171, 6), (45, 175, 8), (55, 175, 9), (64, 172, 7)):
        rice.oval((x, y, 166), (r, r, r*.81), 'light', sides=8, rows=4)
    for p in rice.vertices:
        p.y += 4+.072*(p.x-51)
        p.z -= .52*(p.y-160)+.21*(p.x-51)
    yield rice


def feet(s, side):
    # The near foot crosses over the opposite stocking.
    a, b, c = leg(s)
    thigh, shin, foot = ['%s.%s' % (n, side) for n in ('Thigh', 'Shin', 'Foot')]
    limb = Mesh('Leg.'+side, thigh)
    # Turn the thigh into the shin in a single continuous surface.
    # Each side of the knee has its own bend radius. The outside follows
    # the kneecap while the inner fold starts further up the thigh.
    incoming, outgoing = (b-a).normalized(), (c-b).normalized()
    axis = incoming.cross(outgoing).normalized()
    angle = incoming.angle(outgoing)
    outer = incoming.cross(axis)
    slope = sin(angle/2)/cos(angle/2)

    def knee(i, theta):
        bend = min(1, max(0, (i-2)/6))*angle
        radial = outer*cos(bend)+incoming*sin(bend)
        normal = radial*cos(theta)+axis*sin(theta)
        radius = 3+41*max(0, -cos(theta))
        p = b+radius*(radial-outer-slope*incoming)+41*normal
        if i < 2:
            return (a+39*normal).lerp(p, i*.57)
        if i > 8:
            return p.lerp(b.lerp(c, .46)+24*normal, (i-8)*.5)
        return p
    limb.loft(11, 14, 'skin', knee, skin=lambda i, a, p: weights(thigh, shin, smooth(1, 9, i)))
    limb.sweep([(*(b.lerp(c, t)), r, r) for t, r in [
        (.235, 23), (.304, 29), (.46, 28), (.63, 26), (.83, 23), (1., 21), (1.08, 15)]],
        12, 'white', width=(0, 1, 0), skin=lambda i, a, p: weights(shin, foot, smooth(3, 6, i)))
    yield limb

    shoe = Mesh('Mary Jane.'+side, foot)
    def row(x, y, z, r, d):
        return c.x-s*x, y, c.z+z, r, d
    shoe.sweep([row(*a) for a in [
        (-4, 31, 0, 19, 24), (4, 31, 2, 26, 30), (19, 31, 7, 29, 34),
        (39, 29.24, 10, 30, 35), (62, 30, 14, 30, 32), (76, 31, 14, 27, 28),
        (84, 31, 14, 20, 22), (89, 30, 14, 6, 7)]],
        14, 'shoe', width=(0, 1, 0))
    shoe.oval((c.x-26*s, 42, c.z+36), (26, 18.5, 11), 'inset', sides=10,
              paint=lambda i, a, p, u, v: (.5+.5*sin(a)*cos(1.48*(2*v-1))+.002*cos(a),
                                            .5+(p.y-42)/37))
    shoe.sweep([row(*a) for a in [
        (4, 17, 32, 4, 4), (6, 30, 42, 5, 5), (7, 43, 42, 5, 5),
        (8, 54, 36, 5, 5), (8, 61, 22, 6, 5), (7, 59, 4, 5, 4)]],
        8, 'bow')
    # A gathered stocking scallops around the opening, under the strap.
    def scallop(i, a, p):
        amount = abs(cos(3*a))**.65
        return p.x+s*(6*amount-3), p.y+2*amount*sin(a), p.z+2*s*amount*cos(a)
    shoe.sweep([row(*a) for a in [
        (-19, 35, 4, 26, 25), (-11, 35, 7, 30, 32), (3, 35, 7, 24, 27)]],
        30, 'sock', width=(0, 1, 0), adjust=scallop)
    shoe.oval((c.x-63*s, 47, c.z+38), (6, 4, 3), 'sash', sides=8, rows=5)
    yield shoe


def arms(s, side):
    shoulder, elbow, wrist = arm(s)
    upper, hinge, lower, palm = ['%s.%s' % (n, side) for n in ('ForeUpper', 'ElbowFold', 'ForeLower', 'Hand')]
    limb = Mesh('Arm.'+side, upper)
    # Round the elbow through the half-angle joint. Extra rings keep
    # the silhouette soft when she lifts a cup or reaches for a far key.
    fore, aft = shoulder.lerp(elbow, .86), elbow.lerp(wrist, .13)
    def bend(t):
        return fore.lerp(elbow, t).lerp(elbow.lerp(aft, t), t)
    curves = [
        (*shoulder.lerp(elbow, .06), 12), (*shoulder.lerp(elbow, .4), 22),
        (*shoulder.lerp(elbow, .71), 23), (*fore, 21.6), (*bend(.25), 22),
        (*bend(.5), 22.6), (*bend(.75), 22), (*aft, 22),
        (*elbow.lerp(wrist, .37), 22.2), (*elbow.lerp(wrist, .65), 20.4),
        (*elbow.lerp(wrist, .87), 17.7), (*wrist, 16.2), (*(wrist+V((0, -2, 9))), 12)
    ]
    def bind(i, a, p):
        if i < 5:
            return weights(upper, hinge, smooth(2, 5, i))
        if i < 9:
            return weights(hinge, lower, smooth(5, 8, i))
        return weights(lower, palm, smooth(10, 12, i))
    limb.sweep(curves, 12, 'skin', skin=bind)
    yield limb

    sleeve = Mesh('Sleeve.'+side, upper)
    sleeve.sweep([(*shoulder.lerp(elbow, t), r, d) for t, r, d in [
        (-.18, 9, 9), (-.15, 21, 19), (-.05, 36, 34), (.08, 46, 43),
        (.23, 51, 48), (.36, 46, 43), (.47, 36, 34), (.55, 25, 25)
    ]], 14, 'dress',
        skin=lambda i, a, p: weights('Clavicle.'+side, upper, smooth(1, 4, i)))
    sleeve.sweep([(*shoulder.lerp(elbow, t), r, r) for t, r in [
        (.40, 25), (.46, 37), (.51, 36), (.56, 30), (.61, 34), (.66, 38),
        (.69, 27), (.64, 18)
    ]], 16, 'cuff',
        adjust=lambda i, a, p: p+(elbow-shoulder)*(.041*sin(6*a)*smooth(3, 6, i)))
    yield sleeve

    hand = Mesh('Hand.'+side, palm)
    # Round the fleshy pad that joins the thumb to the palm. The index
    # finger, its contact pad and every fingertip keep their bind position.
    def palm_edge(i, a, p):
        pad = smooth(.19, .85, -s*sin(a))*smooth(1, 3, i)*smooth(6, 4, i)
        return p.x-s*4*pad, p.y-2.8*pad, p.z

    hand.sweep([(*(wrist+V((s*x, y, z))), w*1.10, d) for x, y, z, w, d in [
        (0, 0, -10, 11, 11), (0, 0, -4, 15, 14), (0, 0, 5, 18, 15),
        (0, -1, 16, 25, 14), (0, -3, 27, 29, 14), (2, -6, 37, 27, 12),
        (1, -9, 43, 23, 8), (2, -10, 47, 14, 4)
    ]], 12, 'skin', adjust=palm_edge,
        skin=lambda i, a, p: weights(lower, palm, smooth(0, 3, i)))
    # Bow only the two proximal rings. Moving the sweep path itself
    # rotates the fingertip frame, even when its centre is held fixed.
    def thumb_pad(i, a, p):
        amount = .66 if i == 1 else 1 if i == 2 else 0
        return p+V((-s*6.4, -1.2, -3.1))*amount

    for name, a, b in digits(s):
        def finger(j, theta, p):
            return weights(palm, name+'.'+side, smooth(0, 2, j))
        width = 1.29 if name == 'Thumb' else .98 if name == 'Little' else 1.08
        hand.sweep([(*(a.lerp(b, t)+V((0, dy, 0))), width*r) for t, dy, r in [
            (-.05, 0, 6.4), (.21, 1, 7.8), (.48, 2.2, 7.5),
            (.73, 1.2, 6.9), (.94, .1, 5.9), (1.035, -.4, 4.2), (1.08, -1., 1.7)
        ]], 8, 'skin', width=(0, 1, 0), skin=finger,
            adjust=thumb_pad if name == 'Thumb' else None)
    yield hand


def tail():
    stalk = Mesh('Tail', 'Tail.01')
    thick = (41, 60, 58, 52, 38, 23, 14, 10)
    path = []
    for i, (a, b) in enumerate(zip(TAIL, TAIL[1:])):
        prev, nxt = V(TAIL[max(0, i-1)]), V(TAIL[min(i+2, len(TAIL)-1)])
        mid = V(a).lerp(V(b), .5)
        mid += (V(a)+V(b)-prev-nxt)/16
        path.append((*a, thick[i]))
        path.append((*mid, mix(thick[i], thick[i+1], .5)))
    path.append((*TAIL[-1], thick[-1]))

    def bind(i, a, p):
        k = min(i//2, len(TAIL)-2)
        name = f'Tail.{k+1:02}'
        if i == len(path)-1:
            return weights(name, 'Fluke', .5)
        if i and i%2 == 0:
            return weights(f'Tail.{k:02}', name, .5)
        return name
    stalk.sweep(path, 14, 'hair', width=(0, 1, 0), skin=bind)
    yield stalk
    fins = Mesh('Fluke', 'Fluke')
    fluke(fins, TAIL[-1], 1, 'Fluke')
    yield fins

# Optional sewn details. Keep them in the master so both costumes follow
# the same waist and shoulder weights as the everyday apron and bib.
def outfits():
    pocket = Mesh('Wheat pocket', 'Pelvis')
    pocket.section([(0, y, z, w, 5) for y, z, w in [
        (126, 183, 3), (135, 181, 33), (165, 161, 37), (172, 155, 38)
    ]], 12, 'gold', adjust=lambda i, a, p: (p.x, p.y, p.z-.002*p.x*p.x))
    pocket.sweep([(x, 172, 159-.002*x*x, 3, 3) for x in (-36, -20, 0, 20, 36)],
                 6, 'white', width=(0, 1, 0))
    pocket.sweep([(x, y, z, 1.4) for x, y, z in [
        (-3, 132, 187), (-3, 146, 180), (1, 160, 172), (6, 170, 162)
    ]], 6, 'white')
    for s, _ in SIDES:
        for i in range(3):
            x, y, z = -4+2*i, 138+9*i, 185-6*i
            pocket.sweep([(x+dx*s, y+dy, z-dy*.6, r) for dx, dy, r in [
                (0, 0, 1), (6, 4, 3.1), (11, 11, 1)
            ]], 6, 'linen', facing=(0, 0, 1))
    for p in pocket.vertices:
        p.y += 13
    yield pocket

    braid = Mesh('Sailor braid', 'Chest')
    for s, _ in SIDES:
        rows = [(1, 251, 79), (23, 263, 86), (49, 282, 83), (63, 308, 88),
                (69, 332, 81), (72, 352, 66), (67, 360, 44)]
        for width, offset, tile in ((12, 0, 'sea'), (2.6, 4, 'white')):
            braid.sweep([(s*x, y, z+offset, width, 4.5-offset*.5) for x, y, z in rows],
                        8 if not offset else 6, tile, skin=_body, facing=(0, 0, 1))
    yield braid
