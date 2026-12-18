"""Isolated Blender conversion. Paths belong to a fresh Game Ready job."""
from pathlib import Path
import sys
import bpy


def check(status):
    if 'FINISHED' not in status:
        raise RuntimeError(str(status))


def activate(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj


def remesh(scene, sources):
    # Preserve the high resolution donor for selected-to-active baking.
    scene.render.engine='CYCLES'
    scene.cycles.samples=4
    scene.render.bake.use_selected_to_active=True
    scene.render.bake.use_pass_direct=False
    scene.render.bake.use_pass_indirect=False
    scene.render.bake.use_pass_color=True
    for src in sources:
        if src.data.shape_keys or src.find_armature() or src.animation_data:
            raise RuntimeError('Only static copies can be remeshed')
        activate(src)
        dst=src.copy()
        dst.data=src.data.copy()
        scene.collection.objects.link(dst)
        activate(dst)
        # GLB splits vertices at material boundaries and hard edges. Weld the
        # duplicate only, so QuadriFlow sees a continuous input surface.
        check(bpy.ops.object.mode_set(mode='EDIT'))
        check(bpy.ops.mesh.select_all(action='SELECT'))
        check(bpy.ops.mesh.remove_doubles(threshold=.000001))
        check(bpy.ops.mesh.normals_make_consistent(inside=False))
        check(bpy.ops.object.mode_set(mode='OBJECT'))
        check(bpy.ops.object.quadriflow_remesh(mode='FACES',target_faces=max(128,len(src.data.polygons)//3),
              use_preserve_sharp=True,use_preserve_boundary=True))
        check(bpy.ops.object.mode_set(mode='EDIT'))
        check(bpy.ops.mesh.select_all(action='SELECT'))
        check(bpy.ops.uv.smart_project(island_margin=.003))
        check(bpy.ops.object.mode_set(mode='OBJECT'))
        dst.data.materials.clear()
        mat=bpy.data.materials.new(src.name+'_Baked')
        mat.use_nodes=True
        dst.data.materials.append(mat)
        nodes=mat.node_tree.nodes
        tex=nodes.new('ShaderNodeTexImage')
        tex.image=bpy.data.images.new(src.name+'_Diffuse',1024,1024,alpha=False)
        nodes.active=tex
        src.select_set(True)
        scene.render.bake.cage_extrusion=max(src.dimensions)*.03
        scene.render.bake.max_ray_distance=max(src.dimensions)*.1
        check(bpy.ops.object.bake(type='DIFFUSE',margin=8))
        mat.node_tree.links.new(tex.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])
        tex.image.pack()
        bpy.data.objects.remove(src,do_unlink=True)


def convert(action,source,destination):
    if not bpy.app.background or destination.exists():
        raise RuntimeError('Use a fresh background job')
    check(bpy.ops.wm.read_factory_settings(use_empty=True))
    scene=bpy.context.scene
    scene.unit_settings.system='METRIC'
    scene.render.fps=30
    if source.suffix.lower()=='.fbx':
        check(bpy.ops.import_scene.fbx(filepath=str(source),use_image_search=False))
    elif source.suffix.lower()=='.obj':
        check(bpy.ops.wm.obj_import(filepath=str(source)))
    else:
        check(bpy.ops.import_scene.gltf(filepath=str(source)))
    meshes=[o for o in scene.objects if o.type=='MESH']
    if not meshes:
        raise RuntimeError('No meshes')
    path=str(destination)
    if action in ('import','retopo'):
        if action=='retopo':
            remesh(scene,meshes)
        check(bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_yup=True,
              export_skins=True,export_morph=True,export_animations=True))
    elif action=='blender':
        bpy.ops.file.pack_all()
        check(bpy.ops.wm.save_as_mainfile(filepath=path))
    elif action=='mixamo':
        # Static geometry only. Use an unequipped T-pose source.
        check(bpy.ops.wm.obj_export(filepath=path,forward_axis='NEGATIVE_Z',up_axis='Y',
                                   export_materials=False,export_triangulated_mesh=True))
    elif action in ('unity','unreal'):
        check(bpy.ops.export_scene.fbx(filepath=path,object_types={'ARMATURE','MESH'},
            add_leaf_bones=False,use_mesh_modifiers=False,apply_unit_scale=True,
            apply_scale_options='FBX_SCALE_UNITS' if action=='unity' else 'FBX_SCALE_NONE',
            axis_forward='-Z',axis_up='Y',mesh_smooth_type='FACE',colors_type='LINEAR',
            bake_anim=bool(bpy.data.actions),bake_anim_use_all_actions=False,
            bake_anim_simplify_factor=0.,path_mode='COPY',embed_textures=True))
        # Verify that a fresh reader recovers mesh, rig and morph streams.
        required=(any(o.find_armature() for o in meshes),any(o.data.shape_keys for o in meshes))
        check(bpy.ops.wm.read_factory_settings(use_empty=True))
        check(bpy.ops.import_scene.fbx(filepath=path,use_image_search=False))
        restored=[o for o in bpy.context.scene.objects if o.type=='MESH']
        if not restored or (required[0] and not any(o.find_armature() for o in restored)) or (
                required[1] and not any(o.data.shape_keys for o in restored)):
            raise RuntimeError('FBX round trip lost geometry, rig or morphs')
    else:
        raise ValueError(action)


if __name__=='__main__':
    mode,src,dst=sys.argv[sys.argv.index('--')+1:]
    convert(mode,Path(src),Path(dst))
