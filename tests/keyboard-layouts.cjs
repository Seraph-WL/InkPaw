const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=file=>pathToFileURL(path.resolve(__dirname,'../companion/web',file)).href;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const errors=[];
    for(const mac of [true,false]){
      const page=await browser.newPage({viewport:{width:360,height:368},locale:'zh-CN'});
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(mac=>Object.defineProperty(navigator,'platform',{value:mac?'MacIntel':'Win32'}),mac);
      await page.goto(url('index.html')+'?dev&nopointer');
      await page.waitForFunction(()=>typeof cat?.inspect==='function' && K.cat.art.id==='inkpaw');
      const result=await page.evaluate(mac=>{
        const verify=(v,msg)=>{if(!v)throw Error(msg);};const board=K.keyboard;
        cat.freeze();cat.options({role:'both',privacy:false,festival:false,tune:{nightOn:false}});
        const widths={};
        for(const id of ['auto','61','68','84','87','98','104','108']){
          cat.reset();cat.options({deskKit:{layout:id,keyboard:'radio',mouse:'rover'},board:'radio'});
          cat.step(.1);
          const art=board.group.getObjectByName('conceptKeyboard');
          art.traverseVisible(o=>{
            if(!o.geometry)return;
            const pos=o.geometry.attributes.position,v=new THREE.Vector3();
            for(let j=0;j<pos.count;j++){
              v.fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld).project(K.camera);
              verify(Math.abs(v.x)<=1 && Math.abs(v.y)<=1,'clipped theme '+id);
            }
          });
          const layout=DeskLayouts.build(id),keys=layout.rows.flat().filter(k=>k[0]);
          verify(board.count===(id==='auto'?(mac?109:104):Number(id)),id+' count');
          verify(new Set(keys.map(k=>k[0])).size===board.count,id+' duplicate code');
          const caps=board.group.children.find(m=>m.material?.vertexColors);
          verify(caps.geometry.attributes.position.count===board.count*20,id+' rendered key count');
          // Check all rectangular key footprints, including the second row of tall numpad keys.
          const occupied=[];
          layout.rows.forEach((row,y)=>{
            let x=0;
            for(const [code,,w=1,,h=1] of row){
              if(code){
                verify(!occupied.some(k=>x<k.x+k.w && x+w>k.x && y<k.y+k.h && y+h>k.y),'overlap '+id+' '+code);
                occupied.push({x,y,w,h});verify(board.resolve(code)?.code===code,'missing '+code);
              }
              x+=w;
            }
            verify(x<=layout.units+.001,id+' overflow');
          });
          const boardBox=new THREE.Box3().setFromObject(board.hitMeshes[0]);
          widths[id]=boardBox.max.x-boardBox.min.x;
          for(const code of ['KeyA','KeyP','Enter','Space',id==='61'?'ShiftRight':'ArrowLeft']){
            cat.key(code,true);cat.step(.22);
            const k=board.resolve(code),s=cat.inspect();
            if(code==='Space')verify(s.tailReach>.9 && s.tailKey==='Space',id+' tail');
            else{
              const paw=Object.values(s.paws).find(p=>p.down && p.key===code);
              verify(paw && board.keyTop(k).distanceTo(new THREE.Vector3(...paw.position))<.15,id+' paw '+code);
            }
            verify(k.down,id+' cap '+code);
            const hint=s.hints.find(h=>h.key===code),pt=board.keyTop(k).clone();
            pt.y+=.02;pt.project(K.camera);
            verify(hint && Math.abs(hint.origin[0]-(pt.x+1)*innerWidth/2)<1.2,id+' hint '+code);
            cat.key(code,false);cat.step(.15);
          }
          board.breakApart(.25);verify(K.scene.children.filter(c=>c.userData.start?.isVector3).length===8,id+' fragments');board.breakApart(-1);
        }
        verify(widths['61']<widths['68'] && widths['68']<widths['87'] && widths['87']<widths['98'] && widths['98']<widths['104'],'case widths');
        cat.key('Numpad9',true);cat.options({deskKit:{layout:'61'}});cat.key('Numpad9',false);
        cat.key('F12',true);cat.step(.12);
        verify(!board.resolve('F12') && cat.inspect().hints.some(h=>h.key==='F12') && !Object.values(cat.inspect().paws).some(p=>p.down),'absent keys and layout change');
        cat.options({privacy:true});cat.key('F11',true);cat.step(.12);verify(!cat.inspect().hints.length,'hidden key names');
        for(const layout of ['87','68','87','68']){
          cat.options({deskKit:{layout,mouse:'vinyl',keyboard:'vinyl'},board:'vinyl'});cat.step(.1);
          verify(board.group.children.filter(o=>o.name==='conceptKeyboard').length===1,'unreleased board');
        }
        return {widths};
      },mac);
      console.log(mac?'Mac':'Windows',result.widths);await page.close();
    }
    const ui=await browser.newPage({locale:'zh-CN',viewport:{width:1000,height:720}});
    ui.on('pageerror',e=>errors.push(e.message));
    await ui.addInitScript(()=>{window.messages=[];window.webkit={messageHandlers:{settings:{postMessage:m=>messages.push(m)}}};});
    await ui.goto(url('settings.html'));
    await ui.evaluate(()=>{initCare({language:'zh',board:'cream',coat:'inkpaw',deskKit:{},tune:{}});showTab('桌面');});
    const select=ui.getByRole('combobox',{name:'键盘布局'});await select.click();
    await ui.locator('#settings-options').getByRole('option',{name:'68 键',exact:true}).click();
    for(const id of ['radio','rover','vinyl','sleeper','soda','reef']){
      await ui.locator('[data-design='+id+']').click();
      assert.equal(await ui.locator('[data-design='+id+']').getAttribute('aria-pressed'),'true');
      await ui.waitForFunction(id=>messages.some(m=>m.prefs?.deskKit?.layout==='68' && m.prefs.board===id && m.prefs.deskKit.mouse===id && m.prefs.deskKit.keyboard===id),id);
    }
    await ui.waitForFunction(()=>[...document.querySelectorAll('.desk-design img')].every(i=>i.complete&&i.naturalWidth>0));
    const portable=await ui.evaluate(()=>decodeProfile({type:'inkpaw-profile',version:1,settings:care}));
    assert.deepEqual(portable.deskKit,{keyboard:'reef',mouse:'reef',layout:'68',cupStyle:'reef',ornament:'jelly'});assert.equal(portable.board,'reef');
    await ui.locator('[data-segment=objects]').click();
    for(const [field,name] of [['杯子款式','蜜柚冰汽水'],['桌面小物','站台信号灯']]){
      await ui.getByRole('combobox',{name:field}).click();
      await ui.locator('#settings-options').getByRole('option',{name,exact:true}).click();
    }
    await ui.locator('[data-segment=theme]').click();
    assert.equal(await ui.locator('[data-design=reef]').getAttribute('aria-pressed'),'false');
    const mixed=await ui.evaluate(()=>decodeProfile({type:'inkpaw-profile',version:1,settings:care}).deskKit);
    assert.deepEqual(mixed,{keyboard:'reef',mouse:'reef',layout:'68',cupStyle:'soda',ornament:'signal'});
    assert.deepEqual(await ui.evaluate(()=>DeskStudio.clean({cupStyle:'missing',ornament:17})),{});
    assert.deepEqual(await ui.evaluate(()=>DeskStudio.clean({layout:'200',keyboard:'invalid',mouse:'pebble'})),{mouse:'pebble'});
    await ui.evaluate(()=>initCare({language:'en',coat:'inkpaw',board:'cream',deskKit:{},tune:{}}));
    await ui.getByRole('combobox',{name:'Keyboard layout'}).waitFor();
    assert.deepEqual(errors,[]); console.log('Layouts, claw/tail targets, absent keys, live theme picker and portable profiles passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
