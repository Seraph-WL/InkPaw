"""Build the editable, rigged InkPaw and its offline glTF in Blender.

Run via Blender --background --python tools/build-inkpaw-full.py or a Python
environment with bpy, NumPy and Pillow. Profiles are traced in portrait pixels.
The third coordinate is depth toward the front camera, also in portrait pixels.
"""
import math
import os
import runpy
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "companion/web/pet-art"
SOURCE = ART / "inkpaw.png"
SCALE = 400
TAU = 2 * math.pi
INK = np.array([26, 20, 23])
CREAM = np.array([250, 245, 244])
OUTLINE = np.array([26, 21, 22])
PORTRAIT = np.asarray(Image.open(SOURCE).convert("RGBA"))
ATLAS = Image.new("RGB", (2048, 2048), tuple(INK))
TILES = {}
LAYOUT = [4, 4, 0]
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


def tile(key, width, height, painter):
    x, y, row = LAYOUT
    if x + width + 4 > ATLAS.width:
        x, y, row = 4, y+row+8, 0
    if y+height+4 > ATLAS.height:
        raise RuntimeError(f"Atlas overflow at {key}, {y+height}")
    xx, yy = np.meshgrid((np.arange(width)+.5)/width, (np.arange(height)+.5)/height)
    pixels = np.clip(painter(xx, yy), 0, 255).astype(np.uint8)
    img = Image.fromarray(np.pad(pixels, ((3,3),(3,3),(0,0)), mode="edge"))
    ATLAS.paste(img, (x-3, y-3))
    TILES[key] = (x, y, width, height)
    LAYOUT[:] = [x+width+8, y, max(row,height)]


def uv(name, u, v):
    x,y,w,h = TILES[name]
    return ((x+w*u)/ATLAS.width, 1-(y+h*v)/ATLAS.height)


# Top to bottom: original image row, left/right silhouette, center depth, depth radius.
HEAD = [
 (62,346,357,80,8),(63,324,390,80,18),(67,303,408,78,38),
 (74,276,440,77,59),(89,245,472,72,78),(110,210,499,68,97),
 (132,181,527,60,111),(145,177,532,58,119),(152,181,530,56,123),
 (165,170,538,55,131),(189,158,550,52,142),(191,166,543,52,142),
 (208,156,551,51,146),(229,149,558,50,149),(242,149,558,49,150),
 (237,157,549,49,150), # cheek tufts are shaped separately on the outline below
 (254,151,553,50,150),(276,150,553,55,151),(288,152,550,57,150),
 (302,158,541,62,147),(296,163,540,64,144),(312,169,535,66,140),
 (329,183,522,69,131),(342,197,510,73,123),(355,217,488,76,112),
 (364,236,470,78,100),(374,270,441,80,79),(380,305,405,81,50),
 (383,340,369,81,15),(383.5,352,356,81,3)]
# Keep a single-valued horizontal profile; short pointed locks are actual geometry.
HEAD = sorted((row for row in HEAD if row[0] not in (237,296)), key=lambda row:row[0])
CHEST = [
 (303,288,415,-12,50),(323,218,481,-15,94),(340,198,508,-18,112),
 (367,183,523,-20,124),(401,170,532,-28,133),(420,157,542,-35,145),
 (440,149,550,-40,151),(453,145,553,-40,152),(460,146,551,-41,152),
 (457,157,541,-41,152),(481,141,556,-42,156),(505,135,561,-44,157),
 (526,137,559,-44,159),(544,138,558,-45,161),(568,151,546,-47,162),
 (593,161,530,-47,165),(632,174,512,-48,165),(675,191,487,-51,160),
 (713,193,480,-54,154),(755,205,466,-57,146),(811,221,452,-56,126),
 (861,241,434,-47,99),(888,277,407,-38,75),(897,315,366,-32,33),
 (899,337,343,-29,4)]
