// One independent slot per mesh. Hair remains in the preset while a helm hides it.
import {layers,vaultIndex,catalog,isHood} from './wire.js';
const rows=[
  ['Head','Helm','Open sallet','Crested helm with cheek guards. It hides the swept crop until removed.','M4 12a8 8 0 0 1 16 0v8l-5 2v-8l3-2H6l3 2v8l-5-2ZM12 4V1'],
  ['Shoulders','Pauldrons','Layered pair','Overlapping plates with gold-edged shoulder caps.','M2 15v-3a6 6 0 0 1 8-6v7l-6 5-2-3Zm20 0v-3a6 6 0 0 0-8-6v7l6 5 2-3Z'],
  ['Chest','Cuirass','Breastplate','A raised gorget, sun crest and four overlapping waist plates.','M7 3 4 5l2 6v8l6 3 6-3v-8l2-6-3-2a5 5 0 0 1-10 0ZM6 12l6 3 6-3M12 15v7'],
  ['Cape','Cape','Mantle & train','A clasped collar and pleated train. Turn to Back to see the embroidery.','M8 3q4 3 8 0l5 17-6-1-3 2-3-2-6 1L8 3Zm2 6-1 10m5-10 1 10'],
  ['BackGear','Back gear','Field journal','A leather journal with gilt corners and clasp. View from the back.','M5 4a2 2 0 0 1 2-2h12v17H7a2 2 0 0 0 0 4h12M5 4v17m4-19v17m3-12h4'],
  ['Hands','Bracers','Hand plates','Vambraces with hinged plates over the hands and open fingers.','m6 5 3 14h6l3-14-6-2-6 2Zm1 4 5-2 5 2m-8 7h6'],
  ['Belt','Belt','Hip guards','Clasp, overlapping tassets and embroidered front panel.','M2 8H9V6H15V8H22V16H15V18H9V16H2ZM9 8V16M15 8V16M12 12H17'],
  ['Legs','Greaves','Thigh & shin','Fitted thigh shells, knee guards and fluted greaves.','M5 3h14l-1 9-1 9h-4l-1-13-1 13H7l-1-9L5 3Zm1 9 5 1m2 0 5-1'],
  ['Feet','Sabatons','Foot plates','Segmented metal footwear fitted over the underlying shoes.','M4 3h10l-1 9 7 4q2 1 1 5H4V3ZM4 7h9M4 17h8']
];
const collections={
  Samurai:['Samurai','Crescent kabuto, lacquered plates and a removable sashimono.'],
  Obsidian:['Obsidian','Blackened steel, gold guards and a floor-length black cape.'],
  Mirror:['Mirror','Polished steel with pale leather straps and gold guards.'],
  Dawn:['Dawnwarden','Sunburst plate, embroidered mantle and a field journal.']
};
const groups=catalog.armorSets;
const family=(item,id)=>item?.slice(0,-id.length);
const activeSet=s=>s.style||family(s.armor.Chest,'Chest')||
  Object.entries(s.armor).map(([id,value])=>family(value,id))[0]||'Dawn';
