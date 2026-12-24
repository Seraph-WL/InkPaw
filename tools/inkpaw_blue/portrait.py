"""Sculpted cheeks, sliding eyes, layered locks and the little whale crest."""
from math import sin, cos, sqrt

from .geometry import Mesh, SIDES, V, weights, interpolate, smooth, rounded

# Height, width, depth centre and front depth. The cheeks are fuller than
# an ellipsoid, leaving a readable cheek line when the head turns.
FACE = rounded([
    (374, 14, 41, 23), (377, 53, 36, 44), (386, 91, 31, 67),
    (399, 111, 26, 86), (418, 124, 23, 97), (441, 130, 20, 104),
    (464, 129, 19, 106), (488, 127, 16, 107), (517, 124, 12, 107),
    (548, 118, 9, 102), (573, 103, 9, 91), (600, 78, 8, 67),
    (615, 42, 8, 39), (621, 10, 8, 11)
], {1, 2})


def cheek(x, y):
    width, center, radius = interpolate(FACE, y)
    return center + radius * max(0., 1 - (x/width)**2)**.33


def face():
    skull = Mesh('Face', 'Head')

    def cross(i, a):
        y, w, z, d = FACE[i]
        c = cos(a)
        # The waterfall covers the back of the skull. Tuck the inner
        # return under the fringe so the shoulders can slide underneath.
        tuck = smooth(.45, -.15, c)*smooth(575, 498, y)
        x = w*sin(a)*(1-.175*tuck)
        z += d*(max(0, c)**.66 if c >= 0 else c*.54)
        return x, y, z+.123*d*tuck

    def jaw(i, a, p):
        t = smooth(433, 380, p.y)*smooth(.06, .65, cos(a))
        return {'Open': (p.x, p.y-6*t, p.z+1*t)}

    skull.loft(len(FACE), 32, 'face', cross, morph=jaw,
               paint=lambda i, a, p, u, v: (u, (p.y-FACE[0][0])/(FACE[-1][0]-FACE[0][0])))
    for sign, side in SIDES:
        for k in range(3):
            x, y = sign*(59+8.5*k), 405+(1 if k==1 else 0)
            skull.sweep([(x+dx, y+dy, cheek(x+dx, y+dy)-.2, r, r*1.38)
                         for dx, dy, r in ((-3.6, -5.4, .56), (-1, -1.6, 1.73),
                                           (1.1, 1.9, 1.73), (3.6, 5.4, .56))],
                        6, 'cheek', facing=(0, 0, 1))
    yield skull
    for sign, side in SIDES:
        yield from eye(sign, side)
    yield smile()


