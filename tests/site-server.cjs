'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../build/site');
const types = {'.webp':'image/webp','.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json',
  '.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary'};
const server = http.createServer((req,res)=>{
  const name = req.url.split('?')[0].replace(/^\/InkPaw\//,'');
  const file = path.resolve(root,name || 'index.html');
  if (!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end(); return;
  }
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

module.exports=server;
