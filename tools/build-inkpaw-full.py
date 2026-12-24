"""Build the editable, rigged InkPaw and its offline glTF in Blender.

Run via Blender --background --python tools/build-inkpaw-full.py or a Python
environment with bpy, NumPy and Pillow. Profiles are traced in portrait pixels.
The third coordinate is depth toward the front camera, also in portrait pixels.
"""
import math
import os
from runpy import run_path
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import bmesh
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
COAT = run_path(str(ROOT / "tools/inkpaw_coat.py"))
YAWN = run_path(str(ROOT / "tools/inkpaw_yawn.py"))
ART = ROOT / "companion/web/pet-art"
SOURCE = ART / "inkpaw.png"
SCALE = 400
# Fore-aft offset of the skull relative to the planted forepaws, in portrait pixels.
HEAD_CARRY = 60
TAU = 2 * math.pi
INK = np.array([26, 20, 23])
CREAM = np.array([253, 249, 249])
OUTLINE = np.array([26, 21, 22])
PORTRAIT = np.asarray(Image.open(SOURCE).convert("RGBA"))
ATLAS = Image.new("RGB", (1024, 1024), tuple(INK))
TILES = {}
DETAIL_START = 884
LAYOUT = [4, 4, 0]
DETAILS = [4, DETAIL_START, 0]
OBJECTS = []
MARKERS = []


def point(x, y, depth):
    return ((x - 350) / SCALE, -depth / SCALE, (976 - y) / SCALE)


def smooth(low, high, value):
    t = np.clip((value-low)/(high-low), 0, 1)
    return t*t*(3-2*t)


def mix(a, b, t):
    return a*(1-t[..., None]) + b*t[..., None]


def sample(x, y):
    x = np.clip(x, 0, 766.99)
    y = np.clip(y, 0, 1022.99)
    a, b = np.floor(x).astype(int), np.floor(y).astype(int)
    near = mix(PORTRAIT[b, a], PORTRAIT[b, a+1], x-a)
    far = mix(PORTRAIT[b+1, a], PORTRAIT[b+1, a+1], x-a)
    return mix(near, far, y-b)


def tile(key, width, height, painter, *, detail=False):
    # Pack end caps, seam patches and whiskers in their own narrow rows.
    layout = DETAILS if detail else LAYOUT
    x, y, row = layout
    if x + width + 4 > ATLAS.width:
        x, y, row = 4, y+row+8, 0
    if y+height+4 > (ATLAS.height if detail else DETAIL_START-4):
        raise RuntimeError(f"Atlas overflow at {key}, {y+height}")
    xx, yy = np.meshgrid((np.arange(width)+.5)/width, (np.arange(height)+.5)/height)
    pixels = np.clip(painter(xx, yy), 0, 255).astype(np.uint8)
    img = Image.fromarray(np.pad(pixels, ((3,3),(3,3),(0,0)), mode="edge"))
    ATLAS.paste(img, (x-3, y-3))
    TILES[key] = (x, y, width, height)
    layout[:] = [x+width+8, y, max(row,height)]


def uv(name, u, v):
    x,y,w,h = TILES[name]
    # Address the centres of the outer texels, leaving the bleed for filtering.
    return ((x+.5+(w-1.125)*u)/ATLAS.width, 1-(y+.5+(h-1.125)*v)/ATLAS.height)


# Top to bottom: original image row, left/right silhouette, center depth, depth radius.
HEAD = [
 (62,346,357,117,7.04),(63,324,390,117,15.84),(67,303,408,115,33.44),
 (74,276,440,114,51.92),(89,245,472,109,68.64),(110,210,499,105,85.36),
 (132,181,527,97,97.68),(145,177,532,95,104.72),(152,181,530,93,108.24),
 (165,170,538,92,115.28),(189,158,550,89,124.96),(191,166,543,89,124.96),
 (208,156,551,88,128.48),(229,149,558,87,131.12),(242,149,558,86,132),
 (237,157,549,86,132), # cheek tufts are shaped separately on the outline below
 (254,151,553,87,132),(276,150,553,92,132.88),(288,152,550,94,132),
 (302,158,541,99,129.36),(296,163,540,101,126.72),(312,169,535,103,123.2),
 (329,183,522,106,115.28),(342,197,510,110,108.24),(355,217,488,113,98.56),
 (364,236,470,115,88),(374,270,441,117,69.52),(380,305,405,118,44),
 (383,340,369,118,13.2),(383.5,352,356,118,2.64)]
# Keep a single-valued horizontal profile; short pointed locks are actual geometry.
HEAD = sorted((row for row in HEAD if row[0] not in (237,296)), key=lambda row:row[0])
CHEST = [
 (303,288,415,36,50),(323,218,481,29.79,94),(340,198,508,24.05,112),
 (367,183,523,17.71,124),(401,170,532,4.25,133),(420,157,542,-6.73,145),
 (440,149,550,-18.65,151),(453,145,553,-23.15,152),(460,146,551,-26.58,152),
 (457,157,541,-25.54,152),(481,141,556,-34.85,156),(505,135,561,-45.15,157),
 (526,137,559,-52.42,159),(544,138,558,-59.65,161),(568,151,546,-73.8,162),
 (593,161,530,-86.63,165),(632,174,512,-107.63,165),(675,191,487,-132.2,160),
 (713,193,480,-153.44,154),(755,205,466,-176.6,146),(811,221,452,-176.9,126),
 (861,241,434,-166.82,99),(888,277,407,-157.24,75),(897,315,366,-151.04,33),
 (899,337,343,-148,4)]
CHEST = sorted((r for r in CHEST if r[0]!=457),key=lambda r:r[0])
EARS = {
 'R':[(49,215,233,102,5.88),(52,204,243,105,13.44),(60,191,258,114,21.84),
      (72,182,269,119,29.4),(85,177,276,121,33.6),(93,171,280,121,34.44),
      (100,171,281,118,33.6),(109,176,281,109,32.76),(116,183,282,98,31.92),
      (128,180,278,80,27.72),(139,178,268,61,18.48),(149,190,233,46,10.08),(150,208,213,41,2.52)],
 'L':[(52,478,496,104,5.88),(55,469,506,105,13.44),(63,457,517,115,21.84),
      (74,447,524,120,29.4),(89,438,532,121,34.44),(97,433,540,121,36.12),
      (105,431,542,117,35.28),(115,431,536,108,34.44),(126,434,530,88,30.24),
      (137,441,532,67,24.36),(148,461,530,46,13.44),(151,491,505,40,2.52)]}
FORE = {
 'R':[(552,200,259,88,14),(580,187,283,90,36),(624,178,299,90,48),
      (662,186,304,90.54,51),(682,192,301,89.98,52),(707,192,297,94.5,52),
      (726,193,298,96.75,51),(747,198,305,98.8,50),(777,205,315,104.8,47),
      (816,214,320,108.95,45),(852,224,320,114.26,43),(893,231,320,119.33,42),
      (907,220,328,126.91,49),(926,211,334,135.66,57),(941,207,334,139.46,61),
      (951,209,331,143.33,59),(961,217,324,146.2,53),(969,232,314,154,40),
      (973,242,304,161,32),(975,252,294,169,20)],
 'L':[(552,406,469,88,14),(580,388,481,90,36),(624,380,510,90,48),
      (662,375,495,90.54,51),(682,378,486,89.98,52),(707,378,480,94.5,52),
      (726,375,477,96.75,51),(747,366,472,98.8,50),(777,357,464,104.8,47),
      (816,351,454,108.95,45),(852,349,445,114.26,43),(893,349,440,119.33,42),
      (907,342,452,126.91,49),(926,336,459,135.66,57),(941,336,461,139.46,61),
      (951,339,459,143.33,59),(961,346,455,146.2,53),(969,360,444,154,40),
      (973,369,435,161,32),(975,381,423,169,20)]}
HAUNCH = {
 'R':[(500,174,201,-91,12),(528,142,243,-112.54,57.67),(559,123,261,-127,83.83),
      (596,104,269,-133.39,111),(628,96,271,-144,131.73),(636,96,270,-146.33,135.91),
      (632,102,267,-147.66,137.32),(672,76,273,-150.29,153.23),(711,57,274,-153,165),
      (755.48,46,273,-157,168.19),(785.86,42,271,-160.91,165),(794.54,47,268,-159.74,157.25),
      (826,51,264,-164,144.89),(868.95,61,257,-173.26,125),(904.74,77,247,-175.32,102.69),
      (934.56,96,232,-174.69,75.6),(953.65,110,208,-170.25,55.71),(962,145,175,-167,15)],
 'L':[(500,501,530,-91,12),(528,449,555,-112.54,57.67),(559,428,573,-127,83.83),
      (596,416,590,-133.39,111),(628,409,597,-144,131.73),(636,408,595,-146.33,135.91),
      (672,405,604,-150.29,153.23),(711,404,622,-153,165),(755.48,402,632,-157,168.19),
      (785.86,403,633,-160.91,165),(820.58,410,629,-162.23,146.99),(871.33,419,614,-174.33,124.51),
      (904.74,430,603,-175.32,102.69),(934.56,447,582,-174.69,75.6),(953.65,471,558,-170.25,55.71),
      (962,506,531,-167,15)]}
HAUNCH['R'] = [r for r in HAUNCH['R'] if r[0]!=632]
FEET = {
 'R':[(866,166,186,-162,14),(868,153,194,-158,26.45),(873,139,206,-153,39.58),
     (884,124,217,-146,52.06),(898,112,227,-139,62.23),(914,104,235,-133,72.9),
     (929,100,239,-128,82.33),(942,100,239,-123,85.31),(954,106,234,-119,74.77),
     (964,117,225,-115,60.97),(971,132,210,-111,45.9),(975,155,194,-110,25.58),(976,171,181,-109,4)],
 'L':[(866,490,514,-162,14),(868,481,519,-158,26.45),(873,467,531,-153,39.58),
     (884,455,547,-146,52.06),(898,444,558,-139,62.23),(914,436,567,-133,72.9),
     (929,431,571,-128,82.33),(942,431,570,-123,85.31),(954,436,566,-119,74.77),
     (964,446,555,-115,60.97),(971,459,541,-111,45.9),(975,477,521,-110,25.58),(976,494,505,-109,4)]}
TAIL = np.array([
 # center x, center row, depth, cross-section radius
 (352,760,-244,27),(365,804,-249,32),(407,853,-257,35),
 (468,891,-268,38),(527,913,-279,39),(587,929,-291,40),
 (626,923,-303,42),(658,907,-315,43),(686,876,-325,43),
 (701,836,-331,42),(707,792,-333,41),(704,752,-331,42),
 (698,722,-327,44),(687,693,-321,44),(671,674,-312,44),
 (658,664,-303,40),(644,659,-294,33),(631,656,-286,25),
 (620,657,-279,13),(615,658,-276,2)], float)


def profile(rows, y):
    rows = np.asarray(rows)
    return [np.interp(y,rows[:,0],rows[:,i]) for i in range(1,5)]


def muzzle_depth(x, y):
    # A narrow nasal bridge leads out of the forehead, ahead of two broad muzzle pads.
    # All relief is on the same closed head surface as the brows and cheeks.
    def bump(cx,cy,w,h):
        return np.exp(-((x-cx)/w)**2 - ((y-cy)/h)**2)
    return (20*bump(355,237,34,56) + 28*bump(355,279,38,28)
            + 7*(bump(269,219,49,39) + bump(436,219,49,39))
            + 23*bump(326,302,44,31) + 23*bump(381,301,44,31)
            + 15*bump(354,327,62,30))


def head_surface(x,y):
    l,r,d,rad = profile(HEAD,y)
    cosq=np.sqrt(np.maximum(0,1-((2*x-l-r)/(r-l))**2))
    return HEAD_CARRY + d + rad*cosq + muzzle_depth(x,y)*cosq**2


