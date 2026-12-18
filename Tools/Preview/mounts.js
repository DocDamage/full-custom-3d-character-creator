import {pairedPose} from './pairedPose.js';
import {handFit,section} from './handFit.js';
import {buildHorns} from './beastmodels.js';
import {articulatedTail,tickAccessory} from './motion.js';
import {buildProp} from './propmodels.js';
import {outfitFitter} from './fitting.js';
import {layers,suitAt,props,covered} from './wire.js';
import {Box3,MathUtils,Vector3,Group} from 'three';
import palmLandmarks from './palm.json' with {type:'json'};
import {rosette} from './rosette.js';
import {showRosette} from './surface.js';
import {poseHands} from './poseHands.js';
const clamp=MathUtils.clamp;
export function mountVault(g,profile,env,skin,scalp,spine,ops){
  const {socket,part,anchor,pair}=ops,male=profile==='Male',m=male?1.08:1;
  const pelvis=socket(skin,'spine05'),hand=socket(skin,'wrist_R');
  const mounts=[pelvis,socket(skin,'upperleg01_R'),spine,socket(skin,'clavicle_R')];
  const outfit=outfitFitter(g,profile,env),horns=part(scalp,env),tail=part(pelvis,env),gear={};
  const shield=part(socket(skin,'wrist_L'),env),hands=poseHands(skin,profile);
  const slots=[horns,tail,outfit,shield];
  for(const k of props){
    gear[k]=part(k==='Prop'?hand:['Quiver','Harness'].includes(k)?spine:pelvis,env);
    slots.push(gear[k])
  }
  const seatY=male?92:83,seatZ=male?-11.2:-10;
  const grip=handFit(skin,anchor),seat=anchor(g.parts.find(p=>p.material.name==='SkinCovered')??skin,0,seatY,seatZ);
  const palm=palmLandmarks[profile];
  const leftDelta=anchor(skin,-palm.sample[0],palm.sample[1],palm.sample[2]);
  const waist=pair(skin,14,male?105:96,4),waistBack=anchor(skin,0,male?105:96,male?-7:-3);
  const belly=anchor(skin,0,male?105:96,14);
  const left=handFit(skin,anchor,'L'),proxy=new Group(),pose=pairedPose(g.scene,skin.skeleton);
  let brush,held,stamp=-1;
  const pos=skin.geometry.attributes.position;
  function release(){
    outfit.release();pose.reset();
    const valid=stamp===pos.version;
    left.release(valid);grip.release(valid);stamp=-1
  }
  function contact(){
    if(pose.active){
      const [a,b]=pose.contacts();
      return g.scene.worldToLocal(a.lerp(b,.5))
    }
    return held?g.scene.worldToLocal(held.getWorldPosition(new Vector3())):new Vector3(male?-51:-44,male?101:92,male?29:22)
  }
  function poseBounds(box){
    if(!pose.active)return;
    pose.update();
    try{
      held.updateWorldMatrix(true,true);
      const inv=g.scene.matrixWorld.clone().invert();
      held.traverse(m=>{
        if(m.isMesh)box.union(m.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld)))
      })
    }finally{pose.reset()}
  }
  function fit(s,head,shoulders,rear,depth,torsoZ,options){
    const ids=layers.map((_,i)=>suitAt(s,i)),x=s.extra;
    release();
    // The preview shield takes the left hand: pose its fingers from the baked
    // keys and keep the right hand on the mesh grip fitted by handFit.
    const shown=shield.replace(showRosette?'Rosette':'',rosette);
    if(shown)shown.position.set(-palm.center[0],palm.center[1],palm.center[2]).add(leftDelta());
    hands.fit(s.v.HandSize,null,shown?.position);
    held=gear.Prop.replace(x.Prop,()=>buildProp(x.Prop));
    grip.fit(held);
    const sign=held&&options.paired&&!shown&&section(held).support;
    if(sign){
      proxy.name=held.name;left.fit(proxy)
    }
    pose.configure(held,proxy,sign?sign*9.1*held.userData.contact.size:0);
    stamp=pos.version;
    outfit.fit(ids,options);
    const horn=horns.replace(covered(s)?'':x.Horns,()=>buildHorns(x.Horns));
    let camera=1;
    if(horn){
      horn.position.copy(head.position);horn.scale.copy(head.scale);
      const bounds=new Box3();
      // Ignore scene posture. A local extent determines face zoom.
      bounds.makeEmpty();horn.traverse(p=>{if(p.isMesh)bounds.union(p.geometry.boundingBox)});
      camera=Math.max(1,(bounds.max.y+3)/17,Math.max(-bounds.min.x,bounds.max.x)/16)
    }
    brush=tail.replace(x.Tail,()=>articulatedTail(x.Tail));
    if(brush){
      brush.position.set(0,seatY,seatZ-(ids[5]?3.1:0)).add(seat());
      brush.scale.setScalar(m)
    }
    const waistFit=waist(),dy=waistFit.delta.y;
    const radius=clamp(1+(belly().z-waistBack().z)/20,.46,2.1);
    const layer=ids[2]||s.armor.Chest?1.18:1,belt=ids[5]||s.armor.Belt?1.18:1;
    for(const k of props){
      if(k==='Prop')continue;
      const code=x[k],p=gear[k].replace(code,()=>buildProp(code));
      if(!p)continue;
      if(k==='GearBelt'){
        const b=(male?1.18:1.12)*belt;
        p.position.set(0,male?105:96,4).add(waistFit.delta);
        p.scale.set(b*waistFit.width,m,b*radius)
      }else if(k==='Quiver'){
        p.position.set(-9,male?124:114,-15-(s.cloak?8:layer>1?4:0)).add(rear);p.rotation.z=.32
      }else if(k==='Harness'){
        p.position.set(0,(male?126:114)+shoulders.delta.y,4+torsoZ);
        p.scale.set((male?1.15:1.03)*shoulders.width*layer,m,1.33*depth*layer)
      }else if(k==='Pouch'){
        const edit=s.render?.tweaks?.Studio??{},mount=edit.PouchMount??0;
        if(p.parent!==mounts[mount])mounts[mount].add(p);
        p.position.set((male?-18:-16)*waistFit.width*belt,(male?99:89)+dy,10*radius*belt)
        if(mount===1)p.position.set(male?-17:-15,(male?76:68)+dy,7);
        if(mount===2)p.position.set(-7,male?121:111,layer>1?-18:-15).add(rear);
        if(mount===3)p.position.set(male?-16:-14,(male?139:127)+shoulders.delta.y,layer>1?16:13);
        const value=k=>(edit[k]??50)-50;
        p.position.x+=.4*value('PouchX');p.position.y+=.4*value('PouchY');p.position.z+=.4*value('PouchZ');
        p.rotation.y=(mount===2?Math.PI:0)+.02*Math.PI*value('PouchYaw');
        p.scale.setScalar(1+.015*value('PouchSize'))
      }else{
        p.position.set((male?21:19)*waistFit.width*belt,(male?78:68)+dy,7*radius);p.rotation.z=-.2
      }
    }
    return camera
  }
  function tick(dt,motion,seek,cloak,cloth){
    hands.apply();
    outfit.tick(dt,motion,seek,cloak,cloth);
    return tickAccessory(brush,dt,motion,seek)
  }
  return {fit,tick,slots,contact,release,pose,poseBounds,get adjusted(){return outfit.adjusted},get stats(){return outfit.stats}}
}
