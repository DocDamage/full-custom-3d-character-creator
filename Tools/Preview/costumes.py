"""Export compact assembled GLBs from pack.py with motion and neutral proportions.

Run with python Tools/Preview/costumes.py <pack folder> <destination>.
Each GLB retains its rig, skinning and the separate equipment nodes. The
editable slider rig remains available in the master and the individual FBXs.
"""
from pathlib import Path
import struct,sys,json
source=Path(sys.argv[1]).resolve()
dst=Path(sys.argv[2]).resolve()
dst.mkdir(exist_ok=True,parents=True)
art=Path(__file__).resolve().parents[2]/'SourceArt'
catalog=json.loads((art/'Catalog.json').read_text())
u32=lambda x:struct.pack('<I',x)

def export(profile,style):
    rec=json.loads((art/profile/'Collection.json').read_text())
    pieces={style+slot for slot in catalog['armorSets'][style]['slots']}
    keep=pieces|{'Body','Brows','Lashes','OutfitB','Teeth','Tongue','Eyes'}
    if style!='Samurai':keep.add('Hair')
    original=(source/(profile+'.glb')).read_bytes()
    size=struct.unpack_from('<I',original,12)[0]
    g=json.loads(original[20:20+size])
    data=memoryview(original)[28+size:]
    assert g['asset']['version']=='2.0' and len(g['skins'])==1
    assert len(g['skins'][0]['joints'])==163 and len(g['animations'])==2
    original_nodes=g['nodes']
    indices=[i for i,item in enumerate(original_nodes) if 'mesh' not in item or item['name'] in keep]
    remap={key:i for i,key in enumerate(indices)}
    g['nodes']=[original_nodes[i] for i in indices]
    old_meshes=g['meshes']
    g['meshes']=[]
    used=set()
    access=[]
    def ref(record,key):
        access.append((record,key))
    for node in g['nodes']:
        if 'children' in node:node['children']=[remap[c] for c in node['children'] if c in remap]
        if 'mesh' not in node:continue
        src=old_meshes[node['mesh']]
        node['mesh']=len(g['meshes'])
        primitives=[]
        for prim in src['primitives']:
            mat=g['materials'][prim['material']]
            name=mat['name']
            if name=='SkinCovered':continue
            rgb=rec['dyes'][style].get(name)
            if name in ('Brows','Lashes'):rgb=[.62,.47,.36]
            if name=='Skin':rgb=[1-.78*.15,1-.86*.15,1-.89*.15]
            if rgb:mat['pbrMetallicRoughness']['baseColorFactor']=[*rgb,1.]
            used.add(prim['material'])
            prim.pop('targets',None)
            for key in prim['attributes']:ref(prim['attributes'],key)
            ref(prim,'indices')
            primitives.append(prim)
        assert primitives
        g['meshes'].append({'name':src['name'],'primitives':primitives})
    assert {n['name'] for n in g['nodes'] if 'mesh' in n}==keep
    mat_remap={old:i for i,old in enumerate(sorted(used))}
    g['materials']=[g['materials'][v] for v in mat_remap]
    for mesh in g['meshes']:
        for prim in mesh['primitives']:prim['material']=mat_remap[prim['material']]
    for skin in g['skins']:
        skin['joints']=[remap[n] for n in skin['joints']]
        if 'skeleton' in skin:skin['skeleton']=remap[skin['skeleton']]
        ref(skin,'inverseBindMatrices')
    for clip in g['animations']:
        for channel in clip['channels']:
            target=channel['target']
            assert target['path'] in ('translation','scale','rotation')
            target['node']=remap[target['node']]
        for sample in clip['samplers']:
            ref(sample,'input')
            ref(sample,'output')
    for scene in g['scenes']:
        scene['nodes']=[remap[n] for n in scene['nodes']]
        assert len(scene['nodes'])==1
        top=g['nodes'][scene['nodes'][0]]
        assert 'scale' not in top and top['name']=='Armature'
        top['scale']=[.01]*3
    # Rebuild the accessor table and copy only the referenced bytes, including
    # embedded source textures. All view offsets stay four-byte aligned.
    map_acc={i:n for n,i in enumerate(sorted({obj[k] for obj,k in access}))}
    g['accessors']=[g['accessors'][i] for i in map_acc]
    for obj,key in access:obj[key]=map_acc[obj[key]]
    refs=[*g['images']]
    for a in g['accessors']:
        if 'bufferView' in a:refs.append(a)
        if 'sparse' in a:refs.extend([a['sparse']['indices'],a['sparse']['values']])
    views=g['bufferViews']
    g['bufferViews']=[]
    packed=bytearray()
    mapped={}
    for view in refs:
        old=view['bufferView']
        if old not in mapped:
            mapped[old]=len(g['bufferViews'])
            v=views[old]
            offset=v.get('byteOffset',0)
            v['byteOffset']=len(packed)
            packed.extend(data[offset:offset+v['byteLength']])
            packed.extend(bytes((-len(packed))%4))
            g['bufferViews'].append(v)
        view['bufferView']=mapped[old]
    g['buffers']=[{'byteLength':len(packed)}]
    g['asset']['generator']='Character Lab Armory / Blender'
    meta=json.dumps(g,separators=(',',':')).encode()
    meta+=b' '*((-len(meta))%4)
    output=dst/(profile+'_'+style+'.glb')
    output.write_bytes(b'glTF'+u32(2)+u32(28+len(meta)+len(packed))+u32(len(meta))+b'JSON'+meta+
                       u32(len(packed))+b'BIN\0'+packed)
    print(output.name,len(pieces),'pieces,',output.stat().st_size,'bytes')
for style in ('Samurai','Obsidian','Mirror'):
    for profile in catalog['armorSets'][style]['profiles']:
        export(profile,style)
