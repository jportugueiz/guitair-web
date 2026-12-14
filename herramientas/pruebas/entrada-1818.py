"""Prueba de regresión de la entrada 1818VSL y la salida estéreo 7/8.

Desde la raíz de la web, con Python 3.10 o posterior:
    python -m pip install playwright
    python -m playwright install chromium
    python herramientas/pruebas/entrada-1818.py

Para usar Edge instalado en el equipo, sustituye el último comando por:
    python herramientas/pruebas/entrada-1818.py --edge

Solo se usa el sitio local. El navegador se inicia silenciado y con dispositivos
simulados. El motor, el procesamiento y la reproducción HTML son los de la web.
La prueba verifica el audio hasta la entrada del reproductor, sin hardware real.
"""

import argparse
import math
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parents[2]
RUTA = "/ediciones/electric/?entrada=1818#device-dialog"


class ServidorLocal(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".wasm": "application/wasm"}

    def log_message(self, *args):
        pass


# El primer acceso al canal 1 genera un tono de 220 Hz a -10 dBFS. Un segundo
# acceso queda en silencio, para detectar regresiones al transferir la captura.
MOCK = r"""
(() => {
  const Native = window.AudioContext;
  const qa = window.qa = {opens:[], routes:[], tracks:[], contexts:[], input:0, output:0, frames:0};
  const name='Line In 1/2 (AudioBox 1818VSL)';
  qa.ctxRoutes=[];qa.links=[];qa.audioNodes=[];
  window.AudioContext = class extends Native {
    constructor(options={}) {
      super(options);
      qa.contexts.push(this);
      if(typeof options.sinkId==='string' && options.sinkId)qa.ctxRoutes.push(options.sinkId);
    }
    async setSinkId(id){
      if(typeof id==='string'){
        qa.ctxRoutes.push(id);
        // E12: cambiar el reloj de captura a la salida física deja de
        // generar bloques en el equipo que se está simulando.
        await this.suspend();
        return new Promise(()=>{});
      }
      return super.setSinkId(id);
    }
  };
  const rawConnect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(...args){
    const r=rawConnect.apply(this,args);
    if(args[0] instanceof MediaStreamAudioDestinationNode)qa.links.push([this,args[0]]);
    return r;
  };
  const proto=HTMLMediaElement.prototype;
  const sink=Object.getOwnPropertyDescriptor(proto,'sinkId');
  Object.defineProperty(proto,'sinkId',{configurable:true,get(){return this.fakeSink??sink?.get?.call(this)??''}});
  proto.setSinkId=async function(id){
    qa.routes.push(id);
    if(id!=='out78')throw new Error('Salida imprevista '+id);
    qa.player=this;this.fakeSink=id;
    if(qa.errorMode==='sink')throw new DOMException('Dispositivo bloqueado','NotAllowedError');
  };
  const play=proto.play;
  proto.play=function(...args){
    if(this instanceof HTMLAudioElement) {
      qa.audioNodes.push(this);
      if(qa.errorMode==='play')return Promise.reject(new DOMException('Reproducción bloqueada','NotAllowedError'));
    }
    return play.apply(this,args);
  };
  const endpoint=(kind,deviceId,label,groupId='box')=>({kind,deviceId,label,groupId});
  navigator.mediaDevices.enumerateDevices=async()=>[
    endpoint('audioinput','pc','Microphone Array (PC)','pc'),
    endpoint('audioinput','in34','Line In 3/4 (AudioBox 1818VSL)'),
    endpoint('audioinput','in12',name),
    endpoint('audiooutput','speaker','Speakers (PC)','pc'),
    endpoint('audiooutput','out12','Line Out 1/2 (AudioBox 1818VSL)'),
    endpoint('audiooutput','out78','Line Out 7/8 (AudioBox 1818VSL)')
  ];
  navigator.mediaDevices.getUserMedia=async ({audio})=>{
    const id=audio.deviceId?.exact||'default';
    qa.opens.push(id);
    const fresh=id==='in12' && qa.opens.length===1;
    const mic=qa.mic??=new Native({sampleRate:44100});
    await mic.resume();
    const dest=mic.createMediaStreamDestination(), osc=mic.createOscillator();
    const split=mic.createChannelMerger(2), gain=mic.createGain();
    gain.gain.value=fresh?Math.pow(10,-10/20):0;
    osc.frequency.value=220;
    osc.connect(gain).connect(split,0,0);split.connect(dest);osc.start();
    const stream=dest.stream, t=stream.getAudioTracks()[0], settings=t.getSettings();
    qa.tracks.push(t);
    Object.defineProperty(t,'label',{value:name});
    t.getSettings=()=>({...settings,channelCount:2,deviceId:id,sampleRate:44100});
    if(fresh)qa.gain=gain;
    return stream;
  };
  addEventListener('benzai-meters',e=>{
    const m=e.detail;
    if(!m?.processed_frames)return;
    qa.frames=m.processed_frames;
    if(m.input_peak>.01 && m.output_peak>.001)qa.lastSignal=qa.frames;
    qa.input=Math.max(qa.input,m.input_peak||0);
    qa.output=Math.max(qa.output,m.output_peak||0);
  });
  qa.state=()=>{
    const a=window.guitairDesktop?.audio;
    const el=id=>document.getElementById(id);
    const out=qa.links.find(([source,d])=>source===a?.monitor&&d.stream===qa.player?.srcObject);
    return {ctxRoutes:qa.ctxRoutes,clockSink:a?.context?.sinkId?.type,monitorLinked:!!out,
      playing:qa.audioNodes.includes(qa.player)&&!qa.player?.paused&&qa.player?.volume>0&&!qa.player.muted,
      playTime:qa.player?.currentTime,detached:!qa.player?.srcObject&&!!qa.player?.paused,
      outputTracks:qa.links.filter(([source,d])=>qa.contexts.includes(d.context)).flatMap(([source,d])=>d.stream.getTracks().map(t=>t.readyState)),
      opens:qa.opens,routes:qa.routes,tracks:qa.tracks.map(t=>t.readyState),
      contexts:qa.contexts.map(c=>c.state),sameTrack:a?.stream?.getAudioTracks()[0]===qa.tracks[0],
      frames:qa.frames, inPeak:qa.input, outPeak:qa.output, inputChannel:a?.inputChannel,
      pair:a?.pair, uiPair:el('fx-pair')?.value, sink:qa.player?.sinkId, running:a?.running,
      dialogOpen:el('device-dialog').hasAttribute('open'), sameClock:a?.context===qa.contexts[0],
      selectedIn:el('input-device')?.value, selectedOut:el('output-device')?.value,
      test:el('input-result')?.textContent, error:el('device-message')?.textContent};
  }
})();
"""


