"""Torso, feathering, four-toed feet and a feathered, undocked tail."""
import json
from math import cos, pi, sin, tau

import numpy as np
from mathutils import Vector

from .surface import Surface, blender, curve, ease, mix, rgb, shape, spot, tint


def bell(v, center, width):
    return np.exp(-((v-center)/width)**2)


def coat_colors(body, atlas):
    """Bake a continuous chest marking across the separate UV panels.

    Each pixel is sampled on the actual welded skin in the neutral pose.
    The arm socket then inherits the same fur as the surrounding ribs across
    the full range of shoulder motion.
    """
    mesh = body.data
    mesh.calc_loop_triangles()
    uv = np.array([(l.uv.x,1-l.uv.y) for l in mesh.uv_layers.active.data])*atlas.image.size-.5
    xyz = np.array([tuple(v.co) for v in mesh.vertices])[:,[0,2,1]]*[1,1,-1]
    field = np.zeros((atlas.image.height,atlas.image.width,3))
    painted = np.zeros(field.shape[:2],bool)
    for tri in mesh.loop_triangles:
        a,b,c = uv[list(tri.loops)]
        u,v,w = xyz[list(tri.vertices)]
        # Expand the UV triangles slightly at texel centres. A degenerate
        # projection would leave a hole in the cloth at that seam.
        i,j = np.floor(np.min([a,b,c],axis=0)).astype(int)
        r,t = np.ceil(np.max([a,b,c],axis=0)).astype(int)
        y,x = np.mgrid[j:t+1,i:r+1]
        bx,by = b-a
        cx,cy = c-a
        det = bx*cy-by*cx
        m = ((x-a[0])*cy-(y-a[1])*cx)/det
        n = ((y-a[1])*bx-(x-a[0])*by)/det
        inside = (m>=-1e-4)&(n>=-1e-4)&(m+n<=1.0001)
        xx,yy = x[inside],y[inside]
        field[yy,xx] = u + m[inside,None]*(v-u) + n[inside,None]*(w-u)
        painted[yy,xx] = True
    for tile,(ox,oy,width,height) in atlas.tiles.items():
        if not tile.startswith(('Torso','Axilla.','Foreleg.','Haunch.','Flank.')):
            continue
        pos = field[oy:oy+height,ox:ox+width]
        hit = painted[oy:oy+height,ox:ox+width]
        # Bleed the nearest painted texels around tiny seam islands.
        for _ in range(5):
            i,j = np.where(~hit)
            if not len(i):
                break
            for di,dj in [(1,0),(-1,0),(0,1),(0,-1)]:
                a,b = np.clip(i+di,0,height-1),np.clip(j+dj,0,width-1)
                use = hit[a,b] & ~hit[i,j]
                pos[i[use],j[use]] = pos[a[use],b[use]]
                hit[i[use],j[use]] = True
        x,h,z = np.moveaxis(pos,-1,0)
        ax = abs(x)
        front = ease(-.18,.46,z)
        warm = .28+.47*front+.22*bell(h,1.14,.53)-.16*x
        fur = tint(rgb('AF3A1A'),'E96C24',warm)
        # Darker caudal planes and a single warm light along the top line.
        fur = tint(fur,'8F2B1B',.21*ease(.36,.025,h))
        fur = tint(fur,'F18D43',.21*bell(z,-.56,.29)*bell(h,1.06,.44))
        fur = tint(fur,'FF9546',.28*bell(h,.58,.34)*bell(ax,.64,.126))
        # The silky bib breaks into three tapered tufts. The outer curl
        # and the tips catch a lighter edge against the copper shoulders.
        bib = np.interp(h,[0,.34,.50,.64,.79,.92,1.05,1.18,1.34,1.55,1.67],
                         [.10,.083,.058,.054,.099,.165,.193,.232,.218,.213,.178])
        bib += .033*bell(h,.915,.046)+.052*bell(h,1.149,.047)-.022*bell(h,1.062,.052)
        bib += .016*np.sin(32*h+3*x)*bell(h,1.148,.247)
        front = ease(-.02,.11,z)
        throat = (1-ease(bib-.009,bib+.009,ax))*front
        cream = tint(rgb('DC854C'),'FFDCA2',.96*ease(-.10,.41,z))
        cream = tint(cream,'B65326',.62*ease(1.27,1.56,h))
        fur = tint(fur,'662017',.76*front*bell(ax,bib+.006,.012)*ease(.66,.9,h))
        flick = 1.20-.183*ease(.104,.182,ax)
        cream = tint(cream,'F2A453',.66*bell(h,flick,.031)*ease(.077,.15,ax))
        for edge,low in [(.156,.892),(.084,.736)]:
            mark = low+.194*ease(edge-.035,edge+.032,ax)
            stroke = bell(h,mark,.044)*bell(ax,edge,.026)
            cream = tint(cream,'8B3821',.70*stroke)
        hollow = 1.232+.081*ease(.006,.097,ax)
        cream = tint(cream,'C3662C',.57*bell(h,hollow,.025)*ease(.1,.011,ax))
        ankle = .342+.028*np.sin(41*x+z*15)+.026*np.cos(24*x-z*21)
        white = (1-ease(ankle-.009,ankle+.009,h))*ease(.006,.075,z)
        sock = tint(rgb('EFAC70'),'FFDAA1',.51+.49*ease(.19,.34,z))
        fur = mix(mix(fur,cream,throat),sock,white)
        # One loose wave over the outer stifle, another along the back of
        # each leg. The marks follow the skin when the hip opens.
        outer = np.where(ax>.34,-z*232,5000)
        level = h*232
        # Carry the stifle arc around the haunch on one continuous
        # path. Measured from the side it turns inward at the rump.
        flank = np.where(ax>.19,(-z+(.56-ax)*ease(.61,.85,-z))*232,5000)
        curve(fur,flank,level,[(8,41,0),(28,84,2.3),(42,144,3.3),(78,176,3.9),
                               (107,185,4.1),(142,183,3.6),(168,176,3.1),(204,171,2.4),
                               (235,163,2.1),(254,147,0)],'601917',.87,1.9)
        curve(fur,flank,level,[(96,168,0),(126,170,6),(149,164,4.8),(169,151,0)],'F68B3F',.93,3)
        # Soft highlights on the top of the thighs wrap onto the back.
        glow = bell(flank,225,37)*bell(level,139,27)
        fur = tint(fur,'F8923B',.74*glow)
        curve(fur,outer,level,[(127,98,0),(149,81,2.6),(157,51,3.3),(150,32,2.4),(122,19,0)],'7D2518',.93,1.4)
        curve(fur,outer,level,[(128,74,0),(138,64,2.6),(144,39,0)],'9C331A',.87,1.7)
        curve(fur,flank,level,[(174,147,0),(197,154,4.7),(218,151,6),(249,124,0)],'FE9947',.72,5)
        # Fade the brushwork before the tucked skin at the tail base.
        rear,tufts = ax*232,fur.copy()
        curve(tufts,rear,level,[(26,62,0),(46,79,2.7),(63,114,0)],'712117',.93,1.8)
        curve(tufts,rear,level,[(49,32,0),(70,52,2.7),(73,70,2.7),(90,93,0)],'691915',.87,1.8)
        curve(tufts,rear,level,[(69,52,0),(71,76,1.9),(66,90,0)],'812719',.81,1.8)
        curve(tufts,rear,level,[(0,137,0),(0,185,2.3),(0,248,0)],'8D2C19',.29,2.1)
        fur = mix(fur,tufts,ease(-.62,-.78,z))
        atlas.paint(tile,lambda u,v:fur)


