// Accessory animation. Bind and animate in the sculpt's local centimetre frame.
// The parent socket, fit, fold, and the body animation stay outside this rig.
import * as T from 'three';
import {buildWings} from './wingmodels.js';
import {buildTail} from './beastmodels.js';

const {sin,cos,PI}=Math, tau=2*PI, pad=i=>String(i).padStart(2,'0');
const V=(...a)=>new T.Vector3(...a);
const preferences={
  wing:{mode:'Auto',speed:1,amount:1,modes:['Auto','Still','Glide','Flap','Flutter']},
  tail:{mode:'Auto',speed:1,amount:1,modes:['Auto','Still','Sway','Wag','Swim']}
};
const rigs=new WeakMap();

export function accessorySettings(slot,updates={}){
  const pref=preferences[slot];
  if(pref.modes.includes(updates.mode))pref.mode=updates.mode;
  if(Number.isFinite(updates.speed))pref.speed=T.MathUtils.clamp(updates.speed,.25,2);
  if(Number.isFinite(updates.amount))pref.amount=T.MathUtils.clamp(updates.amount,0,1.5);
  return {...pref,modes:pref.modes.slice()}
}

function chain(parent,rig,points,branch,side){
  const wing=rig.slot==='wing', n=points.length;
  const prefix=wing?'CL_Wing_'+(side<0?'L':'R')+'_':'CL_Tail_'+pad(branch)+'_';
  let previous=parent;
  for(let i=0;i<n;i++){
    const bone=new T.Bone();
    bone.position.copy(points[i]);
    if(i)bone.position.sub(points[i-1]);
    bone.name=prefix+pad(i);
    bone.userData.labJoint={slot:rig.slot,code:rig.code,branch,side,i,n};
    previous.add(bone);previous=bone;rig.bones.push(bone)
  }
}

// Linear blending over adjacent joints gives seamless motion across different
// materials with coincident vertices. No per-frame vertex copies or mesh rebuilds.
function bind(parent,rig,points,side,branchCount){
  const meshes=parent.children.filter(child=>child.isMesh);
  const first=rig.bones.length;
  points.forEach((axis,index)=>chain(parent,rig,axis,index,side));
  parent.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(rig.bones.slice(first)), n=points[0].length;
  const spans=points.map(axis=>axis.slice(1).map((v,i)=>v.clone().sub(axis[i])));
  const pos=V(),delta=V();
  for(const mesh of meshes){
    const geom=mesh.geometry,p=geom.attributes.position;
    const joints=new Uint16Array(p.count*4),weights=new Float32Array(p.count*4);
    // TL-24 and TL-30 emit a fixed vertex count per branch in a single bin.
    // Use that order so overlapping roots never get bound to the wrong fan.
    if(p.count%branchCount)throw Error('Accessory branch topology changed: '+rig.code);
    for(let v=0;v<p.count;v++){
      pos.fromBufferAttribute(p,v);
      const b=Math.floor(v*branchCount/p.count),axis=points[b];
      let along=0;
      if(side){
        along=T.MathUtils.clamp((pos.x*side-axis[0].x*side)/(axis[n-1].x*side-axis[0].x*side),0,1)*(n-1)
      }else{
        let distance=Infinity;
        for(let i=0;i<n-1;i++){
          const d=spans[b][i];
          delta.subVectors(pos,axis[i]);
          const u=T.MathUtils.clamp(delta.dot(d)/d.lengthSq(),0,1);
          const sq=delta.addScaledVector(d,-u).lengthSq();
          if(sq<distance){distance=sq;along=i+u}
        }
      }
      const j=Math.min(n-2,Math.floor(along)), f=along-j;
      joints[v*4]=b*n+j;joints[v*4+1]=b*n+j+1;
      weights[v*4]=1-f;weights[v*4+1]=f
    }
    geom.setAttribute('skinIndex',new T.BufferAttribute(joints,4));
    geom.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
    const part=new T.SkinnedMesh(geom,mesh.material);
    part.name=mesh.name;part.frustumCulled=false;
    part.bind(skeleton,new T.Matrix4());
    mesh.removeFromParent();parent.add(part)
  }
}

function register(root,slot){
  const rig={slot,code:root.name,bones:[],phase:0,active:false};
  rigs.set(root,rig);
  return rig
}

export function articulatedWings(code){
  const root=buildWings(code),rig=register(root,'wing');
  for(const side of [-1,1]){
    const panel=root.getObjectByName(side<0?'Left':'Right');
    const box=new T.Box3().setFromObject(panel),extent=Math.max(box.max.x,-box.min.x);
    const points=Array.from({length:7},(_,i)=>{
      const x=6+(.91*extent-6)*i/6;
      return V(side*x,0,-7-.16*x-.0015*x*x)
    });
    bind(panel,rig,[points],side,1)
  }
  return root
}

export function setWingFold(wing,angle){
  // Rotate around the two short axle pins on the mount, not the centre of
  // the spine. Preserve these as static parent transforms in a rigged export.
  for(const side of [-1,1]){
    const panel=wing.getObjectByName(side<0?'Left':'Right'),pivot=V(6*side,0,-7);
    panel.rotation.y=angle*side;
    panel.position.copy(pivot).sub(pivot.clone().applyQuaternion(panel.quaternion))
  }
  for(const bone of rigs.get(wing).bones)bone.userData.labJoint.fold=angle
}

export function articulatedTail(code){
  const guides=[],root=buildTail(code,guides),rig=register(root,'tail');
  const k=Number(code.slice(-2));
  const n=k===6?4:k===24?7:k===30?5:[9,13,23,26,29].includes(k)?15:10;
  const points=guides.map(guide=>Array.from({length:n},(_,i)=>guide(i/(n-1))));
  bind(root,rig,points,0,guides.length);
  return root
}

