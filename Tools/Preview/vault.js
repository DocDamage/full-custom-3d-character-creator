import {supportsPair} from './handFit.js';
import {motionControls} from './motionControls.js';
import {catalog,vaultIndex,layers,props,suitAt,covered,isHood} from './wire.js';
export const vaultTabs=['Outfits','Horns','Tails','Gear'];
const slots={Armor:layers,Outfits:layers,Gear:props,Horns:['Horns'],Tails:['Tail']};
const filters={},gearLabels=['Hand','Side','Back','Pouch','Belt','Harness'];
const style=document.createElement('style');document.head.append(style);
for(const [key,url] of Object.entries(window.vaultSheets))
  style.sheet.insertRule('.vault_'+key+'{background-image:url("'+url+'")}');
const elem=(tag,cls='',text='')=>{
  const d=document.createElement(tag);d.className=cls;d.textContent=text;return d
};
const btn=(text,cb,cls='')=>{const d=elem('button',cls,text);d.onclick=cb;return d};
function thumb(d){
  const a=elem('span','turn vault_'+d.sheet);
  const beast=d.slot==='Tail'||d.slot==='Horns',suit=d.slot==='Suit';
  const [x,y,w,h]=suit?[.16,.42,.229,.424]:
    beast?[.431+.489*(d.cell%2),.216+.171*(d.cell>>1),.108,.127]:
      [.082+d.cell*.1045,.823,.102,.205];
  a.style.aspectRatio=(w*16)+'/'+(h*9);
  a.style.backgroundPosition=(x-w*.5)*100/(1-w)+'% '+(y-h*.5)*100/(1-h)+'%';
  a.style.backgroundSize=(100/w)+'% auto';return a
}
function ref(d){
  const modal=elem('dialog','turnaround refSheet'),img=elem('img');
  img.src=window.vaultSheets[d.sheet];img.alt=d.name+' comparison sheet';
  img.onclick=()=>img.classList.toggle('large');
  modal.append(elem('strong','',d.code+' · '+d.name),btn('Close',()=>modal.close()),img);
  modal.onclose=()=>modal.remove();document.body.append(modal);modal.showModal()
}
export function clearVault(s,tab){
  for(const k of slots[tab]){
    if(tab==='Armor'&&!s.extra[k]?.startsWith('ARM-'))continue;
    if(tab==='Outfits'&&s.extra[k]?.startsWith('ARM-'))continue;
    delete s.extra[k]
  }
}
export function equip(s,d,n){
  if(d.slot==='Suit'){
    if(!n){s.armor={};s.finish='';s.outfit='OutfitSport'}
    for(let i=0;i<9;i++){
      if(n&&n!==i+1)continue;
      s.extra[layers[i]]=d.code+'.'+(i+1);
      delete s.armor[['Head','Shoulders','Chest','Hands','Hands','Belt','Legs','Legs','Feet'][i]];
      if(i===0){
        if(isHood(s))s.cloak='';
        if(covered(s))delete s.extra.Horns
      }
    }
  }else{
    if(d.slot==='Horns'&&covered(s)){
      delete s.armor.Head;delete s.extra.Layer1;if(isHood(s))s.cloak=''
    }
    s.extra[d.slot]=d.code
  }
}
export function vaultPanel(el,s,tab,commit){
  const tools=document.getElementById('styleTools'),outfits=tab==='Outfits'||tab==='Armor',gear=tab==='Gear';
  const keys=slots[tab],f=filters[tab+s.profile]??={group:'',q:'',piece:0,focus:''};
  const list=catalog.vault.filter(d=>(!d.profile||d.profile===s.profile)&&
    (outfits?d.slot==='Suit'&&((tab==='Armor')===d.code.startsWith('ARM-')):keys.includes(d.slot)));
  const worn=keys.map((k,i)=>outfits?suitAt(s,i):s.extra[k]).map(id=>list.some(d=>d.code===id)?id:null);
  const active=worn.filter(Boolean),current=vaultIndex.get((active.includes(f.focus)&&f.focus)||active[0]);
  const group=elem('select'),query=elem('input'),count=elem('output'),row=elem('div','row');
  group.id='vaultGroup';group.setAttribute('aria-label','Collection');
  const materialFilter=tab==='Armor'
  const materials=materialFilter?window.renderData.regions.filter(r=>r.id.startsWith('Outfits.ARM-')&&r.level==='Material'):[]
  group.add(new Option(materialFilter?'All materials':'All collections',''));
  if(materialFilter)group.setAttribute('aria-label','Armor material')
  for(const name of new Set(materialFilter?materials.map(r=>r.family):list.map(d=>d.group)))group.add(new Option(name,name));
  group.value=f.group;query.type='search';query.id='vaultQuery';query.value=f.q;
  query.placeholder='Find by name or code';query.setAttribute('aria-label',query.placeholder);
  row.append(group,count);tools.replaceChildren(row,query);
  const change=fn=>{const y=el.scrollTop;commit(fn);el.scrollTop=y};
  const bar=elem('div','row activeStyle'),label=elem('strong','',current?.code||'None');
  label.title=current?.name||tab;
  const off=btn(active.length>1?'Clear all':'Remove',()=>change(()=>clearVault(s,tab)));off.disabled=!current;
  bar.append(label,elem('span','fill'));
  if(current)bar.append(btn('Sheet',()=>ref(current)));
  bar.append(off);tools.append(bar);
  if(gear&&s.extra.Prop){
    const row=elem('label','row'),input=elem('input'),setting=document.getElementById('paired');
    input.id='gearPose';input.type='checkbox';input.checked=setting.checked;
    input.onchange=()=>setting.click();
    row.title='Available on longer items. Included in exported animation clips.';
    row.append(input,'Two-handed pose');tools.append(row)
    input.refresh=()=>{
      const available=supportsPair(s.extra.Prop);
      input.checked=available&&setting.checked;input.disabled=!available;
      row.lastChild.textContent=available?'Two-handed pose':'Single hand only';
    };
    input.refresh()
  }
  if(tab==='Tails')motionControls(tools,'tail',!!current);
  if(outfits){
    const part=elem('select','partMenu');part.id='vaultPart';part.setAttribute('aria-label','Equip entire set or one layer');
    part.add(new Option('Equip entire set','0'));
    const region=['Headwear','Shoulders','Chest','Sleeves','Hands or accent','Waist','Upper legs or skirt','Lower legs or lining','Footwear'];
    region.forEach((label,i)=>part.add(new Option((i+1)+' · '+label,String(i+1))));
    part.value=String(f.piece);
    part.onchange=()=>{f.piece=Number(part.value);refresh()};
    tools.append(part)
  }
  if((gear||outfits)&&current){
    const drawer=elem('details','inventory'),summary=elem('summary','',active.length+' equipped · edit pieces');
    drawer.open=f.open??false;
    drawer.append(summary);
    const body=elem('div','vaultPieces');
    drawer.ontoggle=()=>{if(drawer.isConnected)f.open=drawer.open};
    worn.forEach((id,i)=>{
      if(!id)return;
      const d=vaultIndex.get(id),r=elem('div','row');
      const title=outfits?d.pieces[i]:d.name;
      const info=btn((outfits?i+1:gearLabels[i])+' · '+title,()=>ref(d));
      info.title='Open sheet for '+d.code;
      const clear=btn('×',()=>change(()=>delete s.extra[keys[i]]));
      clear.setAttribute('aria-label','Remove '+title);clear.dataset.clear=keys[i];
      r.append(info,clear);body.append(r)
    });
    drawer.append(body);tools.append(drawer)
  }
  function refresh(){
    const cards=elem('div','styleCards vaultCards'),editor=el.querySelector(':scope > details.inventory');
    if(editor)el.replaceChildren(editor,cards);else el.replaceChildren(cards);
    const matches=d=>!f.group||(materialFilter?materials.some(r=>r.family===f.group&&
      r.id.startsWith('Outfits.'+d.code+'.'+(f.piece?f.piece+'.':''))):f.group===d.group)
    const result=list.filter(d=>matches(d)&&f.q.trim().toLowerCase().split(/\s+/)
      .every(q=>[d.code,d.group,d.name,d.slot,...d.pieces??[]].join(' ').toLowerCase().includes(q)));
    count.value=result.length+' / '+list.length;
    for(const d of result){
      const b=btn('',()=>change(()=>{f.focus=d.code;equip(s,d,f.piece)}),'styleCard');
      const name=f.piece?d.pieces[f.piece-1]:d.name;
      b.dataset.vault=d.code;
      if(outfits&&(!f.piece||f.piece===1))b.dataset.notice='Headwear may hide hair and horns.';
      if(outfits&&!f.piece)b.dataset.notice='Replaces the current set and selects sportswear underneath.';
      b.dataset.item=d.code;b.title=[name,d.group,b.dataset.notice].filter(Boolean).join(' · ');
      b.setAttribute('aria-pressed',f.piece?worn[f.piece-1]===d.code:active.includes(d.code));
      b.append(thumb(d),elem('b','',d.code),elem('small','',name));
      if(gear)b.append(elem('em','',gearLabels[keys.indexOf(d.slot)]));
      cards.append(b)
    }
    if(!result.length)el.append(elem('p','','No matches in this collection.'))
  }
  group.onchange=()=>{f.group=group.value;query.value=f.q='';refresh();el.scrollTop=0};
  query.oninput=()=>{f.q=query.value;refresh();el.scrollTop=0};
  refresh()
}
