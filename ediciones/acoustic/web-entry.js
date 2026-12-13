// Arranque de la edición web: carga la edición pedida y la consola actual de GuitAIr.
window.addEventListener('error',e=>window.desktopStartupError=String(e.error||e.message));window.addEventListener('unhandledrejection',e=>window.desktopStartupError=String(e.reason));
import {WebBridge} from './web-bridge.js?v=web-studio-24';
const edition=document.documentElement.dataset.edition||'electric';
const bootstrap=await (await fetch(`./ediciones/${edition}-201v.json`,{cache:'no-cache'})).json();
const realFetch=window.fetch.bind(window);
window.fetch=(input,init)=>{const url=typeof input==='string'?input:input?.url||String(input);
  if(/(^|\/)parameters\.json(\?|$)/.test(url))return Promise.resolve(new Response(JSON.stringify(bootstrap.catalog),{headers:{'Content-Type':'application/json'}}));
  return realFetch(input,init);};
window.guitairWeb=true;
window.desktopBridge=new WebBridge(bootstrap,edition);
await import('./desktop-main.js?v=web-studio-24');

await import('./amp-editor.js?v=web-studio-27b');
