// Arranque de la edición web: carga la edición pedida y la consola actual de GuitAIr.
window.addEventListener('error',e=>window.desktopStartupError=String(e.error||e.message));window.addEventListener('unhandledrejection',e=>window.desktopStartupError=String(e.reason));
import {WebBridge} from './web-bridge.js?v=321';
const edition=document.documentElement.dataset.edition||'electric';
const bootstrap=await (await fetch(`./ediciones/${edition}-208v.json`,{cache:'no-cache'})).json();
import {centerFactory} from '../amp-factory146.js';
centerFactory(bootstrap);
const realFetch=window.fetch.bind(window);
window.fetch=(input,init)=>{const url=typeof input==='string'?input:input?.url||String(input);
  if(/(^|\/)parameters\.json(\?|$)/.test(url))return Promise.resolve(new Response(JSON.stringify(bootstrap.catalog),{headers:{'Content-Type':'application/json'}}));
  return realFetch(input,init);};
window.guitairWeb=true;
window.desktopBridge=new WebBridge(bootstrap,edition);
await import('./desktop-main.js?v=pausa325');

await import('./amp-editor.js?v=317');

if(!location.pathname.endsWith('vista99.html'))await import('../inicio.js?v=228');

import {monitorOutput} from '../output238.mjs?v=317';
monitorOutput();