def sculpt_body(source, atlas):
    """Keep the continuous shoulder and flank edge loops used by the shared IK.

    The paws are cut at the carpus. The lower and upper banks of every other
    joint stay welded until the final export splits the clothes/contact panels.
    """
    body = Surface("Torso",atlas)
    mesh = source.data
    old_tiles = source.parent["coatTiles"].to_dict()
    panels = mesh.attributes["coat_panel"].data
    old_uv = mesh.uv_layers.active.data
    joints = {group.index:group.name for group in source.vertex_groups}
    lookup = {}
    wrists = {'L': [], 'R': []}
    for vertex in mesh.vertices:
        x, back, y = vertex.co
        z = -back
        w = {joints[group.group]:group.weight for group in vertex.groups}
        arm = next((joint[-1] for joint in w if joint.startswith(('Fore','ElbowFold'))), None)
        if arm:
            if y < .20:
                continue
            if y < .21:
                wrists[arm].append(len(body.points))
            # Spaniel feathering lies on the caudal edge of a straight forearm.
            sign = 1 if arm=='L' else -1
            feather = bell(y,.53,.144)*(1-ease(.111,.222,z))
            # Round the back of the elbow where its hair takes the
            # weight during a deep bow. Ease the inside of each arm.
            z += .041*feather
            x += .017*sign*bell(y,.483,.137)*ease(.23,.12,abs(x))
            sleeve = (1-ease(.344,.72,y))*ease(.13,.24,abs(x))
            x += .022*sign*sleeve
        else:
            # Strong neck, short loin and compact hips. Build the sternum
            # forward and leave the lateral shoulder sockets free to roll.
            front = ease(.10,.43,z)
            x *= 1-.041*bell(y,1.08,.34)-.131*bell(y,.54,.33)*ease(.15,.71,abs(x))
            x *= 1-.22*ease(1.27,1.70,y)
            z -= .007*front*bell(y,1.23,.25)
            z -= .069*bell(y,.468,.276)*ease(-.27,-.09,z)*ease(.09,-.04,z)
            z -= .127*ease(.19,.63,back)*bell(y,.94,.42)
            z += .031*ease(.18,.75,back)*bell(y,.37,.35)
            # The croup rounds out above the low tail socket. Sculpt the
            # neutral coat first so the fur follows the hips into a bow.
            croup = ease(.24,.69,back)*bell(y,.91,.363)*ease(.25,.71,y)
            z -= .057*croup
            y += .041*croup
        lookup[vertex.index] = body.point((x,y,z),w)
    for tile in old_tiles:
        if tile.startswith(('Torso.','Haunch.')) and tile not in atlas.tiles and tile.endswith(('start','end')):
            atlas.paint(tile,'B3441E')
    for face in mesh.polygons:
        if any(i not in lookup for i in face.vertices):
            continue
        ids = [lookup[i] for i in face.vertices]
        uv = np.array([(old_uv[i].uv.x,1-old_uv[i].uv.y) for i in face.loop_indices])*1024
        cx, cy = uv.mean(axis=0)
        tile = next(name for name,(a,b,w,h) in old_tiles.items() if a<=cx<a+w and b<=cy<b+h)
        a,b,w,h = old_tiles[tile]
        coords = (uv-[a+.5,b+.5])/[w-1.125,h-1.125]
        panel = panels[face.index].value
        if len(ids) > 4:
            # A side-to-side fan can fold over a narrow, concave end ring.
            # Form a tiny rounded pole and retain the UV disk around it.
            center = np.mean([body.points[i] for i in ids],axis=0)
            center[1] += .006 if tile.endswith('start') else -.004
            mid = body.point(center,body.weights[ids[0]])
            for i,j in enumerate(ids):
                k = (i+1)%len(ids)
                body.face([mid,j,ids[k]],[(.5,.5),coords[i],coords[k]],tile,panel=panel)
        else:
            body.face(ids,coords,tile,panel=panel)
    for side,ring in wrists.items():
        assert len(ring)==12, ('Unexpected carpus',side,len(ring))
        paw(body,side,ring)
    return body


