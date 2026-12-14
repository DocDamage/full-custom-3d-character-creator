"""Read-only animation and authoring checks for the two Character Lab bodies."""
import math
import unreal as u

RIG='/Game/CharacterLab/Rigging/'
SOURCE='/HumanCharacterCreator/Characters/'
POSE=u.AnimPoseExtensions


def check_clip(mesh,path):
    clip=u.load_asset(path)
    if not isinstance(clip,u.AnimSequence) or clip.get_editor_property('skeleton')!=mesh.get_editor_property('skeleton'):
        raise RuntimeError('Animation skeleton mismatch '+path)
    options=u.AnimPoseEvaluationOptions()
    options.optional_skeletal_mesh=mesh
    duration=clip.get_play_length()
    sample_bones=['head','wrist_L','wrist_R','foot_L','foot_R']
    frames=[]
    for i in range(9):
        pose=POSE.get_anim_pose_at_time(clip,duration*i/8,options)
        if not POSE.is_valid(pose):
            raise RuntimeError('Invalid pose '+path)
        names={str(k) for k in POSE.get_bone_names(pose)}
        if not set(sample_bones)<=names:
            raise RuntimeError('Missing extremities '+path)
        values=[POSE.get_bone_pose(pose,name,u.AnimPoseSpaces.WORLD).translation for name in sample_bones]
        if not all(math.isfinite(v.length()) for v in values):
            raise RuntimeError('Non-finite pose '+path)
        frames.append(values)
    travel=max(a.distance(b) for frame in frames[1:] for a,b in zip(frame,frames[0]))
    if travel<.001:
        raise RuntimeError('No movement detected '+path)
    return dict(clip=clip.get_path_name(),seconds=round(duration,3),bones=len(names),excursionCm=round(travel,4))


def check():
    result={}
    for profile,other in [('Female','Male'),('Male','Female')]:
        mesh=u.load_asset(SOURCE+profile+'/SK_'+profile)
        abp=u.load_asset(RIG+'ABP_'+profile)
        if abp.get_editor_property('target_skeleton')!=mesh.get_editor_property('skeleton'):
            raise RuntimeError('Graph skeleton mismatch '+profile)
        if u.get_default_object(abp.generated_class()).get_editor_property('bWalking'):
            raise RuntimeError('Expected Idle by default')
        cr=u.load_asset(RIG+'CR_'+profile)
        hierarchy=cr.get_editor_property('hierarchy')
        ik=u.IKRigController.get_controller(u.load_asset(RIG+'IK_'+profile))
        details=dict(bones=len(hierarchy.get_bones()),controls=len(hierarchy.get_controls()),
                     chains=len(ik.get_retarget_chains()),graph=u.BlueprintEditorLibrary.find_graph(abp,'AnimGraph').get_path_name())
        if (details['bones'],details['controls'],details['chains'])!=(163,21,22):
            raise RuntimeError('Rig contract mismatch '+profile)
        result[profile]=details
        details['animations']=[check_clip(mesh,base+state) for base in (
            SOURCE+profile+'/A_'+profile+'_','/Game/CharacterLab/Animations/'+profile+'/Retarget_A_'+other+'_')
            for state in ('Idle','Walk')]
    return result


if __name__=='__main__':
    print(check())
