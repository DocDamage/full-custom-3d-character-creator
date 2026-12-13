// Only semantic IDs reach HCC. Indices belong to the current GPU lookup table.
import {BufferAttribute} from 'three';
const {regions,families}=window.renderData;
export const index=new Map(regions.map((r,i)=>[r.id,{...r,no:i+1}]));
export const byNo=i=>regions[i-1];
const registered=new WeakMap();
function source(mesh){
  const key=mesh.material.name;
  if(mesh.equipment)return ['Armor.'+mesh.equipment,key];
  if(key==='Eyes')return ['Eyes.Left'];
  if(key.startsWith('Skin'))return ['Body',key];
  if(/^(Tongue|Teeth|Lashes|Brows)$/.test(key))return ['Face.'+key];
  if(/^Hair(Root|Tip)/.test(key))return ['Hair.Crop',key];
  if(/^(Day|Sport|Base|Trail)/.test(key)){
    const id=key.startsWith('Day')?'OutfitA':key.startsWith('Trail')?'OutfitB':key.startsWith('Sport')?'OutfitSport':'Base';
    return ['Clothing.'+id,key]
  }
  if(mesh.parent.name==='HeadAnatomy')return ['Face.'+mesh.name.split('_')[0]];
  if(/^(ARM|MENS|DRES)-\d+\.\d$/.test(mesh.name))return ['Outfits.'+mesh.name,key.split('_').pop()];
  let root=mesh.parent;
  while(root&&!root.userData.labCode&&!/^[A-Z0-9]+-\d\d$/.test(root.name))root=root.parent;
  if(!root)return [];
  const code=root.name||root.userData.labCode;
  if(key.startsWith('Hair '))return ['Hair.'+key.split(' ')[1]];
  if(code.startsWith('CP-'))return ['Capes.'+code,key.split(' ').pop()];
  if(key.startsWith('Wing_')){
    // The model faces +Z. A right wrist is at negative X.
    const side={Left:'Right',Right:'Left',Mount:'Mount'}[mesh.parent.name];
    return ['Wings.'+code+'.'+side,key.slice(5)]
  }
  return ['Accessories.'+code,key.split(/[ _]/).pop()]
}
// Bind-space components for the two tied ends, rosette, central boss and crest.
// These ranges reference the original split primitives. All four index LODs
// share their vertex streams. Never save a vertex ID in an appearance file.
function knotMask(material,male){
  switch(material){
    case 'SamuraiGold':return i=>i>=228&&i<=732;
    case 'SamuraiIron':return i=>i<=67;
    case 'SamuraiBraid':return male?i=>i>=734&&i<=749||i>=924&&i<=939:i=>i>=726&&i<=741||i>=914&&i<=929;
  }
}
export function bindRegions(mesh,profile){
  if(registered.has(mesh))return registered.get(mesh);
  const [id,key]=source(mesh),piece=index.get(id);
  if(!piece)throw Error('Missing shader region for '+mesh.name+' '+mesh.material.name+' '+id);
  const material=index.get(id+'.'+key)||piece,refs=new Set([piece,material]),male=profile==='Male';
  const pos=mesh.geometry.attributes.position,base=mesh.restPosition||pos.array;
  const out=new Float32Array(pos.count*4),coords=Float32Array.from(base);
  let detail,mask;
  if(id==='Armor.SamuraiBelt'&&(mask=knotMask(key,male)))detail=index.get(id+'.FrontKnot');
  if(id==='Body'&&key==='Skin'){
    detail=index.get(id+'.Face');
    mask=i=>base[i*3+1]>(male?150:137.5)&&base[i*3+2]>(male?6:4.5)
  }
  if(id.startsWith('Capes.')){
    if(key==='edge'){detail=index.get(id+'.Lining');mask=()=>true}
    if(mesh.geometry.attributes.brooch){detail=index.get(id+'.Clasp');mask=i=>mesh.geometry.attributes.brooch.array[i]}
  }
  if(detail)refs.add(detail);
  const family=families.indexOf(material.family);
  for(let i=0;i<pos.count;i++){
    const n=i*4;
    let p=piece,m=material,d=detail,hit=mask?.(i);
    if(id==='Eyes.Left'){
      p=m=index.get(base[i*3]>0?'Eyes.Left':'Eyes.Right');
      d=index.get(p.id+'.Iris');refs.add(p);refs.add(d);hit=true
    }
    out[n]=p.no;out[n+1]=m.no;out[n+2]=d?.no||0;out[n+3]=family+(hit?.45:0)
  }
  const attr=new BufferAttribute(out,4),rest=new BufferAttribute(coords,3);
  for(const g of new Set([mesh.geometry,...mesh.detailLevels||[],...mesh.sportLevels||[]])){
    g.setAttribute('labRegion',attr);g.setAttribute('labRest',rest)
  }
  registered.set(mesh,refs);return refs
}
