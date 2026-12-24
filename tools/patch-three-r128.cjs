// InkPaw carries the MIT-licensed Three.js r128 build. Reproduce our two
// renderer fixes from the original three.min.js with this command.
//   node tools/patch-three-r128.cjs --apply [path/to/three.min.js]
// Check the bundled result and exercise actual buffer creation/deletion.
//   node tools/patch-three-r128.cjs --check
//   node tests/figure-resources.cjs
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');

const original='9274bbcec8d96168626c732b5d31c775aa8cfb7eaa0599bec0c175908a2c1ce2';
const patched='d5ee36eb87b0cd78de039eb35d2790e72048f35179165e26f37984fe1381415b';
const digest=text=>createHash('sha256').update(text).digest('hex');
function patch(source){
  const hash=digest(source);
  if(hash===patched)return source;
  if(hash!==original)throw Error('Unknown Three.js build '+hash+'. Review the renderer before changing the patch.');
  function edit(context,replacement){
    if(source.split(context).length!==2)throw Error('Expected one occurrence of '+context);
    source=source.replace(context,replacement);
  }
  const entry='!function(t,e){"object"==typeof exports';
  edit(entry,'/* InkPaw r128 morph cleanup. See tools/patch-three-r128.cjs. */\n'+entry);
  // WebGLGeometries.update uploads every shape key. Only a rotating subset
  // is bound under attributes.morphTarget0…7 when the geometry is disposed.
  // WebGLAttributes.remove already ignores aliases of a deleted buffer.
  const attrs='for(const t in o.attributes)e.remove(o.attributes[t]);';
  const detach='o.removeEventListener("dispose",a)';
  edit(attrs+detach,attrs+'for(const t in o.morphAttributes)for(const n of o.morphAttributes[t])e.remove(n);'+detach);
  // WebGLMorphtargets keeps a sorted influence list per geometry. A numeric
  // ID table lives forever, while a weak key follows the model's lifetime.
  edit('function Ti(t){const e={},n=new Float32Array(8),i=[];',
       'function Ti(t){const e=new WeakMap,n=new Float32Array(8),i=[];');
  const fill='if(void 0===h){h=[];for(let t=0;t<c;t++)h[t]=[t,0];';
  edit('let h=e[s.id];'+fill+'e[s.id]=h}', 'let h=e.get(s);'+fill+'e.set(s,h)}');
  if(digest(source)!==patched)throw Error('Unexpected patched Three.js digest');
  return source;
}

const [operation='--check',target=path.resolve(__dirname,'../companion/web/three.min.js'),...extra]=process.argv.slice(2);
if(extra.length || !['--apply','--check'].includes(operation))
  throw Error('Expected --check or --apply and an optional file path');
const input=fs.readFileSync(target,'utf8'),output=patch(input);
if(input!==output){
  if(operation==='--check')throw Error('Unpatched Three.js r128. Run tools/patch-three-r128.cjs --apply');
  fs.writeFileSync(target,output);
}
console.log('Three.js r128 morph cleanup verified',patched);
