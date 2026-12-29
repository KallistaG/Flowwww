 
 
 
 
 
const HIGGS_ORIGINS = ['https://higgsfield.ai/*', 'https://*.higgsfield.ai/*'];
const HIGGS_JOB_STORE = 'oxHiggsfieldPendingV1';
var HIGGS_MISSING_MS = 90000;
var HIGGS_FILE_WAIT_MS = 60000;
 
var HIGGS_UPLOAD_QUIET_MS = 120000, HIGGS_UPLOAD_MAX_MS = 300000;
const higgsLateUploads = new Set();  
const HIGGS_MODES = ['text-to-image', 'image-to-image', 'text-to-video', 'frame-to-video', 'ingredients-to-video'];
const HIGGS_RATIOS = {portrait: '9:16', landscape: '16:9', square: '1:1'};
 
 
const HIGGS_VIDEO_MODELS = [
  ['seedance-2-6', 'Seedance 2.6', 30],
  ['seedance-2-6-flash', 'Seedance 2.6 Flash', 30],
  ['seedance_2_5', 'Seedance 2.5', 30],
  ['seedance_2_5_flash', 'Seedance 2.5 Flash', 30],
  ['seedance_2_5_draft', 'Seedance 2.5 Draft', 30],
  ['seedance_2_0', 'Seedance 2.0', 15],
  ['happy-wan', 'Happy Wan', 45],
  ['muse_video_2_0', 'Muse Video 2.0', 30],
  ['magi_2', 'MAGI-2', 30],
];
 
const HIGGS_QUALITIES = ['480p', '720p', '1080p', '4K'];
const HIGGS_MODEL_QUALITIES = {
  'seedance-2-6': ['720p', '1080p', '4K'], 'seedance-2-6-flash': ['720p', '1080p'], seedance_2_5: HIGGS_QUALITIES, seedance_2_5_flash: ['480p', '720p'],
  seedance_2_5_draft: ['480p'], seedance_2_0: HIGGS_QUALITIES, 'happy-wan': HIGGS_QUALITIES, muse_video_2_0: ['720p'], magi_2: ['1080p'],
};
 
function higgsQualityPick(slug, quality) {
  const want = HIGGS_QUALITIES.indexOf(String(quality || '')), list = HIGGS_MODEL_QUALITIES[slug] || HIGGS_QUALITIES;
  return want < 0 ? '' : list.filter(q => HIGGS_QUALITIES.indexOf(q) <= want).pop() || list[0];
}
 
function higgsQualityFor(item, slug, s = settings) { return higgsQualityPick(slug, item?.builderSceneId && typeof item.builderHiggsQuality === 'string' ? item.builderHiggsQuality : s?.higgsVideoQuality); }
 
function higgsFillQualities(select, slug, quality) {
  const value = higgsQualityPick(slug, quality);
  select.replaceChildren(new Option('Keep the quality set on Higgsfield', ''), ...(HIGGS_MODEL_QUALITIES[slug] || HIGGS_QUALITIES).map(q => new Option(q + (slug === 'seedance_2_5' && q === '480p' ? ' (draft)' : ''), q)));
  select.value = value;
  return value;
}
const HIGGS_IMAGE_MODELS = [
  ['nano-banana-3', 'Nano Banana 3'],
  ['nano-banana-2-1', 'Nano Banana 2.1'],
  ['nano-banana-pro', 'Nano Banana Pro'],
  ['nano-banana-2', 'Nano Banana 2'],
  ['nano-banana-2-lite', 'Nano Banana 2 Lite'],
  ['gpt-image-2-6-sunburst', 'GPT Image 2.6 Sunburst'],
  ['gpt-image-2-6-flare', 'GPT Image 2.6 Flare'],
  ['gpt_image_2', 'GPT Image 2'],
  ['seedream_5_5', 'Seedream 5.5'],
  ['muse_image_2_0', 'Muse Image 2.0'],
  ['kling_image_4_0', 'Kling Image 4.0'],
];
function higgsModelInfo(slug) { const row = [...HIGGS_VIDEO_MODELS, ...HIGGS_IMAGE_MODELS].find(r => r[0] === slug); return row ? {slug, name: row[1], max: row[2] || 0} : null; }
 
function higgsModelFor(item, video, s = settings) {
  const slug = String((video && item?.builderSceneId && typeof item.builderHiggsModel === 'string' ? item.builderHiggsModel : video ? s?.higgsVideoModel : s?.higgsImageModel) || '').trim();
  return /^[a-z0-9_.-]{2,60}$/.test(slug) ? slug : '';
}
 
function higgsUrlHasModel(url, slug) { try { const norm = x => String(x || '').replace(/_/g, '-'); return norm(new URL(url).searchParams.get('model')) === norm(slug); } catch { return false; } }
 
 
function higgsModelShown(state, slug) {
  const info = higgsModelInfo(slug); if (!info) return true;
  const draft = /\bdraft\b/i.test(state?.submitText || ''), wantDraft = slug === 'seedance_2_5_draft', shown = String(state?.model || '').trim().toLowerCase();
  return shown === info.name.replace(/ Draft$/, '').toLowerCase() && (!wantDraft || draft);
}
function isHiggsTab(tab) { try { const u = new URL(tab?.url || ''); return u.protocol === 'https:' && (u.hostname === 'higgsfield.ai' || u.hostname.endsWith('.higgsfield.ai')); } catch { return false; } }
async function ensureHiggsAccess() { if (await chrome.permissions.contains({origins: HIGGS_ORIGINS})) return true; return chrome.permissions.request({origins: HIGGS_ORIGINS}); }
 
 
function higgsPageUrl(mode, s = settings) {
  const video = /video/.test(mode), slug = String((video ? s.higgsVideoModel : s.higgsImageModel) || '').trim();
  return 'https://higgsfield.ai/ai/' + (video ? 'video' : 'image') + (/^[a-z0-9_.-]{2,60}$/.test(slug) ? '?model=' + slug : '');
}
 
function higgsSeconds(item, s = settings) { const n = Math.round(Number(item?.builderSceneId ? item.builderDurationSeconds : 0) || Number(s?.higgsDuration) || 0); return n >= 1 && n <= 30 ? n : 0; }
function higgsOnPage(url, mode) { try { const u = new URL(url); return isHiggsTab({url}) && u.pathname.replace(/\/+$/, '') === '/ai/' + (/video/.test(mode) ? 'video' : 'image'); } catch { return false; } }
 
