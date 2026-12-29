 
(() => {
  'use strict';

  const CHANNEL_NAME = '0xflow-live-board';
  const SNAPSHOT_KEY = 'oxflowLiveBoardSnapshot';
  const DB_NAME = '0xflow-live-board';
  const MEDIA_STORE = 'media';

  const $ = (id) => document.getElementById(id);

  let snapshot = null;
  let activeFilter = 'all';
  let gridSize = 'md';
  let selectedIds = new Set();
  let mediaCache = new Map();
  let dbPromise = null;
  let modalItemId = null;
  let toastTimer = null;

  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

  function showToast(text) {
    const el = $('lbToast');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2500);
  }

  function sendCommand(action, extra = {}) {
    if (!channel) return;
    try { channel.postMessage({ target: 'panel', action, ...extra }); } catch {}
  }

  function openMediaDb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(MEDIA_STORE)) {
            const store = db.createObjectStore(MEDIA_STORE, { keyPath: 'key' });
            store.createIndex('savedAt', 'savedAt', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => { dbPromise = null; reject(req.error); };
      }).catch(() => null);
    }
    return dbPromise;
  }

  async function loadMediaEntry(itemId, force = false) {
    if (!force && mediaCache.has(itemId)) return mediaCache.get(itemId);
    const db = await openMediaDb();
    if (!db) return null;
    const rec = await new Promise((resolve) => {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_STORE).get(String(itemId));
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    }).catch(() => null);
    if (!rec?.blob) return null;
    const prev = mediaCache.get(itemId);
    if (prev?.url) URL.revokeObjectURL(prev.url);
    const entry = {
      url: URL.createObjectURL(rec.blob),
      ext: rec.ext || '',
      mime: rec.mime || rec.blob.type || '',
      name: rec.name || `${itemId}.${rec.ext || 'bin'}`,
      blob: rec.blob
    };
    mediaCache.set(itemId, entry);
    return entry;
  }

  function formatElapsed(startedAt, finishedAt) {
    if (!startedAt) return '00:00';
    const ms = Math.max(0, (finishedAt || Date.now()) - startedAt);
    const sec = Math.floor(ms / 1000);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function platformDisplayName(platform) {
    const map = {
      oxlabs: '0xLabs API',
      happywan: 'HappyWan',
      flow: 'Flow',
      gemini: 'Gemini',
      grok: 'Grok',
      chatgpt: 'ChatGPT',
      vids: 'Google Vids',
      higgsfield: 'Higgsfield',
      muse: 'Muse'
    };
    return map[platform] || '0xFlow';
  }

  function isVideoExt(ext, mime) {
    return /^(mp4|webm)$/i.test(String(ext || '')) || /^video\//i.test(String(mime || ''));
  }

  function downloadEntry(entry, fallbackName) {
    if (!entry?.url) return false;
    const a = document.createElement('a');
    a.href = entry.url;
    a.download = entry.name || fallbackName || '0xflow-output';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  }

  function isMobileBrowser() {
    return typeof navigator !== 'undefined' && Boolean(
      navigator.userAgentData?.mobile ||
      /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '') ||
      (navigator.platform === 'MacIntel' && Number(navigator.maxTouchPoints) > 1)
    );
  }

  async function downloadAllVisible() {
    if (!snapshot?.items?.length) return;
    const doneItems = snapshot.items.filter((i) => i.status === 'done');
    const targets = selectedIds.size
      ? doneItems.filter((i) => selectedIds.has(i.id))
      : doneItems;
    if (!targets.length) {
      showToast('No completed outputs ready yet.');
      return;
    }
    const mobile = isMobileBrowser();
    const paceMs = mobile ? 450 : 180;
    let count = 0;
    for (const item of targets) {
      const entry = await loadMediaEntry(item.id);
      if (entry && downloadEntry(entry, item.outputName || `${item.id}.${item.ext || 'png'}`)) {
        count++;
        await new Promise((r) => setTimeout(r, paceMs));
      }
    }
    if (count) {
      showToast(mobile && count > 1
        ? `Triggered ${count} downloads — tap Save if prompted (or download one by one).`
        : `Downloading ${count} file${count === 1 ? '' : 's'}…`);
    } else {
      showToast('Check your browser Downloads folder.');
    }
  }

  function renderHeader() {
    if (!snapshot) return;
    const c = snapshot.counts || { total: 0, done: 0, running: 0, pending: 0, error: 0 };
    $('lbTotalCount').textContent = String(c.total);

    const pill = $('lbEnginePill');
    const engineName = platformDisplayName(snapshot.platform);
    const parallelTag = snapshot.platform === 'oxlabs' ? ` ${snapshot.parallel}×` : snapshot.parallel > 1 ? ` ${snapshot.parallel}×` : '';
    const state = snapshot.running ? 'running' : c.done > 0 && c.pending === 0 && c.running === 0 ? 'done' : 'idle';
    pill.dataset.state = state;
    $('lbEngineText').textContent = snapshot.running
      ? `${engineName}${parallelTag} · Generating`
      : c.total > 0
        ? `${engineName}${parallelTag} · ${c.done}/${c.total}`
        : `${engineName}${parallelTag} · Ready`;

    const finished = c.done + c.error + (c.skipped || 0);
    const pct = c.total ? Math.round((finished / c.total) * 100) : 0;
    $('lbProgressFill').style.width = `${pct}%`;

    $('lbSummaryLine').textContent = c.total
      ? `${c.done} done · ${c.running} active · ${c.pending} queued${c.error ? ` · ${c.error} err` : ''}`
      : (snapshot.oxlabsTierLabel || '');

    $('lbStopBtn').disabled = !snapshot.running;
    $('lbStartBtn').hidden = snapshot.running || c.pending === 0;
    $('lbRetryBtn').disabled = snapshot.running || c.error === 0;
    $('lbSelectAllBtn').hidden = c.done === 0;
    $('lbDownloadAllBtn').disabled = c.done === 0;
    $('lbDownloadAllBtn').textContent = selectedIds.size
      ? `↓ Download (${selectedIds.size})`
      : '↓ Download all';
  }

  function statusBadgeText(item) {
    if (item.status === 'done') return '✓ Done';
    if (item.status === 'running') {
      return item.progressPercent != null && item.progressPercent > 5
        ? `Processing ${item.progressPercent}%`
        : 'Processing';
    }
    if (item.status === 'error') return 'Failed';
    if (item.status === 'skipped') return 'Skipped';
    return 'Queued';
  }

  function makeOverlayTop(item, card) {
    const top = document.createElement('div');
    top.className = 'lb-card-top';

    const left = document.createElement('div');
    left.className = 'lb-card-left';
    if (item.status === 'done') {
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'lb-card-check';
      chk.checked = selectedIds.has(item.id);
      chk.setAttribute('aria-label', `Select #${item.index}`);
      chk.addEventListener('change', () => {
        if (chk.checked) selectedIds.add(item.id);
        else selectedIds.delete(item.id);
        card.classList.toggle('is-selected', chk.checked);
        renderHeader();
      });
      left.appendChild(chk);
    }

    const num = document.createElement('span');
    num.className = 'lb-card-num';
    num.textContent = `#${item.index}`;
    left.appendChild(num);

    const badge = document.createElement('span');
    badge.className = `lb-status lb-status-${item.status}`;
    badge.textContent = statusBadgeText(item);

    top.append(left, badge);
    return top;
  }

  function makeOverlayBottom(item) {
    const bottom = document.createElement('div');
    bottom.className = 'lb-card-bottom';
    const model = document.createElement('span');
    model.className = 'lb-model-tag';
    const glyph = item.resultKind === 'video' ? '▶' : '▣';
    model.textContent = `${glyph} ${item.modelLabel || platformDisplayName(item.platform)}`;
    const asp = document.createElement('span');
    asp.className = 'lb-aspect-tag';
    asp.textContent = item.aspect || '9:16';
    bottom.append(model, asp);
    return bottom;
  }

  function attachMediaToBox(mediaBox, item, card, entry) {
    mediaBox.textContent = '';
    const isVid = isVideoExt(entry.ext || item.ext, entry.mime);
    if (isVid) {
      const vid = document.createElement('video');
      vid.src = entry.url;
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.preload = 'metadata';
      vid.addEventListener('mouseenter', () => { vid.play().catch(() => {}); });
      vid.addEventListener('mouseleave', () => { vid.pause(); vid.currentTime = 0; });
      vid.addEventListener('click', () => openLightbox(item.id));
      mediaBox.appendChild(vid);

      const vBadge = document.createElement('span');
      vBadge.className = 'lb-video-badge';
      vBadge.textContent = 'MP4';
      mediaBox.appendChild(vBadge);
    } else {
      const img = document.createElement('img');
      img.src = entry.url;
      img.alt = item.text || `Result #${item.index}`;
      img.loading = 'lazy';
      img.addEventListener('click', () => openLightbox(item.id));
      mediaBox.appendChild(img);
    }

    const bar = document.createElement('div');
    bar.className = 'lb-hover-bar';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'lb-icon-btn';
    copyBtn.textContent = 'Copy';
    copyBtn.title = 'Copy prompt';
    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      navigator.clipboard?.writeText(item.text || '').then(() => showToast('Prompt copied.')).catch(() => {});
    });

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'lb-icon-btn';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openLightbox(item.id);
    });

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'lb-icon-btn';
    dlBtn.textContent = '↓';
    dlBtn.title = 'Download';
    dlBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      downloadEntry(entry, item.outputName || `${item.id}.${entry.ext || 'png'}`);
    });

    bar.append(copyBtn, viewBtn, dlBtn);
    mediaBox.append(makeOverlayTop(item, card), bar, makeOverlayBottom(item));
    card.dataset.mediaMounted = entry.url;
  }

  function populateCardBody(card, mediaBox, item, grid) {
    mediaBox.textContent = '';
    card.dataset.renderState = item.status;
    delete card.dataset.mediaMounted;

    if (item.status === 'done') {
      const entry = mediaCache.get(item.id) || null;
      if (entry) {
        attachMediaToBox(mediaBox, item, card, entry);
      } else {
        const ph = document.createElement('div');
        ph.className = 'lb-placeholder';
        const lbl = document.createElement('span');
        lbl.className = 'lb-detail';
        lbl.textContent = item.hasMedia ? 'Loading…' : (item.outputName || 'Saved');
        ph.appendChild(lbl);
        mediaBox.append(ph, makeOverlayTop(item, card), makeOverlayBottom(item));
        if (item.hasMedia) {
          void loadMediaEntry(item.id).then((loaded) => {
            if (!loaded) return;
            const liveCard = grid.querySelector(`.lb-card[data-id="${CSS.escape(item.id)}"]`);
            const liveBox = liveCard?.querySelector('.lb-media-box');
            if (liveCard && liveBox && liveCard.dataset.renderState === 'done' && liveCard.dataset.mediaMounted !== loaded.url) {
              attachMediaToBox(liveBox, item, liveCard, loaded);
            }
          });
        }
      }
    } else if (item.status === 'running') {
      const ph = document.createElement('div');
      ph.className = 'lb-placeholder';
      const spin = document.createElement('div');
      spin.className = 'lb-spinner';
      const timer = document.createElement('div');
      timer.className = 'lb-timer';
      const started = item.startedAt || Date.now();
      timer.dataset.startedAt = String(started);
      timer.textContent = formatElapsed(started, null);
      ph.append(spin, timer);
      mediaBox.append(ph, makeOverlayTop(item, card), makeOverlayBottom(item));
    } else if (item.status === 'error') {
      const ph = document.createElement('div');
      ph.className = 'lb-placeholder';
      const err = document.createElement('div');
      err.className = 'lb-error-text';
      err.textContent = item.detail || 'Generation failed';
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'lb-btn';
      retryBtn.textContent = '↻ Retry';
      retryBtn.addEventListener('click', () => {
        sendCommand('retry-item', { itemId: item.id });
        showToast(`Retrying #${item.index}…`);
      });
      ph.append(err, retryBtn);
      mediaBox.append(ph, makeOverlayTop(item, card), makeOverlayBottom(item));
    } else {
      const ph = document.createElement('div');
      ph.className = 'lb-placeholder';
      const det = document.createElement('div');
      det.className = 'lb-detail';
      det.textContent = item.text ? item.text.slice(0, 72) : 'Waiting in queue…';
      ph.appendChild(det);
      mediaBox.append(ph, makeOverlayTop(item, card), makeOverlayBottom(item));
    }
  }

  function patchExistingCard(card, item, grid) {
    card.className = `lb-card is-${item.status}${selectedIds.has(item.id) ? ' is-selected' : ''}`;
    card.dataset.aspect = item.aspect || '9:16';
    card.title = item.text || `Prompt #${item.index}`;
    const mediaBox = card.querySelector('.lb-media-box');
    if (!mediaBox) return;

    const cached = item.status === 'done' ? mediaCache.get(item.id) : null;
    const needsMediaMount = item.status === 'done' && cached && card.dataset.mediaMounted !== cached.url;
    if (card.dataset.renderState !== item.status || needsMediaMount) {
      populateCardBody(card, mediaBox, item, grid);
      return;
    }

     
    const badge = card.querySelector('.lb-status');
    if (badge) {
      badge.className = `lb-status lb-status-${item.status}`;
      const nextText = statusBadgeText(item);
      if (badge.textContent !== nextText) badge.textContent = nextText;
    }
    const chk = card.querySelector('.lb-card-check');
    if (chk) chk.checked = selectedIds.has(item.id);
    if (item.status === 'running' && item.startedAt) {
      const timer = card.querySelector('.lb-timer');
      if (timer && timer.dataset.startedAt !== String(item.startedAt)) {
        timer.dataset.startedAt = String(item.startedAt);
      }
    }
    if (item.status === 'error') {
      const err = card.querySelector('.lb-error-text');
      const nextErr = item.detail || 'Generation failed';
      if (err && err.textContent !== nextErr) err.textContent = nextErr;
    }
    const model = card.querySelector('.lb-model-tag');
    if (model) {
      const glyph = item.resultKind === 'video' ? '▶' : '▣';
      const nextModel = `${glyph} ${item.modelLabel || platformDisplayName(item.platform)}`;
      if (model.textContent !== nextModel) model.textContent = nextModel;
    }
    const asp = card.querySelector('.lb-aspect-tag');
    if (asp && asp.textContent !== (item.aspect || '9:16')) asp.textContent = item.aspect || '9:16';
  }

  async function renderGrid() {
    const grid = $('lbGrid');
    const empty = $('lbEmpty');
    grid.dataset.size = gridSize;

    const allItems = snapshot?.items || [];
    const filtered = allItems.filter((item) => {
      if (activeFilter === 'all') return true;
      if (activeFilter === 'running') return item.status === 'running' || item.status === 'pending';
      return item.status === activeFilter;
    });

    empty.hidden = allItems.length > 0;
    grid.hidden = allItems.length === 0;
    if (!allItems.length) {
      grid.textContent = '';
      return;
    }

     
    const existing = new Map();
    for (const node of [...grid.children]) {
      if (node.dataset?.id) existing.set(node.dataset.id, node);
    }
    const keepIds = new Set(filtered.map((item) => item.id));
    for (const [id, node] of existing.entries()) {
      if (!keepIds.has(id)) {
        node.remove();
        existing.delete(id);
      }
    }

    filtered.forEach((item, idx) => {
      let card = existing.get(item.id);
      if (card) {
        patchExistingCard(card, item, grid);
      } else {
        card = document.createElement('article');
        card.className = `lb-card is-${item.status}${selectedIds.has(item.id) ? ' is-selected' : ''}`;
        card.dataset.id = item.id;
        card.dataset.aspect = item.aspect || '9:16';
        card.title = item.text || `Prompt #${item.index}`;
        const mediaBox = document.createElement('div');
        mediaBox.className = 'lb-media-box';
        card.appendChild(mediaBox);
        populateCardBody(card, mediaBox, item, grid);
      }
      const currentAtIdx = grid.children[idx];
      if (currentAtIdx !== card) {
        grid.insertBefore(card, currentAtIdx || null);
      }
    });
  }

  async function openLightbox(itemId) {
    const item = snapshot?.items?.find((x) => x.id === itemId);
    if (!item) return;
    modalItemId = itemId;
    const entry = await loadMediaEntry(itemId);
    const dlg = $('lbLightbox');
    const stage = $('lbModalStage');
    stage.textContent = '';

    $('lbModalTitle').textContent = `#${item.index} · ${item.outputName || item.id}`;
    $('lbModalBadge').textContent = `${item.modelLabel || platformDisplayName(item.platform)} · ${item.aspect || '9:16'}`;
    $('lbModalPrompt').textContent = item.text || '';

    if (entry) {
      if (isVideoExt(entry.ext || item.ext, entry.mime)) {
        const vid = document.createElement('video');
        vid.src = entry.url;
        vid.controls = true;
        vid.autoplay = true;
        vid.loop = true;
        stage.appendChild(vid);
      } else {
        const img = document.createElement('img');
        img.src = entry.url;
        img.alt = item.text || '';
        stage.appendChild(img);
      }
    } else {
      const msg = document.createElement('p');
      msg.className = 'lb-detail';
      msg.textContent = 'Preview not cached — check your Downloads folder.';
      stage.appendChild(msg);
    }

    if (!dlg.open) dlg.showModal();
  }

  function stepLightbox(delta) {
    if (!modalItemId || !snapshot?.items?.length) return;
    const done = snapshot.items.filter((i) => i.status === 'done');
    if (!done.length) return;
    const idx = done.findIndex((i) => i.id === modalItemId);
    const next = done[(idx + delta + done.length) % done.length];
    if (next) void openLightbox(next.id);
  }

  function applySnapshot(next) {
    if (!next || typeof next !== 'object') return;
    snapshot = next;
    const validIds = new Set((next.items || []).filter((i) => i.status === 'done').map((i) => i.id));
    for (const id of [...selectedIds]) {
      if (!validIds.has(id)) selectedIds.delete(id);
    }
    renderHeader();
    void renderGrid();
  }

  setInterval(() => {
    document.querySelectorAll('.lb-timer[data-started-at]').forEach((el) => {
      const start = Number(el.dataset.startedAt || 0);
      if (start > 0) el.textContent = formatElapsed(start, null);
    });
  }, 1000);

  if (channel) {
    channel.onmessage = (event) => {
      const msg = event?.data;
      if (!msg || msg.target !== 'board') return;
      if (msg.type === 'snapshot') applySnapshot(msg.snapshot);
      if (msg.type === 'media-saved' && msg.itemId) {
        void loadMediaEntry(msg.itemId, true).then(() => renderGrid());
      }
    };
  }

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[SNAPSHOT_KEY]?.newValue) {
        applySnapshot(changes[SNAPSHOT_KEY].newValue);
      }
    });
  }

  $('lbFilterSelect').addEventListener('change', (e) => {
    activeFilter = e.target.value || 'all';
    void renderGrid();
  });

  document.querySelectorAll('.lb-size-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      gridSize = btn.dataset.size || 'md';
      document.querySelectorAll('.lb-size-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      $('lbGrid').dataset.size = gridSize;
    });
  });

  $('lbStartBtn').addEventListener('click', () => sendCommand('start'));
  $('lbStopBtn').addEventListener('click', () => sendCommand('stop'));
  $('lbRetryBtn').addEventListener('click', () => sendCommand('retry-errors'));
  $('lbDownloadAllBtn').addEventListener('click', () => { void downloadAllVisible(); });
  $('lbClearBtn').addEventListener('click', () => {
    for (const entry of mediaCache.values()) {
      if (entry?.url) URL.revokeObjectURL(entry.url);
    }
    mediaCache.clear();
    selectedIds.clear();
    sendCommand('clear-previews');
    showToast('Cleared board preview cache.');
  });
  $('lbSelectAllBtn').addEventListener('click', () => {
    const done = (snapshot?.items || []).filter((i) => i.status === 'done');
    if (done.length && selectedIds.size === done.length) {
      selectedIds.clear();
    } else {
      for (const item of done) selectedIds.add(item.id);
    }
    renderHeader();
    void renderGrid();
  });

  $('lbModalClose').addEventListener('click', () => $('lbLightbox').close());
  $('lbModalPrev').addEventListener('click', () => stepLightbox(-1));
  $('lbModalNext').addEventListener('click', () => stepLightbox(1));
  $('lbModalCopy').addEventListener('click', () => {
    const item = snapshot?.items?.find((x) => x.id === modalItemId);
    if (item?.text) navigator.clipboard?.writeText(item.text).then(() => showToast('Prompt copied.')).catch(() => {});
  });
  $('lbModalDownload').addEventListener('click', async () => {
    const item = snapshot?.items?.find((x) => x.id === modalItemId);
    if (!item) return;
    const entry = await loadMediaEntry(item.id);
    if (entry) downloadEntry(entry, item.outputName || `${item.id}.${entry.ext || 'png'}`);
  });
  document.addEventListener('keydown', (e) => {
    if (!$('lbLightbox').open) return;
    if (e.key === 'ArrowLeft') stepLightbox(-1);
    if (e.key === 'ArrowRight') stepLightbox(1);
  });

  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(SNAPSHOT_KEY).then((res) => {
      if (res?.[SNAPSHOT_KEY]) applySnapshot(res[SNAPSHOT_KEY]);
    }).catch(() => {});
  }
  sendCommand('request-snapshot');
   
  setInterval(() => sendCommand('board-alive'), 5000);
  window.addEventListener('pagehide', () => sendCommand('board-closed'));
})();