def comprobar_edicion(page):
    """Abrir EQ en la edición completa y regresar al directo con señal nueva."""
    page.evaluate("""() => {
      qa.dialogos = [];
      new MutationObserver(cambios => {
        for(const c of cambios){
          if(c.target.matches('dialog') && c.oldValue===null)qa.dialogos.push(c.target.id);
        }
      }).observe(document.body,{subtree:true, attributes:true, attributeOldValue:true, attributeFilter:['open']});
    }""")
    for directo, selector in [(False, 'a[href="#graphic-eq-panel"]'), (True, '#live-view-toggle')]:
        page.locator(selector).click()
        page.wait_for_function(
            "live => document.body.classList.contains('guitair-live') === live",
            arg=directo, timeout=3000,
        )
        assert page.locator("#effect-chain").is_visible()
        if not directo:
            assert page.locator("#graphic-eq-panel").is_visible()
            assert page.locator("#live-view-toggle").inner_text().strip().upper() == "VOLVER A TOCAR"
        anterior = page.evaluate("qa.frames")
        page.wait_for_function(
            "n => qa.lastSignal > n && qa.level()>.001 && qa.outputLevel()>.001",
            arg=anterior, timeout=4000,
        )
        assert page.locator("dialog[open]").count() == 0
        assert page.evaluate("qa.dialogos") == []
        estado = page.evaluate("qa.state()")
        assert estado["running"] and estado["playing"] and estado["sameTrack"] and estado["sameClock"]
        assert estado["opens"] == ["in12"] and estado["routes"] == ["out78"]
    print("OK EQ de 8 bandas y vuelta al directo con señal", flush=True)


