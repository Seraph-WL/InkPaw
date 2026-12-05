// Desk skins use only bundled procedural patterns and the user's rasterized local PNGs.
'use strict';
const DeskStudio = (() => {
  const clocks=[
    {id:'clock-brass',name:'黄铜双铃钟',cost:2},
    {id:'clock-tomato',name:'番茄厨房钟',cost:3},
    {id:'clock-orbit',name:'星轨电子钟',cost:4},
  ];
  const boards={classic:'经典键帽',wood:'胡桃木键盘',metal:'拉丝铝键盘',arcade:'霓虹街机键盘',custom:'我的键盘图案'};
  const mice={classic:'经典鼠标',pebble:'磨砂鹅卵石',racer:'竞速条纹鼠标',trackball:'复古轨迹球',custom:'我的鼠标图案'};
  for(const [id,d] of Object.entries(DeskConcepts.designs)){boards[id]=d.keyboard;mice[id]=d.mouse;}
  const maxImage=262144;
  function imageOK(s){
    if(typeof s!=='string'||s.length>maxImage||!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(s))return false;
    if(s.length<54)return false;
    let header;try{header=atob(s.slice(22,54));}catch{return false;}
    if(header.length<24||header.slice(12,16)!=='IHDR')return false;
    const size=offset=> ((header.charCodeAt(offset)*256+header.charCodeAt(offset+1))*256+header.charCodeAt(offset+2))*256+header.charCodeAt(offset+3);
    const w=size(16),h=size(20);return w>0&&h>0&&w<=384&&h<=384;
  }
  function paintPattern(g,w,h,kind) {
    if(Object.hasOwn(DeskConcepts.designs,kind)){DeskConcepts.print(g,w,h,kind,true);return;}
    const fill=(color,x=0,y=0,ww=w,hh=h)=>{g.fillStyle=color;g.fillRect(x,y,ww,hh);};
    const line=(path,color,width)=>{g.lineWidth=width;g.strokeStyle=color;g.stroke(path);};
    if(kind==='wood'){
      fill('#955c3f');
      for(let i=0;i<36;i++){const p=new Path2D();for(let x=0;x<=w;x+=4){const y=i*h/35+Math.sin(x*.014+i*.8)*2+Math.sin(x*.033+i)*1.1;
        if(x)p.lineTo(x,y);else p.moveTo(x,y);}line(p,i%3?'#ac7650':'#744930',i%2?1:1.6);}
    }else if(kind==='metal'){
      const grad=g.createLinearGradient(0,0,w*.65,h);['#c0c7cf','#f7f5ee','#939eab','#d6e1e5'].forEach((c,i)=>grad.addColorStop(i/3,c));fill(grad);
      for(let i=1;i<h;i+=3)fill(i%2?'#ffffff50':'#3a506338',0,i,w,1);
    }else if(kind==='arcade'){
      fill('#33334f');const c=['#fa8292','#e7b45f','#78c9b2','#8aa9e6'];
      for(let i=-4;i<16;i++){g.beginPath();g.moveTo(i*w/8,-1);g.lineTo(i*w/8+w/12,-1);g.lineTo(i*w/8+w/5+w/12,h+1);g.lineTo(i*w/8+w/5,h+1);g.fillStyle=c[(i+4)%4];g.fill();}
    }else if(kind==='pebble'){
      const grad=g.createRadialGradient(w*.33,h*.24,0,w*.45,h*.50,w*.65);grad.addColorStop(0,'#faf5dc');grad.addColorStop(1,'#90a69e');fill(grad);
      for(let i=0;i<260;i++)fill('#536e672e',((i*2131)%997)/997*w,((i*541)%887)/887*h,1.4,1.4);
    }else if(kind==='racer'){
      fill('#37414d');fill('#f16b51',w*.21,0,w*.13,h);fill('#fff3da',w*.37,0,w*.042,h);
    }else if(kind==='trackball'){
      fill('#d1c6aa');for(let i=0;i<8;i++)fill('#9d9580',w*.66,i*h*.043+h*.15,w*.17,2);
    }else fill('#ffffff');
  }
  function cover(g,image,w,h){
    const ratio=Math.max(w/image.width,h/image.height);
    g.drawImage(image,(w-image.width*ratio)/2,(h-image.height*ratio)/2,image.width*ratio,image.height*ratio);
  }
  function localImage(url,done){
    if(!imageOK(url))return;
    const image=new Image();image.onload=()=>done(image);image.src=url;
  }
  function clean(input){
    const out={};
    if(!input||typeof input!=='object')return out;
    for(const [key,ids] of Object.entries({layout:Object.keys(DeskLayouts.names),keyboard:Object.keys(boards),mouse:Object.keys(mice),cupStyle:Object.keys(DeskObjects.cups),ornament:Object.keys(DeskObjects.ornaments),clock:['classic','custom',...clocks.map(c=>c.id)],controller:['auto','gamepad']}))
      if(ids.includes(input[key]))out[key]=input[key];
    for(const key of ['boardImage','mouseImage','clockImage'])if(imageOK(input[key]))out[key]=input[key];
    return out;
  }
  function paintClock(g,text,phase,style,image){
    const dark='#383338',paper='#fff7e9',rest=phase==='break';
    const path=(d,fill,stroke=dark,w=5)=>{const p=new Path2D(d);g.fillStyle=fill;g.fill(p);g.lineJoin=g.lineCap='round';if(w){g.strokeStyle=stroke;g.lineWidth=w;g.stroke(p);}};
    const oval=(x,y,rx,ry,color,edge=null)=>{g.beginPath();g.ellipse(x,y,rx,ry,0,0,2*Math.PI);g.fillStyle=color;g.fill();if(edge){g.strokeStyle=edge;g.lineWidth=4;g.stroke();}};
    const line=(d,color,w=3)=>{g.strokeStyle=color;g.lineWidth=w;g.lineCap='round';g.stroke(new Path2D(d));};
    let digitX=162, digitY=64, digitColor=dark;
    if(style==='clock-brass'){
      path('M55 114L44 132M175 115L188 132','transparent',dark,8);
      path('M36 41Q29 19 58 10Q71 7 80 20L57 42Z','#e5b258');
      path('M159 21Q177 0 195 20Q207 33 199 45L178 41Z','#e5b258');
      path('M30 73Q32 32 74 29H167Q201 29 210 70Q214 111 181 122H61Q33 116 30 73Z','#d3a65b');
      oval(120,76,72,37,paper);digitX=120;digitY=68;
    }else if(style==='clock-tomato'){
      path('M29 85C20 36 65 18 113 35C158 8 215 23 214 74Q216 124 160 130Q136 133 115 126Q54 142 29 85Z','#e76b5f');
      path('M72 26Q98 25 108 35Q100 22 111 8Q120 14 124 29Q137 15 158 17Q153 31 138 39Q152 40 164 54Q138 55 119 45Q94 57 76 51Q86 39 104 36Z','#75925e');
      digitX=118;digitY=78;digitColor='#352b29';
    }else if(style==='clock-orbit'){
      path('M11 74Q10 32 58 31H176Q226 29 225 76Q218 119 172 118H56Q18 117 11 74Z','#41415f');
      line('M20 95Q49 123 149 89Q217 65 228 38Q233 27 213 29','#ad99cc',6);
      oval(54,72,19,19,'#e7ba83');oval(47,67,5,4,'#bd926c');oval(61,78,4,3,'#bd926c');
      for(const [x,y] of [[77,45],[193,95],[28,54]])line('M'+(x-3)+' '+y+'h6M'+x+' '+(y-3)+'v6',paper,2);
      digitX=149;digitColor='#fff8ed';
    }else{
      path('M18 75Q18 29 59 29H190Q226 31 226 75Q224 115 189 116H57Q18 115 18 75Z',paper);
      if(style==='custom' && image){g.save();g.beginPath();g.ellipse(68,72,37,34,0,0,2*Math.PI);g.clip();g.translate(30,37);cover(g,image,76,70);g.restore();}
      else if(rest){path('M42 61H86V83Q84 99 65 99Q43 97 42 83Z','#b2cfbb');line('M87 63Q109 63 96 80Q91 84 85 83',dark,4);}
      else{oval(64,77,24,22,'#dc665b');path('M46 55L61 60L64 46L70 60L86 53L72 67Z','#66936f',dark,2);}
      digitX=154;
    }
    g.textAlign='center';g.textBaseline='middle';g.fillStyle=digitColor;g.font='bold 45px -apple-system, sans-serif';g.fillText(text,digitX,digitY);
    g.font='600 16px -apple-system, sans-serif';g.fillText(rest?'休息 · 分':'专注 · 分',digitX,digitY+26);
  }
  return {clocks,boards,mice,maxImage,imageOK,paintPattern,paintClock,cover,localImage,clean};
})();

