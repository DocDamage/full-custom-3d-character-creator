"""Exercise the local preview, export both 40-view matrices and check HCC bytes.
python Tests/ChartPreview.py CharacterLab.html Output [path/to/chromium]
"""
from pathlib import Path
import sys,json,struct
from playwright.sync_api import sync_playwright,expect

ROOT=Path(__file__).resolve().parents[1]
source=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2])
out.mkdir(exist_ok=True,parents=True)
lod=json.loads((ROOT/'Docs/Tests/Lod.json').read_text())
errors=[]
# Compose the actual WebGL frames directly. The opposite group stays at 05.
atlas="""async sex=>{
 const find=id=>document.getElementById(id),src=document.querySelector('#stage canvas');
 const paper=document.createElement('canvas'),ctx=paper.getContext('2d');
 const w=2420,h=1690;
 paper.width=w;paper.height=h;
 const color='#a1e1cb',white='#f1f4f6',dim='#adc0c6',bg='#10171c';
 function box(x,y,a,b,fill){
   ctx.fillStyle=fill;ctx.fillRect(x,y,a,b)
 }
 function text(x,y,t,size,ink,weight=500,align='left'){
   ctx.font=weight+' '+size+'px Arial, sans-serif';
   ctx.textAlign=align;ctx.fillStyle=ink;ctx.fillText(t,x,y)
 }
 const tick=()=>new Promise(requestAnimationFrame);
 box(0,0,w,h,bg);
 box(40,36,7,52,color);
 text(68,77,'Character Lab',43,white,700);
 text(406,77,'/   '+sex+' proportions',40,dim);
 text(w-40,72,'01    Minimum             05    Baseline             20    Maximum',26,color,600,'right');
 const labels=sex==='Male'?['Chest & pectorals','Glutes & legs']:['Chest & bust','Hips & rear'];
 const cropW=src.height*.79,cropH=src.height*.80;
 for(const [group,id] of ['chest','pelvis'].entries()){
   const scope=find('chart-'+id);
   scope.querySelector('.legend button').click();
   const buttons=scope.querySelectorAll('.numbers button');
   for(let i=0;i<20;i++){
     const row=group*2+Math.floor(i/10);
     const x=40+i%10*235,y=160+row*375;
     if(i%10===0){
       text(40,y-17,labels[group]+'    /    '+(i===0?'01–10':'11–20'),26,white,600);
       text(w-40,y-17,group?'THREE-QUARTER REAR':'THREE-QUARTER FRONT',19,dim,600,'right')
     }
     buttons[i].click();await tick();await tick();
     const step=String(i+1).padStart(2,'0');
     if(scope.querySelector('output').textContent!==step||!find('guardBadge').hidden)throw Error('Invalid step '+step);
     const grad=ctx.createLinearGradient(0,y,0,y+305);
     grad.addColorStop(0,'#303e47');grad.addColorStop(1,'#1c282f');
     box(x,y,225,306,grad);
     const imageW=295*cropW/cropH;
     ctx.save();ctx.beginPath();ctx.rect(x,y,225,306);ctx.clip();
     ctx.drawImage(src,(src.width-cropW)*.5,src.height*.169,cropW,cropH,x+(225-imageW)/2,y+2,imageW,295);
     ctx.restore();
     box(x,y+274,225,32,i===4?color:'#1b272e');
     text(x+112,y+298,step+(i===4?'   BASE':' '),21,i===4?bg:white,700,'center');
   }
   buttons[4].click()
 }
 text(40,h-28,'Full detail   /   Rest pose   /   Opposite group held at 05',23,dim);
 text(w-40,h-28,'Character Lab    •    Sportswear',23,color,600,'right');
 const a=document.createElement('a');a.download=sex+'-SizeChart.png';
 a.href=URL.createObjectURL(await new Promise(f=>paper.toBlob(f)));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}"""

