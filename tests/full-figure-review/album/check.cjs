// Run after build.cjs. The album must work directly from disk, even offline.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {createHash}=require('node:crypto');
const {parseArgs}=require('node:util');
const release=require('./watch-release.cjs');
const {values}=parseArgs({options:{out:{type:'string'}}});
const out=path.resolve(values.out||path.join(__dirname,'../../../build/cast-review'));
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

// Project the contact independently of the overlay. Check the actual red
// ring, and make sure the tail pass contains neither the whole pet nor
// just the marker. This also catches a stale canvas after a coat change.
function tailOnSpace(id){
  const root=K.cat.art.mesh,canvas=document.getElementById('tail-pass');
  if(!canvas || K.cat.art.id!==id || !root.visible || !K.keyboard.resolve('Space').down)return false;
  const base=K.renderer.domElement;
  if(base.width!==canvas.width||base.height!==canvas.height||base.style.filter==='')return false;
  if((K.camera.layers.mask | root.getObjectByName('Tail').layers.mask) & (1<<29))return false;
  const {width:w,height:h}=canvas,tip=root.getObjectByName('TailContact').getWorldPosition(K.V()).project(K.camera);
  const x=w*(1+tip.x)/2,y=h*(1-tip.y)/2,r=w*.015;
  const rgba=canvas.getContext('2d').getImageData(0,0,w,h).data;
  let count=0,ring=0;
  for(let i=0;i<rgba.length;i+=4){
    if(rgba[i+3]<180)continue;
    count++;
    if(Math.abs(rgba[i]-222)+Math.abs(rgba[i+1]-79)+Math.abs(rgba[i+2]-21)>18)continue;
    const d=Math.hypot(i/4%w+.5-x,Math.floor(i/4/w)+.5-y);
    if(Math.abs(d-r)<r*.2)ring++;
  }
  return count>.003*w*h && count<.19*w*h && ring>r*2;
}

// The speech sprite belongs to the desk view. Check the actual pixels behind
// its new location at the three extra angles used by the four-view films.
function inspectSpeech(id){
  const {scene,camera:desk,renderer}=K;
  const bubble=scene.getObjectByName('petSpeech'),canvas=renderer.domElement;
  const p=bubble.position.clone(),s=bubble.scale.clone();
  const g=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  const {width,height}=canvas;
  g.canvas.width=width;g.canvas.height=height;
  if(renderer.getClearAlpha()!==0)throw Error('Expected transparent stage');
  function pixels(camera){
    renderer.render(scene,camera);
    g.clearRect(0,0,width,height);
    g.drawImage(canvas,0,0);
    return g.getImageData(0,0,width,height).data;
  }
  for(const angle of [-90,90,180]){
    const side=angle!==180,dist=side?18.6:15.4,a=angle*Math.PI/180;
    const center=side?K.V(.2,.96,-.68):K.V(.32,1.03,-.1);
    const camera=desk.clone();
    camera.clearViewOffset();camera.aspect=1;camera.fov=side?16.4:17.2;
    camera.position.copy(center).add(K.V(dist*Math.sin(a),side?3.38:3.31,dist*Math.cos(a)));
    camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    drawObserver(camera,()=>{
      const shown=pixels(camera);
      bubble.visible=false;
      const hidden=pixels(camera);
      bubble.visible=true;
      let added=0,covered=0;
      for(let i=0;i<shown.length;i+=4){
        if(shown[i+3]<160)continue;
        if(hidden[i+3]<64)added++;
        else if(hidden[i+3]>180&&Math.abs(shown[i]-hidden[i])+Math.abs(shown[i+1]-hidden[i+1])+
          Math.abs(shown[i+2]-hidden[i+2])>54)covered++;
      }
      if(added<.002*width*height||covered)throw Error(id+' '+angle+' speech pixels '+added+' added, '+covered+' obscured');
    });
    if(!bubble.visible||K.camera!==desk||!bubble.position.equals(p)||!bubble.scale.equals(s))
      throw Error(id+' '+angle+' changed the desktop pose');
  }
  renderer.render(scene,desk);
}

