// Run with node Tests/Heads.mjs <directory with packed GLB and LOD buffers>
// Uses the live gallery, morph, skin-coordinate, headpiece and guard code.
// Browser captures cover image decoding and fragment shading.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {GLTFLoader} from '../Tools/Preview/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {bindShapeBuffers} from '../Tools/Preview/blend.js';
import {setupLod,setLod} from '../Tools/Preview/lod.js';
import {guardScale} from '../Tools/Preview/guard.js';
import {createHeadpieces} from '../Tools/Preview/headpieces.js';
import {createPortrait} from '../Tools/Preview/portrait.js';
globalThis.self=globalThis.window=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
globalThis.document={querySelector:()=>null};
const read=name=>JSON.parse(readFileSync(new URL('../SourceArt/'+name+'.json',import.meta.url)));
window.labCatalog={...read('Catalog'),heads:read('Heads')};
window.renderData={...read('ShaderStyles'),regions:read('ColorRegions').regions};
window.headSheets=Array(6).fill(null);
const {zero}=await import('../Tools/Preview/wire.js');
const {applyHead}=await import('../Tools/Preview/gallery.js');
const {shapeWeights}=await import('../Tools/Preview/scene.js');
let adjusted=0,total=0,extras=0;
for(const profile of ['Female','Male']){
  const file=readFileSync(join(process.argv[2],profile+'.glb'));
  const g=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  g.parts=[];
  g.scene.traverse(p=>{
    if(!p.isMesh)return;
    if(g.parts.some(m=>m.geometry===p.geometry))p.geometry=p.geometry.clone();
    bindShapeBuffers(p);
    assert(!Object.hasOwn(p.morphTargetDictionary??{},'Beauty'));
    p.visible=/^(Skin|Eyes|Teeth|Lashes|Tongue)/.test(p.material.name);
    g.parts.push(p)
  });
  window.lodData={[profile]:readFileSync(join(process.argv[2],profile+'.lod.gz')).toString('base64')};
  const project=await createPortrait(g,profile);
  const attachments=createHeadpieces(g,profile);
  await setupLod(g,profile);
  const skin=g.parts.find(p=>p.material.name==='Skin');
  const neutral=[],poses=[{}, {HeadSize:-1,EyeScale:1,NoseScale:1,EarScale:-1,MouthScale:1},
                          {HeadSize:1,EyeScale:-1,NoseScale:-1,EarScale:1,MouthScale:-1}];
  const unique=new Set();
  for(const h of window.labCatalog.heads.filter(h=>h.profile===profile)){
    const state={v:zero()};
    applyHead(state,h);
    for(const [i,pose] of poses.entries()){
      setLod(g,total%4);total++;
      const w=shapeWeights({...state.v,...pose},{});
      project(h,.15,1+2.3*w.HeadSize-.7*w.HeadSizeSmall);
      for(const p of g.parts){
        if(!p.visible||!p.applyShape)continue;
        for(const [k,id] of Object.entries(p.morphTargetDictionary))p.morphTargetInfluences[id]=w[k]??0;
        p.applyShape()
      }
      const t=guardScale(g);
      assert(t>0&&t<=1);
      if(t<1){
        if(i===0)neutral.push([h.id,+t.toFixed(3)]);
        adjusted++;
        for(const p of g.parts){
          if(!p.visible||!p.applyShape)continue;
          if(p.identityOffset)p.identityScale*=t;
          p.morphTargetInfluences.forEach((v,j)=>p.morphTargetInfluences[j]=v*t);
          p.applyShape()
        }
        assert.equal(guardScale(g),1,'Reversal after correction '+h.id)
      }
      attachments.update(h,false,false);
      assert(attachments.positions.every(Number.isFinite));
      if(!i&&attachments.triangles>0)extras++;
      const {position,portraitUV}=skin.geometry.attributes;
      assert(position.array.every(Number.isFinite));
      if(!i){
        assert(portraitUV.array.every(v=>v>=0&&v<=1)&&portraitUV.array.some(v=>v>.9));
        unique.add(Buffer.from(position.array.buffer).toString('base64'))
      }
    }
  }
  assert.equal(unique.size,140);
  console.log(profile,'140 distinct shaped skin meshes. Neutral heads adjusted',JSON.stringify(neutral));
  project(null,.15,1);attachments.update(null);
  assert.equal(attachments.triangles,0);
  assert(!skin.identityOffset);
  assert(skin.geometry.attributes.portraitUV.array.every(v=>v===0))
}
console.log('PASS',total,'tested shapes including 560 extreme combinations.',adjusted,'guard adjustments.',extras,'presets with extra geometry.');