window.cleanDeskKit=DeskStudio.clean;

(() => {
  const parent=document.getElementById('desk-props');
  if(!parent)return;
  const root=document.createElement('div');root.className='form-list';parent.after(root);
  const title=document.createElement('h2');title.textContent='键盘、鼠标与时钟';root.before(title);
  const fields={},uploads={},thumbs={};let clockPreview,clockLoad;
  const css=document.createElement('style');
  css.textContent='.desk-look-thumb{width:78px;height:42px;object-fit:contain;flex:0 0 auto}.desk-clock-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(85px,1fr));gap:6px;padding:8px}.desk-clock-grid button{display:grid;justify-items:center;gap:4px;min-width:0;font-size:12px;padding:6px 3px}.desk-clock-grid canvas{width:82px;max-width:100%;height:auto}.desk-clock-grid button:disabled{opacity:.78}.desk-clock-grid button[aria-pressed=true]{outline:2px solid var(--accent)}@media(max-width:580px){.desk-look-thumb{width:49px;height:32px}}';
  document.head.append(css);
  const kit=()=>care.deskKit||{};
  const save=changed=>applyPrefs({deskKit:{...kit(),...changed}});
  function row(label,input){
    const wrap=document.createElement('label');wrap.className='care-row';
    const span=document.createElement('span');span.textContent=label;input.setAttribute('aria-label',label);wrap.append(span,input);root.append(wrap);return wrap;
  }
  function select(key,label,options,fallback,container=root){
    const field=document.createElement('select');
    for(const [id,name] of Object.entries(options))field.add(new Option(name,id));
    field.onchange=()=>save({[key]:field.value});const wrapper=row(label,field);container.append(wrapper);fields[key]={field,fallback};
    if(key==='clock'){
      clockPreview=document.createElement('canvas');clockPreview.width=240;clockPreview.height=140;
      clockPreview.className='desk-look-thumb';clockPreview.setAttribute('aria-hidden','true');wrapper.insertBefore(clockPreview,field);
    }
    if(['keyboard','mouse','cupStyle','ornament'].includes(key)){
      const thumb=document.createElement('img');thumb.className='desk-look-thumb';thumb.alt='';wrapper.insertBefore(thumb,field);thumbs[key]=thumb;
    }
  }
  // Layout and paired designs sit above the palette. Individual components below can still be mixed.
  const studio=document.getElementById('desk-concept-studio');
  const layoutLabel=document.createElement('label'),layoutName=document.createElement('span'),layoutField=document.createElement('select');
  layoutLabel.className='care-row';layoutName.textContent='键盘布局';layoutField.setAttribute('aria-label','键盘布局');
  const autoCount=DeskLayouts.build().rows.flat().filter(k=>k[0]).length;
  layoutField.add(new Option(DeskLayouts.names.auto,'auto'));
  for(const id of Object.keys(DeskLayouts.names).filter(id=>id!=='auto'))layoutField.add(new Option(DeskLayouts.names[id],id));
  const autoNote=document.createElement('output');autoNote.textContent=autoCount+' 键';
  layoutField.onchange=()=>save({layout:layoutField.value});
  layoutLabel.append(layoutName,layoutField,autoNote);studio.append(layoutLabel);fields.layout={field:layoutField,fallback:'auto'};
  const gallery=document.createElement('div');gallery.className='desk-designs';studio.append(gallery);
  const designButtons=new Map();
  for(const [id,d] of Object.entries(DeskConcepts.designs)){
    const button=document.createElement('button');button.type='button';button.className='desk-design';button.dataset.design=id;
    const image=document.createElement('img');image.alt='';image.loading='lazy';image.decoding='async';image.src='portraits/desk-set-'+id+'.png';image.draggable=false;
    const name=document.createElement('strong'),detail=document.createElement('small');name.textContent=d.name;detail.textContent=d.detail;
    button.append(image,name,detail);gallery.append(button);designButtons.set(id,button);
    button.onclick=()=>applyPrefs({board:id,deskKit:{...kit(),keyboard:id,mouse:id,cupStyle:id,ornament:d.ornament||'none'}});
  }
  const objects=document.createElement('div');objects.className='form-list desk-objects';studio.append(objects);
  const cupSwitch=parent.querySelector('[data-field="cup"]');if(cupSwitch)objects.append(cupSwitch);
  select('cupStyle','杯子款式',DeskObjects.cups,'classic',objects);
  select('ornament','桌面小物',DeskObjects.ornaments,'none',objects);
  const toyHint=document.createElement('p');toyHint.className='hint';objects.after(toyHint);
  select('keyboard','键盘材质',DeskStudio.boards,'classic');
  select('mouse','鼠标造型',DeskStudio.mice,'classic');
  select('controller','桌面模式',{auto:'键鼠 · 按设置跟随手柄',gamepad:'常驻手柄'},'auto');
  const clockOptions={classic:'经典番茄徽章',custom:'我的时钟图案'};
  for(const item of DeskStudio.clocks)clockOptions[item.id]=item.name;
  select('clock','番茄钟外观',clockOptions,'classic');
  const size=document.createElement('input');size.type='range';size.min=60;size.max=210;size.step=5;
  const sizeRow=row('番茄钟大小',size),readout=document.createElement('output');sizeRow.append(readout);
  size.oninput=()=>readout.value=size.value+'%';
  size.onchange=()=>{set({key:'clockSize'},+size.value);window.inkPreview?.sync(care);};
  let shop;
  const shopButtons=new Map();
  const store=document.querySelector('[data-section="衣柜"] .wardrobe-page');
  function clockCards(parent){
    const grid=document.createElement('div');grid.className='desk-clock-grid';
    for(const item of DeskStudio.clocks){
      const btn=document.createElement('button'), dial=document.createElement('canvas');
      btn.type='button';dial.width=240;dial.height=140;dial.setAttribute('aria-hidden','true');
      DeskStudio.paintClock(dial.getContext('2d'),'25','focus',item.id,null);
      const text=document.createElement('span');btn.append(dial,text);grid.append(btn);
      btn.onclick=()=>{if(shop?.clocks?.find(c=>c.id===item.id)?.owned){save({clock:item.id});}else send({shop:'buy:'+item.id});};
      const list=shopButtons.get(item.id)||[];list.push({btn,text});shopButtons.set(item.id,list);
    }
    parent.append(grid);
  }
  clockCards(root);
  if(store){
    const block=document.createElement('div'),h=document.createElement('h2');block.className='wardrobe-group';
    h.textContent='闹钟外观';block.append(h);clockCards(block);store.append(block);
  }
  const message=document.createElement('p');message.className='hint';message.setAttribute('role','status');root.append(message);
  async function imageData(file){
    if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('请选择 PNG、JPEG 或 WebP 图片。');
    if(file.size>16*1024*1024)throw Error('请选择小于 16 MB 的图片。');
    const url=URL.createObjectURL(file),image=new Image();
    try{
      await new Promise((ok,no)=>{image.onload=ok;image.onerror=()=>no(Error('图片无法解码。'));image.src=url;});
      for(let bound=384;bound>=64;bound=Math.floor(bound*.77)){
        const s=Math.min(1,bound/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
        canvas.width=Math.max(1,Math.round(image.width*s));canvas.height=Math.max(1,Math.round(image.height*s));
        const g=canvas.getContext('2d');g.drawImage(image,0,0,canvas.width,canvas.height);
        const result=canvas.toDataURL('image/png');if(DeskStudio.imageOK(result))return result;
      }
      throw Error('图片过于复杂，请裁切后再选。');
    }finally{URL.revokeObjectURL(url);}
  }
  for(const [field,style,label] of [['boardImage','keyboard','导入键盘图案'],['mouseImage','mouse','导入鼠标图案'],['clockImage','clock','导入时钟图案']]){
    const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';
    uploads[style]=row(label,input);let generation=0;
    input.onchange=async()=>{const revision=++generation,file=input.files[0];if(!file)return;
      try{const data=await imageData(file);if(revision!==generation)return;save({[field]:data,[style]:'custom'});message.textContent='已应用 '+file.name;}
      catch(e){message.textContent=e.message;}finally{input.value='';}};
  }
  function sync(){
    autoNote.textContent=(kit().layout && kit().layout!=='auto')?'':autoCount+' 键';
    for(const [id,b] of designButtons)b.setAttribute('aria-pressed',String(kit().keyboard===id&&kit().mouse===id&&care.board===id&&kit().cupStyle===id&&(kit().ornament||'none')===(DeskConcepts.designs[id].ornament||'none')));
    for(const [key,{field,fallback}] of Object.entries(fields))field.value=kit()[key]||fallback;
    for(const [key,thumb] of Object.entries(thumbs)){
      const id=fields[key].field.value,image=key==='keyboard'?kit().boardImage:kit().mouseImage;
      thumb.hidden=id==='none';
      if(thumb.hidden){thumb.removeAttribute('src');continue;}
      const source=id==='custom'&&DeskStudio.imageOK(image)?image:'portraits/desk-'+key+'-'+(id==='custom'?'classic':id)+'.png';
      if(thumb.getAttribute('src')!==source)thumb.src=source;
    }
    const hint={signal:'敲键时信号灯转为琥珀色。',pinwheel:'上下滚动鼠标，纸风车会顺着方向转。',jelly:'点一下鼠标，瓶里的水母会向上游。'}[kit().ornament]||'';
    toyHint.hidden=!hint;
    if(toyHint.dataset.source!==hint){toyHint.dataset.source=hint;toyHint.textContent=hint;}
    const clockStyle=fields.clock.field.value, url=clockStyle==='custom'?kit().clockImage:'';
    if(!clockLoad||clockLoad.style!==clockStyle||clockLoad.url!==url){
      const request={style:clockStyle,url};clockLoad=request;
      const draw=image=>{if(clockLoad!==request)return;const g=clockPreview.getContext('2d');g.clearRect(0,0,240,140);DeskStudio.paintClock(g,'25','focus',clockStyle,image);};
      draw(null);if(url)DeskStudio.localImage(url,draw);
    }
    for(const [key,wrap] of Object.entries(uploads))wrap.hidden=fields[key].field.value!=='custom';
    size.value=care.tune?.clockSize??TUNING.clockSize;readout.value=size.value+'%';
    for(const item of DeskStudio.clocks){
      const owned=shop?.clocks?.find(c=>c.id===item.id)?.owned||care.wardrobeOwned?.includes(item.id);
      fields.clock.field.querySelector('option[value="'+item.id+'"]').disabled=!owned;
      for(const {btn,text} of shopButtons.get(item.id)){
        const selected=owned&&fields.clock.field.value===item.id,action=selected?InkLocale.text('使用中'):owned?InkLocale.text('使用'):PetRewards.amount(PetRewards.forPet(care),item.cost);
        text.textContent=InkLocale.text(item.name)+' · '+action;btn.setAttribute('aria-label',text.textContent);
        btn.setAttribute('aria-pressed',String(!!selected));btn.disabled=!shop?.ready||selected||(!owned&&shop.balance<item.cost);
      }
    }
  }
  window.paintDeskShop=state=>{shop=state;sync();if(state.notice)message.textContent=InkLocale.text(state.notice);};
  document.addEventListener('ink-language',sync);
  controls.deskKit=sync;sync();
  send({shop:'refresh'});
})();