def eye(sign, side):
    """Separate the socket, iris, eyelashes and brow.

    The closing shape is a curved path on the skull. The lashes keep their
    thickness through the blink, even when the white and iris fold away.
    """
    # Grow all four eye layers together, keeping the closed lid on the cheek.
    magnify = 1.1
    def folded(x):
        return 434 + 6*(1-((sign*x-61)/(38*magnify))**2)

    for iris in (False, True):
        ob = Mesh(('Iris.' if iris else 'Eye.')+side, 'Head')
        cx, w = (51, 25.2*magnify) if iris else (62, 36*magnify)
        cy, h = (442, 26.6*magnify) if iris else (445, 28.1*magnify)
        rows = [-.99, -.91, -.66, -.35, 0, .35, .65, .88, .985]

        def at(j, a, dx=0, dy=0, scale=1):
            t = rows[j]
            r = sqrt(1-t*t)
            x = sign*(cx + w*r*sin(a)*scale) + dx
            y = cy+t*h*scale+dy
            if not iris:
                y += 4*r*sin(a)
            bulge = cos(a)*r
            z = cheek(x, y)
            if iris:
                z += 4.9 + 4.1*bulge
            else:
                z += .4 + 5.7*bulge
            return V((x, y, z))

        def keys(j, a, p):
            x, y, z = p
            close = folded(x)
            collapse = (x, close + (y-cy)*.023, cheek(x, close)-3+.35*cos(a))
            result = {'Blink': collapse, 'Size': at(j, a, scale=1.10)}
            if iris:
                result['SightX'] = at(j, a, 6.4)
                result['SightY'] = at(j, a, dy=3.5)
            return result

        def project(i, a, p, u, v):
            # The drawn gaze converges gently. Hold the rim at the
            # cornea while moving the pupil and catchlight together.
            x=(p.x-sign*cx)/w
            gaze=0.078*sign*(1-x*x) if iris else 0
            return .5+x*.5+.002*cos(a)+gaze, .5+(p.y-cy)/(2*h)
        ob.loft(len(rows), 18, 'iris' if iris else 'sclera', at, morph=keys, paint=project)
        yield ob

    lid = Mesh('Lashes.'+side, 'Head')
    for brow, rows in (
        (False, [(26, 454, .84), (29, 460, 3), (39, 468, 5.7), (52, 473, 7.2),
                 (67, 476.5, 7.9), (80, 478, 8.3), (91, 477, 9.9), (102, 472, 7.8),
                 (110, 467, 5.1), (118, 465, .77)]),
        # A short upswept lash shares the lid's blink, doze and brow poses.
        (False, [(77, 477, 3.2), (86, 481, 5.5), (92, 485, 3.5), (97, 492, .51)]),
        (False, [(84, 474, .72), (94, 471, 3.1), (100, 461, 3.6), (98, 452, 2.8),
                 (94, 442, 2.1), (88, 432, .66)]),
        (True, [(29, 472, .4), (41, 486, 1.25), (56, 493, 1.1), (74, 496, .33)]),
        (True, [(33, 509, .5), (42, 515, 2.1), (55, 519, 2.7),
                (69, 520, 2.2), (81, 519, .63)]),
    ):
        if not brow:
            rows = [(61+(x-61)*magnify, 445+(y-445)*magnify, w) for x, y, w in rows]
        def key(i, a, p):
            x, y, z = p
            X, Y, r = rows[i]
            factor = (X-60)/45
            if brow:
                closed = y-4
                frown = y+14*factor-7
            else:
                closed = folded(sign*X) + (y-Y)*.60
                frown = y+7*factor-1
            def move(height):
                return x, height, cheek(x, height)+z-cheek(x, y)
            result = {'Blink': move(closed), 'Angry': move(frown)}
            if not brow:
                result['Doze'] = move(y-9*max(0, 1-factor**2))
            x2 = sign*61+(x-sign*61)*1.1
            y2 = y+(y-445)*.10
            result['Size'] = (x2, y2, z+cheek(x2, y2)-cheek(x, y))
            return result
        def depth(x, y):
            base = cheek(x, y)
            # Raise the tips above the temple for a clean upward sweep.
            return base + (1 if brow else 3.8+1.17*max(0, x-92))
        lid.sweep([(sign*x, y, depth(x, y), w, max(1.65, w*.85))
                   for x, y, w in rows], 6 if brow else 8, 'eyebrow' if brow else 'lash',
                  facing=(0, 0, 1), morph=key)
    yield lid


def smile():
    ob = Mesh('Mouth', 'Head')
    rows = (-.99, -.90, -.61, -.31, 0, .31, .61, .90, .99)

    def at(j, a, opening=0, frown=0):
        t = rows[j]
        r = sqrt(1-t*t)
        x = (14.8+5.5*opening)*sin(a)*r
        y = 400 + (1.76+13.79*opening)*t + (x/14)**2*(5.-4.5*opening-8.5*frown)
        y += 6*frown - 3*opening
        return x, y, cheek(x, y)+1.55+2.7*r*cos(a)+.9*opening

    ob.loft(len(rows), 18, 'mouth', at,
            morph=lambda j, a, p: {'Open': at(j, a, 1), 'Angry': at(j, a, 0, 1)},
            paint=lambda j, a, p, u, v: (.5+p.x/29+.002*cos(a), .5+.5*rows[j]))
    return ob


