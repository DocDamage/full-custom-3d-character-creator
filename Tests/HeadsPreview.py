"""Render the gallery using the packed WebGL application. No web server required.
python Tests/HeadsPreview.py CharacterLab.html output-directory [chromium]
"""
from pathlib import Path
import base64,sys,json
from playwright.sync_api import sync_playwright,expect
src=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)
errors=[]
# Draw rendered WebGL frames directly, without UI or compositing reference photos.
setup="""()=>{
 const poster=(width,height,title,tag)=>{
    const c=document.createElement('canvas');c.width=width;c.height=height;
    const d=c.getContext('2d');d.fillStyle='#10171b';d.fillRect(0,0,width,height);
    d.font='bold 28px Arial';d.fillStyle='#edf4f5';d.fillText(title,24,47);
    d.font='bold 15px Arial';d.textAlign='right';d.fillStyle='#a2dfc9';d.fillText(tag,width-26,45);
    d.textAlign='left';return c
 };
 window.poster=poster;
 window.sample=poster(1400,1124,'Character Lab    /    Heads','12 OF 280     •     3D VIEWPORT');
 window.examples=['FW01','FB04','FTIE03','FDRG03','FMEF02','FCLK03','MW04','MB07','MAM01','MDRG06','MCLK06','MBST07'];
 window.frame=()=>new Promise(done=>requestAnimationFrame(done));
 window.card=(c,id,i,count,size,large)=>{
   const ctx=c.getContext('2d'),src=document.querySelector('#stage canvas');
   const x=20+(i%count)*size,y=74+Math.floor(i/count)*size,side=size-8;
   const g=ctx.createRadialGradient(x+side/2,y+.42*side,0,x+side/2,y+.42*side,.74*side);
   g.addColorStop(0,'#566672');g.addColorStop(1,'#202c35');
   ctx.fillStyle=g;ctx.fillRect(x,y,side,side);
   const h=src.height*.721;
   ctx.drawImage(src,(src.width-h)/2,src.height*.109,h,h,x,y,side,side);
   const shade=ctx.createLinearGradient(x,y+.76*side,x,y+side);
   shade.addColorStop(0,'rgba(15,23,29,0)');shade.addColorStop(1,'rgba(12,18,23,.92)');
   ctx.fillStyle=shade;ctx.fillRect(x,y+.76*side,side,.24*side);
   ctx.fillStyle='#f0f6f8';ctx.font=large?'bold 17px Arial':'bold 13px Arial';
   ctx.fillText(id.profile[0]+'  /  '+id.code,x+(large?15:7),y+side-(large?15:7));
   if(large){
    ctx.fillStyle='#c0d2d3';ctx.font='13px Arial';ctx.textAlign='right';
    ctx.fillText(id.group,x+side-16,y+side-15);ctx.textAlign='left'
   }
 };
}"""
batch="""async ([profile,first,last])=>{
 const heads=labCatalog.heads.filter(h=>h.profile===profile);
 if(first===0)window.all=poster(1540,2194,'Character Lab    /    '+profile,'140 HEADS     •     3D VIEWPORT');
 const hashes=[],limits=[];
 const c=document.createElement('canvas');c.width=48;c.height=48;
 const ctx=c.getContext('2d',{willReadFrequently:true});
 for(let i=first;i<last;++i){
   const h=heads[i];
   document.querySelector('[data-id='+h.id+']').click();
   await frame();await frame();
   if(document.querySelector('.portrait.chosen')?.dataset.id!==h.id||document.querySelector('#status').textContent!=='Ready')throw Error(h.id);
   if(!guardBadge.hidden)limits.push(h.id);
   card(all,h,i,10,150,false);
   const pos=examples.indexOf(h.id);
   if(pos!==-1)card(sample,h,pos,4,340,true);
   const src=document.querySelector('#stage canvas');
   ctx.clearRect(0,0,48,48);
   ctx.drawImage(src,src.width*.35,src.height*.36,src.width*.3,src.height*.3,0,0,48,48);
   const data=ctx.getImageData(0,0,48,48).data;
   let hash=0,solid=0;
   for(let n=0;n<data.length;n++){
     if(n%4===3&&data[n]>0)solid++;
     hash=(Math.imul(31,hash)+data[n])>>>0;
   }
   if(solid<900)throw Error('Missing rendering '+h.id);
   hashes.push(hash)
 }
 return [hashes,limits]
}"""
with sync_playwright() as pl:
    b=pl.chromium.launch(executable_path=sys.argv[3] if len(sys.argv)>3 else None,
          args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-webgl'])
    page=b.new_page(viewport={'width':1260,'height':795},accept_downloads=True)
    page.on('pageerror',lambda e:errors.append(str(e)[:300]))
    page.on('console',lambda m:errors.append(m.text[:500]) if m.type=='error' else None)
    page.on('request',lambda r:errors.append('external request') if r.url.startswith(('http:','https:')) else None)
    page.goto(src.as_uri(),timeout=120000)
    def ready():expect(page.locator('#status')).to_have_text('Ready',timeout=90000)
    def click(s):page.locator(s).click()
    def canvas(var,name):
        raw=page.evaluate(var+".toDataURL().split(',')[1]")
        (out/name).write_bytes(base64.b64decode(raw))
    ready()
    page.evaluate(setup)
    page.screenshot(path=out/'Studio.png')
    hashes=[];limited=[]
    for profile in ['Female','Male']:
        page.locator('#profiles button',has_text=profile).last.click()
        ready()
        expect(page.locator('.portrait')).to_have_count(140)
        expect(page.locator('#headGroup optgroup')).to_have_count(5)
        page.locator('#headGroup').select_option('Elves & dark elves')
        expect(page.locator('.portrait')).to_have_count(5)
        page.locator('#headGroup').select_option('')
        q=page.locator('#headQuery');q.fill('tie-0'+('3' if profile=='Female' else '6'))
        expect(page.locator('.portrait')).to_have_count(1)
        q.fill('')
        for i in range(0,140,20):
            hh,adjusted=page.evaluate(batch,[profile,i,i+20])
            hashes+=hh;limited+=adjusted
            print(profile,i+20,'rendered',flush=True)
        canvas('all',profile+'-Heads.png')
    canvas('sample','CharacterLab-Heads.png')
    assert len(set(hashes))==280
    # Verify one composite with hair, independent edits and selected head ID.
    click('[data-id="MDRG06"]');click('#headHair')
    page.locator('#menu button',has_text='Nose').click()
    page.locator('#rNoseScale').fill('0.17')
    click('#undo');click('#redo');ready()
    with page.expect_download() as dl:click('#save')
    data=dl.value.path().read_bytes()
    assert b'HCC 2\ncatalog 5\n' in data and b'Face MDRG06\n' in data and b'Hair Hair\n' in data and b'Beauty' not in data
    click('#reset');ready();page.locator('#file').set_input_files(dict(name='test.hcc',mimeType='application/octet-stream',buffer=data))
    expect(page.locator('#rNoseScale')).to_have_value('0.17')
    page.locator('#menu button',has_text='Heads').click()
    expect(page.locator('.portrait.chosen')).to_have_attribute('data-id','MDRG06')
    click('#resetCat');expect(page.locator('.portrait.chosen')).to_have_count(0)
    assert not errors,errors
    b.close()
print('PASS 280 distinct offline WebGL frames, group and code filters, hair, edits, history, save, reload and reset.')
print('Heads adjusted by the geometry guard at neutral body proportions',limited)
