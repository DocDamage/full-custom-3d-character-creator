// Copy into Assets/Editor in a disposable import project and run
// Unity -batchmode -nographics -quit -projectPath ... -executeMethod CheckUnity.Run
using UnityEditor;
using UnityEngine;
using System;
using System.Linq;

public static class CheckUnity
{
    static void Verify(bool ok, string message)
    {
        if (!ok) throw new InvalidOperationException(message);
    }

    public static void Run()
    {
        foreach (var profile in new[] {"Female", "Male"})
        {
            string path = "Assets/" + profile + "/SK_" + profile + "_unity.fbx";
            var importer = AssetImporter.GetAtPath(path) as ModelImporter;
            Verify(importer != null, "Missing import at " + path);
            importer.animationType = ModelImporterAnimationType.Generic;
            importer.materialImportMode = ModelImporterMaterialImportMode.ImportStandard;
            importer.materialLocation = ModelImporterMaterialLocation.InPrefab;
            importer.importAnimation = true;
            importer.animationCompression = ModelImporterAnimationCompression.Off;
            importer.SaveAndReimport();
            var asset = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            Verify(asset != null, "No prefab " + path);
            var actor = UnityEngine.Object.Instantiate(asset);
            try
            {
                var renderer = actor.GetComponentsInChildren<SkinnedMeshRenderer>().Single();
                var mesh = renderer.sharedMesh;
                Verify(mesh.vertexCount > 10000 && mesh.subMeshCount > 1, "Incomplete mesh");
                Verify(mesh.bindposes.Length == renderer.bones.Length && renderer.bones.All(b => b != null), "Bad skin");
                Verify(mesh.uv.Length == mesh.vertexCount, "Missing UVs");
                foreach (var name in new[] {"Skin", "SkinCovered", "Eyes", "Teeth", "Tongue"})
                {
                    var mat = renderer.sharedMaterials.Single(m => m != null && m.name == name);
                    var map = mat.mainTexture as Texture2D;
                    int size = (name == "Eyes" || name == "Tongue") ? 1024 : 2048;
                    Verify(map && map.width == size && map.height == size, "Missing base map for " + name);
                    Debug.Log("PASS texture " + profile + " " + name + " / " + map.name + " " + map.width);
                }
                var hierarchy = actor.GetComponentsInChildren<Transform>();
                var left = hierarchy.Single(t => t.name == "wrist_L");
                var right = hierarchy.Single(t => t.name == "wrist_R");
                Verify(hierarchy.Any(t => t.name == "CL_Wing_L_03") && hierarchy.Any(t => t.name == "CL_Tail_00_00"), "Lost accessories");
                var clips = AssetDatabase.LoadAllAssetsAtPath(path).OfType<AnimationClip>()
                    .Where(c => !c.name.StartsWith("__preview__")).ToArray();
                Verify(clips.Length == 2, "Expected two clips, got " + clips.Length);
                Verify(clips.Any(c => c.name.Contains("Idle")) && clips.Any(c => c.name.Contains("Walk")), "Clip names");
                foreach (var clip in clips)
                {
                    Verify(clip.length > .2f, "Clip duration");
                    clip.SampleAnimation(actor, 0f);
                    Vector3 initial = right.position;
                    Quaternion pose = Quaternion.Inverse(right.rotation) * left.rotation;
                    float travel = 0, drift = 0;
                    for (int i = 1; i < 16; i++)
                    {
                        clip.SampleAnimation(actor, clip.length * i / 16f);
                        travel = Mathf.Max(travel, Vector3.Distance(right.position, initial));
                        drift = Mathf.Max(drift, Quaternion.Angle(pose, Quaternion.Inverse(right.rotation) * left.rotation));
                    }
                    Verify(travel > .0001f && drift < 1f, "Unexpected wrist motion " + travel + " / " + drift);
                    Debug.Log("PASS " + clip.name + " length " + clip.length + " relative wrist drift " + drift + " degrees");
                }
                var sample = new Mesh();
                renderer.BakeMesh(sample, true);
                float height = sample.bounds.size.y;
                UnityEngine.Object.DestroyImmediate(sample);
                Verify(height > 1.3f && height < 2.5f, "Unexpected height in metres " + height);
                Debug.Log("PASS Unity " + Application.unityVersion + " " + profile + " " + mesh.vertexCount +
                    " vertices, " + renderer.bones.Length + " skin bones, " + mesh.subMeshCount + " surfaces, " + height + " m");
            }
            finally { UnityEngine.Object.DestroyImmediate(actor); }
        }
    }
}
