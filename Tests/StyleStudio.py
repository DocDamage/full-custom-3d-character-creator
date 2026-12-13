"""Exercise the offline app and render a sample of actual viewport frames."""
import base64, sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=sys.argv[3] if len(sys.argv)>3 else None,
   args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-webgl'])
 pg=b.new_page(viewport={'width':1330,'height':880},accept_downloads=True)
 errors=[]
 pg.on("console",lambda m:errors.append(m.text[:300]) if m.type=='error' else None)
 pg.on("pageerror",lambda e:errors.append(str(e)[:300]))
 pg.on("request",lambda r:errors.append(r.url[:80]) if r.url.startswith(('http:','https:')) else None)
 pg.goto(Path(sys.argv[1]).resolve().as_uri(),timeout=120000)
 def ready():expect(pg.locator("#status")).to_have_text("Ready",timeout=100000)
 def click(sel):pg.locator(sel).first.evaluate('b=>b.click()')
 def tab(name):pg.locator('#menu button',has_text=name).first.evaluate('b=>b.click()')
 def select(code):click('[data-style="'+code+'"]');ready()
 def load(save):
  pg.locator('#file').set_input_files(dict(name='test.hcc',mimeType='application/octet-stream',buffer=save))
  pg.wait_for_timeout(180);ready()
 def save():
  with pg.expect_download() as dl: click('#save')
  return dl.value.path().read_bytes()
 def snapshot(i,code):pg.evaluate('([i,code])=>window.paint(i,code)',[i,code])
 def slider(name,value):
  pg.locator('#'+name).evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("input"));e.dispatchEvent(new Event("change"))}',str(value));ready()
 ready()
 pg.evaluate("""()=>{
 const dst=document.createElement('canvas');dst.width=1620;dst.height=1318;
 const d=dst.getContext('2d');window.dst=dst;
 d.fillStyle='#10171b';d.fillRect(0,0,dst.width,dst.height);
 d.fillStyle='#e9f7f5';d.font='bold 33px Arial';d.fillText('Character Lab    /    Fit Studio',28,52);
 d.fillStyle='#a8e8d3';d.textAlign='right';d.font='bold 16px Arial';d.fillText('3D VIEWPORT     •     12 OF 180 STYLES',1590,50);d.textAlign='left';
 const frame=()=>new Promise(done=>requestAnimationFrame(done));
 window.paint=async(i,code)=>{
   await frame();await frame();
   const item=labCatalog.styles.items.find(t=>t.code===code);
   const src=document.querySelector('#stage canvas'),w=382,h=346,x=28+(i%4)*394,y=83+Math.floor(i/4)*403;
   const grad=d.createRadialGradient(x+w*.5,y+h*.46,0,x+w*.5,y+h*.42,w*.8);
   grad.addColorStop(0,'#586a76');grad.addColorStop(1,'#25323c');
   d.fillStyle=grad;d.fillRect(x,y,w,h);
   let sw=i<4?src.height*.68:i<8?src.height*.745:src.width;
   let sh=sw*h/w,sy=i<4?src.height*.12:(i<8?src.height*.155:(src.height-sh)/2);
   d.drawImage(src,(src.width-sw)/2,sy,sw,sh,x,y,w,h);
   d.fillStyle='#1a252b';d.fillRect(x,y+h,w,44);d.font='bold 15px Arial';d.fillStyle='#a3e5ce';
   d.fillText(code,x+14,y+h+28);d.fillStyle='#eef4f5';d.font='16px Arial';d.fillText(item.name,x+103,y+h+28,w-119)
 };
}""")
 print('Loaded offline app',flush=True)
 for i,(head,code,dye) in enumerate([('FW01','FHS-04','Chestnut'),('FB04','FHB-03','Espresso'),('MAM01','MHS-02','Ink'),('MB02','MHT-08','Espresso')]):
  if i==2:click('#profiles :last-child');ready()
  tab('Heads');click('[data-id="'+head+'"]');tab('Hairstyles');select(code)
  click('.swatches [title="'+dye+'"]');ready();snapshot(i,code)
  if i==0:
   pg.locator('#styleGroup').select_option(index=1);expect(pg.locator('.styleCard')).to_have_count(10)
   pg.locator('#styleQuery').fill('wavy');expect(pg.locator('.styleCard')).to_have_count(1)
   pg.locator('#styleGroup').select_option(index=0);expect(pg.locator('.styleCard')).to_have_count(60)
   pg.locator('#styleTools button',has_text='4 views').click()
   expect(pg.locator('dialog.turnaround')).to_be_visible();pg.keyboard.press('Escape')
 print('Hair and gallery controls passed',flush=True)
 click('#resetCat');tab('Capes')
 for i,code in enumerate(['CP-03','CP-21','CP-51','CP-56']):
  select(code);snapshot(i+4,code)
 print('Capes rendered',flush=True)
 click('#resetCat');tab('Wings')
 for i,code in enumerate(['FTH-09','DRC-02','INS-02','MECH-03']):
  select(code);snapshot(i+8,code)
 raw=pg.evaluate("dst.toDataURL().split(',')[1]")
 (out/'CharacterLab-Styles.png').write_bytes(base64.b64decode(raw))
 print('Wings rendered',flush=True)
 select('MECH-07');slider('wingspan',120);slider('wingfold',35)
 click('#undo');expect(pg.locator('#wingfold')).to_have_value('0')
 click('#redo');expect(pg.locator('#wingfold')).to_have_value('35')
 tab('Hairstyles');select('FHB-01');click('[title=Copper]')
 tab('Capes');select('CP-04');tab('Hairstyles')
 expect(pg.locator('.uncover')).to_be_visible()
 click('.uncover');expect(pg.locator('.uncover')).to_have_count(0)
 tab('Armor');click('#setDawn');ready()
 tab('Capes');select('CP-21');tab('Wings')
 click('#profiles :first-child');ready()
 expect(pg.locator('.styleCard[aria-pressed=true]')).to_have_attribute('data-style','MECH-07')
 data=save()
 for line in (b'Wings MECH-07',b'Fold Fold35',b'Span Span120',b'Hair FHB-01',b'Dye Copper',b'Cape CP-21',b'Chest DawnChest'):
  assert line+b'\n' in data,line
 assert b'Head DawnHead' not in data and b'DawnCape' not in data
 click('#reset');ready();load(data)
 expect(pg.locator('#wingspan')).to_have_value('120')
 expect(pg.locator('#wingfold')).to_have_value('35')
 assert data==save()
 (out/'StyleStudio.hcc').write_bytes(data)
 click('#motion :last-child');pg.wait_for_timeout(500);click('#motion :first-child')
 tab('Body');slider('rHeadSize',.24);slider('rShoulderWidth',.18)
 tab('Capes');select('CP-52');tab('Hairstyles');expect(pg.locator('.uncover')).to_have_count(0)
 click('#wire');click('#wire');click('#compare');click('#compare');ready()
 assert not errors,errors
 b.close()
print('PASS offline gallery filters, dye, source turnaround, profile switch, hood, armor, wings, undo/redo, save/reopen, motion controls and combined edits.')
