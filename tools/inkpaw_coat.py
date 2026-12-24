"""Pose-space sculpt for InkPaw's folded coat.

Each reference is a set of 3x4 skin matrices in a horizontal frame from
pelvis to neck, with Y up and the desk at .02. Sculpt on the welded body
before separating the UV panels, then invert the weighted skin per vertex.

The fixed reference frames in inkpaw_rest_poses.json are modelling inputs,
not an animation. Each row-major block maps bind coordinates in the Y-up
runtime to the reference frame. X is perpendicular to the spine, positive
Z runs from pelvis to neck, and the origin is directly below the pelvis.
Updating a sculpt requires the skin matrices at its reference pose only.
The runtime still computes the full IK trajectory and the incoming weights.
"""
import json
from pathlib import Path
from typing import NamedTuple

import numpy as np


def ease(a,b,t):
    u=np.clip((t-a)/(b-a),0,1)
    return u*u*(3-2*u)


class Stance(NamedTuple):
    # Chest and haunch are width ratios. The lengths are in rig units.
    chest: float
    haunch: float
    rib_rise: float
    nape_rise: float
    inset: float
    arm: float

    def rig(self):
        return dict(chest=self.chest, ribs=self.rib_rise, neck=self.nape_rise, inset=self.inset)


# Follow the silhouette *inside* the halo. The long coats need space for
# their shoulder locks. A Rex carries most of the extra height in its neck.
STANCES = {
    # Rounded jowls and high, broad breasts
    'inkpaw':    Stance(1.085, .885, .119, .010, .009, .018),
    'orange':    Stance(1.077, .907, .121, .009, .008, .012),
    'grey':      Stance(1.069, .910, .116, .012, .007, .011),
    'golden':    Stance(1.063, .901, .123, .009, .008, .013),
    'shaded':    Stance(1.064, .904, .120, .013, .009, .016),
    'silver':    Stance(1.066, .898, .125, .011, .008, .015),
    # Upright, close forelegs with a tapered waist
    'black':     Stance(1.030, .875, .142, .024, .014, .021),
    'white':     Stance(1.005, .879, .140, .033, .018, .027),
    'tuxedo':    Stance(1.010, .873, .145, .025, .019, .026),
    'calico':    Stance( .992, .878, .138, .022, .013, .021),
    'lihua':     Stance(1.011, .882, .139, .022, .013, .021),
    'siamese':   Stance( .961, .860, .138, .045, .020, .029),
    'devon':     Stance( .932, .840, .136, .044, .020, .029),
    # Full mantles and plumes
    'ragdoll':   Stance(1.054, .896, .132, .004, .010, .016),
    'maine':     Stance(1.050, .900, .141, .003, .009, .014),
    # Stocky cats with a low, continuous cheek ruff
    'linuBrown': Stance(1.061, .907, .125, .002, .010, .016),
    'linuGold':  Stance(1.088, .917, .124, .002, .012, .020),
}


def seated_coat(body, breed):
    """Fit both banks of each seam together in the planted pose.

    Rebuild Sit from the undeformed template for every breed. The dog
    uses its own stance and shares only the neutral, welded topology.
    """
    stance = STANCES[breed]
    mesh = body.data
    points = np.array([v.co[:] for v in mesh.vertices])[:, [0,2,1]]*[1,1,-1]
    fore = np.zeros(len(points))
    for face, panel in zip(mesh.polygons, mesh.attributes['coat_panel'].data):
        if panel.value in (1, 2):
            fore[list(face.vertices)] = -1 if panel.value == 1 else 1
    support = (fore != 0)*(1-ease(.72, .96, points[:,1]))
    pairs = np.array([e.vertices[:] for e in mesh.edges])
    edges = np.concatenate((pairs, pairs[:,::-1])).T

    def seated(posed, name):
        out = contour(posed, edges, support, name)
        x, y, z = out.T.copy()
        # Round the lower outline towards the hock, carrying some of the
        # displaced fur fore and aft instead of flattening the thigh.
        side = ease(.10,.59,abs(x+.018))
        leg = 1-support
        thigh = leg*(.75+.25*ease(0,.07,y))*(1-ease(.78,1.30,y))*(1-ease(.49,.79,z))
        tuck = (1-stance.haunch)*thigh*(.75+.25*side)
        # The broadest part sits low, on the folded hock. The upper
        # thigh stays close to the ribs instead of sticking out sideways.
        cushion = .093*np.exp(-((y-.36)/.285)**2)*side*thigh
        # The slender cats carry a little fur above the planted heels,
        # fading into the narrow waist before it reaches the tail root.
        lean = 1-ease(.845,.903,stance.haunch)
        cushion += .067*lean*np.exp(-((y-.36)/.274)**2)*side*thigh*ease(-.26,.12,z)
        cushion += .044*ease(.35,.59,abs(x))*np.exp(-((y-.29)/.212)**2)*thigh*ease(-.16,.19,z)
        out[:,0] += (x+.018)*(cushion-tuck)
        out[:,2] += (z-.15)*tuck*.40
        hock = ease(.12,.42,abs(x))*(1-ease(.66,1.13,y))*ease(.034,.26,y)
        relax(out, edges, thigh*hock, 2)
        # A smooth drop from the neckband over the shoulder. The breast
        # keeps its round front as the two forelegs descend on either side.
        bib = ease(.67,1.08,y)*(1-ease(1.31,1.55,y))
        puff = .034 if breed in ('inkpaw','grey','golden','shaded','linuBrown') else .010
        out[:,0] += x*(stance.chest-1+puff)*bib
        out[:,2] += .034*ease(.32,.77,z)*bib
        across, height, depth = points.T
        if breed == 'inkpaw':
            # Continue the padded bib into the space between the elbows.
            # Work from the unposed rings, clear of the forearm panels.
            sternum = (1-ease(.045,.242,abs(across+.018)))*ease(-.11,.07,depth)
            out[:,2] += .083*sternum*np.exp(-((height-.751)/.119)**2)*(1-support)

        # Blend the folded thigh into the ribcage below the shoulder.
        # Keep the scapula free to roll and the planted hocks still.
        flank = ease(.29, .51, abs(across+.018))*(1-ease(-.25, -.09, depth))
        flank *= ease(.85, .977, height)
        crest = flank*np.exp(-((height-.988)/.133)**2)
        corner = ease(.301, .45, -depth)
        out[:,0] += np.sign(across)*(.044*flank*np.exp(-((height-1.09)/.105)**2)
                                     - .061*crest*corner)
        out[:,2] += .034*crest*corner

        # Give the outer arm a little clearance at the inner crease.
        sleeve_root = (fore != 0)*ease(.704,.842,height)*(1-ease(.88,1.09,height))
        seam = sleeve_root*(1-ease(-.226,-.09,depth))
        out[:,2] += .033*seam
        out[:,0] -= .011*fore*seam
        if breed == 'devon':
            # Keep the top of the folded leg clear of the narrow shoulder.
            fold = np.exp(-((height-.983)/.092)**2-((depth+.382)/.084)**2)
            fold *= ease(.37,.45,abs(across+.018))*(1-ease(.49,.556,abs(across+.018)))
            out[:,0] += .064*np.sign(across)*fold

        # Let the soft underside bridge the hocks. Leave the soles
        # and the tail root outside the shaping region.
        pad = (1-ease(.205, .39, abs(x+.018)))*(1-ease(.205, .405, y))
        pad *= (1-ease(.135, .33, abs(z-.015)))*(1-support)
        out[:,1] += .81*pad*(.098-y)

        # Ease the fur tucked behind each foreleg. Leave the centre
        # of the chest full and keep both wrists on their own panels.
        hollow = (fore == 0)*ease(.315, .48, height)*(1-ease(.688, .819, height))
        hollow *= ease(.043, .115, abs(across+.020))*(1-ease(.20, .31, abs(across+.020)))
        out[:,2] -= .063*hollow*ease(-.09, .025, depth)

        # Draw the arms in above the anchored carpi. Leave every toe,
        # its plantar outline and the contact marker to the wrist solver.
        sleeve = ease(.145,.235,height)*(1-ease(.285,.57,height))
        out[:,0] -= fore*stance.arm*sleeve
        out[:,0] -= .024*ease(.25,.68,height)*support
        # Carry the lower arm past the elbow in a single arc. Round
        # the advancing edge first and taper it above the toe panel.
        plane = ease(.06,.31,points[:,2])
        line = ease(.123,.32,height)*(1-ease(.54,.78,height))
        out[:,2] += (.054*plane-.014)*line*support
        return out

    sit = json.loads(Path(__file__).with_name('inkpaw_rest_poses.json').read_text())['Sit']
    sculpt(body, points, {'Sit': sit}, seated)


