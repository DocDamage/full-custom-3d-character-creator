#pragma once
#include "HccStarter.h"
namespace hcc {
// These are fit *inputs* for subsequent inspection on authored meshes.
// Keep identity, tint, expression, stature and equipment changes separate.
inline const std::map<std::string, Values> recipes = {
    {"Average", {}},
    {"Slim", {{"BodyMass", -.70f}}},
    {"Athletic", {{"BodyMass", -.35f}, {"Muscle", .48f}, {"CalfSize", .20f}}},
    {"Muscular", {{"Muscle", .68f}, {"UpperArmSize", .24f}, {"NeckSize", .22f},
                  {"ThighSize", .25f}, {"ChestSize", .22f}}},
    {"Heavy", {{"BodyMass", .64f}, {"WaistSize", .20f}, {"HipSize", .18f}}},
    {"Broad", {{"ChestSize", .42f}, {"HipSize", .42f}, {"WaistSize", .24f},
               {"ThighSize", .28f}, {"ShoulderWidth", .38f}}}
};

inline std::string fitReference(const std::string& name, Appearance& candidate) {
    const auto found = recipes.find(name);
    if (found == recipes.end()) return "Unknown fit reference";
    Appearance temp = candidate;
    for (const auto& [id, control] : starter().controls) {
        if (control.group == "Body" && !isHeadControl(id)) temp.morphs[id] = control.initial;
    }
    for (const auto& [id, value] : found->second) temp.morphs[id] = value;
    temp.seed.reset();
    auto problem = validate(starter(), temp);
    if (problem.empty()) candidate = std::move(temp);
    return problem;
}
} // namespace hcc
