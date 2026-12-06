// Exercise the desktop pet, including falling asleep without a demo button and waking halfway through a roll.
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await b.newPage({viewport:{width:328,height:334}}),errors=[];
    p.on('pageerror',e=>errors.push(String(e)));p.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
    await p.goto(pathToFileURL(path.resolve('companion/web/index.html')).href+'?dev&nopointer');await p.waitForFunction(()=>window.cat?.step);
    const coats=await p.evaluate(()=>Object.keys(CatProfiles.names).filter(id=>id==='inkpaw'||K.hasRestDrawing(id)));
    assert.equal(coats.length,18);
    for(const id of coats){
      const report=await p.evaluate(async id=>{
        cat.freeze();cat.reset();cat.options({coat:id,collar:'none',eye:'auto',cup:false,persist:false,sleepAfter:11,tune:{nightOn:false}});
        await K.cat.art.pending;
        cat.test('resting');cat.step(.05);await K.cat.art.prepareRest();cat.step(2.4);
        const root=K.cat.art.mesh,solid=id==='inkpaw',node=name=>root.getObjectByName(name);
        const draw=solid?node('Head Mesh'):node('restingDrawing');
        const seated=()=>solid?K.cat.lying.amount<.05:root.material.visible;
        const screenY=v=>(1-v.project(K.camera).y)*167;
        const eyeY=()=>{const v=K.V();K.cat.art.eyeCenter(v);return screenY(v);};
        let gap;
        if(solid)gap=Math.abs(screenY(node('ToeContact.L').getWorldPosition(K.V()))-eyeY());
        else{
          const atlas=node('settlingDrawing').material.uniforms.art.value.image.poseRegistration.pose;
          gap=Math.min(...atlas.paws.map(p=>p[1]))-atlas.neck[1];
        }
        const alert=eyeY();
        // Time alone takes the actual sleep path.
        cat.step(13);const asleep=cat.state.asleep&&cat.state.lieAt==='desk'&&draw.visible;
        const drop=eyeY()-alert,eye=solid?node('Eye.L').morphTargetInfluences[node('Eye.L').morphTargetDictionary.Blink]:draw.material.uniforms.poseL.value.z;
        if(K.cat.art.hasSidePose){
          cat.step(19);await K.cat.art.prepareSide();cat.step(1.45);
          if(K.cat.art.rolling<.98)throw Error(id+' failed to roll over during sleep');
          if(!solid){const cell=draw.material.uniforms.cell.value;if(cell.x+cell.y*4!==15)throw Error('wrong side illustration');}
        }
        cat.key('KeyJ',true);cat.key('KeyJ',false);cat.step(3.1);
        if(!seated()||cat.state.asleep||K.cat.art.rolling>.01)throw Error('wake failed');
        let visibleTongue=false,drinkingPulses=0,activeOnce=false;
        cat.test('drink');cat.step(.05);await K.cat.art.prepareRest();cat.step(1.7);
        const dish=(solid?K.scene:root).getObjectByName('mealProp');
        for(let i=0;i<30;i++){cat.step(.05);
          const contact=dish.visible&&dish.children[1].visible&&dish.children[1].material.opacity>.35;
          if(contact&&!visibleTongue)drinkingPulses++;visibleTongue=contact;activeOnce||=dish.userData.kind==='water'&&dish.visible;
        }
        cat.key('KeyA',true);cat.key('KeyA',false);cat.step(.1);if(dish.visible)throw Error('interrupted meal still visible');
        const kind=id==='spaniel'?'chew':'snack';cat.test(kind);cat.step(2.4);
        const food=dish.visible&&dish.userData.kind,foodMotion=dish.rotation.z;
        cat.test('sitting');cat.step(2.7);
        if(!seated()||dish.visible)throw Error('food did not clear');
        let reversed=0;
        if(K.cat.art.hasSidePose){
          cat.test('sidelying');await K.cat.art.prepareSide();
          for(let i=0;i<130;i++){cat.step(.04);if(K.cat.art.rolling>.46){reversed=K.cat.art.rolling;break;}}
          cat.key('Space',true);cat.key('Space',false);cat.step(3);
          if(!seated()||K.cat.art.rolling>0)throw Error('mid-roll interruption lost the seated rig');
        }
        return {asleep,drop,gap,eye,activeOnce,drinkingPulses,food,foodMotion,reversed};
      },id);
      console.log(id,report);
      assert(report.asleep&&report.drop>report.gap*.085&&report.eye>.85);
      assert(report.activeOnce&&report.drinkingPulses>=2);
      assert.equal(report.food,id==='spaniel'?'bone':'fish');assert(Math.abs(report.foodMotion)>.035);
      assert(report.reversed>.46&&report.reversed<.7);
    }
    assert.deepEqual(errors,[]);
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
