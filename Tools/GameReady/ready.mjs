// Only self-contained inputs. Every run owns a new directory, including failures.
import {NodeIO, PropertyType} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {reorder, simplify, prune, weld} from '@gltf-transform/functions';
import {MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier} from 'meshoptimizer';
import validator from 'gltf-validator';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,existsSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,extname,join} from 'node:path';
import {parseArgs} from 'node:util';
import {spawnSync} from 'node:child_process';
import {exportVRM, readGLB, importVRM} from './vrm.mjs';
import {checkPoses} from './poses.mjs';
import {shaderRecipe,bindRegions,exportShaders} from './shaders.mjs';

const here=import.meta.dirname;
const {values:opt,positionals}=parseArgs({allowPositionals:true,options:{
  out:{type:'string'}, target:{type:'string',default:'godot'},lod:{type:'string'},uv:{type:'boolean'},
  body:{type:'string'},garment:{type:'string'},transfer:{type:'boolean'},clearance:{type:'string'},
  layers:{type:'string'},weightxfer:{type:'boolean'},shader:{type:'string'},look:{type:'string'},
  coverage:{type:'boolean'},poses:{type:'boolean'},retopo:{type:'boolean'},meta:{type:'string'},budget:{type:'string',default:'100000'}
}});
function requireThat(ok,message){if(!ok)throw Error(message)}
const source=resolve(positionals[0]??'');
const profiles=['godot','unreal','unity','mixamo','blender','vrm','glb'];
requireThat(positionals.length===1 && profiles.includes(opt.target),
    'Usage: node ready.mjs input.glb [--target '+profiles.join('|')+'] [--uv] [--lod 0.5,0.25] [--retopo]');
