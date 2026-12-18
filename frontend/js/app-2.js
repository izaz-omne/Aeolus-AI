
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape' && window.parent !== window) {
    window.parent.postMessage({ type: 'close-fullscreen' }, '*');
  }
});
