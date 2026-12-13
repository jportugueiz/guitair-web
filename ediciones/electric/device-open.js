// Register before the buttons can paint, independently of the DSP and catalog.
(function () {
  let timer;
  function openEarly(event) {
    if (!event.target.closest('#device-button, #audio-button')) return;
    event.stopImmediatePropagation();
    const dialog = document.getElementById('device-dialog');
    if (!dialog) {
      document.addEventListener('readystatechange', () => {
        document.getElementById('device-button').click();
      }, {once:true});
      return;
    }
    if (!dialog.open) dialog.showModal();
    if (timer) return;
    const message = document.getElementById('device-message');
    message.hidden = false;
    message.dataset.loading = '';
    message.textContent = 'Cargando la pedalera… Los controles de audio se activarán en unos segundos.';
    timer = setTimeout(() => {
      delete message.dataset.loading;
      message.textContent = 'La pedalera aún no ha cargado. Revisa tu conexión y vuelve a cargar la página si el problema continúa.';
    }, 15000);
  }
  document.addEventListener('click', openEarly, true);
  window.addEventListener('guitair-console-ready', () => {
    clearTimeout(timer);
    document.removeEventListener('click', openEarly, true);
  }, {once:true});
})();
