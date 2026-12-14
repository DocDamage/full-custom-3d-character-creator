"""Check a completed Unreal shader export with temporary material slots."""
import json
from pathlib import Path
import runpy
import unreal as ue


def check(report):
    root=Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
    data=json.loads(Path(report).read_text(encoding='utf8'))
    if data['status']!='ok' or data['options']['target']!='unreal':
        raise ValueError('Expected an Unreal Game Ready report')
    recipe=data['surface']
    apply=runpy.run_path(str(root/'Tools/Unreal/ImportReady.py'))['apply_surface']
    source=ue.load_asset('/HumanCharacterCreator/Characters/Styles/M_StyleSurface.M_StyleSurface')
    mesh=ue.StaticMesh()
    slots=[ue.StaticMaterial(material_interface=source,
           material_slot_name=m['name'].replace('-','_').replace(' ','_')) for m in recipe['materials']]
    mesh.set_editor_property('static_materials',slots)
    apply(None,recipe,[mesh])
    result=[]
    for slot,entry in zip(mesh.get_editor_property('static_materials'),recipe['materials']):
        key=''.join(c for c in entry['name'].lower() if c.isascii() and c.isalnum())
        binding=recipe['bindings'].get(key)
        mi=slot.material_interface
        if entry['textured'] or entry['alpha']!='OPAQUE':
            if mi!=source:
                raise RuntimeError('Replaced an unsupported material')
        elif binding:
            if not isinstance(mi,ue.MaterialInstanceConstant):
                raise RuntimeError('Missing material for '+key)
            for parameter,values in [('HccAccent',binding['accent']),('HccFamily',binding['parameters'])]:
                color=mi.get_vector_parameter_value(parameter)
                if any(abs(a-b)>1e-5 for a,b in zip((color.r,color.g,color.b),values)):
                    raise RuntimeError((key,parameter,color,values))
            result.append(dict(region=binding['id'],accent=binding['accent'],family=binding['family']))
    if not result:
        raise RuntimeError('No eligible region was exercised')
    return result
