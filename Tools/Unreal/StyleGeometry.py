"""Build a static Character Lab style and its LODs from validated GLB buffers."""
from pathlib import Path
import hashlib
import json
import struct
import unreal as u


def read(path,digest):
    blob=path.read_bytes()
    if hashlib.sha256(blob).hexdigest()!=digest:
        raise ValueError('GLB hash mismatch')
    size=struct.unpack_from('<I',blob,12)[0]
    scene=json.loads(blob[20:20+size])
    if len(scene['meshes'])!=1 or scene.get('skins') or any(
        any(k in node for k in ('matrix','translation','rotation','scale')) for node in scene['nodes']):
        raise ValueError('Expected one local static style mesh')
    def values(index):
        a=scene['accessors'][index]
        view=scene['bufferViews'][a['bufferView']]
        start=28+size+view.get('byteOffset',0)+a.get('byteOffset',0)
        kind={5121:'B',5123:'H',5125:'I',5126:'f'}[a['componentType']]
        count={'VEC3':3,'VEC4':4,'VEC2':2,'SCALAR':1}[a['type']]
        element=struct.Struct('<'+kind*count)
        stride=view.get('byteStride',element.size)
        divisor=({'B':255.,'H':65535.}[kind] if a.get('normalized') else 1.)
        for i in range(a['count']):
            item=element.unpack_from(blob,start+i*stride)
            yield tuple(x/divisor for x in item) if divisor!=1. else item
    mesh=u.DynamicMesh()
    normals=[]
    for prim in scene['meshes'][0]['primitives']:
        a=prim['attributes']
        attrs=u.GeometryScriptSimpleMeshBuffers()
        attrs.vertices=[u.Vector(x*100,-z*100,y*100) for x,y,z in values(a['POSITION'])]
        attrs.normals=[u.Vector(x,-z,y) for x,y,z in values(a['NORMAL'])]
        normals.extend(attrs.normals)
        if 'TEXCOORD_0' in a:
            attrs.uv0=[u.Vector2D(x,y) for x,y in values(a['TEXCOORD_0'])]
        base=scene['materials'][prim['material']]['pbrMetallicRoughness'].get('baseColorFactor',[1]*4)
        attrs.vertex_colors=[u.LinearColor(r*base[0],g*base[1],b*base[2],1.) for r,g,b,*_ in values(a['COLOR_0'])]
        idx=[v[0] for v in values(prim['indices'])]
        attrs.triangles=[u.IntVector(idx[i],idx[i+2],idx[i+1]) for i in range(0,len(idx),3)]
        u.GeometryScript_MeshEdits.append_buffers_to_mesh(mesh,attrs)
    # Vertex-colour styles have no normal texture. A stable orthonormal frame
    # works on collapsed UV tips as well as on non-degenerate islands.
    x_axis,y_axis=[],[]
    for n in normals:
        seed=u.Vector(0,0,1) if abs(n.z)<.93 else u.Vector(1,0,0)
        x_axis.append(seed.cross(n).normal())
        y_axis.append(n.cross(x_axis[-1]).normal())
    convert=u.GeometryScript_List.convert_array_to_vector_list
    mesh.set_mesh_per_vertex_tangents(convert(x_axis),convert(y_axis))
    return mesh


def build(folder,asset,refresh_generated=False):
    folder=Path(folder)
    report=json.loads((folder/'Report.json').read_text())
    existing=folder/'GeometryScriptImport.json'
    owned=refresh_generated and existing.exists() and json.loads(existing.read_text())['asset']==asset.get_path_name()
    if report['status']!='ok' or (asset.get_num_lods() and not owned):
        raise RuntimeError('Requires a successful job and an empty destination')
    surface=u.load_asset('/HumanCharacterCreator/Characters/Styles/M_StyleSurface')
    for i,entry in enumerate(report['artifacts']):
        source=read(folder/entry['name'],entry['sha256'])
        if source.get_triangle_count()!=entry['triangles']:
            raise RuntimeError('Dropped triangles in Geometry Script')
        cfg=u.GeometryScriptCopyMeshToAssetOptions()
        cfg.enable_recompute_normals=False
        cfg.enable_recompute_tangents=False
        cfg.enable_remove_degenerates=False
        cfg.replace_materials=True
        cfg.new_materials=[surface]
        cfg.new_material_slot_names=['Style']
        lod=u.GeometryScriptMeshWriteLOD()
        lod.lod_index=i
        _,state=u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(source,asset,cfg,lod,False)
        if state!=u.GeometryScriptOutcomePins.SUCCESS:
            raise RuntimeError('Unable to build LOD '+str(i))
    if not u.EditorLoadingAndSavingUtils.save_packages([asset.get_outermost()],False):
        raise RuntimeError('Failed to save')
    result={'asset':asset.get_path_name(),'triangles':[asset.get_num_triangles(i) for i in range(asset.get_num_lods())]}
    (folder/'GeometryScriptImport.json').write_text(json.dumps(result,indent=2))
    return result
