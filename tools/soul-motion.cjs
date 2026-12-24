'use strict';
const path=require('path'),fs=require('fs'),{pathToFileURL}=require('url');
const {spawn}=require('child_process'),{once}=require('events');
const {chromium}=require('../tests/chromium-file-scene.cjs');
const output=path.resolve(__dirname,'../build/soul-review');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
fs.mkdirSync(output,{recursive:true});
const d=fs.mkdtempSync(path.join(output,'.take-'));
const file=pathToFileURL(web+'/index.html').href+'?dev&nopointer';
const pets=['inkpaw','ragdoll','spaniel','deepseekChan'];
const colors=['milk','moon','ash','pond'];
const labels=['墨爪','布偶猫','英国可卡犬','蓝色大肥鱼'];
const chapters=[
  [0,'案头活字','轻按字块，伙伴转头看向桌角'],
  [2,'暖冬毛衣','手动穿衣，圣诞帽与领口配饰保留'],
  [4,'思考戴镜','戴上耳机时帽子暂避，小圆眼镜留在鼻梁上'],
  [7,'等你拍板','有杯时轻敲两下'],
  [9.6,'等你拍板','没有杯子时，换成轻轻挥动的小黄旗'],
  [12.3,'报错歪镜','眼镜歪向一侧，轻拍桌面'],
  [14.6,'完工撒花','眯眼、伸腰，撒下十片小纸屑'],
  [17,'明黄雨衣','高领收起颈饰，短袖给手腕和爪子留出空间'],
  [20,'伸个懒腰','后背的帽兜随肩背起伏'],
  [24.8,'靠着手臂睡一会儿','衣料跟随躯干蜷起'],
  [29.3,'回到桌边','伸爪坐稳，准备继续陪伴'],
  [32.2,'桌边探头','沿屏幕边界收起键鼠与摆件'],
  [34.4,'再往外看一眼','移近小脑袋，伙伴向外探身'],
  [36.4,'回到桌面','键鼠与桌角布置恢复原位']
];
const duration=38.4,fps=30;
// The four local frames advance the same simulation clock. A desktop
// screenshot captures real rig poses, collision feedback and overlays.
const demo=d+'/motion.html';
fs.writeFileSync(demo,`<!doctype html><html lang=zh-CN><meta charset=utf-8><style>
*{box-sizing:border-box}body{margin:0;background:#f7f4eb;color:#24252f;font-family:"PingFang SC",sans-serif;padding:33px 41px}
header{height:85px;display:flex;align-items:center;border-bottom:2px solid #1e2230;padding-bottom:26px}
b{font:900 31px/1 "Songti SC";border:3px solid #bc4332;border-radius:6px;padding:6px;color:#bc4332;transform:rotate(-5deg);margin-right:19px}
h2{font:900 32px Georgia;margin:0}.bar{margin-left:29px;color:#706962;font-weight:500;font-size:23px;border-left:2px solid #baa98d;padding-left:29px}
#time{font:600 22px ui-monospace,monospace;margin-left:auto}
main{display:grid;grid-template-columns:repeat(4,448px);gap:15px;margin:28px 0}
article{overflow:hidden;border:2px solid #28252d;border-radius:16px;box-shadow:0 4px #27252e;background:#fffdf6}
iframe{width:444px;height:455px;display:block;border:0;background:radial-gradient(ellipse at center,#fff,#fbf7eb);pointer-events:none}
.ash iframe{background:radial-gradient(ellipse at center,#fdfcf8,#f2eadd)}
.moon iframe{background:radial-gradient(ellipse at center,#fefaff,#eeeaf1)}
.pond iframe{background:radial-gradient(ellipse at center,#fafdff,#ecf4f5)}
label{height:57px;border-top:1px solid #e4dccc;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:650}
footer{display:flex;align-items:center;gap:21px;min-height:60px}#number{background:#f7c94a;border:2px solid #27252e;padding:5px 12px;border-radius:9px;font:850 23px/1 ui-monospace}
#chapter{font:900 32px "Songti SC"}#note{color:#585259;font-size:23px}#track{margin-left:auto;flex:0 0 421px;height:9px;border-radius:12px;background:#dbd5c5;overflow:hidden}#fill{height:100%;background:#bb412e}
</style><header><b>墨爪</b><h2>InkPaw</h2><div class=bar>桌边日常　·　3D 动作实拍</div><div id=time></div></header>
<main>${pets.map((coat,i)=>'<article class="'+colors[i]+'"><iframe src="'+file+'&n='+i+'"></iframe><label>'+labels[i]+'</label></article>').join('')}</main>
<footer><span id=number></span><span id=chapter></span><span id=note></span><div id=track><div id=fill></div></div></footer></html>`);
(async()=>{
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let proc,closed;
try{
const p=await b.newPage({viewport:{width:1920,height:784},deviceScaleFactor:1,locale:'zh-CN'});
await p.clock.setFixedTime(new Date(2026,11,22,14));
const errors=[];
p.on('pageerror',e=>errors.push(e.stack));
await p.goto(pathToFileURL(demo).href);
const scenes=p.frames().slice(1);
if(scenes.length!==4)throw Error(scenes.length+' scenes');
await Promise.all(scenes.map(async(f,i)=>{
 await f.waitForFunction(()=>window.cat?.step&&K.cat?.art?.mesh);
 await f.evaluate(async ({coat,i})=>{
   cat.freeze();
   cat.options({coat,language:'zh',collar:'red',wardrobe:'none',festival:true,wardrobeOwned:['sweater','raincoat','phonesRetro','phonesBloom','phonesMint','phonesVinyl'],
       deskKit:{layout:'108'},deskGlyphs:['清','欢','福'],shopDecor:'lamp',musicEnabled:true,musicPhones:true,
       musicHeadphones:['phonesRetro','phonesBloom','phonesMint','phonesVinyl'][i],privacy:true,keySound:'off',sound:false,cup:true,persist:false,tune:{nightOn:false}});
   await K.cat.art.pending;cat.reset();cat.state.nextAct=cat.state.nextChatter=cat.state.nextTwitch=1e7;
   cat.step(.83);
   window.advance=f=>{
     if(f===12)cat.tap('press');
     if(f===60)cat.options({wardrobe:'sweater'});
     if(f===120)cat.setAgent({state:'thinking'});
     if(f===144)cat.setMusic({playing:true});
     if(f===191)cat.setMusic({playing:false});
     if(f===210)cat.setAgent({state:'waiting'});
     if(f===281){cat.setAgent({state:'idle'});cat.options({cup:false});}
     if(f===288)cat.setAgent({state:'waiting'});
     if(f===363){cat.setAgent({state:'idle'});cat.options({cup:true});}
     if(f===369)cat.setAgent({state:'error'});
     if(f===438)cat.setAgent({state:'done'});
     if(f===510){cat.setAgent({state:'idle'});cat.options({wardrobe:'raincoat',festival:false});}
     if(f===535)cat.key('KeyF',true);if(f===543)cat.key('KeyF',false);
     if(f===551)cat.key('KeyJ',true);if(f===558)cat.key('KeyJ',false);
     if(f===567)cat.key('Space',true);if(f===578)cat.key('Space',false);
     if(f===600)cat.test('stretch');
     if(f===744)cat.test('sidelying');
     if(f===879)cat.test('sitting');
     if(f===966)cat.peek(i%2?'right':'left');
     if(f===1032)cat.cursor(i%2?innerWidth-12:12,innerHeight/2);
     if(f===1092){cat.cursor(-500,-500);cat.peek(null);}
     if(f%2 && f>=988 && f<1092)return;
     cat.step(f>=988 && f<1092?1/15:1/30,60);
   };
 },{coat:pets[i],i});
}));
proc=spawn(process.env.FFMPEG||'ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','png','-r',String(fps),'-i','-','-an','-vf','format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-threads','3','-preset','fast','-crf','15','-movflags','+faststart',d+'/InkPaw-live.mp4'],{stdio:['pipe','inherit','inherit']});
closed=once(proc,'close');
let last=-1;
for(let idx=0;idx<fps*duration;idx++){
 const chapter=chapters.findLastIndex(([at])=>idx>=Math.round(at*fps));
 if(last!==chapter){console.log(idx,chapters[chapter][1]);last=chapter;}
 await Promise.all(scenes.map(f=>f.evaluate(idx=>advance(idx),idx)));
 await p.evaluate(({idx,chapter,item})=>{
   document.querySelector('#time').textContent='00:'+String(Math.floor(idx/30)).padStart(2,'0')+'　/　00:38';
   document.querySelector('#number').textContent=String(chapter+1).padStart(2,'0');
   document.querySelector('#chapter').textContent=item[1];
   document.querySelector('#note').textContent=item[2];
   document.querySelector('#fill').style.width=(idx*100/1151)+'%';
 },{idx,chapter,item:chapters[chapter]});
 const image=await p.screenshot({type:'png'});
 if(!proc.stdin.write(image))await once(proc.stdin,'drain');
}
proc.stdin.end();
const [code]=await closed;
if(code || errors.length)throw Error(['ffmpeg '+code,...errors].join('\n'));
fs.renameSync(d+'/InkPaw-live.mp4',output+'/InkPaw-live.mp4');
}finally{
 if(proc?.stdin.writable)proc.stdin.end();
 await b.close();
 fs.unlinkSync(demo);
 if(!fs.readdirSync(d).length)fs.rmdirSync(d);
}
})().catch(e=>{console.error(e);process.exitCode=1})