def pads(u, v):
    x,z = (u-.5)*2, (v-.5)*2
    coat = tint(rgb('EFAE79'), 'FFD19B', ease(.92,.3,np.hypot(x,z)))
    # Four digital pads sit ahead of the broad, heart-shaped metacarpal pad.
    center = np.minimum(spot(x,z,0,-.127,.275,.232),spot(abs(x),z,.195,-.286,.181,.173,-.20))
    digits = np.minimum(spot(abs(x),z,.165,.448,.128,.186,.09),
                        spot(abs(x),z,.463,.234,.132,.171,-.38))
    d = np.minimum(center,digits)
    pad = tint(rgb('8D352C'),'B7513F',1-ease(.5,1,d))
    pad = tint(pad,'E88069',.62*ease(.32,.71,d)*ease(.96,.55,d)*ease(0,.35,z))
    coat = tint(coat,'5D241D',1-ease(.98,1.12,d))
    return mix(coat,pad,1-ease(.78,.90,d))


def dorsum(u, v):
    q = (u-.5)*tau
    coat = tint(rgb('EDAD76'),'FFD7A0',.64+.36*np.cos(q+.39))
    # Match the three clefts in the mesh. The middle two toes lead the foot.
    center = abs(q)
    gap = np.minimum(center,abs(center-pi/6))
    strength = ease(.23+.065*np.cos(q*6),.63,v)
    width = .009+.034*strength
    coat = tint(coat,'7D2A1B',strength*(1-ease(width-.014,width+.015,gap)))
    return coat


