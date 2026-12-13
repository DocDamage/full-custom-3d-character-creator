// Reproduce inter-layer intersections on a flat surface with a known signed
// distance, then verify reversible fitting on two real mixed outfits.
import {readFileSync as read} from 'node:fs'
import {strict as assert} from 'node:assert'
import * as T from '../Tools/Preview/node_modules/three/build/three.module.js'
import {GLTFLoader} from '../Tools/Preview/node_modules/three/examples/jsm/loaders/GLTFLoader.js'
import {bindShapeBuffers} from '../Tools/Preview/blend.js'
import {layerContacts} from '../Tools/Preview/layerContacts.js'
import {probes} from '../Tools/Preview/cape.js'
import {guardScale} from '../Tools/Preview/guard.js'

function plane(name,z){
  const m=new T.Mesh(new T.PlaneGeometry(20,20,40,40),new T.MeshStandardMaterial({name}))
  m.geometry.translate(0,0,z)
  return m
}
const flat=plane('Skin',0),inner=plane('Sport',-.5),outer=plane('Trim',-.28)
outer.layer=2
const test=layerContacts({parts:[flat,inner]})
const heights=m=>m.geometry.attributes.position.array.filter((_,i)=>i%3===2)
test.solve([outer])
assert(Math.min(...heights(inner))>.08)
const baseline=heights(inner)
assert(Math.min(...heights(outer).map((h,i)=>h-baseline[i]))>.2)
test.release()
assert.equal(Math.max(...heights(inner)),-.5)
console.log('PASS two intersecting planes, inner and outer clearances')

