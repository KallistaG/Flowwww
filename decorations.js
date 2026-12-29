 
if (typeof mobileOverlayDevice === 'function' && mobileOverlayDevice()) {
  const mobileStyle = document.createElement('style');
  mobileStyle.textContent = '.platform-field::after{animation:none;filter:none}';
  document.head.append(mobileStyle);
}

 
document.querySelectorAll('section.card').forEach(card => {
  for (const color of ['violet']) {
    const accent = document.createElement('span');
    accent.className = `card-accent ${color}`;
    accent.setAttribute('aria-hidden', 'true');
    card.append(accent);
  }
});
