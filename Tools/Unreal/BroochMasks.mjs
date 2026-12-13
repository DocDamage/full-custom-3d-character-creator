// Regenerate these spans after updating Accessories, before python Tools/catalog.py.
// Match the exact authored per-vertex masks to the unchanged native mesh order.
import {readFileSync,writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {buildCloak} from '../Preview/cloakmodels.js';
const root=new URL('../../',import.meta.url),out=[];
for(let n=1;n<=60;n++){
  const id='CP-'+String(n).padStart(2,'0');
  const bytes=readFileSync(new URL('Content/Styles/'+id+'.glb',root));
  const glb=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  for(const [i,part] of buildCloak(id).children.entries()){
    const a=part.geometry.attributes,prim=glb.meshes[0].primitives[i];
    assert.equal(part.material.name,glb.materials[prim.material].name);
    assert.equal(a.position.count,glb.accessors[prim.attributes.POSITION].count);
    if(!a.brooch)continue;
    const mask=a.brooch.array;
    for(let k=0;k<mask.length;){
      if(!mask[k]){k++;continue}
      const first=k;
      while(mask[k])k++;
      out.push([id,i,first,k])
    }
  }
}
writeFileSync(new URL('SourceArt/BroochMasks.json',root),JSON.stringify(out)+'\n');
console.log(out.length,'authored brooch intervals')