def base_ink(x, y):
    # One pigment on both sides of the animal. Model the planes of the
    # coat with the surface normals in paint_volume, never the UV longitude.
    grain = 1.15*np.sin(x*.025+y*.011)
    return INK + grain[...,None]


# Closed cubic brush shapes in part-local UVs. The horizontal axis runs from
# the face (0) across the lateral plane (.5) to the back seam (1). The
# vertical axis runs from crown to chin, withers to rump, or hip to hock.
NAPE_FOLD = [
    (.44,.49), (.53,.59,.67,.66,.81,.65), (.78,.68,.76,.70,.74,.71),
    (.85,.71,.94,.68,1,.68), (1,.70,1,.72,1,.74),
    (.91,.74,.81,.78,.68,.78), (.70,.75,.72,.73,.73,.72),
    (.59,.70,.49,.61,.44,.49)]
EAR_FOLD = [
    (.39,.29), (.51,.14,.71,.12,.90,.30), (.73,.23,.58,.26,.52,.38),
    (.50,.49,.51,.58,.55,.66), (.43,.57,.39,.43,.39,.29)]
SCAPULA = [
    (.42,.11), (.51,.16,.63,.27,.67,.39), (.70,.45,.74,.48,.76,.50),
    (.72,.47,.61,.42,.58,.35), (.55,.28,.48,.17,.42,.11)]
THIGH = [
    (.29,.29), (.42,.23,.62,.28,.70,.42), (.76,.53,.77,.65,.73,.75),
    (.74,.58,.69,.48,.63,.42), (.54,.32,.42,.28,.29,.29)]
HOCK = [
    (.54,.85), (.67,.88,.77,.83,.83,.74), (.81,.84,.73,.91,.62,.93),
    (.59,.91,.56,.87,.54,.85)]
TAIL_BASE = [
    (.20,.035), (.37,.08,.54,.16,.65,.31), (.50,.21,.34,.16,.22,.12),
    (.18,.09,.18,.05,.20,.035)]


def brush(col, path, color):
    # Rasterize both halves directly into the island. The mirrored common edge
    # is filled on both sides of the UV seam, including the atlas gutters.
    height, width = col.shape[:2]
    scale = 3
    mask = Image.new('L', (width*scale, height*scale))
    draw = ImageDraw.Draw(mask)
    tip = np.array(path[0])
    curve = [tip]
    t = np.linspace(0, 1, 25)[1:, None]
    for segment in path[1:]:
        a, b, end = np.array(segment).reshape(3, 2)
        curve.extend((1-t)**3*tip + 3*(1-t)**2*t*a + 3*(1-t)*t*t*b + t**3*end)
        tip = end
    for sign in (-1, 1):
        draw.polygon([((.5+sign*x*.5)*width*scale, y*height*scale)
                      for x,y in curve], fill=255)
    opacity = np.asarray(mask.resize((width,height), Image.Resampling.LANCZOS))/255
    return mix(col, np.array(color), opacity)


# Centerline and half-width in portrait pixels, from muzzle socket to free tip.
WHISKERS = {
    'R': [
        [(285,284,1.2),(277,280,2.4),(255,272,2.5),(232,268,2.5),(210,267,2.5),(191,270,2.0),(180,274,0)],
        [(277,292,1.3),(268,291,2.2),(249,288.5,2.4),(227,289,2.5),(209,291.5,2.5),(194,296,2.0),(184,301.5,0)]],
    'L': [
        [(428,282,1.2),(436,278,2.3),(456,270,2.5),(477,266,2.5),(496,265,2.5),(512,267,2.0),(525,271.5,0)],
        [(434,292,1.3),(443,289,2.2),(460,287.5,2.4),(478,287.5,2.5),(496,291,2.5),(509,295,2.0),(518,301.5,0)]]}


def clear_painted_whiskers(col, x, y, q, dark, cream):
    # Restore the underlying boundary where the two strokes meet each muzzle pad.
    for side, border in [
        ('R', [(180,335),(240,304),(270,298),(273,296),(277,285),(282,279),(288,273)]),
        ('L', [(424,272),(431,278),(435,284),(438,292),(440,298),(468,306),(526,342)])]:
        edge = np.interp(x, *zip(*border))
        fur = mix(dark, cream, smooth(edge-0.7, edge+0.7, y))
        for stroke in WHISKERS[side]:
            path = sorted(stroke)
            xs, ys, widths = zip(*path)
            band = np.abs(y-np.interp(x,xs,ys)) < np.interp(x,xs,widths)+2.3
            mask = (x >= xs[0]-2) & (x <= xs[-1]+2) & band & (np.abs(q)<1.5)
            col = np.where(mask[...,None], fur, col)
    return col


def body_color(kind, rows, u, v):
    q = (u-.5)*TAU
    y = rows[0][0]+v*(rows[-1][0]-rows[0][0])
    l,r,_,_ = profile(rows,y)
    x = (r+l)/2 + (r-l)/2*np.sin(q)
    src = sample(x,y)
    dark = base_ink(x,y)
    cream = CREAM - (1.5*(1-np.cos(q)))[...,None]*np.array([.4,.85,1.0])
    front = 1-smooth(1.10,1.43,np.abs(q))
    copied = np.minimum(src[:,:,3]/255,front)
    if kind == 'Head':
        # Let the three locks of the blaze turn gently into the bridge.
        # Preserve both notches and the hand-drawn asymmetry at the nose.
        band = (1-smooth(14,43,abs(x-360)))*(1-smooth(215,267,y))*front
        feather = 1-smooth(161,244,y)
        sx = x+band*((358-x)*.17-3.8*feather)
        sy = y-7*band*feather
        src = sample(sx,sy)
        # Face regions have their own geometry and morph targets.
        eyes = (front>.8) & (((x>237)&(x<327))|((x>382)&(x<473)))&(y>190)&(y<254)
        lip = (front>.8) & (x>325)&(x<386)&(y>306)&(y<325)
        ears = (front>.8) & ((x<252)|(x>460)) & (y<137)
        col = mix(dark,src[:,:,:3],copied)
        col = np.where(eyes[...,None],sample(x,np.full_like(y,187))[:,:,:3],col)
        # The sheet's white sticker above the temples would turn into
        # a second, pale contour on the crown of the black skull.
        col = np.where((ears | (y<112))[...,None],dark,col)
        col = np.where(lip[...,None],cream,col)
        col = clear_painted_whiskers(col, x, y, q, dark, cream)
        # The front drawing ends at the chin. Continue the white muzzle
        # underneath the mandible to the bib, across the polar cap as well.
        # Keep both high cheeks and the nape in ink when the head tilts up.
        angle = np.abs(q)
        edge = np.interp(angle, [.80,1.02,1.28,1.54,1.72,1.92,2.24,2.65,np.pi],
                           [315,325,335,346,358,365,372,376,377])
        jaw = smooth(edge-1.5,edge+1.5,y)
        shade = smooth(344,382,y)*(.7+.30*smooth(.75,1.92,angle))
        under = cream - shade[...,None]*np.array([5,6,1])
        # Remove the painted frontal outline before it fans out on the
        # underside. Leave a fine shadow where the cheek turns under.
        chin = np.interp(angle, [0,.38,.78,1.08,1.34,1.60], [377,375,368,359,352,348])
        turn = smooth(chin-13,chin-8,y)
        side = mix(dark,under,jaw)
        col = mix(col,side,np.maximum(turn,smooth(1.01,1.17,angle)))
        # The jaw is outlined in the depth pass. A second, painted
        # contour would cross the white fur when the cat looks up.
        return brush(col, NAPE_FOLD, (32,26,29))
    if kind.startswith('Ear'):
        # The illustration's paper border must not wrap onto the pinna.
        # The little ivory fold below each pink pocket is part of the ear.
        tuft = (y>94) & (y<129) & (abs(x-352)>99) & (abs(x-352)<164)
        paper = (src[:,:,1]>204) & ~tuft
        pigment = np.where(paper[...,None],dark,src[:,:,:3])
        return brush(mix(dark,pigment,copied), EAR_FOLD, (47,39,41))
    if kind == 'Torso':
        # Wrap white fur around the throat where the cheek slides past it.
        bib_edge = np.interp(y,
            [303,361,381,419,445,454,479,501,509,529,549,555,596,632,654,675,698,795,858,899],
            [1.84,1.67,1.61,1.50,1.51,1.46,1.43,1.47,1.39,1.38,1.41,1.34,1.32,1.19,1.11,1.03,.98,.72,.5,.42])
        angle = np.abs(q)
        ink_edge = 1-smooth(bib_edge-.013,bib_edge+.013,angle)
        bib = 1-smooth(bib_edge-.051,bib_edge-.027,angle)
        # Broad dorsal plane follows the two shoulders into the seated pelvis.
        saddle_width = .40 + .55*smooth(350,650,y) - .36*smooth(702,875,y)
        spine = (1-smooth(saddle_width*.22,saddle_width,np.pi-angle))
        spine *= smooth(343,470,y)*(1-smooth(770,899,y))
        back = mix(dark,np.array([32,26,29]),spine*.55)
        col = mix(mix(back, OUTLINE, ink_edge),cream,bib)
        use = (1-smooth(.91,1.10,angle))*(1-smooth(664,720,y))*smooth(386,405,y)
        col = mix(col,src[:,:,:3],use)
        # The dark shoulder marking stops precisely at the white bib.
        return mix(brush(col,SCAPULA,(34,28,31)),col,ink_edge)
    if kind.startswith('Haunch'):
        # A single curved charcoal plane separates the folded thigh from the flank.
        flank = smooth(.48,.73,np.abs(np.sin(q))) * smooth(622,752,y)
        col = dark + flank[...,None]*3
        col = brush(col, THIGH, (49,41,44))
        return brush(col, HOCK, (29,23,27))
    fore = kind.startswith('Foreleg')
    # Paint each white sock around its own foot. Sampling the overlapped soles
    # from the portrait would engrave the other foot's edge into the instep.
    if fore:
        # The rear border of the white stocking belongs on the shoulder
        # patch. Wrapping the black saddle onto the underside of the
        # foreleg would carry it across the bib when the elbow flexes.
        col = cream.copy()
    else:
        col = mix(dark,cream,np.maximum(1-smooth(1.91,1.96,np.abs(q)),smooth(875,913,y)))
    lateral = q if kind.endswith('R') else -q
    if not fore:
        t = np.clip((y-906)/59,0,1)
        for offset in (-.63,-.08):
            center = offset-.22*np.sin(t*np.pi*.8)
            width = .048*np.sin(t*np.pi)**.55
            stroke = (1-smooth(width*.45,width+.009,np.abs(lateral-center)))*smooth(0,.15,t)*(1-smooth(.9,1,t))
            col = mix(col, OUTLINE, stroke)
    else:
        col = mix(col, OUTLINE, COAT['toe_ink'](u, v, kind[-1], master=True))
        # A cool reflected plane wraps the rear of the white forearm. It
        # tapers above the paw, keeping the carpus readable against the bib.
        behind = smooth(1.04,2.20,np.abs(q))
        shade = behind*smooth(644,740,y)*(1-smooth(886,935,y))
        col = mix(col,np.array([225,222,244]),shade*.17)
        # The turn from humerus to forearm catches a short, soft shadow
        # on the inner elbow. Taper both ends before the frontal plane.
        hollow = np.exp(-((lateral-.83)/.55)**2)
        hollow *= np.exp(-((y-709-15*np.cos(lateral*2))/14)**2)
        col = mix(col,np.array([210,199,224]),.21*hollow)
        col = mix(col,OUTLINE,COAT['wrist_ink'](u,v,kind[-1]))
    return col


