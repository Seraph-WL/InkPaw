// Render the running scene and synthesize the six instruments with the browser's OfflineAudioContext.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function checkDesk(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto('file://' + path.resolve(__dirname, '../companion/web/index.html') + '?dev&nopointer');
  await page.evaluate(() => {
    cat.freeze();
    cat.options({wardrobe:'none',cup:true,festival:false});
    cat.step(.2);
  });

  const results = await page.evaluate(() => {
    const {keyboard, mouseProp, cup, renderer, scene, camera} = K;
    const canvas = document.createElement('canvas');
    canvas.width = renderer.domElement.width;
    canvas.height = renderer.domElement.height;
    const pixels = canvas.getContext('2d', {willReadFrequently:true});
    function frame() {
      renderer.render(scene,camera);
      pixels.clearRect(0,0,canvas.width,canvas.height);
      pixels.drawImage(renderer.domElement,0,0);
      return pixels.getImageData(0,0,canvas.width,canvas.height).data;
    }
    function pixelChange(a,b) {
      let count = 0;
      for (let i=0; i<a.length; i+=4)
        if (Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])+Math.abs(a[i+3]-b[i+3]) > 38) count++;
      return count;
    }
    const caps = keyboard.group.children.filter(child => child.geometry?.attributes.color);
    const left = keyboard.resolve('KeyA'), right = keyboard.resolve('KeyP');
    const props = [keyboard.group,mouseProp.group,cup.group];
    const suites = ['paw','strawberry','fish','matcha'];
    const motifs = [];
    for (const name of suites) {
      keyboard.setTheme(name);
      mouseProp.update(0,false);
      const badges = props.map(group => {
        let badge;
        group.traverse(child => { if (child.material?.map?.image?.width === 192) badge = child; });
        return badge;
      });
      const withBadges = frame();
      const changes = badges.map(badge => {
        if (!badge?.visible) return 0;
        badge.visible=false;
        const n=pixelChange(withBadges,frame());
        badge.visible=true;
        return n;
      });
      motifs.push({name, visiblePixels:changes, art:badges[0].material.map.image.toDataURL()});
    }
    const colors = {top:'#315387',modifier:'#fff195',accent:'#804a78',case:'#663a26',mouse:'#995722',cup:'#3a9954'};
    keyboard.setTheme('custom',colors);
    const capColors = ['KeyA','ShiftRight','Enter'].map(code => keyboard.resolve(code).base.getHexString());
    function colorOf(mesh) { return mesh.material.color.getHexString(); }
    const customMouse = [];
    for (const style of ['2d','3d']) {
      mouseProp.setStyle(style);
      mouseProp.update(.01,false);
      customMouse.push(colorOf(mouseProp.hitMeshes[0]));
    }
    keyboard.setTheme('cream');
    keyboard.setTheme('custom');
    const customCup = colorOf(cup.hitMeshes[0]), customCase = colorOf(keyboard.hitMeshes[0]);
    keyboard.setTheme('custom',{cup:'invalid'});
    const fallbackCup = colorOf(cup.hitMeshes[0]);
    const classics = [];
    for(const name of ['cream','dark','pink','mint']) {
      keyboard.setTheme(name);
      classics.push(keyboard.resolve('KeyA').base.getHexString());
    }
    return {motifs,capColors,customMouse,customCup,customCase,fallbackCup,classics,
      oneBatch:caps.length===1 && caps[0].geometry.attributes.position.count>=104*20,
      orientation:left.x>right.x && keyboard.resolve('Space').z<keyboard.resolve('F1').z};
  });
  assert(results.oneBatch && results.orientation);
  assert.equal(new Set(results.motifs.map(row=>row.art)).size,4);
  for (const row of results.motifs) {
    assert(row.visiblePixels.every(count => count >= 8), row.name+' decal visibility '+row.visiblePixels);
    console.log(row.name+' 场景中键盘、鼠标、杯子图案的有效像素 '+row.visiblePixels.join('/'));
  }
  assert.deepEqual(results.capColors,['315387','fff195','804a78']);
  assert.deepEqual(results.customMouse,['995722','995722']);
  assert.equal(results.customCup,'3a9954');
  assert.equal(results.customCase,'663a26');
  assert.equal(results.fallbackCup,'9fcdea');
  assert.deepEqual(results.classics,['f8f7ef','4a4a46','fdeef2','eef8f2']);
  const paletteChecks=await page.evaluate(()=>{
    const stamp=()=>[...['KeyA','ShiftRight','Enter'].map(code=>K.keyboard.resolve(code).base),
      ...K.keyboard.hitMeshes.map(mesh=>mesh.material.color)].map(c=>c.getHexString()).join('/');
    const checked=[];
    for(const [board,keyboard] of [['cream','classic'],['cream','wood'],['dark','metal'],['mint','classic'],
        ['soda','soda'],['custom','custom']]){
      cat.options({board,deskColors:{top:'#314856',modifier:'#abcc82',accent:'#cfb053',case:'#505733'},deskKit:{keyboard},style:'2d'});
      const flat=stamp();cat.options({style:'3d'});const soft=stamp();cat.options({style:'2d'});
      checked.push([board,keyboard,flat,soft,stamp()]);
    }
    return checked;
  });
  for(const [name,skin,flat,soft,back] of paletteChecks){
    assert.equal(soft,flat,name+' / '+skin+' changed palette in soft lighting');
    assert.equal(back,flat,name+' / '+skin+' failed to restore palette');
  }
  console.log('实景画风切换保留键帽、强调键、外壳和定位板的配色');
  assert.deepEqual(errors,[]);
  if (process.env.DESK_PREVIEW_DIR) {
    fs.mkdirSync(process.env.DESK_PREVIEW_DIR,{recursive:true});
    for (const row of results.motifs) {
      const data = await page.evaluate(name => {
        K.keyboard.setTheme(name); K.renderer.render(K.scene,K.camera);
        return K.renderer.domElement.toDataURL('image/png').split(',')[1];
      },row.name);
      fs.writeFileSync(path.join(process.env.DESK_PREVIEW_DIR,row.name+'.png'),Buffer.from(data,'base64'));
    }
  }
}

