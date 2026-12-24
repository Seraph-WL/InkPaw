// Node + Playwright. Use CHROME_PATH to run the installed browser and PLAYWRIGHT_MODULE
// for an existing playwright installation. No systemwide input or network is needed.
const {chromium}=require('./chromium-file-scene.cjs');
const path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
 const p=await b.newPage({locale:"zh-CN",viewport:{width:432,height:442}});
 const errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route(/^https?:/,r=>{external.push(r.request().url());return r.abort()});
 await p.goto('file://'+path.resolve(__dirname,'../companion/web/index.html')+'?dev&nopointer');
 const results=await p.evaluate(async()=>{
  const passes=[]; const ok=(condition,name)=>{if(!condition)throw Error(name);passes.push(name);};
  const snap=()=>cat.inspect(),reset=()=>{cat.reset();cat.options({coat:'inkpaw',sleepAfter:60,role:'both',festival:false,privacy:false,tune:{}});cat.step(.1);};
  cat.freeze();reset();await K.cat.art.pending;await K.cat.art.prepareRest();
  const codes=['Escape','Backquote','KeyA','KeyP','F12','Delete','Numpad1','NumpadEnter','ShiftRight'];
  if(/Mac/.test(navigator.platform))codes.push('NumpadEqual','NumpadSubtract','NumpadAdd','F19');
  for(const code of codes){
    reset();
    const key=K.keyboard.resolve(code),ndc=K.keyboard.keyTop(key).clone();
    ndc.y+=.02;ndc.project(K.camera);
    cat.key(code,true);cat.step(.20);const d=snap(),paw=Object.values(d.paws).find(p=>p.key===code);
    if(!key||key.code!==code||!paw||new THREE.Vector3(...paw.position).distanceTo(K.keyboard.keyTop(key))>.14) throw Error('paw missed '+code);
    const hint=d.hints.find(h=>h.key===code);
    if(!hint)throw Error('label missing '+code);
    const center=[(1+ndc.x)*innerWidth/2,(1-ndc.y)*innerHeight/2];
    if(Math.hypot(hint.origin[0]-center[0],hint.origin[1]-center[1])>1 || hint.screen[1]>=hint.origin[1]-4)throw Error('hint must rise from '+code+': '+JSON.stringify({hint,center}));
    if(d.hints.some(h=>h.screen[0]<3||h.screen[0]>innerWidth-3))throw Error('label outside frame');
    cat.key(code,false);cat.step(1.3);if(snap().hints.length)throw Error('stale label');
  }
  ok(true,'主键、功能键、编辑区和数字区落爪与弹字');
  reset();cat.key('KeyA',true);cat.key('KeyS',true);cat.step(.13);cat.key('KeyS',false);cat.step(.15);
  ok(Object.values(snap().paws).some(p=>p.key==='KeyA'&&p.down),'松键回到同爪仍按住的键');
  reset();cat.key('Space',true);cat.step(.25);ok(snap().tailKey==='Space'&&snap().tailReach>.9&&K.keyboard.resolve('Space').down,'尾尖拍空格');
  reset();for(let i=0;i<5;i++){cat.key('KeyF',true);cat.step(.06);cat.key('KeyF',false);cat.step(.10);}
  ok(!snap().cross,'五次短连击保持平静');
  reset();for(let i=0;i<56;i++){cat.key('KeyF',true);cat.step(.04);cat.key('KeyF',false);cat.step(.11);}
  ok(!snap().cross&&cat.state.annoy===0,'每秒约七键连续八秒保持平静');
  reset();for(let i=0;i<70;i++){cat.key('KeyF',true);cat.step(.06);}
  ok(!snap().cross&&cat.state.annoy===0,'长按自动重复不会增加烦躁');cat.key('KeyF',false);
  reset();cat.key('ControlLeft',true);
  for(let i=0;i<62;i++){cat.key('KeyS',true);cat.step(.03);cat.key('KeyS',false);cat.step(.04);}
  cat.key('ControlLeft',false);ok(!snap().cross&&cat.state.annoy===0,'快捷键连发保持平静');
  reset();for(let i=0;i<65&&!snap().cross;i++){cat.key('KeyF',true);cat.step(.03);cat.key('KeyF',false);cat.step(.05);}
  ok(snap().cross,'持续高速打字会生气');const thump=snap().thump;cat.step(.18);ok(Math.abs(snap().thump-thump)>.001,'生气时尾巴捶桌');
  reset();const eye=snap().pupils[0];cat.cursor(-90,-20);cat.mouseMove(-320,120);cat.step(.20);
  const iris=K.cat.art.mesh.getObjectByName('Iris.R'), morph=name=>iris.morphTargetInfluences[iris.morphTargetDictionary[name]];
  ok(snap().pupils[0]>eye*1.1 && morph('Dilate')>.1 && morph('LookLeft')>0 && morph('LookUp')>0,'快速晃动放大可见瞳孔，并看向左上方');const yaw=snap().gaze[0];cat.cursor(900,430);cat.step(.6);ok(Math.abs(snap().gaze[0]-yaw)>.05 && morph('LookRight')>0 && morph('LookDown')>0,'头和眼睛追视指针');
  reset();cat.state.nextBlink=1e6;cat.options({sleepAfter:.15});cat.step(.19);
  const actor=K.cat.art.mesh, eyelid=actor.getObjectByName('Eye.R');
  const closure=()=>eyelid.morphTargetInfluences[eyelid.morphTargetDictionary.Blink];
  const seatedLid=closure();
  ok(snap().asleep&&seatedLid>.08&&seatedLid<.26&&K.cat.lying.amount<.025,'闲置入睡时先坐着垂下眼皮');
  cat.step(.42);
  ok(K.cat.art.mesh===actor && K.cat.lying.amount>0 && closure()>seatedLid && closure()<.5,'伏下时仍睁眼找落点');
  cat.step(1.1);
  ok(K.cat.lying.amount>.95 && closure()>.32 && closure()<.68,'前爪着地后逐渐合眼');
  cat.step(1.1);
  ok(K.cat.art.mesh===actor && closure()>.95,'枕爪后闭眼入睡');
  for(let elapsed=0;elapsed<8 && snap().sleep<=.6;elapsed+=.25)cat.step(.25);
  ok(snap().sleep>.6,'伏姿落稳后进入熟睡');
  cat.options({sleepAfter:60});cat.mouseMove(24,3);ok(!snap().asleep,'移动鼠标立即唤醒');
  for(let i=0;i<8;i++){cat.mouseMove(3,0);cat.step(.15);}
  ok(new THREE.Vector3(...snap().paws.L.position).distanceTo(new THREE.Vector3(...snap().front))<.2,'起身后爪子回到移动中的鼠标');
  reset();cat.pet(true,160);cat.step(.3);ok(closure()>.8,'摸头眯眼');cat.step(2);ok(snap().purr>.3,'长摸呼噜踩奶');cat.step(5);ok(snap().cross,'摸得太久会烦');cat.pet(false);
  reset();
  const originalHint=K.createKeyHint, slots=[];
  K.createKeyHint=()=>{
    const slot=originalHint();
    slots.push(slot);
    return slot;
  };
  try {
    for(let i=0;i<64;i++){
      const code=i%2?'KeyA':'KeyP';
      cat.key(code,true);cat.key(code,false);cat.step(.125);
    }
    ok(slots.length<=9 && slots.length>=6 && snap().hints.length>0,'连续按键复用有限的提示画布');
    cat.step(4);
    ok(!snap().hints.length && slots.every(slot=>slot.sprite.material.map.image.width===1),'停手后释放全部空闲键名纹理');
    cat.key('ControlLeft',true);cat.key('KeyG',true);cat.step(.38);
    ok(slots.at(-1).sprite.userData.aspect===2,'宽键名与组合键显示完整提示');
    cat.options({privacy:true});
    ok(!snap().hints.length && slots.every(slot=>slot.sprite.material.map.image.width===1),'启用隐私立即释放活动提示');
  } finally { K.createKeyHint=originalHint; }
  reset();cat.options({privacy:true});cat.key('KeyA',true);cat.step(.2);ok(!snap().hints.length&&K.keyboard.resolve('KeyA').down,'隐私模式保留落爪');
  reset();cat.key('ControlLeft',true);cat.key('KeyS',true);cat.step(.36);ok(snap().pose==='nod','保存点头');cat.key('KeyC',true);cat.step(.27);ok(snap().copy,'复制举牌');cat.key('KeyV',true);cat.step(1.5);ok(!snap().copy,'粘贴放下');
  reset();cat.test('push');cat.step(.5);ok(snap().pose==='push','试探杯子');cat.test('nag');cat.step(.5);ok(!!cat.state.nag,'休息提醒');
  reset();cat.options({pomodoro:true});cat.step(.2);ok(snap().clock,'番茄钟徽章');
  cat.options({wardrobe:'top'});ok(snap().outfit==='top','切换礼帽');cat.options({wardrobe:'office'});ok(snap().outfit==='office','切换工牌');
  reset();cat.test('smash');cat.step(.3);ok(K.keyboard.group.position.y>.4,'举起键盘');cat.step(.33);ok(!K.keyboard.group.visible,'键盘摔开');
  const impact=K.scene.children.find(child=>child.isSprite && child.material.map===K.fxTexture('bang'));
  ok(impact?.material.depthTest && !impact.material.depthWrite,'键盘落点的星芒受身体遮挡');
  cat.step(1.2);ok(K.keyboard.group.visible && !impact.parent,'摔完复原并撤掉星芒');
  reset();cat.options({tune:{gamepadOn:true}});cat.gamepad(4096,0,0,.25,-.5);cat.step(.3);ok(!K.keyboard.group.visible,'手柄按键切换道具');cat.gamepad(0,0,0,0,0);cat.step(2.8);ok(K.keyboard.group.visible,'松开手柄后回到键盘');
  reset();cat.step(.3);const beforePeerKeys=K.life.mem.wardrobe.totalKeys,rest=snap().paws.R.position;
  cat.test('friendtyping');cat.step(.27);
  ok(new THREE.Vector3(...rest).distanceTo(new THREE.Vector3(...snap().paws.R.position))>.06 && snap().hints.length===0 && K.life.mem.wardrobe.totalKeys===beforePeerKeys,'联机匿名轻敲动作不产生键名或本地敲键次数');
  reset();cat.options({role:'mouse'});cat.key('KeyS',true);cat.step(.1);ok(!K.keyboard.group.visible&&!snap().hints.length,'双猫分工');
  cat.options({role:'both'});cat.mouseButton(true,1);cat.wheel();ok(K.mouseProp.rightDown&&K.mouseProp.wheelGlow>0,'右键与滚轮反馈');
  const day=K.life.dayKey(),backup={v:1,firstMet:'2020-01-01',bond:9000,days:{[day]:{keys:9999,pets:12,typed:'discard'}}};
  cat.mergeMemory(backup);cat.mergeMemory(backup);
  ok(K.life.mem.days[day].keys===9999 && !('typed' in K.life.mem.days[day]) && K.life.mem.firstMet==='2020-01-01','本地迁移仅合并每日总数，重复导入不会翻倍');
  return passes;
 });console.log(results.join('\n'));
 await p.goto('file://'+path.resolve(__dirname,'../companion/web/settings.html'));await p.evaluate(()=>initCare({coat:'inkpaw',coat2:'orange',scale:1,opacity:1,tune:{}}));
 assert.equal(await p.locator('.pet-grid button').count(),await p.evaluate(()=>Object.keys(CatProfiles.names).length));
 await p.getByRole('button',{name:'布偶猫',exact:true}).click();assert.equal(await p.evaluate(()=>care.coat),'ragdoll');
 await p.getByRole('button',{name:'留影与手账',exact:true}).click();assert(await p.locator('#photo').isVisible());
 await assert.rejects(p.evaluate(()=>decodeProfile({version:1,cat:{colors:{fur:'#58341a'}}})),/完整桌面存档/);
 const windows=await b.newPage();
 await windows.addInitScript(()=>Object.defineProperty(navigator,'platform',{value:'Win32'}));
 await windows.goto('file://'+path.resolve(__dirname,'../companion/web/index.html')+'?dev&nopointer');
 assert(await windows.evaluate(()=>['PrintScreen','ScrollLock','Pause','MetaLeft','NumpadAdd','NumpadSubtract','ContextMenu'].every(k=>K.keyboard.resolve(k)?.code===k)));
 await windows.close();
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('选猫、导入和离线资源检查通过');
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)});
