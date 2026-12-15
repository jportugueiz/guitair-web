// Only navigate. Never press a record, processing, transport or export control.
const destinations={
 start:'all #proj-name', importar:'all #b-files files', input:'record [data-k=mon]', pedal:'record .thead',
 tempo:'all #bpm', record:'record [data-k=arm]', loop:'record #t-loop', takes:'edit [data-k=takes]',
 edit:'edit #lane-size', split:'edit #e-split', fade:'edit #e-fin', grid:'edit #grid',
 mix:'mix .strip:not(.master):not(.fxret) .fadebox',send:'mix .fxret',eq:'mix [data-i=eq]',
 comp:'mix [data-i=comp]',fx:'mix [data-fx]',bus:'all #add-bus',auto:'edit [data-k=auto]',
 practice:'all #b-practice practice',ai:'all #b-ainstein ainstein',master:'master .master',
 reference:'master #inspector .drop',aimaster:'all #b-ainstein ainstein',export:'master #export'
};
const specific=[
 [/nombrar y colorear/i,'record .thead .top input'],[/mover y recortar/i,'edit .lane .lcont'],
 [/silenciar, escuchar/i,'mix .strip .msr'],[/sesión de demostración/i,'all #demo-session files'],
 [/sincronizar ecos/i,'mix .fxret + .fxret'],
 [/marcador/i,'all #b-markers markers'],[/atajos/i,'all #help'],[/pantalla completa/i,'edit #fullscreen'],
 [/tomas guardadas/i,'all #b-takes takes'],[/punch/i,'record #t-punch'],[/metrónomo/i,'record #t-click'],
 [/previ[ao] de/i,'record #t-count'],[/compás/i,'all #sig'],[/onda/i,'edit #wave-scale'],
 [/duplicar/i,'edit #e-dup'],[/normalizar clip/i,'edit #e-norm'],[/silencios/i,'edit #e-silence'],
 [/deshacer/i,'edit #e-undo'],[/crear pista/i,'record #add-track'],[/vca/i,'all #add-vca'],
 [/limitador final/i,'master #lim'],[/mono y dim/i,'master #mono'],[/analizador/i,'master .analysis'],
 [/latencia|cruzado/i,'all #inspector'],[/transporte/i,'all #t-play']
];
let clear=()=>{};
export function goTo(topic,title=''){
 clear();
 const q=s=>document.querySelector(s);
 const dest=specific.find(([re])=>re.test(title))?.[1]||destinations[topic]||destinations.start;
 const [view,...parts]=dest.split(' ');
 const tab=['markers','files','takes','practice','ainstein'].includes(parts.at(-1))?parts.pop():null;
 q('#studio-guide')?.close();
 if(document.body.dataset.view!==view)q('[data-mode="'+view+'"]')?.click();
 if(tab)q('[data-b="'+tab+'"]')?.click();
 const target=q(parts.join(' '));
 const el=target?.getClientRects().length?target:q(view==='mix'?'[data-mode=record]':'#add-track');
 const note=document.createElement('div');
 note.setAttribute('role','region');note.setAttribute('aria-label','Recorrido de Estudio');
 note.style.cssText='position:fixed;z-index:12000;right:12px;max-width:calc(100vw - 24px);display:flex;align-items:center;gap:8px;background:#0a151a;color:white;padding:8px;border:1px solid #58edff;border-radius:10px;box-shadow:0 4px 24px #000b;font:14px system-ui';
 note.innerHTML='<span role="status"></span><button type="button">Volver a la guía</button><button type="button" aria-label="Cerrar indicación">✕</button>';
 note.firstChild.textContent=el===target?(title||'Control señalado en cian'):topic==='takes'?'Graba varias pasadas en ciclo para ver T.':'Primero crea una pista de audio en Grabar.';
 el?.scrollIntoView({block:'nearest',inline:'nearest'});
 note.style[el?.getBoundingClientRect().bottom>innerHeight-95?'top':'bottom']='10px';
 const old=el?.style.outline,offset=el?.style.outlineOffset;
 if(el){el.style.outline='3px solid #50efff';el.style.outlineOffset='-2px';}
 function dismiss(){note.remove();if(el){el.style.outline=old;el.style.outlineOffset=offset;}q('#guide-open')?.removeEventListener('click',dismiss);clear=()=>{};}
 clear=dismiss;
 note.lastChild.onclick=dismiss;
 note.children[1].onclick=()=>{dismiss();q('#guide-open').click();};
 q('#guide-open')?.addEventListener('click',dismiss);
 document.body.append(note);
}