def fluke(mesh, base, size=1, root='Crest'):
    """Twin flippers. Both faces carry the pale ventral band."""
    base = V(base)
    def row(x, y, z, w, d):
        p = base + size*V((x, y, z))
        return *p, size*w, size*d

    mesh.section([row(*p) for p in [
        (0, -14, 0, 8, 8), (0, 0, 0, 6.5, 7), (0, 14, 0, 9, 10),
        (0, 27, 0, 14, 13), (0, 43, 0, 16, 16), (0, 53, 0, 10, 9),
        (0, 59, -1, 2, 2)]], 12, 'hair')
    for s, side in SIDES:
        def lobe(x, y, z, w, d):
            if root == 'Fluke':
                return row(s*x*1.08, 32+(y-32)*1.32, z, w*1.21, d)
            # Give the crown a curved shell and slightly offset its two tips.
            return row(s*x, y+3.8*smooth(0,80,x), z-.003*(x-19)**2+s*.14*x, w, d*1.55)
        blade = [lobe(*p) for p in [
            (6, 31, 0, 9, 8), (14, 45, 0, 17, 10), (23, 54, 1, 24, 12),
            (36, 62, 2, 30, 14), (54, 64, 2, 31, 14),
            (73, 67, 2, 28, 13), (86, 74, 1, 23, 10), (95, 85, 0, 15, 8),
            (101, 96, -2, 8, 5), (103, 109, -6, 1.4, 1.4)]]

        def skin(i, a, p):
            return weights(root, root+'.'+side, smooth(1, 9, i))

        mesh.sweep(rounded(blade, {1, 2, 3, 4, 5, 6, 7, 8}), 12,
                   'fluke', width=(0, 1, 0), skin=skin)


