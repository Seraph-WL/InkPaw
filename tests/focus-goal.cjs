// Real desktop scene, wall-clock transitions and the native memory bridge.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');
const url = name => pathToFileURL(path.resolve(__dirname, '../companion/web', name)).href;

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const context = await browser.newContext({viewport:{width:260,height:276},timezoneId:'UTC'});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      window.webkit = {messageHandlers:{cat:{postMessage(m) {
        if (m.memory) window.saved = structuredClone(m.memory);
        if (m.profileMemory) window.backup = structuredClone(m.profileMemory);
      }}}};
    });
    await page.clock.setFixedTime(new Date('2026-12-15T23:58:00Z'));
    await page.goto(url('index.html')+'?dev&nopointer');
    await page.waitForFunction(() => window.cat?.freeze && !K.cat.art?.pending);
    await page.evaluate(() => {
      cat.freeze();
      cat.memory({v:1,days:{},wardrobe:{}});
      cat.options({language:'en',persist:true,pomodoro:true,focusGoal:'  修完登录页样式  ',
        tune:{nightOn:false,pomoFocus:5,pomoBreak:1}});
      cat.step(.05);
    });
    const goal = page.locator('#focus-goal');
    assert(await goal.isVisible());
    assert.equal(await goal.textContent(),'修完登录页样式');
    assert(await page.evaluate(() => {
      const badge = K.scene.children.find(o => o.isSprite && o.visible && o.renderOrder === 46);
      const position = badge.position.clone().project(K.camera);
      return position.x > -1 && position.x < 0 && position.y > 0 && position.y < 1;
    }));
    await page.evaluate(() => { cat.setSecureInput(true); cat.step(.05); });
    assert(await goal.isHidden());
    assert.equal(await goal.textContent(),'');
    const next = '<b>literal</b>🐾'.repeat(6);
    await page.evaluate(next => {
      cat.setSecureInput(false);
      cat.options({focusGoal:next});
      cat.step(.05);
    },next);
    assert.equal(await goal.textContent(),'修完登录页样式');
    async function at(time) {
      await page.clock.setFixedTime(new Date('2026-12-16T00:'+time+':00Z'));
      await page.evaluate(() => cat.step(.05));
    }
    await at('03');
    assert(await goal.isHidden());
    assert.match(await page.evaluate(() => cat.inspect().speech),/1-minute break/);
    const day = '2026-12-16', first = await page.evaluate(() => saved);
    assert.deepEqual(first.days[day].goals,['修完登录页样式']);
    assert.equal(first.days[day].focus,1);
    assert.equal(first.wardrobe.activityTiles,2);
    await at('04');
    assert.equal(await goal.textContent(),next);
    assert.equal(await goal.locator('b').count(),0);
    assert(await goal.evaluate(el => el.getBoundingClientRect().right <= innerWidth && el.scrollWidth > el.clientWidth));
    await at('09');
    assert.deepEqual(await page.evaluate(day => saved.days[day].goals,day),['修完登录页样式',next]);
    await at('10');
    await at('15');
    const memory = await page.evaluate(() => {
      cat.exportMemory();
      cat.memory(backup);
      cat.mergeMemory(backup);
      cat.mergeMemory(backup);
      cat.options({persist:false});
      K.life.add('focus', 1, 'secondary');
      cat.exportMemory();
      return backup;
    });
    assert.deepEqual(memory.days[day].goals,['修完登录页样式',next]);
    assert.equal(memory.days[day].focus,3);
    assert.equal(memory.wardrobe.activityTiles,2);
    const sanitized = await page.evaluate(day => {
      cat.options({persist:true,pomodoro:false});
      cat.step(.05);
      cat.memory({v:1,days:{[day]:{goals:[null,42,{},'   ','a\nb','a','🐾'.repeat(180)]}}});
      return K.life.today().goals;
    },day);
    assert.deepEqual(sanitized,['a','🐾'.repeat(120)]);
    await page.goto(url('stats.html'));
    await page.evaluate(memory => initStats(memory,'ja','ja'),memory);
    assert.deepEqual(await page.locator('#goals span').allTextContents(),['修完登录页样式',next]);
    assert.equal(await page.locator('#sessions').textContent(),'3');
    assert.equal(await page.locator('#reward-count').textContent(),'2');
    assert.deepEqual(errors,[]);
    console.log('Focus badge, secure input, goal snapshots, midnight, rewards, backup and journal verified.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
