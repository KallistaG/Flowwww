 
 

export const MAX_FILE_BYTES = 200 * 1024 * 1024;
export const MAX_DURATION_SECONDS = 180;

 
export const LANGUAGES = Object.freeze([
  {code: 'tl', name: 'Tagalog (Filipino)'},
  {code: 'en', name: 'English'},
  {code: 'ar', name: 'Arabic'},
  {code: 'bn', name: 'Bengali'},
  {code: 'zh', name: 'Chinese'},
  {code: 'nl', name: 'Dutch'},
  {code: 'fr', name: 'French'},
  {code: 'de', name: 'German'},
  {code: 'he', name: 'Hebrew'},
  {code: 'hi', name: 'Hindi'},
  {code: 'id', name: 'Indonesian'},
  {code: 'it', name: 'Italian'},
  {code: 'ja', name: 'Japanese'},
  {code: 'kn', name: 'Kannada'},
  {code: 'ko', name: 'Korean'},
  {code: 'ms', name: 'Malay'},
  {code: 'mr', name: 'Marathi'},
  {code: 'pl', name: 'Polish'},
  {code: 'pt', name: 'Portuguese'},
  {code: 'es', name: 'Spanish'},
  {code: 'ta', name: 'Tamil'},
  {code: 'te', name: 'Telugu'},
  {code: 'th', name: 'Thai'},
  {code: 'tr', name: 'Turkish'},
  {code: 'vi', name: 'Vietnamese'}
]);

export const STEPS = Object.freeze([
  {id: 'muse_ready', label: 'Muse tab ready'},
  {id: 'uploading', label: 'Uploading'},
  {id: 'installing', label: 'Installing skill'},
  {id: 'analyzing', label: 'Writing lines'},
  {id: 'voicing', label: 'Voicing'},
  {id: 'rendering', label: 'Rendering'},
  {id: 'downloading', label: 'Downloading'}
]);

const ALLOWED_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);
const ALLOWED_EXT_RE = /\.(mp4|mov|webm)$/i;
const RUNNING_STATES = new Set([
  'queued', 'starting', 'opening', 'connecting', 'muse_ready',
  'uploading', 'attaching', 'sending', 'installing',
  'analyzing', 'analysing', 'writing_lines', 'working',
  'voicing', 'rendering', 'downloading', 'saving'
]);

const STATE_TO_STEP = Object.freeze({
  queued: 0,
  starting: 0,
  opening: 0,
  connecting: 0,
  muse_ready: 0,
  uploading: 1,
  attaching: 1,
  sending: 1,
  installing: 2,
  analyzing: 3,
  analysing: 3,
  writing_lines: 3,
  working: 3,
  voicing: 4,
  rendering: 5,
  downloading: 6,
  saving: 6
});

export function getDubmeHost() {
  if (globalThis.OxDubme) return globalThis.OxDubme;
   
  try {
    if (globalThis.parent && globalThis.parent !== globalThis && globalThis.parent.OxDubme) return globalThis.parent.OxDubme;
  } catch {
     
  }
  try {
    const views = typeof chrome !== 'undefined' && chrome.extension?.getViews ? chrome.extension.getViews() : [];
    const view = views.find(v => v && v.OxDubme);
    if (view?.OxDubme) return view.OxDubme;
  } catch {
     
  }
  return null;
}

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '0 B';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s < 0) return '—';
  const total = Math.round(s);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function languageLabel(code) {
  const found = LANGUAGES.find(l => l.code === code);
  return found ? found.name : String(code || '').toUpperCase();
}

export function resolveStepIndex(state, previousIndex = -1) {
  const s = String(state || '').toLowerCase();
  if (s === 'done') return STEPS.length;
  if (s === 'working' && previousIndex >= 0) return Math.max(3, previousIndex);
  if (Object.prototype.hasOwnProperty.call(STATE_TO_STEP, s)) return STATE_TO_STEP[s];
  return previousIndex >= 0 ? previousIndex : 0;
}

