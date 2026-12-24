// Five voices per scene, in TUNING_PRESETS order. All strings are part of the
// offline five-language catalog. Keep phrase history local to one desktop pet.
'use strict';
const CompanionVoice = (() => {
  const lines = {
    morning:[/*i18n*/ '早，窗边有光了', /*i18n*/ '早。给你留了座', /*i18n*/ '早呀，挨着你开工', /*i18n*/ '早！第一行我来', /*i18n*/ '看，晨光爬上键盘了'],
    return:[/*i18n*/ '回来啦，灯还亮着', /*i18n*/ '我只是路过你桌边', /*i18n*/ '你一来，桌角就暖了', /*i18n*/ '总算来啦，快坐好', /*i18n*/ '脚步声一响就认出你'],
    friday:[/*i18n*/ '周五啦，慢慢收工', /*i18n*/ '周末？勉强陪你吧', /*i18n*/ '周末也给我留点空呀', /*i18n*/ '周五！快给这周收个尾', /*i18n*/ '周末躲在回车键后面'],
    bedtime:[/*i18n*/ '该睡觉啦', /*i18n*/ '灯关了，我也好睡', /*i18n*/ '梦里也给你留个位置', /*i18n*/ '快去睡，明天再敲', /*i18n*/ '月亮都打哈欠了'],
    break:[/*i18n*/ '陪我起来走两步吧', /*i18n*/ '椅子也该歇会儿了', /*i18n*/ '拉拉手，一起伸个腰', /*i18n*/ '起立！先松松肩膀', /*i18n*/ '去窗边找朵云吧'],
    woken:[/*i18n*/ '我刚睡着呢…', /*i18n*/ '我在闭目思考', /*i18n*/ '再靠你睡半分钟', /*i18n*/ '谁把我的梦敲破了', /*i18n*/ '咦，梦按到哪一页了'],
    pet:[/*i18n*/ '再摸一下。', /*i18n*/ '就这一次。再一次', /*i18n*/ '呼噜声分你一半', /*i18n*/ '别停，刚揉到好地方', /*i18n*/ '摸到呼噜开关啦'],
    breath:[/*i18n*/ '呼，跟上你的节拍了', /*i18n*/ '我才没喘。呼…', /*i18n*/ '等等我，一起喘口气', /*i18n*/ '呼！敲得快冒烟啦', /*i18n*/ '刚才敲出一阵雨'],
    clothes:[/*i18n*/ '新衣服，正合身', /*i18n*/ '嗯，这件可以多穿几天', /*i18n*/ '你挑的，我好喜欢', /*i18n*/ '穿好啦！快看我', /*i18n*/ '转个身，背后也好看'],
    phones:[/*i18n*/ '新耳机，听着刚好', /*i18n*/ '嗯，这副先别收', /*i18n*/ '这一副，分你一边', /*i18n*/ '戴好啦，快放歌', /*i18n*/ '咦，耳边有颗音符'],
    fish:[/*i18n*/ '小鱼干，脆脆的', /*i18n*/ '这条鱼，勉强满分', /*i18n*/ '小鱼干分你一半', /*i18n*/ '小鱼干，下一条！', /*i18n*/ '鱼尾巴最酥啦'],
    biscuit:[/*i18n*/ '骨头饼干，咔嚓', /*i18n*/ '饼干不错，尾巴别摇', /*i18n*/ '饼干香，贴贴也香', /*i18n*/ '啪嗒，饼干一口光', /*i18n*/ '饼干怎么长得像骨头'],
    krill:[/*i18n*/ '磷虾干，海的味道', /*i18n*/ '这口磷虾，算你懂我', /*i18n*/ '磷虾干也想和你分', /*i18n*/ '再来一把磷虾干！', /*i18n*/ '小小磷虾藏着大海'],
    idle:[/*i18n*/ '我在这儿。', /*i18n*/ '我只是喜欢这个角落', /*i18n*/ '靠近一点，刚好', /*i18n*/ '歇够了，接着来！', /*i18n*/ '听，风在翻书'],
    typing:[/*i18n*/ '这一行，慢慢来', /*i18n*/ '我看着，你写吧', /*i18n*/ '你敲一下，我跟一下', /*i18n*/ '这行我先敲！', /*i18n*/ '听，键盘在打拍子'],
    curious:[/*i18n*/ '那是什么？', /*i18n*/ '就看一眼', /*i18n*/ '你在看什么呀', /*i18n*/ '慢点！没看清', /*i18n*/ '鼠标拐弯，我也拐！'],
  };
  const snacks = {cat:['kibble','fish'],dog:['boneBiscuit','biscuit'],whalegirl:['krill','krill'],whale:['krill','krill']};
  function snack(species,id) {
    const rule=snacks[species];
    return rule && rule[0]===id ? rule[1] : null;
  }

  function create(random=Math.random) {
    // The signature line leads each new conversation. For consecutive
    // prompts from the same scene, prefer a related tone, then return to
    // the pet's own voice. Keep the last two choices to avoid A-B-A-B.
    const gentle=[0,2,4], reserved=[1,0,4], lively=[3,4,2], curious=[4,0,3];
    const tones=[gentle,reserved,gentle,lively,curious];
    let previous,penultimate;
    let pending,friday='',fastAt=-Infinity;
    function phrase(scene,tune,lang) {
      const words=lines[scene];
      if(!words)return null;
      const voice=Math.max(0,TUNING_PRESETS.indexOf(activePersonality(tune)));
      let selected=voice;
      if(previous?.scene===scene && (previous.index===voice || previous.voice===voice)){
        const pool=tones[voice].filter(i=>i!==previous.index &&
          (i===voice || penultimate?.scene!==scene || i!==penultimate.index));
        if(previous.index!==voice)pool.push(voice,voice);
        selected=pool[Math.floor(random()*pool.length)];
      }
      penultimate=previous;
      previous={scene,index:selected,voice};
      return CatProfiles.translatedLabel(words[selected],lang);
    }
    function fridayNight(date){
      if(date.getDay()!==5 || date.getHours()<17 || date.getHours()>=22 || friday===date.toDateString())return false;
      friday=date.toDateString();return true;
    }
    function greeting(date){
      const hour=date.getHours();
      return fridayNight(date)?'friday':hour>=6 && hour<11?'morning':'return';
    }
    // New interactions may supply a topic for the next scheduled bubble.
    // They don't call say(), set timers or move the existing deadlines.
    function remember(scene,t){pending=scene?{scene,t}:null;}
    function ambient(date,t,quietFor){
      const topic=pending;pending=null;
      if(topic && t>=topic.t && t-topic.t<=92)return topic.scene;
      if(t-fastAt>=.6 && t-fastAt<=10 && quietFor>=.6){
        fastAt=-Infinity;
        return 'breath';
      }
      if(fridayNight(date))return 'friday';
      return quietFor<4?'typing':'idle';
    }
    return {phrase,greeting,ambient,remember,
      forget(scene){if(pending?.scene===scene)pending=null;},
      fast(t){fastAt=t;},
      clear(){pending=null;fastAt=-Infinity;}};
  }
  return {create,lines,snack};
})();
