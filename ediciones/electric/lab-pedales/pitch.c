// Pitch backend for afinacion.js. One independent instance per pedal and channel.
// Compile with zig cc -target wasm32-freestanding -nostdlib -c -O3 -ffp-contract=off pitch.c
// zig wasm-ld --no-entry --export-memory --strip-all -o pitch.wasm pitch.o
#define API(name) __attribute__((export_name(#name)))
__attribute__((import_module("env"),import_name("tan"))) double tangent(double);
typedef double D;
static float b[16384];
static D z[6],g[3],k,ms,rate,wet,gain,target,mix,volume,slew,delay,old,fade,decay,hold,env,fall,nextSearch;
static int mask,step,filtered,index,first,quiet;
static D min(D x,D y){return x<y?x:y;}
static D max(D x,D y){return x>y?x:y;}
static int rnd(D x){return (int)__builtin_floor(x+.5);}
API(reset) void reset(void){
 for(int i=0;i<=mask;i++)b[i]=0;
 for(int i=0;i<6;i++)z[i]=0;
 index=quiet=0;fade=old=env=hold=0;first=1;nextSearch=15*ms;
}
API(init) void init(D m,int len,int s,int f,D smooth,D release){
 ms=m;mask=len-1;step=s;filtered=f;slew=smooth;fall=release;reset();
}
API(control) void control(D t,D m,D v){target=t;mix=m;volume=v;}
static D lowpass(D x){
 if(!(index&15)){
  k=tangent(1.29/max(1,rate));
  g[0]=1/(1+k*(1.93185165+k));
  g[1]=1/(1+k*(1.41421356+k));
  g[2]=1/(1+k*(.51763809+k));
 }
 for(int i=0;i<6;i+=2){
  D v=((x-z[i+1])*k+z[i])*g[i/2];
  x=z[i+1]+k*v;
  z[i]=2*v-z[i];z[i+1]=2*x-z[i+1];
 }
 return x;
}
static D readAt(D d){
 D p=index-d;int i=(int)__builtin_floor(p);D f=p-i;
 D a=b[(i-1)&mask],x=b[i&mask],y=b[(i+1)&mask],v=b[(i+2)&mask];
 return x+.5*f*(y-a+f*(2*a-5*x+4*y-v+f*(3*(x-y)+v-a)));
}
static void splice(int down){
 int t=index-rnd(delay),sign=down?1:-1,quick=down&&delay<42*ms;
 int jump=rnd(ms*13);D best=-1;
 for(int pass=0;pass<2;pass++){
  int stride=pass?1:step,lo=pass?jump-step:rnd(ms*7),hi=pass?jump+step:rnd(ms*(quick?14:42));
  int span=rnd(ms*10),inc=pass?step:4*step;
  best=-1;
  for(int n=lo;n<=hi;n+=stride){
   D dot=0,energy=1e-14;
   for(int j=0;j<span;j+=inc){
    D a=b[(t-j)&mask],v=b[(t+sign*n-j)&mask];
    dot+=a*v;energy+=a*a+v*v;
   }
   D score=2*dot/energy;
   if(score>best){best=score;jump=n;}
  }
 }
 if(quick&&best<.99999){nextSearch=43*ms;return;}
 nextSearch=15*ms;
 D xy=0,yy=1e-14;
 for(int j=0;j<10*ms;j+=step){
  int ix=t+sign*jump-j;
  D slope=.5*((D)b[(ix+1)&mask]-b[(ix-1)&mask]);
  xy+=((D)b[(t-j)&mask]-b[ix&mask])*slope;yy+=slope*slope;
 }
 old=delay;
 delay-=sign*(jump+sign*max(-.5,min(.5,xy/yy)));
 fade=1;
 decay=filtered?1/max(1,min(ms*(down?4:1.9),min((old-3)/3,(delay-3)/3))):1/(4*ms);
}
API(tick) D tick(D x){
 if(!__builtin_isfinite(x))x=0;
 if(first){first=0;rate=target;wet=mix;gain=volume;delay=filtered&&target>1?13*ms:3;}
 rate+=(target-rate)*slew;wet+=(mix-wet)*slew;gain+=(volume-gain)*slew;
 b[index]=filtered?lowpass(x):x;
 int attack=hold<=0&&x*x>max(.000009,25*env);
 env+=(1-fall)*(x*x-env);
 if(hold>0)hold--;
 if(__builtin_fabs(x)<.001){if(quiet<60*ms+1)quiet++;}
 else{
  if(quiet>60*ms||attack){
   hold=60*ms;nextSearch=15*ms;old=delay;fade=quiet>60*ms?0:1;
   decay=1/max(1,min(1.5*ms,(old-3)/3));
   delay=max(rate,target)>1?13*ms:3;
  }
  quiet=0;
 }
 D drift=1-rate;
 if(fade>0&&delay<6.5*ms&&drift<0)fade=0;
 if(fade<=0){
  if(delay>nextSearch&&drift>0)splice(1);
  else if(delay<6.5*ms&&drift<0)splice(0);
 }
 D y=readAt(delay);
 if(fade>0){
  y+=(readAt(old)-y)*fade*fade*(3-2*fade);
  old+=drift;fade-=decay;
 }
 index=(index+1)&mask;delay+=drift;
 return (x+wet*(y-x))*gain;
}
static D block[128];
API(samples) D* samples(void){return block;}
API(render) void render(int frames){
 for(int i=0;i<frames&&i<128;i++){D x=block[i];block[i]=x+(tick(x)-x);}
}
