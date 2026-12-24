// Exercise the same scene entry points used by the native hosts. Only the test
// clock changes; the keyboard, mouse, face, tail and speech use production code.
async function checkMoodTiming(){
  cat.freeze();await K.cat.art.pending;
  const reports=[], expect=(test,msg)=>{if(!test)throw Error(msg);};
  let lastWake;
  const woke=()=>{
    const line=cat.inspect().speech;
    expect(CompanionVoice.lines.woken.includes(line),'吵醒后使用了其他场景的台词');
    expect(line!==lastWake,'连续两次吵醒重复同一句话');
    lastWake=line;
    return true;
  };
  let wall=new Date(2026,11,4,15).getTime();
  const original=Date.now;
  Date.now=()=>wall;
  const step=seconds=>{
    for(let i=0;i<Math.round(seconds*60);i++){wall+=1000/60;cat.step(1/60);}
  };
  const reset=(tune={})=>{
    cat.reset();cat.options({coat:'inkpaw',persist:false,language:'zh',sleepAfter:120,festival:false,
      tune:{nightOn:false,breakAfter:0,...tune}});
    cat.state.nightSaidAt=cat.state.lastInputWall=0;
    cat.state.nextAct=cat.state.nextChatter=1e6;step(.1);
  };
  const tap=(stamp=wall)=>{cat.key('KeyF',true,stamp);cat.key('KeyF',false,stamp);};
  try{
    for(const [name,input] of [['键盘',tap],['鼠标',()=>cat.mouseMove(12,3)]]){
      reset();cat.sleepNow();step(1);input();
      expect(!cat.state.asleep&&cat.state.cross&&woke(),name+' 未立即回应吵醒');
      const since=cat.state.crossSince;
      for(let i=0;i<9;i++){cat.mouseMove(8,0);step(1/60);}
      expect(since===cat.state.crossSince&&cat.inspect().angerMark,'连续鼠标消息重启了起床气，或怒纹未显示');
      // The tail cannot land a standing thump while its flank is on the
      // desk. Keep the input response deadline separate from the impact.
      let rise=0;
      while(K.cat.lying.amount>=.2 && rise++<90){
        expect(cat.state.lastSlam<=since,'身体趴卧时提前拍桌');step(1/60);
      }
      expect(K.cat.lying.amount<.2,'吵醒后没有起身');
      let contact=null;
      for(let i=0;i<27;i++){
        step(1/60);
        if(contact===null && cat.state.lastSlam>since){
          const tip=K.cat.art.mesh.getObjectByName('TailContact').getWorldPosition(K.V());
          contact=tip.y-K.keyboard.surfaceAt(tip.x,tip.z);
        }
      }
      expect(contact!==null && Math.abs(contact)<.035,name+'起床气没有实际拍桌 '+contact);
      step(1);expect(!cat.state.cross,'起床气未消退');reports.push(name+'吵醒当下回应，一次拍桌反应');
    }
    for(const [tune,input] of [[{wakeAnnoy:0},tap],[{annoyOn:false},tap],[{},()=>cat.pet(true,130)]]){
      reset(tune);cat.sleepNow();step(.8);input();expect(!cat.state.asleep&&!cat.state.cross&&cat.state.annoy===0,'轻柔唤醒或关闭敏感度依然生气');
    }
    reset();let crossed=false,tossed=false;
    for(let i=0;i<302;i++){tap();step(7/60);crossed||=cat.state.cross;tossed||=!!cat.state.boardSlam;}
    expect(!crossed&&!tossed&&cat.state.annoy===0,'普通速度连续输入触发怒气或摔键盘');
    reports.push('每秒8.57键持续35秒，保持平静');
    reset();let count=0;
    while(count++<100&&cat.state.annoy<.54){tap();step(1/12);}
    const charge=cat.state.annoy;
    expect(charge>=.54&&!cat.state.cross,'未抵达临界点前');
    step(.34);expect(!cat.state.cross&&cat.state.annoy===charge,'松手后继续积累或发火');
    step(.8);tap();expect(!cat.state.cross,'一次慢敲触发上段快打的延迟反应');
    reports.push('临界点停手后不追加烦躁');
    reset();let strikes=0;
    for(;strikes<110;strikes++){
      tap();if(cat.state.cross)break;
      step(1/12);expect(!cat.state.cross,'在两个按键之间触发生气');
    }
    expect(strikes>=24&&strikes<90&&cat.inspect().speech==='慢一点嘛！','持续快打未在当前按键反馈');
    step(1/60);expect(cat.inspect().angerMark,'达标后首个绘制帧未见怒纹');
    reports.push('每秒12键持续 '+(strikes/12).toFixed(2)+' 秒，在按键当下生气');
    reset();for(let i=0;i<90;i++){tap(wall-1250);step(1/60);}
    expect(!cat.state.cross&&cat.state.annoy===0,'积压的旧输入触发新怒气');
    reset();let fastSlam=false;
    for(let i=0;i<380;i++){tap();fastSlam||=Number.isFinite(cat.state.boardSlam);step(1/12);}
    expect(fastSlam,'持续高速30秒没有摔键盘');
    reports.push('持续高速摔键盘，过期输入不误触');
    const at=(hour,minute,day=4)=>{wall=new Date(2026,11,day,hour,minute).getTime();};
    reset({nightOn:true});at(23,29);tap();step(.1);expect(!cat.state.nightSaidAt,'提前催睡');
    at(23,30);cat.wheel(1);step(.1);expect(cat.inspect().speech==='该睡觉啦','到点且在使用电脑时未催睡');
    const said=cat.state.nightSaidAt;step(5);at(23,58);tap();step(.1);
    expect(cat.state.nightSaidAt===said,'半小时内重复催睡');
    at(0,0,5);step(.5);tap();step(.1);expect(cat.state.nightSaidAt>said,'跨午夜未再提醒');
    reset({nightOn:true,nightAt:25});at(0,59,5);tap();step(.1);expect(!cat.state.nightSaidAt,'自定义凌晨时间提前提醒');
    at(1,0,5);cat.sleepNow();step(.4);tap();step(.1);
    expect(woke()&&!cat.state.nightSaidAt,'夜间提醒抢掉了吵醒反馈');
    step(2.4);expect(CompanionVoice.lines.bedtime.includes(cat.inspect().speech),'吵醒反应结束后漏掉催睡');
    reset({nightOn:true});at(2,0,5);step(.2);expect(!cat.state.nightSaidAt,'无人使用时催睡');
    at(6,0,5);tap();step(.1);expect(!cat.state.nightSaidAt,'早上六点以后依旧催睡');
    reset({nightOn:false});at(23,45);tap();step(.1);expect(!cat.state.nightSaidAt,'关闭提醒后仍然催睡');
    reports.push('23:30、午夜、自定义凌晨时间、06:00、关闭提醒及气泡冲突检查通过');
    return reports;
  }finally{Date.now=original;}
}
module.exports=checkMoodTiming;
if(require.main===module)(async()=>{
  const {chromium}=require('./chromium-file-scene.cjs');
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:240,height:245}});
    const {pathToFileURL}=require('node:url'),path=require('node:path');
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.inspect&&K.cat.art.mesh?.getObjectByName('InkPawRig'));
    console.log((await page.evaluate(checkMoodTiming)).join('\n'));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