def blend_weights(y, first, second, edge, width):
    a = float(smooth(edge-width,edge+width, y))
    return {first:1-a,second:a}


def weights(kind, y, angle):
    s=kind[-1]
    if kind=='Head': return {'Head':1}
    if kind.startswith('Ear'): return {kind:1}
    if kind=='Torso':
        core = (blend_weights(y,'Chest','Spine',475,53) if y<522 else
                blend_weights(y,'Spine','Pelvis',690,110))
        # Move just the shoulder cap with its scapula. The sternum and
        # spinal midline stay on the axial skeleton during one-paw support.
        cap = .42 * math.exp(-((y-472)/77)**2 - ((abs(angle)-1.73)/.49)**2)
        # Feather the edge onto the ribs. Small residual blade weights
        # at the breast would pull it sideways on a long mouse reach.
        cap *= float(smooth(.001,.022,cap))
        side = 'L' if angle>0 else 'R'
        return {**{bone:w*(1-cap) for bone,w in core.items()}, 'Scapula.'+side:cap}
    if kind.startswith('Foreleg'):
        # The shoulder cap travels with the scapula. Spread the bend through
        # the elbow and carpus so their outer contours turn over several rings.
        if y<620:return blend_weights(y,'Scapula.'+s,'ForeUpper.'+s,580,60)
        # The outside of the elbow rolls around the olecranon while the
        # shorter inside crease follows the flexing forearm a little earlier.
        fold = 714 - 6*math.cos(angle)
        if y < fold:
            return blend_weights(y,'ForeUpper.'+s,'ElbowFold.'+s,fold-27,27)
        if y < 820:
            return blend_weights(y,'ElbowFold.'+s,'ForeLower.'+s,fold+31,31)
        # Share the carpal turn across the last two forearm rings and the
        # base of the paw. A short blend folds the 869 ring into the toes
        # when the palm rests flat while the elbow is down beside the ribs.
        edge = 871 - 6*math.cos(angle)
        return blend_weights(y,'ForeLower.'+s,'ForePaw.'+s,edge,99)
    if kind.startswith('Haunch'):
        # The patella follows the thigh. The back of the thigh belongs to
        # the pelvis much longer, rather than folding the whole rump at once.
        front=(1+math.cos(angle))*.5
        # The back bank follows the pelvis into a long reach. Bring in
        # the shin nearer the hock so it cannot pull out a point above
        # the flexed knee when the planted foot trails behind the hips.
        rear=(1-front)**3
        hip=1-float(smooth(615+134*rear,890+67*rear,y+128*front))
        shank=float(smooth(770+59*rear,962,y-18*front))
        sock=float(smooth(848,958,y))*(.76+.22*front)
        # Share the loin's spine falloff where the upper thigh enters the
        # torso, so the cap stays under the coat when a hind foot lifts.
        spine = hip*(1-float(smooth(580,742,y)))
        return {'Spine':spine,'Pelvis':hip-spine,'HindUpper.'+s:(1-hip)*(1-shank),
                'HindLower.'+s:(1-hip)*shank*(1-sock),'HindPaw.'+s:(1-hip)*shank*sock}
    return {'HindPaw.'+s:1}


def mesh_object(name, verts, faces, uvs, vertex_weights):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    ob = bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(ob)
    data.materials.append(MATERIAL)
    layer=data.uv_layers.new(name="Paint")
    for polygon, coords in zip(data.polygons,uvs):
        polygon.use_smooth=True
        for loop_id,coord in zip(polygon.loop_indices,coords):
            layer.data[loop_id].uv=coord
    groups={}
    for i,entry in enumerate(vertex_weights):
        for key,value in entry.items():
            if value<.00001:continue
            if key not in groups:groups[key]=ob.vertex_groups.new(name=key)
            groups[key].add([i],float(value),'REPLACE')
    OBJECTS.append(ob)
    return ob


def paw_print(u, v, side):
    """Three toe pads and one lobed metacarpal pad on the hidden sole."""
    x, z = (u-.5)*2, (v-.5)*2
    fur = np.broadcast_to(CREAM, (*u.shape,3)) - np.array([7,6,5])
    center = np.minimum(np.hypot(x/.32,(z+.18)/.25),
                        np.hypot((np.abs(x)-.19)/.17,(z+.30)/.175))
    toes = np.minimum(np.hypot(x/.16,(z-.452)/.181),
                      np.hypot((np.abs(x)-.43)/.16,(z-.282)/.176))
    d = np.minimum(center,toes)
    pink = mix(np.array([237,164,153]),np.array([192,116,115]),smooth(.26,1,d))
    paw = mix(fur,pink,1-smooth(.92,1.06,d))
    return mix(paw, OUTLINE, COAT['toe_ink'](u, v, side, sole=True, master=True))


def tube(name, bands, sides, pos, weight, width, height, color, reverse_winding=False):
    verts,faces,coords,vweights=[],[],[],[]
    for s in bands:
        for k in range(sides):
            angle = (k/sides-.5)*TAU
            verts.append(point(*pos(s,angle)))
            vweights.append(weight(s,angle))
    # Bake broad light and shade into the illustration using the actual curved
    # surface. The desktop samples its existing atlas, including while asleep.
    rings = np.asarray(verts).reshape(len(bands), sides, 3)
    around = np.roll(rings,-1,axis=1)-np.roll(rings,1,axis=1)
    normals = np.cross(np.gradient(rings,bands,axis=0),around)
    normals /= np.maximum(np.linalg.norm(normals,axis=2,keepdims=True),1e-9)
    # Short cheek tufts interrupt the outline but should not cast a stripe
    # across the head. Filter in UV distance, independent of ring density.
    weights = np.exp(-.5*((np.subtract.outer(bands,bands))/.045)**2)
    weights *= np.gradient(bands)[None,:]
    light = (weights @ (normals @ np.array([-.55,-.41,.73]))) / weights.sum(axis=1)[:,None]
    if reverse_winding:
        light = -light

    def paint_volume(u,v):
        # Interpolate periodically across the atlas seam and along nonuniform rings.
        rows = np.stack([np.interp(v[:,0],bands,column) for column in light.T],axis=1)
        phase = u[0]*sides
        index = phase.astype(int)
        diffuse = rows[:,index]*(1-phase%1) + rows[:,(index+1)%sides]*(phase%1)
        plane = .55*smooth(-.30,.30,diffuse)+.45*smooth(.35,.80,diffuse)
        pigment = color(u,v)
        dark = 1-smooth(52,167,np.mean(pigment,axis=2))
        strength = smooth(.54,1.35,np.abs(u-.5)*TAU) if name=='Head' else 1
        if name=='Head':
            strength *= 1-.58*smooth(.87,.98,v)
        # Across the frontal bib and shoulder cap retain the pale fur that
        # joins these volumes. The deeper three-quarter planes carry the shade.
        if name == 'Torso' or name.startswith('Foreleg'):
            strength = .28 + .72*smooth(.48,1.65,np.abs(u-.5)*TAU)
        if name.startswith('Foreleg'):
            # Turned wrists show the rear of the sock. Feather its ambient
            # tone into the pale underside without a ring at the pad seam.
            strength *= 1-.76*smooth(.59,.94,v)
        if name.startswith('Haunch'):
            # Shade the crest gradually as the thigh rounds away from the loin.
            strength = .14 + .86*smooth(.16,.46,v)
        # Keep only a trace of ambient colour in the atlas. The moving
        # two-tone light in the player supplies the actual shadow.
        shade = (plane*dark*5 - (1-plane)*(1-dark)*4)*strength
        painted = pigment + shade[...,None]*np.array([1,.93,.97])
        # Carry one charcoal tone across the flank seam. Fade back to the
        # painted muscle planes away from the crest and the two banks.
        if name == 'Torso':
            y = 303+596*v
            rear = np.minimum(u,1-u)*16
            flank = smooth(430,522,y)*(1-smooth(849,897,y))
            blend = flank*smooth(.06,.97,rear)*(1-smooth(3.08,4.10,rear))
            painted = mix(painted,FLANK_INK,blend)
        elif name.startswith('Haunch'):
            phase = (u*12*(1 if name.endswith('R') else -1)+1)%12
            crest = smooth(.18,.43,v)
            bank = smooth(.05,2.8,phase)*(1-smooth(6.96,7.95,phase))
            blend = (1-crest*bank)*(1-smooth(.755,.91,v))
            painted = mix(painted,FLANK_INK,blend)
        return painted

    tile(name,width,height,paint_volume)
    for j,(a,b) in enumerate(zip(bands[:-1],bands[1:])):
        for k in range(sides):
            nxt=(k+1)%sides
            faces.append((j*sides+k,(j+1)*sides+k,(j+1)*sides+nxt,j*sides+nxt))
            coords.append([uv(name,ku,sv) for ku,sv in (
                (k/sides,a),(k/sides,b),((k+1)/sides,b),((k+1)/sides,a))])
    for j,rev in [(0,False),(len(bands)-1,True)]:
        loop=list(range(sides))
        if rev:loop.reverse()
        faces.append(tuple(j*sides+k for k in loop))
        if name=='Head' and rev:
            coords.append(None)  # included in the chin disk below
            continue
        # Give the closed end its own disk. Copy the adjacent coat colour
        # around the rim without painting over the longitudinal unwrap.
        cap = name + ('.end' if rev else '.start')
        def paint_cap(u,v):
            x,y,w,h = TILES[name]
            strip = np.asarray(ATLAS)[y+(h-1 if rev else 0),x:x+w]
            sector = np.arctan2(v-.5,u-.5)/TAU % 1
            return strip[(sector*w).astype(int) % w]
        tile(cap,20,20,paint_cap,detail=True)
        coords.append([uv(cap,.5+.48*math.cos(TAU*k/sides),
                          .5+.48*math.sin(TAU*k/sides)) for k in loop])
    if name=='Head':
        # A lifted head exposes the entire underside. Lay the last rings
        # and cap out as one continuous disk. Cylindrical filtering at the
        # pole would pull a spoke of black fur into every white triangle.
        chin = 'Chin'
        first = len(bands)-4
        radii = [.46,.334,.19,.106]  # 363, 374, 380 and the end cap
        def under_chin(u,v):
            radius = np.hypot(u-.5,v-.5)
            sector = np.arctan2(u-.5,v-.5)/TAU+.5
            band = np.interp(radius,radii[::-1],bands[first:][::-1])
            # Match the rim to the painted cheek. Ease out angle-dependent
            # shadows as all meridians converge under the muzzle.
            x,y,w,h = TILES[name]
            patch = np.asarray(ATLAS)[y:y+h,x:x+w]
            px,py = sector*(w-1.125),band*(h-1.125)
            i,j = px.astype(int),py.astype(int)
            a = mix(patch[j,i],patch[j,i+1],px-i)
            b = mix(patch[j+1,i],patch[j+1,i+1],px-i)
            return mix(np.array([246,241,245]),mix(a,b,py-j),smooth(.08,.32,radius))
        tile(chin,160,160,under_chin)
        def chin_uv(vertex):
            ring, sector = divmod(vertex,sides)
            angle = (sector/sides-.5)*TAU
            r = radii[ring-first]
            return uv(chin,.5+r*math.sin(angle),.5+r*math.cos(angle))
        for i,face in enumerate(faces):
            if min(face)>=first*sides:
                coords[i]=[chin_uv(vertex) for vertex in face]
    if name.startswith('Foreleg'):
        # Unwrap the plantar rings onto a disk. The cylindrical coat UVs
        # compress the sole to one texel and split it at the back seam.
        sole = 'Paw pads.' + name[-1]
        tile(sole,72,72,lambda u,v: paw_print(u,v,name[-1]))
        radii = (.49,.433,.311,.171)  # 941, 961, 973 and the 975 end cap
        first = len(bands)-len(radii)
        def pad_uv(vertex):
            ring, sector = divmod(vertex,sides)
            angle = (sector/sides-.5)*TAU
            r = radii[ring-first]
            return uv(sole,.5+r*math.sin(angle),.5+r*math.cos(angle))
        for i,face in enumerate(faces):
            if min(face)>=first*sides:
                coords[i]=[pad_uv(vertex) for vertex in face]
    if reverse_winding:
        faces = [face[::-1] for face in faces]
        coords = [face[::-1] for face in coords]
    return mesh_object(name,verts,faces,coords,vweights)


