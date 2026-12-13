"""Usage: python Tests/Preview.py <standalone HTML> <output dir> [chromium executable]"""
from playwright.sync_api import sync_playwright,expect
import sys
from pathlib import Path
src=Path(sys.argv[1]).resolve();out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
failures=[]
body=('BodyMass BellySize WaistSize ChestSize HipSize ShoulderWidth Muscle UpperArmSize '
      'ForearmSize ThighSize CalfSize NeckSize Glutes Stature HandSize FingerLength FootSize '
      'ToeLength HeadSize NeckLength TorsoLength UpperArmLength ForearmLength ThighLength '
      'ShinLength WristSize AnkleSize BreastSize EyeScale NoseScale MouthScale EarScale').split()
chest=('BreastSize BreastCleavage BreastSpacing BreastWidth BreastHeight BreastProjection BreastLift '
       'BreastUpper BreastLower BreastRoundness BreastAngle BreastBalance BreastLevel').split()
rear=('Glutes GluteCrease GluteSpacing GluteWidth GluteHeight GluteProjection GluteLift '
      'GluteUpper GluteLower GluteRoundness GluteAngle GluteBalance GluteLevel').split()
new_controls=chest[1:]+rear[1:]
assert len(set(body+chest+rear))==56 and len(new_controls)==24

def legacy_preset():
    ids=('BuildHeavy BuildLean CalfSize CheekVolume Cheekbones ChestSize ChinCleft ChinHeight '
         'ChinProjection ChinWidth EarAngle EarLobe EarSize HipSize LowerLip MouthWidth Muscle '
         'NeckSize NoseBridge NoseLength NoseProjection NoseTipUp NoseWidth NostrilWidth '
         'Philtrum TempleWidth ThighSize UpperArmSize UpperLip WaistSize').split()
    fields=['HCC 1','catalog 1','profile Male','character Legacy','seed 193','morphs 30']
    values={'BuildHeavy':'3e800000','BuildLean':'3f400000','WaistSize':'3f000000','EarSize':'3e800000'}
    fields+=[id+' '+values.get(id,'00000000') for id in ids]
    fields+=['materials 1','SkinTone 3f000000','equipment 1','Outfit OutfitB','end','']
    return '\n'.join(fields).encode('ascii')

