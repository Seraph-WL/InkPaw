// One instance per desktop pet or isolated settings preview; no shared input history.
'use strict';
K.createPerformer = function (start) {
  const wall = Date.now(), before = -100;
  const pointer = {lastMouse:before,mouseReleased:false,mouseDown:false,cursor:null,cursorSeen:before,
    moves:[],mouseSpeed:0,curiousUntil:before};
  const typing = {lastUserKey:before,lastKey:before,keysQuietSince:start,typingBeats:[],fastSince:null,
    lastMash:before,mods:new Set(),backs:[],lastOops:before,clip:null,lastPaw:'R',strokes:[]};
  const mood = {petting:false,petUntil:0,petStart:-1,petCenterX:0,petX:0,petRefused:false,lastPetDown:before,
    rub:0,rubSide:1,rubLean:0,rubLift:0,purr:0,
    breath:0,rubCursor:false,nextHeart:0,sulkUntil:0,sulkPet:0,blinkAskAt:0,annoy:0,
    cross:false,crossSince:before,angerReady:before,angerReason:null,excite:0};
  const sleep = {asleep:false,sleep:0,sleepPose:'loaf',lying:null,lieAt:'board',wakeAt:before,
    yawn:null,yawnAt:0,stretchUntil:0,nextNightYawn:start+60,nightSaidAt:0,dream:null,nextDream:0,nextZ:0};
  const care = {lastWall:wall,lastInputWall:0,workStart:wall,nag:null,pomo:null,greetPending:false,
    nextChatter:start+7,chatterLine:0,friend:null};
  const state = {...typing,...pointer,...mood,...sleep,...care, lastInput:start,hit:'none',busyUntil:start+2,
    act:null,scene:null,nextPush:0,nextNudge:0,nextAct:start+4,rec:null,play:null,stop:null,nextPlay:0,
    nextBlink:start+3,twitch:null,nextTwitch:start+3,lean:0,nextLean:start+6,tailPhase:0,thumpPhase:0,thumpLift:0,lastSlam:0};
  let hideKeyLabels;
  const settings = {role:'both',persist:true,sleepAfter:60,festival:true,cup:true,sound:false,pomodoro:false,outfit:null,
    get privacy() { return hideKeyLabels ?? ((this.coat ?? 'inkpaw') === 'inkpaw'); },
    set privacy(value) { hideKeyLabels = value; }
  };
  const dynamics = {
    gazeX:[7,.9], gazeY:[7,.9], yaw:[2.6,.7], roll:[2.2,.6], pitch:[2.4,.68,-.28],
    ears:[5,.35], shift:[1.8,.72], squash:[2.2,.55], hunch:[1.6,.8], lie:[1.5,.8],
    doze:[.4,1], melt:[.3,1], tailLie:[1.4,.7], curious:[3.5,.75], cross:[1.6,.9],
    desk:[9,.35], purr:[1.2,1], hunt:[3,.8], flinch:[4,.5]
  };
  const springs = {};
  for (const [name,[hz,damping,initial=0]] of Object.entries(dynamics)) springs[name] = new K.Spring(initial,hz,damping);
  function paw(side) {
    const pos = K.V(side*.36,.26,.68);
    return {side,pos,from:K.V(),key:null,t0:before,dur:.08,down:false,spring:new K.Spring(pos,3.2,.78),
      last:pos.clone(),hang:0,limp:0,elbow:{at:K.V(),k:0},elbowWant:null,
      aim:{toes:K.V(0,0,1),top:K.V(0,1,0),k:0},aimWant:null};
  }
  return {state,settings,springs,paws:{L:paw(-1),R:paw(1)}};
};
