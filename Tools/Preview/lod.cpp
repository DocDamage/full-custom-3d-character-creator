// Offline, endpoint-only quadric simplification for pack.py. Each output
// corner references an original skinned, textured and morphable glTF vertex.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <map>
#include <stdexcept>
#include <tuple>
#include <vector>
using namespace std;

struct Vec {
    double x,y,z;
    Vec operator-(Vec b)const{return {x-b.x,y-b.y,z-b.z};}
    Vec operator*(double t)const{return {x*t,y*t,z*t};}
    double dot(Vec b)const{return x*b.x+y*b.y+z*b.z;}
    Vec cross(Vec b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
    double length2()const{return dot(*this);}
    Vec unit()const{return (*this)*(1./sqrt(max(1.e-30,length2())));}
};
struct Quadric {
    // Upper triangle of the sum of weighted plane outer products.
    double q[10]{};
    void add(Vec n,Vec p,double w){
        double a[4]={n.x,n.y,n.z,-n.dot(p)};
        int k=0;
        for(int i=0;i<4;i++)for(int j=i;j<4;j++)q[k++]+=a[i]*a[j]*w;
    }
    void merge(const Quadric& b){for(int i=0;i<10;i++)q[i]+=b.q[i];}
    double error(Vec p)const{
        double x=p.x,y=p.y,z=p.z;
        return max(0.,x*x*q[0]+2*x*(y*q[1]+z*q[2]+q[3])+
            y*y*q[4]+2*y*(z*q[5]+q[6])+z*z*q[7]+2*z*q[8]+q[9]);
    }
};
struct Vertex {
    Vec p;
    Quadric q;
    vector<int> faces;
    bool border=false;
    int pass=0;
};
struct Corner {
    int vertex;
    Vec normal;
    uint8_t joint[4];
    float weight[4];
    double skin(const Corner& b)const{
        double s=0;
        for(int i=0;i<4;i++){
            s+=weight[i]*weight[i]+b.weight[i]*b.weight[i];
            for(int j=0;j<4;j++)if(joint[i]==b.joint[j])s-=2.*weight[i]*b.weight[j];
        }
        return max(0.,s);
    }
};
struct Face {
    int part,c[3],v[3];
    int where(int id)const{return id==v[0]?0:id==v[1]?1:id==v[2]?2:-1;}
    bool live=true;
};
struct Part { int first,remaining; };
template<class T>T read(ifstream& in){
    T a;in.read(reinterpret_cast<char*>(&a),sizeof a);return a;
}
template<class T>void write(ofstream& out,T a){
    out.write(reinterpret_cast<const char*>(&a),sizeof a);
}
struct Surface {
    vector<Corner> corners;
    vector<Vertex> vertices;
    vector<Face> faces;
    vector<Part> parts;
    int count=0,pass=0;
    Surface(ifstream& in){
        // Weld only for topology. A UV or material seam still has separate
        // glTF corners and every affected side must map to a matching side.
        map<array<float,3>,int> weld;
        int n=read<uint32_t>(in);
        for(int p=0;p<n;p++){
            int v=read<uint32_t>(in),t=read<uint32_t>(in);
            int first=int(corners.size());parts.push_back({first,t});
            corners.resize(first+v);
            for(int i=first;i<first+v;i++){
                auto xyz=read<array<float,3>>(in);
                auto id=weld.emplace(xyz,int(vertices.size()));
                if(id.second){
                    Vertex vert{};vert.p={xyz[0],xyz[1],xyz[2]};vertices.push_back(vert);
                }
                corners[i].vertex=id.first->second;
            }
            for(int i=first;i<first+v;i++)
                corners[i].normal={read<float>(in),read<float>(in),read<float>(in)};
            for(int i=first;i<first+v;i++)in.read((char*)corners[i].joint,4);
            for(int i=first;i<first+v;i++)in.read((char*)corners[i].weight,16);
            for(int i=0;i<t;i++){
                Face f{};f.part=p;
                for(int k=0;k<3;k++){
                    f.c[k]=first+read<uint16_t>(in);
                    f.v[k]=corners.at(f.c[k]).vertex;
                }
                Vec a=vertices[f.v[0]].p,b=vertices[f.v[1]].p,c=vertices[f.v[2]].p;
                Vec normal=(b-a).cross(c-a);
                if(normal.length2()<1.e-21){parts[p].remaining--;continue;}
                for(int j:f.v){
                    vertices[j].faces.push_back(int(faces.size()));
                    vertices[j].q.add(normal.unit(),a,1.);
                }
                faces.push_back(f);
            }
        }
        count=int(faces.size());
        for(const Face& f:faces)for(int k=0;k<3;k++){
            int i=f.v[k],j=f.v[(k+1)%3];
            int shared=0;
            for(int id:vertices[i].faces)shared+=faces[id].where(j)>=0;
            if(shared!=1)continue;
            vertices[i].border=vertices[j].border=true;
            Vec a=vertices[i].p,b=vertices[j].p,c=vertices[f.v[(k+2)%3]].p;
            Vec plane=(b-a).cross((b-a).cross(c-a)).unit();
            for(int m:{i,j})vertices[m].q.add(plane,a,8.);
        }
    }
    // Check the link condition, seam compatibility, section survival and
    // winding before changing anything in the one-ring.
    bool collapse(int u,int v){
        auto& a=vertices[u];auto& b=vertices[v];
        if(a.pass==pass || b.pass==pass || (a.border&&!b.border))return false;
        int gone[2],src[2],dst[2],shared=0;
        for(int h:a.faces){
            auto& f=faces[h];
            int k=f.where(v);
            if(k<0)continue;
            if(shared==2 || parts[f.part].remaining<=2)return false;
            src[shared]=f.c[f.where(u)];dst[shared]=f.c[k];gone[shared++]=h;
        }
        if(!shared || (a.border&&shared!=1))return false;
        if(shared==2 && src[0]==src[1] && dst[0]!=dst[1])return false;
        auto mapped=[&](int orig){return orig==src[0]?dst[0]:
                      shared==2&&orig==src[1]?dst[1]:-1;};
        for(int h:a.faces){
            auto& f=faces[h];
            if(f.where(v)>=0)continue;
            int k=f.where(u);
            if(mapped(f.c[k])<0)return false;
            int x=f.v[(k+1)%3],y=f.v[(k+2)%3];
            Vec p=vertices[x].p,edge=vertices[y].p-p;
            Vec old=edge.cross(a.p-p),now=edge.cross(b.p-p);
            if(now.length2()<1.e-20 ||
               old.dot(now)<.25*sqrt(old.length2()*now.length2()))return false;
            for(int l:b.faces){
                auto& other=faces[l];
                bool hasX=other.where(x)>=0,hasY=other.where(y)>=0;
                if(hasX&&hasY)return false;
                for(int id:{x,y})if(other.where(id)>=0 && faces[gone[0]].where(id)<0 &&
                    (shared==1 || faces[gone[1]].where(id)<0))return false;
            }
        }
        for(int h:a.faces){
            auto& f=faces[h];int k=f.where(u);
            if(f.where(v)<0){
                f.c[k]=mapped(f.c[k]);f.v[k]=v;b.faces.push_back(h);
            }else{
                f.live=false;parts[f.part].remaining--;count--;
                for(int i:f.v)if(i!=u){
                    auto& adj=vertices[i].faces;
                    adj.erase(remove(adj.begin(),adj.end(),h),adj.end());
                }
            }
        }
        b.q.merge(a.q);a.faces.clear();a.pass=b.pass=pass;
        return true;
    }
    void reduce(int target){
        // Rescore batches of independent vertex pairs. Penalize changes in
        // the shading normal and bone-weight distribution along each edge.
        while(count>target){
            ++pass;
            vector<tuple<double,int,int>> queue;
            for(auto& f:faces)if(f.live)for(int k=0;k<3;k++){
                int j=(k+1)%3,u=f.v[k],v=f.v[j];
                auto& a=vertices[u];auto& b=vertices[v];
                auto& c=corners[f.c[k]];auto& d=corners[f.c[j]];
                double bend=(c.normal-d.normal).length2();
                double base=(a.p-b.p).length2()*(.006+.09*bend+.25*c.skin(d));
                if(!a.border||b.border)queue.emplace_back(base+a.q.error(b.p),u,v);
                if(!b.border||a.border)queue.emplace_back(base+b.q.error(a.p),v,u);
            }
            sort(queue.begin(),queue.end());
            int start=count;
            for(auto [cost,u,v]:queue){
                collapse(u,v);
                if(count<=max(target,start*4/5))break;
            }
            if(count==start)break;
        }
    }
    void emit(ofstream& out)const{
        for(auto& p:parts)write<uint32_t>(out,p.remaining*3);
        for(auto& f:faces)if(f.live)for(int i:f.c)
            write<uint16_t>(out,i-parts[f.part].first);
    }
};
int main(int argc,char** argv){
    if(argc!=3)return 1;
    ifstream in(argv[1],ios::binary);ofstream out(argv[2],ios::binary);
    in.exceptions(ios::badbit|ios::failbit);out.exceptions(ios::badbit|ios::failbit);
    auto meshes=read<uint32_t>(in);
    for(uint32_t m=0;m<meshes;m++){
        auto targets=read<array<uint32_t,3>>(in);
        Surface surface(in);
        for(auto n:targets){surface.reduce(int(n));surface.emit(out);}
    }
}
