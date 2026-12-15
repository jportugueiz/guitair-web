// Los contadores son acumulativos por AudioContext. No reiniciar estadísticas compartidas.
export function detector(){
  let previous=null, lastCut=-Infinity, total=0;
  return (context,now)=>{
    let count;
    try{count=context?.state==='running'?context.playbackStats?.underrunEvents:null}catch{count=null}
    if(!Number.isSafeInteger(count)||count<0){
      previous=null;total=0;lastCut=-Infinity;return 0;
    }
    if(previous?.context!==context||count<previous.count){
      total=0;lastCut=-Infinity;
    }else if(count>previous.count){
      if(now-lastCut>=8000)total=0;
      total+=count-previous.count;
      lastCut=now;
    }
    previous={context,count};
    return now-lastCut<8000?total:0;
  };
}

export function monitorOutput(){
  const detail=document.getElementById('engine-detail');
  if(!detail||document.getElementById('output-warning'))return;
  const warning=document.createElement('span');
  warning.id='output-warning';
  warning.setAttribute('role','status');
  warning.style.cssText='color:#ffca77;font-weight:600;white-space:normal;line-height:1.3';
  warning.hidden=true;
  detail.after(warning);
  const check=detector();
  let shown=0;
  setInterval(()=>{
    const audio=window.guitairDesktop?.audio;
    const count=check(audio?.running?audio.context:null,performance.now());
    if(shown===count)return;
    shown=count;
    warning.hidden=!count;
    warning.textContent=count?(count===1?'Corte de salida detectado':'Cortes de salida ('+count+')')+' · Si persiste, cierra otras aplicaciones o aumenta el búfer de la interfaz.':'';
  },1000);
}
