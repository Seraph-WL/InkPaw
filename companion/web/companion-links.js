'use strict';
// Per-view animation state. A media update contains metadata only. Neither
// musical beats nor assistant gestures enter the physical keyboard pipeline.
K.createCompanionLinks = function({state:S,options,clock,paws,strike,capturing,notify,clear,interrupt,requestFrame,fxSprite}) {
  const {cat,scene,keyboard,cup,V,smooth,clamp}=K;
  const center=V(),contact=V();
  let secure=false, lowerAt=-Infinity, agent='idle', agentStart=0, flashAt=-Infinity;
  const sessions=window.InkToolSessions();
  const shortCue=()=>agent==='waiting' || agent==='done' || agent==='error';
  let playing=false, title='', started=0, musicLean=0, wearAt=0, stopped=-Infinity, nextTap=0, step=0, phones;
  let glasses,flag,sweat,papers,gestureStart,waitingCup;
  const beatSeconds=.6, outroDuration=.28;
  const accents=[1,.65,.84,.43,1,.72,.83,0];
  const frame={cover:0,sway:0,beat:0,focus:0,drop:0,tilt:0,wear:0,roll:0,pitch:0,blink:0,hand:V()};
  const paused=()=>options.inputMode==='paused';
  const blocked=()=>secure || paused();
  const active=()=>!!S.peek || blocked() || frame.cover>0 || playing || clock()-stopped<outroDuration || agent!=='idle' || frame.wear>0;
  const faceBusy=()=>!!S.peek || blocked() || frame.cover>0 || S.hidden || S.asleep || S.lying ||
    S.scene?.floor || cup.carried || S.yawn || frame.yawn || S.act?.kind==='groom';
  const short=value=>{
    const chars=Array.from(typeof value==='string'?value.trim():'');
    return chars.length>36 ? chars.slice(0,35).join('')+'…' : chars.join('');
  };
  function setSecureInput(value) {
    if(secure===!!value)return;
    secure=!!value;
    lowerAt=secure ? Infinity : clock()+.35;
    if(secure){
      hideMusic();
      interrupt();
      notify('secure',2);
    }else clear('secure');
  }
  // This text is deliberately outside the canvas, including during captures.
  const plate=document.getElementById('music-plate'), line=document.getElementById('music-line');
  const prev=document.getElementById('music-prev'), left=V(), right=V();
  plate.addEventListener('transitionend',event=>{
    if(event.target===plate && !plate.classList.contains('visible'))hideMusic();
  });
  let display=options.musicDisplay, track='', lines=[], origin=0, titleUntil=0;
  function hideMusic(){
    plate.hidden=true;
    plate.classList.remove('visible');
    line.textContent=prev.textContent='';
  }
  function resetTrack(){
    track=title='';lines=[];titleUntil=0;
    hideMusic();
  }
  function renderPlate(t){
    if(!frame.ready || S.peek || blocked() || frame.cover || S.hidden || S.asleep || S.lying || options.obsEnabled || capturing() ||
       options.musicEnabled===false || display==='notes') {
      if(!plate.hidden)hideMusic();
      return;
    }
    let text='';
    if(playing && lines.length){
      let lo=0,hi=lines.length;
      while(lo<hi){
        const mid=(lo+hi)>>1;
        if(lines[mid].t<=t-origin)lo=mid+1;else hi=mid;
      }
      if(lo)text=lines[lo-1].text;
    }else if(playing && t<titleUntil)text=title;
    if(!text){
      if(!plate.hidden)plate.classList.remove('visible');
      return;
    }
    const edge=(p,side)=>keyboard.group.localToWorld(p.set(side*keyboard.width/2,0,keyboard.depth/2)).project(K.camera);
    edge(left,-1);edge(right,1);
    const width=Math.min(innerWidth-12,Math.abs(right.x-left.x)*.45*innerWidth);
    plate.style.maxWidth=width+'px';
    plate.style.left=K.clamp((2+left.x+right.x)*.25*innerWidth,width/2+6,innerWidth-width/2-6)+'px';
    plate.style.bottom=Math.max(11,(1+Math.min(left.y,right.y))*.5*innerHeight-2.45*Math.min(16,Math.max(9,innerWidth*.0315)))+'px';
    plate.hidden=false;
    if(line.textContent!==text){
      prev.textContent=plate.classList.contains('visible')?line.textContent:'';
      line.textContent=text;
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
        const timing={duration:220,easing:'ease-out'};
        if(prev.textContent)prev.animate([{opacity:1},{opacity:0,transform:'translateY(-4px)'}],timing);
        line.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1}],timing);
      }
    }
    plate.classList.add('visible');
  }
  function setMusic(value) {
    const wasPlaying=playing;
    playing=!!value?.playing && options.musicEnabled!==false;
    display=options.musicDisplay;
    if(display==='notes' || options.musicEnabled===false || value?.immediate)resetTrack();
    else if(playing){
      title=short(value.title);
      const key=JSON.stringify([value.title,value.artist,value.album]);
      if(track!==key)titleUntil=clock()+2.5;
      track=key;
      lines=display==='lyrics' && Array.isArray(value.lines)?value.lines:[];
      const elapsed=Number.isFinite(value.updatedAt)?Math.max(0,(Date.now()-value.updatedAt)/1000):0;
      origin=clock()-(Number(value.position)||0)-elapsed;
    }
    if(playing && !wasPlaying){
      started=clock();
      stopped=-Infinity;
      notes.reset();
      if(!blocked())interrupt(true);
    }
    if(!playing){
      // Fade the plate with the headphones, including on a low-power frame.
      if(!plate.hidden)plate.classList.remove('visible');
      // Let the existing notes finish their arc without emitting another
      // beat. Privacy changes and explicit preview switches cut it short.
      if(value?.immediate || blocked() || options.musicEnabled===false)stopped=-Infinity;
      else if(wasPlaying && frame.listening)stopped=clock();
      if(stopped===-Infinity)notes.reset();
    }
  }
  function setAgent(value) {
    const kind=value?.state;
    if(kind==='say'){
      const text=short(value.note);
      if(text && !blocked())notify('say',3.6,text);
      return;
    }
    if(!['thinking','working','coding','waiting','done','error','idle'].includes(kind))return;
    if(kind==='idle' && value.immediate){
      frame.drop=frame.tilt=frame.wear=frame.focus=0;
      flashAt=-Infinity;
    }
    showAgent(sessions.update(value,clock()),value.note);
  }
  function showAgent(cue,note) {
    const kind=cue?.state||'idle';
    if(agent===kind){
      if(cue)cue.played=true;
      return;
    }
    interruptTyping();
    agent=kind;
    agentStart=clock();
    const first=cue && !cue.played;
    gestureStart=first?null:-Infinity;
    if(cue)cue.played=true;
    clear('agent');
    // A host update must never dismiss a nap, a wash, or a user gesture.
    requestFrame?.();
    if(first && shortCue() && !faceBusy() && !S.scene && !S.act && !S.petting && !S.nag){
      notify(kind,3.8,short(note));
    }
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
    if(display!==options.musicDisplay){display=options.musicDisplay;resetTrack();}
    if(blocked() || options.obsEnabled)hideMusic();
    if(previousMode!==options.inputMode){
      interrupt();
      if(paused() && secure)notify('secure',2);
    }
  }
  function agentPose(f,t,dt,free){
    const visible=f.ready && !faceBusy();
    const wear=visible && agent!=='idle' && agent!=='done';
    if(wear && !f.wear)flashAt=t;
    f.wear=f.ready?clamp(f.wear+dt*(wear?1/.28:visible?-1/.26:-1/.16),0,1):0;
    const waiting=visible && agent==='waiting',error=visible && agent==='error';
    f.drop=clamp(f.drop+(waiting && f.wear>=1?1:-1)*dt/.29,0,1);
    f.tilt=clamp(f.tilt+(error?1:-1)*dt/.22,0,1);
    const available=visible && free;
    const work=available && (agent==='thinking' || agent==='working' || agent==='coding');
    f.focus=clamp(f.focus+(work?1:-1)*dt/.34,0,1);
    const wave=Math.PI*2*(t-agentStart)/.72;
    const focus=smooth(0,1,f.focus);
    f.beat+=.69*focus*Math.sin(wave-.57);
    // Defer a short gesture until the desk is free. Once a user has
    // taken the hand, never jump back to a half-finished reach or replay a hit.
    const hasCup=!!(cup.group.visible && options.cup && !cup.carried && !S.cupFall && !S.cupBackAt);
    if(shortCue()){
      if(gestureStart===null && available){
        gestureStart=t-dt;
        waitingCup=hasCup;
      }else if(gestureStart!==null && (!available || waiting && waitingCup!==hasCup)){
        gestureStart=-Infinity;
      }
    }
    const age=t-(gestureStart??agentStart);
    const pulse=(a,b,c,d)=>smooth(a,b,age)*(1-smooth(c,d,age));
    f.celebrate=available && agent==='done' && age<2.04;
    f.smile=f.celebrate?pulse(.05,.24,.91,1.36):0;
    f.stretch=f.celebrate?pulse(.10,.55,.72,1.41):0;
    f.lookUp=available && waiting?smooth(0,1,f.drop):0;
    f.error=available && error?pulse(0,.27,3.36,3.98):0;
    f.roll+=.043*focus*Math.sin(.5*wave)+.079*f.lookUp-.18*f.error-.07*f.stretch;
    f.pitch+=focus*(.056+.045*Math.sin(wave))+.078*f.lookUp-.127*f.stretch;
    f.blink=Math.max(f.blink,f.smile);
    // The character's own right wrist is on screen left. Approach from
    // above, so neither tap adds a push, a key event or a care reward.
    f.flag=available && waiting && !hasCup?pulse(.12,.59,3.25,3.77):0;
    f.wave=f.flag?Math.sin(8*age)*f.flag:0;
    f.tap=available && waiting && hasCup?pulse(.15,.62,1.52,1.99):0;
    f.pat=f.error?pulse(.12,.41,.77,1.11):0;
    if(!f.tap && !f.pat)return;
    cat.art.seatedPad('L',f.hand);
    if(f.tap){
      let touch=0;
      for(const impact of [.78,1.23]){
        touch+=pulse(impact-.146,impact,impact+.042,impact+.219);
        if(age>=impact && age-dt<impact){
          touch=1;
          const volume=.34*(options.keyVolume??.35);
          if(options.sound && volume>0 && !capturing())K.sound.keystroke('ceramic',volume);
        }
      }
      const blue=cat.species==='whalegirl',style=cup.model.name;
      const cold=style==='drink-soda' || style==='drink-fizz' || style==='drink-lagoon';
      const flask=style==='drink-rover',classic=style==='drink-classic';
      // Land on the raised lid of the flask and behind the straw or
      // fruit on cold drinks. A paw contacts farther in than the index pad.
      const rim=flask?.085:cup.radius;
      const lip=classic?0:flask?.004:style==='drink-soda'?-.003:.008;
      const dx=cold?.60*rim:.91*rim+(blue?0:.055);
      const dz=cold?(blue?-.82*rim:-rim-.021):flask?.018:.044;
      cup.group.updateWorldMatrix(true,false);
      contact.set(dx,cup.group.userData.top+lip+(blue && !cold?.009:.002),dz);
      cup.group.localToWorld(contact);
      f.hand.lerp(contact,f.tap);
      f.hand.y+=.17*4*f.tap*(1-f.tap)+.123*f.tap*(1-touch);
    }else{
      f.hand.lerp(contact.set(-.596,keyboard.group.position.y+.008,-.198),f.pat);
      f.hand.y+=.155*4*f.pat*(1-f.pat)+.20*f.pat*(1-pulse(.39,.57,.61,.80));
      f.pitch+=.10*pulse(.42,.62,.66,.96);
    }
  }
  function advance(t,dt,busy,yawn=0) {
    if(t>=sessions.next)showAgent(sessions.choose(t));
    const f=frame;
    f.yawn=yawn>.01;
    f.cover=K.clamp(f.cover+(t<lowerAt?1:-1)*dt/.32,0,1);
    const free=!S.peek && !blocked() && !f.cover && !busy;
    // The host can report an ongoing track before the first model arrives.
    // Keep the playback clock running, but never dress the empty pose rig.
    f.ready=cat.body.visible && cat.art.mesh?.parent===cat.body && cat.art.mesh.visible;
    const listening=f.ready && playing && !blocked() && !f.cover;
    // The OS supplies playback state, not audio. Count beats locally and
    // leave a pad planted for part of each bar, with one rest every two bars.
    const count=Math.max(0,t-started)/beatSeconds, phase=count*2*Math.PI;
    const beat=Math.floor(count), u=count-beat, bar=beat%8;
    f.count=count;
    const idle=t-Math.max(S.lastInput,S.lastKeyUp);
    f.sway=free && listening && agent==='idle'?smooth(1.35,2.45,idle)*smooth(.24,1.03,t-started):0;
    const accent=accents[bar];
    // Input gets the paw immediately. The neck and tail can take a fraction
    // longer to settle when the track ends or a real stroke takes over.
    musicLean+=K.clamp(f.sway-musicLean,-dt*4.8,dt*3.8);
    f.lift=f.sway*accent*smooth(.14,.68,u)*(1-smooth(.68,1,u));
    f.beat=musicLean*Math.sin(phase-.55);
    f.lean=musicLean*(.52+.48*Math.sin(phase*.25-.8));
    const settle=musicLean*Math.cos(phase-.37);
    const lift=smooth(0,1,f.cover);
    f.roll=musicLean*(.163*Math.sin(phase*.25-.28)+.046*Math.sin(phase*.125));
    f.pitch=musicLean*.047+settle*(.05+.013*Math.cos(phase*.5))+.23*lift;
    const phrase=count%8;
    const close=smooth(2.4,3.58,phrase)*(1-smooth(4.92,6.22,phrase));
    // Leave the lids to the music from the lead-in to the relaxed
    // reopening. A normal blink still fits between listening phrases.
    if(musicLean>0 && phrase>1.58 && phrase<6.22 && S.nextBlink>t){
      S.nextBlink=Math.max(S.nextBlink,t+.56);
    }
    f.blink=Math.max(lift,(.15+.84*close)*musicLean,paused()?.88:0);
    if(!f.ready || blocked() || f.cover || S.lying || S.hidden || agent!=='idle')stopped=-Infinity;
    f.outro=1-smooth(0,outroDuration,t-stopped);
    const wear=(listening || f.outro>0 && f.phones) && options.musicPhones!==false && !S.lying;
    // Give an occupied crown time to clear before lowering the band.
    if(wear && !f.phones)wearAt=t+(cat.hatVisible?.174:0);
    f.phones=wear;
    const style=f.phones?K.life.resolveHeadphones(options.musicHeadphones,options.wardrobeOwned):null;
    agentPose(f,t,dt,free);
    cat.setAccessories(style,f.wear,dt);
    f.listening=listening;
    if(free && f.ready && !faceBusy() && (agent==='coding'||agent==='working') && t>=nextTap && keyboard.group.visible){
      const side=step%2?'R':'L';
      const key=keyboard.rhythmKey(side,Math.floor(step/2));
      if(!paws[side].stroke)strike(key,side,t,{held:false,label:null,assistant:true});
      step=(step+1)%4;
      nextTap=t+.135;
    }
    if(listening)keyboard.spinVinyl(dt);
    if(listening || f.wear || f.celebrate || f.cover>0 && f.cover<1)S.busyUntil=Math.max(S.busyUntil,t+.4);
    if(!cat.art.fullFigure){
      const cover=smooth(0,1,f.cover);
      if(cover){
        if(!cat.art.eyeCenter(center))cat.head.getWorldPosition(center);
        for(const p of [paws.L,paws.R]){
          const target=center.clone();
          target.x+=p.side*.19;
          target.y+=.06;target.z+=.21;
          p.pos.lerp(target,cover);
        }
      }
      if(f.lift)paws.R.pos.y+=.11*f.lift;
      for(const eye of cat.eyes)eye.group.scale.y*=1-.96*f.blink;
    }
    return f;
  }
  function render(t) {
    renderPlate(t);
    const f=frame;
    if(phones && !f.phones){
      phones.visible=false;
      // A nap can briefly hide an active pair. Keep its fit through the
      // song, and empty the display mount only after the outro finishes.
      if((!playing || options.musicPhones===false) && phones.children.length){
        DeskConcepts.release(phones);phones.clear();phones.userData={};
      }
    }
    if(f.phones){
      const style=cat.outfit.slots.headphones;
      if(phones?.userData.style!==style){
        DeskConcepts.dispose(phones);
        phones=DeskObjects.headphones(style);
        scene.add(phones);
      }
      phones.userData.beat?.(f.count);
      cat.art.fitPhones(phones);
      const age=t-wearAt;
      phones.visible=!cat.hatVisible && age>=0;
      const alpha=smooth(0,.13,age)*(f.listening?1:f.outro);
      if(phones.userData.alpha!==alpha){
        phones.userData.alpha=alpha;
        phones.traverse(part=>{
          if(!part.isMesh)return;
          part.material.opacity=alpha;
          part.material.transparent=alpha<1;
        });
      }
      if(f.outro){
        phones.translateY(.17*(1-f.outro));
        phones.scale.x*=1+.064*(1-f.outro);
      }else if(age<.37){
        const slide=1-smooth(0,.21,age);
        phones.translateY(.128*slide-.017*Math.sin(Math.PI*smooth(.18,.37,age)));
        phones.scale.x*=1+.055*slide;
      }
    }
    renderAgent(f,t);
    notes.render(f,t);
  }
  function removeGlasses(event){
    event.target.removeEventListener('removed',removeGlasses);
    DeskConcepts.dispose(glasses);glasses=null;
  }
  function renderAgent(f,t){
    const mount=cat.art.eyewearMount,age=t-(gestureStart??agentStart);
    const worn=!!(f.wear && mount && cat.outfit.slots.eyewear==='readingGlasses');
    if(glasses)glasses.visible=worn;
    if(worn){
      if(!glasses){
        glasses=DeskObjects.readingGlasses(cat.art.id);
        mount.add(glasses);
        // A replaced figure can retire without another animation tick.
        cat.art.mesh.addEventListener('removed',removeGlasses);
      }
      glasses.userData.pose(f.wear,smooth(0,1,f.drop),smooth(0,1,f.tilt),(t-flashAt-.16)/.33,phones?.visible?phones:null);
    }
    if(flag)flag.visible=f.flag>.46;
    if(f.flag>.46){
      if(!flag){flag=K.agentFlag=DeskObjects.questionFlag();scene.add(flag);}
      flag.userData.handle.visible=cat.species==='whalegirl';
      cat.art.fitFlag(flag,f.wave);
      flag.scale.setScalar(smooth(.46,.81,f.flag));
    }
    if(sweat)sweat.visible=false;
    if(f.error){
      if(!sweat){sweat=fxSprite('sweat',44);sweat.name='agentSweat';scene.add(sweat);}
      const u=(age%1.43)/1.43;
      sweat.visible=true;
      cat.art.eyeCenter(sweat.position);
      sweat.position.x+=.61+.084*u;
      sweat.position.y+=.34-.32*u*u;
      sweat.scale.setScalar(.24*smooth(0,.19,u));
      sweat.material.opacity=f.error*(1-smooth(.68,.98,u));
    }
    if(f.celebrate && age>.1){
      if(!papers){
        papers=new THREE.Group();
        papers.name='agentConfetti';
        papers.visible=false;
        const cuts=['#f4bc3d','#e65036','#243957'].map(color=>new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
        const strip=new THREE.PlaneGeometry(.048,.096);
        for(let i=0;i<10;i++)papers.add(new THREE.Mesh(strip,cuts[i%3]));
        scene.add(papers);
      }
      if(!papers.visible)cat.art.eyeCenter(papers.position);
      papers.visible=true;
      const u=(age-.10)/1.94;
      const size=smooth(0,.085,u)*(1-smooth(.72,1,u));
      for(const [i,piece] of papers.children.entries()){
        // Two handfuls, each with five different launch speeds and spins.
        const s=i%2?1:-1,j=Math.floor(i/2),a=i*2.43;
        const x=.476+(.18+.174*j)*(1-Math.exp(-5*u))+.049*Math.sin(9*u+a);
        const y=.085+.105*Math.sin(a)+(2.21-.15*j)*u-3.81*u*u;
        piece.position.set(s*x,y,.09+.076*Math.cos(a+11*u));
        piece.rotation.set(.94*Math.sin(a+13*u),.69*Math.sin(a+7*u),a+s*(7+j)*u);
        piece.scale.setScalar(size);
      }
    }else if(papers)papers.visible=false;
  }

  // Each voice is a pooled billboard. Its origin follows the head while its
  // arc stays in the camera plane, even when the preview turns to profile.
  const notes=(()=>{
    // A full four-colour phrase takes 2.4s. Keep each arc alive for just
    // under that time so a sprite finishes fading before its next beat.
    const kinds=['quaver','note','semiquaver','crotchet'],widths=[.26,.282,.257,.236];
    const life=kinds.length*beatSeconds-.08;
    const voices=[], origin=V();
    let last=-1;
    function reset(){
      last=-1;
      for(const voice of voices)if(voice)voice.visible=false;
    }
    function render(f,t){
      if(!f.listening && !f.outro || agent!=='idle' || S.lying || S.hidden){reset();return;}
      const beat=Math.floor(f.count);
      if(f.listening && beat!==last){
        // Start with a pick-up on the other ear. Reconstruct any live
        // notes missed during a slow frame, independently of key events.
        const first=Math.max(last<0?-1:last+1,beat-kinds.length+1);
        last=beat;
        for(let k=first;k<=beat;k++){
          const i=(k+kinds.length)%kinds.length;
          if(!voices[i]){
            const note=fxSprite(kinds[i],39);
            note.name='musicNote.'+kinds[i];
            voices[i]=note;
            scene.add(note);
          }
          const note=voices[i];
          note.visible=true;
          note.userData.born=started+k*beatSeconds;
          note.userData.side=k%2?1:-1;
          note.userData.width=widths[i];
        }
      }
      if(phones?.visible)phones.getWorldPosition(origin);
      else if(!cat.art.eyeCenter(origin))cat.head.getWorldPosition(origin);
      // Leave room for wider headphones on the first part of the arc.
      // The glyphs rejoin the same path as they rise above the cups.
      const extra=phones?.visible?Math.max(0,phones.scale.x*phones.userData.outerEdge-.78):0;
      for(const note of voices){
        if(!note?.visible)continue;
        const {born,side,width}=note.userData;
        const u=(t-born)/life;
        if(u>=1){note.visible=false;continue;}
        const size=width*(.73+.27*smooth(0,.17,u)), a=side*(.32*Math.sin(6*u)-.09);
        const offset=extra*1.35*(1-smooth(.17,.56,u));
        const dx=side*(.784+.234*u+.083*Math.sin(5.6*u)+offset),dy=.006+.714*u;
        // Compensate rotation about the sprite pivot so the glyph can tilt
        // without swinging its centre into the face.
        const c=Math.cos(a),s=Math.sin(a);
        note.center.set(.5-(c*dx+s*dy)/size,.5-(c*dy-s*dx)/size);
        note.material.rotation=a;
        note.material.opacity=smooth(0,.18,t-started)*smooth(0,.09,u)*(1-smooth(.78,1,u))*(f.listening?1:f.outro);
        note.position.copy(origin);note.scale.set(size,size,1);
      }
    }
    return {render,reset,dispose(){
      for(const sprite of [...voices,sweat])if(sprite){
        // The sticker atlas belongs to the view's effects cache.
        scene.remove(sprite);sprite.material.dispose();
      }
    }};
  })();
  cat.art.onDispose(()=>{
    notes.dispose();
    for(const prop of [phones,flag,papers])DeskConcepts.dispose(prop);
    phones=flag=papers=sweat=K.agentFlag=null;
  });
  return {hideMusic,setSecureInput,setMusic,setAgent,preferences,advance,render,active,blocked,paused,interruptTyping,
    get status(){return {secure,paused:paused(),agent,agentSource:sessions.source,agentSessions:sessions.size,playing,cover:frame.cover,sway:frame.sway,phones:frame.phones};}};
};