// A separate point-to-plane audit of the real garment positions. Use
// the nearest shaped skin point within 1.5 cm, excluding shallow contacts.
function audit(parts){
  const grid=new Map(),key=(x,y,z)=>x+y*1024+z*1048576
  for(const m of parts.filter(m=>m.material.name.startsWith('Skin'))){
    const {position,normal}=m.geometry.attributes
    for(let i=0;i<position.count;i++){
      const p=new T.Vector3().fromBufferAttribute(position,i)
      const id=key(...p.toArray().map(v=>Math.floor(v/1.5)))
      if(!grid.has(id))grid.set(id,[])
      grid.get(id).push({p,n:new T.Vector3().fromBufferAttribute(normal,i)})
    }
  }
  return ()=>{
    let count=0
    const q=new T.Vector3()
    for(const m of parts.filter(m=>!m.material.name.startsWith('Skin'))){
      const {position}=m.geometry.attributes
      for(let i=0;i<position.count;i++){
        q.fromBufferAttribute(position,i)
        const id=key(Math.floor(q.x/1.5),Math.floor(q.y/1.5),Math.floor(q.z/1.5))
        let best=2.25,hit
        for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
          const bucket=grid.get(id+key(x,y,z))
          if(bucket)for(const pt of bucket){
            const d=pt.p.distanceToSquared(q)
            if(d<best){best=d;hit=pt}
          }
        }
        if(hit&&q.sub(hit.p).dot(hit.n)<-.05)count++
      }
    }
    return count
  }
}
const load=n=>JSON.parse(read('SourceArt/'+n+'.json'))
globalThis.self=globalThis.window=globalThis
globalThis.document={querySelector:()=>null}
globalThis.createImageBitmap=async()=>({width:1,height:1})
window.renderData={...load('ShaderStyles'),...load('ColorRegions')}
window.labCatalog={...load('Catalog'),heads:load('Heads'),styles:load('Styles'),vault:['Props','Beasts','Forge','Formal'].flatMap(load)}
const {read:decode}=await import('../Tools/Preview/wire.js')
const {createStyles}=await import('../Tools/Preview/attachments.js')
const {shapeWeights}=await import('../Tools/Preview/scene.js')
for(const profile of ['Female','Male']){
  const bytes=read('Saved/Pack/'+profile+'.glb')
  const g=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  g.parts=[]
  g.scene.traverse(m=>{
    if(!m.isMesh)return
    if(g.parts.some(q=>q.geometry===m.geometry))m.geometry=m.geometry.clone()
    bindShapeBuffers(m)
    m.detailLevels=[m.geometry]
    m.visible=/^(Skin|Sport)/.test(m.material.name)
    g.parts.push(m)
  })
  const s=decode(read('Presets/'+profile+'_Average.hcc','utf8'))
  for(let i=1;i<=9;i++)s.extra['Layer'+i]='ARM-0'+(1+i%2)+'.'+i
  const styles=createStyles(g,profile)
  const mixer=new T.AnimationMixer(g.scene)
  const cloak=window.labCatalog.styles.items.find(d=>d.slot==='Cape')
  assert(cloak,'Test needs a cloak')
  s.cloak=cloak.code
  for(const sign of [-1,1]){
    Object.assign(s.v,{BodyMass:sign,HandSize:sign,HipSize:sign,ThighSize:sign,UpperArmSize:sign,WaistSize:sign})
    const w=shapeWeights(s.v,{})
    function apply(scale){
      for(const m of g.parts.filter(m=>m.visible)){
        for(const [key,i] of Object.entries(m.morphTargetDictionary))m.morphTargetInfluences[i]=(w[key]||0)*scale
        m.applyShape()
      }
    }
    apply(1);const scale=guardScale(g);apply(scale)
    styles.fit(s,false)
    const parts=[...g.parts.filter(m=>m.visible),...g.layers]
    const original=parts.map(m=>m.geometry.attributes.position.array.slice())
    const scan=audit(parts),before=scan()
    const start=performance.now()
    styles.fit(s,false,{collisions:true})
    const ms=Math.round(performance.now()-start)
    const after=scan()
    console.log('Near-surface penetrations',before,'to',after)
    assert(before>0&&after===0,'Unexpected near-surface clipping')
    assert(styles.stats.triangles>50000&&styles.stats.contacts>0,'Missing full mesh contacts')
    assert(styles.adjusted>0)
    const adjusted=parts.map(m=>m.geometry.attributes.position.array.slice())
    assert(probes(g.layers).length>0)
    let peak=0
    for(const [k,m] of parts.entries()){
      const p=adjusted[k],r=original[k]
      for(let i=0;i<p.length;i+=3)peak=Math.max(peak,Math.hypot(p[i]-r[i],p[i+1]-r[i+1],p[i+2]-r[i+2]))
      assert(m.geometry.attributes.normal.array.every(Number.isFinite))
    }
    // Armor embedded by more than 1.25 cm needs additional travel at
    // extreme builds. Check the bounded displacement of the entire vector.
    assert(peak>0&&peak<3.801)
    styles.fit(s,false,{collisions:true})
    for(const [k,m] of parts.entries())assert.deepEqual(m.geometry.attributes.position.array,adjusted[k])
    const strips=[]
    g.scene.traverse(m=>{if(m.userData.labCode===s.cloak)m.traverse(p=>{if(p.isMesh)strips.push(p.geometry.attributes.position)})})
    assert(strips.length)
    const initial=strips.map(a=>a.array.slice())
    mixer.clipAction(g.animations.find(c=>c.name.endsWith('Walk'))).play()
    const t=performance.now()
    for(let i=0;i<16;i++){mixer.update(1/30);styles.tick(1/30,'Walk',true)}
    const msFrame=(performance.now()-t)/16
    let response=0
    for(const [j,m] of parts.entries()){
      const a=m.geometry.attributes.position.array
      for(let i=0;i<a.length;i++)response=Math.max(response,Math.abs(a[i]-adjusted[j][i]))
    }
    assert(response>0&&response<1.401,'Dynamic layer response '+response)
    assert(strips.some((a,i)=>a.array.some((v,k)=>v!==initial[i][k])))
    assert(strips.every(a=>a.array.every(Number.isFinite)))
    mixer.stopAllAction();styles.tick(0,'Rest',false)
    for(const [i,a] of strips.entries())assert.deepEqual(a.array,initial[i])
    for(const [k,m] of parts.entries())assert.deepEqual(m.geometry.attributes.position.array,adjusted[k])
    console.log('Max response cm',response,'simulation ms/frame',msFrame)
    console.log(profile,sign,'guard',scale,'vertices',styles.adjusted,'max cm',peak,'solve ms',ms)
    styles.fit(s,false)
    for(const [k,m] of parts.entries())assert.deepEqual(m.geometry.attributes.position.array,original[k])
  }
}
console.log('PASS mixed layers, extreme shapes, repeat fits, cloak walk, reset and exact removal')
