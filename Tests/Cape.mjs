// node Tests/Cape.mjs <folder with *.glb and *.lod.gz from pack.py and lod.py>
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {join} from 'node:path';
import {AnimationMixer} from '../Tools/Preview/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../Tools/Preview/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {bindShapeBuffers} from '../Tools/Preview/blend.js';
import {createCape} from '../Tools/Preview/cape.js';
import {setupLod,setLod} from '../Tools/Preview/lod.js';

globalThis.self=globalThis.window=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
for(const profile of ['Male','Female']){
  const file=readFileSync(join(process.argv[2],profile+'.glb'));
  const model=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  model.parts=[];
  model.scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(mesh.material.name.startsWith('Dawn')){
      mesh.equipment=model.parser.json.meshes[model.parser.associations.get(mesh).meshes].name
    }
    if(model.parts.some(p=>p.geometry===mesh.geometry))mesh.geometry=mesh.geometry.clone();
    bindShapeBuffers(mesh);model.parts.push(mesh)
  });
  window.lodData={[profile]:readFileSync(join(process.argv[2],profile+'.lod.gz')).toString('base64')};
  await setupLod(model,profile);
  const cape=createCape(model),mixer=new AnimationMixer(model.scene);
  const parts=model.parts.filter(m=>m.equipment==='DawnCape');
  assert(parts.length>0);
  const cloth=parts.find(m=>m.material.name==='DawnCloth');
  const attr=cloth.geometry.attributes.position;
  const hem=Array.from({length:attr.count},(_,i)=>i).sort((a,b)=>attr.getY(a)-attr.getY(b))[0];
  for(const mode of ['Idle','Walk']){
    mixer.stopAllAction();
    const clip=model.animations.find(c=>c.name.endsWith('_'+mode));
    clip.tracks=clip.tracks.filter(t=>!t.name.includes('.morphTargetInfluences'));
    mixer.clipAction(clip).play();
    const weight=mode==='Walk'?.4:0;
    model.scene.scale.setScalar(1+weight);
    for(const m of model.parts){
      const material=m.material.name;
      m.visible=!/^(Base|Trail|Sport|Day|SkinCovered)/.test(material)
        ||material.startsWith(mode==='Walk'?'Sport':'Trail');
      if(!m.morphTargetDictionary)continue;
      for(const id of ['ShinLength','ThighLengthSmall','BuildHeavy','WaistSize','CalfSize']){
        const key=m.morphTargetDictionary[id];
        if(key!=null)m.morphTargetInfluences[key]=weight
      }
      m.applyShape?.()
    }
    const saved=parts.map(m=>['position','normal'].map(s=>m.geometry.attributes[s].array.slice()));
    const restored=()=>parts.forEach((m,i)=>['position','normal'].forEach((s,j)=>
      assert.deepEqual(m.geometry.attributes[s].array,saved[i][j])));
    let lo=Infinity,hi=-Infinity,peak=0;
    const counts=new Set();
    const base=attr.getZ(hem);
    for(let i=0;i<180;i++){
      const dt=[1/60,1/30,1/100,.05][i%4];
      mixer.update(dt);
      const level=Math.floor(i/15)%4;
      setLod(model,level);
      counts.add(parts.reduce((n,m)=>n+m.geometry.index.count/3,0));
      assert.equal(cloth.geometry.attributes.position,attr);
      cape.update(dt,mode);
      if(i>36){
        const d=base-attr.getZ(hem);
        lo=Math.min(lo,d);hi=Math.max(hi,d);
      }
      for(let j=0;j<parts.length;j++){
        const m=parts[j],{position,normal}=m.geometry.attributes;
        for(let k=0;k<position.array.length;k++){
          const delta=position.array[k]-saved[j][0][k];
          peak=Math.max(peak,Math.abs(delta));
          if(m.restPosition[3*Math.floor(k/3)+1]>130)assert.equal(delta,0);
          assert(Number.isFinite(normal.array[k]))
        }
      }
    }
    assert.equal(counts.size,4);
    console.log(profile,mode,'hem excursion cm',lo.toFixed(2),hi.toFixed(2),'peak cm',peak.toFixed(2),'cape triangles',...counts);
    assert(hi-lo>.25&&peak<24);
    // A discontinuous root jump must produce the same first frame as a fresh
    // solver at that pose. Otherwise the old velocity will whip the cloth.
    const root=cloth.skeleton.getBoneByName('root');
    root.position.x+=80;cape.update(.016,mode);
    const jumped=attr.array.slice();
    cape.reset();cape.update(.016,mode);
    assert.deepEqual(attr.array,jumped);
    root.position.x-=80;
    cape.update(.01,'Rest');restored();
    cape.update(.016,mode);cape.update(.016,mode,false);restored();
    cape.update(.016,mode);parts.forEach(m=>m.visible=false);cape.update(.016,mode);restored();
    parts.forEach(m=>m.visible=true);cape.update(.016,mode);cape.update(2,mode);restored()
  }
}
console.log('PASS anchored yoke, Idle and Walk displacement, shaped buffers, LOD0–3 swaps, irregular steps, root jumps, pause, disable and removal.');
