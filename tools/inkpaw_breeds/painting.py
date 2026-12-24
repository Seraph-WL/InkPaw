"""Registration of the original illustrations to the 3D skin.

The skull, ruff and forearm swatches come from the actual character
art. Taper into the hand-drawn side and back markings before the silhouette
of the original sheet. Lids, pupils, mouth, whiskers and soles stay separate.
"""
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from .atlas import mix, smooth
from .features import FEATURES, filament, lid, lip_curve


@dataclass(frozen=True)
class Register:
    x: int
    crown: int
    eye: int
    pupil_offset: int
    nose: int
    lip: int
    jaw: int
    chest: tuple
    # Offsets from the sternum to the inner and outer edge of each
    # forearm, first at the elbow then just above the wrist.
    arm: tuple
    wrist: int


GUIDES = dict(
    black=Register(280, 76, 175, 54, 219, 242, 275, (98, 127, 149, 126), (36, 112, 12, 58), 704),
    white=Register(285, 83, 167, 49, 207, 229, 274, (84, 110, 130, 113), (34, 106, 13, 49), 717),
    orange=Register(283, 63, 172, 58, 215, 237, 294, (121, 141, 158, 123), (39, 116, 12, 73), 700),
    tuxedo=Register(293, 78, 160, 47, 199, 218, 245, (87, 110, 121, 100), (36, 91, 12, 47), 715),
    grey=Register(283, 68, 176, 56, 212, 242, 295, (119, 154, 172, 136), (39, 117, 13, 73), 704),
    calico=Register(284, 61, 173, 57, 218, 238, 291, (111, 142, 153, 128), (35, 109, 12, 69), 702),
    ragdoll=Register(284, 71, 170, 50, 211, 235, 268, (131, 159, 168, 138), (37, 119, 15, 74), 716),
    maine=Register(284, 106, 184, 44, 220, 251, 286, (119, 145, 144, 124), (43, 101, 17, 62), 721),
    siamese=Register(299, 96, 184, 49, 240, 260, 283, (73, 104, 122, 96), (32, 91, 10, 55), 715),
    devon=Register(300, 105, 191, 52, 226, 251, 279, (46, 82, 105, 88), (48, 89, 14, 49), 711),
    golden=Register(286, 63, 173, 55, 210, 238, 302, (118, 155, 172, 140), (40, 112, 15, 69), 705),
    shaded=Register(286, 74, 174, 54, 210, 237, 299, (118, 148, 154, 125), (40, 113, 14, 72), 698),
    silver=Register(283, 69, 172, 53, 210, 240, 285, (107, 139, 144, 112), (40, 102, 10, 62), 695),
    lihua=Register(285, 65, 169, 52, 217, 243, 278, (111, 136, 148, 119), (37, 106, 12, 65), 705),
    linuBrown=Register(286, 65, 164, 54, 208, 236, 268, (112, 136, 149, 129), (37, 113, 12, 69), 706),
    linuGold=Register(285, 67, 169, 53, 215, 241, 274, (110, 133, 138, 122), (35, 113, 13, 62), 716),
)


