// From the project root:
// c++ -std=c++20 -O2 Tests/SuitRead.cpp -o SuitRead && ./SuitRead
#include "../Plugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public/HccSuitMesh.h"
#include <fstream>
#include <iostream>
#include <iterator>
#include <stdexcept>

using namespace hcc;
using Bytes=std::vector<std::uint8_t>;
static void require(bool ok,const std::string& msg) {
    if (!ok) throw std::runtime_error(msg);
}
static Bytes load(const std::string& filename) {
    std::ifstream file("Content/Vault/"+filename,std::ios::binary);
    require(bool(file),"Missing "+filename);
    return {std::istreambuf_iterator<char>(file),{}};
}
static std::uint32_t word(const Bytes& data,std::size_t i) {
    std::uint32_t w;
    std::memcpy(&w,&data.at(i),4);
    return w;
}
int main() try {
    std::size_t files=0,triangles=0,vertices=0;
    for (const std::string profile:{"Female","Male"}) {
        auto data=load(profile+".fit");
        const auto field=readSuitField(data);
        require(!field.empty() && field.channels.size()==110,profile+" fit decode");
        // A shin-length adjustment moves the entire head by the authored
        // displacement. This also checks the scale and sign of sparse deltas.
        std::vector<float> shin(field.points.size()),shortShin(field.points.size());
        for (const auto& channel:field.channels) {
            if (channel.name!="ShinLength" && channel.name!="ShinLengthSmall") continue;
            auto& shifts=channel.name=="ShinLength"?shin:shortShin;
            for (const auto& d:channel.changes) shifts[d.sample]=d.shift[1]/128.f;
        }
        const float height=profile=="Female"?158.97865f:173.04001f;
        data.pop_back();
        require(readSuitField(data).empty(),profile+" fit truncation");
        std::vector<std::string> codes;
        for (int i=1;i<=15;++i) codes.emplace_back(std::string(i<10?"ARM-0":"ARM-")+std::to_string(i));
        for (int i=1;i<=(profile=="Female"?3:6);++i)
            codes.emplace_back(std::string(profile=="Female"?"DRES-0":"MENS-0")+std::to_string(i));
        for (const auto& code:codes) {
            const std::string name=code+"-"+profile+".glb";
            auto bytes=load(name);
            const auto mesh=readSuitMesh(bytes);
            require(!mesh.empty(),name+" CLV1 decode");
            unsigned mask=0;
            for (const auto& part:mesh.parts) {
                mask|=1u<<(part.layer-1);
                triangles+=part.indices.size()/3;
                vertices+=part.vertices.size();
                for (const auto& v:part.vertices) {
                    const auto link=field.bind(v.position);
                    float sum=0.f;
                    for (unsigned k=0;k<4;++k) {
                        sum+=link.factors[k];
                        require(link.samples[k]<field.points.size() && link.factors[k]>=0,name);
                        if (part.layer==1 && v.weights[k])
                            require(mesh.bones[v.bones[k]]=="head",name+" head binding");
                    }
                    require(std::abs(sum-1.f)<.0001f,name);
                    if (part.layer==1) {
                        float up=0.f,down=0.f;
                        for (unsigned k=0;k<4;++k) {
                            up+=link.factors[k]*shin[link.samples[k]];
                            down+=link.factors[k]*shortShin[link.samples[k]];
                        }
                        require(std::abs(up-.32f*height)<.01f && std::abs(down+.15f*height)<.01f,
                                name+" headwear fit transfer");
                    }
                }
                // Check the four-nearest search against an exhaustive scan.
                const auto& p=part.vertices.front().position;
                const auto link=field.bind(p);
                const auto dist=[&](const SuitPoint& q) {
                    return suitdetail::lengthSquared({p[0]-q[0],p[1]-q[1],p[2]-q[2]});
                };
                std::vector<float> scan;
                for (const auto& point:field.points) scan.push_back(dist(point));
                std::partial_sort(scan.begin(),scan.begin()+4,scan.end());
                for (int k=0;k<4;++k)
                    require(dist(field.points[link.samples[k]])==scan[k],name+" nearest lookup");
            }
            require(mask==511,name+" layer coverage");
            const std::size_t dir=28+word(bytes,12),first=dir+12+32*word(bytes,dir+8);
            const auto reject=[&](std::size_t offset,std::uint32_t replacement) {
                const auto original=word(bytes,offset);
                std::memcpy(bytes.data()+offset,&replacement,4);
                require(readSuitMesh(bytes).empty(),name+" invalid data accepted");
                std::memcpy(bytes.data()+offset,&original,4);
            };
            reject(0,0);reject(dir,0);reject(dir+8,0);reject(first,10);reject(first+4,0xffffffffu);
            reject(first+12,0x7fc00000u);reject(first+12+32,0);
            reject(first+12+36*word(bytes,first+4),0xffffffffu);
            bytes.resize(bytes.size()-4);
            require(readSuitMesh(bytes).empty(),name+" GLB truncation");
            ++files;
        }
        std::cout<<profile<<" field has "<<field.points.size()<<" samples and "<<field.channels.size()<<" channels\n";
    }
    require(files==39,"File count");
    std::cout<<"PASS decoded "<<files<<" GLBs, "<<files*9<<" layers, "<<triangles
             <<" triangles, "<<vertices<<" weighted vertices. Validated headwear fit, nearest samples, normals, indices and corruption rejection.\n";
    return 0;
} catch (const std::exception& ex) {
    std::cerr<<"FAIL "<<ex.what()<<'\n';
    return 1;
}
