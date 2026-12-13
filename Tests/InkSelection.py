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
 ev("""()=>{tab('Shader Style');click('[data-look=NoirInk]');step();click('#pickRegions')}""")
 def button(css):ev("css=>{click(css);step()}",css)
 def rule(id):button('[data-region="'+id+'"]')
 def color(code):
  ev("""code=>{const f=document.querySelector('[aria-label="Hex color"]');f.value=code;f.onchange();step()}""",code)
 def state(name):
  save(name+'.hcc')
  return (out/(name+'.hcc')).read_text()
 def canvasClick(x,y):
  ev("""([x,y])=>{
    const c=canvas(),r=c.getBoundingClientRect(),o={bubbles:true,button:0,pointerId:7,pointerType:'mouse',clientX:r.x+x,clientY:r.y+y};
    c.dispatchEvent(new PointerEvent('pointermove',o));step();
  }""",[x,y])
  hit=ev("document.querySelector('#pickBadge').textContent")
  print('Pick',hit,flush=True)
  assert 'Front knot' in hit
  rect=p.locator('#stage canvas').bounding_box()
  p.mouse.click(rect['x']+x,rect['y']+y);ev('step()')
 ev("step()")
 # Rest position. Click the center of the circular rosette.
 grab('BeforePick.png')
 canvasClick(344,405)
 button('[aria-label=Scarlet]')
 assert 'Armor.SamuraiBelt.FrontKnot 1 Custom ea1634' in state('Picked')
 button('#clearInk');assert 'colors 0' in state('Empty')
 button('#undo');assert 'FrontKnot' in state('UndoClear')
 button('#redo');assert 'colors 0' in state('RedoClear')
 button('#undo')
 ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
 button('[data-look=Anime]')
 ev("""()=>{let e=document.querySelector('#styleStrength');for(const n of [80,60,45]){e.value=n;e.oninput()}e.onchange();step()}""")
 assert 'Anime Strength 45' in state('Strength')
 button('#undo');assert 'Strength 45' not in state('OneStep')
 button('#redo')
 button('[data-look=NoirInk]')
 assert 'FrontKnot' in state('Preserved')
 print('PASS pick, select, color, clear, undo, redo, one history item per drag and cross-style memory',flush=True)
 ev("tab('Capes');click('[data-style=CP-06]');step();tab('Wings');click('[data-style=FTH-08]');step();tab('Shader Style');step()")
 for id,h in [('Capes.CP-06','ee9900'),('Capes.CP-06.Lining','fa344c'),('Eyes.Left.Iris','22bcff'),('Eyes.Right.Iris','22bcff')]:
  rule(id);color(h)
 rule('Capes.CP-06.Clasp')
 ev("Array.from(document.querySelectorAll('.inkEdit button')).find(b=>b.textContent==='Keep black and white').click();step()")
 rule('Wings.FTH-08.Right')
 sample=state('Multi')
 for word in ['Capes.CP-06.Clasp 1 Monochrome -','Wings.FTH-08.Right 1 Original -','Capes.CP-06.Lining 1 Custom fa344c','Eyes.Right.Iris 1 Custom 22bcff','Eyes.Left.Iris 1 Custom 22bcff']:assert word in sample,word
 grab('Wing.png')
 ev("tab('Capes');click('[data-style=CP-01]');step();tab('Shader Style');step()")
 assert 'Capes.CP-06.Lining' in state('Dormant') and ev("document.querySelector('.inkRows').textContent.includes('hidden')")
 ev("tab('Capes');click('[data-style=CP-06]');step();tab('Shader Style');step()")
 assert state('Restored')==sample
 load(out/'Multi.hcc');ev('step()')
 assert state('MultiAgain')==sample
 print('PASS two independent irises, lining, whole cape, clasp exclusion, right wing, dormancy and restore',flush=True)
 load('Examples/Look_Male_Samurai.hcc')
 ev("step()")
 for n,id in enumerate(ev("renderData.styles.map(s=>s.id)")):
  ev("""([n,id])=>{const l=document.querySelector('#lod');l.value=''+(n%4);l.onchange();click('[data-look='+id+']');step()}""",[n,id])
  grab('Male'+id+'.webp',"snap(180,85,340,620,180,'webp')")
  assert not errors
 print('PASS male styles across detail levels 0–3',flush=True)
 b.close()
