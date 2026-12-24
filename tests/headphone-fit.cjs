// Run against the packaged GLBs. Check the rigid cups in the head's frame,
// including a change of silhouette while playback remains active.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const probe=require('./full-figure-review/contact-probe.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:160,height:160}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript({content:`window.installContactProbe=${probe};`});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
    const results=await page.evaluate(async()=>{
      cat.freeze();
      // This probe checks posed vertices. Avoid rasterizing every style in software.
      K.renderer.render=()=>{};
      const styles=['phonesRetro','phonesMint','phonesBloom','phonesVinyl',...Editions.ids];
      const art=K.cat.art,headset=()=>K.scene.getObjectByName('musicHeadphones');
      const local=K.V();
      let count=0;
      function check(condition,reason){
        if(!condition)throw Error([art.id,headset()?.userData.style,reason].join(' '));
      }
      function verify(style){
        K.scene.updateMatrixWorld(true);
        const group=headset();
        check(group?.visible && group.userData.alpha===1 && group.userData.style===style,'missing headset');
        check(group.children.length===3,'headbands accumulated');
        const arch=group.getObjectByName('Headband');
        const top=new THREE.Box3().setFromBufferAttribute(arch.geometry.attributes.position).max.y;
        const inv=group.matrixWorld.clone().invert();
        const cups=['L','R'].map(side=>group.getObjectByName('Ear cup '+side).matrix.clone().invert());
        const contact=[-Infinity,-Infinity],shell=[-Infinity,-Infinity];
        let crown=-Infinity;
        for(const mesh of art.hitMeshes){
          const skull=mesh.name==='Head Mesh'||mesh.name==='Hair • crown and fringe';
          if(!skull && !/^Ear\.[LR] Mesh$/.test(mesh.name))continue;
          // Include changes to the fur and the spaniel's folded ears.
          for(const pos of posedVertices(mesh.name)){
            pos.applyMatrix4(inv);
            if(skull)crown=Math.max(crown,pos.y);
            const side=pos.x>0?1:0;
            const {x,y,z}=local.copy(pos).applyMatrix4(cups[side]);
            // Look for contact with the soft, oval pad. The same surface
            // must stay behind the painted face of the rigid outer disk.
            const r=(x/.183)**2+(y/.191)**2;
            if(r<1)contact[side]=Math.max(contact[side],z+.094*Math.sqrt(1-r));
            if(x*x+y*y<.179**2)shell[side]=Math.max(shell[side],z);
          }
        }
        check(top-crown>.035 && top-crown<.086,'band height '+(top-crown));
        check(Math.min(...contact)>.005,'floating pad '+contact);
        check(Math.max(...shell)<.10,'outer plate obstructed '+shell);
        // Music sprites orbit a moving pivot in the camera plane. Project
        // their painted centres, since raw sprite positions all equal the head.
        const notes=K.scene.children.filter(o=>o.name.startsWith('musicNote.') && o.visible && o.material.opacity>.1);
        check(notes.length>=2 && notes.length<=4,'lost notes');
        for(const note of notes){
          const a=note.material.rotation,c=Math.cos(a),s=Math.sin(a);
          const dx=(.5-note.center.x)*note.scale.x,dy=(.5-note.center.y)*note.scale.y;
          const x=dx*c-dy*s,y=dx*s+dy*c;
          const pos=note.getWorldPosition(local).applyMatrix4(K.camera.matrixWorldInverse);
          pos.x+=x;pos.y+=y;pos.applyMatrix4(K.camera.projectionMatrix);
          check(Math.abs(pos.x)<1 && Math.abs(pos.y)<1,'note outside viewport');
          if(art.id==='deepseekChan' && y<.15){
            const side=group.getObjectByName(x<0?'Ear cup L':'Ear cup R');
            check(Math.abs(x)>(Math.abs(side.position.x)+.24)*group.scale.x,'note on earcup');
          }
        }
        count++;
        return arch;
      }
      cat.options({privacy:true,persist:false,role:'both',inputMode:'exact',musicEnabled:true,musicPhones:true,
        musicDisplay:'notes',musicHeadphones:styles[0],wardrobeOwned:styles,festival:false,tune:{nightOn:false}});
      cat.setMusic({playing:true});
      const ids=Object.keys(CatProfiles.names);
      for(const id of ids){
        cat.options({coat:id});
        await art.pending;
        check(art.id===id && !art.error,'loading '+id);
        installContactProbe();
        cat.step(.84);
        for(const style of styles){
          cat.options({musicHeadphones:style});
          cat.step(.0167);
          verify(style);
          // The outer ear swings into the disk only after a few beats.
          if(id==='spaniel' && style===styles[0]){
            for(let i=0;i<150;i++){
              cat.step(1/30);
              verify(style);
            }
          }
        }
        const style=styles.at(-1),bridge=headset().getObjectByName('Headband');
        cat.key('KeyJ',true);
        cat.step(.31);
        check(K.keyboard.resolve('KeyJ').down && !cat.inspect().links.sway,'key priority');
        check(verify(style)===bridge,'band rebuilt on a nod');
        cat.key('KeyJ',false);
        const definition=K.cat.currentDefinition('Fit');
        for(const [head,ears] of [[1.2,1.5],[.85,.75]]){
          definition.shape={...definition.shape,head,ears};
          cat.options({coat:'custom',custom:{definition}});
          await art.pending;
          cat.step(.35);
          check(art.id===id,'custom silhouette changed');
          verify(style);
        }
      }
      return {coats:ids.length,styles:styles.length,count};
    });
    assert.deepEqual(results,{coats:19,styles:12,count:435});
    assert.deepEqual(errors,[]);
    console.log('Headphone fit and 160 px notes passed for every coat, style, keystroke and both custom size limits.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
