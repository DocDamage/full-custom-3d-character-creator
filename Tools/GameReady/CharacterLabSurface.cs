using UnityEngine;

// Assign the adjacent shader to this component on the imported character root.
public sealed class CharacterLabSurface : MonoBehaviour
{
    public Shader surface;
    static float Region(string name, out Vector4 family, out Vector4 accent)
    {
        family = new Vector4(name.Contains("metal") || name.Contains("gold") ? 1 : .05f,
            name.Contains("hair") ? 1 : 0, name.Contains("skin") || name.Contains("eye") ? 1 : 0, 0);
        accent = new Vector4(-2, 0, 0, 0);
        var key = System.Text.RegularExpressions.Regex.Replace(name.Replace(" (instance)", ""), "[^a-z0-9]", "");
        switch (key)
        {
            /*REGIONS*/
            default: break;
        }
        /*FAMILIES*/
        return 1f;
    }
    void Awake()
    {
        if (!surface || !surface.isSupported) return;
        foreach (var renderer in GetComponentsInChildren<Renderer>(true))
        {
            foreach (var material in renderer.materials)
            {
                if (!material) continue;
                var tex = material.mainTexture;
                var color = material.HasProperty("_BaseColor") ? material.GetColor("_BaseColor") :
                    material.HasProperty("_Color") ? material.GetColor("_Color") : Color.white;
                material.shader = surface;
                material.mainTexture = tex;
                material.color = color;
                var name = material.name.ToLowerInvariant();
                var control = surface.GetPropertyDefaultVectorValue(surface.FindPropertyIndex("HccMain"));
                Vector4 family, accent;
                control.z = Region(name, out family, out accent);
                if (control.x != 4 && control.x != 5) control.y *= control.z;
                material.SetVector("HccMain", control);
                material.SetVector("HccFamily", family);
                material.SetVector("HccAccent", accent);
            }
        }
    }
}
