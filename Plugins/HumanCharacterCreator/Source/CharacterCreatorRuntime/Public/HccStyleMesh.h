#pragma once
#include <bit>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <span>
#include <vector>

namespace hcc {
struct StyleVertex {
    float x,y,z,nx,ny,nz,r,g,b,a,u,v;
};
struct StylePart {
    unsigned side{};
    std::vector<StyleVertex> vertices;
    std::vector<std::uint32_t> indices;
};

// Read only the controlled buffer layout written by export_styles.mjs. Skip the
// glTF JSON and use the validated primitive directory in the binary chunk.
inline std::vector<StylePart> readStyleMesh(std::span<const std::uint8_t> bytes) {
    static_assert(std::endian::native==std::endian::little && sizeof(float)==4);
    if (bytes.size()<36 || bytes.size()>16u*1024*1024) return {};
    auto word=[&](std::size_t at) {
        std::uint32_t result;
        std::memcpy(&result,bytes.data()+at,4);
        return result;
    };
    if (word(0)!=0x46546c67 || word(4)!=2 || word(8)!=bytes.size() || word(16)!=0x4e4f534a)
        return {};
    std::size_t offset=word(12);
    if ((offset&3u) || offset>bytes.size()-36) return {};
    offset+=20;
    if (word(offset)!=bytes.size()-offset-8 || word(offset+4)!=0x004e4942 ||
        word(offset+8)!=0x31534c43) return {};
    const auto count=word(offset+12);
    const std::size_t directory=offset+16;
    if (!count || count>64 || count*16>bytes.size()-directory) return {};
    offset=directory+count*16;
    const auto number=[&](std::size_t at){return std::bit_cast<float>(word(at));};
    std::vector<StylePart> parts(count);
    for (std::uint32_t k=0;k<count;++k) {
        const auto entry=directory+k*16;
        auto& part=parts[k];
        const auto n=word(entry),indexCount=word(entry+4),uv=word(entry+12);
        part.side=word(entry+8);
        if (!n || n>250000 || !indexCount || indexCount>1000000 || indexCount%3 ||
            part.side>2 || uv>1 || n*(32+8*uv)+indexCount*4>bytes.size()-offset) return {};
        const auto normals=offset+12*n,colors=normals+12*n,indices=colors+8*n,tex=indices+4*indexCount;
        part.vertices.resize(n);
        for (std::uint32_t i=0;i<n;++i) {
            auto& v=part.vertices[i];
            const auto p=offset+12*i,q=normals+12*i;
            const auto rg=word(colors+8*i),ba=word(colors+8*i+4);
            constexpr float unit=1.f/65535.f;
            v={number(p),number(p+4),number(p+8),number(q),number(q+4),number(q+8),
               unit*(rg&65535u),unit*(rg>>16),unit*(ba&65535u),unit*(ba>>16),
               uv?number(tex+8*i):0.f,uv?number(tex+8*i+4):0.f};
            for (const float f : {v.x,v.y,v.z,v.nx,v.ny,v.nz,v.u,v.v})
                if ((std::bit_cast<std::uint32_t>(f)&0x7fffffffu)>0x41800000u) return {};
        }
        part.indices.reserve(indexCount);
        for (std::uint32_t i=0;i<indexCount;++i) {
            const auto vertex=word(indices+4*i);
            if (vertex>=n) return {};
            part.indices.push_back(vertex);
        }
        offset=tex+8*uv*n;
    }
    if (offset!=bytes.size()) return {};
    return parts;
}
} // namespace hcc
