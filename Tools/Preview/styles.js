import {motionControls} from './motionControls.js';
import {catalog,styleIndex,isHood,covered} from './wire.js';
export const styleSlots={Hairstyles:'Hair',Capes:'Cape',Wings:'Wings'};
const $=id=>document.getElementById(id);
const header=document.createElement('style');
document.head.append(header);
for(const [slot,sheets] of Object.entries(window.styleSheets))
  sheets.slice(1).forEach((url,i)=>header.sheet.insertRule('.sheet'+slot+(i+1)+'{background-image:url("'+url+'")}'));
const filters={};
function element(tag,cls='',text=''){
  const a=document.createElement(tag);a.className=cls;a.textContent=text;return a
}
function button(text,fn){
  const b=element('button','',text);b.onclick=fn;return b
}
export function resetStyle(s,category){
  if(category==='Hairstyles'){s.hair=false;s.cut=s.dye=''}
  if(category==='Capes'){s.cloak='';delete s.armor.Cape}
  if(category==='Wings'){s.wings='';s.span=100;s.fold=0}
}
// A cell is one four-view panel on a user turnaround. Keep original WebP data intact.
function sprite(d,wide=false){
  const a=element('span','turn sheet'+d.slot+d.sheet);
  const row=d.cell>>1,col=d.cell%2,hair=d.slot==='Hair',cape=d.slot==='Cape';
  const [top,step]=(hair?[[252,195],[252,196],[254,193],[261,195],[244,199],[261,193]]:
    cape?[[255,197],[241,200],[245,199],[251,198],[248,197],[236,201]]:
    [[255,194],[261,194],[260,194],[254,195],[264,194],[261,194]])[d.sheet-1];
  const w=wide?967:hair?152:cape?174:310,h=wide?176:hair?128:cape?132:132;
  const x=1001*col+(wide?525:hair?161:cape?155:655),y=top+row*step+(wide?-4:0);
  a.style.aspectRatio=w+'/'+h;a.style.backgroundSize=204800/w+'% auto';
  a.style.backgroundPosition=(x-w/2)*100/(2048-w)+'% '+(y-h/2)*100/(1152-h)+'%';
  return a
}
function reference(d){
  const modal=element('dialog','turnaround');
  modal.append(element('h4','',d.code+'   /   '+d.name),sprite(d,true),
    button('Close',()=>modal.close()));modal.onclose=()=>modal.remove();
  document.body.append(modal);modal.showModal()
}
export function stylePanel(el,s,category,commit,remember,render){
  const slot=styleSlots[category],hair=slot==='Hair',cape=slot==='Cape';
  const tools=$('styleTools'),f=filters[slot]??={group:'',q:''};
  const list=catalog.styles.items.filter(x=>x.slot===slot);
  const id=hair?(s.hair?s.cut||'Hair':''):cape?s.cloak||s.armor.Cape:s.wings;
  const selected=styleIndex.get(id);
  tools.replaceChildren();
  const pick=element('select'),count=element('output'),query=element('input');
  pick.id='styleGroup';pick.setAttribute('aria-label','Style group');
  pick.add(new Option('All groups',''));
  for(const k of new Set(list.map(x=>x.group)))pick.add(new Option(k,k));
  pick.value=f.group;query.type='search';query.id='styleQuery';query.value=f.q;
  query.placeholder='Find by name or code';query.setAttribute('aria-label',query.placeholder);
  const row=element('div','row'),current=element('div','row activeStyle');
  row.append(pick,count);tools.append(row,query,current);
  const tag=element('strong','',selected?.code||(id?(hair?'Swept crop':'Armor cape'):'None'));
  tag.title=selected?.name||tag.textContent;
  current.append(tag,element('span','fill'));
  if(selected)current.append(button('4 views',()=>reference(selected)));
  const remove=button('Remove',()=>commit(()=>resetStyle(s,category)));remove.disabled=!id;
  current.append(remove);
  if(hair){
    const palette=element('div','swatches');
    for(const [k,hex] of Object.entries(catalog.styles.dyes)){
      const b=button('',()=>commit(()=>s.dye=k));
      b.style.background='#'+hex;b.title=k;b.setAttribute('aria-label',k);
      b.setAttribute('aria-pressed',(s.dye||'Chestnut')===k);b.disabled=!selected;
      palette.append(b)
    }
    tools.append(palette);
    if(covered(s)){
      const b=button('Show hair · remove headwear',()=>commit(()=>{
        delete s.armor.Head;delete s.extra.Layer1;if(isHood(s))s.cloak=''
      }));b.className='uncover';tools.append(b)
    }
  }else if(slot==='Wings'){
    for(const [key,label,min,max,suffix] of [['span','Size',50,160,'%'],['fold','Fold',0,75,'°']]){
      const row=element('label','row wingFit',label),v=element('output'),r=element('input');
      r.id='wing'+key;r.type='range';r.min=min;r.max=max;r.step=5;r.value=s[key];r.disabled=!id;
      let started=false;
      function sync(){v.value=r.value+suffix;r.style.setProperty('--start','0%');
        r.style.setProperty('--stop',100*(s[key]-min)/(max-min)+'%')}
      r.oninput=()=>{if(!started)remember();started=true;s[key]=Number(r.value);sync();render()};
      r.onchange=()=>started=false;sync();row.append(r,v);tools.append(row)
    }
    motionControls(tools,'wing',!!id);
  }
  function refresh(){
    const cards=element('div','styleCards');el.replaceChildren(cards);
    const result=list.filter(x=>(!f.group||x.group===f.group)&&
      f.q.trim().toLowerCase().split(/\s+/).every(q=>[x.name,x.code,x.group].join(' ').toLowerCase().includes(q)));
    count.textContent=result.length+' / 60';
    for(const d of result){
      const b=button('',()=>{
        const top=el.scrollTop;
        commit(()=>{
          if(hair){s.hair=true;s.cut=d.code}
          else if(cape){delete s.armor.Cape;s.cloak=d.code;if(d.hood){delete s.armor.Head;delete s.extra.Layer1;delete s.extra.Horns}}
          else s.wings=d.code
        });
        el.scrollTop=top
      });
      b.className='styleCard';b.dataset.style=d.code;b.dataset.item=d.code;
      if(d.hood)b.dataset.notice='A hood hides your hair, horns and other headwear.';b.setAttribute('aria-pressed',id===d.code);
      b.title=d.name+' · '+d.group;b.append(sprite(d),element('b','',d.code),element('small','',d.name));cards.append(b)
    }
    if(!result.length)el.append(element('p','','No matches in this group.'))
  }
  query.oninput=()=>{f.q=query.value;refresh();el.scrollTop=0};
  pick.onchange=()=>{f.group=pick.value;f.q=query.value='';refresh();el.scrollTop=0};
  refresh()
}
