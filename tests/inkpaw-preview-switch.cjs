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
      window.seatedError=()=>Math.max(...joints.map((joint,i)=>point(joint).distanceTo(seated[i])));
      // One bind-pose restore per solve. Observe an unscaled bone.
      const scale=art.mesh.getObjectByName('Chest').scale, set=scale.set;
      scale.set=function(...args){stats.solves++;return set.apply(this,args);};
      art.animate=f=>{
        stats.steps++;
        window.frame=f;
        if(f.state.act)stats.acts.add(f.state.act.kind);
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
      await child.evaluate(()=>{window.auditAction=null;window.stats={steps:0,solves:0,draws:0,acts:new Set()};});
      await page.locator('#preview-motion').selectOption(id);
      await child.waitForFunction(id=>window.auditAction===id,id,{polling:10});
      const {image,...data}=await child.evaluate(({n,snap})=>{
        const extra=stats.draws;
        stats.solves=stats.steps=stats.draws=0;
        advancePreview();
        const firstError=seatedError();
        for(let i=1;i<n;i++)advancePreview();
        const {state:s,t,paws}=frame;
        return {...stats,extra,firstError,acts:[...stats.acts],roll:K.cat.art.rolling,friend:t<s.friendTapUntil,
          mouse:!!(s.mouseDown||paws.L.onMouse),keys:!!(paws.L.key||paws.R.key),cursor:!!s.cursor,
          image:snap?capture():null};
      },{n,snap:!!(output&&shot)});
      if(image)fs.writeFileSync(path.join(output,shot+'.png'),Buffer.from(image,'base64'));
      return data;
    }
    for(const [action,n,next] of [['friendtyping',3,'sitting'],['drag',24,'sitting'],['typing',13,'sitting'],
        ['yawn',32,'sitting'],['sidelying',60,'sleeping'],['board',45,'resting']]){
      const from=await play(action,n,action);
      const to=await play(next,next==='sleeping'?8:2,action+'-'+next);
      console.log(action,'→',next,JSON.stringify(to));
      if(action==='sidelying'&&from.roll<.95 || action==='friendtyping'&&!from.friend ||
         action==='drag'&&!from.mouse || action==='typing'&&!from.keys)errors.push(action+' did not start');
      if(next==='sitting'&&to.firstError>.01)errors.push(action+' displaced the seated paws or elbows');
      if(to.friend||to.mouse||to.keys||to.cursor||to.roll||to.extra)errors.push(action+' leaked into '+next);
    }
    const turn=await play('turnaround',195);
    console.log('turn',turn.steps,turn.solves,turn.firstError);
    if(turn.firstError>.03)errors.push('elbow jumped at the start of the turn');
    if(turn.steps<195||turn.steps!==turn.solves)errors.push('turn solve count');
    const rest=await play('resting',192);
    if(rest.acts.length)errors.push('unexpected during rest: '+rest.acts);
    // A brief ear flick should release the pointer. The first move starts a
    // new render burst and must not block subsequent moves in the same burst.
    await play('ear',18);
    const box=await page.locator('#scene-mount iframe').boundingBox();
    for(const x of [40,180]){
      await page.mouse.move(box.x+x,box.y+40);
      await child.waitForFunction(x=>Math.abs(window.frame.state.cursor?.x-x)<1,x,{polling:15,timeout:2000});
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
