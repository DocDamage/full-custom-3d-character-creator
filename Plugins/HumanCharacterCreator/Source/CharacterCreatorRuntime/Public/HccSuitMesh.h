#pragma once

#include <algorithm>
#include <array>
#include <bit>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <numeric>
#include <set>
#include <span>
#include <string>
#include <type_traits>
#include <vector>

// Portable decoder for the small character-lab directory at the start of a
// suit GLB's BIN chunk. The rest of that chunk belongs to ordinary glTF.
namespace hcc {
using SuitPoint = std::array<float,3>;
struct SuitVertex {
    SuitPoint position, normal;
    std::array<std::uint8_t,4> color, bones, weights;
};
struct SuitPart {
    unsigned layer{};
    std::vector<SuitVertex> vertices;
    std::vector<std::uint32_t> indices;
};
struct SuitMesh {
    std::vector<std::string> bones;
    std::vector<SuitPart> parts;
    bool empty() const { return parts.empty(); }
};

namespace suitdetail {
static_assert(std::endian::native==std::endian::little && sizeof(float)==4);
struct Reader {
    std::span<const std::uint8_t> bytes;
    std::size_t offset{};
    std::size_t left() const { return bytes.size()-offset; }
    template<class T> T take() {
        T out{};
        if (sizeof(T)<=left()) {
            std::memcpy(&out,bytes.data()+offset,sizeof(T));
            offset+=sizeof(T);
        }
        return out;
    }
    std::uint32_t word() { return take<std::uint32_t>(); }
    std::string label() {
        const auto raw=take<std::array<char,32>>();
        std::size_t n=0;
        while (n<raw.size() && raw[n]) {
            if (raw[n]<'!' || raw[n]>'~') return {};
            ++n;
        }
        for (std::size_t j=n;j<raw.size();++j) if (raw[j]) return {};
        return {raw.data(),n};
    }
};
inline bool validPoint(const SuitPoint& p) {
    for (float v:p) {
        // Reject infinities and NaNs even in builds with fast-math enabled.
        if ((std::bit_cast<std::uint32_t>(v)&0x7fffffffu)>0x44800000u) return false;
    }
    return true;
}
inline float lengthSquared(const SuitPoint& p) {
    return p[0]*p[0]+p[1]*p[1]+p[2]*p[2];
}
} // namespace suitdetail

inline SuitMesh readSuitMesh(std::span<const std::uint8_t> bytes) {
    using namespace suitdetail;
    if (bytes.size()<40 || bytes.size()>64u*1024*1024 || bytes.size()%4) return {};
    Reader r{bytes};
    if (r.word()!=0x46546c67u || r.word()!=2 || r.word()!=bytes.size()) return {};
    const auto jsonBytes=r.word();
    if (jsonBytes%4 || jsonBytes>bytes.size()-40 || r.word()!=0x4e4f534a) return {};
    r.offset+=jsonBytes;
    const std::size_t binBytes=r.word();
    if (binBytes!=r.left()-4 || r.word()!=0x004e4942 || r.word()!=0x31564c43) return {};
    const auto count=r.word(),bones=r.word();
    if (count<9 || count>256 || !bones || bones>256 || bones*32u>r.left()) return {};
    SuitMesh out;
    std::set<std::string> names;
    for (unsigned i=0;i<bones;++i) {
        const auto name=r.label();
        if (name.empty() || !names.insert(name).second) return {};
        out.bones.push_back(name);
    }
    unsigned mask=0;
    std::size_t totalVertices=0,totalIndices=0;
    out.parts.resize(count);
    for (auto& part:out.parts) {
        if (r.left()<12) return {};
        part.layer=r.word();
        const auto n=r.word(),ic=r.word();
        totalVertices+=n;
        totalIndices+=ic;
        if (part.layer<1 || part.layer>9 || n<3 || totalVertices>400000 ||
            !ic || ic%3 || totalIndices>2000000 || n*36u+ic*4u>r.left()) return {};
        mask|=1u<<(part.layer-1);
        part.vertices.resize(n);
        for (auto& vertex:part.vertices) {
            static_assert(sizeof(SuitVertex)==36 && std::is_trivially_copyable_v<SuitVertex>);
            vertex=r.take<SuitVertex>();
            if (!validPoint(vertex.position) || !validPoint(vertex.normal)) return {};
            const auto len=lengthSquared(vertex.normal);
            if (len<.985f || len>1.015f) return {};
            unsigned sum=0;
            for (std::size_t j=0;j<4;++j) {
                if (vertex.bones[j]>=bones) return {};
                sum+=vertex.weights[j];
            }
            if (sum!=255u) return {};
        }
        part.indices.resize(ic);
        for (auto& index:part.indices) {
            index=r.word();
            if (index>=n) return {};
        }
    }
    if (mask!=511u) return {};
    return out;
}

// The CLF1 sidecar is shared by every suit on a profile. Each deformation
// field is a sparse sample of a real authored shape key, in 1/128 cm units.
struct SuitDelta {
    std::uint16_t sample;
    std::array<std::int16_t,3> shift;
};
struct SuitChannel {
    std::string name;
    std::vector<SuitDelta> changes;
};
struct SuitLink {
    std::array<std::uint16_t,4> samples{};
    std::array<float,4> factors{};
};
struct SuitField {
    std::vector<SuitPoint> points;
    std::vector<SuitChannel> channels;
    std::vector<std::uint16_t> order;

