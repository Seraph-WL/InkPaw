"""Draw Inkpaw's lowering pose with the same two planted forelegs in every cel.

Run python tools/bake-rest-motion.py inkpaw. Coordinates refer to the 328x334
registration stage. The two columns are the seated and chest-down key poses.
"""
import re
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

# One closed ink shape per articulated mass. Cubic knots correspond in the two
# poses, so the front elbow bends while the toe stays attached to the foreleg.
RUMP = (
    'M130 124 C143 118 181 119 193 131 C199 144 206 163 210 181 C218 203 220 218 212 234 C206 246 189 249 165 248 C143 250 111 252 101 240 C88 224 90 205 97 185 C101 165 112 144 130 124 Z',
    'M128 212 C144 207 161 218 176 217 C190 217 202 206 216 206 C235 201 252 212 260 230 C266 240 271 260 259 270 C242 276 213 278 192 278 C162 280 108 287 91 279 C80 273 84 255 95 242 C103 230 113 217 128 212 Z')
BIB = (
    'M127 121 C122 132 113 149 114 159 C115 172 123 180 127 192 C133 205 143 219 158 223 C172 217 186 198 191 180 C195 168 203 162 202 151 C199 139 194 128 188 122 C172 115 140 115 127 121 Z',
    'M97 227 C89 233 85 243 88 252 C90 257 93 260 99 262 C107 271 117 279 126 282 C139 276 150 269 158 261 C167 255 171 244 165 233 C162 225 157 220 152 217 C134 218 116 222 97 227 Z')
WHITE='#fbf2f0'
INK='#20171b'
FUR='#1c151a'
PAPER='#fffaf2'

def trace(data):
    tokens=re.findall(r'[MCZ]|-?(?:\d*\.\d+|\d+)',data)
    i=0; pts=[]; start=None
    while i<len(tokens):
        op=tokens[i];i+=1
        if op=='Z':pts.append(start);continue
        count=2 if op=='M' else 6
        arr=np.array(tokens[i:i+count],dtype=float).reshape(-1,2);i+=count
        if op=='M':
            start=arr[0];pts.append(start)
        else:
            a=pts[-1];b,c,d=arr
            for k in range(1,17):
                u=k/16;v=1-u
                pts.append(v**3*a+3*v*v*u*b+3*v*u*u*c+u**3*d)
    return np.array(pts)

def source_head(rest):
    # Follow the existing dark jaw line exactly. Keep the outer paper edge on
    # the ears and cheeks and leave the illustrated shoulders to the body rig.
    src=rest.convert('RGBA').resize((1440,720),Image.Resampling.LANCZOS)
    p=trace('M72 16 C124 10 238 13 303 19 C308 61 300 142 285 159 C273 178 244 198 220 204 C187 213 148 207 125 197 C109 191 93 180 82 169 C67 140 67 61 72 16 Z')
    mask=Image.new('L',src.size);ImageDraw.Draw(mask).polygon([tuple(x) for x in (p*2)],fill=255)
    alpha=np.minimum(np.asarray(src.getchannel('A')),np.asarray(mask));src.putalpha(Image.fromarray(alpha));return src

def stage_image(im,corners,dims):
    a,b,c=np.asarray(corners)
    forward=np.column_stack(((b-a)/dims[0],(c-a)/dims[1]))
    inv=np.linalg.inv(forward);off=-inv@a
    return im.transform((656,668),Image.Transform.AFFINE,
        tuple(np.column_stack((inv*np.array(im.size)[:,None]/np.array(dims)[:,None]/2,
            off*np.array(im.size)/np.array(dims))).flatten()),Image.Resampling.BICUBIC)

