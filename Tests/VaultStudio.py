"""Run from the project root with CharacterLab.html, output folder and Chromium executable arguments."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import sys,base64
out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as playwright:
 b=playwright.chromium.launch(executable_path=sys.argv[3] if len(sys.argv)>3 else None,args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-webgl'])
 pg=b.new_page(viewport={'width':1320,'height':904},accept_downloads=True)
 errors=[]
 pg.on('console',lambda m:errors.append(m.text[:300]) if m.type=='error' else None)
 pg.on('pageerror',lambda e:errors.append(str(e)[:300]))
 pg.on('request',lambda r:errors.append(r.url[:80]) if r.url.startswith(('http:','https:')) else None)
 pg.goto(Path(sys.argv[1]).resolve().as_uri(),timeout=120000)
 def ready():
  if errors:raise ValueError(errors)
  expect(pg.locator('#status')).to_have_text('Ready',timeout=100000)
 def click(sel):pg.locator(sel).first.evaluate('b=>b.click()')
 def tab(name):pg.locator('#menu button',has_text=name).first.evaluate('b=>b.click()')
 def v(code):click('[data-vault="'+code+'"]');ready()
 def save():
  with pg.expect_download() as item:click('#save')
  return item.value.path().read_bytes()
 def load(data):
  pg.locator('#file').set_input_files(dict(name='test.hcc',mimeType='application/octet-stream',buffer=data))
  pg.wait_for_timeout(200);ready()
 def preset(x):
  load((Path('Examples/Vault')/(x+'.hcc')).read_bytes())
 def hair(x):
  tab('Hairstyles');click('[data-style="'+x+'"]');ready()
 def snap(n,code,scale=.776):
  pg.evaluate('values=>window.capture(...values)',[n,code,scale])
  print('Rendered',code,flush=True)
 ready()
 pg.evaluate("""()=>{
 const dst=document.createElement('canvas');dst.width=1580;dst.height=1444;
 const d=dst.getContext('2d');window.dst=dst;
 d.fillStyle='#0f161b';d.fillRect(0,0,dst.width,dst.height);
 d.fillStyle='#e9f7f5';d.font='bold 33px Arial';d.fillText('Character Lab    /    Fit Studio',29,55);
 d.fillStyle='#a8e8d3';d.textAlign='right';d.font='bold 16px Arial';d.fillText('EQUIPMENT   /   LIVE 3D PREVIEW',1552,53);d.textAlign='left';
 const frame=()=>new Promise(done=>requestAnimationFrame(done));
 window.capture=async(i,code,k)=>{
  await frame();await frame();
  const item=labCatalog.vault.find(t=>t.code===code);
  const src=document.querySelector('#stage canvas'),w=372,h=384,x=28+(i%4)*384,y=87+Math.floor(i/4)*444;
  const grad=d.createRadialGradient(x+w*.5,y+h*.46,0,x+w*.5,y+h*.41,w*.81);
  grad.addColorStop(0,'#5b6e7a');grad.addColorStop(1,'#202d36');
  d.fillStyle=grad;d.fillRect(x,y,w,h);
  const sh=src.height*k,sw=sh*w/h;
  d.drawImage(src,(src.width-sw)/2,(src.height-sh)/2,sw,sh,x,y,w,h);
  d.fillStyle='#1a252b';d.fillRect(x,y+h,w,47);d.font='bold 15px Arial';d.fillStyle='#a3e5ce';
  d.fillText(code,x+14,y+h+30);d.fillStyle='#eef4f5';d.font='16px Arial';d.fillText(item.name,x+97,y+h+30,w-106)
 };
}""")
 tab('Outfits');expect(pg.locator('[data-vault]')).to_have_count(18)
 pg.locator('#vaultQuery').fill('paladin');expect(pg.locator('[data-vault]')).to_have_count(1)
 pg.locator('#vaultQuery').fill('')
 for i,code in enumerate(['ARM-01','ARM-02','ARM-07','ARM-05']):
  v(code);snap(i,code)
  if i==0:
   pg.locator('#styleTools button',has_text='Sheet').click()
   expect(pg.locator('dialog.refSheet')).to_be_visible()
   assert pg.locator('dialog.refSheet img').evaluate('e=>e.complete&&e.naturalWidth>1500')
   pg.keyboard.press('Escape')
 for i,(code,cut) in enumerate([('DRES-02','FHB-03'),('DRES-03','FHL-04')]):
  preset(code+'-Female');hair(cut);tab('Outfits');snap(i+4,code)
 click('#profiles :last-child');ready();expect(pg.locator('[data-vault]')).to_have_count(21)
 assert b'Layer' not in save()
 for i,code in enumerate(['MENS-01','MENS-04']):
  preset(code+'-Male');snap(i+6,code)
 preset('ARM-03-Male');tab('Horns');expect(pg.locator('[data-vault]')).to_have_count(30)
 v('HN-02');snap(8,'HN-02',.92)
 assert b'Layer1 ' not in save()
 preset('DRES-01-Female');tab('Horns');v('HN-23');snap(9,'HN-23',.9)
 preset('ARM-05-Female');tab('Tails');v('TL-03');snap(10,'TL-03')
 click('#resetCat');tab('Gear');expect(pg.locator('[data-vault]')).to_have_count(162)
 pg.locator('#vaultGroup').select_option(index=1);expect(pg.locator('[data-vault]')).to_have_count(9)
 pg.locator('#vaultGroup').select_option(index=0)
 preset('ARM-06-Female');v('ST1-04');snap(11,'ST1-04',.82)
 (out/'CharacterLab-Vault.png').write_bytes(base64.b64decode(pg.evaluate("dst.toDataURL().split(',')[1]")))
 v('GE1-08');v('BW2-05');v('GE1-04');v('GE1-05');v('GE3-02')
 tab('Outfits');pg.locator('#vaultPart').select_option('2');v('ARM-11')
 click('details.inventory summary');click('[data-clear=Layer1]')
 tab('Horns');v('HN-17');tab('Tails');v('TL-25')
 data=save()
 assert not any(k in data for k in (b'Beauty',b'Layer1 '))
 for val in ('Prop ST1-04','GearBelt GE1-04','Harness GE1-05','Sheath GE3-02','Pouch GE1-08','Quiver BW2-05','Horns HN-17','Tail TL-25','Layer2 ARM-11.2','Layer3 ARM-06.3'):
  assert (val+'\n').encode() in data,val
 click('#undo');ready();assert b'Tail TL-25' not in save()
 click('#redo');ready();assert data==save()
 click('#reset');ready();load(data);assert data==save()
 (out/'VaultStudio.hcc').write_bytes(data)
 tab('Body')
 for key,value in [('BodyMass',.38),('HeadSize',.24),('ShoulderWidth',.18),('Glutes',.4)]:
  pg.locator('#r'+key).evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("input"));e.dispatchEvent(new Event("change"))}',value)
  ready()
 click('#motion :last-child');pg.wait_for_timeout(700);click('#motion :first-child')
 click('#display summary')
 for level in ['3','0','auto']:pg.locator('#lod').select_option(level)
 click('#display summary')
 click('#compare');click('#compare');click('#wire');click('#wire');ready()
 tab('Armor');click('#setDawn');ready();assert b'Layer' not in save()
 tab('Outfits');pg.locator('#vaultPart').select_option('0');v('ARM-03');assert b'DawnChest' not in save()
 click('#resetCat');ready();assert b'Layer' not in save()
 assert not errors,errors
 b.close()
 print('PASS offline UI filters, 12 live renders, source viewer, per-piece mix, all attachment slots, profile changes, save/reopen, history, motion, detail switching and existing armor conflicts.')
