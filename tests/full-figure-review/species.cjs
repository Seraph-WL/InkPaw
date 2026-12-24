// Record the same four activities in the three distinct rigs. Keep each
// actor in the settings preview and advance its real 24 Hz player.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {clock}=require('./action-audit.cjs');
const probe=require('./contact-probe.cjs');

const actions=['groom','drink','yawn','sleeping'];
const plan={
  inkpaw:[[1.47,9],[2.18,52],[1.12,12],[3.66,32]],
  spaniel:[[1.30,12],[2.30,42],[1.14,17],[3.75,29]],
  deepseekChan:[[1.18,-14],[2.34,43],[1.16,12],[3.82,30]]
};

async function prepare(id){
  window.send=(kind,value)=>window.dispatchEvent(new MessageEvent('message',
    {source:parent,origin:'null',data:{channel:'inkpaw.desk-preview.v1',kind,value}}));
  send('reset-demo');
  send('look',{language:'zh',coat:id,eye:'auto',
    privacy:true,collar:'none',wardrobe:'none',sound:false,festival:false,cup:true,tune:{nightOn:false}});
  await K.cat.art.pending;
  if(K.cat.art.id!==id||K.cat.art.error||!K.cat.art.mesh)throw Error('Missing '+id);
  const r=K.renderer;
  window.drawExposure??=r.render.bind(r);
  r.render=()=>{};
  for(let i=0;i<9;i++)advancePreview();
  r.setPixelRatio(4);
  r.setSize(innerWidth,innerHeight,false);
  r.setClearAlpha(0);
}

function expose({id,key,seconds,angle}){
  const actor=K.cat.art.mesh,drink=key==='drink';
  send('reset-demo');
  for(let i=0;i<6;i++)advancePreview();
  const deskCup=drink && id==='deepseekChan' && K.cup.model;
  send('demo',key);
  for(let i=0;i<Math.round(seconds*24);i++)advancePreview();
  if(drink){
    const sip=()=>{
      const dish=K.scene.getObjectByName('mealProp');
      return dish?.visible&&(id==='deepseekChan'?dish.rotation.x<-.39:probeDish(dish).touches.includes('water'));
    };
    for(let i=0;i<31&&!sip();i++)advancePreview();
    if(!sip())throw Error('Missing sip '+id);
  }
  if(K.cat.art.id!==id||K.cat.art.mesh!==actor)throw Error('Changed actor '+id+'/'+key);
  const r=K.renderer,cam=K.camera.clone(),lie=K.cat.lying.amount;
  const a=angle*Math.PI/180,center=K.V(.16,1.05-.36*lie,-.35-.32*lie);
  cam.clearViewOffset();
  cam.aspect=r.domElement.width/r.domElement.height;
  cam.fov=20.1/(drink?.68:.86);
  cam.position.copy(center).add(K.V(11.7*Math.sin(a),3.08,11.7*Math.cos(a)));
  cam.lookAt(center);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  // Hide desktop furniture and floating Zs for this one exposure.
  // Keep the dish, the tongue and the hands in their simulated positions.
  const mouseVisible=K.mouseProp.group.visible;
  // Once picked up the original cup belongs to the performance.
  const hidden=[K.keyboard.group,!K.cup.carried && K.cup.group,
    ...K.scene.children.filter(n=>n.isSprite)].filter(n=>n?.visible);
  const scheduled=r.render;
  try{
    K.mouseProp.setVisible(false);
    for(const n of hidden)n.visible=false;
    if(deskCup){
      const dish=K.scene.getObjectByName('mealProp');
      let inFrame=false;
      dish.traverseVisible(n=>{if(n===deskCup)inFrame=true;});
      if(!inFrame || !K.cup.carried || K.cup.opacity!==1)throw Error('Desk cup hidden during sip');
    }
    r.render=drawExposure;
    drawExposure(K.scene,cam);
    return r.domElement.toDataURL('image/png').split(',')[1];
  }finally{
    r.render=scheduled;
    for(const n of hidden)n.visible=true;
    K.mouseProp.setVisible(mouseVisible);
  }
}

async function capture(browser,web,dest){
  const page=await browser.newPage({viewport:{width:1240,height:920},locale:'zh-CN'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
    await page.addInitScript(clock);
    await page.goto(pathToFileURL(path.join(web,'settings.html')).href);
    const frame=await (await page.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await frame.waitForFunction(()=>typeof K!=='undefined'&&K.cat?.art?.mesh?.name==='InkPawFullFigure',null,{polling:60});
    for(const [id,poses] of Object.entries(plan)){
      await frame.evaluate(prepare,id);
      if(id!=='deepseekChan')await frame.evaluate(probe);
      for(const [i,[seconds,angle]] of poses.entries()){
        const key=actions[i];
        const png=await frame.evaluate(expose,{id,key,seconds,angle});
        assert.deepEqual(errors,[]);
        fs.writeFileSync(path.join(dest,id+'-'+key+'.png'),Buffer.from(png,'base64'));
      }
    }
  }finally{await page.close();}
}

module.exports={capture,actions,ids:Object.keys(plan)};
