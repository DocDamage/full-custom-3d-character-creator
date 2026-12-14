// Export numeric settings only. Never insert user-supplied shader source.
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const catalog=JSON.parse(read('../../SourceArt/ShaderStyles.json'));
const regions=new Map(JSON.parse(read('../../SourceArt/ColorRegions.json')).regions.map(r=>[r.id,r]));
const clean=name=>name.toLowerCase().replace(/[^a-z0-9]/g,'');
const aliases=new Map();
for(const region of regions.values()){
  const id=region.id;
  // The authoring tools also use names such as "CP-06 shell" and "Hair FHL-01".
  for(const label of [id,id.split('.').slice(1).join('.'),region.label]){
    const key=clean(label);
    if(!key)continue;
    if(aliases.has(key)&&aliases.get(key)!==id)aliases.set(key,null);
    else aliases.set(key,id);
  }
}
const parentExceptions={'Armor.SamuraiBelt.FrontKnot':'Armor.SamuraiBelt.SamuraiBraid','Body.Face':'Body.Skin'};
function linear(hex){
  return hex.match(/../g).map(pair=>{
    const value=parseInt(pair,16)/255;
    return value<=.04045?value/12.92:((value+.055)/1.055)**2.4;
  });
}

// Match only a unique material name. A detailed mask painted into a larger
// slot must not turn the entire slot into that detail's color.
export function bindRegions(recipe,names){
  const bindings=Object.create(null);
  for(const name of names){
    const key=clean(name);
    const region=regions.get(aliases.get(clean(name.replace(/^M_/i,''))));
    if(!region||!key||key.length>128)continue;
    let id=region.id,accent=[-2,0,0];
    while(regions.has(id)){
      if(recipe.colors?.[id]){accent=recipe.colors[id];break;}
      id=parentExceptions[id]??id.split('.').slice(0,-1).join('.');
    }
    const family=region.family;
    const metal=family==='Metal' ? 1 : family==='Leather' ? .32 : .05;
    bindings[key]={id:region.id,family,accent,parameters:[
      metal,Number(family==='Hair'),Number(['Skin','Eyes'].includes(family))]};
  }
  recipe.bindings=bindings;
}

export function shaderRecipe({look,shader}){
  if(!look&&!shader)return;
  if(look&&shader)throw Error('Choose --shader or --look');
  const text=look?readFileSync(look,'utf8').replaceAll('\r\n','\n'):'';
  const id=shader??text.match(/^shader (\w+)$/m)?.[1];
  const index=catalog.styles.findIndex(s=>s.id===id);
  if(index<0)throw Error('Choose a shader ID from ShaderStyles.json or an HCC 2 look');
  const settings={...catalog.styles[index].defaults};
  const families=Object.fromEntries(catalog.families.map(name=>[name,100]));
  const colors=Object.create(null);
  if(look){
    const section=text.match(/^shader (\w+)\ndefaults 1\ntweaks (\d+)\n([\s\S]*?)^colors \d+\n/m);
    if(!text.startsWith('HCC 2\n')||!section||section[1]!==id||text.length>131072)
      throw Error('Expected an HCC 2 shader block');
    const lines=section[3].trim().split('\n').filter(Boolean);
    if(lines.length!==Number(section[2]))throw Error('Malformed tweak count');
    for(const line of lines){
      const [style,key,value,...more]=line.split(' ');
      if(style!==id)continue;
      const family=Object.hasOwn(families,key);
      const range=family?{min:0,max:100,step:5}:catalog.controls[key];
      const n=Number(value);
      if(more.length||(!family&&!Object.hasOwn(settings,key))||!range||!Number.isInteger(n)||
        n<range.min||n>range.max||n%range.step)throw Error('Bad shader value for '+key);
      (family?families:settings)[key]=n;
    }
    if(id==='NoirInk'){
      const block=text.match(/^colors (\d+)\n([\s\S]*?)^end\s*$/m);
      const rules=block?.[2].trim().split('\n').filter(Boolean);
      if(!block||rules.length!==Number(block[1]))throw Error('Malformed ink color count');
      const seen=new Set();
      for(const line of rules){
        const [area,enabled,mode,hex,...more]=line.split(' ');
        if(more.length||seen.has(area)||!regions.has(area)||!['0','1'].includes(enabled)||
          !['Custom','Original','Monochrome'].includes(mode)||
          (mode==='Custom'?!/^[0-9a-f]{6}$/i.test(hex):hex!=='-'))throw Error('Bad ink rule for '+area);
        seen.add(area);
        if(enabled==='1')colors[area]=mode==='Custom'?linear(hex):[mode==='Original'?-1:-2,0,0];
      }
    }
  }
  const s=settings;
  return {id,index,settings,families,colors,main:[index,(s.Strength??100)/100,1],
    curve:[(s.Shadow??50)/100,(s.Saturation??100)/100,(s.Outline??0)*.25],
    pattern:[(s.Brush??0)/100,(s.Pattern??0)/100,(s.Tint??0)/100],
    ink:[(s.Coverage??50)/100,(s.Edge??25)/100,0]};
}

export function exportShaders(recipe,target,write){
  if(!recipe)return;
  write('Surface.json',JSON.stringify(recipe,null,2));
  if(!recipe.index)return;
  const fmt=a=>a.map(x=>Number(x).toFixed(4)).join(',');
  const render=file=>read(file).replaceAll(/\$(main|curve|pattern|ink)\b/g,(_,k)=>fmt(recipe[k]))
      .replaceAll('$STYLE',recipe.id);
  if(target==='unity'){
    const code=read('../Unreal/CharacterSurface.hlsl');
    write('CharacterLab.shader',render('CharacterLab.shader').replace('/*SURFACE*/',code));
    const vector=a=>'new Vector4('+a.map(v=>v.toFixed(7)+'f').join(',')+',0)';
    const cases=Object.entries(recipe.bindings??{}).map(([key,b])=>{
      if(!/^[a-z0-9]{1,128}$/.test(key))throw Error('Invalid material key');
      return 'case "'+key+'": accent = '+vector(b.accent)+'; family = '+vector(b.parameters)+
        '; return '+(recipe.families[b.family]/100).toFixed(3)+'f;';
    });
    write('CharacterLabSurface.cs',read('CharacterLabSurface.cs').replace('/*REGIONS*/',cases.join('\n            '))
      .replace('/*FAMILIES*/',Object.entries(recipe.families).map(([key,v])=>
        'if (name.Contains("'+key.toLowerCase()+'")) return '+(v/100).toFixed(3)+'f;').join('\n        ')));
  }else if(target==='godot'){
    write('CharacterLab.gdshader',render('CharacterLab.gdshader'));
    write('CharacterLab.gd',read('CharacterLab.gd'));
  }else if(target!=='unreal'){
    throw Error('Character Lab shader recreation supports unreal, unity or godot');
  }
}
