#include "HccStarter.h"
#include "HccShaderSections.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <iterator>

int main() {
    using namespace hcc;
    static_assert(std::size(shaderStyles)==11);
    for (const auto& row:shaderSections) assert(colorRegion(row.region));
    for (const auto& span:broochSpans) assert(colorRegion("Capes."+std::string(span.code)+".Clasp"));
    std::ifstream file("Tests/Shader_Travel.hcc",std::ios::binary);
    std::string wire{std::istreambuf_iterator<char>(file),{}};
    Appearance a;
    assert(decodeStarter(wire,a).empty());
    std::string text;
    assert(encode(starter(),a,text).empty() && text==wire);
    assert(a.render.style=="NoirInk" && shaderValue(a.render,"Coverage")==55);
    auto r=a.render;
    assert(resolveColor(r,colorRegion("Capes.CP-06.Clasp"))->mode=="Monochrome");
    r.colors.at("Capes.CP-06.Clasp").enabled=false;
    assert(resolveColor(r,colorRegion("Capes.CP-06.Clasp"))->mode=="Original");
    assert(resolveColor(r,colorRegion("Capes.CP-05.Clasp"))==nullptr);
    Session x,y;
    assert(x.begin(starter(),a).empty() && y.begin(starter(),a).empty());
    r.style="Realistic";
    assert(x.setRender(r).empty() && y.current()==a && x.current()!=a);
    assert(!resolveColor(x.current().render,colorRegion("Eyes.Left.Iris")));
    assert(x.undo() && x.current()==a && x.redo() && x.current().render==r);
    assert(chooseStyle(x,"Cape","CP-06").empty() && chooseStyle(x,"Cape","").empty() && x.current().render==r);
    assert(randomizeStarter(x,527).empty() && randomizeStarter(y,527).empty());
    assert(x.current().morphs==y.current().morphs && y.current().render==a.render);
    auto b=a;
    b.render=r;
    std::string k1,k2;
    assert(key(starter(),a,0,k1).empty() && key(starter(),b,0,k2).empty() && k1!=k2);
    BuildQueue q;
    assert(q.submit(starter(),a,0).empty());
    auto first=q.start();
    assert(first && q.submit(starter(),b,0).empty() && q.finish(first->token,true)==Completion::Stale);
    auto last=q.start();
    assert(last && last->key==first->key && last->appearance.render==r && q.finish(last->token,true)==Completion::Commit);
    const auto original=a;
    for (std::size_t n=0;n<wire.size();++n) assert(!decodeStarter(std::string_view(wire).substr(0,n),a).empty() && original==a);
    auto bad=[&](const std::string& from,const std::string& to){
        auto bytes=wire;const auto at=bytes.find(from);
        assert(at!=std::string::npos);
        bytes.replace(at,from.size(),to);
        assert(!decodeStarter(bytes,a).empty() && a==original);
    };
    bad("ea1634","ff12x3");bad("ea1634","FFAABB");bad("ea1634","-");
    bad("defaults 1","defaults 2");bad("HCC 2","HCC 1");bad("catalog 5","catalog 4");
    bad("colors 5","colors 769");bad("Capes.CP-06.Clasp","Capes.CP-06");
    bad("NoirInk Hair 75","NoirInk Hair 72");bad("NoirInk Hair 75","NoirInk Edge 20");
    bad("NoirInk Hair 75","NoirInk Strength 75");bad("Eyes.Left.Iris","Eyes.Unknown");
    bad("shader NoirInk","shader None");bad(" 0 Original"," 2 Original");
    std::string line,data;unsigned count=0;
    while (std::getline(std::cin,line)) {
        data+=line+"\n";if(line!="end")continue;
        Appearance state;
        assert(decodeStarter(data,state).empty() && encode(starter(),state,text).empty() && text==data);
        if(count==11) {
            assert(state.render.colors.size()==768 && state.render.tweaks.size()==std::size(shaderControls));
            auto over=state;
            for (const auto& region:colorRegions)
                if (over.render.colors.try_emplace(region.id).second) break;
            assert(!encode(starter(),over,text).empty());
            assert(!x.apply(over).empty());
        }
        std::cout<<text;
        data.clear();++count;
    }
    assert(count==12&&data.empty());
    std::cerr<<"PASS strict validation, "<<wire.size()<<" truncations, independent avatars, undo/redo, dormant choices, stale callbacks and cache keys\n";
}