async function checkAudio(page) {
  const source=fs.readFileSync(path.resolve(__dirname,'../companion/web/sound.js'),'utf8');
  const sounds=await page.evaluate(async source => {
    async function render(id,volume) {
      const offline = new OfflineAudioContext(1,44100,44100);
      let contexts=0;
      const simulatedWindow = {AudioContext:function() {
        contexts++;
        return new Proxy(offline,{get(target,key) {
          if (key === 'state') return 'running';
          const value=target[key];
          return typeof value==='function'?value.bind(target):value;
        }});
      }};
      const sound = new Function('window','K',source+'\nreturn K.sound;')(simulatedWindow,{});
      sound.keystroke(id,volume);
      if (!contexts) return null;
      const rendered=await offline.startRendering(), samples=rendered.getChannelData(0);
      let energy=0, peak=0, last=0, crossings=0;
      for (let i=0; i<samples.length;i++) {
        energy+=samples[i]**2; peak=Math.max(peak,Math.abs(samples[i]));
        if(Math.abs(samples[i])>.002) last=i;
        if(i && samples[i]*samples[i-1]<0) crossings++;
      }
      return {energy,peak,last,crossings};
    }
    async function purrEnergy(volume,enabled){
      const audio=new OfflineAudioContext(1,22050,44100);
      const fake={AudioContext:function(){return new Proxy(audio,{get(t,k){
        if(k==='state')return 'running';const v=t[k];return typeof v==='function'?v.bind(t):v;
      }});}};
      const instrument=new Function('window','K',source+'\nreturn K.sound;')(fake,{});
      instrument.enabled=enabled;instrument.volume=volume;instrument.purr(1,.25);
      const data=(await audio.startRendering()).getChannelData(0);let energy=0;
      for(const v of data)energy+=v*v;
      return Math.sqrt(energy/data.length);
    }
    const silent = await Promise.all([render(undefined,undefined),render('off',1),render('blue',0),render('unknown',1)]);
    const ids=['blue','red','typewriter','pad','bubble','musicbox'];
    const normal = await Promise.all(ids.map(id=>render(id,.7)));
    return {silent,normal,quiet:await render('red',.1),purr:await purrEnergy(.65,true),softPurr:await purrEnergy(.1,true),noPurr:await purrEnergy(1,false)};
  },source);
  assert(sounds.silent.every(x=>x===null),'静音时应避免创建音频上下文');
  assert(sounds.normal.every(row=>row.energy>.001 && row.peak<1),'所有合成音色应可播放且避免削波');
  assert.equal(new Set(sounds.normal.map(row=>row.crossings)).size,6,'音色波形应不同');
  assert(sounds.quiet.energy<sounds.normal[1].energy*.08,'音量应作用于实际输出');
  assert(sounds.normal[5].last>sounds.normal[0].last*3,'音乐盒应有明显余音');
  assert(sounds.purr>.018 && sounds.softPurr<sounds.purr*.25 && sounds.noPurr===0,'呼噜需可听、可调并遵循静音');
  console.log('真实呼噜波形 RMS '+sounds.purr.toFixed(3)+'，静音为零');
  console.log('六种合成音色的离线波形、音量、静音均通过');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try {
    const scenePage=await browser.newPage({viewport:{width:432,height:442}});
    const audioPage=await browser.newPage();
    await Promise.all([checkDesk(scenePage),checkAudio(audioPage)]);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
