"""Spaniel cranium, stop, flews, animated mouth and layered oval eyes.

The vertical guides use the rows of pet-art/spaniel.png. The horizontal
coordinate is relative to its centre. Depth is measured in scene units.
"""
from math import cos, exp, pi, sin, tau

import numpy as np
from mathutils.bvhtree import BVHTree

from .surface import Surface, curve, ease, mix, rgb, shape, spot, tint

SX = 318
SY = 350
TOP = 2.769


def height(row):
    return TOP-row/SY-.034*ease(244,457,row)


# Row, half-width, nape, temple, cheek, bridge projection, bridge half-width.
# The abruptly shorter forehead defines the spaniel stop, and the broadening
# plateau towards the nose forms the two flews on this same surface.
SKULL = np.array([
    [ 27,   8, .213, .247, .290, .000,  10],
    [ 29,  34, .171, .243, .337, .000,  10],
    [ 32,  52, .119, .241, .384, .000,  10],
    [ 37,  69, .072, .236, .427, .000,  10],
    [ 44,  85, .008, .224, .469, .000,  10],
    [ 53, 100,-.037, .211, .509, .000,  10],
    [ 65, 116,-.097, .200, .553, .000,  10],
    [ 99, 143,-.212, .182, .625, .000,  10],
    [135, 165,-.287, .172, .663, .000,  10],
    [167, 180,-.335, .164, .680, .000,  10],
    [194, 188,-.362, .164, .684, .000,  10],
    [225, 189,-.361, .166, .671, .008,  28],
    [250, 187,-.344, .173, .651, .037,  42],
    [273, 184,-.311, .184, .628, .093,  53],
    [292, 183,-.263, .199, .618, .156,  68],
    [313, 182,-.234, .235, .607, .204,  83],
    [335, 178,-.204, .238, .602, .236, 100],
    [361, 172,-.151, .241, .598, .253, 118],
    [383, 165,-.091, .246, .591, .264, 128],
    [403, 155,-.015, .261, .582, .267, 129],
    [416, 150, .051, .279, .574, .259, 128],
    [422, 149, .076, .287, .568, .258, 126],
    [431, 142, .129, .305, .556, .258, 119],
    [447, 123, .200, .372, .548, .231, 111],
    [463, 107, .266, .398, .552, .182, 100],
    [476,  77, .385, .464, .569, .146,  76],
    [484,  44, .446, .516, .565, .119,  50],
    [488,  10, .558, .604, .627, .010,  12]
], dtype=float)


def angle(u):
    a = (u-.5)*tau
    return a-.28*np.sin(a)


def smile(x,row):
    # The low, rounded left flew and the upward curl on the right share
    # the nose seam. Project the dimple with this same displacement.
    a = abs(x)
    # Flatten the curl over sixteen pixels as the lip meets the cheek.
    crest = np.where(a<82,a,90-np.maximum(98-a,0)**2/32)
    u = np.where(x<0,np.minimum(1,a/119),crest/90)
    lift = np.where(x<0,86*u-5*u**2-71*u**4,104*u-146*u**2+6*u**4)
    reach = np.where(row<422,np.exp(-((row-419)/69)**2),
                     ((488-row)/66)**np.where(lift>=0,1.32,2.35))
    return lift*reach*(1-ease(98,143,a))


