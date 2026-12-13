#include "HccStarter.h"
#include "HccStyleMesh.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <iterator>
int main(){
    using namespace hcc;
    static_assert(std::size(vaultSuits)==24 && std::size(vaultAccessories)==222);
    size_t triangles=0;
    for (const auto& item:vaultAccessories) {
        std::ifstream file("Content/Vault/"+std::string(item.code)+".glb",std::ios::binary);
        assert(file);
        std::vector<std::uint8_t> bytes{std::istreambuf_iterator<char>(file),{}};
        auto parts=readStyleMesh(bytes);
        assert(!parts.empty());
        for(const auto& p:parts){
            assert(!p.vertices.empty() && !p.indices.empty() && p.side==0);
            for(const auto& v:p.vertices){
                const float len=v.nx*v.nx+v.ny*v.ny+v.nz*v.nz;
                assert(len>.995f && len<1.005f);
            }
            triangles+=p.indices.size()/3;
        }
    }
    std::cout<<"PASS 222 mounted accessories and "<<triangles<<" triangles\n";
    for (const std::string sex:{"Female","Male"}){
        Session s;
        assert(s.begin(starter(),starterLook(sex,"New")).empty());
        for (const auto& suit:vaultSuits){
            const auto error=chooseVault(s,"Suit",suit.code);
            if(*suit.profile && sex!=suit.profile){assert(!error.empty());continue;}
            assert(error.empty());
            for(int k=1;k<=9;k++){
                const auto id=std::to_string(k);
                assert(styleId(s.current(),"Layer"+id)==std::string(suit.code)+"."+id);
            }
            assert(visibleParts(s.current()).size()==(hairCovered(s.current())?2u:3u));
        }
        for (const auto& item:vaultAccessories) {
            assert(chooseVault(s,item.slot,item.code).empty());
            assert(styleId(s.current(),item.slot)==item.code);
        }
        assert(chooseVault(s,"Suit","ARM-01").empty()&&hairCovered(s.current()));
        assert(!s.current().equipment.contains("Horns"));
        assert(chooseVault(s,"Horns","HN-02").empty()&&!hairCovered(s.current()));
        assert(s.undo()&&hairCovered(s.current()));
        assert(chooseVault(s,"Layer1","").empty()&&!hairCovered(s.current()));
        assert(!chooseVault(s,"Tail","HN-01").empty());
        assert(!chooseVault(s,"Layer2","ARM-01.7").empty());
        assert(!chooseVault(s,"Suit","Unknown").empty());
        assert(chooseVault(s,"Suit","").empty());
        assert(visibleParts(s.current()).size()==3u);
    }
    std::string line,data;unsigned n=0;
    while(std::getline(std::cin,line)){
        data+=line+"\n";if(line!="end")continue;
        Appearance a;
        assert(decodeStarter(data,a).empty());
        std::string echo;
        assert(encode(starter(),a,echo).empty()&&data==echo);
        ++n;data.clear();
    }
    assert(n==503 && data.empty());
    std::cout<<"PASS byte equality on 503 JS to C++ vault saves, slot validation, conflict handling and undo\n";
}
