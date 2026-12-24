"""Ink contours measured on the 600 × 800 character sheets.

Positive x points toward the outer corner, using the same eye and muzzle
origins as painting.GUIDES. The pose keys deform the resulting surfaces,
including the eyelashes, iris opening, light reflex and lip crease.
"""

from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class Orbit:
    # Four cardinal points of the coloured aperture (medial, high, lateral, low).
    iris: tuple
    # Inner and outer tips of the black lid, then the thickness above and below.
    contour: tuple
    # Each pupil has its own centre, half width and glint position. The
    # subtle asymmetry is deliberate, as on the painted character sheets.
    right: tuple
    left: tuple
    height: float
    reflex: float
    # Asymmetric adjustments at the inner and outer ends of the aperture,
    # then the centre of the lower lid. One triplet for each eye.
    rims: tuple

    def adjusted(self, curve, sign):
        inside, outside, lower = self.rims[int(sign>0)]
        x0, _, _, y1, x2, _, _, y3 = self.iris
        x, y = curve.T
        t = np.clip((x-x0)/(x2-x0), 0, 1)
        return curve+np.column_stack((inside+(outside-inside)*t, lower*np.clip((y-y1)/(y3-y1), 0, 1)))


@dataclass(frozen=True)
class Leather:
    width: float
    top: float
    base: float
    join: float
    lip: float
    low: float
    end: float
    weight: float


@dataclass(frozen=True)
class Features:
    orbit: Orbit
    muzzle: Leather
    # Whisker root, tip, and distance from chord to apex.
    vibrissae: tuple