# Orthographic side contours in the same portrait units as HEAD and CHEST.
# Only depth changes. Facial markings and the traced frontal widths stay registered.
# Side view of assets/pose-sources/inkpaw-turnaround.png, registered at the
# crown, eyes, chin and soles. Each skull slice has two depths, muzzle to nape.
SKULL = [
    (62,60,49),(67,96,12),(75,123,-24),(89,149,-53),
    (110,172,-77),(136,193,-98),(165,218,-112),(191,222,-121),
    (225,226,-128),(241,232,-130),(255,249,-128),(274,281,-123),
    (286,283,-117),(305,276,-108),(328,258,-98),(348,231,-92),
    (363,215,-81),(374,171,-53),(380,129,22),(383.5,115,113)]
WITHERS = [(303,-70),(323,-85),(347,-90),(370,-98),(399,-116),
           (431,-149),(470,-195),(515,-230),(572,-253),(635,-282),
           (695,-299),(757,-300),(803,-281),(849,-245),(884,-190),(899,-148)]
BIB = [(303,82),(325,100),(348,115),(370,125),(405,146),
       (445,165),(481,185),(505,189),(544,177),(568,160),
       (593,145),(642,110),(701,73),(757,35),(812,18),(863,-44),(899,-137)]
# On a lifted leg the radius tapers below the elbow and opens back into
# the pad. Preserve the socket center, toe width and ground contact.
for side, rows in FORE.items():
    tapered = []
    for y, left, right, depth, radius in rows:
        factor = np.interp(y,[552,624,682,747,852,893,926,976],
                            [1,1,.97,.88,.80,.80,1,1])
        inset = .5*(right-left)*(1-factor)
        # The elbow is caudal to the shoulder and wrist in a planted limb.
        elbow_setback = np.interp(y,[552,624,714,777,852,895],[0,12,34,23,7,0])
        tapered.append((y,left+inset,right-inset,depth-elbow_setback,radius*factor))
    FORE[side] = tapered

# The side drawing places the grounded hind toes just behind the forepaws.
# Move the hock and the sock together to keep their articulation centered.
for side in FEET:
    FEET[side] = [(y,l,r,d+91,rad*1.08) for y,l,r,d,rad in FEET[side]]
for side in EARS:
    EARS[side] = [(y,l,r,d-57+HEAD_CARRY,rad*1.42) for y,l,r,d,rad in EARS[side]]



def loft(name,rows,width,height,sides):
    low,high=rows[0][0],rows[-1][0]
    def row(s):return low+s*(high-low)
    def at(s,q):
        l,r,d,rad=profile(rows,row(s))
        y = row(s)
        # Concentrate the existing radial edges across the three toe lobes
        # only at the pad. The ankle above keeps the original round section.
        if name.startswith('HindPaw'):
            # Ten arcs on the back foot. Give the outer toe a softer
            # turn into the hock without pinching the front toe grooves.
            toe_q = np.interp(abs(q)*5/math.pi, [0, 1, 2, 3, 4, 5],
                              [0, .429, 1.136, 1.75, 2.39, math.pi])
            q += float(smooth(873, 932, y))*(math.copysign(toe_q, q)-q)
        if name.startswith('Foreleg'):
            toe_q = np.interp(abs(q),[0,math.pi/6,math.pi/3,math.pi/2,math.pi],
                               [0,.36,.73,math.pi/2,math.pi])
            q += float(smooth(903,938,y))*(math.copysign(toe_q,q)-q)
        x=(l+r)/2+(r-l)/2*math.sin(q)
        depth=d+rad*math.cos(q)
        if name=='Head':
            y=row(s)
            heights,fore,aft=zip(*SKULL)
            fore=np.interp(y,heights,fore)
            aft=np.interp(y,heights,aft)
            # Keep the cheek and temple on one curved surface. The nasal
            # bridge projects only near the midline, not across the temple.
            meridian=(fore+aft)*.5
            meridian-=30*math.exp(-((y-288)/49)**2)
            cosine=math.cos(q)
            if cosine>=0:
                # Turn the eye sockets and whisker pads around the cranium.
                relief=muzzle_depth(x,y)-muzzle_depth((l+r)/2,y)
                orbital_plane=math.exp(-((y-222)/53)**2-((abs(x-355)-77)/54)**2)
                depth=meridian+(fore-meridian)*cosine**1.56+relief*cosine**2-7*orbital_plane
                # The nose sits on a narrow bridge, with the whisker pads
                # diverging on either side; a broad circular slice here
                # gives an otherwise accurate profile a shelf across the face.
                muzzle = math.exp(-((y-281)/33)**2)
                bridge = math.exp(-((x-355)/48)**2)
                depth -= 32*muzzle*(1-bridge)*cosine**2
                pad = math.exp(-((abs(x-354)-41)/28)**2-((y-305)/23)**2)
                depth += 13*pad*cosine
            else:
                depth=meridian+(meridian-aft)*cosine
            # Short cheek points are visible at the frontal silhouette.
            # Round their return into the nape rather than carrying every
            # notch around the entire skull as a horizontal ridge.
            envelope = np.interp(y,[62,100,145,185,226,255,286,320,353,374,383.5],
                                  [6,127,178,194,203,203,197,176,138,85,2])
            soften = .93*(1-max(0,math.cos(q))**2)
            # The last two latitudes turn under the jaw. Let the cheek
            # lock merge into a smooth ellipse here, or the tip on the
            # closing ring can cross its neighbour at full yawn.
            tuft = .90*(1-float(smooth(358,382,y)))
            preserve_outline = 1 - tuft*math.exp(-((abs(q)-math.pi/2)/.12)**2)
            x += (envelope-(r-l)/2)*math.sin(q)*soften*preserve_outline
            depth += HEAD_CARRY
        if name.startswith('Ear'):
            # A folded pinna turns forward over the ear pocket; its lower
            # rim returns into the temple instead of forming a round knob.
            fold = math.exp(-((row(s)-100)/20)**2)
            depth += 23*fold*max(0,math.cos(q)) - 6*math.exp(-((row(s)-124)/15)**2)
            # Fold over the temple, from a round padded root to a low rim.
            tip = 1-float(smooth(67,147,y))
            x += (1 if name.endswith('L') else -1)*(4-3*tip)
            y += (9+1.5*math.cos(q))*tip
        if name=='Torso':
            # Carry the neck forward over the sternum, then sweep the back
            # toward the seated pelvis. Keep the feet in their planted position.
            depth += np.interp(row(s),[303,375,445,515,635,730,899],
                               [HEAD_CARRY,42,25,6,-15,-35,-35])
            front=max(0,math.cos(q))
            back=max(0,-math.cos(q))
            depth+=(np.interp(row(s),*zip(*BIB))-(d+rad))*front**1.5
            depth+=(np.interp(row(s),*zip(*WITHERS))-(d-rad))*back**1.5
        if name == 'Head':
            # Broaden the jaw below the eyes (leaving the sockets and
            # muzzle on the painted centreline) and round it in profile.
            cheek = math.exp(-((row(s)-294)/67)**2)
            x += (10.5*cheek+10*math.exp(-((row(s)-342)/32)**2))*math.sin(q)**3
            x += 4.5*math.sin(q)**3*math.exp(-((row(s)-221)/94)**2)
            depth += 19*cheek*math.sin(q)**2 - 4*math.exp(-((row(s)-350)/24)**2)*max(0,math.cos(q))
            depth -= 6*max(0,-math.cos(q))**2*cheek
        if name == 'Torso':
            axilla = math.exp(-((row(s)-652)/85)**2 - ((abs(q)-.82)/.64)**2)
            # Clear the medial upper arm where it returns beneath the bib.
            hollow = math.exp(-((row(s)-648)/66)**2 - ((abs(q)-.53)/.53)**2)
            depth -= 43*axilla + 22*hollow
            x += 6*math.sin(q)**3*math.exp(-((row(s)-472)/86)**2)
            # Pull the belly inside the folded hind limbs. The back bank
            # remains wide enough for the tail to exit on the midline.
            sector=8-round(abs(q)*16/TAU)
            if 637<=y<=849 and 3<=sector<=6:
                crease = [(161,154),(153,102),(140,71),(117,36),(105,37),(105,50),(87,62)]
                widths,depths = zip(*crease)
                spread = np.interp(y,FLANK_ROWS[2:],widths)
                setback = np.interp(y,FLANK_ROWS[2:],depths)
                if sector==3:
                    x = 343+math.copysign(spread,q)
                    depth = -setback
                elif y>637:
                    x = 343+math.copysign(spread*(1-.15*(sector-3)),q)
                    depth = -setback+(sector-3)*14
            if y==849 and sector in (1,2):
                x = 343+math.copysign(82 if sector==1 else 66,q)
                depth = -270 if sector==1 else -166
            if y>849:
                x = 343+(x-343)*.65

        if name.startswith('Foreleg'):
            # Pull the carpus in, then project the dorsal toes. The plantar
            # contact at the lowest row remains at the rigged key target.
            y = row(s)
            dorsal = float(np.interp(y,[552,777,852,893,907,926,941,951,961,976],
                                      [0,0,-14,-22,-6,13,20,18,9,0]))
            depth += dorsal * max(0,math.cos(q))
            depth -= 11*math.exp(-((y-709)/31)**2)*max(0,-math.cos(q))**2
            # Taper the skin on the inside of the elbow into the forearm.
            # The caudal point keeps its volume when the limb bears weight.
            medial = (1 if name.endswith('R') else -1)*math.sin(q)
            hollow = math.exp(-((y-720)/44)**2)
            x -= 8*hollow*max(0,medial)*math.sin(q)
            depth -= 6*hollow*max(0,math.cos(q))**2
        if name.startswith('Haunch'):
            # Sculpt the visible arc directly, before baking the atlas.
            # The concealed side of the loop is trimmed at the flank.
            outer = 1 if name.endswith('L') else -1
            k = (1-outer*round((q/TAU+.5)*12))%12
            if round(y) in FLANK_ROWS[1:] and 1<=k<=7:
                lateral,posterior = THIGH_ARCS[FLANK_ROWS.index(round(y))-1][k-1]
                x = (336 if outer>0 else 350)+outer*lateral
                depth = -posterior
            else:
                # Turn in below the stifle, then narrow into the white sock.
                back = max(0,-math.cos(q))
                hock = float(smooth(778,949,y))
                depth += np.interp(y,[843,910,962],[20,67,91])
                depth -= np.interp(y,[843,910,962],[68,61,0])*back
                depth -= 30*hock*max(0,math.cos(q))
                lateral = max(0,outer*math.sin(q))
                x -= outer*6*hock*lateral
                if y==849 and k in (9,10,11):
                    x += outer*27
        if name.startswith('HindPaw'):
            depth += 9*float(smooth(884,938,y))*max(0,math.cos(q))
        if name.startswith(('Foreleg','HindPaw')):
            # Two shallow interdigital valleys divide the dorsal end of the
            # paw. Keep the plantar pad solid and the contact point in place.
            foot = math.exp(-((row(s)-949)/16)**2)*max(0,math.cos(q))**2
            cleft = math.exp(-((abs(math.sin(q))-.40)/.16)**2)
            # Keep the toe tips softly scalloped from underneath as well.
            depth += ((8-12*cleft) if name.startswith('Foreleg') else (16-33*cleft))*foot
            if name.startswith('Foreleg'):
                # The middle toe leads slightly. A long pointed wedge here
                # shows up in profile and on the pad during a face wash.
                arch=math.exp(-((row(s)-944)/19)**2)*max(0,math.cos(q))**2
                depth+=arch*(6-11*math.exp(-(q/.24)**2))
            y += 9*cleft*foot
            # The skin above the toe valleys lifts slightly towards the wrist.
            y -= 16*cleft*math.exp(-((row(s)-935)/13)**2)*max(0,math.cos(q))**2
        return x,y,depth
    # Keep contour inflections and camera-facing depth landmarks. Linear spans
    # need fewer rings than curved parts of a paw, cheek or shoulder.
    heights = sorted({r[0] for r in rows} | (
        {r[0] for r in SKULL} if name == 'Head' else
        {r[0] for r in WITHERS+BIB} if name == 'Torso' else set()))
    samples = np.asarray([[*at((y-low)/(high-low),q)] for y in heights
                          for q in (0, math.pi/2, math.pi, -math.pi/2)]).reshape(len(heights),-1)
    def contours(first,last):
        if last-first < 2:
            return [first,last]
        span = np.asarray(heights[first+1:last]) - heights[first]
        t = (span/(heights[last]-heights[first]))[:,None]
        err = np.max(abs(samples[first+1:last] - (samples[first]*(1-t)+samples[last]*t)),axis=1)
        k = int(err.argmax())
        tolerance = {'Head': 3.8, 'Torso': 3.8}.get(name, 5.0)
        if err[k] < tolerance:
            return [first,last]
        mid = first+1+k
        return contours(first,mid)[:-1] + contours(mid,last)
    selected = {heights[i] for i in contours(0,len(heights)-1)}
    if name == 'Head':
        # Close the jaw on one broad ring. Two stacked, sub-pixel end rings
        # used to overlap when the lower jaw opened.
        selected = {y for y in selected if y<363} | {363,374,380,382}
    if name.startswith('HindPaw'):
        # Spend a ring on the dorsal arc rather than inside the heel.
        selected = {873, 898, 922, 942, 958, 971, 976}
    if name.startswith('Haunch'):
        selected = set(FLANK_ROWS[1:]) | {869,905,935,954,962}
    if name == 'Torso':
        # Three spans on each side of the socket provide a 12-edge perimeter.
        selected = {y for y in selected if y<481 or (y>849 and y not in (861,888))} | {481} | set(FLANK_ROWS)
    if name.startswith('Foreleg'):
        # Spend rings on both sides of the hinge. The toe valleys already
        # have rings on either side of their apex.
        selected = {y for y in selected if not 662 <= y < 893 and y not in (951,969)} | {662,687,714,735,754,801,842,869}
    bands = [(y-low)/(high-low) for y in sorted(selected)]
    return tube(name,bands,sides,at,lambda s,q:weights(name,row(s),q),width,height,
                lambda u,v:body_color(name,rows,u,v))


