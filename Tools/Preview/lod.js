// Build after bindShapeBuffers. Share the live deformation and skin streams
// while giving each index set its own WebGL binding and wireframe cache.
import {BufferAttribute,BufferGeometry} from 'three';

function digest(ids){
  let hash=2166136261;
  for(let i=0;i<ids.length;i++)hash=Math.imul(hash^ids[i],16777619);
  return hash>>>0
}

export async function setupLod(g,profile){
  const bytes=Uint8Array.from(atob(window.lodData[profile]),c=>c.charCodeAt(0));
  const bin=await new Response(new Blob([bytes]).stream()
    .pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const view=new DataView(bin);
  let offset=0;
  const u32=()=>{const n=view.getUint32(offset,true);offset+=4;return n};
  const check=ok=>{if(!ok)throw Error('Incompatible detail levels for '+profile)};
  const meshes=g.parser.json.meshes;
  check(u32()===0x31444f4c && u32()===meshes.length);
  const rows=meshes.map(({primitives})=>{
    check(u32()===primitives.length);
    return primitives.map(()=>({size:u32(),length:u32(),hash:u32(),levels:[]}))
  });
  for(const row of rows){
    for(let i=1;i<=3;i++){
      const lengths=row.map(()=>u32());
      row.forEach((section,p)=>{
        const length=lengths[p];
        check(length>0 && length%3===0 && length<=section.length);
        const indices=new Uint16Array(bin,offset,length);
        for(const id of indices)check(id<section.size);
        section.levels.push(new BufferAttribute(indices,1));
        offset+=length*2
      })
    }
  }
  check(offset===bin.byteLength);
  for(const p of g.parts){
    const {meshes,primitives}=g.parser.associations.get(p);
    const data=rows[meshes][primitives],base=p.geometry;
    check(base.attributes.position.count===data.size && base.index.count===data.length &&
          digest(base.index.array)===data.hash);
    p.detailLevels=[base,...data.levels.map(index=>{
      const detail=new BufferGeometry();
      for(const [key,attribute] of Object.entries(base.attributes))detail.setAttribute(key,attribute);
      return detail.setIndex(index)
    })]
    // Mask only triangles whose three bind-space corners are inside the
    // shorts, inset from the waist and both cuffs. Keep exposed midriff skin.
    if(/^Skin(Covered)?$/.test(p.material.name)){
      const h=profile==='Male'?173.04:158.98;
      const inside=id=>{
        const rest=p.restPosition,y=rest[3*id+1]/h;
        return Math.abs(rest[3*id])<h*.135&&y>.446&&y<.532
      };
      p.sportLevels=p.detailLevels.map(full=>{
        const list=[],index=full.index.array;
        for(let i=0;i<index.length;i+=3){
          const a=index[i],b=index[i+1],c=index[i+2];
          if(!(inside(a)&&inside(b)&&inside(c)))list.push(a,b,c)
        }
        const cut=new BufferGeometry();
        for(const [key,value] of Object.entries(full.attributes))cut.setAttribute(key,value);
        return cut.setIndex(new BufferAttribute(Uint16Array.from(list),1))
      })
    }
  }
}

// Counts submitted character triangles for a single filled pass. Excludes
// the environment, hidden sections and extra passes such as cast shadows.
export function setLod(g,level){
  if(!Number.isInteger(level)||level<0||level>3)throw RangeError('Invalid detail level');
  const sport=g.parts.some(p=>p.visible&&p.material.name==='SportShorts');
  let triangles=0;
  for(const p of g.parts){
    p.geometry=(sport&&p.sportLevels?p.sportLevels:p.detailLevels)[level];
    if(p.visible)triangles+=p.geometry.index.count/3
  }
  return triangles
}