async function checkPostureLinks(p,scale,reel){
  const file=reel+'.html';
  const guides=await p.evaluate(f=>plates.filter(row=>row.posture?.file===f),file);
  if(!guides.length)return;
  const html=fs.readFileSync(path.join(out,file),'utf8');
  const {pets:[{shots}]}=JSON.parse(html.match(/<script[^>]*id="bank"[^>]*>(.*?)<\/script>/s)[1]);
  for(const {key,posture} of guides){
    assert.equal(posture.file,file);
    for(const {target} of posture.links){
      const [id,action,mode,n]=target.split('/');
      const s=shots.find(it=>it.action===id+'-'+action);
      assert(s&&mode==='split'&&s.start+(+n)-1===s.hero,key+' '+target);
    }
  }
  const {key,posture:{links}}=guides[0];
  const {target,rect:[x,y,w,h]}=links.at(-1);
  const suffix=scale===1?'':'/1/'+(x+w/2)+'/'+(y+h/2);
  await p.evaluate(hash=>{location.hash=hash;},key+suffix);
  await p.waitForFunction(k=>ready&&menu.value===k&&captionLinks.childElementCount,key);
  const opened=p.context().waitForEvent('page');
  await p.locator('#frames a[href="'+file+'#'+target+'"]').click();
  const player=await opened;
  try{
    await player.waitForFunction(()=>window.video&&!waiting&&video.readyState>=2&&!video.seeking&&video.paused);
    assert.equal(await player.evaluate(()=>[shot.action.replace('-','/'),view,frame+1].join('/')),target);
    assert(await player.evaluate(()=>Math.floor(video.currentTime*fps)===shot.hero));
  }finally{await player.close();}
}

async function checkFrameLinks(p,scale){
  const guides=await p.evaluate(()=>plates.filter(row=>row.links));
  if(!guides.length)return;
  const html=fs.readFileSync(path.join(out,'watch.html'),'utf8');
  const {pets}=JSON.parse(html.match(/<script[^>]*id="bank"[^>]*>(.*?)<\/script>/s)[1]);
  for(const {key,links} of guides){
    const pet=pets.find(p=>'motion-'+p.id===key);
    assert(pet&&fs.existsSync(path.join(out,pet.movie)),key);
    assert.equal(new Set(links.map(l=>l.target)).size,40,key+' distinct captions');
    for(const {target} of links){
      const [id,action,angle,frame]=target.split('/');
      assert.equal(id,pet.id);
      assert(['desk','left','right','back'].includes(angle));
      assert(Number.isInteger(+frame)&&+frame>=1&&+frame<=pet.shots.find(s=>s.action===action)?.count,target);
    }
  }
  // Click the same contact at fit-to-page and actual pixel zoom. The
  // player must seek to the right angle and pause before the next frame.
  const {key,links}=guides[0];
  const {target,rect:[x,y,w,h]}=links.find(l=>l.target.endsWith('/space/right/16'));
  const suffix=scale===1?'':'/1/'+(x+w/2)+'/'+(y+h/2);
  await p.evaluate(hash=>{location.hash=hash;},key+suffix);
  await p.waitForFunction(k=>ready&&menu.value===k&&$('frames').childElementCount===40,key);
  const opened=p.context().waitForEvent('page');
  await p.locator('#frames a[href="watch.html#'+target+'"]').click();
  const player=await opened;
  try{
    await player.waitForFunction(()=>window.video&&!waiting&&video.readyState>=2&&!video.seeking&&video.paused);
    assert.equal(await player.evaluate(()=>[pet.id,shot.action,view,frame+1].join('/')),target);
    assert(await player.evaluate(()=>Math.floor(video.currentTime*fps)===shot.start+frame));
  }finally{await player.close();}
}

