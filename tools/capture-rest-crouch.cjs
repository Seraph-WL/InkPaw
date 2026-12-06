// Capture the exact seated reach shown just before the cat starts to fold.
// The authoring pass supplies its own pad targets so it can rebuild an atlas from scratch.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:328,height:334},deviceScaleFactor:2});
    await page.goto(pathToFileURL(path.join(root,'companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step);
    const requested=process.argv.slice(2);
    const coats=requested.length?requested:fs.readdirSync(path.join(__dirname,'rest-poses')).filter(f=>f.endsWith('.json')).map(f=>path.basename(f,'.json'));
    for(const coat of coats){
      const file=path.join(__dirname,'rest-poses',coat+'.json');
      const reg=JSON.parse(fs.readFileSync(file));
      const result=await page.evaluate(async({coat,reg})=>{
        cat.freeze();cat.reset();cat.options({coat,wardrobe:'none',collar:'none',whiskers:true,persist:false,festival:false,tune:{nightOn:false}});
        await K.cat.art.pending;
        const {width,paws}=reg.pose;
        const anchor=K.V(-.52,K.keyboard.surfaceAt(-.52,.97)+.05,.97);
        const rot=K.camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(K.V(0,0,1),.041));
        const world=(x,y,out)=>out.set((x-paws[0][0])*width/720,(paws[0][1]-y)*width/720,0).applyQuaternion(rot).add(anchor);
        const pixel=p=>{p.project(K.camera);return [(1+p.x)*164,(1-p.y)*167];};
        const art=K.cat.art,prep=art.prepareRest,target=art.restPaw;
        art.prepareRest=()=>null;art.restPaw=(i,out)=>world(...paws[i],out);
        cat.step(.7);
        // Inkpaw folds its forelegs from their seated contacts.
        if(coat!=='inkpaw'){cat.test('board');cat.step(.54);}
        art.prepareRest=prep;art.restPaw=target;
        const model=art.mesh,scene=new THREE.Scene();
        const dog=K.cat.species==='dog';
        // The spaniel uses a painted face on a jointed body in the seated pose.
        const roots=new Set((dog?K.cat.portraitRoots:[model]).filter(Boolean));
        for(const node of roots){
          let ancestor=node.parent;while(ancestor&&!roots.has(ancestor))ancestor=ancestor.parent;
          if(ancestor||!node.visible)continue;
          const copy=node.clone(true);copy.matrixAutoUpdate=false;copy.matrix.copy(node.matrixWorld);scene.add(copy);
        }
        K.renderer.render(scene,K.camera);
        const canvas=document.createElement('canvas');canvas.width=656;canvas.height=668;
        canvas.getContext('2d').drawImage(K.renderer.domElement,0,0,656,668);
        function point(mesh,x,y){
          const g=mesh.geometry,{widthSegments:w,heightSegments:h}=g.parameters;
          const xx=Math.min(w,Math.max(0,x*w)),yy=Math.min(h,Math.max(0,y*h));
          const col=Math.min(w-1,Math.floor(xx)),row=Math.min(h-1,Math.floor(yy));
          const fx=xx-col,fy=yy-row,start=(w+1)*row+col,out=K.V(),v=K.V();
          for(const [i,weight] of [[start,(1-fx)*(1-fy)],[start+1,fx*(1-fy)],[start+w+1,(1-fx)*fy],[start+w+2,fx*fy]])
            out.addScaledVector(v.fromBufferAttribute(g.attributes.position,i),weight);
          return pixel(mesh.localToWorld(out));
        }
        const corners=[point(model,0,0),point(model,1,0),point(model,0,1)];
        const controls=dog?reg.pins.map(p=>p.slice(2)):reg.pins.map(([, ,x,y,limb])=>{
          const u=x/292,v=y/390;
          if(u<0||u>1||v<0||v>1)return [0,1].map(i=>corners[0][i]+u*(corners[1][i]-corners[0][i])+v*(corners[2][i]-corners[0][i]));
          if(limb===undefined){
            // The first two hand-registered paintings stored their limb ownership
            // as the illustrated outlines. New registrations carry the limb index.
            limb=PET_ART[coat].fins.findIndex(({outline})=>{
              let inside=false;
              for(let i=0,j=outline.length-1;i<outline.length;j=i++){
                const [x1,y1]=outline[i],[x2,y2]=outline[j];
                if((y1>v)!==(y2>v)&&u<(x2-x1)*(v-y1)/(y2-y1)+x1)inside=!inside;
              }
              return inside;
            });
          }
          if(limb!==0&&limb!==1)return point(model,u,v);
          const part=model.getObjectByName('paintedFin'+limb),r=part.material.uniforms.crop.value;
          return point(part,(u-r.x)/(r.z-r.x),(v-r.y)/(r.w-r.y));
        });
        const rest=[[0,0],[720,0],[0,360]].map(([x,y])=>pixel(world(x,y,K.V())));
        return {png:canvas.toDataURL().split(',')[1],rest,controls};
      },{coat,reg});
      fs.writeFileSync(path.join(root,'assets/pose-sources',coat+'-crouch.png'),Buffer.from(result.png,'base64'));
      reg.controls=result.controls;reg.rest=result.rest;fs.writeFileSync(file,JSON.stringify(reg)+'\n');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
