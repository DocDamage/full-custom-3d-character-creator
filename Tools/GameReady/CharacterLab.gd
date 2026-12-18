@tool
extends EditorScenePostImport

func _post_import(scene: Node) -> Object:
    var folder := get_source_file().get_base_dir()
    var shader := load(folder.path_join("CharacterLab.gdshader")) as Shader
    var recipe: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(folder.path_join("Surface.json")))
    var clean := RegEx.new()
    clean.compile("[^a-z0-9]")
    var meshes := scene.find_children("*", "MeshInstance3D", true, false)
    if scene is MeshInstance3D:
        meshes.append(scene)
    for node in meshes:
        if not node.mesh:
            continue
        for i in node.mesh.get_surface_count():
            var src := node.get_active_material(i) as BaseMaterial3D
            if not src:
                continue
            var mat := ShaderMaterial.new()
            mat.shader = shader
            mat.resource_name = src.resource_name
            mat.set_shader_parameter("albedo_map", src.albedo_texture)
            mat.set_shader_parameter("tint", src.albedo_color)
            var label := src.resource_name.to_lower()
            var family := "Cloth"
            for key in recipe.families:
                if key.to_lower() in label:
                    family = key
                    break
            if "gold" in label or "steel" in label:
                family = "Metal"
            var binding: Dictionary = recipe.get("bindings", {}).get(clean.sub(label,"",true), {})
            if not binding.is_empty():
                family = binding.family
                var color: Array = binding.accent
                mat.set_shader_parameter("accent",Vector3(color[0],color[1],color[2]))
            var strength: float = recipe.families[family] / 100.0
            var metal := 1.0 if family=="Metal" else (0.32 if family=="Leather" else 0.05)
            mat.set_shader_parameter("family",Vector3(metal,1.0 if family=="Hair" else 0.0,1.0 if family in ["Skin","Eyes"] else 0.0))
            mat.set_shader_parameter("main_settings", Vector3(recipe.index,recipe.main[1]*(1.0 if int(recipe.index) in [4,5] else strength),strength))
            node.set_surface_override_material(i,mat)
    return scene
