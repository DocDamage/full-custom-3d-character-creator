// Run after pack.py with the directory holding Female.gz and Male.gz.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {importRig} from './vault_rig.mjs';
import {serialize} from './glb.mjs';
import {buildProp} from './propmodels.js';
import {buildTail,buildHorns} from './beastmodels.js';
import {design} from './fitting.js';
const root=new URL('../../',import.meta.url),dest=new URL('Content/Vault/',root);
mkdirSync(dest,{recursive:true});
const rows=['File,Code,Profile,Slot,Name,Collection,Anchor,Triangles,Reference'];
const catalog=['Forge','Formal','Beasts','Props'].flatMap(k=>JSON.parse(readFileSync(new URL('SourceArt/'+k+'.json',root))));
const rigs={};
for(const d of catalog){
  const suit=d.slot==='Suit';
  for(const profile of suit?(d.profile?[d.profile]:['Female','Male']):['']){
    const rig=suit?(rigs[profile]??=importRig(process.argv[2],profile)):null;
    d.anchor=({Horns:'head',Tail:'spine05',Prop:'wrist_R',Harness:'spine01',Quiver:'spine01',Suit:'root'})[d.slot]??'spine05';
    const obj=suit?design(d.code,profile):d.slot==='Horns'?buildHorns(d.code):d.slot==='Tail'?buildTail(d.code):buildProp(d.code);
    if(suit)obj.children.forEach((x,i)=>{assert(x.children.length);x.name='Layer'+(i+1)+' '+d.pieces[i]});
    const filename=d.code+(profile?'-'+profile:'')+'.glb';
    const {data,tri}=serialize(d,obj,rig);
    writeFileSync(new URL(filename,dest),data);
    const parsed=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
    let count=0;parsed.scene.traverse(p=>{
      if(!p.isMesh)return;
      count+=p.geometry.index.count/3;
      if(suit)assert(p.isSkinnedMesh&&p.skeleton.bones.length===rig.bones.length)
    });
    assert.equal(count,tri);
    rows.push([filename,d.code,profile||'Both',d.slot,d.name,d.group,d.anchor,tri,d.sheet+'.webp'].map(v=>JSON.stringify(v)).join(','));
    if(suit)console.log(filename,tri,data.length)
  }
}
assert.equal(rows.length,262);writeFileSync(new URL('Index.csv',dest),rows.join('\r\n')+'\r\n');
console.log('PASS exported & reloaded 261 GLBs including 39 skeletal outfits')
