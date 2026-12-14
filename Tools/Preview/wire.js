// HCC 2, catalog 5. Schema 1 is read strictly before migration. Catalogs 2 and later save signed body controls.
export const catalog=window.labCatalog, presets=window.fitLibrary;
export const names=Object.keys(catalog.morphs).sort();
export const isBody=k=>catalog.morphs[k]==='Body';
export const zero=()=>Object.fromEntries(names.map(k=>[k,0]));
const legacyNames=[
  'BuildLean','BuildHeavy','Muscle','NeckSize','UpperArmSize','ChestSize',
  'WaistSize','HipSize','ThighSize','CalfSize','ChinWidth','ChinHeight',
  'ChinProjection','ChinCleft','TempleWidth','Cheekbones','CheekVolume',
  'NoseWidth','NoseLength','NoseProjection','NostrilWidth','NoseBridge',
  'NoseTipUp','MouthWidth','UpperLip','LowerLip','Philtrum','EarSize','EarLobe','EarAngle'
].sort();
// Freeze the old wire layout so a later catalog cannot change what v2 accepts.
const sizingNames=[
  ...legacyNames.filter(k=>k!=='BuildLean'&&k!=='BuildHeavy'),
  'BodyMass','BellySize','ShoulderWidth','ForearmSize','Glutes','Stature','HandSize',
  'FingerLength','FootSize','ToeLength','HeadSize','NeckLength','TorsoLength',
  'UpperArmLength','ForearmLength','ThighLength','ShinLength','WristSize','AnkleSize',
  'BreastSize','EyeScale','NoseScale','MouthScale','EarScale'
].sort();
const oldNames=[...names,'Beauty'].sort();
export const styleIndex=new Map((catalog.styles?.items??[]).map(o=>[o.code,o]));
export const isHood=s=>!!styleIndex.get(s.cloak)?.hood;
export const vaultIndex=new Map((catalog.vault??[]).map(d=>[d.code,d]));
export const layers=Array.from({length:9},(_,i)=>'Layer'+(i+1));
export const props=['Prop','Sheath','Quiver','Pouch','Harness','GearBelt'];
export const vaultSlots=[...layers,...props,'Horns','Tail'];
export const suitAt=(s,i)=>s.extra?.[layers[i]]?.split('.')[0]||'';
export function covered(s){
  const code=suitAt(s,0);
  return !!s.armor.Head||isHood(s)||/^(ARM-0[1-9]|ARM-1[0-3]|MENS-0[1-3])$/.test(code)
}
function vaultOK(s,k,id){
  const i=layers.indexOf(k),entry=vaultIndex.get(id.split('.')[0]);
  return entry&&(!entry.profile||entry.profile===s.profile)&&
   (i<0?entry.slot===k&&id===entry.code:entry.slot==='Suit'&&id===entry.code+'.'+(i+1))
}
export const headIndex=new Map((catalog.heads??[]).map(h=>[h.id,h]));
const bits=new DataView(new ArrayBuffer(4));
const check=ok=>{if(!ok)throw Error("Incompatible or damaged HCC preset")};
function hex(v,signed=false){
  bits.setFloat32(0,v===0?0:v);
  const n=bits.getUint32(0),mag=n & 0x7fffffff;
  check(n===0 || ((signed || n===mag) && mag>=0x00800000 && mag<=0x3f800000));
  return n.toString(16).padStart(8,'0');
}
// No render definitions are needed by the legacy head and wardrobe generators.
const defs=window.renderData??{revision:1,styles:[{id:'Realistic',defaults:{}}],regions:[],families:[]};
const shaderIndex=new Map(defs.styles.map(d=>[d.id,d]));
const regionIds=new Set(defs.regions.map(d=>d.id));
export const defaultRender=()=>({style:'Realistic',tweaks:{},colors:{}});
const studioKeys=new Set('Portrait Scalp Roughness Scatter Finish Ink InkX InkY InkScale InkTurn Scar ScarX ScarY ScarScale ScarTurn Metal Fabric Leather Scratch Rust Dirt PouchMount PouchX PouchY PouchZ PouchYaw PouchSize'.split(' '));
const runtimeLimits=new Map(Object.entries({Strands:1,Mutable:1,Cloth:1,TuckTop:1,TuckLegs:1,TuckShoes:1,LayerGap:10}));
function validTweak(style,key,value){
  if(style==='Studio'&&runtimeLimits.has(key))return Number.isInteger(value)&&value>=0&&value<=runtimeLimits.get(key);
  if(style==='Studio')return studioKeys.has(key)&&Number.isInteger(value)&&value>=0&&value<=(['Finish','PouchMount'].includes(key)?3:100);
  const row=shaderIndex.get(style);
  if(!row||style==='Realistic')return false;
  const range=defs.families.includes(key)?{min:0,max:100,step:5}:
    Object.hasOwn(row.defaults,key)?defs.controls[key]:null;
  return !!range&&Number.isInteger(value)&&value>=range.min&&value<=range.max&&(value-range.min)%range.step===0
}
function validColor(id,{mode,enabled,hex}){
  return regionIds.has(id)&&typeof enabled==='boolean'&&typeof hex==='string'&&
    (mode==='Custom'?/^[0-9a-f]{6}$/.test(hex):(mode==='Original'||mode==='Monochrome')&&hex==='')
}
function appendRender(lines,r){
  check(shaderIndex.has(r.style));
  const tweaks=[];
  for(const style of Object.keys(r.tweaks).sort()){
    check(style==='Studio'||shaderIndex.has(style));
    for(const key of Object.keys(r.tweaks[style]).sort()){
      const value=r.tweaks[style][key];
      check(validTweak(style,key,value));
      tweaks.push(`${style} ${key} ${value}`)
    }
  }
  const ids=Object.keys(r.colors).sort();
  check(tweaks.length<=512&&ids.length<=768&&ids.length<=regionIds.size);
  lines.push('shader '+r.style,'defaults '+defs.revision,'tweaks '+tweaks.length,...tweaks,'colors '+ids.length);
  for(const id of ids){
    const row=r.colors[id]; check(validColor(id,row));
    lines.push(`${id} ${Number(row.enabled)} ${row.mode} ${row.hex||'-'}`)
  }
}
export function canRender(s,render){
  try{write({...s,render});return true}catch{return false}
}
function encode(s,version,ids){
  check(/^[a-zA-Z0-9_.-]{1,64}$/.test(s.name));
  const gear={...s.armor,...s.extra};
  if(s.head)gear.Face=s.head;
  if(s.hair){
    gear.Hair=s.cut||'Hair';
    if(s.cut&&s.dye)gear.Dye=s.dye;
  }
  if(s.cloak)gear.Cape=s.cloak;
  if(s.wings){
    gear.Wings=s.wings;
    if(s.span&&s.span!==100)gear.Span='Span'+s.span;
    if(s.fold)gear.Fold='Fold'+s.fold;
  }
  if(s.outfit)gear.Outfit=s.outfit;
  if(s.finish)gear.Finish=s.finish;
  const slots=Object.keys(gear).sort();
  const fields=[version===5?'HCC 2':'HCC 1','catalog '+version,'profile '+s.profile,'character '+s.name,
    'seed '+s.seed,'morphs '+ids.length,...ids.map(k=>k+' '+hex(s.v[k],version>=2&&(isBody(k)||(version===3&&k==='Beauty')))),
    'materials 1','SkinTone '+hex(s.v.SkinTone),'equipment '+slots.length];
  for(const k of slots){
    if(version>=4&&vaultSlots.includes(k)){check(vaultOK(s,k,gear[k]));fields.push(k+' '+gear[k]);continue}
    if(k==='Face'){
      check(version>=4&&headIndex.get(gear[k])?.profile===s.profile);
      fields.push(k+' '+gear[k]);continue
    }
    if(version>=4&&(styleIndex.get(gear[k])?.slot===k||catalog.styles?.settings[k]?.includes(gear[k]))){
      fields.push(k+' '+gear[k]);continue
    }
    check(Object.hasOwn(catalog.equipment,k)&&catalog.equipment[k].includes(gear[k]));
    if(!['Hair','Outfit','Finish'].includes(k)){
      const family=catalog.armorSets[gear[k].slice(0,-k.length)];
      check(family?.profiles.includes(s.profile)&&family.slots.includes(k));
    }
    fields.push(k+' '+gear[k])
  }
  if(version===5)appendRender(fields,s.render??defaultRender());
  const wire=fields.join('\n')+'\nend\n';
  check(wire.length<=65536);return wire;
}
export const write=s=>encode(s,catalog.version,names);

