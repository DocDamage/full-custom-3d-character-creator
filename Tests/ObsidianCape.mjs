// node Tests/ObsidianCape.mjs <folder with *.glb and *.lod.gz from pack.py and lod.py>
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
// Both cape meshes remain loaded, as in the editor. Only one may move.
const profile='Female';
{
  const file=readFileSync(join(process.argv[2],profile+'.glb'));
  const model=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  model.parts=[];
  model.scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(/^(Dawn|Samurai|Obsidian|Mirror)/.test(mesh.material.name)){
      mesh.equipment=model.parser.json.meshes[model.parser.associations.get(mesh).meshes].name
    }
    if(model.parts.some(p=>p.geometry===mesh.geometry))mesh.geometry=mesh.geometry.clone();
    bindShapeBuffers(mesh);model.parts.push(mesh)
  });
  window.lodData={[profile]:readFileSync(join(process.argv[2],profile+'.lod.gz')).toString('base64')};
  await setupLod(model,profile);
  const cape=createCape(model),mixer=new AnimationMixer(model.scene);
  const dawn=model.parts.filter(m=>m.equipment==='DawnCape');
  const parts=model.parts.filter(m=>m.equipment==='ObsidianCape');
  assert(dawn.length>0);
  assert.deepEqual(new Set(parts.map(p=>p.material.name)),new Set(['ObsidianLining','ObsidianSeam']));
  const cloth=parts.find(m=>m.material.name==='ObsidianLining');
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
      // The full suit over Trail leather, then a mixed set over sportswear.
      if(m.equipment){
        const choice=mode==='Walk'&&/(Legs|Feet)$/.test(m.equipment)?'Samurai':'Obsidian';
        m.visible=m.equipment.startsWith(choice)
      }else{
        m.visible=!/^(Base|Trail|Sport|Day|SkinCovered)/.test(material)
          ||material.startsWith(mode==='Walk'?'Sport':'Trail')
          ||(mode==='Walk'&&material==='SkinCovered')
      }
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
    const standby=dawn.map(m=>m.geometry.attributes.position.array.slice());
    const checkStandby=()=>dawn.forEach((m,j)=>assert.deepEqual(m.geometry.attributes.position.array,standby[j]));
    let lo=Infinity,hi=-Infinity,peak=0;
    const anchored=new Set(),moving=new Set();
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
          if(m.restPosition[3*Math.floor(k/3)+1]>121){
            assert.equal(delta,0);
            anchored.add(j)
          }
          if(Math.abs(delta)>.15)moving.add(j);
          assert(Number.isFinite(normal.array[k]))
        }
      }
    }
    assert.equal(anchored.size,parts.length);
    assert.equal(moving.size,parts.length);
    assert.equal(counts.size,4);
    checkStandby();
    console.log(profile,'Obsidian',mode,'hem excursion cm',lo.toFixed(2),hi.toFixed(2),'peak cm',peak.toFixed(2),'cape triangles',...counts);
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
    // Equip Dawnwarden briefly, then return to the same static pose.
    dawn.forEach(m=>m.visible=true);
    for(let i=0;i<6;i++)cape.update(.016,mode);
    assert(dawn.some((m,j)=>m.geometry.attributes.position.array.some((x,k)=>x!==standby[j][k])));
    restored();
    dawn.forEach(m=>m.visible=false);
    parts.forEach(m=>m.visible=true);
    cape.update(.016,mode);checkStandby();
    cape.update(2,mode);restored()
  }
}
console.log('PASS 360 Obsidian frames in Idle and Walk. Anchored yoke, moving lining and seams, mixed gear, LOD0–3, root jumps, rest, disable, removal and Dawnwarden swaps.');
