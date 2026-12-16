// The same settings form and validated, portable profile run in both local WebViews.
'use strict';
const COAT_NAMES={...CatProfiles.names,custom:'自定义'};
const petNotes={
  inkpaw:'折耳燕尾服',orange:'暖橘虎斑',ragdoll:'双色蓝眼',calico:'奶油玳瑁',
  black:'琥珀瞳',siamese:'海豹重点色',lihua:'中华田园',golden:'暖金英短',
  silver:'银黑经典',maine:'蓬松长毛',spaniel:'卷耳小狗',deepseekChan:'特别伙伴',
  tuxedo:'黑白花',grey:'蓝灰短毛',white:'雪白短毛',devon:'卷毛短毛',
  shaded:'银白英短',linuBrown:'古画狸奴',linuGold:'古画狸奴'
};
document.getElementById('preset-count').textContent=Object.keys(CatProfiles.names).length;
const PANELS={
  '猫咪':{
    coat:['选择猫咪',COAT_NAMES],custom:['自定义毛色','colors'],
    hair:['毛长',{auto:'跟随猫咪',short:'短毛',long:'长毛'}],
    eye:['眼睛',{auto:'跟随毛色',gold:'金色',green:'绿色',blue:'蓝色',amber:'琥珀色',odd:'鸳鸯眼'}],
    pattern:['毛色花纹',{auto:'跟随猫咪',solid:'纯色',tabby:'虎斑条纹'}],
    shine:['眼睛高光',{none:'无',classic:'经典',sparkle:'闪亮'}],gloves:['爪尖配色',{auto:'跟随毛色',white:'白色',black:'黑色',pink:'粉色'}],
    blush:['腮红','toggle'],whiskers:['胡须','toggle'],festival:['节日装扮','toggle'],
    wardrobe:['装扮',{auto:'跟随节日',top:'礼帽',office:'工牌',topOffice:'礼帽与工牌',xmas:'冬莓绒帽',halloween:'月牙尖帽',birthday:'蜂蜜纸王冠',cny:'红围巾',none:'素颜'}],
    collar:['项圈',{none:'无',red:'红色铃铛',blue:'蓝色铃铛',pink:'粉色铃铛',green:'绿色铃铛'}],
    style:['画风',{'2d':'平涂插画','3d':'柔光立体'}], catCount:['桌面上的猫',Object.fromEntries(Array.from({length:10},(_,i)=>[i+1,(i+1)+' 只']))],coat2:['第二只猫',COAT_NAMES],
    pairMode:['两只猫怎么玩',{play:'一起玩',split:'一只打字，一只管鼠标'}]},
  '系统':{language:['语言',{auto:'跟随系统',zh:'简体中文','zh-TW':'繁體中文',en:'English',ja:'日本語',ko:'한국어'}],powerSave:['省电模式','toggle']},
  '桌面':{
    scale:['桌宠大小',[.4,2,.05]],opacity:['不透明度',[.3,1,.05]],through:['鼠标穿透（按住 Alt / Option 临时解锁）','toggle'],
    alwaysOnTop:['窗口置顶','toggle'],hoverOpacity:['穿透时悬停不透明度',[0,1,.05]],hideFullscreen:['其他应用全屏时隐藏','toggle'],privacy:['隐藏按键提示','toggle'],board:['键盘配色',{cream:'海蓝瓷白',sage:'松墨瓷白',...Object.fromEntries(Object.entries(DeskConcepts.designs).map(([id,d])=>[id,d.name])),dark:'石墨夜色',pink:'樱花信笺',mint:'雨后薄荷',paw:'梅花肉垫',strawberry:'莓果糖纸',fish:'潮汐邮票',matcha:'茶园午后',custom:'自定义'}],
    deskColors:['自定义桌面配色','deskColors'],keySound:['键盘音效',{off:'关闭',blue:'青轴',red:'红轴',typewriter:'打字机',pad:'肉垫',bubble:'泡泡',musicbox:'音乐盒',laowu:'宠物短鸣'}],keyVolume:['键盘音量',[0,1,.05]],
    laowuPair:['双宠见面时应答','toggle'],sound:['摸头呼噜声','toggle'],cable:['鼠标线','toggle'],cup:['桌上的杯子','toggle'],
    sleepAfter:['闲置多久睡着',{'0':'不睡','30':'30 秒','60':'1 分钟','180':'3 分钟','600':'10 分钟'}]},
};
const colorFields={fur:'主毛色',light:'胸口',stripe:'条纹',nose:'鼻头',paw:'前爪',eye:'眼睛'};
const baseCustom={fur:'#896b51',light:'#fff1dc',stripe:'#49362e',nose:'#985e58',paw:'#f7e8d8',eye:'#afbd60'};
const deskNames={top:'字母键',modifier:'功能键',accent:'强调键',case:'键盘外壳',mouse:'鼠标',cup:'杯子'};
const baseDesk={top:'#f8f7ef',modifier:'#e0ddd2',accent:'#e9b064',case:'#252523',mouse:'#f8f7f0',cup:'#9fcdea'};
let care={};const controls={};
const sections=[...document.querySelectorAll('[data-section]')];
function showTab(tab){
  const selected=sections.find(s=>s.dataset.section===tab);
  if(!selected)return;
  window.saveCarePosition?.(tab);
  for(const section of sections)section.hidden=section!==selected;
  if(tab==='衣柜')send({shop:'refresh'});
  if(window.careNavigation)window.careNavigation(tab);
  for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',b.dataset.tab===tab);
}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>showTab(b.dataset.tab);
const fieldGroups={
  language:'system-language',alwaysOnTop:'desk-window',laowuPair:'desk-sound',coat:'cat-gallery',custom:'cat-editor',hair:'cat-style',eye:'cat-style',pattern:'cat-style',gloves:'cat-style',shine:'cat-style',
  whiskers:'cat-style',blush:'cat-style',style:'cat-style',wardrobe:'cat-style',collar:'cat-style',festival:'cat-style',
  catCount:'cat-family',coat2:'cat-family',pairMode:'cat-family',powerSave:'system-behaviour',
  board:'desk-palette',deskColors:'desk-palette',cup:'desk-props',cable:'desk-props',
  scale:'desk-window',opacity:'desk-window',through:'desk-window',hoverOpacity:'desk-window',hideFullscreen:'desk-window',privacy:'desk-window',
  keySound:'desk-sound',keyVolume:'desk-sound',sound:'desk-sound',sleepAfter:'sleep-settings',
};
const themeSwatches={
  ...Object.fromEntries(Object.entries(DeskConcepts.designs).map(([id,d])=>[id,[d.top,d.case,d.accent]])),
  cream:['#f8f7ef','#79b4fb','#ffbe4f'],sage:['#f8f7ef','#becaba','#354940'],dark:['#606466','#242727','#b9bec0'],pink:['#ffe3e9','#a97586','#f4afc1'],mint:['#d3ede0','#588477','#a4ceba'],
  paw:['#f5e9d6','#65493e','#d98e86'],strawberry:['#ffe9eb','#cd7f87','#e98e9a'],fish:['#d8ebee','#5b8499','#9ecbd7'],
  matcha:['#dde8bc','#79875c','#a4b877'],custom:['#eeeadf','#485547','#dbb769']
};
function boardPicker(row,choices){
  row.className='theme-grid';row.replaceChildren();
  const buttons=new Map();
  for(const [id,name] of Object.entries(choices)){
    const button=document.createElement('button');button.type='button';button.className='theme-choice';
    const sample=document.createElement('span');sample.className='theme-sample';sample.setAttribute('aria-hidden','true');
    for(const color of themeSwatches[id]){const swatch=document.createElement('i');swatch.style.backgroundColor=color;sample.append(swatch);}
    button.append(sample,name);button.onclick=()=>applyPrefs({board:id});row.append(button);buttons.set(id,button);
  }
  controls.board=value=>{
    for(const [id,button] of buttons)button.setAttribute('aria-pressed',id===value);
    const custom=care.deskColors||{};
    buttons.get('custom').querySelectorAll('i').forEach((el,i)=>{el.style.backgroundColor=[custom.top||baseDesk.top,custom.case||baseDesk.case,custom.accent||baseDesk.accent][i];});
  };
}
for(const fields of Object.values(PANELS)) {
  for(const [key,[title,kind]] of Object.entries(fields)) {
    const host=document.getElementById(fieldGroups[key]);
    const row=document.createElement(kind==='colors'||kind==='deskColors'||key==='coat'||key==='board'?'div':'label');
    row.className='care-row';row.dataset.field=key;row.append(title);
    let input;
    if(key==='board'){boardPicker(row,kind);host.append(row);continue;}
    if(key==='coat'){
      row.className='pet-grid';
      row.replaceChildren();
      const buttons=[];
      for(const [id,description] of Object.entries(petNotes)){
        const b=document.createElement('button');b.type='button';b.dataset.coat=id;
        const img=document.createElement('img');img.src='portraits/'+id+'.png';img.alt='';img.draggable=false;
        const title=document.createElement('strong'),note=document.createElement('small');
        title.textContent=kind[id];note.textContent=description;note.setAttribute('aria-hidden','true');
        b.append(img,title,note);b.onclick=()=>applyPrefs({coat:id});
        row.append(b);buttons.push([id,b]);
      }
      const filters=document.querySelectorAll('[data-pf]');
      for(const filter of filters)filter.onclick=()=>{
        for(const option of filters)option.setAttribute('aria-pressed',option===filter);
        for(const [id,button] of buttons){
          const group=CatProfiles.speciesOf({coat:id})==='cat'?'cat':'special';
          button.classList.toggle('pet-filtered',filter.dataset.pf!=='all'&&filter.dataset.pf!==group);
        }
      };
      filters[0].click();
      controls[key]=v=>buttons.forEach(([id,b])=>b.setAttribute('aria-pressed',id===v));host.append(row);continue;
    }
    if(kind==='colors'||kind==='deskColors'){
      const desk=kind==='deskColors',defaults=desk?baseDesk:baseCustom;row.classList.add('color-row');
      const wrap=document.createElement('div');wrap.className='colors';const swatches=[];
      for(const [id,label] of Object.entries(desk?deskNames:colorFields)){
        const field=document.createElement('label');field.append(label);
        const sw=document.createElement('input');sw.type='color';sw.onchange=()=>applyPrefs({[key]:{...defaults,...care[key],[id]:sw.value}});
        field.append(sw);wrap.append(field);swatches.push([id,sw]);
      }
      row.append(wrap);controls[key]=v=>{row.hidden=desk?care.board!=='custom':care.coat!=='custom';swatches.forEach(([id,sw])=>sw.value=v?.[id]||defaults[id]);};
    } else if(Array.isArray(kind)) {
      input=document.createElement('input');input.type='range';[input.min,input.max,input.step]=kind;
      const n=document.createElement('output');input.oninput=()=>n.value=Math.round(input.value*100)+'%';input.onchange=()=>applyPrefs({[key]:+input.value});
      row.append(input,n);controls[key]=v=>{const safe=Number.isFinite(v)?v:Number(input.min);input.value=safe;n.value=Math.round(safe*100)+'%';};
    } else if(kind==='toggle'){
      input=document.createElement('input');input.type='checkbox';input.onchange=()=>applyPrefs({[key]:input.checked});row.append(input);controls[key]=v=>input.checked=!!v;
    } else {
      input=document.createElement('select');for(const [id,label] of Object.entries(kind))input.add(new Option(label,id));
      input.onchange=()=>applyPrefs({[key]:['catCount','sleepAfter'].includes(key)?+input.value:input.value});row.append(input);
      controls[key]=v=>{
        if(key==='wardrobe'){
          const premium={sprout:'双叶发芽夹',pudding:'焦糖布丁帽',saturn:'环星发箍',sakura:'双樱花簪',plaid:'冬青花领',apron:'麦穗围裙',sailor:'潮汐水手服'};
          for(const [id,name] of Object.entries(premium)){
            const opt=[...input.options].find(item=>item.value===id);
            const owned=(care.wardrobeOwned||[]).includes(id);
            if(owned&&!opt)input.add(new Option(name,id));
            else if(!owned&&opt)opt.remove();
          }
        }
        input.value=v??input.options[0]?.value;
        if(key==='coat2'||key==='pairMode')row.hidden=!(care.catCount>1);
        if(['style','hair','shine'].includes(key))row.hidden=care.coat==='inkpaw';
        if(key==='pattern')row.hidden=!['orange','grey'].includes(care.coat);
      };
    }
    host.append(row);
  }
}
function applyPrefs(delta){
  Object.assign(care,delta);
  if('coat' in delta || 'tune' in delta)initTune(care.tune,care.coat);
  paintCare();send({prefs:delta});
}
function paintCare(){window.InkLocale?.set(care.language,care.systemLanguage);for(const [k,set] of Object.entries(controls))set(care[k]);window.refreshCareWindow?.();window.companionSettings?.refresh(care);}
window.initCare=({appVersion,agentInfo,agentPath,...prefs})=>{
  // Credentials stay out of preview messages and portable profiles.
  window.companionSettings?.connection(agentInfo,agentPath);
  if('coat' in prefs)prefs.coat=CatProfiles.availableCoat(prefs.coat);
  if('coat2' in prefs)prefs.coat2=CatProfiles.availableCoat(prefs.coat2,'orange');
  care=prefs;
  document.getElementById('app-version').textContent=appVersion||'';
  document.getElementById('build-channel').hidden=Boolean(appVersion && !appVersion.includes('-'));
  initTune(care.tune,care.coat);paintCare();
};
function decodeProfile(data){
  if(data.type==='keycat-cat'&&data.version===1&&data.cat?.colors){
    const c=CatProfiles.clean(data.cat);return {coat:'custom',eye:'auto',hair:'auto',pattern:'auto',gloves:'auto',custom:{...c.colors,eye:c.colors.eyeL,definition:c}};
  }
  if(data.type!=='inkpaw-profile'||data.version!==1||!data.settings)throw Error('请选择墨爪设置或猫咪配色 JSON');
  const input=data.settings,out={};
  for(const fields of Object.values(PANELS))for(const [key,[,kind]] of Object.entries(fields)){
    if(!(key in input))continue;
    const v=key==='coat'||key==='coat2'?CatProfiles.availableCoat(input[key],key==='coat'?'inkpaw':'orange'):input[key];
    if(kind==='colors'||kind==='deskColors'){
      const defaults=kind==='deskColors'?baseDesk:baseCustom;out[key]={};
      for(const c of Object.keys(defaults))if(/^#[0-9a-f]{6}$/i.test(v?.[c]))out[key][c]=v[c];
      if(key==='custom'&&v?.definition)out.custom.definition=CatProfiles.clean(v.definition);}
    else if(kind==='toggle'&&typeof v==='boolean')out[key]=v;
    else if(Array.isArray(kind)&&Number.isFinite(v)&&v>=kind[0]&&v<=kind[1])out[key]=v;
    else if(typeof kind==='object'&&!Array.isArray(kind)&&Object.hasOwn(kind,v))out[key]=['catCount','sleepAfter'].includes(key)?Number(v):v;
  }
  if(['sprout','pudding','saturn','sakura','plaid','apron','sailor'].includes(input.wardrobe))out.wardrobe=input.wardrobe;
  if(input.deskKit && window.cleanDeskKit)out.deskKit=window.cleanDeskKit(input.deskKit);
  if(Array.isArray(input.catShelf))out.catShelf=input.catShelf.slice(0,24).map(CatProfiles.clean);
  if(input.hideShortcut&&window.validShortcut?.(input.hideShortcut))out.hideShortcut=input.hideShortcut;
  if(input.tune){out.tune={};for(const g of TUNING_SCHEMA)for(const it of g.items){const v=input.tune[it.key];
    if(it.type==='toggle'?typeof v==='boolean':Number.isFinite(v)&&v>=it.min&&v<=it.max)out.tune[it.key]=v;}}
  if(!Object.keys(out).length)throw Error('文件里没有可应用的设置');return out;
}
const file=document.getElementById('profileFile'), feedback=document.getElementById('feedback');
document.getElementById('import').onclick=()=>file.click();
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});
document.addEventListener('drop',e=>{
  if(!e.dataTransfer.types.includes('Files'))return;
  const dropped=e.dataTransfer.files[0];
  if(e.target.matches('input[type=file]')&&!dropped?.name.endsWith('.json'))return;
  e.preventDefault();
  if(dropped?.name.toLowerCase().endsWith('.json')){showTab('相册');readProfile(dropped);}
});
file.onchange=()=>readProfile(file.files[0]);
async function readProfile(source){try{
  if(!source)return;if(source.size>8*1024*1024)throw Error('请选取不超过 8 MB 的设置文件');
  const profile=JSON.parse(await source.text());
  if(profile.type==="keycat-cat" && source.size>65536)throw Error("单只形象文件不能超过 64 KB。");
  const prefs=decodeProfile(profile);applyPrefs(prefs);
  const shelfFull=profile.type==='keycat-cat' && window.rememberImportedCat?.(prefs.custom.definition)===false;
  const transfer=profile.type==='inkpaw-profile'&&profile.memory&&document.getElementById('withLife').checked;
  if(transfer)send({mergeMemory:profile.memory});
  document.getElementById('cat-file-status').textContent=profile.type==='keycat-cat'?'已导入并换上「'+prefs.custom.definition.name+'」。'+(shelfFull?'收藏已满。':''):'';
  feedback.textContent=transfer?'已导入设置并合并每日小结。':'已导入设置。';
}catch(e){feedback.textContent='导入失败。'+e.message;document.getElementById('cat-file-status').textContent=feedback.textContent;}finally{file.value='';}};
function writeProfile(memory){
  const profile={type:'inkpaw-profile',version:1,settings:care};
  profile.settings=decodeProfile(profile);
  if(memory)profile.memory=memory;
  send({export:JSON.stringify(profile,null,2)});
}
window.finishProfileExport=memory=>writeProfile(memory);
document.getElementById('export').onclick=()=>{
  if(document.getElementById('withLife').checked)send({wantProfileMemory:true});
  else writeProfile();
};
document.getElementById('photo').onclick=()=>send({photo:document.getElementById('pose').value});
showTab('猫咪');
