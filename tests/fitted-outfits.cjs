// Exercise the actual wardrobe and GLBs, including the inside face of each
// hanging ear. A front-view screenshot can hide a wrist inside a sleeve.
// --all exercises every key of the 108-key layout on both outfits.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:396,height:405}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.addInitScript(()=>{
      let seed=852;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    await page.evaluate(require('./full-figure-review/contact-probe.cjs'));
    const report=await page.evaluate(async allKeys=>{
      cat.freeze();
      cat.options({persist:false,festival:false,wardrobe:'none',collar:'red',sleepAfter:120,
        role:'both',inputMode:'exact',deskKit:{layout:'108'},musicEnabled:true,musicPhones:true,
        wardrobeOwned:['sweater','raincoat','sakura','cny','xmas'],tune:{nightOn:false}});
      const coats=['inkpaw',...Object.keys(K.catCoatArt.profiles),'spaniel'];
      const keys=allKeys?DeskLayouts.build('108').rows.flat().map(([code])=>code).filter(Boolean):
        ['Escape','ControlLeft','KeyJ','NumpadEnter'];
      if(allKeys && new Set(keys).size!==108)throw Error('Incomplete key set');
      const {renderer,scene,camera}=K,art=K.cat.art,anchor=K.shopItems.outfitAnchor;
      const node=name=>art.mesh.getObjectByName(name);
      const render=renderer.render.bind(renderer);
      const canvas=document.createElement('canvas');canvas.width=innerWidth;canvas.height=innerHeight;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      // Render the real colour and nested sticker passes on selected frames.
      renderer.render=(world,view)=>{if(world!==scene)render(world,view);};
      function pixels(view){
        render(scene,view);ctx.clearRect(0,0,innerWidth,innerHeight);
        ctx.drawImage(renderer.domElement,0,0);
        return ctx.getImageData(0,0,innerWidth,innerHeight).data;
      }
      function visibleArea(part,view=camera){
        const visible=pixels(view);part.visible=false;
        const hidden=pixels(view);part.visible=true;
        let area=0;
        for(let i=0;i<visible.length;i+=4){
          let sum=0;
          for(let k=i;k<i+4;k++)sum+=Math.abs(visible[k]-hidden[k]);
          if(sum>68)area++;
        }
        return area;
      }
      // Check the visible hock as the tucked shoulder moves underneath it.
      // Mute only the garment pigment for one draw, retaining its depth and
      // sticker rim. Re-project the patch for each sculpt and camera.
      function hockLeak(shell){
        const hip=node('Haunch.L'),bind=hip.geometry.attributes.position;
        const box=new THREE.Box2(),p=K.V();
        for(const [i,pt] of posedVertices(hip).entries()){
          p.fromBufferAttribute(bind,i);
          if(p.x<.48 || p.y<.405 || p.y>.51 || p.z<-.25 || p.z>.15)continue;
          pt.project(camera);
          box.expandByPoint(new THREE.Vector2((pt.x+1)*innerWidth/2,(1-pt.y)*innerHeight/2));
        }
        if(box.isEmpty())throw Error('No samples on '+art.id+' hock');
        const before=pixels(camera);shell.material.colorWrite=false;
        const after=pixels(camera);shell.material.colorWrite=true;
        let n=0;
        for(let y=Math.round(box.min.y);y<=Math.round(box.max.y);y++)
          for(let x=Math.round(box.min.x);x<=Math.round(box.max.x);x++){
            const i=(y*innerWidth+x)*4;
            const delta=Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2]);
            if(delta>100)n++;
          }
        return n;
      }
      function settle(){
        cat.releaseInputs();cat.reset();cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=Infinity;
        cat.step(.97,30);scene.updateMatrixWorld(true);
      }
      function collider(mesh,paw){
        const {index,attributes:{position}}=mesh.geometry;
        const box=new THREE.Box3(),faces=[];
        const count=index?.count??position.count;
        for(let j=0;j<count;j+=3){
          const ids=index?[index.getX(j),index.getX(j+1),index.getX(j+2)]:[j,j+1,j+2];
          // Same distal carpus and pad boundary as the shared contact probe.
          if(paw && ids.some(k=>position.getY(k)>.52))continue;
          faces.push({ids,points:[],box:new THREE.Box3()});
        }
        return {mesh,box,faces,update(){
          // Independent morph + four-weight evaluation, including the
          // signed Girth key and the moving spaniel Shoulder correction.
          const points=posedVertices(mesh);
          box.makeEmpty();
          for(const f of faces){
            for(let i=0;i<3;i++)f.points[i]=points[f.ids[i]];
            box.union(f.box.setFromPoints(f.points));
          }
        }};
      }
      const ray=new THREE.Ray(),hit=K.V();
      function crosses(edges,[a,b,c]){
        for(let i=0;i<3;i++){
          ray.origin.copy(edges[i]);ray.direction.subVectors(edges[(i+1)%3],ray.origin);
          if(ray.intersectTriangle(a,b,c,false,hit) && hit.distanceToSquared(ray.origin)<ray.direction.lengthSq())return true;
        }
        return false;
      }
      function intersects(a,b){
        if(!a.box.intersectsBox(b.box))return false;
        for(const f of a.faces)if(f.box.intersectsBox(b.box)){
          for(const g of b.faces)if(f.box.intersectsBox(g.box) &&
            (crosses(f.points,g.points)||crosses(g.points,f.points)))return true;
        }
        return false;
      }
      const results={outfits:0,poses:0,disposed:0,minButton:Infinity,minHood:Infinity,minWidthChange:Infinity,maxWarp:0,maxLeak:0,headwear:0,drags:0,keys:0};
      for(const coat of coats){
        cat.options({coat,wardrobe:'none'});await art.pending;settle();
        if(art.id!==coat || art.error)throw Error('Failed to load '+coat);
        const torso=node('Torso'),definition=K.cat.currentDefinition('Fit');
        const panels=[torso,...['Foreleg.L','Foreleg.R','Haunch.L','Haunch.R'].map(node)];
        const naked=art.hitMeshes.slice();
        const saved=panels.map(({geometry:g})=>({index:g.index.array.slice(),count:g.drawRange.count}));
        for(const id of ['sweater','raincoat']){
          const check=(ok,message)=>{if(!ok)throw Error(coat+' '+id+' '+message);};
          const rain=id==='raincoat';
          cat.options({wardrobe:id});settle();
          const item=anchor.children[0],shell=item?.getObjectByName('InkPaw '+id);
          check(anchor.visible && item.visible && !item.children[0].visible,'shop display overlaps cloth');
          check(shell?.isSkinnedMesh && shell.skeleton===torso.skeleton,'unbound cloth');
          check(shell.material.depthTest && shell.material.depthWrite && !shell.material.transparent,'missing depth');
          check(node('InkPaw neckwear').visible!==rain,'collar visibility');
          check(panels.every(({geometry:g})=>g.drawRange.count>0 && g.drawRange.count<g.index.count),'body mask');
          const {skinIndex,skinWeight,position,sewing}=shell.geometry.attributes;
          const {index:faces,attributes:{uv}}=shell.geometry;
          // A shared armhole vertex can end one UV island and begin
          // another. No single panel should wrap around the entire atlas.
          for(let i=0;i<faces.count;i+=3){
            const tri=[faces.getX(i),faces.getX(i+1),faces.getX(i+2)];
            if(tri.some(j=>sewing.getX(j)<0))continue;
            const u=tri.map(j=>uv.getX(j)),warp=Math.max(...u)-Math.min(...u);
            check(warp<.20,'texture wrap on face '+i/3+' width '+warp);
            results.maxWarp=Math.max(results.maxWarp,warp);
          }
          const used=new Set();
          for(let i=0;i<position.count;i++){
            let sum=0;
            for(let j=i*4;j<i*4+4;j++){
              const weight=skinWeight.array[j];
              if(!weight)continue;
              sum+=weight;
              used.add(shell.skeleton.bones[skinIndex.array[j]].name);
            }
            check(Math.abs(sum-1)<.00001,'weight sum '+sum);
            if(sewing.getZ(i)>.5)check(position.getY(i)>.72,'sleeve descends past upper arm');
          }
          for(const joint of ['Spine','Chest','Scapula.L','Scapula.R','ForeUpper.L','ForeUpper.R'])
            check(used.has(joint),'missing joint '+joint);
          check(![...used].some(n=>/^Fore(Lower|Paw)/.test(n)),'cloth attached to wrist');
          check(visibleArea(shell)>580,'missing front panel');
          // The covered torso triangles are absent from raycasting. The
          // actual sweater must remain a drag handle, including its neck.
          const worn=art.hitMeshes.slice();
          check(worn.includes(shell) && worn.length===naked.length+(rain?2:1),'missing clothing hit mesh');
          const bib=node('Mount.Bib').getWorldPosition(K.V()).project(camera);
          for(const dx of [-.038,0,.038]){
            const x=(.5+.5*bib.x+dx)*innerWidth;
            const y=(.5-.5*bib.y+(coat==='spaniel'?.081:.021))*innerHeight;
            const region=cat.hitTest(x,y,true);
            check(region==='drag','unreachable chest at '+dx+' ('+region+')');
            results.drags++;
          }
          if(rain){
            const hood=shell.getObjectByName('Folded hood');
            check(hood?.isSkinnedMesh && hood.skeleton===shell.skeleton,'loose hood');
            for(const n of [1,2]){
              const area=visibleArea(shell.getObjectByName('Rain button '+n));
              results.minButton=Math.min(results.minButton,area);
              check(area>8,'hidden button '+n+' area '+area);
            }
            const rear=camera.clone(),pivot=shell.localToWorld(K.V());
            rear.position.copy(pivot).add(K.V(0,4,-16));rear.lookAt(pivot);rear.updateMatrixWorld(true);
            const area=visibleArea(hood,rear);
            check(area>170,'hidden hood '+area);
            results.minHood=Math.min(results.minHood,area);
          }
          let releases=0;
          const retired=()=>{releases++;results.disposed++;};
          shell.geometry.addEventListener('dispose',retired);
          const cloth=[],body=['R','L'].map(s=>collider(node('Foreleg.'+s),true));
          shell.traverse(m=>{if(m.isMesh)cloth.push(collider(m));});
          if(coat==='spaniel')for(const side of ['L','R'])body.push(collider(node('Ear.'+side+' Mesh')));
          function sample(label){
            scene.updateMatrixWorld(true);
            for(const part of body)part.update();
            for(const piece of cloth){
              piece.update();
              const size=piece.box.getSize(K.V());
              check(Number.isFinite(size.length()) && size.length()>.035 && size.length()<3.6,'invalid mesh '+label);
              for(const part of body)check(!intersects(piece,part),label+' '+piece.mesh.name+' against '+part.mesh.name);
            }
            results.poses++;
          }
          function checkHood(){
            if(!rain)return;
            const hood=cloth.find(c=>c.mesh.name==='Folded hood');
            const gear=[];
            scene.traverseVisible(part=>{
              if(part.userData.wearable || part.name==='musicHeadphones' || part.name==='readingGlasses')gear.push(part);
            });
            check(gear.length>=2,'missing headwear');
            for(const group of gear)group.traverseVisible(m=>{
              if(!m.isMesh || !m.geometry?.attributes.position)return;
              const piece=collider(m);
              piece.update();
              check(!intersects(hood,piece),'hood through '+(m.name||group.name));
              results.headwear++;
            });
          }
          sample('seated');
          for(const [index,key] of keys.entries()){
            if(index && index%12===0)settle();
            cat.key(key,true);
            for(let i=0;i<9;i++){cat.step(1/30,30);sample(key+' '+i);}
            check(K.keyboard.resolve(key).down,'missed '+key);
            cat.key(key,false);
            cat.step(.096,42);sample('release '+key);
            cat.step(.354,36);
            results.keys++;
          }
          for(const [pose,frames] of [['stretch',22],['board',22],['sidelying',43]]){
            settle();cat.test(pose);
            for(let i=0;i<frames;i++){cat.step(1/12,36);sample(pose+' '+i);}
          }
          const leak=hockLeak(shell);
          check(leak===0,'garment poking through hock, '+leak+' pixels');
          results.maxLeak=Math.max(results.maxLeak,leak);
          cat.options({wardrobe:'xmas+sakura+cny+'+id});settle();
          cat.setAgent({state:'thinking'});cat.step(.8,30);sample('hat and glasses');checkHood();
          const slots=()=>K.cat.outfit.slots;
          check(slots().torso?.id===id && slots().crown==='xmas' && slots().sideClip==='sakura' &&
            slots().neck===(rain?null:'cny') && slots().eyewear==='readingGlasses','layering');
          cat.setMusic({playing:true});cat.step(.8,30);sample('headphones and glasses');checkHood();
          check(slots().headphones && slots().eyewear && !slots().crown && !slots().sideClip &&
            slots().torso.id===id && scene.getObjectByName('musicHeadphones').visible,'music displaced outfit');
          cat.setMusic({playing:false,immediate:true});cat.setAgent({state:'idle',immediate:true});
          const widths=[];
          for(const [girth,head,ears] of [[.88,1.2,.75],[1.18,.85,1.5]]){
            const shape={...definition.shape,girth,head,ears};
            cat.options({wardrobe:id,coat:'custom',custom:{definition:{...definition,shape}}});await art.pending;
            settle();sample('girth '+girth);
            check(art.id===coat && anchor.children[0]===item,'custom shape replaced outfit');
            widths.push(cloth[0].box.getSize(K.V()).x);
            cat.key('Escape',true);cat.step(.18,30);sample('custom reach '+girth);cat.key('Escape',false);
            if(rain && head>1){
              const hood=cloth.find(c=>c.mesh.name==='Folded hood'),skull=collider(node('Head Mesh'));
              for(const [pose,duration] of [['stretch',1.48],['sidelying',1.57],['sidelying',2.03]]){
                settle();cat.test(pose);cat.step(duration,36);sample('large head '+pose);
                skull.update();
                check(!intersects(skull,hood),'hood through head '+pose+' '+duration);
              }
            }
          }
          const growth=widths[1]-widths[0];
          results.minWidthChange=Math.min(results.minWidthChange,growth);
          check(growth>.025,'girth did not follow body '+widths);
          const alternate=rain?'sweater':'raincoat';
          cat.options({wardrobe:alternate});cat.step(.22,30);
          check(releases===1,'old shell retained after switching garment');
          check(!art.hitMeshes.includes(shell) && art.hitMeshes.includes(anchor.getObjectByName('InkPaw '+alternate)),
            'stale hit after changing garment');
          cat.options({wardrobe:id});cat.step(.22,30);
          check(art.hitMeshes.length===worn.length && art.hitMeshes.every((m,i)=>m===worn[i]),'duplicate hits after re-wear');
          cat.options({coat,wardrobe:'none'});await art.pending;settle();
          check(releases===2,'re-worn shell retained after undressing');
          shell.geometry.removeEventListener('dispose',retired);
          check(art.hitMeshes.length===naked.length && art.hitMeshes.every((m,i)=>m===naked[i]),'lingering garment hit');
          check(!anchor.visible && !anchor.children.length && node('InkPaw neckwear').visible,'stale clothing');
          for(const [i,{geometry:g}] of panels.entries()){
            const original=saved[i];
            check(g.drawRange.count===original.count && g.index.array.every((n,j)=>n===original.index[j]),'body not restored');
          }
          if(coat==='spaniel')for(const side of ['L','R']){
            const ear=node('Ear.'+side+' Mesh');
            check(ear.morphTargetInfluences[ear.morphTargetDictionary.Shoulder]===0,'ear stayed folded');
          }
          results.outfits++;
        }
      }
      cat.options({coat:'inkpaw'});await art.pending;
      renderer.render=render;
      return results;
    },process.argv.includes('--all'));
    assert.equal(report.outfits,36);
    assert.equal(report.disposed,2*report.outfits);
    assert.deepEqual(errors,[]);
    console.log('17 cats and spaniel, two fitted outfits',report);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
