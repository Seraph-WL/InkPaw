// Compare the same scene before/after a rendering change. CDP TaskDuration is renderer-thread
// work, not total process CPU. Heap is sampled after GC and excludes GPU/WebView allocations.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--allow-file-access-from-files','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try {
    const page=await browser.newPage({viewport:{width:360,height:368}});
    const session=await page.context().newCDPSession(page);await session.send('Performance.enable');
    await page.goto(pathToFileURL(path.resolve(process.argv[2]||'companion/web','index.html')).href+'?dev&nopointer');
    await page.evaluate(()=>cat.options({festival:false,privacy:false,sleepAfter:60,tune:{nightOn:false}}));
    await page.evaluate(()=>{
      // Count one desktop frame with all of its actor-mask passes.
      K.renderer.info.autoReset=false;
      K.scene.onBeforeRender=()=>K.renderer.info.reset();
      window.benchFrames=0;
      K.scene.onAfterRender=()=>++window.benchFrames;
    });
    await page.waitForTimeout(3500);
    async function snap(){
      await session.send('HeapProfiler.collectGarbage');
      const perf=Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
      const gpu=await page.evaluate(()=>({frames:window.benchFrames,draws:K.renderer.info.render.calls,geometries:K.renderer.info.memory.geometries,textures:K.renderer.info.memory.textures,ticks:cat.state.ticks}));
      return {time:perf.Timestamp,cpu:perf.TaskDuration,heap:perf.JSHeapUsedSize,...gpu};
    }
    for(const mode of ['idle','typing','hidden']){
      if(mode==='typing')await page.evaluate(()=>{let i=0;window.play=setInterval(()=>{const k=['KeyA','KeyJ','Space','KeyF'][i++%4];cat.key(k,true);cat.key(k,false);},125);});
      if(mode==='hidden')await page.evaluate(()=>{clearInterval(window.play);cat.visible(false);});
      const start=await snap();await page.waitForTimeout(4000);const end=await snap();
      console.log(JSON.stringify({mode,cpuPercent:+(100*(end.cpu-start.cpu)/(end.time-start.time)).toFixed(2),fps:+((end.frames-start.frames)/(end.time-start.time)).toFixed(1),heapMiB:+(end.heap/1048576).toFixed(2),draws:end.draws,textures:end.textures,geometries:end.geometries,ticks:end.ticks-start.ticks}));
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
