const {chromium} = require('./chromium-file-scene.cjs');
const {pathToFileURL} = require('node:url'), path=require('node:path'),assert=require('node:assert/strict');
const file = name=>pathToFileURL(path.join(process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web'),name)).href;
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try {
    const p=await b.newPage({locale:'ja',viewport:{width:1080,height:720}});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>window.webkit={messageHandlers:{settings:{postMessage(m){if(m.export)window.saved=JSON.parse(m.export);}}}});
    await p.goto(file('settings.html'));
    const prefs={language:'auto',systemLanguage:'ja',coat:'inkpaw',board:'cream',scale:1,tune:{},catCount:1};
    await p.evaluate(prefs=>initCare(prefs),prefs);
    for(const [tag,locale] of [['en-US','en'],['ja_JP','ja'],['ko-KR','ko'],['zh-tw','zh-TW'],['zh-Hant-HK','zh-TW']]){
      const names=await p.evaluate(([tag,locale])=>[tag,locale].map(lang=>CatProfiles.translatedName('ragdoll',lang)),[tag,locale]);
      assert.notEqual(names[1],'布偶猫');assert.equal(names[0],names[1],tag);
    }
    await p.getByRole('button',{name:'システムと接続',exact:true}).click();
    const lang=p.locator('[data-field=language] select');
    await lang.selectOption('en');
    await p.getByRole('button',{name:'Desk studio',exact:true}).click();
    assert.equal(await p.locator('html').getAttribute('lang'),'en');
    await p.locator('#desk-mix summary').click();
    assert.equal(await p.getByLabel('Keyboard finish').inputValue(),'classic');
    const settings=await p.evaluate(()=>{
      const c=document.createElement('canvas');c.width=c.height=128;
      const g=c.getContext('2d'),im=g.createImageData(128,128);crypto.getRandomValues(im.data);g.putImageData(im,0,0);
      const image=c.toDataURL();return {keyboard:'custom',mouse:'custom',clock:'custom',boardImage:image,mouseImage:image,clockImage:image};
    });
    await p.evaluate(s=>applyPrefs({deskKit:s,laowuPair:true,alwaysOnTop:false}),settings);
    await p.getByRole('button',{name:'Photos & journal',exact:true}).click();
    assert(await p.locator('#withLife').isChecked());
    await p.locator('#withLife').uncheck();
    await p.locator('#export').click();
    const snapshot=await p.evaluate(()=>window.saved);
    assert.deepEqual(snapshot.settings.deskKit,settings);
    assert.equal(snapshot.settings.language,'en');assert.equal(snapshot.settings.laowuPair,true);
    assert(JSON.stringify(snapshot).length>64000);
    await p.evaluate(()=>applyPrefs({deskKit:{},language:'zh'}));
    await p.locator('#profileFile').setInputFiles({name:'desk.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(snapshot))});
    await p.waitForFunction(()=>care.language==='en' && care.deskKit?.clock==='custom');
    assert.equal(await p.evaluate(()=>care.deskKit.boardImage),settings.boardImage);
    await p.getByRole('button',{name:'System & connections'}).click();
    for (const [locale, title, chat] of [['zh-TW','系統與連線','AI 夥伴'],['ko','시스템과 연결','AI 친구']]) {
      await lang.selectOption(locale);
      assert.equal(await p.locator('html').getAttribute('lang'),locale);
      assert.equal(await p.locator('#page-name').innerText(),title);
      assert((await p.locator('[data-section=系统]').innerText()).includes(chat));
    }
    await p.evaluate(()=>applyPrefs({sound:true,inputMode:'exact'}));
    for(const locale of ['zh','zh-TW','en','ko','ja']){
      await lang.selectOption(locale);
      const labels=await p.evaluate(()=>['#desk-editions','.journal-guide .hint','#shortcut-note'].map(selector=>{
        const node=document.querySelector(selector);
        return (selector==='#shortcut-note'?node.previousElementSibling:node).textContent;
      }));
      assert(labels.every(Boolean),locale);
      if(['en','ko'].includes(locale))assert(!/[一-鿿]/.test(labels.join('')),locale);
      assert(labels[0].endsWith('→'));
      for(const [source,target] of [['呼噜音量','#desk-sound #habit-purrVolume'],['隐藏按键提示','#input-privacy [data-field=privacy] input'],
        ['番茄钟大小','#sleep-settings #habit-clockSize'],['手柄模式','#desk-mix #desk-controller']]){
        const query=await p.evaluate(s=>InkLocale.text(s),source);
        if(locale!=='zh')assert.notEqual(query,source,locale+' '+source);
        await p.locator('#search').fill(query);
        assert.equal(await p.locator('#search-results button').count(),1,locale+' '+query);
        await p.locator('#search').press('Enter');
        assert(await p.locator(target+':focus').isVisible(),locale+' '+query);
      }
      await p.locator('[data-tab=系统]').click();
      await p.locator('[data-segment=general]').click();
    }
    await p.evaluate(()=>applyPrefs({language:'zh'}));
    for(const old of ['毛长','毛色花纹','画风','胡须','腮红','眼睛高光','爪尖配色','鼠标线','试试看',
      '小鼠标移动灵敏度','打字多快会烦','好奇持续多久','按猫的视角移动鼠标','摸头多久会烦']){
      await p.locator('#search').fill(old);
      assert.equal(await p.locator('#search-results button').count(),0,old);
    }
    await p.locator('#search').press('Escape');
    // Keep all 41 translated preview choices when switching species without reloading.
    for(const [coat,language,knead,lift,space,food] of [
      ['deepseekChan','zh','轻拍桌面','抬起左手','尾鳍按空格','krill'],
      ['deepseekChan','en','Tap the desk','Lift left hand','Tap space with tail fin','krill'],
      ['spaniel','en','Pat with alternate paws','Lift left paw','Tap space with tail','chew'],
      ['ragdoll','zh','呼噜踩奶','抬起左爪','尾巴按空格','snack'],
      ['spaniel','zh','交替踏爪','抬起左爪','尾巴按空格','chew'],
      ['deepseekChan','zh-TW','輕拍桌面','抬起左手','尾鰭按空格','krill'],
      ['inkpaw','ja','ごろごろ・ふみふみ','左の前足を上げる','しっぽでスペースキー','snack'],
    ]){
      await p.evaluate(value=>applyPrefs(value),{coat,language});
      const labels=await p.evaluate(()=>{
        const options=[...document.getElementById('preview-motion').options].filter(o=>!o.hidden);
        const byId=id=>options.find(o=>o.value===id)?.label;
        return [options.length,new Set(options.map(o=>o.value)).size,byId('knead'),byId('inkpawLift'),byId('space'),
          options.filter(o=>o.dataset.forAnimal).map(o=>o.value)];
      });
      assert.deepEqual(labels,[41,41,knead,lift,space,[food]],coat+' '+language);
    }
    assert.equal(await p.locator('#page-name').innerText(),'システムと接続');
    await p.locator('#search').fill('ゲームパッド');assert(await p.locator('#search-results button').count()>0);
    await p.goto(file('stats.html')+'?demo');
    await p.evaluate(()=>initStats(data,'en','ja'));
    assert.equal(await p.locator('h1').innerText(),'Daily journal');
    assert(await p.locator('#grid').innerText().then(x=>x.includes('Keystrokes')));
    await p.evaluate(()=>initStats(data,'ja','en'));
    assert.equal(await p.locator('h1').innerText(),'今日の手帳');
    await p.evaluate(()=>initStats(data,'en','en',{coat:'spaniel'}));
    const unit=await p.locator('#reward-unit').innerText();
    assert.match(unit,/^Tiles?$/);
    const cardText=await p.evaluate(()=>{
      const ctx=CanvasRenderingContext2D.prototype,original=ctx.fillText,text=[];
      try{ctx.fillText=function(value,...args){text.push(value);return original.call(this,value,...args);};drawCard();return text;}
      finally{ctx.fillText=original;}
    });
    assert(cardText.includes(unit));
    await p.evaluate(()=>initStats(data,'ja','en',{coat:'deepseekChan'}));
    assert.equal(await p.locator('#reward-unit').innerText(),'個');
    for (const [system, lang, title, unit] of [['zh-Hant-HK','zh-TW','今日陪伴手帳','枚活字'],['ko-KR','ko','오늘의 동행 일지','개']]) {
      await p.evaluate(system=>initStats(data,'auto',system),system);
      assert.equal(await p.locator('html').getAttribute('lang'),lang);
      assert.equal(await p.locator('h1').innerText(),title);
      assert.equal(await p.locator('#reward-unit').innerText(),unit);
    }
    assert.deepEqual(errors,[]);
    console.log('跟随系统日语、五语切换、繁中及韩文系统识别、日文搜索、统计页与超过 64 KB 的键鼠时钟双向备份通过。');
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
