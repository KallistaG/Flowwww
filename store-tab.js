'use strict';
 
 
(() => {
  const $ = id => document.getElementById(id);
  const btn = $('storeTabBtn'), panel = $('storeTabPanel');
  if (!btn || !panel) return;
  const OTHER_PANELS = ['controlTabPanel', 'builderTabPanel', 'settingsTabPanel', 'repairTabPanel', 'logsTabPanel'];
  const TYPE_LABEL = {skill: 'Skill', prompt: 'Prompt', zip: 'ZIP', course: 'Course'};
   
  const ICON = {
    free: '<path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20"/><path d="M12 7.5C10.5 4 7 4 7.5 6.3 8 7.5 12 7.5 12 7.5Zm0 0c1.5-3.5 5-3.5 4.5-1.2-.5 1.2-4.5 1.2-4.5 1.2Z"/>',
    skill: '<path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7-5.6-1.9L10.1 9 12 3.5Z"/><path d="M18.5 16v4M16.5 18h4"/>',
    course: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="m10.5 8.2 4 2.3-4 2.3v-4.6ZM8 20h8"/>',
    zip: '<rect x="3.5" y="4" width="17" height="4" rx="1"/><path d="M5 8v11h14V8M10 12h4"/>',
    prompt: '<path d="M5 6h14M5 11h14M5 16h9"/>',
    play: '<path d="M8 5.5v13l10-6.5z" fill="currentColor" stroke="none"/>'
  };
  const icon = name => { const i = document.createElement('i'); i.className = 'store-ico'; i.setAttribute('aria-hidden', 'true');
    i.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICON[name] + '</svg>'; return i; };
  const EMAIL_RE = /^[^\s@<>()",;:\\[\]]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
   
  let products = [], filter = 'all', loadedAt = 0, base = '', busy = new Set(), emailFor = '', preview = null, howTo = null;

  const status = text => { $('storeStatus').textContent = text || ''; };
  async function connection() {
    let c = typeof usageConnection === 'function' ? await usageConnection() : null;
    if (!c && typeof connectCloudRepair === 'function') { await connectCloudRepair(); c = typeof usageConnection === 'function' ? await usageConnection() : null; }
    if (!c) throw Error('Account connection is unavailable. Reopen the extension and try again.');
    base = remoteRepairBase(c.remoteRepairUrl);
    return c;
  }
  function upgradeFor(p) {
    const text = 'This item is free for Pro members. Upgrade to Pro to download "' + p.title + '".';
    status(text);
    if (typeof showUpgradePopup === 'function' && typeof UPGRADE_POPUPS === 'object') showUpgradePopup(UPGRADE_POPUPS.store || UPGRADE_POPUPS.sheets);
    else if (typeof upgradeNudge === 'function') upgradeNudge(text, 'store');
  }
  function howToButton(p) {
    if (!p.howTo?.steps?.length) return null;
    const b = el('button', {type: 'button', className: 'store-action store-secondary store-howto-btn', textContent: 'How to use'});
    b.setAttribute('aria-haspopup', 'dialog');
    b.addEventListener('click', () => showHowTo(p, b));
    return b;
  }
  async function signInFor(what) {
    if (!globalThis.FlowGoogleSignIn?.showSignInPopup) return false;
    return FlowGoogleSignIn.showSignInPopup({eyebrow: 'STORE', title: 'Sign in to ' + what,
      text: 'Products are saved to your 0xFlow account, so you can download them again on any computer.',
      benefits: [['Purchased', 'Download your products again any time']]});
  }

  async function load(force = false) {
    if (!force && products.length && Date.now() - loadedAt < 60000) return render();
    status('Loading the store…');
    try {
      const c = await connection();
      const r = await remoteRepairRequest(c, '/store/products');
      if (r.status !== 200) throw Error(r.body?.error || 'The store is not available right now.');
      products = Array.isArray(r.body?.products) ? r.body.products : [];
      loadedAt = Date.now();
      status(products.length ? '' : 'No products yet. Check back soon.');
    } catch (e) { status('Store could not load: ' + (e.message || e)); }
    render();
  }

  const price = n => '$' + (Number.isInteger(Number(n)) ? Number(n) : Number(n).toFixed(2));
  const peso = n => '₱' + Number(n).toLocaleString('en-US');
  function el(tag, props = {}, ...kids) {
    const node = Object.assign(document.createElement(tag), props);
    for (const k of kids) if (k != null) node.append(k);
    return node;
  }

  function stopPreview(restoreFocus = true) {
    if (!preview) return;
    const {dialog, player, button} = preview;
    preview = null;
    player.pause();
    player.removeAttribute('src');
    player.load();
    dialog.close();
    dialog.remove();
    if (restoreFocus && button.isConnected) button.focus({preventScroll: true});
  }

   
  function closeHowTo(restoreFocus = true) {
    if (!howTo) return;
    const {dialog, button} = howTo;
    howTo = null;
    dialog.close();
    dialog.remove();
    if (restoreFocus && button.isConnected) button.focus({preventScroll: true});
  }

  function showHowTo(p, button) {
    stopPreview(false); closeHowTo(false);
    const close = el('button', {type: 'button', className: 'store-preview-close store-howto-close', textContent: '×'});
    close.setAttribute('aria-label', 'Close how to use');
    const title = el('h2', {textContent: 'How to use'});
    title.id = 'storeHowToTitle';
    const header = el('div', {className: 'store-preview-header store-howto-header'},
      el('div', {className: 'store-howto-titles'}, title, el('p', {className: 'store-howto-product', textContent: p.title})), close);
    const steps = el('ol', {className: 'store-howto-steps'}, ...p.howTo.steps.map(step => el('li', {textContent: step})));
    const body = el('div', {className: 'store-howto-body'}, steps);
    let copy = null;
    if (p.howTo.prompt) {
      const box = el('textarea', {className: 'store-howto-prompt', readOnly: true, value: p.howTo.prompt, rows: 6, spellcheck: false});
      box.setAttribute('aria-label', 'Prompt to send to the agent');
      copy = el('button', {type: 'button', className: 'store-action store-howto-copy', textContent: 'Copy'});
      let timer = 0;
      copy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(p.howTo.prompt); copy.textContent = 'Copied ✓'; }
        catch { box.focus(); box.select(); copy.textContent = 'Press Ctrl+C'; }
        clearTimeout(timer); timer = setTimeout(() => { copy.textContent = 'Copy'; }, 2000);
      });
      body.append(el('div', {className: 'store-howto-prompt-wrap'}, el('strong', {textContent: 'Send this to the agent'}), box, copy));
    }
     
    const last = copy || close;
    const dialog = el('dialog', {className: 'store-preview-dialog store-howto-dialog'}, header, body);
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'storeHowToTitle');
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      if (event.shiftKey && document.activeElement === close) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); close.focus(); }
    });
    close.addEventListener('click', () => closeHowTo());
    dialog.addEventListener('cancel', event => { event.preventDefault(); closeHowTo(); });
    const outside = event => {
      if (event.target !== dialog) return false;
      const {left, top, right, bottom} = dialog.getBoundingClientRect();
      return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
    };
    let startedOnBackdrop = false;
    dialog.addEventListener('pointerdown', event => { startedOnBackdrop = outside(event); });
    dialog.addEventListener('click', event => { if (startedOnBackdrop && outside(event)) closeHowTo(); });
    howTo = {dialog, button};
    document.body.append(dialog);
    dialog.showModal();
    close.focus({preventScroll: true});
  }

  function playPreview(p, button) {
    stopPreview(false); closeHowTo(false);
    const player = el('video', {className: 'store-preview', controls: true, playsInline: true, preload: 'none'});
    const close = el('button', {type: 'button', className: 'store-preview-close', textContent: '×', autofocus: true});
    close.setAttribute('aria-label', 'Close preview');
     
    const focusEdge = target => {
      const edge = el('span', {className: 'store-preview-focus-edge', tabIndex: 0});
      edge.addEventListener('focus', () => target.focus());
      return edge;
    };
    const header = el('div', {className: 'store-preview-header'}, el('h2', {textContent: p.title}), close);
    const dialog = el('dialog', {className: 'store-preview-dialog'}, focusEdge(player), header, player, focusEdge(close));
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', 'Preview for ' + p.title);
    player.setAttribute('aria-label', 'Preview for ' + p.title);
    if (p.cover) player.poster = base + p.cover;
    player.addEventListener('loadedmetadata', () => {
      if (player.videoWidth && player.videoHeight) dialog.style.setProperty('--store-preview-ratio', player.videoWidth / player.videoHeight);
    });
    player.addEventListener('error', () => {
      if (preview?.player !== player) return;
      stopPreview();
      status('This video preview could not play.');
    }, {once: true});
    close.addEventListener('click', () => stopPreview());
    dialog.addEventListener('cancel', event => { event.preventDefault(); stopPreview(); });
    const outside = event => {
      if (event.target !== dialog) return false;
      const {left, top, right, bottom} = dialog.getBoundingClientRect();
      return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
    };
    let startedOnBackdrop = false;
    dialog.addEventListener('pointerdown', event => { startedOnBackdrop = outside(event); });
    dialog.addEventListener('click', event => { if (startedOnBackdrop && outside(event)) stopPreview(); });
    preview = {dialog, player, button};
    document.body.append(dialog);
    dialog.showModal();
    close.focus({preventScroll: true});
    player.src = base + p.video;
    void player.play().catch(() => {});  
  }

  function card(p) {
    const cover = el('div', {className: 'store-cover'});
    if (p.cover) {
      const img = el('img', {alt: '', loading: 'lazy', decoding: 'async'});
      img.src = base + p.cover;
      img.addEventListener('error', () => img.remove(), {once: true});
      cover.append(img);
    }
    if (p.badge) cover.append(el('span', {className: 'store-badge store-badge-' + p.badge.toLowerCase(), textContent: p.badge}));
     
     
     
    const kind = ICON[p.type] ? p.type : 'prompt';
    cover.append(el('span', {className: 'store-kind'}, icon(kind), el('span', {textContent: TYPE_LABEL[p.type] || 'Prompt'})));
    const priceRow = el('div', {className: 'store-price'});
    if (p.free) priceRow.append(el('b', {className: 'store-free', textContent: p.proOnly ? 'Free for Pro' : 'Free'}));
    else {
      priceRow.append(el('b', {textContent: price(p.usd)}));
      if (p.oldUsd) priceRow.append(el('s', {textContent: price(p.oldUsd)}));
      priceRow.append(el('span', {className: 'store-php', textContent: peso(p.php)}));
      if (p.oldPhp) priceRow.append(el('s', {className: 'store-php-old', textContent: peso(p.oldPhp)}));
    }
    cover.append(priceRow);
    if (p.video) {
      const play = el('button', {type: 'button', className: 'store-play', title: 'Play preview'}, icon('play'));
      play.setAttribute('aria-label', 'Play preview for ' + p.title);
      play.addEventListener('click', () => playPreview(p, play));
      cover.append(play);
    }
    const action = el('button', {type: 'button', className: 'store-action'});
    let note = null;
    if (p.owned && !p.hasFile && p.deliveryNote) {
       
      action.textContent = 'Purchased ✓';
      action.disabled = true;
      action.classList.add('store-secondary');
      note = el('p', {className: 'store-delivery', textContent: p.deliveryNote});
    } else if (p.owned) {
      action.textContent = p.hasFile ? 'Download' : 'Coming soon';
      action.disabled = !p.hasFile;
      action.classList.add('store-download');
      if (!p.hasFile) action.classList.add('store-secondary');
      action.addEventListener('click', () => download(p, action));
    } else if (p.free && p.proOnly) {
      action.textContent = 'Upgrade to Pro';
      action.classList.add('store-upgrade');
      action.title = 'This item is free for Pro members.';
      action.addEventListener('click', () => upgradeFor(p));
    } else if (p.pending) {
      action.textContent = 'Checking payment…';
      action.classList.add('store-secondary');
      action.title = 'Order ' + (p.order?.code || '') + ': we check your receipt by hand, usually within a day.';
      action.addEventListener('click', () => buy(p, action));
    } else {
      action.textContent = 'Buy';
      action.addEventListener('click', () => buy(p, action));
    }
    if (busy.has(p.id)) action.disabled = true;
     
     
    return el('article', {className: 'store-card' + (p.owned ? ' is-owned' : '')}, cover,
      el('div', {className: 'store-body'},
        el('div', {className: 'store-title-row'}, el('h3', {textContent: p.title, title: p.title})),
        el('p', {className: 'store-desc', textContent: p.description || '', title: p.description || ''}),
        note,
        emailFor === p.id && !p.owned ? emailStep(p) : null,
        emailFor === p.id && !p.owned ? null : el('div', {className: 'store-foot'}, action, howToButton(p))));
  }
   
  function emailStep(p) {
    const input = el('input', {type: 'email', className: 'store-email', placeholder: 'you@example.com', autocomplete: 'email', maxLength: 200, value: p.buyerEmail || '', required: true});
    const error = el('p', {className: 'store-email-error', role: 'alert'});
    const go = el('button', {type: 'submit', className: 'store-action', textContent: 'Continue to payment'});
    const cancel = el('button', {type: 'button', className: 'store-cancel', textContent: 'Cancel'});
    cancel.addEventListener('click', () => { emailFor = ''; render(); });
    const form = el('form', {className: 'store-email-step'},
      el('label', {textContent: p.emailPrompt || 'Where should we send your course access?'}, input),
      error, el('div', {className: 'store-email-actions'}, cancel, go));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const email = input.value.trim();
      if (!EMAIL_RE.test(email)) { error.textContent = 'Please enter a valid email address.'; input.focus(); return; }
      p.buyerEmail = email;
      void buy(p, go, email);
    });
    setTimeout(() => input.focus(), 0);
    return form;
  }

  function render() {
    const q = ($('storeSearch').value || '').trim().toLowerCase();
    const shown = products.filter(p => (filter === 'all' || p.owned) && (!q || (p.title + ' ' + p.description + ' ' + p.type).toLowerCase().includes(q)));
    const grid = $('storeGrid');
    stopPreview(false); closeHowTo(false);
    grid.replaceChildren(...shown.map(card));
    if (!shown.length && products.length) grid.append(el('p', {className: 'store-empty muted', textContent: filter === 'owned' ? 'Nothing purchased yet. Free products show here too.' : 'No products match your search.'}));
  }

  async function buy(p, button, email) {
     
    if (p.askEmail && !email) { emailFor = p.id; render(); return; }
    busy.add(p.id); button.disabled = true; status('');
    const body = {product: p.id, ...(email ? {email} : {})};
    try {
      const c = await connection();
      let r = await remoteRepairRequest(c, '/store/order', body);
      if (r.status === 403 && await signInFor('buy')) r = await remoteRepairRequest(await connection(), '/store/order', body);
      if (r.status === 200 && r.body?.url && r.body.external) {
         
        chrome.tabs.create({url: r.body.url});
        status('The ' + p.title + ' page opened in a new tab. Order and pay there.');
      } else if (r.status === 200 && r.body?.url) {
        emailFor = '';
        chrome.tabs.create({url: r.body.url});
        status('Checkout opened. Your order code: ' + r.body.code + '. ' + (p.askEmail
          ? 'After we approve your receipt, access is sent to ' + email + '.' : 'After we approve your receipt, Download appears here.'));
        render();
      } else if (r.status === 409) { status(r.body?.error || ''); await load(true); }
      else status(r.body?.error || 'Checkout is not available right now.');
    } catch (e) { status('Checkout could not open: ' + (e.message || e)); }
    finally { busy.delete(p.id); button.disabled = false; }
  }

  async function download(p, button) {
    busy.add(p.id); button.disabled = true; const label = button.textContent; button.textContent = 'Downloading…'; status('');
     
     
    const ctl = new AbortController(); let timer = 0;
    const watch = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(new DOMException('The download stopped (no data for 60 s). Please try again.', 'TimeoutError')), 60000); };
    watch();
    try {
      const c = await connection();
      const get = conn => repairFetch(base + '/store/download/' + encodeURIComponent(p.id), {headers: {Authorization: 'Bearer ' + conn.remoteRepairToken}, redirect: 'error', signal: ctl.signal});
      let res = await get(c);
      if (res.status === 401 && typeof renewCloudRepair === 'function' && await renewCloudRepair(c)) res = await get(await connection());
      if (res.status === 403 && await signInFor('download')) res = await get(await connection());
      if (!res.ok) {
        let body = null; try { body = await res.json(); } catch {}
        if (res.status === 402 && body?.code === 'PRO_ONLY') { upgradeFor(p); await load(true); return; }
        throw Error(body?.error || 'Download failed (' + res.status + ').');
      }
      const name = (/filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '') || [])[1] || p.id;
      const total = Number(res.headers.get('Content-Length')) || 0;
      const parts = []; let got = 0;
      if (res.body?.getReader) {
        const reader = res.body.getReader();
        for (;;) {
          watch();
          const {done, value} = await reader.read();
          if (done) break;
          parts.push(value); got += value.length;
          button.textContent = total ? 'Downloading… ' + Math.min(99, Math.floor(got * 100 / total)) + '%' : 'Downloading… ' + (got / 1048576).toFixed(1) + ' MB';
        }
      } else parts.push(await res.blob());
      clearTimeout(timer);
      if (total && got && got < total) throw Error('The download was cut off. Please try again.');
      const url = URL.createObjectURL(new Blob(parts, {type: res.headers.get('Content-Type') || 'application/octet-stream'}));
      const a = el('a', {href: url, download: name});
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status('Saved ' + name + ' to your Downloads folder.');
    } catch (e) {
      const why = ctl.signal.aborted && ctl.signal.reason?.message ||
        (/terminated|network|failed to fetch/i.test(e?.message || '') ? 'The connection dropped. Please try again.' : e?.message || e);
      status('Download failed: ' + why);
    }
    finally { clearTimeout(timer); busy.delete(p.id); button.disabled = false; button.textContent = label; }
  }

   
  let lastTab = null;
  const hide = () => { panel.classList.add('hidden'); stopPreview(false); closeHowTo(false); btn.setAttribute('aria-pressed', 'false'); };
  function show() {
    lastTab = document.querySelector('.top-tab[aria-selected="true"]');
    for (const id of OTHER_PANELS) $(id)?.classList.add('hidden');
    panel.classList.remove('hidden');
    btn.setAttribute('aria-pressed', 'true');
    document.querySelectorAll('.top-tab').forEach(tab => tab.setAttribute('aria-selected', 'false'));
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    load(false);
  }
   
  btn.addEventListener('click', () => { if (panel.classList.contains('hidden')) show(); else { hide(); (lastTab || $('controlTabBtn'))?.click(); } });
   
   
  new MutationObserver(() => {
    if (panel.classList.contains('hidden')) { stopPreview(false); closeHowTo(false); return; }
    if (OTHER_PANELS.some(id => $(id) && !$(id).classList.contains('hidden'))) hide();
  }).observe(document.body, {subtree: true, attributes: true, attributeFilter: ['class']});
  document.addEventListener('click', e => { if (e.target.closest?.('.top-tab')) hide(); }, true);
  $('storeSearch').addEventListener('input', render);
  panel.querySelectorAll('[data-store-filter]').forEach(b => b.addEventListener('click', () => {
    filter = b.dataset.storeFilter;
    panel.querySelectorAll('[data-store-filter]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    render();
  }));
   
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !panel.classList.contains('hidden')) load(Date.now() - loadedAt > 15000); });
})();