def paw(surf, side, wrist=None):
    """Turn twelve carpal edges into a 24-edge foot; keep the pad under load."""
    fore = wrist is not None
    tile = ('Foot.' if fore else 'HindPaw.')+side
    sole = ('Paw pads.' if fore else 'Hind pads.')+side
    panel = (2 if side=='L' else 1) if fore else None
    surf.atlas.paint(tile,dorsum)
    surf.atlas.paint(sole,pads)
    # height, fore-aft centre, half-width, forward radius
    if fore:
        rows = [(.170,.306,.113,.094),(.142,.329,.139,.146),(.111,.348,.150,.184),
                (.077,.363,.155,.188),(.046,.372,.142,.168),(.021,.385,.113,.133),
                (.007,.404,.084,.099),(.0025,.425,.045,.05)]
        x = .123 if side=='L' else -.195
        pivot = .015 if side=='L' else .009
    else:
        rows = [(.242,-.161,.065,.085),(.202,-.131,.106,.139),(.154,-.104,.144,.189),
                (.112,-.077,.169,.233),(.075,-.054,.178,.241),(.042,-.037,.158,.211),
                (.019,-.028,.126,.164),(.007,-.021,.09,.113),(.001,-.012,.046,.051)]
        x = .318 if side=='L' else -.385
        pivot = .003
    rings = []
    edge = len(rows)-5
    for row,(h,depth,rx,rz) in enumerate(rows):
        ring = []
        for k in range(24):
            q = (k/24-.5)*tau
            # Bring the edge loops together along each interdigital groove.
            tip = max(cos(q),0)
            cleft = float(k in (10,12,14))*tip
            arch = bell(h,.096,.052)
            z = depth+rz*cos(q)
            if not fore:
                z -= .097*ease(.24,.04,h)
            z += arch*(.015*tip-.024*cleft)
            y = h+.011*arch*tip*(1-cleft)
            paw_width = (1+.215*ease(-.55,.89,sin(q)*(1 if side=="L" else -1))) if fore else .94
            xx = x+pivot*ease(.1,.19,h)+paw_width*rx*sin(q)
            if fore:
                seam = 871-6*cos(q)
                influence = 1-ease(seam-99,seam+99,976-400*h)
                groups = {'ForePaw.'+side:1-influence,'ForeLower.'+side:influence}
            else:
                groups = {'HindPaw.'+side:1}
            ring.append(surf.point((xx,y,z),groups))
        rings.append(ring)
    if fore:
        for i in range(12):
            a,b = wrist[i],wrist[(i+1)%12]
            l,c,r = [rings[0][(2*i+k)%24] for k in range(3)]
            u,m,v = i/12,(i+.5)/12,(i+1)/12
            for ids,uv in [([a,l,c],[(u,0),(u,.14),(m,.14)]),
                           ([a,c,b],[(u,0),(m,.14),(v,0)]),
                           ([b,c,r],[(v,0),(m,.14),(v,.14)])]:
                surf.face(ids,uv,tile,panel=panel)
    else:
        surf.cap(rings[0],False,center=(x,.254,-.17))
    for j in range(edge):
        a = .14 if fore else 0
        surf.band(rings[j],rings[j+1],a+(1-a)*j/edge,a+(1-a)*(j+1)/edge,tile,panel=panel)
    radii = (.49,.426,.334,.229,.117)

    def disk(i,k):
        angle = (k/24-.5)*tau
        return (.5+radii[i]*sin(angle),.5+radii[i]*cos(angle))

    for j in range(edge,len(rings)-1):
        a,b = rings[j:j+2]
        for k in range(24):
            l = (k+1)%24
            t = j-edge
            surf.face([a[k],b[k],b[l],a[l]],[disk(t,k),disk(t+1,k),disk(t+1,l),disk(t,l)],sole,panel=panel)
    center = surf.point((x,rows[-1][0],.4275 if fore else rows[-1][1]-.097),{('ForePaw.' if fore else 'HindPaw.')+side:1})
    for k in range(24):
        l = (k+1)%24
        surf.face([center,rings[-1][l],rings[-1][k]],[(.5,.5),disk(-1,l),disk(-1,k)],sole,panel=panel)


# Five levers of the same length as the shared solver, carried low from
# the croup. The three distal links continue the curve around the hock.
# The last link ends at the actual skin contact, including the tip cap.
def tail_bones(rig):
    chain = [rig.data.edit_bones['Tail.%02d'%n] for n in range(1,6)]
    old = np.array([[b.head.x,b.head.z,-b.head.y] for b in chain]+[[.6625,.795,-.690]])
    lengths = np.linalg.norm(np.diff(old,axis=0),axis=1)
    directions = np.array([[.530,-.20,-.450],[.286,-.027,-.021],[.292,-.003,.097],
                           [.18,.03,.118],[.104,.04,.132]])
    directions /= np.linalg.norm(directions,axis=1,keepdims=True)
    new = np.vstack([old[0],old[0]+np.cumsum(directions*lengths[:,None],axis=0)])
    for i,bone in enumerate(chain):
        bone.head = blender(new[i])
        bone.tail = blender(new[i+1])
    return old,new


