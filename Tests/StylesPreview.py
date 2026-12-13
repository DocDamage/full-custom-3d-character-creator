"""Verify all 180 style cards in the offline WebGL editor and save three contact sheets.

python Tests/StylesPreview.py CharacterLab.html output-directory [chromium] [--sample]
Requires Python Playwright with a WebGL 2 capable Chromium browser.
"""
import argparse
import base64
import time
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('html', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('chromium', nargs='?')
parser.add_argument('--sample', action='store_true', help='Check two cards per slot and profile for a quick smoke test')
args = parser.parse_args()
args.output.mkdir(exist_ok=True, parents=True)
start = time.monotonic()
errors = []
seen = {}
slots = {'Hairstyles': 'Hair', 'Capes': 'Cape', 'Wings': 'Wings'}

# Read only rendered pixels for both the checks and the gallery. The small
# readback also locates transparent margins outside each silhouette.
setup = r"""([slot,title,sample])=>{
  const styles=labCatalog.styles.items.filter(d=>d.slot===slot);
  const hair=slot==='Hair', wings=slot==='Wings';
  const width=wings?260:208, height=wings?174:217;
  const gap=8, pad=22, footer=48, top=77, pitch=height+gap+footer;
  const cols=sample?2:10, rows=sample?2:6;
  const poster=document.createElement('canvas');
  poster.width=2*pad+cols*(width+gap)-gap;poster.height=top+rows*pitch+pad-gap;
  const ctx=poster.getContext('2d');
  ctx.fillStyle='#0d151d';ctx.fillRect(0,0,poster.width,poster.height);
  ctx.font='bold 26px Arial';ctx.fillStyle='#f4f6fa';
  ctx.fillText(sample?title:'Character Lab    /    '+title,pad,45);
  ctx.textAlign='right';ctx.font='bold 14px Arial';ctx.fillStyle='#99daca';
  ctx.fillText((sample?'4':'60')+' STYLES     •     '+(hair?'FRONT':'BACK')+' VIEW',poster.width-pad,43);
  ctx.textAlign='left';ctx.imageSmoothingQuality='high';
  window.stylePoster=poster;
  const probe=document.createElement('canvas'),size=144;
  probe.width=probe.height=size;
  const read=probe.getContext('2d',{willReadFrequently:true});
  const frame=()=>new Promise(done=>requestAnimationFrame(done));
  const capture=async()=>{
    await frame();await frame();
    const src=document.querySelector('#stage canvas');
    read.clearRect(0,0,size,size);
    read.drawImage(src,0,0,size,size);
    const data=read.getImageData(0,0,size,size).data;
    let hash=2166136261,solid=0,left=size,right=0,upper=size,lower=0;
    for(let n=0;n<data.length;++n){
      hash=Math.imul(hash^data[n],16777619)>>>0;
      if(n%4===3&&data[n]>45){
        const x=(n>>2)%size,y=Math.floor((n>>2)/size);
        left=Math.min(x,left);right=Math.max(x,right);
        upper=Math.min(y,upper);lower=Math.max(y,lower);solid++;
      }
    }
    if(solid<120||right-left<8||lower-upper<18)throw Error(slot+' has an empty WebGL frame');
    return {hash,src,bw:(right-left+1)*src.width/size,bh:(lower-upper+1)*src.height/size,
      cy:(upper+lower+1)*.5*src.height/size,upper:upper*src.height/size};
  };
  window.resetStyleTest=async()=>{
    document.getElementById('resetCat').click();
    window.emptyStyleHash=(await capture()).hash;
    if(document.querySelector('.styleCard[aria-pressed=true]'))throw Error('Style reset failed');
  };
  window.renderStyleBatch=async([profile,first,last])=>{
    const results=[];
    for(let n=first;n<last;n++){
      const d=styles[n],id=d.code,sel='.styleCard[data-style="'+id+'"]';
      document.querySelector(sel).click();
      const {hash,src,bw,bh,cy,upper}=await capture();
      if(document.querySelector(sel)?.getAttribute('aria-pressed')!=='true'||
        document.querySelector('#status').textContent!=='Ready'||
        document.querySelector('#family').textContent!==profile.toUpperCase())
        throw Error('Selection failed for '+id);
      if(hash===window.emptyStyleHash)throw Error('Unchanged viewport for '+id);
      results.push([id,hash]);
      const i=sample?Math.floor(n/30)*2+n%30:n;
      const x=pad+(i%cols)*(width+gap),y=top+Math.floor(i/cols)*pitch;
      const grad=ctx.createRadialGradient(x+width*.5,y+height*.4,0,x+width*.5,y+height*.4,.72*width);
      grad.addColorStop(0,'#667984');grad.addColorStop(1,'#26343f');
      ctx.fillStyle=grad;ctx.fillRect(x,y,width,height);
      const scale=hair?height/(src.height*.544):Math.min(width/(bw*1.08),height/(bh*1.08));
      const center=hair?upper+height*.438/scale:cy;
      ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();
      ctx.drawImage(src,x+width*.5-src.width*scale*.5,y+height*.5-center*scale,src.width*scale,src.height*scale);
      ctx.restore();
      ctx.fillStyle='#1a2631';ctx.fillRect(x,y+height,width,footer);
      ctx.font='bold 14px Arial';ctx.fillStyle='#a8e4d4';ctx.fillText(id,x+9,y+height+18);
      ctx.textAlign='right';ctx.font='12px Arial';ctx.fillStyle='#9cb3c0';
      ctx.fillText(profile,x+width-9,y+height+18);
      ctx.textAlign='left';ctx.font='14px Arial';ctx.fillStyle='#f3f6fa';
      ctx.fillText(d.name,x+9,y+height+38,width-18);
    }
    return results;
  };
}"""

with sync_playwright() as pl:
    browser = pl.chromium.launch(executable_path=args.chromium, args=[
        '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--enable-webgl'])
    page = browser.new_page(viewport={'width': 1080, 'height': 696})
    page.on('pageerror', lambda e: errors.append(str(e)[:500]))
    page.on('console', lambda m: errors.append(m.text[:500]) if m.type == 'error' else None)
    page.on('request', lambda r: errors.append('External request '+r.url[:128])
            if r.url.startswith(('http:', 'https:')) else None)
    page.goto(args.html.resolve().as_uri(), timeout=120000)
    def ready():
        expect(page.locator('#status')).to_have_text('Ready', timeout=90000)
    ready()
    print(f'Loaded in {time.monotonic()-start:.1f}s', flush=True)
    for category, slot in slots.items():
        page.evaluate(setup, [slot, category, args.sample])
        for offset, profile in [(0, 'Female'), (30, 'Male')]:
            page.locator('#profiles').get_by_role('button', name=profile, exact=True).click()
            ready()
            page.locator('#menu').get_by_role('button', name=category, exact=True).click()
            expect(page.locator('.styleCard')).to_have_count(60)
            page.evaluate('resetStyleTest()')
            stop = offset + (2 if args.sample else 30)
            for first in range(offset, stop, 10):
                result = page.evaluate('renderStyleBatch', [profile, first, min(first + 10, stop)])
                for code, digest in result:
                    if digest in seen:
                        raise AssertionError(f'{code} and {seen[digest]} have identical frames')
                    seen[digest] = code
                print(f'{len(seen):3d} frames  {slot}  {profile}  {time.monotonic()-start:.1f}s', flush=True)
                if errors:
                    raise AssertionError(errors)
            page.evaluate('resetStyleTest()')
        raw = page.evaluate("stylePoster.toDataURL('image/png').split(',')[1]")
        name = ('Sample' if args.sample else 'All') + slot + '.png'
        (args.output / name).write_bytes(base64.b64decode(raw))
    browser.close()
if errors or len(seen) != (12 if args.sample else 180):
    raise AssertionError((errors, len(seen)))
print(f'PASS  {len(seen)} distinct WebGL frames, both body profiles, all three slots, no network requests.')
