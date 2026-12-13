import {Matrix4,Vector3} from 'three'
import code from './contactKernel.js'

// One continuous mesh per layer, independent of material boundaries and LOD.
// Weld for contact response only. The renderer retains split UVs and normals.
let program
// The worker owns its own refittable tree. Only a single pose is ever in
// flight. Send two adjacent samples so a busy worker never sweeps across a
// whole animation cycle or a timeline jump.
function contactWorker(){
  let kernel,current,previous
  self.onmessage=({data})=>{
    if(data.program){
      const {program,size,faces,weld,rank}=data
      kernel=new WebAssembly.Instance(program).exports
      const space=kernel.bytes(size,faces.length/3)
      kernel.memory.grow(Math.max(0,Math.ceil((space-kernel.memory.buffer.byteLength)/65536)))
      const base=kernel.setup(size,faces.length/3),buf=kernel.memory.buffer
      current=new Float32Array(buf,base,3*size)
      previous=new Float32Array(buf,base+size*12,3*size)
      new Uint32Array(buf,base+size*24,size).set(weld)
      new Uint32Array(buf,base+size*28,size).set(rank)
      new Uint32Array(buf,base+size*32,faces.length).set(faces)
      return
    }
    const {frame,prior,passes}=data
    current.set(frame)
    if(prior)previous.set(prior)
    const contacts=kernel.resolve(passes,prior?1:0)
    for(let i=0;i<frame.length;i++)frame[i]=current[i]-frame[i]
    self.postMessage({delta:frame,contacts},[frame.buffer])
  }
}
export function meshContacts(entries,scene){
  program??=new WebAssembly.Module(Uint8Array.from(atob(code),c=>c.charCodeAt(0)))
  const kernel=new WebAssembly.Instance(program).exports
  let size=0,indices=0
  const pieces=entries.map(([mesh,level])=>{
    const geo=mesh.detailLevels?.[0]??mesh.geometry
    const pos=geo.attributes.position,start=size
    size+=pos.count
    indices+=geo.index?.count??pos.count
    return {mesh,level,geo,pos,start,local:new Matrix4(),inverse:new Matrix4()}
  })
  const bytes=kernel.bytes(size,indices/3),page=65536
  if(bytes>kernel.memory.buffer.byteLength)kernel.memory.grow(Math.ceil((bytes-kernel.memory.buffer.byteLength)/page))
  const base=kernel.setup(size,indices/3),buf=kernel.memory.buffer
  const p=new Float32Array(buf,base,3*size),last=new Float32Array(buf,base+size*12,3*size)
  const weld=new Uint32Array(buf,base+size*24,size),rank=new Uint32Array(buf,base+size*28,size)
  const faces=new Uint32Array(buf,base+size*32,indices),source=new Float32Array(3*size)
  const seams=new Map()
  let next=0,live=false
  for(const {mesh,level,geo,pos,start} of pieces){
    const rest=mesh.restPosition??pos.array
    const scale=10000,space=mesh.isSkinnedMesh?'':mesh.parent?.uuid??''
    for(let i=0;i<pos.count;i++){
      const j=i*3,id=start+i
      const k=space+'/'+level+'/'+Math.round(rest[j]*scale)+'/'+Math.round(rest[j+1]*scale)+'/'+Math.round(rest[j+2]*scale)
      if(!seams.has(k))seams.set(k,id)
      weld[id]=seams.get(k);rank[id]=level
    }
    for(let i=0;i<(geo.index?.count??pos.count);i++)faces[next++]=start+(geo.index?.getX(i)??i)
  }
  const inv=new Matrix4(),pt=new Vector3(),bone=new Matrix4(),weighted=new Matrix4()
  function sample(posed){
    if(posed){
      scene.updateMatrixWorld(true)
      inv.copy(scene.matrixWorld).invert()
    }
    for(const {mesh,local,inverse,pos,start} of pieces){
      if(!posed){p.set(pos.array,start*3);continue}
      local.multiplyMatrices(inv,mesh.matrixWorld)
      inverse.copy(local).invert()
      for(let i=0;i<pos.count;i++){
        pt.fromBufferAttribute(pos,i)
        if(mesh.isSkinnedMesh)mesh.applyBoneTransform(i,pt)
        pt.applyMatrix4(local).toArray(p,3*(start+i))
      }
    }
    source.set(p)
  }
  // Invert the weighted skin transform at the corrected vertex. A single
  // parent rotation is insufficient near elbows, knees and other blends.
  function undoSkin(m,i){
    const {skinIndex,skinWeight}=m.geometry.attributes,sk=m.skeleton
    weighted.elements.fill(0)
    for(let j=0;j<4;j++){
      const w=skinWeight.getComponent(i,j)
      if(!w)continue
      const k=skinIndex.getComponent(i,j)
      bone.multiplyMatrices(sk.bones[k].matrixWorld,sk.boneInverses[k])
      for(let a=0;a<16;a++)weighted.elements[a]+=w*bone.elements[a]
    }
    weighted.premultiply(m.bindMatrixInverse).multiply(m.bindMatrix)
    if(Math.abs(weighted.determinant())<1e-7)return false
    pt.applyMatrix4(weighted.invert())
    return true
  }
  let worker,busy=false,latest,unavailable=false
  function stop(){
    worker?.terminate();worker=null;busy=false;latest=null;live=false
  }
  function start(){
    let url
    try{
      url=URL.createObjectURL(new Blob(['('+contactWorker.toString()+')()'],{type:'text/javascript'}))
      const target=new Worker(url)
      worker=target
      target.onmessage=({data})=>{
        if(worker===target){busy=false;latest=data}
      }
      target.onerror=()=>{
        if(worker===target){unavailable=true;stop()}
      }
      target.postMessage({program,size,faces,weld,rank})
    }catch{unavailable=true;stop()}
    finally{if(url)URL.revokeObjectURL(url)}
  }
  function solve({posed=false,passes=3,continuous=false,background=false}={}){
    sample(posed)
    let contacts
    if(background&&posed&&!unavailable&&typeof Worker!=='undefined'){
      if(!worker)start()
      if(worker){
        if(!busy){
          busy=true
          worker.postMessage({frame:source,prior:live&&continuous?last:null,passes})
        }
        contacts=latest?.contacts||0
        // Apply only relative corrections to the live skinned frame. Never
        // roll the character back to the pose that produced the contacts.
        if(contacts)for(let k=0;k<p.length;k++)p[k]+=latest.delta[k]
      }
    }else if(worker)stop()
    if(contacts===undefined)contacts=kernel.resolve(passes,live&&continuous?1:0)
    // Compare consecutive unconstrained poses. Feeding the previous contact
    // correction back into the sweep would generate a false crossing.
    if(posed)last.set(source)
    live=posed
    let moved=0
    if(contacts)for(const {mesh,level,pos,start,inverse} of pieces){
      if(!level)continue
      for(let i=0;i<pos.count;i++){
        const k=3*(start+i)
        if(p[k]===source[k]&&p[k+1]===source[k+1]&&p[k+2]===source[k+2])continue
        pt.fromArray(p,k)
        if(posed){
          pt.applyMatrix4(inverse)
          if(mesh.isSkinnedMesh&&!undoSkin(mesh,i))continue
        }
        pt.toArray(pos.array,i*3);moved++
      }
    }
    return {moved,contacts,pending:busy}
  }
  return {solve,reset:stop,triangles:indices/3}
}
