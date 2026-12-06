// Follow the skinned GLB pads, live keycap geometry and visible hint on the same frame.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:328,height:334}});
    const html = path.join(process.env.PET_WEB || path.join(__dirname,'../companion/web'),'index.html');
    await page.goto(pathToFileURL(html).href+'?dev&nopointer');
    await page.waitForFunction(() => window.cat?.step && K.cat.art.id === 'inkpaw');
    const metrics = await page.evaluate(async () => {
      cat.freeze();
      cat.options({coat:'inkpaw',role:'both',privacy:false,persist:false,festival:false,wardrobe:'none',
        tune:{nightOn:false}});
      await K.cat.art.pending;
      const art = K.cat.art.mesh;
      const limbs = ['ToeContact.R','ToeContact.L'].map(n => art.getObjectByName(n));
      const pixel = v => {
        v.project(K.camera);
        return new THREE.Vector2((1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2);
      };
      const pads = () => limbs.map(arm => pixel(arm.getWorldPosition(K.V())));
      const cap = code => pixel(K.keyboard.keyTop(K.keyboard.resolve(code),K.V()));
      const target = new THREE.WebGLRenderTarget(innerWidth,innerHeight);
      const solid = new Uint8Array(5*5*4);
      // Render only the full character with the actual skinning, alpha and camera.
      function inkAt(point) {
        const hidden=[];
        for(let node=art;node.parent;node=node.parent){
          for(const sibling of node.parent.children){
            if(sibling!==node && sibling.visible){sibling.visible=false;hidden.push(sibling);}
          }
        }
        K.renderer.setRenderTarget(target);
        K.renderer.render(K.scene,K.camera);
        for(const node of hidden)node.visible=true;
        const x = Math.round(point.x)-2, y = innerHeight-Math.round(point.y)-2;
        K.renderer.readRenderTargetPixels(target,x,y,5,5,solid);K.renderer.setRenderTarget(null);
        let count = 0;
        for(let i=3;i<solid.length;i+=4) if(solid[i]>144) count++;
        return count;
      }
      function reset() {
        cat.reset();cat.state.nextAct = cat.state.nextBlink = cat.state.nextTwitch = 1e6;cat.step(.65);
      }
      // Count hints as they enter the actual scene. A tap may already be up by this point.
      function observe(codes,last,frame) {
        const visible = cat.inspect().hints.map(h => h.key);
        const landing = [];
        for (const code of new Set(codes)) {
          const before = last[code] || 0;
          const count = visible.filter(c => c === code).length;
          last[code] = count;
          if (count <= before) continue;
          const target = cap(code), distances = pads().map(pos => pos.distanceTo(target));
          const side = distances[0] < distances[1] ? 0 : 1;
          const k = K.keyboard.resolve(code);
          landing.push({frame,code,side,gap:+distances[side].toFixed(2),ink:inkAt(target),down:k.down,depth:k.depth});
        }
        return landing;
      }
      reset();
      const rest = pads();
      const gs = [], gHints = {}, path = [];
      cat.key('KeyG',true);cat.key('KeyG',false);
      const early = cat.inspect().hints.length || K.keyboard.resolve('KeyG').glow;
      for(let frame=1;frame<=48;frame++) {
        cat.step(1/60);path.push(pads());gs.push(...observe(['KeyG'],gHints,frame));
      }
      const g = gs[0], side = g?.side ?? 1;
      const distance = rest[side].distanceTo(cap('KeyG'));
      const withdrawing = path.slice((g?.frame ?? 0)+2);
      const largestReturn = Math.max(...withdrawing.slice(1).map((p,i) =>
        p[side].distanceTo(withdrawing[i][side]))) / distance;
      reset();
      const sequence = ['KeyA','KeyQ','KeyL','KeyP'];
      const seen = {}, burst = [];
      for(let frame=0;frame<45;frame++) {
        if (frame%3===0 && frame<12) {
          const code = sequence[frame/3];cat.key(code,true);cat.key(code,false);
        }
        cat.step(1/60);burst.push(...observe(sequence,seen,frame));
      }
      reset();
      cat.key('KeyK',true);cat.step(.20);cat.key('KeyK',false);
      cat.mouseMove(-110,30);cat.step(.10);
      const jHints = {}, handoff = [];
      cat.key('KeyJ',true);cat.key('KeyJ',false);
      let clearance = Infinity;
      for(let frame=0;frame<35;frame++) {
        cat.step(1/60);
        const [left,right] = pads();clearance = Math.min(clearance,right.x-left.x);
        handoff.push(...observe(['KeyJ'],jHints,frame));
      }
      reset();
      cat.test('board');await K.cat.art.prepareRest();cat.step(2.7);
      const lying = !!cat.state.lying;
      cat.key('KeyF',true);cat.key('KeyF',false);
      let restingFeedback = false;
      const wake = [], fHints = {};
      for(let frame=0;frame<190;frame++) {
        cat.step(1/60);
        const landed = observe(['KeyF'],fHints,frame);
        if (cat.state.lying && !cat.state.nag && (landed.length || K.keyboard.resolve('KeyF').glow>.01)) {
          restingFeedback = true;
        }
        wake.push(...landed);
        if (wake.length) break;
      }
      reset();
      function chord(code) {
        cat.key('ControlLeft',true);cat.key(code,true);
        cat.key(code,false);cat.key('ControlLeft',false);cat.step(.45);
      }
      chord('KeyS');
      const saved = cat.inspect().pose==='nod';
      chord('KeyC');
      const copied = cat.inspect().copy;
      const spaces = [], tail = art.getObjectByName('TailContact');
      let before = false;
      for (let frame=0;frame<90;frame++) {
        if (frame<24 && frame%6===0) {cat.key('Space',true);cat.key('Space',false);}
        cat.step(1/60);
        const pressed = K.keyboard.resolve('Space').down;
        if (pressed && !before) {
          spaces.push(pixel(tail.getWorldPosition(K.V())).distanceTo(cap('Space')));
        }
        before = pressed;
      }
      chord('KeyV');cat.step(1.5);
      const pasted = !cat.inspect().copy;
      reset();
      cat.mouseButton(true,0);
      for (let i=0;i<80;i++) {
        const code = i%2 ? 'NumpadEnter' : 'KeyA';
        cat.key(code,true);cat.key(code,false);
      }
      cat.step(.15);cat.releaseInputs();cat.mouseButton(false,0);cat.step(2);
      const drained = !cat.inspect().hints.length && !K.keyboard.resolve('KeyA').down &&
        !K.keyboard.resolve('NumpadEnter').down && Object.values(cat.inspect().paws).every(p=>!p.key);
      reset();cat.test('board');cat.step(2.7);
      for(let i=0;i<80;i++) {
        const code = ['KeyP','KeyQ','Space'][i%3];cat.key(code,true);cat.key(code,false);
      }
      cat.step(.25);
      const quietWhileRising = !cat.inspect().hints.length;
      cat.step(5);
      const drainedAfterWake = !cat.inspect().tailKey && !cat.inspect().hints.length &&
        Object.values(cat.inspect().paws).every(p=>!p.key) &&
        ['KeyP','KeyQ','Space'].every(code=>!K.keyboard.resolve(code).down);
      cat.options({privacy:true});cat.key('KeyG',true);cat.key('KeyG',false);
      cat.options({privacy:false});cat.step(.5);
      const privateAtInput = !cat.inspect().hints.length;
      cat.key('KeyP',true);cat.key('KeyP',false);cat.options({privacy:true});cat.options({privacy:false});cat.step(.5);
      const privateInFlight = !cat.inspect().hints.length;
      target.dispose();
      return {saved,copied,pasted,spaces,drained,drainedAfterWake,quietWhileRising,privateAtInput,privateInFlight,early,g,largestReturn,settled:path.at(-1)[side].distanceTo(rest[side]),
        burst,handoff,clearance,lying,restingFeedback,wake};
    });
    console.log(JSON.stringify(metrics));
    const landed = e => e && e.down && e.depth>0 && e.gap<3.5 && e.ink>=5;
    assert(metrics.saved && metrics.copied && metrics.pasted,'modifiers released in flight must still produce the shortcut');
    assert(metrics.spaces.length===4 && metrics.spaces.every(gap=>gap<3.5),'repeated Space taps must reach and release the cap');
    assert(metrics.drained && metrics.drainedAfterWake && metrics.quietWhileRising,'buffered inputs leaked across mouse release or waking');
    assert(metrics.privateAtInput && metrics.privateInFlight,'a pending hint revealed a private input');
    assert.equal(metrics.early,0);
    assert(landed(metrics.g) && metrics.g.frame>=1 && metrics.g.frame<=3,'G must land before its hint');
    assert(metrics.largestReturn<.30 && metrics.settled<3,'pad must return through intermediate positions');
    assert.deepEqual(metrics.burst.map(e=>e.code),['KeyA','KeyQ','KeyL','KeyP']);
    assert(metrics.burst.every(landed) && new Set(metrics.burst.map(e=>e.side)).size===2,'fast sequence missed its cap or left a paw idle');
    assert(metrics.handoff.length===1 && landed(metrics.handoff[0]) && metrics.clearance>0,'mouse handoff crossed or missed J');
    assert.equal(metrics.lying,true);
    assert(!metrics.restingFeedback && metrics.wake.length===1 && landed(metrics.wake[0]),'sleeping paw produced an early or missing key');
  } finally { await browser.close(); }
})().catch(err => {console.error(err);process.exitCode=1;});
