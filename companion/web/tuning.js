// The keys form the saved-profile format on both platforms.
'use strict';
function defaultSprawlAfter(coat = 'inkpaw') {
  return coat === 'inkpaw' ? 0 : 3;
}
const {schema:TUNING_SCHEMA, initial:TUNING, personalities:TUNING_PRESETS} = (() => {
  const toggle = (key, label, def, hint) => ({type:'toggle', key, label, def, hint});
  function slider(key, label, def, min, max, step, unit, hint) {
    return {type:'range', key, label, def, min, max, step, unit, hint};
  }
  const minutes = '分钟';
  const bedtime = slider('nightAt','几点算深夜',23.5,21,26,.5,'');
  bedtime.fmt = hour => {
    const minutes = Math.round(hour * 60) % 1440;
    return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2,'0')).join(':');
  };
  const schema = [
    // Preset values and linked switches still need import validation.
    slider('typeRate',null,9,4,20,1),
    slider('mashKeys',null,4,3,8,1),
    slider('petLimit',null,4,2,30,1),
    slider('wakeAnnoy',null,60,0,100,5),
    slider('crossAt',null,60,20,100,5),
    slider('calmRate',null,10,2,50,1),
    toggle('slamOn',null,true),
    toggle('slamOnlyFast',null,true),
    slider('thumpRate',null,2.6,1,5,.1),
    slider('curiousSpeed',null,1400,300,4000,100),
    slider('pupilSize',null,230,100,300,10),
    slider('curiousHold',null,2,.5,6,.5),
    slider('mouseGain',null,65,20,200,5),
    toggle('catMouse',null,false),
    slider('purrAfter',null,1.5,.5,10,.5),
    slider('blinkBack',null,60,0,100,5),
    toggle('gamepadOn',null,false),
    slider('purrVolume','呼噜音量',65,0,100,5,'%'),
    slider('sprawlAfter','睡多久后霸占键盘',defaultSprawlAfter(),0,30,1,minutes,'入睡后再等这么久，它就会挪到键盘上。设为 0 可关闭。'),
    slider('pomoFocus','专注时长',25,5,60,5,minutes),
    slider('pomoBreak','休息时长',5,1,30,1,minutes),
    slider('clockSize','番茄钟大小',105,60,210,5,'%'),
    slider('breakAfter','连续工作多久提醒休息',50,0,120,5,minutes,'收到休息提醒时，摸头可推迟 10 分钟。停止工作满 3 分钟会重新计时，设为 0 可关闭提醒。'),
    toggle('nightOn','深夜催睡',true,'超过设定时间还在操作电脑，宠物会打哈欠、提醒你休息。'),
    bedtime,
    toggle('annoyOn','允许烦躁时捶桌与摔键盘',true),
    toggle('curiousOn','快速晃鼠标时好奇张望',true),
    slider('needyAfter','只用鼠标久了主动来找存在感',3,0,30,1,minutes)
  ];
  const personalities = [
    [/*i18n*/ '随和',/*i18n*/ '安静陪敲，照着你的节奏慢慢来。',{}],
    [/*i18n*/ '高冷',/*i18n*/ '喜欢独处，摸一会儿就会走神。',{blinkBack:25, curiousSpeed:2000, needyAfter:0, petLimit:3, purrAfter:4, typeRate:8}],
    [/*i18n*/ '粘人',/*i18n*/ '爱被摸头，也常主动来找你。',{blinkBack:95, calmRate:30, needyAfter:2, petLimit:30, purrAfter:.5, wakeAnnoy:0}],
    [/*i18n*/ '急性子',/*i18n*/ '敲急了会捶桌，转眼又消了气。',{blinkBack:35, calmRate:12, crossAt:40, mashKeys:3, petLimit:2, thumpRate:3.5, typeRate:6, wakeAnnoy:80}],
    [/*i18n*/ '机灵',/*i18n*/ '鼠标一晃就瞪圆眼睛，哪儿热闹看哪儿。',{blinkBack:80, curiousHold:4.5, curiousSpeed:900, mashKeys:3, pupilSize:300, wakeAnnoy:60}]
  ].map(([name, hint, values]) => ({name, hint, values}));
  return {schema, personalities, initial:Object.fromEntries(schema.map(m => [m.key, m.def]))};
})();

// Independent switches don't change who is speaking. Keep the same voice
// in the settings window, the desktop and the printed weekly letter.
const temperamentTraits = TUNING_SCHEMA.filter(m=>!m.label && !['gamepadOn','slamOn'].includes(m.key));
const quickTemper = TUNING_PRESETS[3];
function activePersonality(tune) {
  return TUNING_PRESETS.find(p=>temperamentTraits.every(({key,def})=>{
    const v=tune?.[key] ?? def;
    // Saved presets contain the individual values. The gentler cooldown
    // must not change an existing quick-tempered pet's voice or weekly note.
    if(p===quickTemper && key==='calmRate' && v===9)return true;
    return v===(p.values[key] ?? def);
  }));
}

function weeklyMessage(tune, weekKey) {
  const preset=activePersonality(tune);
  const notes = {
    随和:[/*i18n*/ '你停下来想事情的时候，我替你把键盘捂暖了。',
          /*i18n*/ '把这周的敲键声折好，塞进信封，寄给你。'],
    高冷:[/*i18n*/ '我只是喜欢这盏灯……明天你也来开吧。',
          /*i18n*/ '顺路来看看你而已，哪有天天在等。'],
    粘人:[/*i18n*/ '下次按空格的时候，顺手也摸摸我，好吗？',
          /*i18n*/ '这封信有点鼓，我偷偷往里面塞了一个抱抱。'],
    急性子:[/*i18n*/ '这周有几次敲得急，消了气又想和你一起敲。',
          /*i18n*/ '刚才还在捶桌呢。好啦好啦，明天也给你留座！'],
    机灵:[/*i18n*/ '这周我发现，鼠标转个弯，灵感也会跟过来。',
          /*i18n*/ '你忙着写，我忙着找。瞧，信角藏着一枚印！'],
  };
  const lines = notes[preset?.name] || notes.随和;
  return lines[Math.abs(Math.floor(Date.parse(weekKey) / 604800000)) % lines.length];
}