def trim_mesh(obj, keep):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f)], context='FACES')
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def panel_id(obj, value):
    attr = obj.data.attributes.new('coat_panel', 'INT', 'FACE')
    attr.data.foreach_set('value', np.full(len(attr.data), value, dtype=np.int32))


# The flank opens between two meridians of the ribcage. Both thighs share
# these heights with the trunk, then close into separate hocks below the seat.
FLANK_INK = np.array([28,22,25])
FLANK_ROWS = (525,581,637,675,695,738,780,812,849)


# Curves run from the sacrum around the outer leg to the stifle. The
# inner bank turns under the ribs and leaves clearance for the elbow.
# Each (lateral, posterior) pair is in portrait units.
THIGH_ARCS = [
    [(129,237),(165,222),(205,212),(236,186),(245,155),(233,124),(211,114)],
    [(140,281),(201,259),(243,218),(263,166),(251,109),(227,76),(203,98)],
    [(147,309),(220,289),(264,235),(282,165),(268,78),(221,29),(183,54)],
    [(151,323),(231,304),(272,244),(292,164),(276,70),(229,6),(180,24)],
    [(155,343),(244,321),(289,255),(308,161),(292,61),(240,-15),(176,-30)],
    [(156,351),(251,326),(296,255),(313,157),(296,62),(239,-8),(174,-30)],
    [(150,351),(248,326),(290,254),(307,151),(287,73),(234,11),(173,-8)],
    [(143,338),(241,319),(275,254),(295,145),(276,79),(237,33),(182,11)],
]


def skin_flank(torso, rows, holes, side, panel):
    thigh = bpy.data.objects['Haunch.'+side]
    handed = 1 if side=='R' else -1
    start = min(range(len(rows)),key=lambda j:abs(rows[j]-FLANK_ROWS[0]))
    end = start+len(FLANK_ROWS)-1
    rib = torso.data.vertices
    leg = thigh.data.vertices

    def trunk(j,k):
        return rib[16*j+(handed*k)%16]

    def arc(j,k):
        # Traverse the visible part of the haunch from the back to the knee.
        return leg[12*(j-start-1)+(handed*(k-1))%12]

    def skin(obj,v):
        return {obj.vertex_groups[g.group].name:g.weight for g in v.groups}

    # Open the inner thigh above the hock. Replace both banks of this cut
    # with the flank edges, including their weights, before welding them.
    column = 1 if side=='R' else 13
    holes.update(16*j+k for j in range(start,end) for k in (column,column+1))
    for j in range(start+1,end+1):
        for k,meridian in ((0,1),(8,3)):
            dest,src = arc(j,k),trunk(j,meridian)
            dest.co = src.co
            for group in thigh.vertex_groups:
                group.remove([dest.index])
            for name,w in skin(torso,src).items():
                group = thigh.vertex_groups.get(name) or thigh.vertex_groups.new(name=name)
                group.add([dest.index],w,'REPLACE')

    # Close the crest and underside with two disjoint fans.
    crest = [trunk(start,k) for k in (1,2,3)] + [trunk(end,2)]
    edge = [arc(start+1,k) for k in range(9)] + [arc(end,k) for k in (8,9,10,11,0)]
    faces = [(0,4,5),(0,5,6),(0,6,1),(1,6,7),(1,7,8),(1,8,9),
             (1,9,10),(1,10,2),(2,10,11),(2,11,12)]
    faces += [(3,i,i+1) for i in range(13,17)]
    atlas = [(0,.02),(.5,.02),(1,.02),(.5,.12)]
    atlas += [(k/8,.10) for k in range(9)] + [(k/4,.16) for k in range(5)]
    panel_uv = 'Flank.' + side
    tile(panel_uv,44,24,lambda u,v:np.broadcast_to(FLANK_INK,(*u.shape,3)),detail=True)
    uv_faces = [[uv(panel_uv,atlas[k][0],atlas[k][1]*6) for k in face] for face in faces]
    bridge = mesh_object('Flank.'+side,[v.co[:] for v in crest+edge],faces,uv_faces,
                         [skin(torso,v) for v in crest]+[skin(thigh,v) for v in edge])
    inside = range(7,11) if side=='R' else range(1,5)
    cut = {12*j+k for j in range(end-start-1) for k in inside}
    cut.add(len(leg)-12)  # discard the upper end disk
    trim_mesh(thigh,lambda f:f.index not in cut)
    panel_id(thigh,panel)
    panel_id(bridge,panel)


def sew_limbs():
    torso = bpy.data.objects['Torso']
    torso_mesh = torso.data
    sides = 16
    rows = [976-400*v.co.z for v in list(torso_mesh.vertices)[::sides]]
    start = min(range(len(rows)), key=lambda i: abs(rows[i]-481))
    sockets = [(4, 'R'), (9, 'L')]
    holes = set()

    def weights_at(obj, vertex):
        return {obj.vertex_groups[g.group].name:g.weight for g in vertex.groups}

    for index, (column, side) in enumerate(sockets, 1):
        leg = bpy.data.objects['Foreleg.'+side]
        # Follow the perimeter of the missing ribcage quads. Order is the
        # same as the boundary of the removed faces (outward winding).
        rim = [(start+j,column) for j in range(3)]
        rim += [(start+3,column+k) for k in range(3)]
        rim += [(start+3-j,column+3) for j in range(3)]
        rim += [(start,column+3-k) for k in range(3)]
        holes.update(j*sides+k for j in range(start,start+3) for k in range(column,column+3))
        rib = [torso_mesh.vertices[j*sides+k] for j,k in rim]
        rib_xyz = np.array([v.co[:] for v in rib])
        leg_start = min(range(len(leg.data.vertices)//12),
                        key=lambda i: abs(976-400*leg.data.vertices[i*12].co.z-662))
        ring = list(leg.data.vertices)[12*leg_start:12*(leg_start+1)]
        # Match the two rings cyclically. The first limb row sees the
        # shoulder from below and hence meets the opposite edge winding.
        rotations = [(i-np.arange(12))%12 for i in range(12)]
        ring_xyz = np.array([v.co[:] for v in ring])
        order = min(rotations, key=lambda ids: np.linalg.norm(rib_xyz-ring_xyz[ids],axis=1).sum())
        # Move one sector caudally on each side. Shortest-distance
        # pairing alone folds the inside edge through the ribcage.
        order = (order + (1 if side=='R' else -1)) % 12
        lower = ring_xyz[order]
        inherits = [weights_at(torso,v) for v in rib]
        distal = [weights_at(leg,ring[k]) for k in order]
        # Two curved sections from the mobile blade to the upper arm. Bias
        # the inner fold towards the ribs, and the outer cap towards the arm.
        sections=[rib_xyz]
        skin=list(inherits)
        for t in (1/3,2/3):
            section=(1-t)*rib_xyz+t*lower
            for i,(j,k) in enumerate(rim):
                under=(j-start)/3
                arc=4*t*(1-t)
                outside=(7-k)/3 if side=='R' else (k-9)/3
                # Roll the pectoral edge outward, keeping the moving sleeve
                # clear of the sternum on the upstroke of a paw lift.
                cap = .040*outside*(1-under)
                pectoral = .0675*(1-outside)**2*(1-.75*under**2)
                section[i,0] += (1 if side=='L' else -1)*(cap+pectoral)*arc
                section[i,1] -= .029*(1-under)*arc
                section[i,2] += .004*arc*under
                a,c=inherits[i],distal[i]
                follow=t+.12*(outside-under)*arc
                entry={b:(1-follow)*a.get(b,0)+follow*c.get(b,0) for b in sorted(a.keys()|c.keys())}
                strongest=sorted(entry.items(),key=lambda item:-item[1])[:4]
                total=sum(w for _,w in strongest)
                skin.append({bone:w/total for bone,w in strongest})
            sections.append(section)
        coords=np.vstack([*sections,lower])
        faces, uvs = [], []
        # Sample the matching rib and sleeve colours at their own UVs.
        # Build a cyclic strip with bleed so the axilla can open on reach.
        rib_uv = [uv('Torso',k/sides,(rows[j]-303)/(899-303)) for j,k in rim]
        leg_uv = [uv(leg.name,k/12,(662-552)/(975-552)) for k in order]
        rgb = np.asarray(ATLAS, dtype=float)
        def rim_color(loop, phase):
            a = np.floor(phase).astype(int)%12
            coords = mix(np.asarray(loop)[a], np.asarray(loop)[(a+1)%12], phase%1)
            x = coords[...,0]*1024-.5
            y = (1-coords[...,1])*1024-.5
            ix,iy = x.astype(int),y.astype(int)
            return mix(mix(rgb[iy,ix],rgb[iy,ix+1],x-ix),
                       mix(rgb[iy+1,ix],rgb[iy+1,ix+1],x-ix),y-iy)

        # Continue the sharp tuxedo marking across the shoulder. Distance
        # along the circumference lets the black coat taper to a point
        # without smearing grey across the white sleeve as the paw lifts.
        phases = np.arange(512)*12/512
        top = rim_color(rib_uv,phases)
        black = top.mean(axis=1)<125
        edges = phases[black != np.roll(black,1)]
        dist = np.min(abs((phases[:,None]-edges+6)%12-6),axis=1)
        dist = np.where(black,dist,-dist)
        dark = np.median(top[black],axis=0)
        def paint(u,v):
            phase = u*12
            border = np.interp(phase,phases,dist,period=12)
            # A rounded end to the saddle clears the turning elbow.
            # The edge is one arc from the outer arm to the lateral bib.
            turn = np.clip(1-border/dist.max(),0.,1.)
            edge = .647*np.sqrt(1-turn*turn)
            mask = (1-smooth(edge-.016,edge+.016,v))*smooth(-.05,.05,border)
            bottom = rim_color(leg_uv,phase)
            pigment = mix(bottom,dark,mask)
            crease = COAT['shoulder_ink'](u,v,side)
            pigment = mix(pigment, np.array([116,92,123]), .52*crease)
            return mix(rim_color(rib_uv,phase),pigment,smooth(0,.17,v))
        key = 'Axilla.'+side
        tile(key,150,36,paint)
        spans=len(sections)
        for j in range(spans):
            for k in range(12):
                n=(k+1)%12
                faces.append((j*12+k,j*12+n,(j+1)*12+n,(j+1)*12+k))
                uvs.append([uv(key,u,v) for u,v in ((k/12,j/spans),((k+1)/12,j/spans),
                                                      ((k+1)/12,(j+1)/spans),(k/12,(j+1)/spans))])
        patch = mesh_object(key, coords, faces, uvs, skin+distal)
        trim_mesh(leg, lambda f: min(v.index for v in f.verts)>=leg_start*12)
        panel_id(leg,index)
        panel_id(patch,index)

    for index,side in enumerate(('R','L'),3):
        skin_flank(torso,rows,holes,side,index)
    trim_mesh(torso,lambda f:f.index not in holes)
    panel_id(torso,0)
    parts = [obj for obj in OBJECTS if obj==torso or obj.name.startswith(('Axilla.','Foreleg.','Haunch.','Flank.'))]
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
        if obj!=torso: OBJECTS.remove(obj)
    bpy.context.view_layer.objects.active=torso
    bpy.ops.object.join()
    bm=bmesh.new()
    bm.from_mesh(torso.data)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000001)
    assert all(e.is_manifold for e in bm.edges), "Open limb seam"
    # Relax only the welded loin and upper thigh. Keep the dorsal line,
    # stifles and front of the chest fixed, including the axilla sockets.
    panels = bm.faces.layers.int['coat_panel']
    # Preserve the one-ring of the arm sockets so their exported custom
    # normals still match the sleeve across the split.
    fixed = {v for f in bm.faces if f[panels] in (1,2) for v in f.verts}
    fixed |= {v for f in bm.faces if fixed.intersection(f.verts) for v in f.verts}
    for _ in range(2):
        changes = []
        for v in bm.verts:
            x,back,z = v.co
            row = 976-SCALE*z
            if not (492 < row < 713 and back > .12 and abs(x) > .13):
                continue
            ids = {face[panels] for face in v.link_faces}
            if v in fixed or (not ids.intersection((3,4)) and back < .40):
                continue
            near = [e.other_vert(v).co for e in v.link_edges]
            mean = sum(near[1:],near[0].copy())/len(near)
            blend = (.38 if len(ids)>1 else .21)*math.exp(-((row-578)/106)**2)
            mean.z = z
            changes.append((v,v.co.lerp(mean,blend)))
        for v,position in changes:
            v.co = position
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(torso.data)
    bm.free()
    torso.data.update()
    return torso