def hair():
    cap = Mesh('Hair • crown and fringe', 'Head')
    # A continuous cap from forehead to nape. Below the hairline the
    # front edge lifts away from the eyes and blends into the bangs.
    rows = [
        (396, 110, 82), (413, 143, 105), (449, 163, 128),
        (493, 166, 141), (538, 157, 142), (580, 138, 127),
        (612, 119, 107), (638, 88, 76), (652, 51, 44), (658, 13, 13),
    ]
    rows = rounded(rows, {3, 4, 5, 6})

    def scalp(i, a):
        y, w, d = rows[i]
        k = smooth(.16, .9, cos(a))*smooth(587, 395, y)
        z = -17 + d*cos(a) - k*46
        return w*sin(a), y+k*149, z
    cap.loft(len(rows), 32, 'mantle', scalp)

    # Each sweep is a solid lock, including the free points around the jaw.
    center = [
        (-3, 654, 18, 14, 12), (-5, 639, 59, 33, 20), (-6, 606, 95, 46, 27),
        (-8, 566, 120, 50, 28), (-7, 529, 132, 47, 24), (-3, 498, 138, 40, 19),
        (1, 480, 138, 34, 16), (7, 468, 138, 28, 11), (15, 462, 137, 20, 7),
        (23, 458, 136, 13, 5), (31, 455, 135, 2., 1.5)
    ]
    cap.section(rounded(center, {1, 2, 3, 5, 6, 7}), 16, 'fringe')
    for s, side in SIDES:
        for lock, tile in (
            ([(24, 642, 15, 16, 15), (35, 627, 53, 33, 18), (53, 599, 87, 36, 19),
              (62, 571, 102, 35, 22), (71, 543, 107, 30, 18), (79, 516, 109, 21, 15),
              (85, 500, 105, 12, 9), (89, 482, 101, 1.5, 1.5)], 'hair'),
            ([(26, 638, 31, 17, 10), (65, 609, 65, 35, 23), (93, 574, 77, 40, 28),
              (111, 535, 77, 39, 29), (122, 499, 69, 33, 28), (125, 463, 68, 30, 27),
              (124, 437, 74, 28, 23), (118, 421, 81, 24, 19),
              (106, 412, 91, 18, 13), (95, 408, 99, 11, 7), (83, 409, 104, 1.6, 1.4)], 'fringe'),
            ([(113, 557, 25, 26, 21), (142, 507, 30, 25, 21), (147, 454, 24, 22, 24),
              (141, 434, 29, 20, 19), (134, 418, 33, 12, 14), (124, 409, 36, 2, 2)], 'back'),
        ):
            rounded_lock = rounded(lock, {0, 1, 2, len(lock)-4}) if tile != 'back' else lock
            cap.section([(s*x, y, z, w, d) for x, y, z, w, d in rounded_lock], 12, tile)

        part = rounded([(16, 632, .75), (29, 626, 2.4), (42, 615, 2),
                        (54, 598, 1.38), (66, 580, .58)], {0, 1, 2, 3})
        cap.sweep([(s*x, y, cap.front_depth(s*x, y)+.22, r) for x, y, r in part],
                  6, 'hairLine', facing=(0, 0, 1))

        # Flyaway strand, foreshortened from the front and tapered at the ear.
        flyaway = [(122, 577, 9, 4, 4), (147, 554, 12, 8, 6),
                   (175, 528, 15, 7, 5), (199, 504, 19, 7, 5),
                   (210, 484, 25, 7, 5), (207, 468, 31, 6, 5),
                   (193, 456, 34, 5, 4), (178, 459, 29, 1, 1)]
        cap.sweep([(s*x, y, z, w, d) for x, y, z, w, d in rounded(flyaway, {1, 2, 3, 4, 5, 6})],
            8, 'hair', facing=(0, 0, 1),
            skin=lambda i, a, p: weights('Head', 'Strand.'+side, smooth(0, 3, i)))

    # Carry the right-hand part down to the tapered edge of the fringe.
    fringe = [(24, 528, .4), (26, 515, 1.2), (27, 502, 1.4), (28, 489, 1.1), (28, 477, .5)]
    cap.sweep([(x, y, cap.front_depth(x, y)+.15, r) for x, y, r in fringe],
              6, 'hairLine', facing=(0, 0, 1))

    # One whale-shaped brush stroke over both locks. Seat its curved
    # underside in the fringe, including the little hook at the tail.
    sheen = [
        (-126, 565, 568), (-123, 562, 577), (-116, 563, 588), (-106, 567, 599),
        (-98, 570, 604), (-92, 573, 605), (-88, 575, 601), (-85, 576, 594),
        (-82, 575, 590), (-80, 570, 589), (-76, 569, 589), (-70, 570, 590),
        (-65, 574, 589), (-62, 579, 587), (-61, 582, 584),
    ]

    def glint(i, a):
        x, lo, hi = sheen[i]
        y = (lo+hi+(hi-lo)*sin(a))*.5
        return x, y, cap.front_depth(x, y)+.23+min(3., .36*(hi-lo))*cos(a)
    cap.loft(len(sheen), 10, 'sheen', glint)
    yield cap

    crest = Mesh('Crest fins', 'Crest')
    fluke(crest, (0, 652, 4))
    yield crest
    for s, side in SIDES:
        fin = Mesh('Ear.'+side, 'Ear.'+side)
        fin.sweep([(s*x, y, z, w, d) for x, y, z, w, d in [
            (127, 455, 26, 16, 12), (143, 454, 29, 36, 17), (158, 454, 34, 40, 18),
            (176, 452, 36, 33, 16), (193, 450, 35, 22, 12), (206, 448, 30, 13, 9),
            (219, 447, 24, 8, 5), (224, 449, 21, 2, 2)]], 12, 'white', width=(0, 1, 0))
        for x, y, z in [(179, 441, 51), (162, 434, 51)]:
            fin.sweep([(s*(x+dx), y+dy, z+dz, r) for dx, dy, dz, r in [
                (-9, 7, 1, .8), (-5, 3, 1, 2), (3, -3, 0, 2.6), (9, -6, -3, .8)]],
                6, 'earLine', facing=(0, 0, 1))
        yield fin

        lock = Mesh('Temple lock.'+side, 'Head')
        lock.section([(s*x, y, z, w, d) for x, y, z, w, d in [
            (126, 459, 32, 17, 15), (129, 430, 37, 21, 23), (120, 396, 46, 25, 20),
            (110, 360, 58, 24, 20), (97, 338, 69, 20, 17), (84, 322, 78, 14, 11),
            (73, 317, 78, 3, 2)]], 10, 'curl',
            skin=lambda i, a, p: weights('Head', 'Lock.'+side, smooth(450, 383, p.y)))
        yield lock

    hair = Mesh('Hair • waterfall', 'Head')
    def weight(i, a, p):
        side = 'L' if p.x > 0 else 'R'
        chain = 'Hair.'+side if abs(p.x) > 71 else 'Hair'
        return weights('Head', chain, smooth(495, 319, p.y))

    # The back has a central keel and overlapping curved strands. The long
    # locks can lag behind the face without stretching the crown.
    hair.section([(0, y, z, w, d) for y, z, w, d in [
        (564, -56, 84, 48), (525, -71, 132, 68), (458, -82, 148, 74),
        (396, -87, 156, 72), (345, -92, 157, 63), (291, -96, 154, 53),
        (263, -105, 149, 43), (244, -109, 129, 34), (235, -108, 97, 25),
        (228, -105, 64, 15), (226, -107, 12, 7)]], 12, 'back', skin=weight)
    for s, side in SIDES:
        for lock, tile in (
            ([(87, 601, -17, 14, 10), (123, 554, -29, 27, 22),
              (134, 518, -27, 34, 29), (135, 467, -31, 39, 39),
              (136, 408, -44, 45, 47), (157, 358, -57, 52, 49),
              (188, 317, -70, 56, 54), (215, 292, -75, 53, 49),
              (224, 263, -69, 43, 45), (216, 236, -57, 36, 38),
              (206, 220, -44, 24, 29), (207, 204, -32, 12, 14),
              (220, 189, -25, 1.7, 1.7)], 'wave'),
            ([(66, 616, -42, 13, 12), (89, 589, -67, 32, 28),
              (112, 541, -81, 42, 39), (118, 463, -78, 39, 42),
              (123, 404, -88, 52, 55), (134, 353, -96, 54, 60),
              (159, 309, -103, 57, 63), (181, 268, -106, 57, 60),
              (181, 229, -99, 51, 50), (165, 204, -82, 40, 43),
              (142, 188, -62, 21, 25), (122, 181, -52, 3, 2)], 'wave'),
            ([(16, 651, -43, 9, 6), (29, 636, -76, 24, 12),
              (44, 613, -98, 38, 19), (56, 579, -116, 49, 26),
              (65, 542, -127, 59, 34), (75, 491, -134, 65, 39),
              (82, 424, -136, 66, 40), (93, 368, -144, 63, 42),
              (97, 324, -155, 64, 45), (106, 287, -157, 59, 42),
              (122, 254, -143, 50, 31), (131, 226, -135, 38, 25),
              (126, 201, -116, 22, 15), (104, 192, -105, 3, 3)], 'spill'),
        ):
            turn = rounded(lock, {6, 8}) if tile == 'wave' else lock
            hair.section([(s*x, y, z, w, d) for x, y, z, w, d in turn],
                         12, tile, skin=weight)
        # A dark lock crosses the light underside, which divides into two
        # tapered curls. Each visible tip has a closed back in profile.
        for rows, tile in (
            ([(134, 410, -11, 17, 13), (144, 374, -1, 26, 17),
              (159, 321, 3, 27, 21), (179, 279, 4, 25, 18), (192, 256, 6, 19, 15),
              (197, 232, 7, 10, 8), (192, 213, 6, 2, 2)], 'hair'),
            ([(212, 305, -55, 14, 13), (245, 286, -50, 22, 17),
              (265, 264, -45, 19, 14), (274, 245, -40, 13, 11),
              (269, 232, -35, 7, 6.5), (255, 218, -34, 1.2, 1.4)], 'azure'),
            ([(211, 291, -32, 14, 13), (237, 264, -27, 18, 16),
              (244, 243, -22, 15, 12), (239, 220, -23, 14, 11),
              (239, 207, -24, 7, 7), (248, 194, -27, 1.1, 1.3)], 'azure')
        ):
            hair.sweep([(s*x, y, z, w, d) for x, y, z, w, d in rounded(rows, {1, 2, 3, len(rows)-2})],
                       9, tile, facing=(0, 0, 1), skin=weight)
        flick = [(141, 410, -28, 12, 13), (151, 377, -17, 21, 20),
                 (173, 342, -11, 27, 21), (201, 320, -12, 25, 21),
                 (232, 309, -16, 18, 14), (258, 314, -20, 9, 7), (277, 332, -21, 2, 2)]
        hair.sweep([(s*x, y, z, w, d) for x, y, z, w, d in rounded(flick, {2, 3, 4, 5})],
                   10, 'flick', facing=(0, 0, 1), skin=weight)
    hair.section([(x, y, z, w, d) for x, y, z, w, d in [
        (-5, 653, -43, 5, 4), (-10, 638, -73, 22, 11),
        (-8, 612, -106, 41, 19), (-6, 580, -129, 56, 27),
        (-1, 538, -145, 68, 33), (5, 496, -153, 78, 39),
        (8, 432, -157, 83, 42),
        (0, 368, -165, 85, 46), (-8, 307, -171, 82, 47),
        (-6, 281, -170, 72, 40), (4, 254, -160, 58, 31),
        (16, 231, -144, 36, 22), (40, 218, -132, 21, 13), (63, 215, -118, 3, 2)
    ]], 16, 'fall', skin=lambda i, a, p: weights('Head', 'Hair', smooth(499, 346, p.y)))
    yield hair