class Painting:
    def __init__(self, art, name):
        self.name = name
        self.guide = GUIDES[name]
        with Image.open(art/(name+'.png')) as portrait:
            self.image = np.asarray(portrait.convert('RGBA'), dtype=float)
            self.values = np.asarray(portrait.convert('L'), dtype=float)

    def swatch(self, x, y, target, opacity, layer=None):
        # The original black outline is deliberately excluded. Outlining
        # takes place in the production silhouette pass on the moving skin.
        image = self.image if layer is None else layer
        h, w = image.shape[:2]
        x, y = np.clip(x, 0., w-1.01), np.clip(y, 0., h-1.01)
        i, j = x.astype(int), y.astype(int)
        a = mix(image[j, i], image[j, i+1], x-i)
        b = mix(image[j+1, i], image[j+1, i+1], x-i)
        rgba = mix(a, b, y-j)
        return mix(target, rgba[..., :3], opacity*smooth(240, 254, rgba[..., 3]))

    def face(self, x, h, q, style, col):
        """Paint the fixed skin while retaining editable mobile facial marks."""
        reg, eye, sk = self.guide, style.eye, style.skull
        rx, ry = self.scale(style)
        dx = x/rx
        dy = (h-eye.y)/ry
        y = reg.eye+dy
        side = abs(q)
        rings = h-sk.crown
        extent = abs(dx)
        # Let each temple go around the turn of the skull. Past the
        # silhouette, the newly painted strokes continue towards the nape.
        f = smooth(2, 15, rings)*(1-smooth(1.11, 1.61, side))
        f *= smooth(reg.crown+5,reg.crown+13,y)
        lower = np.interp(extent, np.arange(7)*30, MANDIBLE[self.name])
        f *= 1-smooth(lower-17, lower-7, y)
        f *= 1-smooth(reg.jaw-9, reg.jaw-2, y)
        span = np.interp(y-reg.crown, [-5, 6, 25, 55, 80], [39, 50, 69, 115, 165])
        if self.name == 'devon':
            span = np.interp(y-reg.crown, [-5, 10, 43, 88], [35, 52, 76, 121])
        if self.name == 'maine':
            span = np.interp(y-reg.crown, [-5, 10, 43, 88], [36, 60, 94, 138])
        f *= 1-smooth(span-13, span-1, extent)
        if self.name in ('maine', 'ragdoll', 'golden', 'shaded', 'grey'):
            rim = np.interp(y-reg.crown, [0, 20, 48, 74], [37, 49, 77, 141])
            f *= 1-smooth(rim-9, rim+2, extent)
        # Limit coverage where hairs extend beyond the inked contour.
        if self.name in ('devon', 'siamese', 'tuxedo', 'white', 'black'):
            f *= 1-smooth(.67, 1.20, side)*smooth(reg.nose-25, reg.nose+7, y)
        # Keep the contour away from the source's inked outer edge.
        dx *= 1-.066*smooth(.85, 1.49, side)
        return self.swatch(reg.x+dx, y, col, f, self.clean_face())

    def scale(self, style):
        sx = style.eye.x/self.guide.pupil_offset
        sy = {'maine': 1.422, 'ragdoll': 1.383, 'devon': 1.36, 'tuxedo': 1.294,
              'linuBrown': 1.347, 'linuGold': 1.311, 'grey': 1.343, 'silver': 1.315}.get(self.name)
        return sx, sy or min(1.30, max(1.22, sx))

    def clean_face(self):
        """Lift movable ink from the source with a narrow interpolated fill.

        Cover the brows, spots and under-eye markings independently of the
        articulated lids and mouth. No static duplicate eyes remain during
        a blink, a squint or an edit to the size of an eye.
        """
        reg = self.guide
        features = FEATURES[self.name]
        face = self.image[:reg.jaw+40].copy()
        mask = Image.new('L', (face.shape[1], face.shape[0]))
        draw = ImageDraw.Draw(mask)
        whisk = Image.new('L', mask.size)
        hairs = ImageDraw.Draw(whisk)
        top, bottom = lid(features.orbit)
        orbit = np.vstack([top, bottom[::-1]])
        m = features.muzzle
        xi, yi = reg.x, reg.nose
        draw.ellipse((xi-1.3*m.width, yi+m.top-5, xi+1.3*m.width, yi+m.base+7), fill=255)
        draw.line((xi, yi, xi, yi+m.join), 255, int(m.weight+8))
        for sign in (-1, 1):
            boundary = features.orbit.adjusted(orbit, sign)*[sign, 1]+[xi, reg.eye]
            draw.polygon([tuple(p) for p in boundary], fill=255)
            draw.line([tuple(p) for p in boundary], 255, 10, joint='curve')
            t = np.linspace(0., 1., 38)
            path = zip(xi+sign*m.lip*t, yi+lip_curve(m, t))
            draw.line(list(path), 255, int(m.weight+8), joint='curve')
            if self.name == 'devon':
                # The projected lips are shorter than the original ink.
                draw.line([(xi+sign*12, yi+28), (xi+sign*22, yi+30)], 255, 10)
            for stroke in features.vibrissae:
                x, y = filament(stroke, np.linspace(-.035, 1.07, 35))
                hairs.line(list(zip(xi+sign*x, yi+y)), 255, 13, joint='curve')
        # Inverse-distance interpolation along cardinal directions followed
        # by a few Jacobi relaxations smooths the region beneath each stroke.
        values = self.values[:len(face)]
        if self.name == 'white':
            values = 255-values
        high = np.minimum(np.roll(values, 3, axis=0), np.roll(values, 4, axis=0))
        low = np.minimum(np.roll(values, -3, axis=0), np.roll(values, -4, axis=0))
        contrast = values-np.maximum(high, low)
        lines = (contrast > 7) & (np.asarray(whisk) > 0)
        spread = Image.fromarray(lines.astype('uint8')).filter(ImageFilter.MaxFilter(3))
        hit = (np.asarray(mask) > 0) | (np.asarray(spread) > 0)
        y, x = np.nonzero(hit)
        weight = np.zeros((len(x), 1))
        color = np.zeros((len(x), 3))
        for axis, coord in [(0, y), (1, x)]:
            i = np.arange(hit.shape[axis])
            field = i[None, :] if axis else i[:, None]
            left = np.maximum.accumulate(np.where(hit, 0, field), axis=axis)
            right = np.minimum.accumulate(np.flip(np.where(hit, len(i)-1, field), axis), axis=axis)
            for bound in (left, np.flip(right, axis)):
                j = bound[y, x]
                w = (1./(1.+(coord-j)**2))[:, None]
                color += w*(face[y, j, :3] if axis else face[j, x, :3])
                weight += w
        face[y, x, :3] = color/weight
        for _ in range(8):
            face[y, x, :3] = .25*(face[y-1, x, :3]+face[y+1, x, :3]+
                                     face[y, x-1, :3]+face[y, x+1, :3])
        if self.name in ('grey', 'silver', 'lihua', 'maine'):
            # The inner eye corner touches a very dark stripe. Continue
            # the lighter orbital crescent across the folded eyelids.
            for sign in (-1, 1):
                patch = Image.new('L', mask.size)
                layer = ImageDraw.Draw(patch)
                boundary = features.orbit.adjusted(orbit, sign)*[sign, 1]+[xi, reg.eye]
                layer.polygon([tuple(p) for p in boundary], fill=255)
                layer.line([tuple(p) for p in boundary], 255, 10, joint='curve')
                center = np.asarray(patch) > 0
                base = np.median(face[center, :3], axis=0)
                field = np.asarray(patch.filter(ImageFilter.GaussianBlur(1.7)), dtype=float)/255.
                face[..., :3] = mix(face[..., :3], base, field)
        if self.name == 'silver':
            # Pull back only the edges of the M above the eyes.
            yy, xx = np.indices(face.shape[:2])
            region = (1-smooth(reg.eye-25,reg.eye+4,yy))*(1-smooth(69,85,abs(xx-xi)))
            region *= smooth(reg.crown+3,reg.crown+13,yy)
            lighter = np.maximum.reduce([np.roll(face[...,:3],n,axis=1) for n in (-1,0,1)])
            face[...,:3] = mix(face[...,:3],lighter,.94*region)
        if self.name == 'calico':
            # Follow the direction of the fur through the black/orange
            # boundary above the inner eye corners.
            yy, xx = np.indices(face.shape[:2])
            region = smooth(reg.crown+2,reg.crown+17,yy)*(1-smooth(133,164,yy))
            region *= 1-smooth(19,44,abs(xx-xi))
            strand = .59*np.sin(1.39*xx-.34*yy)+.41*np.sin(.81*xx-.18*yy)
            source = np.clip(np.rint(yy+2.5*strand).astype(int),0,len(face)-1)
            face[...,:3] = mix(face[...,:3],face[source,xx,:3],.60*region)
        return face

    def chest(self, x, h, angle, col):
        reg = self.guide
        # The exposed upper throat on these two breeds begins immediately
        # below the mouth. Map consecutive whorls around the rising neck.
        if self.name == 'devon':
            f = smooth(323, 355, h)*(1-smooth(551, 659, h))*(1-smooth(1.07, 1.64, angle))
            y = np.interp(h, [303,323,340,365,399,440,480,540,596,657],
                          [278,281,293,314,340,375,401,445,484,515])
            radius = np.interp(h, [300,323,340,365,399,440,480,540,596], [36,39,47,62,82,88,89,95,91])
            dx = np.sign(x)*np.sin(np.minimum(angle*1.12, 1.5))*radius
        elif self.name == 'linuBrown':
            f = smooth(302, 350, h)*(1-smooth(551, 659, h))*(1-smooth(1.07, 1.53, angle))
            y = np.interp(h, [296,332,370,426,506,591,657], [278,289,305,344,412,483,515])
            radius = np.interp(h, [311,332,370,426,506,591], [78,85,109,131,140,129])
            dx = np.sign(x)*np.sin(np.minimum(angle*1.13, 1.5))*radius
        else:
            y = np.interp(h, [350, 381, 424, 506, 591, 657],
                          [reg.jaw+2, reg.jaw+6, reg.jaw+53, 412, 483, 515])
            radius = np.interp(h, [375, 445, 512, 596], reg.chest)
            offset = np.sin(np.minimum(angle*1.18, 1.49))*radius
            dx = np.sign(x)*offset
            f = smooth(342, 385, h)*(1-smooth(551, 659, h))
            if self.name in ('siamese', 'tuxedo', 'white'):
                f *= smooth(365+18*angle, 406+23*angle, h)
            f *= 1-smooth(.899, 1.32, angle)
            # At the axilla the sheet's arm overlaps the ribs. Keep the
            # projected paint inside the pectoral region.
            f *= 1-smooth(93, 133, offset)*smooth(499, 575, h)
            if self.name == 'linuGold':
                f *= 1-smooth(.74, 1.15, angle)
            if self.name in ('siamese', 'white'):
                f *= smooth(389, 448, h)
        if self.name in ('golden', 'grey', 'silver', 'shaded', 'orange'):
            y += np.interp(h, [321, 363, 384, 426], [0, 9, 17, 0])
        # Carry the uppermost chest strokes up the throat. Transition in
        # drawing space, so the point of a bib is never stamped twice.
        neckline = {
            'tuxedo': (311, 235, 86), 'siamese': (328, 284, 69),
            'linuGold': (322, 259, 120), 'black': (310, 262, 97),
        }
        if self.name in neckline:
            start, origin, top = neckline[self.name]
            sy = np.interp(h, [start, start+38, 424], [origin, origin+28, reg.jaw+53])
            radius = np.interp(h, [start, 378, 445], (top, *reg.chest[:2]))
            offset = np.sign(x)*np.sin(np.minimum(angle*1.18, 1.48))*radius
            if self.name == 'linuGold':
                # Sample below the curved chin line without shifting the outer locks.
                sy = np.maximum(sy, reg.jaw+5-.006*offset*offset)
            if self.name == 'black':
                # Keep the blue crescent against the chin, clear of the
                # chest. Resampling the outline here leaves a dark oval.
                sy = np.maximum(sy, reg.jaw+1-.0033*offset*offset)
            reach = smooth(start-19, start+17, h)
            reach *= 1-smooth(.92, 1.21, angle) if self.name == 'tuxedo' else 1-smooth(1.08, 1.43, angle)
            throat = 1-smooth(383, 436, h)
            y += throat*(sy-y)
            dx += throat*(offset-dx)
            f += throat*(reach-f)
        return self.swatch(reg.x+dx-6*smooth(390, 572, h), y, col, f)

    def haunch(self, x, h, d, col):
        """Register the rounded front of each thigh above the hock.

        Scale the ink into the actual exposed interval between the arm and
        the outer seam, then continue it around the flank with 3D strokes.
        """
        reg = self.guide
        levels = [536, 583, 634, 699, 745, 783, 820, 866, 910]
        arm = np.interp(h, levels, [156, 166, 165, 147, 138, 126, 118, 110, 106])
        outer = np.interp(h, levels, [204, 228, 252, 284, 301, 306, 300, 283, 254])
        offset = abs(x+11)
        u = np.clip((offset-arm)/(outer-arm), 0., 1.)
        height = np.interp(h, levels, [423, 459, 503, 553, 583, 610, 637, 664, 685])
        y = np.minimum(reg.wrist-23, height)
        outside = np.interp(y, [400, 455, 505, 555, 610, 655, 688], FLANK[self.name])
        inside = np.interp(y, [400, 455, 505, 555, 610, 655, 688],
                           [reg.arm[1]+48, reg.arm[1]+26, reg.arm[1]+11, reg.arm[1],
                            reg.arm[1]-9, reg.arm[3]+21, reg.arm[3]+13])
        # The rear paw intersects the source silhouette. Stop short of
        # its ink contour, preserving the full spiral on a silver tabby.
        reach = smooth(538, 628, h)*(1-smooth(831, 895, h))
        reach *= smooth(arm-18, arm+9, offset)*smooth(-218, -77, d)
        dx = inside+(outside-inside)*(.045+.897*u)
        if self.name == 'silver':
            # Switch to the lateral whorl before the hip turns away.
            reach *= smooth(-119,-35,d)
            dx = 158+.71*(offset-206)
        # The curling tail overlaps the right thigh on the front sheet.
        # Use the unobscured opposite thigh to continue a symmetric marking.
        return self.swatch(reg.x-8-dx, y, col, reach)

    def foreleg(self, tile, x, h, d, col):
        reg = self.guide
        side = -1 if tile.endswith('.R') else 1
        levels = [662, 714, 754, 801, 842, 893]
        # The right and left forearms are not mirror copies on the rig.
        centers = [106, 109, 99, 86, 79, 74] if side < 0 else [86, 82, 69, 56, 49, 45]
        lateral = x*side-np.interp(h, levels, centers)
        depth = d-np.interp(h, levels, [68, 55, 71, 87, 98, 108])
        a = np.arctan2(lateral, depth)
        t = smooth(593, 895, h)
        inner0, outer0, inner1, outer1 = reg.arm
        low = inner0+(inner1-inner0)*t
        high = outer0+(outer1-outer0)*t
        ax = reg.x-10+side*(low+(high-low)*(.5+.44*np.sin(a)))
        ay = np.interp(h, [638, 710, 815, 900], [474, 540, 627, reg.wrist])
        opacity = (1-smooth(.85, 1.53, abs(a)))*smooth(641, 684, h)*(1-smooth(863, 901, h))
        return self.swatch(ax, ay, col, opacity)