export function formatChangedLine(item) {
  if (typeof item === 'number') return `Line ${item} was shortened to fit`;
  if (typeof item === 'string') return item;
  if (!item || typeof item !== 'object') return String(item ?? '');
  const prefix = item.id != null ? `#${item.id}: ` : item.line != null ? `Line ${item.line}: ` : '';
  const before = item.original ?? item.before ?? item.from ?? '';
  const after = item.text ?? item.after ?? item.to ?? item.dub ?? '';
  if (before && after) return `${prefix}"${before}" → "${after}"`;
  if (after) return `${prefix}${after}`;
  if (before) return `${prefix}${before}`;
  return JSON.stringify(item);
}

function resolveDownloadIds(job) {
  if (!job || typeof job !== 'object') return {hqId: null, lightId: null};
   
  const fileId = kind => Array.isArray(job.files) ? job.files.find(f => f && f.kind === kind)?.downloadId : job.files?.[kind]?.downloadId;
  const hqId = job.downloads?.hqId ?? job.hqDownloadId ?? fileId('hq') ?? null;
  const lightId = job.downloads?.lightId ?? job.lightDownloadId ?? fileId('light') ?? null;
  return {hqId, lightId};
}

function resolvePreviewSource(job) {
  if (!job || typeof job !== 'object') return null;
  return (
    job.lightPreviewUrl ??
    job.previewUrl ??
    job.lightUrl ??
    job.files?.light?.url ??
    job.lightBlob ??
    job.files?.light?.blob ??
    null
  );
}

function readVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    let settled = false;
    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute('src');
      try { video.load(); } catch {}
      URL.revokeObjectURL(url);
      if (err) reject(err);
      else resolve(val);
    };
    const timer = setTimeout(() => finish(null, null), 6000);
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      const d = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
      finish(null, d);
    };
    video.onerror = () => finish(Error('This browser cannot read that video. Try an MP4, MOV, or WebM file.'));
    video.src = url;
  });
}

