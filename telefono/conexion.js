// Una sesión efímera. El servidor de señalización no recibe el código privado,
// el audio ni las notas. El canal autenticado transmite gestos y el selector.
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b=>b.toString(16).padStart(2,'0')).join('');
const address = ()=>'gtr-'+hex(12);
const options = {secure:true,host:'0.peerjs.com',port:443,path:'/',config:{
  iceServers:[{urls:'stun:stun.l.google.com:19302'}]
}};
async function peer(id){
  await import('./vendor/peerjs-1.5.5.js');
  return new window.peerjs.Peer(id,options);
}
function channel(conn,onData,onEnd){
  let done=false, last=Date.now();
  function end(){
    if(done)return;
    done=true;
    clearInterval(beat);
    try{conn.close();}catch{}
    onEnd();
  }
  function send(message){
    if(done||!conn.open)return false;
    try{conn.send(message);return true;}catch{end();return false;}
  }
  const beat=setInterval(()=>{
    if(Date.now()-last>12000)return end();
    if(conn.open)send({kind:'ping'});
  },3000);
  conn.on('error',end);
  conn.on('close',end);
  conn.on('data',data=>{
    if(done||!data||typeof data!=='object')return;
    last=Date.now();
    if(data.kind!=='ping')onData(data,send,end);
  });
  return {send,end};
}
export function receivePhone({type,status,handle}){
  const room=address(),key=hex(16);
  // Loopback resolves to the handset itself. Keep audio on this PC and
  // fetch only the touch controller from our HTTPS deployment.
  const local=/^(?:localhost|127(?:\.\d+){3}|\[::1\]|0\.0\.0\.0)$/i.test(location.hostname)
  const url=local?new URL('https://jportugueiz.github.io/guitair-web/telefono/'):new URL('./',import.meta.url);
  url.searchParams.set('tipo',type);
  url.hash=room+'.'+key;
  let host,active,stopped=false;
  const timeout=setTimeout(()=>fail('No responde el enlace. Comprueba Internet o prueba en este PC.'),14000);
  function close(){
    stopped=true;
    clearTimeout(timeout);
    active?.end();
    host?.destroy();
  }
  function fail(message){
    if(stopped||active)return;
    close();
    status('error',message);
  }
  peer(room).then(p=>{
    if(stopped){p.destroy();return;}
    host=p;
    p.on('open',()=>{
      clearTimeout(timeout);
      if(!stopped&&!active)status('waiting','Escanea el QR con la cámara del móvil.',url.href);
    });
    p.on('error',e=>{
      if(!stopped && !active && !['webrtc','peer-unavailable'].includes(e.type))
        fail('No se pudo crear el enlace. Reintenta o prueba en este PC.');
    });
    p.on('disconnected',()=>{
      if(stopped)return;
      if(!active)fail('Se perdió la conexión. Genera otro QR.');
    });
    p.on('connection',conn=>{
      if(stopped||active){conn.close();return;}
      const authTimer=setTimeout(()=>ch.end(),8000);
      const ch=channel(conn,(data,send,end)=>{
        if(active!==ch){
          if(active||stopped||data.kind!=='join'||data.key!==key)return end();
          clearTimeout(authTimer);
          active=ch;
          if(send({kind:'ready'}))status('connected','Móvil conectado. Ya puedes tocar.');
          return;
        }
        handle(data);
      },()=>{
        clearTimeout(authTimer);
        if(active!==ch)return;
        active=null;
        handle({kind:'stop'});
        if(!stopped){
          if(p.disconnected)fail('Se perdió la conexión. Genera otro QR.');
          else status('waiting','Móvil desconectado. Escanea de nuevo para tocar.',url.href);
        }
      });
    });
  }).catch(()=>fail('No se pudo iniciar WebRTC en este navegador.'));
  return {close,send(message){return !stopped&&Boolean(active?.send(message));}};
}

export function connectPhone(status,onSelection){
  if(location.hash==='#teclado' && parent!==window){
    window.addEventListener('message',e=>{
      if(e.source===parent&&e.origin===location.origin&&e.data?.kind==='instruments')onSelection?.(e.data);
    });
    status('connected','El sonido pasa por la pedalera abierta en este PC.');
    return {send(gesture){parent.postMessage({gesture},location.origin);return true;}};
  }
  const match=/^#(gtr-[a-f0-9]{24})\.([a-f0-9]{32})$/.exec(location.hash);
  let client,link,connected=false,closed=false;
  const api={send(event){return Boolean(connected&&link?.send(event));}};
  if(!match){status('local');return api;}
  status('connecting','Enlazando con la pedalera del PC…');
  const [,room,key]=match;
  const timer=setTimeout(fail,20000);
  function close(){
    closed=true;
    connected=false;
    clearTimeout(timer);
    link?.end();
    client?.destroy();
  }
  function fail(){
    if(closed)return;
    close();
    status('error','Sonido local. Para volver a la pedalera, escanea el QR del PC de nuevo.');
  }
  peer(address()).then(p=>{
    if(closed){p.destroy();return;}
    client=p;
    p.on('error',()=>{if(!connected)fail();});
    p.on('open',()=>{
      if(closed||link)return;
      const conn=p.connect(room,{serialization:'json',reliable:true});
      link=channel(conn,data=>{
        if(data.kind==='ready'&&!closed&&!connected){
          clearTimeout(timer);
          connected=true;
          status('connected','El sonido sale por el PC. Cambia el ampli o los efectos en la pedalera.');
        }else if(connected&&!closed&&data.kind==='instruments')onSelection?.(data);
      },fail);
      conn.on('open',()=>link.send({kind:'join',key}));
    });
  }).catch(fail);
  window.addEventListener('pagehide',close,{once:true});
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  return api;
}
