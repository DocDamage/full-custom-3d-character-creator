"""Create FK posing controls on independent copies of the imported hierarchy."""
import unreal as u

DIR='/Game/CharacterLab/Rigging/'
BONES=['root','spine05','spine03','spine01','neck01','head','jaw']+[
    bone+'_'+side for side in ('L','R')
    for bone in ('clavicle','upperarm01','lowerarm01','wrist','upperleg01','lowerleg01','foot')]


def create(profile):
    path=DIR+'CR_'+profile
    if u.AssetRegistryHelpers.get_asset_registry().get_assets_by_package_name(path):
        raise RuntimeError('Already present '+path)
    rig=u.ControlRigBlueprintFactory.create_new_control_rig_asset(path)
    mesh=u.load_asset('/HumanCharacterCreator/Characters/'+profile+'/SK_'+profile)
    rig.set_preview_mesh(mesh)
    rig.get_hierarchy_controller().import_bones(mesh.get_editor_property('skeleton'))
    rig.get_or_create_controller().add_unit_node(u.RigUnit_BeginExecution.static_struct(),'Execute',u.Vector2D(0,0),'Forward')
    return rig


def populate(rig):
    h=rig.get_editor_property('hierarchy')
    hc=rig.get_hierarchy_controller()
    c=rig.get_or_create_controller()
    if len(h.get_bones())!=163 or h.get_controls():
        raise RuntimeError('Expected a fresh imported hierarchy')
    last='Forward.ExecutePin'
    c.open_undo_bracket('Character Lab FK controls')
    try:
        for index,name in enumerate(BONES):
            bone=u.RigElementKey(name=name,type=u.RigElementType.BONE)
            settings=u.RigControlSettings()
            settings.control_type=u.RigControlType.EULER_TRANSFORM
            settings.animation_type=u.RigControlAnimationType.ANIMATION_CONTROL
            settings.shape_name='Circle_Thick'
            settings.shape_color=(u.LinearColor(.15,.65,1,1) if name.endswith('_L') else
                                  u.LinearColor(1,.25,.13,1) if name.endswith('_R') else u.LinearColor(.16,.9,.45,1))
            value=u.RigHierarchy.make_control_value_from_euler_transform(u.EulerTransform())
            key=hc.add_control(name+'_CTL',h.get_first_parent(bone),settings,value)
            h.set_control_offset_transform(key,h.get_local_transform(bone,True),True)
            x=330+index*435
            get=c.add_unit_node(u.RigUnit_GetTransform.static_struct(),'Execute',u.Vector2D(x,335),'Read_'+name)
            put=c.add_unit_node(u.RigUnit_SetTransform.static_struct(),'Execute',u.Vector2D(x,0),'Pose_'+name)
            a,b=get.get_node_path(),put.get_node_path()
            for pin,item in [(a+'.Item',key),(b+'.Item',bone)]:
                if not c.set_pin_default_value(pin,item.export_text()):
                    raise RuntimeError('Item pin '+pin)
            if not c.add_link(a+'.Transform',b+'.Value') or not c.add_link(last,b+'.ExecutePin'):
                raise RuntimeError('Failed to wire '+name)
            last=b+'.ExecutePin'
    finally:
        c.close_undo_bracket()
    rig.recompile_vm()
    if not u.BlueprintEditorLibrary.compile_blueprint(rig):
        raise RuntimeError('Compile failed')
    if not u.EditorLoadingAndSavingUtils.save_packages([rig.get_outermost()],False):
        raise RuntimeError('Save failed')
    return [rig.get_path_name(),len(h.get_bones()),len(h.get_controls()),len(c.get_graph().get_nodes())]


if __name__=='__main__':
    for family in ['Female','Male']:
        print(populate(create(family)))