def toe_ink(u, v, side, *, sole=False, master=False):
    """Carry both toe creases from the foreleg over the 12-sided plantar rim."""
    if master:
        # Undo tile()'s half-pixel grid. Breed atlases already use UV centres.
        h, w = u.shape
        u, v = (w*u-.5)/(w-1.125), (h*v-.5)/(h-1.125)
    if sole:
        # Interpolate along the straight edges of the dodecagon so the
        # sector and portrait row agree on both banks of the UV cut.
        x, z = u-.5, v-.5
        step = np.pi/6
        angle = np.arctan2(x, z)
        edge = np.floor(angle/step)+.5
        delta = angle-edge*step
        sector = edge+.5*np.tan(delta)/np.tan(.5*step)
        radius = np.hypot(x, z)*np.cos(delta)/np.cos(.5*step)
        row = np.interp(radius, [.311, .433, .49], [973, 961, 941])
    else:
        sector, row = (u-.5)*12, 552+423*v
    t = np.clip((row-919)/49, 0, 1)
    bow = 4*t*(1-t)
    # Keep an even physical width as the last two rings turn under.
    scale = np.interp(row, [920, 926, 941, 961, 966], [23., 24.2, 22.2, 18.9, 15.8])
    center = np.interp(row, [920, 926, 941, 961], [2., 1.5, 0., 0.])
    lateral = center+scale*(sector if side == 'R' else -sector)
    # InkPaw's central toes splay. The portrait cats sweep both creases
    # outwards and turn them gently back under the tip of the paw.
    spread = 15.3+5.7*bow if master else 18.95
    sweep = .2-.95*bow if master else 2.1-8.25*bow
    distance = abs(abs(lateral-sweep)-spread)
    width = 2.24*np.sin(np.pi*t)**.47
    stroke = (1-ease(width-.91, width+.91, distance))*ease(0, .12, t)*(1-ease(.86, 1, t))
    # Bleed just beyond each rim for filtering, short of the toe pads.
    return stroke*(radius < .515 if sole else row < 946)


def shoulder_ink(u, v, side):
    """Fold where the shoulder rolls over the breast, in axilla UVs."""
    # The two welded sockets start at different rim vertices. The inner
    # arc opens toward the raised paw and tapers off before the carpus.
    if side == 'R':
        t = np.clip((v-.197)/.689, 0, 1)
        center = 9.02-.128*t+.033*np.cos(4*np.pi*t)
        width = .134+.047*t
    else:
        t = np.clip((v-.053)/.79, 0, 1)
        center = .88+1.08*t-.74*t*t
        width = .24+.063*t
    pressure = np.sin(np.pi*t)**.88
    d = abs((12*u-center+6)%12-6)
    return pressure*(1-ease(.028*pressure,width*pressure+.083,d))


def wrist_ink(u, v, side):
    """Two tapered strokes on the inner arm and the turn of the carpus.

    The meridian rolls towards the elbow as the wrist folds. Leave the
    dorsal surface unmarked and end above the independent toe divisions.
    """
    q = (u-.5)*(2*np.pi if side == 'R' else -2*np.pi)
    row = 552+423*v
    t = np.clip((row-706)/195, 0, 1)
    turn = np.sin(np.pi*t)**.62
    center = 1.43-1.09*(1-t)**2.54+.030*np.sin(2.2*np.pi*t)
    stroke = (1-ease(.073*turn, .184*turn+.009, abs(q-center)))
    stroke *= ease(0, .12, t)*(1-ease(.89, 1, t))
    t = np.clip((row-864)/52, 0, 1)
    cuff = 1-ease(.02, .114, abs(q+1.26+.12*t-.17*np.sin(t*np.pi)))
    return .95*stroke+.88*cuff*np.sin(np.pi*t)**.85


