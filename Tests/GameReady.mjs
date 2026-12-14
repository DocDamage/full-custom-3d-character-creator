// Integration tests use the same Node/Python CLI as the Unreal Tools menu.
import {strict as assert} from 'node:assert';
import {Document, NodeIO} from '../Tools/GameReady/node_modules/@gltf-transform/core/dist/index.js';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {readGLB} from '../Tools/GameReady/vrm.mjs';
import {shaderRecipe,bindRegions,exportShaders} from '../Tools/GameReady/shaders.mjs';
const root=resolve(import.meta.dirname,'../Saved/CharacterLab/GameReadyTests');
mkdirSync(root,{recursive:true});
const dir=mkdtempSync(join(root,'Test-'));
const look=join(import.meta.dirname,'Shader_Travel.hcc');
const ink=shaderRecipe({look});
bindRegions(ink,['Eyes.Left.Iris','CP-06 shell','CP-06 Clasp','Wings.FTH-08.Right',
    'Hair FHL-01','Iris','Unmatched Fabric']);
assert.deepEqual(ink.bindings.cp06shell.accent,[-1,0,0]);
assert.deepEqual(ink.bindings.cp06clasp.accent,[-2,0,0]);
assert.deepEqual(ink.bindings.wingsfth08right.accent,[-2,0,0]);
assert.equal(ink.bindings.hairfhl01.family,'Hair');
assert.equal(ink.bindings.iris,undefined);
assert.equal(ink.bindings.unmatchedfabric,undefined);
assert.ok(Math.abs(ink.bindings.eyesleftiris.accent[1]-.462077)<1e-6);
const outputs={};
exportShaders(ink,'unity',(file,text)=>outputs[file]=text);
assert.match(outputs['CharacterLabSurface.cs'],/case "eyesleftiris": accent = new Vector4\(0.0030353f,0.4620770f,1.0000000f,0\)/);
const invalid=join(dir,'BadInk.hcc');
writeFileSync(invalid,readFileSync(look,'utf8').replace('Custom 0ab5ff','Custom blue'));
assert.throws(()=>shaderRecipe({look:invalid}),/Bad ink rule/);
const doc=new Document(),io=new NodeIO();
const buf=doc.createBuffer(),scene=doc.createScene();
const acc=(type,a)=>doc.createAccessor().setBuffer(buf).setType(type).setArray(a);
function mesh(name,scale){
  const p=doc.createPrimitive().setAttribute('POSITION',acc('VEC3',new Float32Array(
    [-1,-1,1,1,-1,1,0,1,1,0,0,-1].map(x=>x*scale))))
    .setIndices(acc('SCALAR',new Uint16Array([0,1,2,0,3,1,1,3,2,2,3,0])));
  const node=doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(p));
  scene.addChild(node);
  return {p,node};
}
const {node,p}=mesh('Body',1);
mesh('Jacket',.999);
mesh('Outer',1.002);
const skin=doc.createSkin();
function joint(name,parent,position){
  const j=doc.createNode(name).setTranslation(position);
  parent.addChild(j);skin.addJoint(j);return j;
}
const hips=joint('root',scene,[0,0,0]);
const spine=joint('spine05',hips,[0,.25,0]);
joint('head',spine,[0,.45,0]);
for(const side of ['L','R']){
  const s=side==='L'?1:-1;
  let parent=hips;
  for(const bone of ['upperleg01','lowerleg01','foot'])parent=joint(bone+'_'+side,parent,[parent===hips?s*.1:0,-.2,0]);
  parent=spine;
  for(const bone of ['upperarm01','lowerarm01','wrist'])parent=joint(bone+'_'+side,parent,[s*.2,0,0]);
}
skin.setInverseBindMatrices(acc('MAT4',new Float32Array(skin.listJoints().flatMap(j=>{
  const [x,y,z]=j.getWorldTranslation();
  return [1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1]
}))));
node.setSkin(skin);
p.setAttribute('JOINTS_0',acc('VEC4',new Uint8Array(16)));
p.setAttribute('WEIGHTS_0',acc('VEC4',new Float32Array(Array(4).fill([1,0,0,0]).flat())));
p.addTarget(doc.createPrimitiveTarget().setAttribute('POSITION',acc('VEC3',new Float32Array([0,0,.1,0,0,0,0,0,0,0,0,0]))));
const sampler=doc.createAnimationSampler().setInput(acc('SCALAR',new Float32Array([0,1])))
  .setOutput(acc('VEC3',new Float32Array([0,0,0,0,.1,0])));
doc.createAnimation('Step').addSampler(sampler).addChannel(doc.createAnimationChannel()
  .setTargetNode(hips).setTargetPath('translation').setSampler(sampler));
