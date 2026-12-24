// First run is opt-in from the main native panel. The guide only sees
// anonymous down edges and a deliberate name submitted in its own field.
'use strict';
K.createWelcome=function({state,options,post,clock,language,echo,heart,enter}){
  const {cat,life,scene,smooth}=K;
  const get=id=>document.getElementById('welcome-'+id);
  const panel=document.getElementById('welcome'),hint=get('hint'),count=get('count');
  const permission=get('permission'),form=get('form'),field=get('name'),skip=get('skip');
  let started=false,remaining=30,stage='',age=0,n=0,allowed=true,gift=null,ready=false,asked=false;
  const tr=s=>CatProfiles.translatedLabel(s,language());
  const mac=/Mac/.test(navigator.platform);
  let displayedLanguage;
  function keyPrompt(){
    displayedLanguage=language();
    const needsAccess=mac && !allowed;
    permission.hidden=!needsAccess;
    count.hidden=needsAccess;
    permission.textContent=tr(/*i18n*/ '打开输入监控设置')+' ↗';
    hint.textContent=tr(needsAccess ? /*i18n*/ '先开启输入监控，再敲 3 下' : /*i18n*/ '随便敲 3 下键盘');
    skip.title=skip.textContent=tr(/*i18n*/ '跳过');
  }
  function change(next){
    stage=panel.dataset.stage=next;
    age=0;
    const naming=stage==='name',asking=stage==='keys';
    get('paper').hidden=false;
    count.hidden=!asking;
    form.hidden=!naming;
    hint.hidden=naming;
    permission.hidden=true;
    if(asking)keyPrompt();
    else{
      skip.title=skip.textContent=tr(/*i18n*/ '跳过');
      hint.textContent=tr(next==='gift'?/*i18n*/ '送你一枚「初」':/*i18n*/ '点一下，摸摸我的头');
    }
    if(naming){
      field.value=life.mem.petName||cat.displayName(language());
      field.setAttribute('aria-label',tr(/*i18n*/ '伙伴名字'));
      get('save').textContent=tr(/*i18n*/ '叫这个');
      post({onboardingName:true});
    }
  }
  function discard(){
    if(gift)DeskConcepts.dispose(gift);
    gift=null;
  }
  function finish(save){
    if(!stage)return;
    const naming=stage==='name';
    if(save && naming && field.value.trim()!==cat.displayName(language())){
      if(life.setPetName(field.value))life.onShopChange?.();
    }
    stage='';
    discard();
    panel.hidden=true;
    field.blur();
    field.value='';
    if(naming)post({onboardingName:false});
    state.nextChatter=Math.max(state.nextChatter,clock()+7);
    state.lastInput=clock();
    post({onboarded:true});
  }
  skip.onclick=()=>finish(false);
  form.onsubmit=e=>{e.preventDefault();finish(true);};
  // A pointer press can collapse the focus selection on mouse-up in
  // WKWebView. Select the proposed name after the first click only.
  field.onfocus=()=>field.select();
  field.addEventListener('click',()=>{
    // Native text services can restore the caret at the end of the click.
    requestAnimationFrame(()=>{
      if(field===document.activeElement && field.value===(life.mem.petName||cat.displayName(language())))field.select();
    });
  },{once:true});
  field.onkeydown=e=>{
    e.stopPropagation();
    if(e.isComposing || e.keyCode===229)return;
    if(e.key==='Enter' || e.key==='Escape'){
      e.preventDefault();
      finish(e.key==='Enter');
    }
  };
  permission.onclick=()=>{
    if(!allowed && stage==='keys'){
      asked=true;
      post({onboardingPermission:true});
    }
  };
  function start(value){
    if(started || !options.persist || K.deskPreview)return;
    started=true;
    allowed=value?.keyboardAllowed!==false;
    change('keys');
    count.textContent='0/3';
    panel.hidden=false;
  }
  function inputPermission(value,guideOpen){
    if(value && !allowed && stage==='keys')remaining=30;
    allowed=!!value;
    if(allowed || guideOpen===false)asked=false;
    if(stage==='keys')keyPrompt();
  }
  function key(){
    if(stage!=='keys' || !allowed)return;
    count.textContent=(++n)+'/3';
    if(n!==3)return;
    life.firstGlyph();
    change('gift');
    gift=DeskObjects.typeBlock('初',language());
    gift.name='First type';gift.visible=false;scene.add(gift);
  }
  function pet(){
    if(stage!=='pet')return;
    state.welcomePurr=clock()+1.18;
    state.nextHeart=clock()+1.3;
    heart(clock(),.24);
    change('heart');
    hint.textContent=tr(/*i18n*/ '以后就一起啦');
  }
  function step(dt,blocked){
    if(!stage)return;
    if(!ready && cat.art.mesh){
      ready=true;
      if(stage==='keys' && !matchMedia('(prefers-reduced-motion: reduce)').matches)enter();
    }
    panel.hidden=blocked || !ready;
    if(!ready || blocked){
      if(gift)gift.visible=false;
      return;
    }
    // No countdown, nag, or focus grab. Allow time for System Settings
    // and for a name being composed using the user's input method.
    if((allowed || !asked) && document.activeElement!==field)remaining-=dt;
    if(remaining<=0){finish(false);return;}
    const prior=age;
    age+=dt;
    if(stage==='keys'){
      if(displayedLanguage!==language())keyPrompt();
      get('paper').hidden=age<1.12 && !n && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    if(stage==='gift'){
      if(prior<.23 && age>=.23)echo();
      if(prior<.38 && age>=.38)K.sound.keystroke('musicbox',.22);
      const u=smooth(.27,.75,age),fade=1-smooth(1.47,1.82,age);
      gift.visible=u>0;
      gift.position.set(.14+.14*(1-u),.246+.785*u+.182*Math.sin(Math.PI*u),1.21);
      gift.scale.setScalar(Math.max(.002,(2.09*u+.25*Math.sin(Math.PI*u))*fade));
      gift.rotation.set(-.39+.65*(1-u),-.14+.75*(1-u),-.1+.47*(1-u));
      if(age>=1.82){discard();change('pet');}
    }else if(stage==='heart' && age>.97)change('name');
  }
  return {start,inputPermission,key,pet,step,get active(){return !!stage;},get naming(){return stage==='name';},
    hit(x,y){
      if(!stage || panel.hidden)return false;
      const el=document.elementFromPoint(x,y);
      return !!el && panel.contains(el) && !!el.closest('button,input');
    }};
};
