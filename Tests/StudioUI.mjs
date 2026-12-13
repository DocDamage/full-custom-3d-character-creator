// Component tests in an isolated DOM. Replace the WebGL stage only.
// From the root: npm install --prefix Saved/TestTools --no-save jsdom@26.1.0
import {readFileSync as read} from 'node:fs'
import assert from 'node:assert/strict'
import {JSDOM} from '../Saved/TestTools/node_modules/jsdom/lib/api.js'
import {build} from '../Tools/Preview/node_modules/esbuild/lib/main.js'
const file=name=>read(name,'utf8'),data=name=>JSON.parse(file('SourceArt/'+name+'.json'))
const {outputFiles:[js]}=await build({entryPoints:['Tools/Preview/app.js'],loader:{'.cmd':'text','.py':'text'},bundle:true,write:false,plugins:[{
  name:'test-stage',setup(b){
    b.onLoad({filter:/[\\/]scene\.js$/},()=>({contents:
      'export const exportScene=()=>({}),proofSheet=()=>{},show=async s=>window.current=structuredClone(s),stature=v=>1+v;'+
      'export const angle=()=>{},snapshot=()=>{},lighting=()=>"",toggleWire=()=>{},detail=()=>{},frame=()=>{},play=()=>{},playback=()=>{},quality=()=>{},cameraPose=()=>{},recall=()=>{},cameraLock=()=>{}'
    }))
  }
}]})
const dom=new JSDOM(file('Tools/Preview/index.html'),{url:'https://studio.test/',runScripts:'outside-only',pretendToBeVisual:true})
const w=dom.window
// jsdom has no native dialog layer. Keep open/close observable to the tests.
Object.assign(w.HTMLDialogElement.prototype,{
  showModal(){this.open=true},close(){this.open=false}
})
const $=id=>w.document.getElementById(id),q=selector=>w.document.querySelector(selector)
const errors=[]
w.addEventListener('error',e=>errors.push(e.message))
Object.assign(w,{structuredClone,TextEncoder,TextDecoder,
  matchMedia:()=>({matches:false}),IntersectionObserver:class{observe(){}unobserve(){}},
  renderData:{...data('ShaderStyles'),...data('ColorRegions'),tiles:{}},
  labCatalog:{...data('Catalog'),vault:['Forge','Formal','Beasts','Props'].flatMap(data),heads:data('Heads'),styles:data('Styles'),
  charts:{Male:data('MaleMatrix'),Female:data('Matrix')}},
  geometry:{},vaultSheets:{},styleSheets:{},headSheets:[null,'','','','',''],
  studioLooks:{Scarlet:file('Examples/Shaders/Scarlet.hcc')},fitLibrary:{}
})
for(const profile of ['Female','Male'])for(const size of ['Average','Slim','Athletic','Muscular','Heavy','Broad']){
  const name=profile+'_'+size
  w.fitLibrary[name]=file('Presets/'+name+'.hcc')
}
const wait=()=>new Promise(done=>setTimeout(done,32))
const go=name=>q('[data-panel="'+name+'"]').click()
try{
  w.eval(js.text);await wait()
  assert.equal($('status').textContent,'Ready')
  for(const b of w.document.querySelectorAll('[data-panel]')){
    b.click();await wait()
    assert.equal(errors.length,0,b.dataset.panel+': '+errors.join(','))
    assert($('controls').childNodes.length,b.dataset.panel)
  }
  go('Skin');$('rSkinTone').value='.62';$('rSkinTone').dispatchEvent(new w.Event('input'));await wait()
  go('Heads');q('[data-id="FW02"]').click();await wait()
  assert.equal(w.current.v.SkinTone,.62)
  go('Armor');await wait()
  assert.equal(w.document.querySelectorAll('[data-vault^="ARM-"]').length,15)
  q('[data-vault="ARM-01"]').click();await wait()
  assert.equal(w.current.extra.Layer1,'ARM-01.1')
  go('Outfits');assert(!q('[data-vault^="ARM-"]'))
  go('Gear');q('[data-vault="SW1-01"]').click();await wait()
  assert.equal(w.current.extra.Prop,'SW1-01')
  assert($('gearPose'))
  $('paired').click();await wait()
  assert($('paired').checked)
  $('paired').click()
  assert($('fullMesh').checked)
  $('fullMesh').click();await wait()
  assert(!$('fullMesh').checked)
  $('fullMesh').click()
  $('collisions').click();await wait()
  assert(!$('collisions').checked)
  $('collisions').click()
  $('undo').click();await wait();assert(!w.current.extra.Prop)
  $('redo').click();await wait();assert.equal(w.current.extra.Prop,'SW1-01')
  go('Equipped');q('.worn button:nth-child(2)').click();await wait()
  assert($('export').disabled);go('Heads');await wait();assert(!$('export').disabled)
  q('.star').click();go('Favorites');assert(q('.searchRow'))
  $('library').click();assert($('shelf').open);$('keep').click();assert(q('#versions article'))
  $('shelfClose').click();assert(!$('shelf').open)
  w.dispatchEvent(new w.Event('pagehide'));assert(w.localStorage.getItem('characterlab.2.draft'))
  go('Start');q('#controls .choice').click();await wait()
  assert.equal(w.current.render.style,'NoirInk')
  go('Armor');q('[data-vault="ARM-01"]').click()
  q('#styleTools .tabs button:last-child').click()
  $('pickFeet').value='Samurai';$('pickFeet').dispatchEvent(new w.Event('change'));await wait()
  assert.equal(w.current.armor.Feet,'SamuraiFeet')
  assert.equal(w.current.extra.Layer9,undefined);assert.equal(w.current.extra.Layer3,'ARM-01.3')
  $('searchOpen').click();$('search').value='ARM-15';$('search').dispatchEvent(new w.Event('input'))
  assert(q('#matches button').textContent.includes('ARM-15'))
  $('search').value='';$('search').dispatchEvent(new w.Event('input'))
  go('Capes');const hood=w.labCatalog.styles.items.find(i=>i.hood)
  q('[data-style="'+hood.code+'"]').click();await wait()
  assert.equal(w.current.extra.Layer1,undefined)
  $('resetCat').click();await wait();assert.equal(w.current.extra.Layer1,'ARM-01.1')
  assert.deepEqual(errors,[])
  console.log('PASS all panels, complexion, separated armor, mixed wardrobe, undo, redo, preview, favorites, snapshots, draft and example load')
}finally{dom.window.close()}