const compatible=(style,profile)=>groups[style].profiles.includes(profile);
export function full(s,style=activeSet(s)){
  for(const k of layers)delete s.extra[k];
  delete s.extra.Horns;
  s.style=style;s.outfit='OutfitB';
  if(style!=='Dawn')s.finish='';
  if(groups[style].slots.includes('Cape')||(isHood(s)&&groups[style].slots.includes('Head')))s.cloak='';
  s.armor=Object.fromEntries(groups[style].slots.map(id=>[id,style+id]));
}
export function switchProfile(s,profile){
  const style=activeSet(s);
  for(const [id,value] of Object.entries(s.armor))
    if(!compatible(family(value,id),profile))delete s.armor[id];
  for(const k of layers){
    const type=vaultIndex.get(s.extra[k]?.split('.')[0])?.profile;
    if(type&&type!==profile)delete s.extra[k]
  }
  s.profile=profile;
  if(!compatible(style,profile))delete s.style;
}
function replaceLayer(s,id){
  const matching={Head:[1],Shoulders:[2],Chest:[3],Hands:[4,5],Belt:[6],Legs:[7,8],Feet:[9]};
  for(const n of matching[id]??[])delete s.extra['Layer'+n];
  if(id==='Head')delete s.extra.Horns
}
export const clear=s=>{s.style=activeSet(s);s.armor={};s.finish=''};
export function armorPanel(el,s,commit,icon,btn){
  const style=activeSet(s),count=Object.keys(s.armor).length;
  const hasDawn=style==='Dawn'||Object.values(s.armor).some(v=>v.startsWith('Dawn'));
  const sets=Object.keys(collections).filter(k=>compatible(k,s.profile));
  const control=(text,fn,cls,id)=>{
    const b=btn(text,()=>{
      const y=el.scrollTop;
      commit(fn);
      document.getElementById(id)?.focus({preventScroll:true});el.scrollTop=y
    },cls);
    b.id=id;return b
  };
  el.innerHTML='<div class="armTitle"><div><small>Armory</small><strong>'+collections[style][0]+'</strong></div><span>'+count+' equipped</span></div><div class="collections"></div><div class="armorOps"></div>'+
    (hasDawn?'<h4>Dawnwarden finish</h4><div class="finishes"></div>':'')+
    '<h4>Equipment</h4><div class="slots"></div>';
  for(const id of sets){
    const [label,desc]=collections[id];
    const b=control(label,()=>full(s,id),style===id?'sel':'','set'+id);
    b.title=desc;b.dataset.item=id;b.dataset.notice='Replaces the complete set and selects Trail leather underneath.';b.setAttribute('aria-pressed',style===id);
    el.querySelector('.collections').append(b);
  }
  const all=control('Equip full set',()=>full(s,style),'','suit');
  all.title=collections[style][1];
  const off=control('Remove these pieces',()=>{s.style=style;s.armor={}},'','strip');
  off.disabled=!count;
  el.querySelector('.armorOps').append(all,off);
  if(hasDawn)for(const id of ['Dawn','Frost','Ember']){
    const active=(s.finish||'Dawn')===id;
    const b=control(id,()=>s.finish=id==='Dawn'?'':id,active?'sel':'','finish'+id);
    b.setAttribute('aria-pressed',active);
    el.querySelector('.finishes').append(b)
  }
  for(const [id,title,sub,tip,d] of rows){
    const active=!!s.armor[id],value=family(s.armor[id],id);
    const options=sets.filter(k=>groups[k].slots.includes(id));
    const suggested=options.includes(style)?style:options[0];
    const row=document.createElement('div');
    const b=control('',()=>{
      s.style=style;
      if(active)delete s.armor[id];else {if(id==='Cape'||(id==='Head'&&isHood(s)))s.cloak='';replaceLayer(s,id);s.armor[id]=suggested+id;}
    },active?'equipped':'','slot'+id);
    b.title=(value||suggested)==='Dawn'?tip:collections[value||suggested][1];
    b.setAttribute('aria-label',title);b.setAttribute('aria-pressed',active);
    const display=({Hands:'Arms & hands',Legs:'Leg armor',Feet:'Footwear'})[id]||title;
    b.innerHTML=icon(d,18)+'<strong>'+display+'</strong><i>'+(active?icon('M5 12l5 5L20 6',14):'')+'</i>';
    const pick=document.createElement('select');
    pick.setAttribute('aria-label',title+' style');pick.id='pick'+id;
    pick.add(new Option('None',''));
    for(const k of options)pick.add(new Option(collections[k][0],k));
    pick.value=value||'';
    pick.onchange=()=>{
      const y=el.scrollTop;
      commit(()=>{s.style=style;if(pick.value){if(id==='Cape'||(id==='Head'&&isHood(s)))s.cloak='';replaceLayer(s,id);s.armor[id]=pick.value+id;}else delete s.armor[id]});
      document.getElementById(pick.id)?.focus({preventScroll:true});el.scrollTop=y;
    };
    row.append(b,pick);
    el.querySelector('.slots').append(row)
  }
  el.insertAdjacentHTML('beforeend','<p class="armorNote">Mix pieces with the menus. Remove the helm to restore the selected hair.</p>')
}
