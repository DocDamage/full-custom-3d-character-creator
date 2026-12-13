import {pairedPose} from './pairedPose.js';
import {handFit,section} from './handFit.js';
import {buildHorns} from './beastmodels.js';
import {articulatedTail,tickAccessory} from './motion.js';
import {buildProp} from './propmodels.js';
import {outfitFitter} from './fitting.js';
import {layers,suitAt,props,covered} from './wire.js';
import {Box3,MathUtils,Vector3,Group} from 'three';
const clamp=MathUtils.clamp;
export function mountVault(g,profile,env,skin,scalp,spine,ops){
  const {socket,part,anchor,pair}=ops,male=profile==='Male',m=male?1.08:1;
  const pelvis=socket(skin,'spine05'),hand=socket(skin,'wrist_R');
  const outfit=outfitFitter(g,profile,env),horns=part(scalp,env),tail=part(pelvis,env),gear={};
  const slots=[horns,tail,outfit];
  for(const k of props){
    gear[k]=part(k==='Prop'?hand:['Quiver','Harness'].includes(k)?spine:pelvis,env);
    slots.push(gear[k])
  }
  const seatY=male?92:83,seatZ=male?-11.2:-10;
  const grip=handFit(skin,anchor),seat=anchor(g.parts.find(p=>p.material.name==='SkinCovered')??skin,0,seatY,seatZ);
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
    held=gear.Prop.replace(x.Prop,()=>buildProp(x.Prop));
    grip.fit(held);
    const sign=held&&options.paired&&section(held).support;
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
        p.position.set((male?-18:-16)*waistFit.width*belt,(male?99:89)+dy,10*radius*belt)
      }else{
        p.position.set((male?21:19)*waistFit.width*belt,(male?78:68)+dy,7*radius);p.rotation.z=-.2
      }
    }
    return camera
  }
  function tick(dt,motion,seek,cloak,cloth){
    outfit.tick(dt,motion,seek,cloak,cloth);
    return tickAccessory(brush,dt,motion,seek)
  }
  return {fit,tick,slots,contact,release,pose,poseBounds,get adjusted(){return outfit.adjusted},get stats(){return outfit.stats}}
}
