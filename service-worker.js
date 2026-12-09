// Static application only. Audio and presets never leave this browser.
const CACHE = 'guitair-independent-8b5baa13a22d';
const ASSETS = ['./', './index.html', './styles.css', './main.js', './state.js',
  './parameters.json', './audio.js', './worklet.js', './pedal-dsp.wasm', './LICENSE.txt',
  './hardware.js', './hardware.css', './soundcheck.js', './soundcheck-ui.js', './soundcheck.css', './plugin-lab.js', './demo.js', './assets/demo/acoustic-runway.mp3', './assets/demo/comparacion.mp3', './vendor/bap/spectrum.js', './assets/benzai/Inter.woff2',
  './assets/benzai/metal.png',
  './assets/benzai/key.webp', './assets/benzai/encoder.png',
  './assets/benzai/tapa_normal.png', './assets/benzai/footswitch.png', './assets/benzai/screw.png',
  './assets/benzai/guitair-logo.svg', './assets/benzai/guitair-icon.svg'];
// IMMUTABLE ASSETS BEGIN
ASSETS.push(...["./state-7522cc6d2394.js", "./spectrum-528d075e4380.js", "./audio-cb72fdafb4f2.js", "./hardware-fb909cf7f7c6.js", "./soundcheck-a92bf4db8d98.js", "./soundcheck-ui-29f511a2390d.js", "./plugin-lab-1ca0c224bd90.js", "./demo-8cf650180cf4.js", "./reader-413321d62fa5.js", "./data-1fd2c9dd9988.js", "./guitair-knowledge-8c686ecefe7f.js", "./supergenius-55aa035c17df.js", "./voice-f8a2c7708710.js", "./assistant-panels-61bdcb2f95d1.js", "./sections-f4d32ed8fda5.js", "./section-demo-15f3cf130903.js", "./scene-controls-6a266d5e057c.js", "./wav-564d898c1b15.js", "./loop-library-e39cd1a2bc93.js", "./main-d59b5c955d8f.js", "./pedal-dsp-48f5d5dab0cc.wasm", "./worklet-127c4eb958bb.js", "./assets/demo/voice/bridge.wav", "./assets/demo/voice/chorus.wav", "./assets/demo/voice/confirm.wav", "./assets/demo/voice/intro.wav", "./assets/demo/voice/overdub.wav", "./assets/demo/voice/play.wav", "./assets/demo/voice/record.wav", "./assets/demo/voice/solo.wav", "./assets/demo/voice/stop.wav", "./assets/demo/voice/verse.wav", "./assets/presets/secciones.json", "./assets/docs/pedalboard-research.html", "./assets/demo/secciones-voz-loop.mp3", "./styles-815aaedf8cd0.css", "./hardware-d2d07773819c.css", "./soundcheck-322dd259053a.css"]);
// IMMUTABLE ASSETS END
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
    event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => (key.startsWith('pedalera-web-') || key.startsWith('pedalera-benzai-') || key.startsWith('guitair-benzai-') || key.startsWith('guitair-soundcheck-') || key.startsWith('guitair-independent-')) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).then(response => {
      if (response.ok) caches.open(CACHE).then(cache => cache.put('./index.html', response.clone()));
      return response;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request,{ignoreSearch:true})).then(cached => cached || fetch(event.request)));
});
