// A visible tongue or an advancing portion counter alone cannot tell
// whether a pet actually touched the water or the piece it is eating.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const installProbe=require('./full-figure-review/contact-probe.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');

function watch({food,hz}){
  const water=food==='water',single=food==='snack';
  cat.reset();
  cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
  cat.step(.74);cat.test(water?'drink':'snack');
  if(!single && !water)cat.state.scene.food=food;
  let active=false,started=false,finished=false,full=false,last=1;
  const strokes=[],rest=[],lifted=new Set(),lip=K.V(),centre=K.V();
  const mouth=K.cat.art.mesh.getObjectByName('Mark.Mouth');
  for(let i=1;i<8*hz;i++){
    const check=(ok,message)=>{if(!ok)throw Error([K.cat.art.id,food,hz,i,message].join(' '));};
    cat.step(1/hz,hz);
    const dish=K.scene.getObjectByName('mealProp');
    if(!dish?.visible){
      if(started){finished=true;break;}
      continue;
    }
    const [,tongue,tray]=dish.children,bowl=tray.children[0];
    const {hits,touches}=probeDish(dish);
    check(!hits.length,'bowl intersection '+hits.join(','));
    const opacity=bowl.children[0].material.opacity;
    if(!started)check(opacity<1,'bowl popped into view');
    full ||= opacity===1;
    started=true;
    check(tray.scale.distanceToSquared(K.V(1,1,1))<1e-8,'changing dish size');
    check(dish.userData.remaining<=last,'food refilled');
    last=dish.userData.remaining;
    if(tongue.visible){
      if(!active)strokes.push(new Set());
      for(const piece of touches)strokes.at(-1).add(piece);
    }
    active=tongue.visible;
    if(!['kibble','chickenKibble'].includes(food))continue;
    const pieces=bowl.children.filter(m=>m.isGroup);
    mouth.getWorldPosition(lip);
    for(const [index,piece] of pieces.entries()){
      rest[index]??=piece.position.clone();
      const taken=(1-last)*pieces.length-index;
      if(taken<=1e-6){
        check(piece.visible && piece.position.distanceToSquared(rest[index])<1e-8,'premature pickup '+index);
      }else if(piece.visible && taken>.68 && piece.position.y>rest[index].y+.03){
        if(piece.getWorldPosition(centre).distanceTo(lip)<.063)lifted.add(index);
      }
    }
  }
  if(!finished || !full || last>.0001)throw Error(K.cat.art.id+' incomplete meal '+food);
  return {strokes:strokes.map(s=>[...s]),lifted:[...lifted]};
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:400,height:400}});
    await page.addInitScript(()=>{
      performance.now=()=>520;
      let seed=241;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const pets=process.argv.includes('--all')?
      await page.evaluate(()=>Object.keys(CatProfiles.names).filter(id=>id!=='deepseekChan')):
      ['inkpaw','ragdoll','maine','spaniel'];
    for(const pet of pets){
      const id=await page.evaluate(async coat=>{
        cat.freeze();K.renderer.render=()=>{};
        cat.options({coat,festival:false,persist:false,deskKit:{layout:'108'},tune:{nightOn:false}});
        await K.cat.art.pending;
        return K.cat.art.id;
      },pet);
      assert.equal(id,pet);
      await page.evaluate(installProbe);
      const foods=pet==='spaniel'?['water','snack','chickenKibble']:['water','snack','mousse','kibble'];
      for(const food of foods){
        const count={snack:0,mousse:5,water:12}[food]??6;
        const expected=Array.from({length:count},(_,i)=>[food==='water'?'water':i]);
        for(const hz of food==='snack'?[60]:[24,60]){
          const {strokes,lifted}=await page.evaluate(watch,{food,hz});
          assert.deepEqual(strokes,expected,[id,food,hz,'missed the serving'].join(' '));
          if(count===6)assert.deepEqual(lifted,[0,1,2,3,4,5],[id,food,hz,'missed the mouth'].join(' '));
        }
      }
      console.log(id,foods.join(', '),'clear rim and verified contacts');
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
