"""Low-set, three-joint pendant ears with long waves of silky feathering."""
from math import cos, exp, sin, tau

import numpy as np

from .face import height as face_height
from .surface import Surface, curve, ease, rgb, shape, tint


# Row, inside/outside extent, depth of pinna, curl thickness.
RIBBON = np.array([
    (103,106,135,.274,.049), (117,105,169,.281,.121), (143,112,190,.295,.167),
    (174,119,197,.308,.186), (206,125,221,.310,.201), (243,128,239,.314,.211),
    (278,133,241,.315,.211), (307,127,232,.312,.202), (337,117,253,.307,.204),
    (371,110,288,.291,.218), (408,102,303,.273,.228), (448, 87,297,.264,.220),
    (476, 82,290,.256,.211), (507, 76,312,.251,.214), (551, 87,349,.245,.213),
    (582,101,357,.242,.211), (603, 96,353,.243,.210), (630, 88,329,.249,.204),
    (653, 91,324,.254,.185), (676,106,316,.263,.155), (697,127,297,.273,.127),
    (707,141,270,.284,.109), (720,158,260,.294,.091), (734,183,230,.308,.059),
    (738,192,226,.321,.039),(740,200,215,.323,.022)],float)


def paint(u,v,sign):
    # The lock follows the outer face of the ear all the way to its tip.
    q = sign*(u-.5)*tau
    x = q/tau*600
    row = 103+637*v
    glow = .41+.29*np.cos(q+.45*sign)+.26*np.exp(-((row-407)/240)**2)
    col = tint(rgb('9B381B'),'DC5C1E',glow)
    shade = ease(-1.21,-1.84,q)*(1-ease(563,722,row))
    col = tint(col,'782D20',.31*shade)
    # Give the painted ribbons a broad reflected edge on their sunny side.
    for phase,alpha in [(0,1),(235,.89),(-330,.9)]:
        line = x-phase
        curve(col,line,row,[(42,180,0),(33,209,6.3),(16,229,8.8),(-7,249,10.5),
                            (-27,270,11.4),(-34,292,11.7),(-28,312,11.6),(-13,331,11.5),
                            (11,352,11.1),(29,373,9.8),(41,396,9.6),(45,420,9.2),
                            (42,443,9.1),(30,462,9.2),(9,480,9.2),(-12,500,8.6),
                            (-21,521,6.9),(-26,541,6.8),(-26,559,6.7),(-22,574,6.9),
                            (-11,590,7.1),(3,607,7.1),(16,623,7.2),
                            (26,643,6.1),(34,660,5.1),(38,671,4.0),(39,684,3.2),(28,705,0)],'4C0D17',alpha,1.27)
        curve(col,line,row,[(27,184,0),(46,241,4.4),(38,293,7),(15,334,0)],'F68536',.32,2.8)
        curve(col,line,row,[(-11,391,0),(-7,436,5.5),(19,489,5.4),(29,512,0)],'F68135',.27,2)
        curve(col,line,row,[(43,515,0),(58,546,6.2),(59,581,4),(53,601,0)],'F88838',.33,2)
    # A second, looser wave travels down the outer face in profile.
    curve(col,x,row,[(147,187,0),(161,230,3.8),(173,280,4.5),(160,331,4),
                     (128,411,5.9),(128,457,5.1),(155,526,4.5),(175,575,3),
                     (171,614,2.1),(146,662,0)],'7C2419',.76,2.5)
    curve(col,x,row,[(144,255,0),(149,283,3.1),(138,343,4),(106,405,0)],'F8964B',.58,2.5)
    curve(col,x,row,[(145,415,0),(150,454,5.2),(170,493,3),(186,512,0)],'F1843B',.66,2.4)
    for path in [[(-89,186,0),(-104,230,3.5),(-98,289,4),(-78,320,0)],
                 [(111,307,0),(103,341,2.8),(89,364,5),(87,389,0)],
                 [(-78,490,0),(-96,509,4.4),(-127,544,0)],
                 [(70,548,0),(87,574,4.4),(106,603,5.3),(121,632,7.1),(163,660,0)],
                 [(75,619,0),(81,636,4.5),(93,654,6.1),(105,674,7.3),(131,692,0)],
                 [(-62,622,0),(-85,647,4.6),(-115,675,7.3),(-148,699,0)]]:
        curve(col,x,row,path,'561017',.95,1.6)
    return col


# Unloaded contour in front view. The ear starts at the stop, swells
# into three loose waves and curls round the outside of the forefoot.
# These locks settle over one another as the dog lowers its head.
PENDANT = np.array([
    (103,125,165,.24,.054), (117,132,224,.26,.142), (143,141,263,.28,.172),
    (174,149,247,.29,.193), (206,143,281,.30,.197), (243,141,297,.31,.208),
    (278,155,294,.33,.216), (307,144,302,.35,.214), (337,132,369,.37,.217),
    (371,115,404,.39,.224), (408,107,427,.36,.233), (448,127,414,.33,.231),
    (476,144,420,.30,.235), (507,112,464,.28,.234), (551, 99,482,.27,.238),
    (582, 95,489,.26,.244), (603, 76,485,.27,.246), (630, 71,476,.27,.243),
    (653, 78,456,.29,.237), (676, 96,434,.30,.227), (697,129,409,.31,.202),
    (707,144,389,.32,.182), (720,161,362,.33,.152), (734,209,313,.34,.101),
    (738,235,290,.35,.053),(740,251,274,.35,.026)],float)