CHEST = sorted((r for r in CHEST if r[0]!=457),key=lambda r:r[0])
EARS = {
 'R':[(49,218,230,89,7),(52,207,239,92,16),(60,193,254,101,26),
      (72,182,269,106,35),(85,177,276,108,40),(93,171,280,108,41),
      (100,171,281,105,40),(109,176,281,96,39),(116,183,282,85,38),
      (128,180,278,67,33),(139,178,268,48,22),(149,190,233,33,12),(150,208,213,28,3)],
 'L':[(52,482,493,91,7),(55,474,503,92,16),(63,460,514,102,26),
      (74,447,524,107,35),(89,438,532,108,41),(97,433,540,108,43),
      (105,431,542,104,42),(115,431,536,95,41),(126,434,530,75,36),
      (137,441,532,54,29),(148,461,530,33,16),(151,491,505,27,3)]}
FORE = {
 'R':[(552,200,259,12,14),(580,187,283,21,36),(624,178,299,32,48),
      (662,186,304,45,51),(682,192,301,51,52),(707,192,297,62,52),
      (726,193,298,69,51),(747,198,305,76,50),(777,205,315,85,47),
      (816,214,320,93,45),(852,224,320,100,43),(893,231,320,107,42),
      (907,220,328,115,49),(926,211,334,124,57),(941,207,334,128,61),
      (951,209,331,132,59),(961,217,324,135,53),(969,233,313,139,39),
      (974,250,295,141,23),(976,268,278,142,5)],
 'L':[(552,406,469,12,14),(580,388,481,21,36),(624,380,510,32,48),
      (662,375,495,45,51),(682,378,486,51,52),(707,378,480,62,52),
      (726,375,477,69,51),(747,366,472,76,50),(777,357,464,85,47),
      (816,351,454,93,45),(852,349,445,100,43),(893,349,440,107,42),
      (907,342,452,115,49),(926,336,459,124,57),(941,336,461,128,61),
      (951,339,459,132,59),(961,346,455,135,53),(969,360,443,139,39),
      (974,373,432,141,23),(976,395,409,142,5)]}
HAUNCH = {
 'R':[(500,174,201,-48,12),(528,142,243,-61,53),(559,123,261,-66,74),
      (596,104,269,-74,95),(628,96,271,-86,111),(636,96,270,-89,114),
      (632,102,267,-90,116),(672,76,273,-96,126),(711,57,274,-102,132),
      (752,46,273,-100,134),(780,42,271,-94,130),(788,47,268,-90,124),
      (817,51,264,-84,118),(853,61,257,-74,106),(883,77,247,-60,91),
      (908,96,232,-46,70),(924,110,208,-33,54),(931,145,175,-26,15)],
 'L':[(500,501,530,-48,12),(528,449,555,-61,53),(559,428,573,-66,74),
      (596,416,590,-74,95),(628,409,597,-86,111),(636,408,595,-89,114),
      (672,405,604,-96,126),(711,404,622,-102,132),(752,402,632,-100,134),
      (780,403,633,-94,130),(812,410,629,-84,119),(855,419,614,-74,106),
      (883,430,603,-60,91),(908,447,582,-46,70),(924,471,558,-33,54),
      (931,506,531,-26,15)]}
HAUNCH['R'] = [r for r in HAUNCH['R'] if r[0]!=632]
FEET = {
 'R':[(849,166,186,-9,14),(851,153,194,-5,26),(856,139,206,0,38),
     (867,124,217,7,48),(881,112,227,14,55),(897,104,235,20,62),
     (912,100,239,25,68),(925,100,239,30,68),(937,106,234,34,62),
     (947,117,225,38,54),(954,132,210,42,43),(958,155,194,43,25),(959,171,181,44,4)],
 'L':[(849,490,514,-9,14),(851,481,519,-5,26),(856,467,531,0,38),
     (867,455,547,7,48),(881,444,558,14,55),(897,436,567,20,62),
     (912,431,571,25,68),(925,431,570,30,68),(937,436,566,34,62),
     (947,446,555,38,54),(954,459,541,42,43),(958,477,521,43,25),(959,494,505,44,4)]}
