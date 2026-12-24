// Exercise the catalog, the personality selector and the real speech/meal
// pipeline. Don't advance the idle clock merely to accommodate a new topic.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
const code=['locales/catalog','cat-profiles','tuning','companion-voice'].map(f=>fs.readFileSync(path.join(web,f+'.js'),'utf8')).join('\n');
const {bank,presets,match,mail,translate}=vm.runInNewContext(code+
  '\n;({bank:CompanionVoice,presets:TUNING_PRESETS,match:activePersonality,mail:weeklyMessage,translate:CatProfiles.translatedLabel})');
const scenes=['morning','return','friday','bedtime','break','woken','pet','breath','clothes','phones','fish','biscuit','krill','idle','typing','curious'];
const names=['随和','高冷','粘人','急性子','机灵'];
assert.deepEqual(Object.keys(bank.lines),scenes);
assert.deepEqual(Array.from(presets,p=>p.name),names);
const locales=['zh-CN','en','ja','zh-TW','ko'];
let lines=0;
for(const lang of locales){
  const all=new Set();
  for(const [scene,row] of Object.entries(bank.lines)){
    assert.equal(row.length,5);
    for(const [i,text] of row.entries()){
      const label=translate(text,lang);
      assert(label&&label.trim()===label&&[...label].length<=14,[lang,scene,label].join(' '));
      assert(!all.has(label),'reused '+label);all.add(label);
      if(['en','ko'].includes(lang))assert.doesNotMatch(label,/\p{Script=Han}/u);
      if(lang==='ja')assert.match(label,/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u);
      const tune={...presets[i].values,pomoBreak:17,annoyOn:false,curiousOn:false,needyAfter:0,slamOn:false};
      assert.equal(match(tune),presets[i]);
      const v=bank.create();
      assert.equal(v.phrase(scene,tune,lang),label);
      let previous=label;
      for(let n=0;n<40;n++){
        const next=v.phrase(scene,tune,lang);
        assert.notEqual(next,previous);previous=next;
      }
      lines++;
    }
  }
  assert.equal(all.size,80);
  for(const key of ['2026-12-14','2026-12-21']){
    const notes=presets.map(p=>translate(mail(p.values,key),lang));
    assert.equal(new Set(notes).size,5,lang);
  }
}
assert.equal(match({calmRate:5,blinkBack:30}),undefined);
const savedQuick={...presets[3].values,calmRate:9};
assert.equal(match(savedQuick),presets[3]);
assert.equal(mail(savedQuick,'2026-12-21'),mail(presets[3].values,'2026-12-21'));
for(const [idx,preset] of presets.entries()){
  for(const edge of [0,.999999]){
    const speaker=bank.create(()=>edge);
    for(const scene of scenes){
      const words=bank.lines[scene];
      const first=speaker.phrase(scene,preset.values,'zh-CN');
      const second=speaker.phrase(scene,preset.values,'zh-CN');
      assert.equal(first,words[idx]);
      assert.notEqual(second,first);
      speaker.phrase(scene==='idle'?'break':'idle',preset.values,'zh-CN');
      assert.equal(speaker.phrase(scene,preset.values,'zh-CN'),first,
        'a new topic starts in the selected voice');
    }
  }
}
const v=bank.create(()=>0);
const friday=new Date(2026,11,25,17,0),day=new Date(2026,11,22,11,0);
assert.equal(v.greeting(new Date(2026,11,25,16,59)),'return');
assert.equal(v.greeting(friday),'friday');
assert.equal(v.ambient(friday,1,10),'idle','only one Friday greeting');
assert.equal(v.greeting(new Date(2026,11,25,9)),'morning');
assert.equal(v.greeting(new Date(2026,11,25,2)),'return','no morning greeting before dawn');
assert.equal(v.greeting(new Date(2026,11,25,6)),'morning');
const pending=bank.create();
pending.remember('fish',10);pending.forget('phones');
assert.equal(pending.ambient(day,12,15),'fish');
pending.remember('phones',13);pending.forget('phones');
assert.equal(pending.ambient(day,14,15),'idle');
v.fast(0);assert.equal(v.ambient(day,.2,.2),'typing');
assert.equal(v.ambient(day,1.2,1.2),'breath');
v.remember('clothes',2);v.remember('phones',2.5);
assert.equal(v.ambient(day,6,9),'phones');assert.equal(v.ambient(day,7,12),'idle');
v.remember('fish',8);assert.equal(v.ambient(day,120,10),'idle');
assert.equal(bank.snack('dog','krill'),null);
assert.equal(bank.snack('cat','boneBiscuit'),null);
assert.equal(bank.snack('whalegirl','kibble'),null);
assert.equal(lines,400);
console.log('80 unique lines × five languages, 16 scenes, 5 weekly voices and 16,000 repeat checks');
async function run(){
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await b.newPage({viewport:{width:360,height:368},locale:'zh-CN',timezoneId:'Asia/Shanghai',offline:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
    await p.clock.setFixedTime(new Date('2026-12-22T14:15:00+08:00'));
    await p.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await p.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
    const actual=await p.evaluate(async()=>{
      cat.freeze();
      const results={};
      const expect=(condition,message)=>{if(!condition)throw Error(message+' / '+cat.inspect().speech)};
      const speech=scene=>{
        const line=cat.inspect().speech;
        expect(CompanionVoice.lines[scene].includes(line),scene);
        results[scene]=line;
      };
      const fresh=async (coat='inkpaw',index=0,tuning={})=>{
        cat.options({persist:true,language:'zh',wardrobe:'none',musicHeadphones:'phonesRetro',musicEnabled:true,musicPhones:true,
          sleepAfter:0,festival:false,inputMode:'exact',coat,tune:{...TUNING_PRESETS[index].values,nightOn:false,breakAfter:0,...tuning}});
        await K.cat.art.pending;
        cat.reset();
        Object.assign(cat.state,{nextAct:1e7,nextBlink:1e7,lastInputWall:0,greetPending:false});
        cat.step(.8,30);
      };
      const stock={totalKeys:75000,owned:['phonesMint','sweater','raincoat']};
      cat.memory({lastSeen:Date.now(),v:1,days:{},wardrobe:stock});
      await fresh();
      const early=cat.state.nextChatter;
      for(let i=0;i<14;i++)cat.options({wardrobe:i%2?'sweater':'raincoat'});
      expect(!cat.inspect().speech && cat.state.nextChatter===early,'no wardrobe burst');
      cat.step(6.4,24);speech('clothes');
      const next=cat.state.nextChatter;
      cat.options({musicHeadphones:'phonesMint'});
      cat.step(4,24);
      expect(cat.state.nextChatter===next && !cat.inspect().speech,'headphone did not add a trigger');
      cat.state.nextChatter=0;cat.step(.14);speech('phones');
      await fresh();cat.options({musicHeadphones:'phonesMint'});cat.options({musicPhones:false});
      cat.state.nextChatter=0;cat.step(.1);speech('idle');
      await fresh();cat.options({wardrobe:'raincoat'});cat.setSecureInput(true);cat.step(.2);
      cat.setSecureInput(false);cat.step(1);cat.state.nextChatter=0;cat.step(.1);speech('idle');
      await fresh();cat.options({wardrobe:'sweater'});cat.options({coat:'white'});
      await K.cat.art.pending;cat.state.nextChatter=0;cat.step(.1);speech('idle');
      await fresh();cat.options({wardrobe:'raincoat'});cat.options({wardrobe:'none'});
      cat.state.nextChatter=0;cat.step(.1);speech('idle');
      await fresh();
      cat.state.greetPending=true;cat.key('KeyA',true);cat.key('KeyA',false);speech('return');
      await fresh('inkpaw',0,{annoyOn:false});
      for(let i=0;i<31;i++){cat.key('KeyG',true);cat.key('KeyG',false);cat.step(1/12);}
      cat.step(1);cat.state.nextChatter=0;cat.step(.1);speech('breath');
      await fresh();cat.test('nag');cat.step(.1);speech('break');
      for(const [id,food,key]of [['inkpaw','kibble','fish'],['spaniel','boneBiscuit','biscuit'],['deepseekChan','krill','krill']]){
        await fresh(id);
        let count=0;
        expect(K.requestCare(food,()=>{count++;return true;}),'serve '+id);
        const due=cat.state.nextChatter;
        for(let i=0;i<18;i++){
          cat.step(1,24);
          expect(!cat.inspect().speech,'meal added speech before the original deadline');
        }
        expect(count===1&&cat.state.nextChatter===due,'bite confirmed once');
        cat.step(2.2,24);speech(key);
      }
      await fresh();
      cat.options({pomodoro:true});cat.state.greetPending=true;
      cat.key('KeyG',true);cat.key('KeyG',false);cat.step(.2);
      expect(!cat.inspect().speech,'a greeting interrupted focus');
      cat.options({pomodoro:false});
      await fresh();
      const untalkative=cat.state.nextChatter;
      cat.options({inputMode:'paused'});cat.options({wardrobe:'sweater'});
      cat.step(8,24);
      expect(!cat.inspect().speech && cat.state.nextChatter===untalkative,'paused');
      await fresh('inkpaw',4);
      const base=cat.inspect().pupils[0];
      cat.mouseMove(245,20);cat.step(.24);
      expect(cat.inspect().pupils[0]>base*1.25 && cat.state.curiousUntil>cat.state.lastMouse,'curious gaze');
      speech('curious');
      await fresh('inkpaw',3);
      cat.test('annoy');cat.step(.12);expect(cat.state.cross,'impatient response');
      const calm=TUNING.calmRate;
      expect(calm>10&&TUNING.slamOn && TUNING.thumpRate===3.5,'impatient still expressive');
      cat.step(4.6,24);expect(cat.state.cross,'a full comic outburst still plays');
      cat.step(.7,24);expect(!cat.state.cross,'quick temper settles in under 5.5 seconds');
      await fresh();cat.test('annoy');cat.step(5.42,24);
      expect(cat.state.cross,'other personalities keep their existing recovery');
      cat.step(.88,24);expect(!cat.state.cross,'regular calm down');
      return results;
    });
    assert.deepEqual(errors,[]);
    console.log('Actual desktop reactions:',actual);
  }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
