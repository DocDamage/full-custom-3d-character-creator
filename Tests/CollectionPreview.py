"""Run against the entire offline file, with a local Chromium binary if needed."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright,expect
src=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
out.mkdir(parents=True,exist_ok=True)
errors=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=sys.argv[3] if len(sys.argv)>3 else None,
        args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-webgl'])
    page=browser.new_page(viewport={'width':1280,'height':850},accept_downloads=True)
    page.on('pageerror',lambda err:errors.append(str(err)[:400]))
    page.on('console',lambda msg:print(msg.text[:220],flush=True) if msg.type=='error' else None)
    page.on('request',lambda req:errors.append(req.url) if req.url.startswith(('http:','https:')) else None)
    def click(label):
        page.get_by_role('button',name=label,exact=True).click()
    def ready():
        expect(page.locator('#status')).to_have_text('Ready',timeout=95000)
    def count(n):
        expect(page.locator('.slots .equipped')).to_have_count(n)
    def save(name):
        page.locator('#name').fill(name)
        with page.expect_download() as captured:click('Save preset')
        dest=out/('Look_'+name+'.hcc')
        captured.value.save_as(dest)
        return dest.read_bytes()
    def load(data):
        page.locator('#file').set_input_files({'name':'look.hcc','mimeType':'text/plain','buffer':data})
    def capture(name):
        page.wait_for_timeout(400)
        page.screenshot(path=str(out/(name+'.png')))
    def sample():
        return page.evaluate("""async ()=>{
          for(let n=0;n<2;n++)await new Promise(requestAnimationFrame);
          const a=document.querySelector('#stage canvas'),c=document.createElement('canvas');
          c.width=a.width;c.height=a.height;
          const ctx=c.getContext('2d');ctx.drawImage(a,0,0);
          const curr=ctx.getImageData(0,0,c.width,c.height).data;
          let changed=0;
          if(window.last)for(let i=0;i<curr.length;i+=4)
             if(Math.abs(curr[i]-last[i])+Math.abs(curr[i+1]-last[i+1])+Math.abs(curr[i+2]-last[i+2])>22)changed++;
          window.last=curr;return changed;
        }""")
    try:
        page.set_default_timeout(60000)
        page.goto(src.as_uri(),timeout=120000)
        ready();page.locator('#reset').click();click('Size chart');ready()
        click('Armor');count(0);click('Samurai');count(8);capture('Start')
        for profile,setname,n in [('Female','Samurai',8),('Female','Obsidian',7),('Female','Mirror',6),('Male','Samurai',8)]:
            if profile=='Male':
                click('Male');ready();count(0)
                expect(page.locator('#setMirror,#setObsidian')).to_have_count(0)
            click(setname);ready();count(n)
            name=profile+'_'+setname
            click('Front');capture(name)
            data=save(name)
            assert data.count(b' '+setname.encode())==n
            assert b'Outfit OutfitB' in data and b'Hair Hair' in data
            if setname=='Mirror':
                load(data.replace(b'profile Female',b'profile Male'))
                expect(page.locator('#status')).to_contain_text('Incompatible')
                count(n)
            if setname=='Obsidian':
                page.locator('#pickHands').select_option('Mirror')
                mixed=save('Mixed')
                assert b'Hands MirrorHands' in mixed and b'Chest ObsidianChest' in mixed
                click('Undo')
            click('Remove armor');count(0);load(data);ready();count(n)
            assert save(name)==data
            changed={}
            for slot in [line.split()[0] for line in data.decode().splitlines() if ' '+setname in line]:
                click('Back' if slot in ('BackGear','Cape') else 'Front')
                sample()
                page.evaluate('id=>document.getElementById("slot"+id).click()',slot)
                changed[slot]=sample()
                page.evaluate('id=>document.getElementById("slot"+id).click()',slot)
                count(n)
            print(name,changed,flush=True)
            assert len(changed)==n and min(changed.values())>35
            click('Back');capture(name+'_Back')
            click('Full body');click('Walk');capture(name+'_Walk');click('Idle');click('Rest')
            click('Size chart')
            for v in ('20','01','05'):
                for region in ('chest','pelvis'):
                    page.locator('#chart-'+region+' input').fill(str(int(v)));ready()
                expect(page.locator('.chart output')).to_have_text([v,v])
                if v=='20':capture(name+'_20')
            click('Armor');count(n)
            page.locator('#fit').select_option('Athletic');count(n)
            page.locator('#fit').select_option('Average')
        assert not errors,errors
        print('PASS 29 visible slot changes, four assemblies, browser saves, reloads, mixed pieces, profile restrictions, motion controls and offline operation')
    finally:
        browser.close()
