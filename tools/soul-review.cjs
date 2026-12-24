// Reproduce the acceptance plates from isolated, real desktop views.
'use strict';
async function buildReview(){
  const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
  const {execFileSync}=require('node:child_process');
  const root=path.resolve(__dirname,'..'),dir=path.join(root,'build/soul-review'),frames=path.join(dir,'frames');
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  const version=require('../companion/win/package.json').version;
  fs.mkdirSync(frames,{recursive:true});
  if(!process.argv.includes('--reuse')){
    for(const test of ['soul-wardrobe','soul-compatibility','soul-desktop','soul-settings','shop-outfits','soul-interactions']){
      const args=test==='soul-wardrobe'?['--all']:[];
      execFileSync(process.execPath,[...process.execArgv,'tests/'+test+'.cjs',...args],{cwd:root,stdio:'inherit',env:{...process.env,SOUL_SHOTS:frames}});
    }
  }
  if(process.argv.includes('--movie'))
    execFileSync(process.execPath,[...process.execArgv,'tools/soul-motion.cjs'],{cwd:root,stdio:'inherit'});
  const wk=path.join(dir,'webkit');
  if(process.argv.includes('--webkit')){
    const web=process.env.INKPAW_TEST_WEB||path.join(root,'companion/web');
    execFileSync('sh',['tests/run-wk-scene.sh','tests/soul-wk.swift',path.join(web,'index.html'),wk],{cwd:root,stdio:'inherit'});
  }
  const movie=fs.existsSync(path.join(dir,'InkPaw-live.mp4'));
  const cast={inkpaw:'墨爪',ragdoll:'布偶猫',maine:'缅因猫',devon:'德文卷毛猫',spaniel:'英国可卡犬',deepseekChan:'蓝色大肥鱼'};
  const six=Object.keys(cast),four=['inkpaw','ragdoll','spaniel','deepseekChan'];
  const grid=(actors,columns)=>actors.map(id=>[cast[id],...columns.map(c=>id+'-'+c)]);
  const pairs=names=>['sweater','raincoat'].flatMap(c=>names.map(n=>c+'-'+n));
  const clothing=['暖冬麻花针织毛衣','明黄连帽小雨衣'];
  const blue=['原装','毛衣','雨衣'].map((label,i)=>{
    const id=['original','sweater','raincoat'][i];
    return [label,...['front','side','rear','music'].map(v=>'deepseekChan-'+(v==='front' && !i?id:id+'-'+v))];
  });
  const sheets=[
    {file:'full-outfits',title:'两件新衣，六位伙伴',note:'正面与侧面使用同一坐姿。第三列和第六列保留桌面与键鼠，展示同时戴上听歌耳机和黄铜小圆眼镜的样子。',w:442,
      groups:clothing,cols:['正面','侧面','耳机与眼镜','正面','侧面','耳机与眼镜'],rows:grid(six,pairs(['front','side','music']))},
    {file:'blue-outfits',title:'蓝色大肥鱼的三套衣装',note:'蓝发、耳饰、鲸尾和玛丽珍鞋型保留。配饰颜色落在领口，雨衣下露出深蓝裙边。',w:439,
      cols:['正面','侧面','背面','耳机与眼镜'],rows:blue},
    {file:'all-outfits',title:'十九位伙伴的试衣册',note:'每格左边是暖冬麻花针织毛衣，右边是明黄连帽小雨衣。两件衣服均能跨角色穿戴。',w:520,all:true,cols:[1,2,3,4],rows:[]},
    {file:'outfit-motion',title:'举爪、伸展与侧睡',note:'每一行都是同一位伙伴的实际动作。由左向右看按键时的袖口、伸懒腰时的肩部和侧睡时的腰胯。',w:404,
      groups:clothing,cols:['敲键','伸懒腰','侧睡','敲键','伸懒腰','侧睡'],rows:grid(six,pairs(['type','stretch','rest']))},
    {file:'winter-layers',title:'领口与后背',note:'毛衣保留项圈或围巾，蓝色伙伴将项圈颜色换成领口小饰物。穿雨衣时暂时收起颈饰，帽兜落在背后。',w:370,
      groups:clothing,cols:['背面','圣诞帽与领饰','春节围巾','背面','圣诞帽','春节高领'],rows:grid(six,pairs(['rear','winter','scarf']))},
    {file:'compatibility',title:'装扮与桌面避让',note:'发夹、帽子与眼镜可以共存。听歌时帽夹让位，围巾遮住铃铛。最后两列同时保留水杯、夜灯、印台和邮简。',w:384,
      cols:['礼帽与眼镜','节日帽与发夹','耳机与眼镜','红围巾','四件同桌','伸爪握鼠'],rows:grid(four,['hat','clip','phones','scarf','desk','mouse'])},
    {file:'ai-theater',title:'编程伙伴小剧场',note:'思考时戴镜，等待时敲杯，遇到问题时眼镜歪向一侧，完工时眯眼伸懒腰。',w:452,
      cols:['思考戴眼镜','敲杯等确认','报错歪镜','完工撒花'],rows:grid(four,['ai-thinking','ai-waiting','ai-error','ai-done'])},
    {file:'question-flag',title:'没有杯子时，举一面小旗',note:'使用同一个等待状态。关闭桌杯后，右爪或手指改为举起问号小黄旗。',w:414,
      cols:four.map(id=>cast[id]),rows:[['等确认',...four.map(id=>id+'-ai-flag')]]},
    {file:'letterpress',title:'案头活字印台',note:'上排为实物近景。下排记录按下、回弹与敲满 300 键时的铜边暖光，最后一格是正常桌面比例。',w:433,
      cols:['单字','双字','三字与稀印','繁体字面'],rows:[['排字','print-1','print-2','print-3','print-4'],['压印','print-down','print-dust','print-flash','print-glance']],
      extras:['下压 · 67 毫秒','回弹后 · 墨烟','得字 · 铜边暖光','偏头看向印台']},
    {file:'edge-peek',title:'桌边探头',note:'两端的竖线标出屏幕边界。取景只裁去远端留白，四列保持同一缩放比例。',w:330,edge:true,
      cols:['左侧','左侧悬停','右侧','右侧悬停'],rows:grid(four,['left','left-hover','right','right-hover'])},
    {file:'weekly-postcard',title:'冬至的陪伴邮简',note:'示例记录来自本地测试档。第七个相伴日恰逢冬至，日报盖上节气竖印，信封点开后收起。',w:361,journal:true,
      cols:['桌角来信','今日日报','本周邮简','今日日报','本周邮简'],rows:[['冬至','post-desk','post-today-light','post-weekly-light','post-today-dark','post-weekly-dark']]},
    {file:'first-run',title:'初见的三下敲键',note:'首次启动可随时跳过。权限入口仅在需要时出现，输入伙伴名字时暂停桌面键盘反馈。',w:375,
      cols:['探头落座','权限入口','邀请敲键','已敲两下'],extras:['收进「初」','邀请摸头','呼噜与爱心','给伙伴起名'],
      rows:[['初见','hello-arrive','hello-permission','hello-keys','hello-two'],['相伴','hello-gift','hello-pet','hello-heart','hello-name']]},
  ];
  if(fs.existsSync(path.join(wk,'deepseekChan-edge.png'))){
    const roles=four.map(id=>[cast[id],...['sweater','raincoat','sweater-music','raincoat-rest','flag']
      .map(frame=>'../webkit/'+id+'-'+frame)]);
    sheets.push({file:'native-webkit',title:'Mac 原生窗口实拍',note:'使用应用的本地模型加载器与 WKWebView，同一张桌上保留茶杯、夜灯、三字印台与信封。最后一列收起茶杯。',w:391,
      cols:['毛衣与发夹','雨衣与发夹','耳机与眼镜','侧睡与信封','举旗等确认'],rows:roles});
  }
  const index=path.join(dir,'index.html');
  // Match the printed numbers in the original-art contact sheets.
  const order='inkpaw black white orange tuxedo grey calico golden shaded silver lihua linuBrown linuGold ragdoll maine siamese devon spaniel deepseekChan'.split(' ');
  const profiles=fs.readFileSync(path.join(root,'companion/web/cat-profiles.js'),'utf8');
  const names=require('node:vm').runInNewContext(profiles+'\nCatProfiles.names');
  const source=path.join(dir,'originals');
  fs.mkdirSync(source,{recursive:true});
  if(order.length!==Object.keys(names).length)throw Error('Unexpected cast size');
  const options=order.map((id,i)=>{
    if(!names[id])throw Error('Missing '+id);
    fs.copyFileSync(path.join(root,'companion/web/pet-art',id+'.png'),path.join(source,id+'.png'));
    return `<option value="${id}">${String(i+1).padStart(2,'0')} ${names[id]}</option>`;
  }).join('');
  const fitting=fs.readFileSync(path.join(__dirname,'soul-fitting.html'),'utf8')
    .replace('<!--CAST-->',options).replace('<!--VERSION-->',version);
  const comparison=path.join(dir,'fitting.html');
  fs.writeFileSync(comparison,fitting);
  const swatch=`body{margin:0;background:#f7f5ec;color:#25232a;font:16px/1.55 "PingFang SC",system-ui,sans-serif}*{box-sizing:border-box}
    h1,h2,p,figure{margin:0}h1,h2{font-family:"Songti SC","STSong",serif;font-weight:900}
    .top{display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid currentColor;padding-bottom:20px}
    .top b{display:flex;align-items:center;font:800 24px/1 Georgia,serif;letter-spacing:.3px}
    .seal{border:2px solid #b53629;color:#b53629;font:900 16px/1 "Songti SC",serif;transform:rotate(-5deg);padding:5px 4px;margin-right:10px;border-radius:5px}
    .top small{font-size:15px;font-weight:650;color:#665e55;letter-spacing:1.7px}`;
  const top=label=>`<div class=top><b><span class=seal>墨爪</span>InkPaw</b><small>${label}</small></div>`;
  const gallery=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name=viewport content="width=device-width,initial-scale=1">
    <title>墨爪 · 陪伴图册</title><style>${swatch}
    video{display:block;width:100%;margin:22px 0 14px;border:1.5px solid currentColor;border-radius:12px}
    main{max-width:1420px;margin:auto;padding:36px 4vw}h1{font-size:clamp(32px,4.5vw,58px);margin:28px 0 4px}
    p{color:#665e55}section{display:grid;gap:28px;grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr));margin:35px 0}
    article{background:#fffefa;border-radius:15px;border:1.5px solid #332f29;overflow:hidden;box-shadow:0 4px 0 #312d28}
    h2{font-size:24px}article div{padding:18px}article p{font-size:14px;margin-top:7px}
    a{color:inherit;text-decoration:none}a:focus-visible{outline:3px solid #bd432e;outline-offset:-3px}
    article img{display:block;aspect-ratio:1.42;width:100%;object-fit:cover;object-position:top;border-bottom:1px solid #c4b9ab}
    article a:hover h2{color:#b53629}aside a{display:inline-block;padding:7px 12px;margin:10px 8px 4px 0;border:1px solid currentColor;border-radius:8px}
    aside .primary{background:#ffd258;color:#24222e;font-weight:700;box-shadow:0 2px currentColor}
    @media(prefers-color-scheme:dark){body{background:#161821;color:#f6eedf}article{background:#272934;border-color:#887863;box-shadow:0 4px #080912}
    p,.top small{color:#d4c8b2}.seal,article a:hover h2{color:#ffc45a;border-color:#ffc45a}}
    </style><main>${top('桌面实拍 · '+version)}<h1>陪伴图册</h1><p>点开任意图版，可放大查看原尺寸 PNG。所有画面均在本机生成，手账使用示例数据。</p>
    ${movie?'<video controls playsinline preload="metadata" src="InkPaw-live.mp4" aria-label="四位伙伴的桌边日常"></video>':''}
    <aside><a class="primary" href="fitting.html">逐位试衣对照 ↗</a>
    ${fs.existsSync(path.join(dir,'references/index.html'))?'<a href="references/index.html">原画、喝水与设置 ↗</a>':''}
    ${[['frames/shop-sweater','毛衣试穿'],['frames/shop-raincoat','雨衣试穿'],['frames/shop-blue','蓝色伙伴换装'],['frames/types-settings','字盘选字'],['frames/ai-settings','AI 试看'],['frames/post-weekly-light-share','邮简分享图'],['frames/post-today-light-share','冬至日报']].map(([src,label])=>`<a href="${src}.png">${label}</a>`).join('')}</aside>
    <section>${sheets.map(s=>`<article><a href="${s.file}.png"><img src="${s.file}.png" alt="${s.title}"><div><h2>${s.title}</h2><p>${s.note}</p></div></a></article>`).join('')}</section></main></html>`;
  fs.writeFileSync(index,gallery);
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage();
    await page.goto(pathToFileURL(dir+'/frames/').href);
    const castGrid=order.map(id=>[names[id],id+'-sweater-front',id+'-raincoat-front']);
    for(const id of ['sweater','raincoat'])fs.copyFileSync(path.join(root,'companion/web/shop-art',id+'.png'),path.join(frames,'shop-art-'+id+'.png'));
    castGrid.unshift(['衣服头饰','shop-art-sweater','shop-art-raincoat']);
    const atlas='<div class="atlas">'+castGrid.map(([name,a,b])=>
      '<div><img src="'+a+'.png"><img src="'+b+'.png"><b>'+name+'</b></div>').join('')+'</div>';
    for(const [i,s] of sheets.entries()){
      const {w,cols,rows}=s,n=cols.length,width=n*w+116+72,height=s.journal?692:s.edge?486:Math.round(w*1.025);
      const tag=String(i+1).padStart(2,'0');
      const gridStyle=`display:grid;grid-template-columns:116px repeat(${n},${w}px);`;
      const labelRow=labels=>`<div class="strip"><div></div>${labels.map(c=>`<b>${c}</b>`).join('')}</div>`;
      const table=rows.map(([role,...files],idx)=>`${idx===1&&s.extras?labelRow(s.extras):''}<div class="row"><label>${role}</label>${files.map((file,j)=>{
        const image=name=>`<img src="${name}.png" alt="${name}">`;
        const side=s.edge?(j<2?'west':'east'):'';
        const dark=(s.journal&&j>=3)||(s.edge&&(j===1||j===3));
        return `<figure class="${side} ${dark?'night':''} ${s.journal&&j===0?'stamp':''}">${image(file)}${s.journal&&j===0?image('post-seal'):''}</figure>`;
      }).join('')}</div>`).join('');
      const html=`<!doctype html><meta charset=utf-8><style>${swatch}
        body{width:${width}px;padding:30px 36px 38px}
        h1{font-size:46px;line-height:1.25;margin:24px 0 12px}
        p{font-size:20px;line-height:1.6;color:#655e58;margin-bottom:25px}
        .strip,.row{${gridStyle}}
        .strip{height:62px;background:#282933;color:#fffcf2;border-radius:10px}
        .strip b,.row label,.groups b{display:grid;place-items:center;font-size:22px;font-weight:650}
        .groups{display:grid;grid-template-columns:116px 1fr 1fr;margin-bottom:8px;gap:8px;height:62px}
        .groups b{font-size:25px;border-radius:9px;background:#e8d0ad}
        .groups b:last-child{background:#f5c445}
        .row label{align-content:center;font:800 26px/1.2 "Songti SC",serif;writing-mode:vertical-rl;letter-spacing:5px}
        .row{border-bottom:1.5px solid #c9bfae}
        figure{height:${height}px;display:flex;align-items:center;justify-content:center;background:#fffcf5;border-left:1.5px solid #ded6c9;overflow:hidden}
        .row:nth-child(even) figure{background-color:#fbf7ee}
        figure img{display:block;object-fit:contain;width:100%;height:100%}
        figure.night{background:#1d202c!important}
        figure.stamp{flex-direction:column}figure.stamp img{height:50%}
        .row .west,.row .east{margin:14px 10px;border:2px solid #4a4645;border-radius:8px;background:radial-gradient(ellipse at 25% 25%,#fff8eb,#e1e5ec)}
        .west img,.east img{flex:none;width:auto;max-width:none;height:100%}.west{justify-content:flex-start}.east{justify-content:flex-end}
        .atlas{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
        .atlas div{border:2px solid #322b27;background:#fffdf7;box-shadow:0 4px #302722;border-radius:14px;overflow:hidden;display:grid;grid-template-columns:1fr 1fr}
        .atlas img{display:block;object-fit:contain;width:100%;height:275px}
        .atlas b{display:block;grid-column:span 2;background:#ede5d6;text-align:center;padding:10px;font-size:21px}
        .atlas div:first-child{background:#efe3d2}.atlas div:first-child b{background:#f7cb52}
        footer{display:flex;justify-content:space-between;align-items:center;color:#675b4e;font-size:15px;margin-top:22px}
        footer span::before{content:'';display:inline-block;width:9px;height:9px;background:#c34430;transform:rotate(45deg);margin-right:12px}
      </style>${top('桌面实拍　 /　 图版 '+tag)}<h1>${s.title}</h1><p>${s.note}</p>
      ${s.groups?`<div class="groups"><div></div>${s.groups.map(x=>`<b>${x}</b>`).join('')}</div>`:''}
      ${s.all?atlas:labelRow(cols)+table}<footer><span>墨爪键盘猫　·　${version}</span>INKPAW　 ${tag} / ${sheets.length}</footer>`;
      await page.setViewportSize({width,height:300});
      await page.setContent(html);
      await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode()));});
      await page.screenshot({path:path.join(dir,s.file+'.png'),fullPage:true});
      console.log(s.file,width,await page.evaluate(()=>document.body.scrollHeight));
    }
    // Drive the actual controls so missing or mislabeled frames fail the review.
    await page.goto(pathToFileURL(comparison).href);
    const sources=await page.evaluate(()=>{
      const actors=document.querySelector('select'),images=new Set();
      for(let i=0;i<actors.length;i++){
        actors.selectedIndex=i;actors.dispatchEvent(new Event('change'));
        for(const btn of document.querySelectorAll('nav button')){
          btn.click();
          for(const img of document.querySelectorAll('a img'))images.add(img.getAttribute('src'));
        }
      }
      return [...images];
    });
    if(sources.length!==order.length*31)throw Error('Incomplete comparison photos');
    for(const file of sources)if(!fs.statSync(path.join(dir,file)).size)throw Error('Missing '+file);
    await page.goto(pathToFileURL(index).href);
    await page.evaluate(async()=>{await Promise.all([...document.images].map(img=>img.decode()));});
    for(const href of await page.locator('a').evaluateAll(list=>list.map(a=>a.getAttribute('href')))){
      if(!fs.statSync(path.join(dir,href)).size)throw Error('Missing '+href);
    }
  }finally{await browser.close();}
}
buildReview().catch(error=>{console.error(error);process.exitCode=1;});
