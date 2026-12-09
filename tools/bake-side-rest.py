"""Bake registered chest-to-side rolls. Coordinates are in the 720x360 rest illustration."""
import base64, importlib.util, io, json, sys
from pathlib import Path
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("rest",root/"tools/bake-rest-motion.py")
rest=importlib.util.module_from_spec(spec)
spec.loader.exec_module(rest)
# In this atlas the whole tile uses drawing coordinates instead of desk coordinates.
w,h=480,240
rest.X,rest.Y=np.meshgrid(np.linspace(0,720,w),np.linspace(0,360,h))
rest.xs=np.linspace(-5,725,90);rest.ys=np.linspace(-5,365,50)
xx,yy=np.meshgrid(rest.xs,rest.ys);rest.grid=np.stack((xx,yy),-1).reshape(-1,2)

def bake(id):
    p=root/'assets/pose-sources'
    reg=json.loads((root/'tools/side-poses'/f'{id}.json').read_text())
    # Fit by opaque bounds, never by stretching to the output aspect ratio.
    photo=Image.open(p/f'{id}-side.png').convert('RGBA')
    photo=photo.crop(photo.getchannel('A').point(lambda x:255 if x>110 else 0).getbbox())
    x,bottom,width=reg['placement']
    photo=photo.resize((2*width,round(2*width*photo.height/photo.width)),Image.Resampling.LANCZOS)
    end=Image.new('RGBA',(1440,720));end.alpha_composite(photo,(2*x,bottom*2-photo.height))
    src=rest.field(Image.open(p/f'{id}-chin.png'),6);dst=rest.field(end,6)
    data=np.array(list(reg['points'].values())+reg['contour'],dtype=float)
    a,b=data[:,:2],data[:,2:]
    atlas=Image.new('RGBA',(4*w,4*h))
    for i in range(16):
        u=i/15
        # The head tips first, the hip follows, both remain on the same floor.
        lead=np.clip(1-(a[:,0]-245)/160,0,1)
        q=np.clip(u+.14*np.sin(np.pi*u)*(lead-.4),0,1)[:,None]
        mid=a+(b-a)*q
        f=rest.sample(src,rest.lookup(mid,a),(720,360));g=rest.sample(dst,rest.lookup(mid,b),(720,360))
        df,dg=f[:,:,3],g[:,:,3];blend=u*u*(3-2*u)
        dist=df*(1-blend)+dg*blend
        alpha=np.clip(.5+dist*.4,0,1)
        # Pigment hands off across the body once, avoiding two superimposed eyes.
        cut=.38+.20*np.clip(rest.X/650,0,1)
        pigment=np.clip((u-cut-.035)/.012,0,1)
        one=np.clip((df+2)/4,0,1);two=np.clip((dg+2)/4,0,1)
        wa=one*(1-pigment*two);wb=two*(1-(1-pigment)*one)
        # Where a shoulder crosses the old outer sticker edge, extend its
        # coat colour inward. Keeping both white rims makes a moving leg ghost.
        interior=np.clip((dist-3)/5,0,1)*min(1,u*9,(1-u)*9)
        core_a=f[:,:,:3]+(f[:,:,4:]-f[:,:,:3])*(interior*np.clip((6-df)/4,0,1))[:,:,None]
        core_b=g[:,:,:3]+(g[:,:,4:]-g[:,:,:3])*(interior*np.clip((6-dg)/4,0,1))[:,:,None]
        rgb=(core_a*wa[:,:,None]+core_b*wb[:,:,None])/np.maximum(.0001,(wa+wb)[:,:,None])
        if id=='inkpaw':
            # Carry one complete coat through the roll. The head, front foot and
            # rump change source together after the foreleg has crossed the chest.
            drawing=f if i<8 else g
            rgb=drawing[:,:,:3];alpha=np.clip(.5+drawing[:,:,3]*.55,0,1)
        tile=Image.fromarray((np.clip(np.dstack((rgb,alpha)),0,1)*255+.5).astype('uint8'))
        atlas.paste(tile,((i%4)*w,(i//4)*h))
    enc=io.BytesIO();atlas.save(enc,'WEBP',quality=94,method=5,exact=True)
    key='side-'+id;data=base64.b64encode(enc.getvalue()).decode()
    (root/'companion/web/pet-art'/f'{key}.texture.js').write_text(f'K.petArtPayload("{key}","data:image/webp;base64,{data}",'+json.dumps(reg['points'],separators=(',',':'))+');\n')
if __name__=='__main__':
    for name in sys.argv[1:] or sorted(p.stem for p in (root/'tools/side-poses').glob('*.json')):bake(name)
