import {Buffer} from 'node:buffer';
import {strict as assert} from 'node:assert';
import * as T from 'three';
import {nativeData} from './vault_rig.mjs';
const word=(...values)=>Buffer.from(new Uint32Array(values).buffer);
const bucket=v=>Math.round(Math.max(0,Math.min(1,v))*65535);
export function serialize(d,obj,rig=null){
  obj.updateMatrixWorld(true);
  const parts=[];
  obj.traverse(p=>{if(p.isMesh)parts.push(p)});
  const file={asset:{version:'2.0',generator:'Character Lab / Fit Studio'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{name:d.code,children:[],extras:{label:d.name,slot:d.slot,anchor:d.anchor??(d.slot==='Hair'?'head':'spine01')}}],
    meshes:[],materials:[],accessors:[],bufferViews:[]};
  const dir=Buffer.alloc(8+parts.length*16),binary=[rig?nativeData(obj,parts,rig):dir];
  dir.write('CLS1');dir.writeUInt32LE(parts.length,4);
  let offset=binary[0].length,tri=0;
  function channel(array,type,target,props={}){
    const arr=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
    const index=file.bufferViews.length;
    file.bufferViews.push({buffer:0,byteOffset:offset,byteLength:arr.length,target});
    const item={bufferView:index,type,componentType:array instanceof Uint32Array?5125:array instanceof Uint16Array?5123:5126,
      count:array.length/({SCALAR:1,VEC3:3,VEC4:4,VEC2:2,MAT4:16})[type],...props};
    file.accessors.push(item);binary.push(arr);offset+=arr.length;return index
  }
  const nodes=new Map();
  for(const [index,m] of parts.entries()){
    const geo=m.geometry,mat=m.material,a=geo.attributes;
    assert(geo.index&&a.position&&a.normal&&a.color&&!mat.map);
    const n=a.position.count;
    const pos=a.position.clone().applyMatrix4(m.matrixWorld);
    const normal=a.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(m.matrixWorld));
    const col=new Uint16Array(4*n),indices=Uint32Array.from(geo.index.array);
    const bounds=new T.Box3(),v=new T.Vector3();
    for(let i=0;i<n;i++){
      v.fromBufferAttribute(pos,i).multiplyScalar(.01);
      pos.setXYZ(i,v.x,v.y,v.z);bounds.expandByPoint(v.fromBufferAttribute(pos,i));
      v.fromBufferAttribute(normal,i);
      if(v.lengthSq()<1e-8)normal.setXYZ(i,0,1,0);
      const c=new T.Color().fromBufferAttribute(a.color,i);
      col.set([bucket(c.r),bucket(c.g),bucket(c.b),bucket(mat.opacity)],i*4)
    }
    assert(pos.array.every(Number.isFinite)&&normal.array.every(Number.isFinite)&&indices.every(i=>i<n));
    assert(indices.length%3===0&&n>0);
    if(m.matrixWorld.determinant()<0)for(let i=0;i<indices.length;i+=3)
      [indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
    tri+=indices.length/3;
    const pivot=m.parent.name,side=pivot==='Left'?1:pivot==='Right'?2:0;
    word(n,indices.length,side,a.uv?1:0).copy(dir,8+16*index);
    const attrs={POSITION:channel(pos.array,'VEC3',34962,{min:bounds.min.toArray(),max:bounds.max.toArray()}),
      NORMAL:channel(normal.array,'VEC3',34962),COLOR_0:channel(col,'VEC4',34962,{normalized:true})};
    if(rig){
      attrs.JOINTS_0=channel(a.skinIndex.array,'VEC4',34962);
      attrs.WEIGHTS_0=channel(a.skinWeight.array,'VEC4',34962)
    }
    const primitive={attributes:attrs,indices:channel(indices,'SCALAR',34963),material:index};
    if(a.uv)attrs.TEXCOORD_0=channel(a.uv.array,'VEC2',34962);
    file.materials.push({name:mat.name||d.code,doubleSided:mat.side===T.DoubleSide,alphaMode:mat.opacity<1?'BLEND':'OPAQUE',
      pbrMetallicRoughness:{baseColorFactor:[...mat.color.toArray(),1],roughnessFactor:mat.roughness,metallicFactor:mat.metalness},
      emissiveFactor:mat.emissive.clone().multiplyScalar(mat.emissiveIntensity).toArray().map(v=>Math.min(1,v))});
    if(!nodes.has(pivot)){
      const mesh=file.meshes.length;
      file.nodes[0].children.push(file.nodes.length);file.nodes.push({...(rig?{skin:0}:{}),name:pivot===d.code?'Surface':pivot,mesh});
      file.meshes.push({name:d.code+'_'+pivot,primitives:[]});nodes.set(pivot,mesh)
    }
    file.meshes[nodes.get(pivot)].primitives.push(primitive)
  }
  assert(tri>0);
  if(rig)rig.attach(file,channel);
  file.buffers=[{byteLength:offset}];
  const json=Buffer.from(JSON.stringify(file)),padded=Buffer.alloc((json.length+3)&~3,32);json.copy(padded);
  const data=Buffer.concat([word(0x46546c67,2,28+padded.length+offset,padded.length,0x4e4f534a),padded,
    word(offset,0x004e4942),...binary]);
  return {data,tri}
}
