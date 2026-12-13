"""From the project root, run with the built HTML, an empty output directory and optional Chromium path."""
import json
import math
import struct
import sys
import zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

def check_glb(path, clips):
    raw=path.read_bytes()
    magic,version,length,size,kind=struct.unpack_from('<5I',raw)
    assert (magic,version,length,kind)==(0x46546c67,2,len(raw),0x4e4f534a)
    data=json.loads(raw[20:20+size])
    assert len(data['skins'])==1 and len(data['images'])>=4
    assert all('bufferView' in img for img in data['images'])
    assert all(node.get('skin')==0 for node in data['nodes'] if 'mesh' in node)
    name=lambda i:data['nodes'][i]['name']
    names=[name(i) for i in data['skins'][0]['joints']]
    assert len(set(names))==len(names)>=163
    assert 'root' in names and 'head' in names
    assert not data.get('cameras')
    assert len(data.get('animations',[]))==(2 if clips else 0)
    for clip in data.get('animations',[]):
        tracks={name(ch['target']['node']) for ch in clip['channels']}
        assert {'root','CL_Wing_L_03','CL_Tail_00_00'}<=tracks,clip['name']
        assert tracks<=set(names)
    tri=0
    for mesh in data['meshes']:
        for p in mesh['primitives']:
            assert {'POSITION','JOINTS_0','WEIGHTS_0','NORMAL'}<=set(p['attributes'])
            assert set(p['attributes'])<={'POSITION','JOINTS_0','WEIGHTS_0','NORMAL','TEXCOORD_0','COLOR_0'}
            tri+=data['accessors'][p['indices']]['count']//3
    assert tri>15000
    print(path.name,len(names),'bones,',tri,'triangles,',len(data['images']),'embedded images')

if __name__=='__main__':
    out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=sys.argv[3] if len(sys.argv)>3 else None,
          args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-webgl'])
        pg=b.new_page(viewport={'width':990,'height':650},accept_downloads=True)
        errors=[]
        def report(error):
            print(str(error)[:400]);errors.append(str(error)[:400])
        pg.on('console',lambda m:report(m.text) if m.type=='error' else None)
        pg.on('pageerror',report)
        pg.on('request',lambda r:report(r.url) if r.url.startswith(('http:','https:')) else None)
        pg.goto(Path(sys.argv[1]).resolve().as_uri(),timeout=120000)
        def ready():expect(pg.locator('#status')).to_have_text('Ready',timeout=120000)
        def click(css):pg.locator(css).first.evaluate('e=>e.click()')
        def load(sample):
            pg.locator('#file').set_input_files(str(Path('Examples')/sample))
            pg.wait_for_timeout(200);ready()
        def download(mode):
            print('Exporting',mode,flush=True); click('#export')
            pg.locator('#exportTarget').select_option(mode)
            with pg.expect_download(timeout=120000) as d:pg.locator('#exportGo').click(timeout=120000)
            path=out/d.value.suggested_filename
            d.value.save_as(path)
            click('#exportCancel')
            assert not errors,errors
            return path
        print('Waiting for the editor',flush=True); ready();print('Editor ready',flush=True)
        load('Styles/Female_01.hcc');print('Loaded',flush=True)
        pg.locator('#menu button',has_text='Tails').first.evaluate('b=>b.click()')
        click('[data-vault="TL-03"]');ready()
        pg.locator('#menu button',has_text='Wings').first.evaluate('b=>b.click()')
        pg.locator('#wingspan').evaluate('e=>{e.value=85;e.dispatchEvent(new Event("input"));e.dispatchEvent(new Event("change"))}')
        ready()
        click('#angles :first-child')
        pg.locator('#name').fill('Aeriel')
        with pg.expect_download(timeout=90000) as item:click('#save')
        item.value.save_as(out/item.value.suggested_filename)
        z=download('unreal')
        with zipfile.ZipFile(z) as kit:
            assert kit.testzip() is None
            assert {'convert_character.py','Convert.cmd','CL_Aeriel_Unreal.glb','Read Me.txt'}==set(kit.namelist())
            kit.extractall(out)
        z.unlink()
        check_glb(out/'CL_Aeriel_Unreal.glb',True)
        obj=download('mixamo')
        rows=obj.read_text().splitlines()
        xyz=[list(map(float,r.split()[1:])) for r in rows if r.startswith('v ')]
        assert len(xyz)>10000 and all(math.isfinite(v) for point in xyz for v in point)
        assert len([r for r in rows if r.startswith('o ')])==1
        width=max(p[0] for p in xyz)-min(p[0] for p in xyz)
        height=max(p[1] for p in xyz)-min(p[1] for p in xyz)
        assert .85<width/height<1.3,(width,height)
        print('Mixamo OBJ',len(xyz),'vertices, width / height',width/height)
        click('#motion :first-child')
        load('Vault/ARM-03-Male.hcc')
        pg.locator('#name').fill('Armor')
        click('#export');click('#exportClips');click('#exportCancel')
        check_glb(download('godot'),False)
        b.close()
        print('PASS offline export of fitted characters, kit ZIP, rigging, clip switch, T pose and profile changes')
