// The equipped cape's pleats, lining and trim ride one shared cloth
// cage. Work in unscaled character centimetres, before the final stature scale.
// The cage samples live skinned targets. Only its displacement goes back into
// the shaped vertex buffers, so the original bone weights still pose the cape.
import {Vector3} from 'three';

const cols=9, rows=13, top=.84;
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const vec=()=>new Vector3();

// Invert the drape pattern from dawn_mantle.py in the neutral pose. This also
// gives coincident vertices on different UV charts the same cage coordinates.
function pattern(x,y){
  let t=0,u=0;
  for(let i=0;i<5;i++){
    t=clamp((y-12.4-9.1*Math.abs(u)**1.55)/(70.34-7.2*Math.abs(u)**1.55),0,1);
    const width=t<.24?21.2-3.1*t/.24:t<.57?18.1-3.45*(t-.24)/.33:
      t<.84?14.65-2.28*(t-.57)/.27:12.37-2.73*(t-.84)/.16;
    u=clamp(x/width,-1,1)
  }
  return [(1+u)*.5*(cols-1),Math.max(0,1-t/top)*(rows-1)]
}

// Invert the floor-length train in evening.py. It has a scalloped hem
// and a narrower shoulder break than the embroidered Dawnwarden mantle.
function trainPattern(x,y){
  let t=clamp((y-1.67)/81.6,0,1),u=0;
  for(let i=0;i<5;i++){
    const width=t<.22?22-2.4*t/.22:t<.54?19.6-3.7*(t-.22)/.32:
      t<.78?15.9-2.2*(t-.54)/.24:t<.95?13.7-.75*(t-.78)/.17:12.95-3.67*(t-.95)/.05;
    u=clamp(x/width,-1,1);
    const hem=(.49+.53*Math.cos(5*Math.PI*u))*(1-t)**6;
    t=clamp((y-1.67-3.15*u*u-hem)/(81.6-1.17*u*u),0,1)
  }
  return [(1+u)*.5*(cols-1),Math.max(0,1-t/top)*(rows-1)]
}

// Keep one posterior surface sample per 4 cm cell on each moving layer.
// Skin these probes every frame so bent knees, greaves and shape edits push
// the simulated fabric back. The journal sits over the pinned yoke.
export function probes(parts){
  const out=[];
  for(const mesh of parts){
    if(!mesh.isSkinnedMesh||!(mesh.layer!==undefined|| (mesh.equipment?
      /^(Dawn|Samurai|Obsidian|Mirror)(Legs|Feet|Chest|Belt)$/.test(mesh.equipment):
      /^(Skin|Base|Trail|Day|Sport)/.test(mesh.material.name))))continue;
    if(!mesh.visible)continue;
    const a=mesh.geometry.attributes.position.array,cells=new Map();
    for(let k=0;k<a.length;k+=3){
      if(a[k+2]>2)continue;
      const key=Math.floor(a[k]/4)*4096+Math.floor(a[k+1]/4);
      const old=cells.get(key);
      if(old===undefined||a[k+2]<a[old+2])cells.set(key,k)
    }
    for(const k of cells.values())out.push({mesh,k,a,point:vec()})
  }
  return out
}

export function createCape(group){
  const solvers=[solver(group,'DawnCape',21.2,pattern),solver(group,'ObsidianCape',22,trainPattern)];
  return {
    reset(){for(const cloth of solvers)cloth.reset()},
    update(dt,motion,enabled){for(const cloth of solvers)cloth.update(dt,motion,enabled)}
  }
}

