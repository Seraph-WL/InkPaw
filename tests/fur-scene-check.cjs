// Exercise the native scene's WebGL materials, coloured glove controls and key targets.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH, args:[
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-networking'
  ]});
  try {
    const page = await browser.newPage({viewport:{width:432,height:442}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text().slice(0,500)); });
    await page.goto('file://' + path.resolve(__dirname,'../companion/web/index.html') + '?dev&nopointer');
    await page.waitForFunction(() => window.cat?.step);
    const result = await page.evaluate(async () => {
      cat.freeze();
      cat.options({coat:'inkpaw',wardrobe:'none',gloves:'auto',style:'2d',festival:false});
      await K.cat.art.pending;
      cat.step(.2);
      const {renderer,scene,camera} = K;
      const paws = [...K.cat.hind,...K.cat.arms.map(a=>a.paw)];
      function swatches(part) {
        const selected = [];
        scene.traverse(node => { if (node.material?.defines?.[part]) selected.push(node); });
        const old = camera.layers.mask;
        selected.forEach(node => node.layers.enable(6));
        camera.layers.set(6);
        renderer.render(scene,camera);
        const gl = renderer.getContext();
        const bytes = new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        camera.layers.mask = old; selected.forEach(node => node.layers.disable(6));
        const counts={white:0,dark:0,blue:0,purple:0,green:0};
        for(let i=0;i<bytes.length;i+=4) {
          if(bytes[i+3]<250)continue;
          const r=bytes[i],g=bytes[i+1],b=bytes[i+2];
          if(r>210&&g>195&&b>160)counts.white++;
          if(r<80&&g<65&&b<80)counts.dark++;
          if(b-r>30&&b-g>20)counts.blue++;
          if(b-g>35&&r-g>14)counts.purple++;
          if(g-r>25&&g-b>12)counts.green++;
        }
        return counts;
      }
      const normal = renderer.info.render.calls;
      function picture() {
        renderer.render(scene,camera);
        const gl=renderer.getContext();
        const image=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,image);
        return image;
      }
      // The built-in full-body drawing has its own paws. A glove must change its actual
      // pixels while leaving the surrounding coat and desk alone.
      const natural=picture();
      cat.options({gloves:'pink'});await K.cat.art.pending;
      const pink=picture();
      cat.options({gloves:'auto'});await K.cat.art.pending;
      const restored=picture();let changedGlove=0,revertedGlove=0,opaque=0;
      for(let i=0;i<pink.length;i+=4){
        if(natural[i+3]<248)continue;
        opaque++;
        const delta=Math.abs(natural[i]-pink[i])+Math.abs(natural[i+1]-pink[i+1])+Math.abs(natural[i+2]-pink[i+2]);
        if(delta>28 && pink[i]>pink[i+1]+11) {
          changedGlove++;
          if(Math.abs(natural[i]-restored[i])+Math.abs(natural[i+1]-restored[i+1])+Math.abs(natural[i+2]-restored[i+2])<6)revertedGlove++;
        }
      }
      const keyboard = ['KeyA','ShiftRight','Enter'].map(code=>K.keyboard.resolve(code).base.getHexString());
      const definition = K.cat.exportCat('颜色测试').cat;
      // Exercise the editable body through the actual imported-profile path, including when
      // the built-in InkPaw uses its dedicated full-body artwork instead of these meshes.
      definition.colors.light='#fff8ed';
      cat.options({coat:'custom',custom:{definition}});
      await K.cat.art.pending;cat.step(.1);
      const bib = swatches('BODY'), whiteFeet = swatches('PAW');
      Object.assign(definition.colors,{fur:'#405c94',light:'#f1c6aa',paw:'#b589dc',pad:'#62cf9a'});
      cat.options({coat:'custom',custom:{definition}});
      await K.cat.art.pending;
      cat.step(.1);
      const blueBack = swatches('BODY'), customFeet = swatches('PAW');
      const sole = paws[2], original = sole.quaternion.clone();
      sole.rotateX(Math.PI); const visiblePad = swatches('PAW'); sole.quaternion.copy(original);
      cat.options({gloves:'black'}); const gloves = swatches('PAW');
      cat.options({coat:'spaniel',gloves:'auto'}); await K.cat.art.pending;
      cat.step(.1);
      function smallCard() {
        renderer.render(scene,camera);
        const card=document.createElement('canvas');card.width=240;card.height=204;
        const pen=card.getContext('2d');pen.drawImage(renderer.domElement,0,0,240,204);
        return pen.getImageData(0,0,240,204).data;
      }
      const drawn=smallCard();
      const strokes=K.cat.arms.map(arm=>{
        arm.stroke.visible=false;const without=smallCard();arm.stroke.visible=true;
        let pixels=0;
        for(let i=0;i<drawn.length;i+=4)if(Math.abs(drawn[i]-without[i])>20)pixels++;
        return pixels;
      });
      const before = K.cat.arms.map(a=>a.paw.position.clone());
      cat.key('KeyA',true); cat.step(.1);
      const key = K.keyboard.resolve('KeyA'), travel = Math.max(...K.cat.arms.map((a,i)=>a.paw.position.distanceTo(before[i])));
      const tail=K.cat.tailTip(K.V());
      cat.key('Space',true);cat.step(.24);
      return {normal,changedGlove,revertedGlove,opaque,keyboard,strokes,bib,whiteFeet,blueBack,customFeet,visiblePad,gloves,
        pawMeshes:paws.length,barePaws:paws.every(paw=>paw.children.length===0),
        keyActive:key.down,travel,tailTravel:tail.distanceTo(K.cat.tailTip(K.V()))};
    });
    assert.deepEqual(errors,[]);
    assert.deepEqual(result.keyboard,['f8f7ef','79b4fb','ffbe4f']);
    assert(result.changedGlove>30 && result.changedGlove<result.opaque*.06 && result.revertedGlove>=result.changedGlove*.98,JSON.stringify(result));
    assert.equal(result.pawMeshes,4);assert(result.barePaws);
    assert(result.bib.dark>150&&result.bib.white>1000&&result.whiteFeet.white>100,JSON.stringify(result));
    assert(result.blueBack.blue>100&&result.customFeet.purple>90&&result.visiblePad.green>10,JSON.stringify(result));
    assert(result.gloves.dark>100&&result.gloves.purple<15,JSON.stringify(result));
    assert(result.strokes.every(n=>n>=5),JSON.stringify(result));
    assert(result.keyActive&&result.travel>.025&&result.tailTravel>.1,JSON.stringify(result));
    console.log('PASS WebGL chest, saddle, four single-mesh paws, custom coat/gloves/pads, spaniel key reach and tail tap',JSON.stringify(result));
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