TAIL = np.array([
 # center x, center row, depth, cross-section radius
 (352,718,-208,26),(365,751,-244,35),(407,792,-264,43),
 (468,831,-258,48),(527,856,-233,52),
 (587,871,-166,54),(626,858,-142,55),(658,838,-130,54),
 (686,808,-119,52),(701,776,-100,49),(707,740,-81,46),
 (704,714,-63,47),(698,692,-45,48),(687,674,-33,47),
 (671,662,-24,46),(658,657,-18,41),(644,656,-15,34),
 (631,656,-13,25),(620,657,-12,13),(615,658,-12,2)], float)


def profile(rows, y):
    rows = np.asarray(rows)
    return [np.interp(y,rows[:,0],rows[:,i]) for i in range(1,5)]


def muzzle_depth(x, y):
    # A narrow nasal bridge leads out of the forehead, ahead of two broad muzzle pads.
    # All relief is on the same closed head surface as the brows and cheeks.
    def bump(cx,cy,w,h):
        return np.exp(-((x-cx)/w)**2 - ((y-cy)/h)**2)
    return (15*bump(355,235,39,60) + 33*bump(355,278,36,24)
            + 23*bump(326,302,44,31) + 23*bump(381,301,44,31)
            + 15*bump(354,327,62,30))


def head_surface(x,y):
    l,r,d,rad = profile(HEAD,y)
    cosq=np.sqrt(np.maximum(0,1-((2*x-l-r)/(r-l))**2))
    return d + rad*cosq + muzzle_depth(x,y)*cosq**2


def base_ink(x, y, angle):
    # Slightly warmer reflected light around the sides keeps the velvet readable in unlit mode.
    shift = 8*(1-np.cos(angle))*.5 + 1.3*np.sin(x*.025+y*.011)
    return INK + shift[...,None]*np.array([1.1,.83,1.02])


def body_color(kind, rows, u, v):
    q = (u-.5)*TAU
    y = rows[0][0]+v*(rows[-1][0]-rows[0][0])
    l,r,_,_ = profile(rows,y)
    x = (r+l)/2 + (r-l)/2*np.sin(q)
    src = sample(x,y)
    dark = base_ink(x,y,q)
    cream = CREAM - (3+3*(1-np.cos(q)))[...,None]*np.array([.4,.85,1.0])
    front = 1-smooth(1.10,1.43,np.abs(q))
    copied = np.minimum(src[:,:,3]/255,front)
    if kind == 'Head':
        # Face regions have their own geometry and morph targets.
        eyes = (front>.8) & (((x>237)&(x<327))|((x>382)&(x<473)))&(y>190)&(y<254)
        lip = (front>.8) & (x>325)&(x<386)&(y>306)&(y<325)
        ears = (front>.8) & ((x<252)|(x>460)) & (y<137)
        col = mix(dark,src[:,:,:3],copied)
        col = np.where(eyes[...,None],sample(x,np.full_like(y,187))[:,:,:3],col)
        col = np.where(ears[...,None],dark,col)
        return np.where(lip[...,None],cream,col)
    if kind.startswith('Ear'):
        return mix(dark,src[:,:,:3],copied)
    if kind == 'Torso':
        bib_edge = 1.31 + .05*np.cos((y-380)/65) + .055*np.sin((y-367)/13)*np.exp(-((y-520)/112)**2)
        bib = 1-smooth(bib_edge-.010,bib_edge+.010,np.abs(q))
        col = mix(dark,cream,bib)
        # Use only the visible bib and its individual fur locks above the limbs.
        use = copied*(1-smooth(664,720,y))*smooth(386,405,y)
        return mix(col,src[:,:,:3],use)
    if kind.startswith('Haunch'):
        return dark
    if kind.startswith('HindPaw'):
        # The front toes occlude the inner side of each hind paw in the portrait.
        clean = smooth(208,226,x) if kind.endswith('R') else 1-smooth(441,461,x)
        copied *= 1-clean
    if kind.startswith('Foreleg'):
        copied *= smooth(702,730,y)
    coat = 1-smooth(1.98,2.32,np.abs(q))
    if kind.startswith('HindPaw'):
        # Rounded white socks wrap the foot, including its front and underside.
        coat = np.maximum(coat,smooth(875,913,y))
    else:
        coat = np.maximum(coat,smooth(690,805,y)*.94)
    col = mix(dark,cream,coat)
    # Carry the existing ink outline, but never print the sticker's white border onto fur.
    col = mix(col,src[:,:,:3],copied)
    if kind.startswith('Foreleg'):
        inner = (q>0) if kind.endswith('R') else (q<0)
        edge = smooth(1.22,1.34,np.abs(q))*(1-smooth(1.76,1.85,np.abs(q)))
        accent=edge*inner*smooth(724,754,y)*(1-smooth(891,914,y))
        col=mix(col,OUTLINE,accent)
    return col


