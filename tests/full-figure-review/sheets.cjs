// Layout for cast.cjs. All photographs retain their aspect ratio. The two
// sides of an A/B pair share one crop, including the window in desktop mode.
const path=require('node:path');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {chromium}=require('../chromium-file-scene.cjs');
const species=require('./species.cjs');

function guides(){
  // Reuse the registration points of the original drawings, including
  // the slight pupil asymmetry. The outer eye can change independently.
  const source=`
import json
from inkpaw_breeds.painting import GUIDES
from inkpaw_breeds.features import FEATURES
def marks(name, guide):
    o = FEATURES[name].orbit
    return [[guide.x + sign*p[0], guide.eye + p[1]] for sign,p in ((-1, o.right),(1, o.left))]
print(json.dumps({n:marks(n,g) for n,g in GUIDES.items()}))
`;
  const breeds=JSON.parse(execFileSync(process.env.PYTHON||'python3',['-c',source],
    {cwd:path.resolve(__dirname,'../../tools'),encoding:'utf8'}));
  // The three independent rigs use their own, untrimmed illustration coordinates.
  return {...breeds,inkpaw:[[289.5,220],[425,220]],spaniel:[[315.5,237],[456.5,241]],
    deepseekChan:[[310.5,318],[403.5,317]]};
}

