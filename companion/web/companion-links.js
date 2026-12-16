'use strict';
// Per-view animation state. A media update contains metadata only. Neither
// musical beats nor assistant gestures enter the physical keyboard pipeline.
K.createCompanionLinks = function({state:S,options,clock,paws,strike,notify,clear,interrupt,effect,fxSprite}) {
  const {cat,scene,keyboard,V,smooth,approach}=K;
  const center=V();
  let secure=false, lowerAt=-Infinity, agent='idle', agentUntil=0;
  let playing=false, title='', nextNote=0, nextTap=0, step=0, phones, bell;
  const frame={cover:0,sway:0,beat:0,think:0,ring:0,error:0,roll:0,pitch:0,blink:0};
  const paused=()=>options.inputMode==='paused';
  const blocked=()=>secure || paused();
  const active=()=>blocked() || frame.cover>0 || playing || agent!=='idle';
  const short=value=>{
    const chars=Array.from(typeof value==='string'?value.trim():'');
    return chars.length>36 ? chars.slice(0,35).join('')+'…' : chars.join('');
  };
  function setSecureInput(value) {
    if(secure===!!value)return;
    secure=!!value;
    lowerAt=secure ? Infinity : clock()+.35;
    if(secure){
      interrupt();
      notify('secure',2);
    }else clear('secure');
  }
  function setMusic(value) {
    const wasPlaying=playing;
    playing=!!value?.playing && options.musicEnabled!==false;
    const song=playing && options.musicTitles!==false ? short(value.title) : '';
    if(!playing || !song)clear('music');
    if(playing && !wasPlaying && !blocked()){nextNote=0;interrupt(true);}
    if(song && song!==title && !blocked() && agent==='idle')notify('music',2.5,song);
    title=song;
  }
  function setAgent(value) {
    const kind=value?.state;
    if(kind==='say'){
      const text=short(value.note);
      if(text && !blocked())notify('say',3.6,text);
      return;
    }
    if(!['thinking','coding','waiting','done','error','idle'].includes(kind))return;
    interruptTyping();
    if(kind==='error')nextNote=0;
    agent=kind;
    agentUntil=['waiting','done','error'].includes(kind)?clock()+4:Infinity;
    clear('agent');
    if(kind==='idle'||blocked())return;
    interrupt(true);
    if(['waiting','done','error'].includes(kind))notify(kind,3.8,short(value.note));
  }
  function interruptTyping() {
    for(const p of [paws.L,paws.R]){
      if(!p.stroke?.assistant)continue;
      p.key.down=false;
      p.key=p.stroke=null;p.down=false;p.releasedAt=clock();
    }
  }
  function preferences(previousMode) {
    if(options.musicEnabled===false)setMusic(null);
    if(options.musicTitles===false){title='';clear('music');}
    if(previousMode!==options.inputMode){
      interrupt();
      if(paused() && secure)notify('secure',2);
    }
  }
  function advance(t,dt,busy) {
    if(t>=agentUntil)agent='idle';
    const f=frame;
    f.cover=K.clamp(f.cover+(t<lowerAt?1:-1)*dt/.32,0,1);
    const free=!blocked() && !f.cover && !busy;
    const listening=playing && !blocked() && !f.cover;
    const phase=t*10.5;
    const idle=t-Math.max(S.lastInput,S.lastKeyUp);
    f.sway=free && listening && agent==='idle'?smooth(3,3.65,idle):0;
    f.beat=listening?Math.sin(phase):0;
    for(const [pose,target] of [['think',agent==='thinking'],['ring',agent==='waiting'||agent==='done'],['error',agent==='error']]){
      f[pose]=free?K.mix(f[pose],+target,approach(9,dt)):0;
    }
    const lift=smooth(0,1,f.cover);
    f.roll=f.sway*.17*Math.sin(phase*.25)+.27*f.think-.32*f.error;
    f.pitch=f.sway*(.055+.052*Math.sin(phase))+.23*lift-.09*f.think;
    f.blink=Math.max(lift,.52*f.sway,paused()?.88:0);
    f.phones=listening && options.musicPhones!==false && !cat.hatVisible && !S.lying;
    f.listening=listening;
    if(free && agent==='coding' && t>=nextTap && keyboard.group.visible){
      const key=keyboard.resolve(['KeyJ','KeyF','KeyK','KeyD'][step++%4]);
      if(key){
        const side=keyboard.keyTop(key,center).x<keyboard.group.position.x?'L':'R';
        if(!paws[side].stroke)strike(key,side,t,{held:false,label:null,assistant:true});
      }
      nextTap=t+.135;
    }
    if(listening)keyboard.spinVinyl(dt);
    if(listening || agent!=='idle' && !blocked() || f.cover>0 && f.cover<1)S.busyUntil=Math.max(S.busyUntil,t+.4);
    if(cat.art.id!=='inkpaw'){
      const cover=smooth(0,1,f.cover);
      if(cover || f.think || f.ring){
        if(!cat.art.eyeCenter(center))cat.head.getWorldPosition(center);
        for(const p of [paws.L,paws.R]){
          const amount=cover || (p.side>0?Math.max(f.think,f.ring):0);
          if(!amount)continue;
          const target=center.clone();
          target.x+=p.side*(.19+f.ring*(.35+.07*Math.sin(t*17)));
          target.y+=.06-.22*(f.think+f.ring);target.z+=.21;
          p.pos.lerp(target,amount);
        }
      }
      if(f.sway)paws.R.pos.y+=.11*f.sway*(.5+.5*f.beat);
      for(const eye of cat.eyes)eye.group.scale.y*=1-.96*f.blink;
    }
    return f;
  }
  function render(t) {
    const f=frame;
    if(phones)phones.visible=f.phones;
    if(f.phones){
      if(!phones){phones=headphones();scene.add(phones);}
      if(cat.art.id==='inkpaw' && cat.art.mesh)cat.art.fitPhones(phones);
      else{
        if(!cat.art.eyeCenter(phones.position))cat.head.getWorldPosition(phones.position);
        phones.position.z+=.08;phones.rotation.set(0,0,cat.head.rotation.z);
        phones.scale.setScalar(1);
      }
    }
    if(bell)bell.visible=f.ring>.2;
    if(f.ring>.2){
      if(!bell){bell=fxSprite('bell',45);bell.name='agentBell';scene.add(bell);}
      if(!cat.art.playPad('R',bell.position))bell.position.copy(paws.R.pos);
      bell.position.y+=.12;bell.scale.setScalar(.35*f.ring);bell.material.rotation=.37*Math.sin(17*t);
    }
    if((f.listening || f.error>.1) && t>=nextNote){
      if(!cat.art.eyeCenter(center))cat.head.getWorldPosition(center);
      center.x+=f.error>.1?.51:-.68;center.y+=.24;
      if(f.error>.1)effect('sweat',center,1.15,.24,V(.03,-.22,0),44);
      else effect('note',center,1.75,.26,V(-.085,.33,0),44);
      nextNote=t+(f.error>.1?1.4:2.9);
    }
  }
  function headphones(){
    const group=new THREE.Group();
    group.name='musicHeadphones';
    const arc=new THREE.CatmullRomCurve3([V(-.49,0,0),V(-.42,.31,0),V(0,.48,0),V(.42,.31,0),V(.49,0,0)]);
    const leather=K.flat('#52342a'),brass=K.flat('#d89d59'),shell=K.flat('#ad5142');
    group.add(new THREE.Mesh(new THREE.TubeGeometry(arc,32,.039,7,false),leather));
    const oval=new THREE.SphereGeometry(1,20,12);
    for(const s of [-1,1]){
      for(const [mat,x,w,h,z] of [[leather,.47,.115,.184,0],[brass,.50,.101,.16,.048],[shell,.52,.088,.143,.07],[brass,.54,.044,.067,.155]]){
        const pad=new THREE.Mesh(oval,mat);
        pad.position.set(s*x,.01,z);pad.scale.set(w,h,h*.91);group.add(pad);
      }
    }
    return group;
  }
  return {setSecureInput,setMusic,setAgent,preferences,advance,render,active,blocked,paused,interruptTyping,
    get status(){return {secure,paused:paused(),agent,playing,cover:frame.cover,sway:frame.sway,phones:frame.phones};}};
};
