"""Measurements traced against companion/web/pet-art and the side pose paintings.

Distances use the shared sculpt's portrait grid of 400 pixels per Blender unit.
Sides refer to the cat, so the screen-left eye belongs to the right orbit.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Skull:
    crown: int
    chin: int
    # Half widths at eight stations between the crown and the chin.
    widths: tuple
    nape: int
    brow: int
    nose: int
    jaw: int
    pad: int
    nose_width: int


@dataclass(frozen=True)
class Pinna:
    # Ear rim along horizontal slices on the original character sheet.
    tip_x: int
    tip_y: int
    join_y: int
    medial: tuple
    outer: tuple
    lean: int
    fold: int


@dataclass(frozen=True)
class Gaze:
    x: int
    y: int
    rx: int
    ry: int


@dataclass(frozen=True)
class Body:
    breast: float
    depth: float
    flank: float
    hip: float
    arm: float
    paw: float
    ruff: int


@dataclass(frozen=True)
class Curl:
    root: float
    brush: float
    tip: float
    lift: int
    spread: int
    sweep: int


@dataclass(frozen=True)
class Portrait:
    title: str
    skull: Skull
    ear: Pinna
    eye: Gaze
    body: Body
    tail: Curl
    pigments: str

    def palette(self):
        names = 'fur light tabby paw pad inner nose eye ink whisker patchA patchB'.split()
        colors = self.pigments.split()
        assert len(colors) in (10, 12) and all(len(c) == 6 for c in colors)
        return {name: '#' + col for name, col in zip(names, colors)}


PORTRAITS = dict(
    black=Portrait('黑猫',
        Skull(81, 357, (99, 140, 162, 174, 177, 163, 126, 68), 159, 284, 340, 279, 36, 21),
        Pinna(114, 36, 151, (99, 82, 57, 38, 38, 54, 72), (122, 130, 134, 132, 126, 127, 111), 26, 22),
        Gaze(70, 217, 38, 24),
        Body(.974, .97, .96, .928, .93, .921, 4),
        Curl(.94, .93, .89, 33, -10, -23),
        '16131c 373748 0d0a0f 1a161f 6f5866 945d66 554e5c fbb42b 070507 bfaebb'),
    white=Portrait('白猫',
        Skull(94, 362, (78, 126, 150, 159, 163, 153, 121, 69), 151, 279, 336, 276, 33, 18),
        Pinna(110, 14, 150, (99, 81, 60, 36, 32, 48, 63), (118, 125, 130, 131, 124, 120, 108), 37, 25),
        Gaze(66, 213, 35, 23),
        Body(.91, .958, .88, .852, .818, .848, 15),
        Curl(.885, .854, .88, 18, -19, 14),
        'faf7fb fffbfd c5bdde fbf7fa f19aab f6a4ad f0a8aa 80aede 34242a 45313b'),
    orange=Portrait('橘猫',
        Skull(71, 380, (106, 154, 182, 198, 199, 188, 150, 83), 168, 293, 343, 288, 40, 23),
        Pinna(112, 37, 147, (96, 77, 56, 39, 42, 55, 73), (124, 131, 135, 135, 129, 131, 119), 33, 27),
        Gaze(73, 218, 42, 25),
        Body(1.055, 1.025, 1.072, 1.044, 1.07, 1.048, 10),
        Curl(1.09, 1.12, 1.089, -4, 15, -16),
        'f28a30 fcebd8 a63c10 fdebd9 d88274 f89e74 cd6541 b3a125 532008 fff6e9'),
    tuxedo=Portrait('奶牛猫',
        Skull(91, 329, (78, 112, 132, 143, 144, 136, 111, 63), 138, 281, 338, 269, 30, 17),
        Pinna(98, 10, 150, (88, 73, 55, 31, 30, 42, 52), (106, 111, 115, 116, 111, 109, 101), 21, 19),
        Gaze(60, 208, 34, 20),
        Body(.887, .94, .862, .826, .785, .869, 8),
        Curl(.847, .885, .834, 29, -24, -20),
        '1d151a fdf4f0 372a31 fbf2ee e7939e ed9799 271b21 bacd5f 110b11 fff9f3'),
    grey=Portrait('蓝灰猫',
        Skull(72, 386, (116, 163, 191, 202, 207, 204, 163, 86), 179, 296, 337, 301, 46, 23),
        Pinna(115, 41, 148, (98, 82, 60, 46, 41, 54, 69), (125, 132, 136, 136, 129, 131, 120), 12, 35),
        Gaze(72, 218, 40, 25),
        Body(1.077, 1.034, 1.08, 1.038, 1.085, 1.05, 5),
        Curl(1.11, 1.14, 1.165, -14, 7, 18),
        '706e80 9895a8 514f5f 777586 6b6170 c58f89 45414e de8639 252027 fff5ed'),
    calico=Portrait('三花猫',
        Skull(70, 368, (94, 144, 170, 183, 184, 172, 134, 77), 163, 293, 344, 288, 38, 20),
        Pinna(108, 33, 149, (93, 72, 51, 36, 35, 52, 72), (119, 126, 131, 132, 126, 128, 118), 30, 23),
        Gaze(69, 217, 39, 24),
        Body(1.026, 1.009, 1.01, .983, .96, .989, 13),
        Curl(.975, 1.01, 1.07, -5, 7, -30),
        'fcf0e5 fff5e9 e0c8b8 fcf0e5 d8958f eb978b e8948a e7a835 291b19 fff8ec 271b1b dc762b'),
)

PORTRAITS.update(
    ragdoll=Portrait('布偶猫',
        Skull(67, 363, (89, 135, 161, 178, 181, 171, 132, 65), 163, 285, 343, 292, 45, 19),
        Pinna(123, 23, 163, (104, 83, 60, 37, 36, 53, 72), (135, 141, 144, 144, 141, 136, 125), 40, 29),
        Gaze(67, 211, 40, 26),
        Body(1.12, 1.045, 1.098, 1.061, 1.043, 1.014, 33),
        Curl(1.21, 1.86, 1.76, 56, 20, -7),
        'b79080 fff6ef 70483f fff5ef eea8a9 db9287 e79b9c bddaf7 38211c fff7e9'),
    maine=Portrait('缅因猫',
        Skull(91, 372, (79, 124, 145, 159, 166, 157, 123, 64), 164, 279, 354, 307, 46, 23),
        Pinna(113, 45, 183, (98, 79, 58, 35, 30, 47, 67), (120, 126, 127, 126, 122, 125, 114), 35, 34),
        Gaze(59, 219, 33, 21),
        Body(1.101, 1.047, 1.079, 1.01, 1.055, 1.08, 40),
        Curl(1.23, 2.03, 1.82, 80, 31, -25),
        'a56038 fde8ce 392017 fde9d0 ad766a e59377 b96543 f5c275 2c170e fef4db'),
    siamese=Portrait('暹罗猫',
        Skull(97, 349, (74, 114, 134, 132, 110, 83, 52, 30), 146, 279, 354, 281, 30, 19),
        Pinna(118, 16, 188, (104, 80, 55, 29, 27, 49, 61), (128, 133, 133, 126, 116, 112, 101), 38, 19),
        Gaze(61, 220, 34, 23),
        Body(.847, .914, .812, .793, .734, .842, 0),
        Curl(.77, .783, .74, 58, -32, -22),
        'f6dcc3 fce8ce 4c3026 4e3025 55302a bf8074 24140f 5db6ea 20110d fcead3'),
    devon=Portrait('德文卷毛猫',
        Skull(108, 348, (82, 124, 146, 157, 151, 119, 77, 42), 149, 285, 329, 285, 34, 17),
        Pinna(174, 23, 205,
              (162, 154, 138, 122, 110, 89, 63, 54, 50, 56, 56, 50, 59, 64, 67, 79),
              (183, 190, 197, 201, 202, 201, 198, 189, 183, 175, 162, 166, 153, 150, 139, 124), 33, 35),
        Gaze(67, 229, 41, 28),
        Body(.872, .938, .84, .809, .758, .878, 18),
        Curl(.79, .721, .73, 35, -41, 19),
        'b8917d f1d7c9 967162 e2c4b1 bd7b6c e5a492 b47966 c4c47d 442c22 fae9d9'),
    golden=Portrait('金渐层',
        Skull(66, 385, (114, 163, 190, 202, 205, 201, 161, 85), 176, 294, 334, 298, 44, 19),
        Pinna(108, 40, 152, (92, 73, 51, 39, 42, 54, 73), (119, 126, 132, 133, 127, 129, 114), 24, 30),
        Gaze(69, 216, 43, 27),
        Body(1.067, 1.03, 1.068, 1.062, 1.072, 1.019, 11),
        Curl(1.105, 1.156, 1.108, -19, 9, -17),
        'f5b867 fde6c5 cb7f36 fce5c5 de9874 f59772 d7784f b5bb36 542e12 fff9eb'),
    shaded=Portrait('银渐层',
        Skull(75, 388, (105, 154, 179, 192, 196, 192, 154, 82), 167, 291, 338, 291, 42, 18),
        Pinna(107, 37, 156, (91, 72, 52, 37, 39, 54, 70), (118, 126, 132, 133, 127, 128, 116), 31, 25),
        Gaze(69, 219, 41, 25),
        Body(1.043, 1.028, 1.065, 1.049, 1.03, .993, 20),
        Curl(1.086, 1.139, 1.128, -7, 14, -7),
        'd3cdce f9f2ee a29fa7 faf3ef e6a6a5 e2a2a0 c98b87 87b460 312625 ffffff'),
    silver=Portrait('美短银虎斑',
        Skull(74, 376, (97, 150, 181, 192, 194, 187, 146, 77), 164, 290, 345, 295, 41, 24),
        Pinna(109, 33, 143, (92, 71, 50, 32, 33, 54, 62), (120, 128, 132, 132, 125, 125, 116), 18, 29),
        Gaze(69, 216, 42, 23),
        Body(1.055, 1.017, 1.052, 1.03, 1.022, 1.028, 6),
        Curl(1.092, 1.071, 1.08, 3, 18, -19),
        'c7c2c5 ece5e4 302b2e d7d1d2 756668 e39d9b b96045 b9ae50 241d1d fff9f3'),
    lihua=Portrait('狸花猫',
        Skull(76, 366, (91, 145, 171, 181, 180, 158, 115, 66), 154, 289, 349, 288, 36, 22),
        Pinna(115, 20, 146, (99, 80, 57, 36, 36, 56, 72), (124, 131, 134, 133, 126, 123, 115), 28, 33),
        Gaze(68, 212, 40, 24),
        Body(.969, .989, .966, .944, .949, .969, 7),
        Curl(.934, .947, .938, 54, -2, -8),
        'ba7949 f3d1af 301f17 d89b5f 835950 eb9678 b66547 cdb74d 23150f fff1dd'),
    linuBrown=Portrait('狸奴',
        Skull(73, 367, (92, 139, 171, 185, 175, 171, 142, 84), 164, 285, 344, 292, 42, 22),
        Pinna(116, 31, 155, (99, 75, 52, 32, 39, 58, 67), (126, 132, 135, 135, 126, 126, 117), 23, 28),
        Gaze(70, 212, 35, 22),
        Body(1.033, 1.026, 1.04, 1.007, 1.023, 1.015, 16),
        Curl(1.04, 1.126, 1.038, -1, 8, 16),
        '65371f ab6b43 200f0a a0643e 675a53 da876c 67372a da9a43 150e0a eed6bf'),
    linuGold=Portrait('金狸奴',
        Skull(73, 361, (96, 136, 162, 172, 183, 179, 145, 76), 159, 284, 343, 286, 40, 21),
        Pinna(117, 28, 151, (99, 78, 57, 38, 34, 54, 65), (128, 134, 136, 134, 128, 128, 115), 29, 31),
        Gaze(67, 213, 34, 22),
        Body(.984, .968, .937, .929, .908, .954, 21),
        Curl(1.011, 1.19, 1.131, 16, -6, -30),
        '663e14 ac7232 201206 4a2b15 5f3e19 c97c50 67372a e5aa1f 150e0a fce2a6'),
)
