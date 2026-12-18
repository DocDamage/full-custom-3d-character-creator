"""Enable mesh permutations on imported Character Lab parents in a rendering editor.

Call prepare() to audit or prepare(save=True) to repair after ImportLab. Only
starter mesh parents, their shader variants and runtime skin overrides qualify.
"""
import unreal as ue


def requirements():
    lib = ue.EditorAssetLibrary
    requirements_by_path = {}
    for profile in ('Female', 'Male'):
        root = '/HumanCharacterCreator/Characters/' + profile
        for path in lib.list_assets(root, recursive=False):
            name = path.rsplit('/', 1)[-1].split('.')[0]
            if name != 'SK_' + profile and not name.startswith('SK_' + profile + '_'):
                continue
            mesh = lib.load_asset(path)
            if not isinstance(mesh, ue.SkeletalMesh):
                continue
            cape = name.endswith(('_DawnCape', '_ObsidianCape'))
            for slot in mesh.get_editor_property('materials'):
                parent = slot.material_interface
                expected = root + '/Materials/M_' + str(slot.material_slot_name)
                if not parent or parent.get_path_name().split('.')[0] != expected:
                    continue
                for address in (expected, root + '/Materials/ShaderV1/' + parent.get_name()):
                    requirements_by_path[address] = cape or requirements_by_path.get(address, False)
        # ApplyShader replaces the mesh's skin parents at runtime. These
        # optional overrides aren't referenced by the source skeletal meshes.
        portraits = '/HumanCharacterCreator/Characters/Portraits/' + profile
        for variant in ('/', '/ShaderV1/'):
            for name in ('M_Skin', 'M_SkinCovered'):
                address = portraits + variant + name
                if lib.does_asset_exist(address):
                    requirements_by_path[address] = False
    return requirements_by_path


def prepare(save=False, start=0, count=None):
    lib = ue.EditorAssetLibrary
    mel = ue.MaterialEditingLibrary
    usage = ue.MaterialUsage
    dirty = {p.get_name() for p in ue.EditorLoadingAndSavingUtils.get_dirty_content_packages()}
    targets = sorted(requirements().items())
    changed = []
    for address, cape in targets[start:None if count is None else start + count]:
        mat = lib.load_asset(address)
        if not isinstance(mat, ue.Material):
            raise RuntimeError('Missing wardrobe material ' + address)
        required = [usage.MATUSAGE_SKELETAL_MESH, usage.MATUSAGE_MORPH_TARGETS]
        if cape:
            required.append(usage.MATUSAGE_CLOTHING)
        missing = [flag for flag in required if not mel.has_material_usage(mat, flag)]
        if not missing:
            continue
        changed.append(address)
        if not save:
            continue
        if address in dirty:
            raise RuntimeError('Preserving unsaved material ' + address)
        for flag in missing:
            mel.set_base_material_usage(mat, flag)
        mel.recompile_material(mat)
        if not all(mel.has_material_usage(mat, flag) for flag in required):
            raise RuntimeError('Failed to set material usage on ' + address)
        if not lib.save_loaded_asset(mat, False):
            raise RuntimeError('Failed to save ' + address)
    return dict(total=len(targets), changed=changed)
