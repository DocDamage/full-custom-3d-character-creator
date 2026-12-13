import {db} from './library.js'
import {catalogRows,favorites,star} from './wardrobe.js'
import {playback,quality,cameraPose,recall,cameraLock,exportScene} from './scene.js'
import {queueTiles} from './tiles.js'
const $=id=>document.getElementById(id)
const sections=[
 ['Character',['Start','Favorites']],
 ['Face & hair',['Heads','Hairstyles','Head','Nose','Mouth','Ears','Expression']],
 ['Body & skin',['Body','Size chart','Breasts','Rear','Skin']],
 ['Wardrobe',['Equipped','Armor','Wardrobe','Outfits','Gear','Capes','Wings','Horns','Tails']],
 ['Look & motion',['Shader Style','Motion']],
 ['Export',['Delivery']]
]
let messageTimer
export function notice(msg){
  const el=$('notify')
  el.hidden=false;el.textContent=msg
  clearTimeout(messageTimer);messageTimer=setTimeout(()=>el.hidden=true,3300)
}
export function thumbnail(){
  const source=exportScene().renderer?.domElement
  if(!source)return ''
  const c=document.createElement('canvas');c.width=160;c.height=160
  const ctx=c.getContext('2d'),w=Math.min(source.width,source.height)
  ctx.fillStyle='#253039';ctx.fillRect(0,0,160,160)
  ctx.drawImage(source,(source.width-w)/2,(source.height-w)/2,w,w,0,0,160,160)
  return c.toDataURL('image/jpeg',.76)
}
export function studio({state,go,commit,btn,paths,icon,label}){
  const nav=$('menu'),target=$('controls')
  const selection=new Map()
  const collapsed=matchMedia('(max-width: 940px)')
  const toggle=(side,on)=>{
    const body=document.body.classList
    if(collapsed.matches){
      body.remove('drawer-left','drawer-right')
      if(on)body.add('drawer-'+side)
    }else body.toggle('hide-'+side,!on)
  }
  for(const [id,side] of [['navToggle','left'],['inspectToggle','right']]){
    $(id).onclick=()=>toggle(side,collapsed.matches?!document.body.classList.contains('drawer-'+side):document.body.classList.contains('hide-'+side))
  }
  $('stage').addEventListener('pointerdown',()=>{if(collapsed.matches)toggle('left',false)},true)
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&collapsed.matches)toggle('left',false)
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
      e.preventDefault();toggle('right',true);$('search').focus();$('search').select()
    }
  })
  const simple={Start:'M3 8h18v13H3z M6 4h12 M8 12h8',Favorites:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
    Equipped:'M3 6l2 2 3-4 M11 6h10 M3 13l2 2 3-4 M11 13h10 M4 20h17',Motion:'M6 4l14 8-14 8Z',Delivery:'M12 2v13m-5-5 5 5 5-5M3 16v5h18v-5'}
  for(const [title,items] of sections){
    const box=document.createElement('details'),summary=document.createElement('summary')
    box.open=title==='Face & hair';summary.textContent=title
    box.append(summary)
    for(const id of items){
      const b=btn(label(id),()=>{toggle('right',true);go(id)})
      if(id==='Breasts')b.id='chestTab'
      b.dataset.panel=id;b.insertAdjacentHTML('afterbegin',icon(paths[id]||simple[id]))
      selection.set(id,b);box.append(b)
    }
    nav.append(box)
  }
  const switchOn=(id,on)=>{
    $(id).classList.toggle('sel',on);$(id).setAttribute('aria-pressed',on)
  }
  let locked=false,rotating=false,paused=false
  $('pinCam').onclick=()=>{locked=!locked;switchOn('pinCam',locked);cameraLock(locked)}
  $('turn').onclick=()=>{rotating=!rotating;switchOn('turn',rotating);playback({turn:rotating})}
  let lastPose=db.get('view',null)
  $('recallCam').disabled=!lastPose
  $('saveCam').onclick=()=>{
    const pose=cameraPose()
    if(pose){lastPose=pose;db.set('view',pose);$('recallCam').disabled=false;notice('Saved this camera angle')}
  }
  $('recallCam').onclick=()=>{
    if(!lastPose)return
    recall(lastPose)
    for(const b of $('views').children){
      const on=b.textContent===lastPose.view;b.classList.toggle('sel',on);b.setAttribute('aria-pressed',on)
    }
  }
  function pause(value){
    paused=value;playback({paused});$('pause').textContent=paused?'Play':'Pause'
  }
  $('pause').onclick=()=>pause(!paused)
  $('motion').addEventListener('click',()=>pause(false))
  $('timeline').oninput=e=>{pause(true);playback({seek:Number(e.target.value)/1000})}
  $('speed').onchange=e=>playback({speed:Number(e.target.value)})
  $('quality').onchange=e=>quality(Number(e.target.value))
  const apply=r=>{
    const q=$('search')
    q.value=''
    commit(()=>r.use(state()))
    go(r.tab)
    notice('Applied '+r.label)
  }
  function results(el,q,onlyStars=false){
    el.replaceChildren()
    const terms=q.split(/\s+/),stars=favorites()
    const match=catalogRows(state().profile).filter(r=>{
      const text=[r.label,r.tab,r.id,r.terms].join(' ').toLowerCase()
      return (!onlyStars||stars.has(r.id))&&terms.every(word=>text.includes(word))
    })
    el.hidden=!match.length&&!onlyStars
    if(onlyStars&&!match.length)el.textContent='Star an item in a gallery to keep it here.'
    for(const r of match.slice(0,onlyStars?match.length:24)){
      const row=document.createElement('div');row.className='searchRow'
      const use=btn(r.label,()=>apply(r));use.title=label(r.tab)
      row.append(use,star(r.id,btn,onlyStars?()=>results(el,q,true):null))
      el.append(row)
    }
  }
  function sync(panel,q){
    for(const [id,b] of selection){
      b.classList.toggle('sel',panel===id&&!q);b.setAttribute('aria-pressed',panel===id&&!q)
      if(panel===id)b.parentElement.open=true
    }
    if(q)results($('matches'),q);else $('matches').hidden=true
  }
  const observer=new MutationObserver(()=>{
    for(const card of target.querySelectorAll('[data-item]:not([data-decorated])')){
      card.dataset.decorated='1'
      const host=document.createElement('div')
      host.className='tileHost'
      card.replaceWith(host);host.append(card,star(card.dataset.item,btn))
      if(card.dataset.notice)card.setAttribute('aria-description',card.dataset.notice)
      queueTiles(card,state().profile)
    }
  })
  observer.observe(target,{childList:true,subtree:true})
  for(const event of ['pointerover','focusin'])$('right').addEventListener(event,e=>{
    const msg=e.target.closest('[data-notice]')?.dataset.notice
    if(msg)notice(msg)
  })
  return {sync,results,get locked(){return locked}}
}
