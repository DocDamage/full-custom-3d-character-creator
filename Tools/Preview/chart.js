import {catalog} from './wire.js';
import {clear} from './armor.js';
const regions=['chest','pelvis'];
const fmt=n=>String(n).padStart(2,'0');
export function resetChart(s){
  const chart=catalog.charts[s.profile];
  for(const region of regions)for(const id of chart[region].keys)s.v[id]=0;
  s.seed='-'
}
export function chartPanel(el,s,btn,remember,render,commit,view){
  const chart=catalog.charts[s.profile],male=s.profile==='Male';
  const caption=male?['Chest & pecs','Glutes & legs']:['Chest & bust','Hips & rear'];
  const ref=btn('View '+s.profile.toLowerCase()+' reference',()=>{
    const modal=document.getElementById('chartRef');
    modal.querySelector('img').src=chart.image;
    modal.querySelector('strong').textContent=s.profile+' proportions  /  01–20';
    modal.showModal()
  },'reference');
  el.append(ref);
  for(const [idx,key] of regions.entries()){
    const {keys,steps}=chart[key];
    const card=document.createElement('section');
    card.className='chart';card.id='chart-'+key;
    card.innerHTML='<div class="row"><strong>'+caption[idx]+'</strong><span class="fill"></span><output></output></div>'+
      '<input type="range" min="1" max="20" step="1"><div class="numbers"></div><div class="row legend"><span>05 · Baseline</span><span class="fill"></span></div>';
    const readout=card.querySelector('output'),range=card.querySelector('input'),grid=card.querySelector('.numbers');
    range.setAttribute('aria-label',caption[idx]+' step');
    let exact=0,dragging=false;
    function sync(){
      const errors=steps.map(row=>keys.reduce((sum,id,i)=>sum+(s.v[id]*100-row[i])**2,0));
      const nearest=errors.indexOf(Math.min(...errors));
      exact=errors[nearest]<.000001?nearest+1:0;
      readout.textContent=exact?fmt(exact):'Custom';
      range.value=nearest+1;
      range.setAttribute('aria-valuetext',exact?'Step '+exact:'Custom, nearest step '+(nearest+1));
      range.style.setProperty('--start','0%');
      range.style.setProperty('--stop',(nearest*100/19)+'%');
      Array.from(grid.children).forEach((b,i)=>{
        b.classList.toggle('sel',exact===i+1);b.setAttribute('aria-pressed',exact===i+1)
      })
    }
    function apply(step,drag){
      if(step===exact)return;
      if(!drag||!dragging)remember();
      dragging=drag;
      keys.forEach((k,i)=>s.v[k]=steps[step-1][i]/100);
      s.seed='-';sync();render()
    }
    range.oninput=()=>apply(range.valueAsNumber,true);
    range.onchange=range.onblur=()=>dragging=false;
    steps.forEach((row,i)=>{
      const b=btn(fmt(i+1),()=>apply(i+1,false),i===4?'neutral':'');
      b.setAttribute('aria-label',caption[idx]+' '+fmt(i+1));
      grid.append(b)
    });
    card.querySelector('.legend').append(btn(idx?'¾ Rear':'¾ Front',()=>view(idx?'ThreeRear':'ThreeFront')));
    sync();el.append(card)
  }
  if(s.outfit!=='OutfitSport'||s.cloak||s.wings||Object.keys(s.armor).length)
    el.append(btn('Show sportswear only',()=>commit(()=>{s.outfit='OutfitSport';clear(s);s.cloak=s.wings=''}),'choice'));
  el.insertAdjacentHTML('beforeend','<p class="chartHint">Choose a step or drag the sliders. Refine the shape in '+(male?'Pectorals':'Breasts')+', Rear or Body.</p>')
}
