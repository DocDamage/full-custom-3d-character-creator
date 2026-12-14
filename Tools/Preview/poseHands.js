import {Matrix4,Quaternion,Vector3} from 'three';
import keys from './handKeys.json' with {type:'json'};

// Convert avatar-space pose keys to parent-relative bone transforms once per
// edit. During playback, leave animation control of the wrists and arms intact.
export function poseHands(skin,profile){
  const {bones,boneInverses}=skin.skeleton;
  const targets=new Map();
  const snapshots=new Map();
  const entries=keys[profile].map(({name,q,offset})=>{
    const index=bones.findIndex(b=>b.name===name);
    if(index<0)return null;
    const bone=bones[index],parent=bones.indexOf(bone.parent);
    if(parent<0)return null;
    return {bone,parent,left:name.endsWith('_L'),q:new Quaternion(...q).normalize(),
      offset:new Vector3(...offset),bind:boneInverses[index].clone().invert()};
  }).filter(Boolean);
  const apply=()=>{
    for(const [bone,pose] of targets)pose.decompose(bone.position,bone.quaternion,bone.scale);
  };
  function fit(size,right,left){
    const value=Math.abs(size??0),amount=(value+3*value**3)*.25;
    const scale=1+(size<0?-.72:2.45)*amount;
    const world=new Map(),inverse=skin.bindMatrix.clone().invert();
    targets.clear();
    for(const entry of entries){
      const {bone,parent,q,offset,bind}=entry;
      const marker=entry.left?left:right;
      if(!marker){
        const prior=snapshots.get(bone);
        if(prior){
          prior.decompose(bone.position,bone.quaternion,bone.scale);
          snapshots.delete(bone);
        }
        continue;
      }
      if(!snapshots.has(bone))snapshots.set(bone,new Matrix4().compose(bone.position,bone.quaternion,bone.scale));
      const translation=marker.clone().sub(marker.clone().applyQuaternion(q)).addScaledVector(offset,scale);
      const posed=new Matrix4().makeRotationFromQuaternion(q).setPosition(translation)
        .premultiply(skin.bindMatrix).multiply(inverse).multiply(bind);
      const parentInverse=world.get(bones[parent])?.clone().invert()??boneInverses[parent];
      world.set(bone,posed);
      targets.set(bone,new Matrix4().multiplyMatrices(parentInverse,posed));
    }
    apply();
  }
  return {fit,apply};
}
