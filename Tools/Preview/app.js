import {shaderPanel,exitPanel,refreshRegions,resetLook} from './shaderPanel.js';
import {installLibrary} from './library.js'
import {studio,notice,thumbnail} from './studio.js'
import {armor,equipped,reconcile} from './wardrobe.js'
import {clearTiles,queueTiles} from './tiles.js'
import {installExport} from "./export.js";
import {exportScene,proofSheet} from "./scene.js";
import {vaultPanel,vaultTabs,clearVault} from './vault.js';
import {stylePanel,styleSlots,resetStyle} from './styles.js';
import {gallery,applyHead,faceKeys} from './gallery.js';
import {read,write,roll,catalog,presets,isBody} from './wire.js';
import {chartPanel,resetChart} from './chart.js';
import {show,detail,frame,play,toggleWire,lighting,angle,snapshot,stature} from './scene.js';
import {clear,switchProfile} from './armor.js';
const $=id=>document.getElementById(id);
let s=read(presets.Female_Average);s.name='Hero';
s.outfit='OutfitSport';
applyHead(s,catalog.heads[0]);s.hair=false;
let baseline=structuredClone(s), category='Heads', compare=false, advanced=false;
let mask=null,queued=0,workspace,library
const redo=[],undo=[],pins=new Set(),face={};
const paths={
  Heads:'M3 4h18v16H3zM12 4v16M5 16c0-3 5-3 5 0m4 0c0-3 5-3 5 0M6 10a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0m9 0a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0',
  Outfits:'M6 3L2 7l2 5 3-1-2 10h14l-2-10 3 1 2-5-4-4-3-1q-3 5-6 0zM7 12h10',
  Horns:'M7 15Q1 13 3 3q1 6 8 7h2q7-1 8-7 2 10-4 12l-1 5H8ZM9 14h.1m5.9 0h.1',
  Tails:'M3 4q7 3 5 10c-2 9 14 10 13-1Q19 2 14 7q-3 3 2 5 2 4-2 5-3 0-2-6 1-8-9-7Z',
  Gear:'M4 8l8-5 8 5v12H4ZM4 9l8 4 8-4M10 12v3h4v-3',
  Hairstyles:'M5 19C1 12 2 3 12 3c9 0 11 8 7 16M4 13Q10 12 13 6q1 4 7 6M7 16q1 4 5 5t5-5',
  Capes:'M8 3l-4 3 3 2-5 12 6-1 4 2 4-2 6 1-5-12 3-2-4-3q-4 4-8 0ZM7 8q5 4 10 0M10 12l-2 7m6-7 2 7',
  Wings:'M12 13 8 8 2 4q0 6 5 8l-3-1q0 4 6 5l2 4 2-4q6-1 6-5l-3 1q5-2 5-8l-6 4-4 5Z',
  'Size chart':'M3 4h18v16H3zM9 4v16M15 4v16M3 10h18M3 15h18',
  Body:'M8 4 4 6 2 11 5 12 7 9 8 13 7 21 11 21 12 15 13 21 17 21 16 13 17 9 19 12 22 11 20 6 16 4 14 7H10Z',
  Breasts:'M8 3v2L3 7l-1 6 3 1 1 7h12l1-7 3-1-1-6-5-2V3M6 12q3 4 6 0 3 4 6 0M8 5l4 3 4-3',
  Rear:'M5 3q1 3-1 7t0 10l7 1 1-5 1 5 7-1q2-6 0-10t-1-7ZM5 7q7 2 14 0M5 15q4 3 7-1 3 4 7 1M12 11v3',
  Head:'M8 21v-4C2 13 4 3 12 3c4 0 7 3 7 7l2 4h-3v3c0 1-1 1-2 1h-2v3M7 9c1-4 5-4 6-4',
  Nose:'M12 3c0 5-6 10-6 13 0 2 4 2 5 3l1 1 2-2h2c3 0 3-4 1-5m-8 3 2 1',
  Mouth:'M2 12c4-2 5-6 10-3 5-3 6 1 10 3-5 8-15 8-20 0m0 0c6 1 14 1 20 0',
  Ears:'M6 9a6 6 0 0 1 12 0c0 6-5 6-5 9 0 4-6 4-6 0M9 9c0-5 6-4 6 0 0 3-3 3-3 5h-2',
  'Shader Style':'M12 3a9 9 0 1 0 0 18 3 3 0 0 0 2-5c-1-1 0-2 1-2h3a4 4 0 0 0 3-4 9 9 0 0 0-9-7M6.5 11h1M9 7h1m3-1h1m2 3h1',
  Skin:'M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5',
  Armor:'M12 2 3 5v6q0 7 9 11 9-4 9-11V5L12 2ZM7 9l5 6 5-6m-5-6v12',
  Wardrobe:'M8 4 2 7l2 5 3-1v10h10V11l3 1 2-5-6-3c-1 4-7 4-8 0Z',
  Expression:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 14q4 5 8 0M8 9v1m8-1v1'
};
const icon=(d,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+d+'"/></svg>';
const lock=locked=>icon('M6 10h12v10H6zM12 14v2M8 10V7a4 4 0 0 1 8 0'+(locked?'v3':''),15);
// Short labels keep both ends of each signed control visible at narrow widths.
const bodyLabels={
  BodyMass:['Body mass','Lean','Heavy','weight fat skinny slim build'],
  BellySize:['Belly','Flatter','Fuller','stomach abdomen gut'],
  WaistSize:['Waist','Narrower','Wider','midsection'],
  ChestSize:['Chest width','Narrower','Wider','torso ribs'],
  BreastSize:['Chest fullness','Flatter','Fuller','bust breasts breast size'],
  BreastCleavage:['Cleavage','Shallower','Deeper','center definition centre depth'],
  BreastSpacing:['Spacing','Closer','Farther apart','gap separation distance'],
  BreastWidth:['Width','Narrower','Wider'],
  BreastHeight:['Height','Shorter','Taller'],
  BreastProjection:['Projection','Flatter','Forward','depth profile'],
  BreastLift:['Lift','Lower','Higher','position drop'],
  BreastUpper:['Upper fullness','Flatter','Fuller','top volume'],
  BreastLower:['Lower fullness','Flatter','Fuller','bottom volume'],
  BreastRoundness:['Roundness','Less round','Rounder','shape curve'],
  BreastAngle:['Angle','Inward','Outward','direction turn'],
  BreastBalance:['Size balance','Right fuller','Left fuller','asymmetry left right size'],
  BreastLevel:['Height balance','Right higher','Left higher','asymmetry left right height'],
  HipSize:['Hips','Narrower','Wider','pelvis'],
  ShoulderWidth:['Shoulders','Narrower','Broader','width'],
  Muscle:['Muscle','Less','More','definition strength'],
  UpperArmSize:['Upper arms','Slimmer','Thicker','biceps triceps'],
  ForearmSize:['Forearms','Slimmer','Thicker','arm'],
  ThighSize:['Thighs','Slimmer','Thicker','upper legs'],
  CalfSize:['Calves','Slimmer','Thicker','lower legs calf'],
  NeckSize:['Neck','Slimmer','Thicker'],
  Glutes:['Rear / glutes','Flatter','Fuller','butt buttocks rear end seat'],
  GluteCrease:['Crease','Shallower','Deeper','center definition centre depth'],
  GluteProjection:['Projection','Flatter','Back','depth profile'],
  Stature:['Overall size','Tiny','Giant','stature height size scale overall'],
  HeadSize:['Head size','Tiny','Huge','skull'],
  EyeScale:['Eyes','Tiny','Huge','eye size'],
  NoseScale:['Nose size','Tiny','Huge'],
  MouthScale:['Mouth size','Tiny','Huge','lips'],
  EarScale:['Ears','Tiny','Huge','ear size'],
  HandSize:['Hands','Tiny','Huge','hands palms'],
  FingerLength:['Fingers','Shorter','Longer','length digits'],
  FootSize:['Feet','Tiny','Huge','foot shoes'],
  ToeLength:['Toes','Shorter','Longer','length'],
  NeckLength:['Neck length','Shorter','Longer'],
  TorsoLength:['Torso length','Shorter','Longer','height spine'],
  UpperArmLength:['Upper arm length','Shorter','Longer','arms'],
  ForearmLength:['Forearm length','Shorter','Longer','arms'],
  ThighLength:['Thigh length','Shorter','Longer','legs'],
  ShinLength:['Shin length','Shorter','Longer','calf legs'],
  WristSize:['Wrists','Thinner','Thicker'],
  AnkleSize:['Ankles','Thinner','Thicker']
};
const sections={
  Build:['BodyMass','Stature','Muscle'],
  Torso:['ChestSize','BreastSize','BellySize','WaistSize','HipSize','Glutes','ShoulderWidth','TorsoLength'],
  Arms:['UpperArmSize','UpperArmLength','ForearmSize','ForearmLength','WristSize','HandSize','FingerLength'],
  Legs:['ThighSize','ThighLength','CalfSize','ShinLength','AnkleSize','FootSize','ToeLength'],
  Head:['HeadSize','EyeScale','NoseScale','EarScale','MouthScale','NeckSize','NeckLength']
};
function detailSections(prefix,size,center){
  const keys=(...suffixes)=>suffixes.map(suffix=>prefix+suffix);
  return {
    Shape:[size,center,...keys('Spacing','Width','Height')],
    Profile:keys('Projection','Lift','Upper','Lower','Roundness','Angle'),
    Balance:keys('Balance','Level')
  }
}
const panels={
  Body:sections,
  Breasts:detailSections('Breast','BreastSize','BreastCleavage'),
  Rear:detailSections('Glute','Glutes','GluteCrease')
};
const shared={Breasts:Object.values(panels.Breasts).flat(),Rear:Object.values(panels.Rear).flat(),
  Head:sections.Head.slice(0,5),Nose:['NoseScale'],Mouth:['MouthScale'],Ears:['EarScale']};
for(const k of shared.Rear)bodyLabels[k]??=bodyLabels[k.replace('Glute','Breast')];
const chestTitle=()=>s.profile==='Male'?'Pectorals':'Breasts';
const sectionTitle=id=>id==='Breasts'?chestTitle():id==='Head'?'Face details':({Wardrobe:'Base clothing',Outfits:'Outfits',Delivery:'Export options',Start:'Characters',Equipped:'Currently worn','Shader Style':'Shader Style',Gear:'Gear'})[id]||id;
const words=k=>k.replace(/([a-z])([A-Z])/g,'$1 $2');
function label(k){
  const searching=$('search').value.trim();
  if(k==='BreastSize'&&(category==='Breasts'||searching))
    return s.profile==='Male'?'Pectoral size':'Breast size';
  if(k==='BreastCleavage'&&s.profile==='Male')return 'Center definition';
  if(k==='Glutes'&&(category==='Rear'||searching))return 'Rear size';
  if(searching&&shared.Rear.includes(k))return 'Rear '+bodyLabels[k][0].toLowerCase();
  if(searching&&shared.Breasts.includes(k)&&k!=='BreastCleavage')
    return (s.profile==='Male'?'Pectoral ':'Breast ')+bodyLabels[k][0].toLowerCase();
  return bodyLabels[k]?.[0]??words(k)
}
const btn=(text,click,cls='')=>{const b=document.createElement('button');b.textContent=text;b.onclick=click;b.className=cls;return b};
const status=msg=>$('status').textContent=msg;
function select(root,value){
  for(let b of $(root).children){b.classList.toggle('sel',b.textContent===value);b.setAttribute('aria-pressed',b.textContent===value)}
}
const refs=Object.fromEntries(Object.entries(presets).map(([key,value])=>[key,read(value)]));
function updateFit(){
  const match=Object.keys(refs).find(key=>key.startsWith(s.profile+'_')&&
    Object.keys(catalog.morphs).filter(k=>catalog.morphs[k]==='Body'&&!faceKeys.includes(k))
    .every(id=>Math.abs(refs[key].v[id]-s.v[id])<1e-6));
  $('fit').value=match?match.split('_')[1]:'Custom'
}
let serial=0;
async function render(){
  const ticket=++serial;updateFit();
  const state=compare?baseline:mask?structuredClone(s):s;
  if(mask&&!compare)mask(state)
  $('save').disabled=$('export').disabled=true;
  if($('family').textContent!==state.profile.toUpperCase())status('Loading anatomy…');
  $('family').textContent=state.profile.toUpperCase();
  $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
  $('compareBadge').hidden=!compare;
  $('compare').classList.toggle('sel',compare);
  $('compare').setAttribute('aria-pressed',compare);
  $('library').disabled=compare||!!mask;
  $('controls').inert=compare;$('styleTools').inert=compare;$('headTools').inert=compare;
  select('profiles',state.profile);
  try{
    await show(state,face);
    if(ticket===serial){
      $('save').disabled=$('export').disabled=compare||!!mask;
      if(!compare)refreshRegions();
      status(compare?'Viewing saved state':mask?'Preview only':'Ready')
    }
  }catch(e){
    if(ticket!==serial)return
    $('loading').hidden=false
    $('loading').textContent=e.message.startsWith('Missing Offline/')?e.message:'3D preview unavailable. Check WebGL 2 in your browser.';
    status(e.message);console.error(e)
  }
}
function remember(){
  mask=null
  undo.push({s:structuredClone(s),face:{...face},name:$('name').value})
  if(undo.length>64)undo.shift()
  redo.length=0;compare=false
  library?.changed()
}
function schedule(){
  if(!queued)queued=requestAnimationFrame(()=>{queued=0;render()})
}
function commit(fn){
  remember()
  const old=s,priorProp=s.extra.Prop
  fn()
  if(s===old)reconcile(undo.at(-1).s,s)
  draw();render()
  if(category==='Gear'&&s.extra.Prop&&priorProp!==s.extra.Prop)goToView('Hand')
}
function restore(a,b){
  if(!a.length)return;
  compare=false;mask=null
  b.push({s,face:{...face},name:$('name').value})
  const item=a.pop();s=item.s;$('name').value=item.name
  for(const k of Object.keys(face))delete face[k]
  Object.assign(face,item.face)
  library.changed();draw();render()
}
function loadCharacter(next){
  commit(()=>{
    s=next;baseline=structuredClone(s);$('name').value=s.name
    catalog.expressions.forEach(k=>face[k]=0)
    if(s.seed!=='-')$('seed').value=s.seed
  })
}
function go(id){
  mask=null
  category=id;$('search').value='';draw();$('controls').scrollTop=0
  if(!workspace.locked&&!['Start','Favorites','Delivery','Motion','Shader Style','Equipped'].includes(id)){
    goToView(panelView(id));if(['Capes','Wings','Tails'].includes(id))angle('Back')
  }
  render()
}
function control(k,expression){
  const values=expression?face:s.v,signed=isBody(k);
  const box=document.createElement('div');box.className='control'+(signed?' signed':'');
  if(['BodyMass','BreastCleavage','GluteCrease'].includes(k))box.classList.add('mass');
  box.innerHTML='<div class="row"><label for="r'+k+'">'+label(k)+'</label><span class="fill"></span><output></output></div><input id="r'+k+'" type="range" step=".01" min="'+(signed?-1:0)+'" max="1">';
  const row=box.firstChild,r=box.lastChild,counter=box.querySelector('output');
  if(signed){
    const [,lo,hi]=bodyLabels[k];
    box.insertAdjacentHTML('beforeend','<div class="ends" aria-hidden="true"><span>'+lo+'</span><span>'+hi+'</span></div>');
    r.title=lo+' ↔ '+hi+' · Center to reset';
  }
  let started=false;
  function refresh(){
    const n=values[k]??0;r.value=n;
    const units=Math.round(n*100);
    counter.value=(signed&&units>0?'+':'')+units;
    if(k==='Stature')counter.value=Math.round(stature(n)*1000)/10+'%';
    if(signed){
      const [,lo,hi]=bodyLabels[k];
      r.setAttribute('aria-valuetext',units===0?'Neutral':(units<0?lo:hi)+' '+Math.abs(units)+' of 100');
    }
    const pos=signed?50+50*n:100*n;
    r.style.setProperty('--start',(signed?Math.min(50,pos):0)+'%');
    r.style.setProperty('--stop',(signed?Math.max(50,pos):pos)+'%')
  }
  if(!expression){
    const pin=btn('',()=>{if(pins.has(k))pins.delete(k);else pins.add(k);lockUI()});
    function lockUI(){
      pin.innerHTML=lock(pins.has(k));pin.classList.toggle('sel',pins.has(k));
      pin.title=(pins.has(k)?'Unlock ':'Lock ')+label(k)+' for randomization';
      pin.setAttribute('aria-label',pin.title)
    }
    lockUI();row.append(pin)
  }
  const reset=btn('↺',()=>{remember();values[k]=k==='SkinTone'?.15:0;refresh();render()});
  reset.title='Reset '+label(k);reset.setAttribute('aria-label',reset.title);row.append(reset);
  r.oninput=()=>{if(!started)remember();started=true;values[k]=Number(r.value);refresh();library.changed();schedule()};
  r.onchange=()=>{started=false};
  refresh();$('controls').append(box)
}
import {surfacePanel,clearSurface} from './surface.js';
function draw(){
  const el=$('controls'),q=$('search').value.trim().toLowerCase();
  $('chestTab').lastChild.textContent=chestTitle();
  clearTiles(el);el.replaceChildren();workspace.sync(category,q);$('category').textContent=q?'Search':sectionTitle(category);
  const shader=!q&&category==='Shader Style';
  $('resetCat').hidden=!!q||shader||['Start','Favorites','Delivery','Equipped','Motion'].includes(category);
  $('search').hidden=false;
  if(!shader)exitPanel();
  $('depth').style.display=(!q&&['Head','Nose'].includes(category))?'flex':'none';
  $('jump').hidden=!!q||category!=='Body';
  $('tip').hidden=!!q||!['Body','Head','Nose','Mouth','Ears'].includes(category);
  $('neckline').hidden=!!q||category!=='Breasts'||s.profile!=='Female';
  $('wearDay').hidden=s.outfit==='OutfitA'&&!s.armor.Chest&&!s.armor.Cape&&!s.cloak;
  $('wearDay').textContent=s.armor.Chest||s.armor.Cape||s.cloak?'Remove cuirass & cape, wear Daywear':'Wear Daywear';
  $('headTools').hidden=!!q||category!=='Heads';
  $('headTools').inert=compare;
  const vault=!q&&vaultTabs.includes(category);
  $('styleTools').hidden=!vault&&(!!q||!styleSlots[category]);
  if(!q&&category==='Start'){
    el.innerHTML='<h4>Starter looks</h4>'
    for(const [name,data] of Object.entries(window.studioLooks||{})){
      const look=read(data)
      el.append(btn(name+'  ·  '+look.profile,()=>{loadCharacter(look);go('Equipped');goToView('Full body')},'choice'))
    }
    el.insertAdjacentHTML('beforeend','<h4>Fit presets</h4>')
    for(const [id,data] of Object.entries(presets))if(id.startsWith(s.profile+'_')){
      el.append(btn(id.split('_')[1],()=>{loadCharacter(read(data));go('Body')},'choice'))
    }
    el.append(btn('Browse your library',()=>$('library').click(),'choice'))
    return
  }
  if(!q&&category==='Favorites'){workspace.results(el,'',true);return}
  if(!q&&category==='Delivery'){
    el.innerHTML='<h4>Editable character</h4><p>Keep an HCC file to edit your sliders, wardrobe and shader choices later.</p>'
    el.append(btn('Save preset',()=>$('save').click(),'choice'))
    el.insertAdjacentHTML('beforeend','<h4>Rendered portrait</h4><p>Capture the current camera, lighting and shader style.</p>')
    el.append(btn('Save PNG',()=>$('snapshot').click(),'choice'))
    el.append(btn('Save front, side and back',()=>proofSheet(s.name,s.render),'choice'))
    el.append(btn('Save all 11 shader styles',()=>proofSheet(s.name,s.render,true),'choice'))
    el.insertAdjacentHTML('beforeend','<h4>3D model</h4><p>Review geometry, animation and materials for your destination.</p>')
    el.append(btn('Review export',()=>$('export').click(),'choice primary'));return
  }
  if(!q&&category==='Motion'){
    el.innerHTML='<h4>Body animation</h4>'
    for(const b of $('motion').children)el.append(btn(b.textContent,()=>b.click(),'choice'))
    el.insertAdjacentHTML('beforeend','<h4>Secondary motion</h4>')
    for(const id of ['Wings','Tails','Capes'])el.append(btn(id,()=>go(id),'choice'))
    el.append(btn('Toggle cape simulation',()=>$('cloth').click(),'choice'))
    return
  }
  if(!q&&category==='Equipped'){
    equipped(el,s,commit,btn,go,value=>{mask=value;render()});return
  }
  if(shader){shaderPanel(el,s,commit,remember,schedule,status);return}
  if(vault){
    vaultPanel(el,s,category,commit);
    if(category==='Gear'||category==='Outfits'){
      const tools=document.createElement('details'),summary=document.createElement('summary');
      summary.textContent='Shield preview, outfit wear and pouch placement';
      tools.className='inventory';tools.append(summary);
      surfacePanel(tools,s,remember,schedule,true);
      tools.append(btn('Reset wear and placement',()=>commit(()=>clearSurface(s,true))));
      el.prepend(tools)
    }
    return
  }
  if(!$('styleTools').hidden){
    stylePanel(el,s,category,commit,remember,schedule)
    if(category==='Hairstyles'){
      const views=document.createElement('div')
      views.className='switch';views.id='tileView'
      for(const name of ['Front','Side','Back']){
        views.append(btn(name,()=>{
          select('tileView',name)
          for(const card of el.querySelectorAll('[data-item]'))queueTiles(card,s.profile,name.toLowerCase())
          if(!workspace.locked)angle(name)
        }))
      }
      $('styleTools').append(views);select('tileView','Front')
    }
    return
  }
  if(!q&&category==='Heads'){
    gallery(el,s,commit,()=>{if(!$('views').querySelector('.sel')?.textContent.includes('Face'))goToView('Face')});return
  }
  if(!q&&category==='Size chart'){
    chartPanel(el,s,btn,remember,render,commit,mode=>{goToView('Full body');angle(mode)});return
  }
  if(!q&&panels[category]){
    for(const [title,ids] of Object.entries(panels[category])){
      const heading=document.createElement('h4');
      heading.textContent=title==='Balance'?'Balance · character’s sides':title;
      heading.id='section'+title;el.append(heading);
      ids.forEach(id=>control(id,false))
    }
    updateJump();return
  }
  if(!q&&category==='Armor'){armor(el,s,commit,icon,btn);return}
  if(!q&&category==='Skin'){
    el.insertAdjacentHTML('beforeend','<h4>Complexion</h4><p>The tint stays with your character when you change heads.</p>')
    el.append(btn('Use this head’s default tint',()=>commit(()=>s.v.SkinTone=.15),'choice'))
    const scale=document.createElement('div');scale.className='toneRow'
    for(const t of [0,.15,.3,.45,.6,.75,.9,1]){
      const b=btn('',()=>commit(()=>s.v.SkinTone=t))
      const rgb=catalog.heads.find(h=>h.id===s.head)?.rgb||[.88,.74,.65]
      b.style.backgroundColor='rgb('+rgb.map(v=>Math.round(v*255*Math.pow(1-.8*t,.45))).join(',')+')'
      b.title='Tint '+Math.round(t*100)+'%';b.setAttribute('aria-label',b.title);scale.append(b)
    }
    el.append(scale)
  }
  if(!q&&category==='Wardrobe'){
    const choice=(name,active,fn)=>el.append(btn(name,()=>commit(fn),'choice'+(active?' sel':'')));
    el.innerHTML='<h4>Clothing</h4>';
    for(let [k,title] of [['OutfitSport',s.profile==='Female'?'Sports bra + biker shorts':'Fitted A-shirt + biker shorts'],['','Base layer'],['OutfitA','Daywear  /  Jade'],['OutfitB','Trail leather  /  Oxblood']]){
      choice(title,s.outfit===k,()=>{clearVault(s,'Outfits');s.outfit=k})
    }
    el.insertAdjacentHTML('beforeend','<h4>Hair</h4>');
    choice('Swept crop',s.hair&&!s.cut,()=>{s.hair=true;s.cut=s.dye=''});choice('Shaved',!s.hair,()=>s.hair=false);
    if(s.armor.Head)el.insertAdjacentHTML('beforeend','<p>The helm hides your hair selection. Remove it under Armor to see the change.</p>');
    return
  }
  const entries={...catalog.morphs,SkinTone:'Skin',...Object.fromEntries(catalog.expressions.map(k=>[k,'Expression']))};
  if(!q&&shared[category]){
    shared[category].forEach(k=>control(k,false));
    el.insertAdjacentHTML('beforeend','<h4>Details</h4>')
  }
  let count=0;
  for(const [k,group] of Object.entries(entries)){
    const section=Object.keys(sections).find(name=>sections[name].includes(k));
    const chest=shared.Breasts.includes(k)?'chest breasts bust pectorals pecs':'';
    const rear=shared.Rear.includes(k)?'rear glutes butt buttocks seat':'';
    const terms=[k,words(k),label(k),group,section,chest,rear,...(bodyLabels[k]??[])].join(' ').toLowerCase();
    if(q?!q.split(/\s+/).every(word=>terms.includes(word)):group!==category)continue;
    if(!q&&!advanced&&['Head','Nose'].includes(group)&&count>=5)break;
    control(k,group==='Expression');count++
  }
  if(!count&&$('matches').hidden)el.textContent='No matching controls or assets.';
  if(!q&&category==='Skin')surfacePanel(el,s,remember,schedule);
  if(!q&&category==='Expression')el.insertAdjacentHTML('beforeend','<p>Expressions are preview poses. Your preset stores the underlying face.</p>');
}
function panelView(id){
  if(id==='Breasts')return 'Chest';
  if(id==='Rear')return 'Rear view';
  if(id==='Gear'&&s.extra.Prop)return 'Hand';
  return ['Horns','Hairstyles','Heads','Head','Nose','Ears','Mouth','Expression'].includes(id)?'Face':'Full body'
}
function goToView(id){
  if(workspace?.locked)return
  frame(id);select('views',id)
}
function switcher(id,click){
  return [...$(id).children].forEach(b=>b.onclick=()=>{select(id,b.textContent);click(b.textContent)})
}
workspace=studio({state:()=>s,go,commit,btn,paths,icon,label:sectionTitle})
$('searchOpen').onclick=()=>{$('search').focus();$('search').select()}
library=installLibrary({state:()=>s,open:loadCharacter,notice,image:thumbnail})
switcher('profiles',id=>commit(()=>{
  if(id!==s.profile)s.head='';
  switchProfile(s,id)
}));
$('wearDay').onclick=()=>commit(()=>{clearVault(s,'Outfits');s.outfit='OutfitA';delete s.armor.Chest;delete s.armor.Cape;s.cloak=''});
switcher('views',frame);
for(const b of $('angles').children)b.onclick=()=>{
  if($('views').lastElementChild.classList.contains('sel'))select('views','Full body');
  angle(b.textContent)
};
$('lod').onchange=()=>detail();
$('fullMesh').onchange=$('collisions').onchange=$('cloth').onchange=$('guard').onchange=()=>render();
$('paired').onchange=()=>{
  const toggle=$('gearPose');
  if(toggle)toggle.refresh();
  render()
};
$('snapshot').onclick=()=>snapshot($('name').value.replace(/[^a-z0-9_-]/ig,'_')||'Hero');switcher('motion',play);
switcher('depth',id=>{advanced=id==='Advanced';draw()});
function updateJump(){
  if($('jump').hidden)return;
  const controls=$('controls'),box=controls.getBoundingClientRect(),focused=document.activeElement;
  const titles=Object.keys(sections);
  let current=titles.filter(title=>$('section'+title).getBoundingClientRect().top<=box.top+24).pop()||'Build';
  if(controls.scrollTop+controls.clientHeight>=controls.scrollHeight-2)current=titles.at(-1);
  if(controls.contains(focused)&&focused.type==='range'){
    const bounds=focused.getBoundingClientRect();
    if(bounds.top>=box.top&&bounds.bottom<=box.bottom){
      current=titles.find(title=>sections[title].includes(focused.id.slice(1)))||current
    }
  }
  select('jump',current)
}
for(const [name,ids] of Object.entries(sections)){
  const jump=btn(name,()=>{
    $('section'+name).scrollIntoView({block:'start'});
    $('r'+ids[0]).focus({preventScroll:true});updateJump();
    if(['Face','Chest','Rear view'].includes($('views').querySelector('.sel')?.textContent))goToView('Full body')
  });
  jump.title='Jump to '+name;jump.setAttribute('aria-label',jump.title);$('jump').append(jump)
}
$('controls').onscroll=updateJump;
$('controls').onfocusin=updateJump;
$('search').oninput=()=>{
  draw();$('controls').scrollTop=0;
  const first=$('controls').querySelector('input')?.id.slice(1);
  let view=panelView(category);
  if($('search').value.trim()){
    if(!first)return;
    const face=shared.Head.includes(first)||(!isBody(first)&&first!=='SkinTone');
    view=shared.Breasts.includes(first)?'Chest':shared.Rear.includes(first)?'Rear view':face?'Face':'Full body';
  }
  if($('views').querySelector('.sel')?.textContent!==view)goToView(view)
};
$('fit').onchange=()=>commit(()=>{
  let source=read(presets[s.profile+'_'+$('fit').value]);
  for(const [k,g] of Object.entries(catalog.morphs))if(g==='Body'&&!faceKeys.includes(k))s.v[k]=source.v[k];
  s.seed='-'
});
$('roll').onclick=()=>{
  const n=$('seed').valueAsNumber;
  if(!Number.isInteger(n)||n<0||n>4294967295)return status('Use a seed from 0 to 4294967295');
  commit(()=>roll(s,n,pins));$('seed').value=(n+1)>>>0
};
$('compare').onclick=()=>{mask=null;compare=!compare;if(compare)exitPanel();else draw();render()};
$('reset').onclick=()=>commit(()=>{s=read(presets[s.profile+'_Average']);s.outfit='OutfitSport';catalog.expressions.forEach(k=>face[k]=0)});
$('resetCat').onclick=()=>{
  if(category==='Expression'){remember();catalog.expressions.forEach(k=>face[k]=0);draw();render();return}
  commit(()=>{
    if(vaultTabs.includes(category))clearVault(s,category);
    if(styleSlots[category])resetStyle(s,category);
    if(category==='Size chart')resetChart(s);
    if(category==='Heads')applyHead(s,null);
    if(category==='Armor'){clear(s);clearVault(s,'Armor')}
    if(category==='Wardrobe')s.outfit='OutfitSport'
    if(category==='Skin'){s.v.SkinTone=.15;clearSurface(s)}
    for(const [k,g] of Object.entries(catalog.morphs))if(g===category||shared[category]?.includes(k))s.v[k]=0
  })
};
$('wire').onclick=()=>$('wire').classList.toggle('sel',toggleWire());
$('light').onclick=()=>$('light').textContent='☼  '+lighting();
$('undo').onclick=()=>restore(undo,redo);
$('redo').onclick=()=>restore(redo,undo);
window.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!['text','search','number'].includes(e.target.type)){
    e.preventDefault();$(e.shiftKey?'redo':'undo').click()
  }
});
$('save').onclick=()=>{
  const id=$('name').value.trim();
  if(!/^[a-zA-Z0-9_.-]{1,64}$/.test(id))return status('Use letters, numbers, _, . or -');
  s.name=id;
  let content;try{content=write(s)}catch(e){status('Preset rejected. Check colors and equipment.');return}
  const url=URL.createObjectURL(new Blob([content],{type:'application/octet-stream'}));
  const a=document.createElement('a');a.href=url;a.download='Look_'+id+'.hcc';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
  baseline=structuredClone(s);library.mark();library.recent(content);status('Exported '+id)
};
$('open').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const f=$('file').files[0];$('file').value='';if(!f)return;
  try{
    if(f.size>65536)throw Error('Preset exceeds 64 KB');
    const loaded=read(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await f.arrayBuffer()));
    loadCharacter(loaded);library.mark();library.recent(write(loaded))
  }catch(e){status(e.message);notice(e.message)}
};
goToView('Face');select('depth','Basic');draw();render();
installExport({getScene:exportScene,getState:()=>s,status});