def color_head(u,v):
    row = SKULL[0,0]+v*(SKULL[-1,0]-SKULL[0,0])
    q = angle(u)
    r = np.interp(row,SKULL[:,0],SKULL[:,1])
    x = r*np.sin(q)
    front = np.cos(q)
    a = abs(x)
    # A central, forked blaze widens into the freckled muzzle.
    half = np.interp(row,[65,85,133,171,205,244,270,296,319,346,389,437,488],
                     [3,10,9,9,17,29,44,70,99,114,124,112,59])
    # The blaze sweeps into two tapered, curved tips above the brows.
    fork = np.clip((row-64)/52,0,1)
    split = abs(a-34*(1-fork**.58)**.94)
    width = 9.2*fork**.88
    branch = ease(64,70,row)*(1-ease(104,129,row))*(1-ease(width-1.2,width+1.2,split))
    blaze = (1-ease(half-1.3,half+1.3,a))*ease(84,107,row)
    blaze = np.maximum(branch,blaze)*ease(.15,.34,front)
    orange = tint(rgb('A43617'),'D85B20', .35+.47*ease(-.65,.48,front)+.11*np.cos(q+.78))
    orange = tint(orange,'E57834',.23*np.exp(-((row-102)/85)**2-((q+.44)/.71)**2))
    orange = tint(orange,'90371C',.56*ease(290,470,row)*(1-ease(.3,.95,front)))
    cream = tint(rgb('F5A466'),'FFC384',.52+.43*np.cos(q+.46))
    cream = tint(cream,'E09750',ease(432,477,row)*.39)
    col = mix(orange,cream,blaze)
    contour = np.interp(row,[292,325,355,382,407,429,447,460,472,484],[69,97,112,121,125,121,109,88,71,33])
    chin_edge = (1-ease(3.7,6.4,abs(a-contour)))*ease(.27,.45,front)*ease(290,344,row)*(1-ease(445,465,row))
    col = tint(col,'500F18',chin_edge)
    curve(col,np.where(front>.1,abs(x),1000),row,[(151,120,3.2),(133,111,2.5),(110,98,0)],'591115')
    # Dot size and the empty patch on the right cheek follow the portrait.
    for cx,cy,rx,ry,tilt in [(5,235,11,10,.14),(-20,258,13,8,-.47),(29,258,10,8,.39),
                            (-46,289,13,7,-.63),(14,279,20,10,.06),(61,291,11,7,.64),
                            (-86,343,10,7,-.55),(-95,374,11,8,-.77),(-73,396,11,9,-.49)]:
        col = tint(col,'CC531E',(1-ease(.87,1.11,spot(x,row,cx,cy,rx,ry,tilt)))*blaze)
    # A russet chin peeks out from under the two pale muzzle lobes.
    left = np.interp(a,[0,48,83,98,113,126],[420,420,419,419,414,399])
    right = np.interp(a,[0,24,42,59,68,80,89,100,108,115,122,126],
                      [420,430,445,454,459,461,460,455,447,438,418,389])
    chin = row-np.where(x<0,left,right)
    warm = tint(rgb('BC5629'),'DE863F',ease(419,463,row))
    rim = ease(.17,.58,front)
    col = mix(col,warm,ease(-1,1,chin)*rim)
    col = tint(col,'531018',(1-ease(2.4,4.0,abs(chin)))*rim*(1-ease(122,137,a))*
               (1-ease(4,23,x)*(1-ease(76,104,x))))
    # Expressive, tapered sweeps on the brow and cheek. Restrict the
    # front projection to avoid a second copy at the back seam.
    px = np.where(front>.05,x,1000)
    curve(col,px,row,[(-128,162,0),(-102,124,5),(-73,107,11.5),(-55,103,10.8),(-40,111,7.9),(-34,125,0)],'501014')
    curve(col,px,row,[(44,145,0),(50,129,8.2),(64,120,10.7),(78,123,11.6),(104,140,7),(125,173,0)],'501014')
    curve(col,px,row,[(0,369,2.4),(1.5,397,4),(0,417,3.6)],'50151B')
    # Compensate for the lifted cheek. In the posed surface this hook
    # rounds over the seam where the two lip banks meet.
    cheek = px*(1+.044*np.exp(-((row-405)/62)**2))
    lifted = row+smile(cheek,row)-.019*SY*np.exp(-((row-389)/57)**2)
    curve(col,cheek,lifted,[(65,383,0),(73,378,2.6),(81,377,4.3),(87,379,5.4),
                           (94,382,3.8),(100,391,0)],'531018')
    for sign in (-1,1):
        xx = sign*px
        curve(col,xx,row,[(43,199,0),(56,158,2.3),(80,143,3.1),(101,157,2.6),(120,194,0)],'5B1116')
        curve(col,xx,row,[(137,123,0),(151,159,4.9),(152,191,6.6),(144,221,6.7),(134,252,6.7),(132,282,6.9),(140,319,5.2),(138,342,4.8),(122,382,3)],'4D0E16')
    seam = (1-ease(4.1,5.8,abs(row-419)))*ease(.809,.837,front)
    col = tint(col,'591317',seam)
    # Warm strokes part around the crown and flow into the nape.
    back = np.where(front<-.02,abs(x),2000)
    curve(col,back,row,[(7,44,0),(39,60,4.8),(69,97,4),(84,138,0)],'FC8D40',.46)
    curve(col,back,row,[(21,75,0),(62,96,3.2),(88,131,0)],'F99048',.53)
    curve(col,back,row,[(125,272,0),(131,314,5),(126,355,6),(96,386,0)],'8D2D17',.61)
    return col