function higgsCost(text) { const n = String(text || '').match(/\d+(?:\.\d+)?/g); return n ? Number(n[n.length - 1]) : null; }
 
function higgsMediaUrl(src) {
  try { const u = new URL(src); const inner = u.searchParams.get('url'); if (inner && /^https:\/\//.test(inner)) return inner; } catch {}
  return /^https:\/\//.test(src || '') ? src : '';
}
const HIGGS_NO_FILE = 'Higgsfield finished this result, but its file is not on Higgsfield\'s server yet. If it does not play on Higgsfield either, wait and press Retry later; nothing is sent again and no credits are used';
 
 
 
 
 
async function higgsDownload(tabId, src, label, onWait) {
  const host = new URL(src).hostname, until = Date.now() + HIGGS_FILE_WAIT_MS; let waiting = false;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(src, {credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(120000)});
      if (response.status === 403 || response.status === 404) throw Object.assign(Error(`HTTP ${response.status}`), {higgsNoFile: true});
      if (!response.ok) throw Error(`HTTP ${response.status}`);
      return await response.arrayBuffer();
    } catch (e) {
      if (e?.higgsNoFile) {
        if (Date.now() >= until) throw Error(`${HIGGS_NO_FILE} (${e.message}).`);
        if (!waiting) log(`${label}: Higgsfield shows this result as finished, but its file is not on ${host} yet (${e.message}); waiting for it.`);
        waiting = true; onWait?.(); await sleep(Math.min(8000, HIGGS_FILE_WAIT_MS / 4)); onWait?.(); attempt--; continue;
      }
      if (attempt === 3) log(`${label}: direct download from ${host} failed (${String(e?.message || e)}); trying the page.`);
      else await sleep(1500);
    }
  }
  return downloadMediaBuffer(tabId, {src, host: 'Higgsfield'}, label);
}
async function getHiggsTab(slot, mode) {
  const known = slotTabs.get(slot); let tab = known != null ? await chrome.tabs.get(known).catch(() => null) : null;
  if (!isHiggsTab(tab) && !isHiggsTab({url: tab?.pendingUrl})) {
    const [active] = await chrome.tabs.query({active: true, lastFocusedWindow: true});
    const tabs = isHiggsTab(active) ? [active] : (await chrome.tabs.query({url: HIGGS_ORIGINS})).filter(isHiggsTab).sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    tab = tabs[0] || await chrome.tabs.create({url: higgsPageUrl(mode), active: settings.openTabWhileGenerating !== false});
  }
  slotTabs.set(slot, tab.id);
  return tab;
}
 
async function higgsOpenPage(mode = settings.mode) {
  if (settings.platform !== 'higgsfield' || !HIGGS_MODES.includes(mode) || !await chrome.permissions.contains({origins: HIGGS_ORIGINS})) return;
  let tab = await getHiggsTab(0, mode), slug = higgsModelFor(null, /video/.test(mode));
  if (!higgsOnPage(tab.url || tab.pendingUrl, mode) || (slug && !higgsUrlHasModel(tab.url || tab.pendingUrl, slug))) tab = await chrome.tabs.update(tab.id, {url: higgsPageUrl(mode), active: true});
  else if (!tab.active) await chrome.tabs.update(tab.id, {active: true});
}
 
