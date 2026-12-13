// Full-resolution shell contacts, compiled for the offline editor by buildContacts.mjs.
// All coordinates are character-local centimetres. No libc, heap allocator or imports.
using I = unsigned;
struct V {
  float x,y,z;
  V operator+(V b) const {return {x+b.x,y+b.y,z+b.z};}
  V operator-(V b) const {return {x-b.x,y-b.y,z-b.z};}
  V operator*(float s) const {return {x*s,y*s,z*s};}
  float dot(V b) const {return x*b.x+y*b.y+z*b.z;}
  V cross(V b) const {return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
  float length2() const {return dot(*this);}
  float at(int k) const {return k==0?x:k==1?y:z;}
};
static float lo(float a,float b){return a<b?a:b;}
static float hi(float a,float b){return a>b?a:b;}
static float mag(float x){return __builtin_fabsf(x);}
static V unit(V a){return a*(1/__builtin_sqrtf(a.length2()));}
static constexpr float gap=.035f;
struct Box {
  V l,h;
  void add(V p){
    l={lo(l.x,p.x),lo(l.y,p.y),lo(l.z,p.z)};
    h={hi(h.x,p.x),hi(h.y,p.y),hi(h.z,p.z)};
  }
  void merge(Box b){add(b.l);add(b.h);}
  bool overlaps(const Box& b) const {
    return !(h.x+gap<b.l.x||h.y+gap<b.l.y||h.z+gap<b.l.z||
             b.h.x+gap<l.x||b.h.y+gap<l.y||b.h.z+gap<l.z);
  }
};
// A swept AABB alone treats neighbours moving in parallel as crossing.
// Reject disjoint slabs that retain their ordering for the entire step.
struct Interval {
  Box start,end;
  void merge(const Interval& b){start.merge(b.start);end.merge(b.end);}
  bool overlaps(const Interval& b,bool moving) const {
    if(!moving)return end.overlaps(b.end);
    return !((end.h.x+gap<b.end.l.x&&start.h.x+gap<b.start.l.x)||
             (b.end.h.x+gap<end.l.x&&b.start.h.x+gap<start.l.x)||
             (end.h.y+gap<b.end.l.y&&start.h.y+gap<b.start.l.y)||
             (b.end.h.y+gap<end.l.y&&b.start.h.y+gap<start.l.y)||
             (end.h.z+gap<b.end.l.z&&start.h.z+gap<b.start.l.z)||
             (b.end.h.z+gap<end.l.z&&b.start.h.z+gap<start.l.z));
  }
};
struct Face {I a,b,c;};
struct Node {Interval box; I first,last,left,right,rank;};
struct Correction {V delta; float weight;};
static V *p,*old;
static I *weld,*rank,*order;
static Face *faces;
static Interval *bounds;
static Node *tree;
static Correction *sum;
static I vertices,count,cursor,hits;
static bool sweep;
extern "C" unsigned char __heap_base;
extern "C" I bytes(I n,I f){
  return (I)&__heap_base+n*(sizeof(V)*2+sizeof(I)*2+sizeof(Correction))+
         f*(sizeof(Face)+sizeof(I)+sizeof(Interval)+sizeof(Node)*2);
}
extern "C" I setup(I n,I f){
  vertices=n;count=f;
  p=(V*)&__heap_base;old=p+n;weld=(I*)(old+n);rank=weld+n;
  faces=(Face*)(rank+n);order=(I*)(faces+f);sum=(Correction*)(order+f);
  bounds=(Interval*)(sum+n);tree=(Node*)(bounds+f);
  cursor=0;
  return (I)p;
}
static void refit(){
  for(I k=0;k<count;k++){
    Face t=faces[k];
    Box b={p[t.a],p[t.a]};
    b.add(p[t.b]);b.add(p[t.c]);
    bounds[k].end=b;
    if(sweep){
      Box initial={old[t.a],old[t.a]};
      initial.add(old[t.b]);initial.add(old[t.c]);bounds[k].start=initial;
    }else bounds[k].start=b;
  }
  for(I i=cursor;i-->0;){
    auto& n=tree[i];
    if(n.left){n.box=tree[n.left].box;n.box.merge(tree[n.right].box);}
    else{
      n.box=bounds[order[n.first]];
      for(I k=n.first+1;k<n.last;k++)n.box.merge(bounds[order[k]]);
    }
  }
}
// Spatial partition once, then refit bottom up as the rig changes pose.
static I split(I a,I b){
  I index=cursor++;
  auto& n=tree[index];
  n.first=a;n.last=b;n.left=n.right=n.rank=0;
  n.box=bounds[order[a]];
  for(I i=a;i<b;i++){
    n.box.merge(bounds[order[i]]);
    n.rank|=rank[faces[order[i]].a];
  }
  if(b-a<=4)return index;
  V size=n.box.end.h-n.box.end.l;
  int axis=size.x>size.y?0:1;
  if(size.z>size.at(axis))axis=2;
  float pivot=n.box.end.l.at(axis)+n.box.end.h.at(axis);
  I mid=a;
  for(I i=a;i<b;i++){
    Box& box=bounds[order[i]].end;
    if(box.l.at(axis)+box.h.at(axis)<pivot){
      I tmp=order[mid];order[mid++]=order[i];order[i]=tmp;
    }
  }
  if(mid-a<(b-a)/8+1||b-mid<(b-a)/8+1)mid=(a+b)/2;
  n.left=split(a,mid);n.right=split(mid,b);
  return index;
}
static void add(I id,V d){
  if(rank[id]==0)return;
  auto& s=sum[weld[id]];
  s.delta=s.delta+d;s.weight+=1;
}
static void move(Face t,V d){
  add(t.a,d);add(t.b,d);add(t.c,d);
}
static bool adjacent(Face a,Face b){
  I x=weld[a.a],y=weld[a.b],z=weld[a.c];
  for(I k=0;k<3;k++){
    I v=weld[k==0?b.a:k==1?b.b:b.c];
    if(v==x||v==y||v==z)return true;
  }
  return false;
}
static V normal(Face t,V* a){
  return (a[t.b]-a[t.a]).cross(a[t.c]-a[t.a]);
}
static V center(Face t,V* a){return (a[t.a]+a[t.b]+a[t.c])*(1.f/3);}
static bool inside(V q,Face t,V n,V* points){
  V a=points[t.a],b=points[t.b],c=points[t.c];
  return (b-a).cross(q-a).dot(n)>=-1e-6f &&
         (c-b).cross(q-b).dot(n)>=-1e-6f &&
         (a-c).cross(q-c).dot(n)>=-1e-6f;
}
// A moving point may completely pass a sheet between displayed frames.
// Check the crossing in the moving face's coordinate frame.
static bool crossed(I id,Face t,V n){
  V before=normal(t,old);
  if(before.length2()<1e-12f)return false;
  float d0=(old[id]-old[t.a]).dot(unit(before));
  float d1=(p[id]-p[t.a]).dot(n);
  if(d0*d1>=0||mag(d0)<.0001f)return false;
  float time=d0/(d0-d1);
  auto at=[&](I i){return old[i]+(p[i]-old[i])*time;};
  V tri[3]={at(t.a),at(t.b),at(t.c)};
  V dir=normal({0,1,2},tri);
  if(dir.length2()<1e-12f||!inside(at(id),{0,1,2},dir,tri))return false;
  add(id,n*((d0>0?gap:-gap)-d1));
  return true;
}
struct Triangle {
  V a,b,c;
  explicit Triangle(Face t):a(p[t.a]),b(p[t.b]),c(p[t.c]){}
  bool separated(const Triangle& b2,V axis) const {
    float s=axis.length2();
    if(s<1e-14f)return false;
    float x=a.dot(axis),y=b.dot(axis),z=c.dot(axis);
    float u=b2.a.dot(axis),v=b2.b.dot(axis),w=b2.c.dot(axis);
    float d=hi(lo(x,lo(y,z))-hi(u,hi(v,w)),lo(u,lo(v,w))-hi(x,hi(y,z)));
    return d>0&&d*d>gap*gap*s;
  }
  float distance(V origin,V n) const {
    return lo((a-origin).dot(n),lo((b-origin).dot(n),(c-origin).dot(n)));
  }
};
static void pair(I i,I j){
  if(!bounds[i].overlaps(bounds[j],sweep))return;
  Face a=faces[i],b=faces[j];
  if(!(rank[a.a]|rank[b.a])||adjacent(a,b))return;
  if(rank[a.a]<rank[b.a]){Face tmp=a;a=b;b=tmp;}
  V na=normal(a,p),nb=normal(b,p);
  if(na.length2()<1e-12f||nb.length2()<1e-12f)return;
  Triangle x(a),y(b);
  bool same=rank[a.a]==rank[b.a];
  if(sweep){
    V n=unit(nb);
    bool pass=crossed(a.a,b,n)|crossed(a.b,b,n)|crossed(a.c,b,n);
    if(same){
      n=unit(na);
      pass|=crossed(b.a,a,n)|crossed(b.b,a,n)|crossed(b.c,a,n);
    }
    if(pass){hits++;return;}
  }
  if(x.separated(y,nb)||x.separated(y,na))return;
  V e[3]={x.b-x.a,x.c-x.b,x.a-x.c},f[3]={y.b-y.a,y.c-y.b,y.a-y.c};
  // Face axes alone miss edge crossings and coplanar folds.
  for(V u:e){
    if(x.separated(y,na.cross(u)))return;
    for(V v:f)if(x.separated(y,u.cross(v)))return;
  }
  for(V v:f)if(x.separated(y,nb.cross(v)))return;
  V n=unit(nb);
  V offset=center(a,p)-center(b,p);
  if(rank[b.a] && offset.dot(n)<0)n=n*(-1);
  float depth=gap-x.distance(y.a,n);
  if(same){
    V alt=unit(na);
    if(offset.dot(alt)<0)alt=alt*(-1);
    float other=gap-y.distance(x.a,alt*(-1));
    if(other<depth){depth=other;n=alt;}
  }
  if(depth<.0002f)return;
  V d=n*(same?depth*.5f:depth);
  move(a,d);
  if(same)move(b,d*(-1));
  hits++;
}
static void visit(I a,I b){
  auto& x=tree[a];auto& y=tree[b];
  if(!(x.rank|y.rank)||!x.box.overlaps(y.box,sweep))return;
  if(!x.left&&!y.left){
    for(I i=x.first;i<x.last;i++)for(I j=a==b?i+1:y.first;j<y.last;j++)pair(order[i],order[j]);
  }else if(a==b){
    visit(x.left,x.left);visit(x.left,x.right);visit(x.right,x.right);
  }else if(x.left&&(!y.left||x.last-x.first>y.last-y.first)){
    visit(x.left,b);visit(x.right,b);
  }else{
    visit(a,y.left);visit(a,y.right);
  }
}
extern "C" I resolve(I iterations,I continuous){
  if(!count)return 0;
  I total=0;
  for(I pass=0;pass<iterations;pass++){
    sweep=continuous&&pass==0;
    refit();
    if(!cursor){
      for(I i=0;i<count;i++)order[i]=i;
      split(0,count);
    }
    hits=0;
    for(I i=0;i<vertices;i++)sum[i]={{0,0,0},0};
    visit(0,0);
    if(!hits)break;
    total+=hits;
    for(I i=0;i<vertices;i++){
      auto& s=sum[weld[i]];
      if(s.weight){
        V d=s.delta*(1/s.weight);
        float limit=sweep?.65f:.32f;
        if(d.length2()>limit*limit)d=unit(d)*limit;
        p[i]=p[i]+d;
      }
    }
  }
  return total;
}