function resolve(slot,body){
  const {mode,amount,speed}=preferences[slot],wing=slot==='wing',auto=mode==='Auto';
  if(!amount||mode==='Still'||auto&&body==='Rest')return null;
  const walk=body==='Walk';
  const name=auto?(wing?walk?'Flap':'Glide':walk?'Wag':'Sway'):mode;
  const rate=auto?(walk?.96:.31):{Glide:.39,Flap:.89,Flutter:2.46,Sway:.42,Wag:1.22,Swim:.79}[name];
  return {name,amount:amount*(auto?(walk?.58:.70):1),hz:rate*speed}
}

// Joint rotations are relative to their parent. Motion travels from the
// shoulder through the wrist; distal joints lag on recovery. Left and right
// are reflected rotations in a right-handed frame. The clasp stays rigid.
const angles=new T.Euler();
function wingAngles(j,name,a,t){
  const {side,i,n,code,fold=0}=j, u=i/(n-1);
  const metal=code.startsWith('MECH'),insect=code.startsWith('INS');
  const flex=metal?.22:insect?.57:1;
  const glide=name==='Glide',flutter=name==='Flutter';
  const lift=(glide?.077:flutter?.16:.305)*a;
  const sweep=(glide?.05:flutter?.117:.178)*a;
  const phase=t-u*(metal?.47:flutter?1.5:2.35);
  const beat=sin(phase)+.13*sin(2*phase+.25);
  // Deep folds reduce the stroke and bias it toward opening.
  const stop=T.MathUtils.clamp(fold/1.27,0,1);
  let roll,yaw,pitch;
  if(!i){
    roll=lift*(.90-.48*stop)*beat;
    yaw=sweep*((.82-1.5*stop)+.75*cos(t));
    pitch=lift*.23*sin(t+.65)
  }else{
    const wrist=.41+.59*sin(PI*u);
    roll=lift*flex*wrist*(.21*beat-.105*cos(phase))*(1-.6*stop);
    yaw=sweep*flex*wrist*.135*(sin(phase+.88)-stop);
    pitch=lift*flex*wrist*.086*cos(phase)
  }
  return angles.set(pitch,side*yaw,side*roll,'YZX')
}

function tailAngles(j,name,a,t){
  const {i,n,branch,code}=j,k=Number(code.slice(-2)),u=i/(n-1);
  const fan=k===24||k===30, swim=name==='Swim',wag=name==='Wag';
  const lag=swim?6.14:wag?2.54:3.68;
  const phase=t-u*lag+(k===24?(branch-4)*.32:k===30?branch*.1:0);
  const wave=sin(phase)+.12*sin(2*phase-.37);
  const size=(fan?.54:k===6&&swim?.52:k===13?.51:k===23?.62:k===7||k===8?.82:1);
  const gain=a*size*(swim?1.92:wag?.86:.63);
  // Local curvature is distributed by arc length. Weighting the base
  // separately helps the short bob and the long coils keep a visible beat.
  const bend=gain*(i?(.91+.62*u)/(n-1):swim?.059:.171);
  const lateral=bend*wave;
  const rise=bend*(swim?.28:.21)*(1+sin(phase*2+.28));
  return angles.set(rise,-lateral,lateral*(k===8?.91:.43),'YXZ')
}

function pose(joint,motion,t,out){
  const curve=joint.slot==='wing'?wingAngles:tailAngles;
  return out.setFromEuler(curve(joint,motion.name,motion.amount,t))
}

// dt=0 + Rest is a neutral bind-pose request, also used by the exporter.
// Keep the phases across a refit, a change of body action, and a speed edit.
export function tickAccessory(root,dt,body,seek){
  const rig=rigs.get(root);
  if(!rig)return false;
  const motion=dt===0&&body==='Rest'?null:resolve(rig.slot,body);
  if(!motion){
    if(!rig.active)return false;
    rig.active=false;
    for(const bone of rig.bones)bone.quaternion.identity();
    return true
  }
  rig.active=true;rig.phase=(seek===undefined?rig.phase+dt*tau*motion.hz:seek*tau*motion.hz)%tau;
  for(const bone of rig.bones)pose(bone.userData.labJoint,motion,rig.phase,bone.quaternion);
  return true
}

const sceneRoot=group=>group.scene??group;
const action=name=>name.split('_').pop();
export function hasAttachmentMotion(group,clipName='Walk'){
  let active=false;
  sceneRoot(group).traverseVisible(node=>{
    const j=node.userData.labJoint;
    if(j?.i===0&&resolve(j.slot,action(clipName)))active=true
  });
  return active
}

// Sample exact preview curves without advancing the live rig. Choose a whole
// number of cycles so that a loop's last quaternion is exactly its first.
export function attachmentTracks(group,clip){
  const tracks=[],q=new T.Quaternion(),duration=clip.duration;
  if(!(duration>0))return tracks;
  const body=action(clip.name);
  sceneRoot(group).traverseVisible(node=>{
    const j=node.userData.labJoint;
    if(!j)return;
    const motion=resolve(j.slot,body);
    if(!motion)return;
    const cycles=Math.max(1,Math.round(duration*motion.hz));
    const count=Math.max(cycles*24,Math.ceil(duration*30)),times=[],keys=[];
    for(let i=0;i<=count;i++){
      times.push(duration*i/count);
      pose(j,motion,tau*cycles*(i%count)/count,q).toArray(keys,keys.length)
    }
    tracks.push(new T.QuaternionKeyframeTrack(node.name+'.quaternion',times,keys))
  });
  return tracks
}
