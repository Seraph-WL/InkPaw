// Rebuild the offline, frame-steppable films from the packaged WebGL scene.
// node tests/full-figure-review/album/watch.cjs --all --out build/cast-review --resume
// Add --ids inkpaw,ragdoll,maine for a subset or --featured for a short selection.
// Requires the scene tests' Playwright installation and ffmpeg + ffprobe on PATH.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {once}=require('node:events');
const {spawn,execFileSync}=require('node:child_process');
const {parseArgs}=require('node:util');
const release=require('./watch-release.cjs');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../../..');
const web=path.resolve(process.env.INKPAW_TEST_WEB||path.join(root,'companion/web'));
const profiles={draft:[512,20],standard:[704,17],fine:[896,16]};
const {values}=parseArgs({options:{
  out:{type:'string'},ids:{type:'string'},all:{type:'boolean'},featured:{type:'boolean'},
  quality:{type:'string',default:'standard'},resume:{type:'boolean'}
}});
assert(!(values.all&&values.featured),'Choose --all or --featured');
assert(Object.hasOwn(profiles,values.quality),'Choose --quality draft, standard or fine');
const [size,crf]=profiles[values.quality];
const out=path.resolve(values.out||path.join(root,'build/cast-review'));
const cacheFile=path.join(out,release.cache);

function digest(files){
  const hash=createHash('sha256');
  for(const file of files)hash.update(fs.readFileSync(file));
  return hash.digest('hex');
}
function chapters(pet,fps){
  return ';FFMETADATA1\n'+pet.shots.map(s=>
    '[CHAPTER]\nTIMEBASE=1/'+fps+'\nSTART='+s.start+'\nEND='+(s.start+s.count)+'\ntitle='+s.label+'\n').join('');
}
function verify(file,pet,fps){
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_chapters','-select_streams','v:0',
    '-show_entries','stream=nb_frames,codec_name,pix_fmt,width,height,avg_frame_rate:packet=pts_time,flags',
    '-of','json',file],{maxBuffer:4*1024*1024}));
  const track=info.streams[0];
  assert.equal(track.width,size*2);assert.equal(track.height,size*2);
  assert.equal(+track.nb_frames,pet.frames);assert.equal(track.avg_frame_rate,fps+'/1');
  assert.equal(track.codec_name,'h264');assert.equal(track.pix_fmt,'yuv420p');
  // A chapter label alone cannot establish that a single-frame seek
  // reaches the intended pose. Check the timestamps in presentation order.
  const packets=info.packets.sort((a,b)=>a.pts_time-b.pts_time);
  assert.equal(packets.length,pet.frames);
  for(const [i,p]of packets.entries())assert(Math.abs(+p.pts_time*fps-i)<.001,'Frame time '+i);
  assert.equal(info.chapters.length,pet.shots.length,'Chapter count');
  for(const [i,entry]of info.chapters.entries()){
    const shot=pet.shots[i];
    assert(Math.abs(+entry.start_time*fps-shot.start)<.03,'Chapter position');
    assert(Math.abs(+entry.end_time*fps-shot.start-shot.count)<.03,'Chapter end');
    assert.equal(entry.tags.title,shot.label);
    assert(packets[shot.start].flags.includes('K'),'Missing chapter keyframe for '+shot.action);
  }
}
async function record(studio,pet,temp,fps){
  const capture=await studio.load(pet.id);
  const output=path.join(temp,pet.movie),metadata=path.join(temp,'chapters.txt');
  fs.writeFileSync(metadata,chapters(pet,fps));
  // Lossless PNG input. Put an independently seekable frame at every
  // chapter start as well as at least once per second during playback.
  const ff=spawn('ffmpeg',['-v','error','-nostdin','-f','image2pipe','-framerate',String(fps),'-vcodec','png','-i','pipe:0',
    '-f','ffmetadata','-i',metadata,'-map','0:v:0','-map_chapters','1','-map_metadata','1',
    '-an','-c:v','libx264','-threads','4','-preset','faster','-crf',String(crf),'-g',String(fps),'-bf','2','-sc_threshold','0',
    '-force_key_frames',pet.shots.map(s=>s.start/fps).join(','),'-pix_fmt','yuv420p','-movflags','+faststart','-y',output],
    {stdio:['pipe','ignore','inherit']});
  let failure;
  ff.stdin.on('error',error=>{failure=error;});
  const done=once(ff,'close');
  let count=0;
  try{
    for(const shot of pet.shots){
      for(let from=0;from<shot.count;from+=5){
        const images=await capture(shot,from,Math.min(shot.count,from+5));
        for(const raw of images){
          if(failure)throw failure;
          if(ff.exitCode!==null)throw Error('ffmpeg exited '+ff.exitCode);
          if(!ff.stdin.write(Buffer.from(raw,'base64')))await once(ff.stdin,'drain');
          count++;
        }
      }
      console.log(pet.name,shot.label,count+'/'+pet.frames);
    }
    ff.stdin.end();
    const [code]=await done;
    assert.equal(code,0);assert.equal(count,pet.frames);
  }catch(error){
    ff.stdin.destroy();
    ff.kill();
    await done.catch(()=>{});
    throw error;
  }
  verify(output,pet,fps);
  fs.renameSync(output,path.join(out,pet.movie));
}
function publish(temp,manifest,cache){
  const html=release.template();
  const payload=JSON.stringify(manifest).replace(/</g,'\\u003c');
  const dest=path.join(out,'watch.html');
  // The old camera studies use other filenames. Preserve the old viewer
  // next to them when generating into an existing review directory.
  if(fs.existsSync(dest)&&!fs.readFileSync(dest,'utf8').includes(release.marker)){
    const old=path.join(out,'watch-previous-'+digest([dest]).slice(0,8)+'.html');
    if(!fs.existsSync(old))fs.copyFileSync(dest,old,fs.constants.COPYFILE_EXCL);
  }
  const tmpfile=path.join(temp,'watch.html'),tmpcache=path.join(temp,release.cache);
  fs.writeFileSync(tmpcache,JSON.stringify(cache,null,2)+'\n');
  fs.writeFileSync(tmpfile,html.replace('__REVIEW__',()=>payload));
  fs.renameSync(tmpcache,cacheFile);
  fs.renameSync(tmpfile,dest);
}

