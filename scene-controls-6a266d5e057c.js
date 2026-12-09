import {createPerformanceOrders} from './voice-f8a2c7708710.js';
export function mountSceneControls({store,audio,notify}){
  const orders=createPerformanceOrders({store,audio}),root=document.getElementById('scene-switches');
  for(const section of ['Intro','Estrofa','Coro','Puente','Solo']){const button=document.createElement('button');button.type='button';button.className='button subtle';button.textContent=section;button.dataset.sceneSection=section;button.setAttribute('aria-pressed','false');button.addEventListener('click',()=>{try{orders.prepare({action:'section',section});orders.approve();}catch(e){notify(e.message,'error');}});root.append(button);}
  const render=()=>{const current=store.currentPreset?.hierarchy.section;for(const b of root.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.sceneSection===current));};store.subscribe(render);render();
}
