// Bake style builders as ordinary glTF 2.0 binary meshes. The BIN chunk also
// has a small directory so the native viewer can read this specific layout.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import {strict as assert} from 'node:assert';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {buildHair} from './hairmodels.js';
import {buildCloak} from './cloakmodels.js';
import {buildWings} from './wingmodels.js';
const root=new URL('../../',import.meta.url);
const dest=new URL('Content/Styles/',root);
mkdirSync(dest,{recursive:true});
const catalog=JSON.parse(readFileSync(new URL('SourceArt/Styles.json',root)));
const sum={};
import {serialize} from './glb.mjs';
for(const d of catalog.items){
  const obj=d.slot==='Hair'?buildHair(d.code,0x6c4030):d.slot==='Cape'?buildCloak(d.code):buildWings(d.code);
  const {data,tri}=serialize(d,obj),path=new URL(d.code+'.glb',dest);
  writeFileSync(path,data);
  const bytes=readFileSync(path),g=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  let count=0;g.scene.traverse(p=>{if(p.isMesh)count+=p.geometry.index.count/3});
  assert.equal(count,tri);
  if(d.slot==='Wings')assert(g.scene.getObjectByName('Left')&&g.scene.getObjectByName('Right'));
  const t=sum[d.slot]??={count:0,triangles:0,bytes:0};
  t.count++;t.triangles+=tri;t.bytes+=bytes.length
}
console.log('PASS exported and reloaded meshes',JSON.stringify(sum,null,2))
