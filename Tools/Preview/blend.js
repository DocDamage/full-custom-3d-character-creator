// GLB targets are relative offsets. Accumulate only the active offsets on an
// edit. The resulting positions and normals remain skinned by the vertex shader.
// Each primitive gets its own output buffers, even if glTF shares its rest data.
import {BufferAttribute,DynamicDrawUsage} from 'three';

export function bindShapeBuffers(mesh){
  const g=mesh.geometry;
  if(!g.morphAttributes.position)return;
  if(!g.morphTargetsRelative)throw Error('Expected relative shape targets');
  const streams=[];
  for(const name of ['position','normal']){
    const targets=g.morphAttributes[name];
    if(!targets)continue;
    const rest=g.attributes[name].array;
    if(!targets.every(t=>t.array.length===rest.length))throw Error('Incompatible '+name+' stream');
    const output=new BufferAttribute(rest.slice(),3).setUsage(DynamicDrawUsage);
    g.setAttribute(name,output);
    streams.push({rest,output,offsets:targets.map(t=>t.array)});
  }
  const previous=new Float64Array(mesh.morphTargetInfluences.length);
  g.morphAttributes={};
  mesh.restPosition=streams[0].rest;
  let lastOffset,lastScale;
  mesh.applyShape=()=>{
    const weights=mesh.morphTargetInfluences;
    const delta=mesh.identityOffset,scale=delta?mesh.identityScale:1;
    if(lastOffset===delta&&lastScale===scale&&!weights.some((w,i)=>w!==previous[i]))return;
    previous.set(weights);lastOffset=delta;lastScale=scale;
    for(const {rest,output,offsets} of streams){
      const values=output.array;
      values.set(rest);
      if(delta&&rest===mesh.restPosition)for(let i=0;i<values.length;++i)values[i]+=delta[i]*scale;
      for(let k=0;k<weights.length;++k){
        const w=weights[k];
        if(!w)continue;
        const delta=offsets[k];
        for(let i=0;i<values.length;++i)values[i]+=w*delta[i]
      }
      output.needsUpdate=true
    }
  }
}
