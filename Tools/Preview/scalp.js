// Project the deformed scalp into a small spherical depth map in cut space.
// Limit the sample to the cranium, excluding protruding ears, jaw and nose.
import {Vector3,MathUtils} from 'three'
const original=new WeakMap()
export function seatHair(hair,skin,profile){
  const geo=hair.children[0].geometry, p=geo.attributes.position
  const {columns,rows}=geo.userData.cap
  if(!original.has(geo))original.set(geo,p.array.slice())
  const rest=original.get(geo), v=new Vector3()
  const W=64,H=38,rad=new Float32Array(W*H),r=skin.restPosition
  const xyz=skin.geometry.attributes.position.array
  const level=profile==='Male'?162.12:148.56
  const u=()=>Math.round(Math.atan2(v.x,v.z)*W/(Math.PI*2)+W)%W
  const w=()=>Math.round(Math.acos(MathUtils.clamp(v.y/v.length(),-1,1))*(H-1)/Math.PI)
  for(let i=0;i<r.length;i+=3){
    if(r[i+1]<level-8||r[i+1]<level+3&&r[i+2]>5||Math.abs(r[i])>8.2&&r[i+1]<level+3)continue
    v.fromArray(xyz,i).sub(hair.position).divide(hair.scale)
    const d=v.length(),a=u(),b=w()
    if(d<4||d>16)continue
    for(let y=Math.max(0,b-2);y<=Math.min(H-1,b+2);y++)for(let x=-2;x<=2;x++){
      const k=y*W+(a+x+W)%W
      rad[k]=Math.max(rad[k],d-.12*(x*x+(y-b)**2))
    }
  }
  const count=rows*columns+1
  for(let i=0;i<count;i++){
    v.fromArray(rest,3*i)
    const d=v.length(),sample=rad[w()*W+u()]
    const lift=MathUtils.clamp(sample+.21-d,0,2.4)
    if(i<=count-columns-1)v.setLength(d+lift)
    p.setXYZ(i,v.x,v.y,v.z)
  }
  p.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere()
}
