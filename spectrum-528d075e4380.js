// Adapted from the cloned BAP tools/offline_signal.py. See vendor/bap/PROVENANCE.md.
// Periodic Hann, radix-2 FFT, single-sided peak amplitudes. Control thread only.
export class BapSpectrum {
  constructor(rate,size=4096){
    if(!Number.isFinite(rate)||rate<22050||rate>192000||!Number.isInteger(size)||size<16||size>32768||(size&(size-1)))throw new Error('Formato de análisis inválido.');
    Object.assign(this,{rate,size,re:new Float64Array(size),im:new Float64Array(size),window:new Float64Array(size),reverse:new Uint32Array(size),twiddles:[],amplitudes:new Float64Array(size/2+1)});
    let sum=0,reverse=0;for(let i=0;i<size;i++){this.window[i]=.5-.5*Math.cos(2*Math.PI*i/size);sum+=this.window[i];if(i){let bit=size>>1;while(reverse&bit){reverse^=bit;bit>>=1;}reverse^=bit;}this.reverse[i]=reverse;}this.scale=1/sum;
    for(let width=2;width<=size;width*=2){const half=width/2,cos=new Float64Array(half),sin=new Float64Array(half);for(let j=0;j<half;j++){cos[j]=Math.cos(-2*Math.PI*j/width);sin[j]=Math.sin(-2*Math.PI*j/width);}this.twiddles.push({width,half,cos,sin});}
  }
  spectrum(samples){
    if(samples.length!==this.size)throw new Error('Ventana incompleta.');const {re,im,size}=this;
    for(let i=0;i<size;i++){if(!Number.isFinite(samples[i]))throw new Error('Audio no finito.');re[this.reverse[i]]=samples[i]*this.window[i];im[this.reverse[i]]=0;}
    for(const {width,half,cos,sin} of this.twiddles)for(let offset=0;offset<half;offset++)for(let left=offset;left<size;left+=width){const right=left+half,tr=re[right]*cos[offset]-im[right]*sin[offset],ti=re[right]*sin[offset]+im[right]*cos[offset];re[right]=re[left]-tr;im[right]=im[left]-ti;re[left]+=tr;im[left]+=ti;}
    for(let k=0;k<=size/2;k++)this.amplitudes[k]=Math.hypot(re[k],im[k])*this.scale*(k===0||k===size/2?1:2);return this.amplitudes;
  }
  measure(channels){
    if(!Array.isArray(channels)||channels.length<1||channels.length>2)throw new Error('Canales inválidos.');let square=0,peak=0,clipped=0;const bands=Array(8).fill(0),edges=[44.5,88.4,176.8,353.6,707.1,1414.2,2828.4,5656.9,11313.7];
    for(const wave of channels){const a=this.spectrum(wave);for(const x of wave){square+=x*x;peak=Math.max(peak,Math.abs(x));if(Math.abs(x)>=.999)clipped++;}for(let b=0;b<8;b++)for(let k=Math.ceil(edges[b]*this.size/this.rate);k<Math.min(a.length,Math.ceil(edges[b+1]*this.size/this.rate));k++)bands[b]+=a[k]**2/channels.length;}
    return {rms:Math.sqrt(square/(this.size*channels.length)),peak,clipped:clipped/(this.size*channels.length),bands};
  }
}
