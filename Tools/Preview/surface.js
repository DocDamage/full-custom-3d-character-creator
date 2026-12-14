import * as T from 'three';

const controls=[["Portrait","Portrait detail",100],["Scalp","Rear root coverage",0],["Roughness","Skin roughness",54],["Scatter","Subsurface color",18],["Finish","0 Natural   1 Scales   2 Fur   3 Metal",0,3],["Ink","Tattoo opacity",0],["InkX","Tattoo left / right",50],["InkY","Tattoo height",73],["InkScale","Tattoo radius",35],["InkTurn","Tattoo angle",50],["Scar","Scar opacity",0],["ScarX","Scar left / right",54],["ScarY","Scar height",93],["ScarScale","Scar length",20],["ScarTurn","Scar angle",43]];
const equipment=[["Metal","Metal roughness",32],["Fabric","Fabric roughness",79],["Leather","Leather roughness",53],["Scratch","Scratches",0],["Rust","Oxidation",0],["Dirt","Dirt",0],["PouchMount","0 Hip    1 Thigh    2 Back    3 Shoulder",0,3],["PouchX","Pouch left / right",50],["PouchY","Pouch height",50],["PouchZ","Pouch depth",50],["PouchYaw","Pouch rotation",50],["PouchSize","Pouch scale",50]];
equipment.splice(6,0,["TuckTop","Tuck shirt under chest armor",0,1],["TuckLegs","Tuck pants under leg armor",0,1],["TuckShoes","Tuck shoes inside armored boots",0,1]);
export let showRosette=false;
export function surfacePanel(container,state,remember,render,gear=false){
  if(gear){
    const label=document.createElement('label');
    label.className='row';
    const toggle=document.createElement('input');
    toggle.type='checkbox';toggle.id='rosettePreview';toggle.checked=showRosette;
    toggle.onchange=()=>{showRosette=toggle.checked;render()};
    label.append(toggle,' Rosette shield on left hand (preview only)');
    container.append(label);
  }
  container.insertAdjacentHTML('beforeend','<h4>Surface</h4>');
  for(const [key,label,initial,max=100] of (gear?equipment:controls)){
    if(key==='PouchMount')container.insertAdjacentHTML('beforeend','<h4>Pouch attachment</h4>');
    if(key==='Ink'||key==='Scar')container.insertAdjacentHTML('beforeend','<h4>'+(key==='Ink'?'Tattoo':'Scar')+'</h4>');
    const box=document.createElement('div');
    box.className='control';
    box.innerHTML='<div class="row"><label for="studio'+key+'">'+label+'</label><span class="fill"></span><output></output></div><input type="range" id="studio'+key+'" min="0" max="'+max+'" step="1">';
    const r=box.lastChild,out=box.querySelector('output');
    function refresh(){
      const value=state.render.tweaks.Studio?.[key]??initial;
      r.value=value;out.value=value+(max===100?'%':'');
      r.style.setProperty('--start','0%');r.style.setProperty('--stop',100*value/max+'%');
    }
    let started=false;
    r.oninput=()=>{
      if(!started)remember();
      started=true;
      const edits=state.render.tweaks.Studio??={};
      if(+r.value===initial)delete edits[key];else edits[key]=+r.value;
      refresh();render()
    };
    r.onchange=()=>{started=false};
    refresh();container.append(box)
  }
}
export function clearSurface(state,gear=false){
  const tweaks=state.render?.tweaks?.Studio;
  if(tweaks)for(const [key] of (gear?equipment:controls))delete tweaks[key]
}
const pristine=new WeakMap();
export function fitFinish(mesh,family,settings){
  const m=mesh.material,attr=mesh.geometry.attributes;
  const control=family==='Metal'?'Metal':family==='Leather'?'Leather':'Fabric';
  let src=pristine.get(mesh);
  if(!src){
    src={rough:m.roughness,metal:m.metalness,colors:attr.color?.array.slice()};
    pristine.set(mesh,src)
  }
  const rust=family==='Metal'?(settings.Rust??0)*.01:0;
  const scratch=(settings.Scratch??0)*.01,dirt=(settings.Dirt??0)*.01;
  m.roughness=settings[control]===undefined?src.rough:settings[control]*.01;
  m.metalness=src.metal*(1-rust);
  const key=[rust,scratch,dirt].join('/');
  if(!src.colors||!attr.labRest||src.key===key)return;
  src.key=key;
  const colors=attr.color.array;
  colors.set(src.colors);
  if(rust||scratch||dirt){
    const p=attr.labRest;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)+.47*p.getZ(i),y=p.getY(i)+.29*p.getZ(i);
      const h=Math.sin(.84*x+.21*y+2*Math.cos(y*.61));
      const pits=.5+.25*h+.25*Math.sin(x*2.91+Math.sin(y*3.2));
      const oxidize=T.MathUtils.smoothstep(pits+rust*.43,.78,1)*rust;
      const dust=dirt*(.36+.64*T.MathUtils.smoothstep(1-pits,.12,.92));
      const streak=Math.abs(Math.sin(x*1.6+y*3.79+.8*h));
      const wear=scratch*(1-T.MathUtils.smoothstep(streak,.01,.09))*T.MathUtils.smoothstep(pits,.46,.82);
      for(let k=0;k<3;k++){
        const n=attr.color.itemSize*i+k;
        const c=T.MathUtils.lerp(src.colors[n],[.31,.075,.022][k],oxidize);
        colors[n]=T.MathUtils.lerp(T.MathUtils.lerp(c,[.091,.052,.028][k],dust),[.83,.78,.69][k],wear)
      }
    }
  }
  attr.color.needsUpdate=true
}
export function studioUniforms(){
  return Object.fromEntries(['faceMix','inkMark','scarMark','rootDye','skinEffect'].map(k=>[k,{value:new T.Vector4()}]))
}
export function updateStudio(uniforms,options={},dye,ref){
  const mark=(key,x,y,scale,angle)=>new T.Vector4(
    ((options[key+'X']??x)-50)*.64,(options[key+'Y']??y)*ref.crown*.01,
    .25+(options[key+'Scale']??scale)*.15,Math.PI*.02*(options[key+'Turn']??angle));
  uniforms.inkMark.value.copy(mark('Ink',50,73,35,50));
  uniforms.scarMark.value.copy(mark('Scar',54,93,20,43));
  uniforms.faceMix.value.set((options.Portrait??100)*.01,(options.Ink??0)*.01,(options.Scar??0)*.01,options.Finish??0);
  const c=new T.Color(dye?parseInt(dye,16):0);
  uniforms.rootDye.value.set(c.r*.63,c.g*.63,c.b*.63,dye?(options.Scalp??0)*.01:0);
  uniforms.skinEffect.value.set(ref.eye,ref.depth,(options.Scatter??18)*.01,0)
}
export const studioHeader=`
uniform vec4 faceMix, inkMark, scarMark, rootDye, skinEffect;
vec2 placeMark(vec2 pos,vec4 mark){
  vec2 d=(pos-mark.xy)/mark.z;
  float c=cos(mark.w),s=sin(mark.w);
  return vec2(c*d.x+s*d.y,-s*d.x+c*d.y);
}`;
export const studioFragment=`
{
  float roots=(1.-smoothstep(-1.,2.,vHead.z-skinEffect.y))*smoothstep(skinEffect.x-2.,skinEffect.x+3.,vHead.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,rootDye.rgb,roots*rootDye.a);
  vec2 tile=vec2(vHead.x+.34*vHead.z,vHead.y)*1.7;
  tile.x+=.5*floor(fract(tile.y*.5)*2.);
  if(faceMix.w==1.)diffuseColor.rgb*=1.07-.29*smoothstep(.34,.50,length(fract(tile)-.5));
  if(faceMix.w==2.)diffuseColor.rgb*=1.+.115*sin(tile.x*27.+sin(tile.y*3.+tile.x*5.));
  if(faceMix.w==3.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.25,.6,.15))),.26)*1.26;
  vec2 mark=placeMark(vHead.xy,inkMark),cut=placeMark(vHead.xy,scarMark);
  float gate=smoothstep(1.,4.,vHead.z);
  float star=abs(length(mark)-(.46+.17*cos(5.*atan(mark.y,mark.x+.00001))));
  float pigment=1.-smoothstep(.03,.075,min(abs(length(mark)-.78),star));
  float wound=(1.-smoothstep(.018,.105,abs(cut.x+.048*sin(7.*cut.y))))*(1.-smoothstep(.4,.97,abs(cut.y)));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.027,.046),pigment*gate*faceMix.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.48,.76,.68)+.034,wound*gate*faceMix.z);
}
`;
