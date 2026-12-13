/**
 * Supply cooked builds with a small, CPU-readable body deformation field.
 * Usage: node forgefit.mjs /path/to/the/pack.py/output
 * No mesh vertex CPU access or editor morph buffers are needed at runtime.
 */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {strict as assert} from 'node:assert';
const root=new URL('../../',import.meta.url);
const catalog=JSON.parse(readFileSync(new URL('SourceArt/Catalog.json',root)));
const keys=['BuildLean','BuildHeavy'];
for(const [id,group] of Object.entries(catalog.morphs))
  if(group==='Body' && !['Stature','BodyMass'].includes(id))keys.push(id,id+'Small');
const dest=new URL('Content/Vault/',root);mkdirSync(dest,{recursive:true});
const words=(...values)=>Buffer.from(new Uint32Array(values).buffer);
for(const profile of ['Female','Male']){
  const bytes=gunzipSync(readFileSync(resolve(process.argv[2]||'./glb',profile+'.gz')));
  const base=28+bytes.readUInt32LE(12),meta=JSON.parse(bytes.toString('utf8',20,base-8));
  const body=meta.meshes.find(m=>m.name==='Body');
  function channel(i){
    const a=meta.accessors[i];
    assert(a.type==='VEC3' && a.componentType===5126);
    const off=x=>base+bytes.byteOffset+(meta.bufferViews[x.bufferView].byteOffset||0)+(x.byteOffset||0);
    const r=a.bufferView!==undefined?new Float32Array(bytes.buffer,off(a),3*a.count):new Float32Array(3*a.count);
    if(a.sparse){
      const s=a.sparse,idxType=({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array})[s.indices.componentType];
      const ids=new idxType(bytes.buffer,off(s.indices),s.count);
      const values=new Float32Array(bytes.buffer,off(s.values),s.count*3);
      for(let k=0;k<ids.length;k++)r.set(values.subarray(k*3,k*3+3),ids[k]*3);
    }
    return r;
  }
  const source=[],grid=new Set();
  body.primitives.forEach((p,part)=>{
    const pos=channel(p.attributes.POSITION);
    for(let i=0;i<pos.length;i+=3){
      const point=Array.from(pos.subarray(i,i+3)),cell=point.map(v=>Math.round(v*1.5)).join('/');
      if(grid.has(cell))continue;
      grid.add(cell);source.push({part,i,point});
    }
  });
  assert(source.length<65536);
  const out=[Buffer.from('CLF1'),words(source.length,keys.length),
    Buffer.from(new Float32Array(source.flatMap(p=>p.point)).buffer)];
  for(const name of keys){
    const k=body.extras.targetNames.indexOf(name);
    assert(k>=0 && name.length<32);
    const deltas=body.primitives.map(p=>channel(p.targets[k].POSITION));
    const active=[];
    for(const [j,{part,i}] of source.entries()){
      const dp=Array.from(deltas[part].subarray(i,i+3),v=>Math.round(v*128));
      if(!dp.some(v=>v))continue;
      assert(dp.every(v=>v>=-32768 && v<=32767));
      active.push(j,...dp);
    }
    const label=Buffer.alloc(32);label.write(name);
    out.push(label,words(active.length/4),Buffer.from(new Int16Array(active).buffer));
  }
  const fit=Buffer.concat(out);
  writeFileSync(new URL(profile+'.fit',dest),fit);
  console.log('Fitting field',profile,source.length,'samples',keys.length,'channels',fit.length,'bytes');
}
