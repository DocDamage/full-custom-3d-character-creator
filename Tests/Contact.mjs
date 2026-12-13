// Run with node Tests/Contact.mjs Saved/Pack after buildStudio.mjs --extract.
import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {join} from 'node:path'
import * as T from '../Tools/Preview/node_modules/three/build/three.module.js'
import {GLTFLoader} from '../Tools/Preview/node_modules/three/examples/jsm/loaders/GLTFLoader.js'
import {bindShapeBuffers} from '../Tools/Preview/blend.js'
import {section} from '../Tools/Preview/handFit.js'
const load=n=>JSON.parse(readFileSync('SourceArt/'+n+'.json'))
globalThis.self=globalThis.window=globalThis
globalThis.document={querySelector:()=>null}
globalThis.createImageBitmap=async()=>({width:1,height:1})
window.renderData={...load('ShaderStyles'),...load('ColorRegions')}
window.labCatalog={...load('Catalog'),heads:load('Heads'),styles:load('Styles'),vault:load('Props')}
const {read}=await import('../Tools/Preview/wire.js')
const {createStyles}=await import('../Tools/Preview/attachments.js')
const {shapeWeights}=await import('../Tools/Preview/scene.js')
const vec=new T.Vector3(),inv=new T.Matrix4()
let pairs=0,maxError=0
let samples=0,worst=0,least=Infinity,deepest=0
for(const profile of ['Female','Male']){
  const bytes=readFileSync(join(process.argv[2],profile+'.glb'))
  const g=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  g.parts=[]
  g.scene.traverse(m=>{
    if(!m.isMesh)return
    if(g.parts.some(q=>q.geometry===m.geometry))m.geometry=m.geometry.clone()
    bindShapeBuffers(m);g.parts.push(m)
  })
  const skin=g.parts.find(m=>m.material.name==='Skin'),sk=skin.skeleton
  const {position,skinIndex,skinWeight}=skin.geometry.attributes
  const ids=[],leftIds=[]
  for(let i=0;i<position.count;i++)for(let k=0;k<4;k++){
    const bone=sk.bones[skinIndex.getComponent(i,k)]
    if(skinWeight.getComponent(i,k)>.55&&/^finger[1-5]_\d_L$/.test(bone.name))leftIds.push([i,Number(bone.name[6])])
    if(skinWeight.getComponent(i,k)>.55&&/^finger[1-5]_\d_R$/.test(bone.name))ids.push([i,Number(bone.name[6])])
  }
  assert(ids.length>300&&leftIds.length>300)
  const styles=createStyles(g,profile),mixer=new T.AnimationMixer(g.scene)
  for(const size of [0,-.55,.55]){
    const s=read(readFileSync('Presets/'+profile+'_Average.hcc','utf8'))
    Object.assign(s.v,{HandSize:size,FingerLength:size/2,ForearmLength:-size/3})
    const w=shapeWeights(s.v,{})
    for(const [key,idx] of Object.entries(skin.morphTargetDictionary))skin.morphTargetInfluences[idx]=w[key]||0
    skin.applyShape()
    const original=position.array.slice()
    for(const d of window.labCatalog.vault.filter(d=>d.slot==='Prop')){
      s.extra.Prop=d.code
      styles.fit(s,false)
      const root=g.scene.getObjectByName(d.code)
      assert(root&&root.parent.parent.name==='wrist_R')
      const {rings,radius}=section(root)
      assert(rings[1]>0,d.code+' empty centre')
      const local=root.matrix.clone()
      for(const clip of [null,...g.animations]){
        if(clip)mixer.clipAction(clip).play()
        for(const t of clip?[.05,.29,.54,.82]:[0]){
          mixer.setTime(t*(clip?.duration||1));g.scene.updateMatrixWorld(true)
          assert(root.matrix.equals(local));inv.copy(root.matrixWorld).invert()
          const mins=Array(6).fill(Infinity)
          for(const [i,digit] of ids){
            skin.getVertexPosition(i,vec).applyMatrix4(skin.matrixWorld).applyMatrix4(inv)
            if(Math.abs(vec.y)>4.8)continue
            mins[digit]=Math.min(mins[digit],Math.hypot(vec.x,vec.z)/radius)
          }
          const best=Math.min(...mins),count=mins.filter(x=>x<1.33).length
          worst=Math.max(worst,best)
          least=Math.min(best,least)
          deepest=Math.max(deepest,5-count)
          assert(Number.isFinite(best))
          samples++
        }
        mixer.stopAllAction()
      }
      styles.fit(s,false,{paired:true})
      const pose=styles.pose
      assert.equal(pose.active,!!section(root).support)
      if(!pose.active)continue
      for(const clip of [null,...g.animations]){
        if(clip)mixer.clipAction(clip).play()
        for(const t of clip?[.05,.29,.54,.82]:[0]){
          pose.reset();mixer.setTime(t*(clip?.duration||1));pose.update()
          const [a,b]=pose.contacts(),err=a.distanceTo(b)-Math.abs(pose.gap)
          const local=root.worldToLocal(b)
          const miss=Math.max(Math.abs(err),Math.hypot(local.x,local.z),pose.error)
          assert(miss<.002,profile+' '+d.code+' '+size+' '+clip?.name+' contact miss '+miss)
          maxError=Math.max(maxError,miss)
          g.scene.updateMatrixWorld(true)
          const digits=new Array(6).fill(Infinity)
          inv.copy(root.matrixWorld).invert()
          for(const [i,digit] of leftIds){
            skin.getVertexPosition(i,vec).applyMatrix4(skin.matrixWorld).applyMatrix4(inv)
            if(Math.abs(vec.y-local.y)>4.8)continue
            digits[digit]=Math.min(digits[digit],Math.hypot(vec.x,vec.z)/radius)
          }
          assert(digits.slice(1).every(d=>d>.95&&d<1.33),'Left finger contact '+profile+' '+d.code+' '+digits)
          pose.update()
          const [repeat]=pose.contacts()
          assert(repeat.distanceTo(a)<.0001)
          pairs++
        }
        pose.reset();mixer.stopAllAction()
      }
    }
    delete s.extra.Prop;styles.fit(s,false)
    assert.deepEqual(position.array,original,'Removing a prop must restore all hand vertices')
    console.log(profile,size,'samples',samples,'closest radius range',least,worst,'missed digits',deepest)
  }
}
assert(pairs>3000)
console.log('PASS',pairs,'paired samples, maximum error cm',maxError)
assert.equal(samples,126*2*3*9)
assert(worst<1.06&&least>.95&&deepest===0,'Finger contacts outside the fitted envelope')
console.log('PASS',samples,'animated hand-envelope samples and exact removal restoration')
