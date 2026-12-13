// The settings link works before the catalog loads, even without showModal().
(function () {
  var timer, ready = false;
  function openPanel(dialog) {
    if (dialog.hasAttribute('open')) return;
    if (typeof dialog.showModal === 'function') {
      try { dialog.showModal(); } catch (_) { /* embedded browser */ }
    }
    if (!dialog.hasAttribute('open')) {
      dialog.classList.add('device-overlay');
      dialog.setAttribute('open','');
      dialog.setAttribute('role','dialog');
      dialog.querySelector('.device-exit').focus();
    }
    if (ready || timer) return;
    var message = document.getElementById('device-message');
    message.textContent = 'Cargando la pedalera… Los controles de audio se activarán en unos segundos.';
    timer = setTimeout(function () {
      message.removeAttribute('data-loading');
      message.textContent = 'El motor no ha iniciado. Abre el enlace directamente en Chrome, Edge, Firefox o Safari actualizado, fuera del navegador del chat.';
    }, 15000);
  }
  window.guitairOpenDevices = openPanel;
  function openEarly(event) {
    if (!event.target.closest('#device-button, #audio-button')) return;
    var dialog = document.getElementById('device-dialog');
    if (!dialog) return; // The link targets the dialog when the parser reaches it.
    openPanel(dialog);
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function closeOverlay(event) {
    var dialog = document.getElementById('device-dialog');
    if (!dialog || !dialog.classList.contains('device-overlay')) return;
    if (event.type === 'keydown' ? event.key !== 'Escape' : !event.target.closest('.device-exit')) return;
    event.preventDefault();
    dialog.removeAttribute('open');
    dialog.classList.remove('device-overlay');
    dialog.dispatchEvent(new Event('close'));
    document.getElementById('device-button').focus();
  }
  document.addEventListener('click', closeOverlay, true);
  document.addEventListener('keydown', closeOverlay, true);
  document.addEventListener('click', openEarly, true);
  window.addEventListener('guitair-console-ready', function () {
    ready = true;
    clearTimeout(timer);
    document.removeEventListener('click', openEarly, true);
  });
})();