def bake_frames(sit,rest,stage):
    size=4;shape=(328*size,334*size)
    face=source_head(rest)
    # Match the face by its eyes and jaw rather than by the artwork margins.
    start=np.array([[76.5,47.7],[399.1,47.7],[76.5,194.6]])
    def outline(v):
        p=trace(v);length=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
        u=np.linspace(0,length[-1],140)
        return np.column_stack([np.interp(u,length,p[:,axis]) for axis in [0,1]])
    paths={k:(outline(v[0]),outline(v[1])) for k,v in [('rump',RUMP),('bib',BIB)]}
    def draw(g,p,fill,edge=None,width=1):
        xy=[tuple(v) for v in np.rint(p*size).astype(int)]
        if fill:g.polygon(xy,fill=fill)
        if edge:g.line(xy,fill=edge,width=max(1,round(width*size)),joint='curve')
    def interp(u,a,b):return (1-u)*np.array(a)+u*np.array(b)
    for i in range(16):
        u=i/15
        if i==0:yield sit.convert('RGBA');continue
        if i==15:yield stage_image(rest,stage,(720,360));continue
        pic=Image.new('RGBA',shape);g=ImageDraw.Draw(pic)
        path=lambda name:interp(u,*paths[name])
        draw(g,path('rump'),FUR)
        # Round hock, a low folded foot and narrowing toes. The far hind paw
        # passes behind the chest, never emerging between the two front toes.
        def paw(center,rx,ry,side):
            x,y=center;p=trace('M-1 0 C-1 -.6 -.6 -1 0 -1 C.6 -1 1 -.55 1 0 C1 .46 .74 .57 .14 .57 C-.51 .57 -1 .50 -1 0 Z')
            draw(g,p*np.array([rx,ry])+[x,y],WHITE,INK,1.0)
            for j in [-.29,.22]:
                xx=x+rx*j
                toe=trace('M0 0 C-.5 1 -.5 2 .15 3')
                draw(g,toe*[.78,max(.34,ry*.09)]+[xx,y+ry*.19],None,INK,.70)
        paw(interp(u,[120,242],[151,272]),11.6-2*u,12-5*u,-1)
        paw(interp(u,[190,242],[204,273]),13-2*u,13-5*u,1)
        haunch=interp(u,trace('M205 182 C212 199 211 216 205 229'),
                        trace('M237 218 C223 224 216 244 220 256'))
        draw(g,haunch,None,'#473a40',1.5)
        # A moving centre line retains a round tail even as an upright hook
        # uncurls in front of the hock; independently morphed rims can cross.
        sweep=interp(u,trace('M202 235 C221 230 232 217 231 198 C232 185 227 175 221 175'),
                      trace('M253 229 C274 249 265 268 250 270 C235 274 220 270 210 267'))
        radius=interp(u,7.1,8.0)
        for width,ink in [(radius+.62,'#66575d'),(radius,FUR)]:
            for v in sweep:
                x,y=v*size;r=width*size
                g.ellipse((x-r,y-r,x+r,y+r),fill=ink)
        draw(g,path('bib'),WHITE,INK,1.1)
        # The outer edge is one continuous white foreleg from brisket to toes.
        for j in [0,1]:
            if j==0:
                seat='M118 154 C117 167 124 180 127 196 C129 213 129 230 129 239 C127 249 132 253 143 252 C151 252 155 251 155 245 C154 230 154 206 155 194'
                lie='M88 246 C84 251 85 255 87 260 C91 265 83 268 84 275 C83 282 89 286 104 285 C113 285 124 285 124 280 C124 273 120 263 116 257'
            else:
                seat='M201 154 C201 168 191 181 187 197 C184 215 181 232 181 241 C184 251 175 253 165 252 C158 252 156 250 157 243 C158 225 159 208 162 194'
                lie='M164 240 C172 250 160 259 155 262 C172 258 178 266 177 274 C176 281 158 282 146 282 C138 284 126 285 125 280 C125 272 135 263 140 258'
            p=interp(u,trace(seat),trace(lie));draw(g,p,WHITE)
            # Only outline the toes and the inner leg; the upper chest is shared.
            draw(g,p[13:],None,INK,1.05)
            # As the wrist folds the dorsal edge of the same white pad comes
            # into view. Its toe divisions stay on the rounded front edge.
            if u>.28:
                arc=interp(u,trace('M131 245 C129 239 137 236 141 238 C147 237 152 240 153 245'),
                    trace('M85 275 C86 267 95 263 102 264 C111 264 119 270 122 277')) if j==0 else interp(u,
                    trace('M159 245 C159 240 166 236 171 238 C177 237 181 240 181 243'),
                    trace('M126 279 C128 273 130 269 138 266 C150 262 160 260 167 262'))
                k=min(1,(u-.28)/.48)
                pigment=tuple(round(a+(b-a)*k) for a,b in zip((251,242,240),(44,30,37)))
                draw(g,arc,None,pigment,.95)
            x,y=interp(u,[142+24*j,248],[105+41*j,280-2*j])
            for offset in [-4,4]:
                draw(g,trace('M0 0 C-.7 1.5 -.8 3 -.2 4')+[x+offset,y-2],None,INK,.74)
        head=stage_image(face,interp(u,start,stage),(720,360))
        pic.alpha_composite(head.resize(shape,Image.Resampling.LANCZOS))
        # One sticker rim around the combined silhouette, never behind the toes.
        a=pic.getchannel('A');rim=Image.new('RGBA',shape,PAPER);rim.putalpha(a.filter(ImageFilter.MaxFilter(9)))
        rim.alpha_composite(pic)
        yield rim.resize((656,668),Image.Resampling.LANCZOS)
