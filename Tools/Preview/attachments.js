import * as T from 'three';
import {seatHair} from './scalp.js';
import {buildHair} from './hairmodels.js';
import {articulatedWings,setWingFold,tickAccessory} from './motion.js';
import {buildCloak} from './cloakmodels.js';
import {probes} from './cape.js';
import {mountVault} from './mounts.js';
import {catalog,isHood,covered} from './wire.js';

const clamp=T.MathUtils.clamp,rad=Math.PI/180;
function socket(mesh,name){
  const skeleton=mesh.skeleton,bone=skeleton.getBoneByName(name);
  const mount=new T.Group();
  mount.matrix.copy(skeleton.boneInverses[skeleton.bones.indexOf(bone)]).multiply(mesh.bindMatrix);
  mount.matrixAutoUpdate=false;bone.add(mount);return mount
}
// Track the displacement of a small patch instead of a single moving vertex.
function anchor(skin,x,y,z){
  const base=skin.restPosition,points=[];
  for(let i=0;i<base.length;i+=3){
    const d=(base[i]-x)**2+(base[i+1]-y)**2+(base[i+2]-z)**2;
    if(points.length===5&&d>=points[4].d)continue;
    points.push({d,i});points.sort((a,b)=>a.d-b.d);points.splice(5)
  }
  return ()=>{
    const a=skin.geometry.attributes.position.array,delta=new T.Vector3();
    for(const {i} of points){
      delta.x+=a[i]-base[i];delta.y+=a[i+1]-base[i+1];delta.z+=a[i+2]-base[i+2]
    }
    return delta.multiplyScalar(1/points.length)
  }
}
function pair(skin,x,y,z){
  const l=anchor(skin,-x,y,z),r=anchor(skin,x,y,z);
  return ()=>{const a=l(),b=r();return {width:clamp(1+(b.x-a.x)/(x*2),.28,3.6),delta:a.add(b).multiplyScalar(.5)}}
}
function part(parent,env){
  let key='',root=null,triangles=0;
  function replace(id,create){
    if(id===key)return root;
    if(root){
      const skeletons=new Set();
      root.traverse(p=>{
        if(!p.isMesh)return;
        if(p.isSkinnedMesh)skeletons.add(p.skeleton);
        p.geometry.dispose();p.material.dispose()
      });
      for(const rig of skeletons)rig.dispose();
      root.removeFromParent()
    }
    key=id;triangles=0;root=null;
    if(!id)return null;
    root=create();root.userData.labCode=id;parent.add(root);
    root.traverse(p=>{
      if(!p.isMesh)return;
      p.castShadow=p.receiveShadow=!p.material.transparent;
      if(p.material.isMeshStandardMaterial){p.material.envMap=env;p.material.envMapIntensity=.47}
      triangles+=p.geometry.index.count/3;p.geometry.computeBoundingBox()
    });
    return root
  }
  function wire(enabled){root?.traverse(p=>{if(p.isMesh)p.material.wireframe=enabled})}
  function bounds(box){
    if(!root)return;
    function visit(p,matrix){
      p.updateMatrix();const local=matrix.clone().multiply(p.matrix);
      if(p.isMesh)box.union(p.geometry.boundingBox.clone().applyMatrix4(local));
      for(const child of p.children)visit(child,local)
    }
    visit(root,new T.Matrix4())
  }
  return {replace,wire,bounds,get triangles(){return triangles}}
}
// A damped chain tracks each row of the train in local space. The collar is
// pinned. Integrate at bounded timesteps and always restore the authored rest pose.
function train(cloak,group){
  const buffers=[],rows=16;
  let length=1;
  cloak.traverse(m=>{if(m.isMesh){
    const p=m.geometry.attributes.position;
    length=Math.max(length,-m.geometry.boundingBox.min.y);
    buffers.push([p,p.array.slice()])
  }});
  const offsets=new Float32Array(rows+1),velocity=offsets.slice();
  const rowsPerCm=rows/Math.max(1,length-12);
  let active=false,contacts=[];
  const inverse=new T.Matrix4(),cols=24,limits=new Float32Array((rows+1)*cols);
  // Rasterise the moving back surface in the collar's coordinate system.
  // Share contact offsets along a row to avoid catches on individual probes.
  function project(){
    if(!active)contacts=probes(group.parts.concat(group.layers||[]));
    group.scene.updateMatrixWorld(true);
    inverse.copy(cloak.matrixWorld).invert();limits.fill(Infinity);
    for(const {mesh,k,a,point} of contacts){
      mesh.applyBoneTransform(k/3,point.fromArray(a,k));
      point.applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
      const x=point.x/4+cols/2,y=(-point.y-12)*rowsPerCm;
      for(let i=Math.max(0,Math.floor(y)-1);i<=Math.min(rows,Math.ceil(y)+1);i++){
        for(let j=Math.max(0,Math.floor(x)-1);j<=Math.min(cols-1,Math.ceil(x)+1);j++){
          const id=i*cols+j,d=(x-j)**2+(y-i)**2;
          limits[id]=Math.min(limits[id],point.z-1.7+.48*d*d)
        }
      }
    }
  }
  function push(x,y,z){
    const k=clamp(x/4+cols/2,0,cols-1),i=Math.min(cols-2,Math.floor(k)),j=Math.min(rows-1,Math.floor(y));
    const at=idx=>clamp(z-limits[idx],0,15);
    const row=r=>T.MathUtils.lerp(at(r*cols+i),at(r*cols+i+1),k-i);
    return T.MathUtils.lerp(row(j),row(j+1),y-j)*Math.min(1,y*.6)
  }
  return (dt,time,walk,enabled)=>{
    if(!enabled&&!active)return;
    if(enabled){
      project();
      const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
      for(let n=0;n<steps;n++)for(let i=1;i<=rows;i++){
        const t=i/rows;
        const gust=(walk?9:1.6)*(1+.49*Math.sin(time*(walk?5:2.3)-t*2.5));
        const a=96*(t*t*gust-offsets[i])+175*(offsets[i-1]-offsets[i])-12*velocity[i];
        velocity[i]+=h*a;offsets[i]+=velocity[i]*h
      }
    }else{offsets.fill(0);velocity.fill(0)}
    active=enabled;
    for(const [attr,rest] of buffers){
      const a=attr.array;
      a.set(rest);
      if(enabled)for(let i=0;i<a.length;i+=3){
        if(rest[i+1]>-12||rest[i+2]>1)continue;
        const t=clamp((-rest[i+1]-12)*rowsPerCm,0,rows),j=Math.min(rows-1,Math.floor(t));
        const dz=Math.max(push(rest[i],t,rest[i+2]),T.MathUtils.lerp(offsets[j],offsets[j+1],t-j));
        a[i]=rest[i]+dz*.24*Math.sin(time*3-t*.16);
        a[i+1]=rest[i+1]+dz*dz/(2*length);a[i+2]=rest[i+2]-dz
      }
      attr.needsUpdate=true
    }
  }
}
export function createStyles(g,profile){
  const skin=g.parts.find(p=>p.material.name==='Skin'),male=profile==='Male';
  const env=g.parts.find(p=>p.material.envMap)?.material.envMap;
  const scalp=socket(skin,'head'),spine=socket(skin,'spine01');
  const hair=part(scalp,env),cape=part(spine,env),wings=part(spine,env),all=[hair,cape,wings];
  const vault=mountVault(g,profile,env,skin,scalp,spine,{socket,part,anchor,pair});
  all.push(...vault.slots);
  const y=male?162.12:148.56,z=male?4.75:4.1,collar=male?143.7:132;
  const temple=pair(skin,male?7.3:6.8,y+3,z);
  const crown=anchor(skin,0,male?173.04:158.98,z);
  const shoulder=pair(skin,male?19:16.5,collar-1,2);
  const back=anchor(skin,0,collar-7,male?-8.7:-6.6);
  const chest=anchor(skin,0,collar-7,11);
  let mantle,flutter,wing,time=0,cameraScale=1,drop=0;
  const box=new T.Box3();
  function setWire(w){for(const p of all)p.wire(w)}
  function tick(dt,motion,cloth,seek){
    const moving=motion!=='Rest',walk=motion==='Walk';
    time=moving?(seek??time+dt):0;
    flutter?.(dt,time,walk,moving&&cloth);
    if(moving)g.cape?.update(dt,motion,cloth);
    const tailChanged=vault.tick(dt,motion,seek,mantle,cloth);
    return tickAccessory(wing,dt,motion,seek)||tailChanged
  }
  function fit(s,wire,options={}){
    const cut=s.hair&&!covered(s)&&s.cut;
    const h=hair.replace(cut&&cut+s.dye,()=>buildHair(cut,parseInt(catalog.styles.dyes[s.dye||'Chestnut'],16)));
    const c=cape.replace(s.cloak,()=>buildCloak(s.cloak));
    wing=wings.replace(s.wings,()=>articulatedWings(s.wings));
    if(mantle!==c){mantle=c;flutter=c?train(c,g):null}
    const {width,delta}=temple(),top=crown(),height=clamp(1+(top.y-delta.y)/(male?7.92:7.42),.28,3.6);
    cameraScale=1;drop=0;
    if(h){
      h.position.set(delta.x,y+delta.y-3*(height-1),z+delta.z);
      h.scale.set((male?1.068:1)*width,(male?1.055:1)*height,(male?1.059:1)*(.42*width+.58*height));
      seatHair(h,skin,profile);
      const geo=h.children[0].geometry.boundingBox;
      const tail=Math.max(0,-geo.min.y-12);
      drop=Math.min(12,tail*.4);
      cameraScale=Math.max(1.12,(geo.max.y-geo.min.y+10)/33,geo.max.x/13)
    }
    const shoulders=shoulder(),rear=back(),front=chest(),suit=!!(s.armor.Chest||s.extra.Layer3);
    const depth=clamp(1+(front.z-rear.z)/18,.75,2.25),torsoZ=(rear.z+front.z)*.5;
    const head={position:new T.Vector3(delta.x,y+delta.y-3*(height-1),z+delta.z),
      scale:new T.Vector3((male?1.068:1)*width,(male?1.055:1)*height,(male?1.059:1)*(.42*width+.58*height))};
    cameraScale=Math.max(cameraScale,vault.fit(s,head,shoulders,rear,depth,torsoZ,options));
    if(c){
      c.position.set(0,collar+shoulders.delta.y+(suit?1.2:0),(male?3.65:4)+torsoZ);
      const hood=isHood(s);
      c.scale.set((male?1.15:1)*Math.max(hood?width*.84:.79,shoulders.width)*(suit?1.1:1),
        (male?1.086:1)*clamp(1+shoulders.delta.y/collar,.64,1.62),
        (male?1.17:1)*Math.max(hood?height*.86:.75,depth)*(suit?1.15:1))
    }
    if(wing){
      const layers=c||s.armor.Cape?8:suit?3.6:0;
      wing.position.set(0,(male?136:125)+rear.y,(male?-9:-7)+rear.z-layers);
      wing.scale.setScalar((male?1.09:1)*s.span/100);
      setWingFold(wing,s.fold*rad)
    }
    setWire(wire);tick(0,'Rest',false);box.makeEmpty();
    for(const p of all)p.bounds(box);
    vault.poseBounds(box)
  }
  return {fit,tick,setWire,box,get adjusted(){return vault.adjusted},get stats(){return vault.stats},pose:vault.pose,contact:vault.contact,release:vault.release,get cameraScale(){return cameraScale},get drop(){return drop},
    get triangles(){return all.reduce((n,p)=>n+p.triangles,0)}}
}