FEATURES = dict(
    black=Features(
        Orbit((27, 12, 62, -18, 79, -18, 49, 18), (18, 36, 93, -18, 5, 3),
              (50.6, -4.6, 13.5, 45.6, -8.8), (51.1, -5.2, 13.4, 53.4, -9.9), 15.5, 3.9,
              ((0.8, 1.5, 0.5), (1.0, 1.75, 0.4))),
        Leather(19, -8.2, 14, 22, 25.5, 33, 29, 3.3),
        ((42, 2, 125, -7, 8), (43, 6, 119, 9, 5), (43, 14, 108, 30, 6))),
    white=Features(
        Orbit((25, 15, 55, -15, 72, -15, 44, 18.5), (20, 22, 83, -18, 5, 2),
              (45.5, -4.6, 10.7, 42.6, -6.4), (44.7, -4.6, 10.5, 48.4, -6.6), 15, 3.9,
              ((1.3, 0.6, -0.1), (0.4, -0.3, -0.2))),
        Leather(15, -6, 10, 19, 27, 28, 25, 2.45),
        ((41, 1, 111, -6, 7), (44, 8, 103, 13, 4), (44, 15, 87, 30, 4))),
    orange=Features(
        Orbit((31, 10, 63, -15, 82, -14, 51, 18), (25, 25, 95, -16, 5.6, 2.9),
              (53.1, -4.6, 10.8, 48.3, -6.9), (52.4, -4.5, 10.8, 56.7, -8.5), 15.5, 3.7,
              ((0.5, 1.0, -0.7), (0.5, 0.0, -0.8))),
        Leather(20, -8, 13, 21, 26, 30, 27, 3.2),
        ((42, 6, 132, -9, 5), (44, 11, 132, 14, 6), (44, 18, 123, 39, 6))),
    tuxedo=Features(
        Orbit((23, 14, 61, -15, 68, -16, 43, 15), (18, 24, 81, -19, 4.6, 2.1),
              (43.4, -4.9, 9.9, 39.2, -5.8), (43.2, -4.8, 9.8, 47.1, -7.5), 14.6, 3.4,
              ((0.6, -0.7, -0.2), (0.2, -0.8, -0.2))),
        Leather(13.3, -5.5, 10, 17, 21, 23.5, 22, 2.65),
        ((30, 1, 103, -4, 9), (32, 5, 100, 12, 6), (33, 9, 94, 25, 3))),
    grey=Features(
        Orbit((29, 9, 64, -16, 80, -15.5, 52, 18), (22, 18, 95, -19, 5.3, 3.2),
              (54.65, -4.1, 13.5, 51.2, -8.9), (52.2, -4.3, 13.2, 55.3, -9.5), 16.1, 4,
              ((2.0, 3.0, 0.2), (0.3, 1.5, 0.0))),
        Leather(18, -7.5, 14, 28, 59, 45, 27, 3.25),
        ((49, 7, 132, 0, 8), (55, 14, 127, 19, 5), (52, 24, 115, 39, 6))),
    calico=Features(
        Orbit((27, 16, 63, -15, 79, -15, 50, 20), (23, 20, 90, -17, 5.5, 2.5),
              (53.3, -2.6, 13.1, 47.9, -5.8), (50.7, -2.5, 12.6, 56.1, -6.7), 15.5, 4.2,
              ((2.7, 3.25, 0.0), (0.2, 0.0, -0.7))),
        Leather(16.6, -8., 10, 18, 32.5, 27, 20, 4.05),
        ((47, -3, 124, -15, 3), (49, 5, 130, 12, 7), (49, 14, 119, 33, 6))),
    ragdoll=Features(
        Orbit((27, 12, 57, -15, 70, -13, 48, 21), (19, 26, 91, -14, 5.6, 2.1),
              (48., -2.3, 11.2, 44.55, -6.1), (47.3, -2.3, 11., 51.6, -7.1), 13.35, 3.45,
              ((0.9, -0.5, -0.2), (0.6, -1.0, -0.1))),
        Leather(15.6, -6.1, 12.3, 21, 26, 29.2, 26.5, 2.05),
        ((37, 6, 135, 1, 10), (37, 12, 145, 23, 13),
         (37, 19, 132, 45, 13), (34, 26, 118, 60, 12))),
    maine=Features(
        Orbit((25, 7, 48, -9, 58, -8, 39, 14), (20, 23, 77, -12, 4.5, 2.4),
              (40.7, -4.1, 8.8, 39, -3.9), (38.6, -3.4, 8.6, 41.4, -3.6), 13, 2.9,
              ((0.7, 1.6, 0.4), (0.3, 0.0, 0.5))),
        Leather(19.6, -6, 16, 28, 51, 41, 33, 2.6),
        ((43, 12, 128, 25, 5), (45, 21, 145, 57, 9),
         (45, 28, 122, 74, 11), (40, 34, 95, 80, 7))),
    siamese=Features(
        Orbit((24, 11, 58, -16.5, 69, -16, 44, 16), (17, 18, 83, -15, 4.7, 2.2),
              (44.9, -6.1, 11.1, 43.2, -8), (43.0, -6.0, 10.4, 47.3, -8.5), 14.8, 4,
              ((1.5, 2.0, 0.0), (0.2, 0.2, 0.3))),
        Leather(15, -4.5, 9.6, 16, 22, 20.5, 14.7, 3.4),
        ((33, -9, 106, -24, 6), (34, -5, 114, 1, 7), (34, 2, 106, 25, 8))),
    devon=Features(
        Orbit((27, 12, 60, -17.8, 77, -17, 48, 17.5), (19, 24, 92, -19, 5.4, 2.7),
              (51.1, -4.4, 12.2, 53.3, -10.5), (49.4, -4.8, 11.6, 50.9, -10.5), 16, 4.2,
              ((1.0, 2.0, -0.4), (-0.2, 0.0, -0.5))),
        Leather(15.2, -6, 11, 20, 27.5, 27.5, 26.5, 2.9),
        ((36, 10, 129, 18, 9), (37, 14, 123, 37, 6), (36, 20, 99, 45, 5))),
    golden=Features(
        Orbit((30, 10, 61, -16, 81, -14, 51, 19), (24, 21, 96, -15, 5.3, 2.9),
              (53.4, -5.1, 13.6, 49.9, -8.6), (51.3, -5.4, 13.4, 55.7, -9.4), 16.3, 4.2,
              ((2.0, 2.7, 0.2), (0.4, 0.6, 0.4))),
        Leather(16.2, -6.8, 11, 23, 24, 35, 35, 2.9),
        ((37, 13, 130, 6, 9), (40, 19, 122, 24, 8), (38, 24, 120, 45, 10))),
    shaded=Features(
        Orbit((30, 10, 59, -14, 77, -11.5, 50, 18), (22, 23, 89, -15, 5.1, 2.1),
              (51.9, -3.4, 11.9, 47.9, -7), (49.7, -3.4, 11.75, 53.2, -7.5), 16.3, 3.6,
              ((1.2, 2.7, 0.35), (-0.2, 0.8, 0.35))),
        Leather(14, -5, 11, 21, 22, 32, 31, 2.6),
        ((40, 10, 130, 6, 8), (41, 15, 126, 26, 8), (42, 20, 113, 42, 7), (38, 24, 101, 52, 7))),
    silver=Features(
        Orbit((30, 11, 61, -13.5, 76, -14, 49, 15.5), (25, 29, 92, -19, 6.1, 3.9),
              (50.7, -6.0, 12.2, 46.8, -7.2), (48.6, -6.1, 11.8, 53.6, -7.6), 16, 4.2,
              ((1.6, 2.0, -0.45), (0.6, 0.1, -0.4))),
        Leather(19, -6.6, 14, 26, 25, 39, 39, 3.7),
        ((47, 11, 137, 26, 8), (44, 19, 125, 38, 6), (40, 26, 110, 52, 5))),
    lihua=Features(
        Orbit((29, 9, 62, -16, 74, -16, 48, 16), (24, 30, 89, -17, 5, 3.3),
              (50.85, -7.2, 11.3, 47.2, -7.9), (46.9, -7.4, 10.7, 52.5, -9.1), 16, 3.9,
              ((1.9, 2.4, -0.7), (0.8, 0.1, -0.45))),
        Leather(21.4, -7.8, 14, 23, 27.5, 33, 32, 4.1),
        ((45, 3, 130, 13, 6), (46, 10, 124, 28, 6), (44, 17, 118, 47, 6), (40, 21, 99, 54, 5))),
    linuBrown=Features(
        Orbit((27, 12, 62, -13.5, 74, -13.5, 47, 19), (22, 30, 85, -16, 5.3, 3.2),
              (49.5, -3.8, 10.6, 45.5, -4.4), (47.0, -4.0, 10.2, 50.9, -5.8), 15.5, 3.6,
              ((1.0, 2.65, 0.15), (0.9, 0.6, 0.2))),
        Leather(19.7, -8.1, 14, 23, 28, 33, 31, 3.4),
        ((48, 6, 126, 0, 7), (50, 13, 118, 21, 6), (50, 21, 112, 39, 5))),
    linuGold=Features(
        Orbit((26, 11, 55, -11.9, 69, -11.2, 46, 17), (15, 33, 81, -16, 5.4, 2.8),
              (49.1, -3.25, 11.1, 43.4, -6), (44., -3.35, 10.8, 49.1, -7.1), 12., 3.7,
              ((3.0, 3.35, -0.4), (-0.2, 0.1, -0.5))),
        Leather(17.4, -6.4, 14, 24, 24, 32, 31, 3.1),
        ((39, 6, 132, 13, 6), (42, 11, 126, 34, 6), (42, 20, 110, 51, 6))),
)



