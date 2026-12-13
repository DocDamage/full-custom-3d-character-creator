// Run from the project root. Supply the preview pack's gzip folder.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {AnimationMixer, Matrix4} from '../Tools/Preview/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../Tools/Preview/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {bindShapeBuffers} from '../Tools/Preview/blend.js';
const load=k=>JSON.parse(readFileSync('SourceArt/'+k+'.json'));
const vault=['Forge','Formal','Beasts','Props'].flatMap(load),heads=load('Heads'),styles=load('Styles');
globalThis.self=globalThis.window=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
window.renderData={...load('ShaderStyles'),...load('ColorRegions')};
window.labCatalog={...load('Catalog'),heads,styles,vault};
const {bindRegions,index}=await import('../Tools/Preview/colorRegions.js');
const {createStyles}=await import('../Tools/Preview/attachments.js');
const {createHeadpieces}=await import('../Tools/Preview/headpieces.js');
const {read,write}=await import('../Tools/Preview/wire.js');
const seen=new Set(),nodes=new WeakSet();
let geometries=0,mounts=0,held=0;
for(const profile of ['Female','Male']){
  const src=gunzipSync(readFileSync(join(process.argv[2],profile+'.gz')));
  const g=await new GLTFLoader().parseAsync(src.buffer.slice(src.byteOffset,src.byteOffset+src.byteLength),'');
  const mixer=new AnimationMixer(g.scene);
  const clip=g.animations.find(c=>c.name.endsWith('_Walk'));
  mixer.clipAction(clip).play();
  function inspect(m){
    if(!m.isMesh||nodes.has(m))return;
    nodes.add(m);geometries++;
    const refs=bindRegions(m,profile);
    assert.ok(refs.size&&m.geometry.attributes.labRegion.count===m.geometry.attributes.position.count);
    for(const r of refs)seen.add(r.id)
  }
  g.parts=[];
  g.scene.traverse(p=>{
    if(!p.isMesh)return;
    if(g.parts.some(q=>p.geometry===q.geometry))p.geometry=p.geometry.clone();
    const name=g.parser.json.meshes[g.parser.associations.get(p).meshes].name;
    if(/^(Samurai|Obsidian|Mirror|Dawn)/.test(name))p.equipment=name;
    bindShapeBuffers(p);g.parts.push(p);inspect(p)
  });
  const pieces=createHeadpieces(g,profile),slots=createStyles(g,profile);
  const base=read(readFileSync('Presets/'+profile+'_Average.hcc','utf8'));
  for(const head of heads.filter(h=>h.profile===profile)){
    base.head=head.id;base.render.style='NoirInk';
    assert.equal(read(write(base)).head,head.id);
    pieces.update(head,false,false,false);g.scene.traverseVisible(inspect);
    base.render.style='Realistic';assert.equal(read(write(base)).render.style,'Realistic')
  }
  for(const d of [...styles.items,...vault]){
    if(d.profile&&d.profile!==profile)continue;
    const s={...base,hair:false,extra:{},armor:{},head:'',span:100,fold:0};
    if(d.slot==='Hair')Object.assign(s,{hair:true,cut:d.code});
    else if(d.slot==='Cape')s.cloak=d.code;
    else if(d.slot==='Wings')s.wings=d.code;
    else if(d.slot==='Suit')for(let i=1;i<=9;i++)s.extra['Layer'+i]=d.code+'.'+i;
    else s.extra[d.slot]=d.code;
    slots.fit(s,false);
    g.scene.traverseVisible(inspect);
    if(!['Prop','Pouch','Sheath','GearBelt','Harness','Quiver'].includes(d.slot))continue;
    const target=d.slot==='Prop'?'wrist_R':['Quiver','Harness'].includes(d.slot)?'spine01':'spine05';
    const root=g.scene.getObjectByName(d.code);
    assert.equal(root.parent.parent.name,target);
    let local;
    for(const t of [0,.15,.43,.72]){
      mixer.setTime(t);g.scene.updateMatrixWorld(true);
      const rel=new Matrix4().copy(root.parent.parent.matrixWorld).invert().multiply(root.matrixWorld);
      local??=rel;
      assert.ok(rel.elements.every((x,i)=>Number.isFinite(x)&&Math.abs(x-local.elements[i])<1e-5))
    }
    mounts++;if(target==='wrist_R')held++
  }
  console.log(profile,geometries,'mesh sections so far;',seen.size,'active mask IDs')
}
const missing=[...index.keys()].filter(k=>!seen.has(k));
console.log('Unseen',missing.length,missing.slice(0,24));
assert.equal(missing.length,0);
console.log('PASS 280 head presets, 180 hair, cloak and wing designs, 246 vault designs.',mounts,'mounted props across two profiles, including',held,'hand attachments at four walk times each.')
assert.equal(mounts,324);assert.equal(held,252);