function setUp({order,data,guide}){
  const canvas=document.createElement('canvas');
  const g=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const plum='#30262a',rust='#9a422b',taupe='#74645e',paper='#faf7f1',buff='#f2eadf',rule='#d5c8bc';
  const fill=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  const label=(x,y,text,size,weight=520,color=plum,align='left')=>{
    g.font=weight+' '+size+'px "PingFang SC","Hiragino Sans GB",sans-serif';
    g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;
    g.fillText(text,x,y);
  };
  const pad=62;
  // Pick the name only. Keep the photographs free for 1:1 zoom and pan.
  const captions=[];
  function caption(id,lens,...rect){
    captions.push({target:id+'/'+lens,label:data[id].name,rect});
  }
  function start(w,h,title,note){
    captions.length=0;
    canvas.width=w;canvas.height=h;
    fill(0,0,w,h,paper);
    g.imageSmoothingQuality='high';
    label(pad,82,'墨爪',53,730,rust);
    label(pad+133,86,'INKPAW',34,600,rust);
    fill(pad+324,53,2,56,rule);
    label(pad+375,83,title,48,650);
    label(w-pad,86,note,29,450,taupe,'right');
    fill(pad,150,w-2*pad,2,rule);
  }
  function bounds(img,cut=img.height){
    const w=img.width,h=Math.min(img.height,Math.floor(cut));
    const scan=document.createElement('canvas');
    scan.width=w;scan.height=h;
    const ctx=scan.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,0,0);
    const pixels=ctx.getImageData(0,0,w,h).data;
    let left=w,right=0,top=h,bottom=0;
    for(let i=3;i<pixels.length;i+=4){
      if(pixels[i]<104)continue;
      const u=(i>>2)%w,v=Math.floor((i>>2)/w);
      left=Math.min(left,u);right=Math.max(right,u);
      top=Math.min(top,v);bottom=Math.max(bottom,v);
    }
    if(right<=left||bottom<=top)throw Error('Empty photo');
    return {left,top,right:right+1,bottom:bottom+1};
  }
  function photo(img,x,y,w,h,cx,cy,scale){
    g.save();
    g.beginPath();g.rect(x,y,w,h);g.clip();
    g.drawImage(img,x+w/2-cx*scale,y+h/2-cy*scale,img.width*scale,img.height*scale);
    g.restore();
  }
  window.loadRow=async urls=>{
    const result={};
    for(const [key,url] of Object.entries(urls)){
      const img=new Image();
      img.src=url;
      await img.decode();
      result[key]=img;
    }
    return result;
  };
  const serial=value=>String(value).padStart(2,'0');
  window.save=()=>({image:canvas.toDataURL('image/png').split(',')[1],captions});
  // Composite each complete, transparent desktop frame over the same
  // dark swatch used by the interactive portrait viewer. Do not fit the
  // cat or change the exposure when going from a light coat to a dark one.
  const deskSize=360,deskGap=30,deskCol=2*deskSize+deskGap,deskRow=484;
  const deskX=i=>pad+(i%4)*deskCol,deskY=i=>184+Math.floor(i/4)*deskRow;
  window.beginDesks=()=>{
    start(2*pad+4*deskCol-deskGap,deskY(20)+10,'深色桌面上的毛色与轮廓','每组左为修改前，右为修改后');
    const x=deskX(19)+16,y=deskY(19)+62;
    label(x,y+42,'换个底色看细节',37,650,rust);
    fill(x,y+94,2*deskSize-32,2,rule);
    label(x,y+145,'墨爪和黑猫　看胡须、鼻口与前腿的明暗。',29,530);
    label(x,y+207,'白猫和布偶　看胸口的白毛与腕部的细线。',29,530);
    label(x,y+269,'桌宠、键鼠和杯子都保留原来的取景范围。',29,500,taupe);
    label(x,y+331,'同一张透明截图可在对照页切换深浅底色。',29,500,taupe);
  };
  window.deskPair=async({id,i,urls})=>{
    const x=deskX(i),y=deskY(i),pair=await loadRow(urls);
    caption(id,'desktop/dark',x,y,302,62);
    label(x,y+25,serial(i+1),27,620,rust);
    label(x+62,y+25,data[id].name,34,620);
    fill(x,y+62,2*deskSize,deskSize,'#252736');
    for(const [j,key] of ['desktop-before','desktop'].entries()){
      const img=pair[key],u=x+j*deskSize;
      if(img.width!==img.height)throw Error('Unexpected desktop framing '+id);
      g.drawImage(img,u,y+62,deskSize,deskSize);
    }
    fill(x+deskSize-1,y+62,2,deskSize,'#373948');
  };
  window.daily=async({ids,actions,sources})=>{
    const w=550,h=434,left=222;
    start(left+3*w+pad,2080,'三个伙伴的日常','同一动作　·　三种演法');
    const notes={
      inkpaw:['用爪侧贴脸，向下擦过眼角','低头，舌尖点到水面','头向上仰，耳朵稍稍外转','两只前爪垫在下巴底下'],
      spaniel:['抬爪蹭过眉眼，长耳随头摆动','长耳分在碗沿两边','嘴巴张大，舌头向前卷','枕着前爪，长耳铺开'],
      deepseekChan:['屈腕，用手背轻轻蹭脸','双手捧杯，杯口送到唇边','抬起右手，掌心朝向嘴','叠好手臂，脸颊枕在臂弯里']
    };
    for(const [j,key]of actions.entries()){
      const y=242+j*h;
      fill(pad,y,canvas.width-2*pad,2,rule);
      label(pad,y+163,serial(j+1),31,600,rust);
      label(pad,y+221,['蹭脸','喝水','哈欠','入睡'][j],41,630);
      const row=await loadRow(sources[key]);
      for(const [i,id]of ids.entries()){
        const x=left+i*w,img=row[id],b=bounds(img);
        if(!j)label(x+w*.5,199,data[id].name,36,610,plum,'center');
        if(b.left<=1||b.top<=1||b.right>=img.width-1||b.bottom>=img.height-1)
          throw Error('Clipped '+id+'/'+key);
        const scale=Math.min(484/(b.right-b.left),325/(b.bottom-b.top));
        photo(img,x,y+14,w,330,(b.left+b.right)/2,(b.top+b.bottom)/2,scale);
        label(x+w*.5,y+387,notes[id][j],29,490,taupe,'center');
      }
    }
    fill(pad,1978,canvas.width-pad*2,2,rule);
    label(pad,2027,'截自桌宠动作回放。已隐藏桌面键鼠和睡眠符号，每格按角色轮廓等比缩放。',26,480,taupe);
  };
  // The front and F-key frames are both 1024 px. Use integer source
  // rectangles and 1:1 pixels so resampling cannot hide a fine toe line.
  const pawStep=235,seatWidth=426,pressWidth=572,pawGap=16;
  const half=225+seatWidth+pawGap+pressWidth;
  window.beginPaws=()=>{
    start(2*pad+2*half+72,244+10*pawStep+74,'趾线和指尖落键','原尺寸局部　·　每格 1∶1 像素');
    for(const x of [pad,pad+half+72]){
      label(x,198,'角色',29,550,taupe);
      label(x+225+seatWidth/2,198,'静坐 · 正面',29,570,taupe,'center');
      label(x+half-pressWidth/2,198,'穿格纹领按 F · 桌面',29,570,rust,'center');
    }
    const x=pad+half+72,y=244+9*pawStep;
    label(x+236,y+52,'看清爪尖',34,630,rust);
    label(x+236,y+109,'每只猫的前爪各有两笔分趾线。右图停在按键后 0.19 秒，',29,500,taupe);
    label(x+236,y+154,'可对照伸出的前爪与支撑爪。大肥鱼用手指按键。',29,500,taupe);
  };
  window.pawPair=async({id,i,urls})=>{
    const {front,collar}=await loadRow(urls);
    const x=pad+(i%2)*(half+72),y=244+Math.floor(i/2)*pawStep;
    const seat=id==='deepseekChan'?660:seatWidth;
    for(const img of [front,collar]){
      if(img.width!==1024 || img.height!==1024)throw Error('Unexpected pixel density '+id);
    }
    label(x,y+74,serial(i+1),30,620,rust);
    label(x,y+131,data[id].name,data[id].name.length>=5?34:39,630);
    fill(x+225,y,seat,206,buff);
    g.drawImage(front,512-seat/2,606,seat,206,x+225,y,seat,206);
    const keyX=x+225+seat+pawGap;
    fill(keyX,y,pressWidth,206,'#eeeae3');
    g.drawImage(collar,267,657,pressWidth,206,keyX,y,pressWidth,206);
    fill(x,y+220,half,2,rule);
  };
  // Same sensor window on both versions. Keep the paws and the base of
  // the neck in shot without scaling the taller silhouettes back down.
  const chestW=626,chestH=494,legend=300,step=528,bodyHalf=legend+2*chestW+16;
  window.beginStance=()=>{
    start(2*pad+2*bodyHalf+80,244+9*step+46,'17 只猫的静坐体态','同一机位　·　原尺寸局部　·　变化量按模型实测');
    for(const x of [pad,pad+bodyHalf+80]){
      label(x,198,'角色与变化量',29,550,taupe);
      label(x+legend+chestW/2,198,'修改前',30,570,taupe,'center');
      label(x+bodyHalf-chestW/2,198,'修改后',30,570,rust,'center');
    }
    const x=pad+bodyHalf+116,y=244+8*step;
    label(x,y+64,'怎样读这张图',40,640,rust);
    const notes=[
      ['胸高','从前爪着地处量到胸骨的位置。耳朵和头顶的高度不计入。'],
      ['上胯','躯干与后腿的外缘宽度，测量范围为离地 0.50 至 0.88 个模型单位。'],
      ['腕间隙','两个前腕内侧的距离，测量范围为离地 0.17 至 0.26 个模型单位。']
    ];
    notes.forEach(([term,note],i)=>{
      label(x,y+155+i*73,term,34,610);
      label(x+162,y+155+i*73,note,32,470);
    });
    label(x,y+405,'宽度与间隙各取 20 个水平截面的平均值。百分比以修改前为基准。',31,480,taupe);
    fill(x-36,y+chestH+16,bodyHalf,2,rule);
  };
  window.stancePair=async({id,i,urls,before})=>{
    const pair=await loadRow(urls),now=data[id].seated;
    const x=pad+(i%2)*(bodyHalf+80),y=244+Math.floor(i/2)*step;
    caption(id,'front',x,y+30,legend-10,164);
    label(x,y+70,serial(i+1),33,620,rust);
    label(x,y+144,data[id].name,data[id].name.length>=5?40:45,630);
    [['chest','胸高'],['hip','上胯'],['wrist','腕间隙']].forEach(([key,term],j)=>{
      const delta=100*(now[key]/before[key]-1);
      if(!Number.isFinite(delta))throw Error('Invalid seated measure '+id+' '+key);
      label(x,y+250+j*68,term,32,510,taupe);
      label(x+legend-34,y+250+j*68,(delta<0?'−':'+')+Math.abs(delta).toFixed(1)+'%',34,590,plum,'right');
    });
    [pair['front-before'],pair.front].forEach((img,k)=>{
      if(img.width!==1024||img.height!==1024)throw Error('Unexpected pixel density '+id);
      const dx=x+legend+k*(chestW+16);
      fill(dx,y,chestW,chestH,buff);
      g.drawImage(img,240,340,chestW,chestH,dx,y,chestW,chestH);
    });
    fill(x,y+chestH+16,bodyHalf,2,rule);
  };
  window.beginFaces=()=>start(4060,2356,'16 只猫的脸型与神态','每组按瞳孔间距等比对齐');
  async function faces(id,urls){
    const {ref,portrait}=await loadRow(urls);
    const pair=[ref,portrait].map((img,j)=>{
      const [a,b]=j?data[id].pupils:guide[id];
      const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2,r=(b[0]-a[0])/2;
      const box=bounds(img,y+1.6*r);
      if(j && box.top<3)throw Error('Clipped crown '+id);
      return {img,x,y,r,box};
    });
    return pair;
  }
  function eyeRadius(pair,W,eyeY){
    return Math.min(.143*W,...pair.flatMap(p=>[(eyeY-17)*p.r/(p.y-p.box.top),
      (W*.5-15)*p.r/Math.max(p.x-p.box.left,p.box.right-p.x)]));
  }
  window.faceRow=async ({id,i,urls})=>{
    const W=480,H=440,x=pad+(i%4)*(2*W+32),y=172+Math.floor(i/4)*535,base=y+67;
    caption(id,'aligned',x,y,290,67);
    const pair=await faces(id,urls);
    label(x,y+32,serial(i+1),26,570,rust);
    label(x+54,y+31,data[id].name,32,640);
    label(x+W-22,y+32,'原画',25,470,taupe,'right');
    label(x+W+22,y+32,'3D 实拍',25,470,taupe);
    fill(x,base,2*W,H,buff);
    const eyeY=H*.55;
    const radius=eyeRadius(pair,W,eyeY);
    pair.forEach((p,j)=>photo(p.img,x+j*W,base,W,H,p.x,p.y+(H/2-eyeY)*p.r/radius,radius/p.r));
    fill(x+W-1,base,2,H,paper);
    return radius*2;
  };
  const sw=646,sh=610,dx=sw+28,dy=sh+96;
  window.beginSplit=()=>{
    start(2*pad+dx*4-28,172+5*dy+18,'19 位伙伴的正脸','左半原画    /    右半 3D 实拍');
    const x=pad+3*dx+48,y=172+4*dy+sh*.47;
    label(x,y,'同眼距对照',43,640,rust);
    fill(x,y+56,sw-96,2,rule);
    label(x,y+115,'每对图按双瞳间距等比缩放，',33,500);
    label(x,y+171,'在双眼中点拼合。',33,500);
    label(x,y+261,'保留原画里头部的倾斜角度。',31,460,taupe);
  };
  window.splitFace=async ({id,i,urls})=>{
    const x=pad+(i%4)*dx,y=172+Math.floor(i/4)*dy,base=y+67;
    caption(id,'aligned',x,y,290,67);
    const pair=await faces(id,urls);
    label(x,y+32,serial(i+1),26,570,rust);
    label(x+54,y+31,data[id].name,32,640);
    fill(x,base,sw,sh,buff);
    // Leave space below the dog's long muzzle and above the whale crest.
    // Blue's tail comes up behind her face and should not shrink the portrait.
    const blue=id==='deepseekChan';
    const eyeY=sh*(blue?.664:id==='spaniel'?.438:.515);
    const radius=blue?Math.min(...pair.map(p=>(eyeY-22)*p.r/(p.y-p.box.top))):eyeRadius(pair,sw,eyeY);
    if(!(radius>0))throw Error('Invalid eye spacing for '+id);
    pair.forEach((p,j)=>{
      // Clip opposite halves about the eye midpoint. A shared scale for
      // both axes preserves the native head shape and the tilt of the art.
      const k=radius/p.r;
      photo(p.img,x+j*sw/2,base,sw/2,sh,p.x+(j-.5)*sw/(2*k),p.y+(sh/2-eyeY)/k,k);
    });
    fill(x+sw/2-1,base,2,sh,'rgba(95,71,61,.33)');
    return {id,original:guide[id],model:data[id].pupils,splitSpacing:radius*2};
  };
  const left=282,top=242;
  window.beginGrid=({cols,ids,title,note,w,h,detail,stride,wear,rest})=>{
    start(left+w*cols.length+pad,top+ids.length*h+98,title,note);
    label(pad,198,'角色',29,540,taupe);
    cols.forEach(([key,text],i)=>label(left+(i+.5)*w,198,text,29,570,
      i===0||key.endsWith('-after')?rust:taupe,'center'));
    const legend=wear?'每排前三张取自同一听歌时刻。头饰和格纹领分别试穿，最后一张停在按键后 0.19 秒。':
      rest?'同一行的八张实拍共用倍率与裁切范围。入睡的侧面和背面取自同一帧，留意前腕对脸颊的支撑、贴桌的后腿和尾根。':
      stride?'同一行的六张实拍共用机位、倍率与裁切范围。留意起步时的后膝、迈步时的腰背弧度，以及停稳时尾尖与臀侧的间隙。':
      detail?'原画对齐修改后的正面眼心。三组实拍的机位、焦距和显示比例固定，可直接比较头顶、颈侧及围脖的高度。':
      '原画取自项目角色图库。独立视角隐藏了桌面道具，桌面栏保留实际窗口构图。';
    label(pad,canvas.height-44,legend,24,470,taupe);
  };
  window.gridRow=async({id,i,cols,w,h,urls,detail,stride,worn,lens})=>{
    const photos=await loadRow(urls),y=top+h*i;
    if(lens)caption(id,lens,pad-10,y+h/2-80,left-pad+6,152);
    fill(left,y,w,h,buff);
    label(pad,y+h/2-39,serial(order.indexOf(id)+1),29,600,rust);
    label(pad,y+h/2+15,data[id].name,data[id].name.length>=5?34:39,630);
    if(worn){
      const headphones={phonesRetro:'焦糖复古',phonesMint:'薄荷星翼',phonesBloom:'樱花',phonesVinyl:'黑胶唱片'};
      label(pad,y+h/2+73,worn.outfit==='sailor'?'水手服':'围裙',27,480,taupe);
      label(pad,y+h/2+115,headphones[worn.headphones]+'耳机',25,480,taupe);
      for(const [j,[key]] of cols.entries()){
        fill(left+j*w,y,w,h,'#eeeae3');
        g.drawImage(photos[key],left+j*w,y,w,h);
      }
      fill(pad,y+h,canvas.width-2*pad,2,rule);
      return;
    }
    if(detail){
      const [a,b]=guide[id],[c,d]=data[id].bustEyes;
      const target=photos[cols[1][0]],ratio=(d[0]-c[0])/(b[0]-a[0]);
      const cx=(a[0]+b[0])/2+(target.width-c[0]-d[0])/(2*ratio);
      const cy=(a[1]+b[1])/2+(target.height-c[1]-d[1])/(2*ratio);
      photo(photos.ref,left,y,w,h,cx,cy,ratio*w/target.width);
      for(let j=1;j<cols.length;j++){
        const img=photos[cols[j][0]];
        if(bounds(img).top<3)throw Error('Clipped crown '+id+' '+cols[j][0]);
        g.drawImage(img,left+j*w,y,w,h);
      }
      fill(pad,y,canvas.width-2*pad,2,rule);
      fill(pad,y+h,canvas.width-2*pad,2,rule);
      return;
    }
    const regions={};
    const region=key=>stride && key!=='ref'?'walk':key.split('-')[0];
    for(const [key,img] of Object.entries(photos)){
      const kind=region(key);
      const b=kind==='desktop'?{left:0,top:0,right:img.width,bottom:img.height}:bounds(img);
      if(kind!=='ref'&&kind!=='desktop'&&(Math.min(b.left,b.top,img.width-b.right,img.height-b.bottom)<2)){
        throw Error('Clipped turntable '+id+' '+key);
      }
      const shared=regions[kind]||b;
      for(const k of ['left','top'])shared[k]=Math.min(b[k],shared[k]);
      for(const k of ['right','bottom'])shared[k]=Math.max(b[k],shared[k]);
      regions[kind]=shared;
    }
    const fit=b=>Math.min((w-28)/(b.right-b.left),(h-40)/(b.bottom-b.top));
    // Match the height of the paper reference to the frontal photograph
    // when the source shows a seated character. The spaniel art is a bust.
    const front=regions.face||regions.front;
    const height=id==='spaniel'||!front?Infinity:fit(front)*(front.bottom-front.top);
    for(const [j,[key]] of cols.entries()){
      const kind=region(key),b=regions[kind];
      const scale=kind==='ref'?Math.min(fit(b),height/(b.bottom-b.top)):fit(b);
      photo(photos[key],left+j*w,y,w,h,(b.left+b.right)/2,b.bottom-(h*.5-20)/scale,scale);
    }
    fill(pad,y,canvas.width-2*pad,2,rule);
    fill(pad,y+h,canvas.width-2*pad,2,rule);
  };
}