const input=join(dir,'input.glb');
await io.write(input,doc);
function run(path,args=[],success=true){
  const before=readFileSync(path);
  const r=spawnSync(process.execPath,[resolve(import.meta.dirname,'../Tools/GameReady/ready.mjs'),path,'--out',dir,...args],
      {encoding:'utf8',windowsHide:true});
  assert.equal(r.status,success?0:1,r.stderr);
  assert.deepEqual(readFileSync(path),before);
  const report=r.stdout.trim().split(/\r?\n/).at(-1);
  const data=JSON.parse(readFileSync(report,'utf8'));
  console.log(report,data.status,data.error??data.delivery);
  return {...data,file:resolve(report,'..',data.delivery??'Report.json')};
}
const result=run(input,['--body','Body','--garment','Jacket','--transfer','--clearance','2','--uv','--poses']);
const layers=run(input,['--body','Body','--layers','Jacket,Outer','--weightxfer','--clearance','2',
                         '--look',join(import.meta.dirname,'Shader_Travel.hcc')]);
assert.equal(layers.surface.id,'NoirInk');
assert.equal(layers.surface.ink[0],.55);
const cape=run(resolve(import.meta.dirname,'../Content/Styles/CP-06.glb'),['--look',look,'--uv']);
const surface=JSON.parse(readFileSync(resolve(cape.file,'../Surface.json'),'utf8'));
assert.deepEqual(surface.bindings.cp06shell.accent,[-1,0,0]);
assert.equal(surface.bindings.cp06alloy.family,'Metal');
assert.equal(layers.layers[1].final.length,2);
assert.equal(layers.layers[1].passes.at(-1).stats[0].weightxfer.matched,4);
assert.ok(layers.layers[1].final.every(pass=>pass.stats[0].minimumMm>1.9));
assert.match(run(input,['--body','Body','--layers','Jacket,Jacket'],false).error,/distinct/);
assert.match(run(input,['--shader','Unknown'],false).error,/shader ID/);
assert.deepEqual(result.poses[0].samples.map(x=>x.time),[0,.25,.5,.75,1]);
assert.ok(result.poses[0].samples.every(x=>!x.inside&&Math.abs(x.minimumMm-2)<.001&&Math.abs(x.maximumMm-2)<.001));
const fixed=run(input,['--body','Body','--garment','Jacket','--poses']);
// A stationary jacket separates from the translating body at the trailing vertices.
assert.equal(fixed.poses[0].samples[0].inside,4);
assert.equal(fixed.poses[0].samples.at(-1).inside,1);
assert.ok(Math.abs(fixed.poses[0].samples.at(-1).maximumMm-99.01)<.02);
assert.equal(result.artifacts[0].missingUV,0);
assert.equal(result.artifacts[0].targets,1);
assert.equal(result.artifacts[0].animations.length,1);
assert.ok(result.fit[0].moved>0);
const processed=await io.read(result.file);
const jacket=processed.getRoot().listNodes().find(n=>n.getName()==='Jacket');
assert.equal(jacket.getSkin().listJoints().length,15);
for(const x of jacket.getMesh().listPrimitives())assert.equal(x.getAttribute('WEIGHTS_0').getElement(0,[])[0],1);
assert.match(run(input,['--retopo'],false).error,/restricted/);
const meta=join(dir,'meta.json');
writeFileSync(meta,JSON.stringify({tPose:true,meta:{name:'Test fixture',authors:['Character Lab tests'],licenseUrl:'https://vrm.dev/licenses/1.0/'}}));
const vrm=run(result.file,['--target','vrm','--meta',meta]);
assert.equal(Object.keys(readGLB(readFileSync(vrm.file)).extensions.VRMC_vrm.humanoid.humanBones).length,15);
assert.equal(run(vrm.file).artifacts[0].targets,1);
const cut=run(resolve(import.meta.dirname,'../Content/Styles/FHS-01.glb'),['--coverage','--lod','0.5','--uv']);
assert.equal(cut.rearScalp.samples,154);
assert.ok(cut.artifacts[1].triangles<cut.before.triangles);
assert.equal(cut.artifacts[0].errors,0);
const bad=join(dir,'invalid.glb');
writeFileSync(bad,Buffer.alloc(32));
assert.match(run(bad,[],false).error,/Invalid GLB/);
if(process.argv.includes('--blender')){
  for(const target of ['unreal','unity','blender','mixamo'])run(result.file,['--target',target]);
  const obj=join(dir,'Cube.obj');
  writeFileSync(obj,'v -1 -1 -1\nv 1 -1 -1\nv 1 1 -1\nv -1 1 -1\nv -1 -1 1\nv 1 -1 1\nv 1 1 1\nv -1 1 1\nf 4 3 2 1\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8\n');
  run(obj,['--retopo']);
}
console.log('Game Ready checks passed');
