const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(() => window.cat?.step && K.cat.art.id==='inkpaw');
    for (const size of [160,328]) {
      await page.setViewportSize({width:size,height:Math.round(size*334/328)});
      for (const coat of ['inkpaw','white','ragdoll']) {
        const r = await page.evaluate(async coat=>{
          cat.freeze();cat.reset();cat.options({coat,blush:true,privacy:true,festival:false,wardrobe:'none',
            collar:'none',persist:false,deskKit:{layout:'108'},tune:{nightOn:false}});
          await K.cat.art.pending;cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;cat.step(.7);
          const mesh=K.cat.art.mesh, meta=PET_ART[coat],solid=coat==='inkpaw';
          const board=K.keyboard;
          const project=v=>{v.project(K.camera);return new THREE.Vector2((1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2);};
          const at=(x,y)=>{const grid=mesh.geometry.parameters;
            const i=Math.round(y*grid.heightSegments)*(grid.widthSegments+1)+Math.round(x*grid.widthSegments);
            return project(mesh.localToWorld(K.V().fromBufferAttribute(mesh.geometry.attributes.position,i)));
          };
          const canvas=document.createElement('canvas');canvas.width=innerWidth;canvas.height=innerHeight;
          const g=canvas.getContext('2d',{willReadFrequently:true});
          function pixels(){
            K.renderer.render(K.scene,K.camera);g.clearRect(0,0,canvas.width,canvas.height);
            g.drawImage(K.renderer.domElement,0,0,canvas.width,canvas.height);
            return g.getImageData(0,0,canvas.width,canvas.height).data;
          }
          const painted=pixels();
          let bare;
          if(solid){
            cat.options({blush:false});cat.step(1/60);bare=pixels();
          }else{
            const blush=mesh.material.uniforms.blush,strength=blush.value;
            blush.value=0;bare=pixels();blush.value=strength;
          }
          const cheek=meta.eyes.map(([x,y,rx,ry],i)=>{
            let pt;
            if(solid){
              const eye=project(mesh.getObjectByName('Mark.Eyes').getWorldPosition(K.V()));
              const ear=project(mesh.getObjectByName('Ear.'+(i?'L':'R')).getWorldPosition(K.V()));
              const mouth=project(mesh.getObjectByName('Mark.Mouth').getWorldPosition(K.V()));
              pt=new THREE.Vector2(ear.x,.4*eye.y+.6*mouth.y);
            }else pt=at(x+(i?1:-1)*rx*.87,y+ry*1.40);
            let changed=0;
            for(let j=0;j<bare.length;j+=4){
              if(Math.hypot(j/4%innerWidth-pt.x,Math.floor(j/4/innerWidth)-pt.y)>innerWidth*.05)continue;
              if(painted[j]-painted[j+1]>28 && Math.abs(painted[j+1]-bare[j+1])+Math.abs(painted[j]-bare[j])>35)changed++;
            }
            return changed;
          });
          const arm=i=>mesh.getObjectByName('paintedFin'+i);
          const toe=i=>mesh.getObjectByName('ToeContact.'+(i?'L':'R'));
          const pad=i=>project(solid?toe(i).getWorldPosition(K.V()):arm(i).localToWorld(arm(i).userData.tip.clone()));
          const edge={};
          for(const key of ['Escape','ControlLeft','NumpadEnter','Numpad0']){
            cat.key(key,true);cat.step(.28);const dest=project(board.keyTop(board.resolve(key),K.V()));
            edge[key]=Math.min(pad(0).distanceTo(dest),pad(1).distanceTo(dest));
            cat.key(key,false);cat.step(.65);
          }
          const toys={};
          for(const id of ['teaser','yarn']){
            K.reactToItem('play:'+id);K.shopItems.use(id);cat.step(.66);
            const target=project(K.shopItems.gaze.clone()),item=K.scene.getObjectByName('shop-'+id);
            const visible=pixels();item.visible=false;const hidden=pixels();item.visible=true;let area=0;
            for(let j=0;j<visible.length;j+=4)if(Math.abs(visible[j]-hidden[j])+Math.abs(visible[j+1]-hidden[j+1])+Math.abs(visible[j+2]-hidden[j+2])>55)area++;
            toys[id]=[pad(1).distanceTo(target),area];K.shopItems.clearUse();cat.step(.8);
          }
          cat.test('turnaround');cat.step(1.13);
          const rig=mesh.getObjectByName('turningCat');
          const steps=[[],[]];let supported=0;
          for(let j=0;j<30;j++){
            cat.step(1/30);
            const feet=steps.map((row,i)=>{const foot=(solid?toe(i):rig.getObjectByName('turnPad'+i)).getWorldPosition(K.V());
              const floor=solid?board.surfaceAt(foot.x,foot.z):board.group.position.y;
              const h=foot.y-floor;row.push(h);return solid?Math.abs(h):h;});
            if(Math.min(...feet)<.038)supported++;
          }
          return {cheek,edge,toys,supported,swing:steps.map(row=>Math.max(...row)-Math.min(...row))};
        },coat);
        console.log(coat,size,JSON.stringify(r));
        assert(r.cheek.every(n=>n>=Math.max(5,Math.round(size*size*.00027))),'blush must read on both cheeks');
        assert(Object.values(r.edge).every(px=>px<2),'paw missed an outside key');
        for(const [gap,area] of Object.values(r.toys)){
          assert(gap<3,'paw missed moving toy');assert(area>size*size*.0005,'toy hidden by the coat');
        }
        assert(r.supported>=25 && r.swing.every(h=>h>.075),'feet should lift in succession during pivot');
      }
    }
    // Switch through the wardrobe while the dog or cat stays on the floor.
    // Comparing the rendered pixels catches opaque wearables behind the nap cel.
    for(const coat of ['inkpaw','ragdoll','spaniel']){
      const r=await page.evaluate(async coat=>{
        cat.reset();cat.options({coat,wardrobe:'none',wardrobeOwned:['apron','plaid','sakura'],collar:'none',persist:false});
        await K.cat.art.pending;await K.cat.art.prepareRest();cat.test('resting');cat.step(2.0);
        const art=K.cat.art,project=v=>{v.project(K.camera);return new THREE.Vector2((1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2);};
        const canvas=document.createElement('canvas');canvas.width=innerWidth;canvas.height=innerHeight;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        const read=()=>{K.renderer.render(K.scene,K.camera);ctx.clearRect(0,0,innerWidth,innerHeight);ctx.drawImage(K.renderer.domElement,0,0,innerWidth,innerHeight);return ctx.getImageData(0,0,innerWidth,innerHeight).data;};
        const area=node=>{const before=read();node.visible=false;const after=read();node.visible=true;let n=0;
          for(let i=0;i<after.length;i+=4)if(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])>55)n++;
          return n;};
        cat.options({wardrobe:'apron'});cat.step(.12);
        const jaw=K.V();art.mouthPosition(jaw);
        const lip=project(jaw);
        const feet=[0,1].map(i=>project(coat==='inkpaw'
          ?art.mesh.getObjectByName('ToeContact.'+(i?'L':'R')).getWorldPosition(K.V()):art.restPaw(i,K.V())));
        const between=feet[0].add(feet[1]).multiplyScalar(.5);
        const chest=project(K.shopItems.outfitAnchor.getWorldPosition(K.V())),apron=area(K.shopItems.outfitAnchor);
        cat.options({wardrobe:'plaid'});cat.step(.1);const collar=area(K.cat.body.getObjectByName('petCollar'));
        cat.options({wardrobe:'sakura'});cat.step(.1);const clip=K.cat.head.children.find(o=>o.visible&&o.userData.wearable);
        const petals=area(clip);cat.test('sitting');cat.step(2.6);
        return {apron,collar,petals,dx:Math.abs(chest.x-.5*(lip.x+between.x)),belowChin:chest.y-lip.y,aboveFeet:between.y-chest.y,
          restored:clip.children.every(o=>!o.material || o.renderOrder>10)};
      },coat);
      console.log('resting wardrobe',coat,r);
      assert(r.petals>24 && r.restored,'floor clip vanished or retained its overlay after sitting');
      if(r.belowChin+r.aboveFeet>15){
        assert(r.apron>120 && r.collar>100,'outfit disappeared from exposed chest');
      }else{
        assert(r.apron<30 && r.collar<25,'outfit painted over the chin or toes');
      }
      assert(r.dx<21 && r.belowChin>0 && r.aboveFeet>0,'garment slipped off the breast');
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
