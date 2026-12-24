'use strict';
(() => {
  const byId=id=>document.getElementById(id);
  const main=byId('settings-main'),search=byId('search'),results=byId('search-results');
  const buttons=[...document.querySelectorAll('nav [data-tab]')], pages=[...document.querySelectorAll('[data-section]')];
  const headings={
    猫咪:['我的伙伴','挑选或微调桌边陪你打字的小伙伴'],
    衣柜:['墨爪杂货铺','收集活字，给伙伴换点零食与桌边小物'],
    桌面:['桌面工坊','自由搭配键鼠套装、茶杯、窗口穿透与本地音效'],
    习性:['脾气与专注','定个合拍的性格，开启番茄钟让它监督你休息'],
    相册:['留影与手账','留下可爱瞬间、查看今日手账，或把伙伴打包带去新电脑'],
    系统:['系统与连接','管理输入监控权限、OBS 透明直播源、好友联机与 AI 伙伴']
  };
  document.querySelector('.appbar').addEventListener('mousedown',event=>{
    if(!care.isMac || event.button!==0 || event.target.closest('.bar-tools'))return;
    event.preventDefault();
    send({dragSettings:true});
  });
  function selectSegment(page,key){
    for(const b of page.querySelectorAll('[data-segment]'))b.setAttribute('aria-pressed',b.dataset.segment===key);
    for(const panel of page.querySelectorAll('[data-panel]'))panel.hidden=panel.dataset.panel!==key;
    try{localStorage.setItem('care-segment.'+page.dataset.section,key);}catch{}
  }
  for(const page of pages){
    const segments=[...page.querySelectorAll('[data-segment]')];
    if(!segments.length)continue;
    let saved;
    try{saved=localStorage.getItem('care-segment.'+page.dataset.section);}catch{}
    selectSegment(page,segments.some(b=>b.dataset.segment===saved)?saved:segments[0].dataset.segment);
    for(const b of segments)b.onclick=()=>{selectSegment(page,b.dataset.segment);main.scrollTop=0;};
  }
  let tab,positions={};
  try{positions=JSON.parse(localStorage.getItem('care-scroll')||'{}');}catch{}
  function remember(){if(tab && !search.value)positions[tab]=main.scrollTop;}
  function persist(){remember();try{localStorage.setItem('care-scroll',JSON.stringify(positions));}catch{}}
  window.addEventListener('pagehide',persist);
  // Navigating and changing an immediately saved preference are safe to restore.
  // Keep other editors, file pickers, shortcut capture and partner sessions in memory.
  let keepSession=false;
  function protectEditor(event){
    const control=event.target.closest?.('button,input,select,textarea,summary,a,[role="button"]');
    if(!control || control.matches('nav [data-tab],[data-segment],[data-pf],#desk-editions,.backdrop-dots button,#preview-toggle,#quick-scale'))return;
    if(control.matches('#desk-concept-studio select,#desk-concept-studio button.desk-design'))return;
    if(control.closest('[data-field]') &&
       control.matches('button[data-coat],button.theme-choice,select,input[type="checkbox"],input[type="range"]'))return;
    keepSession=true;
  }
  for(const event of ['click','input','change']) document.addEventListener(event,protectEditor,true);
  window.inkCareCanRelease=()=>{
    if(keepSession || document.querySelector('dialog[open]'))return false;
    persist();
    return true;
  };
  window.saveCarePosition=next=>{if(tab && next!==tab)persist();};
  window.careNavigation=next=>{
    if(tab==='衣柜' && tab!==next)document.dispatchEvent(new Event('inkpaw-shop-leave'));
    tab=next;document.body.dataset.page=next;search.value='';results.hidden=true;
    [byId('page-name').textContent,byId('page-sub').textContent]=headings[tab];
    main.scrollTop=positions[next]||0;
    try{localStorage.setItem('care-tab',next);}catch{}
  };
  // Search the labels already rendered by the form, so new settings are searchable too.
  function findSettings(){
    const q=search.value.trim().toLowerCase();results.replaceChildren();results.hidden=!q;
    if(!q){showTab(tab||'猫咪');return;}
    byId('page-name').textContent='搜索结果';byId('page-sub').textContent='';
    for(const page of pages){
      page.hidden=true;
      const segmentNames=new Map();
      for(const row of page.querySelectorAll('[data-segment],.care-row,.row,h2,.pet-grid button,.theme-choice,.bar button,[data-care],#desk-mix summary,.partner-field,.desk-design,#keyboard-access,.tool-name')){
        if(row.closest('#agent-clients'))continue;
        const hiddenAncestor=row.parentElement.closest('[hidden]:not([data-panel])');
        const gatedPrivacy=row.dataset.field==='privacy' && row.hidden;
        if((row.hidden && !gatedPrivacy) || (hiddenAncestor && hiddenAncestor!==page) || row.querySelector('.row,.care-row'))continue;
        const name=(row.querySelector('label,.shop-name,strong')?.textContent||(row.matches('button')?row.textContent:row.firstChild?.textContent)||'').trim();
        if(!name || !name.toLowerCase().includes(q))continue;
        const segment=row.dataset.segment || row.closest('[data-panel]')?.dataset.panel;
        if(row.dataset.segment)segmentNames.set(segment,name);
        else if(row.matches('h2') && segmentNames.get(segment)===name)continue;
        const b=document.createElement('button'),place=document.createElement('small');b.type='button';b.append(name);
        place.textContent=headings[page.dataset.section][0];b.append(place);b.onclick=()=>{
          showTab(page.dataset.section);
          if(segment)selectSegment(page,segment);
          if(row.matches('.pet-filtered'))byId('pet-filters').querySelector('[data-pf=all]').click();
          window.revealShopResult?.(row);
          for(let group=row.closest('details');group;group=group.parentElement.closest('details'))group.open=true;
          const anchor=gatedPrivacy ? byId('companion-privacy') : row;
          if(row.dataset.segment)main.scrollTop=0;
          else anchor.scrollIntoView({block:'center'});
          const target=gatedPrivacy ? anchor.querySelector('[data-input-mode=exact]') :
            row.matches('button,summary') ? row : row.querySelector('input,select,button,textarea');
          if(!target || target.disabled){anchor.tabIndex=-1;anchor.focus({preventScroll:true});}
          else target.focus({preventScroll:true});
        };
        if(row.id==='sleep-heading')results.prepend(b);
        else results.append(b);
      }
    }
    if(!results.childElementCount)results.textContent='没有找到匹配的设置';
    main.scrollTop=0;
  }
  search.addEventListener('input',findSettings);
  search.addEventListener('keydown',e=>{if(e.key==='Enter')results.querySelector('button')?.click();});
  document.addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&e.code==='KeyF'){e.preventDefault();search.focus();search.select();}
    if(e.key==='Escape'&&document.activeElement===search){search.value='';findSettings();search.blur();}
  });

  const studio=document.createElement('div');studio.id='custom-studio';
  studio.innerHTML='<h2>自定义猫咪</h2><label class="care-row">名字<input id="cat-name"></label><label class="care-row">基础花纹<select id="base-coat"><option value="lihua">狸花</option><option value="tuxedo">奶牛</option><option value="points">重点色</option><option value="calico">三花</option><option value="plain">纯色</option></select></label><div id="body-sliders"></div><div class="photo-tools"><label>从照片取色 <input id="cat-photo-file" type="file" accept="image/*"></label><select id="photo-swatch" aria-label="取色部位"></select></div><canvas id="photo-sample" hidden></canvas><p class="hint">选择部位后，点照片上的颜色。照片只在本机打开。</p><button id="save-cat">保存到我的猫咪</button>';
  byId('cat-editor').prepend(studio);
  const shelf=document.createElement('div');shelf.innerHTML='<h2>我的猫咪</h2><div class="bar"><select id="cat-shelf" aria-label="已保存的猫咪"></select><button id="use-stored">换上</button></div>';byId('cat-collection').append(shelf);
  function model(){
    const custom=care.custom||{};
    const def=CatProfiles.clean(custom.definition||{colors:{...baseCustom,eyeL:baseCustom.eye,eyeR:baseCustom.eye},marks:{stripes:true,muzzle:true},shape:{}});
    for(const k of Object.keys(baseCustom))if(custom[k])def.colors[k==='eye'?'eyeL':k]=custom[k];
    if(custom.eye && !custom.definition)def.colors.eyeR=custom.eye;
    return def;
  }
  function choose(def){applyPrefs({coat:'custom',custom:{...def.colors,eye:def.colors.eyeL,definition:def}});}
  function saveCat(cat){
    const def=CatProfiles.clean(cat),list=[...(care.catShelf||[])];
    const same=list.findIndex(item=>item.name===def.name);if(same>=0)list[same]=def;else if(list.length<24)list.push(def);else return false;
    applyPrefs({catShelf:list});return true;
  }
  byId('save-cat').onclick=()=>{const ok=saveCat(model());byId('save-cat').textContent=ok?'已保存':'收藏已满';};
  byId('use-stored').onclick=()=>{const def=care.catShelf?.[+byId('cat-shelf').value];if(def)choose(def);};
  byId('cat-name').oninput=e=>{
    if(e.isComposing)return;
    const value=CatProfiles.trimName(e.target.value);
    if(value!==e.target.value)e.target.value=value;
  };
  byId('cat-name').onchange=e=>{const d=model();d.name=CatProfiles.trimName(e.target.value).trim()||CatProfiles.defaultName(d);choose(d);};
  byId('base-coat').onchange=e=>{const d=model(),v=e.target.value;if(v!=='tuxedo')delete d.inkpawPattern;d.marks={...d.marks,tuxedo:v==='tuxedo',stripes:v==='lihua',points:v==='points',calico:v==='calico',muzzle:true};choose(d);};
  const shapeFields={head:'脑袋大小',girth:'胖瘦',ears:'耳朵大小',eyes:'眼睛大小',tail:'尾巴粗细'};
  for(const [key,name] of Object.entries(shapeFields)){
    const row=document.createElement('label'),field=document.createElement('input'),value=document.createElement('output');row.className='care-row';field.type='range';
    [field.min,field.max]=CatProfiles.ranges[key];field.step='.01';field.id='body-'+key;
    field.oninput=()=>value.value=Math.round(field.value*100)+'%';field.onchange=()=>{const d=model();d.shape[key]=+field.value;choose(d);};
    row.append(name,field,value);byId('body-sliders').append(row);
  }
  for(const [k,name] of Object.entries(colorFields))byId('photo-swatch').add(new Option(name,k));
  const canvas=byId('photo-sample');let imageGeneration=0;
  byId('cat-photo-file').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;const ticket=++imageGeneration,url=URL.createObjectURL(file);
    try{const img=new Image();img.src=url;await img.decode();if(ticket!==imageGeneration)return;
      const scale=Math.min(1,700/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);
      canvas.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0,canvas.width,canvas.height);canvas.hidden=false;
    }catch{canvas.hidden=true;}finally{URL.revokeObjectURL(url);e.target.value='';}
  };
  canvas.onclick=e=>{
    const box=canvas.getBoundingClientRect(),x=Math.min(canvas.width-1,Math.max(0,Math.floor((e.clientX-box.left)*canvas.width/box.width))),y=Math.min(canvas.height-1,Math.max(0,Math.floor((e.clientY-box.top)*canvas.height/box.height)));
    const rgb=canvas.getContext('2d').getImageData(x,y,1,1).data,key=byId('photo-swatch').value;
    const hex='#'+Array.from(rgb.slice(0,3),n=>n.toString(16).padStart(2,'0')).join('');
    const def=model();if(key==='eye')def.colors.eyeL=def.colors.eyeR=hex;else def.colors[key]=hex;choose(def);
  };
  byId('preview-voice').onclick=()=>send({test:'voice'});
  byId('music-access').onclick=()=>send({systemAction:'musicAccess'});
  byId('keyboard-access').onclick=()=>send({systemAction:'privacy'});
  byId('keyboard-restart').onclick=()=>send({systemAction:'restartInput'});
  byId('login-switch').onchange=e=>send({loginSwitch:e.target.checked});
  byId('login-settings').onclick=()=>send({systemAction:'loginItems'});
  byId('obs-switch').onchange=e=>send({obsSwitch:e.target.checked});
  byId('copy-obs').onclick=()=>{const field=byId('obs-url');field.focus();field.select();document.execCommand('copy');};
  window.validShortcut=s=>s && /^(?:Key[A-Z]|Digit\d|F(?:[1-9]|1[0-9])|Space|Home|End|Arrow(?:Up|Down|Left|Right))$/.test(s.code)&&['ctrl','alt','meta','shift'].every(k=>typeof s[k]==='boolean')&&(s.ctrl||s.alt||s.meta);
  const defaultHotkey={code:'F12',ctrl:true,alt:true,meta:false,shift:false};let recording=false;
  function hotkeyLabel(){
    const s=care.hideShortcut||defaultHotkey;
    const keys=care.isMac?{ctrl:'⌃',alt:'⌥',shift:'⇧',meta:'⌘'}:{ctrl:'Ctrl',alt:'Alt',shift:'Shift',meta:'Win'};
    return Object.keys(keys).filter(k=>s[k]).map(k=>keys[k]).concat(s.code.replace(/^Key|^Digit/, '')).join(care.isMac?' ':' + ');
  }
  byId('record-shortcut').onclick=()=>{recording=true;byId('shortcut-note').textContent='按下新的组合键，Esc 取消。';};
  byId('record-shortcut').onblur=()=>{recording=false;byId('shortcut-note').textContent=hotkeyLabel();};
  byId('reset-shortcut').onclick=()=>applyPrefs({hideShortcut:defaultHotkey});
  document.addEventListener('keydown',e=>{
    if(!recording)return;e.preventDefault();e.stopImmediatePropagation();
    if(e.code==='Escape'){recording=false;byId('shortcut-note').textContent=hotkeyLabel();return;}
    const s={code:e.code,ctrl:e.ctrlKey,alt:e.altKey,shift:e.shiftKey,meta:e.metaKey};
    if(validShortcut(s)){recording=false;applyPrefs({hideShortcut:s});}
  },true);
  let previewKey='',previewTimer,previewID=0;
  window.showCatPreview=({id,image})=>{
    if(id===previewID && care.coat==='custom' && image.startsWith('data:image/png;base64,'))byId('active-cat').src=image;
  };
  function updateAvatar(def){
    const avatar=byId('active-cat');
    if(!def){clearTimeout(previewTimer);previewID++;previewKey='';avatar.src='portraits/'+(COAT_NAMES[care.coat]?care.coat:'inkpaw')+'.png';return;}
    const key=JSON.stringify([def,care.eye,care.wardrobe,care.collar,care.festival]);
    if(key===previewKey)return;
    if(!previewKey)avatar.src='portraits/'+(def.inkpawPattern==='inkpaw'?'inkpaw':def.marks.calico?'calico':def.marks.tuxedo?'tuxedo':def.marks.points?'siamese':def.marks.stripes?'lihua':'grey')+'.png';
    previewKey=key;clearTimeout(previewTimer);
    const id=++previewID;previewTimer=setTimeout(()=>send({catPreview:id}),150);
  }
  const scale=byId('quick-scale'),through=byId('quick-through');
  scale.oninput=()=>byId('quick-size').value=Math.round(scale.value*100)+'%';
  scale.onchange=()=>applyPrefs({scale:Number(scale.value)});
  through.onchange=()=>applyPrefs({through:through.checked});
  byId('access-link').onclick=()=>{
    showTab('系统');selectSegment(byId('panel-general').closest('[data-section]'),'general');main.scrollTop=0;
  };
  for(const button of document.querySelectorAll('[data-care]')){
    button.onclick=()=>send({careAction:button.dataset.care});
  }
  let petName='';
  window.showPetName=name=>{
    if((name||'')===petName)return;
    petName=name||'';
    window.refreshCareWindow();
  };
  window.refreshCareWindow=()=>{
    document.querySelector('[data-care="lineup"]').hidden=!(care.catCount>1);
    window.inkPreview?.sync(care);
    scale.value=care.scale??1;byId('quick-size').value=Math.round(scale.value*100)+'%';
    through.checked=!!care.through;
    byId('access-state').textContent=care.keyboardAccess===false?'键盘待授权':care.keyboardAccess===true?'键盘已连接':'键盘互动';
    byId('access-link').dataset.status=care.keyboardAccess===false?'waiting':'ok';
    document.documentElement.classList.toggle('is-mac',!!care.isMac);
    byId('active-name').translate=!petName && care.coat!=='custom';
    byId('search-key').textContent=care.isMac?'⌘ F':'Ctrl F';
    const timer=document.querySelector('[data-care="pomodoro"]');
    timer.textContent=care.pomodoro?'结束番茄钟':'开始番茄钟';timer.setAttribute('aria-pressed',!!care.pomodoro);
    const custom=care.coat==='custom',def=custom?model():null;
    updateAvatar(def);byId('active-name').textContent=custom?def.name:petName||COAT_NAMES[care.coat]||'墨爪';studio.hidden=!custom;
    if(custom){
      if(document.activeElement!==byId('cat-name'))byId('cat-name').value=def.name;
      byId('base-coat').value=def.marks.tuxedo?'tuxedo':def.marks.points?'points':def.marks.calico?'calico':def.marks.stripes?'lihua':'plain';
      for(const key of Object.keys(shapeFields)){const field=byId('body-'+key);field.value=def.shape[key];field.nextElementSibling.value=Math.round(+field.value*100)+'%';}
    }
    const list=care.catShelf||[],select=byId('cat-shelf'),prior=select.value;select.replaceChildren();list.forEach((d,i)=>select.add(new Option(d.name,i)));if(prior&&+prior<list.length)select.value=prior;shelf.hidden=!list.length;
    const login=care.login||{};
    // A mixed switch represents a registered login item awaiting OS approval.
    // Clicking it must allow the user to withdraw the pending registration.
    byId('login-switch').checked=!!(login.on || login.approval);
    byId('login-switch').indeterminate=!!login.approval;
    byId('login-switch').disabled=!care.login || !!login.disabled;byId('login-status').textContent=login.status||'';
    byId('login-settings').hidden=!login.approval;
    const obs=care.obs||{};byId('obs-switch').checked=!!obs.url;byId('obs-status').textContent=obs.error|| (obs.url?'已启动 · '+Math.round(360*care.scale)+' × '+Math.round(368*care.scale):'已关闭');
    byId('obs-url').value=obs.url||'';byId('obs-url').hidden=byId('copy-obs').hidden=!obs.url;
    const paused=care.inputMode==='paused', restart=care.isMac && care.keyboardNeedsRestart && care.keyboardAccess===false;
    byId('keyboard-permission').textContent=paused?'已暂停':
      restart?/*i18n*/ '键盘互动尚未连接，请重新启动墨爪使更改生效。':
      care.keyboardAccess===false?'等待系统允许键盘互动':care.keyboardAccess===true?'键盘互动已连接':'等待桌宠连接';
    if(restart && !paused)byId('access-state').textContent=/*i18n*/ '需要重新启动';
    byId('access-controls').hidden=!care.isMac || paused;
    byId('keyboard-restart').hidden=!restart || paused;
    if(!recording)byId('shortcut-note').textContent=hotkeyLabel();
  };
  let initial;try{initial=localStorage.getItem('care-tab');}catch{}
  showTab(buttons.some(b=>b.dataset.tab===initial)?initial:'猫咪');
})();
