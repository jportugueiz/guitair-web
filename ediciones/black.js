export function blackCards(){
 for(const card of document.querySelectorAll('.effect-card[data-pedal]')){
  const toggle=card.querySelector('.effect-toggle')
  toggle.title=toggle.getAttribute('aria-label')
  card.querySelector('.effect-main').title=card.querySelector('.effect-main').getAttribute('aria-label')
  if(card.dataset.pedal==='mod' && card.querySelector('.effect-name').textContent==='CORUS')card.querySelector('.effect-name').textContent='CHORUS'
 }
}
