// Generate native runtime morph mixtures for an independent Blender fit check.
// Pipe stdout to a file and pass that path to ProjectedFit.py.
#include "HccStarter.h"
#include <iomanip>
#include <iostream>
#include <vector>

int main() {
    using namespace hcc;
    std::vector<BodyBinding> pairs;
    for (const auto& item : bodyControls) if (*item.negative) pairs.push_back(item);
    std::cout << std::setprecision(9);
    for (const auto& profile : starter().profiles) {
        auto base = starterLook(profile, "Geometry");
        auto emit = [&](const Appearance& a) {
            const auto pose = starterPose(a);
            std::cout << profile;
            for (const auto& [key,v] : pose.weights) {
                if (v != 0.f) std::cout << ' ' << key << ' ' << v;
            }
            std::cout << '\n';
        };
        emit(base);
        for (std::size_t i=0;i<pairs.size();++i) for (float sign : {-1.f,1.f}) {
            auto look=base;
            look.morphs[pairs[i].id]=sign;
            emit(look);
            for (std::size_t j=0;j<i;++j) for (float other : {-1.f,1.f}) {
                auto pair=look;
                pair.morphs[pairs[j].id]=other;
                emit(pair);
            }
        }
        for (float sign : {-1.f,1.f}) for (float weight : {-1.f,1.f}) {
            auto look=base;
            for (const auto& pair : pairs) look.morphs[pair.id]=sign;
            look.morphs["BodyMass"]=weight;
            emit(look);
        }
    }
}
