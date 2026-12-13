// Export the CPU equivalent of skinned preview triangles for Blender's BVH.
// node Tests/PoseBuffers.mjs <packed directory> <temporary file>
import {readFileSync,writeSync,openSync,closeSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {AnimationMixer, Vector3} from '../Tools/Preview/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../Tools/Preview/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {bindShapeBuffers} from '../Tools/Preview/blend.js';
import {setupLod,setLod} from '../Tools/Preview/lod.js';
import {walkClearance} from '../Tools/Preview/clearance.js';
globalThis.self=globalThis.window=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
const weights=JSON.parse(readFileSync(new URL('../SourceArt/FitBindings.json',import.meta.url))).profiles;
const output=openSync(process.argv[3],'w');
function data(v){
  const b=Buffer.from(v.buffer,v.byteOffset,v.byteLength);
  assert.equal(writeSync(output,b),b.length)
}
const point=new Vector3();
function vertices(meshes){
  let n=0,indices=[],positions=[];
  for(const mesh of meshes){
    const geometry=mesh.geometry;
    for(const id of geometry.index.array)indices.push(n+id);
    for(let i=0;i<geometry.attributes.position.count;i++){
      mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
      positions.push(point.x,point.y,point.z)
    }
    n+=geometry.attributes.position.count
  }
  data(Int32Array.of(n,indices.length/3));
  data(Float32Array.from(positions));
  data(Int32Array.from(indices))
}
for(const profile of ['Female','Male']){
  const path=process.argv[2];
  const bytes=readFileSync(join(path,profile+'.glb'));
  const g=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  g.parts=[];
  g.scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(g.parts.some(p=>p.geometry===mesh.geometry))mesh.geometry=mesh.geometry.clone();
    bindShapeBuffers(mesh);
    mesh.visible=/^(Skin|Sport)/.test(mesh.material.name);
    g.parts.push(mesh)
  });
  window.lodData={[profile]:readFileSync(join(path,profile+'.lod.gz')).toString('base64')};
  await setupLod(g,profile);
  const reach=walkClearance(g);
  const skin=g.parts.filter(m=>m.material.name.startsWith('Skin')),cloth=g.parts.filter(m=>m.material.name.startsWith('Sport'));
  const mixer=new AnimationMixer(g.scene);
  const use=mode=>{
    const clip=g.animations.find(c=>c.name.endsWith('_'+mode));
    clip.tracks=clip.tracks.filter(t=>!t.name.includes('.morphTargetInfluences'));
    mixer.clipAction(clip).reset().play()
  };
  for(const mode of ['Idle','Walk']){
    use(mode);
    for(const u of [1,5,20])for(const l of [1,5,20]){
      const w=weights[profile].weights[[u,l].map(n=>String(n).padStart(2,'0')).join('-')];
      const fit={Glutes:0,HipSize:0,ThighSize:0,BuildHeavy:0,...w};
      reach.fit(fit,1);
      for(const p of [...skin,...cloth]){
        for(const [k,index] of Object.entries(p.morphTargetDictionary))p.morphTargetInfluences[index]=w[k]||0;
        p.applyShape()
      }
      setLod(g,0);
      for(let i=0;i<9;i++){
        reach.reset();
        const frame=Math.floor(i*(mode==='Walk'?30:96)/8);
        mixer.setTime(frame/30);
        if(mode==='Walk')reach.update();
        g.scene.updateMatrixWorld(true);
        data(Int32Array.of(profile==='Female'?0:1,mode==='Idle'?0:1,u,l,frame+1));
        vertices(skin);vertices(cloth)
      }
    }
    reach.reset();mixer.stopAllAction()
  }
  console.log(profile,'skinned buffers ready')
}
closeSync(output);