function solver(group,name,hemWidth,coordinates){
  const meshes=group.parts.filter(p=>p.equipment===name);
  if(!meshes.length)return {reset(){},update(){}};
  const nodes=[],links=[],layers=[];
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const node={i,j,v:j/(rows-1),u:2*i/(cols-1)-1,weight:j?1:0,distance:Infinity,
      target:vec(),start:vec(),goal:vec(),p:vec(),prev:vec(),offset:vec(),tilt:vec()};
    const connect=(index,stiffness)=>{
      const other=nodes[index];
      if(j)links.push({a:other,b:node,stiffness:stiffness/(other.weight+1)})
    };
    if(i)connect(nodes.length-1,.82);
    if(j){
      connect(nodes.length-cols,1);
      if(i)connect(nodes.length-cols-1,.39);
      if(i<cols-1)connect(nodes.length-cols+1,.39)
    }
    nodes.push(node)
  }
  let unit=0;
  for(const m of meshes){
    const a=m.restPosition;
    for(let k=0;k<a.length;k+=3)unit=Math.max(unit,Math.abs(a[k])/hemWidth)
  }
  for(const mesh of meshes){
    const {position,normal}=mesh.geometry.attributes,base=mesh.restPosition;
    const layer={mesh,position,normal,xyz:position.array.slice(),norm:normal.array.slice(),points:[]};
    layers.push(layer);
    for(let k=0;k<base.length;k+=3){
      if(base[k+1]>unit*76)continue;
      const [x,y]=coordinates(base[k]/unit,base[k+1]/unit);
      const n=nodes[Math.round(x)+cols*Math.round(y)];
      const distance=(x-n.i)**2+(y-n.j)**2;
      if(distance<n.distance){
        n.distance=distance;n.layer=layer;n.k=k
      }
      if(!y)continue;
      const i=Math.min(cols-2,Math.floor(x)),j=Math.min(rows-2,Math.floor(y));
      const a=i+j*cols,u=x-i,v=y-j;
      layer.points.push({k,a,b:a+1,c:a+cols,d:a+cols+1,
        w0:(1-u)*(1-v),w1:u*(1-v),w2:(1-u)*v,w3:u*v})
    }
  }
  let active='',time=0,contacts=[],lastStep=0;
  function reset(){
    if(!active)return;
    for(const {position,normal,xyz,norm} of layers){
      position.array.set(xyz);normal.array.set(norm);
      position.needsUpdate=normal.needsUpdate=true
    }
    active='';time=lastStep=0;contacts=[]
  }
  const velocity=vec(),axis=vec(),dx=vec(),dy=vec(),bend=vec(),normalDir=vec();
  function step(h,alpha,walk){
    time+=h;
    const decay=Math.exp(-4.3*h)*(lastStep?h/lastStep:0);
    lastStep=h;
    for(const n of nodes){
      const {target,start,goal,p,prev,v,u}=n;
      target.lerpVectors(start,goal,alpha);
      if(!n.weight){p.copy(target);prev.copy(p);continue}
      velocity.subVectors(p,prev).multiplyScalar(decay);
      prev.copy(p);
      p.add(velocity);
      // The fitted, skinned silhouette supplies a soft bending/restoring force.
      // Gravity and air drag act on the free train, including in the idle loop.
      const phase=(walk?6.28:2.15)*time-2.7*v+u;
      const k=27+62*(1-v)**2;
      p.addScaledVector(axis.subVectors(target,p),k*h*h);
      p.x+=h*h*v*((walk?77:22)*Math.sin(phase)+17*Math.sin(1.45*time+u));
      p.y-=h*h*250;
      p.z-=h*h*v*((walk?340:86)+(walk?138:49)*Math.cos(phase)+29*Math.sin(4*time+3*u))
    }
    for(const l of links)l.length=l.a.target.distanceTo(l.b.target);
    for(let pass=0;pass<5;pass++){
      for(const {a,b,length,stiffness} of links){
        axis.subVectors(b.p,a.p);
        const f=stiffness*(1-length/Math.max(.0001,axis.length()));
        if(a.weight)a.p.addScaledVector(axis,f);
        b.p.addScaledVector(axis,-f)
      }
      for(const n of nodes)if(n.weight){
        const {p,target,v}=n;
        // Limit stretch when an extreme shape makes neighbouring cells very
        // different in size. Never carry the hem forward through a heel.
        axis.subVectors(p,target).clampLength(0,1+21*v);
        p.copy(target).add(axis);
        p.y=Math.max(1,p.y);
        p.z=Math.min(p.z,target.z+.25,n.limit)
      }
    }
  }

  function deform(){
    for(const n of nodes)n.offset.subVectors(n.p,n.goal);
    // Estimate the two surface slopes on the cage. Rotate the original normals
    // with the field instead of welding UV seams or smoothing the metal facets.
    for(let i=0;i<nodes.length;i++){
      const n=nodes[i],a=nodes[n.i?i-1:i],b=nodes[n.i<cols-1?i+1:i],
        c=nodes[n.j?i-cols:i],d=nodes[n.j<rows-1?i+cols:i];
      dx.subVectors(b.offset,a.offset).divideScalar(Math.max(1,b.goal.x-a.goal.x));
      dy.subVectors(c.offset,d.offset).divideScalar(Math.max(1,c.goal.y-d.goal.y));
      n.tilt.set(dy.z,-dx.z,.5*(dx.y-dy.x)).multiplyScalar(n.weight)
    }
    for(const {points,position,normal,xyz,norm} of layers){
      position.array.set(xyz);
      for(const {k,a,b,c,d,w0,w1,w2,w3} of points){
        axis.fromArray(xyz,k).addScaledVector(nodes[a].offset,w0).addScaledVector(nodes[b].offset,w1)
          .addScaledVector(nodes[c].offset,w2).addScaledVector(nodes[d].offset,w3).toArray(position.array,k);
        bend.copy(nodes[a].tilt).multiplyScalar(w0).addScaledVector(nodes[b].tilt,w1)
          .addScaledVector(nodes[c].tilt,w2).addScaledVector(nodes[d].tilt,w3);
        normalDir.fromArray(norm,k).add(axis.crossVectors(bend,normalDir)).normalize().toArray(normal.array,k)
      }
      position.needsUpdate=normal.needsUpdate=true
    }
  }

  function update(dt,motion,enabled=true){
    if(!enabled||!meshes[0].visible||!['Idle','Walk'].includes(motion))return reset();
    if(active!==motion||dt>.15||!Number.isFinite(dt))reset();
    if(!(dt>0&&dt<=.15))return;
    if(!active){
      for(const {xyz,norm,position,normal} of layers){
        xyz.set(position.array);norm.set(normal.array)
      }
      contacts=probes(group.parts.concat(group.layers||[]))
    }
    group.scene.updateMatrixWorld(true);
    for(const {mesh,k,a,point} of contacts)mesh.applyBoneTransform(k/3,point.fromArray(a,k));
    let restart=!active;
    for(const n of nodes){
      const {layer,k,goal,start}=n;
      start.copy(goal);
      layer.mesh.applyBoneTransform(k/3,goal.fromArray(layer.xyz,k));
      if(goal.distanceToSquared(start)>400)restart=true;
      n.limit=Infinity;
      if(!n.weight)continue;
      for(const {point} of contacts){
        const x=goal.x-point.x,y=goal.y-point.y,r2=x*x+y*y;
        // Rounded contact falloff avoids abrupt jumps as a knee moves across
        // a cell boundary. Outside 12 cm the probe has no influence.
        if(r2<144)n.limit=Math.min(n.limit,point.z-3.5+.002*Math.max(0,r2-30)**2)
      }
      n.limit=Math.max(goal.z-18*n.v,n.limit)
    }
    if(restart){
      time=lastStep=0;
      for(const n of nodes){n.start.copy(n.goal);n.p.copy(n.goal);n.prev.copy(n.goal)}
    }
    active=motion;
    const steps=Math.ceil(dt*120);
    for(let i=1;i<=steps;i++)step(dt/steps,i/steps,motion==='Walk');
    deform()
  }
  return {reset,update}
}