# Lower contour of the mask at 30 px intervals from the centre line.
# These bounds exclude the painted collar, shoulder, and background.
MANDIBLE = {
    'black': (276, 274, 270, 258, 238, 186, 162),
    'white': (274, 269, 260, 249, 222, 177, 152),
    'orange': (294, 291, 287, 280, 266, 239, 190),
    'tuxedo': (244, 241, 243, 232, 205, 166, 138),
    'grey': (295, 288, 293, 288, 272, 245, 191),
    'calico': (291, 289, 284, 275, 261, 232, 190),
    'ragdoll': (278, 274, 265, 267, 260, 251, 211),
    'maine': (299, 298, 293, 277, 261, 234, 209),
    'siamese': (282, 264, 238, 216, 181, 162, 134),
    'devon': (278, 264, 255, 235, 204, 177, 153),
    'golden': (302, 298, 297, 289, 275, 239, 192),
    'shaded': (300, 298, 291, 282, 272, 229, 186),
    'silver': (284, 280, 282, 273, 254, 218, 164),
    'lihua': (275, 274, 275, 263, 244, 200, 166),
    'linuBrown': (268, 264, 258, 254, 235, 205, 150),
    'linuGold': (270, 260, 246, 254, 248, 220, 155),
}


# Exposed distance from the sternum to the flank on the source sheet.
FLANK = {
    'black': (150, 149, 167, 198, 212, 203, 186),
    'white': (133, 141, 152, 176, 194, 193, 181),
    'orange': (186, 210, 233, 239, 234, 220, 200),
    'tuxedo': (124, 151, 153, 178, 191, 185, 170),
    'grey': (183, 202, 219, 242, 247, 235, 217),
    'calico': (166, 179, 202, 218, 228, 222, 209),
    'ragdoll': (168, 193, 199, 227, 243, 236, 220),
    'maine': (174, 180, 210, 234, 253, 251, 241),
    'siamese': (128, 129, 147, 169, 185, 180, 167),
    'devon': (117, 113, 129, 164, 181, 173, 154),
    'golden': (176, 200, 221, 242, 249, 240, 224),
    'shaded': (167, 191, 205, 231, 239, 232, 218),
    'silver': (173, 189, 213, 228, 240, 230, 210),
    'lihua': (165, 179, 193, 213, 216, 203, 182),
    'linuBrown': (178, 203, 209, 235, 239, 229, 214),
    'linuGold': (159, 186, 202, 223, 234, 226, 212),
}
