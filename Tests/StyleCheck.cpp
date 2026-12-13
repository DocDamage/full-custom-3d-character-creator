#include "HccStarter.h"
#include "HccStyleMesh.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <iterator>

int main() {
    using namespace hcc;
    static_assert(std::size(styles)==180 && std::size(styleChoices)==49);
    std::size_t triangles=0;
    for (const auto& style:styles) {
        std::ifstream file("Content/Styles/"+std::string(style.code)+".glb",std::ios::binary);
        assert(file);
        std::vector<std::uint8_t> bytes{std::istreambuf_iterator<char>(file),{}};
        auto sections=readStyleMesh(bytes);
        assert(!sections.empty());
        unsigned mask=0;
        for (const auto& section:sections) {
            triangles+=section.indices.size()/3;
            mask|=1u<<section.side;
            for (const auto& v:section.vertices) {
                const float q=v.nx*v.nx+v.ny*v.ny+v.nz*v.nz;
                assert(q>.995f && q<1.005f);
            }
        }
        assert(mask==(std::string_view(style.slot)=="Wings"?7u:1u));
        bytes[0]^=1;assert(readStyleMesh(bytes).empty());bytes[0]^=1;
        bytes.pop_back();assert(readStyleMesh(bytes).empty());
    }
    std::cout<<"PASS portable reader decoded all 180 GLB files, "<<triangles<<" triangles, tested normals, pivots, truncation and invalid header rejection\n";
    for (const std::string profile:{"Female","Male"}) {
        Session session;
        assert(session.begin(starter(),starterLook(profile,"Styles")).empty());
        for (const auto& item:styles) {
            assert(chooseStyle(session,item.slot,item.code).empty());
            const auto& look=session.current();
            assert(styleId(look,item.slot)==item.code);
            assert(visibleParts(look).size()==2);
            if (std::string_view(item.slot)=="Cape") assert(hairCovered(look)==item.hood);
        }
        assert(chooseStyle(session,"Dye","Jade").empty());
        assert(chooseStyle(session,"Span","Span135").empty());
        assert(chooseStyle(session,"Fold","Fold55").empty());
        assert(chooseStyle(session,"Wings","").empty());
        assert(styleValue(session.current(),"Fold",0)==0 && styleValue(session.current(),"Span",100)==100);
        assert(session.undo() && styleValue(session.current(),"Fold",0)==55);
        assert(chooseStyle(session,"Cape","CP-04").empty() && hairCovered(session.current()));
        assert(chooseStyle(session,"Head","DawnHead").empty() && styleId(session.current(),"Cape").empty());
        assert(chooseStyle(session,"Hair","Hair").empty() && !session.current().equipment.contains("Dye"));
        assert(!chooseStyle(session,"Dye","Ink").empty());
    }
    std::cout<<"PASS style selection, hood, helmet, hair, setting dependencies and undo on both profiles\n";
    std::string line,data;unsigned n=0;
    while (std::getline(std::cin,line)) {
        data+=line+"\n"; if (line!="end") continue;
        Appearance a;
        assert(decodeStarter(data,a).empty());
        assert(a.profile==(n<60?"Female":"Male"));
        assert(findStyle(styleId(a,"Hair")) && findStyle(styleId(a,"Cape")) && findStyle(styleId(a,"Wings")));
        assert(styleValue(a,"Span",100)==50+5*((n%60)%23));
        assert(styleValue(a,"Fold",0)==5*((n%60)%16));
        std::string echo;
        assert(encode(starter(),a,echo).empty() && data==echo);
        ++n;data.clear();
    }
    assert(n==120 && data.empty());
    std::cout<<"PASS 120 browser saves parsed and re-encoded byte-for-byte by C++\n";
}
