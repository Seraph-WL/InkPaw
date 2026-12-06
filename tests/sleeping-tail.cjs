// Exercise tail ownership and measure the rendered mesh with no input between sleep poses.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 328, height: 334 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve('companion/web/index.html')).href + '?dev&nopointer');
    await page.waitForFunction(() => window.cat?.step && K.cat.art.id === 'inkpaw');
    const keys = await page.evaluate(async () => {
      await K.cat.art.pending;
      cat.freeze();
      cat.reset();
      cat.options({ sleepAfter: 300, persist: false, tune: { nightOn: false } });
      const space = K.keyboard.resolve('Space');
      const forceTailNudge = () => {
        const rng = Math.random;
        try { Math.random = () => .15; cat.test('nudge'); cat.step(.46); }
        finally { Math.random = rng; }
      };
      forceTailNudge();
      const landed = space.down;
      cat.step(2);
      const released = !space.down && !cat.inspect().tailKey && cat.inspect().tailReach < .001;
      cat.key('Space', true);
      forceTailNudge();
      cat.step(1);
      const held = space.down;
      cat.key('Space', false);
      cat.step(1.3);
      const lifted = !space.down && !cat.inspect().tailKey && cat.inspect().tailReach < .001;
      forceTailNudge();
      cat.key('Space', true);
      cat.step(.85);
      const takeover = space.down;
      cat.key('Space', false);
      cat.step(1.5);
      return { landed, released, held, lifted, takeover, free: !space.down };
    });
    console.log('Space', keys);
    const ids = process.env.TAIL_COATS?.split(',') || await page.evaluate(() => Object.keys(CatProfiles.names).filter(id=>id==='inkpaw'||K.hasRestDrawing(id)));
    for (const id of ids) {
      const result = await page.evaluate(async id => {
        cat.reset();
        cat.options({ coat: id, sleepAfter: 10, persist: false, tune: { sprawlAfter: 1, nightOn: false } });
        await K.cat.art.pending;
        await K.cat.art.prepareRest();
        await K.cat.art.prepareSide();
        cat.step(14);
        const solid=id==='inkpaw', rig=K.cat.art.mesh;
        const mesh=rig.getObjectByName(solid?'Tail':'restingDrawing');
        const pose=!solid && rig.getObjectByName('settlingDrawing').material.uniforms.art.value.image.poseRegistration.pose;
        function projections(tip,root) {
          if(solid){
            const vertices=mesh.geometry.attributes.position;
            const closest=name=>{
              const at=rig.getObjectByName(name).getWorldPosition(K.V());
              let best=Infinity,index=0;
              for(let i=0;i<vertices.count;i++){
                const p=mesh.localToWorld(mesh.boneTransform(i,K.V()));
                if(p.distanceToSquared(at)<best){best=p.distanceToSquared(at);index=i;}
              }
              return ()=>mesh.localToWorld(mesh.boneTransform(index,K.V())).project(K.camera);
            };
            return [closest('TailContact'),closest('Tail.01')];
          }
          const g=mesh.geometry,{widthSegments:cols,heightSegments:rows}=g.parameters;
          return [tip,root].map(([x,y])=>{
            const i=Math.round(y/360*rows)*(cols+1)+Math.round(x/720*cols);
            return ()=>K.V().fromBufferAttribute(g.attributes.position,i).applyMatrix4(mesh.matrixWorld).project(K.camera);
          });
        }
        const measure = (tip, root) => {
          const [free,planted]=projections(tip,root);
          const series = [];
          let pressed = false;
          for (let i = 0; i < 32; i++) {
            cat.step(.25);
            pressed ||= K.keyboard.resolve('Space').down;
            const v = free().sub(planted());
            series.push([v.x * 164, v.y * 167]);
          }
          const span = j => Math.max(...series.map(p => p[j])) - Math.min(...series.map(p => p[j]));
          return { pixels: Math.hypot(span(0), span(1)), pressed };
        };
        if (!cat.state.asleep || !mesh.visible || cat.state.lieAt !== 'desk') throw Error(id + ' desk sleep unavailable');
        const chestDown = measure(pose.tip, pose.tail);
        cat.step(13);
        const side = !solid && mesh.material.uniforms.art.value.image.poseRegistration;
        if (K.cat.art.rolling < .99) throw Error(id + ' did not roll over');
        const sideNap = measure(side && side.tip.slice(2), side && side.tail.slice(2));
        cat.step(36);
        const board = cat.state.lieAt === 'board' && cat.state.asleep && mesh.visible;
        cat.step(23);
        const onKeys = measure(side && side.tip.slice(2), side && side.tail.slice(2));
        cat.mouseMove(42, 15);
        cat.step(3);
        return { chestDown, sideNap, board, onKeys, awake: !cat.state.asleep && (solid?K.cat.lying.amount<.05:!mesh.visible) && !K.keyboard.resolve('Space').down };
      }, id);
      console.log(id, JSON.stringify(result));
      for (const pose of [result.chestDown, result.sideNap, result.onKeys]) {
        assert(pose.pixels > 2 && !pose.pressed, id + ' sleeping tail excursion ' + pose.pixels);
      }
      assert(result.board && result.awake, id + ' relocation or mouse-only wake failed');
    }
    assert(Object.values(keys).every(Boolean), 'tail must release its own tap and respect a held physical Space');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