def cranium(row,q,smiling=1):
    _,rx,back,temple,fore,depth,width = row
    row = row[0]
    x = rx*sin(q)*(1+.044*exp(-((row-405)/62)**2))
    f = cos(q)
    if f<0:
        z = temple+(temple-back)*f
    else:
        z = temple+(fore-temple)*f**1.04
        projection = 1-ease(.38,1.21,abs(x)/width)
        z += (depth+.071*ease(282,340,row)*(1-ease(434,493,row)))*projection
        # Plane in the orbit, tuck just below the brow, then round the chops.
        z -= .018*exp(-((abs(x)-83)/57)**2-((row-222)/49)**2)
        z += .040*exp(-((abs(x)-83)/46)**2-((row-397)/51)**2)
        z += .057*exp(-((abs(x)-57)/72)**2-((row-459)/37)**2)
        z -= .011*exp(-(x/14)**2-((row-413)/29)**2)
    y = height(row)
    y += .058*(1-exp(-(x/25)**2))*exp(-((row-28)/52)**2)
    y -= .054*ease(460,488,row)
    y += .019*exp(-((row-389)/57)**2)*ease(.2,.8,f)
    y -= smiling*smile(x,row)/SY*ease(.36,.70,f)
    return np.array([x/SX,y,z])


def open_jaw(position,weight):
    # Rotate the jaw around its hinge below the ear. The leading edge
    # follows a shallow arc back as well as down.
    x,y,z = position
    hinge_y,hinge_z = height(337),.232
    a = .36*weight
    d,h = z-hinge_z,y-hinge_y
    return np.array([x,hinge_y+h*cos(a)-d*sin(a),hinge_z+h*sin(a)+d*cos(a)])


def yawn_jaw(data, q, corner):
    # During a deep yawn the upper flews lift and the commissure
    # slides back. Turn the chin around the hinge below the cheek.
    row = data[0]
    point = cranium(data,q,.12)
    side = ease(.35,1.03,corner)*(1-ease(1.03,1.85,corner))
    point[2] -= .135*side*ease(300,416,row)*(1-ease(422,465,row))
    if row<=416:
        point[1] += .044*ease(326,416,row)*(1-ease(.37,.98,corner))
        return point
    taper = max(0,1-corner**3.55)**.72
    turn = .753*(taper+(1-taper)*ease(422,480,row))
    x,y,z = point
    dy,dz = y-1.76,z-.35
    return np.array([x*(1-.134*taper),1.76+dy*cos(turn)-dz*sin(turn),
                     .35+dy*sin(turn)+dz*cos(turn)])


def oral_paint(u,v):
    edge = abs(2*u-1)
    col = tint(rgb('471322'),'A63042',.81*ease(.16,.85,v)*(1-ease(.52,1,edge)))
    # The auburn fold stays under the tongue as the jaw drops,
    # including during the first moments of a yawn.
    rose = 1-ease(.92,1.02,spot(u,v,.50,.93,.303,.339))
    col = tint(col,'AE394C',rose)
    col = tint(col,'D35560',.47*rose*ease(.61,.95,v))
    col = tint(col,'83273A',rose*.47*(1-ease(.004,.025,abs(u-.49)))*(1-ease(.72,.90,v)))
    return tint(col,'53141E',np.maximum(1-ease(.08,.2,v),ease(.83,.94,v)))


