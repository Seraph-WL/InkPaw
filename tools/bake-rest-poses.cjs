// Keep the entire authored pose, its aspect ratio and its transparent registration space.
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page=await browser.newPage();
    const requested=process.argv.slice(2);
    const names=requested.length?requested:fs.readdirSync(path.join(root,'tools/rest-poses')).filter(f=>f.endsWith('.json')).map(f=>path.basename(f,'.json'));
    for(const id of names){
      const source=fs.readFileSync(path.join(root,'assets/pose-sources',id+'-rest.png'));
      const data=await page.evaluate(async url=>{
        const image=new Image();image.src=url;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=1024;
        canvas.height=Math.round(canvas.width*image.height/image.width);
        const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';
        ctx.drawImage(image,0,0,canvas.width,canvas.height);
        return canvas.toDataURL('image/webp',.97);
      },'data:image/png;base64,'+source.toString('base64'));
      fs.writeFileSync(path.join(root,'companion/web/pet-art','rest-'+id+'.texture.js'),'K.petArtPayload("rest-'+id+'","'+data+'");\n');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