export function read(data){
  check(data.length<=65536);
  const lines=data.split('\n');
  let i=0;
  function field(id){
    const value=lines[i++]?.split(' ');
    check(value && value.length===2 && value[0]===id && value[1]);
    return value[1];
  }
  function scalar(k){
    const word=field(k);
    check(/^[a-f0-9]{8}$/.test(word));
    bits.setUint32(0,parseInt(word,16));
    return bits.getFloat32(0);
  }
  const schema=field('HCC');
  const revision=field('catalog');
  check((schema==='1'&&['1','2','3','4'].includes(revision))||(schema==='2'&&revision==='5'));
  const currentGear=revision==='4'||revision==='5';
  const legacy=revision==='1',ids=legacy?legacyNames:revision==='2'?sizingNames:revision==='3'?oldNames:names;
  const s={profile:field('profile'),name:field('character'),seed:field('seed'),v:{},extra:{},hair:false,outfit:'',armor:{},finish:'',head:'',cut:'',dye:'',cloak:'',wings:'',span:100,fold:0};
  check(catalog.profiles.includes(s.profile) && (s.seed==='-'||(/^(0|[1-9][0-9]{0,9})$/.test(s.seed)&&Number(s.seed)<=4294967295)));
  check(field('morphs')===String(ids.length));
  ids.forEach(k=>s.v[k]=scalar(k));
  check(field('materials')==='1');
  s.v.SkinTone=scalar('SkinTone');
  const count=field('equipment');
  const allowed=currentGear?[...Object.keys(catalog.equipment),'Face','Dye','Span','Fold','Wings',...vaultSlots].sort():revision==='3'?Object.keys(catalog.equipment).sort():['Hair','Outfit'];
  check(/^(0|[1-9][0-9]?)$/.test(count)&&Number(count)<=allowed.length);
  for(const id of allowed){
    if(!lines[i]?.startsWith(id+' '))continue;
    const item=field(id);
    if(currentGear&&vaultSlots.includes(id)){check(vaultOK(s,id,item));s.extra[id]=item;continue}
    if(id==='Face'){s.head=item;continue}
    if(currentGear&&styleIndex.get(item)?.slot===id){
      if(id==='Hair'){s.hair=true;s.cut=item}
      else if(id==='Cape')s.cloak=item;
      else s.wings=item;
      continue
    }
    if(currentGear&&catalog.styles?.settings[id]?.includes(item)){
      if(id==='Dye')s.dye=item;
      else s[id.toLowerCase()]=Number(item.slice(id.length));
      continue
    }
    check(catalog.equipment[id]?.includes(item) && (Number(revision)>=3||item!=='OutfitSport'));
    if(id==='Outfit')s.outfit=item;
    else if(id==='Hair')s.hair=true;
    else if(id==='Finish')s.finish=item;
    else s.armor[id]=item;
  }
  s.render=defaultRender();
  if(schema==='2'){
    const r=s.render;
    r.style=field('shader');
    check(shaderIndex.has(r.style)&&field('defaults')===String(defs.revision));
    function size(key,max){
      const n=field(key);
      check(/^(0|[1-9][0-9]{0,4})$/.test(n)&&Number(n)<=max);
      return Number(n)
    }
    const edits=size('tweaks',512);
    for(let n=0;n<edits;n++){
      const parts=lines[i++]?.split(' ');check(parts?.length===3);
      const [style,key,v]=parts;
      check(validTweak(style,key,Number(v)));
      const group=r.tweaks[style]??={};
      check(!Object.hasOwn(group,key));group[key]=Number(v)
    }
    const colors=size('colors',Math.min(768,regionIds.size));
    for(let n=0;n<colors;n++){
      const parts=lines[i++]?.split(' ');check(parts?.length===4);
      const [id,flag,mode,raw]=parts;
      const row={mode,enabled:flag==='1',hex:raw==='-'?'':raw};
      check(validColor(id,row)&&!Object.hasOwn(r.colors,id));r.colors[id]=row
    }
  }
  // Validate ranges, field ordering, equipment count and exact terminator before migration.
  check(encode(s,Number(revision),ids)===data);
  if(legacy){
    const {BuildHeavy,BuildLean,...retained}=s.v;
    // Two valid normal floats may differ by a subnormal. Match the native zero fallback.
    const mass=Math.fround(BuildHeavy-BuildLean);
    s.v={...zero(),...retained,BodyMass:Math.abs(mass)<2**-126?0:mass};
  }else if(revision==='2')s.v={...zero(),...s.v};
  if(revision==='3')delete s.v.Beauty;
  return s;
}
export function roll(s,seed,pins){
  // SplitMix64 as in Session.h. A locked control still consumes its draw.
  let state=BigInt(seed);
  const wrap=x=>BigInt.asUintN(64,x);
  s.seed=String(seed);
  for(const id of [...names,'SkinTone'].sort()){
    state=wrap(state+0x9e3779b97f4a7c15n);
    let x=state;
    x=wrap((x^(x>>30n))*0xbf58476d1ce4e5b9n);
    x=wrap((x^(x>>27n))*0x94d049bb133111ebn);
    x=x^(x>>31n);
    const unit=Number(x>>40n)/16777216;
    if(!pins.has(id))s.v[id]=isBody(id)?unit-.5:unit;
  }
}
