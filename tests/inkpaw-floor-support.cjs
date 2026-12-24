// Check the fur in desk space, including the deformed haunches. An IK
// marker on a key can still leave the entire pad below its supporting plane.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}});
    await page.addInitScript(()=>{let seed=420;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    await page.evaluate(require('./full-figure-review/contact-probe.cjs'));
    const report=await page.evaluate(()=>{
      cat.freeze();
      cat.options({coat:'inkpaw',collar:'red',cup:true,festival:false,persist:false,sleepAfter:120,tune:{nightOn:false}});
      K.renderer.render=()=>{};
      const figure=K.cat.art.mesh, node=name=>figure.getObjectByName(name);
      const at=name=>node(name).getWorldPosition(K.V());
      const surfaces=['HindPaw.R Mesh','HindPaw.L Mesh','Haunch.R','Haunch.L','Torso','Foreleg.R','Foreleg.L','Tail'];
      const floor=K.keyboard.group.position.y;
      function support(name){
        let clearance=Infinity;
        const vertices=posedVertices(name);
        const fore=name.startsWith('Foreleg'),bind=node(name).geometry.attributes.position;
        for(let i=0;i<vertices.length;i++){
          if(fore && bind.getY(i)>.52)continue;
          const {x,y,z}=vertices[i];
          clearance=Math.min(clearance,y-K.keyboard.surfaceAt(x,z));
        }
        return clearance;
      }
      // Skip rendering through the first lap. A stale parent matrix
      // once left the tongue hanging down beside the cheek in this case.
      cat.reset();cat.step(.95);cat.test('drink');cat.step(2.04);
      K.scene.updateMatrixWorld(true);
      const tongue=K.scene.getObjectByName('mealProp').children[1];
      const mouth=at('Mark.Mouth');
      if(!tongue.visible || new THREE.Box3().setFromObject(tongue).distanceToPoint(mouth)>.005)
        throw Error('tongue detached before the first rendered lap');
      const result={};
      for(const action of ['drink','snack','stretch','resting','sleeping','sidelying','board']){
        cat.reset();
        cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
        cat.step(.95);cat.test(action);
        const stats={min:{},float:0,rear:0,front:0,tail:0,roll:0};
        result[action]=stats;
        let restingBite,plant;
        for(let frame=1;frame<=30*9;frame++){
          cat.step(1/30);
          K.scene.updateMatrixWorld(true);
          const t=frame/30;
          if(t>4 && K.cat.lying.amount<.001)break;
          const hits=window.probeTailContacts();
          if(hits.length)throw Error(action+' tail at '+t+'s: '+hits.join(', '));
          const gaps=surfaces.map(support);
          gaps.forEach((gap,i)=>{
            const key=surfaces[i];
            stats.min[key]=Math.min(stats.min[key]??Infinity,gap);
          });
          stats.float=Math.max(stats.float,Math.min(...gaps));
          if(t>=1.65 && t<=3.25){
            stats.rear=Math.max(stats.rear,gaps[0],action==='sidelying'?0:gaps[1]);
            stats.front=Math.max(stats.front,gaps[5],gaps[6]);
            stats.tail=Math.max(stats.tail,gaps[7]);
            stats.roll=Math.max(stats.roll,at('HindUpper.L').y-at('HindUpper.R').y);
            if(action==='stretch'){
              const tips=['ToeContact.R','ToeContact.L'].map(at);
              plant??=tips;
              stats.slide=Math.max(stats.slide??0,...tips.map((v,i)=>v.distanceTo(plant[i])));
              stats.lift=Math.max(stats.lift??0,at('Pelvis').y-at('Chest').y);
              stats.flag=Math.max(stats.flag??0,at('TailContact').y-at('Pelvis').y);
            }
          }
          if(action!=='snack')continue;
          const dish=K.scene.getObjectByName('mealProp');
          if(!dish?.visible)continue;
          const fish=dish.getObjectByName('Fish biscuit');
          if(!fish?.visible)continue;
          const center=fish.getWorldPosition(K.V());
          const box=new THREE.Box3().setFromObject(fish);
          const plate=new THREE.Box3().setFromObject(fish.parent);
          stats.base=Math.max(stats.base??0,Math.abs(plate.min.y-floor));
          if(t>=1.4 && dish.userData.remaining===1){
            restingBite??=center;
            stats.drift=Math.max(stats.drift??0,center.distanceTo(restingBite));
            stats.restingGap=Math.max(stats.restingGap??0,Math.abs(box.min.y-(dish.position.y+.0145)));
          }
          if(dish.userData.remaining<.95 && dish.userData.remaining>.08){
            const lip=at('Mark.Mouth');
            stats.miss=Math.max(stats.miss??0,box.distanceToPoint(lip));
            stats.pickup=Math.max(stats.pickup??0,center.y-restingBite.y);
          }
        }
      }
      return result;
    });
    console.log(JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(5):v));
    for(const [action,s] of Object.entries(report)){
      for(const [part,depth] of Object.entries(s.min)){
        // The continuous keyboard height includes the keycaps even
        // where a toe wraps over the lower rear lip of the case.
        const tolerance=part.startsWith('Foreleg')?.049:.016;
        assert(depth>-tolerance,action+' sank through the desk or keyboard at '+part+' '+depth);
      }
      assert(s.float<.04,action+' lost every support');
      assert(s.rear<.018 && s.front<.025,action+' failed to plant after stepping');
      if(action!=='stretch')assert(s.tail<.05,action+' tail hovering');
    }
    const {stretch,sidelying,snack}=report;
    assert(stretch.slide<.01 && stretch.lift>.22 && stretch.flag>.85,'stretch lost its brace or tail extension');
    assert(sidelying.roll>.16,'hips stayed flat during the roll');
    assert(snack.restingGap<.01 && snack.drift<.002 && snack.base<.002,'unsupported biscuit or saucer');
    assert(snack.pickup>.1 && snack.miss<.008,'biscuit did not rise with the bite');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
