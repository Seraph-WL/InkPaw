"""Bake inbetweens from original paintings and an app-rendered, planted crouch.
Run from the project root with numpy, scipy and Pillow. All units in the pin
files are drawing or reference-stage pixels, independent of display density.
"""
import base64, io, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.interpolate import RectBivariateSpline
from scipy.ndimage import distance_transform_edt, map_coordinates

ROOT=Path(__file__).resolve().parents[1]
TILE=320
BOX=(55,39,311,295)
X,Y=np.meshgrid(np.linspace(BOX[0],BOX[2],TILE),np.linspace(BOX[1],BOX[3],TILE))
xs=np.linspace(BOX[0]-4,BOX[2]+4,72);ys=np.linspace(BOX[1]-4,BOX[3]+4,72)
xx,yy=np.meshgrid(xs,ys);grid=np.stack([xx,yy],-1).reshape(-1,2)

def project(uv,corners,dimensions):
    a,b,c=np.array(corners)
    return a+(uv[:,0:1]/dimensions[0])*(b-a)+(uv[:,1:2]/dimensions[1])*(c-a)

def field(im, rim):
    rgba=np.asarray(im.convert('RGBA'),dtype=np.float32)/255
    inside=rgba[:,:,3]>.5
    dist,indices=distance_transform_edt(~inside,return_indices=True)
    signed=distance_transform_edt(inside)-dist
    # Extend the pigment under transparent texels before interpolating outlines.
    rgba[:,:,:3]=rgba[indices[0],indices[1],:3]
    # At a changing tail/hip silhouette the old white sticker rim can end
    # up inside the new body. Extend interior pigment under that rim.
    core_indices=distance_transform_edt(signed<rim,return_distances=False,return_indices=True)
    core=rgba[core_indices[0],core_indices[1],:3]
    return np.dstack((rgba[:,:,:3],signed,core))

def sample(field,points,dimensions):
    h,w=field.shape[:2]
    uv=[points[:,:,1]*h/dimensions[1],points[:,:,0]*w/dimensions[0]]
    return np.stack([map_coordinates(field[:,:,i],uv,order=1,mode='nearest') for i in range(field.shape[2])],axis=-1)

def lookup(p,q):
    # Local similarities preserve the roundness of a paw; a free-form spline
    # can fold a long straight foreleg into an S as its elbow tucks in.
    delta=grid[:,None,:]-p[None,:,:]
    weights=(np.sum(delta*delta,axis=2)+12.)**-1.30
    weights/=weights.sum(axis=1,keepdims=True)
    pc=weights@p;qc=weights@q
    dp=p[None,:,:]-pc[:,None,:];dq=q[None,:,:]-qc[:,None,:]
    denom=np.sum(weights*np.sum(dp*dp,axis=2),axis=1)
    dot=np.sum(weights*np.sum(dp*dq,axis=2),axis=1)/denom
    cross=np.sum(weights*(dp[:,:,0]*dq[:,:,1]-dp[:,:,1]*dq[:,:,0]),axis=1)/denom
    gx,gy=(grid-pc).T
    fitted=(qc+np.stack((dot*gx-cross*gy,cross*gx+dot*gy),axis=1)).reshape(len(ys),len(xs),2)
    return np.stack([RectBivariateSpline(ys,xs,fitted[:,:,i])(Y[:,0],X[0]) for i in range(2)],axis=-1)

def write_atlas(name,atlas,meta,columns):
    encoded=io.BytesIO();atlas.save(encoded,'WEBP',quality=94,method=5,exact=True)
    registration=json.dumps({'stage':meta['rest'],'box':BOX,'pose':meta['pose'],'pins':np.round(np.column_stack(columns),2).tolist()},separators=(',',':'))
    key='settle-'+name;payload=base64.b64encode(encoded.getvalue()).decode()
    (ROOT/'companion/web/pet-art'/f'{key}.texture.js').write_text(f'K.petArtPayload("{key}","data:image/webp;base64,{payload}",{registration});\n')
    return atlas

