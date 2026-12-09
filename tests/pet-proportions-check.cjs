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
    const names = await page.evaluate(() => Object.keys(PET_ART));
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
        cat.options({ coat: id, wardrobe: 'none', festival: false, privacy: true, eye: 'auto', hair: 'auto', pattern: 'auto' });
        // The loader aligns the freshly mounted artwork in its neutral pose.
        // Advancing the live scene would swing the tail and change the measured outline.
        await K.cat.art.pending;
        const meta = PET_ART[id], mesh = K.cat.art.mesh;
        const original = new Image();
        original.src = 'data:image/png;base64,' + data; await original.decode();
        function imageBox(image, rightEdge = 1) {
          const c = document.createElement('canvas');
          c.width = image.width; c.height = image.height;
          const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(image, 0, 0);
          const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
          const bound=Math.floor(c.width*rightEdge);
          // Two original atlas cells include a nearby cell at their extreme right edge.
          // Exclude that fragment only if a continuous transparent column separates it from the cat.
          if(bound<c.width)for(let y=0;y<c.height;y++)if(pixels[4*(y*c.width+bound)+3]>=48)
            throw Error(id+' painted character crosses the source gutter');
          let left = c.width, right = -1, top = c.height, bottom = -1;
          for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] < 48) continue;
            const n = (i - 3) / 4, x = n % c.width, y = Math.floor(n / c.width);
            if(x>=bound)continue;
            left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
          }
          const w = right - left + 1, h = bottom - top + 1;
          return { x: left, y: top, w, h, ratio: w / h };
        }
        // The GLB's mesh groups have no drawing-grid UV landmarks. Compare
        // the same posed model against its projection in the native window.
        if(id==='inkpaw'){
          if(mesh?.name!=='InkPawFullFigure')throw Error('Missing live InkPaw GLB');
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
          const original=measure(reference);
          for(const node of hidden)node.visible=true;
          return {source:original.box,drawn:live.box,scale:live.box.ratio/original.box.ratio,
            landmark:live.face/original.face,top:live.box.y*innerHeight/K.renderer.domElement.height,png};
        }
        // Preserve the active camera and every world transform. Remove the desk and collar only so
        // their opaque pixels cannot move the measured border of the illustration.
        mesh.updateWorldMatrix(true, true);
        const isolated = new THREE.Scene(), copy = mesh.clone(true);
        copy.matrixAutoUpdate = false; copy.matrix.copy(mesh.matrixWorld); isolated.add(copy);
        K.renderer.render(isolated, K.camera);
        const drawn = imageBox(K.renderer.domElement), source = imageBox(original,meta.rightEdge);
        const png = capture ? K.renderer.domElement.toDataURL() : null;
        function project(u, v) {
          const pos = mesh.geometry.attributes.position, { widthSegments: nx, heightSegments: ny } = mesh.geometry.parameters;
          const x = Math.min(nx - 1, Math.floor(u * nx)), y = Math.min(ny - 1, Math.floor(v * ny));
          const dx = u * nx - x, dy = v * ny - y, k = y * (nx + 1) + x, p = K.V();
          for (const [at, w] of [[k,(1-dx)*(1-dy)],[k+1,dx*(1-dy)],[k+nx+1,(1-dx)*dy],[k+nx+2,dx*dy]]) {
            p.addScaledVector(K.V().fromBufferAttribute(pos, at), w);
          }
          p.applyMatrix4(mesh.matrixWorld).project(K.camera);
          return [(1 + p.x) * innerWidth / 2, (1 - p.y) * innerHeight / 2];
        }
        const [left, right] = meta.eyes.length > 1 ? meta.eyes : [meta.eyes[0], meta.mouth];
        const face = (a,b,chin) => Math.abs(a[0]-b[0]) / Math.abs(chin[1]-(a[1]+b[1])*.5);
        const eyeSrc = face(left,right,meta.chin)*original.width/original.height;
        const eyeDraw = face(project(...left),project(...right),project(...meta.chin));
        return { source, drawn, scale: drawn.ratio/source.ratio, landmark: eyeDraw/eyeSrc, eyeSrc, eyeDraw,
          top: drawn.y*innerHeight/K.renderer.domElement.height, png };
      }, { id, data: source.toString('base64'), capture: Boolean(output)&&neutral });
      if (value.png) writeFileSync(path.join(output, id + '.png'), Buffer.from(value.png.split(',')[1], 'base64'));
      delete value.png; if(neutral)report[id]=value;
      assert(Math.abs(value.scale-1) < .05 && Math.abs(value.landmark-1) < .025 && value.top > 5,
        id+' '+width+'×'+height+' '+JSON.stringify(value));
    }
    if (output) writeFileSync(path.join(output, 'metrics.json'), JSON.stringify(report, null, 2));
    for (const [id,v] of Object.entries(report)) console.log(id, v.scale.toFixed(3), v.landmark.toFixed(3), v.top.toFixed(1));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
