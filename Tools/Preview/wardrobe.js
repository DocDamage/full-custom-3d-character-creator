import {catalog,styleIndex,vaultIndex,covered,isHood,layers} from './wire.js'
import {armorPanel,full} from './armor.js'
import {vaultPanel,equip} from './vault.js'
import {applyHead} from './gallery.js'
import {db} from './library.js'
import {pickMode} from './shaderStage.js'
const $=id=>document.getElementById(id)
const native=Object.keys(catalog.armorSets)
const slotLabels=['Headwear','Shoulders','Chest','Sleeves','Hands','Waist','Upper legs','Lower legs','Feet']
const group=slot=>({Hair:'Hairstyles',Cape:'Capes',Wings:'Wings',Horns:'Horns',Tail:'Tails'})[slot]||'Gear'
const tabFor=d=>d.slot==='Suit'?(d.code.startsWith('ARM-')?'Armor':'Outfits'):group(d.slot)
export function catalogRows(profile){
  return [
    ...catalog.heads.filter(h=>h.profile===profile).map(h=>({id:h.id,label:h.code+' · '+h.group,tab:'Heads',use:s=>applyHead(s,h)})),
    ...catalog.styles.items.map(d=>({id:d.code,label:d.name+' · '+d.code,tab:group(d.slot),use:s=>{
      if(d.slot==='Hair'){s.cut=d.code;s.hair=true}
      if(d.slot==='Wings')s.wings=d.code
      if(d.slot==='Cape'){
        s.cloak=d.code;delete s.armor.Cape
        if(d.hood){delete s.armor.Head;delete s.extra.Layer1;delete s.extra.Horns}
      }
    }})),
    ...native.filter(id=>catalog.armorSets[id].profiles.includes(profile)).map(id=>({id,label:id==='Dawn'?'Dawnwarden':id,tab:'Armor',use:s=>full(s,id)})),
    ...catalog.vault.filter(d=>!d.profile||d.profile===profile).map(d=>({id:d.code,label:d.name+' · '+d.code,tab:tabFor(d),terms:[d.group,...d.pieces??[]].join(' '),use:s=>equip(s,d,0)}))
  ]
}
export function reconcile(old,s){
  if(old.profile!==s.profile){delete s.suspended;return}
  const held=s.suspended??={}
  if(isHood(s)&&!isHood(old)){
    held.head=old.armor.Head;held.layer=old.extra.Layer1
  }
  if(covered(s)&&!covered(old)&&old.extra.Horns)held.horns=old.extra.Horns
  if(!isHood(s)&&isHood(old)){
    if(!s.armor.Head&&!s.extra.Layer1&&!s.extra.Horns){
      if(held.head)s.armor.Head=held.head
      if(held.layer)s.extra.Layer1=held.layer
    }
    delete held.head;delete held.layer
  }
  if(!covered(s)&&held.horns){s.extra.Horns??=held.horns;delete held.horns}
  if(covered(s)&&s.extra.Horns){held.horns=s.extra.Horns;delete s.extra.Horns}
}
let collection='all'
export function armor(el,s,commit,icon,btn){
  const tools=$('styleTools')
  tools.hidden=false;tools.replaceChildren()
  if(collection==='slots')armorPanel(el,s,commit,icon,btn)
  else{
    vaultPanel(el,s,'Armor',commit)
    const sets=document.createElement('div')
    sets.className='quickSets'
    for(const row of catalogRows(s.profile).filter(r=>r.tab==='Armor'&&native.includes(r.id))){
      const b=btn(row.label,()=>commit(()=>row.use(s)),s.armor.Chest===row.id+'Chest'?'sel':'')
      b.dataset.item=row.id;b.id='set'+row.id;b.dataset.notice='Equips a complete set over Trail leather.'
      sets.append(b)
    }
    const slot=$('vaultPart')
    const sync=()=>{
      sets.hidden=slot.value!=='0'
      for(const b of sets.children){
        const material=$('vaultGroup').value
        const matches=!material||window.renderData.regions.some(r=>r.id.startsWith('Armor.'+b.dataset.item)&&r.family===material)
        b.hidden=!matches||!b.textContent.toLowerCase().includes($('vaultQuery').value.trim().toLowerCase())
      }
    }
    slot.addEventListener('change',sync)
    $('vaultGroup').addEventListener('change',sync)
    $('vaultQuery').addEventListener('input',sync)
    sync()
    tools.append(sets)
  }
  const bar=document.createElement('div')
  bar.className='switch tabs'
  for(const [value,label] of [['all','Armor sets'],['slots','Classic pieces']]){
    const b=btn(label,()=>{collection=value;armor(el,s,commit,icon,btn)},collection===value?'sel':'')
    b.setAttribute('aria-pressed',collection===value);bar.append(b)
  }
  tools.prepend(bar)
}
export function worn(s){
  const rows=[]
  const add=(id,title,tab,region,remove,slot='')=>rows.push({id,title,tab,region,remove,slot})
  for(const [slot,id] of Object.entries(s.armor)){
    add(id,id.slice(0,-slot.length)+' · '+slot,'Armor','Armor.'+id,a=>delete a.armor[slot],slot)
  }
  for(const [slot,value] of Object.entries(s.extra)){
    const [id,part]=value.split('.'),d=vaultIndex.get(id)
    if(!d)continue
    const title=part?slotLabels[part-1]+' · '+d.pieces[part-1]:d.name
    add(value,title,tabFor(d),part?'Outfits.'+value:'Accessories.'+id,a=>delete a.extra[slot],slot)
  }
  if(s.hair)add(s.cut||'Hair',(styleIndex.get(s.cut)?.name||'Swept crop')+(covered(s)?' · hidden':''),'Hairstyles','Hair.'+(s.cut||'Crop'),a=>a.hair=false)
  if(s.wings)add(s.wings,styleIndex.get(s.wings).name,'Wings','Wings.'+s.wings,a=>a.wings='')
  if(s.cloak)add(s.cloak,styleIndex.get(s.cloak).name,'Capes','Capes.'+s.cloak,a=>a.cloak='')
  if(s.outfit)add(s.outfit,({OutfitA:'Daywear',OutfitB:'Trail leather',OutfitSport:'Sportswear'})[s.outfit],'Wardrobe','Clothing.'+s.outfit,a=>a.outfit='')
  return rows
}
export function equipped(el,s,commit,btn,go,preview){
  const rows=worn(s)
  const bar=document.createElement('div');bar.className='row'
  const pick=btn('Pick on model',()=>{
    pick.classList.toggle('sel')
    if(!pick.classList.contains('sel')){pickMode();return}
    pickMode('Piece',id=>{
      const row=rows.find(x=>id===x.region||id.startsWith(x.region+'.'))
      if(row)replace(row)
      else if(id.startsWith('Body')||id.startsWith('Face')||id.startsWith('Eyes'))go('Heads')
    })
  })
  function replace(row){
    if(row.tab==='Armor')collection=layers.includes(row.slot)?'all':'slots'
    go(row.tab)
    if(layers.includes(row.slot)){
      const menu=$('vaultPart')
      menu.value=String(layers.indexOf(row.slot)+1);menu.dispatchEvent(new Event('change'))
    }else if($('pick'+row.slot))$('pick'+row.slot).focus()
  }
  bar.append(pick,btn('Show all',()=>{preview(null);el.querySelectorAll('.worn .sel').forEach(b=>b.classList.remove('sel'))}))
  el.append(bar)
  for(const row of rows){
    const item=document.createElement('div');item.className='worn'
    const name=btn(row.title,()=>replace(row));name.title='Replace '+row.title
    item.append(name)
    for(const action of ['Hide','Isolate']){
      const b=btn(action,()=>{
        const was=b.classList.contains('sel')
        el.querySelectorAll('.worn .sel').forEach(q=>q.classList.remove('sel'))
        b.classList.toggle('sel',!was)
        preview(was?null:a=>{for(const r of rows)if((r===row)===(action==='Hide'))r.remove(a)})
      })
      b.setAttribute('aria-label',action+' '+row.title);item.append(b)
    }
    const remove=btn('Remove',()=>commit(()=>row.remove(s)))
    remove.setAttribute('aria-label','Remove '+row.title);item.append(remove)
    el.append(item)
  }
  const note=document.createElement('p')
  note.textContent='Click a name to replace it. Hide and isolate only affect the preview.'
  el.append(note)
}
export function favorites(){
  return new Set(db.get('stars',[]))
}
export function star(id,btn,refresh){
  const b=btn('',()=>{
    const stars=favorites()
    if(stars.has(id))stars.delete(id);else stars.add(id)
    db.set('stars',[...stars]);update();refresh?.()
  },'star')
  function update(){
    const on=favorites().has(id)
    b.setAttribute('aria-pressed',on);b.textContent=on?'★':'☆'
    b.title=(on?'Unfavorite ':'Favorite ')+id;b.setAttribute('aria-label',b.title)
  }
  update();return b
}
