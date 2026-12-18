"""Sample every catalogue cut in its authored head-local coordinate system."""
from pathlib import Path
import json
import struct
from html import escape
import numpy as np
from geometry import coverage

ROOT=Path(__file__).resolve().parents[2]


def inspect(code):
    data=(ROOT/f'Content/Styles/{code}.glb').read_bytes()
    length=struct.unpack_from('<I',data,12)[0]
    g=json.loads(data[20:20+length])
    def read(index):
        a=g['accessors'][index]
        v=g['bufferViews'][a['bufferView']]
        assert 'byteStride' not in v
        size={'VEC3':3,'SCALAR':1}[a['type']]
        dtype={5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]
        return np.frombuffer(data,dtype,count=a['count']*size,
              offset=28+length+v.get('byteOffset',0)+a.get('byteOffset',0))
    vertices,faces=[],[]
    for m in g['meshes']:
        for p in m['primitives']:
            faces.append(read(p['indices']).astype(np.int64)+sum(len(x)//3 for x in vertices))
            vertices.append(read(p['attributes']['POSITION']))
    return coverage(dict(positions=np.concatenate(vertices),indices=np.concatenate(faces)))


def review(items, results):
    """Show the sampled directions, including the nape and intentional fades."""
    cards=[]
    flagged=sum(bool(r['uncovered']) for r in results.values())
    for item in sorted((i for i in items if i['code'] in results),
                       key=lambda i:(-results[i['code']]['uncovered'],i['code'])):
        code=item['code']
        row=results[code]
        gaps={tuple(pair) for pair in row['gaps']}
        count=len(gaps)
        assert count==row['uncovered'] and row['samples']==154
        dots=[]
        # A rear view places negative X on the left. Each column is one azimuth.
        for x,a in enumerate(range(245,114,-10)):
            for y,b in enumerate(range(10,111,10)):
                missed=(a,b) in gaps
                desc=f"{a}° azimuth · {b}° from crown · "+('review' if missed else 'covered')
                dots.append(f'<circle cx="{8+x*14}" cy="{8+y*13}" r="{5 if missed else 3.5}" '
                            f'class="{"miss" if missed else "hit"}"><title>{desc}</title></circle>')
        label=escape(item['name'])
        cards.append(f"""<article data-review="{int(count>0)}">
<div><span>{escape(code)}</span><strong>{count} / 154</strong></div>
<h2>{label}</h2>
<svg role="img" aria-label="{label}, {count} missed rays" viewBox="0 0 198 146">
{''.join(dots)}</svg>
<small>−X <b>Nape</b> +X</small>
</article>""")
    return """<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Rear scalp · Character Lab</title>
<style>
*{box-sizing:border-box}body{padding:3vw;margin:auto;max-width:1500px;background:#111922;color:#edf2f6;font:16px/1.45 system-ui}
header{max-width:780px}h1{font-size:clamp(30px,4vw,50px);letter-spacing:-.04em;margin:4px 0}
header span,article span{font:600 13px monospace;letter-spacing:.06em;color:#9bdbd3}p,small{color:#b4c8d4}
label{display:inline-flex;gap:10px;align-items:center;cursor:pointer;margin-bottom:1.4em}
input{accent-color:#9bdbd3;width:18px;height:18px}
main{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(245px,1fr))}
article{padding:18px 20px;border:1px solid #304357;border-radius:12px;background:#192635}
div,small{display:flex;align-items:center;justify-content:space-between}
h2{margin:8px 0;font-size:17px;min-height:3em}svg{width:100%}.miss{fill:#ffae6a}.hit{fill:#538984}
strong{font-size:14px;color:#adc1ce}[data-review="1"] strong,em{color:#ffae6a;font-style:normal}
body:has(input:checked) article[data-review="0"]{display:none}
</style><body><header><span>CHARACTER LAB &nbsp; / &nbsp; HAIR</span><h1>Rear scalp coverage</h1>
<p>Each map runs from crown to nape. Teal dots hit hair 68–240 mm from the local origin.
<em>Orange dots</em> missed that range. Check those angles in Fit review → Rear scalp.
Short styles and fades can leave skin visible by design. These samples use the original cut before fitting to a head.</p>
</header>""" + f'<label><input type="checkbox" checked>Show only the {flagged} of {len(cards)} cuts with missed rays</label><main>' + ''.join(cards) + '</main></body></html>'


if __name__=='__main__':
    items=json.loads((ROOT/'SourceArt/Styles.json').read_text(encoding='utf8'))['items']
    results={i['code']:inspect(i['code']) for i in items if i['slot']=='Hair'}
    path=ROOT/'Saved/CharacterLab/RearScalp.json'
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(results,indent=2))
    path.with_suffix('.html').write_text(review(items,results),encoding='utf8')
    print(path,len(results),'cuts. Review',[(k,v['uncovered']) for k,v in results.items() if v['uncovered']])
