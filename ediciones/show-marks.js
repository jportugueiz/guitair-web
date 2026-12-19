export function formatShowTime(seconds){
 if(!Number.isFinite(seconds))return '';
 const ms=Math.round(seconds*1000);
 const pad=(n,k)=>String(n).padStart(k,'0');
 return pad(Math.floor(ms/3600000),2)+':'+pad(Math.floor(ms/60000)%60,2)+':'+pad(Math.floor(ms/1000)%60,2)+'.'+pad(ms%1000,3);
}
export function parseShowTime(text){
 const match=/^(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)(?:[.,](\d{1,3}))?$/.exec(text.trim());
 if(!match||Number(match[1]||0)>23||Number(match[2])>59)
  throw Error('Escribe el tiempo como 01:12.350 o 01:00:00.000.');
 return (Number(match[1]||0)*3600+Number(match[2])*60+Number(match[3]))*1000+Number((match[4]||'').padEnd(3,'0'));
}
export function saveShowMark(song,index,origin,mark,loop){
 const base=parseShowTime(origin);
 const audio=song.guide?.type==='audio';
 const get=(p,i)=>audio?p.start:p.cueSeconds??(i===0?0:null);
 const seconds=mark.trim()===''&&!audio&&index>0?null:parseShowTime(mark)/1000;
 if(index===0&&seconds!==0)throw Error('La primera sección empieza en 00:00.000.');
 if(![null,'Play','Stop'].includes(loop))throw Error('Acción de loop desconocida.');
 if(seconds===null&&loop)throw Error('Asigna un tiempo a la sección antes de programar el loop.');
 const times=song.parts.map((p,i)=>i===index?seconds:get(p,i)).filter(Number.isFinite);
 if(times.some((t,i)=>t<0||base+t*1000>=86400000||(i&&t<=times[i-1])||(audio&&t>=song.guide.length)))throw Error('Cada marca debe estar dentro de la canción y después de la anterior.');
 song.syncStartMs=base;
 if(audio)song.parts[index].start=seconds;
 else song.parts[index].cueSeconds=seconds;
 song.parts[index].loopAction=loop;
}
