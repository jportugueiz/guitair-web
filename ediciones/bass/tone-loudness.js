// Sonoridad integrada ITU-R BS.1770-4 (LUFS) para mono a 48 kHz.
function biquad(x,b0,b1,b2,a1,a2){const y=new Float64Array(x.length);let x1=0,x2=0,y1=0,y2=0;
 for(let i=0;i<x.length;i++){const v=x[i],o=b0*v+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=v;y2=y1;y1=o;y[i]=o;}return y;}
export function lufs(x){
 // Coeficientes K de la norma para 48 kHz.
 let y=biquad(x,1.53512485958697,-2.69169618940638,1.19839281085285,-1.69065929318241,.73248077421585);
 y=biquad(y,1,-2,1,-1.99004745483398,.99007225036621);
 const B=19200,H=4800,blocks=[];
 for(let at=0;at+B<=y.length;at+=H){let s=0;for(let i=at;i<at+B;i++)s+=y[i]*y[i];blocks.push(s/B);}
 if(!blocks.length){let s=0;for(const v of y)s+=v*v;blocks.push(s/Math.max(1,y.length));}
 const L=z=>-.691+10*Math.log10(z+1e-20);
 const abs=blocks.filter(z=>L(z)>-70);if(!abs.length)return -70;
 const rel=L(abs.reduce((a,b)=>a+b,0)/abs.length)-10,g=abs.filter(z=>L(z)>rel);
 return L(g.reduce((a,b)=>a+b,0)/g.length);
}