def feather_guide(joints):
    # Interpolate along the silk around the spine of the tail. The first
    # locks curl clear of the hind legs even with a fully extended paw.
    guide = np.array([
        (.005,.646,-.594),(.020,.561,-.758),(.105,.489,-.907),
        (.225,.425,-1.001),(.372,.373,-1.051), joints[1],
        (.641,.322,-1.082),(.739,.314,-1.091), joints[2],
        (.937,.304,-1.068),(1.037,.303,-1.036), joints[3],
        (1.199,.312,-.951),(1.261,.324,-.909), joints[4],
        *[joints[4]+(joints[5]-joints[4])*w for w in (.258,.51,.731,.919,1)]])
    radii = [.072,.091,.108,.123,.134,.142,.147,.149,.150,.148,.14,.13,
             .117,.103,.089,.077,.062,.045,.024,.005]
    return np.column_stack([guide,radii])


def plume(atlas,guide):
    def paint(u,v):
        q = (u-.5)*tau
        col = tint(rgb('AD411D'),'DE6525', .52+.48*np.cos(q-.32))
        for sign in [-1,1]:
            # Paint in arc length. The longer longitudinal UV axis has
            # roughly twice the density of the circumferential axis.
            x = sign*q*28
            y = v*290
            curve(col,x,y,[(57,53,0),(45,95,2.4),(35,115,2.8),(31,138,1.5),(33,148,0)],'912B16',.9,1.5)
            curve(col,x,y,[(63,89,0),(52,119,2.0),(55,144,2.7),(42,174,2.3),(31,202,0)],'6A1812',.92,1.1)
            curve(col,x,y,[(62,161,0),(54,187,2.6),(43,211,3.2),(48,237,2.8),(42,266,0)],'60191A',.86,1.1)
            curve(col,x,y,[(38,148,0),(25,174,2.3),(23,198,2.7),(27,229,1.9),(19,247,0)],'8A2317',.93,1.5)
            curve(col,x,y,[(28,74,0),(16,101,3.4),(15,133,2.9),(20,164,0)],'FF9D45',.89,2.1)
            curve(col,x,y,[(43,183,0),(32,209,2.7),(35,239,3.6),(31,267,0)],'F9943D',.88,2.2)
        return col

    atlas.paint('Tail',paint)
    obj = Surface('Tail',atlas)
    tangent = np.gradient(guide[:,:3],axis=0)
    tangent /= np.linalg.norm(tangent,axis=1,keepdims=True)
    up = np.array([.0,1.,.0])
    rings = []
    for i,(cx,cy,cz,r) in enumerate(guide):
        t = tangent[i]
        up -= t*np.dot(t,up)
        up /= np.linalg.norm(up)
        across = np.cross(t,up)
        factor = np.interp(i,[3,6.5,9.5,12.5,15.5],[0,1,2,3,4])
        a,b = int(factor),min(4,int(factor)+1)
        alpha = ease(0,2.25,i)
        w = {'Pelvis':1-alpha,f'Tail.{a+1:02d}':alpha*(1-factor+a)}
        if b!=a:
            w[f'Tail.{b+1:02d}'] = alpha*(factor-a)
        ring = []
        for k in range(12):
            q = (k/12-.5)*tau
            # Waves mostly affect the feathered underside. The collision
            # edge at the very tip remains round.
            lock = .085*bell(i,8,4)*sin(4*q+.69*i)
            radial = up*cos(q)+.82*across*sin(q)
            ring.append(obj.point([cx,cy,cz]+radial*r*(1+lock),w))
        rings.append(ring)
        if i:
            obj.band(rings[i-1],ring,(i-1)/19,i/19,reverse=True)
    for index,end in [(0,False),(-1,True)]:
        tile = 'Tail.'+('end' if end else 'start')
        atlas.cap(tile,'Tail',end)
        ring = rings[index]
        # Keep exactly twelve vertices per ring, including both caps.
        for i in range(1,11):
            ids = (0,i,i+1)
            coords = [( .5+.48*cos(tau*k/12),.5+.48*sin(tau*k/12)) for k in ids]
            obj.face([ring[k] for k in ids],coords,tile,reverse=not end)
    return obj


