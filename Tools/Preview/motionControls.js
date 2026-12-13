import {accessorySettings} from './motion.js';

// Editor playback preferences are independent of preset data and undo history.
const expanded={wing:false,tail:false};
function element(tag,className='',text=''){
  const node=document.createElement(tag);
  node.className=className;node.textContent=text;
  return node
}
export function motionControls(tools,slot,attached){
  const pref=accessorySettings(slot);
  const subject=slot==='wing'?'Wing':'Tail';
  const mode=element('select'),row=element('label','row wingFit','Motion');
  mode.id=slot+'Motion';mode.setAttribute('aria-label',subject+' motion');
  for(const name of pref.modes)mode.add(new Option(name==='Auto'?'Auto · follow body':name,name));
  mode.value=pref.mode;mode.disabled=!attached;
  row.append(mode);
  const tuner=element('details','inventory'),summary=element('summary');
  tuner.open=expanded[slot];tuner.ontoggle=()=>{if(tuner.isConnected)expanded[slot]=tuner.open};
  tuner.append(summary);tools.append(row,tuner);
  const speed=addSlider('Speed',25,200,n=>(n/100).toFixed(2)+'×');
  const amount=addSlider('Amount',0,150,n=>n+'%');
  function addSlider(label,lo,hi,format){
    const control=element('label','row wingFit',label),v=element('output'),r=element('input');
    const key=label.toLowerCase();
    r.id=slot+label;r.type='range';r.min=lo;r.max=hi;r.step=5;
    r.setAttribute('aria-label',subject+' '+key);
    r.value=Math.round(100*pref[key]);
    r.style.setProperty('--start','0%');
    function sync(){
      v.value=format(+r.value);
      r.setAttribute('aria-valuetext',v.value);
      r.style.setProperty('--stop',(r.value-lo)*100/(hi-lo)+'%')
    }
    r.oninput=()=>{sync();update()};
    sync();control.append(r,v);tuner.append(control);
    return r
  }
  function update(){
    accessorySettings(slot,{mode:mode.value,speed:+speed.value/100,amount:+amount.value/100});
    tuner.hidden=!attached||mode.value==='Still';
    summary.textContent='Speed '+(+speed.value/100).toFixed(2)+'×   ·   Amount '+amount.value+'%';
    mode.title=mode.value==='Auto'?'Moves with Idle and Walk':mode.value==='Still'?
      'Keep the fitted pose':'Plays even when the body is at Rest'
  }
  mode.onchange=update;update()
}
