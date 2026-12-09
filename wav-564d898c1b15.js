// Adaptation of BAP tools/bap.py read_wav/write_wav framing and validation.
// GuitAIr adds a 60 s limit; float32 export preserves samples without clipping.
const rates=[44100,48000,96000],limit=64*1024*1024;
export function encodeLoopWav({samples,rate}){
  if(!(samples instanceof Float32Array)||!rates.includes(rate)||!samples.length||samples.length%2||samples.length>rate*120||!samples.every(Number.isFinite))throw new Error('Audio de loop inválido.');
  const b=new ArrayBuffer(56+samples.byteLength),v=new DataView(b),text=(p,t)=>{for(let i=0;i<t.length;i++)v.setUint8(p+i,t.charCodeAt(i));};
  text(0,'RIFF');v.setUint32(4,b.byteLength-8,true);text(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,3,true);v.setUint16(22,2,true);v.setUint32(24,rate,true);v.setUint32(28,rate*8,true);v.setUint16(32,8,true);v.setUint16(34,32,true);text(36,'fact');v.setUint32(40,4,true);v.setUint32(44,samples.length/2,true);text(48,'data');v.setUint32(52,samples.byteLength,true);
  for(let i=0;i<samples.length;i++)v.setFloat32(56+i*4,samples[i],true);return b;
}
export function decodeLoopWav(b){
  if(!(b instanceof ArrayBuffer)||b.byteLength<12||b.byteLength>limit)throw new Error('WAV vacío o demasiado grande.');
  const v=new DataView(b),str=(p,n)=>String.fromCharCode(...new Uint8Array(b,p,n));
  if(str(0,4)!=='RIFF'||str(8,4)!=='WAVE'||v.getUint32(4,true)+8!==b.byteLength)throw new Error('RIFF/WAVE inválido.');
  let fmt=null,data=null,p=12;
  while(p<b.byteLength){if(p+8>b.byteLength)throw new Error('Cabecera WAV truncada.');const tag=str(p,4),n=v.getUint32(p+4,true),start=p+8;if(start+n+(n%2)>b.byteLength)throw new Error('Bloque WAV truncado.');if(tag==='fmt '){if(fmt||n<16)throw new Error('Formato WAV duplicado o incompleto.');fmt={start,n};}if(tag==='data'){if(data)throw new Error('Datos WAV duplicados.');data={start,n};}p=start+n+(n%2);}
  if(!fmt||!data)throw new Error('Falta formato o audio WAV.');p=fmt.start;let encoding=v.getUint16(p,true);const channels=v.getUint16(p+2,true),rate=v.getUint32(p+4,true),align=v.getUint16(p+12,true),bits=v.getUint16(p+14,true);
  if(encoding===0xfffe){if(fmt.n<40||v.getUint16(p+16,true)<22)throw new Error('WAV extensible incompleto.');const valid=v.getUint16(p+18,true),mask=v.getUint32(p+20,true),suffix=[0,0,16,0,128,0,0,170,0,56,155,113];if(valid<1||valid>bits||suffix.some((x,i)=>v.getUint8(p+28+i)!==x)||!(channels===1?[0,4]:[0,3]).includes(mask))throw new Error('Formato extensible no compatible.');encoding=v.getUint32(p+24,true);if(encoding===3&&valid!==bits)throw new Error('Precisión float inválida.');}
  if(![1,2].includes(channels)||!rates.includes(rate)||!(encoding===1&&[16,24,32].includes(bits)||encoding===3&&bits===32)||align!==channels*bits/8||v.getUint32(p+8,true)!==rate*align||!data.n||data.n%align)throw new Error('Formato WAV no compatible. Usa mono/estéreo PCM16/24/32 o float32, 44,1/48/96 kHz.');
  const frames=data.n/align;if(frames>rate*60)throw new Error('El loop supera 60 segundos.');const samples=new Float32Array(frames*2),bytes=bits/8;
  for(let f=0;f<frames;f++)for(let ch=0;ch<2;ch++){const offset=data.start+f*align+(ch%channels)*bytes;let x;if(encoding===3)x=v.getFloat32(offset,true);else if(bits===16)x=v.getInt16(offset,true)/32768;else if(bits===32)x=v.getInt32(offset,true)/2147483648;else{x=v.getUint8(offset)|v.getUint8(offset+1)<<8|v.getUint8(offset+2)<<16;if(x&0x800000)x-=0x1000000;x/=8388608;}if(!Number.isFinite(x))throw new Error('WAV contiene NaN o infinito.');samples[f*2+ch]=x;}
  return {rate,frames,samples};
}