async function render({snapshot,temp,fixture}){
  // The file-scene adapter resolves its asset root on import.
  process.env.INKPAW_TEST_WEB=snapshot;
  const {open,plan,groups,order,fps}=require('./watch-studio.cjs');
  const studio=await open({fixture,web:snapshot,size});
  try{
    const ids=values.ids?.split(',').map(id=>id.trim())||order;
    assert(ids.every(id=>order.includes(id))&&new Set(ids).size===ids.length,'Check --ids');
    const common=digest([__filename,require.resolve('./watch-studio.cjs'),require.resolve('./observer.js'),require.resolve('../action-audit.cjs'),
      ...fs.readdirSync(snapshot,{recursive:true}).sort().filter(f=>/\.(js|html)$/.test(f)).map(f=>path.join(snapshot,f))]);
    const art=path.join(snapshot,'pet-art');
    const cache=fs.existsSync(cacheFile)?JSON.parse(fs.readFileSync(cacheFile,'utf8')):{};
    const stamps={},done=new Set();
    const all=order.map((id,i)=>{
      const number=String(i+1).padStart(2,'0'),name=studio.names[id];
      const labels=studio.labels[id]||studio.labels.inkpaw;
      const glb=path.join(art,id==='inkpaw'?'inkpaw-full.glb':'figures/'+id+'.glb');
      const texture=path.join(art,'figures',id+'.coat.png');
      const assets=digest(fs.existsSync(texture)?[glb,texture]:[glb]);
      const pet={id,name,number,movie:release.movie(number,id),...plan(id,labels,values.featured)};
      const stamp=stamps[id]=[common,values.quality,assets,pet.frames].join('-');
      const file=path.join(out,pet.movie);
      if((values.resume||!ids.includes(id))&&cache[id]?.stamp===stamp&&fs.existsSync(file)){
        try{
          assert.equal(digest([file]),cache[id].hash);
          verify(file,pet,fps);
          done.add(id);
        }catch{console.warn('Rebuilding invalid recording',pet.movie);}
      }
      return pet;
    });
    console.log(ids.length+' characters, '+all.filter(p=>ids.includes(p.id)&&!done.has(p.id))
      .reduce((n,p)=>n+p.frames,0)+' frames to render at '+fps+' fps ('+size+' px per camera)');
    const save=()=>publish(temp,{size,fps,groups,pets:all.filter(p=>done.has(p.id))},cache);
    for(const id of ids){
      const pet=all.find(p=>p.id===id);
      if(done.has(id)){console.log('Reusing',pet.movie);continue;}
      const start=Date.now();
      await record(studio,pet,temp,fps);
      const file=path.join(out,pet.movie);
      cache[id]={stamp:stamps[id],hash:digest([file])};
      done.add(id);
      save();
      console.log('Saved',pet.movie,(fs.statSync(file).size/1048576).toFixed(1)+' MiB',Math.round((Date.now()-start)/1000)+'s');
    }
    save();
    console.log(path.join(out,'watch.html'),done.size+' characters');
  }finally{await studio.browser.close();}
}
async function main(){
  for(const tool of ['ffmpeg','ffprobe'])execFileSync(tool,['-version'],{stdio:'ignore'});
  assert(!out.startsWith(web+path.sep)&&out!==web,'Keep review output outside companion/web');
  fs.mkdirSync(out,{recursive:true});
  const source=fs.mkdtempSync(path.join(os.tmpdir(),'inkpaw-watch-'));
  const temp=fs.mkdtempSync(path.join(out,'.watch-'));
  try{
    const snapshot=path.join(source,'web'),fixture=path.join(source,'fixture.html');
    fs.cpSync(web,snapshot,{recursive:true,mode:fs.constants.COPYFILE_FICLONE});
    fs.writeFileSync(fixture,'<!doctype html><meta charset="utf-8"><iframe src="web/index.html?desk-preview" width="384" height="384"></iframe>');
    await render({snapshot,fixture,temp});
  }finally{
    fs.rmSync(temp,{recursive:true,force:true});
    fs.rmSync(source,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
