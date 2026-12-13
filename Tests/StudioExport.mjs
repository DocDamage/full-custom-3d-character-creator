// Textured GLB round trip using the original neutral-profile base maps.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {strict as assert} from 'node:assert'
import * as T from '../Tools/Preview/node_modules/three/build/three.module.js'
import {GLTFLoader} from '../Tools/Preview/node_modules/three/examples/jsm/loaders/GLTFLoader.js'
import {bindShapeBuffers} from '../Tools/Preview/blend.js'
const load=n=>JSON.parse(read('SourceArt/'+n+'.json'))
globalThis.self=globalThis.window=globalThis
// Pass unmodified, unscaled PNGs through the Three.js exporter in Node.
// Reject any operation that would need a browser's canvas or portrait shader.
globalThis.ImageBitmap=class {
  constructor(blob,bytes){
    assert.equal(bytes.readUInt32BE(0),0x89504e47)
    this.width=bytes.readUInt32BE(16);this.height=bytes.readUInt32BE(20)
    this.blob=blob
  }
}
globalThis.createImageBitmap=async blob=>new ImageBitmap(blob,Buffer.from(await blob.arrayBuffer()))
globalThis.document={querySelector:()=>null,createElement(tag){
  assert.equal(tag,'canvas')
  return {
    getContext(kind){assert.equal(kind,'2d');return this},
    drawImage(img,x,y,w,h){
      assert.deepEqual([x,y,w,h],[0,0,img.width,img.height])
      assert.equal(w,this.width);assert.equal(h,this.height)
      this.blob=img.blob
    },
    toBlob(done,type){assert.equal(type,'image/png');done(this.blob)}
  }
}}
globalThis.FileReader=class{
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.()}
}
window.renderData={...load('ShaderStyles'),...load('ColorRegions')}
window.labCatalog={...load('Catalog'),heads:load('Heads'),styles:load('Styles'),vault:['Props','Beasts','Forge','Formal'].flatMap(load)}
const {read:decode}=await import('../Tools/Preview/wire.js')
const {createStyles}=await import('../Tools/Preview/attachments.js')
const {exportCharacter}=await import('../Tools/Preview/export-rig.js')
const loader=new GLTFLoader()
for(const profile of ['Female','Male']){
  const bytes=read('Saved/Pack/'+profile+'.glb')
  const g=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  g.parts=[];g.fit={scale:1};g.mixer=new T.AnimationMixer(g.scene)
  g.scene.traverse(m=>{
    if(!m.isMesh)return
    if(g.parts.some(q=>q.geometry===m.geometry))m.geometry=m.geometry.clone()
    bindShapeBuffers(m);g.parts.push(m)
    m.visible=/^(Skin|Eyes|Sport|Teeth|Tongue)/.test(m.material.name)

  })
  const s=decode(read('Presets/'+profile+'_Average.hcc','utf8'))
  const styles=g.styles=createStyles(g,profile)
  Object.assign(s,{hair:true,cut:'FHB-03',wings:'FTH-08'})
  Object.assign(s.extra,{Prop:'SW1-01',Layer3:'ARM-01.3',Layer9:'ARM-02.9',Tail:window.labCatalog.vault.find(x=>x.slot==='Tail').code})
  styles.fit(s,false,{paired:true,collisions:true});g.scene.updateMatrixWorld(true)
  const {pose}=styles
  assert(pose.active)
  const rawRot=g.scene.getObjectByName('upperarm01_R').quaternion.clone()
  pose.update()
  const [primary,secondary]=pose.contacts()
  assert(Math.abs(primary.distanceTo(secondary)-Math.abs(pose.gap))<.001,'Unreachable pose '+pose.error)
  pose.reset()
  assert(rawRot.equals(g.scene.getObjectByName('upperarm01_R').quaternion))
  const root=g.scene.getObjectByName(s.extra.Prop)
  const probe=root.children[0],pt=probe.localToWorld(new T.Vector3().fromBufferAttribute(probe.geometry.attributes.position,0)).multiplyScalar(.01)
  pose.update()
  const local=g.scene.getObjectByName('wrist_L').worldToLocal(secondary.clone()).multiplyScalar(.01)
  const toSecondary=root.worldToLocal(secondary.clone()).multiplyScalar(.01)
  assert(Math.hypot(toSecondary.x,toSecondary.z)<1e-5)
  const contact=root.localToWorld(toSecondary.clone().multiplyScalar(100))
  const relative=g.scene.getObjectByName('wrist_R').worldToLocal(contact).multiplyScalar(.01)
  const context={group:g,motion:'Rest',play:()=>{}}
  const data=await exportCharacter(context,profile,'glb',true)
  const raw=await data.arrayBuffer()
  write('Saved/Check_'+profile+'.glb',Buffer.from(raw))
  const out=await loader.parseAsync(raw,'')
  out.scene.updateMatrixWorld(true)
  const meshes=[]
  out.scene.traverse(m=>{if(m.isMesh)meshes.push(m)})
  const textures=new Set()
  for(const m of meshes){
    const src=g.parts.find(p=>p.material.name===m.material.name)
    if(!src?.material.map)continue
    const img=m.material.map?.image
    assert(img&&img.width>=64&&img.height>=64,'Lost base map '+m.material.name)
    const a=Buffer.from(await src.material.map.image.blob.arrayBuffer())
    const b=Buffer.from(await img.blob.arrayBuffer())
    assert(b.subarray(0,a.length).equals(a),'Changed base map '+m.material.name)
    textures.add(m.material.name)
  }
  for(const name of ['Skin','Eyes','Teeth','Tongue'])assert(textures.has(name),name)
  console.log('PASS',profile,'base maps',Array.from(textures))
  const accessory=meshes.find(m=>m.name.includes('SW1-01'))
  assert(accessory,'Missing cosmetic prop')
  const a=accessory.geometry.attributes
  const joint=accessory.skeleton.bones[a.skinIndex.getX(0)]
  assert.equal(joint.name,'wrist_R')
  assert.equal(a.skinWeight.getX(0),1)
  const imported=new T.Vector3().fromBufferAttribute(a.position,0)
  assert(Math.hypot(pt.x-imported.x,pt.z-imported.z)<1e-5)
  assert.equal(out.animations.length,2)
  for(const m of meshes)assert(m.geometry.attributes.position.array.every(Number.isFinite))
  const restLeft=out.scene.getObjectByName('wrist_L').localToWorld(local.clone())
  assert(restLeft.distanceTo(joint.localToWorld(relative.clone()))<.002,'GLB opens with arms apart')
  const mixer=new T.AnimationMixer(out.scene)
  for(const c of out.animations){
    mixer.clipAction(c).play()
    let rest
    for(const fraction of [0,.25,.5,.75]){
      mixer.setTime(c.duration*fraction);out.scene.updateMatrixWorld(true)
      const v=joint.worldToLocal(accessory.localToWorld(accessory.getVertexPosition(0,new T.Vector3())))
      const second=out.scene.getObjectByName('wrist_L').localToWorld(local.clone())
      const separation=second.distanceTo(joint.localToWorld(relative.clone()))
      assert(separation<.002,'Baked contacts drifted '+separation)
      rest??=v;assert(rest.distanceTo(v)<1e-5)
    }
    mixer.stopAllAction()
  }
  console.log('PASS',profile,meshes.length,'meshes,',out.animations.length,'clips,',accessory.skeleton.bones.length,'joints, GLB contact transform')
}
