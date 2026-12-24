// Check the real type size through the two tightest animated spaces. The
// first cue on each visit uses that particular kind of companion's own line.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url'),{chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
const out=process.env.INKPAW_VOICE_REVIEW;
(async()=>{
  if(out)fs.mkdirSync(out,{recursive:true});
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const [width,height,id,lang,epoch,phase] of [
      [324,332,'maine','ja',400,2],[144,147,'spaniel','zh',400,2],
      [144,147,'maine','ja',23538,30*.521],[144,147,'ragdoll','ja',12740,16*.521]
    ]){
      const p=await b.newPage({viewport:{width,height},deviceScaleFactor:2,offline:true});
      await p.addInitScript(time=>{let n=31;Math.random=()=>(n=n*48271%2147483647)/2147483647;performance.now=()=>time;},epoch);
      await p.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
      await p.waitForFunction(()=>window.cat?.inspect && K.cat.art.mesh);
      const report=await p.evaluate(async({id,lang,phase})=>{
        cat.freeze();
        const {scene,camera,renderer}=K;
        cat.options({coat:id,wardrobe:'none',festival:false,persist:false,language:lang,tune:{...TUNING_PRESETS[4].values,nightOn:false}});
        await K.cat.art.pending;
        const dog=id==='spaniel';
        if(!dog){
          const definition=K.cat.currentDefinition(id);
          definition.shape={...definition.shape,girth:1.18,tail:1.5};
          cat.options({coat:'custom',custom:{definition},persist:false});await K.cat.art.pending;
        }
        cat.reset();cat.state.tailPhase=phase;cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;cat.step(.72);
        if(dog){
          cat.test('sleeping');cat.step(4);
          cat.state.lying.landed-=19;cat.step(5);
          cat.key('Space',true);cat.key('Space',false);
        }else{
          cat.test('bubble');cat.test('turnaround');
        }
        let min=Infinity,critical,seen=0;
        const text=cat.inspect().speech;
        const goal=CatProfiles.translatedLabel(CompanionVoice.lines[dog?'woken':'idle'][4],lang);
        if(text!==goal)throw Error('wrong test line '+text);
        for(let i=1;i<=(dog?49:136);i++){
          cat.step(1/60);
          if(i<(dog?13:68))continue;
          const s=scene.getObjectByName('petSpeech');
          if(!s||!s.visible)throw Error('lost the label');
          const center=s.getWorldPosition(K.V()),depth=-center.clone().applyMatrix4(camera.matrixWorldInverse).z;
          const h=s.scale.y*camera.projectionMatrix.elements[5]*innerHeight/(2*depth);
          const line=h*132/s.material.map.image.height;
          if(line<min){
            min=line;
            critical=renderer.domElement.toDataURL();
          }
          seen++;
        }
        return {text,min,critical,seen};
      },{id,lang,phase});
      console.log(id,report.text,report.seen,'frames, smallest line',report.min,'threshold',.065*Math.min(width,height));
      if(out)fs.writeFileSync(path.join(out,id+'-'+width+'-voice.png'),Buffer.from(report.critical.split(',')[1],'base64'));
      assert(report.min>=.065*Math.min(width,height),id+' unreadable');
      await p.close();
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