    bool empty() const { return points.empty(); }

    // Balanced kd-tree, stored in-order with each subtree's split at its
    // midpoint. Build once at import, cache one four-neighbour link per vertex.
    void arrange(std::size_t start,std::size_t end,unsigned axis=0) {
        if (end<=start) return;
        const auto middle=(start+end)/2;
        std::nth_element(order.begin()+start,order.begin()+middle,order.begin()+end,
            [this,axis](auto a,auto b) {
                return points[a][axis]==points[b][axis] ? a<b : points[a][axis]<points[b][axis];
            });
        arrange(start,middle,(axis+1)%3);
        arrange(middle+1,end,(axis+1)%3);
    }
    SuitLink bind(const SuitPoint& p) const {
        SuitLink result;
        if (order.size()<4) return result;
        std::array<float,4> dist{1.e12f,1.e12f,1.e12f,1.e12f};
        const auto search=[&](auto& self,std::size_t lo,std::size_t hi,unsigned axis)->void {
            if (lo>=hi) return;
            const auto mid=(lo+hi)/2;
            const auto k=order[mid];
            const auto& q=points[k];
            const SuitPoint d{p[0]-q[0],p[1]-q[1],p[2]-q[2]};
            const auto ds=suitdetail::lengthSquared(d);
            if (ds<dist.back()) {
                unsigned i=3;
                for (;i && ds<dist[i-1];--i) {
                    dist[i]=dist[i-1];
                    result.samples[i]=result.samples[i-1];
                }
                dist[i]=ds;
                result.samples[i]=k;
            }
            const unsigned next=(axis+1)%3;
            if (d[axis]<0) {
                self(self,lo,mid,next);
                if (d[axis]*d[axis]<dist.back()) self(self,mid+1,hi,next);
            } else {
                self(self,mid+1,hi,next);
                if (d[axis]*d[axis]<dist.back()) self(self,lo,mid,next);
            }
        };
        search(search,0,order.size(),0);
        float total=0.f;
        for (unsigned i=0;i<4;++i) {
            result.factors[i]=1.f/(dist[i]+.25f);
            total+=result.factors[i];
        }
        for (auto& value:result.factors) value/=total;
        return result;
    }
};

inline SuitField readSuitField(std::span<const std::uint8_t> bytes) {
    using namespace suitdetail;
    if (bytes.size()<12 || bytes.size()>32u*1024*1024) return {};
    Reader r{bytes};
    if (r.word()!=0x31464c43u) return {};
    const auto n=r.word(),count=r.word();
    if (n<4 || n>65535 || !count || count>512 || r.left()<12u*n) return {};
    SuitField out;
    out.points.resize(n);
    for (auto& p:out.points) {
        p=r.take<SuitPoint>();
        if (!validPoint(p)) return {};
    }
    std::set<std::string> names;
    out.channels.resize(count);
    for (auto& channel:out.channels) {
        if (r.left()<36) return {};
        channel.name=r.label();
        const auto changes=r.word();
        if (channel.name.empty() || !names.insert(channel.name).second ||
            changes>n || changes*8u>r.left()) return {};
        channel.changes.resize(changes);
        int previous=-1;
        for (auto& delta:channel.changes) {
            static_assert(sizeof(SuitDelta)==8 && std::is_trivially_copyable_v<SuitDelta>);
            delta=r.take<SuitDelta>();
            if (delta.sample<=previous || delta.sample>=n) return {};
            previous=delta.sample;
        }
    }
    if (r.left()) return {};
    out.order.resize(n);
    std::iota(out.order.begin(),out.order.end(),std::uint16_t{0});
    out.arrange(0,n);
    return out;
}
} // namespace hcc
