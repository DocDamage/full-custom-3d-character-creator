#pragma once

#include "../HccShaderData.h"
#include <algorithm>
#include <iterator>
#include <map>
#include <string>
#include <string_view>
#include <utility>

namespace hcc {
struct ColorRule {
    std::string mode = "Original";
    bool enabled = true;
    std::string hex{};
    bool operator==(const ColorRule&) const = default;
};
using TweakKey = std::pair<std::string,std::string>;
struct Render {
    std::string style = "Realistic";
    std::map<TweakKey,unsigned> tweaks;
    std::map<std::string,ColorRule> colors;
    bool operator==(const Render&) const = default;
};
inline const ShaderDef* shaderDef(std::string_view id) {
    for (const auto& row : shaderStyles) if (row.id==id) return &row;
    return nullptr;
}
inline const ColorRegion* colorRegion(std::string_view id) {
    const auto end = std::end(colorRegions);
    const auto it = std::lower_bound(std::begin(colorRegions),end,id,
        [](const ColorRegion& region,std::string_view needle){return std::string_view(region.id)<needle;});
    return it!=end && it->id==id ? it : nullptr;
}
inline const ShaderControl* shaderControl(std::string_view style,std::string_view key) {
    for (const auto& row : shaderControls) if (row.style==style && row.key==key) return &row;
    return nullptr;
}
inline unsigned shaderValue(const Render& render,const std::string& key,unsigned fallback=0) {
    const auto it=render.tweaks.find({render.style,key});
    if (it!=render.tweaks.end()) return it->second;
    const auto* control=shaderControl(render.style,key);
    return control ? control->initial : fallback;
}
inline bool validRule(const ColorRule& rule) {
    if (rule.mode=="Custom") return rule.hex.size()==6 && rule.hex.find_first_not_of("0123456789abcdef")==std::string::npos;
    return rule.hex.empty() && (rule.mode=="Original" || rule.mode=="Monochrome");
}
inline std::string checkRender(const Render& r) {
    if (!shaderDef(r.style)) return "Unsupported shader";
    if (r.tweaks.size()>std::size(shaderControls) || r.colors.size()>768) return "Too many rendering settings";
    for (const auto& [key,v] : r.tweaks) {
        const auto* c=shaderControl(key.first,key.second);
        if (!c || v<c->low || v>c->high || (v-c->low)%c->step) return "Invalid shader control or step";
    }
    for (const auto& [id,rule] : r.colors)
        if (!colorRegion(id) || !validRule(rule)) return "Invalid color area or swatch";
    return {};
}
// Disabled rows fall through. A Monochrome rule explicitly stops inheritance.
inline const ColorRule* resolveColor(const Render& render,const ColorRegion* region) {
    if (render.style!="NoirInk") return nullptr;
    while (region) {
        const auto it=render.colors.find(region->id);
        if (it!=render.colors.end() && it->second.enabled) return &it->second;
        region=*region->parent ? colorRegion(region->parent) : nullptr;
    }
    return nullptr;
}
} // namespace hcc