def head_and_mouth(atlas,material):
    atlas.paint('Head',color_head)
    atlas.paint('Mouth',oral_paint)
    atlas.paint('Chin','B96536')
    face = Surface('Head',atlas)
    n = 96
    half = 12
    lip_row = list(SKULL[:,0]).index(416)
    rings, opened, tense, wide = [], [], [], []
    slot = range(n//2-half,n//2+half)
    uv_rows = (SKULL[:,0]-SKULL[0,0])/(SKULL[-1,0]-SKULL[0,0])
    for j,data in enumerate(SKULL):
        ring = []
        for k in range(n):
            q = angle(k/n)
            pos = cranium(data,q)
            ring.append(face.point(pos))
            # The sides of the mouth are still shared along the cheek.
            corner = abs(k-n//2)/half
            taper = max(0,1-corner**2)**.65
            gain = 0 if j<=lip_row else taper+(1-taper)*ease(422,467,data[0])*.92
            # The jaw rounds out below the tongue as the flews part.
            jaw = cranium(data,q,.61-(.44*taper if j>lip_row else 0))
            opened.append(open_jaw(jaw,gain))
            wide.append(yawn_jaw(data,q,corner))
            # Fur between the eyes bunches slightly, tilting the brows
            # down at the nose. The orbit itself stays fixed.
            puff = cranium(data,q,.16)
            radius = abs(pos[0])*SX
            brow = exp(-((data[0]-108)/42)**2)*ease(.40,.74,cos(q))
            if data[0]<164:
                puff[1] += (.031-.096*exp(-((radius-51)/43)**2))*brow
            # Let both lip corners drop while keeping the jaw hinge
            # and the nose bridge on their original contact guides.
            pout = exp(-((data[0]-420)/43)**2)*ease(.53,.86,cos(q))
            puff[1] -= .052*pout*ease(0,85,radius)
            tense.append(puff)
        rings.append(ring)
        if not j:
            continue
        for k in range(n):
            if j==lip_row+1 and k in slot:
                continue
            l = (k+1)%n
            u,t,v,w = k/n,(k+1)/n,uv_rows[j-1],uv_rows[j]
            face.face([rings[-2][k],ring[k],ring[l],rings[-2][l]],[(u,v),(u,w),(t,w),(t,v)])
    for end in [False,True]:
        cap = face.cap(rings[-1 if end else 0],end,tile='Chin' if end else None)
        opened.append(open_jaw(face.points[cap],.8 if end else 0))
        tense.append(face.points[cap])
        wide.append(np.mean([wide[i] for i in rings[-1 if end else 0]],axis=0))
    head = face.mesh(material)
    shape(head,'Open',opened)
    shape(head,'Frown',tense)
    shape(head,'Yawn',np.array(face.points)+np.array(wide)-opened)

    lining = Surface('Mouth',atlas)
    opened_lip, tense_lip, wide_lip = [], [], []
    rows = (0,.105,.31,.61,.88,1)
    # Fold the pink lining underneath the two banks when the dog smiles.
    closed = (0,.463,.49,.51,.537,1)
    for i in range(2*half+1):
        edge = 1-abs(i-half)/half
        k = n//2-half+i
        a,b = rings[lip_row][k],rings[lip_row+1][k]
        for v,u in zip(rows,closed):
            point = mix(np.array(face.points[a]),np.array(face.points[b]),u)
            point[2] -= .011*sin(pi*v)*ease(0,.52,edge)
            open_point = mix(opened[a],opened[b],v)
            open_point[2] -= .065*sin(pi*v)*ease(0,.75,edge)
            lining.point(point)
            opened_lip.append(open_point)
            deep = mix(wide[a],wide[b],v)
            deep[2] -= .117*sin(pi*v)*ease(0,.73,edge)
            wide_lip.append(point+deep-open_point)
            tense_lip.append(mix(tense[a],tense[b],u))
        if not i:
            continue
        for j,(top,bottom) in enumerate(zip(rows,rows[1:])):
            a = (i-1)*len(rows)+j
            u,v = (i-1)/(2*half),i/(2*half)
            lining.face([a,a+1,a+1+len(rows),a+len(rows)],[(u,top),(u,bottom),(v,bottom),(v,top)])
    mouth = lining.mesh(material)
    shape(mouth,'Open',opened_lip)
    shape(mouth,'Frown',tense_lip)
    shape(mouth,'Yawn',wide_lip)
    head.data.calc_loop_triangles()
    depth = BVHTree.FromPolygons([v.co for v in head.data.vertices],
                                 [t.vertices[:] for t in head.data.loop_triangles],all_triangles=True)
    return head,mouth,depth,face.points[rings[lip_row][n//2]]


NOSE = np.array([[307,7,.794,.022],[309,22,.816,.038],[313,35,.837,.051],[321,52,.850,.073],
                 [333,60,.858,.087],[349,61,.861,.090],[362,55,.862,.083],
                 [377,42,.862,.073],[387,24,.857,.059],[391,8,.851,.038]])


def nose(atlas,material):
    def paint(u,v):
        row = 307+84*v
        q = (u-.5)*tau
        x = np.sin(q)*np.interp(row,NOSE[:,0],NOSE[:,1])
        front = np.cos(q)
        val = ease(.04,.57,front)*ease(401,350,row)
        col = tint(rgb('4A0D14'),'9B2B22', val)
        col = tint(col,'BA432B', .39*ease(.3,.9,front)*np.exp(-((row-332)/26)**2-((x+19)/35)**2))
        nostril = spot(abs(x),row,32,365,13,21,.46)
        col = tint(col,'420E15',(1-ease(.94,1.09,nostril))*ease(.05,.48,front))
        col = tint(col,'EA8355',.32*(1-ease(.25,1.1,spot(x,row,-17,326,23,3.1,-.077)))*ease(.45,.72,front))
        col = tint(col,'F99A66',.84*(1-ease(.45,1.1,spot(x,row,-35,331,6,3,-.36)))*ease(.40,.73,front))
        return tint(col,'460E15',1-ease(.3,.55,front)*ease(313,322,row)*ease(388,383,row))

    atlas.paint('Nose',paint)
    surface = Surface('Nose',atlas)
    sniff = []
    rings = []
    for j,(row,r,depth,rr) in enumerate(NOSE):
        ring = []
        for k in range(24):
            q = tau*(k/24-.5)
            x = .998*r*sin(q)
            wing = exp(-((abs(x)-34)/15)**2-((row-361)/19)**2)
            y = height(row-7)
            z = .066+depth+rr*cos(q)-.022*wing*max(cos(q),0)
            ring.append(surface.point((x/SX,y,z)))
            sniff.append((x/SX*(1+.086*wing),y+.006*wing,z+.009*cos(q)))
        rings.append(ring)
        if j:
            surface.band(rings[-2],ring,(NOSE[j-1,0]-307)/84,(row-307)/84)
    for end in [False,True]:
        index = surface.cap(rings[-1 if end else 0],end)
        sniff.append(surface.points[index])
    ob = surface.mesh(material)
    shape(ob,'Sniff',sniff)
    return ob


def tongue(atlas,material):
    def paint(u,v):
        x = abs(u-.5)
        col = tint(rgb('C4485B'),'F8868A',ease(.04,.41,v)*ease(.43,.19,x))
        col = tint(col,'FFAEA1',.60*ease(.56,.95,v)*ease(.38,.17,x))
        return tint(col,'CA4655',ease(.11,.39,v)*(1-ease(.60,.87,v))*(1-ease(.004,.023,x)))

    atlas.paint('Tongue',paint)
    obj = Surface('Tongue',atlas)
    # Tongue stations run from the root to the rounded leading edge.
    # A yawn spreads across the lower jaw, then curls up at the tip.
    # To lick the nose it first clears the flews, then turns upward.
    yawn = [
        (1.481,.610,.059),(1.473,.710,.078),(1.454,.742,.101),
        (1.425,.765,.114),(1.392,.778,.124),(1.343,.786,.133),
        (1.291,.791,.137),(1.246,.797,.142),(1.204,.806,.143),
        (1.176,.819,.139),(1.159,.842,.122),(1.165,.868,.099),
        (1.179,.884,.082),(1.199,.893,.044),(1.207,.895,.012)]
    reach = [
        (1.522,.780,.030),(1.520,.823,.046),(1.512,.867,.054),
        (1.500,.900,.061),(1.490,.928,.068),(1.482,.952,.074),
        (1.479,.973,.081),(1.481,.996,.087),(1.487,1.024,.092),
        (1.496,1.049,.095),(1.504,1.074,.094),(1.511,1.096,.083),
        (1.516,1.114,.063),(1.519,1.128,.038),(1.520,1.133,.012)]
    nose = [
        (1.522,.780,.030),(1.520,.823,.045),(1.514,.863,.054),
        (1.507,.901,.067),(1.502,.937,.076),(1.503,.973,.082),
        (1.514,1.004,.086),(1.535,1.025,.093),(1.570,1.040,.098),
        (1.618,1.046,.104),(1.670,1.045,.104),(1.724,1.041,.095),
        (1.767,1.034,.075),(1.794,1.021,.047),(1.804,1.012,.017)]
    def station(path,j):
        y,z,r = path[j]
        a,b = path[max(j-1,0)],path[min(j+1,len(path)-1)]
        tangent = np.arctan2(b[0]-a[0],b[1]-a[1])
        return y,z,r,cos(tangent),sin(tangent)

    rings = []
    keys = {key:[] for key in ('Loll','Yawn','Lift','Reach','Lick')}
    for i in range(len(yawn)):
        t = i/(len(yawn)-1)
        width = np.interp(t,[0,.22,.41,.60,.76,.86,.95,1],[.031,.045,.057,.062,.063,.057,.041,.014])
        yaw = station(yawn,i)
        tip = station(reach,i)
        curl = station(nose,i)
        ring = []
        for k in range(20):
            q = tau*(k/20-.5)
            x = width*sin(q)
            thick = .013*cos(q)*(.98-.47*ease(.83,1,t))
            cupping = .006*sin(q)**2-.004*exp(-(x/.017)**2)
            rest = np.array([x*.69,height(431)+thick,.575+.097*t])
            ring.append(obj.point(rest))
            a = .94*ease(.24,.89,t)
            sag = .137*t*t+.04*ease(.47,.93,t)
            keys['Loll'].append((x+.014*t*t,height(425)-sag+thick*cos(a)+cupping,
                                 .707+.353*t-.042*t**3+thick*sin(a)))
            # Lift the tip past the lower lip before draping it over the jaw.
            keys['Lift'].append(rest+[0,.090*ease(.15,.89,t),.013*t])
            for name,frame,side,bulk in [('Yawn',yaw,0,1.51),('Reach',tip,-.028,1),('Lick',curl,.083,1.03)]:
                y,z,r,c,s = frame
                normal = bulk*(thick+cupping*ease(.01,.06,r))
                keys[name].append((r*sin(q)+side*ease(.28,1,t),y+normal*c,z-normal*s))
        rings.append(ring)
        if i:
            obj.band(rings[-2],ring,(i-1)/(len(yawn)-1),t)
    for end in (False,True):
        ring = rings[-1 if end else 0]
        obj.cap(ring,end)
        for data in keys.values():
            data.append(np.mean([data[k] for k in ring],axis=0))
    ob = obj.mesh(material)
    for name,data in keys.items():
        shape(ob,name,data)
    return ob


def eye(atlas,material,iris_material,depth,side):
    """Join the tintable hazel ring to the sclera and pupil at shared borders.

    Every key samples the new corneal cap on the actual skull triangles,
    including the eight combined gaze, dilation and eyelid controls.
    """
    sign = 1 if side=='L' else -1
    n = 48
    cx = sign*80
    cy = 224+(5 if sign==1 else -3)

    def paint(u,v):
        x,y = (u-.5)*2,(v-.5)*2
        r = np.hypot(x,y)
        col = tint(rgb('FFE4BE'),'E8B475',.46*ease(-.51,-.81,y))
        rim = .818+.110*y
        col = tint(col,'500D14',ease(rim-.018,rim+.004,r))
        col = tint(col,'40100E',1-ease(.5,.54,r))
        # Keep the portrait's single cream catchlight close to the nose.
        # A low amber crescent curves around the pupil with the iris.
        amber = ease(.26,.425,r)*(1-ease(.435,.491,r))*ease(.108,.37,y)
        col = tint(col,'C35B2A',.38*amber)
        glint = spot(x,y,-.137*sign,-.212,.207,.142)
        col = tint(col,'FFE3AD',.22*(1-ease(.98,1.4,glint)))
        col = tint(col,'FFFBE6',1-ease(.87,1.04,glint))
        return col

    atlas.paint('Eye.'+side,paint)
    atlas.paint('Iris.'+side,'722518')
    atlas.paint('Lash.'+side,'4B1118')
    surface = Surface('Eye.'+side,atlas)
    annulus = Surface('Iris.'+side,atlas)
    # The sclera spans from the orbital rim to the iris. Build its two
    # intermediate loops between the moving bounds so inward glances
    # cannot fold one loop over the next.
    profile = [1.,.853,.738,.613,.492,.344,.177,0.]
    # The upper lashes share the rim. Their sweep follows both the
    # eye-size and the blink, instead of leaving a second line behind.
    wing = {36+i*sign:pair for i,pair in enumerate([
        (.1,1.2),(.3,1.2),(.55,1.4),(.7,1.6),(.95,1.2),(1.4,.4),
        (2,-1.1),(3.6,-2.1),(9.6,.5),(16.7,13.9),(10.6,6.2),(3.4,5.1)])}
    lower = {12-i*sign:pair for i,pair in enumerate([
        (0,2.5),(.4,2.8),(1,3.1),(2,3.6),(3.7,5.6),(5.4,7.1),(7.9,8.9)])}

    def position(layer,k,key):
        c,s = cos(tau*k/n),sin(tau*k/n)
        radius = 1.22 if key=='EyeSize' else 1
        dilation = 1.114 if key=='Dilate' else .818 if key=='Constrict' else 1
        dx = -5 if key=='LookLeft' else 5 if key=='LookRight' else 0
        dy = -5 if key=='LookUp' else 5 if key=='LookDown' else 0
        ox = 41*c*(1+.05*s)
        oy = 74*s*(1-.15*max(0,s)**4)
        # Tall, slightly inward-looking eyes and a broad pale outer edge.
        px = -14.5*sign+dx+23.9*c*dilation
        py = 12+dy+43.3*s*dilation
        if layer<=3:
            t = (0,.206,.62,1)[max(0,layer)]
            x = ox*(1-t)+px*t
            y = oy*(1-t)+py*t
            if layer==-1:
                x += sign*wing[k][0]
                y -= wing[k][1]
        else:
            inner = (0,0,0,1,.809,.58,.29,0)[layer]
            x = -14.5*sign+dx+23.9*c*dilation*inner
            y = 12+dy+43.3*s*dilation*inner
        # The lower lash hugs the eyelid during a glance and recedes
        # entirely into the lid as the eye closes.
        if layer==-2:
            x += sign*lower[k][0]
            y += lower[k][1]
        x = cx+x*radius
        y = cy+y*radius+sign*(x-cx)*.025
        if key=='Blink':
            y = cy+15-7*(1-((x-cx)/39)**2)+.009*(y-cy)
            if layer==-1:
                y -= wing[k][1]*.46
            elif layer==-2:
                y += .1
        normal = depth.ray_cast((x/SX,-2,height(y)),(0,1,0))[0]
        assert normal is not None
        distance = profile[max(0,layer)]
        bulge = .054*(1-distance**2)
        bulge -= .014*np.clip((sign*(x-cx)+11)/24,-1,1)*ease(0,3,layer)
        offset = .0055 if layer==0 else .006
        if layer==-1:
            offset += .020*ease(1.4,13,wing[k][0])
        if key=='Blink':
            bulge *= .33
        return (x/SX,height(y),-normal.y+offset+bulge)

    def disk(layer,k):
        q = tau*k/n
        radius = .482*profile[layer]
        return (.5+radius*cos(q),.5+radius*sin(q))

    result = []
    for part,is_iris in [(surface,False),(annulus,True)]:
        layers = [3,4] if is_iris else [0,1,2,3,4,5,6,7]
        ids = [(j,k) for j in layers for k in range(1 if j==7 else n)]
        if not is_iris:
            ids.extend([(-1,k) for k in wing]+[(-2,k) for k in lower])
        lookup = {(j,k):part.point(position(j,k,'')) for j,k in ids}
        for j in layers[:-1]:
            if not is_iris and j==3:
                continue
            for k in range(n):
                l = (k+1)%n
                corners = [(j,k),(j+1,k),(j+1,l),(j,l)] if j!=6 else [(j,k),(7,0),(j,l)]
                if is_iris:
                    # Use the full colour swatch independent of eye size.
                    tex = [(k/n,0),(k/n,1),((k+1)/n,1),((k+1)/n,0)]
                else:
                    tex = [disk(*key) for key in corners]
                part.face([lookup[key] for key in corners],tex)
        if not is_iris:
            for i,(k,l) in enumerate(zip(wing,list(wing)[1:])):
                corners = [(-1,k),(0,k),(0,l),(-1,l)]
                a,b = i/(len(wing)-1),(i+1)/(len(wing)-1)
                part.face([lookup[key] for key in corners],[(a,0),(a,1),(b,1),(b,0)],
                          'Lash.'+side,reverse=sign<0)
            for i,(k,l) in enumerate(zip(lower,list(lower)[1:])):
                corners = [(-2,k),(0,k),(0,l),(-2,l)]
                a,b = i/(len(lower)-1),(i+1)/(len(lower)-1)
                part.face([lookup[key] for key in corners],[(a,0),(a,1),(b,1),(b,0)],
                          'Lash.'+side,reverse=sign>0)
        ob = part.mesh(iris_material if is_iris else material)
        for key in ['Blink','LookLeft','LookRight','LookUp','LookDown','Dilate','Constrict','EyeSize']:
            shape(ob,key,[position(j,k,key) for j,k in ids],signed=key=='EyeSize')
        result.append(ob)
    return result
