"""Run python Tests/MotionPreview.py CharacterLab.html <output folder> [path to chromium]."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import sys

output = Path(sys.argv[2])
output.mkdir(parents=True, exist_ok=True)
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=sys.argv[3] if len(sys.argv)>3 else None,
        args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-webgl'])
    page = browser.new_page(viewport={'width':1320,'height':860},accept_downloads=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:420]))
    page.on('console',lambda m:errors.append(m.text[:500]) if m.type=='error' else None)
    page.on('request',lambda r:errors.append(r.url[:80]) if r.url.startswith(('http:','https:')) else None)
    page.goto(Path(sys.argv[1]).resolve().as_uri(),timeout=120000)
    def ready():
        expect(page.locator('#status')).to_have_text('Ready',timeout=90000)
        assert not errors, errors
    def tab(name):
        page.locator('#menu').get_by_role('button',name=name,exact=True).click()
        assert not errors, errors
    def frames():
        return page.evaluate("""async()=>{
          const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
          for(let k=0;k<3;k++)await frame();
          const canvas=document.createElement('canvas');canvas.width=240;canvas.height=200;
          const ctx=canvas.getContext('2d',{willReadFrequently:true}),src=document.querySelector('#stage canvas');
          const capture=()=>{
            ctx.clearRect(0,0,240,200);ctx.drawImage(src,0,0,240,200);
            return ctx.getImageData(0,0,240,200).data
          };
          const a=capture();
          for(let k=0;k<5;k++)await frame();
          const b=capture();let delta=0,solid=0;
          for(let i=0;i<a.length;i+=4){
            if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])+Math.abs(a[i+3]-b[i+3])>15)delta++;
            if(a[i+3]>50)solid++
          }
          if(solid<200)throw Error('Empty frame');
          return delta
        }""")
    def save():
        with page.expect_download() as dl:page.locator('#save').click()
        return dl.value.path().read_bytes()
    def value(selector,n):
        page.locator(selector).evaluate('(e,n)=>{e.value=n;e.dispatchEvent(new Event("input"));e.dispatchEvent(new Event("change"))}',n)
    ready()
    for slot,attr,code,preset in [('wing','style','FTH-01','Flap'),('tail','vault','TL-24','Wag')]:
        tab('Wings' if slot=='wing' else 'Tails')
        page.locator(f'[data-{attr}="{code}"]').click()
        ready()
        baseline=save()
        sel=page.locator('#'+slot+'Motion')
        assert sel.input_value()=='Auto'
        assert frames()==0
        sel.select_option(preset)
        page.locator('#styleTools details.inventory summary').click()
        value('#'+slot+'Speed',135)
        value('#'+slot+'Amount',120)
        delta=frames()
        assert delta>20,(slot,delta)
        page.screenshot(path=output/(slot+'.png'))
        assert baseline==save()
        value('#'+slot+'Amount',0)
        assert frames()==0
        value('#'+slot+'Amount',100)
        sel.select_option('Still')
        assert frames()==0
        print(f'PASS {slot} with body at Rest. {delta} moving pixels. Auto, Still, zero and preset stability checked.',flush=True)
    tab('Wings')
    page.locator('#wingMotion').select_option('Flutter')
    tab('Tails')
    page.locator('#tailMotion').select_option('Swim')
    page.locator('#motion').get_by_role('button',name='Walk').click()
    assert frames()>20
    page.locator('#motion').get_by_role('button',name='Rest').click()
    assert frames()>20
    tab('Wings')
    assert page.locator('#wingMotion').input_value()=='Flutter'
    page.locator('#wingMotion').select_option('Still')
    tab('Tails')
    page.locator('#tailMotion').select_option('Still')
    assert frames()==0
    assert not errors, errors
    browser.close()
    print('PASS simultaneous modes, transitions between Walk and Rest, settings retained across tabs, no network or WebGL errors.')
