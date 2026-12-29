 
 
(function (root) {
  'use strict';

  const CHANNEL_NAME = '0xflow-live-board';
  const SNAPSHOT_KEY = 'oxflowLiveBoardSnapshot';
  const AUTO_OPEN_KEY = 'oxflowAutoOpenLiveBoard';
  const DB_NAME = '0xflow-live-board';
  const DB_VERSION = 1;
  const MEDIA_STORE = 'media';
  const MAX_STORED_MEDIA = 120;
  const MAX_STORED_MEDIA_MOBILE = 24;

  let dbPromise = null;
  let channel = null;
  let publishTimer = null;
  let autoOpenLiveBoard = true;
   
   
   
  const BOARD_ALIVE_MS = 90000;
  const STORE_EVERY_MS = 1500;
  let boardSeenAt = 0;
  let lastStoredAt = 0;

  function boardOpenRecently(now = Date.now()) {
    return boardSeenAt > 0 && now - boardSeenAt < BOARD_ALIVE_MS;
  }

  function currentPlatform(platform) {
    const s = typeof settings !== 'undefined' && settings ? settings : {};
    return platform || s.platform || 'flow';
  }

  function liveWanted(platform) {
    return currentPlatform(platform) === 'oxlabs' || boardOpenRecently();
  }

  function isMobileDevice(nav = typeof navigator !== 'undefined' ? navigator : null) {
    if (!nav) return false;
    return Boolean(
      nav.userAgentData?.mobile ||
      /Android|iPhone|iPad|Mobile/i.test(nav.userAgent || '') ||
      (nav.platform === 'MacIntel' && Number(nav.maxTouchPoints) > 1)
    );
  }

  function shouldAutoOpenOnStart({ platform = '', autoOpen = true, mobile = isMobileDevice() } = {}) {
     
     
    if (mobile) return false;
    return platform === 'oxlabs' && Boolean(autoOpen);
  }

  function shouldShowLiveBoardButton(platform = currentPlatform()) {
     
    return currentPlatform(platform) === 'oxlabs';
  }

  function shouldCachePreviewMedia({ mobile = isMobileDevice(), boardActive = boardOpenRecently(), platform = currentPlatform() } = {}) {
     
     
    return Boolean(boardActive) || (!mobile && platform === 'oxlabs');
  }

  function openMediaDb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(MEDIA_STORE)) {
            const store = db.createObjectStore(MEDIA_STORE, { keyPath: 'key' });
            store.createIndex('savedAt', 'savedAt', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          dbPromise = null;
          reject(req.error);
        };
      }).catch(() => null);
    }
    return dbPromise;
  }

  async function saveMediaRecord(record) {
    const db = await openMediaDb();
    if (!db || !record?.key || !record?.blob) return false;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      tx.objectStore(MEDIA_STORE).put({
        key: String(record.key),
        blob: record.blob,
        ext: String(record.ext || '').toLowerCase(),
        mime: String(record.mime || record.blob.type || ''),
        name: String(record.name || ''),
        prompt: String(record.prompt || ''),
        platform: String(record.platform || ''),
        mode: String(record.mode || ''),
        aspect: String(record.aspect || ''),
        modelLabel: String(record.modelLabel || ''),
        savedAt: Number(record.savedAt) || Date.now()
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    }).catch(() => false);
    void pruneOldMedia(db);
    return true;
  }

  async function pruneOldMedia(db) {
    if (!db) return;
    try {
      const all = await new Promise((resolve, reject) => {
        const tx = db.transaction(MEDIA_STORE, 'readonly');
        const req = tx.objectStore(MEDIA_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
      const cap = isMobileDevice() ? MAX_STORED_MEDIA_MOBILE : MAX_STORED_MEDIA;
      if (all.length <= cap) return;
      all.sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0));
      const drop = all.slice(0, all.length - cap);
      await new Promise((resolve) => {
        const tx = db.transaction(MEDIA_STORE, 'readwrite');
        const store = tx.objectStore(MEDIA_STORE);
        for (const item of drop) store.delete(item.key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  }

  async function clearMediaStore() {
    const db = await openMediaDb();
    if (!db) return;
    await new Promise((resolve) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      tx.objectStore(MEDIA_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    }).catch(() => {});
  }

  function mimeForExt(ext) {
    const e = String(ext || '').toLowerCase().replace(/^\./, '');
    const map = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      gif: 'image/gif',
      avif: 'image/avif',
      mp4: 'video/mp4',
      webm: 'video/webm'
    };
    return map[e] || 'application/octet-stream';
  }

  function resolveAspectLabel(platform, mode, cfg, item = {}) {
    const raw = platform === 'oxlabs'
      ? (item.oxlabsSubmission?.aspectRatio || item.oxlabsResult?.aspectRatio || item.builderOxlabsAspect || cfg.oxlabsAspectRatio || cfg.aspectRatio || 'portrait')
      : platform === 'happywan'
        ? (cfg.happywanAspectRatio || cfg.aspectRatio || 'portrait')
        : platform === 'vids'
          ? (cfg.vidsAspectRatio || 'landscape')
          : (cfg.aspectRatio || 'portrait');
    if (raw === 'landscape' || raw === '16:9') return '16:9';
    if (raw === 'square' || raw === '1:1') return '1:1';
    if (raw === 'adaptive' || raw === '4:3' || raw === '3:4' || raw === '21:9') return raw;
    return '9:16';
  }

  function formatModelBadge(platform, mode, cfg = {}, item = {}) {
    const isImage = mode === 'text-to-image' || mode === 'image-to-image';
    if (platform === 'oxlabs') {
      if (isImage) return 'Nano Banana 2';
      const frozen = item.oxlabsSubmission || item.oxlabsResult;
      const story = !!item.builderProjectId;
      const model = frozen?.model || (story ? item.builderOxlabsModel : cfg.oxlabsVideoModel);
      if (model === 'happywan' || model === 'happywan-prime') {
        const label = model === 'happywan-prime' ? 'HappyWan Prime' : 'HappyWan';
        const quality = story ? item.builderOxlabsQuality : cfg.oxlabsHappywanResolution;
        const duration = story ? Math.max(8, Math.min(30, Math.round(item.builderDurationSeconds || 8))) : cfg.oxlabsHappywanDuration;
        return `${label} · ${frozen?.resolution || quality || '480p'} · ${frozen?.duration || duration || 10}s`;
      }
      return `Omni 1.2 Flash · ${(frozen?.resolution || item.builderOxlabsResolution || cfg.oxlabsResolution) === '1080p' ? '1080p' : '720p'}${story && item.builderDurationSeconds ? ' · ' + item.builderDurationSeconds + 's' : ''}`;
    }
    if (platform === 'happywan') {
      const tier = cfg.happywanTier === 'prime' ? 'HappyWan Prime' : 'HappyWan';
      const res = ['480p', '720p', '1080p'].includes(cfg.happywanResolution) ? cfg.happywanResolution : '480p';
      const dur = Number(cfg.happywanDuration) > 0 ? ` · ${cfg.happywanDuration}s` : '';
      return `${tier} · ${res}${dur}`;
    }
    if (platform === 'flow') {
      return isImage ? (cfg.flowImageModel || 'Nano Banana 2') : (cfg.flowModel || 'Flow Video');
    }
    if (platform === 'vids') return isImage ? 'Google Vids Image' : `Google Vids · ${cfg.vidsDurationSeconds || 10}s`;
    if (platform === 'gemini') return isImage ? 'Gemini Image' : 'Gemini Veo';
    if (platform === 'grok') return isImage ? 'Grok Imagine' : 'Grok Video';
    if (platform === 'chatgpt') return 'ChatGPT Image';
    if (platform === 'higgsfield') return isImage ? 'Higgsfield Image' : 'Higgsfield Video';
    if (platform === 'muse') return isImage ? 'Muse Image' : 'Muse Video';
    return '0xFlow';
  }

  function computeBoardStats(items = []) {
    const counts = { total: items.length, done: 0, running: 0, pending: 0, error: 0, skipped: 0 };
    for (const item of items) {
      if (item.status === 'done') counts.done++;
      else if (item.status === 'running') counts.running++;
      else if (item.status === 'error') counts.error++;
      else if (item.status === 'skipped') counts.skipped++;
      else counts.pending++;
    }
    return counts;
  }

  function buildLiveSnapshot({ queueList = [], settingsObj = {}, runningState = false, stopState = false, oxlabsInfo = null, effectiveParallel = 1 } = {}) {
    const platform = settingsObj.platform || 'flow';
    const mode = settingsObj.mode || 'text-to-video';
    const now = Date.now();
    const visible = queueList.filter((item) => !item.groupParent);
    const items = visible.map((item) => {
      if (item.status === 'running' && !item.liveStartedAt) item.liveStartedAt = now;
      if ((item.status === 'done' || item.status === 'error' || item.status === 'skipped') && !item.liveFinishedAt) {
        item.liveFinishedAt = now;
      }
      if (item.status === 'pending') {
        item.liveStartedAt = null;
        item.liveFinishedAt = null;
      }
      return {
        id: String(item.id || `p${item.index}`),
        index: Number(item.index || 0),
        text: String(item.text || ''),
        status: String(item.status || 'pending'),
        detail: String(item.detail || ''),
        progressPercent: typeof item.progressPercent === 'number' ? Math.max(0, Math.min(100, Math.round(item.progressPercent))) : null,
        startedAt: item.liveStartedAt || null,
        finishedAt: item.liveFinishedAt || null,
        outputName: String(item.outputName || ''),
        ext: String(item.liveExt || ''),
        hasMedia: Boolean(item.liveHasMedia),
        platform: String(item.platform || platform),
        mode,
        aspect: resolveAspectLabel(platform, mode, settingsObj, item),
        modelLabel: formatModelBadge(platform, mode, settingsObj, item),
        resultKind: (mode === 'text-to-image' || mode === 'image-to-image') ? 'image' : 'video'
      };
    });
    const counts = computeBoardStats(items);
    const labels = new Set(items.map(item => item.modelLabel));
    const modelLabel = labels.size > 1 ? 'Mixed models' : items[0]?.modelLabel || formatModelBadge(platform, mode, settingsObj);
    const oxConnected = Boolean(oxlabsInfo?.ok);
    const oxTier = oxConnected
      ? (oxlabsInfo.apiUnlimited
          ? `API Unlimited · ${oxlabsInfo.parallelLimit} parallel`
          : `${oxlabsInfo.credits} credit${oxlabsInfo.credits === 1 ? '' : 's'} · ${oxlabsInfo.parallelLimit} parallel`)
      : '';
    return {
      running: Boolean(runningState),
      stopRequested: Boolean(stopState),
      platform,
      mode,
      aspect: items.find(item => item.status === 'running')?.aspect || items[0]?.aspect || resolveAspectLabel(platform, mode, settingsObj),
      modelLabel,
      parallel: Math.max(1, Number(effectiveParallel) || 1),
      oxlabsConnected: oxConnected,
      oxlabsTierLabel: oxTier,
      counts,
      updatedAt: now,
      items
    };
  }

  function ensureChannel() {
    if (channel || typeof BroadcastChannel === 'undefined') return channel;
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event) => {
      const msg = event?.data;
      if (!msg || msg.target !== 'panel') return;
      boardSeenAt = msg.action === 'board-closed' ? 0 : Date.now();
      handleBoardCommand(msg);
    };
    return channel;
  }

  function handleBoardCommand(msg) {
    if (!msg?.action) return;
    if (msg.action === 'request-snapshot') {
      publishSnapshotNow();
      return;
    }
    if (msg.action === 'stop' && typeof stopQueue === 'function') {
      stopQueue();
      return;
    }
    if (msg.action === 'start' && typeof startQueue === 'function') {
      void startQueue();
      return;
    }
    if (msg.action === 'retry-errors' && typeof $ === 'function') {
      const btn = $('retryErrorsBtn');
      if (btn && !btn.disabled) btn.click();
      return;
    }
    if (msg.action === 'retry-item' && msg.itemId && typeof queue !== 'undefined' && Array.isArray(queue)) {
      const target = queue.find((item) => item.id === msg.itemId);
      if (!target || target.status === 'running') return;
      target.status = 'pending';
      target.attempts = 0;
      target.retryAt = null;
      target.progressPercent = null;
      target.liveStartedAt = null;
      target.liveFinishedAt = null;
      target.detail = 'queued for retry from Live Board';
      if (typeof renderQueue === 'function') renderQueue();
      if (typeof schedulePersist === 'function') schedulePersist();
      if (typeof running !== 'undefined' && !running && typeof startQueue === 'function') {
        void startQueue();
      }
      return;
    }
    if (msg.action === 'clear-previews') {
      void clearMediaStore().then(() => {
        if (typeof queue !== 'undefined' && Array.isArray(queue)) {
          for (const item of queue) item.liveHasMedia = false;
        }
        publishSnapshotNow();
      });
    }
  }

  function currentSnapshot() {
    const q = typeof queue !== 'undefined' && Array.isArray(queue) ? queue : [];
    const s = typeof settings !== 'undefined' && settings ? settings : {};
    const isRunning = typeof running !== 'undefined' ? Boolean(running) : false;
    const isStopping = typeof stopRequested !== 'undefined' ? Boolean(stopRequested) : false;
    const oxInfo = root.OxLabsEngine?.getAccountInfo?.() || null;
    const parallel = s.platform === 'oxlabs'
      ? (root.OxLabsEngine?.resolveOxlabsConcurrency?.(s.oxlabsParallel ?? 0, root.OxLabsEngine?.knownParallelLimit?.() || oxInfo?.parallelLimit || null) || 3)
      : (typeof runConcurrency === 'function' ? runConcurrency() : Math.max(1, Number(s.concurrentPrompts) || 1));
    return buildLiveSnapshot({
      queueList: q,
      settingsObj: s,
      runningState: isRunning,
      stopState: isStopping,
      oxlabsInfo: oxInfo,
      effectiveParallel: parallel
    });
  }

   
   
  function publishSnapshotNow({ force = true } = {}) {
    if (publishTimer) {
      clearTimeout(publishTimer);
      publishTimer = null;
    }
    const snap = currentSnapshot();
    updateLiveBoardButtonBadge(snap);
    if (!force && !liveWanted(snap.platform)) return snap;
    const ch = ensureChannel();
    if (ch) {
      try { ch.postMessage({ target: 'board', type: 'snapshot', snapshot: snap }); } catch {}
    }
    const now = Date.now();
    if ((force || now - lastStoredAt >= STORE_EVERY_MS || !snap.running) && typeof chrome !== 'undefined' && chrome.storage?.local) {
      lastStoredAt = now;
      chrome.storage.local.set({ [SNAPSHOT_KEY]: snap }).catch(() => {});
    }
    return snap;
  }

  function schedulePublish() {
    if (publishTimer) return;
    publishTimer = setTimeout(() => {
      publishTimer = null;
      publishSnapshotNow({ force: false });
    }, 140);
  }

  function updateLiveBoardButtonBadge(snap) {
    if (typeof $ !== 'function') return;
    const badge = $('liveBoardBadge');
    if (!badge) return;
    const active = snap.counts.done + snap.counts.running;
    badge.textContent = active > 0 ? String(active) : '';
    badge.hidden = active === 0;
  }

  async function onOutputSaved(item, buf, ext, savedName = '') {
    if (!item || !buf) return;
    const cleanExt = String(ext || '').toLowerCase().replace(/^\./, '');
    item.liveExt = cleanExt;
    item.liveFinishedAt = Date.now();
    const s = typeof settings !== 'undefined' && settings ? settings : {};
    const platform = item.platform || s.platform || 'flow';
    if (!shouldCachePreviewMedia({ platform })) {
      schedulePublish();
      return;
    }
    const mime = mimeForExt(cleanExt);
    const blob = buf instanceof Blob ? buf : new Blob([buf], { type: mime });
    const mode = s.mode || 'text-to-video';
    item.liveHasMedia = true;
    await saveMediaRecord({
      key: item.id,
      blob,
      ext: cleanExt,
      mime,
      name: savedName || item.outputName || `${item.id}.${cleanExt}`,
      prompt: item.text || '',
      platform,
      mode,
      aspect: resolveAspectLabel(platform, mode, s, item),
      modelLabel: formatModelBadge(platform, mode, s, item),
      savedAt: Date.now()
    });
    const ch = ensureChannel();
    if (ch) {
      try { ch.postMessage({ target: 'board', type: 'media-saved', itemId: item.id, ext: cleanExt }); } catch {}
    }
    publishSnapshotNow();
  }

  async function openLiveBoard({ activate = true } = {}) {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.runtime?.getURL) return null;
    boardSeenAt = Date.now();    
    publishSnapshotNow();
    const boardUrl = chrome.runtime.getURL('live-board.html');
    const existing = await chrome.tabs.query({ url: boardUrl }).catch(() => []);
    if (existing.length) {
      const tab = existing[0];
      if (activate) {
        await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
        if (tab.windowId != null) await chrome.windows?.update?.(tab.windowId, { focused: true }).catch(() => {});
      }
      return tab;
    }
    return await chrome.tabs.create({ url: boardUrl, active: Boolean(activate) }).catch(() => null);
  }

  async function onQueueStarted() {
    publishSnapshotNow();
    const s = typeof settings !== 'undefined' && settings ? settings : {};
     
     
    if (shouldAutoOpenOnStart({ platform: s.platform, autoOpen: autoOpenLiveBoard })) {
      await openLiveBoard({ activate: true });
    }
  }

  async function loadAutoOpenPreference() {
    const mobile = isMobileDevice();
    if (mobile) {
      autoOpenLiveBoard = false;
    } else if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        const res = await chrome.storage.local.get(AUTO_OPEN_KEY);
        if (typeof res?.[AUTO_OPEN_KEY] === 'boolean') autoOpenLiveBoard = res[AUTO_OPEN_KEY];
      } catch {}
    }
    if (typeof $ === 'function' && $('oxlabsAutoOpenBoard')) {
      const box = $('oxlabsAutoOpenBoard');
      box.checked = mobile ? false : autoOpenLiveBoard;
      box.disabled = mobile;
      if (mobile) {
        const row = box.closest('.oxlabs-auto-board-row');
        if (row) row.title = 'Desktop side panel only — tap Live Grid manually on phones so your queue tab stays active.';
      }
    }
    return autoOpenLiveBoard;
  }

  async function setAutoOpenPreference(next) {
    autoOpenLiveBoard = Boolean(next);
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [AUTO_OPEN_KEY]: autoOpenLiveBoard }).catch(() => {});
    }
    return autoOpenLiveBoard;
  }

  function wirePanelControls() {
    if (typeof $ !== 'function') return;
    ensureChannel();
    void loadAutoOpenPreference();

    const boardBtn = $('liveBoardBtn');
    if (boardBtn) {
      boardBtn.addEventListener('click', () => {
        void openLiveBoard({ activate: true });
      });
    }

    const autoCheck = $('oxlabsAutoOpenBoard');
    if (autoCheck) {
      autoCheck.addEventListener('change', () => {
        void setAutoOpenPreference(autoCheck.checked);
      });
    }

     
    let lastWebPlatform = 'flow';
    const webCard = $('speedModeWebCard');
    const cloudCard = $('speedModeCloudCard');

    const switchPlatformTo = (targetPlatform) => {
      if (typeof running !== 'undefined' && running) return;
      const sel = $('platformSelect');
      if (!sel || sel.value === targetPlatform) return;
      sel.value = targetPlatform;
      sel.dispatchEvent(new Event('change'));
    };

    if (webCard) {
      webCard.addEventListener('click', () => {
        const current = $('platformSelect')?.value || 'flow';
        if (current === 'oxlabs') switchPlatformTo(lastWebPlatform || 'flow');
      });
    }
    if (cloudCard) {
      cloudCard.addEventListener('click', () => {
        const current = $('platformSelect')?.value || 'flow';
        if (current !== 'oxlabs') lastWebPlatform = current;
        switchPlatformTo('oxlabs');
      });
    }

    const syncSpeedModeCards = () => {
      const current = typeof settings !== 'undefined' && settings?.platform ? settings.platform : ($('platformSelect')?.value || 'flow');
      if (current !== 'oxlabs') lastWebPlatform = current;
      const isCloud = current === 'oxlabs';
      const showBoardBtn = shouldShowLiveBoardButton(current);
      if (boardBtn) {
        boardBtn.hidden = !showBoardBtn;
        boardBtn.style.display = showBoardBtn ? '' : 'none';
      }
      if (webCard) {
        webCard.classList.toggle('is-active', !isCloud);
        webCard.setAttribute('aria-pressed', String(!isCloud));
        const sub = $('speedModeWebMeta');
        if (sub) {
          const names = { flow: 'Flow', chatgpt: 'ChatGPT', gemini: 'Gemini', grok: 'Grok', muse: 'Muse', higgsfield: 'Higgsfield', vids: 'Google Vids', happywan: 'HappyWan' };
          sub.textContent = isCloud
            ? `Switch back to ${names[lastWebPlatform] || 'Flow'}${lastWebPlatform === 'happywan' ? ' API' : ' tab'}`
            : current === 'happywan'
              ? 'HappyWan API'
              : `${names[current] || 'Flow'} · browser tab`;
        }
      }
      if (cloudCard) {
        cloudCard.classList.toggle('is-active', isCloud);
        cloudCard.setAttribute('aria-pressed', String(isCloud));
        const info = root.OxLabsEngine?.getAccountInfo?.() || null;
        const rail = $('speedModeCloudRail');
        if (rail) rail.classList.toggle('is-connected', Boolean(info?.ok));
        const meta = $('speedModeCloudMeta');
        if (meta) {
          if (info?.ok) {
            meta.textContent = info.apiUnlimited
              ? `Connected · ${info.parallelLimit}× parallel`
              : `Connected · ${info.credits} cr · ${info.parallelLimit}×`;
          } else {
            meta.textContent = '3–14× parallel · no tab';
          }
        }
      }
    };

    root.OxLiveBoardSyncSpeedCards = syncSpeedModeCards;
    $('platformSelect')?.addEventListener('change', syncSpeedModeCards);
    syncSpeedModeCards();
    publishSnapshotNow();
  }

  const api = {
    CHANNEL_NAME,
    SNAPSHOT_KEY,
    DB_NAME,
    MEDIA_STORE,
    MAX_STORED_MEDIA,
    MAX_STORED_MEDIA_MOBILE,
    isMobileDevice,
    shouldAutoOpenOnStart,
    shouldShowLiveBoardButton,
    shouldCachePreviewMedia,
    mimeForExt,
    resolveAspectLabel,
    formatModelBadge,
    computeBoardStats,
    buildLiveSnapshot,
    saveMediaRecord,
    clearMediaStore,
    onOutputSaved,
    onQueueStarted,
    openLiveBoard,
    publishSnapshotNow,
    schedulePublish,
    loadAutoOpenPreference,
    setAutoOpenPreference,
    wirePanelControls
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OxLiveBoard = api;
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', wirePanelControls);
      } else {
        wirePanelControls();
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
