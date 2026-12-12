export function mountPluginLab({store,notify}){
  const $=id=>document.getElementById(id);let identity=crypto.randomUUID();
  {const host=document.createElement('div');host.className='soundcheck-actions';host.innerHTML='<button id="plugin-host" class="button primary" type="button">▦ CARGAR Y USAR PLUGINS EN EL ESTUDIO ↗</button><span>Amplificadores GuitAIr, efectos de estudio y plugins externos WAM 2.0 en cada pista y en el master.</span>';
   $('plugin-status')?.before(host);
   $('plugin-host').addEventListener('click',()=>{const b=document.getElementById('studio-open')||document.getElementById('studio-daw');if(b){b.click();return;}if(window.desktopBridge){window.desktopBridge.call('studio_daw',{}).catch(e=>notify(e.message,'error'));return;}const w=window.open(new URL('./studio.html?v=web-studio-15',import.meta.url),'guitair-studio','popup,width=1500,height=920');if(!w)notify('El navegador bloqueó la ventana: permite ventanas emergentes para este sitio.','error');});}
  const recipes={drive:{saturation_enabled:true,saturation_type:1,saturation_drive:3,saturation_level_db:-3},octave:{pitch_enabled:true,pitch_semitones:-12,pitch_mix:.35},amp:{amp_enabled:true,amp_type:1,amp_gain:3,amp_level_db:-6,cab_enabled:true,cab_type:1},body:{eq_enabled:true,low_db:1.5,high_db:-1},echo:{delay_enabled:true,delay_color:1,delay_mix:.18,delay_feedback:.25},space:{reverb_enabled:true,reverb_type:3,reverb_mix:.18,reverb_hp_hz:150,reverb_lp_hz:6500}};
  $('plugin-recipe').addEventListener('click',()=>{try{const key=$('plugin-module').value;store.apply(recipes[key],'Módulo de guitarra: '+key);$('plugin-status').textContent='Módulo aplicado a la cadena. Ajusta sus controles y guarda un preset para conservarlo.';}catch(e){notify(e.message,'error');}});
  const project=()=>{const name=$('plugin-name').value.trim();if(!/^[A-Za-z0-9][A-Za-z0-9 _-]{1,47}$/.test(name))throw new Error('Nombre: 2–48 letras sin tildes, números, espacios o guiones.');return {schema_version:1,kind:'guitair-plugin-project',project_id:identity,name,params:store.params};};
  $('plugin-new').addEventListener('click',()=>{identity=crypto.randomUUID();$('plugin-status').textContent='Nuevo proyecto: tendrá una identidad VST3 distinta.';});
  $('plugin-export').addEventListener('click',()=>{try{const p=project(),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));a.download='GuitAIr-plugin-project.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);$('plugin-status').textContent='Proyecto exportado. Compílalo con la edición local o el comando de la guía.';}catch(e){notify(e.message,'error');}});
  $('plugin-build').addEventListener('click',async()=>{
    const button=$('plugin-build');button.disabled=true;
    try{if(!['127.0.0.1','localhost'].includes(location.hostname))throw new Error('Para generar el VST3 abre Iniciar-GuitAIr.cmd. En esta web puedes diseñar y exportar el proyecto.');
      const p=project();$('plugin-status').textContent='Compilando tu VST3 localmente… Puede tardar unos minutos.';
      const response=await fetch('/api/plugins/build',{method:'POST',headers:{'Content-Type':'application/json','X-Guitair-Local':'1'},body:JSON.stringify(p),signal:AbortSignal.timeout(300000)});
      if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('Inicia la edición local con Iniciar-GuitAIr.cmd para compilar.');
      const result=await response.json();if(!response.ok)throw new Error(result.error||'No se pudo compilar.');
      if(!/^\/api\/artifacts\/[0-9a-f-]{36}$/.test(result.download))throw new Error('Respuesta de compilación inválida.');
      const link=$('plugin-download');link.href=result.download;link.hidden=false;link.textContent='Descargar '+result.name+' · VST3 + fuentes';$('plugin-status').textContent='Plugin generado. Descomprime el ZIP y copia su carpeta .vst3 al directorio VST3 de usuario. No se instala automáticamente.';
    }catch(e){$('plugin-status').textContent=e.message;notify(e.message,'error');}finally{button.disabled=false;}
  });
}