def lock(row,inside,outside,center,radius,sign,q,y):
    # Longitudinal grooves part the silk either side of each brush stroke.
    swirl = sign*q-.22*sin(.023*(row-204))
    relief = -.057*cos(5*swirl)+.033*cos(3*swirl+.019*row)
    r = (outside-inside)/2
    x = sign*(inside+r)+r*sin(q)*(1+.012*cos(4*q+.022*row))
    z = center+radius*cos(q)*(1+relief)
    y += .020*sin(4*swirl+.008*row)*exp(-((row-614)/79)**2)
    x += .015*sign*r*cos(.019*row+sign*.85)
    return np.array([x/476,y,z])


def subdivide(profile):
    # A Catmull–Rom midpoint keeps the broad waves curved between
    # successive crests without adding an extra row at each end cap.
    out = [profile[0]]
    for i in range(len(profile)-1):
        left,right = profile[i:i+2]
        if 1<=i<len(profile)-3:
            mid = .5625*(left+right)-.0625*(profile[i-1]+profile[i+2])
            mid[0] = .5*(left[0]+right[0])
            out.append(mid)
        out.append(right)
    return np.array(out)


def ear(atlas,material,side):
    sign = 1 if side=='L' else -1
    surface = Surface('Ear.'+side,atlas)
    atlas.paint(surface.name,lambda u,v:paint(u,v,sign))
    rings,tucked,soft,parted = [],[],[],[]
    long,short = subdivide(PENDANT),subdivide(RIBBON)
    for j,data in enumerate(long):
        row = data[0]
        join = ease(103,249,row)
        fold = ease(265,443,row)
        tip = ease(448,633,row)
        w = {'Head':1-join,'Ear.'+side:join*(1-fold),'EarFold.'+side:fold*(1-tip),'EarTip.'+side:tip}
        ring = []
        for k in range(24):
            q = tau*(k/24-.5)
            drop = (row-103)/637
            height = face_height(103)-2.288*drop
            p = lock(*data,sign,q,height)
            crest = ease(110,174,row)*(1-ease(249,390,row))
            spread = ease(117,301,row)*(1-ease(590,738,row))
            p[0] += .099*sign*crest*(.73+.27*sign*sin(q))
            p[0] += .069*sign*spread*(.39+.61*sign*sin(q))
            p[2] += spread*(.174*cos(q)-.126)-.230*ease(205,409,row)-.217*ease(580,734,row)
            p[2] -= .149*ease(369,550,row)*(1-sign*sin(q)*(1-ease(622,740,row)))
            p[1] -= .047*ease(440,613,row)*(1-ease(631,737,row))*ease(.12,.98,cos(q))
            p[0] += .064*sign*spread*(1-ease(-.4,.7,cos(q)))
            p[1] -= .083*ease(502,735,row)
            # Two shallow notches separate three rounded lobes at the
            # loose end of each ear. Keep the terminal ring planar.
            fringe = ease(538,692,row)
            a = abs(p[0])
            p[1] += .065*exp(-((a-.866)/.047)**2)*fringe
            p[1] += .061*exp(-((a-.308)/.041)**2)*fringe
            p[1] -= .026*ease(675,734,row)
            ring.append(surface.point(p,w))
            # Leave the rim of a large eye clear without moving the tips
            # or widening the outside of the ear.
            opening = ease(105,146,row)*(1-ease(396,493,row))*(1-ease(.46,.74,abs(p[0])))
            parted.append(p+np.array([.11*sign,0,-.091])*opening)
            r,a,b,z,thick = short[j]
            repose = lock(r,1.25*a,1.29*b,z,thick*1.16,sign,q,2.72-row/482)
            repose[0] += .091*sign*exp(-((row-451)/116)**2)*(.5-.5*sign*sin(q))
            tucked.append(repose)
            # Flatten the piled feathering, leaving the root entirely free.
            gather = ease(213,710,row)
            soft.append(p+np.array([.046*sign,.214,.068])*gather)
        rings.append(ring)
        if j:
            surface.band(rings[-2],ring,(long[j-1,0]-103)/637,(row-103)/637)
    for end in (False,True):
        ring = rings[-1 if end else 0]
        surface.cap(ring,end)
        for key in (tucked,soft,parted):
            key.append(np.mean([key[k] for k in ring],axis=0))
    ob = surface.mesh(material)
    shape(ob,'Tuck',tucked)
    shape(ob,'Part',parted)
    shape(ob,'Drape',soft,signed=True)
    return ob
