"""Probador de GuitAIr, prueba integral por QR y WebRTC con dos contextos independientes.

python -m pip install playwright zxing-cpp pillow
python -m playwright install chromium
python herramientas/pruebas/probador.py [--edge] [--online]

Requiere Internet para la señalización PeerJS. Audio silenciado y sin micrófono.
No sustituye una prueba en dos dispositivos físicos ni mide latencia de la red Wi-Fi.
"""
from pathlib import Path
import sys,threading
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from PIL import Image
import zxingcpp,io

class Quiet(SimpleHTTPRequestHandler):
 extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm'}
 def log_message(self,*a):pass

server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(Path(__file__).resolve().parents[2])))
threading.Thread(target=server.serve_forever,daemon=True).start()
base='https://jportugueiz.github.io/guitair-web' if '--online' in sys.argv else f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge' if '--edge' in sys.argv else None,args=['--mute-audio','--use-fake-device-for-media-stream'])
 for ed in ['electric','acoustic','bass']:
  p=b.new_page(viewport={'width':1500,'height':880});errors=[];q=p.locator
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.set_default_timeout(35000)
  p.add_init_script("""window.stats={mic:0,frames:0,input:0,output:0};navigator.mediaDevices.getUserMedia=async()=>{stats.mic++;throw Error("mic")};
  addEventListener('guitair-web-metrics',({detail:d})=>{stats.frames++;stats.input=Math.max(stats.input,d.input_peak);stats.output=Math.max(stats.output,d.output_peak)});""")
  p.goto(base+'/ediciones/'+ed+'/?v=fx97&probador=1',wait_until='domcontentloaded')
  p.wait_for_function('!!window.guitairDesktop')
  original=p.evaluate('guitairDesktop.store.params.instrument_voice')
  q('#phone-start').wait_for(state='visible')
  q('#phone-start').click()
  p.wait_for_function("""['waiting','error'].includes(document.querySelector('#phone-panel').dataset.mode)""")
  print(ed,q('#phone-state').inner_text(),errors)
  assert q('#phone-qr').is_visible()
  qr=zxingcpp.read_barcode(Image.open(io.BytesIO(q('#phone-qr').screenshot())))
  assert qr and qr.text.startswith(base+'/telefono/?tipo='+ed+'#gtr-')
  assert p.evaluate('!guitairDesktop.audio.stream && guitairDesktop.audio.running && !stats.mic')
  c=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
  c.set_default_timeout(24000)
  c.on('pageerror',lambda e:errors.append(str(e)))
  link=qr.text;del qr; c.goto(link,wait_until='domcontentloaded')
  c.locator('#link[data-state=connected]').wait_for()
  q('#phone-panel').wait_for(state='hidden')
  print('QR leído y canal WebRTC abierto',q('#touch-tester').inner_text())
  def reset():
   p.evaluate('Object.assign(stats,{input:0,output:0,frames:0})')
  def signal():
   p.wait_for_function('stats.output>0.00001 && stats.input>0.0001 && stats.frames>3',timeout=5000)
   data=p.evaluate('stats')
   assert data['mic']==0 and data['output']<=1.0,data
   print(data)
  for t in (['electric','acoustic','nylon','bass'] if ed=='electric' else [ed]):
   c.locator('#instrument').select_option(t)
   c.wait_for_timeout(180)
   reset()
   box=c.locator('#pick').bounding_box()
   c.mouse.move(box['x']+box['width']/2,box['y']+box['height']-3);c.mouse.down();c.mouse.move(box['x']+box['width']/2,box['y']+2,steps=10);c.mouse.up()
   expected={'electric':42,'acoustic':35,'nylon':39,'bass':43}[t]
   p.wait_for_function('v=>guitairDesktop.audio.params.instrument_voice===v',arg=expected)
   q('.instrument-gallery-button[data-voice-state=ready]').wait_for(state='attached',timeout=7000)
   print(t,q('#touch-tester').inner_text(),end=' ');signal()
   c.keyboard.press('Space')
  assert p.evaluate("guitairDesktop.store.params.instrument_voice")==original
  if ed=='electric':
   c.locator('#instrument').select_option('electric')
   p.wait_for_function('guitairDesktop.audio.params.instrument_voice===42')
   # Drive se conmuta en la pedalera, sin desconectar el controlador.
   p.evaluate("window.testNode=guitairDesktop.audio.node")
   before=p.evaluate('guitairDesktop.audio.params.saturation_enabled')
   q('[data-pedal=drive] .effect-toggle').click()
   assert p.evaluate('guitairDesktop.audio.params.saturation_enabled') != before
   reset()
   c.locator('#pick').tap()
   signal()
   assert p.evaluate('guitairDesktop.audio.node===window.testNode && guitairDesktop.audio.params.instrument_voice===42')
   q('[data-pedal=drive] .effect-toggle').click()
   q('.instrument-gallery-button').click()
   q('.ii-gallery [data-id="33"]').click()
   p.wait_for_function('guitairDesktop.audio.params.instrument_voice===33')
   reset()
   c.locator('#pick').tap()
   signal()
  q('a[href="#graphic-eq-panel"]').click()
  assert q('#effect-chain').is_visible() and not q('dialog[open]').count()
  q('#graphic-eq-toggle').click()
  reset()
  c.keyboard.press('2');signal()
  q('#live-view-toggle').click()
  assert p.evaluate('guitairDesktop.audio.running')
  c.close()
  q('#touch-tester[data-mode=waiting]').wait_for()
  q('#touch-tester').click()
  q('#phone-keys').click()
  frame=p.frame_locator('#phone-local iframe')
  frame.locator('#link[data-state=connected]').wait_for()
  reset()
  frame.locator('#pick').click()
  signal()
  q('#phone-stop').click()
  p.wait_for_function('!guitairDesktop.audio.context')
  assert p.evaluate('!guitairDesktop.audio.touchProfile && !stats.mic && guitairDesktop.audio.params.instrument_voice===guitairDesktop.store.params.instrument_voice')
  print('STOP OK',ed,errors)
  assert not errors
  p.close()
 b.close()
