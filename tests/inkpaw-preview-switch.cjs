// Exercise consecutive selections on a single live rig, including interrupted inputs.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const {clock}=require('./full-figure-review/action-audit.cjs');
const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');
const output=process.argv[2];

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1200,height:854}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(clock);
    await page.goto(pathToFileURL(path.join(web,'settings.html')).href);
    const child=await (await page.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await child.waitForFunction(()=>typeof K!=='undefined' && K.cat?.art?.mesh?.name==='InkPawFullFigure',null,{polling:50});
    await child.evaluate(()=>{
      for(let i=0;i<8;i++)advancePreview();
      const art=K.cat.art, animate=art.animate, renderer=K.renderer;
      const render=renderer.render.bind(renderer);
      window.stats={};
      const point=name=>art.mesh.getObjectByName(name).getWorldPosition(K.V());
      const joints=['ToeContact.R','ToeContact.L','ForeLower.R','ForeLower.L'];
      const seated=joints.map(point);
      window.currentPose=()=>joints.map(point);
      window.displacement=pose=>Math.max(...currentPose().map((joint,i)=>joint.distanceTo(pose[i])));
      window.seatedError=()=>Math.max(...joints.map((joint,i)=>point(joint).distanceTo(seated[i])));
      // One bind-pose restore per solve. Observe an unscaled bone.
      const scale=art.mesh.getObjectByName('Chest').scale, set=scale.set;
      scale.set=function(...args){stats.solves++;return set.apply(this,args);};
      art.animate=f=>{
        stats.steps++;
        window.frame=f;
        if(f.state.act)stats.acts.add(f.state.act.kind);
        if(f.turn && Math.cos(f.turn.yaw)<-.95)stats.sawRear=true;
        animate(f);
      };
      const count=()=>stats.draws++;
      renderer.render=count;
      window.capture=()=>{
        renderer.render=render;
        render(K.scene,K.camera);
        renderer.render=count;
        return renderer.domElement.toDataURL().split(',')[1];
      };
    });
    if(output)fs.mkdirSync(output,{recursive:true});
    await page.locator('#more-actions').click();
    async function play(id,n,shot){
      await child.evaluate(()=>{window.auditAction=null;window.before=currentPose();window.stats={steps:0,solves:0,draws:0,acts:new Set()};});
      await page.locator('#preview-motion').selectOption(id);
      await child.waitForFunction(id=>window.auditAction===id,id,{polling:10});
      const {image,...data}=await child.evaluate(({n,snap})=>{
        const extra=stats.draws;
        stats.solves=stats.steps=stats.draws=0;
        advancePreview();
        const firstStep=displacement(before),firstError=seatedError();
        for(let i=1;i<n;i++)advancePreview();
        const {state:s,t,paws}=frame;
        return {...stats,extra,firstStep,firstError,scene:s.scene?.kind,sleep:s.asleep,turn:s.turnAt!=null,seated:seatedError(),acts:[...stats.acts],roll:K.cat.art.rolling,friend:t<s.friendTapUntil,
          mouse:!!(s.mouseDown||paws.L.onMouse),keys:!!(paws.L.key||paws.R.key),cursor:!!s.cursor,
          image:snap?capture():null};
      },{n,snap:!!(output&&shot)});
      if(image)fs.writeFileSync(path.join(output,shot+'.png'),Buffer.from(image,'base64'));
      return data;
    }
    for(const [action,n,next] of [['friendtyping',3,'sitting'],['drag',24,'sitting'],['typing',13,'sitting'],
        ['yawn',32,'sitting'],['sidelying',74,'sleeping'],['board',45,'resting']]){
      // Let the outgoing gesture finish its recovery before interrupting
      // the next one at the requested frame.
      if(action!=='friendtyping')await child.evaluate(()=>{for(let i=0;i<36;i++)advancePreview();});
      const from=await play(action,n,action);
      const to=await play(next,next==='sitting'?14:20,action+'-'+next);
      console.log(action,'→',next,JSON.stringify(to));
      if(action==='sidelying'&&from.roll<.95 || action==='friendtyping'&&!from.friend ||
         action==='drag'&&!from.mouse || action==='typing'&&!from.keys)errors.push(action+' did not start');
      // A jump to the bind pose used to pass this test. Require travel
      // from the last displayed pose, then the same final seated accuracy.
      if(to.firstStep>.23)errors.push(action+' snapped on interruption');
      if(next==='sitting'&&to.seated>.01)errors.push(action+' did not return to seated contact');
      if(next==='sleeping'&&!to.sleep || next==='resting'&&to.scene!=='resting')errors.push(next+' was lost on recovery');
      if(to.friend||to.mouse||to.keys||to.cursor||to.roll||to.extra)errors.push(action+' leaked into '+next);
    }
    // Both entry points use the preview's private clock. No host playback
    // event or change to the user's opt-in is required to see the effect.
    const music=()=>child.evaluate(()=>({
      phones:!!K.scene.getObjectByName('musicHeadphones')?.visible,
      notes:K.scene.children.filter(o=>o.name.startsWith('musicNote.') && o.visible && o.material.opacity>.45).length
    }));
    await page.evaluate(()=>applyPrefs({musicEnabled:true,musicDisplay:'lyrics'}));
    const optIn=await page.evaluate(()=>care.musicEnabled);
    await play('music',39,'listening');
    const song=await music();
    assert(song.phones && song.notes>=2);
    await play('sitting',1);
    assert.deepEqual(await music(),{phones:false,notes:0});
    await page.evaluate(()=>document.getElementById('demo-music').click());
    await child.waitForFunction(()=>window.auditAction==='music',null,{polling:10});
    await child.evaluate(()=>{for(let i=0;i<14;i++)advancePreview();});
    assert((await music()).phones);
    assert(await child.locator('#music-plate').isVisible());
    const verses=await child.evaluate(()=>{
      const sample=()=>document.querySelector('#music-line').textContent;
      const lines=[sample()];
      for(let i=0;i<176;i++){
        advancePreview();
        if(i===55 || i===110)lines.push(sample());
      }
      return lines;
    });
    assert(verses.every(Boolean) && new Set(verses).size===3,JSON.stringify(verses));
    assert.deepEqual(await music(),{phones:false,notes:0});
    assert.equal(await page.evaluate(()=>care.musicEnabled),optIn);
    // A second selection while standing up supersedes the first. No
    // dish, stale turn or phantom key should survive into the new demo.
    const meal=await play('drink',68);
    assert.equal(meal.scene,'drink');
    assert(await child.evaluate(()=>K.scene.getObjectByName('mealProp')?.visible));
    const interrupted=await play('turnaround',3);
    assert(!interrupted.turn && interrupted.firstStep<.15,'turned before regaining support');
    const replacement=await play('stretch',60);
    assert.equal(replacement.scene,'stretch');
    assert(!replacement.turn && !replacement.keys && !replacement.mouse);
    assert(!await child.evaluate(()=>K.scene.getObjectByName('mealProp')?.visible));
    await play('sitting',24);
    const turn=await play('turnaround',195);
    console.log('turn',turn.steps,turn.solves,turn.firstError);
    if(turn.firstStep>.12)errors.push('elbow jumped at the start of the turn');
    if(turn.steps<195||turn.steps!==turn.solves)errors.push('turn solve count');
    // A rise can leave tiny spring oscillations through the next turn.
    // Watch both elbow joints as the rear-facing pose is interrupted.
    assert.equal((await play('drink',54)).scene,'drink');
    const afterDrink=await play('turnaround',90);
    assert(afterDrink.turn && afterDrink.sawRear,'missed the rear view after drinking');
    const fold=await play('resting',66);
    assert.equal(fold.scene,'resting');
    if(fold.firstStep>.12)errors.push('elbow flipped on the way back: '+fold.firstStep);
    // Rising from the keyboard normally schedules an idle stretch. It
    // must leave an explicitly selected turn free to finish and sit.
    assert((await play('board',45)).sleep);
    const afterNap=await play('turnaround',225);
    if(!afterNap.sawRear || afterNap.scene || afterNap.sleep || afterNap.turn || afterNap.seated>.01)
      errors.push('turn after keyboard nap did not settle');
    const rest=await play('resting',192);
    if(rest.acts.length)errors.push('unexpected during rest: '+rest.acts);
    // With no key waiting the side sleeper rolls onto its chest before
    // pushing up. The shorter input recovery still has to win on a tap.
    await play('sitting',52);
    assert((await play('sidelying',82)).roll>.9);
    const rise=await play('sitting',10);
    const settle=await child.evaluate(()=>{
      const supported=K.cat.lying.amount;
      for(let i=0;i<46;i++)advancePreview();
      return {supported,lying:K.cat.lying.amount,error:seatedError()};
    });
    assert(rise.roll>.15 && rise.roll<.85 && settle.supported>.92,
      'seated request skipped the roll or lifted the body too early');
    assert(settle.lying<.01 && settle.error<.01,'incomplete voluntary rise');
    // Stall after the tail has started to uncurl. A catch-up draw must
    // show the impact even if wall time has passed the release as well.
    await play('sitting',48);
    await play('space',6);
    const landing=await child.evaluate(()=>{
      const bar=K.keyboard.resolve('Space'),before=bar.down,draws=stats.draws;
      advancePreview(600);
      const hit={before,down:bar.down,depth:bar.depth,draws:stats.draws-draws};
      for(let i=0;i<40;i++)advancePreview();
      return {...hit,held:bar.down,settled:bar.depth};
    });
    assert(!landing.before && landing.down && landing.depth>.02 && landing.draws===1,
      'Preview skipped Space contact '+JSON.stringify(landing));
    assert(!landing.held && landing.settled<.001,'Preview held Space after release');
    // A brief ear flick should release the pointer. The first move starts a
    // new render burst and must not block subsequent moves in the same burst.
    await play('ear',42);
    const box=await page.locator('#scene-mount iframe').boundingBox();
    for(const x of [40,180]){
      await page.mouse.move(box.x+x,box.y+40);
      await child.waitForFunction(x=>Math.abs(window.frame.state.cursor?.x-x)<1,x,{polling:15,timeout:2000});
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