def lip_curve(muzzle, q):
    """Half of the lower muzzle, from the philtrum to the outside crease."""
    u = abs(q)
    low, end, join = muzzle.low, muzzle.end, muzzle.join
    # Keep a rounded pad when the outer corner of the lip turns upwards.
    size = (low-join)**.5+max(0., low-end)**.5
    bottom = (low-join)**.5/size
    return low-(size*(u-bottom))**2


def filament(stroke, t):
    x0, y0, x1, y1, bow = stroke
    return x0+(x1-x0)*t, y0+(y1-y0)*t-bow*4*t*(1-t)


def bezier(a, b, c, d, samples):
    """Bézier arc sampled in the portrait's coordinates."""
    t = np.linspace(0., 1., samples+1)[:, None]
    return (1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t**2*c+t**3*d


# The registration marks (pupil centre and reflection) are independent
# from the open eyelid. Widen the aperture about the painted pupil, then
# sweep up the outer corner and taper the last few hairs of the upper lid.
@dataclass(frozen=True)
class Opening:
    wide: float
    high: float
    slope: float
    lash: float
    pupil: float = 1.
    glint: float = 1.
    brow: float = 0.
    almond: float = 0.

    def shape(self, orbit, sign, center):
        top, bottom = lid(orbit)
        iris = aperture(orbit)
        a, _, b, *_ = orbit.contour
        for i, curve in enumerate((top, bottom, iris)):
            t = np.clip((curve[:, 0]-a)/(b-a), 0, 1)
            if self.almond:
                # Gather the two lids AND the coloured aperture toward
                # the canthi, keeping the pupil clear of the upper lash.
                x0, y0, _, _, x1, y1 = orbit.iris[:6]
                s = np.clip((curve[:,0]-x0)/(x1-x0), 0, 1)
                pinch = .52*np.maximum(0.,1-s/.36)**2+np.maximum(0.,(s-.57)/.43)**2
                curve[:,1] += self.almond*pinch*((1-s)*y0+s*y1-curve[:,1])
            curve[:] = (orbit.adjusted(curve, sign)-center)*[self.wide,self.high]+center
            curve[:, 1] -= self.slope*(curve[:, 0]-center[0])
            # Ease the top of the lid over the pupil. Move both edges of
            # the stroke so the dark line stays even as it turns upward.
            if i != 1 and self.brow:
                curve[:,1] += self.brow*np.exp(-((curve[:,0]-center[0])/22)**2)*np.clip(-curve[:,1]/9,0,1)
            if i == 0:
                curve[:, 1] -= self.lash*np.sin(t*np.pi)**.72*(.18+.93*t)
            if i != 2 and self.high > 1.1:
                # Leave just a fine inner point alongside the bridge.
                duct = np.maximum(0.,1-t/.30)**2
                curve[:, 0] += 4.7*duct
                curve[:, 1] -= 4.8*duct
            if i != 2:
                # The end of the lash is a fine point, even at full blink.
                flick = np.maximum(0., (t-.74)/.26)**2
                curve[:, 1] -= 1.35*self.lash*flick
        return top, bottom, iris


OPENINGS = {
    'orange':    Opening(1.085, 1.098, .006, .72, 1.026, 1.06, 2.12),
    'grey':      Opening(1.090, 1.090, .011, .68, 1.022, 1.07, 1.18),
    'golden':    Opening(1.087, 1.093, .013, .73, 1.026, 1.05, 1.70),
    'shaded':    Opening(1.086, 1.092, .012, .88, 1.030, 1.07, 2.01),
    'silver':    Opening(1.048, 1.045, .022,-.24, 1.015, 1.04),
    'black':     Opening(1.053, 1.056, .018, .87, 1.012, 1.10),
    'white':     Opening(1.078, 1.080, .046, 1.76, 1.028, 1.12, 1.54),
    'tuxedo':    Opening(1.064, 1.040, .076, 1.44, 1.002, 1.10),
    'calico':    Opening(1.064, 1.078, .039, 1.53, 1.028, 1.11),
    'lihua':     Opening(1.058, 1.055, .055, 1.38, 1.019, 1.07, 1.52),
    'siamese':   Opening(1.086, 1.078, .056, 1.69, 1.066, 1.13),
    'devon':     Opening(1.096,  .990, .081, 1.43, 1.060, 1.06),
    'ragdoll':   Opening(1.207, 1.184, .071, 2.36, 1.057, 1.22, .68, .42),
    'maine':     Opening(1.076, 1.048, .036, 1.09, 1.035, 1.07, almond=.19),
    'linuBrown': Opening(1.074,  .925, .036, 1.21, 1.000, 1.05),
    'linuGold':  Opening(1.049, 1.026, .021, 1.16, 1.017, 1.06),
}


def aperture(eye):
    # These arcs bound the iris. The outer corner sits just behind the
    # eyelash. The long lower arc curves back to the tear duct.
    x0, y0, x1, y1, x2, y2, x3, y3 = eye.iris
    inner, high, outer, low = (x0, y0), (x1, y1), (x2, y2), (x3, y3)
    return np.vstack([
        bezier(inner, (x0+3, y0+.76*(y1-y0)), (x1+.59*(x0-x1), y1), high, 18)[:-1],
        bezier(high, (x1+.43*(x2-x1), y1), (x2-1, y2-.8), outer, 10)[:-1],
        bezier(outer, (x2+1, y2+.57*(y3-y2)), (x3+.62*(x2-x3), y3), low, 18)[:-1],
        bezier(low, (x3+.57*(x0-x3), y3), (x0+1.2, y0+3), inner, 10)[:-1],
    ])


def lid(eye):
    x0, y0, x1, y1, x2, y2, x3, y3 = eye.iris
    a, b, c, d, weight, line = eye.contour
    upper, lower = y1-weight, y3+line
    xi = x0+.07*(x1-x0)
    # Extra samples at the tip allow for projection on the convex temple.
    top = np.vstack([
        bezier((a, b), (a-1.2, b+.63*(upper-b)), (x1+.61*(a-x1), upper),
               (x1, upper), 10)[:-1],
        bezier((x1, upper), (x1+.45*(c-x1), upper), (c-5, d), (c, d), 6),
    ])
    edge, y = x2+4.7, y2+.2
    tear = (xi, y0+6)
    bottom = np.vstack([
        bezier((a, b), (a+1, b-.27*(b-y0)), (a+.38*(xi-a), y0+4), tear, 3)[:-1],
        bezier(tear, (xi+5, y0+7), (x3+.45*(xi-x3), lower), (x3, lower), 4)[:-1],
        bezier((x3, lower), (x3+.54*(edge-x3), lower), (edge-2., lower-.42*(lower-y)),
               (edge, y), 6)[:-1],
        bezier((edge, y), (edge+1, y-1.7), (c-2, d+2.1), (c, d), 3),
    ])
    # Separate the columns by a fraction of a screen pixel at the two ends.
    top[[0,-1], 1] -= .24
    bottom[[0,-1], 1] += .24
    return top, bottom