def bake(name):
    meta=json.loads((ROOT/'tools/rest-poses'/f'{name}.json').read_text())
    new=np.array(meta['pins'],dtype=float)[:,:2]
    a=np.asarray(meta['controls']);b=project(new,meta['rest'],(720,360))
    atlas=Image.new('RGBA',(TILE*4,TILE*4))
    if name=='inkpaw':
        from inkpaw_settle import bake_frames
        assets=ROOT/'assets/pose-sources'
        with Image.open(assets/'inkpaw-crouch.png') as seated,Image.open(assets/'inkpaw-rest.png') as resting:
            for index,frame in enumerate(bake_frames(seated,resting,np.asarray(meta['rest']))):
                cell=frame.crop(tuple(2*v for v in BOX)).resize((TILE,TILE),Image.Resampling.LANCZOS)
                atlas.paste(cell,(index%4*TILE,index//4*TILE))
        return write_atlas(name,atlas,meta,[new,a])
    sit=field(Image.open(ROOT/'assets/pose-sources'/f'{name}-crouch.png'),6)
    rest=field(Image.open(ROOT/'assets/pose-sources'/f'{name}-rest.png').resize((1440,720),Image.Resampling.LANCZOS),16)
    # All keys have a source coordinate system and corresponding stage pins.
    # The illustrated half-crouch keeps the shoulder, elbow and hip recognisable
    # while the body turns sideways. Keep the distal tail out of the face warp.
    stage_width=np.linalg.norm(np.array(meta['rest'][1])-meta['rest'][0])
    keys=[(sit,a,a,(328,334),.5)]
    half=meta.get('half')
    if half:
        idx=np.asarray(half['indices'])
        new,a,b=new[idx],a[idx],b[idx]
        keys[0]=(sit,a,a,(328,334),.5)
        uv=np.asarray(half['uv'])
        m=np.asarray(half['stage'])
        image=Image.open(ROOT/'assets/pose-sources'/f'{name}-half.png').convert('RGBA')
        keys.append((field(image,10),uv,m,(600,600),half['scale']*600/image.width))
    keys.append((rest,new,b,(720,360),stage_width/1440))
    for index in range(16):
        if half and index<=7:
            left,right,t=keys[0],keys[1],index/7
        elif half:
            left,right,t=keys[1],keys[2],(index-7)/8
        else:
            left,right,t=keys[0],keys[1],index/15
        mid=(1-t)*left[2]+t*right[2]
        f=sample(left[0],lookup(mid,left[1]),left[3])
        g=sample(right[0],lookup(mid,right[1]),right[3])
        df,dg=f[:,:,3]*left[4],g[:,:,3]*right[4]
        k=t*t*(3-2*t)
        distance=df*(1-k)+dg*k
        alpha=np.clip(.5+distance*1.5,0,1)
        # Transfer local line work once, leaving each silhouette solid. If a
        # point is outside one drawing use actual pigment from the other one.
        belly=np.clip((X-155)/75,0,1)
        eye=half['eyeIndex'] if half else meta.get('eyeIndices',[18,21])[0]
        eye_y=mid[eye,1]
        foreleg=np.clip((Y-eye_y-9)/33,0,1)*(1-belly)
        cut=.47-.13*belly+.13*foreleg
        p=np.clip((t-cut)/.026,0,1)
        h1=np.clip((df+.6)/1.6,0,1);h2=np.clip((dg+.6)/1.6,0,1)
        w1=h1*(1-p*h2);w2=h2*(1-(1-p)*h1)
        internal=np.clip((distance-1)/1.5,0,1)*min(1,t*9,(1-t)*9)
        c1=f[:,:,:3]+(f[:,:,4:]-f[:,:,:3])*(internal*np.clip((3.3-df)/1.8,0,1))[:,:,None]
        c2=g[:,:,:3]+(g[:,:,4:]-g[:,:,:3])*(internal*np.clip((3.3-dg)/1.8,0,1))[:,:,None]
        total=(w1+w2)[:,:,None]
        rgb=np.where(total>.001,(c1*w1[:,:,None]+c2*w2[:,:,None])/np.maximum(.001,total),np.where((df>dg)[:,:,None],c1,c2))
        out=Image.fromarray((np.clip(np.dstack((rgb,alpha)),0,1)*255+.5).astype('uint8'))
        atlas.paste(out,(index%4*TILE,index//4*TILE))
    return write_atlas(name,atlas,meta,[new,a,m] if half else [new,a])


if __name__=='__main__':
    for name in sys.argv[1:] or sorted(p.stem for p in (ROOT/'tools/rest-poses').glob('*.json')):
        bake(name)
