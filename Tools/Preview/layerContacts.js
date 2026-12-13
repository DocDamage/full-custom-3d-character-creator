// Centimetres in mesh bind space. Sample the signed distance to nearby
// surfaces on a common lattice so UV splits and separate trims stay together.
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
    const x1=p[i]+dx,y1=p[i+1]+dy,z1=p[i+2]+dz
    const hit=body.nearest(x1,y1,z1)
    if(hit){
      const {i:j,p:r,n}=hit
      const a=n[j],b=n[j+1],c=n[j+2]
      const signed=(x1-r[j])*a+(y1-r[j+1])*b+(z1-r[j+2])*c
      if(signed<0){
        const amount=Math.min(.55,.055-signed)
        dx+=a*amount;dy+=b*amount;dz+=c*amount
      }
    }
    if(dx*dx+dy*dy+dz*dz<.0001)return false
    const t=Math.min(1,1.25/Math.sqrt(dx*dx+dy*dy+dz*dz))
    out[i]=p[i]+dx*t;out[i+1]=p[i+1]+dy*t;out[i+2]=p[i+2]+dz*t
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
  const motion=layerMotion(group,(m,version)=>{if(saved.has(m))saved.get(m).version=version})
  function release(){
    motion.clear()
    for(const [m,{version,p,n}] of saved){
      const {position,normal}=m.geometry.attributes
      // An intervening morph evaluation already replaced both streams.
      if(position.version!==version)continue
      position.array.set(p);normal.array.set(n);normal.needsUpdate=true
      refresh(m)
    }
    saved.clear()
  }
  function solve(layers){
    release()
    const skins=group.parts.filter(m=>/^Skin(Covered)?$/.test(m.material.name))
    const clothes=group.parts.filter(m=>m.visible&&/^(Base|Trail|Day|Sport)/.test(m.material.name))
    const equipment=group.parts.filter(m=>m.visible&&m.equipment&&!/(Cape|BackGear)$/.test(m.equipment))
    const body=surface(),inner=surface()
    skins.forEach(body.add)
    let moved=0
    function project(batch,gap,over){
      if(!batch.length)return
      const shift=displacement(body,over?inner:null,gap)
      for(const m of batch){
        const {position,normal}=m.geometry.attributes
        const p=position.array.slice()
        let count=0
        for(let i=0;i<p.length;i+=3)if(shift(p,i,position.array))count++
        if(!count)continue
        saved.set(m,{version:position.version+1,p,n:normal.array.slice()})
        refresh(m).computeVertexNormals()
        moved+=count
      }
      motion.register(batch,body,over?inner:null)
      batch.forEach(inner.add)
    }
    // Project pieces from the inside out. Panels at the same depth must
    // never repel their own stitching or a matching piece of the same set.
    project(clothes,.09,false)
    const batch=(slots,ids)=>[...equipment.filter(m=>slots.includes(m.slot)),...layers.filter(m=>ids.includes(m.layer))]
    project(batch(['Legs','Chest'],[2,3,6,7]),.22,true)
    project(batch(['Head','Hands','Feet','Belt','Shoulders'],[0,1,4,5,8]),.32,true)
    return moved
  }
  return {solve,release,tick:motion.tick}
}
