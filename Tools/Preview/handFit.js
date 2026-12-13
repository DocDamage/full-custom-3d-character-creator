// Rest-space contact for costume meshes. The resulting vertices are shared by
// every LOD, the live character and the exporter's copy of the fitted surface.
import {Vector3, Matrix4, Quaternion, MathUtils} from 'three'
const V=()=>new Vector3(), {clamp,smoothstep}=MathUtils
const sampleCache=new Map()
export const supportsPair=code=>!!sampleCache.get(code)?.support
// Measure the visible cross-section closest to the artist's origin. Use
// triangle edges, since long uninterrupted surfaces may have no vertices here.
export function section(root){
  if(sampleCache.has(root.name))return sampleCache.get(root.name)
  const sample=level=>{
    const radii=[]
    root.traverse(m=>{
      if(!m.isMesh)return
      const p=m.geometry.attributes.position.array,idx=m.geometry.index.array
      for(let k=0;k<idx.length;k+=3)for(let n=0;n<3;n++){
        const a=3*idx[k+n],b=3*idx[k+(n+1)%3]
        if((p[a+1]>level)===(p[b+1]>level))continue
        const t=(level-p[a+1])/(p[b+1]-p[a+1])
        const r=Math.hypot(p[a]+(p[b]-p[a])*t,p[a+2]+(p[b+2]-p[a+2])*t)
        if(r>.45&&r<4.5)radii.push(r)
      }
    })
    radii.sort((a,b)=>a-b)
    return radii[Math.floor(radii.length*.57)]||0
  }
  const rings=[-2,0,2].map(sample)
  const radius=clamp([...rings].sort((a,b)=>a-b)[1]||1.9,1.1,3.35)
  // Only offer the paired pose on a continuous, similarly sized section.
  const support=[-1,1].find(sign=>[4,6,8,10,12].every(level=>{
    const r=sample(level*sign)
    return r>=radius*.67&&r<=radius*1.38
  }))||0
  const result={rings,radius,support}
  sampleCache.set(root.name,result)
  return result
}

export function handFit(skin,anchor,side='R'){
  const mirror=side==='L'?-1:1
  const sk=skin.skeleton, attrs=skin.geometry.attributes, pos=attrs.position,normal=attrs.normal
  const marker=name=>{
    const i=sk.bones.findIndex(b=>b.name===name+'_'+side)
    if(i<0)throw Error('Hand joint missing: '+name)
    const ref=V().setFromMatrixPosition(sk.boneInverses[i].clone().invert())
    const delta=anchor(skin,...ref.toArray())
    return ()=>delta().add(ref)
  }
  const wrist=marker('wrist')
  const bases=[1,2,3,4,5].map(i=>marker('finger'+i+'_1'))
  const tips=[1,2,3,4,5].map(i=>marker('finger'+i+'_3'))
  const fingers=sk.bones.map(b=>b.name.endsWith('_'+side)?Number(/^finger([1-5])_/.exec(b.name)?.[1]||0):0)
  const vertices=[]
  for(let i=0;i<pos.count;i++){
    let digit=0,weight=0,peak=0
    for(let k=0;k<4;k++){
      const id=fingers[attrs.skinIndex.getComponent(i,k)],w=attrs.skinWeight.getComponent(i,k)
      if(!id||!w)continue
      weight+=w
      if(w>peak){peak=w;digit=id}
    }
    if(weight>.001)vertices.push({i,digit:digit-1,weight,p:V(),n:V()})
  }
  let previous=-1
  function release(force=false){
    if(previous>=0&&(force||previous===pos.version)){
      for(const v of vertices){
        pos.setXYZ(v.i,v.p.x,v.p.y,v.p.z);normal.setXYZ(v.i,v.n.x,v.n.y,v.n.z)
      }
      pos.needsUpdate=normal.needsUpdate=true
    }
    previous=-1
  }
  function fit(root){
    release()
    if(!root)return
    const b=bases.map(f=>f()),tipsNow=tips.map(f=>f())
    const center=V().addVectors(b[2],b[3]).multiplyScalar(.5)
    const y=V().subVectors(b[1],b[4]).normalize()
    const x=V().crossVectors(y,V().subVectors(center,wrist())).normalize()
    const z=V().crossVectors(x,y).normalize()
    x.multiplyScalar(mirror)
    const size=clamp(b[1].distanceTo(b[4])/5.96,.28,3.1)
    const {radius}=section(root)
    const scale=clamp(1.73/radius,.62,1.24)*size
    const r=scale*radius
    root.scale.setScalar(scale)
    root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x.clone().multiplyScalar(mirror),y,z))
    root.position.copy(center).addScaledVector(x,r+.86*size).addScaledVector(z,.42*size)
    root.userData.contact={size,radius:r,center:center.toArray()}
    const relative=V()
    const axis=V(),delta=V(),target=V(),newNormal=V(),turn=new Quaternion()
    for(const v of vertices){
      const {i,digit:d,weight}=v
      v.p.fromBufferAttribute(pos,i);v.n.fromBufferAttribute(normal,i)
      const from=b[d],span=axis.subVectors(tipsNow[d],from).length()
      if(span<.001)continue
      axis.normalize()
      const along=delta.subVectors(v.p,from).dot(axis)
      // Retain the joint transition near the knuckles.
      const t=clamp(along/span,0,1.14)
      const blend=smoothstep(t,0,.35)*clamp(weight*1.18,0,1)
      const dist=r+(d===4?.61:.76)*size
      const angle=d===0?3.9-.93*t:clamp(along/dist,0,2.83)
      const tangent=V().copy(x).multiplyScalar(Math.sin(angle)).addScaledVector(z,Math.cos(angle))
      if(!d)tangent.negate()
      turn.setFromUnitVectors(axis,tangent)
      delta.addScaledVector(axis,-along).applyQuaternion(turn)
      const across=V().subVectors(from,center).dot(y)
      target.copy(root.position).addScaledVector(x,-dist*Math.cos(angle)).addScaledVector(z,dist*Math.sin(angle))
        .addScaledVector(y,d===0?size*(3.65-2.08*t):across).add(delta)
      target.lerp(v.p,1-blend)
      // Stop the inner surface at the contact envelope, including the
      // transition from palm to finger. Do this in the same space as skinning.
      relative.subVectors(target,root.position)
      const axial=relative.dot(y)
      relative.addScaledVector(y,-axial)
      const limit=r*1.012
      const current=relative.length()
      if(current<limit&&current>1e-6){
        target.addScaledVector(relative,(limit/current-1)*smoothstep(weight,.08,.5))
      }
      newNormal.copy(v.n).applyQuaternion(turn).lerp(v.n,1-blend).normalize()
      pos.setXYZ(i,target.x,target.y,target.z);normal.setXYZ(i,newNormal.x,newNormal.y,newNormal.z)
    }
    pos.needsUpdate=normal.needsUpdate=true
    previous=pos.version
  }
  return {fit,release}
}
