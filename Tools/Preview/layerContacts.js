// Centimetres in mesh bind space. Sample the signed distance to nearby
// surfaces on a common lattice so UV splits and separate trims stay together.
import {meshContacts} from './meshContacts.js'
import {layerMotion} from './layerMotion.js'
const step=1.15,stride=1024,plane=stride*stride
const key=(x,y,z)=>x+stride*y+plane*z
const corners=[0,1,stride,stride+1,plane,plane+1,plane+stride,plane+stride+1]
function surface(){
  const grid=new Map(),cell=2.6
  function add(mesh){
    const {position,normal}=mesh.geometry.attributes
    const p=position.array,n=normal.array
    for(let i=0;i<p.length;i+=3){
      const id=key(Math.floor(p[i]/cell),Math.floor(p[i+1]/cell),Math.floor(p[i+2]/cell))
      let bucket=grid.get(id)
      if(!bucket)grid.set(id,bucket=[])
      bucket.push({mesh,i,p,n})
    }
  }
  function nearest(x,y,z){
    const start=key(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell))
    let best=cell*cell,hit
    for(let dz=-plane;dz<=plane;dz+=plane)for(let dy=-stride;dy<=stride;dy+=stride){
      const row=start+dz+dy
      for(let k=row-1;k<=row+1;k++){
        const bin=grid.get(k)
        if(!bin)continue
        for(const sample of bin){
          const {i,p}=sample,d=(x-p[i])**2+(y-p[i+1])**2+(z-p[i+2])**2
          if(d<best){best=d;hit=sample}
        }
      }
    }
    return hit
  }
  return {add,nearest}
}
function displacement(body,inner,gap){
  const cache=new Map(),zero=[0,0,0]
  function node(id,x,y,z){
    const prior=cache.get(id)
    if(prior)return prior
    const skin=body.nearest(x,y,z)
    let value=zero
    if(skin){
      const {i,p,n}=skin
      const a=n[i],b=n[i+1],c=n[i+2]
      const len=Math.hypot(a,b,c)||1
      const signed=(point,k)=>((x-point[k])*a+(y-point[k+1])*b+(z-point[k+2])*c)/len
      let depth=signed(p,i)
      const cloth=inner?.nearest(x,y,z)
      if(cloth){
        const d=signed(cloth.p,cloth.i)
        // Avoid using the opposite side of a thin limb as an obstacle.
        if(d>depth-1.8)depth=Math.min(depth,d)
      }
      if(depth<gap){
        const force=(gap-depth)/len
        value=[a*force,b*force,c*force]
      }
    }
    cache.set(id,value)
    return value
  }
  return (p,i,out)=>{
    const u=p[i]/step,v=p[i+1]/step,w=p[i+2]/step
    const x=Math.floor(u),y=Math.floor(v),z=Math.floor(w),base=key(x,y,z)
    let dx=0,dy=0,dz=0
    for(let k=0;k<8;k++){
      const a=k&1,b=k>>1&1,c=k>>2
      const scale=(a?u-x:1-u+x)*(b?v-y:1-v+y)*(c?w-z:1-w+z)
      const d=node(base+corners[k],(x+a)*step,(y+b)*step,(z+c)*step)
      dx+=d[0]*scale;dy+=d[1]*scale;dz+=d[2]*scale
    }
    // A coarse cell can straddle both sides of a narrow surface. Recheck
    // its actual vertex and correct any residual inward distance locally.
    for(let pass=0;pass<12;pass++){
      // Deeply embedded armor needs more clearance than flexible cloth.
      const limit=3.8
      const t=Math.min(1,limit/Math.sqrt(dx*dx+dy*dy+dz*dz))
      dx*=t;dy*=t;dz*=t
      const x1=p[i]+dx,y1=p[i+1]+dy,z1=p[i+2]+dz
      const hit=body.nearest(x1,y1,z1)
      if(!hit)break
      const {i:j,p:r,n}=hit
      const a=n[j],b=n[j+1],c=n[j+2]
      const signed=(x1-r[j])*a+(y1-r[j+1])*b+(z1-r[j+2])*c
      if(signed>=0||pass===11)break
      const amount=.065-signed
      dx+=a*amount;dy+=b*amount;dz+=c*amount
    }
    if(dx*dx+dy*dy+dz*dz<.0001)return false
    out[i]=p[i]+dx;out[i+1]=p[i+1]+dy;out[i+2]=p[i+2]+dz
    return true
  }
}
function refresh(mesh){
  const geo=mesh.detailLevels?.[0]??mesh.geometry
  geo.attributes.position.needsUpdate=true
  geo.computeBoundingBox();geo.computeBoundingSphere()
  return geo
}
export function layerContacts(group){
  const saved=new Map()
  let dynamic=null,activeCape,panels=[],full=false,stats={contacts:0,triangles:0}
  const motion=layerMotion(group,(m,version)=>{if(saved.has(m))saved.get(m).version=version})
  function release(){
    dynamic?.reset();dynamic=null;activeCape=null;panels=[];motion.clear()
    for(const [m,{version,p,n}] of saved){
      const {position,normal}=m.geometry.attributes
      // An intervening morph evaluation already replaced both streams.
      if(position.version!==version)continue
      position.array.set(p);normal.array.set(n);normal.needsUpdate=true
      refresh(m)
    }
    saved.clear()
  }
  function solve(layers,options={}){
    release()
    full=options.fullMesh!==false
    stats={contacts:0,triangles:0}
    const skins=group.parts.filter(m=>/^Skin(Covered)?$/.test(m.material.name))
    const clothes=group.parts.filter(m=>m.visible&&/^(Base|Trail|Day|Sport)/.test(m.material.name))
    const equipment=group.parts.filter(m=>m.visible&&m.equipment&&!/(Cape|BackGear)$/.test(m.equipment))
    const body=surface(),inner=surface(),garments=[]
    panels=skins.map(m=>[m,0])
    skins.forEach(body.add)
    let moved=0
    function project(batch,gap,level){
      if(!batch.length)return
      const shift=displacement(body,level>1?inner:null,gap)
      garments.push(batch)
      for(const m of batch)panels.push([m,level])
      for(const m of batch){
        const {position,normal}=m.geometry.attributes
        const p=position.array.slice()
        for(let i=0;i<p.length;i+=3)shift(p,i,position.array)
        saved.set(m,{version:position.version,p,n:normal.array.slice()})
      }
      batch.forEach(inner.add)
    }
    // First fit from the inside out. The triangle pass then handles folds
    // within a layer and contacts between layers, skipping welded seams.
    project(clothes,.09,1)
    const batch=(slots,ids)=>[...equipment.filter(m=>slots.includes(m.slot)),...layers.filter(m=>ids.includes(m.layer))]
    project(batch(['Legs','Chest'],[2,3,6,7]),.22,2)
    project(batch(['Head','Hands','Feet','Belt','Shoulders'],[0,1,4,5,8]),.32,3)
    // Keep the fitted side as a line-search anchor. A fold response near
    // the armpit can otherwise cross back into a different part of the body.
    if(full&&garments.length){
      for(const [m,state] of saved)state.anchor=m.geometry.attributes.position.array.slice()
      dynamic=meshContacts(panels,group.scene)
      stats={...dynamic.solve(),triangles:dynamic.triangles}
    }
    const underneath=surface()
    function constrain(state,a,k){
      const origin=state.anchor
      if(origin[k]===a[k]&&origin[k+1]===a[k+1]&&origin[k+2]===a[k+2])return
      for(let i=0;i<6;i++){
        const x=a[k],y=a[k+1],z=a[k+2]
        const hit=body.nearest(x,y,z)
        const distance=(x-state.p[k])**2+(y-state.p[k+1])**2+(z-state.p[k+2])**2
        if(distance<=3.8**2){
          if(!hit)return
          const {i:j,n,p}=hit
          if((x-p[j])*n[j]+(y-p[j+1])*n[j+1]+(z-p[j+2])*n[j+2]>=0)return
        }
        for(let c=k;c<k+3;c++)a[c]=i===5?origin[c]:(origin[c]+a[c])*.5
      }
    }
    for(const [level,meshes] of garments.entries()){
      for(const m of meshes){
        const state=saved.get(m),a=m.geometry.attributes.position.array
        for(let k=0;k<a.length;k+=3){
          if(a[k]===state.p[k]&&a[k+1]===state.p[k+1]&&a[k+2]===state.p[k+2])continue
          if(full)constrain(state,a,k)
          moved++
        }
        delete state.anchor
        refresh(m).computeVertexNormals()
        state.version=m.geometry.attributes.position.version
      }
      motion.register(meshes,body,level?underneath:null)
      meshes.forEach(underneath.add)
    }
    return moved
  }
  function tick(dt,mode,seek,cloak,cloth){
    motion.tick(dt,mode,seek)
    if(!full||mode==='Rest'||(!dt&&seek===undefined)){dynamic?.reset();return}
    const key=cloth?(cloak||true):null
    if(activeCape!==key||!dynamic){
      const entries=panels.slice()
      if(cloth){
        for(const m of group.parts)if(m.visible&&m.equipment?.endsWith('Cape'))entries.push([m,4])
        cloak?.traverse(m=>{if(m.isMesh)entries.push([m,4])})
      }
      activeCape=key
      dynamic?.reset()
      dynamic=meshContacts(entries,group.scene)
    }
    // These buffers were marked dirty by the animation and cloth steps.
    stats={...dynamic.solve({posed:true,passes:2,continuous:seek===undefined&&dt<=.06,background:seek===undefined}),triangles:dynamic.triangles}
    motion.bound()
  }
  return {solve,release,tick,get stats(){return stats}}
}
