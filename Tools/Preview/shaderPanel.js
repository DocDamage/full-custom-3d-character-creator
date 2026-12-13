import {canRender} from './wire.js';
import {index} from './colorRegions.js';
import {activeRegions,defaults,pickMode,highlight,previewHold} from './shaderStage.js';
const data=window.renderData;
const node=(tag,text='',cls='')=>{const x=document.createElement(tag);x.className=cls;x.textContent=text;return x};
function button(label,fn,cls=''){const x=node('button',label,cls);x.onclick=fn;return x}
const row=()=>node('div','','row');
let current='',query='',picking=false,level='Detail',editor=null,active='',fine=false,overrides=false;
let lastHover;
const initial=()=>({mode:'Original',enabled:true,hex:''});
const colors=['ea1634','ff9944','ffdb64','62d895','33bdff','9678ff','ee6dcb'];
try{for(const h of JSON.parse(localStorage.labSwatches||'[]'))if(/^[0-9a-f]{6}$/.test(h)&&!colors.includes(h))colors.push(h)}catch{}
function release(){previewHold('')}
function hold(label,mode){
  const b=button(label,null,'quiet');
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);previewHold(mode)};
  b.onpointerup=b.onlostpointercapture=b.onpointercancel=b.onblur=release;
  b.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();previewHold(mode)}};
  b.onkeyup=release;return b
}
window.addEventListener('blur',release);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&picking){picking=false;pickMode();editor?.refresh()}
});
export function exitPanel(){
  editor=null;picking=false;pickMode();lastHover=null;
  document.getElementById('pickBadge').hidden=true
}
export function refreshRegions(){editor?.refresh()}
export function resetLook(s){
  const r=s.render;
  delete r.tweaks[r.style];
  if(r.style==='NoirInk'){r.colors={};current='';picking=false}
}
export function shaderPanel(el,s,commit,remember,render,status){
  const r=s.render,style=r.style,d=defaults(style);
  editor=null;
  if(style!=='NoirInk')exitPanel();
  if(style!==active){fine=overrides=false;active=style;el.scrollTop=0}
  const container=node('div','','shaderPad');
  const top=row();
  top.append(node('strong',data.styles.find(t=>t.id===style).label),hold('Hold for original','original'));
  container.append(top);
  const grid=node('div','','lookGrid');
  for(const {id,label} of data.styles){
    const selected=style===id;
    const b=button('',()=>{if(!selected)commit(()=>{r.style=id})},'lookTile'+(selected?' sel':''));
    b.dataset.look=id;b.setAttribute('aria-pressed',selected);
    if(data.tiles[id]){const pic=node('img');pic.src=data.tiles[id];pic.alt='';b.append(pic)}
    b.append(node('span',label));b.title=label;grid.append(b)
  }
  container.append(grid);el.append(container);
  if(style==='Realistic'){
    container.append(node('p','Original materials. Your other looks and ink colors stay with this character.'));return
  }
  const reset=button(style==='NoirInk'?'Reset Noir Ink':'Reset style',()=>commit(()=>resetLook(s)),'quiet');
  function control(root,key,override=false){
    const meta=override?{label:key,min:-5,max:100,step:5}:data.controls[key];
    const wrap=node('div','','control'),title=row(),out=node('output'),slider=node('input');
    slider.type='range';slider.min=meta.min;slider.max=meta.max;slider.step=meta.step;
    slider.value=r.tweaks[style]?.[key]??d[key]??-5;
    slider.id='style'+key;
    const label=node('label',meta.label);label.htmlFor=slider.id;
    title.append(label,node('div','','fill'),out);wrap.append(title,slider);root.append(wrap);
    function display(){
      const n=Number(slider.value);
      out.value=n===-5?'Inherit':key==='Outline'?n/4+' px':n+'%';
      slider.style.setProperty('--start','0%');slider.style.setProperty('--stop',Math.max(0,n/meta.max)*100+'%');
    }
    let moving=false;
    slider.oninput=()=>{
      const old=r.tweaks[style]||{},n=Number(slider.value),next={...old,[key]:n};
      if(n===-5||d[key]===n)delete next[key];
      if(!canRender(s,{...r,tweaks:{...r.tweaks,[style]:next}})){
        slider.value=old[key]??d[key]??-5;status('Preset is full. Remove a color to edit.');return
      }
      if(!moving){remember();moving=true}
      r.tweaks[style]=next;if(!Object.keys(next).length)delete r.tweaks[style];
      display();render()
    };
    slider.onchange=()=>moving=false;display()
  }
  const primary=style==='NoirInk'?['Coverage','Edge']:style==='Manga'?['Pattern','Shadow']:['Strength','Shadow'];
  for(const k of primary)control(container,k);
  if(style==='NoirInk')editor=inkEditor(container,s,remember,render,status);
  const advanced=node('details'),families=node('details');
  advanced.open=fine;families.open=overrides;
  advanced.ontoggle=()=>{fine=advanced.open};families.ontoggle=()=>{overrides=families.open};
  advanced.append(node('summary','Fine tune'));families.append(node('summary','Material overrides'));
  for(const k of Object.keys(d))if(!primary.includes(k))control(advanced,k);
  for(const k of data.families)control(families,k,true);
  container.append(advanced,families,reset)
}
function inkEditor(parent,s,remember,render,status){
  const r=s.render,wrap=node('section','','inkPanel');
  const badge=document.getElementById('pickBadge');
  const config=row(),pick=button('Choose color areas',()=>{picking=!picking;refresh()}),size=node('select');
  pick.id='pickRegions';size.id='pickSize';size.setAttribute('aria-label','Selection size');
  for(const [k,v] of [['Detail','Detail'],['Material','Material on this piece'],['Piece','Whole piece']])size.add(new Option(v,k));
  size.value=level;size.onchange=()=>{level=size.value;picking=true;refresh()};
  config.append(pick,size);const counts=row(),rows=node('div','','inkRows'),box=node('div','','inkEdit'),list=node('div','','inkList');
  const search=node('input');search.type='search';search.placeholder='Find a part, material or detail';search.value=query;
  search.setAttribute('aria-label','Find color areas');search.id='inkSearch';
  search.oninput=()=>{query=search.value;populate()};
  const clear=button('Clear colors',()=>{if(change({}))current='';refresh()},'quiet');clear.id='clearInk';
  counts.append(hold('Black and white','mono'),clear);
  const note=node('small','Select a row to edit its color. Hidden items keep their settings.');
  wrap.append(config,counts,rows,box,search,list,note);parent.append(wrap);
  let available=[],live;
  function change(next,save=true){
    if(!canRender(s,{...r,colors:next})){status('Color limit reached. Remove a selection.');return false}
    if(save)remember();r.colors=next;render();return true
  }
  function edit(id,value,save=true){return change({...r.colors,[id]:value},save)}
  function remove(id){
    const next={...r.colors};delete next[id];if(change(next)&&current===id)current='';refresh()
  }
  function choose(id,toggle=false){
    if(r.colors[id]&&toggle)return remove(id);
    if(r.colors[id]||edit(id,initial()))current=id;
    refresh()
  }
  function showRegion(b,id){
    b.onpointerenter=b.onfocus=()=>highlight(id);
    b.onpointerleave=b.onblur=()=>highlight()
  }
  function populate(){
    list.replaceChildren();
    const words=query.trim().toLowerCase().split(/\s+/);
    let seen=0;
    for(const group of [...new Set(available.map(x=>x.group))].sort()){
      const entries=available.filter(x=>x.group===group&&words.every(q=>(x.label+' '+x.group+' '+x.id+' '+x.level).toLowerCase().includes(q)));
      if(!entries.length)continue;
      const d=node('details');d.open=!!query||entries.some(x=>x.id===current);
      d.append(node('summary',group+' · '+entries.length));list.append(d);
      for(const a of entries){
        const b=button(a.label,()=>choose(a.id),r.colors[a.id]?'sel':'');
        b.dataset.region=a.id;b.title=a.level+' · '+a.label;b.append(node('small',a.level));
        showRegion(b,a.id);d.append(b);seen++
      }
    }
    if(!seen)list.append(node('p','No visible parts match.'))
  }
  let dragging=false;
  function selection(){
    const old=rows.scrollTop;rows.replaceChildren();box.replaceChildren();
    if(!r.colors[current])current=Object.keys(r.colors)[0]||'';
    for(const [id,v] of Object.entries(r.colors)){
      const a=index.get(id),line=row(),on=node('input'),focus=button(a.label+(live.has(id)?'':' · hidden'),()=>{current=id;selection()},current===id?'sel':'');
      on.type='checkbox';on.checked=v.enabled;on.setAttribute('aria-label','Enable '+a.label);
      on.onchange=()=>{edit(id,{...v,enabled:on.checked});refresh()};
      showRegion(focus,id);
      const del=button('×',()=>remove(id));del.setAttribute('aria-label','Remove '+a.label);
      const chip=node('i');chip.style.background=v.mode==='Custom'?'#'+v.hex:v.mode==='Original'?'linear-gradient(120deg,#ed9,#98b)':'linear-gradient(120deg,white 50%,black 50%)';
      focus.prepend(chip);line.append(on,focus,del);rows.append(line)
    }
    rows.scrollTop=old;
    const v=r.colors[current];clear.disabled=!Object.keys(r.colors).length;
    if(!v)return;
    const id=current,region=index.get(id);
    const modes=row(),paints=row(),tools=row(),picker=node('input'),hex=node('input'),chips=row();
    function apply(color,save=true){
      if(!/^[a-f0-9]{6}$/.test(color))return false;
      if(!edit(id,{...v,mode:'Custom',hex:color},save))return false;
      picker.value=hex.value='#'+color;return true
    }
    for(const [mode,title] of [['Original','Keep original'],['Monochrome','Keep black and white']])
      modes.append(button(title,()=>{edit(id,{...v,mode,hex:''});selection()},mode===v.mode?'sel':''));
    picker.type='color';picker.setAttribute('aria-label','Custom color');hex.type='text';hex.maxLength=7;
    hex.setAttribute('aria-label','Hex color');picker.value=hex.value='#'+(v.hex||colors[0]);
    picker.oninput=()=>{if(apply(picker.value.slice(1),!dragging))dragging=true};
    picker.onchange=()=>{dragging=false;selection()};
    hex.onchange=()=>{if(!apply(hex.value.replace(/^#/,'').toLowerCase()))status('Enter a six-digit hex color');selection()};
    const save=button('Save swatch',()=>{
      const color=picker.value.slice(1);
      if(!colors.includes(color)){colors.push(color);if(colors.length>14)colors.splice(7,1)}
      try{localStorage.labSwatches=JSON.stringify(colors.slice(7))}catch{}
      selection()
    });
    paints.append(picker,hex,save);
    chips.classList.add('swatches');
    for(const h of colors){
      const b=button('',()=>{apply(h);selection()});b.style.background='#'+h;b.title=h===colors[0]?'Scarlet':'#'+h;
      b.setAttribute('aria-label',b.title);chips.append(b)
    }
    const all=button('Use one color for all selected',()=>{
      const next={...r.colors};for(const [i,x] of Object.entries(next))if(x.mode!=='Monochrome')next[i]={...x,mode:v.mode,hex:v.hex};
      change(next);refresh()
    });all.disabled=v.mode==='Monochrome';tools.append(all);
    box.append(node('strong',region.label),modes,paints,chips,tools);
    if(region.match&&live.has(id))box.append(button('Color all matching materials',()=>{
      const next={...r.colors};for(const a of available)if(region.match===a.match)next[a.id]={...v};
      change(next);refresh()
    }))
  }
  function refresh(){
    available=activeRegions();live=new Set(available.map(a=>a.id));
    pick.classList.toggle('sel',picking);pick.setAttribute('aria-pressed',picking);badge.hidden=!picking;
    const over=a=>{badge.textContent=a?a.level+' · '+a.label:'Click a part · Drag to orbit · Esc to exit'};
    over();pickMode(picking?level:'',id=>choose(id,true),over);
    selection();populate()
  }
  refresh();return {refresh:()=>{
    const items=activeRegions();
    if(items.length!==live.size||items.some(x=>!live.has(x.id)))refresh()
  }}
}
