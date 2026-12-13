"""Deterministic browser captures. No network, injected geometry, or image filters."""
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
from base64 import b64decode
import sys,json
out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as app:
 b=app.chromium.launch(executable_path=sys.argv[3] if len(sys.argv)>3 else None,args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-webgl'])
 p=b.new_page(viewport={'width':1200,'height':895},accept_downloads=True)
 errors=[]
 def log(x):
  print(str(x)[:1200],flush=True);errors.append(str(x))
 p.on('pageerror',log)
 p.on('console',lambda m:log(m.text) if m.type=='error' else None)
 p.on('request',lambda r:log(r.url) if r.url.startswith(('http:','https:')) else None)
 # Step the actual renderer by hand for matched camera, animation and lighting.
 p.add_init_script("""let queue=[],time=100;
 window.requestAnimationFrame=f=>queue.push(f);
 Object.defineProperty(performance,'now',{value:()=>time});
 window.step=(dt=0)=>{time+=dt;let current=queue;queue=[];for(const f of current)f(time)};
 window.click=selector=>document.querySelector(selector).click();
 window.tab=txt=>Array.from(document.querySelectorAll('#menu button')).find(b=>b.textContent===txt).click();
 window.canvas=()=>document.querySelector('#stage canvas');
 window.snap=(x=0,y=0,w=0,h=0,out=0,format='png')=>{
 const src=canvas(),c=document.createElement('canvas');
 c.width=out||src.width;c.height=out?Math.round(h/w*out):src.height;
 const d=c.getContext('2d');
 const grad=d.createRadialGradient(c.width/2,c.height*.4,0,c.width/2,c.height*.4,c.height*.7);
 grad.addColorStop(0,'#4d5e69');grad.addColorStop(1,'#17232b');d.fillStyle=grad;d.fillRect(0,0,c.width,c.height);
 d.drawImage(src,x,y,w||src.width,h||src.height,0,0,c.width,c.height);
 return c.toDataURL('image/'+format,.93).split(',')[1]
 };
 """)
 p.goto(Path(sys.argv[1]).resolve().as_uri(),timeout=180000)
 ev=p.evaluate
 def wait():
  p.wait_for_function("document.querySelector('#status').textContent==='Ready'",polling=100,timeout=120000)
  assert not errors
 def load(path):
  p.locator('#file').set_input_files(path)
  p.wait_for_timeout(300);wait()
 def grab(name,fn="snap()"):
  (out/name).write_bytes(b64decode(ev(fn)))
 def save(name):
  with p.expect_download(timeout=60000) as f:ev("click('#save')")
  f.value.save_as(out/name)
 wait()
 ev("step();click('#views button');step()")
 load('Examples/Look_Female_Samurai.hcc')
 ev("""()=>{tab('Shader Style');click('#motion button:last-child');step(50);step(50);step(50);step(50)}""")
 looks=ev("renderData.styles.map(s=>s.id)")
 print('Viewport',ev("[canvas().width,canvas().height]"),flush=True)
 for name in looks:
  ev("id=>{click('[data-look='+id+']');step()}",name)
  if name=='NoirInk':
   grab('PlainInk.png')
   ev("""()=>{click('[data-region="Armor.SamuraiBelt.FrontKnot"]');click('[aria-label=Scarlet]');step()}""")
   save('Scarlet.hcc')
  grab(name+'.png')
  grab(name+'.webp',"snap(canvas().width/2-135,95,270,193,208,'webp')")
  print(name,flush=True)
  assert not errors
 ev("click('[data-look=Realistic]');step()")
 grab('RealisticAfter.png')
 assert (out/'Realistic.png').read_bytes()==(out/'RealisticAfter.png').read_bytes()
 load(out/'Scarlet.hcc');ev("step()")
 grab('Reopened.png')
 assert (out/'NoirInk.png').read_bytes()==(out/'Reopened.png').read_bytes()
 print('PASS eleven styles on one walking frame. Exact baseline and scarlet save restored.',flush=True)
 b.close()