def plume_shapes(tail,poses,joints,coats):
    """Rebase the contact sculpts onto the spaniel's low tail chain.

    The FABRIK solver preserves segment lengths. Each final joint therefore
    lands at the reference point and swings from its own local direction
    onto the solved direction. Match that rotation before inverse skinning.
    """
    old,new = joints
    base = feather_positions(tail)
    tail.shape_key_add(name='Basis')
    taps = {}
    for name in ('Tap','ShortTap'):
        matrices = poses[name].copy()
        for i in range(5):
            key = f'Tail.{i+1:02d}'
            m = np.reshape(matrices[key],(3,4))
            origin = m[:,:3]@old[i]+m[:,3]
            direction = m[:,:3]@(old[i+1]-old[i])
            align = Vector(new[i+1]-new[i]).rotation_difference(Vector(direction))
            rot = np.array(align.to_matrix())
            matrices[key] = np.column_stack([rot,origin-rot@new[i]])
        taps[name] = matrices

    def press(posed,name):
        # The last four rings follow Tail.05. In each solved reach,
        # flatten only the underside against the key, allowing for
        # the steeper roll when a letter follows Space. Leave a thin
        # pad below the contact marker throughout the handoff.
        surface = coats.drape(posed,name,feline=False)
        tip = taps[name]['Tail.05'] @ np.r_[new[-1],1.]
        slope,pad = (.23,.00125) if name=='Tap' else (.15,.001)
        normal = np.array([0.,1.,slope])
        normal /= np.linalg.norm(normal)
        rings = surface.reshape(-1,12,3)
        # Leave room for the wrist to pass over the upper feathering
        # on the return from the home row, especially on shorter boards.
        n = np.arange(len(rings))
        sweep = ease(11,14.5,n)*(1-ease(15,18,n))
        loft = rings-rings.mean(axis=1,keepdims=True)
        # The brush flattens only on the inward edge as it swings past
        # the thigh. Retain the broad feathered crest above the key bed.
        section = np.ones(len(n))
        section[:12] = [1,1.16,1.29,1.58,1.768,1.858,1.873,1.80,1.71,1.66,1.333,1.105]
        extra = (section-1)*np.linalg.norm(loft,axis=2).mean(axis=1)
        hip = ease(2,6,n)
        rings += (section-1)[:,None,None]*loft
        outward = np.column_stack([.81*hip*(1-.30*ease(6,9,n)),.49*hip,-.92*(1-hip)])
        rings += (extra[:,None]*outward)[:,None,:]
        # Compress the outermost feathers without pushing the inner
        # edge through the thigh as the brush swings to the front.
        outside = ease(-.035,.044,loft[:,:,0]-loft[:,:,2])
        rings[:,:,0] -= (.052*ease(1,5,n)*(1-ease(6,11,n)))[:,None]*outside
        rings[:,:,2] += (.039*ease(0,3,n)*(1-ease(3,7,n)))[:,None]*outside
        skirt = ease(1,4,n)*(1-ease(8,12,n))
        lower = 1-ease(-.075,.012,loft[:,:,1])
        rings[:,:,1] -= .053*skirt[:,None]*lower
        # Bring the sleeve from the pelvis to the low socket on a reach.
        rings[:2] += np.array([.045,-.089,-.084])*np.array([1,.28])[:,None,None]
        # Sweep the expanded crest away from the hip, retaining the
        # space inside the curve for the planted hock.
        rings[:,:,0] += .014*ease(2,5,n)[:,None]*(1-ease(6,10,n))[:,None]
        curl = np.maximum(0,loft[:,:,1]+loft[:,:,2])
        pressure = .31 if name=='ShortTap' else .10
        rings[:,:,1:] -= (curl*sweep[:,None]*pressure)[...,None]
        fan = ease(9,13,n)*(1-ease(13.5,15,n))
        rings[:,:,0] += fan[:,None]*.20*np.minimum(loft[:,:,0],0)
        # Reopen the feathering above the bar. Keep the inner edge of
        # the wrist channel and the terminal key contact in place.
        lift = ease(10,14,n)*(1-ease(17,19,n))
        rim = rings-rings.mean(axis=1,keepdims=True)
        rim *= ease(-.054, .02, rim[:,:,0])[:,:,None]
        rim[:,:,0] = np.maximum(0,rim[:,:,0])
        rim[:,:,1] = np.maximum(0,rim[:,:,1])
        rings += (lift*.172)[:,None,None]*rim
        end = rings[-4:]
        depth = (end-tip)@normal+pad
        end += np.maximum(-depth,0)[...,None]*normal
        return surface

    coats.sculpt(tail,base,taps,press)
    # During a change of stance the rig carries the centreline. The coat
    # can still puff in a greeting, stream in a stretch, or squash against
    # the table without detaching the last ring from the contact marker.
    rings = base.reshape(20,12,3)
    radial = rings-rings.mean(axis=1,keepdims=True)
    n = np.arange(len(rings))
    gather = (ease(0,5,n)*(1-ease(12,17,n)))[:,None]
    # The first tufts tuck under the bend as the hock sinks.
    tucked_base = {
        'Crouch':(1.10,.90,.011), 'Loaf':(1.36,.87,.011),
        'SideRest':(1.36,.84,.017), 'BoardRest':(1.29,.89,.011)
    }
    flow = ease(4,6,np.arange(20))[:,None,None]
    for name,width,height,drop in [
            ('Coil',1.391,1.28,.023),('Reach',1.43,1.33,.005),('Crouch',1.72,1.20,-.037),
            ('Loaf',1.64,1.16,-.028),('SideRest',1.66,1.13,-.025),('BoardRest',1.704,1.15,-.026)]:
        fur = rings.copy()
        change = radial*[width-1,height-1,width-1]
        change[:,:,1] -= drop
        if name=='Coil':
            # Lift individual tufts along the outer edge of the plume.
            for i in range(3,17):
                change[i,:,1] += (.023*sin(i*1.35)+.016*cos(i*.74))*ease(-.07,.12,radial[i,:,1])
            # Let the root travel backwards before rounding the rump.
            fur[:,:,0] -= (.152*ease(0,2.5,n)*(1-ease(3,8,n)))[:,None]
            change[:,:,2] -= .143*bell(n,7,5.4)[:,None]
            taper = (.146*ease(3,8,n)+.10*ease(11,14,n))*(1-ease(14,17,n))
            change -= radial*taper[:,None,None]
        elif name in tucked_base:
            wide,high,lower = tucked_base[name]
            tucked = radial*[wide-1,high-1,wide-1]
            tucked[:,:,1] -= lower
            change = tucked+(change-tucked)*flow
            fur[:2] += np.array([.027,-.055,-.027])*np.array([1,.31])[:,None,None]
        if name != 'Coil':
            # Carry the same taper into the lower and raised poses.
            # Leave the underside of the sleeping brush on the desk.
            # A standing dog extends the brush back past the hock.
            active = name in ('Crouch','Reach')
            if active:
                fur[:,:,0] -= (.088*ease(0,2.5,n)*(1-ease(3,8,n)))[:,None]
                change[:,:,2] -= .096*bell(n,6,5.1)[:,None]
            trim = ((.105 if active else 0)*ease(5,8,n)+.212*ease(9,13,n))*(1-ease(14,16,n))
            change -= radial*trim[:,None,None]
        fur += change*gather[:,:,None]
        if name == 'Coil':
            # Reorient the sleeve with the new curve at the tail root.
            # A translated cross-section alone would shear the feathering.
            before = np.gradient(rings.mean(axis=1),axis=0)
            center = fur.mean(axis=1)
            after = np.gradient(center,axis=0)
            for j in range(1,5):
                turn = Vector(before[j]).rotation_difference(Vector(after[j]))
                fur[j] = center[j]+(fur[j]-center[j])@np.array(turn.to_matrix()).T
        shape(tail,name,fur.reshape(-1,3))


