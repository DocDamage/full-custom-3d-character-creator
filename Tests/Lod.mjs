// node Tests/Lod.mjs <folder with packed GLBs and .lod.gz files>
// Uses actual Three.js geometry and skinning. Image decoding is stubbed.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {join} from 'node:path';
import {AnimationMixer,Vector3} from '../Tools/Preview/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../Tools/Preview/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {bindShapeBuffers} from '../Tools/Preview/blend.js';
import {setupLod,setLod} from '../Tools/Preview/lod.js';

globalThis.self=globalThis;
globalThis.window={lodData:{}};
globalThis.createImageBitmap=async()=>({width:1,height:1});
const records={};
for(const profile of ['Female','Male']){
  const file=readFileSync(join(process.argv[2],profile+'.glb'));
  window.lodData[profile]=readFileSync(join(process.argv[2],profile+'.lod.gz')).toString('base64');
  const g=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  g.parts=[];
  g.scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(g.parts.some(p=>p.geometry===mesh.geometry))mesh.geometry=mesh.geometry.clone();
    mesh.label=g.parser.json.meshes[g.parser.associations.get(mesh).meshes].name;
    bindShapeBuffers(mesh);
    g.parts.push(mesh)
  });
  await setupLod(g,profile);
  assert.throws(()=>setLod(g,-1));
  assert.throws(()=>setLod(g,4));
  const meshes={},visible={};
  for(const mesh of g.parts){
    const original=mesh.geometry;
    const levels=meshes[mesh.label]??=[0,0,0,0];
    let prev;
    for(const [level,detail] of mesh.detailLevels.entries()){
      const {index,attributes}=detail;
      for(const [name,attr] of Object.entries(original.attributes))assert.equal(attributes[name],attr);
      assert(index.count>0&&index.count%3===0);
      const referenced=new Set(index.array);
      for(const v of referenced){
        assert(!prev||prev.has(v));
        assert(v<attributes.position.count);
        const sum=attributes.skinWeight.array.subarray(4*v,4*v+4).reduce((s,w)=>s+w,0);
        assert(Math.abs(sum-1)<1e-5);
      }
      prev=referenced;
      levels[level]+=index.count/3
    }
  }
  for(const counts of Object.values(meshes))assert(counts.every((v,i)=>i===0||v<counts[i-1]));
  for(const choice of ['Base','OutfitA','OutfitB','OutfitSport','Samurai',...(profile==='Female'?['Obsidian','Mirror']:[]),'Dawnwarden']){
    const prefix=choice==='Dawnwarden'?'Dawn':choice;
    const gear=['Dawn','Samurai','Obsidian','Mirror'].includes(prefix);
    for(const p of g.parts){
      const name=p.label;
      p.visible=/^(Dawn|Samurai|Mirror|Obsidian)/.test(name)?name.startsWith(prefix):name==='Hair'?!['Samurai','Dawn'].includes(prefix):
        name.startsWith('Outfit')||name==='Base'?name===(gear?'OutfitB':choice):
        choice==='OutfitSport'||p.material.name!=='SkinCovered'
    }
    const triangles=[0,1,2,3].map(level=>setLod(g,level));
    assert(triangles.every((v,i)=>i===0||v<triangles[i-1]));
    visible[choice]=triangles
  }
  const mixer=new AnimationMixer(g.scene),point=new Vector3();
  const clip=g.animations.find(c=>c.name.endsWith('_Walk'));
  clip.tracks=clip.tracks.filter(t=>!t.name.includes('.morphTargetInfluences'));
  mixer.clipAction(clip).play();
  for(let i=0;i<50;i++){
    const level=[0,1,2,3,2,1,0][i%7];
    assert.equal(setLod(g,level),visible.Dawnwarden[level]);
    mixer.update(.025);g.scene.updateMatrixWorld(true);
    for(const p of g.parts){
      assert.equal(p.geometry,p.detailLevels[level]);
      if(i<4&&p.morphTargetDictionary){
        for(const key of ['Glutes','BuildHeavy','HeadSize','ThighLength']){
          const idx=p.morphTargetDictionary[key];
          if(idx!=null)p.morphTargetInfluences[idx]=.1*(i+1)
        }
        p.applyShape?.()
      }
      const indices=p.geometry.index.array;
      for(let n=0;n<indices.length;n+=i<4?1:Math.max(1,Math.floor(indices.length/5))){
        p.getVertexPosition(indices[n],point);
        assert(Number.isFinite(point.lengthSq()))
      }
    }
  }
  records[profile]={sections:g.parts.length,visible,meshes}
}
console.log(JSON.stringify(records,null,2).replace(/\[\s+([0-9,\s]+)\s+\]/g,(_,s)=>'['+s.trim().replace(/\s+/g,' ')+']'));
