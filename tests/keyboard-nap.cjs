// Inspect the pixels actually drawn on the descent and the return. A moving anchor
// alone cannot catch a disappearing leg or a transparent patch inside the chest.
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('./chromium-file-scene.cjs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:328,height:334}});
    await page.goto(pathToFileURL(path.join(process.env.PET_WEB||path.join(__dirname,'../companion/web'),'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step);
    const coats=await page.evaluate(()=>Object.keys(CatProfiles.names).filter(id=>CatProfiles.speciesOf({coat:id})==='cat'));
    assert.equal(coats.length,17);
    for(const coat of coats){
      const report=await page.evaluate(async id=>{
        cat.freeze();cat.reset();cat.options({coat:id,eye:'auto',wardrobe:'none',collar:'none',festival:false,persist:false,tune:{nightOn:false}});
        await K.cat.art.pending;cat.step(.7);cat.test('board');await K.cat.art.prepareRest();
        const art=K.cat.art.mesh,scene=new THREE.Scene(),c=document.createElement('canvas');
        c.width=328;c.height=334;const ctx=c.getContext('2d',{willReadFrequently:true});
        const rig=art.getObjectByName('InkPawRig');
        const cels=[new Set(),new Set()];let lost=0,holes=0,lowestIoU=1,last=null,held=false;
        for(let frame=0;frame<113;frame++){
          if(frame===63){cat.key('KeyJ',true);cat.key('KeyJ',false);}
          cat.step(.042);
          const m=K.cat.art.hitMeshes[0];
          if(rig){
            const lie=K.cat.lying.amount;
            if(lie>.98)held=true;
            if(lie>.01&&lie<.99)cels[Number(frame>=63)].add(Math.round(lie*100));
            const mask=K.camera.layers.mask,skins=K.cat.art.hitMeshes.filter(s=>s.visible);
            for(const skin of skins)skin.layers.enable(6);
            K.camera.layers.set(6);K.renderer.render(K.scene,K.camera);
            K.camera.layers.mask=mask;for(const skin of skins)skin.layers.disable(6);
          }else{
            if(m.name==='paintedPet'){last=null;continue;}
            if(m.name==='restingDrawing')held=true;
            if(m.name==='settlingDrawing'){const cell=m.material.uniforms.cell.value;cels[Number(frame>=63)].add(cell.x+4*cell.y);}
            const clone=m.clone(false);clone.matrixAutoUpdate=false;clone.matrix.copy(m.matrixWorld);scene.add(clone);
            K.renderer.render(scene,K.camera);scene.remove(clone);
          }
          ctx.clearRect(0,0,328,334);ctx.drawImage(K.renderer.domElement,0,0,328,334);
          const data=ctx.getImageData(0,0,328,334).data;
          let count=0,union=0,intersection=0;
          for(let p=3;p<data.length;p+=4){
            const filled=data[p]>152;count+=filled;
            if(last){const old=last[p]>152;union+=filled||old;intersection+=filled&&old;}
          }
          if(count<3700)lost++;
          if(last)lowestIoU=Math.min(lowestIoU,intersection/union);
          last=data;
          // Both pad-centres must be painted even while their shoulder is folding.
          if(rig){
            for(const s of ['L','R']){
              const p=art.getObjectByName('ToeContact.'+s).getWorldPosition(K.V()).project(K.camera);
              const x=Math.round((1+p.x)*164),y=Math.round((1-p.y)*167);
              let solid=0;
              for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++)solid+=data[4*((y+j)*328+x+k)+3]>210;
              if(solid<14)holes++;
            }
          }else if(m.name==='settlingDrawing'){
            for(const name of ['padL','padR']){
              const uv=m.material.uniforms[name].value;
              const reg=m.material.uniforms.art.value.image.poseRegistration,box=reg.box;
              const x=Math.round(box[0]+uv.x*(box[2]-box[0])),y=Math.round(box[1]+uv.y*(box[3]-box[1]));
              let solid=0;
              for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++)solid+=data[4*((y+j)*328+x+k)+3]>210;
              if(solid<14)holes++;
            }
          }
        }
        return {down:cels[0].size,up:cels[1].size,held,awake:rig?K.cat.art.mesh===art&&K.cat.lying.amount<.01:K.cat.art.hitMeshes[0]===art,lost,holes,lowestIoU};
      },coat);
      console.log(coat,JSON.stringify(report));
      assert(report.held&&report.awake&&report.down>=6&&report.up>=7,coat+' missing descent / return');
      assert(report.lost===0&&report.holes===0&&report.lowestIoU>.65,coat+' damaged silhouette or missing paw');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
