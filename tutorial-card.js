 
 
(() => {
  const URL = 'https://youtu.be/W-24LaX1r9Q', KEY = 'tutorialCardDone';
  const card = document.getElementById('tutorialCard');
  const openVideo = () => { if (globalThis.chrome?.tabs?.create) chrome.tabs.create({url: URL}); else window.open(URL, '_blank', 'noopener'); };
  const done = () => { if (card) card.hidden = true; try { chrome.storage.local.set({[KEY]: true}); } catch {   } };
  document.getElementById('tutorialCardOpen')?.addEventListener('click', () => { done(); openVideo(); });
  document.getElementById('tutorialCardClose')?.addEventListener('click', done);
   
  document.getElementById('headerAccountMenu')?.addEventListener('click', event => {
    if (event.target.closest?.('[data-header-action="tutorial"]')) openVideo();
  });
  if (!card) return;
  Promise.resolve().then(() => chrome.storage.local.get(KEY)).then(saved => { card.hidden = !!saved?.[KEY]; }, () => { card.hidden = false; });
})();
