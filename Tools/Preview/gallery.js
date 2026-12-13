import {covered,isHood,catalog,headIndex,isBody,names} from './wire.js';

export const faceKeys=[...names.filter(k=>!isBody(k)),'EyeScale','NoseScale','MouthScale','EarScale'];
export function applyHead(s,h){
  s.head=h?.id??'';
  for(const id of faceKeys)s.v[id]=h?.values[id]??0;
  s.v.SkinTone??=.15
}

const $=id=>document.getElementById(id);
const categoryLabel=g=>({'Human · B':'Black','Human · W':'White'})[g]??g;
const norm=x=>x.toLowerCase().replace(/[^a-z0-9]/g,'');
const albums=['','Human I','Human II','Fantasy & horror','Myth & science fiction','Myth & constructs'];
let profile;
function initialize(){
  const css=document.createElement('style');
  css.textContent=window.headSheets.map((uri,s)=>s?'.sheet'+s+'{background-image:url("'+uri+'")}':'').join('');
  document.head.append(css);
  $('headGroup').add(new Option('All groups',''));
  for(let n=1;n<albums.length;n++){
    const o=document.createElement('optgroup');o.label=albums[n];
    for(const group of new Set(catalog.heads.filter(h=>h.sheet===n).map(h=>h.group)))o.append(new Option(group,group));
    $('headGroup').append(o)
  }
}
function portrait(h,active){
  const b=document.createElement('button'),photo=document.createElement('span');
  b.className='portrait'+(active?' chosen':'');
  b.dataset.id=h.id;b.dataset.item=h.id;b.title=h.code+' · '+h.group;
  b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',active);
  const {x,top,bottom}=h.fit;
  const span=h.sheet===1?166:h.sheet===2?104:h.sheet===3?128:130;
  const cx=x+(h.sheet===3&&h.row<4?4:0),cy=(top+bottom)/2+(h.sheet<=2?4:0);
  const px=Math.min(2048-span,Math.max(0,cx-span/2));
  const py=Math.min(1152-span,Math.max(0,cy-span/2));
  photo.className='sheet'+h.sheet;
  photo.style.backgroundSize=(204800/span)+'% auto';
  photo.style.backgroundPosition=(100*px/(2048-span))+'% '+(100*py/(1152-span))+'%';
  b.append(photo,h.code);
  return b
}

export function gallery(el,s,commit,focus){
  const group=$('headGroup'),q=$('headQuery'),hair=$('headHair');
  if(!group.options.length)initialize();
  if(profile!==s.profile){q.value='';profile=s.profile}
  const h=headIndex.get(s.head);
  $('headTitle').textContent=h?h.code+' · '+h.group:'Original head';
  hair.textContent=s.armor.Head?'Hide helm':isHood(s)?'Remove hood':covered(s)?'Remove headwear':s.hair?'Shave':'+ Hair';
  hair.onclick=()=>commit(()=>{if(s.armor.Head)delete s.armor.Head;else if(isHood(s))s.cloak="";else if(covered(s))delete s.extra.Layer1;else s.hair=!s.hair});
  const records=catalog.heads.filter(h=>h.profile===s.profile);
  function refresh(){
    const query=norm(q.value);
    const filtered=records.filter(h=>(!group.value||group.value===h.group)&&
       (!query||[h.group,categoryLabel(h.group),h.code,h.id,albums[h.sheet]].some(label=>norm(label).includes(query))));
    $('headCount').value=filtered.length+' / '+records.length;
    const list=document.createDocumentFragment();
    let family,grid;
    for(const record of filtered){
      if(family!==record.group){
        family=record.group;
        const title=document.createElement('h4');
        title.textContent=family;
        grid=document.createElement('div');grid.className='portraits';
        list.append(title,grid)
      }
      const b=portrait(record,s.head===record.id);
      b.onclick=()=>{
        const scroll=el.scrollTop;
        commit(()=>applyHead(s,record));
        focus();
        el.scrollTop=scroll;
        el.querySelector('.chosen')?.focus({preventScroll:true})
      };
      grid.append(b)
    }
    if(!filtered.length){
      const reset=document.createElement('button');
      reset.textContent='Clear head filters';
      reset.onclick=()=>{q.value='';group.value='';refresh()};
      list.append('No matching heads. ',reset)
    }
    el.replaceChildren(list)
  }
  group.onchange=q.oninput=()=>{refresh();el.scrollTop=0};
  refresh();
}
