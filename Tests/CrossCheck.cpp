// Confirm a browser save after the Travel scenario in Tests/Preview.py.
#include "HccStarter.h"
#include <algorithm>
#include <fstream>
#include <iostream>
int main(int argc, char** argv) {
    if (argc != 2) return 2;
    // Compare an ordered stream of browser saves, one per Heads.json row.
    // Each starts from the standard outfit and hair, with the head ID as name.
    if (std::string_view(argv[1])=="--heads") {
        unsigned count=0;
        for (const auto& head : hcc::headPresets) {
            hcc::Session creator;
            const auto base=hcc::starterLook(head.profile,head.id);
            if (!creator.begin(hcc::starter(),base).empty() || !hcc::applyHead(creator,head.id).empty()) return 4;
            std::string native;
            if (!hcc::encode(hcc::starter(),creator.current(),native).empty()) return 5;
            std::string browser(native.size(),'\0');
            std::cin.read(browser.data(),static_cast<std::streamsize>(browser.size()));
            if (browser!=native) {
                std::cerr << "Browser and C++ head saves differ for " << head.id << '\n';
                return 6;
            }
            ++count;
        }
        if (std::cin.peek()!=std::char_traits<char>::eof()) return 7;
        std::cout << "PASS identical browser and C++ bytes for " << count << " head presets\n";
        return 0;
    }
    std::ifstream file(argv[1], std::ios::binary);
    if (!file) return 3;
    std::string buffer(hcc::MaxPresetBytes+1,'\0');
    file.read(buffer.data(),static_cast<std::streamsize>(buffer.size()));
    if (file.bad() || !file.eof()) return 3;
    buffer.resize(static_cast<std::size_t>(file.gcount()));
    // The older Travel fixture consumed one additional draw. Compare the
    // exact historical bytes before checking that only the retired key is lost.
    const bool legacy=buffer.starts_with("HCC 1\ncatalog 3\n");
    const auto& catalog=legacy ? hcc::starterV3() : hcc::starter();
    hcc::Session session;
    auto a = hcc::starterLook("Male","Travel");
    if (legacy) {
        a.version=3;a.schema=1;
        a.morphs.emplace("Beauty",0.f);
    }
    a.equipment["Outfit"]="OutfitB";
    a.materials["SkinTone"]=.72f;
    if (!session.begin(catalog,a).empty() ||
        !session.setLocked("SkinTone",true).empty() ||
        !hcc::randomizeStarter(session,42).empty()) return 4;
    std::string wire;
    hcc::Appearance loaded;
    const auto problem = hcc::decodeStarter(buffer,loaded);
    if (!problem.empty()) { std::cerr << problem << '\n'; return 5; }
    auto expected=session.current();
    expected.version=5;expected.schema=2;
    expected.morphs.erase("Beauty");
    if (!hcc::encode(catalog,session.current(),wire).empty() || wire!=buffer ||
        loaded!=expected || loaded.version!=5 || loaded.morphs.size()!=76) {
        std::cerr << "Browser and C++ results differ at byte " << std::mismatch(
            buffer.begin(),buffer.end(),wire.begin(),wire.end()).first - buffer.begin() << '\n';
        return 6;
    }
    std::cout << "PASS identical browser and C++ bytes for locked seed 42 and complete preset\n";
    return 0;
}