def round_croup(trunk):
    """Curve the long dorsal edges between the shoulder and the tail."""
    import bmesh
    mesh = bmesh.new()
    mesh.from_mesh(trunk.data)
    dorsal = [edge for edge in mesh.edges
              if all(abs(v.co.x)<.24 and v.co.y>.43 and .71<v.co.z<1.27 for v in edge.verts)
              and abs(edge.verts[0].co.z-edge.verts[1].co.z)>.071]
    # Interpolate the weights and the existing poses together, without
    # moving the sockets or changing the linework on the lower thigh.
    bmesh.ops.subdivide_edges(mesh, edges=dorsal, cuts=1, use_grid_fill=True, smooth=.20)
    bmesh.ops.triangulate(mesh, faces=[f for f in mesh.faces if len(f.verts)>4])
    mesh.to_mesh(trunk.data)
    mesh.free()
    trunk.data.update()


def profile(trunk,tail):
    """Give edited coats volume away from the moving feathering."""
    # Keep the buttock immediately under the low tail at its original
    # width so the plume can turn around it to reach Space.
    keys = trunk.data.shape_keys.key_blocks
    for base,wide in zip(keys['Basis'].data,keys['Girth'].data):
        wide.co.x += (base.co.x-wide.co.x)*ease(.43,.73,base.co.y)

    rings = feather_positions(tail).reshape(20,12,3)
    radial = rings-rings.mean(axis=1,keepdims=True)
    # The underside is already combed flat where it meets the desk.
    # The longer feathers spread across the back and lift off the top.
    i = np.arange(len(rings))
    softness = ease(4,10,i)*(1-ease(14,19,i))
    fill = softness[:,None]*ease(-.08,.055,radial[:,:,1])
    plume = rings+radial*fill[:,:,None]*[.41,.55,.41]
    key = tail.data.shape_keys.key_blocks['Plume']
    key.data.foreach_set('co',blender(plume).astype('f').ravel())