function initDubmeUi() {
  const $ = id => document.getElementById(id);
  const statusChip = $('statusChip');
  const hostBanner = $('hostBanner');
  const videoDrop = $('videoDrop');
  const videoInput = $('videoInput');
  const dropEmpty = $('dropEmpty');
  const chooseVideoBtn = $('chooseVideoBtn');
  const fileCard = $('fileCard');
  const fileNameEl = $('fileName');
  const fileDurationEl = $('fileDuration');
  const fileSizeEl = $('fileSize');
  const replaceVideoBtn = $('replaceVideoBtn');
  const clearVideoBtn = $('clearVideoBtn');
  const languageSelect = $('languageSelect');
  const startBtn = $('startBtn');
  const cancelBtn = $('cancelBtn');
  const setupMessage = $('setupMessage');
  const historyList = $('historyList');
  const historyCount = $('historyCount');
  const activeTitle = $('activeTitle');
  const activeLangChip = $('activeLangChip');
  const linesBadge = $('linesBadge');
  const liveStepText = $('liveStepText');
  const stepList = $('stepList');
  const errorCard = $('errorCard');
  const errorText = $('errorText');
  const retryBtn = $('retryBtn');
  const resultCard = $('resultCard');
  const resultFolderHint = $('resultFolderHint');
  const resultVideo = $('resultVideo');
  const previewFallback = $('previewFallback');
  const openHqBtn = $('openHqBtn');
  const openLightBtn = $('openLightBtn');
  const showFolderBtn = $('showFolderBtn');
  const changedCount = $('changedCount');
  const changedLinesList = $('changedLinesList');

  if (!languageSelect || !startBtn) return;

  let host = getDubmeHost();
  let selectedFile = null;
  let selectedDuration = null;
  let activeJobId = null;
  let activeJob = null;
  let allJobs = [];
  let highestStepByJob = new Map();
  let previewObjectUrl = null;
  let starting = false;
  let unsubscribe = null;

   
  for (const lang of LANGUAGES) {
    const opt = document.createElement('option');
    opt.value = lang.code;
    opt.textContent = lang.name;
    languageSelect.append(opt);
  }
  languageSelect.value = 'tl';

  function setSetupMessage(text, isError = false) {
    setupMessage.textContent = text || '';
    setupMessage.classList.toggle('error', Boolean(isError));
  }

  function revokePreviewUrl() {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }
  }

  function isJobRunning(job) {
    return Boolean(job && RUNNING_STATES.has(String(job.state || '').toLowerCase()));
  }

  function updateControls() {
    const busy = starting || isJobRunning(activeJob);
    startBtn.disabled = !host || !selectedFile || busy;
    startBtn.textContent = starting ? 'Starting…' : 'Start dub';
    cancelBtn.hidden = !isJobRunning(activeJob);
    languageSelect.disabled = busy;
    chooseVideoBtn.disabled = busy;
    replaceVideoBtn.disabled = busy;
    clearVideoBtn.disabled = busy;
  }

  function renderFileCard() {
    if (!selectedFile) {
      dropEmpty.hidden = false;
      fileCard.hidden = true;
    } else {
      dropEmpty.hidden = true;
      fileCard.hidden = false;
      fileNameEl.textContent = selectedFile.name;
      fileDurationEl.textContent = selectedDuration != null ? formatDuration(selectedDuration) : 'Ready';
      fileSizeEl.textContent = formatBytes(selectedFile.size);
    }
    updateControls();
  }

  async function acceptFile(file) {
    if (!file) return;
    setSetupMessage('');
    const mimeOk = file.type ? ALLOWED_TYPES.has(file.type.toLowerCase()) : false;
    const extOk = ALLOWED_EXT_RE.test(file.name || '');
    if (!mimeOk && !extOk) {
      setSetupMessage('Unsupported file type. Choose an MP4, MOV, or WebM video.', true);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setSetupMessage(`Video is too large (${formatBytes(file.size)}). Max size is 200 MB.`, true);
      return;
    }
    let duration = null;
    try {
      duration = await readVideoDuration(file);
    } catch (err) {
      setSetupMessage(err.message || 'Could not read that video file.', true);
      return;
    }
    if (duration != null && duration > MAX_DURATION_SECONDS) {
      setSetupMessage(`Video is too long (${formatDuration(duration)}). Max length is 3:00.`, true);
      return;
    }
    selectedFile = file;
    selectedDuration = duration;
    renderFileCard();
  }

  function renderSteps(job) {
    const items = [...stepList.querySelectorAll('.step')];
    if (!job) {
      for (const li of items) li.dataset.state = 'pending';
      return;
    }
    const state = String(job.state || '').toLowerCase();
    const prevIdx = highestStepByJob.has(job.id) ? highestStepByJob.get(job.id) : -1;
    let idx = resolveStepIndex(state, prevIdx);
    if (state !== 'error' && state !== 'cancelled') {
      highestStepByJob.set(job.id, Math.max(prevIdx, idx));
      idx = highestStepByJob.get(job.id);
    } else {
      idx = Math.max(0, Math.min(STEPS.length - 1, prevIdx >= 0 ? prevIdx : 0));
    }

    items.forEach((li, i) => {
      if (state === 'done') {
        li.dataset.state = 'done';
      } else if (state === 'error' || state === 'cancelled') {
        li.dataset.state = i < idx ? 'done' : i === idx ? 'error' : 'pending';
      } else {
        li.dataset.state = i < idx ? 'done' : i === idx ? 'active' : 'pending';
      }
    });
  }

  function renderResult(job) {
    revokePreviewUrl();
    const src = resolvePreviewSource(job);
    if (src instanceof Blob) {
      previewObjectUrl = URL.createObjectURL(src);
      resultVideo.src = previewObjectUrl;
      resultVideo.hidden = false;
      previewFallback.hidden = true;
    } else if (typeof src === 'string' && src) {
      resultVideo.src = src;
      resultVideo.hidden = false;
      previewFallback.hidden = true;
    } else {
      resultVideo.removeAttribute('src');
      resultVideo.hidden = true;
      previewFallback.hidden = false;
    }

    const baseName = job.videoName || job.name;
    const folderName = job.folder || (baseName ? `0xFlow DUBME/${baseName.replace(/\.[^.]+$/, '')}` : '0xFlow DUBME');
    resultFolderHint.textContent = `Saved to ${folderName}`;

    const {hqId, lightId} = resolveDownloadIds(job);
    const hasOpenHelper = typeof host?.openFile === 'function';
    const hasFolderHelper = typeof host?.showInFolder === 'function';
    const hasDownloadsApi = typeof chrome !== 'undefined' && Boolean(chrome.downloads);
    openHqBtn.disabled = !(hasOpenHelper || (hasDownloadsApi && hqId != null));
    openLightBtn.disabled = !(hasOpenHelper || (hasDownloadsApi && lightId != null));
    showFolderBtn.disabled = !(hasFolderHelper || (hasDownloadsApi && (hqId != null || lightId != null)));

    const changed = Array.isArray(job.changed) ? job.changed : [];
    changedCount.textContent = String(changed.length);
    changedLinesList.replaceChildren();
    if (!changed.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'No lines needed shortening — all lines fit cleanly.';
      changedLinesList.append(li);
    } else {
      for (const entry of changed) {
        const li = document.createElement('li');
        li.textContent = formatChangedLine(entry);
        changedLinesList.append(li);
      }
    }
  }

  function renderActiveJob() {
    const job = activeJob;
     
    if (job) document.documentElement.dataset.job = String(job.state || 'working').toLowerCase();
    else delete document.documentElement.dataset.job;
    if (!job) {
      statusChip.textContent = 'Ready';
      statusChip.dataset.tone = 'idle';
      activeTitle.textContent = 'Progress';
      activeLangChip.hidden = true;
      linesBadge.hidden = true;
      liveStepText.textContent = 'Pick a video and language to start.';
      errorCard.hidden = true;
      resultCard.hidden = true;
      renderSteps(null);
      updateControls();
      return;
    }

    const state = String(job.state || '').toLowerCase();
    activeTitle.textContent = job.videoName || job.name || 'Dub job';
    activeLangChip.hidden = !job.language;
    activeLangChip.textContent = job.language ? languageLabel(job.language) : '';
    const lineCount = Number(job.lines);
    if (Number.isFinite(lineCount) && lineCount > 0) {
      linesBadge.hidden = false;
      linesBadge.textContent = `${lineCount} lines`;
    } else {
      linesBadge.hidden = true;
    }

    if (state === 'done') {
      statusChip.textContent = 'Done';
      statusChip.dataset.tone = 'done';
      liveStepText.textContent = job.step || 'Dub finished and saved.';
      errorCard.hidden = true;
      resultCard.hidden = false;
      renderResult(job);
    } else if (state === 'error' || state === 'cancelled') {
      statusChip.textContent = state === 'cancelled' ? 'Cancelled' : 'Error';
      statusChip.dataset.tone = 'error';
      liveStepText.textContent = job.step || (state === 'cancelled' ? 'Job cancelled.' : 'Stopped with an error.');
      errorCard.hidden = false;
      errorText.textContent = job.error || (state === 'cancelled' ? 'This dub job was cancelled.' : 'DUBME could not finish this video.');
      resultCard.hidden = true;
    } else {
      statusChip.textContent = 'Running';
      statusChip.dataset.tone = 'running';
      const idx = resolveStepIndex(state, highestStepByJob.get(job.id) ?? -1);
      liveStepText.textContent = job.step || STEPS[Math.min(idx, STEPS.length - 1)]?.label || 'Working in Muse…';
      errorCard.hidden = true;
      resultCard.hidden = true;
    }

    renderSteps(job);
    updateControls();
  }

  function renderHistory() {
    const sorted = [...allJobs].sort((a, b) => Number(b.createdAt || b.updatedAt || 0) - Number(a.createdAt || a.updatedAt || 0));
    historyCount.textContent = String(sorted.length);
    historyList.replaceChildren();
    if (!sorted.length) {
      const empty = document.createElement('p');
      empty.className = 'empty-hint';
      empty.textContent = 'No dubbing jobs yet.';
      historyList.append(empty);
      return;
    }
    for (const job of sorted) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'history-item';
      btn.dataset.jobId = job.id;
      if (job.id === activeJobId) btn.setAttribute('aria-current', 'true');

      const main = document.createElement('span');
      main.className = 'history-main';
      const name = document.createElement('span');
      name.className = 'history-name';
      name.textContent = job.videoName || job.name || job.id;
      const sub = document.createElement('span');
      sub.className = 'history-sub';
      const langText = job.language ? languageLabel(job.language) : '';
      const linesText = Number(job.lines) > 0 ? ` · ${job.lines} lines` : '';
      sub.textContent = `${langText}${linesText}` || 'Dub job';
      main.append(name, sub);

      const badge = document.createElement('span');
      badge.className = 'history-badge';
      const st = String(job.state || '').toLowerCase();
      const tone = st === 'done' ? 'done' : (st === 'error' || st === 'cancelled') ? 'error' : 'running';
      badge.dataset.state = tone;
      badge.textContent = st === 'done' ? 'Done' : st === 'error' ? 'Error' : st === 'cancelled' ? 'Cancelled' : 'Running';

      btn.append(main, badge);
      btn.addEventListener('click', () => {
        activeJobId = job.id;
        activeJob = job;
        renderActiveJob();
        renderHistory();
      });
      historyList.append(btn);
    }
  }

  async function syncFromHost(changedPayload) {
    if (!host) return;
    try {
      const list = await Promise.resolve(host.jobs());
      allJobs = Array.isArray(list) ? list : [];
    } catch {
      allJobs = [];
    }

    if (changedPayload && typeof changedPayload === 'object' && changedPayload.id) {
      const idx = allJobs.findIndex(j => j.id === changedPayload.id);
      if (idx >= 0) allJobs[idx] = changedPayload;
      else allJobs.unshift(changedPayload);
      if (!activeJobId || activeJobId === changedPayload.id) {
        activeJobId = changedPayload.id;
        activeJob = changedPayload;
      }
    }

    if (activeJobId) {
      try {
        const fresh = await Promise.resolve(host.job(activeJobId));
        if (fresh) activeJob = fresh;
        else activeJob = allJobs.find(j => j.id === activeJobId) || null;
      } catch {
        activeJob = allJobs.find(j => j.id === activeJobId) || activeJob;
      }
    } else if (allJobs.length) {
      const running = allJobs.find(isJobRunning);
      activeJob = running || allJobs[0];
      activeJobId = activeJob.id;
    }

    renderActiveJob();
    renderHistory();
  }

  async function startDub() {
    if (!host) {
      setSetupMessage('Open the 0xFlow Control or AI Story panel, then open DUBME from there.', true);
      return;
    }
    if (!selectedFile) {
      setSetupMessage('Choose a video file first.', true);
      return;
    }
    starting = true;
    setSetupMessage('');
    updateControls();
    try {
      const bytes = await selectedFile.arrayBuffer();
      const result = await Promise.resolve(host.start({
        name: selectedFile.name,
        type: selectedFile.type || 'video/mp4',
        bytes,
        language: languageSelect.value
      }));
      const id = typeof result === 'string' ? result : result?.id;
      if (id) {
        activeJobId = id;
        highestStepByJob.delete(id);
      }
      await syncFromHost();
    } catch (err) {
      setSetupMessage(err?.message || 'Could not start DUBME job.', true);
    } finally {
      starting = false;
      updateControls();
    }
  }

  async function openDownload(kind) {
    if (!activeJob) return;
    const {hqId, lightId} = resolveDownloadIds(activeJob);
    const id = kind === 'hq' ? hqId : lightId;
    try {
      if (typeof host?.openFile === 'function') {
        await Promise.resolve(host.openFile(activeJob.id, kind));
        return;
      }
       
      if (typeof chrome !== 'undefined' && id != null) {
        if (typeof chrome.downloads?.open === 'function') chrome.downloads.open(id);
        else chrome.downloads?.show?.(id);
      }
    } catch (err) {
      setSetupMessage(err?.message || 'Could not open that file.', true);
    }
  }

  async function showDownloadFolder() {
    if (!activeJob) return;
    const {hqId, lightId} = resolveDownloadIds(activeJob);
    const id = hqId ?? lightId;
    try {
      if (typeof host?.showInFolder === 'function') {
        await Promise.resolve(host.showInFolder(activeJob.id));
        return;
      }
      if (typeof chrome !== 'undefined' && chrome.downloads?.show && id != null) {
        chrome.downloads.show(id);
      }
    } catch (err) {
      setSetupMessage(err?.message || 'Could not open folder.', true);
    }
  }

   
  chooseVideoBtn.addEventListener('click', () => videoInput.click());
  replaceVideoBtn.addEventListener('click', () => videoInput.click());
  clearVideoBtn.addEventListener('click', () => {
    selectedFile = null;
    selectedDuration = null;
    videoInput.value = '';
    setSetupMessage('');
    renderFileCard();
  });
  videoInput.addEventListener('change', () => {
    const file = videoInput.files?.[0];
    if (file) void acceptFile(file);
  });

  for (const evt of ['dragenter', 'dragover']) {
    videoDrop.addEventListener(evt, e => {
      e.preventDefault();
      videoDrop.classList.add('drag-over');
    });
  }
  for (const evt of ['dragleave', 'drop']) {
    videoDrop.addEventListener(evt, e => {
      e.preventDefault();
      videoDrop.classList.remove('drag-over');
    });
  }
  videoDrop.addEventListener('drop', e => {
    const file = e.dataTransfer?.files?.[0];
    if (file) void acceptFile(file);
  });

  startBtn.addEventListener('click', () => void startDub());
  cancelBtn.addEventListener('click', async () => {
    if (!host || !activeJobId) return;
    try {
      await Promise.resolve(host.cancel(activeJobId));
      await syncFromHost();
    } catch (err) {
      setSetupMessage(err?.message || 'Could not cancel job.', true);
    }
  });
  retryBtn.addEventListener('click', () => {
    if (selectedFile) {
      void startDub();
    } else {
      setSetupMessage('Choose the video again to retry.', false);
      videoInput.click();
    }
  });

  openHqBtn.addEventListener('click', () => void openDownload('hq'));
  openLightBtn.addEventListener('click', () => void openDownload('light'));
  showFolderBtn.addEventListener('click', () => void showDownloadFolder());

  window.addEventListener('beforeunload', () => {
    revokePreviewUrl();
    try { unsubscribe?.(); } catch {}
  });

  renderFileCard();

  if (!host) {
    hostBanner.hidden = false;
    hostBanner.textContent = 'Open the 0xFlow Control or AI Story panel, then launch DUBME from the DUBME tile.';
    updateControls();
    return;
  }

  if (typeof host.onChange === 'function') {
    unsubscribe = host.onChange(payload => {
      void syncFromHost(payload);
    });
  }

  Promise.resolve(host.resume?.())
    .catch(() => {})
    .finally(() => {
      void syncFromHost();
    });
}

if (typeof document !== 'undefined') {
   
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('embed')) {
    document.documentElement.classList.add('embed');
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDubmeUi, {once: true});
  } else {
    initDubmeUi();
  }
}
