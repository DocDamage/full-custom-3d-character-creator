import {read,write} from './wire.js'
const $=id=>document.getElementById(id)
const safe=s=>s.replace(/[^a-z0-9_.-]+/ig,'_').slice(0,64)||'Hero'
export function storage(){
  const memory=new Map()
  let durable=true
  const load=(k,def)=>{
    try{return JSON.parse(localStorage.getItem('characterlab.2.'+k)??'null')??def}
    catch{return def}
  }
  function get(k,def){
    if(!memory.has(k))memory.set(k,load(k,def))
    return memory.get(k)
  }
  function set(k,v){
    memory.set(k,v)
    try{localStorage.setItem('characterlab.2.'+k,JSON.stringify(v));durable=true}
    catch{durable=false}
    return durable
  }
  return {get,set,get durable(){return durable}}
}
export const db=storage()
export function installLibrary({state,open,notice,image}){
  const dialog=$('shelf'),draft=$('draftState')
  const snapshots=()=>db.get('versions',[])
  let timer,draftId='',last='',dirty=false
  const encode=()=>write({...state(),name:safe($('name').value)})
  last=encode()
  function snapshot(label,data,kind='Snapshot',picture=''){
    const rows=[{label,data,kind,picture,date:Date.now()},...snapshots()]
    const ok=db.set('versions',rows.slice(0,32))
    if(!ok)notice('Local storage unavailable. Download an HCC file to keep your edits.')
    return ok
  }
  function flush(){
    clearTimeout(timer)
    if(!dirty)return
    try{
      const data=encode()
      if(data===last){dirty=false;draft.textContent='';db.set('draft',null);return}
      const ok=db.set('draft',{data,date:Date.now()})
      draft.textContent=ok?'Draft saved locally':'Unsaved · download HCC'
      draft.title=ok?'Unsaved changes can be recovered on this device.':'Browser storage unavailable.'
      draftId=data
    }catch{draft.textContent='Draft unavailable'}
  }
  function changed(){
    dirty=true;draft.textContent='Unsaved changes'
    clearTimeout(timer);timer=setTimeout(flush,420)
  }
  function mark(){
    clearTimeout(timer);last=encode();dirty=false;draft.textContent='Saved'
    db.set('draft',null);$('recovery').hidden=true
  }
  function load(data){
    try{
      const next=read(data)
      open(next)
      $('recovery').hidden=true
      dialog.close();changed();notice('Opened '+next.name)
    }catch{notice('Could not open this snapshot. Your current character is unchanged.')}
  }
  function button(text,click){const b=document.createElement('button');b.textContent=text;b.onclick=click;return b}
  function list(){
    const host=$('versions');host.replaceChildren()
    $('shelfHint').textContent='The latest 32 versions stay in this browser. Download an HCC preset for a portable copy.'
    const rows=snapshots()
    if(!rows.length)host.textContent='Create a snapshot to compare variations or make a copy.'
    for(const row of rows){
      const block=document.createElement('article'),caption=document.createElement('span')
      if(/^data:image\/(webp|jpeg);base64,/.test(row.picture)){
        const pic=document.createElement('img');pic.src=row.picture;pic.alt='';block.append(pic)
      }
      caption.textContent=row.label
      const note=document.createElement('small')
      note.textContent=row.kind+' · '+new Date(row.date).toLocaleString()
      caption.append(note)
      block.append(caption,button('Open',()=>load(row.data)),button('Duplicate',()=>{
        const next=read(row.data);next.name=safe(next.name.slice(0,58)+'_copy')
        const data=write(next)
        snapshot(next.name,data,'Copy',row.picture);load(data)
      }))
      host.append(block)
    }
  }
  $('library').onclick=()=>{
    $('versionName').value=$('name').value+' '+(snapshots().length+1)
    list();dialog.showModal()
  }
  $('keep').onclick=()=>{
    const title=$('versionName').value.trim()||state().name
    const ok=snapshot(title,encode(),'Snapshot',image())
    list();$('versionName').value=$('name').value+' '+(snapshots().length+1)
    if(!ok)$('shelfHint').textContent='Temporary storage only. Download HCC to preserve this version.'
  }
  $('shelfClose').onclick=()=>dialog.close()
  const pending=db.get('draft',null)
  if(pending?.data&&pending.data!==last){
    try{
      read(pending.data)
      if(!snapshots().some(v=>v.data===pending.data))snapshot('Recovered draft',pending.data,'Recovery')
      $('recovery').hidden=false
      $('recover').onclick=()=>load(pending.data)
      $('later').onclick=()=>$('recovery').hidden=true
    }catch{notice('Skipped an unreadable local draft.')}
  }
  $('name').addEventListener('input',changed)
  window.addEventListener('pagehide',flush)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
  window.addEventListener('beforeunload',e=>{
    if(dirty&&(!db.durable||draftId!==encode()))flush()
    if(dirty&&!db.durable){e.preventDefault();e.returnValue=''}
  })
  return {changed,mark,recent(data){if(!snapshots().some(r=>r.data===data))snapshot(read(data).name,data,'Recent',image())}}
}