def blend_weights(y, first, second, edge, width):
    a = float(smooth(edge-width,edge+width, y))
    return {first:1-a,second:a}


def weights(kind, y):
    s=kind[-1]
    if kind=='Head': return {'Head':1}
    if kind.startswith('Ear'): return {kind:1}
    if kind=='Torso':
        if y<522:return blend_weights(y,'Chest','Spine',475,53)
        return blend_weights(y,'Spine','Pelvis',690,110)
    if kind.startswith('Foreleg'):
        if y<605:return blend_weights(y,'Chest','ForeUpper.'+s,575,30)
        if y<820:return blend_weights(y,'ForeUpper.'+s,'ForeLower.'+s,714,44)
        return blend_weights(y,'ForeLower.'+s,'ForePaw.'+s,893,26)
    if kind.startswith('Haunch'):
        if y<756:return blend_weights(y,'Pelvis','HindUpper.'+s,600,68)
        return blend_weights(y,'HindUpper.'+s,'HindLower.'+s,805,55)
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


def tube(name, bands, sides, pos, weight, width, height, color):
    tile(name,width,height,color)
    verts,faces,coords,vweights=[],[],[],[]
    for s in bands:
        for k in range(sides):
            verts.append(point(*pos(s,(k/sides-.5)*TAU)))
            vweights.append(weight(s))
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
        coords.append([uv(name,k/sides,bands[j]) for k in loop])
    return mesh_object(name,verts,faces,coords,vweights)


# Orthographic side contours in the same portrait units as HEAD and CHEST.
# Only depth changes. Facial markings and the traced frontal widths stay registered.
NAPE = [(62,72),(75,12),(110,-59),(145,-104),(185,-133),
        (225,-146),(255,-147),(285,-141),(315,-133),(338,-124),
        (352,-121),(370,-119),(383.5,78)]
WITHERS = [(303,-95),(324,-113),(340,-121),(351,-123),(368,-129),
           (405,-153),(449,-177),(500,-193),(563,-209),(630,-232),
           (690,-254),(734,-266),(765,-270),(790,-268),(810,-260),
           (833,-234),(850,-209),(880,-125),(899,-33)]
BIB = [(303,38),(325,72),(347,106),(370,137),(405,163),
       (453,183),(490,188),(520,186),(553,179),(600,164),
       (650,145),(710,123),(760,107),(815,87),(861,53),
       (899,-25)]


def loft(name,rows,width,height,sides=72):
    low,high=rows[0][0],rows[-1][0]
    def row(s):return low+s*(high-low)
    def at(s,q):
        l,r,d,rad=profile(rows,row(s))
        x=(l+r)/2+(r-l)/2*math.sin(q)
        depth=d+rad*math.cos(q)
        if name=='Head':
            depth+=muzzle_depth(x,row(s))*max(0,math.cos(q))**2
            depth+=(np.interp(row(s),*zip(*NAPE))-(d-rad))*max(0,-math.cos(q))**2
        if name=='Torso':
            front=max(0,math.cos(q))
            back=max(0,-math.cos(q))
            depth+=(np.interp(row(s),*zip(*BIB))-(d+rad))*front**1.5
            depth+=(np.interp(row(s),*zip(*WITHERS))-(d-rad))*back**1.5
        if name.startswith('Haunch'):
            # Give the seated hip depth under the loin, tapering into the hock.
            depth-=42*math.exp(-((row(s)-758)/122)**2)*max(0,-math.cos(q))**2
        return x,row(s),depth
    bands=sorted(set([(r[0]-low)/(high-low) for r in rows]+list(np.linspace(0,1,max(8,int((high-low)/11))))))
    return tube(name,bands,sides,at,lambda s:weights(name,row(s)),width,height,
                lambda u,v:body_color(name,rows,u,v))