def folded(points,fore,right):
    """Gather the belly under the chest. Keep the wrist free for live IK."""
    x,y,z=points.T
    a,b=y-.3875,z+.535
    h=.55*a-.835*b
    s=.835*a+.55*b
    field=np.where(fore,ease(.66,.84,y),1)
    dorsal=np.array([0,.55,-.835])
    axis=np.array([0,.835,.55])
    flank=ease(.13,.33,abs(x))*(1-ease(.54,1.02,s))
    up=-.314*ease(-.35,.50,h)*(1-ease(.6,1.4,s))-.035*flank
    up+=.151*ease(.06,.43,h)*ease(-.39,.09,s)*(1-ease(.55,1.08,s))
    fwd=.155*(1-ease(-.55,.55,s))+.05*(1-ease(-.23,.26,s))*ease(-.18,.22,h)
    offset=up[:,None]*dorsal+fwd[:,None]*axis
    offset[:,0]+=(.043*flank-.092*ease(.50,.79,abs(x)))*np.sign(x)
    bib=ease(.24,.47,z)*ease(.98,1.25,y)*(1-ease(1.34,1.65,y))
    offset[:,1]-=.14*bib
    offset[:,2]+=.016*bib
    out=points+field[:,None]*offset
    # The flexed carpus turns onto its side in the three resting poses.
    # Keep the leading wrist a little fuller to support the cheek.
    palm=1-ease(.13,.30,y)
    wrist=ease(.14,.30,y)*(1-ease(.45,.66,y))
    top=ease(.10,.31,x)
    cuff=ease(.075,.192,y)*(1-ease(.38,.58,y))
    across=np.where(right,-1.,1.)
    inside=(z-.23)*across
    spread=(x-np.where(right,-.195,.164))
    out[:,0]+=fore*(.09*spread*palm*ease(-.005,.083,spread*across)*ease(.23,.38,z)
                    -wrist*np.where(right,.026*ease(-.31,-.11,x),.062*top))
    out[:,1]+=fore*palm*(.033-.053*ease(.24,.54,z))
    out[:,2]+=fore*across*cuff*(.108*ease(0,.075,inside)-.028*ease(0,.085,-inside))
    return out


def relax(out, edges, weight, passes):
    """Smooth across the stitched flank, with zero displacement at anchors."""
    i,j=edges
    count=np.bincount(i)
    for _ in range(passes):
        mean=np.stack([np.bincount(i,axis[j])/count for axis in out.T],axis=1)
        out+=.42*weight[:,None]*(mean-out)


def contour(posed,edges,anchors,name):
    """Distribute the hips over the hocks for sitting, stretching and eating."""
    x,h,z=posed.T
    sit=name=='Sit'
    high=name=='Reach'
    if sit:
        weight=(1-ease(.10,.36,z))*(1-ease(.60,1.05,h))
        center=np.array([-.018,.525,.178])
        radius=np.array([.78,.6,.537])
    elif high:
        weight=(1-ease(.32,.88,z))*ease(.04,.66,h)
        center=np.column_stack((-.02+0*x,.72-.12*z,.325+0*x))
        radius=np.array([.731,.63,.574])
    else:
        weight=(1-ease(.45,1.04,z))
        center=np.column_stack((-.027+0*x,.493+.04*z,.354+0*x))
        radius=np.array([.725,.492,.546])
    weight=weight*(1-anchors)
    if sit:
        weight*=.60+.40*ease(.13,.43,h)
    delta=posed-center
    distance=np.linalg.norm(delta/radius,axis=1)
    rounded=center+delta/np.maximum(distance[:,None],.58)
    amount=weight*(.25+.62*ease(.05,.31,h))
    out=posed+amount[:,None]*(rounded-posed)
    relax(out, edges, weight, 4)
    out[:,1]+=(.031-out[:,1])*weight*(1-ease(.07,.19,h))
    if not high:
        # Carry a little fur across the hollow between the two hocks.
        middle=1-ease(.08,.38,abs(x))
        out[:,1]-=(.09 if sit else .037)*weight*middle*(1-ease(.21,.51,h))
        out[:,1]=np.maximum(out[:,1],.032*weight)
    else:
        out[:,1]+=.055*weight*(1-ease(.45,.94,h))
    return out


def tuck(posed,edges,anchors,points,fore,right,name,*,feline=True):
    board=name=='BoardRest'
    roll=name=='SideRest'
    x,h,z=posed.T
    # Round the back and wrap both thighs towards the lower belly.
    weight=(1-ease(.46,.92,z))*(1-anchors)
    center=np.column_stack((-.113+.092*z,.36+.058*z,.28+.015*x))
    radius=np.array([.631 if roll else .654,.47 if board else .484,.62])
    delta=posed-center
    d=np.linalg.norm(delta/radius,axis=1)
    target=center+delta/np.maximum(d[:,None],.5)
    reach=(.77*ease(.06,.4,h)+.15)*weight
    out=posed+reach[:,None]*(target-posed)
    out[:,1]-=.06*ease(.07,.2,h)*(1-ease(.22,.44,h))*weight
    relax(out, edges, weight, 5)
    out[:,1]+=weight*(np.maximum(.027,out[:,1])+.006-out[:,1])
    out[:,1]+=(.03-out[:,1])*(1-ease(.035,.145,h))*weight
    out[:,1]-=.06*ease(.08,.27,h)*(1-ease(.28,.58,h))*weight
    # Fold the soft lower coat over the hock so only the sole touches
    # the desk. Carry this correction through the flank seam.
    dx=out[:,0]+.085
    pad=weight*(1-ease(.12,.36,out[:,1]))
    out[:,0]+=(.04-.057*ease(.426,.66,abs(dx)))*pad*np.tanh(dx/.16)
    out[:,2]-=(.053-.09*(1-ease(-.225,-.03,out[:,2])))*pad*(1-ease(.10,.40,out[:,2]))
    relax(out,edges,pad,3)
    lower=1-ease(.074,.23,out[:,1])
    out[:,1]+=weight*lower*(.029+.053*ease(.345,.66,abs(dx))+.028*(1-ease(-.235,-.04,out[:,2]))-out[:,1])
    if feline:
        # Let the back dome over the tucked paws. Distribute the mass
        # along the spine and out to the flanks above the grounded hocks.
        lateral, high, along = out.T.copy()
        throat = ease(.09, .34, points[:, 2]) * ease(.85, 1.10, points[:, 1])
        shell = (1-anchors)*(1-ease(.62, 1.24, along))*(1-throat)
        upper = ease(.064, .51, high)
        out[:, 0] += (lateral+.078)*(.065+.091*upper)*shell
        out[:, 1] += (.141+.031*roll-.032*board)*np.maximum(0, high-.067)*shell*upper
        out[:, 2] -= .243*(.89-along)*shell*(.48+.52*upper)
    # Rest the pads on the surface. Flatten the central toes first, ease
    # the sides up and fill the notch just behind the metacarpal pad.
    _,height,depth=points.T
    sole=fore*(1-ease(.012,.11,height))
    out[:,1]-=sole*(.034 if board else .042)*ease(.33,.47,depth)
    plane=.192 if board else .021
    wrist=fore*ease(.09,.20,height)*(1-ease(.28,.46,height))
    underside=1-ease(plane+.068,plane+.156,out[:,1])
    out[:,1]-=.046*underside*wrist
    outer=fore*ease(.08,.16,abs(points[:,0]-np.where(right,-.195,.164)))
    bridge=fore*ease(.068,.14,height)*(1-ease(.23,.39,height))
    relax(out,edges,bridge*(.38+.42*underside)+.54*outer*(1-ease(.087,.15,height)),3)
    return out