def split_runtime_panels(body):
    # The editable skin is continuous. Runtime clothing, hit tests and pad
    # contact use named limb panels; preserve identical rim weights and normals.
    normals = {v.co[:]:v.normal[:] for v in body.data.vertices}
    parts = [body]
    for name in ('Foreleg.R','Foreleg.L','Haunch.R','Haunch.L'):
        leg = body.copy()
        leg.data = body.data.copy()
        leg.name = name
        bpy.context.collection.objects.link(leg)
        parts.append(leg)
    for index,part in enumerate(parts):
        bm=bmesh.new()
        bm.from_mesh(part.data)
        layer=bm.faces.layers.int['coat_panel']
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[layer] != index], context='FACES')
        bm.to_mesh(part.data)
        bm.free()
        part.data.update()
        if not part.name.startswith('Foreleg.'):
            for name in ('Splay','ToeCurl'):
                part.shape_key_remove(part.data.shape_keys.key_blocks[name])
        part.data.normals_split_custom_set_from_vertices([normals[v.co[:]] for v in part.data.vertices])
        part.select_set(True)


def profile_keys(body, tail):
    """Shape portable profiles on the welded mesh before panel splitting."""
    key=body.shape_key_add(name='Girth',from_mix=False)
    key.slider_min=-1
    key.value=0
    # Match at both banks of each socket and ease out through the wrists,
    # hocks and neck. The pads and their contact markers stay in place.
    for v in key.data:
        x,d,h=v.co
        weight=smooth(.17,.69,h)*(1-smooth(1.14,1.67,h))
        hip=smooth(.02,.46,d)*(1-smooth(1.14,1.67,h))
        v.co.x+=x*.18*max(weight,.78*hip*smooth(.06,.29,h))
    key=tail.shape_key_add(name='Plume',from_mix=False)
    key.slider_min=-1
    key.value=0
    # Scale cross sections around the actual curved path. Both the first
    # ring inside the pelvis and the tapping end of the tail remain fixed.
    rings=np.array([v.co[:] for v in tail.data.vertices]).reshape(len(TAIL),-1,3)
    s=np.linspace(0,1,len(TAIL))
    weight=.5*smooth(0,.18,s)*(1-smooth(.78,1,s))
    rings+=weight[:,None,None]*(rings-rings.mean(axis=1,keepdims=True))
    key.data.foreach_set('co',rings.astype('f').ravel())


def make_tail():
    # A continuous centreline turns down from the sacrum before curling around
    # the hip. Construct each ring across the 3D tangent, even at the root.
    # Trace the curled tail against the frontal illustration. Keep the existing
    # tail joint and contact coordinates for animation and input.
    surface_path = TAIL.copy()
    surface_path[:,:2] += np.array([
        (0,0),(0,-8),(-6,-21),(-19,-34),(-20,-40),
        (-22,-47),(-17,-55),(-10,-59),(-2,-61),(2,-60),
        (7,-50),(9,-40),(11,-31),(11,-21),(8,-14),
        (5,-10),(2,-8),(0,-6),(0,-3),(0,0)])
    # Broader at the sacrum, taper quickly through the turn around the hip.
    surface_path[:6,3] += [12,10,7,4,2,0]
    # Exit the sacrum behind the haunch instead of cutting across it.
    surface_path[:10,2] -= [6,72,105,126,131,119,95,67,40,16]
    surface_path[:6,1] += [-39,-30,-20,-9,0,2]
    surface_path[10:17,0] -= [1,2,4,5,5,4,2]
    tangents = np.gradient(surface_path, axis=0)
    end = len(TAIL)-1
    def at(s,q):
        i = min(int(s*end), end-1)
        t = s*end-i
        a,b = surface_path[i:i+2]
        da,db = tangents[i:i+2]
        c = 3*(b-a)-2*da-db
        d = 2*(a-b)+da+db
        center = a+t*(da+t*(c+t*d))
        direction = (da+t*(2*c+3*t*d))[:3]
        direction /= np.linalg.norm(direction)
        normal = np.array([-direction[1],direction[0],0.0])
        normal /= np.linalg.norm(normal)
        up = np.cross(direction,normal)
        return center[:3]+center[3]*(normal*math.sin(q)+.88*up*math.cos(q))
    def weight(s,angle):
        f=np.interp(s*end,[1,6,9,12,16],[0,1,2,3,4]);a=int(f);b=min(4,a+1)
        if s*end<3:
            carry = float(smooth(0,2.25,s*end))
            return {'Pelvis':1-carry,'Tail.01':carry*(1-f),'Tail.02':carry*f}
        if a==b:return {'Tail.05':1}
        return {f'Tail.{a+1:02d}':1-f+a,f'Tail.{b+1:02d}':f-a}
    def paint(u,v):
        q=(u-.5)*TAU
        base=base_ink(300+100*u,450*v)
        # A restrained second charcoal tone describes the upper curl on black fur.
        ridge=smooth(-.22,.62,-np.sin(q))*smooth(.015,.12,v)*(1-smooth(.32,.56,v))
        return brush(base+ridge[...,None]*6, TAIL_BASE, (40,33,36))
    return tube('Tail',np.linspace(0,1,len(TAIL)),12,at,weight,112,120,paint,reverse_winding=True)


def feature_depth(x,y):
    # Fit the face details to the exported facets. A smooth analytic socket
    # can sit behind a chord of the low-resolution head and hide the iris.
    xs,ys = np.broadcast_arrays(x,y)
    depths = []
    for px,py in zip(xs.flat,ys.flat):
        hit = HEAD_SURFACE.ray_cast(point(px,py,500), (0,1,0))[0]
        depths.append(-hit.y*SCALE if hit is not None else head_surface(px,py))
    values = np.array(depths).reshape(xs.shape)
    return values.item() if values.ndim == 0 else values


def whisker_fan(obj, side):
    """Turn a whole filament about its own follicle, preserving its length."""
    from mathutils import Matrix
    # Six triangular cross sections and a single tapered tip per strand.
    points = obj.data.vertices
    strand = 6*3+1
    if len(points) < 2*strand or len(points) % strand:
        raise ValueError(f'Unexpected whisker topology on {obj.name}')
    sign = 1 if side == 'L' else -1
    obj.shape_key_add(name='Basis')
    key = obj.shape_key_add(name='Focus', from_mix=False)
    key.value = 0.
    for start in range(0, len(points), strand):
        anchor = sum((points[j].co for j in range(start, start+3)), Vector())/3
        lift = .19-.079*start/(len(points)-strand)
        turn = Matrix.Rotation(-sign*lift, 3, 'Y') @ Matrix.Rotation(-sign*.306, 3, 'Z')
        for j in range(start+3, start+strand):
            key.data[j].co = anchor+turn@(points[j].co-anchor)
    return obj


def make_whiskers(side):
    verts, faces = [], []
    for stroke,sweep in zip(WHISKERS[side], (68,42)):
        start = len(verts)
        root_x,root_y,_ = stroke[0]
        root = feature_depth(root_x, root_y)
        for i,(x,y,radius) in enumerate(stroke):
            t = (x-root_x)/(stroke[-1][0]-root_x)
            # Spring free of the curved cheek and sweep back toward the ear.
            depth = root + 1.2 - 5.2*(1-smooth(0,.12,t)) - sweep*t*(.65+.35*t)
            radius *= 1-.35*smooth(.5,1,t)
            if radius:
                verts.extend([point(x,y-radius,depth), point(x,y+radius,depth),
                              point(x,y,depth+radius*1.5)])
            else:
                verts.append(point(x,y,depth))
            if not i:
                faces.append((start+2,start+1,start))
                continue
            ring = start+(i-1)*3
            for k in range(3):
                a,b = ring+k,ring+(k+1)%3
                faces.append((a,b,b+3,a+3) if radius else (a,b,ring+3))
        if side == 'L':
            # Mirroring reverses the winding of this strand.
            count = 1+3*(len(stroke)-1)
            faces[-count:] = [face[::-1] for face in faces[-count:]]
    strand = 'Whiskers.'+side
    tile(strand,8*len(faces),10,lambda u,v: np.broadcast_to(CREAM, (*u.shape,3)),detail=True)
    islands = [[uv(strand,(i+u)/len(faces),v) for u,v in
                ((.08,0),(.92,0),(.92,1),(.08,1))[:len(f)]] for i,f in enumerate(faces)]
    obj = mesh_object(strand, verts, faces, islands, [{'Head':1}]*len(verts))
    return whisker_fan(obj, side)


