#pragma once
#include <algorithm>
#include <cmath>
#include <string_view>
#include <vector>

// The preview and the native procedural renderer share the same centreline
// guides, rate controls and joint curves. Keep this math independent of UE.
namespace hcc::motion {
constexpr double tau=6.283185307179586;
enum class Action { Auto, Still, Glide, Flap, Flutter, Sway, Wag, Swim };
enum class Body { Rest, Idle, Walk };
struct Playback {
    Action action=Action::Auto;
    double speed=1., amount=1.;
    Playback resolved(bool wing,Body body) const {
        Playback play=*this;
        if (!amount || action==Action::Still || (action==Action::Auto && body==Body::Rest))
            return {Action::Still,0,0};
        if (action==Action::Auto) {
            const bool walk=body==Body::Walk;
            play.action=wing ? (walk ? Action::Flap : Action::Glide) : (walk ? Action::Wag : Action::Sway);
            play.speed*=walk ? .96 : .31;
            play.amount*=walk ? .58 : .70;
        } else {
            constexpr double rates[]={0,0,.39,.89,2.46,.42,1.22,.79};
            play.speed*=rates[static_cast<unsigned>(action)];
        }
        return play;
    }
};
struct Point {
    double x=0.,y=0.,z=0.;
    Point operator+(Point b) const { return {x+b.x,y+b.y,z+b.z}; }
    Point operator-(Point b) const { return {x-b.x,y-b.y,z-b.z}; }
    Point operator*(double v) const { return {x*v,y*v,z*v}; }
    double dot(Point b) const { return x*b.x+y*b.y+z*b.z; }
    Point cross(Point b) const { return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x}; }
};
struct Rotation {
    Point v;
    double w=1.;
    Point rotate(Point p) const {
        const Point d=v.cross(p)*2.;
        return p+d*w+v.cross(d);
    }
    Rotation operator*(Rotation other) const {
        return {v*other.w+other.v*w+v.cross(other.v),w*other.w-v.dot(other.v)};
    }
};
inline Rotation angles(Point a,bool wing) {
    const Rotation x={{std::sin(a.x*.5),0,0}, std::cos(a.x*.5)};
    const Rotation y={{0,std::sin(a.y*.5),0}, std::cos(a.y*.5)};
    const Rotation z={{0,0,std::sin(a.z*.5)}, std::cos(a.z*.5)};
    return wing ? y*z*x : y*x*z;
}
struct Weight {
    int joint=0;
    double mix=0.;
};
struct Transform {
    Rotation orientation;
    Point offset;
    Point apply(Point p) const { return orientation.rotate(p)+offset; }
};

inline std::vector<Point> path(int variant,int& links) {
    switch (variant) {
#include "HccMotionPaths.inl"
        default: links=0; return {};
    }
}

struct Rig {
    int side=0,links=0,variant=0;
    double fold=0.,flex=1.;
    std::vector<Point> rest;
    std::vector<Transform> joints;

    void build(std::string_view code,int sign,double extent) {
        side=sign;
        rest.clear();
        if (side) {
            flex=code.starts_with("MECH") ? .22 : code.starts_with("INS") ? .57 : 1.;
            links=7;
            for (int i=0;i<links;++i) {
                const double x=6.+(.91*extent-6.)*i/6.;
                rest.push_back({side*x,0.,-7.-.16*x-.0015*x*x});
            }
        } else {
            variant=code.size()==5 ? (code[3]-'0')*10+(code[4]-'0') : 0;
            rest=path(variant,links);
        }
        joints.assign(rest.size(),Transform{});
    }
    Weight weight(Point p,int index,int count) const {
        const int branches=static_cast<int>(rest.size())/links;
        const int base=(index*branches/count)*links;
        double along=0.;
        if (side) {
            along=std::clamp((p.x-rest[0].x)/(rest.back().x-rest[0].x),0.,1.)*(links-1);
        } else {
            double distance=1.e30;
            for (int i=0;i<links-1;++i) {
                const Point span=rest[base+i+1]-rest[base+i],delta=p-rest[base+i];
                const double f=std::clamp(delta.dot(span)/span.dot(span),0.,1.);
                const Point d=delta-span*f;
                const double square=d.dot(d);
                if (square<distance) {distance=square;along=i+f;}
            }
        }
        const int j=std::min(links-2,static_cast<int>(along));
        return {base+j,along-j};
    }
    Point wingAngles(int i,Playback play,double t) const {
        const bool glide=play.action==Action::Glide,flutter=play.action==Action::Flutter;
        const double u=double(i)/(links-1);
        const double lift=(glide?.077:flutter?.16:.305)*play.amount;
        const double sweep=(glide?.05:flutter?.117:.178)*play.amount;
        const double phase=t-u*(flex<.3?.47:flutter?1.5:2.35);
        const double beat=std::sin(phase)+.13*std::sin(2*phase+.25);
        const double stop=std::clamp(fold/1.27,0.,1.);
        if (!i) return {lift*.23*std::sin(t+.65),
            side*sweep*((.82-1.5*stop)+.75*std::cos(t)),
            side*lift*(.90-.48*stop)*beat};
        const double wrist=.41+.59*std::sin(tau*.5*u);
        return {lift*flex*wrist*.086*std::cos(phase),
            side*sweep*flex*wrist*.135*(std::sin(phase+.88)-stop),
            side*lift*flex*wrist*(.21*beat-.105*std::cos(phase))*(1.-.6*stop)};
    }
    Point tailAngles(int i,int branch,Playback play,double t) const {
        const int k=variant;
        const bool fan=k==24||k==30,swim=play.action==Action::Swim,wag=play.action==Action::Wag;
        const double u=double(i)/(links-1),lag=swim?6.14:wag?2.54:3.68;
        const double phase=t-u*lag+(k==24?(branch-4)*.32:k==30?branch*.1:0.);
        const double wave=std::sin(phase)+.12*std::sin(2.*phase-.37);
        const double size=fan?.54:k==6&&swim?.52:k==13?.51:k==23?.62:k==7||k==8?.82:1.;
        const double gain=play.amount*size*(swim?1.92:wag?.86:.63);
        const double bend=gain*(i?(.91+.62*u)/(links-1):swim?.059:.171);
        const double lateral=bend*wave;
        const double rise=bend*(swim?.28:.21)*(1.+std::sin(phase*2.+.28));
        return {rise,-lateral,lateral*(k==8?.91:.43)};
    }
    void evaluate(Playback play,double phase) {
        // Compose local rotations about the authored joints. Each transform
        // includes the inverse bind translation for direct vertex skinning.
        for (int j=0;j<static_cast<int>(joints.size());++j) {
            const int i=j%links;
            const Transform parent=i ? joints[j-1] : Transform{};
            const Point a=side ? wingAngles(i,play,phase) : tailAngles(i,j/links,play,phase);
            const Rotation r=parent.orientation*angles(a,side!=0);
            joints[j]={r,parent.apply(rest[j])-r.rotate(rest[j])};
        }
    }
    Point position(Point p,Weight w) const {
        return joints[w.joint].apply(p)*(1.-w.mix)+joints[w.joint+1].apply(p)*w.mix;
    }
    Point direction(Point p,Weight w) const {
        return joints[w.joint].orientation.rotate(p)*(1.-w.mix)+joints[w.joint+1].orientation.rotate(p)*w.mix;
    }
};
} // namespace hcc::motion
