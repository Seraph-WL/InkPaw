// Exercise brief input on each resting surface, including a cat that has
// rolled onto its side and the scheduled break (not a sleeping pose).
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:340,height:345}});
    await page.addInitScript(()=>{let seed=432;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const rows=await page.evaluate(()=>{
      cat.freeze();cat.options({persist:false,coat:'inkpaw',sleepAfter:60,tune:{nightOn:false,breakAfter:50}});
      const rows=[],state=cat.state,figure=K.cat.art.mesh;
      const toe=name=>figure.getObjectByName('ToeContact.'+name).getWorldPosition(K.V());
      const cap=K.keyboard.resolve('KeyG');
      K.renderer.render=()=>{};
      for(const pose of ['sleeping','board','resting','sidelying','nag','deep']){
        for(const input of ['key','move','click','wheel']){
          cat.reset();state.workStart=Date.now();state.nextAct=state.nextBlink=state.nextTwitch=1e8;
          cat.step(1.3);cat.test(pose==='deep'?'sleeping':pose);cat.step(3);
          if(pose==='deep'){state.lying.landed-=20;cat.step(2);}
          const r={pose,input,initial:K.cat.lying.amount.toFixed(2)};
          if(input==='key'){cat.key('KeyG',true);cat.key('KeyG',false);}
          if(input==='click'){cat.mouseButton(true);cat.mouseButton(false);}
          if(input==='move')cat.mouseMove(30,0);
          if(input==='wheel')cat.wheel(-1);
          for(let i=1;i<=180;i++){
            cat.step(1/60);
            if(K.cat.lying.amount<.85)r.moving??=i;
            if(!state.lying)r.upright??=i;
            if(cap.down){
              r.contact??=i;
              const center=K.keyboard.keyTop(cap,K.V());
              if(Math.min(...['L','R'].map(s=>toe(s).distanceTo(center)))<.01)r.hit??=i;
            }
            if(toe('R').distanceTo(K.mouseProp.top(K.V()))<.08)r.grip??=i;
          }
          r.nag=!!state.nag;rows.push(r);
        }
      }
      return rows;
    });
    console.table(rows);
    for(const row of rows){
      const why=JSON.stringify(row);
      assert(row.initial>.94&&!row.nag&&row.moving<=9&&row.upright<=39,why);
      if(row.input==='key')assert(row.contact>=row.upright&&row.hit===row.contact&&row.hit<=42,why);
      else assert(row.grip>=row.upright && row.grip<=57,why);
    }
    const edge=await page.evaluate(()=>{
      const state=cat.state;
      cat.reset();
      state.workStart=Date.now()-51*60000;
      state.lastInputWall=Date.now();
      cat.key('KeyG',true);cat.step(2);
      const held=K.keyboard.resolve('KeyG').down && !state.nag && !state.lying;
      cat.key('KeyG',false);cat.step(3);
      const due=!!state.nag && state.lying?.at==='desk' && K.cat.lying.amount>.94;
      cat.mouseButton(true,1);cat.mouseButton(false,1);cat.step(.1);
      const sequence=['KeyA','KeyL','KeyS','KeyK'],contacts=[],down=new Set();
      let regrip=false;
      for(let i=0;i<96;i++){
        if(i%6===0 && i<24){
          const code=sequence[i/6];
          cat.key(code,true);cat.key(code,false);
        }
        cat.step(1/60);
        const frame=cat.inspect();
        regrip ||= frame.paws.L.onMouse;
        const inBurst=contacts.length<sequence.length;
        for(const code of sequence){
          if(!K.keyboard.resolve(code).down)down.delete(code);
          else if(!down.has(code)){contacts.push(code);down.add(code);}
        }
        // During the burst, each key name should appear on its contact frame.
        if(inBurst && frame.hints.map(h=>h.key).join()!==contacts.join())
          throw Error('labels and keyboard contacts out of sync');
      }
      return {held,due,contacts,regrip,nag:!!state.nag};
    });
    assert.deepEqual(edge,{held:true,due:true,contacts:['KeyA','KeyL','KeyS','KeyK'],regrip:false,nag:false});
    const naps=await page.evaluate(()=>{
      const s=cat.state, board=K.keyboard, mesh=K.cat.art.mesh;
      const point=name=>mesh.getObjectByName(name).getWorldPosition(K.V());
      const lip=board.rearLip(0,K.V()).z;
      const snapshots=[];
      function check(condition,why){if(!condition)throw Error(why);}
      function sample(name,at){
        const toes=['L','R'].map(side=>point('ToeContact.'+side));
        const onKeys=at==='board';
        check(s.lying?.at===at && K.cat.lying.amount>.95,name+' wrong resting surface');
        check(['L','R'].every(side=>point('HindPaw.'+side).z<lip),name+' rear paw on board');
        check(toes.every(p=>onKeys ? p.z>lip && p.z<board.group.position.z+.05 : p.z<lip-.20),
          name+' front paws at wrong depth');
        const weighted=DeskLayouts.build().rows.flat().map(([code])=>board.resolve(code)).filter(k=>k?.weight);
        check(!!weighted.length===onKeys,name+' phantom or missing pressure');
        for(const k of weighted){
          const p=board.keyTop(k,K.V());
          check(toes.some(toe=>Math.hypot(toe.x-p.x,toe.z-p.z)<.15),name+' stray pressure on '+k.code);
        }
        snapshots.push({name,at,roll:K.cat.art.rolling,weighted:weighted.length});
      }
      function reset(tune={}){
        cat.reset();cat.options({cup:false,tune:{nightOn:false,...tune}});
        s.nextAct=s.nextTwitch=s.nextBlink=1e8;cat.step(1);
      }
      // Jump only the inactivity timers. The lowering, rollover and return
      // still advance on the normal animation clock.
      reset();s.lastInput-=62;cat.step(3);sample('asleep','desk');
      s.lastInput-=3600;s.lying.landed-=3600;cat.step(5);sample('deep','desk');
      check(K.cat.art.rolling>.95,'desk roll missing');
      reset();cat.test('board');cat.step(3);s.lying.landed-=30;cat.step(2);
      sample('manual','board');check(K.cat.art.rolling===0,'rolled across the caps');
      reset({sprawlAfter:1});s.lastInput-=180;cat.step(3);sample('timer','board');
      cat.options({tune:{sprawlAfter:0}});cat.step(5);sample('disabled','desk');
      for(const code of ['KeyG','ShiftLeft','Space']){
        reset();cat.key(code,true);cat.step(.5);
        s.lastInput-=300;s.nextAct=0;cat.step(.5);
        check(!s.scene && !s.lying && board.resolve(code).down,code+' interrupted while held');
        cat.key(code,false);cat.step(3);
        check(!s.asleep && !s.lying && !s.scene,code+' slept after release');
      }
      reset();cat.visible(false);s.lastInput-=300;cat.visible(true);cat.step(3);
      check(!s.asleep && !s.lying,'hidden time counted as idle');
      return snapshots;
    });
    console.table(naps);
    if(process.env.RESUME_REPORT)require('node:fs').writeFileSync(process.env.RESUME_REPORT,
      JSON.stringify({hz:60,rows,edge,naps},null,2)+'\n');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