def body_shapes(body, tail, joints, coats, shared):
    """Rebuild every pose on the new anatomy in the common IK reference frames."""
    poses = json.loads((shared/'inkpaw_rest_poses.json').read_text())
    data = body.data
    points = np.array([tuple(v.co) for v in data.vertices])[:,[0,2,1]]*[1,1,-1]
    fore = np.zeros(len(points),bool)
    right = fore.copy()
    for face,attr in zip(data.polygons,data.attributes['coat_panel'].data):
        if attr.value in (1,2):
            fore[list(face.vertices)] = True
            right[list(face.vertices)] = attr.value==1
    anchors = np.where(fore,1-ease(.72,.96,points[:,1]),0)
    edges = np.asarray([e.vertices[:] for e in data.edges])
    edges = np.concatenate([edges,edges[:,::-1]]).T
    body.shape_key_add(name='Basis')

    def rest(posed,name):
        out = coats.tuck(posed,edges,anchors,points,fore,right,name,feline=False)
        # Lower the shoulder joints without flattening the rib cage.
        # In this pose the paws and the lower flank already bear weight.
        # Round out the arch between them, carrying the spine back over
        # the folded thigh as the chest settles onto the wrists.
        x,h,z = out.T
        arch = (1-anchors)*ease(.038,.205,h)
        arch *= {'Loaf':1.,'SideRest':1.12,'BoardRest':.91}[name]
        clearance = 1-.89*ease(.09,.39,x)*(1-ease(.09,.50,z))
        out[:,0] += .121*(x+.065)*arch*clearance
        out[:,1] += .345*(h-.039)*arch
        out[:,2] -= .185*(.82-z)*arch*clearance
        # As the dog folds the hock, spread the guard hairs along the
        # low back. Leave room beside the right thigh for the tail.
        coat = arch*ease(.24,.68,h)*ease(.35,.03,z)
        out[:,1] += .032*coat
        out[:,2] -= .071*coat*ease(.14,.78,-z)*clearance
        # Fill above the folded hind leg. The keyboard already
        # raises the chest, so less arch is needed there.
        fill = coat*(.64 if name=='BoardRest' else 1.)
        out[:,0] += .145*(x+.065)*fill*clearance
        out[:,1] += .105*(h-.039)*fill
        out[:,2] -= .085*(.82-z)*fill*clearance
        coats.relax(out, edges, coat*ease(.62, 1.02, h), 5)
        return out

    def stance(posed,name):
        out = coats.contour(posed,edges,anchors,name)
        out[:,0] *= 1-.064*ease(.26,.67,abs(out[:,0]))*(1-anchors)
        if name=='Sit':
            # The forechest rests between the elbows. Give the full thigh
            # room to fold over the hock, retaining a short, rising loin.
            mass = (1-anchors)*ease(.22,.79,-points[:,2])
            out[:,2] -= .189*mass*bell(out[:,1],.72,.599)
            out[:,1] += .079*mass*bell(out[:,1],.762,.42)
            out[:,2] -= .030*mass*bell(out[:,1],.70,.25)*ease(.31,.69,out[:,1])
            out[:,1] -= .01*mass*bell(out[:,1],1.113,.16)
            out[:,2] += .025*(1-anchors)*ease(.03,.36,points[:,2])*bell(out[:,1],1.20,.29)
        else:
            arch = (1-anchors)*ease(.041,.41,out[:,1])
            arch *= .074 if name=='Crouch' else .047
            out[:,0] += arch*out[:,0]
            out[:,1] += arch*(out[:,1]-.04)
            out[:,1] += .048*(1-anchors)*ease(.29,.73,-points[:,2])*ease(.26,.8,out[:,1])
        return out

    loaf = {k:poses[k] for k in ('Loaf','SideRest','BoardRest')}
    upright = {k:poses[k] for k in ('Sit','Crouch','Reach')}
    coats.sculpt(body,coats.folded(points,fore,right),loaf,rest)
    coats.sculpt(body,points,upright,stance)
    coats.paw_shapes(body,points,fore,right)
    round_croup(body)
    plume_shapes(tail,poses,joints,coats)


def feather_positions(tail):
    return np.asarray([tuple(v.co) for v in tail.data.vertices])[:,[0,2,1]]*[1,1,-1]