function pg_higgs(action, options = {}) {
  const visible = e => { if (!e) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const point = e => { if (!visible(e)) return null; e.scrollIntoView({block: 'center', inline: 'center'}); const r = e.getBoundingClientRect(); return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}; };
  const compact = s => String(s || '').replace(/\s+/g, ' ').trim();
  if (action === 'assets') {
    const out = new Map(), prompt = compact(options.prompt), matched = new Map();
     
    const isMine = (e, id) => {
      if (!prompt) return false;
      if (!matched.has(id)) {
        let row = e;
        while (row.parentElement && row.parentElement !== document.body && !row.parentElement.querySelector('form') && [...row.parentElement.querySelectorAll('[data-asset-id]')].every(c => c.getAttribute('data-asset-id') === id)) row = row.parentElement;
        matched.set(id, compact(row.innerText).includes(prompt));
      }
      return matched.get(id);
    };
    for (const e of document.querySelectorAll('[data-asset-id]')) {
      const id = e.getAttribute('data-asset-id'); if (!id) continue;
      const v = e.querySelector('video'), img = [...e.querySelectorAll('img')].find(i => /cloudfront|higgs\.ai\/\?|cdn\.higgsfield/.test(i.currentSrc || i.src));
      const status = e.getAttribute('data-job-status') || e.getAttribute('data-asset-status') || '';
      const prev = out.get(id), row = {id, status, kind: e.getAttribute('data-tour-asset-kind') || (v ? 'video' : img ? 'image' : ''), video: v ? (v.currentSrc || v.src || v.getAttribute('src') || '') : '', image: img ? (img.currentSrc || img.src) : '',
        failed: /fail|error|cancel|reject|ip_detected|nsfw|moderat|block|violat/i.test(status) || /credits refunded|failed|rejected due to/i.test(compact(e.innerText).slice(0, 200)), text: compact(e.innerText).slice(0, 160), mine: isMine(e, id)};
      if (!prev || (!prev.video && row.video) || (!prev.image && row.image) || (prev.status !== 'completed' && row.status === 'completed')) out.set(id, prev ? {...prev, ...Object.fromEntries(Object.entries(row).filter(([, v]) => v))} : row);
    }
    return {ok: true, assets: [...out.values()]};
  }
   
  if (action === 'show-feed') {
    const tab = [...document.querySelectorAll('[role="tab"]')].find(b => compact(b.innerText) === 'My generations' && visible(b));
    const selected = !tab || tab.getAttribute('aria-selected') === 'true';
    const cards = [...document.querySelectorAll('[data-asset-id]')];
    if (!selected) { tab.click(); return {ok: true, selected, count: cards.length}; }
     
     
    const view = tab && [...document.querySelectorAll('button[aria-haspopup="menu"]')].filter(b => compact(b.innerText) === 'View' && visible(b)).pop();
    const list = view && [...document.querySelectorAll('[role="menu"] button')].find(b => compact(b.innerText) === 'List' && visible(b));
    if (view && cards.length && !cards.some(c => c.hasAttribute('data-job-status'))) { (list || view).click(); return {ok: true, selected: false, layout: true, count: cards.length}; }
    if (list) view.click();
    return {ok: true, selected, count: cards.length};
  }
   
  if (action === 'notices') {
    const texts = [...document.querySelectorAll('[role="dialog"],[role="alertdialog"],[role="alert"],[data-sonner-toast]')].filter(visible).map(e => compact(e.innerText).replace(/\S+@\S+/g, '').slice(0, 300)).filter(Boolean);
    return {ok: true, texts, pricing: /^\/pricing/.test(location.pathname)};
  }
  if (action === 'menu-item') {
    const menu = [...document.querySelectorAll('[role="menu"]')].filter(visible).pop();
     
    const item = menu && [...menu.querySelectorAll('[role^="menuitem"]')].find(i => options.first ? compact(i.innerText).split(' ')[0].toLowerCase() === options.value.toLowerCase() : compact(i.innerText) === options.value);
    if (!item) return {ok: false, error: 'option ' + options.value + ' not offered'};
    return {ok: true, checked: item.getAttribute('aria-checked') === 'true', ...point(item)};
  }
  if (action === 'slider') {
    const s = [...document.querySelectorAll('[role="slider"]')].find(visible);
    if (!s) return {ok: false, error: 'duration slider not found'};
    return {ok: true, now: Number(s.getAttribute('aria-valuenow')), min: Number(s.getAttribute('aria-valuemin')), max: Number(s.getAttribute('aria-valuemax')), focused: s === document.activeElement, ...point(s)};
  }
   
   
   
  if (action === 'picker') {
    const v2 = [...document.querySelectorAll('[data-assets-picker-v2]')].find(visible), v1 = [...document.querySelectorAll('section[data-assets-picker-frame]')].find(visible);
    const root = options.video ? v1 : v2 || v1;
    if (!root) return {ok: true, open: false};
    const scope = root.closest('[data-assets-picker-v2]') || root.parentElement?.parentElement || document;
    let tile = [...scope.querySelectorAll('button[aria-label="Upload media"]')].find(visible);
    if (!tile) { tile = [...scope.querySelectorAll('div')].filter(e => compact(e.innerText) === 'Upload file' && visible(e)).pop(); while (tile && tile.getBoundingClientRect().width < 60) tile = tile.parentElement; }
    const ids = v2 && !options.video ? [...v2.querySelectorAll('[data-assets-picker-selectable-card][aria-label]')].map(c => ({id: c.getAttribute('aria-label'), selected: c.getAttribute('aria-pressed') === 'true'}))
      : [...scope.querySelectorAll('[data-assets-picker-media-card]')].map(c => ({id: c.querySelector('img[data-loaded-media-id]')?.getAttribute('data-loaded-media-id') || (c.querySelector('button[aria-label^="Select "]')?.getAttribute('aria-label') || '').slice(7), selected: false})).filter(x => x.id);
    const close = [...document.querySelectorAll('button[aria-label="Close assets picker"]')].find(visible);
     
    const uploadsTab = tile ? null : [...scope.querySelectorAll('button')].find(b => compact(b.innerText) === 'Uploads' && visible(b));
    return {ok: true, open: true, ids, uploadsTabPoint: point(uploadsTab), uploading: /Uploading/i.test(scope.innerText || ''), uploadPoint: point(tile), closePoint: point(close)};
  }
  if (action === 'pick-point') {
    const card = [...document.querySelectorAll('[data-assets-picker-selectable-card]')].find(c => c.getAttribute('aria-label') === options.id && visible(c))
      || [...document.querySelectorAll('[data-assets-picker-media-card]')].find(c => c.querySelector(`img[data-loaded-media-id="${CSS.escape(options.id)}"],button[aria-label="Select ${CSS.escape(options.id)}"]`));
    if (!card) return {ok: false, error: 'uploaded photo not found in the picker'};
    return {ok: true, ...point(card)};
  }
  const form = options.video ? document.querySelector('form[data-tour-anchor="tour-video-form"]') : document.querySelector('form#image-form') || document.querySelector('form[data-slot="composer-root"]');
  if (!form) return {ok: false, error: 'Higgsfield composer not found. Sign in and open the ' + (options.video ? 'Video' : 'Image') + ' page.'};
  const box = form.querySelector('[role="textbox"][contenteditable="true"]'), submit = form.querySelector('button[type="submit"]');
  const button = label => [...form.querySelectorAll('button[aria-label]')].find(b => b.getAttribute('aria-label').toLowerCase() === label.toLowerCase());
  if (action === 'state') {
    const ratio = button('Ratio') || button('Aspect ratio'), quality = options.video ? button('Quality') || button('Resolution') : null;
    return {ok: !!box && !!submit, error: !box ? 'Higgsfield prompt box not found.' : !submit ? 'Higgsfield Generate button not found.' : '',
      text: compact(box?.innerText), focused: !!box && (box === document.activeElement || box.contains(document.activeElement)),
      submitText: compact(submit?.innerText), submitDisabled: !!submit?.disabled || submit?.getAttribute('aria-disabled') === 'true', busy: submit?.getAttribute('aria-busy') === 'true',
      ratio: compact(ratio?.innerText).replace(/^aspect ratio\s*/i, ''), model: compact((form.querySelector('[data-model-select-trigger]') || (options.video ? null : form.querySelector('button[aria-haspopup="dialog"]')))?.innerText).replace(/^model\s*/i, ''),
      boxPoint: point(box), submitPoint: point(submit), quality: compact(quality?.innerText).split(' ')[0], qualityPoint: point(quality), ratioPoint: point(ratio), durationPoint: point(button('Duration'))};
  }
   
  if (action === 'refs') {
     
    const area = options.video ? document.querySelector('[data-tour-anchor="tour-video-reference"]') || form : form;
     
    const tiles = options.video ? [...(area?.querySelectorAll('figure') || [])] : [...form.querySelectorAll('[data-slot="composer-media-tile"]')];
    const mediaId = t => t.querySelector('img[data-reference-media-id]')?.getAttribute('data-reference-media-id') || '';
    const ids = tiles.map(t => mediaId(t) || ((t.querySelector('img')?.src || '').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i) || [''])[0]);
    const remove = [...(area || form).querySelectorAll('button[aria-label="Remove media"],button[aria-label="Remove attachment"]')].find(visible);
    const add = options.video ? [...(area || form).querySelectorAll('button[aria-label="Add references"],button[aria-label="Add media"],button[aria-label="Upload media"]')].find(visible) : button('References');
    const ready = options.video ? tiles.every(t => mediaId(t) || t.querySelector('img')?.complete) : tiles.every(t => t.getAttribute('data-status') === 'ready');
    return {ok: true, count: tiles.length, ids, ready, removePoint: point(remove), addPoint: point(add)};
  }
   
  if (action === 'clear-photos') {
    const area = options.video ? document.querySelector('[data-tour-anchor="tour-video-reference"]') || form : form;
    const remove = [...area.querySelectorAll('button[aria-label="Remove media"],button[aria-label="Remove attachment"]')];
    const field = remove[0]?.closest('[data-studio-kit-filled-field]');
    const reset = !options.single && field && [...field.querySelectorAll('button')].find(b => compact(b.innerText) === 'Reset');
    if (reset) reset.click(); else remove[0]?.click();
    return {ok: !!(reset || remove[0]), reset: !!reset};
  }
  return {ok: false, error: 'Unknown Higgsfield action'};
}
 
 
async function higgsClosePicker(tabId, send, video) {
  for (let i = 0; i < 3; i++) {
    const p = await exec(tabId, pg_higgs, ['picker', {video}], 'MAIN'); if (!p?.open) return true;
    if (p.closePoint) await flowCdpClick(tabId, p.closePoint.x, p.closePoint.y, true); else await higgsKey(send, 'Escape', 'Escape', 27);
    await sleep(500);
  }
  return !(await exec(tabId, pg_higgs, ['picker', {video}], 'MAIN'))?.open;
}
 
 
async function higgsClearPhotos(tabId, video, token) {
  let left = Infinity, stuck = 0;
  for (let i = 0; i < 80; i++) {
    assertRunActive(token);
    const r = await exec(tabId, pg_higgs, ['refs', {video}], 'MAIN'); if (!r?.count) return true;
    stuck = r.count < left ? 0 : stuck + 1; left = r.count;
    if (stuck > 6) return false;
    if (stuck < 2 && r.removePoint) { await flowCdpMouseMove(tabId, r.removePoint.x, r.removePoint.y, true); await flowCdpClick(tabId, r.removePoint.x, r.removePoint.y, true); }
    else await exec(tabId, pg_higgs, ['clear-photos', {video, single: stuck > 3}], 'MAIN');
    await sleep(500);
  }
  return false;
}
 
