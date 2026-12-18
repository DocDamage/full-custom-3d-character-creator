extends SceneTree

func _initialize() -> void:
    var packed := load("res://Character.glb") as PackedScene
    if not packed:
        quit(1)
        return
    var root := packed.instantiate()
    var count := 0
    var recipe: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://Surface.json"))
    var expected: Dictionary = recipe.get("bindings", {}).duplicate()
    var clean := RegEx.new()
    clean.compile("[^a-z0-9]")
    for node in root.find_children("*","MeshInstance3D",true,false):
        for i in node.mesh.get_surface_count():
            var material := node.get_active_material(i) as ShaderMaterial
            if not material or not material.shader or material.shader.get_shader_uniform_list().size()<6:
                push_error("Missing surface on "+node.name)
                quit(1)
                return
            var key := clean.sub(material.resource_name.to_lower(),"",true)
            if expected.has(key):
                var rgb: Array = expected[key].accent
                var actual: Vector3 = material.get_shader_parameter("accent")
                if not actual.is_equal_approx(Vector3(rgb[0],rgb[1],rgb[2])):
                    push_error("Incorrect ink color on " + key)
                    quit(1)
                    return
                expected.erase(key)
            print(material.resource_name, " ", material.get_shader_parameter("main_settings"), " ", material.get_shader_parameter("accent"))
            count+=1
    root.free()
    if not expected.is_empty():
        push_error("Unverified bindings " + str(expected.keys()))
    quit(0 if count>0 and expected.is_empty() else 1)
