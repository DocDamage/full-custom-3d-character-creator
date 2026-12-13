// node Tests/Guard.mjs <folder with the packed GLBs and .lod.gz files>
// Exercise actual GLB shape buffers. Image decoding and DOM are stubbed.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {join} from 'node:path';
import {Vector3} from '../Tools/Preview/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../Tools/Preview/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {bindShapeBuffers} from '../Tools/Preview/blend.js';
import {setupLod,setLod} from '../Tools/Preview/lod.js';
import {guardScale} from '../Tools/Preview/guard.js';

globalThis.self=globalThis.window=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
const load=name=>JSON.parse(readFileSync(new URL('../SourceArt/'+name+'.json',import.meta.url)));
window.labCatalog=load('Catalog');
window.labCatalog.heads=load('Heads');
globalThis.document={querySelector:()=>null};
const {names,isBody,zero}=await import('../Tools/Preview/wire.js');
const {shapeWeights}=await import('../Tools/Preview/scene.js');
const body=names.filter(k=>isBody(k)&&k!=='Stature');
assert.equal(window.labCatalog.version,4);
assert.equal(names.length,76);
assert.equal(body.length,55);
assert(!names.includes('Beauty'));
const wardrobe=['Base','OutfitA','OutfitB','OutfitSport'];
const sets=Object.entries(window.labCatalog.armorSets);
const equipment=new Map(sets.flatMap(([name,{slots}])=>slots.map(slot=>[name+slot,name])));
function wear(g,look){
  const suit=window.labCatalog.armorSets[look];
  for(const p of g.parts){
    const part=p.label;
    p.visible=equipment.has(part)?equipment.get(part)===look:
      part==='Hair'?!suit?.slots.includes('Head'):
      part.startsWith('Outfit')||part==='Base'?part===(suit?'OutfitB':look):
      p.material.name!=='SkinCovered'||look==='OutfitSport'
  }
}
let cases=0,rawReversals=0;
console.log('LOD0 before skinning. Endpoint percentages refer to applied morph weight.');

// An endpoint test alone misses two zero crossings on the path. Also check
// that an invisible garment is ignored and that hidden skin participates.
const triangle={
  visible:false,material:{name:'SportTank'},detailLevels:[{index:{array:[0,1,2]}}],
  restPosition:Float32Array.of(0,0,0,1,0,0,0,1,0),
  geometry:{attributes:{position:{array:Float32Array.of(0,0,0,-3,0,0,0,-1,0)}}}
};
const probe=()=>guardScale({parts:[triangle]});
assert.equal(probe(),1);
triangle.material.name='SkinCovered';
assert(probe()>.249&&probe()<.25);
triangle.visible=true;
triangle.geometry.attributes.position.array[7]=1;
assert(probe()>.249&&probe()<.25);

// Recompute the actual signed area independently on the second pass.
function count(g){
  const n=new Vector3(),m=new Vector3(),v=new Vector3(),u=new Vector3();
  let bad=0;
  for(const p of g.parts){
    if(!p.restPosition||(!p.visible&&p.material.name!=='SkinCovered'))continue;
    const ids=p.detailLevels[0].index.array;
    for(let j=0;j<ids.length;j+=3){
      const a=3*ids[j],b=3*ids[j+1],c=3*ids[j+2];
      const normal=(dst,src)=>{
        u.fromArray(src,a);v.fromArray(src,c).sub(u);
        return dst.fromArray(src,b).sub(u).cross(v)
      };
      normal(n,p.restPosition);normal(m,p.geometry.attributes.position.array);
      if(n.lengthSq()>0&&!(n.dot(m)>0))++bad
    }
  }
  return bad
}

function apply(g,weights,scale=1){
  // The retained catalog 3 target pair must stay inactive on the original GLBs.
  assert.equal(weights.Beauty??0,0);
  assert.equal(weights.BeautySmall??0,0);
  for(const p of g.parts){
    if(!p.applyShape)continue;
    for(const [k,id] of p.channels)p.morphTargetInfluences[id]=(weights[k]??0)*scale;
    p.applyShape()
  }
}

