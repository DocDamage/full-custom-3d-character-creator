"""Create the female Obsidian train from the Dawn cloth graph without sharing mutable data."""
import unreal as ue

def build_train():
    base='/Game/CharacterLab/Rigging/'
    dest=base+'CA_FemaleObsidianCape'
    src='/HumanCharacterCreator/Characters/Female/SK_Female_ObsidianCape'
    if ue.EditorAssetLibrary.does_asset_exist(dest):
        raise ValueError('Preserving '+dest)
    mesh=ue.EditorAssetLibrary.load_asset(src)
    if str(mesh.get_editor_property('materials')[0].get_editor_property('material_slot_name'))!='ObsidianLining':
        raise ValueError('Expected the train surface on section 0')
    cloth=ue.EditorAssetLibrary.duplicate_asset(base+'CA_FemaleCape',dest)
    system=ue.get_editor_subsystem(ue.DataflowScriptingSubsystem)
    graph=system.get_dataflow_from_asset(cloth)
    if not graph.get_path_name().startswith(dest+'.'):
        raise ValueError('Expected a private embedded graph')
    for use in ('SIM','RENDER'):
        system.set_node_properties(graph,'SkeletalMesh_'+use,{'SkeletalMesh':mesh.get_path_name()})
    system.set_node_properties(graph,'SkeletalMeshImport_SIM',{'SectionIndex':'0'})
    system.set_node_properties(graph,'ShoulderToHem',{'Gradient':
        '(StartPoint=(X=0,Y=0,Z=122),StartValue=0,EndPoint=(X=0,Y=0,Z=3),EndValue=1)'})
    system.set_node_properties(graph,'SimulationMaxDistanceConfig',{'MaxDistance':'(High=36,WeightMap="MaxDistance")'})
    for use in ('SIM','RENDER'):
        system.execute_node_function(graph,'SkeletalMeshImport_'+use,'Reimport')
    if not ue.DataflowBlueprintLibrary.regenerate_asset_from_dataflow(cloth):
        raise RuntimeError('Could not rebuild the train graph')
    if not ue.EditorAssetLibrary.save_loaded_asset(cloth,False):
        raise RuntimeError('Could not save the train')
    return cloth.get_path_name()

if __name__=='__main__':
    print(build_train())