def install(body,tail):
    poses=json.loads(Path(__file__).with_name('inkpaw_rest_poses.json').read_text())
    mesh=body.data
    source=np.array([v.co[:] for v in mesh.vertices])
    points=source[:,[0,2,1]]*[1,1,-1]
    fore=np.zeros(len(points),bool)
    right=np.zeros(len(points),bool)
    panels=mesh.attributes['coat_panel'].data
    for face in mesh.polygons:
        if panels[face.index].value in (1,2):
            fore[list(face.vertices)]=True
            if panels[face.index].value==1:
                right[list(face.vertices)]=True
    anchors=np.where(fore,1-ease(.72,.96,points[:,1]),0)
    base=folded(points,fore,right)
    edges=np.array([edge.vertices[:] for edge in mesh.edges])
    edges=np.concatenate((edges,edges[:,::-1])).T
    body.shape_key_add(name='Basis')
    loaf={k:v for k,v in poses.items() if k in ('Loaf','SideRest','BoardRest')}
    upright={k:v for k,v in poses.items() if k in ('Reach','Crouch')}
    sculpt(body,base,loaf,lambda p,n: tuck(p,edges,anchors,points,fore,right,n))
    seated_coat(body, 'inkpaw')
    sculpt(body,points,upright,lambda p,n: contour(p,edges,anchors,n))
    paw_shapes(body,points,fore,right)
    volume_fit(body)
    verts=np.array([v.co[:] for v in tail.data.vertices])
    tail.shape_key_add(name='Basis')
    sculpt(tail,verts[:,[0,2,1]]*[1,1,-1],{k:v for k,v in poses.items() if k!="Sit"},drape)


def paw_shapes(body,points,fore,right):
    """A load-bearing pad opens across the toes. In flight it curls inward."""
    x,h,z=points.T
    mid=np.where(right,-.195,.127)
    toe=fore*(1-ease(.115,.205,h))*ease(.215,.435,z)
    # Hold the plantar contact while widening and flattening the knuckles.
    load=points.copy()
    # With adjacent paws the medial digits brace against one another.
    # Spread outwards and let the inner pair yield forward instead.
    outward=(x-mid)*np.where(right,-1.,1.)
    room=.075+.925*ease(-.107,.039,outward)
    load[:,0]+=.28*(x-mid)*toe*room
    load[:,1]-=.024*toe*ease(.012,.113,h)
    load[:,2]+=.014*toe*ease(.012,.084,h)
    # The central toe leads. Bring the side lobes in as they curl under.
    flex=points.copy()
    angle=.30*toe
    c,s=np.cos(angle),np.sin(angle)
    flex[:,0]-=.13*toe*(x-mid)
    flex[:,1]+=(c-1)*(h-.093)-s*(z-.30)
    flex[:,2]+=s*(h-.093)+(c-1)*(z-.30)
    for name,positions in [('Splay',load),('ToeCurl',flex)]:
        shape=body.shape_key_add(name=name,from_mix=False)
        shape.value=0
        for v,co in zip(shape.data,positions[:,[0,2,1]]*[1,-1,1]):
            v.co=co


def rest_curl(tail,brush):
    """Refit the relaxed curl before adding a breed's taper and tufts."""
    pose=json.loads(Path(__file__).with_name('inkpaw_rest_poses.json').read_text())['Coil']
    verts=np.array([v.co[:] for v in tail.data.vertices])
    sculpt(tail,verts[:,[0,2,1]]*[1,1,-1],{'Coil':pose},
           lambda surface,name:drape(surface,name,brush))


