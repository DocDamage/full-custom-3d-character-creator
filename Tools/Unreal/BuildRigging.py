"""Create matching IK chains and reciprocal retargeters, without changing source skeletons."""
import unreal as u

FOLDER='/Game/CharacterLab/Rigging'
TOOLS=u.AssetToolsHelpers.get_asset_tools()


def asset(name,kind,factory):
    path=FOLDER+'/'+name
    records=u.AssetRegistryHelpers.get_asset_registry().get_assets_by_package_name(path)
    obj=records[0].get_asset() if records else TOOLS.create_asset(name,FOLDER,kind,factory())
    if not isinstance(obj,kind):
        raise ValueError(path)
    return obj


def save(obj):
    if not u.EditorLoadingAndSavingUtils.save_packages([obj.get_outermost()],False):
        raise RuntimeError('Could not save '+obj.get_path_name())


def rig(profile):
    mesh=u.load_asset('/HumanCharacterCreator/Characters/'+profile+'/SK_'+profile)
    names=set(map(str,mesh.get_editor_property('skeleton').get_reference_pose().get_bone_names()))
    result=asset('IK_'+profile,u.IKRigDefinition,u.IKRigDefinitionFactory)
    ctl=u.IKRigController.get_controller(result)
    if ctl.get_retarget_chains():
        return result,mesh
    if not ctl.set_skeletal_mesh(mesh):
        raise RuntimeError('Skeleton mismatch')
    if not ctl.set_retarget_root('root'):
        raise RuntimeError('Missing pelvis root')
    ctl.set_root_motion_bone('root')
    def chain(label,start,end,limb=False):
        if start not in names or end not in names:
            raise ValueError((start,end))
        goal='None'
        if limb:
            goal=ctl.add_new_goal(label+'_IK',end)
            solver=ctl.add_solver('/Script/IKRig.IKRigLimbSolver')
            if solver<0 or not ctl.set_start_bone(start,solver) or not ctl.connect_goal_to_solver(goal,solver):
                raise RuntimeError('Limb solver setup failed for '+label)
        if str(ctl.add_retarget_chain(label,start,end,goal))!=label:
            raise RuntimeError('Retarget chain failed '+label)
    # The root already drives pelvis translation. A zero-length root chain
    # cannot be normalized by the FK retarget pass on these rigs.
    chain('Spine','spine05','spine01')
    chain('Neck','neck01','neck03')
    chain('Head','head','head')
    chain('Jaw','jaw','jaw')
    for side,s in [('Left','_L'),('Right','_R')]:
        chain(side+'Clavicle','clavicle'+s,'shoulder01'+s)
        chain(side+'Arm','upperarm01'+s,'wrist'+s,True)
        chain(side+'Leg','upperleg01'+s,'foot'+s,True)
        chain(side+'Toe','toe3_1'+s,'toe3_3'+s)
        for i,finger in enumerate(['Thumb','Index','Middle','Ring','Pinky'],1):
            chain(side+finger,f'finger{i}_1'+s,f'finger{i}_3'+s)
    save(result)
    return result,mesh


def build():
    rigs={family:rig(family) for family in ['Female','Male']}
    report={}
    for src,dst in [('Female','Male'),('Male','Female')]:
        rt=asset('RTG_'+src+'To'+dst,u.IKRetargeter,u.IKRetargetFactory)
        ctl=u.IKRetargeterController.get_controller(rt)
        if not ctl.get_num_retarget_ops():
            for role,family in [(u.RetargetSourceOrTarget.SOURCE,src),(u.RetargetSourceOrTarget.TARGET,dst)]:
                ctl.set_ik_rig(role,rigs[family][0])
                ctl.set_preview_mesh(role,rigs[family][1])
            ctl.add_default_ops()
            ctl.auto_map_chains(u.AutoMapChainType.EXACT,True)
            save(rt)
        report[rt.get_path_name()]=[ctl.get_num_retarget_ops(),[len(ctl.get_chain_map(op)) for op in ctl.get_ops_with_chain_maps()]]
    return report


if __name__=='__main__':
    print(build())
