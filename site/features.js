'use strict';
// The press uses the desktop model and its release curve without starting a
// pet, input listener, native bridge or second copy of the desktop runtime.
const K={smooth:(a,b,v)=>THREE.MathUtils.smoothstep(v,a,b)};
const featureBook=(()=>{
  const get=id=>document.getElementById(id);
  const names='墨爪 黑猫 白猫 橘猫 奶牛猫 蓝灰猫 三花猫 金渐层 银渐层 美短银虎斑 狸花猫 狸奴 金狸奴 布偶猫 缅因猫 暹罗猫 德文卷毛猫 英国可卡犬 蓝色大肥鱼'.split(' ');
  const words=new Map(InkPawCatalog.trim().split('\n').map(row=>{const s=row.split('|');return [s[0],s];}));
  const languages=['zh-CN','en','ja','zh-TW','ko'];
  let lang='zh-CN',t=DICT[lang],actor=0,angle='front',tab='today';
  const translate=value=>words.get(value)?.[languages.indexOf(lang)]||value;
  const ids=['phonesRetro','phonesMint','phonesBloom','phonesVinyl',...Editions.ids];
  const phoneNames=['焦糖复古耳机','薄荷星翼耳机','樱花耳机','黑胶唱片耳机',...Editions.ids.map(id=>Editions.designs[id].phones)];
  ids.forEach(id=>get('phone-pick').add(new Option('',id)));
  get('phone-pick').value='phonesMint';
  function mark(btn,selected){
    btn.classList.toggle('on',selected);
    btn.setAttribute('aria-pressed',String(selected));
  }
  const portrait=get('portrait');
  function src(i,view){return 'assets/cast/'+String(i+1).padStart(2,'0')+'-'+view+'.webp';}
  function show(){
    const title=translate(names[actor]);
    get('portrait-title').textContent=title;
    get('portrait-img').src=src(actor,angle);
    get('portrait-img').alt=title+' · '+document.querySelector('[data-view="'+angle+'"]').textContent;
    get('pet-caption').textContent=actor===18?t.whaleNote:actor===17?t.dogNote:t.catNote;
    for(const button of portrait.querySelectorAll('[data-view]'))mark(button,button.dataset.view===angle);
  }
  const cards=names.map((name,i)=>{
    const button=document.createElement('button'),photo=document.createElement('img'),label=document.createElement('span');
    photo.src=src(i,'front');photo.loading='lazy';photo.decoding='sync';photo.alt='';
    photo.width=260;photo.height=266;
    button.append(photo,label);button.setAttribute('aria-haspopup','dialog');
    button.onclick=()=>{actor=i;angle='front';show();portrait.showModal();};
    get('cast-board').append(button);
    return label;
  });
  function move(step){actor=(actor+step+names.length)%names.length;show();}
  get('portrait-close').onclick=()=>portrait.close();
  get('pet-next').onclick=()=>move(1);
  get('pet-prev').onclick=()=>move(-1);
  portrait.onkeydown=e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();move(e.key==='ArrowRight'?1:-1);}
  };
  for(const btn of portrait.querySelectorAll('[data-view]')){
    btn.onclick=()=>{angle=btn.dataset.view;show();};
  }

  const pick=['清','欢','福'],letters=PetRewards.glyphs;
  const glyphBtns=letters.map((g,i)=>{
    const b=document.createElement('button');
    b.type='button';b.className=g.rare?'rare':'';
    b.onclick=()=>{
      const at=pick.indexOf(g.ch);
      if(at>=0)pick.splice(at,1);
      else{if(pick.length===3)pick.shift();pick.push(g.ch);}
      stamp(true);
    };
    b.onkeydown=e=>{
      const arrows=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
      if(!arrows.includes(e.key)&&!['Home','End'].includes(e.key))return;
      e.preventDefault();
      const cols=getComputedStyle(get('type-list')).gridTemplateColumns.split(' ').length;
      const next=i+([-1,1,-cols,cols][arrows.indexOf(e.key)]||0);
      focusLetter(e.key==='Home'?0:e.key==='End'?letters.length-1:Math.max(0,Math.min(letters.length-1,next)),true);
    };
    b.onfocus=()=>focusLetter(i,false);
    get('type-list').append(b);return b;
  });
  function focusLetter(i,navigate){
    glyphBtns.forEach((b,j)=>b.tabIndex=j===i?0:-1);
    if(navigate)glyphBtns[i].focus();
  }
  focusLetter(0,false);
  let renderer,scene,camera,model,raf=0,prev=0,lost=false,printed='';
  const press=get('press'),canvas=press.querySelector('canvas'),fallback=get('press-fallback');
  const face=g=>lang==='zh-TW'?g.tw:g.ch;
  function render(){
    renderer.render(scene,camera);
  }
  function drop(){
    cancelAnimationFrame(raf);
    if(!model)return;
    DeskConcepts.dispose(model);
    renderer?.renderLists?.dispose();
    model=null;
    printed='';
  }
  function depress(){
    if(!model||document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    model.userData.press();
    cancelAnimationFrame(raf);
    let elapsed=0;prev=performance.now();
    function animate(now){
      const dt=Math.min(.08,Math.max(0,now-prev)/1000);prev=now;elapsed+=dt;
      model.userData.advance(dt);render();
      if(elapsed<.6)raf=requestAnimationFrame(animate);
    }
    raf=requestAnimationFrame(animate);
  }
  function stamp(animate=false){
    letters.forEach((g,i)=>mark(glyphBtns[i],pick.includes(g.ch)));
    const line=pick.map(ch=>face(letters.find(g=>g.ch===ch))).join(' ');
    get('type-count').textContent=pick.length+'/3';
    get('type-clear').disabled=!pick.length;
    press.setAttribute('aria-label',line?line+' · '+t.pressHint:t.emptyPress);
    fallback.textContent=line||t.emptyPress;
    // The first still is a render from this same camera, including the
    // traditional glyph variant. Custom selections always keep their own text.
    if (!renderer && pick.join('')==='清欢福') {
      const still=document.createElement('img');
      still.src=lang==='zh-TW'?'assets/press-zh-TW.webp':'assets/press-zh-CN.webp';
      still.alt=line;
      still.loading='lazy';
      fallback.replaceChildren(still);
    }
    // Translation alone doesn't change the type blocks unless the
    // glyphs change (for instance, traditional Chinese).
    if(model && printed===line)return;
    drop();
    if(renderer && !lost && pick.length){
      printed=line;
      model=DeskObjects.typeCase(pick,lang);scene.add(model);
      const center=new THREE.Vector3(0,.153,0);
      camera.position.set(.8,1.66,3.4).add(center);
      camera.lookAt(center);
      render();if(animate)depress();
    }
    canvas.hidden=!model;
    fallback.hidden=!!model;
    press.disabled=!model;
  }
  press.onclick=depress;
  get('type-clear').onclick=()=>{pick.length=0;stamp();};
  function loadPress(){
    const script=document.createElement('script');
    script.src='companion/web/three.min.js';
    script.onload=()=>{
      const gl=canvas.getContext('webgl2',{alpha:true,antialias:true})||canvas.getContext('webgl',{alpha:true,antialias:true});
      if(!gl)return;
      renderer=new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
      renderer.setSize(1100,502,false);renderer.setClearAlpha(0);
      scene=new THREE.Scene();camera=new THREE.OrthographicCamera(-.655,.655,.299,-.299,.01,18);
      // Three restores its own context. Reusing the renderer avoids stacking
      // listeners on the same canvas and handles a second loss as well.
      canvas.addEventListener('webglcontextlost',event=>{
        event.preventDefault();
        lost=true;
        drop();stamp();
      });
      canvas.addEventListener('webglcontextrestored',()=>{lost=false;stamp();});
      window.addEventListener('pagehide',event=>{
        if(event.persisted)return;
        drop();
        renderer.dispose();
        renderer=null;
      });
      stamp();
    };
    document.head.append(script);
  }

  function mail(){
    const path='assets/post/'+lang+'-'+tab+'.webp',pic=get('post-image');
    pic.src=path;pic.parentElement.href=path;
    pic.alt=(tab==='today'?t.postToday:t.postWeek)+' · '+t.postExample;
    document.querySelector('.post-info').textContent=tab==='today'?t.postSeal:t.postMail;
    document.querySelectorAll('[data-post]').forEach(b=>mark(b,b.dataset.post===tab));
  }
  document.querySelectorAll('[data-post]').forEach(b=>b.onclick=()=>{tab=b.dataset.post;mail();});
  function localize(locale){
    lang=locale;t=DICT[lang];
    get('cast-board').setAttribute('aria-label',t.castTitle);
    cards.forEach((label,i)=>label.textContent=translate(names[i]));
    phoneNames.forEach((name,i)=>get('phone-pick').options[i].textContent=translate(name));
    glyphBtns.forEach((b,i)=>{
      const g=letters[i];b.textContent=face(g);
      b.title=lang==='en'?g.en:translate(g.category);
      b.setAttribute('aria-label',face(g)+' · '+b.title+(g.rare?' · '+t.rareInk:''));
    });
    if(portrait.open)show();
    mail();stamp();
  }
  return {mark,localize,translate,ids,loadPress};
})();