with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=sys.argv[3] if len(sys.argv)>3 else None,
            args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-webgl'])
    page=browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
    page.on('pageerror',lambda e: failures.append(str(e)[:500]))
    page.on('console',lambda e: print(e.type,e.text[:250]) if e.type in ('error','warning') else None)
    page.on('request',lambda r: failures.append('Unexpected external request') if r.url.startswith(('https:','http:')) else None)
    page.goto(src.as_uri(),timeout=120000)
    def button(name):
        page.get_by_role('button',name=name,exact=True).click()
    def ready():
        expect(page.locator('#status')).to_have_text('Ready',timeout=65000)
        page.wait_for_timeout(500)
    def capture(name):
        page.screenshot(path=str(out/(name+'.png')))
    def load_bytes(data):
        page.locator('#file').set_input_files({'name':'input.hcc','mimeType':'text/plain','buffer':data})
    def check_parts(ids):
        # Compare each extreme to neutral and to its opposite in the rendered canvas.
        changes=page.evaluate("""async ids=>{
            const src=document.querySelector('#stage canvas'),copy=document.createElement('canvas');
            const w=copy.width=src.width,h=copy.height=src.height;
            const ctx=copy.getContext('2d',{willReadFrequently:true});
            async function pixels(){
                await new Promise(requestAnimationFrame);
                ctx.clearRect(0,0,w,h);ctx.drawImage(src,0,0);
                return ctx.getImageData(0,0,w,h).data
            }
            function count(a,b){
                let n=0;
                for(let i=0;i<a.length;i+=4){
                    const diff=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+
                        Math.abs(a[i+2]-b[i+2])+Math.abs(a[i+3]-b[i+3]);
                    if(diff>24)n++
                }
                return n
            }
            const neutral=await pixels(),out={};
            for(const k of ids){
                const slider=document.getElementById('r'+k);
                function set(v){
                    slider.value=v;
                    for(const event of ['input','change'])slider.dispatchEvent(new Event(event))
                }
                set(-1);const small=await pixels();
                set(1);const big=await pixels();
                set(0);out[k]=[count(neutral,small),count(neutral,big),count(small,big)]
            }
            out.reset=count(neutral,await pixels());return out
        }""",ids)
        print('Pixels changed vs neutral at -1, +1 and between extremes',changes)
        assert changes.pop('reset')<16
        for name,diffs in changes.items():
            assert min(diffs)>8,(name,diffs)
    def measure():
        # Measure the actual transparent WebGL image above the platform in a fixed rest pose.
        # DOM labels and slider movement cannot change these counts.
        return page.evaluate("""async()=>{
            const src=document.querySelector('#stage canvas'),copy=document.createElement('canvas');
            const w=copy.width=src.width,h=copy.height=src.height,ctx=copy.getContext('2d');
            await new Promise(requestAnimationFrame);
            ctx.drawImage(src,0,0);
            const px=ctx.getImageData(0,0,w,h).data;
            let top=h,area=0,jade=0;
            for(let y=0;y<h*.8;y++)for(let x=0;x<w;x++){
                const i=(y*w+x)*4;
                if(px[i+3]>127){
                    top=Math.min(top,y);area++;
                    if(px[i+1]>px[i]*1.15)jade++
                }
            }
            return {top,area,jade}
        }""")
    try:
        ready()
        expect(page.locator('#category')).to_have_text('Heads')
        expect(page.locator('#family')).to_have_text('FEMALE')
        expect(page.locator('#views .sel')).to_have_text('Face')
        expect(page.locator('.portrait.chosen')).to_have_attribute('data-id','FW01')
        expect(page.locator('#headHair')).to_have_text('+ Hair')
        page.locator('#reset').click()
        button('Size chart')
        ready()
        expect(page.locator('#category')).to_have_text('Size chart')
        button('Wardrobe')
        expect(page.locator('.choice.sel').first).to_have_text('Sports bra + biker shorts')
        expect(page.locator('.choice.sel').last).to_have_text('Swept crop')
        button('Daywear  /  Jade')
        button('Body')
        ready()
        print('Initial screen')
        capture('Studio')
        expect(page.locator('#motion .sel')).to_have_text('Rest')
        button('Front')
        assert sorted(page.locator('#controls input').evaluate_all(
            'els=>els.map(e=>[e.id,e.min,e.max,e.value])'))==sorted([['r'+k,'-1','1','0'] for k in body])
        base=measure();capture('Rest')
        mass=page.locator('#rBodyMass')
        mass.fill('-1');lean=measure();capture('Lean')
        button('Undo')
        expect(mass).to_have_value('0')
        button('Redo')
        expect(mass).to_have_value('-1')
        mass.fill('1');heavy=measure();capture('Heavy')
        print('Female front rest, pixel counts above the platform',lean,base,heavy)
        for metric in ['area','jade']:
            assert lean[metric]<base[metric]*.97 and heavy[metric]>base[metric]*1.03,metric
        button('Reset Body mass')
        button('Jump to Arms')
        expect(page.locator('#rUpperArmSize')).to_be_focused()
        button('Jump to Build')
        height=page.locator('#rStature')
        height.fill('-1');short=measure();capture('Short')
        height.fill('1');tall=measure();capture('Tall')
        assert 60<tall['top']<base['top']-12 and short['top']>base['top']+80,(tall,base,short)
        height.fill('0')
        check_parts(['HeadSize','HandSize','FingerLength','FootSize','UpperArmLength','TorsoLength','ShinLength'])
        button('Side')
        check_parts(['Glutes','BreastSize','ToeLength'])
        button('Breasts')
        expect(page.locator('#neckline')).to_be_visible()
        expect(page.locator('#views .sel')).to_have_text('Chest')
        ranges=page.locator('#controls input')
        assert sorted(ranges.evaluate_all('els=>els.map(e=>[e.id,e.min,e.max,e.value])'))==sorted(
            [['r'+k,'-1','1','0'] for k in chest])
        button('Front')
        assert measure()['area']>base['area']*2
        capture('Breasts')
        check_parts([k for k in chest if k!='BreastProjection'])
        button('Side')
        expect(page.locator('#views .sel')).to_have_text('Chest')
        assert measure()['area']>base['area']*2
        check_parts(['BreastProjection'])
        page.locator('#rBreastSize').fill('0.75')
        page.locator('#rBreastCleavage').fill('0.9')
        page.locator('#rBreastSpacing').fill('-0.4')
        capture('ChestSide')
        button('Front');capture('ChestFront')
        button('Body')
        expect(page.locator('#rBreastSize')).to_have_value('0.75')
        page.locator('#search').fill('cleavage')
        expect(ranges).to_have_count(1)
        expect(page.locator('#views .sel')).to_have_text('Chest')
        cleavage=page.locator('#rBreastCleavage')
        expect(cleavage).to_have_value('0.9')
        button('Reset Cleavage')
        expect(cleavage).to_have_value('0')
        button('Undo')
        expect(cleavage).to_have_value('0.9')
        button('Redo')
        expect(cleavage).to_have_value('0')
        page.locator('#search').fill('breasts')
        expect(ranges).to_have_count(len(chest))
        button('Breasts')
        button('Reset')
        assert ranges.evaluate_all('els=>els.every(e=>e.value==="0")')
        expect(page.locator('#fit')).to_have_value('Average')
        button('Rear')
        expect(page.locator('#views .sel')).to_have_text('Rear view')
        assert sorted(ranges.evaluate_all('els=>els.map(e=>[e.id,e.min,e.max,e.value])'))==sorted(
            [['r'+k,'-1','1','0'] for k in rear])
        assert measure()['area']>base['area']*2
        capture('Rear')
        check_parts([k for k in rear if k!='GluteProjection'])
        button('Side')
        expect(page.locator('#views .sel')).to_have_text('Rear view')
        check_parts(['GluteProjection'])
        page.locator('#rGlutes').fill('0.65')
        page.locator('#rGluteSpacing').fill('-0.55')
        button('Back');capture('RearBack')
        button('Body')
        expect(page.locator('#rGlutes')).to_have_value('0.65')
        page.locator('#search').fill('rear spacing')
        expect(ranges).to_have_count(1)
        expect(page.locator('#views .sel')).to_have_text('Rear view')
        expect(page.locator('#rGluteSpacing')).to_have_value('-0.55')
        button('Rear');button('Reset')
        assert ranges.evaluate_all('els=>els.every(e=>e.value==="0")')
        button('Full body')
        expect(page.locator('#views .sel')).to_have_text('Full body')
        button('Body')
        button('Front')
        page.locator('#rWaistSize').fill('-0.75')
        page.locator('#rHipSize').fill('0.8')
        expect(page.locator('#rWaistSize')).to_have_value('-0.75')
        expect(page.locator('#fit')).to_have_value('Custom')
        page.select_option('#fit','Athletic')
        expect(height).to_have_value('0')
        expect(page.locator('#rMuscle')).to_have_value('0.48')
        button('Side')
        with page.expect_download() as shot:
            button('Save image')
        shot.value.save_as(out/'Portrait_Hero.png')
        assert (out/'Portrait_Hero.png').read_bytes().startswith(b'\x89PNG')
        button('Front')
        button('Face details')
        expect(page.locator('#rBeauty')).to_have_count(0)
        eye=page.locator('#rEyeScale')
        eye.fill('0.12')
        expect(eye.locator('..').locator('output')).to_have_text('+12')
        eye.press('ArrowLeft')
        expect(eye).to_have_value('0.11')
        button('Reset Eyes')
        expect(eye).to_have_value('0')
        check_parts(['EyeScale','NoseScale','EarScale','MouthScale'])
        button('Advanced')
        page.locator('#rChinWidth').fill('0.65')
        button('Expression')
        page.locator('#rSmile').fill('0.54')
        capture('Face')
        button('Male'); ready()
        button('Pectorals')
        expect(page.locator('#category')).to_have_text('Pectorals')
        expect(page.locator('#neckline')).to_be_hidden()
        expect(page.get_by_role('slider',name='Center definition')).to_be_visible()
        button('Front')
        check_parts(['BreastCleavage','BreastBalance','BreastLevel'])
        button('Rear')
        check_parts(['GluteCrease','GluteBalance','GluteLevel'])
        button('Face details')
        check_parts(['EyeScale','NoseScale','EarScale','MouthScale'])
        button('Wardrobe'); button('Trail leather  /  Oxblood')
        button('Walk');ready()
        capture('Trail')
        button('Skin')
        page.locator('#rSkinTone').fill('0.72')
        button('Lock Skin Tone for randomization')
        button('Randomize')
        expect(page.locator('#rSkinTone')).to_have_value('0.72')
        button('Compare'); expect(page.locator('#family')).to_have_text('FEMALE')
        button('Compare');expect(page.locator('#family')).to_have_text('MALE')
        page.locator('#name').fill('Travel')
        with page.expect_download() as handle:
            button('Save preset')
        handle.value.save_as(out/'Look_Travel.hcc')
        travel=(out/'Look_Travel.hcc').read_bytes()
        assert b'HCC 2\ncatalog 5\n' in travel and b'morphs 76\n' in travel and b'Beauty ' not in travel
        for k in new_controls:
            assert k.encode()+b' ' in travel and k.encode()+b' 00000000' not in travel
        button('Reset all');button('Female')
        page.locator('#file').set_input_files(out/'Look_Travel.hcc');ready()
        expect(page.locator('#family')).to_have_text('MALE')
        expect(page.locator('#rSkinTone')).to_have_value('0.72')
        load_bytes(b'HCC 1\nxyz')
        expect(page.locator('#status')).to_contain_text('Incompatible')
        expect(page.locator('#rSkinTone')).to_have_value('0.72')
        button('Body')
        legacy=legacy_preset()
        load_bytes(legacy)
        expect(page.locator('#name')).to_have_value('Legacy')
        expect(page.locator('#seed')).to_have_value('193')
        expect(mass).to_have_value('-0.5')
        expect(page.locator('#rWaistSize')).to_have_value('0.5')
        expect(page.locator('#rBellySize')).to_have_value('0')
        with page.expect_download() as handle:
            button('Save preset')
        handle.value.save_as(out/'Look_Legacy.hcc')
        migrated=(out/'Look_Legacy.hcc').read_bytes()
        assert migrated.startswith(b'HCC 2\ncatalog 5\nprofile Male\ncharacter Legacy\nseed 193\nmorphs 76\n')
        assert b'BodyMass bf000000\n' in migrated and b'EarSize 3e800000\n' in migrated
        assert all(k.encode()+b' 00000000\n' in migrated for k in new_controls+['BreastSize','Glutes'])
        assert migrated.endswith(b'SkinTone 3f000000\nequipment 1\nOutfit OutfitB\nshader Realistic\ndefaults 1\ntweaks 0\ncolors 0\nend\n')
        sizing=Path(__file__).with_name('Sizing_Travel.hcc').read_bytes()
        v3=Path(__file__).with_name('Look_Travel.hcc').read_bytes()
        assert b'Beauty beae203a\n' in v3
        for bad in (legacy.replace(b'BuildLean 3f400000',b'BuildLean bf400000'),
                    legacy.replace(b'BuildHeavy 3e800000',b'BuildHeavy 80000000'),
                    legacy.replace(b'equipment 1',b'equipment 2'),legacy+b'junk',
                    sizing.replace(b'morphs 52',b'morphs 77'),
                    sizing.replace(b'BreastSize be1f8c7c',b'BreastSize bf800001'),
                    v3.replace(b'Beauty beae203a',b'Beauty bf800001'),
                    v3.replace(b'catalog 3',b'catalog 4'),
                    v3.replace(b'equipment 2\n',b'equipment 3\nFace MW01\n'),
                    migrated.replace(b'equipment 1\n',b'equipment 2\nFace FW01\n'),
                    migrated.replace(b'BreastSpacing 00000000',b'BreastSpacing 80000000'),
                    migrated.replace(b'BodyMass bf000000',b'BodyMass bf800001'),
                    migrated.replace(b'EarSize 3e800000',b'EarSize be800000')):
            page.locator('#status').evaluate("el=>el.textContent='Checking'")
            load_bytes(bad)
            expect(page.locator('#status')).to_contain_text('Incompatible')
            expect(mass).to_have_value('-0.5')
        load_bytes(sizing)
        expect(page.locator('#name')).to_have_value('Travel')
        button('Pectorals')
        expect(page.locator('#rBreastSize')).to_have_value('-0.16')
        assert ranges.evaluate_all('els=>els.filter(e=>e.id!=="rBreastSize").every(e=>e.value==="0")')
        with page.expect_download() as handle:
            button('Save preset')
        handle.value.save_as(out/'Look_Sizing.hcc')
        migrated=(out/'Look_Sizing.hcc').read_bytes()
        fields=sizing.splitlines(keepends=True)
        fields[0]=b'HCC 2\n';fields[1]=b'catalog 5\n';fields[-1]=b'shader Realistic\ndefaults 1\ntweaks 0\ncolors 0\nend\n';fields[5]=b'morphs 76\n'
        fields[6:58]=sorted(fields[6:58]+[k.encode()+b' 00000000\n' for k in new_controls])
        assert migrated==b''.join(fields)
        load_bytes(v3)
        ready()
        with page.expect_download() as handle:
            button('Save preset')
        handle.value.save_as(out/'Look_Catalog3.hcc')
        expected=v3.replace(b'HCC 1\ncatalog 3\n',b'HCC 2\ncatalog 5\n').replace(b'end\n',fields[-1]).replace(b'morphs 77\n',b'morphs 76\n')
        assert (out/'Look_Catalog3.hcc').read_bytes()==expected.replace(b'Beauty beae203a\n',b'')
        button('Body')
        for preset in sorted((Path(__file__).resolve().parents[1]/'Presets').glob('*.hcc')):
            page.locator('#file').set_input_files(preset)
            expect(page.locator('#name')).to_have_value(preset.stem)
        button('Isometric');button('Mesh')
        page.set_viewport_size({'width':1080,'height':660});capture('Iso')
        assert not failures,failures
        print('PASS offline loading, both profiles, 56 signed ranges, lean/heavy silhouette and clothing, head gallery startup, face details, hand, feet, limb lengths, breast and pectoral controls, chest and rear framing, search, rear controls, height, undo/redo, expressions, wardrobe, animation selector, lock + seed, compare, save/load, catalog 1–3 migration, malformed files, resize, wireframe')
    finally:
        print(failures); browser.close()