for(const profile of ['Female','Male']){
  const file=readFileSync(join(process.argv[2],profile+'.glb'));
  const g=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  g.parts=[];
  g.scene.traverse(p=>{
    if(!p.isMesh)return;
    if(g.parts.some(m=>m.geometry===p.geometry))p.geometry=p.geometry.clone();
    p.label=g.parser.json.meshes[g.parser.associations.get(p).meshes].name;
    p.channels=Object.entries(p.morphTargetDictionary??{});
    bindShapeBuffers(p);
    p.visible=p.material.name!=='SkinCovered';
    g.parts.push(p)
  });
  window.lodData={[profile]:readFileSync(join(process.argv[2],profile+'.lod.gz')).toString('base64')};
  await setupLod(g,profile);
  setLod(g,3);
  const suits=sets.filter(([,set])=>set.profiles.includes(profile));
  const looks=[...wardrobe,...suits.map(([id])=>id)];
  for(const [id,set] of sets)for(const slot of set.slots){
    assert.equal(g.parts.some(p=>p.label===id+slot),set.profiles.includes(profile),profile+' '+id+slot)
  }
  const plain=values=>{
    apply(g,shapeWeights({...zero(),...values},{}));
    return guardScale(g)
  };
  const endpoints=names.flatMap(k=>(isBody(k)?[-1,1]:[1]).map(value=>[k,value]));
  assert.equal(endpoints.length,132);
  // Keep the strict no-reduction assertion for every original garment,
  // including the entire Dawnwarden set, tested as their union.
  for(const p of g.parts)p.visible=(!equipment.has(p.label)||equipment.get(p.label)==='Dawn')&&p.material.name!=='SkinCovered';
  assert.equal(plain({}),1);
  for(const [k,value] of endpoints){
    assert.equal(plain({[k]:value}),1,profile+' original wardrobe changed '+k+' at '+value)
  }
  console.log(profile,'original wardrobe neutral and',endpoints.length,'individual endpoints unchanged');
  // A new plate can fold midway through a slider even if the endpoint is
  // valid. Test each assembled outfit and check the actual protected area.
  for(const [id] of suits){
    wear(g,id);
    const outfit={parts:g.parts.filter(p=>p.visible||p.material.name==='SkinCovered')};
    const label=profile+' '+id;
    assert.equal(plain({}),1,label+' at rest');
    let adjusted=0;
    for(const [k,value] of endpoints){
      const weights=shapeWeights({...zero(),[k]:value},{});
      apply(outfit,weights);
      const scale=guardScale(outfit);
      assert(scale>0&&scale<=1,label+' invalid guard scale');
      if(scale<1){
        const limited=[...new Set(outfit.parts.filter(p=>guardScale({parts:[p]})<1).map(p=>p.label))];
        console.log(label,k,value,'applied',(100*scale).toFixed(2)+'%','limited by',limited.join(', '));
        adjusted++;
        apply(outfit,weights,scale)
      }
      assert.equal(count(outfit),0,label+' reversed triangles for '+k+' at '+value)
    }
    console.log(label,endpoints.length,'endpoints,',adjusted,'adjusted, 0 reversed triangles')
  }
  // A scale of one for the union guarantees an unchanged result for every
  // visible subset, including combinations assembled from different sets.
  for(const p of g.parts)p.visible=p.material.name!=='SkinCovered';
  {
    const chart=load(profile==='Female'?'Matrix':'MaleMatrix');
    assert.equal(chart.profile,profile);
    const steps=axis=>axis.steps.map(row=>Object.fromEntries(axis.keys.map((k,i)=>[k,row[i]/100])));
    let unchanged=0;
    for(const chest of steps(chart.chest))for(const pelvis of steps(chart.pelvis)){
      assert.equal(plain({...chest,...pelvis}),1,'Unexpected limit at pair '+(unchanged+1));
      unchanged++
    }
    assert.equal(unchanged,400);
    console.log(profile,unchanged,'of 400 matrix pairs unchanged')
  }
  console.log(profile,'stress test scale order',...looks);
  for(const sign of [-1,1])for(const mass of [-1,1]){
    const values={...zero(),...Object.fromEntries(body.map(k=>[k,sign])),BodyMass:mass};
    const weights=shapeWeights(values,{});
    let before=0,after=0;
    const scales=[];
    for(const look of looks){
      wear(g,look);
      apply(g,weights);
      before+=count(g);
      const scale=guardScale(g);
      assert(scale>0&&scale<=1);
      for(let i=0;i<4;i++){setLod(g,i);assert.equal(guardScale(g),scale)}
      scales.push(scale.toFixed(5));
      apply(g,weights,scale);
      after+=count(g);
      cases++
    }
    console.log(profile,'body',sign,'mass',mass,'reversals',before,'to',after,'scales',...scales);
    assert(before>0);
    assert.equal(after,0);
    rawReversals+=before
  }
}
assert.equal(cases,4*(wardrobe.length*2+sets.reduce((n,[,s])=>n+s.profiles.length,0)));
console.log('PASS',cases,'stress cases. Reversed triangle instances before',rawReversals,
  'after 0. Identical scale at LOD0, 1, 2 and 3.');
