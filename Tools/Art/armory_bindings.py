"""Extend the original Matrix FBX bindings with every arc of the new equipment.
Run this after forge.py. The source file and all 800 weight records stay intact.
"""
from pathlib import Path
import json,hashlib
art=Path(__file__).resolve().parents[2]/'SourceArt'
def sha(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()
def read(path):
    return json.loads(path.read_text())
source=art/'FitBindings.json'
data=read(source)
cat=read(art/'Catalog.json')
data['originalCatalogSha256']=data['catalogSha256']
data['catalogSha256']=sha(art/'Catalog.json')
data['originalBindingsSha256']=sha(source)
assert data['fitBoundsSha256']==sha(art/'FitBounds.csv')
for profile,rec in data['profiles'].items():
    folder=art/profile
    original=folder/f'SK_{profile}_Dawnwarden.blend'
    assert rec['masterSha256']==sha(original)
    chart=art/('MaleMatrix.json' if profile=='Male' else 'Matrix.json')
    assert rec['chartSha256']==sha(chart)
    collection=read(folder/'Collection.json')
    assert sha(folder/f'SK_{profile}_Collection.blend')==collection['masterSha256']
    rec['originalMasterSha256']=rec['masterSha256']
    rec['masterSha256']=collection['masterSha256']
    assert len(rec['weights'])==400
    keys={k+suffix for group in ['chest','pelvis'] for k in read(chart)[group]['keys'] for suffix in ('','Small')}
    assert not set(rec['fbx']).intersection(collection['fbx'])
    for filename,spec in collection['fbx'].items():
        rec['fbx'][filename]=dict(sha256=spec['sha256'],targets=sorted(keys.intersection(spec['keys'])))
    for filename,part in rec['fbx'].items():
        assert part['sha256']==sha(folder/filename)
    assert len(rec['fbx'])==(35 if profile=='Female' else 22)
    print(profile,len(rec['fbx']),'bindings and 400 size settings')
(art/'ArmoryBindings.json').write_text(json.dumps(data,indent=2)+'\n')