def make_tail():
    # A continuous centreline turns down from the sacrum before curling around
    # the hip. Construct each ring across the 3D tangent, even at the root.
    tangents = np.gradient(TAIL, axis=0)
    end = len(TAIL)-1
    def at(s,q):
        i = min(int(s*end), end-1)
        t = s*end-i
        a,b = TAIL[i:i+2]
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
    def weight(s):
        f=np.interp(s*end,[1,6,9,12,16],[0,1,2,3,4]);a=int(f);b=min(4,a+1)
        if a==b:return {'Tail.05':1}
        return {f'Tail.{a+1:02d}':1-f+a,f'Tail.{b+1:02d}':f-a}
    def paint(u,v):
        q=(u-.5)*TAU
        base=base_ink(300+100*u,450*v,q)
        # A restrained second charcoal tone describes the upper curl on black fur.
        ridge=smooth(-.22,.62,-np.sin(q))*smooth(.015,.12,v)*(1-smooth(.32,.56,v))
        return base+ridge[...,None]*np.array([16,14,15])
    return tube('Tail',np.linspace(0,1,91),48,at,weight,96,160,paint)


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


def eye_keys(ob, pixels, box, depth):
    ob.shape_key_add(name="Basis")
    xs,ys=np.array(pixels).T
    for kind in ('Blink','LookLeft','LookRight','LookUp','LookDown','Dilate','Constrict'):
        key=ob.shape_key_add(name=kind,from_mix=False)
        key.value=0
        x,y=eye_deform(xs,ys,box,kind)
        z=head_surface(x,y)+depth
        coords=np.column_stack(((x-350)/SCALE,-z/SCALE,(976-y)/SCALE)).astype('f')
        key.data.foreach_set('co',coords.ravel())


def iris_mesh(side,box):
    # Clip the illustrator's golden crescent against a one-pixel grid. Its inner
    # contour surrounds the black pupil; a separate opaque color material can
    # be edited without a shader patch or affecting the catchlight.
    x0,y0,x1,y1=box
    src=PORTRAIT[y0:y1+1,x0:x1+1,:3].astype(float)
    mask=np.minimum(src[:,:,0]-src[:,:,2]-35,src[:,:,1]-74)
    lookup={};pixels=[];faces=[]
    def index(p):
        key=(round(p[0],4),round(p[1],4))
        if key not in lookup:
            lookup[key]=len(pixels);pixels.append(key)
        return lookup[key]
    for i,j in zip(*np.where(np.maximum.reduce([mask[:-1,:-1],mask[1:,:-1],
                                                 mask[:-1,1:],mask[1:,1:]])>=0)):
        corners=[(x0+j,y0+i,mask[i,j]),(x0+j,y0+i+1,mask[i+1,j]),
                 (x0+j+1,y0+i+1,mask[i+1,j+1]),(x0+j+1,y0+i,mask[i,j+1])]
        points=[]
        for a,b in zip(corners,corners[1:]+corners[:1]):
            if a[2]>=0:points.append(a[:2])
            if (a[2]>=0)!=(b[2]>=0):
                t=a[2]/(a[2]-b[2])
                points.append((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))
        ids=list(dict.fromkeys(index(p) for p in points))
        if len(ids)>=3:faces.append(ids)
    xx,yy=np.array(pixels).T
    verts=[point(x,y,d) for x,y,d in zip(xx,yy,head_surface(xx,yy)+1.8)]
    ob=mesh_object('Iris.'+side,verts,faces,[[(.5,.5)]*len(f) for f in faces],
                   [{'Head':1}]*len(verts))
    ob.data.materials[0]=IRIS_MATERIAL
    eye_keys(ob,pixels,box,1.8)