module.exports=async({web,order,breeds,focus,mantles,walking,now,old,out,wear})=>{
  const data=JSON.parse(fs.readFileSync(path.join(now,'cast.json')));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--disable-gpu']});
  try{
    const p=await browser.newPage({locale:'zh-CN'});
    await p.evaluate(setUp,{order,data,guide:guides()});
    const image=file=>'data:image/png;base64,'+fs.readFileSync(file).toString('base64');
    const urls=(id,keys)=>Object.fromEntries(keys.map(key=>{
      const [kind,phase]=key.split('-');
      const file=key==='ref'?path.join(web,'pet-art',id+'.png'):path.join(phase==='before'?old:now,id+'-'+kind+'.png');
      return [key,image(file)];
    }));
    const captions={};
    async function save(name){
      const {image,captions:links}=await p.evaluate(()=>save());
      const png=Buffer.from(image,'base64');
      fs.writeFileSync(path.join(out,name+'.png'),png);
      if(links.length)captions[name]={png:createHash('sha256').update(png).digest('hex'),links};
      console.log(name+'.png');
    }
    const spacing={};
    const faceArgs=(id,i)=>({id,i,urls:urls(id,['ref','portrait'])});
    await p.evaluate(()=>beginFaces());
    for(const [i,id] of breeds.entries()){
      spacing[id]=await p.evaluate(args=>faceRow(args),faceArgs(id,i));
    }
    await save('faces');
    const pairs=[];
    await p.evaluate(()=>beginSplit());
    for(const [i,id] of order.entries()){
      const pair=await p.evaluate(args=>splitFace(args),faceArgs(id,i));
      pairs.push({...pair,spacing:spacing[id]});
    }
    await save('aligned');
    fs.writeFileSync(path.join(out,'renders/pupils.json'),JSON.stringify(pairs,null,2)+'\n');
    if(fs.existsSync(path.join(now,'inkpaw-groom.png'))){
      const {actions,ids}=species,sources={};
      for(const key of actions)
        sources[key]=Object.fromEntries(ids.map(id=>[id,urls(id,[key])[key]]));
      await p.evaluate(args=>daily(args),{ids,actions,sources});
      await save('species');
    }
    const labels={ref:'角色原画',face:'正面微俯',front:'3D 正面',turn:'右前 43°',left:'左侧',right:'右侧',
      three:'侧后 141°',back:'背面',above:'上方',desktop:'桌面实景'};
    async function grid(name,title,note,ids,cols,w,h,outfits){
      const detail=name==='longhair',rest=name.startsWith('rest-'),stride=name==='turnaround'||rest;
      const lens=detail?'bib':rest?'pillow':stride?'step':outfits?null:cols[1][0].split('-')[0];
      await p.evaluate(args=>beginGrid(args),{ids,cols,w,h,title,note,detail,stride,rest,wear:!!outfits});
      for(const [i,id] of ids.entries()){
        await p.evaluate(args=>gridRow(args),{id,i,cols,w,h,detail,stride,lens,worn:outfits?.[id],urls:urls(id,cols.map(c=>c[0]))});
      }
      await save(name);
    }
    if(wear){
      const outfits=JSON.parse(fs.readFileSync(path.join(now,'wear.json')));
      const shots=[['music','听歌 · 桌面'],['seam','听歌 · 斜侧 48°'],['band','听歌 · 侧后 151°'],
                   ['crown','单独戴头饰'],['collar','穿格纹领 · 按 F']];
      for(let i=0;i<2;i++)await grid('wear-'+(i+1),'耳机、衣服和头饰','桌面实拍    0'+(i+1)+' / 02',
        order.slice(10*i,10*i+10),shots,548,548,outfits);
      await p.evaluate(()=>beginPaws());
      for(const [i,id] of order.entries())
        await p.evaluate(args=>pawPair(args),{i,id,urls:urls(id,['front','collar'])});
      await save('paws');
    }
    const cols=keys=>keys.split(' ').map(k=>[k,labels[k]]);
    for(let j=0;j<4;j++){
      const ids=order.slice(5*j,5*j+5);
      const note='角色对照    0'+(j+1)+' / 04';
      await grid('cast-'+(j+1),'原画与桌面角色',note,ids,cols('ref face right back desktop'),520,530);
      await grid('views-'+(j+1),'原画与模型转面',note,ids,cols('ref front turn left right three back above'),436,450);
    }
    if(old){
      const ab=cols('ref');
      for(const [key,text] of [['face','正面'],['right','侧面'],['desktop','桌面']]){
        ab.push([key+'-before',text+'   修改前'],[key+'-after',text+'   修改后']);
      }
      await grid('before-after','修改前后对照','同一视角的两张图共用裁切与倍率',focus,ab,556,576);
      await p.evaluate(()=>beginDesks());
      for(const [i,id] of order.entries())
        await p.evaluate(args=>deskPair(args),{id,i,urls:urls(id,['desktop-before','desktop'])});
      await save('desktop-dark');
      // Older saved captures have no section measurements.
      const prior=JSON.parse(fs.readFileSync(path.join(old,'cast.json')));
      const cats=order.filter(id=>id==='inkpaw'||breeds.includes(id));
      if(cats.every(id=>data[id].seated&&prior[id]?.seated)){
        await p.evaluate(()=>beginStance());
        for(const [i,id] of cats.entries())
          await p.evaluate(args=>stancePair(args),{id,i,before:prior[id].seated,urls:urls(id,['front-before','front'])});
        await save('stance');
      }
      if(fs.existsSync(path.join(old,'inkpaw-step.png'))&&fs.existsSync(path.join(now,'inkpaw-step.png'))){
        const steps=cols('ref');
        for(const [key,time]of [['step','1.38'],['passing','1.96'],['away','4.23']]){
          steps.push([key+'-before',time+' 秒　修改前'],[key+'-after',time+' 秒　修改后']);
        }
        await grid('turnaround','转身时的腰背与尾巴','固定机位　·　连续动作取帧',walking,steps,620,524);
      }
      if([old,now].every(dir=>fs.existsSync(path.join(dir,'inkpaw-haunch.png')))){
        const poses=cols('ref');
        for(const [key,label]of [['loaf','趴下 135°'],['pillow','入睡 90°'],['haunch','入睡 180°'],['curl','侧睡 225°']]){
          poses.push([key+'-before',label+'　修改前'],[key+'-after',label+'　修改后']);
        }
        for(let j=0;j<4;j++)await grid('rest-'+(j+1),'趴下、入睡与侧身蜷睡','睡姿对照    0'+(j+1)+' / 04',
          order.slice(5*j,5*j+5),poses,550,452);
      }
    }
    const detail=cols('ref');
    for(const [key,text] of [['bib','正面'],['bust','斜面 43°'],['profile','侧面 90°']]){
      if(old)detail.push([key+'-before',text+'   修改前']);
      detail.push([key+'-after',text+(old?'   修改后':'')]);
    }
    await grid('longhair','长毛猫的头颈与披肩','固定机位局部特写',mantles,detail,610,610);
    fs.writeFileSync(path.join(out,'renders/captions.json'),JSON.stringify(captions));
  }finally{await browser.close();}
};
