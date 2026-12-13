# Run with godot --headless --script Tests/ExportGodot.gd -- /absolute/path/to/CL_Aeriel_Unreal.glb
extends SceneTree

func _initialize() -> void:
    var document := GLTFDocument.new()
    var state := GLTFState.new()
    state.handle_binary_image = GLTFState.HANDLE_BINARY_EMBED_AS_UNCOMPRESSED
    var file := OS.get_cmdline_user_args()[0]
    var err := document.append_from_file(file, state)
    if err != OK:
        push_error("GLB import failed with " + str(err))
        quit(1)
        return
    var scene := document.generate_scene(state)
    var rigs := scene.find_children("*","Skeleton3D",true,false)
    var players := scene.find_children("*","AnimationPlayer",true,false)
    var parts := scene.find_children("*","MeshInstance3D",true,false)
    parts.append_array(scene.find_children("*","ImporterMeshInstance3D",true,false))
    var valid := rigs.size() == 1 and players.size() == 1 and parts.size()>5
    if valid:
        var rig := rigs[0] as Skeleton3D
        var player := players[0] as AnimationPlayer
        valid = rig.find_bone("CL_Wing_L_03")!=-1 and rig.find_bone("CL_Tail_00_00")!=-1
        valid = valid and player.get_animation_list().size() >= 2
        for part in parts:
            valid = valid and part.skin!=null and part.mesh!=null
        for name in player.get_animation_list():
            valid = valid and player.get_animation(name).get_track_count()>0
        print("Godot ",Engine.get_version_info().string," • ",rig.get_bone_count()," joints • ",parts.size()," pieces • ",player.get_animation_list())
    scene.free()
    if not valid:
        push_error("Unexpected skeleton, missing skin or missing clips")
    quit(0 if valid else 1)
