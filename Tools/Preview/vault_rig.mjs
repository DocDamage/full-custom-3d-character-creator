import * as T from 'three';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {binding} from './fitting.js';

// Read the packed neutral body without a DOM or image decoder.
export function importRig(dir,profile){
  const glb=gunzipSync(readFileSync(join(dir,profile+'.gz')));
  const end=20+glb.readUInt32LE(12),json=JSON.parse(glb.subarray(20,end));
  function data(key){
    const a=json.accessors[key],v=json.bufferViews[a.bufferView];
    const Type={5121:Uint8Array,5123:Uint16Array,5126:Float32Array}[a.componentType];
    const count={VEC3:3,VEC4:4,MAT4:16}[a.type];
    return new T.BufferAttribute(new Type(glb.buffer,glb.byteOffset+end+8+(v.byteOffset??0)+(a.byteOffset??0),
      a.count*count).slice(),count,!!a.normalized)
  }
  const skin=json.skins[0],bones=skin.joints.map(i=>json.nodes[i]);
  const parts=json.meshes.find(x=>x.name==='Body').primitives.map(p=>({
    restPosition:data(p.attributes.POSITION).array,skeleton:{bones},
    geometry:{attributes:{skinIndex:data(p.attributes.JOINTS_0),skinWeight:data(p.attributes.WEIGHTS_0)}}}));
  const inv=data(skin.inverseBindMatrices).array;
  for(let i=0;i<inv.length;i++)if((i%16)>=12&&i%16!==15)inv[i]*=.01;
  return {bind:binding(parts),bones,attach(file,channel){
    const base=file.nodes.length,joints=bones.map((b,i)=>base+i);
    for(const bone of bones){
      const node={...bone};
      if(node.children)node.children=bone.children.map(k=>base+skin.joints.indexOf(k));
      if(node.translation)node.translation=bone.translation.map(v=>.01*v);
      file.nodes.push(node)
    }
    file.scenes[0].nodes.push(base);
    file.skins=[{joints,skeleton:base,inverseBindMatrices:channel(inv,'MAT4',undefined)}]
  }}
}
const word=(...values)=>Buffer.from(new Uint32Array(values).buffer);
const byte=v=>Math.min(255,Math.round(Math.max(0,v)*255));
export function nativeData(obj,parts,rig){
  const names=Buffer.alloc(32*rig.bones.length);
  rig.bones.forEach(({name},i)=>{assert(name.length<32);names.write(name,i*32)});
  const out=[Buffer.from('CLV1'),word(parts.length,rig.bones.length),names];
  for(const m of parts){
    const layer=obj.children.indexOf(m.parent)+1;
    assert(layer>0&&layer<=9);
    const geo=m.geometry;rig.bind(geo,layer-1);
    const {position,normal,color,skinIndex,skinWeight}=geo.attributes;
    const idx=Uint32Array.from(geo.index.array),v=Buffer.alloc(36*position.count);
    out.push(word(layer,position.count,idx.length),v,Buffer.from(idx.buffer));
    for(let j=0;j<position.count;j++){
      const p=36*j;
      if(normal.getX(j)**2+normal.getY(j)**2+normal.getZ(j)**2<1e-10)normal.setXYZ(j,0,1,0);
      for(let k=0;k<3;k++){
        v.writeFloatLE(position.getComponent(j,k),p+k*4);v.writeFloatLE(normal.getComponent(j,k),p+12+k*4);
        v[p+24+k]=byte(color.getComponent(j,k)*m.material.color.toArray()[k])
      }
      v[p+27]=byte(m.material.opacity);
      let total=0;
      for(let k=0;k<4;k++){
        v[p+28+k]=skinIndex.getComponent(j,k);v[p+32+k]=byte(skinWeight.getComponent(j,k));total+=v[p+32+k]
      }
      v[p+32]+=255-total
    }
  }
  return Buffer.concat(out)
}
