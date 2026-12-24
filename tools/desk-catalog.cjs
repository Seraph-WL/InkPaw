// Render catalogue photography directly from the bundled interactive models.
const fs=require('node:fs'), path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage();
    p.on('pageerror',e=>console.error(e.message));
    await p.goto(pathToFileURL(path.join(root,'companion/web/index.html')).href+'?dev&nopointer');
    await p.waitForFunction(()=>typeof window.cat?.options==='function');
    const catalog=await p.evaluate(()=>Object.entries(DeskConcepts.designs).map(([id,d])=>({id,name:d.name,cup:DeskObjects.cups[id],ornament:d.ornament,toy:DeskObjects.ornaments[d.ornament]})));
    const editions=await p.evaluate(()=>Editions.ids);
    const onlyEditions=process.argv.includes('--editions');
    for(const {id} of catalog){
      if(onlyEditions&&!editions.includes(id))continue;
      const images=await p.evaluate(id=>{
        cat.freeze();
        const samples={radio:['68','#dce8d9','#b5ccc0'],rover:['98','#dce5ef','#adc2d1'],vinyl:['84','#fae0cc','#e7b5ad'],
          sleeper:['87','#cbd9d5','#95afb6'],soda:['68','#fff0bd','#e7c887'],reef:['84','#cfede2','#91c6ca']};
        const design=DeskConcepts.designs[id],edition=Editions.ids.includes(id);
        const [layout,light,dark]=samples[id]||['68',design.top,design.modifier];
        const ornament=DeskConcepts.designs[id].ornament;
        cat.options({deskKit:{layout,keyboard:id,mouse:id,cupStyle:id,ornament},board:id});cat.step(.1);
        const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
        renderer.setSize(640,320); renderer.setClearColor(0,0);
        const result={};
        const kinds=['set','keyboard','mouse','cupStyle'];if(edition)kinds.push('pin','phones','decor');if(ornament)kinds.push('ornament');if(id==='radio')kinds.push('classic');
        for(const kind of kinds){
          const scene=new THREE.Scene(),board=K.keyboard.group.clone(true),mouse=K.mouseProp.group.clone(true);
          board.position.set(0,0,0);board.rotation.set(0,-.07,0);
          const shell=K.keyboard.hitMeshes[0].geometry;
          shell.computeBoundingBox();
          const width=shell.boundingBox.getSize(new THREE.Vector3()).x*K.keyboard.hitMeshes[0].parent.scale.x;
          mouse.position.set(width/2+.31,0,.05);mouse.rotation.y=-.38;
          if(kind==='set'||kind==='keyboard')scene.add(board);
          if(kind==='set'||kind==='mouse')scene.add(mouse);
          if(kind==='set'||kind==='cupStyle'||kind==='classic'){
            if(kind==='classic'){K.cup.setStyle('classic');K.keyboard.setTheme('cream');}
            const cup=K.cup.model.clone(true);cup.visible=true;cup.rotation.y=.18;
            if(kind==='set'){cup.position.set(-width*.46,.01,-.74);cup.scale.setScalar(1.30);}
            scene.add(cup);
          }
          if(ornament&&(kind==='set'||kind==='ornament')){
            const toy=K.deskOrnament.model.clone(true);
            if(kind==='set'){toy.position.set(width*.27,0,-.76);toy.scale.setScalar(1.40);}
            scene.add(toy);
          }
          if(kind==='decor'){
            const stand=K.shopItems.model(id);
            if(!stand.userData.lit)stand.userData.activate();
            scene.add(stand);
          }
          if(kind==='phones')scene.add(DeskObjects.headphones(id));
          if(kind==='pin')scene.add(EditionArt.charm(id));
          const camera=new THREE.OrthographicCamera(-1,1,.5,-.5,.1,30);
          camera.position.set(-1.8,3.3,5.3);
          if(['pin','decor','phones'].includes(kind))camera.position.set(kind==='phones'?-2:-.68,.97,5.3);
          camera.lookAt(0,0,0);camera.updateMatrixWorld();scene.updateMatrixWorld(true);
          const box=new THREE.Box3();
          scene.traverseVisible(o=>{
            if(!o.geometry)return;
            o.geometry.computeBoundingBox();
            const b=o.geometry.boundingBox;
            for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
              box.expandByPoint(new THREE.Vector3(x,y,z).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
            }
          });
          const c=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
          const hw=Math.max(size.x/2,size.y)*1.14;
          camera.left=c.x-hw;camera.right=c.x+hw;camera.top=c.y+hw/2;camera.bottom=c.y-hw/2;camera.updateProjectionMatrix();
          renderer.render(scene,camera);
          const canvas=document.createElement('canvas');canvas.width=640;canvas.height=320;const g=canvas.getContext('2d');
          const bg=g.createLinearGradient(0,0,570,320);bg.addColorStop(0,light);bg.addColorStop(1,dark);g.fillStyle=bg;g.fillRect(0,0,640,320);
          g.shadowColor='rgba(34,39,45,.24)';g.shadowBlur=13;g.shadowOffsetY=10;g.drawImage(renderer.domElement,0,0);
          const thumb=document.createElement('canvas');thumb.width=kind==='set'?520:240;thumb.height=thumb.width/2;
          const thumbnail=thumb.getContext('2d');thumbnail.imageSmoothingQuality='high';
          thumbnail.drawImage(canvas,0,0,thumb.width,thumb.height);
          result[kind]=thumb.toDataURL('image/png').split(',')[1];
        }
        renderer.dispose();renderer.forceContextLoss();return result;
      },id);
      for(const [kind,data] of Object.entries(images)){
        const filename=kind==='classic'?'cupStyle-classic':kind+'-'+(kind==='ornament'?catalog.find(d=>d.id===id).ornament:id);
        fs.writeFileSync(path.join(root,'companion/web/portraits','desk-'+filename+'.png'),Buffer.from(data,'base64'));
      }
    }
    if(onlyEditions)return;
    const data=(type,id)=>'data:image/png;base64,'+fs.readFileSync(path.join(root,'companion/web/portraits/desk-'+type+'-'+id+'.png')).toString('base64');
    const style='<style>*{box-sizing:border-box}body{margin:0;display:grid;grid-template-columns:repeat(3,1fr);background:#faf7ed;color:#233b33;font:600 18px system-ui}figure{margin:0}img{width:100%;display:block}figcaption{padding:6px 12px}article{overflow:hidden}aside{display:grid;grid-template-columns:1fr 1fr}aside figcaption{font-size:14px;font-weight:500}</style>';
    const card=(type,id,label)=>'<figure><img src="'+data(type,id)+'"><figcaption>'+label+'</figcaption></figure>';
    await p.setViewportSize({width:900,height:376});
    await p.setContent(style+catalog.map(d=>card('set',d.id,d.name)).join(''));
    await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
    await p.screenshot({path:path.join(root,'release/墨爪-主题键鼠.png'),fullPage:true});
    await p.setContent(style+catalog.filter(d=>d.ornament).map(d=>'<article>'+card('set',d.id,d.name)+'<aside>'+card('cupStyle',d.id,d.cup)+card('ornament',d.ornament,d.toy)+'</aside></article>').join(''));
    await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
    const bottom=await p.locator('article aside').first().evaluate(el=>Math.ceil(el.getBoundingClientRect().bottom));
    await p.screenshot({path:path.join(root,'release/墨爪-桌上小物.png'),clip:{x:0,y:0,width:900,height:bottom}});
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