def eye_surface(x,y,box):
    # Rounded corneal cap shares its surface with the iris and eyelid keys.
    # Fade to the socket at the edge of the patch in all four directions.
    x0,y0,x1,y1=box
    u,v=(x-x0)/(x1-x0),(y-y0)/(y1-y0)
    cap=np.sin(np.pi*np.clip(u,0,1))*np.sin(np.pi*np.clip(v,0,1))
    return feature_depth(x,y)+9*cap


def eye_deform(x, y, box, kind):
    x0,y0,x1,y1=box
    px=290 if x0<300 else 425
    py=220
    cx=(x0+x1)*.5
    if kind=='Blink':
        yn=y0+.60*(y1-y0)+3*((x-cx)/((x1-x0)/2))**2+.010*(y-(y0+y1)/2)
        return x,yn
    # Skin at the painted eyelid stays fixed; pupil and catchlight move together.
    edge=np.hypot((x-cx)/43,(y-224)/31)
    move=1-smooth(.59,.99,edge)
    pupil=np.hypot((x-px)/17,(y-py)/22)
    if kind in ('Dilate','Constrict'):
        factor=.42 if kind=='Dilate' else -.34
        gain=factor*(1-smooth(1.00,1.62,pupil))*(1-smooth(.74,1.05,edge))
        return x+(x-px)*gain,y+(y-py)*gain
    dx,dy={'LookLeft':(-8,0),'LookRight':(8,0),'LookUp':(0,-6),'LookDown':(0,6)}[kind]
    return x+dx*move,y+dy*move


def socket(x, y, box, relief):
    # Work in the original pixels for gaze, dilation and UVs. Seat the
    # finished opening, including each expression, back on the new skull.
    cx = 284 if box[0] < 300 else 428
    px = cx+(x-cx)*1.056
    py = 224+(y-222)*1.099
    z = eye_surface(px,py,box)+relief
    return np.column_stack(((px-350)/SCALE,-z/SCALE,(976-py)/SCALE)).astype('f')


def eye_keys(ob, pixels, box, depth):
    ob.shape_key_add(name="Basis")
    xs,ys=np.array(pixels).T
    for kind in ('Blink','LookLeft','LookRight','LookUp','LookDown','Dilate','Constrict'):
        key=ob.shape_key_add(name=kind,from_mix=False)
        key.value=0
        x,y=eye_deform(xs,ys,box,kind)
        coords=socket(x,y,box,depth)
        key.data.foreach_set('co',coords.ravel())
    # Move the gold inlay with its socket over the same curved face.
    key=ob.shape_key_add(name='EyeSize',from_mix=False)
    key.slider_min=-1
    key.value=0
    x=xs+.3*(xs-.5*(box[0]+box[2]))
    y=ys+.3*(ys-.5*(box[1]+box[3]))
    coords=socket(x,y,box,depth)
    key.data.foreach_set('co',coords.ravel())