async function checkCupLinks(p,scale){
  const manifest=path.join(out,'cup-scenes.json');
  if(!fs.existsSync(manifest))return;
  const meta=JSON.parse(fs.readFileSync(manifest));
  if(!meta['cup-variants'])return;
  const record=path.join(out,'cup-webkit.json'),movie=path.join(out,'InkPaw-Blue-WebKit.mp4');
  const native=fs.existsSync(record)?JSON.parse(fs.readFileSync(record)):{};
  const same=(file,hash)=>fs.existsSync(file)&&createHash('sha256').update(fs.readFileSync(file)).digest('hex')===hash;
  const liveCup=same(manifest,native.scenes)&&same(movie,native.movie);
  await p.evaluate(()=>location.hash='cup-variants');
  await p.waitForFunction(()=>ready&&menu.value==='cup-variants');
  const links=p.locator('#frames a'),targets=await links.evaluateAll(nodes=>nodes.map(a=>a.hash));
  assert.equal(new Set(targets).size,15);
  assert.deepEqual(targets,meta['cup-variants'].links.map(l=>'#blueFish/drink/desk/none/'+l.target));
  assert.equal(await p.locator('#cupMovie').isVisible(),!!meta.movie);
  if(meta.movie)assert(fs.statSync(path.join(out,'InkPaw-Blue-Set-Down.mp4')).size>0);
  assert.equal(await p.locator('#cupLive').isVisible(),liveCup);
  if(liveCup){
    assert.equal(await p.locator('#cupLive').getAttribute('href'),path.basename(movie));
    assert.deepEqual(native.captures.map(r=>[r.style,r.contacts,r.low]),[
      ['classic',3,false],['radio',3,true],['soda',3,false],['rover',1,false]]);
    const {input,returned,contact}=native.captures[3];
    assert(input<returned && returned<contact);
  }
  for(const width of [320,441,811,961]){
    await p.setViewportSize({width,height:730});
    assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth &&
      $('file').getBoundingClientRect().right<=innerWidth));
  }
  await p.setViewportSize({width:1212,height:810});
  const style=scale===1?'soda':'rover',opened=p.context().waitForEvent('page');
  await p.locator('#frames a[href$="/'+style+'"]').click();
  const player=await opened;
  try{
    await player.waitForFunction(style=>window.document.querySelector('#cup')?.value===style&&ready&&
      pet==='deepseekChan'&&motion==='drink',style);
    const live=player.frames().find(frame=>frame!==player.mainFrame());
    await live.waitForFunction(style=>K.cup.carried && K.cup.model.name==='drink-'+style,style);
  }finally{await player.close();}
  await p.evaluate(()=>location.hash='Blue-Drink');
  await p.waitForFunction(()=>ready && menu.value==='Blue-Drink' && !captionLinks.childElementCount);
  assert.equal(await p.locator('#cupMovie').isVisible(),!!meta.movie);
  assert.equal(await p.locator('#cupLive').isVisible(),liveCup);
}

async function checkPortraitLinks(p,scale){
  const captions=path.join(out,'renders/captions.json');
  if(!fs.existsSync(captions)||!fs.existsSync(path.join(out,'compare.html')))return;
  const map=JSON.parse(fs.readFileSync(captions));
  const groups=await p.evaluate(()=>plates.filter(r=>r.captions));
  for(const {key,captions:links} of groups){
    assert.deepEqual(links,map[key].links);
    assert.equal(new Set(links.map(l=>l.target)).size,links.length);
    if(key==='faces'){
      assert.equal(links.length,16);
      assert.equal(links[6].target,'ragdoll/aligned');
      assert.equal(links[7].target,'maine/aligned');
    }
  }
  await p.setViewportSize({width:1260,height:816});
  for(const [key,i] of [['faces',6],['longhair',1],['rest-1',0],['desktop-dark',1],['turnaround',0]]){
    const sheet=groups.find(g=>g.key===key);
    if(!sheet)continue;
    const {target,rect:[x,y,w,h]}=sheet.captions[i];
    const suffix=scale===1?'':'/1/'+(x+w/2)+'/'+(y+h/2);
    await p.evaluate(hash=>location.hash=hash,key+suffix);
    await p.waitForFunction(k=>ready&&menu.value===k&&captionLinks.childElementCount>0,key);
    const opened=p.context().waitForEvent('page');
    await p.locator('#frames a[href="compare.html#'+target+'"]').click();
    const view=await opened;
    try{
      await view.waitForFunction(()=>document.querySelector('#stage')?.getAttribute('aria-busy')==='false');
      assert.equal(await view.evaluate(()=>pet.id+'/'+lens+(document.body.classList.contains('dark')?'/dark':'')),target);
    }finally{await view.close();}
  }
}

