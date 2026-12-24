// Use the real viewport, skinned contacts and final rendered colours.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.addInitScript(()=>{let seed=624;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    const web=process.env.INKPAW_TEST_WEB || process.env.PET_WEB || path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    for(const width of [160,328]){
      await page.setViewportSize({width,height:Math.round(width*334/328)});
      const count=await page.evaluate(async()=>{
        K.resize();cat.freeze();
        const {camera,renderer,scene,keyboard:board}=K,art=K.cat.art,w=innerWidth,h=innerHeight;
        const coats=Object.keys(CatProfiles.names),sides=['L','R'];
        const node=name=>art.mesh.getObjectByName(name);
        const world=name=>node(name).getWorldPosition(K.V());
        const project=v=>{v.project(camera);return new THREE.Vector2((1+v.x)*w/2,(1-v.y)*h/2);};
        const pad=side=>project(world('ToeContact.'+side));
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const g=canvas.getContext('2d',{willReadFrequently:true});
        const render=renderer.render;
        function pixels(view=camera){
          render.call(renderer,scene,view);g.clearRect(0,0,w,h);
          g.drawImage(renderer.domElement,0,0,w,h);return g.getImageData(0,0,w,h).data;
        }
        const delta=(a,b,i)=>Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
        function area(nodes,view){
          const visible=nodes.map(o=>o.visible),before=pixels(view);
          for(const o of nodes)o.visible=false;
          const after=pixels(view);nodes.forEach((o,i)=>o.visible=visible[i]);
          let n=0;
          for(let i=0;i<after.length;i+=4)if(delta(before,after,i)>55)n++;
          return n;
        }
        function settle(){
          cat.reset();cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;cat.step(.72);
        }
        // Mute just the pigment for one draw. Stepping to another frame
        // would count breathing, eyelids and moving strands as cheek colour.
        function cheeks(blue,check){
          cat.pet(true,innerWidth/2);cat.step(.35);
          const face=node(blue?'Face':'Head Mesh'),painted=pixels();
          const uniforms=renderer.properties.get(face.material).uniforms;
          const strength=blue?uniforms.blueFeel.value:uniforms.cheekStrength,key=blue?'x':'value';
          const on=strength[key];strength[key]=0;const bare=pixels();strength[key]=on;
          const pos=face.geometry.attributes.position;
          for(const sign of [-1,1]){
            // Project the nearest skin vertex to each pigment centre in bind space.
            let best=Infinity,index;
            for(let i=0;i<pos.count;i++){
              if(pos.getZ(i)<(blue?.28:.18))continue;
              const d=Math.hypot(pos.getX(i)-(blue?.216*sign:.01+.27*sign),pos.getY(i)-(blue?1.37:1.78));
              if(d<best){index=i;best=d;}
            }
            const p=project(face.boneTransform(index,K.V()).applyMatrix4(face.matrixWorld));
            let changed=0;
            for(let i=0;i<bare.length;i+=4){
              if(delta(painted,bare,i)>26 && painted[i]-painted[i+1]>16 &&
                Math.hypot(i/4%w-p.x,Math.floor(i/4/w)-p.y)<w*.052)changed++;
            }
            check(changed>=Math.max(5,Math.round(w*w*.00027)),'cheek '+sign+' only '+changed+' pixels');
          }
          cat.pet(false);cat.step(1);
          check(strength[key]<on,'cheek pigment did not fade after petting');
        }
        function keyboardAndToys(check){
          for(const key of ['Escape','ControlLeft','NumpadEnter','Numpad0']){
            cat.key(key,true);cat.step(.28);
            const target=project(board.keyTop(board.resolve(key),K.V()));
            check(Math.min(...sides.map(s=>pad(s).distanceTo(target)))<2,'missed '+key);
            cat.key(key,false);cat.step(.65);
          }
          for(const id of ['teaser','yarn','tennisBall']){
            settle();K.reactToItem('play:'+id);K.shopItems.use(id);cat.step(.32);
            // The paw can hide the whole ball at impact in a 160 px viewport.
            const toy=scene.getObjectByName('shop-'+id);
            check(area([toy])>w*w*.0005,id+' hidden before the pounce');
            cat.step(.4);
            const target=project(K.shopItems.swat.clone());
            check(K.shopItems.catchCount>0 && pad('L').distanceTo(target)<3,'missed '+id);
            K.shopItems.clearUse();
          }
        }
        function pivot(blue,check){
          settle();cat.test('turnaround');cat.step(1.13);
          const stride=[[],[]],p=K.V();let supported=0;
          for(let i=0;i<30;i++){
            cat.step(1/30);
            const heights=sides.map((side,j)=>{
              const contact=world('ToeContact.'+side),lift=contact.y-board.surfaceAt(contact.x,contact.z);
              stride[j].push(lift);
              if(!blue)return lift;
              // The whale lifts her hands but stays seated on crossed ankles.
              const shoe=node('Mary Jane.'+side);let sole=Infinity;
              for(let k=0;k<shoe.geometry.attributes.position.count;k++){
                shoe.boneTransform(k,p).applyMatrix4(shoe.matrixWorld);sole=Math.min(sole,p.y);
              }
              return sole-board.group.position.y;
            });
            if(Math.min(...heights.map(Math.abs))<.038)supported++;
          }
          check(supported>=25 && stride.every(a=>Math.max(...a)-Math.min(...a)>.075),'unsupported pivot or no lift');
        }
        function wardrobe(blue,check){
          settle();
          const apron=()=>blue?['Apron','Bib','Wheat pocket','Necktie'].map(node):[K.shopItems.outfitAnchor];
          const collar=K.cat.body.getObjectByName('petCollar');
          cat.options({wardrobe:'apron'});cat.step(.3);
          check(area(apron())>120,'apron hidden while seated');
          cat.options({wardrobe:'plaid'});cat.step(.2);
          const seated=area([collar]);check(seated>100,'collar hidden while seated');
          cat.test('resting');cat.step(2);
          cat.options({wardrobe:'apron'});cat.step(.12);
          const lip=project(world('Mark.Mouth')),feet=pad('L').add(pad('R')).multiplyScalar(.5);
          const chest=project((blue?node('Mount.Bib'):K.shopItems.outfitAnchor).getWorldPosition(K.V()));
          check(Math.abs(chest.x-.5*(lip.x+feet.x))<21 && chest.y>lip.y && chest.y<feet.y,'bib left the breast');
          const sideView=angle=>{
            const view=camera.clone(),pivot=world('Mount.Bib');
            view.position.set(14*Math.sin(angle),5.4,14*Math.cos(angle)).add(pivot);
            view.lookAt(pivot);view.updateMatrixWorld();return view;
          };
          if(blue){
            check(node('Wheat pocket').visible && area(apron())>120,'dress did not change on the floor');
          }else{
            // A lowered muzzle can cover the entire front panel. Check the
            // side and back straps and the actual gap from the posed skin.
            check(area(apron(),sideView(2.25))>75,'apron straps vanished on the floor');
            const cloth=K.shopItems.outfitAnchor.getObjectByName('InkPaw cloth'),torso=node('Torso');
            const skin=Array.from({length:torso.geometry.attributes.position.count},(_,i)=>
              torso.boneTransform(i,K.V()).applyMatrix4(torso.matrixWorld));
            const pos=cloth.geometry.attributes.position,p=K.V();
            for(let i=0;i<pos.count;i++){
              p.fromBufferAttribute(pos,i).applyMatrix4(cloth.matrixWorld);
              check(skin.some(v=>p.distanceToSquared(v)<.10**2),'fabric floating off the torso');
            }
          }
          cat.options({wardrobe:'plaid'});cat.step(.1);
          const visible=area([collar]);
          check(collar.visible && visible<seated*.7,'collar covered the lowered chin');
          if(blue){
            const gap=collar.getWorldPosition(K.V()).distanceTo(world('Mount.Collar'));
            check(gap<.13 && !node('Necktie').visible,'plaid left the neckline or doubled up with the tie');
          }else{
            // Long ears cover the band from the side. Check both rear
            // quarters and the gap between the ears and forelegs.
            const exposed=[2.25,-2.25,Math.PI,.96,-.96].some(angle=>area([collar],sideView(angle))>100);
            check(exposed,'plaid vanished around the neck');
          }
          cat.options({wardrobe:'sakura'});cat.step(.1);
          const clip=K.cat.head.children.find(o=>o.visible&&o.userData.wearable);
          check(clip && area([clip])>24,'flower hidden at rest');
          cat.test('sitting');cat.step(2.6);
          check(clip.visible && area([clip])>10 && clip.children.every(o=>!o.material || o.renderOrder>10),'flower lost after sitting');
        }
        renderer.render=(world,view)=>world===scene?scene.updateMatrixWorld(true):render.call(renderer,world,view);
        try{
          for(const coat of coats){
            const check=(ok,why)=>{if(!ok)throw Error(coat+' '+w+'px '+why);};
            cat.releaseInputs();cat.reset();
            cat.options({coat,privacy:true,persist:false,festival:false,wardrobe:'none',collar:'none',
              wardrobeOwned:['apron','plaid','sakura'],deskKit:{layout:'108'},tune:{nightOn:false}});
            await art.pending;check(!art.error && art.fullFigure && art.id===coat,'figure not ready');
            settle();const blue=coat==='deepseekChan';
            cheeks(blue,check);keyboardAndToys(check);pivot(blue,check);
            if(w===328)wardrobe(blue,check);
          }
          return coats.length;
        }finally{renderer.render=render;}
      });
      assert.equal(count,19);
      console.log(width+' px · '+count+' figures, cheeks, edge keys, toy catches, pivots'+(width===328?', wardrobe and drape':''));
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