def tail_path(mid, name, brush):
    # A sleeping cat wraps its tail around the hock and up beside the
    # forepaws. Place the 20 sections before fitting their normals. The
    # bend leaving the pelvis needs several short sections of its own.
    if name == 'Loaf':
        return np.array([
            [.042,.379,-.100], [.078,.359,-.358], [.209,.340,-.552], [.361,.314,-.611],
            [.510,.290,-.581], [.633,.247,-.433], [.730,.201,-.192], [.803,.174,.103],
            [.831,.164,.315], [.830,.181,.472], [.822,.185,.571], [.805,.185,.656],
            [.779,.180,.729], [.744,.168,.791], [.702,.153,.835], [.661,.138,.861],
            [.620,.127,.872], [.579,.122,.874], [.537,.120,.866], [.495,.118,.854]])
    if name == 'SideRest':
        # The upper knee rolls forward as the cheek meets the wrist.
        return np.array([
            [-.089,.374,-.067], [-.017,.353,-.313], [.106,.323,-.476], [.258,.299,-.540],
            [.430,.269,-.502], [.581,.227,-.379], [.699,.195,-.161], [.788,.174,.086],
            [.843,.168,.295], [.834,.178,.539], [.825,.181,.643], [.803,.182,.736],
            [.770,.180,.809], [.729,.173,.867], [.685,.162,.913], [.642,.148,.944],
            [.599,.136,.953], [.557,.128,.951], [.519,.124,.939], [.484,.119,.923]])
    # Each knot is (ring index, x, height, z) in the reference frame.
    # Keep the root inside the coat. Only a stretch raises the whole tail.
    if name=="Coil":
        # Carry the tail away from the hip before it settles. The curve
        # must also round off in depth: a bend only in X folds to a V in
        # profile. Keep the tip close to the last moving bone.
        knots=[[0,.005,.656,-.09],[1,.036,.476,-.25],[2,.12,.337,-.445],
               [4,.388,.143,-.549],[6,.738,.135,-.746],[8,1.016,.223,-.950],
               [10,1.144,.445,-1.051],[11,1.14,.583,-1.031],[13,1.053,.731,-.924],
               [15,.968,.808,-.749],[17,.912,.817,-.641],[19,.858,.81,-.542]]
        if brush:
            # The outer curl is taller on a plume and tighter on a fine
            # tail. Leave the sleeve at the pelvis and the contact tip alone.
            for i,knot in enumerate(knots):
                bend=ease(2,9,knot[0])*(1-ease(11,19,knot[0]))
                lift=ease(6,12,knot[0])*(1-ease(13,19,knot[0]))
                knot[1]+=bend*brush.spread/510
                knot[2]+=lift*brush.lift/635
                knot[3]-=bend*(brush.sweep+6)/395
    elif name=="Tap":
        knots=[[0,.006,.657,-.09],[1,.132,.531,-.328],[2,.331,.407,-.433],
               [3,.549,.341,-.429],[4,.73,.305,-.306],[5,.852,.289,-.134],
               [6,.896,.287,.072],[7,.884,.289,.26],[9,.807,.314,.572],
               [11,.728,.34,.794],[13,.665,.351,.941],[15,.585,.296,1.022]]
    elif name=="ShortTap":
        knots=[[0,.006,.658,-.09],[1,.138,.527,-.321],[2,.341,.41,-.413],
               [3,.563,.357,-.437],[4,.745,.32,-.323],[5,.88,.30,-.132],
               [6,.93,.303,.06],[7,.926,.305,.241],[9,.801,.324,.59],
               [11,.649,.34,.84],[13,.534,.347,.982],[15,.45,.292,1.057]]
    elif name=="Crouch":
        knots=[[0,0,.62,.072],[2,.071,.451,-.36],[4,.233,.278,-.619],
               [7,.637,.171,-.787],[10,.993,.145,-.651],[13,1.145,.135,-.36],
               [16,1.119,.13,-.064],[19,.946,.128,.104]]
    elif name=="Reach":
        knots=[[0,-.002,1.047,.23],[2,.026,1.382,-.035],[4,.189,1.676,-.196],
               [7,.461,2.037,-.318],[10,.632,2.318,-.267],[12,.674,2.428,-.03],
               [14,.572,2.447,.174],[16,.364,2.367,.238],[19,.194,2.221,.226]]
    elif name=="BoardRest":
        knots=[[0,-.04,.54,.058],[1,-.091,.495,-.352],[2,-.136,.404,-.642],[4,-.27,.236,-.895],
               [7,-.62,.16,-1.134],[10,-.498,.14,-1.443],[13,-.161,.139,-1.426],[16,.102,.132,-1.219],[19,.159,.122,-.945]]
    else:
        raise ValueError(f"Unknown tail pose {name!r}")
    t,x,y,z=np.array(knots).T
    u=np.arange(len(mid))
    path=np.stack([np.interp(u,t,v) for v in (x,y,z)],axis=1)
    for _ in range(3):
        path[1:-1]=.5*path[1:-1]+.25*(path[:-2]+path[2:])
    tap=name in ('Tap','ShortTap')
    if tap:
        # Sweep the bend away from the hip and let it fall into the run
        # above the keyboard instead of concentrating it at a single joint.
        back=ease(1,3,u)*(1-ease(4,7,u))
        span=ease(4,7,u)*(1-ease(7,11,u))
        path[:,1]+=.034*back-.012*span
        # Compact layouts pull the whole tail inwards towards the thigh.
        hip=.012 if name=='ShortTap' else -.012
        path[:,0]+=.027*span+hip*back
        # The last four rings are on a single bone. Leave the contact skin
        # exactly where the IK placed it on each keyboard layout.
        path[14:]=mid[14:]
        path[13]=.58*path[13]+.42*(path[12]+mid[14])*.5
    return path


def drape(posed,name,brush=None,*,feline=True):
    rings=posed.reshape(-1,12,3)
    mid=rings.mean(1)
    u=np.arange(len(mid))
    tap=name in ('Tap','ShortTap')
    path=tail_path(mid,name,brush)
    # Rotate the ring about its centre onto the new tangent, retaining
    # the original taper. Use the closer of the two ring normals.
    tangent=np.gradient(path,axis=0)
    tangent/=np.linalg.norm(tangent,axis=1,keepdims=True)
    rad=rings-mid[:,None,:]
    normal=np.cross(rad[:,0],rad[:,3])
    normal/=np.linalg.norm(normal,axis=1,keepdims=True)
    dot=(normal*tangent).sum(axis=1)
    turn=np.cross(normal*np.sign(dot[:,None]),tangent)[:,None,:]
    tilt=np.cross(turn,rad)
    rad+=tilt+np.cross(turn,tilt)/(1+abs(dot[:,None,None]))
    if tap:
        # Compensate for the radius lost where two tail joints turn.
        # Keep the hip, the pad and the last link in their authored shapes.
        radius=np.linalg.norm(rad,axis=2)
        shaft=ease(1,3,u)*(1-ease(9,11,u))
        target=.085+.001*(u-3)
        restore=target[:,None]/np.maximum(radius,1e-8)
        rad*=1+((restore-1)*shaft[:,None])[...,None]
        rad[14:]=rings[14:]-mid[14:,None,:]
    else:
        # Round the last four rings like the cap of an ellipsoid.
        dist=np.r_[np.cumsum(np.linalg.norm(np.diff(path,axis=0),axis=1)[::-1])[::-1],0]
        cap=np.sqrt(1-np.clip(1-dist/.102,0,1)**2)
        target=.096*cap
        blend=ease(12,15,u)
        radial=np.linalg.norm(rad,axis=2).max(axis=1)
        rad*=((1-blend)+blend*np.maximum(.005,target)/radial)[:,None,None]
    if not tap:
        rad*=(1+.12*ease(3,8,u))[:,None,None]
    if name in ('Crouch','BoardRest'):
        weight=ease(5,10,u)*(1-ease(11,17,u))
        path[:,1]+=.046*weight
    if feline:
        # The socket stays inside the hip as the body leans forward.
        if name == 'BoardRest':
            path[0] += [-.01,-.147,-.047]
        elif tap:
            path[0] += [.03,-.09,-.024]
        # Comb the outer guard hairs along the arch. Keep the floor
        # and the inner face of the hock clear as the hips roll.
        gain = {'BoardRest':.083, 'Crouch':.066, 'Reach':.075}
        if name in gain:
            outward = rad.copy()
            if name != 'Reach':
                outward[:,:,1] = np.maximum(0,rad[:,:,1]+.067)
                if name == 'BoardRest':
                    outward[:,:,2] = np.minimum(0,rad[:,:,2]-.026)
                else:
                    outward[:,:,0] = np.maximum(0,rad[:,:,0]+.031)
            rad += outward*(gain[name]*ease(.3,4,u)*(1-ease(11,17,u)))[:,None,None]
    return (path[:,None,:]+rad).reshape(-1,3)


