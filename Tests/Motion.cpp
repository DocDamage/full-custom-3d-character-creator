#include "HccMotion.h"
#include "HccStarter.h"
#include "HccStyleMesh.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <iterator>
#include <string>

using namespace hcc::motion;
int main() {
    int checked=0,chains=0,vertices=0;
    const auto check=[&](std::string code,bool wing) {
        std::ifstream file((wing?"Content/Styles/":"Content/Vault/")+code+".glb",std::ios::binary);
        assert(file);
        std::vector<std::uint8_t> bytes{std::istreambuf_iterator<char>(file),{}};
        const auto parts=hcc::readStyleMesh(bytes);
        assert(!parts.empty());
        for (unsigned side=wing?1:0;side<=(wing?2u:0u);++side) {
            ++chains;
            Rig rig;
            double width=0.;
            std::vector<Point> bind;
            for (const auto& part:parts) if (part.side==side) {
                for (const auto& v:part.vertices) {
                    width=std::max(width,std::abs(100.*v.x));
                    bind.push_back({100.*v.x,100.*v.y,100.*v.z});
                }
            }
            assert(!bind.empty());
            rig.build(code,side==1?-1:side==2?1:0,width);
            assert(rig.links>=2 && !rig.joints.empty());
            const auto count=static_cast<int>(bind.size());
            vertices+=count;
            std::vector<Weight> weights;
            for (int i=0;i<count;++i) {
                const auto w=rig.weight(bind[i],i,count);
                assert(w.joint>=0 && w.joint+1<static_cast<int>(rig.joints.size()));
                assert(w.mix>=0. && w.mix<=1.);
                weights.push_back(w);
            }
            const Playback pref;
            assert(pref.resolved(wing,Body::Rest).amount==0.);
            assert(pref.resolved(wing,Body::Walk).amount>0.);
            for (const auto action:{Action::Auto,wing?Action::Flap:Action::Wag,
                wing?Action::Glide:Action::Sway,wing?Action::Flutter:Action::Swim}) {
                const Playback p{action,2.,1.5};
                const auto play=p.resolved(wing,action==Action::Auto?Body::Walk:Body::Rest);
                double peak=0.;
                for (int tick=0;tick<10;++tick) {
                    rig.fold=tick*.14;
                    rig.evaluate(play,tick*tau*.1);
                    for (int j=0;j<count;++j) {
                        const Point diff=rig.position(bind[j],weights[j])-bind[j];
                        const Point normal=rig.direction({1,0,0},weights[j]);
                        if (!(std::isfinite(diff.dot(diff)) && normal.dot(normal)>.7)) { std::cerr<<code<<" "<<static_cast<int>(action)<<" "<<tick<<" "<<normal.dot(normal)<<"\n"; return std::abort(); }
                        peak=std::max(peak,diff.dot(diff));
                    }
                }
                assert(peak>1.);
            }
            rig.evaluate(pref.resolved(wing,Body::Rest),1.);
            for (int j=0;j<count;++j) {
                const Point diff=rig.position(bind[j],weights[j])-bind[j];
                assert(diff.dot(diff)<1.e-14);
            }
        }
        ++checked;
    };
    for (const auto& item:hcc::styles) if (std::string_view(item.slot)=="Wings") check(item.code,true);
    for (const auto& item:hcc::vaultAccessories) if (std::string_view(item.slot)=="Tail") check(item.code,false);
    assert(checked==90 && chains==150 && vertices==794947);
    std::cout<<"PASS portable C++ attachment motion for "<<checked<<" GLBs, "<<chains<<" articulated components, "
             <<vertices<<" weighted vertices. Finite positions and normals, full pose reset.\n";
}
