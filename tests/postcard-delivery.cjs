// Exercise only local memory and the envelope bridge. The civil clock crosses
// both DST changes in New York. No hardware input or actual saves are needed.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const web = process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');
const source = ['key-counts','pet-rewards','editions','wear-slots','life']
  .map(id => fs.readFileSync(path.join(web,id+'.js'),'utf8')).join('\n');
process.env.TZ = 'America/New_York';
const clone = value => JSON.parse(JSON.stringify(value));
const sum = values => Object.values(values).reduce((a,b)=>a+b,0);
const hours = (h,n) => Array.from({length:24},(_,i)=>i===h?n:0);
const profile = (days={},meta={}) => ({v:1,days,...meta});
let device=0;
function boot(time,{preview=false,primary=true,id=(++device).toString(16).padStart(32,'0')}={}) {
  const mail=[], writes=[], updates=[], events={};
  let clock=+new Date(time);
  class LocalDate extends Date {
    constructor(...args) {super(...(args.length?args:[clock]));}
    static now() {return clock;}
  }
  const K={deskPreview:preview, shopItems:{envelope:show=>mail.push(show)}};
  const window={addEventListener:(key,fn)=>events[key]=fn,
    webkit:{messageHandlers:{cat:{postMessage:({memory})=>writes.push(clone(memory))}}}};
  const context={window,K,Date:LocalDate,localStorage:{getItem:()=>id},setTimeout:()=>1,clearTimeout(){}};
  const rewards=vm.runInNewContext(source+'\nPetRewards',context);
  const {life}=K;
  life.setPersist(primary);
  life.onShopChange=()=>updates.push(true);
  return {life,mail,writes,updates,rewards,id,move:value=>clock=+new Date(value),save:()=>clone(life.mem),
    restart(next=time){const copy=boot(next,{id});copy.life.load(clone(life.mem));return copy;},
    close:()=>events.pagehide?.()};
}
const friday = '2026-03-06T17:00:00';
for (const options of [{primary:false},{preview:true},{}]) {
  const {life,mail,writes}=boot(friday,options);
  if(Object.keys(options).length)life.load(profile());
  assert.equal(life.checkPostcard(),false);
  assert.equal(life.readWeekly(),false);
  assert.equal(life.firstGlyph(),false);
  assert.equal(life.setPetName('Momo'),false);
  assert.deepEqual([mail,writes],[[],[]]);
}
{
  const before=boot('2026-03-06T16:59:59');
  before.life.load(profile());
  assert(!before.life.checkPostcard());
  before.move(friday);
  assert(before.life.checkPostcard());
  const unread=before.save(), saved=before.writes.length;
  assert.equal(unread.postcard.pendingWeek,'2026-03-02');
  assert(before.life.checkPostcard());
  assert.deepEqual(before.mail,[true]);
  assert.equal(before.writes.length,saved);
  const again=before.restart(friday);
  assert(again.life.checkPostcard());
  assert.equal(again.writes.length,0,'reopening an unread card should not rewrite it');
  again.move('2026-03-08T23:50:00');
  assert(again.life.checkPostcard());
  assert(again.life.readWeekly());
  assert(!again.life.readWeekly());
  assert.deepEqual(again.mail,[true,false]);
  const opened=again.restart('2026-03-08T23:51:00');
  assert(!opened.life.checkPostcard());
  assert.equal(opened.writes.length,0);
  opened.life.merge(unread);
  assert(!opened.life.checkPostcard());
  assert.deepEqual(opened.mail,[]);
  before.life.merge(opened.save());
  assert(!before.life.checkPostcard());
  assert.deepEqual(before.mail,[true,false]);
  opened.move('2026-03-09T00:01:00');
  assert(!opened.life.checkPostcard());
  assert(opened.life.readWeekly(),'directly opening the tab also reads this week');
  opened.move('2026-03-13T17:00:00');
  assert(!opened.life.checkPostcard());
  opened.move('2026-03-21T08:00:00');
  assert(opened.life.checkPostcard(),'Saturday catch-up');
  opened.move('2026-03-23T00:01:00');
  assert(!opened.life.checkPostcard(),'expire unread mail at local Monday');
  assert.deepEqual(opened.mail,[true,false]);
  const weekend=boot('2026-11-01T23:50:00');
  weekend.life.load(profile());
  assert(weekend.life.checkPostcard(),'Sunday catch-up');
  weekend.life.setPersist(false);
  assert.deepEqual(weekend.mail,[true,false]);
}
{
  // Well over 100 elapsed days, but only dates with a live companion count.
  const start=new Date(2026,0,6,12); // Tuesday
  const pet=boot(start);
  pet.life.load(profile({},{firstMet:'2020-01-01'}));
  const delivered=[];
  for(let n=1;n<=105;n++){
    const date=new Date(2026,0,6+(n-1)*7,12);
    pet.move(date);
    pet.life.add('keys');
    if(pet.life.checkPostcard()){
      delivered.push(n);
      const copy=pet.restart(date);
      assert(copy.life.checkPostcard());
      assert(copy.life.readWeekly());
      pet.life.merge(copy.save());
      assert(!pet.life.checkPostcard());
    }
    assert.equal(pet.life.mem.postcard.days.length,Math.min(n,100));
  }
  assert.deepEqual(delivered,[7,30,100]);
  assert.equal(Object.keys(pet.life.mem.days).length,35);
  assert(JSON.stringify(pet.life.mem.postcard).length<850);
  const old=pet.restart('2028-03-21T12:00:00');
  assert(!old.life.checkPostcard());
  const archive=profile();
  for(let d=1;d<=36;d++)archive.days[pet.life.dayKey(new Date(2025,1,d))]={keys:3};
  const upgraded=boot(start);
  upgraded.life.load(archive);
  assert(!upgraded.life.checkPostcard(),'past milestones are not replayed on upgrade');
  assert.equal(upgraded.life.mem.postcard.days.length,37);
  upgraded.life.merge(archive);upgraded.life.merge(archive);
  assert.equal(upgraded.life.mem.postcard.days.length,37);
  const sixth=boot(start);
  const dates=Object.entries(archive.days).slice(0,6);
  sixth.life.load(profile(Object.fromEntries(dates)));
  assert(sixth.life.checkPostcard());
  sixth.move('2026-01-07T08:00:00');
  assert(sixth.life.checkPostcard(),'a milestone stays pending later in its week');
  assert(sixth.life.readWeekly());
  sixth.move('2026-01-09T17:01:00');
  assert(!sixth.life.checkPostcard(),'no duplicate on Friday after a milestone');
}
{
  const early = boot('2026-03-07T23:59:59');
  const privateKey=new Proxy({}, {get(){throw Error('read input content');}});
  early.life.add('keys',3,privateKey);
  early.life.add('focus');
  early.move('2026-03-08T01:59:59-05:00');
  early.life.add('keys',2,privateKey);
  early.move('2026-03-08T03:00:00-04:00');
  early.life.add('keys',4,privateKey);
  early.life.load(profile({'2026-03-07':{keys:297,hours:hours(10,297)}}));
  const days=early.save().days;
  assert.equal(days['2026-03-07'].hours[23],3);
  assert.equal(days['2026-03-07'].hours[10],297);
  assert.equal(sum(days['2026-03-07'].glyphCounts),3);
  assert.equal(days['2026-03-07'].keys,300);
  assert.deepEqual(days['2026-03-08'].hours.slice(1,4),[2,0,4]);
  assert.equal(early.life.mem.wardrobe.totalKeys,306);
  assert.equal(early.life.mem.postcard.days.length,2);
  early.move('2026-11-01T01:30:00-04:00');
  early.life.add('keys',3);
  early.move('2026-11-01T01:30:00-05:00');
  early.life.add('keys',7);
  for(const field of ['focus','pets','breaks','blinks','napSec'])early.life.add(field);
  assert.deepEqual(early.save().days['2026-11-01'].hours,hours(1,10));
  assert.equal(early.life.mem.postcard.days.length,3);
  assert.equal(early.life.today().hours.length,24);
}
{
  const pet=boot('2026-12-22T12:30:00'), {life}=pet;
  life.load(profile());
  assert(!('petName' in life.mem));
  assert(life.firstGlyph());
  const gift=pet.save(), day=life.dayKey();
  assert.deepEqual(pet.writes,[gift]);
  assert.equal(pet.updates.length,2);
  assert.deepEqual(gift.days[day].glyphs,[{ch:'初',rare:false,source:'first'}]);
  assert.deepEqual(gift.days[day].glyphCounts,{初:1});
  assert.deepEqual(gift.wardrobe.collectedGlyphs,['初']);
  assert.equal(life.shop().balance,0);
  assert.equal(life.shop().progress,0);
  assert(!life.firstGlyph());
  assert(!pet.restart().life.firstGlyph());
  assert.equal(pet.writes.length,1);
  assert(life.setPetName(' \n小\u0000墨\u2028🐾\u202e '));
  assert.equal(pet.writes.at(-1).petName,'小墨🐾');
  assert(!life.setPetName('\n\t'));
  assert(!life.setPetName({name:'secret'}));
  assert(life.setPetName('🐾'.repeat(24)));
  const named=pet.restart();
  assert.equal(named.life.mem.petName,'🐾'.repeat(16));
  const adopted=boot('2026-12-22T20:00:00');
  adopted.life.load(profile());
  adopted.life.merge(named.save());
  assert.equal(adopted.life.mem.petName,'🐾'.repeat(16));
  adopted.life.merge(profile({},{petName:'Other'}));
  assert.equal(adopted.life.mem.petName,'🐾'.repeat(16));
  assert(!adopted.life.firstGlyph());
  life.add('keys',300*28);
  life.add('focus');life.add('focus');life.add('breaks');life.add('blinks');
  assert.equal(life.today().glyphs.length,16);
  assert.equal(sum(life.today().glyphCounts),33);
  const all=pet.save();
  life.merge(all);life.merge(gift);life.merge(gift);
  assert.deepEqual(pet.save().days[day],all.days[day],'do not resurrect an old gift after the rolling list wraps');
  assert(!pet.restart().life.firstGlyph());
}
{
  const pet=boot('2026-12-22T15:00:00');
  const raw=profile({
    '2026-02-29':{keys:999}, '2025-13-18':{}, '2026-12-23':{keys:999}, 'not-a-date':{typed:'secret'},
    '2026-12-22':{keys:20,hours:[3,-2,'secret',42,1.2,7,...Array(30).fill(0),8],
      glyphs:[{ch:'锦',source:'first'},{ch:'茶',source:'keys',extra:'secret'}],
      glyphCounts:{secret:88,风:-5,云:1.1,墨:'secret',灯:3},typed:'secret'}
  },{petName:54,postcard:{days:[1,1,1.5,999999,'secret'],readWeek:'2026-12-22',firstGlyph:'true',pendingWeek:'secret'}});
  pet.life.load(raw);
  const saved=pet.save();
  assert.deepEqual(Object.keys(saved.days),['2026-12-22']);
  assert(!JSON.stringify(saved).includes('secret'));
  assert.deepEqual(saved.days['2026-12-22'].glyphCounts,{茶:1,灯:3});
  assert.equal(sum(pet.life.today().hours),10);
  assert.equal(saved.postcard.firstGlyph,false);
  assert.equal(saved.postcard.readWeek,'');
  assert.equal(saved.postcard.pendingWeek,'');
  assert.equal(saved.postcard.days.length,2);
  pet.life.merge(raw);pet.life.merge(raw);
  assert.deepEqual(pet.save().days,saved.days);
}
{
  const time='2026-12-22T15:00:00';
  const a=boot(time),b=boot(time);
  for(const pet of [a,b]){
    pet.life.load(profile());
    pet.rewards.draw=source=>({source,ch:'茶',rare:false});
    pet.life.add('keys',10*300);
  }
  a.life.add('breaks');b.life.add('focus');
  const backup=b.save();
  a.life.merge(backup);
  assert.equal(a.life.today().hours[15],6000);
  assert.equal(a.life.today().glyphCounts.茶,23);
  const joined=a.save();
  for(let i=0;i<3;i++)a.life.merge(backup);
  assert.deepEqual(a.save(),joined);
  assert.equal(a.rewards.weekly(joined,new Date(time)).peakHour,15);
}
{
  // After a shared snapshot, independent devices may work in the same hour.
  const time='2026-10-15T09:00:00';
  const first=boot(time), second=boot(time);
  for(const pet of [first,second])pet.rewards.draw=source=>({source,ch:'灯',rare:false});
  first.life.load(profile());
  first.life.add('keys',300);
  second.life.load(first.save());
  first.life.add('keys',300);
  second.life.add('keys',300);
  first.life.merge(second.save());
  second.life.merge(first.save());
  first.life.merge(second.save());
  for(const pet of [first,second]){
    assert.equal(pet.life.today().keys,900);
    assert.equal(pet.life.today().hours[9],900);
    assert.deepEqual(clone(pet.life.today().glyphCounts),{灯:3});
  }
}
for (const tz of ['UTC','Asia/Shanghai','Pacific/Kiritimati','America/Los_Angeles']){
  process.env.TZ=tz;
  const pet=boot('2026-12-25T16:59:59');
  pet.life.load(profile());
  assert(!pet.life.checkPostcard(),tz);
  pet.move('2026-12-25T17:00:00');
  assert(pet.life.checkPostcard(),tz);
  assert.equal(pet.life.mem.postcard.pendingWeek,'2026-12-21');
  pet.move('2026-12-27T23:59:59');
  assert(pet.life.checkPostcard(),tz);
  pet.move('2026-12-28T00:00:00');
  assert(!pet.life.checkPostcard(),tz);
}
console.log('Weekly delivery, milestone retention, local DST hours, names, first print and idempotent merges passed.');