# Ratios in the common reference skeleton, before the live shoulder,
# spine and collar offsets. The slimmer cats fold farther in that rig.
# Fit each coat to its own sitting volume after those offsets are applied.
#                      Loaf   SideRest  BoardRest
REST_FIT = {
    'inkpaw':         (.977,     .995,   .944),
    'black':          (.997,     .997,   .960),
    'white':          (.997,     .997,   .990),
    'tuxedo':         (.997,     .997,   .985),
    'calico':         (.997,     .997,   .995),
    'lihua':          (.997,     .997,   .985),
    'siamese':       (1.006,    1.038,  1.040),
    'devon':         (1.048,    1.061,  1.083),
    'ragdoll':        (.969,     .969,   .950),
    'maine':          (.969,     .969,   .955),
    'linuBrown':      (.990,     .990,   .944),
}


def volume_fit(body, breed='inkpaw'):
    """Keep the ribcage and folded haunches full on the authored rest poses.

    Measure the closed skin in its reference poses, after all the fur
    has been sculpted. Fit the missing mass into the back and the flank
    clear of the floor, throat, working sleeves and forelegs. Bake into
    the same keys so the player has no per-frame volume solve.
    """
    poses = json.loads(Path(__file__).with_name('inkpaw_rest_poses.json').read_text())
    fitted = breed != 'inkpaw'
    rest = dict(zip(('Loaf', 'SideRest', 'BoardRest'), REST_FIT.get(breed, (.979, .979, .944))))
    # The reference used to be the low, pre-extension chest. Account for
    # the height of the actual loaded sit before redistributing its mass
    # on the folded back. Do not raise the pelvis or the planted arms.
    for joint in ('Chest','Spine'):
        poses['Sit'][joint][7] += STANCES[breed].rib_rise
    mesh = body.data
    mesh.calc_loop_triangles()
    tri = np.array([t.vertices[:] for t in mesh.loop_triangles]).T
    sides = np.array([edge.vertices[:] for edge in mesh.edges])
    edges = np.concatenate((sides, sides[:, ::-1])).T
    keys = mesh.shape_keys.key_blocks
    p = np.array([v.co[:] for v in keys['Basis'].data])
    arm = np.zeros(len(p))
    for face in mesh.polygons:
        if mesh.attributes['coat_panel'].data[face.index].value in (1, 2):
            arm[list(face.vertices)] = 1.
    free = (1-arm)*(1-ease(.77, 1.10, p[:, 2])*ease(.065, .34, -p[:, 1]))

    def volume(points):
        a, b, c = (points[i] for i in tri)
        return abs(np.sum(np.cross(a, b)*c))/6

    def fit_amount(surface, direction, target, low, high):
        for _ in range(14):
            amount = (low+high)*.5
            if volume(surface+amount*direction) < target:
                low = amount
            else:
                high = amount
        return amount

    def fold_hocks(posed):
        # Smooth the whole welded haunch in its folded pose. The planted
        # pads stay down and the inside of the curl stays clear of the tail.
        x, h, z = posed.T
        tail = ease(-.19, .015, x)*(1-ease(.35, .70, h))
        rear = (1-arm)*(1-ease(.32, .82, z))*(1-tail)
        pad = 1-ease(.031, .129, h)
        shoulder = ease(.50, .82, h)*ease(.14, .47, z)
        falloff = rear*(1-.43*pad)*(1-.50*shoulder)
        smooth = posed.copy()
        # Breeds inherit the first pass on the common body. Only soften
        # the creases introduced by their individual fit on the second.
        relax(smooth, edges, falloff, 3 if fitted else 6)
        if not fitted:
            # Counter only the broad shrinkage, leaving the high-frequency
            # fold under the hock relaxed. The fitted key inherits this.
            drift = smooth-posed
            relax(drift, edges, np.ones_like(pad), 5)
            smooth -= (.42*rear)[:, None]*drift
        smooth[:, 1] += pad*(h-smooth[:, 1])

        # Spread the missing volume over the loin. Lift the shoulder
        # more than the rump so a resting chin stays above the far
        # silhouette. Leave room for the plume behind the rolled hip.
        width, height, depth = smooth.T
        arch = ease(.025, .44, height)
        socket = ease(-.22, .29, width)*(1-ease(.24, .73, height))
        flank = (1-ease(-.19, .12, width))*ease(-.31, .20, depth)
        rise = 1.03-1.18*ease(.38, .77, height)+.52*ease(-.28, .58, depth)
        lift = np.column_stack(((width+.09)*(.40+.22*arch)*(1-.96*socket)*(1-.82*flank),
                                rise*np.maximum(0, height-.155)*arch,
                                (depth-.125)*(.62+.11*arch)))
        lift[:, 0] *= 1-.84*ease(.26, .55, width)*ease(.36, .64, height)
        lift[:, 2] *= 1-.46*ease(.25, .55, -depth)
        lift *= (rear*(1-.72*pad))[:, None]
        relax(lift, edges, falloff, 2)
        target = volume(posed)
        return smooth+fit_amount(smooth, lift, target, 0., .35)*lift

    for name in ('Sit','Loaf','SideRest','BoardRest','Crouch'):
        xyz = np.array([v.co[:] for v in keys[name].data])
        points = xyz[:, [0, 2, 1]]*[1, 1, -1]
        skin = weights(body, poses[name])
        matrix = skin[:, :, :3]
        at = (matrix@points[..., None])[..., 0]+skin[:, :, 3]
        if name in rest and (not fitted or breed in ('maine', 'ragdoll')):
            # Support the thick bib against the chest, clear of the
            # folding wrists. Follow the welded panel onto the shoulder.
            front = ease(.276, .476, -p[:, 1])*(1-ease(.26, .412, abs(p[:, 0])))
            bib = front*ease(.88, 1.15, p[:, 2])*(1-ease(1.48, 1.74, p[:, 2]))
            pocket = bib[:, None]*([0., .026, -.021] if fitted else [0., .024, -.056])
            if not fitted:
                # Keep the top of the folded neck inside the jaw as the head turns.
                rim = ease(1.39, 1.67, p[:, 2])
                pocket[:, 0] -= .15*p[:, 0]*rim
                pocket[:, 1] -= .070*rim
                pocket[:, 2] -= .106*rim
            points += np.linalg.solve(matrix, pocket[...,None])[...,0]
            at += pocket
        if name == 'Sit':
            reference = volume(at)
            continue
        width, h, z = at.T
        flex = free*(1-ease(.51, 1.125, z))*ease(.045, .48, h)
        if name != 'Crouch':
            # Roll onto one hip. The long axis of the back runs from the
            # folded thigh up into the shoulder, not straight out behind it.
            arch = .808 if name=='Loaf' else .839 if name=='SideRest' else .894
            side = (1-arm)*(1-ease(.36,.98,z))
            floor = ease(.033,.177,h)
            sweep = (1-ease(.22,.42, width)) + .18*ease(.22,.42, width)
            flank = 1-ease(-.35,.07,width)
            safe = side*floor
            if fitted:
                shift = np.zeros_like(at)
            else:
                center = np.column_stack((-.074+.088*z, .346+.062*width+.168*z, .20+0*h))
                diff = at-center
                dist = np.linalg.norm(diff/[.799,arch-.346,.753],axis=1)
                edge = diff/np.maximum(.52,dist[:, None])
                edge[:,2] += np.maximum(0,edge[:,1])*.072
                shift = .92*safe[:,None]*(edge-diff)
                # The haunch curves away from the underside of the tail.
                shift *= (sweep+.6*(1-sweep)*ease(.37,.58,h))[:,None]
                rise = at[:,1]+shift[:,1]
                shift[:,1]+= np.maximum(0,.046-rise)*safe
                # Keep the breast in the soft hollow ahead of the ribcage.
                down = ease(.26,.57,z)*(1-ease(.55,.95,z))*ease(.38,.84,h)
                shift[:,1] -= .062*down*(1-arm)
            if name == 'SideRest' and not fitted:
                # Bring the lower hip under the shoulder and round the
                # spine above it. Keep the grounded hocks and the outer
                # edge of the upper thigh in place beside the tail.
                across, height, depth = (at+shift).T
                rear = 1-ease(.08, .91, depth)
                ridge = ease(.22, .74, height)*(1-ease(.41, .97, depth))
                mass = (1-arm)*ease(.02, .17, height)
                shift[:, 1] += .10*ridge*mass
                shift[:, 2] += (.177*rear-.069*ridge)*mass*(1-ease(.026, .61, across))
                shift[:, 0] += .082*rear*mass*(1-ease(-.14, .12, across))
                curved = at+shift
                relax(curved, edges, safe*ease(.081, .54, height), 2)
                shift = curved-at
            support = ease(.069,.18,h)*(1-ease(.237,.456,h))
            bolster = ease(.16,.7,z)*ease(.21,.47,h)*(1-ease(.54,.817,h))*(1-ease(.99,1.23,z))
            outward = flank*(1-ease(-.21,.244,z))
            away = (.060*flank+.174*outward+.072*ease(.435,.592,h))*(width+.083)*(1-ease(.42,.85,h))
            lower = -.095*support*ease(.083,.207,h)
            behind = -.288*flank*(1-ease(.066,.493,z))*(1-ease(.371,.65,h))*ease(.028,.288,h)
            behind *= .4+.60*ease(-.44,-.036,z)
            dome = safe[:,None]*np.column_stack((away,lower,behind))
            dome += ((1-arm)*bolster)[:,None]*[0,.119,.179]
        else:
            shift = np.zeros_like(at)
            dome = flex[:,None]*np.column_stack((.38*(width+.09), .58*(h-.055), -.86*(.76-z)))
        if name in ('Loaf','SideRest'):
            # Restore the volume displaced by the curl along the upper
            # back and the flank. Keep the grounded underside and the
            # throat clear, even with the heavier long-haired collars.
            bulk = free*(1-ease(.31, .95, z))*ease(.088, .71, h)
            # A resting shoulder spreads towards the flank. Keep its top
            # behind the crown as the chin comes to rest on the wrist.
            arch = .041 if name == 'Loaf' else .101
            dome += bulk[:,None]*np.column_stack((.287*(width+.069), arch*h, -.084*(.69-z)))
            # The resting spine turns 39 degrees from the planted wrists.
            # Tuck the far side below the cheek and keep the near hock
            # clear as the tail sweeps forward to meet it.
            across, height, depth = (at+shift).T
            sweep = .629*depth-.778*across
            shoulder = ease(.50,1.06,sweep)*ease(.08,.41,height)*(1-arm)
            if not fitted:
                shift += shoulder[:,None]*[.055,0.,-.035]
            near = ease(.16,.56,across)*(1-ease(-.07,.41,depth))
            near *= (1-arm)*ease(.045,.20,height)*(1-ease(.38,.66,height))
            shift += near[:,None]*[-.035,0.,.027]
            dome[:,0] *= (1-.85*near)*(1-.59*shoulder)
            dome[:,2] *= (1-.88*near)*(1-.54*shoulder)
            chest = ease(.23,.64,depth)
            dome[:,1] += bulk*.092*chest*ease(.39,.79,height)
            if name == 'Loaf' and not fitted:
                # Settle the crest as the chin reaches the paws. The
                # volume solve below returns the displaced coat to the
                # flank before the breed-specific fitting pass.
                crest = (1-arm)*ease(.55,.812,height)*(1-ease(.42,.99,depth))
                shift[:,1] -= .040*crest
        # First fit the ground contact and limit shoulder height under
        # the chin. Restore the remaining volume after smoothing the fold.
        target = reference*{'Crouch': .991, 'BoardRest': .935}.get(name, .949)
        amount = fit_amount(at+shift, dome, target, -.28, .84)
        offset = shift+amount*dome
        if name in rest:
            offset = fold_hocks(at+shift+amount*dome)-at
        if name == 'SideRest' and STANCES[breed].haunch > .90:
            # The broad hip rolls toward the first free tail rings.
            # Ease the inside fold in and forward so the tail can pass
            # without pinching its section halfway through the roll.
            channel = (1-ease(.035, .185, abs(p[:, 0])))*ease(.31, .46, p[:, 1])
            channel *= (1-ease(.56, .76, p[:, 1]))*(1-ease(.24, .39, p[:, 2]))
            offset += channel[:, None]*[-.025, -.011, .027]
        if breed == 'golden' and name == 'Loaf':
            # In a wide coat the raised hock can brush the tail as it
            # unfurls from the tuck. Ease the outside of the knee inward,
            # keeping the heel, spine and tail cross sections in place.
            knee = ease(.43, .70, p[:, 0])*ease(.22, .50, p[:, 2])
            knee *= (1-ease(.68, .91, p[:, 2]))*ease(-.15, .13, p[:, 1])
            offset += knee[:, None]*[-.012, .006, -.004]
        if name in rest:
            # The near shoulder rolls under the chin. Its 16-point rings
            # at rows 370 and 481 anchor the collar and armhole. Fit one
            # arc through the intervening rows in posed space so the skin
            # does not turn back on itself beneath the garment.
            columns = np.arange(7, 16)
            ring = 16*np.arange(3, 8)[:, None]+columns
            strip = (at+offset)[ring]
            axis = strip[-1]-strip[0]
            length = np.maximum(np.linalg.norm(axis, axis=-1, keepdims=True), .001)
            along = axis/length
            t = np.array([.24, .49, .73])[:, None, None]
            bow = 4*t*(1-t)
            chord = strip[0]+t*axis
            bend = ((strip[1:-1]-chord)*bow).sum(axis=0)/np.sum(bow*bow)
            bend -= along*np.sum(bend*along, axis=1, keepdims=True)
            arc = np.maximum(np.linalg.norm(bend, axis=-1, keepdims=True), .001)
            bend *= np.minimum(1., .295*length/arc)
            taper = np.array([.18, .415, .72, .96, 1., 1., 1., .76, .29])
            if fitted:
                # Preserve subdivided curls and ruff tips. The uncut skin
                # has already inherited the master arc under those locks.
                if breed in ('maine', 'ragdoll', 'devon', 'linuBrown', 'linuGold'):
                    taper *= [0., 0., 0., 0., 0., 0., 1., 1., 1.]
                else:
                    taper[:3] *= .36
            offset[ring[1:-1]] += taper[None, :, None]*(chord+bow*bend-strip[1:-1])
        if name in rest:
            # The first pass fits the contact patch on the folded hocks.
            # Carry the remaining coat over the ribs and the far flank,
            # leaving the grounded side and the tail channel untouched.
            surface = at+offset
            x, y, z = surface.T
            across = 1-ease(-.38, .01, x)
            back = (1-arm)*(1-ease(.36, .90, z))
            free_side = across+(1-across)*ease(.52, .84, y)*(1-ease(.05, .32, x))
            # All cats inherit this fold. In the low loaf, the haunch
            # lies diagonally behind the chin. Follow that slope across
            # the ribs and leave room above the hip.
            low = not fitted and name == 'Loaf'
            if low:
                bank = back*free_side*ease(.08, .35, y)
                crest = ease(.54, .82, y-.20*x-.26*z)
                side = 1-ease(.23, .66, .78*z-.81*x)
                flank = (.042+.56*side)*(x+.14)*across
                depth = .26*(z-.11)
                lift = 1.05*(y-.11)*(1-crest)+crest*(.23*flank+.36*depth)
                path = np.column_stack((flank, lift, depth))
            else:
                bank = back*free_side*ease(.14, .49, y)
                path = np.column_stack((.38*(x+.06)*across, .63*(y-.11), -.204*(.77-z)))
            path *= bank[:, None]
            relax(path, edges, bank, 6 if low else 2)
            target = reference*rest[name]
            amount = fit_amount(surface, path, target, -.21, .61 if low else .38)
            offset += path*amount
        delta = np.linalg.solve(matrix, offset[..., None])[..., 0]
        raw = (points+delta)[:, [0, 2, 1]]*[1, -1, 1]
        keys[name].data.foreach_set('co', np.asarray(raw, 'f').ravel())


def weights(body, matrices):
    skin = np.zeros((len(body.data.vertices), 3, 4))
    for v in body.data.vertices:
        for group in v.groups:
            key = body.vertex_groups[group.group].name
            skin[v.index] += group.weight*np.reshape(matrices[key], (3, 4))
    return skin


def sculpt(body,base,poses,adjust):
    """Move the posed surface back to bind space for additive shape keys."""
    mesh=body.data
    for name,matrices in poses.items():
        skin=weights(body,matrices)
        posed=(skin[:,:,:3]@base[...,None])[...,0]+skin[:,:,3]
        goal=adjust(posed,name)
        delta=np.linalg.solve(skin[:,:,:3],(goal-posed)[...,None])[...,0]
        raw=(base+delta)[:,[0,2,1]]*[1,-1,1]
        shape=body.data.shape_keys.key_blocks.get(name)
        if shape is None:shape=body.shape_key_add(name=name,from_mix=False)
        shape.value=0
        for v,co in zip(shape.data,raw):
            v.co=co
