"""Exercise the actual offline armor panel in Chromium, including HCC downloads.
python Tests/ArmorPreview.py CharacterLab.html output-directory [chromium]
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[1]
src=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)
errors=[]
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=sys.argv[3] if len(sys.argv)>3 else None,
          args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-webgl'])
    page=browser.new_page(viewport={'width':1280,'height':800},accept_downloads=True)
    page.on('pageerror',lambda e:errors.append(str(e)[:200]))
    page.on('request',lambda r:errors.append('External request') if r.url.startswith(('https:','http:')) else None)
    page.goto(src.as_uri(),timeout=90000)
    def ready():
        expect(page.locator('#status')).to_have_text('Ready',timeout=60000)
    def click(name):
        page.get_by_role('button',name=name,exact=True).click()
    def count(n):
        expect(page.locator('.slots .equipped')).to_have_count(n)
    def save(stem):
        page.locator('#name').fill(stem)
        with page.expect_download() as handle:
            click('Save preset')
        path=out/('Look_'+stem+'.hcc')
        handle.value.save_as(path)
        return path
    def load(data):
        page.locator('#file').set_input_files({'name':'armor.hcc','mimeType':'text/plain','buffer':data})
    try:
        ready();page.locator('#reset').click();click('Size chart');ready()
        click('Armor');count(0)
        for profile in ('Female','Male'):
            if profile=='Male':
                click('Male');ready()
            click('Equip full set')
            count(9)
            click('Dawn' if profile=='Female' else 'Frost')
            path=save(profile+'_Dawnwarden')
            before=path.read_bytes()
            assert b'Hair Hair\n' in before and b'Outfit OutfitB\n' in before
            assert (b'Finish Frost' in before)==(profile=='Male')
            assert before.count(b' Dawn')==9
            # Compare rendered pixels for each independent slot. Rear-facing book
            # geometry is measured from the back. No DOM text enters these checks.
            click('Front')
            def diff(slot):
                return page.evaluate("""async item=>{
                   const canvas=document.querySelector('#stage canvas');
                   const copy=document.createElement('canvas');
                   copy.width=canvas.width;copy.height=canvas.height;
                   const ctx=copy.getContext('2d',{willReadFrequently:true});
                   const change=()=>document.getElementById(item).click();
                   const pixels=async()=>{
                     await new Promise(requestAnimationFrame);
                     await new Promise(requestAnimationFrame);
                     ctx.clearRect(0,0,copy.width,copy.height);ctx.drawImage(canvas,0,0);
                     return ctx.getImageData(0,0,copy.width,copy.height).data
                   };
                   const a=await pixels();change();const b=await pixels();change();
                   let n=0;
                   for(let i=0;i<a.length;i+=4)
                     if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>24)n++;
                   return n
                }""",'slot'+slot)
            changes={k:diff(k) for k in ('Head','Shoulders','Chest','Hands','Legs','Belt','Feet')}
            click('Back')
            for k in ('Cape','BackGear'):changes[k]=diff(k)
            print(profile,'pixels changed on toggle',changes,flush=True)
            assert min(changes.values())>50
            click('Full body');click('Remove armor');count(0)
            click('Undo');count(9);click('Redo');count(0)
            load(before);ready();count(9)
            assert save(path.stem[5:]).read_bytes()==before
            for bad in (before.replace(b'Head DawnHead',b'Head DawnChest'),
                        before.replace(b'Belt DawnBelt',b'Cape DawnCape'),before+b'extra'):
                load(bad)
                expect(page.locator('#status')).to_contain_text('Incompatible')
                count(9)
            click('Helm');click('Ember');click('Cape');click('Back gear');count(6)
            armed=save(profile+'_Ember').read_bytes()
            assert b'Finish Ember' in armed and b'Hair Hair' in armed
            assert b'DawnHead' not in armed and b'DawnCape' not in armed
            click('Walk');click('Idle');click('Rest')
            click('Equip full set');count(9)
            page.locator('#fit').select_option('Athletic');count(9)
            page.locator('#fit').select_option('Average');count(9)
        click('Compare');click('Compare')
        for old in [root/'Tests/Legacy_Travel.hcc',root/'Tests/Sizing_Travel.hcc',root/'Tests/Look_Travel.hcc',
                    root/'Examples/Look_Female_Sculpt.hcc']:
            load(old.read_bytes());ready();count(0);click('Equip full set');count(9)
        assert not errors,errors
        print('PASS both profiles, 18 rendered changes, finishes, 6-piece edits, history, save/reopen, invalid gear, motion selection, references, catalogs 1-4, offline operation')
    finally:
        browser.close()
