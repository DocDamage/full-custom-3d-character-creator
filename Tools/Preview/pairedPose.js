// Two contact frames in character space. Keep the authored animation intact
// between evaluations, including when scrubbing or exporting from a paused frame.
import {AnimationMixer,Quaternion,QuaternionKeyframeTrack,Vector3} from 'three'
const v=()=>new Vector3(),q=()=>new Quaternion()
const point=bone=>bone.getWorldPosition(v())
const rotation=bone=>bone.getWorldQuaternion(q())
function orient(bone,world){
  bone.quaternion.copy(rotation(bone.parent).invert().multiply(world)).normalize()
}
function aim(bone,end,dest){
  const start=point(bone)
  const turn=q().setFromUnitVectors(point(end).sub(start).normalize(),dest.clone().sub(start).normalize())
  orient(bone,turn.multiply(rotation(bone)))
}
function solve(arm,target,frame,torso){
  const {upper,lower,wrist,offset,align,sign}=arm
  const wristQ=frame.clone().multiply(align)
  const dest=target.clone().sub(offset.clone().multiplyScalar(arm.scale).applyQuaternion(wristQ))
  const a=point(upper),b=point(lower),c=point(wrist)
  const u=a.distanceTo(b),l=b.distanceTo(c)
  const axis=dest.clone().sub(a),reach=axis.length()
  axis.normalize()
  const d=Math.max(Math.abs(u-l)+.001,Math.min(reach,u+l-.001))
  const along=(d*d+u*u-l*l)/(2*d)
  const pole=v().set(sign*.83,-1,-.36).applyQuaternion(torso)
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  const elbow=a.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,u*u-along*along)))
  aim(upper,lower,elbow)
  aim(lower,wrist,a.addScaledVector(axis,d))
  orient(wrist,wristQ)
  return Math.abs(reach-d)
}
export function pairedPose(scene,sk){
  const bone=name=>sk.getBoneByName(name)
  const bind=b=>sk.boneInverses[sk.bones.indexOf(b)].clone().invert()
  const spine=bone('spine01'),inverse=q().setFromRotationMatrix(bind(spine)).invert()
  const arms=['R','L'].map((id,i)=>{
    const wrist=bone('wrist_'+id)
    return {upper:bone('upperarm01_'+id),lower:bone('lowerarm01_'+id),wrist,
      sign:i?1:-1,rest:bind(wrist),align:q(),offset:v()}
  })
  const joints=arms.flatMap(a=>[a.upper,a.lower,a.wrist])
  const saved=joints.map(q)
  let applied=false,distance=0,error=0
  function reset(){
    if(applied)joints.forEach((b,i)=>b.quaternion.copy(saved[i]))
    applied=false
  }
  function configure(right,left,span){
    reset()
    distance=span||0
    if(!distance)return
    arms.forEach((arm,i)=>{
      const frame=i?left:right
      const bindQ=q().setFromRotationMatrix(arm.rest).normalize()
      arm.offset.copy(frame.position).sub(v().setFromMatrixPosition(arm.rest)).applyQuaternion(bindQ.clone().invert())
      arm.align.copy(frame.quaternion).invert().multiply(bindQ)
    })
  }
  function update(){
    reset()
    if(!distance)return
    joints.forEach((b,i)=>saved[i].copy(b.quaternion))
    applied=true
    const torso=rotation(spine).multiply(inverse).normalize()
    // Bias the silhouette off the face in the front camera.
    const frame=torso.clone().multiply(q().setFromAxisAngle(v().set(0,0,1),.39))
      .multiply(q().setFromAxisAngle(v().set(1,0,0),.24))
    const scale=scene.getWorldScale(v()).x
    const middle=point(arms[0].upper).lerp(point(arms[1].upper),.5)
    const height=point(arms[0].upper).distanceTo(point(arms[1].upper))
    const aimPoint=middle.add(v().set(0,-.56*height,1.16*height).applyQuaternion(torso))
    const half=v().set(0,distance*scale*.5,0).applyQuaternion(frame)
    error=0
    for(const arm of arms){
      arm.scale=scale
      error=Math.max(error,solve(arm,aimPoint.clone().addScaledVector(half,arm.sign),frame,torso)/scale)
    }
  }
  function contacts(){
    return arms.map(arm=>arm.wrist.localToWorld(arm.offset.clone()))
  }
  function copyPose(byName){
    if(!distance)return
    update()
    try{
      joints.forEach((joint,i)=>{
        const out=byName.get(joint.name).bone
        out.quaternion.multiply(saved[i].clone().invert()).multiply(joint.quaternion).normalize()
      })
    }finally{reset()}
  }
  function bake(clip){
    if(!distance)return clip
    reset()
    const mixer=new AnimationMixer(scene),action=mixer.clipAction(clip).play()
    const times=[],samples=joints.map(()=>[]),steps=Math.ceil(clip.duration*60)
    try{
      for(let i=0;i<=steps;i++){
        reset()
        const t=clip.duration*i/steps
        times.push(t)
        action.time=Math.min(t,clip.duration-1e-7)
        mixer.update(0)
        update()
        joints.forEach((b,k)=>samples[k].push(...b.quaternion.toArray()))
      }
    }finally{
      reset();mixer.stopAllAction();mixer.uncacheRoot(scene);scene.updateMatrixWorld(true)
    }
    const tracks=joints.map((b,i)=>new QuaternionKeyframeTrack(b.name+'.quaternion',times,samples[i]))
    const original=clip.tracks.filter(t=>!tracks.some(k=>k.name===t.name))
    return {...clip,tracks:[...original,...tracks]}
  }
  return {configure,reset,update,contacts,bake,copyPose,get active(){return !!distance},get gap(){return distance},get error(){return error}}
}
