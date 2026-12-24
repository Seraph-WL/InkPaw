// Exercise the native scene's WebGL materials, custom coat palettes and key targets.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('./chromium-file-scene.cjs');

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
      cat.options({coat:'inkpaw',wardrobe:'none',festival:false});
      await K.cat.art.pending;
      cat.step(.2);
      const {renderer,scene,camera} = K;
      const model=K.cat.art.mesh;
      const paws=['Foreleg.L','Foreleg.R','HindPaw.L Mesh','HindPaw.R Mesh'].map(id=>model.getObjectByName(id));
      function swatches(part,under=false) {
        if(model!==K.cat.art.mesh)throw Error('An edit replaced the live Blender rig');
        const selected=part==='BODY' ? ['Torso','Haunch.R','Haunch.L'].map(id=>model.getObjectByName(id)) : paws;
        const view=camera.clone();
        if(under){
          // Look up at the real soles rather than rotating the foot away from its rig.
          const target=model.getObjectByName('ToeContact.L').getWorldPosition(K.V());
          view.clearViewOffset();view.fov=8;view.aspect=1;
          view.position.copy(target).add(K.V(0,-6,.12));
          view.lookAt(target);view.updateProjectionMatrix();view.updateMatrixWorld();
        }
        selected.forEach(node => node.layers.enable(6));
        view.layers.set(6);
        renderer.render(scene,view);
        const gl = renderer.getContext();
        const bytes = new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        selected.forEach(node => node.layers.disable(6));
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
      const keyboard = ['KeyA','ShiftRight','Enter'].map(code=>K.keyboard.resolve(code).base.getHexString());
      const definition = K.cat.currentDefinition('颜色测试');
      // The actual GLB must retain its shape, lamp and UVs through import and recolouring.
      definition.colors.light='#fff8ed';
      cat.options({coat:'custom',custom:{definition}});
      await K.cat.art.pending;cat.step(.1);
      const bib = swatches('BODY'), whiteFeet = swatches('PAW');
      Object.assign(definition.colors,{fur:'#405c94',light:'#f1c6aa',paw:'#b589dc',pad:'#62cf9a'});
      cat.options({coat:'custom',custom:{definition}});
      await K.cat.art.pending;
      cat.step(.1);
      const blueBack = swatches('BODY'), customFeet = swatches('PAW');
      const visiblePad = swatches('PAW',true);
      definition.colors.paw='#251725';
      cat.options({coat:'custom',custom:{definition}}); await K.cat.art.pending;
      const darkFeet=swatches('PAW');
      cat.options({coat:'spaniel'}); await K.cat.art.pending;
      cat.step(.1);
      function smallCard() {
        renderer.render(scene,camera);
        const card=document.createElement('canvas');card.width=240;card.height=204;
        const pen=card.getContext('2d');pen.drawImage(renderer.domElement,0,0,240,204);
        return pen.getImageData(0,0,240,204).data;
      }
      const drawn=smallCard();
      // Each front leg and its outline should contribute real pixels.
      const limb=side=>K.cat.art.mesh.getObjectByName('Foreleg.'+side);
      const toes=()=>['L','R'].map(s=>K.cat.art.mesh.getObjectByName('ToeContact.'+s).getWorldPosition(K.V()));
      const strokes=['L','R'].map(side=>{
        const arm=limb(side);
        arm.visible=false;const without=smallCard();arm.visible=true;
        let pixels=0;
        for(let i=0;i<drawn.length;i+=4)if(Math.abs(drawn[i]-without[i])>20)pixels++;
        return pixels;
      });
      const before=toes();
      cat.key('KeyA',true);cat.step(.1);
      const key=K.keyboard.resolve('KeyA'),travel=Math.max(...toes().map((v,i)=>v.distanceTo(before[i])));
      const tail=K.cat.tailTip(K.V());
      cat.key('Space',true);cat.step(.24);
      return {normal,keyboard,strokes,bib,whiteFeet,blueBack,customFeet,visiblePad,darkFeet,
        pawMeshes:paws.length,barePaws:paws.every(paw=>paw.isSkinnedMesh && !paw.children.some(o=>o.isMesh)),
        keyActive:key.down,travel,tailTravel:tail.distanceTo(K.cat.tailTip(K.V()))};
    });
    assert.deepEqual(errors,[]);
    console.log(result);
    assert.deepEqual(result.keyboard,['f8f7ef','79b4fb','ffbe4f']);
    assert.equal(result.pawMeshes,4);assert(result.barePaws);
    assert(result.bib.dark>150&&result.bib.white>1000&&result.whiteFeet.white>100,JSON.stringify(result));
    assert(result.blueBack.blue>100&&result.customFeet.purple>90&&result.visiblePad.green>10,JSON.stringify(result));
    assert(result.darkFeet.dark>100&&result.darkFeet.purple<15,JSON.stringify(result));
    assert(result.strokes.every(n=>n>=5),JSON.stringify(result));
    assert(result.keyActive&&result.travel>.025&&result.tailTravel>.1,JSON.stringify(result));
    console.log('PASS WebGL chest, saddle, four single-mesh paws, custom coat/paws/pads, spaniel key reach and tail tap',JSON.stringify(result));
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
