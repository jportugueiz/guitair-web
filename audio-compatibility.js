// Driver-declared channels and buffers; no brand-specific assumptions.
export function asioChannelPairs(count){
 if(!Number.isSafeInteger(count)||count<0||count>4096)throw new Error('Número de canales inválido');
 return Array.from({length:Math.floor(count/2)},(_,i)=>[i*2,`${i*2+1} + ${i*2+2}`]);
}
export function asioBuffers(caps){
 const {minimum:lo,maximum:hi,preferred,granularity:gran}=caps;
 if(![lo,hi,preferred,gran].every(Number.isSafeInteger)||lo<1||hi<lo||preferred<lo||preferred>hi||gran< -1)throw new Error('Buffers declarados inválidos');
 const candidates=[lo,hi,preferred,32,48,64,96,128,192,240,256,480,512,960,1024,1920,2048,3840,4096,8192];
 const values=[...new Set(candidates)].filter(n=>n>=lo&&n<=hi&&n<=8192&&(gran===0?n===preferred:gran===-1?(n&(n-1))===0:(n-lo)%gran===0)).sort((a,b)=>a-b);
 if(!values.length)throw new Error('No hay buffers compatibles con esta configuración');
 return values;
}
