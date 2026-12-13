// Apply an additive shoulder correction after the animation mixer. Save and
// restore the uncorrected local quaternions, even on a paused or repeated frame.
import {Quaternion, Vector3} from 'three';
export function walkClearance(g){
  const sides=['L','R'].map((id,i)=>({
    bone:g.scene.getObjectByName('upperarm01_'+id),sign:i?-1:1,pose:new Quaternion()
  }));
  if(!sides.every(s=>s.bone?.isBone))throw Error('Missing arm joint');
  const axis=new Vector3(0,0,1),q=new Quaternion(),parent=new Quaternion();
  let applied=false,angle=0,suit=0;
  function reset(){
    if(applied)for(const {bone,pose} of sides)bone.quaternion.copy(pose);
    applied=false
  }
  function fit(w,scale,armored=false){
    // The chart widens the pelvis independently of the reach of the hands.
    // Ease the arms out up to 12 degrees for broad builds in the walk cycle.
    angle=Math.min(.21,scale*(w.Glutes*.115+w.HipSize*.14+w.ThighSize*.08+w.BuildHeavy*.10))
    // A hanging hand must also clear the full skirt during the idle cycle.
    // Arm and chest expansion are independent of the hip size selection.
    suit=armored?Math.min(.17,scale*Math.max((w.Glutes||0)*.28,
      (w.UpperArmSize||0)*.40,(w.BreastSize||0)*.115,(w.HipSize||0)*.27)):0;
  }
  function update(mode='Walk'){
    reset();
    const opening=mode==='Rest'?0:Math.max(suit,mode==='Walk'?angle:0);
    if(!(opening>0))return;
    for(const {bone,pose,sign} of sides){
      pose.copy(bone.quaternion);
      bone.parent.getWorldQuaternion(parent);
      q.setFromAxisAngle(axis,sign*opening).multiply(parent).premultiply(parent.invert());
      bone.quaternion.premultiply(q)
    }
    applied=true
  }
  return {reset,fit,update}
}