// Compare the browser's physical screen pixels with an independent 1:1 crop
// of the original PNG. A CSS pixel can cover four screen pixels on Retina.
async function checkPlates(browser,href){
  for(const scale of [1,2]){
    const p=await browser.newPage({viewport:{width:1298,height:813},deviceScaleFactor:scale});
    const errors=[];
    try{
      await p.context().setOffline(true);
      p.on('pageerror',e=>errors.push(e.message));
      p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url());});
      await p.goto(href+'#faces/1/2538/965');
      await p.waitForFunction(()=>ready && level===1);
      const pages=await p.evaluate(()=>plates.map(row=>row.key));
      for(const id of pages)assert(fs.statSync(path.join(out,id+'.png')).size>0,id);
      if(pages.includes('faces')){
        const box=await p.locator('#stage').boundingBox();
        const width=338,height=210,clip={width,height,x:Math.floor(box.x+(box.width-width)/2),
          y:Math.floor(box.y+(box.height-height)/2)};
        const screen=await p.screenshot({clip});
        const source=fs.readFileSync(path.join(out,'faces.png'));
        const mismatches=await p.evaluate(async ({original,screenshot,clip})=>{
          const image=bytes=>createImageBitmap(new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],{type:'image/png'}));
          const [a,b]=await Promise.all([image(original),image(screenshot)]);
          const c=document.createElement('canvas'),g=c.getContext('2d');
          c.width=b.width;c.height=b.height;
          const read=()=>new Uint32Array(g.getImageData(0,0,c.width,c.height).data.buffer);
          const rect=photo.getBoundingClientRect();
          g.drawImage(a,Math.round((rect.x-clip.x)*devicePixelRatio),Math.round((rect.y-clip.y)*devicePixelRatio));
          const reference=read();
          if(new Set(reference).size<64)throw Error('Empty reference crop');
          g.drawImage(b,0,0);
          return read().reduce((total,px,i)=>total+(px!==reference[i]),0);
        },{clip,original:source.toString('base64'),screenshot:screen.toString('base64')});
        assert.equal(mismatches,0,'Original pixel display at DPR '+scale);
      }
      await p.setViewportSize({width:370,height:730});
      await p.click('[data-zoom="4"]');
      const x=await p.evaluate(()=>photo.getBoundingClientRect().left);
      await p.mouse.move(210,320);await p.mouse.down();await p.mouse.move(160,320);await p.mouse.up();
      assert.equal(await p.evaluate(()=>photo.getBoundingClientRect().left),x-50);
      await p.keyboard.press('Escape');
      assert(await p.evaluate(()=>level===0 && document.body.scrollWidth<=innerWidth));
      if(pages.length>1){
        const from=await p.evaluate(()=>page);
        await p.keyboard.press(from===0?'ArrowRight':'ArrowLeft');
        await p.waitForFunction(k=>ready && menu.value===k,pages[from===0?1:from-1]);
      }
      await checkCupLinks(p,scale);
      await checkPortraitLinks(p,scale);
      for(const reel of [release.acting,release.posture])await checkPostureLinks(p,scale,reel);
      await checkFrameLinks(p,scale);
      assert.deepEqual(errors,[]);
    }finally{await p.close();}
  }
  console.log('Offline plates verified at DPR 1 and 2, including zoom and drag');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const errors=[],page=await browser.newPage({viewport:{width:1360,height:850},locale:'zh-CN'});
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,230));});
    await page.context().setOffline(true);
    await page.goto(pathToFileURL(path.join(out,'index.html')).href);
    // A portable copy may omit the full four-camera recordings.
    // Every comparison that the album advertises must still open offline.
    const actingPage=release.acting+'.html';
    const hasActing=[actingPage,release.acting+'.mp4'].every(file=>fs.existsSync(path.join(out,file)));
    assert.equal(await page.locator('a.film[href="'+actingPage+'"]').count(),Number(hasActing));
    const posturePage=release.posture+'.html';
    const hasPosture=[posturePage,release.posture+'.mp4'].every(file=>fs.existsSync(path.join(out,file)));
    assert.equal(await page.locator('#guide a[href="'+posturePage+'"]').count(),Number(hasPosture));
    const tailPage=fs.existsSync(path.join(out,'tail-transitions.html'))?'tail-transitions.html':'tail-transitions.mp4';
    const tailMovie=page.locator('#tail-guide a[href="'+tailPage+'"]');
    const hasTailMovie=fs.existsSync(path.join(out,'tail-transitions.mp4'));
    assert.equal(await tailMovie.count(),Number(hasTailMovie));
    for(const href of await page.locator('a.film').evaluateAll(links=>links.map(a=>a.href))){
      const file=fileURLToPath(href);
      assert.equal(path.dirname(file),out);
      assert(fs.statSync(file).size>0,'Missing review '+file);
      if(path.basename(file)==='plates.html')await checkPlates(browser,href);
      if(path.basename(file)==='motion-comparison.html')
        assert(fs.statSync(path.join(out,'motion-comparison.mp4')).size>0);
    }
    const loaded=id=>page.waitForFunction(id=>ready && pet===id,id);
    await loaded('inkpaw');
    const scene=await(await page.locator('#fig').elementHandle()).contentFrame();
    const frames=()=>scene.evaluate(()=>K.renderer.info.render.frame);
    async function tryInput(code){
      const before=await frames();
      await page.click('[data-input="'+code+'"]');
      await scene.waitForFunction(n=>K.renderer.info.render.frame>n,before);
    }
    async function keyCycle(code){
      await scene.waitForFunction(c=>K.keyboard.resolve(c).down,code);
      await scene.waitForFunction(c=>!K.keyboard.resolve(c).down,code);
    }
    async function interruptedDrink(){
      await page.evaluate(()=>show('drink'));
      await scene.waitForFunction(()=>K.scene.getObjectByName('mealProp')?.visible && K.cat.lying.amount>.95);
      await page.click('#pause');
      await tryInput('mouse');
      assert(await scene.evaluate(()=>K.scene.getObjectByName('mealProp').visible && K.cat.lying.amount>.8));
      await page.click('#pause');
      await scene.waitForFunction(()=>{
        const top=K.V();
        K.mouseProp.top(top);
        return !K.scene.getObjectByName('mealProp')?.visible && ['L','R'].some(s=>
          K.cat.art.mesh.getObjectByName('ToeContact.'+s).getWorldPosition(K.V()).distanceTo(top)<.002);
      });
    }
    const ids=await page.locator('[data-pet]').evaluateAll(items=>items.map(node=>node.dataset.pet));
    assert.equal(ids.length,19);
    assert.equal(await page.locator('[data-motion]').count(),41);
    const notes=page.locator('#notes');
    // A trial uses the current pose, even while examining a single frame.
    // Mouse contact must wait for both a bowl and a hand-held cup to clear.
    await interruptedDrink();
    await page.evaluate(()=>show('groom'));
    await scene.waitForFunction(()=>K.cat.lying.amount<.02);
    await page.waitForTimeout(700);
    await page.selectOption('#rate','.25');
    await tryInput('KeyG');
    await keyCycle('KeyG');
    await page.selectOption('#rate','1');
    // The old demo queue has been emptied at this point. A subsequent
    // press must still get its own release, with no replay or reset.
    await page.evaluate(()=>{
      window.finishedDemo=false;
      function finished(e){
        if(e.data?.ended!==playback)return;
        removeEventListener('message',finished);
        window.finishedDemo=true;
      }
      addEventListener('message',finished);
      show('space');
    });
    await page.waitForFunction(()=>window.finishedDemo);
    await page.selectOption('#rate','.25');
    await page.click('#stage');
    await page.keyboard.press('g');
    await keyCycle('KeyG');
    await page.selectOption('#rate','1');
    await page.evaluate(()=>show('sidelying'));
    await scene.waitForFunction(()=>K.cat.art.rolling>.94);
    const initial=await page.evaluate(()=>playback);
    await page.click('#stage');
    await page.keyboard.press('Space');
    await keyCycle('Space');
    assert.equal(await page.evaluate(()=>playback),initial,'Physical Space started a fresh demo');
    const motions=await page.locator('[data-motion]').evaluateAll(nodes=>nodes.map(n=>n.dataset.motion));
    for(const key of motions){
      await page.evaluate(key=>show(key),key);
      assert(await notes.isVisible());
      assert((await page.locator('#detail').innerText()).length>8);
      const links=await page.locator('#sources a').evaluateAll(nodes=>nodes.map(a=>a.href));
      assert(links.length && links.every(url=>url.startsWith('https://')),key+' references');
    }
    await page.setViewportSize({width:375,height:750});
    // matchMedia reports the layout change on the next rendering update.
    await notes.waitFor({state:'hidden'});
    await page.click('[data-motion="groom"]');
    await page.click('#study');
    assert(await notes.isVisible() && (await notes.innerText()).includes('爪背'));
    assert(await page.locator('#study').isVisible());
    await page.click('#study');
    assert(await notes.isHidden());
    await page.setViewportSize({width:1360,height:850});
    await notes.waitFor({state:'visible'});
    assert.equal(await page.getAttribute('#follow-tail','aria-pressed'),'false');
    await page.click('#follow-tail');
    if(hasTailMovie)assert(await tailMovie.isVisible());
    for(const id of ids){
      await page.evaluate(id=>{choose(id);show('space');},id);
      await loaded(id);
      assert(await notes.isVisible());
      assert.equal(await page.locator('#study').innerText(),
        id==='deepseekChan'?'人物动作':id==='spaniel'?'真犬参照':'真猫参照');
      if(id==='deepseekChan')assert((await notes.innerText()).includes('尾鳍'));
      await scene.waitForFunction(tailOnSpace,id);
      assert(await page.locator('#ref img').evaluate(image=>image.complete && image.naturalWidth>0));
      await page.evaluate(()=>show('bubble'));
      await scene.waitForFunction(()=>K.scene.getObjectByName('petSpeech')?.material.opacity>.9);
      await scene.evaluate(inspectSpeech,id);
    }
    await page.click('#follow-tail');
    await scene.waitForFunction(()=>!document.getElementById('tail-pass') && !K.renderer.domElement.style.filter);
    for(const id of ['spaniel','deepseekChan']){
      await page.evaluate(id=>choose(id),id);
      await loaded(id);
      for(const key of motions){
        await page.evaluate(key=>show(key),key);
        const detail=await page.locator('#detail').innerText();
        assert(detail.length>8,id+' '+key);
        const links=await page.locator('#sources a').evaluateAll(nodes=>nodes.map(a=>a.href));
        assert(links.every(url=>url.startsWith('https://')));
        if(id==='spaniel' || key==='drink')assert(links.length,id+' '+key);
        if(key==='groom' && id==='deepseekChan')assert(detail.includes('手背') && !links.length);
      }
    }
    await page.evaluate(()=>show('space'));
    await page.click('#loop');
    const cycle=await page.evaluate(()=>playback);
    await page.waitForFunction(n=>playback>n,cycle);
    await scene.waitForFunction(()=>K.keyboard.resolve('Space').down);
    await page.click('#loop');
    await page.click('[data-motion="sleeping"]');
    await scene.waitForFunction(()=>K.cat.lying.amount>.93);
    await page.click('#pause');
    await page.waitForTimeout(150);
    const stopped=await frames();
    await page.waitForTimeout(150);
    assert.equal(await frames(),stopped);
    const light=await page.evaluate(()=>getComputedStyle(scene).backgroundColor);
    await page.click('#backdrop');
    assert.notEqual(await page.evaluate(()=>getComputedStyle(scene).backgroundColor),light);
    assert.equal(await frames(),stopped,'Switching the paper should leave the pose and lighting alone');
    const skull=()=>scene.evaluate(()=>K.cat.art.mesh.getObjectByName('Head').matrixWorld.toArray());
    const held=await skull();
    await page.click('#follow-tail');
    await scene.waitForFunction(()=>!!document.getElementById('tail-pass'));
    assert.deepEqual(await skull(),held,'Showing the hidden tail advanced the pose');
    await page.setViewportSize({width:375,height:750});
    await scene.waitForFunction(n=>innerWidth<=375&&K.renderer.info.render.frame>n,stopped);
    assert.deepEqual(await skull(),held,'Mobile resize advanced the pose');
    const compact=await frames();
    await page.setViewportSize({width:1360,height:850});
    await scene.waitForFunction(n=>innerWidth>375&&K.renderer.info.render.frame>n,compact);
    assert.deepEqual(await skull(),held,'Desktop resize advanced the pose');
    await page.click('#follow-tail');
    await scene.waitForFunction(()=>!document.getElementById('tail-pass'));
    assert.deepEqual(await skull(),held,'Leaving the tail view advanced the pose');
    const resized=await frames();
    await page.click('#step');
    await scene.waitForFunction(n=>K.renderer.info.render.frame>n,resized);
    await page.click('#ref');
    for(const angle of ['90','180','-90','0','desk']){
      const last=await frames();
      await page.click('[data-angle="'+angle+'"]');
      await scene.waitForFunction(n=>K.renderer.info.render.frame>n,last);
    }
    assert.equal(await page.getAttribute('#backdrop','aria-pressed'),'true');
    await page.click('#backdrop');
    assert.equal(await page.evaluate(()=>getComputedStyle(scene).backgroundColor),light);
    await page.click('#ref');
    await tryInput('Space');
    assert(await scene.evaluate(()=>K.cat.lying.amount>.8 && !K.keyboard.resolve('Space').down));
    await page.selectOption('#rate','.5');
    await keyCycle('Space');
    await page.selectOption('#rate','1');
    await interruptedDrink();
    await page.selectOption('#rate','.25');
    await page.selectOption('#wear','plaid');
    await page.selectOption('#phones','phonesMint');
    await scene.waitForFunction(()=>K.scene.getObjectByName('musicHeadphones')?.visible && K.cat.outfit.kind==='plaid');
    await page.evaluate(()=>{choose('white');choose('spaniel');choose('maine');show('turnaround');});
    await loaded('maine');
    assert.equal(await scene.evaluate(()=>K.cat.art.id),'maine');
    await page.evaluate(()=>location.hash='blueFish/drink/90');
    await loaded('deepseekChan');
    assert.deepEqual(await page.evaluate(()=>[motion,angle,looping]),['drink',90,true]);
    assert((await page.locator('#detail').innerText()).includes('双手'));
    await scene.waitForFunction(()=>K.cat.art.id==='deepseekChan' && K.scene.getObjectByName('mealProp')?.visible);
    await scene.waitForFunction(()=>K.cup.carried && K.cup.model.name==='drink-classic');
    assert.equal(await page.locator('#cup option').count(),await scene.evaluate(()=>Object.keys(DeskObjects.cups).length));
    await page.evaluate(()=>location.hash='deepseekChan/drink/-60/none/soda');
    await scene.waitForFunction(()=>K.cup.carried && K.cup.model.name==='drink-soda');
    assert.deepEqual(await page.evaluate(()=>[motion,angle,el('cup').value]),['drink',-60,'soda']);
    await page.selectOption('#cup','radio');
    await scene.waitForFunction(()=>K.cup.carried && K.cup.model.name==='drink-radio' &&
      K.scene.getObjectByName('Coaster')?.parent===K.scene);
    await page.evaluate(()=>location.hash='inkpaw/groom/-90/tail');
    await loaded('inkpaw');
    assert.deepEqual(await page.evaluate(()=>[motion,angle,looping]),['groom',-90,true]);
    assert.equal(await page.getAttribute('#follow-tail','aria-pressed'),'true');
    await scene.waitForFunction(()=>!!document.getElementById('tail-pass'));
    await page.evaluate(()=>location.hash='inkpaw/sidelying/-114/apron');
    await scene.waitForFunction(()=>!K.cup.carried && K.cat.outfit.kind==='apron' &&
      K.cup.model.getObjectByName('Coaster') && !document.getElementById('tail-pass'));
    assert.deepEqual(await page.evaluate(()=>[motion,angle,el('wear').value]),['sidelying',-114,'apron']);
    await page.evaluate(()=>location.hash='ragdoll/music/43/sailor/phonesMint');
    await loaded('ragdoll');
    await scene.waitForFunction(()=>K.cat.outfit.kind==='sailor' && K.scene.getObjectByName('musicHeadphones')?.visible);
    assert.deepEqual(await page.evaluate(()=>[motion,angle,el('phones').value]),['music',43,'phonesMint']);
    await page.evaluate(()=>location.hash='__proto__/unknown/999');
    await page.waitForFunction(()=>ready && motion==='sitting' && angle==='desk' && !looping);
    await scene.waitForFunction(()=>!document.getElementById('tail-pass'));
    assert.deepEqual(errors,[]);
    console.log('19 offline models, 41 actions and reference notes, live input during sleep, grooming, drinking and idle, loop, pause, step, five camera views, clothing, music and rapid changes OK');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
