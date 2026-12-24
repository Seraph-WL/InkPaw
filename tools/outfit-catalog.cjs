// Lay out the shop's two full-body outfits at 460 x 340 on transparent
// paper. Knit and stamp are shared with both sets of skinned clothing.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('../tests/chromium-file-scene.cjs');
const web=path.resolve(__dirname,'../companion/web');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:460,height:340}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
    const pictures=await page.evaluate(()=>{
      // The product is laid flat here. The live sleeve would otherwise
      // curl around an invisible foreleg and obscure the little pocket.
      const width=460,height=340,art=document.createElement('canvas'),thumb=document.createElement('canvas');
      art.width=width*3;art.height=height*3;thumb.width=width;thumb.height=height;
      const c=art.getContext('2d'),t=thumb.getContext('2d');
      c.scale(3,3);c.translate(230,0);c.lineJoin=c.lineCap='round';t.imageSmoothingQuality='high';
      const ink='#2f2631',ochre='#915221',yellow='#f5c43d',ginger='#e3a248';
      function patch(d,color,line,size=3){
        const p=typeof d==='string'?new Path2D(d):d;
        if(color){c.fillStyle=color;c.fill(p);}
        if(line){c.strokeStyle=line;c.lineWidth=size;c.stroke(p);}
        return p;
      }
      function oval(x,y,rx,ry,color,line,size){
        const p=new Path2D();p.ellipse(x,y,rx,ry,0,0,Math.PI*2);
        return patch(p,color,line,size);
      }
      function knit(d,x,y,w,h,cols,rows) {
        c.save();c.clip(new Path2D(d));c.translate(x,y);
        K.paintCableKnit(c,w,h,cols,rows);c.restore();
        patch(d,null,'#a7754d',2.75);
      }
      function rib(d,x,x2,y,h,step=8) {
        const p=patch(d,ginger);
        c.save();c.clip(p);
        for(let i=x;i<x2;i+=step){
          patch('M'+i+' '+y+'v'+h,null,'#c58038',2.2);
          patch('M'+(i+2.6)+' '+y+'v'+h,null,'#ffc66a',2.6);
        }
        c.restore();patch(p,null,ochre,2.6);
      }
      function both(draw){for(const side of [-1,1]){c.save();c.scale(side,1);draw();c.restore();}}
      function sweater(){
        both(()=>{
          knit('M72 55Q124 61 144 86L186 150Q190 157 182 163L123 197L90 165Z',66,43,131,170,3,2);
          c.save();c.translate(184,150);c.rotate(-.54);
          rib('M-81 -2H1Q6 -2 6 3V21Q6 26 1 26H-81Z',-82,6,-5,34,7);
          c.restore();
        });
        knit('M-61 50Q-109 56 -131 78C-97 133 -112 207 -112 254Q-112 269 -102 278Q0 301 102 278Q112 269 112 254C112 207 97 133 131 78Q109 56 61 50Z',-136,43,272,244,6,3);
        both(()=>{
          patch('M58 56Q89 129 110 136',null,'#bc8e62',4);
          patch('M55 62Q82 126 106 141',null,'#fff8e1',3);
          patch('M112 136L127 160Q120 161 112 173Z','#81543742');
        });
        rib('M-110 265Q0 287 110 265L109 293Q108 299 100 301Q0 321 -100 301Q-108 299 -109 293Z',-111,111,260,55);
        patch('M-108 270Q0 292 108 270',null,'#ffd786',3);
        oval(0,51,69,22,'#97512c',ochre);
        oval(0,51,55,13,'#c18142');
        rib('M-68 44Q-4 69 68 44L68 69Q56 95 0 96Q-56 95 -68 69Z',-71,71,32,68,7);
        patch('M-62 47Q0 69 62 47',null,'#ffda8e',4);
        K.paintKnitStamp(c,0,165,58);
      }
      function raincoat(){
        // Folded hood, outward-turned sleeves, a double-stitched placket.
        patch('M-100 90C-121 32 -64 28 0 28S121 32 100 90L64 123H-64Z',yellow,ink,4);
        patch('M-83 79Q-64 46 0 49T83 79L0 105Z','#d88b22',ink,3.6);
        patch('M-59 38Q1 29 55 38',null,'#ffe282',5);
        both(()=>{
          patch('M53 69Q116 64 151 117L193 180Q196 188 187 193L124 219L87 196Z',yellow,ink,4);
          patch('M130 181L187 175L194 186L133 214Z','#dea12b');
          patch('M129 206L191 179',null,ink,3.5);
          patch('M121 98Q141 114 153 139',null,'#ffe481',6);
        });
        patch('M-61 67Q-88 66 -108 88Q-113 172 -149 267Q-150 275 -141 279Q-91 303 -14 305L0 297L13 305Q91 303 141 279Q150 275 149 267Q113 172 108 88Q88 66 61 67Z',yellow,ink,4.4);
        both(()=>{
          patch('M69 294Q94 264 93 221Q102 263 115 286Z','#da9429');
          patch('M146 264Q101 287 9 290',null,ink,2.8);
          patch('M97 115Q95 150 111 187',null,'#ffe88b',5);
        });
        patch('M-14 92V303M11 92V294',null,'#b97e26',3);
        patch('M-14 92V303',null,ink,3.2);
        patch('M-91 70Q-76 64 -58 65Q0 91 58 65Q76 64 91 70L84 103Q5 134 -84 103Z','#f8cc4e',ink,3.7);
        patch('M-73 75Q0 104 73 75',null,'#fff3ac',4);
        patch('M44 201L104 190L108 226Q93 250 53 246Z','#ecaa2c',ink,3.5);
        patch('M44 201L104 190L106 203L47 214Z','#ffdf66',ink,3.1);
        for(const y of [157,228]){
          oval(2,y+4,18,17,'#c38329');oval(0,y,18,18,ink);
          oval(0,y,13.2,13.2,'#393444','#695547',2.5);
          patch('M-5 '+(y-5)+'l10 10m-10 0 10-10',null,'#f4bc47',3.5);
        }
      }
      function portrait(draw){
        c.clearRect(-230,0,width,height);draw();
        t.clearRect(0,0,width,height);t.drawImage(art,0,0,width,height);
        return thumb.toDataURL().split(',')[1];
      }
      return {sweater:portrait(sweater),raincoat:portrait(raincoat)};
    });
    if(errors.length)throw Error(errors.join('\n'));
    for(const [id,bytes] of Object.entries(pictures)){
      fs.writeFileSync(path.join(web,'shop-art',id+'.png'),Buffer.from(bytes,'base64'));
      console.log(id,Math.round(bytes.length*.75),'bytes');
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
