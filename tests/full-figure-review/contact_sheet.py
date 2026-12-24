"""Make a contact sheet and a synchronized 30fps GIF from unmodified native snapshots."""
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image,ImageDraw
from compare import font,tile

SCENES = [('F1','F1', [6,8,10,16,32,56]),('Numpad1','小键盘 1',[6,8,10,16,32,56]),
          ('mouse','鼠标左右拖动与点击',[4,18,44,58,96,188]),('sleep','入睡与按键唤醒',[4,20,58,144,164,194]),
          ('turn','转身',[6,30,56,92,128,190])]


def main(frames,dest):
    dest.mkdir(exist_ok=True,parents=True)
    canvas=Image.new('RGB',(1200,1198),'#f5f2ec'); draw=ImageDraw.Draw(canvas)
    draw.text((20,12),'墨爪  /  Mac 桌宠动作逐帧',fill='#252725',font=font(27))
    draw.text((20,56),'同一 CatPanel 窗口，按 60 Hz 推进。时间从每段起点计算。',fill='#686a63',font=font(17))
    for row,(key,label,seq) in enumerate(SCENES):
        if key=='turn':
            data=json.loads((frames/key/'samples.json').read_text())['frames']
            sampled=[r for r in data if r['n']%2==0]
            peak=max(sampled,key=lambda r:abs(r['pelvisYaw']))['n']
            outbound=[r for r in sampled if r['n']<=peak]
            returning=[r for r in sampled if r['n']>=peak]
            def nearest(rows, angle): return min(rows,key=lambda r:abs(abs(r['pelvisYaw'])-angle))['n']
            seq=[6,nearest(outbound,45),nearest(outbound,90),peak,nearest(returning,90),nearest(returning,5)]
        top=100+row*220
        draw.text((20,top),label,fill='#262a26',font=font(18))
        for col,n in enumerate(seq):
            x=16+col*198
            im=Image.open(frames/key/f'{n:03d}.png').convert('RGBA')
            if np.count_nonzero(np.asarray(im)[:,:,3]>127)<1200: raise ValueError(f'Blank native snapshot: {key} {n}')
            tile(canvas,im,x,top+22,187,168)
            draw.text((x+70,top+191),f'{n/60:.2f} s',fill='#565952',font=font(14))
        draw.line((18,top+216,1178,top+216),fill='#dfded8')
    canvas.save(dest/'墨爪-Mac全身模型动作逐帧.png')
    # Use an explicit label for each clip. Each input image is a real WKWebView snapshot.
    seq=[]; times=[]
    for name,title,_ in SCENES:
        for path in sorted((frames/name).glob('[0-9][0-9][0-9].png')):
            n=int(path.stem)
            im=Image.open(path).convert('RGBA'); slot=Image.new('RGB',(390,430),'#f5f2ec')
            tile(slot,im,12,36,366,370); d=ImageDraw.Draw(slot)
            d.text((14,7),title,fill='#252725',font=font(18));d.text((310,12),f'{n/60:.2f} s',fill='#62655f',font=font(14))
            seq.append(slot); times.append(30 if len(times)%3!=2 else 40)
    seq[0].save(dest/'墨爪-Mac全身模型动作.gif',save_all=True,append_images=seq[1:],duration=times,loop=0,optimize=True,disposal=1)
    results={}
    for name,_,_ in SCENES:
        sample=json.loads((frames/name/'samples.json').read_text()); rows=sample['frames']
        results[name]={'frames':len(rows),'visible_skin_range':[min(r['visibleSkins'] for r in rows),max(r['visibleSkins'] for r in rows)]}
        events=[]
        for r in rows:
            if 'surface' in r:
                i=0 if r['strikingToe'].endswith('.R') else 1
                events.append({'frame':r['n'],'toe':r['strikingToe'],'marker_error_px':round(r['toePixels'][i],3),'marker_error_world':round(r['toeWorld'][i],4),
                    'surface_error_px':r['surface']['pixels'],'surface_error_world':r['surface']['worldDistance'],'nearest_mesh':r['surface']['mesh']})
        if name in ('F1','Numpad1'):
            if not events: raise ValueError(f'{name} never contacted its switch')
            hit=events[0]
            if hit['frame'] not in range(8,11) or rows[-1]['down']:
                raise ValueError(f'{name} failed to press within three ticks and release')
            if hit['nearest_mesh']!='Foreleg.'+hit['toe'][-1] or not (hit['surface_error_px'] < 1 and hit['marker_error_px'] < 1):
                raise ValueError(f'{name} missed the cap with its striking paw: {hit}')
        if events: results[name]['contacts']=events
        if name in ('F1','Numpad1'):
            i=0 if events[0]['toe'].endswith('.R') else 1
            trail=np.array([r['toes'] for r in rows]); steps=np.linalg.norm(np.diff(trail[:,i],axis=0),axis=1)
            results[name]['first_down_after_ms']=round((events[0]['frame']-8+1)*1000/60,1)
            results[name]['recovery']={'max_step_px':round(float(steps[27:].max()),2),
                'pad_travel_px':round(float(steps[27:].sum()),2),
                'pad_rest_error_px':round(float(np.linalg.norm(trail[-1,i]-trail[7,i])),2),
                'support_max_drift_px':round(float(np.linalg.norm(trail[8:,1-i]-trail[7,1-i],axis=1).max()),2)}
        if name=='turn':
            results[name]['max_pelvis_yaw_deg']=round(max(abs(r['pelvisYaw']) for r in rows),2)
            results[name]['final_pelvis_yaw_deg']=round(rows[-1]['pelvisYaw'],2)
            results[name]['fore_toe_y_range']=[round(fn(p[1] for r in rows for p in r['foreToes']),4) for fn in (min,max)]
        if name=='sleep': results[name]['sleep_sample_range']=[min(r['sleep'] for r in rows),max(r['sleep'] for r in rows)]
    (dest/'native-metrics.json').write_text(json.dumps(results,indent=2)+'\n');print(json.dumps(results,ensure_ascii=False))


if __name__=='__main__':
    main(Path(sys.argv[1]),Path(sys.argv[2]))