def iris_mesh(side,box):
    # Follow the two smooth arcs in the original gold crescent. Strips
    # across the iris keep the black pupil and the lid curved even when
    # the illustrated eye moves or dilates. Mirror around the nose.
    x0,y0,x1,y1=box
    def curve(a, b, c, d):
        t = np.linspace(0, 1, 13)[:, None]
        return (1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*d

    outer=np.vstack((curve([249,208],[246,233],[262,250],[285,250]),
                     curve([285,250],[301,250],[313,242],[319,231])[1:]))
    inner=np.vstack((curve([275,204],[267,214],[270,240],[289,240]),
                     curve([289,240],[302,240],[310,228],[306,213])[1:]))
    across=5
    pixels=[]
    faces=[]
    for j,(rim,pupil) in enumerate(zip(outer,inner)):
        for i,t in enumerate(np.linspace(0,1,across+1)):
            x,y=rim+(pupil-rim)*t
            # The outer corner nestles beneath the arched upper lid.
            bow=4*t*(1-t)
            y-=bow*(2.8*np.exp(-(j/4)**2)+1.4*np.exp(-((24-j)/3)**2))
            x+=bow*1.42*np.exp(-((24-j)/3)**2)
            k=len(pixels)
            pixels.append((x,y) if side=='R' else (711-x,y+.45))
            if j and i:
                f=(k-across-2,k-1,k,k-across-1)
                faces.append(f if side=='R' else f[::-1])
    xx,yy=np.array(pixels).T
    # Seat the top of the iris under the lid. Keep clearance across its
    # moving face and carry the same depth offsets through every eye shape.
    offset = 2.8 + 3*smooth(0,12,yy-yy.min())
    verts=socket(xx,yy,box,offset).tolist()
    patch = 'Iris.' + side
    tile(patch,32,24,lambda u,v: np.broadcast_to((222,183,65), (*u.shape,3)),detail=True)
    texcoords = [uv(patch,(x-x0)/(x1-x0),(y-y0)/(y1-y0)) for x,y in pixels]
    ob=mesh_object('Iris.'+side,verts,faces,[[texcoords[i] for i in f] for f in faces],
                   [{'Head':1}]*len(verts))
    ob.data.materials[0]=IRIS_MATERIAL
    eye_keys(ob,pixels,box,offset)


def open_jaw(position):
    # The mandible hinges under the cheek. Leave the cranium and upper lip
    # fixed; let the front of the lower jaw describe a short opening arc.
    x,y,z=position
    row=976-z*SCALE
    depth=-y*SCALE
    weight=smooth(297,327,row)*smooth(70,181,depth)
    angle=.16*weight
    hinge_y,hinge_z=-(38+HEAD_CARRY)/SCALE,(976-296)/SCALE
    dy,dz=y-hinge_y,z-hinge_z
    return (x,hinge_y+dy*math.cos(angle)-dz*math.sin(angle),
            hinge_z+dy*math.sin(angle)+dz*math.cos(angle))


def eye_patch(name, box):
    x0,y0,x1,y1=box
    def paint(u,v):
        col=sample(x0+(x1-x0)*u,y0+(y1-y0)*v)[:,:,:3]
        gold=smooth(22,58,col[:,:,0]-col[:,:,2])*smooth(58,95,col[:,:,1])
        glint = np.hypot(x0+(x1-x0)*u-(297 if x0<300 else 431),y0+(y1-y0)*v-212)
        return mix(mix(col,INK,gold),np.array([255,254,251]),1-smooth(5.2,5.94,glint))
    tile(name,int(x1-x0),int(y1-y0),paint)
    nx,ny=16,10
    pixels=[(x0+(x1-x0)*i/nx,y0+(y1-y0)*j/ny) for j in range(ny+1) for i in range(nx+1)]
    xx,yy=np.array(pixels).T
    # Seat the outer rim just inside the skull, leaving full clearance over
    # the pupil. Carry the same inset through the seven expression shapes.
    edge=np.minimum.reduce((xx-x0,x1-xx,yy-y0,y1-yy))
    offset=2.5-4.5*(1-smooth(0,5,edge))
    verts=socket(xx,yy,box,offset).tolist()
    faces=[];coords=[]
    for j in range(ny):
        for i in range(nx):
            a=j*(nx+1)+i
            faces.append((a,a+nx+1,a+nx+2,a+1))
            coords.append([uv(name,s/nx,t/ny) for s,t in ((i,j),(i,j+1),(i+1,j+1),(i+1,j))])
    ob=mesh_object(name,verts,faces,coords,[{'Head':1}]*len(verts))
    eye_keys(ob,pixels,box,offset)
    iris_mesh(name[-1],box)


def mouth_mesh():
    x0,y0,x1,y1=325,306,386,325
    tile('Mouth',x1-x0,y1-y0,lambda u,v:sample(x0+(x1-x0)*u,y0+(y1-y0)*v)[:,:,:3])
    tile('Oral cavity',60,40,YAWN['lining'])
    # Trace the illustrated lip seam. Its two edges share vertices with the
    # inner mouth, so a half-open expression cannot expose the white muzzle.
    xs=[325,329,333,338,342,346,350,353,355,358,361,365,370,375,380,383,386]
    seam=[311,312,315,316.5,316,315,312,310,308.5,310,313,315.5,316.5,316,314,313,312]
    verts=[];opened=[];faces=[];coords=[]
    for i,(x,lip) in enumerate(zip(xs,seam)):
        span=float(smooth(330,350,x)*(1-smooth(361,381,x)))
        rows=[y0,lip-.42,lip,lip+.42,y1]
        # Side corners stay registered. The upper lip parts slightly and the
        # lower lip drops, forming a bowl with a broad center and narrow ends.
        drop=(334-lip)*span
        motion=[0,-1.3*span,.45*drop,drop,drop]
        for y,dy in zip(rows,motion):
            verts.append(point(x,y,feature_depth(x,y)+2.4))
            # A stretched quad spans more of the curved jaw in Open. Keep
            # its chord clear of the independently skinned white chin.
            clearance=2.4+8.0*span
            opened.append(open_jaw(point(x,y+dy,feature_depth(x,y+dy)+clearance)))
        if not i:continue
        for r in range(4):
            a=(i-1)*5+r
            face=(a,a+1,a+6,a+5)
            faces.append(face)
            if r in (1,2) and xs[i-1]>=329 and x<=383:
                coords.append([uv('Oral cavity',(xs[k//5]-x0)/(x1-x0),(k%5-1)/2) for k in face])
            else:
                coords.append([uv('Mouth',(xs[k//5]-x0)/(x1-x0),
                                  (976-verts[k][2]*SCALE-y0)/(y1-y0)) for k in face])
    ob=mesh_object('Mouth',verts,faces,coords,[{'Head':1}]*len(verts))
    ob.shape_key_add(name='Basis')
    key=ob.shape_key_add(name='Open')
    key.value=0
    for v,p in zip(key.data,opened):v.co=p


def make_rig():
    data=bpy.data.armatures.new("InkPaw • skeleton")
    ob=bpy.data.objects.new("InkPawRig",data)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active=ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    def bone(name,start,end,parent=None):
        b=data.edit_bones.new(name);b.head=point(*start);b.tail=point(*end)
        if parent:
            b.parent=data.edit_bones[parent]
        return name
    bone('Root',(350,976,0),(350,900,0))
    bone('Pelvis',(350,821,-214),(350,689,-152),'Root')
    bone('Spine',(350,689,-152),(350,492,-27),'Pelvis')
    bone('Chest',(350,492,-27),(350,375,89),'Spine')
    bone('Neck',(350,375,89),(351,315,93+HEAD_CARRY),'Chest')
    bone('Head',(351,315,93+HEAD_CARRY),(351,131,106+HEAD_CARRY),'Neck')
    for side in ('L','R'):
        sign=1 if side=='L' else -1
        socket=(350+sign*90,535,80)
        scapula=bone('Scapula.'+side,(350+sign*111,412,-44),socket,'Chest')
        def limb(prefix,seq,parent):
            for label,a,b in zip(('Upper','Lower','Paw'),seq,seq[1:]):
                parent=bone(prefix+label+'.'+side,a,b,parent)
        left,right,depth,_ = profile(FORE[side],714)
        elbow = ((left+right)/2,714,depth)
        wrist = (350+sign*64,895,123)
        limb('Fore',[socket,elbow,wrist,(350+sign*65,968,168)],scapula)
        bone('ElbowFold.'+side,elbow,wrist,'ForeUpper.'+side)
        limb('Hind',[(350+sign*103,681,-182),(350+sign*180,803,-63),
                     (350+sign*175,891,-123),(350+sign*174,968,-6)],'Pelvis')
        bone('Ear.'+side,(350+sign*127,137,30+HEAD_CARRY),(350+sign*139,62,59+HEAD_CARRY),'Head')
    for i,(a,b) in enumerate(zip([0,5,8,11,14],[5,8,11,14,18])):
        bone(f'Tail.{i+1:02d}',TAIL[a,:3],TAIL[b,:3],
             'Pelvis' if i==0 else f'Tail.{i:02d}')
    bpy.ops.object.mode_set(mode='OBJECT')
    for side in ('L','R'):
        fold = ob.pose.bones['ElbowFold.'+side].constraints.new('COPY_ROTATION')
        fold.target = ob
        fold.subtarget = 'ForeLower.'+side
        fold.owner_space = fold.target_space = 'LOCAL'
        fold.influence = .5
    ob.show_in_front=True;data.display_type='STICK'
    return ob


def marker(name,position,bone):
    e=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(e)
    e.empty_display_type='PLAIN_AXES';e.empty_display_size=.035
    e.parent=RIG;e.parent_type='BONE';e.parent_bone=bone
    bpy.context.view_layer.update()
    from mathutils import Matrix
    e.matrix_world=Matrix.Translation(point(*position))
    MARKERS.append(e)


def sticker_outline(scene):
    # One silhouette for the whole animated animal, including the tail and the
    # open space between its paws. Drawing the line around each separate mesh
    # would leave a white seam where the chest meets the forelegs.
    tree=bpy.data.node_groups.new("InkPaw • sticker outline","CompositorNodeTree")
    scene.compositing_node_group=tree
    tree.interface.new_socket(name="Image",in_out="OUTPUT",socket_type="NodeSocketColor")
    layers=tree.nodes.new("CompositorNodeRLayers")
    layers.location=(-720,120)

    def band(radius, color, y):
        # Blender dilation uses integer pixels. Average adjacent dilations to
        # retain the same half-pixel transition as the desktop screen-space pass.
        blend=tree.nodes.new("ShaderNodeMix")
        blend.data_type='FLOAT'
        blend.inputs[0].default_value=.5
        blend.location=(-240,y)
        for i, size in enumerate((math.floor(radius),math.ceil(radius))):
            dilate=tree.nodes.new("CompositorNodeDilateErode")
            dilate.inputs["Type"].default_value='Distance'
            dilate.inputs["Size"].default_value=size
            dilate.location=(-480,y-i*165)
            tree.links.new(layers.outputs["Alpha"],dilate.inputs["Mask"])
            tree.links.new(dilate.outputs["Mask"],blend.inputs[2+i])
        ink=tree.nodes.new("CompositorNodeSetAlpha")
        ink.inputs["Image"].default_value=(*color,1)
        ink.location=(0,y)
        tree.links.new(blend.outputs[0],ink.inputs["Alpha"])
        return ink.outputs["Image"]

    def over(background, foreground, x):
        node=tree.nodes.new("CompositorNodeAlphaOver")
        node.location=(x,120)
        tree.links.new(background,node.inputs["Background"])
        tree.links.new(foreground,node.inputs["Foreground"])
        return node.outputs["Image"]

    white=band(5.5,(1,1,1),-180)
    black=band(1.5,(0,0,0),-580)
    out=tree.nodes.new("NodeGroupOutput")
    out.location=(720,120)
    tree.links.new(over(over(white,black,240),layers.outputs["Image"],480),out.inputs["Image"])


def reference_views():
    # Viewport guides share the portrait scale and ground plane. The painted
    # front remains authoritative where the generated drawing differs.
    guides=bpy.data.collections.new('Model guides • front, side, back')
    bpy.context.scene.collection.children.link(guides)
    def guide(name,path,loc,yaw,scale):
        img=bpy.data.images.load(str(path),check_existing=False)
        img.pack()
        ob=bpy.data.objects.new(name,None)
        guides.objects.link(ob)
        ob.empty_display_type='IMAGE'
        ob.data=img
        ob.location=loc
        ob.rotation_euler=(math.pi/2,0,yaw)
        ob.empty_display_size=scale
        ob.empty_image_depth='BACK'
        ob.empty_image_side='FRONT'
        ob.show_empty_image_perspective=False
        ob.show_empty_image_only_axis_aligned=True
        ob.hide_select=True
    guide('Front • original',SOURCE,point(384,512,0),0,1024/SCALE)
    with Image.open(ROOT/'assets/pose-sources/inkpaw-turnaround.png') as sheet, TemporaryDirectory() as tmp:
        # The side's front paw center is at x=725. The rear view is mirrored
        # around its spine. All three guides place the soles at z=0.
        unit=(976-49)/((798-60)*SCALE)
        for name,left,right,origin,yaw in [('Side',610,1180,725,math.pi/2),('Back',1185,1730,1495,math.pi)]:
            bottom,top=817,43
            image_path=Path(tmp)/(name+'.png')
            sheet.crop((left,top,right,bottom)).save(image_path)
            offset=((left+right)*.5-origin)*unit
            z=(798-(bottom+top)*.5)*unit
            loc=(0,-150/SCALE+offset,z) if name=='Side' else (-offset,0,z)
            guide(name+' • turnaround',image_path,loc,yaw,(bottom-top)*unit)
    guides.hide_render=True
    guides.hide_viewport=True


def camera():
    scene=bpy.context.scene
    cam=bpy.data.cameras.new("Illustration frame")
    ob=bpy.data.objects.new("Front Orthographic",cam)
    scene.collection.objects.link(ob)
    target=Vector(point(384,512,0));ob.location=target+Vector((0,-10,0))
    ob.rotation_euler=(target-ob.location).to_track_quat('-Z','Y').to_euler()
    cam.type='ORTHO';cam.ortho_scale=1024/SCALE;scene.camera=ob
    scene.render.resolution_x=768;scene.render.resolution_y=1024;scene.render.resolution_percentage=100
    scene.render.film_transparent=True
    scene.render.engine='CYCLES'
    scene.cycles.samples=4
    scene.view_settings.view_transform='Standard'
    scene.view_settings.look='None'
    sticker_outline(scene)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.shading.color_type='TEXTURE'
            area.spaces.active.overlay.show_overlays=False


def build():
    global MATERIAL, IRIS_MATERIAL, RIG, HEAD_SURFACE
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    MATERIAL=bpy.data.materials.new("InkPaw • illustrated coat")
    MATERIAL.use_nodes=True
    nodes=MATERIAL.node_tree.nodes;nodes.clear()
    output=nodes.new("ShaderNodeOutputMaterial")
    IRIS_MATERIAL=bpy.data.materials.new("InkPaw Iris")
    IRIS_MATERIAL.use_nodes=True
    iris_nodes=IRIS_MATERIAL.node_tree.nodes
    iris_nodes.clear()
    color=iris_nodes.new("ShaderNodeRGB");color.label="Iris color";color.location=(-220,0)
    # Values in Blender color sockets are scene-linear.
    gold=np.median(PORTRAIT[211:226,250:271,:3].reshape(-1,3),axis=0)/255
    rgb=np.where(gold<=.04045,gold/12.92,((gold+.055)/1.055)**2.4)
    color.outputs[0].default_value=(*rgb,1)
    IRIS_MATERIAL.diffuse_color=(*rgb,1)
    iris_out=iris_nodes.new("ShaderNodeOutputMaterial")
    IRIS_MATERIAL.node_tree.links.new(color.outputs[0],iris_out.inputs["Surface"])
    tex=nodes.new("ShaderNodeTexImage");tex.location=(-440,40)
    MATERIAL.node_tree.links.new(tex.outputs['Color'],output.inputs['Surface'])
    from mathutils.bvhtree import BVHTree
    head=loft('Head',HEAD,640,163,28)
    head.data.calc_loop_triangles()
    HEAD_SURFACE=BVHTree.FromPolygons([v.co for v in head.data.vertices],
                                      [t.vertices[:] for t in head.data.loop_triangles],all_triangles=True)
    head.shape_key_add(name='Basis')
    lower_jaw=head.shape_key_add(name='Open')
    lower_jaw.value=0
    for v in lower_jaw.data:
        v.co=open_jaw(v.co)
    loft('Torso',CHEST,384,230,16)
    for s in ('R','L'):
        loft('Ear.'+s,EARS[s],140,53,16)
        loft('Foreleg.'+s,FORE[s],192,216,12)
        loft('Haunch.'+s,HAUNCH[s],160,150,12)
        loft('HindPaw.'+s,FEET[s],170,59,10)
    body = sew_limbs()
    tail = make_tail()
    COAT["install"](body, tail)
    profile_keys(body,tail)
    eye_patch('Eye.R',(237,190,327,254))
    eye_patch('Eye.L',(382,190,473,254))
    mouth_mesh()
    YAWN['sculpt'](head, bpy.data.objects['Mouth'])
    for side in WHISKERS:
        make_whiskers(side)
    with TemporaryDirectory() as temp:
        path=Path(temp)/'inkpaw-coat.png';ATLAS.save(path,optimize=True)
        texture=bpy.data.images.load(str(path));texture.name='InkPaw • coat atlas';texture.pack()
    tex.image=texture
    RIG=make_rig()
    RIG['portraitStance']=COAT['STANCES']['inkpaw'].rig()
    # Pass the packed rectangles to the profile painter, including the
    # jaw disk and soles. No hard-coded UV locations in the client.
    RIG['coatTiles']={name:list(rect) for name,rect in TILES.items()}
    for ob in OBJECTS:
        ob.parent=RIG
        mod=ob.modifiers.new('Full-body skin','ARMATURE');mod.object=RIG
    for name,p,b in [
        ('ToeContact.L',(399,975,171),'ForePaw.L'),('ToeContact.R',(272,975,171),'ForePaw.R'),
        ('Mount.Crown',(352,61,111+HEAD_CARRY),'Head'),('Mount.Collar',(350,377,217),'Chest'),
        ('Mount.Bib',(350,432,161),'Chest'),('Mark.Eyes',(350,218,220+HEAD_CARRY),'Head'),
        ('Mark.Mouth',(355,307,feature_depth(355,307)),'Head'),('TailContact',TAIL[-1,:3],'Tail.05')]:
        marker(name,p,b)
    camera()
    reference_views()
    bpy.ops.object.select_all(action='DESELECT')
    for ob in [RIG,*OBJECTS,*MARKERS]:ob.select_set(True)
    bpy.context.view_layer.objects.active=RIG
    run_path(str(ROOT / "tools/inkpaw_actions.py"))["install_actions"](RIG)
    model_only=os.environ.get('INKPAW_MODEL_ONLY')
    out=Path(model_only).resolve() if model_only else ROOT/'assets/blender/inkpaw-full.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
    if model_only:
        return
    split_runtime_panels(body)
    bpy.ops.export_scene.gltf(filepath=str(ART/'inkpaw-full.glb'),use_selection=True,
       export_format='GLB',export_animations=False,export_cameras=False,
       export_lights=False,export_yup=True,export_extras=True,export_morph=True,
       export_image_format='AUTO',export_vertex_color='NONE')
    if os.environ.get("INKPAW_RENDER"):
        bpy.context.scene.render.filepath=os.environ['INKPAW_RENDER']
        bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    build()