const root=resolve(opt.out??join(here,'../../Saved/CharacterLab/GameReady'));
mkdirSync(root,{recursive:true});
const dir=mkdtempSync(join(root,'Run-'));
const report={source,options:opt,artifacts:[],warnings:[],status:'failed'};
const warn=t=>report.warnings.push(t);
const write=(name,data)=>writeFileSync(join(dir,name),data,{flag:'wx'});
const json=obj=>JSON.stringify(obj,null,2);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const primitives=doc=>doc.getRoot().listMeshes().flatMap(m=>m.listPrimitives());
const elements=attr=>Array.from({length:attr.getCount()},(_,i)=>attr.getElement(i,[])).flat();
function subprocess(cmd,args,data){
  const result=spawnSync(cmd,args,{input:data,encoding:'utf8',maxBuffer:512*1024*1024,windowsHide:true,shell:false});
  if(result.error)throw result.error;
  requireThat(result.status===0,cmd+' failed. '+(result.stderr+result.stdout).slice(-2400));
  return result.stdout;
}
function geometry(op,data){
  const py=process.env.HCC_PYTHON??join(here,process.platform==='win32'?'.venv/Scripts/python.exe':'.venv/bin/python');
  return JSON.parse(subprocess(py,[join(here,'geometry.py')],JSON.stringify({op,...data})));
}
function blender(action,input,output){
  let cmd=process.env.HCC_BLENDER;
  if(!cmd && process.platform==='win32'){
    const base=join(process.env.ProgramFiles,'Blender Foundation');
    if(existsSync(base))cmd=readdirSync(base).filter(x=>x.startsWith('Blender '))
      .map(x=>join(base,x,'blender.exe')).filter(existsSync).sort().at(-1);
  }
  cmd??='blender';
  const log=subprocess(cmd,['--background','--factory-startup','--disable-autoexec','--python-exit-code','1',
    '--python',join(here,'convert.py'),'--',action,input,output]);
  write('blender-'+action+'.log',log);
  requireThat(existsSync(output),'Blender did not export '+output);
}
async function validate(bytes,name){
  const {issues}=await validator.validateBytes(new Uint8Array(bytes),{uri:name,maxIssues:200});
  write(name+'.validation.json',json(issues));
  requireThat(!issues.numErrors,name+' failed Khronos validation. See '+dir);
  return {errors:issues.numErrors,warnings:issues.numWarnings};
}
function analyze(doc){
  const r=doc.getRoot(),p=primitives(doc);
  requireThat(p.length,'No mesh primitives');
  let triangles=0,vertices=0,missingNormals=0,missingUV=0,targets=0;
  for(const x of p){
    requireThat(x.getMode()===4,'Only triangle lists are supported');
    const n=x.getAttribute('POSITION').getCount();
    vertices+=n;triangles+=(x.getIndices()?.getCount()??n)/3;
    if(!x.getAttribute('NORMAL'))missingNormals++;
    if(!x.getAttribute('TEXCOORD_0'))missingUV++;
    targets+=x.listTargets().length;
  }
  return {triangles,vertices,missingNormals,missingUV,targets,skins:r.listSkins().map(s=>s.listJoints().length),
    animations:r.listAnimations().map(a=>[a.getName(),a.listChannels().length]),
    materials:r.listMaterials().map(m=>m.getName()),meshes:r.listNodes().filter(n=>n.getMesh()).map(n=>n.getName())};
}
function attr(doc,type,values){
  return doc.createAccessor().setType(type).setArray(values).setBuffer(doc.getRoot().listBuffers()[0]);
}
function repair(doc,p,recalc=false){
  const pos=p.getAttribute('POSITION'),count=pos.getCount();
  const old=p.getIndices()?.getArray()??Array.from({length:count},(_,i)=>i);
  const indices=[],normal=new Float32Array(count*3),needsNormal=recalc||!p.getAttribute('NORMAL');
  for(let i=0;i<old.length;i+=3){
    const a=old[i],b=old[i+1],c=old[i+2];
    const A=pos.getElement(a,[]),B=pos.getElement(b,[]),C=pos.getElement(c,[]);
    const x=B[0]-A[0],y=B[1]-A[1],z=B[2]-A[2],u=C[0]-A[0],v=C[1]-A[1],w=C[2]-A[2];
    const n=[y*w-z*v,z*u-x*w,x*v-y*u];
    if(n.every(t=>t===0))continue;
    indices.push(a,b,c);
    if(needsNormal)for(const j of [a,b,c])for(let k=0;k<3;k++)normal[j*3+k]+=n[k];
  }
  requireThat(indices.length,'All triangles have zero area');
  if(!p.getIndices()||old.length!==indices.length)p.setIndices(attr(doc,'SCALAR',new Uint32Array(indices)));
  if(needsNormal){
    for(let i=0;i<normal.length;i+=3){
      const s=Math.hypot(normal[i],normal[i+1],normal[i+2]);
      if(!s)normal[i+1]=1;
      else for(let k=0;k<3;k++)normal[i+k]/=s;
    }
    p.setAttribute('NORMAL',attr(doc,'VEC3',normal));
  }
  return (old.length-indices.length)/3;
}
function unwrap(doc,p){
  const {remap,indices,uv}=geometry('unwrap',{positions:elements(p.getAttribute('POSITION')),indices:[...p.getIndices().getArray()]});
  // xatlas splits UV seams. Apply the exact same vertex mapping to every stream and morph.
  for(const owner of [p,...p.listTargets()])for(const key of owner.listSemantics()){
    const src=owner.getAttribute(key),a=src.getArray(),size=src.getElementSize();
    const result=new a.constructor(remap.length*size);
    remap.forEach((j,i)=>result.set(a.subarray(j*size,(j+1)*size),i*size));
    owner.setAttribute(key,src.clone().setArray(result).setSparse(false));
  }
  p.setIndices(attr(doc,'SCALAR',new Uint32Array(indices)));
  p.setAttribute('TEXCOORD_0',attr(doc,'VEC2',new Float32Array(uv)));
}
function fit(doc,bodyName,garmentName,transfer,clearance){
  const nodes=doc.getRoot().listNodes();
  function find(name){
    const matches=nodes.filter(n=>n.getName()===name&&n.getMesh());
    requireThat(matches.length===1,'Supply a unique mesh node name for both --body and --garment');
    return matches[0];
  }
  const body=find(bodyName),garment=find(garmentName);
  requireThat(body.getMesh()!==garment.getMesh()&&nodes.filter(n=>n.getMesh()===garment.getMesh()).length===1,
      'Garment must be a separate, uninstanced mesh');
  const world=body.getWorldMatrix(),other=garment.getWorldMatrix();
  requireThat(world.every((x,i)=>Math.abs(x-other[i])<1e-6)&&[0,4,8].every(i=>Math.abs(Math.hypot(...world.slice(i,i+3))-1)<1e-5),
    'Bake transforms first. Body and garment must share a metre-scale reference frame');
  const data={positions:[],indices:[]};
  if(transfer){
    requireThat(body.getSkin()&&!garment.getSkin(),'Transfer requires a skinned body and an unskinned garment');
    data.joints=[];data.weights=[];
  }
  for(const p of body.getMesh().listPrimitives()){
    const off=data.positions.length/3;
    for(const value of elements(p.getAttribute('POSITION')))data.positions.push(value);
    for(const index of p.getIndices().getArray())data.indices.push(index+off);
    if(transfer){
      requireThat(!p.getAttribute('JOINTS_1'),'Weight transfer supports four donor influences');
      for(const v of elements(p.getAttribute('JOINTS_0')))data.joints.push(v);
      for(const v of elements(p.getAttribute('WEIGHTS_0')))data.weights.push(v);
    }
  }
  if(clearance!==undefined){
    data.clearance=Number(clearance);
    requireThat(data.clearance>=0&&data.clearance<=10,'Clearance must be 0–10 mm');
  }
  const fitStats=[];
  for(const p of garment.getMesh().listPrimitives()){
    const {positions,joints,weights,...stats}=geometry('fit',{...data,garment:elements(p.getAttribute('POSITION')),
      weightxfer:!!(transfer&&opt.weightxfer),garmentFaces:opt.weightxfer?Array.from(p.getIndices().getArray()):undefined});
    fitStats.push(stats);
    if(positions){
      requireThat(!p.listTargets().length&&!p.getAttribute('TANGENT'),'Rebake tangents and morphs before using a clearance offset');
      p.setAttribute('POSITION',attr(doc,'VEC3',new Float32Array(positions)));
      repair(doc,p,true);
    }
    if(joints){
      p.setAttribute('JOINTS_0',attr(doc,'VEC4',new Uint16Array(joints)));
      p.setAttribute('WEIGHTS_0',attr(doc,'VEC4',new Float32Array(weights)));
    }
  }
  if(transfer)garment.setSkin(body.getSkin());
  return fitStats;
}
function wardrobe(doc){
  requireThat(opt.body && !!opt.garment!==!!opt.layers,'Supply --body and either --garment or --layers');
  const layers=opt.layers?opt.layers.split(',').map(x=>x.trim()):[opt.garment];
  requireThat(layers.length<=9&&layers.every(Boolean)&&new Set([opt.body,...layers]).size===layers.length+1,
    'Choose one to nine distinct layer names in inside-to-outside order');
  const stack=[opt.body];
  report.layers=[];
  for(const outer of layers){
    const passes=[];
    // Fit a new layer against all previous surfaces. Copy weights from the
    // original body only, never propagate an underlayer’s weights outward.
    for(const inner of stack)passes.push({inner,stats:fit(doc,inner,outer,false,opt.clearance)});
    if(opt.transfer||opt.weightxfer)passes.push({inner:opt.body,transfer:true,stats:fit(doc,opt.body,outer,true)});
    const final=stack.map(inner=>{
      const stats=fit(doc,inner,outer,false);
      const poses=opt.poses?checkPoses(doc,inner,outer,geometry):undefined;
      if(stats.some(x=>x.inside)||poses?.some(c=>c.samples.some(f=>f.inside)))
        warn('Inspect '+outer+' against '+inner+' for possible penetration.');
      return {inner,stats,poses};
    });
    report.layers.push({outer,passes,final});
    stack.push(outer);
  }
  report.fit=report.layers[0].passes[0].stats;
  report.poses=report.layers[0].final[0].poses;
  warn('Distances sample vertices. Inspect open surfaces and animation between samples manually.');
}
async function emit(doc,name){
  const bytes=await io.writeBinary(doc),review=await validate(bytes,name);
  const stats=analyze(await io.readBinary(bytes));
  for(const key of ['skins','targets','animations'])requireThat(json(stats[key])===json(report.expected[key]),'Lost '+key);
  write(name,bytes);report.artifacts.push({name,...stats,...review,sha256:hash(bytes)});
  return bytes;
}
async function run(){
  report.surface=shaderRecipe(opt);
  if(report.surface?.index)warn('Surface shader included. Check color regions, transparency and lighting after import.');
  await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,MeshoptSimplifier.ready]);
  const input=readFileSync(source);report.sha256=hash(input);
  const ext=extname(source).toLowerCase();
  let bytes=input;
  if(['.obj','.fbx'].includes(ext)){
    const path=join(dir,'Imported.glb');
    blender('import',source,path);bytes=readFileSync(path);
  }else requireThat(['.glb','.vrm'].includes(ext),'Choose a GLB, VRM, OBJ or FBX');
  const gltf=readGLB(bytes);
  if(ext==='.vrm'){
    const converted=importVRM(bytes);
    write('vrm-metadata.json',json(converted.metadata));
    bytes=converted.bytes;
    warn('Standard glTF preview. VRM-specific behavior is retained in the source only.');
  }
  requireThat(![...(gltf.buffers??[]),...(gltf.images??[])].some(x=>x.uri&&!x.uri.startsWith('data:')),'Embed external resources first');
  const known=new Set(ALL_EXTENSIONS.map(e=>e.EXTENSION_NAME));
  for(const key of readGLB(bytes).extensionsUsed??[])requireThat(known.has(key),'Unsupported extension '+key);
  report.validation=await validate(bytes,'source');
  let doc=await io.readBinary(bytes);
  report.before=analyze(doc);
  if(opt.retopo){
    requireThat(!report.before.skins.length&&!report.before.targets&&!report.before.animations.length,
        'Retopology is restricted to static copies without morphs, skins or animation');
    write('BeforeRetopo.glb',bytes);
    const dest=join(dir,'Retopology.glb');
    blender('retopo',join(dir,'BeforeRetopo.glb'),dest);
    bytes=readFileSync(dest);await validate(bytes,'retopo');doc=await io.readBinary(bytes);
    warn('Retopology bakes diffuse color only. Inspect topology, projection and material response.');
  }
  report.removedTriangles=primitives(doc).reduce((total,p)=>total+repair(doc,p),0);
  if(opt.body||opt.garment||opt.layers||opt.weightxfer||opt.transfer||opt.poses||opt.clearance!==undefined)wardrobe(doc);
  if(opt.uv)for(const p of primitives(doc))if(!p.getAttribute('TEXCOORD_0'))unwrap(doc,p);
  if(opt.coverage){
    const positions=[],indices=[];
    for(const p of primitives(doc)){
      const offset=positions.length/3;
      for(const i of p.getIndices().getArray())indices.push(i+offset);
      for(const value of elements(p.getAttribute('POSITION')))positions.push(value);
    }
    report.rearScalp=geometry('coverage',{positions,indices});
  }
  report.expected=analyze(doc);
  if(report.surface?.index)bindRegions(report.surface,doc.getRoot().listMaterials().map(m=>m.getName()));
  exportShaders(report.surface,opt.target,write);
  if(report.surface?.index && opt.target==='unreal'){
    report.surface.materials=doc.getRoot().listMaterials().map(m=>({
      name:m.getName(),base:m.getBaseColorFactor(),textured:!!m.getBaseColorTexture(),
      alpha:m.getAlphaMode(),metallic:m.getMetallicFactor()
    }));
    if(report.surface.materials.some(m=>m.textured||m.alpha!=='OPAQUE'))
      warn('Unreal keeps textured or transparent FBX materials in their imported shading model.');
  }
  const budget=Number(opt.budget);
  requireThat(Number.isInteger(budget)&&budget>0,'Invalid triangle budget');
  if(report.expected.triangles>budget)warn('Triangle count exceeds budget. Generate and review optional LODs.');
  if(report.expected.missingUV)warn('Missing UVs. Use --uv if needed.');
  await doc.transform(prune({propertyTypes:[PropertyType.ACCESSOR],keepAttributes:true}),
      reorder({encoder:MeshoptEncoder,target:'performance'}));
  const base=await emit(doc,'Character.glb');
  if(opt.lod)for(const ratio of new Set(opt.lod.split(',').map(Number))){
    requireThat(ratio>0&&ratio<1,'LOD fractions must be between 0 and 1');
    const lod=await io.readBinary(base);
    await lod.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio,error:.01,lockBorder:true}));
    await emit(lod,'LOD-'+ratio+'.glb');
  }
  if(opt.target==='vrm'){
    requireThat(opt.meta,'Supply your own --meta VRM metadata JSON');
    const vrm=exportVRM(base,JSON.parse(readFileSync(opt.meta,'utf8')));
    await validate(vrm,'Character.vrm');write('Character.vrm',vrm);
    report.delivery='Character.vrm';
  }else if(['blender','unreal','unity','mixamo'].includes(opt.target)){
    const suffix={blender:'blend',mixamo:'obj'}[opt.target]??'fbx';
    report.delivery='Character_'+opt.target+'.'+suffix;
    blender(opt.target,join(dir,'Character.glb'),join(dir,report.delivery));
  }else report.delivery='Character.glb';
  report.deliverySha256=hash(readFileSync(join(dir,report.delivery)));
  requireThat(hash(readFileSync(source))===report.sha256,'Source changed while processing');
  report.status='ok';
}
try{await run()}catch(e){report.error=e.message;console.error(e.stack);process.exitCode=1}
finally{write('Report.json',json(report));console.log(join(dir,'Report.json'))}
