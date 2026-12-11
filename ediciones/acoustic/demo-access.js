// Demonstrations are optional help content, never part of the working surface.
export function mountDemoAccess(){
 const content=document.querySelector('section[aria-labelledby="demo-title"]');
 const help=document.getElementById('help-dialog');
 if(!content||!help)throw new Error('No se encontró el contenido de demostraciones');
 const dialog=document.createElement('dialog');dialog.id='demos-dialog';dialog.className='modal';dialog.setAttribute('aria-label','Demostraciones de GuitAIr');
 const form=document.createElement('form');form.method='dialog';form.className='modal-close';
 const close=document.createElement('button');close.className='icon-button';close.setAttribute('aria-label','Cerrar demostraciones');close.textContent='×';form.append(close);dialog.append(form);
 dialog.append(content);content.hidden=false;document.body.append(dialog);
 const launch=document.createElement('button');launch.id='open-demos';launch.type='button';launch.className='button subtle';launch.textContent='Abrir demostraciones';help.append(launch);
 launch.addEventListener('click',()=>{help.close();dialog.showModal();});
 dialog.addEventListener('close',()=>{
  for(const audio of content.querySelectorAll('audio'))audio.pause();
  for(const id of ['demo-stop','section-demo-stop']){const stop=document.getElementById(id);if(stop&&!stop.disabled)stop.click();}
 });
 return {dialog,launch,content};
}
