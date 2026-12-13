"""Build an offline, self-contained geometry & preset inspection tool after pack.py."""
import sys, subprocess, base64, json
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[1]
src=Path(sys.argv[1]).resolve()
dest=Path(sys.argv[2]).resolve()
dest.parent.mkdir(exist_ok=True,parents=True)
subprocess.run(
    ['node','-e',"""require("esbuild").buildSync({entryPoints:["app.js"],loader:{".py":"text",".cmd":"text"},bundle:true,minify:true,
    legalComments:"none",outfile:process.argv[1]})""",str(src/'studio.js')],cwd=here,check=True)
cat=json.loads((root/'SourceArt/Catalog.json').read_text())
cat['heads']=json.loads((root/'SourceArt/Heads.json').read_text(encoding='utf8'))
cat['styles']=json.loads((root/'SourceArt/Styles.json').read_text(encoding='utf8'))
cat['vault']=[d for name in ['Forge','Formal','Beasts','Props'] for d in json.loads((root/'SourceArt'/(name+'.json')).read_text(encoding='utf8'))]
vaultSheets={f.stem:'data:image/webp;base64,'+base64.b64encode(f.read_bytes()).decode() for f in sorted((root/'SourceArt/Vault').glob('*.webp'))}
assert len(cat['vault'])==246 and set(vaultSheets)==set(d['sheet'] for d in cat['vault'])
styleSheets={slot:[None]+['data:image/webp;base64,'+base64.b64encode((root/f'SourceArt/Styles/{stem}-{n}.webp').read_bytes()).decode() for n in range(1,7)] for slot,stem in [('Hair','hairstyles'),('Cape','capes'),('Wings','wings')]}
sheets=[None]+['data:image/webp;base64,'+base64.b64encode((root/f'SourceArt/Heads/Sheet{i}.webp').read_bytes()).decode() for i in range(1,6)]
cat['charts']={profile:json.loads((root/'SourceArt'/chart).read_text()) for profile,chart in [('Female','Matrix.json'),('Male','MaleMatrix.json')]}
lod={s:base64.b64encode((src/(s+'.lod.gz')).read_bytes()).decode() for s in cat['profiles']}
for profile,img in [('Female','WomenSizes.webp'),('Male','MenSizes.webp')]:
    cat['charts'][profile]['image']='data:image/webp;base64,'+base64.b64encode((root/'Docs'/img).read_bytes()).decode()
rec=json.loads((root/'SourceArt/Female/Dawnwarden.json').read_text())
cat['finishes']={'Dawn':rec['palette'],**rec['finishes']}
collection=json.loads((root/'SourceArt/Female/Collection.json').read_text())
cat['collectionPalette']=collection['palette']
cat['dyes']=collection['dyes']
presets={p.stem:p.read_bytes().decode('ascii') for p in (root/'Presets').glob('*.hcc')}
assert len(presets)==12
body=(here/'index.html').read_text()
data={s:base64.b64encode((src/(s+'.gz')).read_bytes()).decode() for s in cat['profiles']}
script=(src/'studio.js').read_text().replace('</script',r'<\/script')
css='\n'.join((here/name).read_text(encoding='utf8') for name in ['style.css','studio.css'])
html=body.replace('/*CSS*/',css).replace('/*LOGIC*/',script)
looks={name:(root/'Examples/Shaders'/(name+'.hcc')).read_text(encoding='ascii') for name in ['Scarlet','Aeriel','Multi']}
html=html.replace('/*DATA*/','/*DATA*/window.studioLooks='+json.dumps(looks)+';')
rd=json.loads((root/'SourceArt/ShaderStyles.json').read_text())
rd['regions']=json.loads((root/'SourceArt/ColorRegions.json').read_text())['regions']
rd['tiles']={p.stem:'data:image/webp;base64,'+base64.b64encode(p.read_bytes()).decode() for p in (root/'SourceArt/ShaderTiles').glob('*.webp')}
html=html.replace('/*DATA*/','window.renderData='+json.dumps(rd,separators=(',',':'))+';window.vaultSheets='+json.dumps(vaultSheets)+';window.styleSheets='+json.dumps(styleSheets)+';window.headSheets='+json.dumps(sheets)+';window.lodData='+json.dumps(lod)+';window.labCatalog='+json.dumps(cat)+';window.fitLibrary='+json.dumps(presets)+';window.geometry='+json.dumps(data)+';')
html=html.replace('<!--LICENSE-->','<!--\n'+(here/'node_modules/three/LICENSE').read_text()+'\nMakeHuman CC0 core + system art, https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html\n-->')
dest.write_text(html,encoding='utf-8')
print(dest.name, dest.stat().st_size,'bytes')
