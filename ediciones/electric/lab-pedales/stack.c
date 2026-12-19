// zig cc -target wasm32-freestanding -nostdlib -c -O3 -ffp-contract=off -o stack.o stack.c
// zig wasm-ld --no-entry --export-memory --strip-all -o stack.wasm stack.o
// Mismos modelos y tablas del respaldo JS. Una instancia por canal.
typedef double D;
#define API(x) __attribute__((export_name(#x)))
#define abs __builtin_fabs
#define sqrt __builtin_sqrt
#define sign __builtin_copysign
static D k[64],fir[97],ts[4097],pi[4097],logtab[4097];
static D up[32],down[128],s[4][16];
static unsigned j;
API(params) D* params(void){return k;}
API(taps) D* taps(void){return fir;}
API(overdrive) D* overdrive(void){return ts;}
API(fuzz) D* fuzz(void){return pi;}
API(logs) D* logs(void){return logtab;}
API(clearStage) void clearStage(unsigned stage){for(int i=0;i<16;i++)s[stage][i]=0;}
API(reset) void reset(void){
  for(int i=0;i<4;i++)clearStage(i);
  for(int i=0;i<32;i++)up[i]=0;
  for(int i=0;i<128;i++)down[i]=0;
  j=0;
}
static inline D lut(const D *a,D f){
  int i=(int)f;
  return a[i]+(a[i+1]-a[i])*(f-i);
}
static inline D junction(const D *a,D x){
  D f=4096*sqrt(abs(x)/32);
  return sign(lut(a,f>4095.999999?4095.999999:f),x);
}
static inline D diode(D v){
  D n=abs(v)/.6-.68;
  if(n<=0)return v;
  // Alimentación limitada a 3.7 V en ambos sentidos, n < 6.
  return sign(.6*(.68+.32*n/(.32+n)+.042*lut(logtab,n*(4096./6))),v);
}
static inline D clamp(D x,D a){return x>a?a:x< -a?-a:x;}
static inline D lp(D *z,D x,D a){return *z+=a*(x-*z);}
static inline D band(D *z,D x,const D *b){
  D y=z[0]+b[0]*x;
  z[0]=z[1]+b[1]*y;z[1]=b[2]*y-b[0]*x;
  return y;
}
static inline D analog(int stage,D x,D w){
  if(!w)return x;
  D *z=s[stage];
  D u=x-lp(z,x,k[0]),y;
  if(stage==0){
    D hp=u-lp(z+1,u,k[1]);
    D f=k[10]*(hp/4700+k[2]*z[2]);
    D v=junction(ts,f),r=k[10]*(k[2]+1./151000)-1;
    z[2]=v-r*(f-v)/(1+(1+r)*abs(f-v)/.046);
    D a=(u+z[2]+k[3]*z[3]+k[11]*z[4])*k[12];
    D cur=(a-z[4])*k[13];
    z[3]=2*a-z[3];z[4]+=k[4]*cur;
    y=a+k[14]*cur;
  }else if(stage==1){
    D i=(u-lp(z+1,u,k[5]))/47+(u-lp(z+2,u,k[6]))/560;
    D v=u+lp(z+3,k[15]*i,k[16]);
    z[4]=clamp(z[4]+clamp((v-z[4])*k[17],k[7]),3.7);
    y=lp(z+5,diode(z[4]),k[18]);
  }else{
    D v=lp(z+1,u-lp(z+2,u,k[8]),k[23])*9.6*k[19];
    v=z[3]=junction(pi,k[24]*14.8*(v-lp(z+4,v,k[25]))+(1-k[24])*z[3]);
    v=z[5]=junction(pi,k[24]*17.78*(v-lp(z+6,v,k[25]))+(1-k[24])*z[5]);
    y=.8934*((1-k[9])*lp(z+7,v,k[26])+k[9]*(v-lp(z+8,v,k[27])));
  }
  D wet=(y-lp(z+9,y,k[8]))*k[20+stage]*k[28+stage];
  return w==1?wet:x+w*(wet-x);
}
static inline D metal(D x,D w,D gain,D tone,D vol){
  if(!w)return x;
  D *z=s[3],*m=k+31;
  D b=lp(z+1,x-lp(z,x,m[0]),m[1]);
  D r=b+31*band(z+8,b,m+8);
  D c=lp(z+2,.5*r/sqrt(1+r*r/9),m[2]);
  D e=lp(z+4,gain*(c-lp(z+3,c,m[3])),m[4]);
  D d=e/sqrt(1+e*e/.3025);
  D t=.32*d+.68*lp(z+5,d,m[5]);
  D shape=t+(1.1-.85*tone)*band(z+10,t,m+11)+(1.15+1.65*tone)*band(z+12,t,m+14);
  D u=lp(z+6,shape,m[6]),v=lp(z+7,u,m[7]);
  D wet=.08635104326*(u-v)*vol;
  return w==1?wet:x+w*(wet-x);
}
API(tick) D tick(D x,D wo,D wd,D wf,D wm,D gain,D tone,D vol){
  j=(j+1)&31;
  unsigned end=j*4;
  up[j]=x*1.6;
  D v[4]={0};
  #pragma clang loop unroll(full)
  for(unsigned i=0;i<24;i++){
    D a=up[(j-i)&31]*4;
    for(int p=0;p<4;p++)v[p]+=a*fir[4*i+p];
  }
  v[0]+=up[(j-24)&31]*4*fir[96];
  for(unsigned p=0;p<4;p++){
    D a=analog(2,analog(1,analog(0,v[p],wo),wd),wf)/1.6;
    down[end+p]=metal(a,wm,gain,tone,vol);
  }
  D y=fir[48]*down[(end-48)&127];
  #pragma clang loop unroll(full)
  for(unsigned i=0;i<48;i++)y+=fir[i]*(down[(end-i)&127]+down[(end-96+i)&127]);
  return y;
}

