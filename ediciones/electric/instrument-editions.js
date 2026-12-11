// Native edition identity; styling never writes DSP.
export function applyEdition(edition){
 if(!edition||edition.id==='acoustic')return;
 document.body.dataset.instrument=edition.id;document.title=edition.title+' · BENZAI';
 const status=document.getElementById('header-status');if(status)status.textContent=(edition.id==='bass'?'BAJO':'GUITARRA')+' · MOTOR NATIVO';
 const plaque=document.querySelector('.model-plaque small');if(plaque)plaque.textContent=edition.series;
 const number=document.querySelector('.model-number');if(number)number.textContent=edition.number;
 const series=document.querySelector('.console-identification small');if(series)series.textContent='BENZAI '+(edition.id==='electric'?'ELECTRIC SERIES':'BASS SERIES');
 const logo=document.querySelector('.brand');if(logo)logo.setAttribute('aria-label',edition.title+', inicio');
 const badge=document.createElement('span');badge.className='instrument-edition-badge';badge.textContent=edition.id==='electric'?'ELECTRIC / METAL':'BASS / INDUSTRIAL';badge.setAttribute('aria-label',edition.title);logo.after(badge);
 if(edition.id==='electric')document.querySelector('[data-bank=guitar]')?.click();
}