def face_patch(name, box, target):
    x0,y0,x1,y1=box
    def paint(u,v):
        col=sample(x0+(x1-x0)*u,y0+(y1-y0)*v)[:,:,:3]
        if target=='Blink':
            # The color lives on the separately editable iris mesh.
            gold=smooth(22,58,col[:,:,0]-col[:,:,2])*smooth(58,95,col[:,:,1])
            col=mix(col,INK,gold)
        return col
    tile(name, int(x1-x0)*2, int(y1-y0)*2,paint)
    verts,faces,coords,deform=[],[],[],[]
    nx,ny=(44,32) if target=='Blink' else (28,18)
    pixels=[]
    for j in range(ny+1):
        for i in range(nx+1):
            x=x0+(x1-x0)*i/nx;y=y0+(y1-y0)*j/ny
            pixels.append((x,y))
            verts.append(point(x,y,head_surface(x,y)+1.25))
            if target=='Blink':
                # As the lids meet, the eye becomes a slightly arched ink line.
                yn=y0+.60*(y1-y0)+3*((2*i/nx-1)**2)+.016*(y-(y0+y1)/2)
            else:
                yn=y+6*math.sin(j/ny*math.pi)*math.sin(i/nx*math.pi)
            deform.append(point(x,yn,head_surface(x,yn)+1.5))
    for j in range(ny):
        for i in range(nx):
            a=j*(nx+1)+i
            faces.append((a,a+nx+1,a+nx+2,a+1))
            coords.append([uv(name,s/nx,t/ny) for s,t in [(i,j),(i,j+1),(i+1,j+1),(i+1,j)]])
    if target=='Open':
        # A shallow, curved mouth cavity unfolds underneath the lower lip.
        tile("Oral cavity",48,48,lambda u,v:mix(
           np.array([49,29,36]),np.array([180,113,116]),smooth(.55,.91,v)))
        center=len(verts)
        for radius in (0,.55,1):
            for k in range(32 if radius else 1):
                angle=k*TAU/32
                x=355+radius*11*math.cos(angle)
                yc=309+radius*.18*math.sin(angle)
                yo=310+radius*7*math.sin(angle)
                verts.append(point(x,yc,head_surface(x,yc)+1.7))
                deform.append(point(x,yo,head_surface(x,yo)+2.3))
        def oral_uv(rad,k):
            return uv("Oral cavity",.5+.48*rad*math.cos(TAU*k/32),.5+.48*rad*math.sin(TAU*k/32))
        for k in range(32):
            n=(k+1)%32
            faces.extend([(center,center+1+n,center+1+k),
                          (center+1+k,center+1+n,center+33+n,center+33+k)])
            coords.extend([[oral_uv(0,0),oral_uv(.55,n),oral_uv(.55,k)],
                           [oral_uv(.55,k),oral_uv(.55,n),oral_uv(1,n),oral_uv(1,k)]])
    ob=mesh_object(name,verts,faces,coords,[{'Head':1}]*len(verts))
    if target=='Blink':
        eye_keys(ob,pixels,box,1.25)
        iris_mesh(name[-1],box)
        return ob
    ob.shape_key_add(name="Basis")
    key=ob.shape_key_add(name=target)
    key.value=0
    for v,p in zip(key.data,deform):v.co=p
    return ob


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
    bone('Pelvis',(350,821,-102),(350,689,-78),'Root')
    bone('Spine',(350,689,-78),(350,492,-42),'Pelvis')
    bone('Chest',(350,492,-42),(350,375,9),'Spine')
    bone('Neck',(350,375,9),(351,315,56),'Chest')
    bone('Head',(351,315,56),(351,131,69),'Neck')
    for side in ('L','R'):
        sign=1 if side=='L' else -1
        def limb(prefix,seq,parent):
            for label,a,b in zip(('Upper','Lower','Paw'),seq,seq[1:]):
                parent=bone(prefix+label+'.'+side,a,b,parent)
        limb('Fore',[(350+sign*90,535,9),(350+sign*79,714,51),(350+sign*64,895,111),
                     (350+sign*65,968,157)],'Chest')
        limb('Hind',[(350+sign*103,681,-108),(350+sign*180,797,-29),
                     (350+sign*175,872,-54),(350+sign*174,951,56)],'Pelvis')
        bone('Ear.'+side,(350+sign*127,137,74),(350+sign*139,62,103),'Head')
    for i,(a,b) in enumerate(zip([0,5,8,11,14],[5,8,11,14,18])):
        bone(f'Tail.{i+1:02d}',TAIL[a,:3],TAIL[b,:3],
             'Pelvis' if i==0 else f'Tail.{i:02d}')
    bpy.ops.object.mode_set(mode='OBJECT')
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
    outline=tree.nodes.new("CompositorNodeDilateErode")
    outline.inputs["Type"].default_value='Distance'
    outline.inputs["Size"].default_value=10
    layers.location=(-485,120);outline.location=(-260,-160)
    tree.links.new(layers.outputs["Alpha"],outline.inputs["Mask"])
    white=tree.nodes.new("CompositorNodeSetAlpha");white.location=(-40,-150)
    white.inputs["Image"].default_value=(1,1,1,1)
    tree.links.new(outline.outputs["Mask"],white.inputs["Alpha"])
    over=tree.nodes.new("CompositorNodeAlphaOver");over.location=(180,80)
    tree.links.new(white.outputs["Image"],over.inputs["Background"])
    tree.links.new(layers.outputs["Image"],over.inputs["Foreground"])
    out=tree.nodes.new("NodeGroupOutput");out.location=(400,80)
    tree.links.new(over.outputs["Image"],out.inputs["Image"])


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
    global MATERIAL, IRIS_MATERIAL, RIG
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
    loft('Head',HEAD,1280,326,144)
    loft('Torso',CHEST,768,460,104)
    for s in ('R','L'):
        loft('Ear.'+s,EARS[s],280,106)
        loft('Foreleg.'+s,FORE[s],384,432,80)
        loft('Haunch.'+s,HAUNCH[s],96,168,72)
        loft('HindPaw.'+s,FEET[s],340,118,80)
    make_tail()
    face_patch('Eye.R',(237,190,327,254),'Blink')
    face_patch('Eye.L',(382,190,473,254),'Blink')
    face_patch('Mouth',(325,306,386,325),'Open')
    with TemporaryDirectory() as temp:
        path=Path(temp)/'inkpaw-coat.png';ATLAS.save(path,optimize=True)
        texture=bpy.data.images.load(str(path));texture.name='InkPaw • coat atlas';texture.pack()
    tex.image=texture
    RIG=make_rig()
    for ob in OBJECTS:
        ob.parent=RIG
        mod=ob.modifiers.new('Full-body skin','ARMATURE');mod.object=RIG
    for name,p,b in [
        ('ToeContact.L',(399,975,160),'ForePaw.L'),('ToeContact.R',(272,975,160),'ForePaw.R'),
        ('Mount.Crown',(352,61,74),'Head'),('Mount.Collar',(350,377,139),'Chest'),
        ('Mount.Bib',(350,432,115),'Chest'),('Mark.Eyes',(350,218,200),'Head'),
        ('Mark.Mouth',(355,307,head_surface(355,307)),'Head'),('TailContact',(615,658,-12),'Tail.05')]:
        marker(name,p,b)
    camera()
    bpy.ops.object.select_all(action='DESELECT')
    for ob in [RIG,*OBJECTS,*MARKERS]:ob.select_set(True)
    bpy.context.view_layer.objects.active=RIG
    model_only=os.environ.get('INKPAW_MODEL_ONLY')
    out=Path(model_only).resolve() if model_only else ROOT/'assets/blender/inkpaw-full.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
    if model_only:
        return
    bpy.ops.export_scene.gltf(filepath=str(ART/'inkpaw-full.glb'),use_selection=True,
       export_format='GLB',export_animations=False,export_cameras=False,
       export_lights=False,export_yup=True,export_extras=True,export_morph=True,
       export_image_format='AUTO',export_vertex_color='NONE')
    embed=ROOT/'tools/embed-inkpaw-glb.py'
    if embed.exists():runpy.run_path(str(embed),run_name='__main__')
    if os.environ.get("INKPAW_RENDER"):
        bpy.context.scene.render.filepath=os.environ['INKPAW_RENDER']
        bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    build()
