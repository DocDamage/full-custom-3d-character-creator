// Bake a shared avatar attachment point from the unposed hand. Run after pack.py.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {strict as assert} from 'node:assert';

const project=resolve(import.meta.dirname,'../..');
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const add=(a,b,k=1)=>a.map((v,i)=>v+k*b[i]);
const diff=(a,b)=>add(a,b,-1);
const norm=v=>v.map(x=>x/Math.hypot(...v));
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const round=v=>v.map(x=>Number(x.toFixed(5)));
const native=([x,y,z])=>round([x,-z,y]);

async function sample(profile){
  const doc=await io.read(join(project,'Saved/CharacterLab/PreviewBuild',profile+'.glb'));
  const root=doc.getRoot();
  const joint=name=>root.listNodes().find(n=>n.getName()===name).getWorldTranslation();
  const wrist=joint('wrist_R'),a=joint('finger2_1_R'),b=joint('finger5_1_R');
  const along=diff(add(a,diff(b,a),.5),wrist);
  const normal=norm(cross(diff(a,b),along));
  const span=Math.hypot(...along);
  const front=add(add(wrist,along,.93),normal,.195*span);
  const body=root.listMeshes().find(m=>m.getName()==='Body');
  const skin=body.listPrimitives().find(p=>p.getMaterial().getName()==='Skin');
  const rest=skin.getAttribute('POSITION');
  const sample=round(front);
  // Same five nearest rest vertices as anchor() in the browser preview.
  const indices=Array.from({length:rest.getCount()},(_,i)=>i)
    .map(i=>[i,Math.hypot(...diff(rest.getElement(i,[]),sample))])
    .sort((l,r)=>l[1]-r[1]).slice(0,5).map(([i])=>i);
  const average=attr=>indices.reduce((s,i)=>add(s,attr.getElement(i,[]),1/indices.length),[0,0,0]);
  const surface=average(rest);
  assert.ok(Math.hypot(...diff(front,surface))<.75);
  const center=round(add(surface,normal,1)); // visual clearance, in centimeters
  const deltas={};
  skin.listTargets().forEach((t,i)=>{
    const attr=t.getAttribute('POSITION');
    if(!attr)return;
    const v=native(average(attr));
    if(v.some(x=>Math.abs(x)>=.0001))deltas[body.getExtras().targetNames[i]]=v;
  });
  assert.ok(deltas.HandSize&&deltas.ForearmLength);
  return {sample,center,deltas};
}

const f=await sample('Female'),m=await sample('Male');
const names=Array.from(new Set([...Object.keys(f.deltas),...Object.keys(m.deltas)])).sort();
const web=JSON.stringify({Female:{sample:f.sample,center:f.center},Male:{sample:m.sample,center:m.center}},null,2)+'\n';
const rows=['// Palm: generated from wrist and skin landmarks by Tools/GameReady/palm.mjs.',
  'static constexpr double FemalePalm[] = {'+native(f.center).join(', ')+'};',
  'static constexpr double MalePalm[] = {'+native(m.center).join(', ')+'};',
  'static constexpr FAnchorDelta PalmAnchor[] = {'];
for(const name of names){
  assert.match(name,/^[A-Za-z0-9_]+$/);
  rows.push('    {"'+name+'", '+[...f.deltas[name]??[0,0,0],...m.deltas[name]??[0,0,0]].join(', ')+'},');
}
rows.push('};');
const header=join(project,'Plugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Private/HccVaultAnchors.inl');
const original=readFileSync(header,'utf8');
const start=original.indexOf('// Palm:'),end=original.indexOf('};',original.indexOf('FAnchorDelta PalmAnchor[]',start));
assert.ok(start>=0&&end>start);
const result=original.slice(0,start)+rows.join(original.includes('\r\n')?'\r\n':'\n')+original.slice(end+2);
const dest=join(project,'Tools/Preview/palm.json');
if(process.argv.includes('--check')){
  assert.equal(readFileSync(dest,'utf8').replaceAll('\r\n','\n'),web);
  assert.equal(result,original);
}else{
  writeFileSync(dest,web);
  if(result!==original)writeFileSync(header,result);
}
console.log('Checked both palm surfaces and '+names.length+' active shape offsets');
