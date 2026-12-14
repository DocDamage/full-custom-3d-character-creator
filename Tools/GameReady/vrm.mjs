// Keep BIN chunks byte-for-byte. Never feed VRM extensions to a generic graph rewrite.
import {Buffer} from 'node:buffer';
export function readGLB(bytes){
  const b=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.length);
  if(b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length||
     b.readUInt32LE(16)!==0x4e4f534a)throw Error('Invalid GLB 2 header');
  return JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
}
function replace(bytes,g){
  const old=Buffer.from(bytes);
  const data=Buffer.from(JSON.stringify(g));
  const padding=Buffer.alloc((4-data.length%4)%4,32);
  const out=Buffer.concat([old.subarray(0,20),data,padding,old.subarray(20+old.readUInt32LE(12))]);
  out.writeUInt32LE(out.length,8);out.writeUInt32LE(data.length+padding.length,12);
  return out;
}
export function importVRM(bytes){
  const g=readGLB(bytes),metadata=g.extensions?.VRMC_vrm??g.extensions?.VRM;
  if(!metadata?.humanoid?.humanBones||!metadata.meta)throw Error('Missing VRM humanoid or metadata');
  const keep=name=>name!=='VRM'&&!name.startsWith('VRMC_');
  function strip(value){
    if(!value||typeof value!=='object')return;
    if(value.extensions){
      for(const k of Object.keys(value.extensions))if(!keep(k))delete value.extensions[k];
      if(!Object.keys(value.extensions).length)delete value.extensions;
    }
    for(const v of Object.values(value))strip(v);
  }
  strip(g);
  for(const key of ['extensionsUsed','extensionsRequired'])if(g[key]){
    g[key]=g[key].filter(keep);
    if(!g[key].length)delete g[key];
  }
  return {metadata,bytes:replace(bytes,g)};
}
export function exportVRM(bytes,settings){
  const g=readGLB(bytes),{meta,bones={},tPose}=settings;
  if(!meta?.name||!Array.isArray(meta.authors)||!meta.authors.length||
    meta.authors.some(a=>typeof a!=='string'||!a.trim())||
    meta.licenseUrl!=='https://vrm.dev/licenses/1.0/')throw Error('Supply VRM name, authors and licenseUrl');
  if(!tPose||g.skins?.length!==1)throw Error('Supply a single humanoid skin in a confirmed T-pose');
  const mapping={hips:'root',spine:'spine05',head:'head'};
  for(const [side,id] of [['left','L'],['right','R']]){
    for(const [key,stem] of Object.entries({UpperLeg:'upperleg01',LowerLeg:'lowerleg01',Foot:'foot',
      UpperArm:'upperarm01',LowerArm:'lowerarm01',Hand:'wrist'}))mapping[side+key]=stem+'_'+id;
  }
  const humanBones={},used=new Set();
  for(const [key,name] of Object.entries({...mapping,...bones})){
    const matches=g.skins[0].joints.filter(i=>g.nodes[i].name===name);
    if(matches.length!==1||used.has(matches[0]))throw Error('Missing or ambiguous VRM bone '+key+' / '+name);
    used.add(matches[0]);humanBones[key]={node:matches[0]};
  }
  const parents=new Map();
  g.nodes.forEach((n,i)=>n.children?.forEach(j=>parents.set(j,i)));
  function chain(...keys){
    for(let i=1;i<keys.length;i++){
      let n=humanBones[keys[i]].node;
      while(n!==undefined&&n!==humanBones[keys[i-1]].node)n=parents.get(n);
      if(n===undefined)throw Error('Invalid humanoid hierarchy at '+keys[i]);
    }
  }
  chain('hips','spine','head');
  for(const s of ['left','right']){
    chain('hips',s+'UpperLeg',s+'LowerLeg',s+'Foot');
    chain('spine',s+'UpperArm',s+'LowerArm',s+'Hand');
  }
  (g.extensions??={}).VRMC_vrm={specVersion:'1.0',meta,humanoid:{humanBones}};
  (g.extensionsUsed??=[]).push('VRMC_vrm');
  return replace(bytes,g);
}
