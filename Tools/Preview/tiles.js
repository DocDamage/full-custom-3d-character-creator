// Generate only visible gallery cards. The character renderer and its materials
// are never changed. Keep the fallback artwork until a real mesh is ready.
import * as T from 'three'
import {styleIndex,vaultIndex} from './wire.js'
import {buildHair} from './hairmodels.js'
import {buildCloak} from './cloakmodels.js'
import {buildWings} from './wingmodels.js'
import {buildHorns,buildTail} from './beastmodels.js'
import {buildProp} from './propmodels.js'
import {design} from './fitting.js'
const cache=new Map(),waiting=new Map()
let renderer,busy=false
const idle=f=>window.requestIdleCallback?window.requestIdleCallback(f,{timeout:450}):setTimeout(f,40)
function draw(d,profile,view){
  const id=d.code
  const make={Hair:()=>buildHair(id,0x956040),Cape:()=>buildCloak(id),Wings:()=>buildWings(id),
    Horns:()=>buildHorns(id),Tail:()=>buildTail(id),Suit:()=>design(id,profile)}
  const obj=make[d.slot]?.()??buildProp(id)
  try{
    if(!renderer){
      renderer=new T.WebGLRenderer({alpha:true,antialias:true})
      renderer.setSize(232,200,false)
    }
    const scene=new T.Scene(),sun=new T.DirectionalLight(0xffeee1,2.2)
    sun.position.set(2,4,3)
    scene.add(obj,new T.HemisphereLight(0xe4f1ff,0xaca0a0,2),sun)
    const bounds=new T.Box3().setFromObject(obj),center=bounds.getCenter(new T.Vector3())
    const size=bounds.getSize(new T.Vector3()),r=Math.max(size.x*.9,size.y,size.z)*.62||1
    const camera=new T.OrthographicCamera(-r*1.16,r*1.16,r,-r,.1,r*10)
    const side=view==='side',back=view==='back'||d.slot==='Cape'||d.slot==='Wings'
    camera.position.set(side?1:.29,.14,side?0:back?-1:1).normalize().multiplyScalar(r*4).add(center)
    camera.lookAt(center)
    renderer.render(scene,camera)
    return renderer.domElement.toDataURL('image/webp',.86)
  }finally{
    obj.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
  }
}
function paint(el,url){
  el.style.backgroundImage='url("'+url+'")';el.classList.add('rendered');el.title='3D model'
}
function pump(){
  if(busy||!waiting.size)return
  busy=true
  idle(()=>{
    busy=false
    const job=waiting.entries().next().value
    if(!job)return
    const [el,{key,d,profile,view}]=job
    waiting.delete(el)
    if(el.isConnected){
      try{
        if(!cache.has(key))cache.set(key,draw(d,profile,view))
        if(cache.size>120)cache.delete(cache.keys().next().value)
        paint(el,cache.get(key))
      }catch(e){console.warn('Using reference thumbnail for '+d.code,e.message)}
    }
    pump()
  })
}
const pending=new WeakMap()
const visible=new IntersectionObserver(items=>{
  for(const {target,isIntersecting} of items){
    if(!target.isConnected){visible.unobserve(target);waiting.delete(target);continue}
    if(isIntersecting&&pending.has(target)){waiting.set(target,pending.get(target));visible.unobserve(target)}
  }
  pump()
})
export function queueTiles(card,profile,view='front'){
  const el=card.querySelector('.turn'),id=card.dataset.item
  const d=styleIndex.get(id)||vaultIndex.get(id)
  if(!d||!el)return
  const key=[profile,id,view].join('/')
  if(cache.has(key)){paint(el,cache.get(key));return}
  pending.set(el,{key,d,profile,view});visible.observe(el)
}
export function clearTiles(el){
  for(const item of el.querySelectorAll('.turn')){visible.unobserve(item);waiting.delete(item)}
}
