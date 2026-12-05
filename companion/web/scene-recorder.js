// Capture only the local pet canvas. Hidden key labels stay out of exported media.
'use strict';
K.createSceneRecorder = function ({state,clock,name,hideHints,notify,saved}) {
  const fps=15, paint=K.renderer.domElement;
  const twoDigits = n => String(n).padStart(2,'0');
  function stamp() {
    const date = new Date();
    const day = [date.getFullYear(),date.getMonth()+1,date.getDate()].map(twoDigits).join('');
    const time = [date.getHours(),date.getMinutes(),date.getSeconds()].map(twoDigits).join('');
    return day+'-'+time;
  }
  function start(duration=3) {
    if (state.rec || !Number.isFinite(duration) || duration <= 0) return;
    const canvas = document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(innerWidth));
    canvas.height=Math.max(1,Math.round(innerHeight));
    const brush=canvas.getContext('2d',{willReadFrequently:true});
    if (!brush) return;
    const t=clock();
    state.rec = {brush,frames:[],end:t+duration,next:t,name:name()};
    state.busyUntil = Math.max(state.busyUntil,t+duration+1);
  }
  function deliver(blob,filename) {
    if (window.webkit?.messageHandlers?.cat) {
      const reader=new FileReader();
      reader.onload=()=>notify({saveFile:{name:filename,base64:reader.result.split(',')[1]}});
      reader.readAsDataURL(blob);
    } else {
      const anchor=Object.assign(document.createElement('a'),{href:URL.createObjectURL(blob),download:filename});
      anchor.click();
      setTimeout(()=>URL.revokeObjectURL(anchor.href),1000);
    }
    saved();
  }
  function frame(t) {
    const session=state.rec;
    if (!session || t+.004 < session.next) return;
    const {brush,frames}=session, {width,height}=brush.canvas;
    session.next=t+1/fps;
    hideHints(()=>{
      K.renderer.render(K.scene,K.camera);
      brush.fillStyle='#f6efe0';
      brush.fillRect(0,0,width,height);
      brush.drawImage(paint,0,0,width,height);
    });
    frames.push(brush.getImageData(0,0,width,height).data);
    if (t < session.end) return;
    state.rec=null;
    setTimeout(()=>{
      const bytes=K.gif.encode(frames,width,height,Math.round(100/fps));
      frames.length=0;
      deliver(new Blob([bytes],{type:'image/gif'}),session.name+'-'+stamp()+'.gif');
    },0);
  }
  return {start,frame,stamp};
};
