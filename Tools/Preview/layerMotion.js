// A coarse contact cage for animated skinned layers. Each cell tracks an
// inner surface and a nearby garment point. Evaluate both using their own
// skin weights in the current pose. Only the loss of clearance is dynamic.
import {Vector3} from 'three'
const stride=512,plane=stride*stride,step=3
const key=(x,y,z)=>x+y*stride+z*plane
const vec=()=>new Vector3()
function sample(m,k,p,v){
  return m.applyBoneTransform(k/3,v.fromArray(p,k))
}
export function layerMotion(group,updated){
  const batches=[]
  const current=vec(),base=vec(),axis=vec()
  let live=false
  function reset(){
    if(!live)return
    for(const {fields,streams} of batches){
      for(const cell of fields.values())cell.delta.setScalar(0)
      for(const s of streams){
        if(s.pos.version!==s.stamp)continue
        s.pos.array.set(s.rest);s.pos.needsUpdate=true;updated(s.mesh,s.pos.version)
        s.stamp=s.pos.version
      }
    }
    live=false
  }
  function clear(){reset();batches.length=0}
  function register(meshes,body,inner){
    if(!meshes.length)return
    const fields=new Map(),streams=[]
    for(const m of meshes){
      if(!m.isSkinnedMesh)continue
      const pos=m.geometry.attributes.position,rest=pos.array.slice(),points=[]
      for(let k=0;k<rest.length;k+=3){
        const x=rest[k]/step,y=rest[k+1]/step,z=rest[k+2]/step
        const a=Math.round(x),b=Math.round(y),c=Math.round(z)
        const id=key(a,b,c),r=(a-x)**2+(b-y)**2+(c-z)**2
        let cell=fields.get(id)
        if(!cell)fields.set(id,cell={r:Infinity,delta:vec()})
        if(cell.r<=r)continue
        const skin=body.nearest(rest[k],rest[k+1],rest[k+2])
        if(!skin)continue
        const normal=vec().fromArray(skin.n,skin.i).normalize()
        const layer=inner?.nearest(rest[k],rest[k+1],rest[k+2])
        const obstacle=layer&&vec().fromArray(layer.p,layer.i).sub(base.fromArray(skin.p,skin.i)).dot(normal)>0?layer:skin
        const gap=vec().fromArray(rest,k).sub(base.fromArray(obstacle.p,obstacle.i)).dot(normal)
        if(gap>1.8||gap<-.5)continue
        Object.assign(cell,{m,k,rest,obstacle,normal,gap,r})
      }
      streams.push({mesh:m,pos,rest,points,stamp:pos.version})
    }
    // Interpolate the displacement across seams. Adjacent cells with no
    // contact attenuate the correction instead of extending it indefinitely.
    for(const {rest,points} of streams)for(let k=0;k<rest.length;k+=3){
      const x=rest[k]/step,y=rest[k+1]/step,z=rest[k+2]/step
      const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z)
      const weights=[]
      for(let i=0;i<8;i++){
        const u=i&1,v=i>>1&1,w=i>>2
        const cell=fields.get(key(a+u,b+v,c+w))
        if(!cell?.m)continue
        const t=(u?x-a:1-x+a)*(v?y-b:1-y+b)*(w?z-c:1-z+c)
        weights.push({v:cell.delta,t})
      }
      if(weights.length)points.push({k,weights})
    }
    if(streams.length)batches.push({fields,streams})
  }
  function tick(dt,mode,seek){
    if(mode==='Rest')return reset()
    if(!batches.length||(!dt&&seek===undefined))return
    group.scene.updateMatrixWorld(true)
    const decay=seek===undefined?Math.exp(-18*dt):0
    live=true
    for(const {fields,streams} of batches){
      for(const cell of fields.values()){
        if(!cell.m)continue
        const {m,k,rest,obstacle,normal,delta,gap}=cell
        const {mesh,p,i}=obstacle
        sample(m,k,rest,current)
        sample(mesh,i,p,base)
        axis.fromArray(p,i).add(normal)
        mesh.applyBoneTransform(i/3,axis).sub(base).normalize()
        const signed=current.sub(base).dot(axis)
        const depth=Math.max(0,Math.min(1.4,Math.min(.22,gap)-signed))
        // Immediate contact and a damped release avoid a visible pop.
        const amount=Math.max(delta.length()*decay,depth)
        delta.copy(normal).multiplyScalar(amount)
      }
      for(const stream of streams){
        const {pos,rest,points}=stream
        pos.array.set(rest)
        for(const {k,weights} of points){
          current.fromArray(rest,k)
          for(const {v,t} of weights)current.addScaledVector(v,t)
          current.toArray(pos.array,k)
        }
        pos.needsUpdate=true;updated(stream.mesh,pos.version);stream.stamp=pos.version
      }
    }
  }
  // Cap combined cage and triangle response relative to the fitted mesh.
  // The cap applies to the entire vector, including near-singular skin blends.
  function bound(){
    for(const {streams} of batches)for(const {pos,rest} of streams){
      const a=pos.array
      for(let i=0;i<a.length;i+=3){
        const x=a[i]-rest[i],y=a[i+1]-rest[i+1],z=a[i+2]-rest[i+2],d=x*x+y*y+z*z
        if(d>1.4**2){
          const s=1.4/Math.sqrt(d)
          a[i]=rest[i]+s*x;a[i+1]=rest[i+1]+s*y;a[i+2]=rest[i+2]+s*z
        }
      }
    }
  }
  return {register,tick,reset,clear,bound}
}