def run(page):
    page.set_default_timeout(100000)
    page.on('pageerror',lambda exc:errors.append(str(exc)[:300]))
    page.on('request',lambda r:errors.append('External request') if r.url.startswith(('https:','http:')) else None)
    page.goto(source.as_uri())
    def ready():
        expect(page.locator('#status')).to_have_text('Ready',timeout=95000)
    def click(name):
        page.get_by_role('button',name=name,exact=True).click()
    def save(name):
        page.locator('#name').fill(name)
        with page.expect_download() as dl:click('Save preset')
        dest=out/(name+'.hcc')
        dl.value.save_as(dest)
        return dest.read_bytes()
    def load(data):
        page.locator('#file').set_input_files(dict(name='matrix.hcc',mimeType='text/plain',buffer=data))
        ready()
    def set_step(region,n):
        page.locator('#chart-'+region+' input').fill(str(n));ready()
    def steps(upper,lower):
        expect(page.locator('.chart output')).to_have_text([upper,lower])
    ready();page.locator('#reset').click();click('Size chart');ready()
    for sex in ['Male','Female']:
        click(sex);ready();click('Reset all');ready();steps('05','05')
        expect(page.locator('#category')).to_have_text('Size chart')
        click('View '+sex.lower()+' reference')
        assert page.locator('#chartRef img').evaluate('async img=>{await img.decode();return img.naturalWidth>1000}')
        click('Close')
        page.locator('#display summary').click()
        for i,n in enumerate(lod[sex]['visible']['OutfitSport']):
            page.locator('#lod').select_option(str(i))
            expect(page.locator('#level')).to_have_text(str(i))
            assert int(page.locator('#triangleCount').inner_text().split()[0].replace(',',''))==n
        page.locator('#lod').select_option('auto')
        page.locator('#display summary').click()
        expect(page.locator('#level')).to_have_text('0')
        with page.expect_download(timeout=180000) as shot:page.evaluate(atlas,sex)
        shot.value.save_as(out/(sex+'-SizeChart.png'))
        steps('05','05')
        set_step('chest',20);set_step('pelvis',13);steps('20','13')
        click('Undo');steps('20','05');click('Redo');steps('20','13')
        data=save(sex+'-Chart')
        assert b'Outfit OutfitSport\n' in data
        spec=json.loads((ROOT/'SourceArt'/('MaleMatrix.json' if sex=='Male' else 'Matrix.json')).read_text())
        for key,n in [('chest',20),('pelvis',13)]:
            for k,v in zip(spec[key]['keys'],spec[key]['steps'][n-1]):
                assert (k+' '+struct.pack('>f',v/100).hex()+'\n').encode() in data,k
        click('Reset');steps('05','05');load(data);steps('20','13')
        assert save(sex+'-Chart')==data
        click('Body');page.locator('#rBreastSize').fill('0.11');click('Size chart');steps('Custom','13')
        click('Armor');click('Equip full set');click('Walk')
        page.locator('#display summary').click()
        page.locator('#cloth').uncheck();page.locator('#cloth').check()
        page.locator('#display summary').click();click('Rest')
        click('Size chart');click('Show sportswear only');steps('Custom','13')
        click('Reset all');ready()
        plain=save(sex+'-Extreme')
        body={k for k,v in json.loads((ROOT/'SourceArt/Catalog.json').read_text())['morphs'].items() if v=='Body' and k!='Stature'}
        extreme=b''.join(line.split()[0]+b' bf800000\n' if line.split()[0].decode() in body else line for line in plain.splitlines(True))
        load(extreme)
        expect(page.locator('#guardBadge')).to_be_visible()
        assert save(sex+'-Extreme')==extreme
        page.locator('#display summary').click()
        page.locator('#guard').uncheck();expect(page.locator('#guardBadge')).to_be_hidden()
        page.locator('#guard').check();expect(page.locator('#guardBadge')).to_be_visible()
        page.locator('#display summary').click()
        click('Reset all');ready();steps('05','05')
        print('PASS',sex,'reference, sportswear, LOD counts, all 40 renders, undo/redo, HCC fields and byte round trip, custom state, armor, cape toggle, guard on/off and unchanged input bytes',flush=True)
    assert not errors,errors
    print('PASS zero external requests or uncaught browser errors')

with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=sys.argv[3] if len(sys.argv)>3 else None,
        args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl'])
    try:
        run(browser.new_page(viewport={'width':1120,'height':860},accept_downloads=True))
    finally:
        browser.close()
