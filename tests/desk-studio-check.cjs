// Browser-level interaction, local file, animation and rendered-pixel regression.
const {chromium}=require('./chromium-file-scene.cjs');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const url=name=>pathToFileURL(path.resolve(__dirname,'../companion/web',name)).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
 try{
 const page=await browser.newPage({viewport:{width:432,height:442}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
 await page.addInitScript(()=>{
  window.saves=[];
  window.webkit={messageHandlers:{cat:{postMessage(m){
   if(!m.saveFile)return;
   const part=name=>K.cat.art.mesh.getObjectByName(name);
   const morph=(node,key)=>node.morphTargetInfluences[node.morphTargetDictionary[key]];
   saves.push({...m.saveFile,arcs:['L','R'].map(s=>morph(part('Eye.'+s),'Blink')>.85),
    iris:['L','R'].map(s=>part('Iris.'+s).material.color.getHexString()),mouth:morph(part('Mouth'),'Open')});
  }}}};
 });
 await page.goto(url('index.html')+'?dev&nopointer');
 await page.evaluate(async()=>{cat.freeze();await K.cat.art.pending;cat.options({festival:false,wardrobe:'none',tune:{nightOn:false,breakAfter:0},privacy:true,role:'both',persist:true});cat.step(.15);});
 const data=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=256;c.height=128;const g=c.getContext('2d');g.fillStyle='#f00030';g.fillRect(0,0,128,128);g.fillStyle='#1750ff';g.fillRect(128,0,128,128);return c.toDataURL();});
 const result=await page.evaluate(data=>{
  const ok=(x,label)=>{if(!x)throw Error(label);};
  const cam=K.camera,renderer=K.renderer;
  const shots=[];
  function frame(){renderer.render(K.scene,cam);return renderer.domElement.toDataURL();}
  cat.memory({v:1,days:{},wardrobe:{totalKeys:15300,activityTiles:0,owned:[]},lastSeen:Date.now()});
  ok(K.life.resolveClock('clock-brass')==='classic','未购不得显示');
  for(const item of DeskStudio.clocks){const before=K.life.shop().balance;K.life.shop('buy:'+item.id);
    ok(K.life.resolveClock(item.id)===item.id&&K.life.shop('buy:'+item.id).balance===before-item.cost,'兑换/重复兑换 '+item.id);}
  ok(K.life.shop().balance===1,'各品类共用余额');
  cat.options({pomodoro:true});
  for(const [board,mouse,clock] of [['wood','pebble','clock-brass'],['metal','racer','clock-tomato'],['arcade','trackball','clock-orbit'],['classic','classic','classic']]){
    cat.options({deskKit:{keyboard:board,mouse,clock}});cat.step(.05);shots.push(frame());
  }
  ok(new Set(shots).size===4,'各套材质实渲');
  const initial=K.badgeTexture('25','focus','classic').tex;
  ['clock-brass','clock-tomato','clock-orbit'].forEach((style,i)=>ok(K.badgeTexture(String(24-i),'focus',style).tex===initial,'复用时钟纹理'));
  cat.options({deskKit:{keyboard:'custom',mouse:'custom',clock:'custom',boardImage:data,mouseImage:data,clockImage:data}});
  return {shots,shop:K.life.shop()};
 },data);
 await page.waitForFunction(()=>{const m=K.mouseProp.hitMeshes[0].material.map;return m&&m.image.getContext('2d').getImageData(10,100,1,1).data[0]===240;});
 const custom=await page.evaluate(()=>{cat.step(.1);K.renderer.render(K.scene,K.camera);return K.renderer.domElement.toDataURL();});
 if(process.env.DESK_PREVIEW_DIR){fs.mkdirSync(process.env.DESK_PREVIEW_DIR,{recursive:true});[...result.shots,custom].forEach((data,i)=>fs.writeFileSync(path.join(process.env.DESK_PREVIEW_DIR,['wood','metal','arcade','classic','custom'][i]+'.png'),Buffer.from(data.split(',')[1],'base64')));}
 const check=await page.evaluate(async()=>{
  const passed=[],ok=(v,name)=>{if(!v)throw Error(name);passed.push(name);},pos=()=>K.mouseProp.group.position.x;
  cat.options({deskKit:{controller:'gamepad'},pomodoro:false});cat.step(.1);
  ok(!K.keyboard.group.visible&&!K.mouseProp.group.visible,'常驻手柄可在未连接设备时显示');
  const part=name=>K.cat.art.mesh.getObjectByName(name);
  const toe=()=>part('ToeContact.R').getWorldPosition(K.V());
  const home=toe();cat.gamepad(4096,0,0,-.8,.4);cat.step(.28);
  ok(home.distanceTo(toe())>.015,'按手柄 A 后爪子移动');
  cat.options({deskKit:{controller:'auto'}});cat.releaseInputs();cat.step(.2);
  ok(K.keyboard.group.visible&&K.mouseProp.group.visible,'回到键鼠桌面');
  cat.reset();const x0=pos();cat.mouseMove(50,0);cat.step(.15);const dx=pos()-x0;
  ok(dx>.001&&dx<.035,'鼠标小幅移动有可见位移且不会立刻到边');
  cat.mouseMove(450,0);cat.step(.15);ok(pos()-x0>dx*2,'继续移动仍有行程');
  cat.reset();const homeZ=K.mouseProp.group.position.z;
  for(let i=0;i<40;i++){cat.mouseMove(10,5);cat.step(1/30);}
  const stop=K.mouseProp.group.position.clone();
  ok(stop.x-x0>.075&&stop.z-homeZ>.07,'慢速连续移动在两轴上累积出可见距离');
  cat.step(.9);
  ok(K.mouseProp.group.position.distanceTo(stop)<.014,'停手后小鼠标不滑回原点');
  cat.mouseMove(-260,-120);cat.step(.3);
  ok(pos()<stop.x-.02&&K.mouseProp.group.position.z<stop.z-.04,'反向移动确实改变两轴方向');
  cat.reset();cat.options({tune:{catMouse:true,mouseGain:100}});cat.mouseMove(100,70);cat.step(.3);
  ok(pos()<x0-.04&&K.mouseProp.group.position.z<homeZ-.035,'按猫的视角反转两个方向');
  cat.reset();cat.options({tune:{}});
  cat.options({sleepAfter:60});cat.sleepNow();cat.step(1.2);cat.mouseMove(12,2);
  ok(!cat.state.asleep && cat.state.lying,'鼠标立即唤醒趴卧中的猫');
  let rise=0;
  while(cat.state.lying && rise++<120)cat.step(1/60);
  ok(!cat.state.lying,'起身后前脚离开趴卧位置');cat.step(.32);
  const gripDistance=()=>toe().distanceTo(K.mouseProp.top(K.V()));
  ok(!cat.state.asleep&&gripDistance()<.14,'鼠标唤醒后爪子重新搭上鼠标');
  cat.step(.15);ok(gripDistance()<.14,'起身后保留正常的半秒搭爪时间');
  cat.step(.40);ok(gripDistance()>.35,'搭爪结束后自行收爪');
  cat.mouseButton(true,1);cat.step(3);ok(gripDistance()<.14,'长按右键时一直握住');
  cat.mouseButton(false,1);cat.step(1.9);ok(gripDistance()>.35,'松开后收爪');
  cat.wheel(-1);cat.step(.4);ok(gripDistance()<.14,'滚轮操作唤回前爪');
  const before=toe();cat.pet(true,145);cat.pet(false);cat.step(.25);
  const midway=toe();
  ok(before.distanceTo(midway)>.035&&['R','L'].every(s=>{const eye=part('Eye.'+s);return eye.morphTargetInfluences[eye.morphTargetDictionary.Blink]>.85;}),'单击揉头带动右前爪并眯眼');
  cat.step(1.6);ok(gripDistance()>.35,'揉头结束且无鼠标输入时收爪');
  cat.reset();cat.sleepNow();cat.step(1.2);cat.mouseMove(12,2);cat.step(.1);
  cat.key('KeyG',true);cat.key('KeyG',false);
  let tookMouse=false;
  for(let i=0;i<120;i++){cat.step(1/60);tookMouse ||= gripDistance()<.14;}
  ok(!tookMouse,'起身途中敲键可以取消待执行的握鼠动作');
  cat.reset();cat.options({privacy:false});cat.key('Escape',true);cat.step(.25);
  const hint=cat.inspect().hints.find(h=>h.key==='Escape');const sprite=K.scene.children.find(o=>o.isSprite&&o.userData.base&&o.material.map?.image);
  const depth=-sprite.getWorldPosition(new THREE.Vector3()).applyMatrix4(K.camera.matrixWorldInverse).z;
  const px=sprite.scale.x*K.camera.projectionMatrix.elements[0]/depth*innerWidth/2;
  ok(hint.screen[0]+px/2<=innerWidth-5&&hint.screen[0]-px/2>=5,'Esc 整个弹字框留在画面内');
  cat.key('Escape',false);cat.reset();cat.options({privacy:true,tune:{annoyOn:false,slamOn:true,slamOnlyFast:false,breakAfter:0},sleepAfter:300});
  for(let i=0;i<128&&!Number.isFinite(cat.inspect().smash);i++){cat.key('KeyA',true);cat.key('KeyA',false);cat.step(.25);}
  cat.step(.4);
  ok(Number.isFinite(cat.inspect().smash)&&!K.keyboard.group.visible,'选择普通连续输入后，按满30秒摔开键盘');
  ok(K.scene.children.filter(o=>o.isMesh&&o.userData.start?.isVector3&&o.geometry.attributes.uv?.count===20).length===8,'散开八枚带原键帽图案的按键');
  cat.step(1.8);ok(K.keyboard.group.visible&&!K.scene.children.some(o=>o.userData.start?.isVector3),'碎片回收及键盘复原');
  cat.options({tune:{nightOn:false},privacy:false});
  for(const pose of ['yawn','squint','sleeping','sitting'])cat.photo(pose);
  // Sleep waits for its painted pose to decode, then the next queued photo starts.
  for(let elapsed=0;elapsed<12&&saves.length<4;elapsed+=.1){
    cat.step(.1);
    await new Promise(resolve=>setTimeout(resolve,16));
  }
  ok(window.saves.length===4&&window.saves.every((s,i)=>s.name.includes(['yawn','squint','sleeping','sitting'][i])&&s.base64.startsWith('iVBOR')),'选姿势拍照按顺序输出四张真实 PNG');
  ok(saves[0].mouth>.9&&saves[1].arcs.every(Boolean)&&saves[2].arcs.every(Boolean)&&saves[3].arcs.every(v=>!v),'拍照同步到张嘴、眯眼、睡觉和睁眼的实际帧');
  ok(saves.every(s=>JSON.stringify(s.iris)===JSON.stringify(saves[0].iris)),'各姿势拍摄取相同的实际虹膜材质颜色');
  return passed;
 }); console.log(check.join('\n'));
 await page.evaluate(()=>cat.visible(false));await page.waitForTimeout(1350);
 assert(await page.evaluate(()=>K.renderer.domElement.width<=2),'隐藏闲置释放大的 backing buffer');
 await page.evaluate(()=>cat.captureOBS());
 assert(await page.evaluate(()=>K.renderer.domElement.width===innerWidth*K.renderer.getPixelRatio()),'隐藏时 OBS 恢复完整尺寸');
 await page.evaluate(()=>cat.visible(true));

 const settings=await browser.newPage({locale:"zh-CN",viewport:{width:1000,height:750}});
 await settings.addInitScript(()=>{window.messages=[];window.webkit={messageHandlers:{settings:{postMessage:m=>messages.push(m)}}};});
 await settings.goto(url('settings.html'));
 await settings.evaluate(shop=>{initCare({coat:'inkpaw',board:'cream',tune:{},deskKit:{}});showWardrobe(shop);inkPreview.setOpen(false);},result.shop);
 await settings.locator('[data-tab="桌面"]').click();
 assert.equal(await settings.locator('#desk-mix').evaluate(el=>el.open),false);
 assert.deepEqual(await settings.evaluate(()=>[
   document.querySelectorAll('#desk-concept-studio [data-design]').length,
   document.querySelectorAll('#desk-palette .theme-choice').length
 ]),[14,10]);
 await settings.locator('#desk-concept-studio [data-design]').first().click();
 assert.equal(await settings.locator('#desk-palette [aria-pressed=true]').count(),0);
 assert.equal(await settings.evaluate(()=>decodeProfile({type:'inkpaw-profile',version:1,settings:care}).board===care.board),true);
 const arrow=settings.locator('#desk-mix summary .disclosure-count');
 assert.equal(await arrow.evaluate(el=>getComputedStyle(el,'::after').borderLeftWidth),'6px');
 await settings.locator('#desk-mix summary').click();
 await settings.waitForFunction(()=>getComputedStyle(document.querySelector('#desk-mix .disclosure-count'),'::after').transform==='matrix(0, 1, -1, 0, 0, 0)');
 for(const [mode,value,enabled] of [['gamepad','gamepad',true],['follow','auto',true],['auto','auto',false]]){
  await settings.locator('#desk-controller').selectOption(mode);
  assert.deepEqual(await settings.evaluate(()=>[care.deskKit.controller,care.tune.gamepadOn]),[value,enabled]);
  assert.equal(await settings.inputValue('#desk-controller'),mode);
  const restored=await settings.evaluate(async()=>{
   writeProfile();
   const data=messages.filter(m=>m.export).at(-1).export;
   const saved=JSON.parse(data).settings;
   applyPrefs({deskKit:{},tune:{}});
   await readProfile(new File([data],'controller.json'));
   return [saved.deskKit.controller,saved.tune.gamepadOn,care.deskKit.controller,care.tune.gamepadOn,document.querySelector('#desk-controller').value];
  });
  assert.deepEqual(restored,[value,enabled,value,enabled,mode]);
 }
 for(const [field,label,style] of [['keyboard','导入键盘图案','键盘材质'],['mouse','导入鼠标图案','鼠标造型'],['clock','导入时钟图案','番茄钟外观']]){
  await settings.getByLabel(style,{exact:true}).selectOption('custom');
  await settings.getByLabel(label,{exact:true}).setInputFiles({name:'desk.png',mimeType:'image/png',buffer:Buffer.from(data.split(',')[1],'base64')});
  const imageKey={keyboard:'boardImage',mouse:'mouseImage',clock:'clockImage'}[field];
  await settings.waitForFunction(key=>window.messages.some(m=>m.prefs?.deskKit?.[key]?.startsWith('data:image/png;base64,')),imageKey);
 }
 const storePreviews=await settings.locator('[data-section="衣柜"] .desk-clock-grid canvas').count();
 assert.equal(storePreviews,3,'衣柜里三个闹钟有付款前实样');
 assert(await settings.locator('#desk-mix .desk-look-thumb').count()>=3,'键鼠和当前时钟均有预览');
 const sanitized=await settings.evaluate(()=>cleanDeskKit({controller:'gamepad',keyboard:'invalid',clockImage:'https://example.invalid/image',mouseImage:'data:image/svg+xml,'}));
 assert.deepEqual(sanitized,{controller:'gamepad'});assert.deepEqual(errors,[]);
 console.log('三种本地文件导入、持久化请求、合法值清洗、时钟购买以及纹理复用通过。');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
