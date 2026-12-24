// Produce the offline personality proof from actual desktop frames and the
// same localized strings used by the weekly journal. No system permissions.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const dir=process.env.INKPAW_VOICE_REVIEW||path.resolve(__dirname,'../build/beta-review');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
const output=path.join(dir,'moments');
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const context=await b.newContext({viewport:{width:424,height:434},deviceScaleFactor:1.5,locale:'zh-CN',timezoneId:'Asia/Shanghai',offline:true});
 await context.addInitScript(()=>{let seed=236;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;performance.now=()=>400;});
 await context.clock.setFixedTime(new Date('2026-12-25T17:10:00+08:00'));
 const errors=[],model=['inkpaw','ragdoll','spaniel','orange','deepseekChan'];
 context.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))errors.push(r.url());});
 for(const [i,role] of model.entries()){
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.stack));
  await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
  await page.waitForFunction(()=>window.cat?.step&&K.cat.art.mesh);
  const result=await page.evaluate(async ({i,role})=>{
    cat.freeze();cat.memory({v:1,lastSeen:Date.now(),days:{},wardrobe:{totalKeys:90000,owned:['sweater','raincoat','phonesMint']}});
    cat.options({persist:true,coat:role,wardrobe:'none',collar:'none',festival:false,language:'zh',
       keySound:'off',sound:false,musicEnabled:true,musicPhones:true,musicHeadphones:'phonesRetro',
       wardrobeOwned:['phonesMint','sweater','raincoat'],privacy:true,sleepAfter:0,deskKit:{layout:'87'},tune:{...TUNING_PRESETS[i].values,nightOn:false,breakAfter:0}});
    await K.cat.art.pending;
    function reset(){cat.reset();Object.assign(cat.state,{nextAct:1e7,nextTwitch:1e7,nextBlink:1e7,tailPhase:2});cat.step(1);}
    const pics={};
    function capture(scene) {
      const say=cat.inspect().speech,expected=CompanionVoice.lines[scene][i];
      if(say!==expected)throw Error(scene+' '+i+' '+say+' expected '+expected);
      pics[scene]=K.renderer.domElement.toDataURL().split(',')[1];
    }
    reset();
    cat.state.greetPending=true;cat.key('KeyF',true);cat.step(.21);capture('friday');cat.key('KeyF',false);
    reset();cat.pet(true,innerWidth*.53);cat.step(1.55);cat.pet(false);cat.step(.19);capture('pet');
    reset();cat.cursor(innerWidth*.96,innerHeight*.34);cat.mouseMove(480,14);cat.step(.4);capture('curious');
    reset();cat.options({wardrobe:i%2?'raincoat':'sweater'});cat.step(6.36,24);capture('clothes');
    reset();cat.test('nag');cat.step(.58);capture('break');
    reset();cat.options({musicHeadphones:'phonesMint'});cat.step(6.38,24);
    cat.setMusic({playing:true});cat.step(.95,24);capture('phones');
    return pics;
  },{i,role});
  for(const [k,v]of Object.entries(result))fs.writeFileSync(path.join(output,i+'-'+k+'.png'),Buffer.from(v,'base64'));
  if(!i){
    const read=await page.evaluate(()=>{
     const lang=['zh','zh-TW','en','ja','ko'];
     return lang.map(code=>{
       const say=x=>CatProfiles.translatedLabel(x,code);
       return {presets:TUNING_PRESETS.map(p=>[say(p.name),say(p.hint),say(weeklyMessage(p.values,'2026-12-21'))]),
          voices:Object.fromEntries(Object.entries(CompanionVoice.lines).map(([k,row])=>[k,row.map(say)]))};
     });
    });
    for(const locale of read){
      const text=Object.values(locale.voices).flat();
      assert.equal(text.length,80);
      assert.equal(new Set(text).size,80);
      assert(text.every(s=>Array.from(s).length<=14));
    }
    const template=fs.readFileSync(path.join(__dirname,'voice-review.html'),'utf8');
    const version=require('../companion/win/package.json').version;
    fs.writeFileSync(path.join(dir,'voices.html'),template.replace('__VERSION__',version)
      .replace('VOICE_DATA',()=>JSON.stringify(read).replaceAll('<','\\u003c')));
  }
  console.log(i+1,'·',Object.keys(result).length,'live reactions');await page.close();
 }
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
