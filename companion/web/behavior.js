'use strict';
(() => {
  const {V,mix,clamp,approach,smooth,camera,scene,renderer,keyboard,mouseProp,cat,cup,life,sound} = K;
  let frozen = null;
  const now = () => frozen ?? performance.now() * .001;
  const {state:S,settings:opts,springs:P,paws} = K.createPerformer(now());
  const edge=K.createDeskPeek(S);
  const voice=CompanionVoice.create();
  let previousLook;
  const lick = t => 0.5 - 0.5 * Math.cos(t * 11);
  const tailRest = {key:null,reach:0,hover:.12,down:false,t0:-100,landAt:-100};
  const tailTap = {...tailRest,dur:.18,from:0,tip:V()};
  const popups = [];
  const heldByPaw = { L: new Set(), R: new Set() };
  const mouseButtons = new Set(), modifiers=new Set();
  const macKeyboard=/Mac/.test(navigator.platform);
  function withModifiers(code,label){
    if(/^(Control|Meta|Shift|Alt)/.test(code))return label;
    const names=[];
    for(const [prefix,name] of [['Control',macKeyboard?'⌃':'Ctrl'],['Alt',macKeyboard?'⌥':'Alt'],['Shift','⇧'],['Meta',macKeyboard?'⌘':'Win']]){
      if(modifiers.has(prefix+'Left')||modifiers.has(prefix+'Right'))names.push(name);
    }
    return [...names,label].join(' ');
  }
  const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let shot=null;
  const pendingPhotos=[];
  const restMotion = K.createRestMotion(cat, keyboard), lieStage = restMotion.pose;
  const post = message => { if (!K.deskPreview) window.webkit?.messageHandlers?.cat?.postMessage(message); };

  function poke(amount,t,reason) {
    if (!TUNING.annoyOn || S.cross || t<S.angerReady || shot || !(amount>0)) return;
    S.annoy=clamp(S.annoy+amount,0,1);
    S.lastPoke=t;
    if(S.annoy>=TUNING.crossAt/100)angry(t,reason);
  }

  function wake(t,disturbed=false) {
    endKeyGesture(t);
    if (S.asleep) {
      S.wakeAt=t;
      S.asleep=false;
      if(disturbed)poke(TUNING.wakeAnnoy/100,t,'woken');
      if(!S.cross)S.yawnAt=t+.35;
    }
    Object.assign(S,{lastInput:t,busyUntil:t+3,act:null,nextAct:t+4*(1+Math.random())});
    if (S.scene && !catchPush(t)) endScene(t,true);
    if (frozen===null && !K.deskPreview) requestNextFrame();
  }

  let lastTurn=null;
  function stopTurn(immediate=false){
    if(S.turnAt==null && !S.turnReturn)return;
    S.turnAt=null;
    if(!immediate && S.turnReturn)return;
    if(!immediate && lastTurn && cat.art.fullFigure && cat.art.mesh){
      const delta=(lastTurn.yaw<Math.PI?0:2*Math.PI)-lastTurn.yaw;
      const dur=.15+.21*lastTurn.standing+.126*Math.abs(delta);
      S.turnReturn={...lastTurn,t0:now(),delta,dur};
      S.busyUntil=Math.max(S.busyUntil,S.turnReturn.t0+dur+.5);
    }else{
      S.turnReturn=null;
      cat.art.turnFrame(0,0);
    }
    lastTurn=null;
  }
  let mouseAfterRise=false, nextDemo=null;
  // Drop ownership of contacts, not the displayed pose. The active IK
  // targets, neck springs and authored tracks can then finish their return.
  function leaveDemo(t,returnToSeat=false){
    if(K.deskPreview){
      api.releaseInputs();
      if(S.act?.correction)transient.reset();
    }
    stopTurn();
    cancelServing();
    K.shopItems?.clearUse();
    if(S.scene)endScene(t,true);
    if(S.nag)endNag('snooze',t);
    // Sitting up on request can use the same roll, lift and push as
    // waking naturally. Reserve the quick rise for a waiting gesture
    // or input. A real key can still accelerate the rise at any time.
    if(S.lying && !returnToSeat)S.lying.resume=true;
    endPlay();wake(t);
    mouseAfterRise=false;
    Object.assign(S,{cursor:null,lastMouse:-100,mouseInterrupted:false,friendTapUntil:-100,
      yawn:null,yawnAt:0,stretchUntil:0,cross:false,annoy:0,petUntil:0,curiousUntil:-1,
      sulkUntil:0,treatUntil:0,stop:null,angerReady:-100});
    S.moves.length=0;
    discardHints();
    if(bubble)clearSpeech();
  }
  const returning=()=>!!(S.lying || S.turnReturn || S.boardSlam!=null);
  function noteInput(kind) {
    nextDemo=null;
    links.interruptTyping();
    const pointer=kind==='mouse'||kind==='mouseButton';
    // A released stroke lingers until a new task needs the eyes.
    // The cheek and the lids still ease out through their own springs.
    if(!S.petting && (pointer || kind==='key' || kind==='desk' || kind==='gamepad'))S.petUntil=0;
    // A break reminder is an invitation. Resume before routing the very
    // first key, otherwise occupiedBoard consumes that key without a strike.
    if(cat.art.fullFigure && !shot && (pointer || kind==='key' || kind==='desk' || kind==='tap')){
      if(S.nag){endPlay();S.stop=null;endNag('snooze',now());}
      if(S.lying)S.lying.resume=true;
    }
    if(pointer && S.lying && opts.role!=='keys' && (S.lying.resume || kind==='mouse' && S.asleep)){
      mouseAfterRise=true;
    }else if(kind!=='mouse')mouseAfterRise=false;
    if(kind!=='mouse' || cat.art.fullFigure && S.turnAt!=null)stopTurn();
    if(pointer && S.turnReturn && opts.role!=='keys')mouseAfterRise=true;
    if(kind!=='mouse')K.shopItems?.clearUse();
    const timestamp=Date.now(), pause=timestamp-S.lastInputWall;
    if (!S.lastInputWall || pause>180000) S.workStart=timestamp;
    S.greetPending ||= S.lastInputWall>0 && pause>10800000;
    S.lastInputWall=timestamp;
    if (kind==='key') life.add('keys');
    if (S.greetPending && now()>S.sulkUntil) {
      S.greetPending=false;
      if(!S.pomo && !welcome.active && !S.hidden && !bubble && !links.active()){
        speak(voice.greeting(new Date(timestamp)),2.4);
        heart(now());
      }
    }
  }

  // A held physical button owns the paw. A recent move, scroll or release grants
  // a short grip which expires even if no further input arrives.
  function mousing(t) {
    if(opts.role==='keys' || S.petting || S.turnReturn || cat.art.fullFigure && S.turnAt!=null && !S.mouseDown)return false;
    // A held button and a click released partway up use one reach.
    // Wait for the supporting paw to leave the sleeping pose in both cases.
    if(mouseAfterRise)return false;
    if(S.mouseDown)return true;
    if(S.mouseInterrupted)return false;
    const linger=S.mouseReleased ? (cat.art.fullFigure ? .40 : .28) : .50;
    return t-S.lastMouse < linger;
  }
  // Other coats can still play on the keyboard during a break reminder.
  const usingController=t=>opts.deskKit?.controller==='gamepad'||(TUNING.gamepadOn&&K.gamepad.active(t));
  function releasePlayKey(play) {
    if (play.up.stroke) play.up.stroke.held=false;
    play.up=null;
  }
  function endPlay() {
    if (S.play?.up) releasePlayKey(S.play);
    S.play=null;
  }
  const stopping = t => S.lieAt==='board' && S.lying && !S.lying.up && S.stop && t-S.stop.last<1.1;

  // Only accepted physical down edges advance the typing reaction. Arrival in
  // the web view can lag the input hook, especially during remote sessions.
  function typingPress(at,t) {
    const beats=S.typingBeats,previous=beats[beats.length-1],gap=at-previous;
    if(!beats.length||gap<0||gap>1.2)S.typingSince=at;
    if(!beats.length||gap<0||gap>.42){beats.length=0;S.fastSince=null;}
    while(beats.length&&at-beats[0]>2.1)beats.shift();
    beats.push(at);
    if(cat.art.fullFigure && beats.length>=8)encounters.answer(t,'inkpawListen');
    const span=at-beats[0];
    if(beats.length>=TUNING.mashKeys&&at-beats[beats.length-TUNING.mashKeys]<.105&&at-S.lastMash>.65){
      S.lastMash=at;poke(.12,t,'mash');
    }
    // Both the full sample and its recent half must still be fast. A burst
    // followed by ordinary taps cannot keep charging a past typing streak.
    let recent=0;
    while(recent<beats.length-1&&at-beats[recent]>1.05)recent++;
    const recentSpan=at-beats[recent];
    const speed=span>=1.85&&recentSpan>.75
      ? Math.min((beats.length-1)/span,(beats.length-1-recent)/recentSpan) : 0;
    if(speed>TUNING.typeRate+.02){
      if(S.fastSince===null)S.fastSince=at-span;
      if(opts.persist&&!K.deskPreview&&!S.pomo&&!links.blocked())voice.fast(t);
      poke(Math.min(.6,(speed-TUNING.typeRate)*.10)*Math.min(gap,.2),t,'angry');
    }else S.fastSince=null;
    const since=TUNING.slamOnlyFast?S.fastSince:S.typingSince;
    if(TUNING.slamOn&&since!=null&&at-since>=30&&!S.nag&&!usingController(t)&&!S.boardSlam){
      S.boardSlam=t;S.fastSince=S.fastSince===null?null:at;S.typingSince=at;
    }
  }

  const hintsEnabled = () => opts.inputMode==='exact' && !opts.privacy && !welcome.active;
  const transient = K.createTransientArt({state:S,clock:now});
  const {fxSprite,effect,removeSprite} = transient;
  const {key,tapCap,tapAlong,endKeyGesture,strike,tailPat,updateTailTap,tickKeys,landKeys,clearKeys,forgetHints} = K.createKeyPerformance({
    state:S, options:opts, springs:P, paws, held:heldByPaw, modifiers, commandKeys:S.mods,
    tail:tailTap, clock:now, noteInput, wake, hintsEnabled, popup, effect, fxSprite,
    removeSprite, endScene, endPlay, stopping, sleepPose:()=>lieStage, mousing, withModifiers, onBeat:typingPress
  });

  const angerMark = fxSprite('anger', 45);
  angerMark.name='petAnger';
  angerMark.visible = false;
  scene.add(angerMark);

  function slam(t) {
    const impact=V();
    if (!cat.art.tailImpact(impact)) return;
    if (cat.art.id==='deepseekChan' && impact.y>keyboard.group.position.y+.085) return;
    S.lastSlam=t;
    effect('bang',impact,.15,S.thumpPhase<1?.20:.09,V(0,.07,0),42);
    P.desk.kick(.10);
  }

  const spareHints=[];
  function removeHint(popup) {
    scene.remove(popup.sprite);
    popup.slot.clear();
    spareHints.push(popup.slot);
  }
  function discardHints() {
    for (const popup of popups) removeHint(popup);
    popups.length=0;
    for (const slot of spareHints) slot.dispose();
    spareHints.length=0;
  }
  function popup(k,t,side,label=withModifiers(k.code,k.label),edgeLoad=0) {
    if(links.blocked() || !hintsEnabled())return;
    if(popups.length>=16) removeHint(popups.shift());
    const slot=spareHints.pop() || K.createKeyHint();
    slot.draw(label);
    const sprite=slot.sprite;
    keyboard.keyTop(k,sprite.position);
    sprite.position.y+=.02;
    sprite.userData.base.copy(sprite.position);
    scene.add(sprite);
    popups.push({key:k,sprite,slot,t0:t,edgeLoad});
  }

  // What the cat says, in a bubble by its head. One at a time.
  let bubble = null;
  // For moving fins, hair and the curled back, keep the extreme vertices
  // of each mesh so speech never needs to skin the entire figure.
  const speechSamples=new WeakMap();
  const headwearBox=new THREE.Box3(),speechProjection=new THREE.Matrix4();
  function speechPoints(mesh){
    let sample=speechSamples.get(mesh);
    if(sample)return sample;
    const pos=mesh.geometry.attributes.position;
    sample=new Set();
    for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
      if(!x && !y && !z)continue;
      let best=-Infinity,index=0;
      for(let i=0;i<pos.count;i++){
        const d=x*pos.getX(i)+y*pos.getY(i)+z*pos.getZ(i);
        if(d>best){best=d;index=i;}
      }
      sample.add(index);
    }
    speechSamples.set(mesh,sample);
    return sample;
  }
  function speechEdge(mesh, left=false){
    // Refresh the bind inverse even if this animation step skipped rendering.
    mesh.updateMatrixWorld(true);
    let edge=Infinity;
    for(const i of speechPoints(mesh)){
      mesh.boneTransform(i,tmp2).applyMatrix4(mesh.matrixWorld).project(camera);
      edge=Math.min(edge,left?(1+tmp2.x)*innerWidth*.5:(1-tmp2.y)*innerHeight*.5);
    }
    return edge;
  }
  function clearSpeech() {
    bubble.sprite.material.map.dispose();
    removeSprite(bubble.sprite);bubble=null;
  }
  function say(text, dur = 2.6, reason) {
    if(links.blocked() && reason!=='secure')return;
    if (bubble) clearSpeech();
    // A two-line plate keeps its letter height as the dog wakes or a full
    // brush tail sweeps into the corner, even if the pose starts mid-line.
    const shortLine=Object.hasOwn(CompanionVoice.lines,reason);
    const narrow=(cat.species==='dog' && !S.lying) || shortLine;
    const compact = narrow || cat.species==='whalegirl' || cat.hatVisible || links.status.phones || S.turnAt!=null;
    const { tex, aspect, height, pointTo } = K.bubbleTexture(text,compact,narrow?4:3,shortLine);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sprite.renderOrder = 46; sprite.name='petSpeech';
    scene.add(sprite);
    bubble = { reason, sprite, aspect, height, pointTo, text, t0: now(), dur };
    S.busyUntil = Math.max(S.busyUntil, now() + 0.6);
  }

  // These lines depend only on the pet, activity and UI language. Key names and
  // typed content never enter speech textures, including when privacy is enabled.
  const lines={
    angry:[['慢一点嘛！','Slow down!','ゆっくり！','慢一點嘛！','천천히 해요!']],
    petLimit:[['让我歇一下。','A little space, please.','ちょっと休ませて。','讓我歇一下。','조금만 쉴게요.']],
    mash:[['轻一点嘛！','Easy on the keys!','そっと押してね！','輕一點嘛！','살살 눌러 줘요!']],
    food:[['好香！','Yum!','おいしい！','好香！','맛있어요!']],play:[['接住啦！','Got it!','つかまえた！','接住啦！','잡았다!']],
  };
  function petOffset(x) {
    return clamp((x-S.petCenterX)/(innerWidth*.14),-1,1);
  }
  function petLanguage() {
    const locale=opts.language==='auto'||opts.language==='system'||!opts.language ? opts.systemLanguage||navigator.language : opts.language;
    return String(locale||'zh').toLowerCase();
  }
  function localized(choices) {
    const lang=petLanguage();
    return choices[lang.startsWith('ja')?2:lang.startsWith('en')?1:lang.startsWith('ko')?4:/^zh-(tw|hk|hant)/.test(lang)?3:0];
  }
  function photoName(){return CatProfiles.fileStem(cat.displayName(petLanguage()));}
  function speak(kind,duration=3) {
    if(links.blocked())return;
    const line=voice.phrase(kind,TUNING,petLanguage());
    say(line || localized(lines[kind][0]),duration,kind);
  }
  function askAfterTap(){
    const line=cat.art.id==='deepseekChan'?['嗯？','Hm?','ん？','嗯？','응?']:
      cat.species==='dog'?['汪？','Woof?','ワン？','汪？','멍?']:['喵？','Meow?','ニャ？','喵？','야옹?'];
    say(localized(line),1.8);
  }
  function angry(t,reason='angry') {
    S.angerReason=reason;S.yawn=null;S.yawnAt=0;
    if(S.petting){
      S.petRefused=true;S.petUntil=0;S.blinkAskAt=0;
      S.purr=0;P.purr.set(0);
    }
    P.cross.set(Math.max(.25,P.cross.x));
    S.cross=true; S.crossSince=t; S.thumpPhase=0; S.act=null; S.curiousUntil=-1;
    S.angerReady=t+(reason==='woken'?3:13); S.nextChatter=t+32;
    if(S.scene)endScene(t,true);
    speak(reason,reason==='woken'?1.6:3.4);
  }
  // Real desk requests own the paws until deliberate input takes over.
  // A pre-bite interruption keeps one pending portion, never a queue of purchases.
  let serving=null;
  const atTable=()=>S.scene?.served || K.shopItems?.playing;
  function cancelServing(){
    const reserved=serving?.consume;
    serving=null;
    if(S.scene?.served)endScene(now(),true);
    if(reserved)life.onShopChange?.();
  }
  function serve(t){
    stopTurn();wake(t);endPlay();
    S.yawn=null;S.yawnAt=S.stretchUntil=0;
    S.mouseInterrupted=true;S.curiousUntil=-1;
    const {id}=serving;
    if(id==='teaser'||id==='yarn'||id==='tennisBall'){
      K.shopItems.use(id);
      S.busyUntil=S.nextAct=t+5;
      serving=null;
    }else{
      startScene(id==='water'?'drink':'snack',t,{food:id,served:true});
    }
    S.nextChatter=Math.max(S.nextChatter,t+20);
  }
  function canServe(t){
    return !S.lying && !S.turnReturn && !S.petting && !S.nag && !S.cross && !shot && !S.mouseDown && !S.boardSlam &&
      !paws.L.down && !paws.R.down && !cat.art.pending && cat.art.mesh && !K.gamepad.active(t);
  }
  K.requestCare=(id,consume=null)=>{
    if(K.shopItems.solo)K.shopItems.clearUse();
    if(links.blocked() || serving || atTable() || S.hidden || shot || S.nag || S.boardSlam || !cat.art.mesh ||
       !life.canServe(id))return false;
    const t=now();
    serving={id,consume,expires:t+18};
    if(S.lying || S.asleep || S.turnAt!=null){
      stopTurn();
      if(S.lying)S.lying.resume=true;
      wake(t);
    }
    if(canServe(t))serve(t);
    else S.busyUntil=Math.max(S.busyUntil,t+1);
    return true;
  };
  function advanceCare(t){
    if(!serving)return;
    if(S.hidden || !cat.art.fullFigure || t>=serving.expires){
      cancelServing();
      return;
    }
    if(!S.scene?.served){
      if(t-S.lastInput>1.25 && canServe(t))serve(t);
      return;
    }
    if(S.scene.readyAt==null || t-S.scene.readyAt<K.shopItems.firstBite)return;
    const {consume}=serving;
    serving=null;
    if(consume && !consume()){endScene(t,true);life.onShopChange?.();return;}
    S.scene.tasted=true;
    if(consume && opts.persist && !K.deskPreview && !S.pomo){
      const flavor=CompanionVoice.snack(cat.species,S.scene.food);
      if(flavor)voice.remember(flavor,t);
    }
  }
  K.reactToItem=action=>{
    if(links.blocked() || typeof action!=='string')return;
    const kind=action.split(':',1)[0];
    if(kind!=='food' && kind!=='play')return;
    const t=now();wake(t);
    if(kind==='food'){
      S.treatUntil=t+2.1;
      if(hasFloorPose())startScene(cat.species==='dog'?'chew':'snack',t,{food:action.slice(5)});
    }
    else {S.curiousUntil=t+2.4;S.act={kind:'tilt',t0:t,dur:1.25,side:1};}
    const flavor=kind==='food' && CompanionVoice.snack(cat.species,action.slice(5));
    speak(flavor||kind);S.nextChatter=Math.max(S.nextChatter,t+28);
  };
  const clockInk = new THREE.SpriteMaterial({transparent:true,depthTest:false});
  const badge = Object.assign(new THREE.Sprite(clockInk),{renderOrder:46,visible:false});
  scene.add(badge);

  const {restPaw,updatePaw} = K.createPawTravel({state:S,options:opts,springs:P,restMotion,
    stopping,mousing,usingController,lick,cupPose:(scene,t)=>cupPlay.pushPaw(scene,t)});
  // Screen position (canvas CSS pixels) of a world point.
  function screen(point,out) {
    out.copy(point).project(camera);
    return out.set(innerWidth*(.5+.5*out.x),innerHeight*(.5-.5*out.y),0);
  }

  const floorTime = {drink:4.8, snack:4.1, chew:5.2, resting:5.5, sidelying:7.2, stretch:3.2};
  function hasFloorPose(){return cat.art.hasFloorPose;}
  function startScene(kind, t, extra = {}) {
    if(links.blocked())return;
    const floor=Object.hasOwn(floorTime,kind) && hasFloorPose();
    if(kind==='sidelying' && !cat.art.hasSidePose)return;
    if(kind==='snack' && cat.species==='dog')kind='chew';
    if(kind==='chew' && cat.species!=='dog')return;
    const dur = { push: 7.2, stretch: 2.4, nudge: 2.6, swat: 1 }[kind];
    S.scene = { kind, t0: t, dur:floor?floorTime[kind]+4:dur, floor, ...extra };
    if (kind === 'push') cupPlay.begin(S.scene,t);
    Object.assign(S,{act:null,busyUntil:Math.max(S.busyUntil,t+1+S.scene.dur)});
  }

  function endScene(t, interrupted = false) {
    const previous=S.scene;
    S.scene=null;
    if(previous?.served && !interrupted && previous.tasted){
      encounters.afterMeal(t,previous.kind);
    }
    if (previous?.kind==='push') cupPlay.end(previous,t,interrupted);
    if (previous?.kind==='nudge') encounters.cancelNudge();
  }
  const cupPlay = K.createCupPlay({
    state:S, options:opts, paw:paws.L, rest:out=>restPaw(paws.L,out),
    splash:position=>effect('bang',position,.3,.3,V(0,.1,0),42), cancel:t=>endScene(t,true)
  });
  const {catchPush,beatOf,updateCup} = cupPlay;

  const encounters = K.createIdleEncounters({state:S,options:opts,springs:P,paws,held:heldByPaw,tail:tailTap,
    clock:now,startScene,hasFloorPose,floorTime,mousing,strike,tailPat,askAfterTap,post});

  const welcome=K.createWelcome({state:S,options:opts,post,clock:now,language:petLanguage,heart,
    enter:()=>edge.arrive(),
    echo(){
      const side=S.lastPaw==='L'?'R':'L';
      if(keyboard.group.visible && !paws[side].stroke && !heldByPaw[side].size)
        strike(keyboard.rhythmKey(side,0),side,now(),{held:false,label:null,assistant:true,demonstration:true});
    }
  });
  const links=K.createCompanionLinks({state:S,options:opts,clock:now,paws,strike,effect,fxSprite,
    requestFrame:()=>{if(!K.deskPreview && frozen===null)requestNextFrame();},
    capturing:()=>!!shot || !!S.rec || performance.now()<S.obsUntil,
    clear(reason){if(bubble?.reason===reason)clearSpeech();},
    notify(kind,duration,note){
      const text={
        secure:['我没看哦','No peeking!','見てないよ','我沒看喔','안 볼게요!'],
        waiting:['等你拍板呢','Your call!','決めてくれる？','等你拍板呢','결정해 주세요!'],
        done:['写完啦，快来看！','All done! Come look!','できたよ！','寫完啦，快來看！','완성했어요!'],
        error:['遇到问题啦…','Something went wrong…','困ったな…','遇到問題啦…','문제가 생겼어요…']
      };
      if(kind==='secure')say(localized(text.secure),duration,'secure');
      else say(note||localized(text[kind]),duration,'agent');
    },
    interrupt(ambient=false){
      const t=now();
      if(!ambient){
        nextDemo=null;
        api.releaseInputs();discardHints();transient.reset();stopTurn();
        // The native host clears its hit target here, even when the pointer stays put.
        Object.assign(S,{cursor:null,hit:"none",lastMouse:-100,mouseInterrupted:true,moves:[],strokes:[],backs:[],cross:false,annoy:0,
          boardSlam:null,nag:null,yawn:null,yawnAt:0,act:null,rub:0,purr:0});
        if(bubble)clearSpeech();
        voice.clear();
        cancelServing();K.shopItems?.clearUse();endPlay();encounters.reset();
        if(S.scene)endScene(t,true);
        updateThrough();
      }
      if(!atTable() && !S.petting && !shot){
        stopTurn();S.act=null;
        if(S.scene && !S.scene.served)endScene(t,true);
        if(S.lying)S.lying.resume=true;
        S.asleep=false;S.yawn=null;S.yawnAt=0;
      }
      S.busyUntil=t+1;
      if(!K.deskPreview && frozen===null)requestNextFrame();
    }
  });
  const rhythm = K.createCompanionRhythm(S,opts,{
    springs:P, badge, localized, blocked:links.blocked, mousing, poke, speak, say, heart, startScene, endScene, endNag,
    keepAwake:()=>welcome.active || links.active(),
    working:()=>cat.art.fullFigure && (S.mouseDown || heldByPaw.L.size>0 || heldByPaw.R.size>0 || tailTap.down),
    canSpeak:()=>!bubble, capturing:()=>!!shot
  });
  const advanceRest = K.createRestTransition(S,P,floorTime);
  const social = K.createSocialMotion(S,P,opts,{heart,say,startScene});
  const bodyPerformance = K.createBodyPerformance({state:S,options:opts,paws,springs:P,tail:tailTap,
    restMotion,mousing,beatOf,strike,releasePlayKey});
  const gestureFace = K.createGestureFace({cat,keyboard,cup,paws,tailTap,state:S,springs:P,screen,lick});
  function turnAt(t,fullFigure,jaw){
    if(S.turnReturn){
      const from=S.turnReturn;
      const turn=K.returnTurn(from,t);
      if(t>=from.t0+from.dur){
        S.turnReturn=null;
        if(S.turnAt!=null)S.turnAt=t;
      }
      return turn;
    }
    if(S.turnAt==null)return null;
    // Get all four paws back under the body before asking one to step.
    if(fullFigure && (S.lying || S.mouseDown || paws.L.down || paws.R.down || tailTap.down)){
      S.turnAt=t;
      return null;
    }
    const age=t-S.turnAt;
    if(fullFigure){
      lastTurn=K.standingTurn(age);
      lastTurn.jaw=jaw;
      return lastTurn;
    }
    const outward=smooth(.05,3.65,age),back=smooth(4.30,7.90,age);
    return {age,yaw:Math.PI*(outward+back),
      lead:.25*(Math.sin(Math.PI*outward)+Math.sin(Math.PI*back))};
  }
  let reportedSleep=false;
  function update(t, dt, demoActive=false) {
    if(nextDemo && !returning()){
      const name=nextDemo;
      nextDemo=null;
      api.test(name);
    }
    if(welcome.active)welcome.step(dt,links.blocked());
    edge.step(dt,returning());
    advanceCare(t);
    K.shopItems?.step(t,dt);
    const {idle,pet} = rhythm.sleepAndTouch(t,dt);
    if (reportedSleep !== S.asleep) {
      reportedSleep = S.asleep;
      post({asleep:reportedSleep});
    }
    // A wake-up move gets the same grip window as a seated move. Begin
    // that window once the cat's rising pose has released its planted paws.
    if(mouseAfterRise && !S.lying && !S.asleep && !S.turnReturn){
      S.lastMouse=t;
      // A click can be down and up before the first frame of the rise.
      // Give it a full reach window without pretending a button is held.
      S.mouseReleased=false;
      mouseAfterRise=false;
    }
    tickKeys(t);
    for(const paw of Object.values(paws)) {
      if(!paw.down && (t-paw.releasedAt>.60 || paw===paws.L && mousing(t))) paw.key=null;
    }
    const fullFigure=cat.art.fullFigure && !!cat.art.mesh;
    const impact=fullFigure?.59:.52;
    const slamAge=t-(S.boardSlam??-100);
    const lifting=slamAge>=0&&slamAge<impact;
    const broken=slamAge>=impact&&slamAge<impact+1;
    const usingPad=!S.peek && usingController(t) && !lifting && !broken && !S.asleep && !S.nag && opts.role!=='mouse';
    K.gamepad.show(usingPad);mouseProp.setVisible(opts.role!=='keys'&&!usingPad);keyboard.group.visible=opts.role!=='mouse'&&!broken&&!usingPad;
    keyboard.breakApart(broken?slamAge-impact:-1);
    if (S.boardSlam!=null && slamAge>=impact+1)S.boardSlam=null;
    mouseProp.update(dt, S.mouseDown, S.asleep);
    K.deskOrnament.update(dt);
    updatePaw('L', paws.L, t, dt);
    updatePaw('R', paws.R, t, dt);
    const waterBowl=fullFigure && (cat.art.waterVisible ||
      (cat.species!=='whalegirl' && S.scene?.floor && S.scene.kind==='drink'));
    updateCup(t, dt, waterBowl);
    updateTailTap(t, dt);

    const {level,busyness,curiousNow,curious,cross} = rhythm.mood(t,dt);
    if(!S.peek && !welcome.active && !links.blocked())rhythm.breakReminder(t);
    const night = !welcome.active && !links.active() && rhythm.bedtime(t);
    rhythm.clock(t);
    const quiet = S.pomo && S.pomo.phase === 'focus';
    if(!welcome.active && !links.active() && !K.deskPreview && !shot && !S.hidden && opts.persist && !quiet && !S.asleep && !atTable() &&
      !S.cross && !pet && !bubble && !S.nag && !S.scene && t>=S.nextChatter){
      const quietFor=t-Math.max(S.lastKey,S.lastKeyUp);
      speak(voice.ambient(new Date(S.lastWall),t,quietFor),3.2);
      rhythm.scheduleChatter(t);
    }

    const sulking = t<S.sulkUntil, yawnOpen = social.yawn(t,dt,idle,shot?.pose);

    if (S.scene && t-S.scene.t0>S.scene.dur) endScene(t);
    let sc;
    if(fullFigure && S.turnAt!=null && (S.nag || S.asleep || S.scene))stopTurn();
    const lie = S.turnReturn ? 0 : advanceRest(t,dt);
    sc = S.scene;
    const scU = sc ? (t-sc.t0)/sc.dur : 0;
    const hs = screen(cat.head.getWorldPosition(tmp2),V());
    social.affection(t,dt,pet,level,hs,sulking,idle);

    // Wait for the last desk tap to settle before starting another idle
    // gesture. An authored wag would otherwise replace the moving root.
    const friendNear = encounters.step(t,{hs,idle,pet,curiousNow,sulking,usingPad,
      quiet:welcome.active||links.active()||quiet||cross>.001||demoActive||!!S.keyGesture||!!S.turnReturn||!!serving||!!K.shopItems?.playing});
    sc=S.scene;
    const act=S.act, actU=act ? (t-act.t0)/act.dur : 0;
    const envelope=(activity,phase,attack,release)=>activity ? smooth(0,attack,phase)*(1-smooth(release,1,phase)) : 0;
    const actEnv=envelope(act,actU,.25,.7),scEnv=envelope(sc,scU,.15,.85);

    const {striking,push,pushing,winter,hunt,breathe,melt,st} =
      bodyPerformance(t,dt,{busyness,yawnOpen,curious,cross,lie,scEnv});
    const {shake,tongueOut,blink,reach,landed} = gestureFace({t,dt,hs,st,melt,pet,
      friendNear,actEnv,actU,scEnv,push,curious,curiousNow,cross,sulking,night,hunt,yawnOpen,
      striking,winter,lie,shot,mousing:mousing(t),stopping:!!stopping(t)});
    const link=links.advance(t,dt,!!(pet || S.petting || S.lying || S.scene || S.act || S.turnAt!=null || S.turnReturn || shot ||
      S.nag || S.cross || (fullFigure && S.yawn) || usingPad || mousing(t) || atTable() || heldByPaw.L.size || heldByPaw.R.size ||
      tailTap.key || t-Math.max(S.lastUserKey,S.lastMouse,S.lastKeyUp)<.52),yawnOpen);
    edge.pose(link,t);
    cat.head.rotation.z+=link.roll;
    cat.headPivot.rotation.x+=link.pitch;
    for(const ear of cat.ears)ear.group.rotation.z+=ear.s*.095*link.beat;
    const sleepingFoot=(index)=>{
      const phase=S.dream?.part===index+2 ? (t-S.dream.t0)/.8 : 1;
      const offset=phase>=1 ? 0 : .05*(1-phase)*Math.sin(phase*24);
      return V(offset,0,.5*offset);
    };
    P.desk.step(0, dt);
    keyboard.group.position.y = 0.02 + P.desk.x;
    mouseProp.group.position.y += P.desk.x * 1.4;
    let liftHeight=0;
    if(lifting){
      paws.L.onMouse=false;
      // The paws brake at the top of the lift. The case accelerates
      // into the desk, where impact and recoil take over.
      const fall=clamp((slamAge-.405)/(impact-.405),0,1);
      liftHeight=fullFigure ? smooth(.19,.335,slamAge)*(1-fall*fall*(1.65-.65*fall))
        : smooth(0,.30,slamAge)*(1-smooth(.38,impact,slamAge));
      keyboard.group.position.y+=(fullFigure?.46:.74)*liftHeight;
      keyboard.group.rotation.z=.07*liftHeight;
      keyboard.group.updateWorldMatrix(true,false);
      for(const paw of Object.values(paws)){
        if(fullFigure){
          // Carry the rear lip clear of the switches. Keep the pads on
          // that same edge as the case tilts and rolls in the air.
          const spread=Math.min(cat.species==='cat' ? .51 : .66,keyboard.width*.5-.17);
          keyboard.rearLip(keyboard.group.position.x+spread*paw.side,paw.pos);
          paw.pos.add(tmp2.set(0,.011,-.133).applyQuaternion(keyboard.group.quaternion));
        }else paw.pos.set(paw.side*.94,.14,-.18).add(keyboard.group.position);
      }
    }else keyboard.group.rotation.z=0;
    if(broken&&!S.smashImpact){
      S.smashImpact=true;P.squash.kick(1.5);P.desk.kick(.7);
      effect('bang',keyboard.group.position.clone().add(V(0,.30,.18)),.45,.43,V(0,.3,0),44);
    }
    if(!broken)S.smashImpact=false;
    const hiss=cat.species==='cat'&&S.cross&&!shot
      ? .48*smooth(.12,.30,t-S.crossSince)*(1-smooth(.68,1.02,t-S.crossSince)) : 0;
    if(fullFigure){landKeys(t);keyboard.update(dt);}
    // The skinned figure solves its planted feet in the current turn's frame.
    const turn=turnAt(t,fullFigure,yawnOpen);
    const gaze=[P.gazeX.x,P.gazeY.x];
    if(fullFigure && turn){
      gaze[0]=clamp(gaze[0]*(1-turn.standing)+1.45*turn.lead,-1,1);
      gaze[1]=gaze[1]*(1-turn.standing)+2*turn.pitch;
    }
    // Let the tail follow the falling spring through the last half of
    // the return. Blue's hand uses its own contact and release timing.
    const thump=S.cross || cat.species==='whalegirl' ? smooth(0,.60,cross) : cross**.64;
    if(cat.art.mesh)cat.art.animate({state:S,link,turn,eyes:cat.eyes,ears:cat.ears,paws,space:reach,tailPhase:S.tailPhase,thump:thump*(1-reach)*(1-lie),lift:S.thumpLift,t,dt,breathe,headYaw:P.yaw.x*(1-(turn?.standing||0))+shake,
      slamLift:lifting,hoist:liftHeight,
      speakAge:bubble?.reason==='idle' && !shot ? t-bubble.t0 : -1,
      blink:Math.max(link.blink,blink),cross,curious,mouse:mousing(t)||S.rub>.02,acting:usingPad||lifting||S.lying||S.scene?.kind==='stretch'||S.purr>.6,
      cupPaw:pushing?paws.L.pos:null, actingLeft:pushing||(S.scene?.kind==='swat'&&S.scene.paw==='L'),
      actingRight:!!K.shopItems?.swat||S.act?.kind==='groom'||(S.scene?.kind==='swat'&&S.scene.paw==='R'),gaze,
      yawn:!shot && turn ? 0 : yawnOpen,open:Math.max(yawnOpen,hiss,turn?.jaw||0),lick:tongueOut,blush:cat.blushMat.opacity,sleep:S.sleep,lie:cat.lying.amount});

    if(!fullFigure){landKeys(t);keyboard.update(dt);}
    K.shopItems?.fitWear();
    links.render(t);
    if(turn){
      const {age}=turn;
      if(S.turnAt!=null)S.busyUntil=Math.max(S.busyUntil,S.turnAt+8.2);
      if(age>=8.0){S.turnAt=null;lastTurn=null;}
    }
    if(landed && reach<.1 && lie<.2)slam(t);

    let faceBounds;
    angerMark.visible = cross > 0.1 || P.flinch.x > 0.3;
    if (angerMark.visible) {
      const center=angerMark.position, edge=tmp;
      const strength=clamp(Math.max(cross,P.flinch.x),0,1);
      const pulse=1+.12*(1-smooth(0,.24,t-S.lastSlam));
      const bounds=cat.art.angerScreenBounds?.();
      faceBounds=bounds;
      if(bounds){
        const halfW=innerWidth/2,halfH=innerHeight/2;
        const width=(bounds.right-bounds.left)*halfW;
        const height=(bounds.top-bounds.bottom)*halfH;
        const size=Math.min(innerWidth*.09,Math.min(width,height)*.23*(.82+.18*strength)*pulse);
        const x=Math.min(innerWidth-size/2-2,(1+bounds.right)*halfW+size*.72);
        const y=Math.max(size/2+2,(1-bounds.top)*halfH+size*.73);
        const worldSize=size*bounds.depth/(camera.projectionMatrix.elements[5]*halfH);
        center.set(0,0,-bounds.depth).applyMatrix4(camera.projectionMatrix);
        center.set(x/halfW-1,1-y/halfH,center.z).unproject(camera);
        angerMark.scale.set(worldSize,worldSize,1);
        angerMark.material.rotation=-.12;
      }else{
        if (!cat.art.angerLandmarks(center,edge)) {
          // Use the gaze targets if the face has no dedicated anger pins.
          const eye=cat.eyes[0].group.position;
          const span=cat.eyes[1].group.position.x-eye.x;
          center.copy(eye);center.x-=span*.20;center.y+=span*.58;center.z-=span*.18;
          edge.copy(center);edge.x+=span*.52;
          cat.head.localToWorld(center);cat.head.localToWorld(edge);
        }
        tmp2.copy(center).applyMatrix4(camera.matrixWorldInverse);
        edge.applyMatrix4(camera.matrixWorldInverse).sub(tmp2);
        const size=Math.hypot(edge.x,edge.y)*(.82+.18*strength)*pulse;
        angerMark.scale.set(size,size,1);
        angerMark.material.rotation=Math.atan2(edge.y,edge.x)-.12;
      }
      // Keep the caption and its reserved space from the first frame.
      // The sleep sticker needs its last fade before the mark appears.
      const waking=S.angerReason==='woken' && S.cross;
      angerMark.material.opacity=strength*(waking?smooth(.14,.26,t-S.wakeAt):1);
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i], age = t - p.t0;
      const tailLabel=p.key.code==='Space' && cat.art.fullFigure;
      const fade = 1-smooth(.5,.85,age);
      const h=.27*mix(.6,1,clamp(age/.12,0,1));
      p.sprite.scale.set(p.sprite.userData.aspect*h,h,1);
      p.sprite.position.copy(p.sprite.userData.base);
      if(tailLabel){
        // Leave the point of impact and the whole upper arc visible,
        // including a very short tap. Keep the original key as the anchor.
        const drift=smooth(0,.114,age);
        p.sprite.position.x=mix(p.sprite.position.x,1.636,drift);
        p.sprite.position.y+=.155*drift+.198*(1-Math.exp(-2.7*age));
      }else{
        // Lift the label out of the planted toes' silhouette after impact.
        p.sprite.position.y+=.68*(1-Math.exp(-2.7*age));
        p.sprite.position.y+=p.edgeLoad*.21*(1-Math.exp(-22*age));
      }
      const ndc=tmp.copy(p.sprite.position).project(camera);
      const half=0.5*p.sprite.scale.x*camera.projectionMatrix.elements[0]/(-tmp2.copy(p.sprite.position).applyMatrix4(camera.matrixWorldInverse).z);
      const inset=Math.min(.9,half+2*6/window.innerWidth);
      ndc.x=clamp(ndc.x,-1+inset,1-inset);
      p.sprite.position.copy(ndc.unproject(camera));
      p.sprite.material.opacity = fade*(tailLabel?smooth(.05,.116,age):1);
      if (fade <= 0) { removeHint(p); popups.splice(i, 1); }
    }

    if (!popups.length && spareHints.length && t-S.lastKey>3) discardHints();

    if (bubble) {
      const age = t - bubble.t0;
      const sprite=bubble.sprite;
      if(!cat.art.speechAnchor(sprite.position)){
        const ear=cat.ears[1].group;
        ear.localToWorld(sprite.position.set(0,.28,.02));
      }
      const depth=-tmp2.copy(sprite.position).applyMatrix4(camera.matrixWorldInverse).z;
      const proj=camera.projectionMatrix.elements;
      const halfH=innerHeight*.5,halfW=innerWidth*.5,pad=Math.max(1,innerWidth*.0075);
      const anchor=tmp.copy(sprite.position).project(camera);
      const ax=(1+anchor.x)*halfW,ay=(1-anchor.y)*halfH;
      const lineH=.46*proj[5]*halfH/depth;
      const idealH=lineH*bubble.height/132,plateRatio=1-26/bubble.height;
      // The paper border extends six CSS pixels beyond the projected skin.
      // At the smallest desk size, reserve the side of a tall hat for text.
      let gap=Math.max(7,lineH*.15);
      if(cat.hatVisible)gap=Math.min(gap,innerWidth*(cat.species==='dog'?.028:.04));
      let right=innerWidth-pad,bottom=ay-gap,plate=bottom;
      let hatLeft=right;
      const gear=link.phones ? scene.children.find(o=>o.visible && o.name==='musicHeadphones') :
        cat.head.children.find(o=>o.visible && o.userData.wearable);
      if(gear){
        gear.updateWorldMatrix(true,true);
        speechProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        headwearBox.setFromObject(gear).applyMatrix4(speechProjection);
        hatLeft=(1+headwearBox.min.x)*halfW-gap;
      }
      if(cat.species==='whalegirl'){
        let crestLeft=innerWidth,crestTop=innerHeight;
        // The pointer can sit beside the crest while the text clears the hair.
        bottom=ay;
        for(const mesh of cat.art.hitMeshes){
          const fins=mesh.name==='Crest fins';
          if(!mesh.visible || !mesh.isSkinnedMesh || (!fins && !mesh.name.startsWith('Hair')))continue;
          if(fins){
            crestLeft=Math.min(crestLeft,speechEdge(mesh,true));
            crestTop=Math.min(crestTop,speechEdge(mesh));
          }else plate=Math.min(plate,speechEdge(mesh)-gap);
        }
        // A sleeping head leaves plenty of room above the crest. Slide
        // the caption to its side only as the rising head narrows that gap.
        const above=crestTop-gap-pad,beside=(crestLeft-gap-pad)/bubble.aspect;
        const room=gear?beside:Math.max(beside,Math.min(idealH,above));
        right=Math.min(right,pad+room*bubble.aspect,hatLeft);
        if(!gear){
          const slide=smooth(0,1.17*idealH,beside-above)*(1-smooth(0,.574,lie));
          bottom=Math.min(bottom,mix(pad+Math.max(above,beside),bottom,slide));
        }
        // A hat pulls the pointer to one side, clear of the crown.
        if(gear)plate+=1;
      }else{
        faceBounds??=cat.art.angerScreenBounds?.();
        if(faceBounds){
          // Keep the pointer on the forehead while the plate fits above
          // both moving ears, including their size-dependent paper edge.
          const aboveCat=cat.species==='cat' && !gear && !turn;
          const paper=K.figurePaper(Math.min(innerWidth,innerHeight));
          const topGap=aboveCat ? Math.min(gap,paper+.84) : gap;
          plate=Math.min(plate,(1-faceBounds.top)*halfH-topGap);
          // The tip moves between sampled forehead points as the head lifts.
          bottom=Math.min(bottom,(1-(faceBounds.forehead??faceBounds.top))*halfH-gap-pad);
          // The head reaches the upper edge as the pet pivots. Reserve
          // the space beside the silhouette for the whole turn.
          const side=Math.min((1+faceBounds.left)*halfW-gap,hatLeft);
          const above=Math.min(bottom-pad,(plate-pad)/plateRatio);
          const readable=aboveCat ? idealH*.50 : idealH*.55;
          if(turn || gear || (above<readable && side-pad>above*bubble.aspect)){
            right=Math.min(right,side);
            plate=bottom=Math.max(idealH+pad,ay-gap);
            if(turn){
              // Use the space beside a raised tail before reducing the
              // type size. Bound both edges by the same clear rectangle.
              // The gap between sampled locks grows with screen scale.
              // Keep the same clearance without squeezing small captions.
              const margin=Math.min(gap,paper+clamp(halfW*.008,.78,2.1));
              const height=cat.art.speechTailRoom(pad+margin,bubble.aspect);
              if(height!=null){
                right=Math.min(right,pad+height*bubble.aspect);
                plate=bottom=Math.min(bottom,pad+height);
              }
            }
          }
        }
        // While the head rests on the paws the back can stand higher than the ears.
        if(lie>.1 && cat.art.fullFigure){
          const back=cat.art.hitMeshes.find(mesh=>mesh.name==='Torso');
          if(back)bottom=Math.min(bottom,speechEdge(back)-gap);
        }
      }
      if(angerMark.visible){
        // The sticker sits at eye depth while speech follows the crown.
        // Compare them in screen pixels and preserve the pointer's target.
        const z=-tmp2.copy(angerMark.position).applyMatrix4(camera.matrixWorldInverse).z;
        const center=tmp2.copy(angerMark.position).project(camera);
        const radius=.5*angerMark.scale.x*proj[0]*halfW/z;
        const left=(1+center.x)*halfW-radius-gap,top=(1-center.y)*halfH-radius-gap;
        // Leave short lines beside the sticker. A long caption can use the
        // whole width above it when that preserves a larger type size.
        if(left-pad<idealH*bubble.aspect && top-pad>(left-pad)/bubble.aspect)bottom=Math.min(bottom,top);
        else right=Math.min(right,left);
      }
      // Animate the preferred size before fitting the available space.
      // Only the last 26 texture pixels (the pointer) can sit between ears.
      const h=Math.max(1,Math.min(idealH*(.90+.10*smooth(0,.13,age)),
        (right-pad)/bubble.aspect,bottom-pad,(plate-pad)/plateRatio)),w=h*bubble.aspect;
      const x=clamp(ax+w*.16,pad+w/2,right-w/2);
      const y=Math.min(bottom,plate+(1-plateRatio)*h)-h/2;
      bubble.pointTo((ax-x)/w+.5);
      sprite.scale.set(w*depth/(proj[0]*halfW),h*depth/(proj[5]*halfH),1);
      sprite.position.copy(anchor.set(x/halfW-1,1-y/halfH,anchor.z).unproject(camera));
      bubble.sprite.material.opacity = 1 - smooth(bubble.dur - 0.3, bubble.dur, age);
      if (age > bubble.dur) clearSpeech();
      else S.busyUntil = Math.max(S.busyUntil, t + 0.3);
    }

    transient.tick(t);
    if (pet || popups.length || transient.active || cross > 0.02 || S.sleep > 0.02 && S.sleep < 0.98 || t - S.wakeAt < 0.7 || S.scene) {
      S.busyUntil = Math.max(S.busyUntil, t + 0.5);
    }
    if (opts.persist) life.tick();
  }

  function heart(t,size=.2) {
    const bounds=cat.art.angerScreenBounds?.();
    const origin=V();
    if(bounds){
      // The old head pivot lies inside the 3D forehead, especially at rest.
      origin.set(0,0,-bounds.depth).applyMatrix4(camera.projectionMatrix);
      origin.set(Math.max(-.90,bounds.left-.12),Math.min(.78,bounds.top-.09),origin.z).unproject(camera);
    }else{
      cat.head.getWorldPosition(origin);
      origin.x+=.4*(Math.random()-.5);
      origin.y+=.62;
      origin.z+=.15;
    }
    effect('heart',origin,1.3,size,V(.05,.35,0),44);
  }
  function endNag(result,t) {
    S.nag=null;
    const rested=result==='rested';
    S.workStart=Date.now()-(rested ? 0 : 60000*Math.max(0,TUNING.breakAfter-10));
    if (rested) { life.add('breaks'); heart(t); }
    else say(localized(result==='snooze' ?
      ['十分钟后再来找你。','Back in ten minutes.','10分後にまたね。','十分鐘後再來找你。','10분 후에 올게요.'] :
      ['想伸懒腰时叫我。','Let me know when you stretch.','伸びをするときに呼んでね。','想伸懶腰時叫我。','기지개 켤 때 불러 줘요.']),2.6);
  }

  function visibleHit(hit) {
    let item=hit.object;
    while (item && item.visible && item!==scene) item=item.parent;
    return item===scene;
  }
  // Preserve the public drag handle for the keyboard and mouse. Native
  // taps and preview strokes also need to distinguish them from the body.
  function hitTest(x,y,detailed=false) {
    if (!(x >= 0 && x < innerWidth && y >= 0 && y < innerHeight)) return 'none';
    if(welcome.hit(x,y))return 'welcome';
    ndc.set(2*x/innerWidth-1,1-2*y/innerHeight);
    ray.setFromCamera(ndc,edge.view);
    const head=ray.intersectObjects(cat.petMeshes,false).find(visibleHit);
    if(S.peek)return head && !/^(Tail|Fluke)/.test(head.object.name)?'peek':'none';
    const prop=ray.intersectObjects(K.shopItems.hitMeshes,false).find(visibleHit);
    const mug=!cup.carried && cup.group.visible && ray.intersectObject(cup.model,true).find(visibleHit);
    const surface=Math.min(head?.distance??Infinity,prop?.distance??Infinity,mug?.distance??Infinity);
    if (mug && mug.distance===surface) return 'cup';
    if (prop && prop.distance===surface) return prop.object.userData.hit;
    if (head) return cat.art.mesh ? cat.art.hitRegion(head) : 'pet';
    for (const group of [keyboard.hitMeshes,mouseProp.hitMeshes]) {
      if (ray.intersectObjects(group,false).some(visibleHit)) return detailed?'desk':'drag';
    }
    return 'none';
  }
  let unlocked=false,hovering=false,nextHint=0,hintTimer,unlockHint,lastTap;
  function updateThrough(){
    const over=!!(!links.blocked() && opts.through && !S.hidden && S.hit && S.hit!=='none' && !K.deskPreview);
    const opacity=clamp(Number(opts.opacity)||1,.3,1);
    renderer.domElement.style.opacity=opacity*(over && !unlocked ? opts.hoverOpacity??.45 : 1);
    if(over===hovering)return;
    hovering=over;
    clearTimeout(hintTimer);
    unlockHint?.remove();
    if(!over || (!unlocked && now()<nextHint))return;
    nextHint=now()+20;
    unlockHint??=document.createElement('div');
    unlockHint.id='through-hint';
    unlockHint.style.cssText='position:fixed;top:3%;left:50%;transform:translateX(-50%);padding:5px 10px;border-radius:20px;white-space:nowrap;background:#25232dee;color:white;font:500 clamp(10px,3.5vw,13px) system-ui;pointer-events:none';
    const key=macKeyboard?'⌥':'Alt';
    const labels=unlocked ?
      [`已解锁 · 松开 ${key} 恢复穿透`,`Unlocked · Release ${key} to pass through`,`操作中 · ${key} を放すと透過`,`已解鎖 · 鬆開 ${key} 恢復穿透`,`${key} 키를 놓으면 클릭 통과`] :
      [`按住 ${key} 暂时解锁`,`Hold ${key} to interact`,`${key} を押しながら操作`,`按住 ${key} 暫時解鎖`,`${key} 키를 눌러 잠시 잠금 해제`];
    unlockHint.textContent=localized(labels);
    document.body.append(unlockHint);
    hintTimer=setTimeout(()=>unlockHint.remove(),1800);
  }

  function stampType(){
    const press=K.shopItems.press;
    if(!press)return;
    const t=now(),x=press.getWorldPosition(tmp2).project(camera).x;
    press.userData.press();
    S.busyUntil=Math.max(S.busyUntil,t+1.4);
    if(!S.asleep && !S.lying && !S.scene && !S.act && !S.petting && !S.cross && !S.yawn && S.turnAt==null){
      S.act={kind:'tilt',t0:t,dur:1.26,side:x>0?-1:1,stamp:true};
    }
  }
  function tap(region,count){
    if(links.blocked() || S.hidden || shot || opts.through&&!unlocked)return;
    const t=now();
    if(region==='desk' && cat.art.fullFigure && S.cursor){
      const {x,y}=S.cursor;
      ndc.set(2*x/innerWidth-1,1-2*y/innerHeight);
      ray.setFromCamera(ndc,camera);
      if(ray.intersectObjects(mouseProp.hitMeshes,false).some(visibleHit)){
        if(!S.mouseDown){api.mouseButton(true);api.mouseButton(false);}
      }else if(ray.intersectObjects(keyboard.hitMeshes,false).some(visibleHit)){
        noteInput('desk');wake(t);
        const cap=keyboard.pick(ray);
        if(cap)tapCap(cap,t);
      }
      return;
    }
    if(S.peek){
      if(region==='peek' && K.dev)api.peek(null);
      return;
    }
    if(region==='mail'){
      if(K.shopItems.mail && opts.persist && life.checkPostcard())post({openWeekly:true});
      return;
    }
    if(region==='press')return stampType();
    if(region==='lamp'){
      K.shopItems?.toggleLamp();
      S.busyUntil=Math.max(S.busyUntil,t+.25);
      return;
    }
    if(region==='cup'){
      if(cup.carried || !cup.group.visible)return;
      if(S.cupFall || S.scene?.kind==='push'){
        if(S.scene?.kind==='push')endScene(t,true);
        S.cupFall=null; S.cupV=S.cupBackAt=0; S.cupIn=t;
        cup.group.position.copy(cup.home);cup.group.rotation.set(0,0,0);
      }else if(cat.art.fullFigure)K.requestCare('water');
      else if(hasFloorPose()){wake(t);startScene('drink',t);}
      else {wake(t);startScene('push',t);}
      return;
    }
    if(!['drag','pet'].includes(region) || atTable() || (S.nag && !cat.art.fullFigure) || S.cross)return;
    const {x=innerWidth/2,y=innerHeight/2}=S.cursor||{};
    // Cocoa supplies the system click count. A Windows mouse hook only
    // supplies button transitions, so also check time and cursor slop.
    const twice=count===2 || (count==null && lastTap?.region===region &&
      t-lastTap.t<.45 && Math.hypot(x-lastTap.x,y-lastTap.y)<6);
    lastTap=twice?null:{region,t,x,y};
    if(region==='pet'){
      // Respect the personality's blink-back probability. Respond to the
      // double tap immediately, then let affection() choose blink or glance.
      if(twice){heart(t,.14);S.blinkAskAt=t+.45;}
      return;
    }
    noteInput('tap');wake(t);S.mouseInterrupted=true;
    S.act={kind:twice?'slowBlink':'tilt',t0:t,dur:twice?1.4:1.25,side:x<innerWidth/2?-1:1};
    if(twice){S.blinkAskAt=0;heart(t);}
  }
  function withoutHints(draw) {
    const hidden=[];
    for (const hint of popups) {
      if (hint.sprite.visible) { hidden.push(hint.sprite); hint.sprite.visible=false; }
    }
    try { return draw(); }
    finally { for (const sprite of hidden) sprite.visible=true; }
  }
  const recorder = K.createSceneRecorder({state:S,clock:now,name:photoName,hideHints:withoutHints,
    notify:post,saved:()=>say(localized(['动图拍好啦。','GIF ready!','GIFができたよ。','動圖拍好啦。','GIF 완성!']),1.6)});
  const {stamp} = recorder;
  function startPhoto() {
    if(shot||!pendingPhotos.length)return;
    restoreBacking();
    const pose=pendingPhotos.shift(),duration=pose==='board'?2.4:pose==='sleeping'&&hasFloorPose()?3.9:pose==='sleeping'?1.3:.68;
    api.releaseInputs(); api.test(pose);
    links.hideMusic();
    shot={pose,ready:now()+duration};

    if(!K.deskPreview) requestNextFrame();
  }
  function finishPhoto(t) {
    if(!shot || t<shot.ready || cat.art.pending)return;
    const pose=shot.pose;
    if((pose==='board'||pose==='sleeping')&&cat.art.prepareRest())return;
    const visible=popups.map(p=>p.sprite.visible);
    try {
      popups.forEach(p=>p.sprite.visible=false);renderer.render(scene,camera);
      const base64=renderer.domElement.toDataURL('image/png').split(',')[1];
      post({saveFile:{name:photoName()+'-'+pose+'-'+stamp()+'.png',base64}});
    } finally {popups.forEach((p,i)=>p.sprite.visible=visible[i]);shot=null;}
    startPhoto();clearWhenHidden();
  }
  let backingTimer=0,bufferParked=false;
  function clearWhenHidden(){
    clearTimeout(backingTimer);
    if(!S.hidden)return;
    backingTimer=setTimeout(()=>{
      if(!S.hidden||shot||S.rec||performance.now()<S.obsUntil)return;
      renderer.setSize(1,1,false);renderer.clear();bufferParked=true;
    },1100);
  }
  function restoreBacking(){
    if(bufferParked){K.resize();bufferParked=false;}
    clearWhenHidden();
  }
  let last=now(), raf=0, delay=0, peekDue=null;
  const peekInterval=1/15;
  function requestNextFrame() {
    // A parked pet already has a deadline. Inputs must not replace its
    // timer with a stream of display-rate callbacks. Leaving, recording
    // and photos still request their first frame immediately.
    if(delay && peekDue!==null && edge.parked && !S.rec && !shot)return;
    if(delay){clearTimeout(delay);delay=0;}
    if(!raf && (!S.hidden||shot)) raf=requestAnimationFrame(loop);
  }
  function schedulePeek(t){
    // Match the gate's 1 ms tolerance. An earlier wake-up would often
    // consume two display callbacks per presentation on 120+ Hz panels.
    const wait=(peekDue-t)*1000-1;
    if(wait<=1)requestNextFrame();
    else delay=setTimeout(()=>{delay=0;requestNextFrame();},wait);
  }
  function loop() {
    raf=0;
    if (frozen!==null || S.hidden && !shot) return;
    const t=now(),elapsed=t-last;
    const parked=edge.parked && !S.rec && !shot;
    if(parked){
      // Wake shortly before each 15 Hz presentation. Anchor to the
      // previous deadline, so a late refresh does not accumulate drift.
      peekDue??=last+peekInterval;
      if(t+.001<peekDue){schedulePeek(t);return;}
      peekDue=(t-peekDue>.03?t:peekDue)+peekInterval;
      schedulePeek(t);
    }else{
      peekDue=null;
      const active=t<S.busyUntil || edge.moving || !!S.rec || !!shot;
      if(active)requestNextFrame();
      else delay=setTimeout(requestNextFrame,opts.powerSave ? 145 : S.asleep ? 150 : 82);
      const activeRate=opts.powerSave ? 18 : opts.groupSize>2 ? 24 : 32;
      const rate=active ? activeRate : opts.powerSave ? 8 : S.asleep ? 10 : 18;
      if(!S.rec && elapsed+.001<1/rate)return;
    }
    // The native fps counter counts presentations, not early wake-ups.
    S.ticks=(S.ticks||0)+1;
    last=t;
    update(t,clamp(elapsed,0,.1));
    edge.draw();
    finishPhoto(t);
    if (S.rec) recorder.frame(t);
    if (S.cursor) updateHit(true);
  }
  function updateHit(report) {
    const next=hitTest(S.cursor.x,S.cursor.y,true);
    if (S.hit===next) return;
    S.hit=next;
    updateThrough();
    if (report) post({hit:next});
  }

  const TESTS = {
    turnaround:t=>{if(cat.art.fullFigure){wake(t);S.turnAt=t;S.nextAct=t+10;S.busyUntil=t+8.3;}},
    friendtyping: t => {
      if (tapAlong(t) && frozen===null && !K.deskPreview) requestNextFrame();
    },
    oops: t => {
      if (K.deskPreview && cat.art.mesh && !usingController(t) && tapAlong(t,true)) return;
      wake(t);S.act={kind:'oops',t0:t,dur:1.4,side:1};
    },
    sitting: t => { wake(t); S.busyUntil=t+2; },
    squint: t => { wake(t); S.act={kind:'squint',t0:t,dur:2,side:1}; },
    sleeping: () => api.sleepNow(),
    ...Object.fromEntries(['resting','sidelying','drink','snack','chew'].map(kind=>[kind,t=>{
      if(hasFloorPose()){wake(t);startScene(kind,t);}
    }])),
    krill: t => {if(life.canServe('krill')){wake(t);startScene('snack',t,{food:'krill'});}},
    stretch: t => {wake(t); startScene('stretch',t);},
    ...Object.fromEntries(Object.entries({tilt:1.8,look:2.2,ear:.4,slowBlink:1.4,tail:1}).map(([kind,dur])=>
      [kind,t=>{wake(t);S.act={kind,t0:t,dur,side:1};}])),
    swat: t=>{wake(t);startScene('swat',t,{paw:'R'});},
    groom: t => {wake(t); S.act={kind:'groom',t0:t,dur:3,side:1};},
    smash: t=>{wake(t);S.boardSlam=t;},
    annoy: t => {wake(t);S.annoy=1;S.lastPoke=t;angry(t);},
    bubble: t => {wake(t);speak('idle',3.2);S.nextChatter=t+45;},
    voice: () => {if(opts.persist && !K.deskPreview)sound.voice(cat.species,opts.keyVolume??.45);},
    curious: () => api.curiousNow(3),
    push: t => {
      wake(t); S.cupFall = null; S.cupBackAt = 0; S.cupV = 0; cup.group.position.copy(cup.home); cup.group.rotation.set(0, 0, 0); S.cupIn = 0;
      startScene('push', t, {showCup:true});
    },
    board:()=>{api.sleepNow();if(P.lie.x<.05)S.lieAt='board';S.sleepPose='board';},
    yawn: when=>{S.yawnAt=when;},
    nag: t => { wake(t); rhythm.startBreak(t); },
    nudge: when=>{wake(when);startScene('nudge',when);},
    knead: t => {
      wake(t);api.pet(true,innerWidth/2);
      if(cat.art.fullFigure)S.kneadDemo=true;
      else S.petStart=t-TUNING.purrAfter-1;
      if(!K.deskPreview)setTimeout(()=>api.pet(false),5000);
    },
  };

  const api = {
    setSecureInput:links.setSecureInput,setMusic:links.setMusic,setAgent:links.setAgent,
    startOnboarding(value) {
      welcome.start(value);
      if(welcome.active){wake(now());S.nextChatter=now()+31;}
    },
    inputPermission:welcome.inputPermission,
    readWeekly(){
      if(life.readWeekly())S.busyUntil=Math.max(S.busyUntil,now()+.5);
    },
    peek(side){
      if(welcome.active || !edge.set(side))return;
      api.releaseInputs();
      if(side){links.hideMusic();leaveDemo(now());}
      else wake(now());
      if(frozen===null)requestNextFrame();
    },
    gamepad(bits,lx,ly,rx,ry){
      if(S.peek || links.blocked())return;
      if(shot)return;
      if((!TUNING.gamepadOn && opts.deskKit?.controller!=='gamepad') || (S.hidden && !(performance.now()<S.obsUntil)))return;
      const t=now();K.gamepad.input(bits,lx,ly,rx,ry,t);if(K.gamepad.active(t)){noteInput('gamepad');wake(t);}
    },
    visible(show) {
      // The hidden view receives no desktop input. Don't count that gap as
      // inactivity or disturb an existing nap on a visibility notification.
      if (show && S.hidden && !S.asleep && cat.art.fullFigure) S.lastInput=now();
      S.hidden=!show;
      if(S.hidden)links.hideMusic();
      updateThrough();
      if(!show){
        nextDemo=null;
        cancelServing();K.shopItems?.clearUse();
        stopTurn(true);clearWhenHidden();this.releaseInputs();sound.purr(0,0);discardHints();renderer.renderLists.dispose();if(!shot){clearTimeout(delay);cancelAnimationFrame(raf);delay=raf=0;}}
      else {life.checkPostcard();restoreBacking();last=now();S.busyUntil=last+.5;requestNextFrame();}
    },
    key(code,down,capturedMs,demonstration=false) {
      if(links.blocked())return;
      if(S.hidden&&!(performance.now()<S.obsUntil))return;
      if(welcome.naming)return;
      if(shot || S.peek){if(down)noteInput('key');return;}
      if(down && !demonstration && welcome.active)welcome.key();
      // The desk faces the pet, so the typist's left is on screen right.
      if(opts.inputMode==='rhythm')code=keyboard.rhythmKey(keyboard.leftHand(code)?'R':'L').code;
      key(code,down,capturedMs,demonstration);
    },
    mouseMove(dx, dy) {
      if(S.peek || links.blocked())return;
      if(shot||(S.hidden&&!(performance.now()<S.obsUntil)))return;
      const t = now();
      if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
      if(K.shopItems?.solo)K.shopItems.clearUse();
      if(cat.art.fullFigure && !S.mouseDown && (atTable() || serving)){
        // Moving away from the shop doesn't dismiss a bowl. Small mouse
        // movements guide the feather; a button press returns to desk work.
        K.shopItems.guide(dx,dy);
        return;
      }
      S.lastMouse = t;S.mouseReleased=false;S.mouseInterrupted=false;
      // Distance travelled, for the pointer speed that makes the cat curious.
      S.moves.push([t, Math.hypot(dx, dy)]);
      const gain=.00072*TUNING.mouseGain/100*(TUNING.catMouse?-1:1);
      mouseProp.slide(dx*gain, dy*gain);
      noteInput('mouse');
      wake(t,true);
    },
    wheel(direction=1) {
      if(S.peek || links.blocked())return;
      if(shot || !direction || (S.hidden && !(performance.now()<S.obsUntil)))return;
      const t=now();
      if(cat.art.fullFigure)K.shopItems.clearUse();
      if(opts.role!=='keys'){mouseProp.scroll(direction);K.deskOrnament.wheel(direction);S.lastMouse=t;S.mouseReleased=false;S.mouseInterrupted=false;}
      noteInput('mouse');wake(t,true);
    },
    mouseButton(down, button=0) {
      if(S.peek || links.blocked())return;
      if(down && (shot || (S.hidden && !(performance.now()<S.obsUntil))))return;
      if(down===mouseButtons.has(button))return;
      if(down)mouseButtons.add(button);else mouseButtons.delete(button);
      const t=now();
      S.mouseDown=mouseButtons.size>0 && opts.role!=='keys';
      S.lastMouse=t;S.mouseInterrupted=false;
      S.mouseReleased=!down&&!mouseButtons.size;
      if(opts.role!=='keys')mouseProp.button(down,button);
      if(down && opts.role!=='keys')K.deskOrnament.click();
      if(down)noteInput('mouseButton');
      if(down || !atTable() && !serving)wake(t,down);
      else S.mouseInterrupted=true;
    },
    // Canvas CSS pixels; may lie outside the canvas so the eyes keep following the pointer.
    cursor(x,y) {
      if(links.blocked())return;
      if (shot || !Number.isFinite(x) || !Number.isFinite(y)) return;
      const t=now(), prior=S.cursor;
      if (!prior || Math.abs(x-prior.x)+Math.abs(y-prior.y)>3) S.cursorSeen=t;
      S.cursor={x,y};
      if(S.petting)S.petX=petOffset(x);
      S.busyUntil=Math.max(S.busyUntil,t+.6);
    },
    tap,
    unlock(held){
      if(unlocked===!!held)return;
      unlocked=!!held;
      hovering=false;
      unlockHint?.remove();
      updateThrough();
    },
    pet(pressed,x) {
      if(S.peek || links.blocked())return;
      if (shot || (!pressed && !S.petting)) return;
      const t=now(),start=!!pressed && !S.petting;
      S.petting=!!pressed;
      if (!pressed) {
        // Moving to the cheek may still be inside the mouse linger window.
        // Only a held button or a new input should resume that reach.
        if(!S.mouseDown && mousing(t))S.mouseInterrupted=true;
        const stroked=S.petStart>=0 && t-S.petStart>=.55;
        if(stroked && cat.art.fullFigure && !S.petRefused && !S.cross)encounters.answer(t,'slowBlink');
        if(stroked && !S.petRefused && !S.cross && !K.deskPreview && opts.persist && !bubble && !S.pomo && t>=(S.nextPetLine||0)){
          speak('pet',2.35);
          S.nextPetLine=t+30;
          S.nextChatter=Math.max(S.nextChatter,t+30);
        }
        S.petStart=-1;S.kneadDemo=false;
        if(S.petRefused)S.petUntil=0;
        else if(S.rub>0)S.petUntil=Math.max(S.petUntil,t+.25);
        S.petRefused=false;
        return;
      }
      if (start || S.petStart<0) {
        S.petStart=t;
        if(!cat.art.eyeCenter(tmp2))cat.head.getWorldPosition(tmp2);
        S.petCenterX=screen(tmp2,tmp2).x;
      }
      S.petUntil=t+.65;
      S.petX=Number.isFinite(x) ? petOffset(x) : 0;
      if (start) {
        S.petRefused=S.cross;
        noteInput('pet');
        life.add('pets');
        if(welcome.active)welcome.pet();
        if (S.lastPetDown>t-.45) S.blinkAskAt=t+1;
        S.lastPetDown=t;
        if (S.nag) endNag('snooze',t);
      }
      wake(t);
    },
    options(o) {
      if(cat.art.disposed)return;
      if(Object.keys(o).some(k=>k in cat.look && cat.look[k]!==o[k]))stopTurn(true);
      if('coat' in o && cat.look.coat!==o.coat){nextDemo=null;endKeyGesture(now());}
      const previousMode=opts.inputMode;
      const wasPomo = opts.pomodoro, oldWardrobe=opts.wardrobe, oldSpecies=cat.species, oldCoat=opts.coat;
      if ('role' in o && opts.role !== o.role) clearKeys();
      Object.assign(opts, o);
      links.preferences(previousMode);
      if('secureInput' in o)links.setSecureInput(o.secureInput);
      if('language' in o || 'systemLanguage' in o)mouseProp.setLanguage(petLanguage());
      K.updateGreeting?.(opts);
      if('shopDecor' in o)K.shopItems?.decor(o.shopDecor);
      if(!hintsEnabled()){forgetHints();discardHints();}
      if('groupSize' in o||'powerSave' in o){const ratio=Math.min(opts.powerSave?1:opts.groupSize>2?1.25:1.5,window.devicePixelRatio||1);
        if(renderer.getPixelRatio()!==ratio){renderer.setPixelRatio(ratio);K.resize();}}
      // `tune` holds only the settings that differ from the defaults, so start from those.
      if (o.tune) {
        const wasOn=TUNING.annoyOn;
        for (const it of TUNING_SCHEMA) TUNING[it.key] = it.key in o.tune ? o.tune[it.key] : it.def;
        S.quickTemper=activePersonality(TUNING)===quickTemper;
        if(S.quickTemper)TUNING.calmRate=quickTemper.values.calmRate;
        if(wasOn&&!TUNING.annoyOn){
          if(S.cross&&bubble?.reason===S.angerReason)clearSpeech();
          S.cross=false;S.annoy=0;S.angerReady=-100;
        }
      }
      updateThrough();
      if('deskKit' in o){
        opts.deskKit=DeskStudio.clean(o.deskKit);
        if(keyboard.layout!==(opts.deskKit.layout||'auto') || opts.deskKit.controller==='gamepad'){
          discardHints();
          clearKeys();
          Object.assign(tailTap,{key:null,down:false,reach:0,from:0});
        }
        keyboard.setKit(opts.deskKit);K.setClockImage(opts.deskKit.clockImage);
      }
      if('coat' in o && o.coat!==cat.look.coat){
        cancelServing();K.shopItems?.clearUse();
      }
      cat.setLook(Object.fromEntries(Object.entries(o).filter(([k]) => k in cat.look)));
      keyboard.group.visible = opts.role !== 'mouse';
      if(oldSpecies!==cat.species&&!S.scene&&!S.act&&!S.lying&&!S.petting){
        const t=now();
        for(const paw of Object.values(paws)){
          if(paw.down||paw.key||paw.side<0&&mousing(t))continue;
          restPaw(paw,paw.pos);paw.last.copy(paw.pos);paw.spring.set(paw.pos);
        }
      }
      life.setPersist(opts.persist);
      const types=opts.persist ? life.mem.wardrobe.deskGlyphs : PetRewards.collected(opts.deskGlyphs).slice(0,3);
      K.shopItems.types(types,petLanguage());
      mouseProp.setVisible(opts.role!=='keys');
      if (!opts.pomodoro) S.pomo=null;
      else if (!wasPomo) S.pomo={until:Date.now()+60000*TUNING.pomoFocus,phase:'focus',goal:opts.focusGoal};
      applyOutfit();
      if(!opts.persist || oldCoat!==opts.coat || oldSpecies!==cat.species || links.blocked() || S.pomo)voice.clear();
      if(!opts.musicEnabled || !opts.musicPhones)voice.forget('phones');
      if(!K.deskPreview && opts.persist && ('wardrobe' in o || 'musicHeadphones' in o)){
        const torso=cat.outfit.slots?.torso?.id;
        const phones=life.resolveHeadphones(opts.musicHeadphones,opts.wardrobeOwned);
        if(previousLook && previousLook.coat===opts.coat && !S.pomo && !links.blocked() && !S.asleep && !S.hidden){
          if(torso!==previousLook.torso){
            if(torso)voice.remember('clothes',now());
            else voice.forget('clothes');
          }
          if(phones!==previousLook.phones && opts.musicEnabled && opts.musicPhones)voice.remember('phones',now());
        }
        previousLook={coat:opts.coat,torso,phones};
      }
      if (oldWardrobe!==opts.wardrobe && opts.persist) api.wardrobe('refresh');
      S.busyUntil=Math.max(S.busyUntil,now()+1);
    },
    memory(snapshot) {
      if(cat.art.disposed)return;
      const profile=life.load(snapshot),elapsedHours=(Date.now()-profile.lastSeen)/3600000;
      if (elapsedHours>48) {
        S.sulkPet=0;
        S.sulkUntil=now()+40;
        setTimeout(()=>{if(!S.hidden && !S.asleep && !S.pomo && !bubble && !welcome.active && !links.active())speak('return',2);},1200);
      } else if (elapsedHours>3) S.greetPending=true;
      life.checkPostcard();
      applyOutfit();
    },
    saveMemory:()=>life.tick(true),
    wardrobe(action='refresh') {
      const state=life.shop(action,opts.wardrobe);
      if(state){
        K.shopItems.types(state.deskGlyphs,petLanguage());
        if(action.startsWith('buy:'))applyOutfit();
        if(serving?.consume)state.serving=serving.id;
        if(life.mem.petName)state.petName=life.mem.petName;
        post({shopState:state});
      }
    },
    preview(id) {
      if(cat.art.pending){cat.art.pending.then(()=>api.preview(id));return;}
      restoreBacking();
      const canvas=renderer.domElement,image=document.createElement('canvas');
      image.width=image.height=128;
      const head=screen(cat.head.getWorldPosition(tmp2),V()),box=cat.art.screenBounds();
      const size=box?Math.max(box.right-box.left,box.bottom-box.top)*1.12:innerWidth*.43,ratio=canvas.width/innerWidth;
      const left=box?(box.right+box.left-size)*.5:head.x-size*.5;
      const top=box?(box.bottom+box.top-size)*.5:head.y-size*.56;
      const hadHints=popups.map(h=>h.sprite.visible);
      try {
        popups.forEach(h=>h.sprite.visible=false);renderer.render(scene,camera);
        image.getContext('2d').drawImage(canvas,left*ratio,top*ratio,size*ratio,size*ratio,0,0,128,128);
        post({catPreview:{id,image:image.toDataURL('image/png')}});
      } finally {popups.forEach((h,i)=>h.sprite.visible=hadHints[i]);}
    },
    captureOBS() {
      restoreBacking();
      links.hideMusic();
      S.obsUntil=performance.now()+800;
      if(S.hidden){const t=now();update(t,Math.min(.1,Math.max(0,t-last)));last=t;}
      const visible=popups.map(h=>h.sprite.visible);
      try{
        popups.forEach(h=>h.sprite.visible=false);renderer.render(scene,camera);
        post({obsFrame:renderer.domElement.toDataURL('image/png')});
      }finally{
        popups.forEach((h,i)=>h.sprite.visible=visible[i]);
        if(!S.hidden)renderer.render(scene,camera);
      }
    },
    exportMemory() { post({ profileMemory: life.mem }); },
    mergeMemory(saved) { life.merge(saved); life.checkPostcard();applyOutfit(); },
    // A transparent PNG of the cat as it is right now, for the 今日小结 card.
    portrait() {
      if(cat.art.pending){cat.art.pending.then(()=>api.portrait());return;}
      restoreBacking();
      for(const p of popups)p.sprite.visible=false;
      renderer.render(scene, camera);
      for(const p of popups)p.sprite.visible=true;
      post({ portrait: renderer.domElement.toDataURL('image/png') });
    },
    photo(pose) {
      if(!['sitting','squint','sleeping','yawn','annoy','curious','board'].includes(pose)) return;
      pendingPhotos.push(pose);startPhoto();
    },
    releaseInputs() {
      mouseAfterRise=false;
      S.typingBeats.length=0;S.fastSince=null;S.typingSince=undefined;S.lastMash=-100;
      clearKeys(); S.mods.clear(); modifiers.clear(); mouseButtons.clear();
      S.mouseDown=false;mouseProp.clearFeedback();
      S.petting=false; S.petStart=-1; S.kneadDemo=false; S.petUntil=0; S.petRefused=false; keyboard.releaseAll(); K.gamepad.release();
    },
    record(seconds = 3) { links.hideMusic(); recorder.start(seconds); },
    friend(x,y) { S.friend=Number.isFinite(x) && Number.isFinite(y) ? {x,y} : null; },
    friendEvent:encounters.receive,
    test(name) {
      if(S.peek || links.blocked())return;
      const t=now();
      const full=cat.art.fullFigure && cat.art.mesh;
      // A remote typing pulse may play on an idle desk. Never queue one
      // behind local work or interrupt another gesture to answer it.
      if(name==='friendtyping' && (!full || opts.role==='mouse' || usingController(t) ||
         !K.deskPreview && (S.hidden || S.asleep || S.nag || S.scene || S.act || S.turnAt!=null || returning() ||
           S.petting || serving || K.shopItems?.playing || shot || nextDemo ||
           t-Math.max(S.lastUserKey,S.lastKeyUp,S.lastMouse)<.52)))return;
      nextDemo=null;
      if(full && !K.deskPreview && (S.turnAt!=null || returning()) &&
         (Object.hasOwn(TESTS,name) || cat.art.gestureDuration(name)) && name!=='voice'){
        leaveDemo(t,name==='sitting');
        if(name==='sitting')return;
        if(returning()){
          nextDemo=name;
          return;
        }
      }
      if(typeof name==='string' && name.startsWith('inkpaw') && cat.art.fullFigure){
        const duration=cat.art.gestureDuration(name);
        if(!duration && !cat.art.pending)return;
        stopTurn();wake(t);
        const act={kind:name,t0:t,dur:duration||3};
        S.act=act;
        if(!duration)cat.art.pending.then(()=>{
          if(S.act!==act)return;
          act.dur=cat.art.gestureDuration(name)||0;
          act.t0=now();S.busyUntil=act.t0+act.dur;
        });
        return;
      }
      const run=Object.hasOwn(TESTS,name) && TESTS[name];
      if(run){stopTurn();run(t);S.busyUntil=Math.max(S.busyUntil,t+3);}
    },
    sleepNow() {
      if(S.peek || links.blocked())return;
      endKeyGesture(now());
      cancelServing();K.shopItems?.clearUse();stopTurn();
      if(cat.art.gestureDuration?.(S.act?.kind))S.act=null;
      if(S.scene)endScene(now(),true);
      links.hideMusic();
      S.sleepPose='loaf';S.asleep=true;S.lastInput=now()-opts.sleepAfter;S.lastKeyUp=S.lastInput;
    },
    annoyNow() { TESTS.annoy(now()); },
    curiousNow(seconds = 3) { const t = now(); S.curiousUntil = t + seconds; S.busyUntil = t + seconds + 1; wake(t); },
    reset() {
      nextDemo=null;lastTap=null;voice.clear();
      cancelServing();S.dressAt=null;K.shopItems?.clearUse();
      mouseProp.resetTravel();
      S.mouseDown = false; S.lastMouse = -100; S.mouseReleased = false; S.lastUserKey = -100; S.lastKey = -100; S.petting = false; S.kneadDemo=false; S.petUntil = 0;
      stopTurn(true);
      S.asleep = false; S.sleep = 0; S.lastInput = now(); S.lastKeyUp = -Infinity; S.busyUntil = now() + 2;
      S.strokes = []; S.typingBeats=[]; S.fastSince=null; S.lastMash=-100; S.excite = 0; S.act = null; S.nextAct = now() + 4;
      S.annoy = 0; S.cross = false; S.crossSince=-100; S.angerReason=null; S.angerReady=-100; rhythm.scheduleChatter(now(),true); S.nextPointerLine=S.nextPetLine=S.treatUntil=0; S.petStart = -1; S.petRefused=false; S.rub=S.rubLean=S.rubLift=0; S.rubSide=1; S.thumpLift = 0;
      S.moves = []; S.mouseSpeed = 0; S.curiousUntil = -100;
      S.scene = null; encounters.reset();S.nextPush = 0; S.cupIn = 0; S.yawn = null; S.yawnAt = 0; S.stretchUntil = 0; S.sleepPose = 'loaf';
      S.purr = 0; S.blinkAskAt = 0; S.nag = null; S.sulkUntil = 0; S.cupFall = null; S.cupBackAt = 0; S.cupV = 0;
      S.workStart = Date.now(); S.keysQuietSince = now();
      transient.reset();
      if (bubble) clearSpeech();
      if(cup.carried)cat.art.resetMotion();
      cup.refill();
      cup.group.position.copy(cup.home); cup.group.rotation.set(0, 0, 0);
      Object.assign(S,{stop:null,play:null,nextPlay:0,lying:null,dream:null,boardSlam:null});
      discardHints();
      api.releaseInputs();
      for (const [name,spring] of Object.entries(P)) spring.set(name==='pitch' ? -.28 : 0);
      for (const arm of Object.values(paws)) Object.assign(arm,{key:null,t0:-100,down:false});
      Object.assign(tailTap,tailRest,{from:0});
    },
    hitTest,
    state: S,
  };

  function applyOutfit() {
    const chosen=life.resolveWardrobe(opts.wardrobe,opts.wardrobeOwned);
    const selection=chosen==='auto' ? opts.outfit || 'auto' : chosen;
    if (cat.setOutfit(selection,opts.festival ? life.festival() : null)) {
      if(cat.art.fullFigure && cat.art.mesh && !S.asleep && !S.lying && !atTable()){
        const t=now();
        S.dressAt=t;S.nextAct=Math.max(S.nextAct,t+1.35);S.busyUntil=Math.max(S.busyUntil,t+1.35);
      }
    }
  }
  if (K.deskPreview) {
    // The child owns a virtual clock. No global input entry points, native bridge, photo
    // actions, periodic wardrobe checks or desktop animation loop are installed here.
    frozen = now();
    window.startDeskPreview({
      look(appearance) {
        const sound = !!appearance.sound || document.documentElement.hasAttribute('data-site-preview');
        api.options({...appearance, persist:false, sound, keySound:'off', musicEnabled:true, pomodoro:!!appearance.pomodoro, role:'both'});
      },
      agent(state,immediate){api.setAgent({state,immediate});},
      music(playing,immediate=false,demo=false) {
        if(!playing || !demo)return api.setMusic({playing,immediate});
        const verses=[
          ['风把月光吹进窗','Moonlight drifts through the window','窓辺に月のひかり','風把月光吹進窗','달빛이 창가에 내려요'],
          ['纸上开出一朵云','A cloud blooms on the page','紙に雲が咲く','紙上開出一朵雲','종이 위에 구름이 피고'],
          ['小爪轻轻和着拍','Little paws keep time','小さな足でリズムを刻む','小爪輕輕和著拍','작은 발로 박자를 맞춰요']
        ];
        api.setMusic({playing,title:localized(['月光小调','Moonlight Song','月夜の歌','月光小調','달빛 노래']),
          lines:verses.map((v,i)=>({t:i*2.3,text:localized(v)}))});
      },
      key(code, down, demonstration=true) {
        if(opts.deskKit?.controller==='gamepad')api.gamepad(down?({KeyF:16384,KeyJ:4096,Space:8192}[code]||0):0,0,0,0,0);
        else api.key(code,down,undefined,demonstration);
      },
      pet(down,x=innerWidth*.5) { api.pet(down,x); },
      target(x,y) { return hitTest(x,y,true); },
      toggleLamp() { K.shopItems.toggleLamp(); },
      stampType,
      pointer(x,y,dx,dy) { api.cursor(x,y); api.mouseMove(dx,dy); },
      curious() { api.curiousNow(1.5); },
      mouseButton(down) { api.mouseButton(down,0); },
      canDemo(name) { return Object.hasOwn(TESTS,name) && name!=='voice'; },
      reaction(name,id) {
        if((typeof name==='string' && name.startsWith('inkpaw'))||Object.hasOwn(TESTS,name) && name!=='voice')api.test(name);
        if((name==='feed'||name==='play') && typeof id==='string'){
          if(cat.art.fullFigure && cat.art.mesh){
            // Identical choreography in both windows. A trial has no
            // inventory callback and cannot consume a purchased portion.
            K.requestCare(id);
            return;
          }
          K.reactToItem((name==='feed'?'food':'play')+':'+id);
          if(name!=='feed'||!hasFloorPose())K.shopItems?.use(id);
        }
      },
      releaseDemo(returnToSeat=false){
        if(!cat.art.fullFigure || !cat.art.mesh)return false;
        leaveDemo(frozen,returnToSeat);
        return true;
      },
      returning,
      clearDemo() {
        api.reset();
        // A new selection owns the next draw. Drop the previous demo's gaze,
        // hand targets and settling velocities without flashing a seated frame.
        Object.assign(S,{friendTapUntil:-100,cursor:null,cursorSeen:-100,mouseInterrupted:false,
          lieAt:'board',wakeAt:-100,lastPetDown:-100,lastPaw:'R',thumpPhase:0,twitch:null,
          nextTwitch:frozen+3,nextBlink:frozen+3,lean:0,nextLean:frozen+6});
        for(const paw of Object.values(paws)){
          restPaw(paw,paw.pos);
          paw.spring.set(paw.pos);
          paw.from.copy(paw.pos);paw.last.copy(paw.pos);
          paw.limp=paw.aim.k=paw.elbow.k=0;
          paw.onMouse=false;
        }
        cat.art.resetMotion?.();
      },
      release() { api.releaseInputs(); },
      advance(dt,demoActive) {
        frozen += dt;
        update(frozen,dt,demoActive);
        // These are contact stamps on this same simulation clock. The
        // physical input time can precede a reach by several frames.
        return tailTap.landAt===frozen || paws.L.contactAt===frozen || paws.R.contactAt===frozen;
      },
      render() { renderer.render(scene,camera); },
      dispose() { cat.art.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
    });
    return;
  }
  window.cat = api;
  life.onShopChange=()=>window.cat.wardrobe('refresh');
  setInterval(()=>{applyOutfit();life.checkPostcard();},60e3);

  if (K.dev) {
    window.cat.inspect = () => ({
      peek:{moving:edge.moving,parked:edge.parked},
      links:links.status,smash:S.boardSlam,speech:bubble?.text||null,angerMark:angerMark.visible,
      paws:Object.fromEntries(Object.entries(paws).map(([name,p])=>[name,{key:p.key?.code,down:p.down,onMouse:!!p.onMouse,position:p.pos.toArray()}])),
      hints:popups.map(p=>({key:p.key.code,screen:screen(p.sprite.position,V()).toArray(),origin:screen(p.sprite.userData.base,V()).toArray(),width:p.sprite.scale.x})),
      tailKey:tailTap.key?.code,tailReach:tailTap.reach,ear:P.ears.x,thump:S.thumpLift,
      pupils:cat.eyes.map(e=>e.pupil.scale.x),gaze:[P.yaw.x,P.pitch.x,P.gazeX.x],sleep:S.sleep,
      front:mouseProp.top(V()).toArray(),outfit:cat.outfit.kind,purr:S.purr,cross:S.cross,asleep:S.asleep,
      pose:S.scene?.kind||S.act?.kind,copy:!!S.clip,blink:S.blinkAskAt,cupFall:!!S.cupFall,
      clock:badge.visible,second:S.friend,draws:renderer.info.render.calls
    });
    api.freeze=()=>{
      last=performance.now()*.001;
      frozen=last;
    };
    // A 30 Hz desktop step and two 60 Hz samples move the springs
    // differently. Let the review harness exercise both clocks directly.
    api.step=(seconds,hz=60)=>{
      const dt=1/clamp(hz,10,240),frames=Math.max(0,Math.round(seconds/dt));
      for (let frame=0;frame<frames;frame++) {
        frozen+=dt;
        last=frozen;
        update(frozen,dt);
        finishPhoto(frozen);
        if (S.rec) recorder.frame(frozen);
      }
      edge.draw();
      if (S.cursor) updateHit(false);
      return 1;
    };
    for (const event of ['keydown','keyup']) addEventListener(event,e=>{
      if (event==='keyup' || !e.repeat) api.key(e.code,event==='keydown');
    });
  }
  if (K.devPointer) {
    // The standalone scene has no native host. Match its tap slop and
    // stroke lifetime without trying to reposition a browser window.
    let press=null;
    function finishPress(e){
      if(!press)return;
      const {x,y,region,moved,held}=press;
      press=null;
      if(region==='pet')api.pet(false);
      if(e && !moved && Math.hypot(x-e.clientX,y-e.clientY)<5){
        if(region==='desk')api.cursor(x,y);
        tap(region,e.detail);
      }
      if(held!==undefined)api.unlock(held);
    }
    window.addEventListener('mousemove',e=>{
      if(press && !(e.buttons&1))finishPress();
      if(press){
        press.moved||=Math.hypot(press.x-e.clientX,press.y-e.clientY)>=5;
        api.cursor(e.clientX,e.clientY);
        return;
      }
      for(const button of mouseButtons){
        if(button<3 && !(e.buttons & (1<<button))){
          window.cat.mouseButton(false,button);
          if(button===0)window.cat.pet(false);
        }
      }
      window.cat.cursor(e.clientX,e.clientY);window.cat.mouseMove(e.movementX,e.movementY);
    });
    const nativeButton = b => b===1 ? 2 : b===2 ? 1 : b;
    window.addEventListener('mousedown',e=>{
      if(e.target.closest('#welcome'))return;
      if(e.button===0 && (!opts.through || unlocked)){
        const region=hitTest(e.clientX,e.clientY,true);
        if(region!=='none'){
          press={x:e.clientX,y:e.clientY,region,moved:false};
          if(region==='pet')api.pet(true,e.clientX);
          return;
        }
      }
      window.cat.mouseButton(true,nativeButton(e.button));
    });
    window.addEventListener('mouseup',e=>{
      if(e.target.closest('#welcome') && !press)return;
      if(e.button===0 && press)return finishPress(e);
      window.cat.mouseButton(false,nativeButton(e.button));
      if(e.button===0)window.cat.pet(false);
    });
    window.addEventListener('wheel',e=>window.cat.wheel(-Math.sign(e.deltaY)),{passive:true});
    window.addEventListener('contextmenu',e=>e.preventDefault());
    window.addEventListener('blur',()=>{finishPress();api.unlock(false);api.releaseInputs();});
    for(const event of ['keydown','keyup'])addEventListener(event,e=>{
      if(e.key!=='Alt')return;
      if(press)press.held=e.altKey;else api.unlock(e.altKey);
    });
  }
  // Start as soon as the selected model is ready. Keep the desk responsive during a slow read.
  const firstArt=cat.art.pending;
  if(firstArt){
    const fallback=setTimeout(requestNextFrame,350);
    firstArt.finally(()=>{clearTimeout(fallback);requestNextFrame();});
  }else requestNextFrame();
})();
