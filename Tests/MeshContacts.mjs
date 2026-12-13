import {strict as assert} from 'node:assert'
import {Worker as NodeWorker} from 'node:worker_threads'
import {resolveObjectURL} from 'node:buffer'
import * as T from '../Tools/Preview/node_modules/three/build/three.module.js'
import {meshContacts} from '../Tools/Preview/meshContacts.js'

const sheet=[-2,-2,0,2,-2,0,0,2,0]
function make(xyz,idx){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  if(idx)g.setIndex(idx)
  const m=new T.Mesh(g)
  m.frustumCulled=false
  return m
}
const positions=m=>m.geometry.attributes.position.array
const plane=make(sheet),tree=new T.Group()
tree.add(plane)
function layered(m){
  tree.add(m)
  return meshContacts([[plane,0],[m,1]],tree)
}
const obstacle=make([-.9,0,-.4,.9,0,.4,0,.9,-.4])
const test=layered(obstacle)
assert(test.solve({passes:5}).contacts>0)
assert(positions(obstacle)[2]>.034)
assert.equal(test.solve().contacts,0)
assert.deepEqual(Array.from(positions(plane)),sheet)

// Two remote faces of one folded mesh. No vertex projects inside the
// opposite triangle. The edge crossing still has to separate.
const fold=make([-2,-.2,0,2,-.2,0,2,.2,0,0,-2,-.4,0,2,.4,0,2,-.4])
const collision=meshContacts([[fold,1]],tree)
assert(collision.solve({passes:6}).moved===6)
assert.equal(collision.solve().contacts,0)
assert(positions(fold).every(Number.isFinite))

// Two sections separated by a UV split must stay welded at a shared edge.
const seam=make([...sheet,2,-2,0,3,2,0,0,2,0])
assert.equal(meshContacts([[seam,1]],tree).solve().contacts,0)
assert.deepEqual(Array.from(positions(seam)).slice(0,9),sheet)

const flat=make([-.4,-.4,0,.4,-.4,0,0,.4,0])
assert(layered(flat).solve().contacts>0)
assert(positions(flat)[2]>.034)

const moving=make([-.3,-.3,.25,.3,-.3,.25,0,.3,.25])
const sweep=layered(moving)
sweep.solve({posed:true,continuous:true})
moving.position.z=-.5
assert(sweep.solve({posed:true,continuous:true}).moved===3)
assert(positions(moving)[2]+moving.position.z>.034)
sweep.reset()
moving.position.z=-1
assert.equal(sweep.solve({posed:true,continuous:true}).contacts,0)
const far=make([20,20,0,21,20,0,20,21,0])
assert.equal(layered(far).solve().moved,0)
const collapsed=make([0,0,0,0,0,0,.1,.2,0])
assert.equal(layered(collapsed).solve().moved,0)
// Execute the same worker source and transferable result in Node. Keep the
// test independent of wall-clock frame rate and automatic browser rendering.
let received
const done=new Promise(resolve=>{received=resolve})
globalThis.Worker=class {
  constructor(url){
    const source=resolveObjectURL(url).text()
    this.ready=source.then(worker=>{
      const prefix="const {parentPort}=require('node:worker_threads');global.self=global;self.postMessage=(m,a)=>parentPort.postMessage(m,a);parentPort.on('message',data=>self.onmessage({data}));"
      const target=new NodeWorker(prefix+worker,{eval:true})
      target.on('message',data=>{this.onmessage({data});received()})
      return target
    })
  }
  postMessage(message){
    const snapshot=structuredClone(message)
    this.ready.then(t=>t.postMessage(snapshot))
  }
  terminate(){this.ready.then(t=>t.terminate())}
}
const cloth=make([-.4,-.4,0,.4,-.4,0,0,.4,0])
const live=layered(cloth)
try{
  assert(live.solve({posed:true,background:true}).pending)
  await done
  const result=live.solve({posed:true,background:true})
  assert(result.contacts>0&&result.moved===3)
  assert(positions(cloth)[2]>.034)
  console.log('PASS asynchronous mesh worker and correction transfer')
}finally{live.reset();delete globalThis.Worker}
console.log('PASS pinned skin, edge-only self crossing, shared seams, coplanar sheets, swept crossing, seek, disjoint and degenerate triangles')