def probar(browser, url, direct, failure=None):
    page = browser.new_page(viewport={'width':1366, 'height':768})
    page.add_init_script(MOCK)
    page.set_default_timeout(24000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    q=page.locator
    try:
        page.goto(url,wait_until='domcontentloaded', timeout=50000)
        button=q('#input-direct' if direct else '#input-probe')
        button.wait_for()
        assert not page.evaluate('qa.opens.length')
        if failure:
            page.evaluate('(m)=>qa.errorMode=m',failure)
        button.click()
        if failure:
            code={'sink':'E11','play':'E15'}[failure]
            page.wait_for_function("code=>document.getElementById('device-message').textContent.includes(code)",arg=code)
            page.wait_for_function("qa.tracks.every(t=>t.readyState==='ended') && qa.contexts.every(c=>c.state==='closed')")
            state=page.evaluate('qa.state()')

            assert state['routes']==['out78'] and state['opens']==['in12'] and not state['ctxRoutes']
            assert state['dialogOpen'] and not state['running'] and not state['playing']
            assert state['detached'] and state['tracks']==['ended'] and state['outputTracks']==['ended']
            assert state['frames']>0 and state['inPeak']>.01 and state['outPeak']>.001
            assert page.locator('#input-direct').is_enabled()
            assert page.evaluate("!guitairDesktop.audio.playbackPlayer && !guitairDesktop.audio.playbackBus && !guitairDesktop.audio.monitor")
        elif not direct:
            page.wait_for_function("document.getElementById('input-result').textContent.includes('Señal detectada')")
            page.wait_for_function("qa.tracks[0]?.readyState==='ended' && qa.contexts.every(c=>c.state==='closed')")
            state=page.evaluate('qa.state()')

            assert state['opens']==['in12'] and not state['running'] and not state['routes']
        else:
            page.wait_for_function("window.guitairDesktop.audio.running && qa.frames>48000 && qa.input>.01 && qa.output>.001")
            q('#device-dialog').wait_for(state='hidden',timeout=3000)
            state=page.evaluate('qa.state()')

            assert state['clockSink']=='none' and not state['ctxRoutes']
            assert state['monitorLinked'] and state['playing'] and state['outputTracks']==['live']
            page.wait_for_function('t=>qa.player.currentTime>t',arg=state['playTime'],timeout=3000)
            assert state['opens']==['in12'] and state['sameTrack']
            assert state['sameClock'] and not state['dialogOpen']
            assert state['inputChannel']==0 and state['selectedIn']=='in12'
            assert state['routes']==['out78'] and state['selectedOut']==state['sink']=='out78'
            assert state['uiPair']==state['pair']=='stereo'
            assert -13 < 20*math.log10(state['inPeak']) < -7
            page.evaluate("""()=>{
              const a=guitairDesktop.audio,tap=a.context.createAnalyser();
              tap.fftSize=4096;a.monitor.connect(tap);
              const b=new Float32Array(tap.fftSize);
              qa.level=()=>{tap.getFloatTimeDomainData(b);return Math.max(...b.map(Math.abs))};
              // Medir también el flujo que recibe el reproductor HTML.
              const reader=qa.mic.createMediaStreamSource(qa.player.srcObject), meter=qa.mic.createAnalyser();
              meter.fftSize=4096;reader.connect(meter);
              qa.outputLevel=()=>{meter.getFloatTimeDomainData(b);return Math.max(...b.map(Math.abs))}
            }""")
            page.wait_for_function('qa.level()>.001 && qa.outputLevel()>.001')
            print('Picos de monitor y reproductor', page.evaluate('[qa.level(),qa.outputLevel()]'), flush=True)
            comprobar_edicion(page)
            page.evaluate('qa.gain.gain.value=0')
            page.wait_for_function('qa.level()<.0001 && qa.outputLevel()<.0001',timeout=9500)
            page.evaluate('qa.gain.gain.value=.15')
            page.wait_for_function('qa.level()>.001 && qa.outputLevel()>.001',timeout=4500)
            q('#audio-button').click()
            page.wait_for_function("qa.tracks.every(t=>t.readyState==='ended') && qa.contexts.every(c=>c.state==='closed')")
            state=page.evaluate('qa.state()')
            assert state['opens']==['in12'] and not state['running']
            assert state['detached'] and state['outputTracks']==['ended']

        assert not errors,errors
    except Exception:
        print('Estado al fallar',page.evaluate('qa.state()'),errors,flush=True)
        raise
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description="Prueba local de audio con entrada simulada.")
    parser.add_argument("--edge", action="store_true", help="Usar Microsoft Edge instalado.")
    args = parser.parse_args()
    if not __debug__:
        parser.error("Ejecuta Python sin -O para mantener activas las comprobaciones.")
    opciones = {"channel": "msedge"} if args.edge else {}
    casos = [
        ("Conexión directa y detención", True, None),
        ("Medición aislada", False, None),
        ("Rechazo de la salida (E11)", True, "sink"),
        ("Rechazo de la reproducción (E15)", True, "play"),
    ]
    handler = partial(ServidorLocal, directory=str(WEB))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        url = f"http://127.0.0.1:{server.server_port}{RUTA}"
        hilo = threading.Thread(target=server.serve_forever, daemon=True)
        hilo.start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(
                    **opciones,
                    args=["--mute-audio", "--use-fake-device-for-media-stream",
                          "--disable-background-timer-throttling", "--disable-renderer-backgrounding"],
                )
                try:
                    for nombre, directo, fallo in casos:
                        probar(browser, url, directo, fallo)
                        print("OK", nombre, flush=True)
                finally:
                    browser.close()
        finally:
            server.shutdown()
            hilo.join()


if __name__ == "__main__":
    main()
