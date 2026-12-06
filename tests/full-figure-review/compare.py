"""Compare equally framed, unmodified frontal images and publish character turnaround.
Usage: python compare.py original.png render-directory report-directory
"""
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont


def lab(rgb):
    c = rgb.astype(float)/255
    c = np.where(c < .04045, c/12.92, ((c+.055)/1.055)**2.4)
    xyz = c @ np.array([[.4124564,.3575761,.1804375],[.2126729,.7151522,.0721750],[.0193339,.1191920,.9503041]]).T
    t = xyz / np.array([.95047,1,1.08883])
    d = 6/29
    f = np.where(t>d**3, np.cbrt(t), t/(3*d*d)+4/29)
    return np.stack([116*f[:,1]-16,500*(f[:,0]-f[:,1]),200*(f[:,1]-f[:,2])], axis=1)


def marks(image):
    rgb = image[:,:,:3].astype(float)
    r,g,b = rgb.transpose(2,0,1)
    solid = image[:,:,3] >= 128
    gold = solid & (r>100) & (g>70) & (g-b>40) & (r-g<80)
    rose = solid & (r>125) & (r-g>25) & (r-b>25) & (abs(b-g)<45)
    regions = {'left eye':(gold,(180,145,342,295)), 'right eye':(gold,(354,145,514,295)),
               'left inner ear':(rose,(112,30,285,170)), 'right inner ear':(rose,(407,30,566,170))}
    found = {}
    for name,(mask,(x,y,r,b)) in regions.items():
        yy,xx=np.nonzero(mask[y:b,x:r])
        center=[round(x+float(xx.mean()),2),round(y+float(yy.mean()),2)] if len(xx)>8 else None
        found[name]={'center':center,'area':len(xx)}
    return found


def font(size):
    for path in ['/System/Library/Fonts/Hiragino Sans GB.ttc','/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','DejaVuSans.ttf']:
        try: return ImageFont.truetype(path,size)
        except OSError: pass
    return ImageFont.load_default()


def tile(canvas, image, x, y, width, height):
    im = image.convert('RGBA').copy(); im.thumbnail((width,height),Image.Resampling.LANCZOS)
    canvas.paste(im,(x+(width-im.width)//2,y+(height-im.height)//2),im)


def compare(source, renders, dest):
    dest.mkdir(exist_ok=True,parents=True)
    source_img = Image.open(source).convert('RGBA'); front_img = Image.open(renders/'view-000.png').convert('RGBA')
    if source_img.size != front_img.size or front_img.size != (768,1024):
        raise ValueError(f'Expected 768×1024 in both inputs, got {source_img.size} and {front_img.size}')
    src,model=(np.array(im) for im in (source_img, front_img)); a,b=(im[:,:,3]>=128 for im in (src,model)); intersect=a&b
    if not intersect.any(): raise ValueError('No overlapping opaque pixels')
    de=np.linalg.norm(lab(src[intersect,:3])-lab(model[intersect,:3]),axis=1)
    points_a,points_b=marks(src),marks(model)
    points={}
    for key, original in points_a.items():
        actual=points_b[key]
        centers=original['center'],actual['center']
        offset=round(float(np.linalg.norm(np.array(centers[0])-centers[1])),2) if all(centers) else None
        points[key]={'source':original,'render':actual,'offset_px':offset,'color_area_ratio':round(actual['area']/original['area'],3)}
    result={'resolution':list(source_img.size),'alpha_threshold':128,'silhouette_iou':round(float(intersect.sum()/(a|b).sum()),5),
            'overlap_pixels':int(intersect.sum()),'overlap_mean_delta_e76':round(float(de.mean()),2),'overlap_p95_delta_e76':round(float(np.percentile(de,95)),2),
            'overlap_fraction_delta_e76_above_10':round(float((de>10).mean()),5),'landmarks':points}
    (dest/'front-metrics.json').write_text(json.dumps(result,indent=2)+'\n')
    diff=np.zeros_like(src); diff[a&~b]=[222,91,47,255]; diff[b&~a]=[52,153,219,255]; diff[intersect]=[88,99,106,255]
    heat=np.zeros_like(src); heat[intersect,3]=255; t=np.clip(de/35,0,1)[:,None]; heat[intersect,:3]=(np.array([234,230,220])*(1-t)+np.array([171,37,23])*t).astype(np.uint8)
    sheet=Image.new('RGB',(1120,870),'#f5f2ec'); d=ImageDraw.Draw(sheet); d.text((24,16),'墨爪  /  正交原画对照',font=font(27),fill='#242623')
    for i,(label,im) in enumerate([('原画',source_img),('Blender 正面',front_img),('轮廓重叠',Image.fromarray(diff)),('重叠区色差',Image.fromarray(heat))]):
        x=24+273*i; tile(sheet,im,x,64,250,280); d.text((x,348),label,font=font(19),fill='#242623')
    d.text((24,391),f"轮廓 IoU  {result['silhouette_iou']:.3f}     平均 ΔE76  {result['overlap_mean_delta_e76']:.2f}     P95  {result['overlap_p95_delta_e76']:.2f}",font=font(20),fill='#242623')
    d.text((24,433),'轮廓图中，橙色为原画独有，蓝色为模型独有。色差图由浅至深，对应 ΔE76 从 0 到 35 及以上。',font=font(16),fill='#565954')
    d.line((24,482,1095,482),fill='#cccbc6'); d.text((24,506),'模型转面  /  同一姿态与光照',font=font(23),fill='#242623')
    for i,angle in enumerate((0,45,90,135,180,270)):
        x=24+181*i; tile(sheet,Image.open(renders/f'view-{angle:03d}.png'),x,553,174,258); d.text((x+67,816),f'{angle}°',font=font(18),fill='#242623')
    sheet.save(dest/'墨爪-原画与全身模型对照.png'); print(json.dumps(result,ensure_ascii=False))


if __name__=='__main__':
    compare(*(Path(p) for p in sys.argv[1:]))