function pg_higgsSetFiles(files) {
  const view = this.ownerDocument.defaultView || window, dt = new view.DataTransfer();
  for (const f of files) dt.items.add(new view.File([Uint8Array.from(atob(f.base64), c => c.charCodeAt(0))], f.name, {type: f.type || 'image/png'}));
  this.files = dt.files;
  const taken = this.files.length;  
  for (const type of ['input', 'change']) this.dispatchEvent(new view.Event(type, {bubbles: true, composed: true}));
  return taken;
}
 
 
async function higgsGiveFiles(send, backendNodeId, files) {
  const objectId = (await send('DOM.resolveNode', {backendNodeId}))?.object?.objectId;
  if (!objectId) throw Error('Higgsfield\'s upload field could not be reached; nothing was sent.');
  const list = files.map((f, i) => ({name: String(f.name || 'photo-' + (i + 1) + '.png').replace(/[\\/:*?"<>|]+/g, '_'), type: f.type, base64: f.base64}));
  const done = await send('Runtime.callFunctionOn', {objectId, functionDeclaration: pg_higgsSetFiles.toString(), arguments: [{value: list}], returnByValue: true});
  if (done?.exceptionDetails || done?.result?.value !== list.length) throw Error('Higgsfield\'s upload field did not take the photos; nothing was sent.');
}
 
 
async function higgsAttach(tabId, send, files, video, token, itemId) {
  for (let tries = 1; ; tries++) {
    try { return await higgsAttachOnce(tabId, send, files, video, token, itemId); }
    catch (e) {
       
      if (!e?.higgsMixed || tries >= 3) throw e;
      log(`${itemId}: another photo came in during the Higgsfield upload; taking the photos off and trying again.`);
    }
  }
}
const higgsMixed = text => Object.assign(Error(text), {higgsMixed: true});
async function higgsAttachOnce(tabId, send, files, video, token, itemId) {
  const refs = () => exec(tabId, pg_higgs, ['refs', {video}], 'MAIN');
  if (!await higgsClosePicker(tabId, send, video)) throw Error('Higgsfield\'s photo picker is open and did not close; nothing was sent.');
  if (!await higgsClearPhotos(tabId, video, token)) throw Error('Higgsfield kept earlier photos attached; nothing was sent. Press Reset beside the photos on Higgsfield, then Retry.');
  let r = await refs();
  if (!r?.addPoint) throw Error('Higgsfield photo button not found; nothing was sent.');
   
   
  let picker = null;
  for (let tries = 0; tries < 3 && !picker?.open; tries++) {
    if (tries) r = await refs(); if (!r?.addPoint) continue;
    await flowCdpClick(tabId, r.addPoint.x, r.addPoint.y, true);
    for (let i = 0; i < 20; i++) { assertRunActive(token); await sleep(300); picker = await exec(tabId, pg_higgs, ['picker', {video}], 'MAIN'); if (picker?.open && picker.uploadPoint) break; if (picker?.open && picker.uploadsTabPoint && i % 5 === 4) await flowCdpClick(tabId, picker.uploadsTabPoint.x, picker.uploadsTabPoint.y, true); }
  }
  if (!picker?.open || !picker.uploadPoint) throw Error('Higgsfield photo picker did not open; nothing was sent.');
   
  for (const until = Date.now() + 60000; picker.uploading && Date.now() < until;) { assertRunActive(token); await sleep(500); const next = await exec(tabId, pg_higgs, ['picker', {video}], 'MAIN'); if (next?.open && next.uploadPoint) picker = next; }
   
  for (let i = 0, same = 0; i < 14 && same < (picker.ids.length ? 2 : 8); i++) {
    assertRunActive(token); await sleep(300); const next = await exec(tabId, pg_higgs, ['picker', {video}], 'MAIN');
    if (!next?.open || !next.uploadPoint) continue;
    same = next.ids.map(x => x.id).join() === picker.ids.map(x => x.id).join() ? same + 1 : 0; picker = next;
  }
  const baseline = new Set(picker.ids.map(x => x.id)), busy = {};
  flowUploadBusy.set(busy, tabId);
  const fromDisk = await flowFileAccessAllowed();
  let paths = null, chooser = null, wake = null;
  const onEvent = (source, method, params) => { if (source?.tabId === tabId && !source.sessionId && method === 'Page.fileChooserOpened') { chooser = params; wake?.(); } };
  try {
     
    if (fromDisk) paths = await flowUploadTempSave(files).catch(() => null);
    assertRunActive(token);
    chrome.debugger.onEvent.addListener(onEvent);
    await send('Page.enable'); await send('Page.setInterceptFileChooserDialog', {enabled: true});
    for (let sent = 0, round = 0; sent < files.length && round < files.length; round++) {
      if (round) { picker = await exec(tabId, pg_higgs, ['picker', {video}], 'MAIN'); if (!picker?.uploadPoint) break; }
      chooser = null; await flowCdpClick(tabId, picker.uploadPoint.x, picker.uploadPoint.y, true);
      if (!chooser) await new Promise(res => { wake = res; setTimeout(res, 5000); }); wake = null;
      if (!chooser?.backendNodeId) throw Error('Chrome\'s file window did not open from Higgsfield\'s upload tile; nothing was sent.');
      const end = chooser.mode === 'selectMultiple' ? files.length : sent + 1;
      if (paths) await send('DOM.setFileInputFiles', {files: paths.slice(sent, end), backendNodeId: chooser.backendNodeId});
      else await higgsGiveFiles(send, chooser.backendNodeId, files.slice(sent, end));
      sent = end; await sleep(800);
    }
     
     
    let fresh = [], changed = Date.now(); const started = changed;
    while (Date.now() - started < HIGGS_UPLOAD_MAX_MS) {
      assertRunActive(token); await sleep(500);
      picker = await exec(tabId, pg_higgs, ['picker', {video}], 'MAIN');
      const ids = picker?.ids || [], known = ids.findIndex(x => baseline.has(x.id)), now = known < 0 ? ids : ids.slice(0, known);  
      if (now.map(x => x.id).join() !== fresh.map(x => x.id).join()) changed = Date.now();
      fresh = now; const quiet = Date.now() - changed;
      if (fresh.length >= files.length) { if (quiet > (picker?.uploading ? 15000 : 1000)) break; }
      else if (!picker?.uploading && quiet > HIGGS_UPLOAD_QUIET_MS) break;
    }
    if (fresh.length < files.length) { higgsLateUploads.add(tabId); throw Error(`Higgsfield upload not confirmed (${fresh.length} of ${files.length} photos); nothing was sent. The upload is slow or Higgsfield did not take the photos: check your internet, then Retry.`); }
    if (fresh.length > files.length) throw higgsMixed(`Higgsfield shows ${fresh.length} new photos instead of ${files.length}; nothing was sent.`);
    const order = fresh.slice(0, files.length).reverse();
    for (const card of order) {
      if (card.selected) continue;
       
      let at = null;
      for (let i = 0; i < 12; i++) { const next = await exec(tabId, pg_higgs, ['pick-point', {id: card.id}], 'MAIN'), still = !!at?.ok && next?.x === at.x && next?.y === at.y; at = next; if (still) break; await sleep(200); }
      if (!at?.ok) throw Error(at?.error || 'uploaded photo not found');
      await flowCdpClick(tabId, at.x, at.y, true); await sleep(500);
    }
    picker = await exec(tabId, pg_higgs, ['picker', {video}], 'MAIN');
    if (picker?.open && picker.closePoint) { await flowCdpClick(tabId, picker.closePoint.x, picker.closePoint.y, true); await sleep(500); }
    for (let i = 0; i < 40; i++) { r = await refs(); if (r?.count === files.length && r.ready) break; await sleep(500); }
    if (r?.count !== files.length) throw higgsMixed(`Higgsfield shows ${r?.count || 0} attached photos instead of ${files.length}; nothing was sent.`);
    const want = new Set(order.map(x => x.id));
    if (r.ids.some(x => x && !want.has(x))) throw higgsMixed('Higgsfield attached a different photo than the one uploaded; nothing was sent.');
    log(`${itemId}: ${files.length} photo${files.length > 1 ? 's' : ''} attached in Higgsfield (${paths ? 'real upload' : 'from memory'}).`);
  } finally {
    chrome.debugger.onEvent.removeListener(onEvent);
    await send('Page.setInterceptFileChooserDialog', {enabled: false}).catch(() => {});
    flowUploadBusy.delete(busy); if (fromDisk) await flowUploadTempCleanup().catch(() => {});
  }
}
async function higgsKey(send, key, code, keyCode, modifiers = 0) {
  await send('Input.dispatchKeyEvent', {type: 'rawKeyDown', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers});
  await send('Input.dispatchKeyEvent', {type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers});
}
async function higgsJournal(id, value) { const all = (await chrome.storage.local.get(HIGGS_JOB_STORE))[HIGGS_JOB_STORE] || {}; if (value === null) delete all[id]; else { if (!all[id] && Object.keys(all).length >= 50) throw Error('Higgsfield has 50 pending requests. Resolve them before submitting more.'); all[id] = value; } await chrome.storage.local.set({[HIGGS_JOB_STORE]: all}); }
function higgsModelError(state, slug) { return `Higgsfield shows ${state?.model || 'no model'} instead of ${higgsModelInfo(slug)?.name || slug}; nothing was sent. Your Higgsfield plan or country may not have this model: choose another one.`; }
 
async function higgsWaitModel(tabId, video, token, slug, url) {
  let state = await waitHiggsPage(tabId, video, token);
  for (let i = 0; slug && i < 40 && !higgsModelShown(state, slug); i++) {
    if (i === 14) { await chrome.tabs.update(tabId, {url}); await sleep(2500); }
    await sleep(500); state = await waitHiggsPage(tabId, video, token);
  }
  if (slug && !higgsModelShown(state, slug)) throw Error(higgsModelError(state, slug));
  return state;
}
async function higgsFingerprint(item, mode, references = []) {
  const raw = JSON.stringify([item.builderProjectId || item.manualProjectId || 'manual', item.index, mode, item.text, references.map(r => [r.name, String(r.dataUrl || '').length, String(r.dataUrl || '').slice(-64)])]);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))].map(b => b.toString(16).padStart(2, '0')).join('');
}
 
async function higgsShowFeed(tabId, ms = 6000) {
  const start = Date.now(); let changed = false;
  for (;;) {
    const f = await exec(tabId, pg_higgs, ['show-feed'], 'MAIN').catch(() => null);
    if (f?.ok && !f.selected) changed = true;
    if (f?.ok && f.selected && (f.count || Date.now() - start >= ms)) return changed;
    if (Date.now() - start > ms + 4000) throw Error(f?.layout ? 'Higgsfield did not switch to the List view. Choose View, then List on My generations; nothing was sent.' : 'Higgsfield "My generations" did not open; nothing was sent.');
    await sleep(400);
  }
}
 
function higgsCreditNotice(notices, before = []) {
  if (notices?.pricing) return 'the pricing page opened';
  return (notices?.texts || []).find(t => !before.includes(t) && /(not enough|insufficient|out of|no more|need more|buy|get more|top up|add) (more )?credits|upgrade (your|to|now)|(choose|pick|select) (a|your) plan|subscribe/i.test(t)) || '';
}
 
function higgsOwnedCard(assets, job) {
  if (job.assetId) return assets.find(a => a.id === job.assetId) || null;
  const fresh = assets.filter(a => !job.baselineIds.includes(a.id)), mine = fresh.filter(a => a.mine);
  if (mine.length) return {...mine[0], extra: mine.length - 1};
   
  if (!job.feed) return null;
  return fresh.length ? {...fresh[0], extra: fresh.length - 1} : null;
}
async function waitHiggsPage(tabId, video, token, ms = 45000) {
  const start = Date.now(); let last;
  while (Date.now() - start < ms) { assertRunActive(token); last = await exec(tabId, pg_higgs, ['state', {video}], 'MAIN').catch(() => null); if (last?.ok && last.boxPoint && last.submitPoint) return last; await sleep(700); }
  throw Error(last?.error || 'Higgsfield page did not finish loading. Sign in at higgsfield.ai first.');
}
 
async function higgsSendAgain(item) {
  if (!item.higgsUnconfirmed || !confirm('Look at My generations on Higgsfield first. If this result is already there, press Cancel.\n\nSend this prompt again? It can use credits again.')) return false;
  await higgsJournal(item.higgsUnconfirmed, null); delete item.higgsUnconfirmed;
  return true;
}
async function runHiggsPrompt(item, slot, token) {
  item.platform = 'higgsfield'; item.status = 'running'; item.retryAt = null; item.attempts = (item.attempts || 0) + 1; renderQueue();
  let job, id, pauseMessage = '', notices = null;
  delete item.higgsUnconfirmed;
  try {
    assertRunActive(token);
    if (!HIGGS_MODES.includes(settings.mode)) throw Error('Higgsfield setup: this mode is not supported.');
    if (!await chrome.permissions.contains({origins: HIGGS_ORIGINS})) throw Error('Higgsfield setup: select Higgsfield and allow site access before starting.');
    const video = MODES[settings.mode].resultKind === 'video', kind = video ? 'video' : 'image';
    let tab = await getHiggsTab(slot, settings.mode);
     
    if (settings.openTabWhileGenerating !== false && !tab.active) { await chrome.tabs.update(tab.id, {active: true}).catch(() => {}); await sleep(600); tab = await chrome.tabs.get(tab.id); }
    const references = MODES[settings.mode].needsImages ? imagesForItem(item) : [];
    if (MODES[settings.mode].needsImages && !references.length) throw Error('Higgsfield setup: assign a reference image first.');
    const maxRefs = settings.mode === 'frame-to-video' ? 1 : 6;
    if (references.length > maxRefs) throw Error(`Higgsfield: ${settings.mode === 'frame-to-video' ? 'Frame to Video takes one start frame' : 'up to 6 photos per prompt'}; this prompt has ${references.length}.`);
    if (references.some(r => !/^data:image\/(png|jpe?g|webp)/i.test(r.dataUrl || ''))) throw Error('Higgsfield accepts PNG, JPG or WebP photos only.');
    id = await higgsFingerprint(item, settings.mode, references);
    job = (await chrome.storage.local.get(HIGGS_JOB_STORE))[HIGGS_JOB_STORE]?.[id] || null;
    const model = higgsModelFor(item, video), pageUrl = higgsPageUrl(settings.mode, {higgsVideoModel: model, higgsImageModel: model});
    if (!job && (!higgsOnPage(tab.url, settings.mode) || model && !higgsUrlHasModel(tab.url, model))) {
      await chrome.tabs.update(tab.id, {url: pageUrl}); await sleep(2500); tab = await chrome.tabs.get(tab.id);
    }
    if (job && !higgsOnPage(tab.url, settings.mode)) { await chrome.tabs.update(tab.id, {url: higgsPageUrl(settings.mode)}); await sleep(2500); }
    if (!job) {
      const target = {tabId: tab.id}; let owns = false;
      try {
        try { await chrome.debugger.attach(target, '1.3'); owns = true; } catch (e) { if (!/another debugger|already attached/i.test(String(e?.message || e))) throw e; }
        const send = (method, params) => chrome.debugger.sendCommand(target, method, params);
         
        await send('Emulation.setFocusEmulationEnabled', {enabled: true}).catch(() => {});
         
        if (higgsLateUploads.delete(tab.id)) { log(`${item.id}: refreshing Higgsfield first, the last photo upload did not finish.`); await chrome.tabs.reload(tab.id).catch(() => {}); await sleep(2500); }
        let state = await higgsWaitModel(tab.id, video, token, model, pageUrl);
         
        if (references.length) {
          const files = references.map(r => { const v = dataUrlToB64(r.dataUrl); return {name: r.name, base64: v.b64, type: v.type}; });
          await higgsAttach(tab.id, send, files, video, token, item.id);
          state = await waitHiggsPage(tab.id, video, token);
        } else {
          await higgsClosePicker(tab.id, send, video);
          if (!await higgsClearPhotos(tab.id, video, token)) throw Error('Higgsfield still has photos attached from an earlier prompt; nothing was sent.');
          state = await waitHiggsPage(tab.id, video, token);
        }
         
        const quality = video ? higgsQualityFor(item, model) : '', qualityOk = () => !quality || String(state?.quality || '').toLowerCase() === quality.toLowerCase();
        for (let i = 0; i < 3 && !qualityOk() && state.qualityPoint; i++) {
          await flowCdpClick(tab.id, state.qualityPoint.x, state.qualityPoint.y, true); await sleep(500 + i * 300);
          const opt = await exec(tab.id, pg_higgs, ['menu-item', {value: quality, first: true}], 'MAIN');
          if (opt?.ok && !opt.checked) await flowCdpClick(tab.id, opt.x, opt.y, true); else await higgsKey(send, 'Escape', 'Escape', 27);
          await sleep(500);
          state = await waitHiggsPage(tab.id, video, token);
        }
        const qualityError = () => Error(`Higgsfield shows ${state?.quality || 'no'} quality instead of ${quality}; nothing was sent. This model may not offer it: choose another quality under Higgsfield.`);
        if (!qualityOk()) throw qualityError();
         
        const ratio = HIGGS_RATIOS[settings.aspectRatio] || '9:16';
        if (state.ratioPoint && state.ratio !== ratio) {
          await flowCdpClick(tab.id, state.ratioPoint.x, state.ratioPoint.y, true); await sleep(500);
          const opt = await exec(tab.id, pg_higgs, ['menu-item', {value: ratio}], 'MAIN');
          if (opt?.ok && !opt.checked) await flowCdpClick(tab.id, opt.x, opt.y, true); else await higgsKey(send, 'Escape', 'Escape', 27);
          await sleep(400);
          state = await waitHiggsPage(tab.id, video, token);
          if (state.ratio !== ratio) log(`${item.id}: Higgsfield kept ratio ${state.ratio || 'unknown'} (${ratio} not offered by this model).`);
        }
         
         
        const seconds = higgsSeconds(item, settings);
        if (video && seconds && state.durationPoint) {
          await flowCdpClick(tab.id, state.durationPoint.x, state.durationPoint.y, true); await sleep(500);
          let s = await exec(tab.id, pg_higgs, ['slider'], 'MAIN');
          if (s?.ok) {
            const want = Math.min(s.max, Math.max(s.min, seconds));
            await flowCdpClick(tab.id, s.x, s.y, true); await sleep(200);
            s = await exec(tab.id, pg_higgs, ['slider'], 'MAIN');
            for (let i = 0; i < 40 && s?.ok && s.now !== want; i++) { await higgsKey(send, s.now < want ? 'ArrowRight' : 'ArrowLeft', s.now < want ? 'ArrowRight' : 'ArrowLeft', s.now < want ? 39 : 37); s = await exec(tab.id, pg_higgs, ['slider'], 'MAIN'); }
            if (s?.now !== want) log(`${item.id}: Higgsfield length stayed ${s?.now ?? '?'}s (wanted ${want}s).`);
            if (want !== seconds) log(`${item.id}: Higgsfield model allows ${s.min}-${s.max}s; using ${want}s.`);
          }
          await higgsKey(send, 'Escape', 'Escape', 27); await sleep(300);
          state = await waitHiggsPage(tab.id, video, token);
        }
         
        const prompt = String(item.generationText || item.text || '').trim();
        for (let i = 0; i < 3; i++) {
          if (i) state = await waitHiggsPage(tab.id, video, token);
          await flowCdpClick(tab.id, state.boxPoint.x, state.boxPoint.y, true); await sleep(250 + i * 300);
          state = await exec(tab.id, pg_higgs, ['state', {video}], 'MAIN');
          if (state?.focused) break;
        }
        if (!state?.focused) throw Error('Higgsfield prompt box did not take the cursor; nothing was sent.');
        if (state.text) { await higgsKey(send, 'a', 'KeyA', 65, 2); await higgsKey(send, 'Backspace', 'Backspace', 8); await sleep(150); }
        await send('Input.insertText', {text: prompt}); await sleep(500); assertRunActive(token);
        state = await exec(tab.id, pg_higgs, ['state', {video}], 'MAIN');
        const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
        if (norm(state?.text) !== norm(prompt)) throw Error('Higgsfield prompt did not land exactly; nothing was sent.');
        if (model && !higgsModelShown(state, model)) throw Error(higgsModelError(state, model));
        if (!qualityOk()) throw qualityError();
        if (state.submitDisabled || state.busy) throw Error('Higgsfield Generate is not available (check credits or the page); nothing was sent.');
        const cost = higgsCost(state.submitText), limit = Number(settings.higgsMaxCredits) || 0;
        if (limit && cost != null && cost > limit) { stopRequested = true; queueStopReason = 'Higgsfield cost above your limit'; pauseMessage = `This prompt costs ${cost} credits on Higgsfield, above your limit of ${limit}. Nothing was sent.${video && state.quality && !/^(480|720)p$/i.test(state.quality) ? ` It is set to ${state.quality}: a lower quality costs less.` : ''}`; throw Error(pauseMessage); }
        if (await higgsShowFeed(tab.id)) {
          state = await waitHiggsPage(tab.id, video, token);
          if (norm(state.text) !== norm(prompt) || state.submitDisabled || state.busy) throw Error('Higgsfield changed while "My generations" opened; nothing was sent.');
        }
        const before = await exec(tab.id, pg_higgs, ['assets'], 'MAIN');
        if (!before?.ok) throw Error('Higgsfield results could not be read; nothing was sent.');
        notices = (await exec(tab.id, pg_higgs, ['notices'], 'MAIN').catch(() => null))?.texts || [];
         
        job = {location: pageUrl, tabId: tab.id, feed: true, kind, baselineIds: (before?.assets || []).map(a => a.id), cost, armedAt: Date.now()};
        await higgsJournal(id, job); assertRunActive(token);
        await flowCdpClick(tab.id, state.submitPoint.x, state.submitPoint.y, true);
        log(`${item.id}: Higgsfield ${kind} request sent${cost != null ? ` (${cost} credits)` : ''}${state.model ? ` · ${state.model}` : ''}${video && state.quality ? ` · ${state.quality}` : ''}; waiting for its card.`);
      } finally {
        await chrome.debugger.sendCommand(target, 'Emulation.setFocusEmulationEnabled', {enabled: false}).catch(() => {});
        if (owns) await chrome.debugger.detach(target).catch(() => {});
      }
    } else log(`${item.id}: resuming the existing Higgsfield request; prompt will not be sent again.`);
    const started = Date.now(); let card = null, creditNotice = '', creditSince = 0, missingSince = 0, reloaded = false;
     
    if (job.assetId && job.src) card = {id: job.assetId, video: job.src, image: job.src};
     
    const cardWait = Date.now() - (job.armedAt || 0) > 600000 ? 30000 : 90000;
    while (!card && Date.now() - started < settings.maxWaitMinutes * 60000) {
      assertRunActive(token);
      const now = await chrome.tabs.get(tab.id).catch(() => null);
      if (!isHiggsTab(now)) throw Error('The Higgsfield tab was closed or left; open higgsfield.ai again and Retry (nothing is resent).');
      await exec(tab.id, pg_higgs, ['show-feed'], 'MAIN').catch(() => null);
      const list = await exec(tab.id, pg_higgs, ['assets', {prompt: String(item.generationText || item.text || '')}], 'MAIN').catch(() => null);
      const own = list?.ok ? higgsOwnedCard(list.assets, job) : null;
      if (own && !job.assetId) { job.assetId = own.id; await higgsJournal(id, job); if (own.extra) log(`${item.id}: Higgsfield made ${own.extra + 1} results; the first is saved.`); }
       
      if (!own && !job.assetId && notices) {
        const found = higgsCreditNotice(await exec(tab.id, pg_higgs, ['notices'], 'MAIN').catch(() => null), notices);
        if (found && !creditNotice) { creditNotice = found; creditSince = Date.now(); }
        if (creditNotice && list?.ok && Date.now() - creditSince > 20000) {
          await higgsJournal(id, null); stopRequested = true; queueStopReason = 'Higgsfield asks for credits or a plan';
          pauseMessage = `Higgsfield asks for more credits or a plan${job.cost != null ? ` (this prompt costs ${job.cost})` : ''}, so nothing was generated. Add credits on Higgsfield, then Retry. Higgsfield says: "${creditNotice.slice(0, 120)}"`;
          throw Error(pauseMessage);
        }
      }
      if (!own && !job.assetId && Date.now() - started > cardWait) {
        item.higgsUnconfirmed = id;
        throw Error('Higgsfield shows no new result for this prompt. Look at My generations and your credits on Higgsfield. If it is not there, press Send again; Retry only waits and does not resend.');
      }
      if (own?.failed) { await higgsJournal(id, null); const why = (own.text || '').replace(/\s*(Learn why|Recreate|Retry|View more|Delete)\b.*$/i, '').slice(0, 120).replace(/[.\s]+$/, '') || own.status; pauseMessage = `Higgsfield did not make this request: ${why}. Retry sends it again; change the prompt or photo if it keeps happening.`; throw Error(pauseMessage); }
      if (own && own.status === 'completed' && (job.kind === 'video' ? own.video : own.image)) { card = own; break; }
       
      if (job.assetId && list?.ok && (!own || own.status === 'completed')) {
        missingSince ||= Date.now();
        if (Date.now() - missingSince > HIGGS_MISSING_MS) {
          if (reloaded && own) throw Error(HIGGS_NO_FILE + '.');
          if (reloaded) throw Error('Higgsfield is not showing this result on the page now. Open My generations, check that the video is there, then Retry (nothing is resent).');
          reloaded = true; missingSince = 0;
           
          if (!queue.some(q => q !== item && q.status === 'running')) { log(`${item.id}: Higgsfield does not show this result; reloading its page once.`); await chrome.tabs.reload(tab.id).catch(() => {}); await sleep(2500); }
        }
      } else missingSince = 0;
      item.detail = job.assetId ? 'Higgsfield is generating this request…' : 'Waiting for Higgsfield to show this request…'; renderQueue(); await sleep(3000);
    }
    if (!card) throw Error('Higgsfield result not ready in time. Retry waits for the same card without resending.');
    item.higgsResult = {assetId: card.id, kind: job.kind};
    if (autoDownloadOff(job.kind, item)) item.detail = 'generated in Higgsfield; automatic download is off';
    else {
      const src = higgsMediaUrl(job.kind === 'video' ? card.video : card.image);
      if (!src) throw Error('Higgsfield result address not found; download it from the page.');
      item.detail = 'downloading the Higgsfield result'; renderQueue();
      const savedSrc = job.src;
      if (!savedSrc) { job.src = src; await higgsJournal(id, job); }
      const bytes = await higgsDownload(tab.id, src, item.id, () => { assertRunActive(token); item.detail = 'Finished on Higgsfield; waiting for its file…'; renderQueue(); }).catch(async e => {
         
        if (savedSrc) { delete job.src; await higgsJournal(id, job); }
        throw e;
      });
      assertRunActive(token);
      if (job.kind === 'video' ? !P().bufferHasMp4Signature(bytes) : !P().bufferHasImageSignature(bytes)) throw Error('Higgsfield download returned invalid media; the result stays on Higgsfield.');
      const ext = job.kind === 'video' ? 'mp4' : guessImageExt(bytes, src);
      const saved = await saveOutput(item, bytes, ext); item.outputName = saved.name; item.detail = `saved ${saved.name} → ${saved.where}`;
    }
    await higgsJournal(id, null); item.status = 'done'; item.progressPercent = 100; log(`${item.id}: done - ${item.detail}`);
  } catch (e) {
    const cancelled = stopRequested || token !== runToken;
    item.status = cancelled && !pauseMessage ? 'pending' : 'error'; item.retryAt = null;
    item.detail = pauseMessage || (cancelled ? 'Paused; the Higgsfield request will be resumed, not resent.' : String(e?.message || e));
    log(`${item.id}: ${/^Higgsfield/.test(item.detail) ? '' : 'Higgsfield '}${item.detail}`);
  } finally { renderQueue(); schedulePersist(); }
}
if (typeof module !== 'undefined') module.exports = {higgsCost, higgsMediaUrl, higgsPageUrl, higgsOwnedCard, higgsCreditNotice, higgsOnPage, higgsSeconds, pg_higgs, isHiggsTab, HIGGS_VIDEO_MODELS, HIGGS_IMAGE_MODELS, higgsModelInfo, higgsModelFor, higgsUrlHasModel, higgsModelShown, HIGGS_QUALITIES, HIGGS_MODEL_QUALITIES, higgsQualityPick, higgsQualityFor};
