// Run from the project root after installing Tools/Preview dependencies.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {Vector3,Quaternion,Group} from '../Tools/Preview/node_modules/three/build/three.module.js';
import {articulatedTail,articulatedWings,tickAccessory,accessorySettings,
  attachmentTracks,setWingFold,hasAttachmentMotion} from '../Tools/Preview/motion.js';

const wings=JSON.parse(readFileSync('SourceArt/Styles.json')).items.filter(d=>d.slot==='Wings');
const tails=JSON.parse(readFileSync('SourceArt/Beasts.json')).filter(d=>d.slot==='Tail');
assert.equal(wings.length,60);assert.equal(tails.length,30);
const root=new Group(), v=new Vector3(), p=new Vector3(), zero=new Quaternion();
root.position.set(3,81,-18);root.rotation.set(.13,.9,-.29);root.scale.setScalar(1.18);
const settings={mode:'Auto',speed:1,amount:1};
let total=0,bones=0,loops=0,delta=Infinity;
for(const {code,slot} of [...wings,...tails]){
  const wing=slot==='Wings',key=wing?'wing':'tail';
  const style=wing?articulatedWings(code):articulatedTail(code),parts=[],joints=[];
  root.add(style);
  if(wing)setWingFold(style,.27);
  style.traverse(node=>{
    if(node.isBone)joints.push(node);
    if(node.isSkinnedMesh)parts.push(node)
  });
  const names=new Set(joints.map(b=>b.name));
  assert.equal(names.size,joints.length);assert(joints.length>=4);bones+=joints.length;
  if(code==='TL-24')assert.equal(joints.length,63);
  if(code==='TL-30')assert.equal(joints.length,105);
  if(wing){
    assert.equal(joints.length,14);
    assert(!style.getObjectByName('Mount').children.some(n=>n.isSkinnedMesh))
  }
  function checkRest(){
    root.updateMatrixWorld(true);
    assert(joints.every(j=>j.quaternion.equals(zero)));
    for(const part of parts){
      const {position,skinIndex,skinWeight}=part.geometry.attributes;
      const n=part.skeleton.bones.length;
      for(let i=0;i<position.count;i++){
        assert(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-6);
        assert(skinIndex.getX(i)<n&&skinIndex.getY(i)<n);
        p.fromBufferAttribute(position,i);
        assert(part.getVertexPosition(i,v).distanceTo(p)<1e-4,code+' bind error at '+i)
      }
    }
  }
  checkRest();
  total+=parts.reduce((sum,m)=>sum+m.geometry.attributes.position.count,0);
  accessorySettings(key,settings);
  assert.equal(tickAccessory(style,.04,'Rest'),false);
  assert.equal(tickAccessory(style,.04,'Idle'),true);
  assert.equal(tickAccessory(style,.04,'Walk'),true);
  for(const mode of accessorySettings(key).modes.slice(2)){
    accessorySettings(key,{mode,speed:2,amount:1.5});
    let distance=0;
    for(let i=0;i<6;i++){
      assert(tickAccessory(style,.05,'Rest'));
      assert(joints.every(j=>Math.abs(j.quaternion.length()-1)<1e-6));
      assert(joints.filter(j=>j.quaternion.angleTo(zero)>1e-5).length>=3);
      if(wing){
        for(let j=0;j<7;j++){
          const a=joints[j].quaternion,b=joints[j+7].quaternion;
          assert(Math.abs(a.x-b.x)+Math.abs(a.y+b.y)+Math.abs(a.z+b.z)<1e-7)
        }
      }
      root.updateMatrixWorld(true);
      for(const part of parts){
        const {position}=part.geometry.attributes;
        for(let j=0;j<position.count;j+=13){
          p.fromBufferAttribute(position,j);
          distance=Math.max(distance,part.getVertexPosition(j,v).distanceTo(p))
        }
      }
    }
    assert(Number.isFinite(distance)&&distance>.7,code+' '+mode+' peak movement '+distance);
    delta=Math.min(delta,distance);
    const q=joints[0].quaternion.clone(),clip={name:'A_Male_Walk',duration:3.1};
    assert(hasAttachmentMotion({scene:root},clip.name));
    const tracks=attachmentTracks(root,clip);
    assert(q.equals(joints[0].quaternion),'sampling changed the live pose');
    assert.equal(tracks.length,joints.length);
    for(const track of tracks){
      assert(names.has(track.name.replace(/\.quaternion$/,'')));
      assert(track.validate()&&track.values.every(Number.isFinite));
      assert.deepEqual(track.values.slice(0,4),track.values.slice(-4));
      assert(Math.abs(track.times.at(-1)-clip.duration)<1e-6);
      loops++
    }
  }
  accessorySettings(key,{mode:'Still'});
  assert(tickAccessory(style,.04,'Walk'));
  assert(!tickAccessory(style,.04,'Walk'));
  assert(!hasAttachmentMotion(root));assert.equal(attachmentTracks(root,{name:'Idle',duration:3}).length,0);
  accessorySettings(key,{mode:'Auto',amount:0});
  assert(!tickAccessory(style,.04,'Walk'));
  accessorySettings(key,settings);
  tickAccessory(style,.04,'Idle');
  assert(tickAccessory(style,0,'Rest'));
  checkRest();root.remove(style)
}
// A mixed character can stop one slot without interrupting the other or
// changing the independent action when switching from Walk to Rest.
const pair=articulatedWings('FTH-05'),fan=articulatedTail('TL-30');
root.add(pair,fan);
accessorySettings('wing',{mode:'Flap',speed:1.5});
accessorySettings('tail',{mode:'Wag',speed:.85});
for(const body of ['Walk','Rest']){
  assert(tickAccessory(pair,.03,body));
  assert(tickAccessory(fan,.03,body));
  const names=attachmentTracks(root,{name:body,duration:3}).map(t=>t.name);
  assert.equal(new Set(names).size,119)
}
accessorySettings('wing',{mode:'Still'});
assert(tickAccessory(pair,.03,'Rest'));
assert(!tickAccessory(pair,.03,'Rest'));
assert(tickAccessory(fan,.03,'Rest'));
assert(attachmentTracks(root,{name:'Idle',duration:3}).every(t=>t.name.startsWith('CL_Tail_')));
console.log('PASS concurrent Flap and Wag in Walk and Rest, 119 distinct tracks and selective stopping.');
console.log('PASS 60 wing pairs and 30 tails, '+bones+' joints, '+total+' weighted vertices, '+loops+
 ' seamless tracks. Smallest sampled peak excursion '+delta.toFixed(2)+' cm. Neutral return, mirrored wing, mount, body and independent playback checks passed.')
