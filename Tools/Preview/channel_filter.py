"""Prune retired targets in inspection copies without changing Blender masters."""
import json,struct
def active_only(blob):
    n=struct.unpack_from('<I',blob,12)[0]
    doc=json.loads(blob[20:20+n])
    retired={'Beauty','BeautySmall'}
    if any(k['target']['path']=='weights' for a in doc.get('animations',[]) for k in a['channels']):
        raise ValueError('Bake skeletal tracks only before filtering morph channels')
    for idx,mesh in enumerate(doc['meshes']):
        names=mesh.get('extras',{}).get('targetNames',[])
        if not retired.intersection(names):continue
        keep=[i for i,k in enumerate(names) if k not in retired]
        def cut(obj,key):
            if key in obj:
                assert len(obj[key])==len(names)
                obj[key]=[obj[key][i] for i in keep]
        cut(mesh['extras'],'targetNames')
        cut(mesh,'weights')
        for p in mesh['primitives']:cut(p,'targets')
        for node in doc['nodes']:
            if node.get('mesh')==idx:cut(node,'weights')
    # Keep buffer views and accessor indices fixed for the original skin data.
    body=json.dumps(doc,separators=(',',':')).encode('utf8')
    body+=b' '*(-len(body)%4)
    rest=memoryview(blob)[20+n:]
    return struct.pack('<4sIII4s',b'glTF',2,20+len(body)+len(rest),len(body),b'JSON')+body+rest
