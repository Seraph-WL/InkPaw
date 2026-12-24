// Compare the source PNG with the actual neutral artwork through the desktop scene's complete transform.
const { chromium } = require('./chromium-file-scene.cjs');
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const web = path.resolve(__dirname, '../companion/web');
  const output = process.env.PET_RATIO_EVIDENCE;
  if (output) mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 432, height: 442 }, deviceScaleFactor: 2 });
    await page.goto('file://' + path.join(web, 'index.html') + '?dev&nopointer');
    const names = await page.evaluate(() => Object.keys(CatProfiles.names));
    const report = {};
    const samples=names.map(id=>({id,width:432,height:442}));
    for(const [width,height] of [[600,330],[288,440]]){
      for(const id of ['grey','inkpaw','deepseekChan'])samples.push({id,width,height});
    }
    for (const {id,width,height} of samples) {
      const neutral=width===432;
      await page.setViewportSize({width,height});
      const source = readFileSync(path.join(web, 'pet-art', id + '.png'));
      const value = await page.evaluate(async ({ id, data, capture }) => {
        K.resize(); cat.freeze(); cat.reset();
        await K.cat.art.pending;
        if (K.cat.art.id === id) {
          cat.options({ coat: id === 'inkpaw' ? 'ragdoll' : 'inkpaw' });
          await K.cat.art.pending;
        }
        cat.options({ coat: id, wardrobe: 'none', festival: false, privacy: true, eye: 'auto' });
        await K.cat.art.pending;
        const mesh=K.cat.art.mesh;
        const original = new Image();
        original.src = 'data:image/png;base64,' + data; await original.decode();
        function imageBox(image) {
          const c = document.createElement('canvas');
          c.width = image.width; c.height = image.height;
          const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(image, 0, 0);
          const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
          let left = c.width, right = -1, top = c.height, bottom = -1;
          for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] < 48) continue;
            const n = (i - 3) / 4, x = n % c.width, y = Math.floor(n / c.width);
            left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
          }
          const w = right - left + 1, h = bottom - top + 1;
          return { x: left, y: top, w, h, ratio: w / h };
        }
        // A consistent reference view distinguishes a squashed camera from
        // differences between a drawn character and its three-dimensional pose.
        {
          if(mesh?.name!=='InkPawFullFigure'||K.cat.art.id!==id)throw Error('Missing live GLB '+id);
          cat.step(.3);
          const hidden=[];
          for(let node=mesh;node.parent;node=node.parent){
            for(const other of node.parent.children)if(other!==node && other.visible){hidden.push(other);other.visible=false;}
          }
          function measure(camera){
            K.renderer.render(K.scene,camera);
            const box=imageBox(K.renderer.domElement);
            const landmark=name=>{
              const node=mesh.getObjectByName(name),v=K.V();
              if(node.isSkinnedMesh){
                const p=K.V(),pos=node.geometry.attributes.position;
                for(let i=0;i<pos.count;i++)v.add(node.boneTransform(i,p));
                node.localToWorld(v.divideScalar(pos.count));
              }else node.getWorldPosition(v);
              v.project(camera);
              return new THREE.Vector2(v.x*innerWidth,v.y*innerHeight);
            };
            const a=landmark('Iris.L'),b=landmark('Iris.R'),mouth=landmark('Mark.Mouth');
            return {box,face:Math.abs(a.x-b.x)/Math.abs((a.y+b.y)/2-mouth.y)};
          }
          const live=measure(K.camera),png=capture?K.renderer.domElement.toDataURL():null;
          // Project a second view with square pixels, the same lens and camera
          // transform. The crop may translate and uniformly scale the result.
          const reference=K.camera.clone();
          reference.clearViewOffset();reference.aspect=innerWidth/innerHeight;
          reference.updateProjectionMatrix();
          // Recenter the reference so a wide or narrow view cannot cut off the ears.
          const center=mesh.getObjectByName('Chest').getWorldPosition(K.V()).project(reference);
          reference.projectionMatrix.elements[8]+=center.x;
          reference.projectionMatrix.elements[9]+=center.y;
          const expected=measure(reference);
          // Compare the unforeshortened silhouette to this character's source.
          const ratio=innerWidth/innerHeight;
          const front=new THREE.OrthographicCamera(-1.9*ratio,1.9*ratio,1.9,-1.9,.01,20);
          front.position.set(.27,1.31,6);
          front.lookAt(.27,1.31,0);
          const source=imageBox(original);
          const portrait=measure(front).box;
          for(const node of hidden)node.visible=true;
          return {source,portrait,drawn:live.box,scale:live.box.ratio/expected.box.ratio,
            silhouette:portrait.ratio/source.ratio,landmark:live.face/expected.face,
            top:live.box.y*innerHeight/K.renderer.domElement.height,png};
        }
      }, { id, data: source.toString('base64'), capture: Boolean(output)&&neutral });
      if (value.png) writeFileSync(path.join(output, id + '.png'), Buffer.from(value.png.split(',')[1], 'base64'));
      delete value.png; if(neutral)report[id]=value;
      assert(Math.abs(value.scale-1) < .05 && Math.abs(value.landmark-1) < .025 && value.top > 5,
        id+' '+width+'×'+height+' '+JSON.stringify(value));
    }
    if (output) writeFileSync(path.join(output, 'metrics.json'), JSON.stringify(report, null, 2));
    for (const [id,v] of Object.entries(report)) console.log(id, v.scale.toFixed(3), v.landmark.toFixed(3), v.top.toFixed(1),v.silhouette.toFixed(3));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
