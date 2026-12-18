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
// Optional native surface controls share the bounded, ordered HCC 2 tweak stream.
// Studio is a parameter group only. It cannot become the active shader style.
inline constexpr ShaderControl studioControls[] = {
    {"Studio","Portrait","Portrait detail",0,100,1,100,false},
    {"Studio","Scalp","Rear root coverage",0,100,1,0,false},
    {"Studio","Strands","Groom strands on catalog hair",0,1,1,0,false},
    {"Studio","Roughness","Skin roughness",0,100,1,54,false},
    {"Studio","Scatter","Subsurface color",0,100,1,18,false},
    {"Studio","Finish","0 Natural   1 Scales   2 Fur   3 Metal",0,3,1,0,false},
    {"Studio","Ink","Tattoo opacity",0,100,1,0,false},
    {"Studio","InkX","Tattoo left / right",0,100,1,50,false},
    {"Studio","InkY","Tattoo height",0,100,1,73,false},
    {"Studio","InkScale","Tattoo radius",0,100,1,35,false},
    {"Studio","InkTurn","Tattoo angle",0,100,1,50,false},
    {"Studio","Scar","Scar opacity",0,100,1,0,false},
    {"Studio","ScarX","Scar left / right",0,100,1,54,false},
    {"Studio","ScarY","Scar height",0,100,1,93,false},
    {"Studio","ScarScale","Scar length",0,100,1,20,false},
    {"Studio","ScarTurn","Scar angle",0,100,1,43,false},
    {"Studio","Metal","Metal roughness",0,100,1,32,false},
    {"Studio","Fabric","Fabric roughness",0,100,1,79,false},
    {"Studio","Leather","Leather roughness",0,100,1,53,false},
    {"Studio","Scratch","Scratches",0,100,1,0,false},
    {"Studio","Rust","Oxidation",0,100,1,0,false},
    {"Studio","Dirt","Dirt",0,100,1,0,false},
    {"Studio","Mutable","Generate skeletal outfit with Mutable",0,1,1,0,false},
    {"Studio","Cloth","Chaos cloth for Dawn or Obsidian",0,1,1,0,false},
    {"Studio","TuckTop","Tuck shirt under chest armor",0,1,1,0,false},
    {"Studio","TuckLegs","Tuck pants under leg armor",0,1,1,0,false},
    {"Studio","TuckShoes","Tuck shoes inside armored boots",0,1,1,0,false},
    {"Studio","LayerGap","Vault shell offset (mm)",0,10,1,0,false},
    {"Studio","PouchMount","0 Hip    1 Thigh    2 Back    3 Shoulder",0,3,1,0,false},
    {"Studio","PouchX","Pouch left / right",0,100,1,50,false},
    {"Studio","PouchY","Pouch height",0,100,1,50,false},
    {"Studio","PouchZ","Pouch depth",0,100,1,50,false},
    {"Studio","PouchYaw","Pouch rotation",0,100,1,50,false},
    {"Studio","PouchSize","Pouch scale",0,100,1,50,false},
};
inline constexpr auto maxTweaks=std::size(shaderControls)+std::size(studioControls);
inline const ShaderControl* shaderControl(std::string_view style,std::string_view key) {
    if (style=="Studio") {
        for (const auto& row : studioControls) if (row.key==key) return &row;
        return nullptr;
    }
    for (const auto& row : shaderControls) if (row.style==style && row.key==key) return &row;
    return nullptr;
}
inline unsigned studioValue(const Render& render,const std::string& key) {
    const auto it=render.tweaks.find({"Studio",key});
    const auto* spec=shaderControl("Studio",key);
    return it!=render.tweaks.end() ? it->second : spec ? spec->initial : 0u;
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
    if (r.tweaks.size()>maxTweaks || r.colors.size()>768) return "Too many rendering settings";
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
