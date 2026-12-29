 
 
 
 
(() => {
  const FAST_MS = 5000, IDLE_MS = 60000, QUIET_MS = 10 * 60000;
  let timer = 0, quietUntil = 0, device = {id: ''}, lastLoad = null;
  async function call(path, body) {
    return (window.flowStatusClient || (await import('./lib/story-narration-generate.mjs')).serverClient()).request(path, body);    
  }
   
  const queueSignature = () => JSON.stringify([settings.mode, queue.map(i => i.sourceText ?? i.text)]);
  async function busyReason(ui) {
    if (running || activeRuns.size || (typeof projectImportBusy !== 'undefined' && projectImportBusy)) return 'A queue is already running in the panel. Wait for it to finish.';
    if (globalThis.MobileFlowPilot?.isActive?.()) return 'The mobile background queue is running. Wait for it to finish.';
    return (await ui.mcpFactory?.().catch(() => null))?.status === 'running' ? 'The Story Factory is running. Wait for it to finish.' : '';
  }
   
   
   
   
  const SETTINGS = [
    ['platform', 'platformSelect', 'Engine'], ['mode', '', 'Mode'], ['flowModel', 'flowModel', 'Flow video model'],
    ['flowImageModel', 'flowImageModel', 'Flow image model'], ['aspectRatio', 'aspectRatio', 'Aspect ratio'],
    ['flowDurationSeconds', 'flowDurationSeconds', 'Video length (seconds)'], ['flowOutputCount', 'flowOutputCount', 'Outputs per prompt'],
    ['happywanTier','happywanTier','HappyWan model'], ['happywanResolution','happywanResolution','HappyWan resolution'], ['happywanDuration','happywanDuration','HappyWan length'],
    ['happywanAspectRatio','happywanAspectRatio','HappyWan shape'], ['happywanParallel','happywanParallel','HappyWan parallel jobs'], ['happywanAudio','happywanAudio','HappyWan audio'],
    ['oxlabsVideoModel','oxlabsVideoModel','0xLabs video model'], ['oxlabsAspectRatio','oxlabsAspectRatio','0xLabs shape'], ['oxlabsHappywanDuration','oxlabsHappywanDuration','0xLabs HappyWan length'],
    ['oxlabsHappywanResolution','oxlabsHappywanResolution','0xLabs HappyWan quality'], ['oxlabsResolution','oxlabsResolution','0xLabs Omni quality'], ['oxlabsParallel','oxlabsParallel','0xLabs parallel jobs'],
    ['oxlabsAutoOpenBoard','oxlabsAutoOpenBoard','0xLabs: open the Live Results Grid on Start'],
    ['videoResolution', 'videoResolution', 'Video download resolution'], ['imageDownload', 'imageDownload', 'Image download'],
    ['grokImageQuality', 'grokImageQuality', 'Grok image quality'], ['grokFramePosition', 'grokFramePosition', 'Grok start image'], ['grokIntermediateSeconds', 'grokIntermediateSeconds', 'Intermediate time (seconds)'], ['geminiModel', 'geminiModel', 'Gemini model'],
    ['referenceImageNames', 'referenceImageNames', 'Save images using reference names'], ['renameOutputs', 'renameOutputs', 'Auto change file name'],
    ['autoMatchIngredientImages', 'autoMatchIngredientImages', 'Auto match ingredient images'], ['downloadSubfolder', 'downloadSubfolder', 'Save to folder']];
   
  const shown = el => { const row = el?.closest('.field,.switch-row'); return !!el && !(row && (row.hidden || row.classList.contains('hidden'))); };
  const choices = el => [...el.options].filter(o => !o.hidden && !o.disabled).map(o => ({value: o.value, label: o.textContent.trim()}));
  const modeButtons = () => [...document.querySelectorAll('.mode-btn')].filter(b => !b.hidden && !b.disabled && !b.classList.contains('hidden'));
  const WHOLE_SECONDS = {happywanDuration: '2–45', oxlabsHappywanDuration: '8–45'};
  const oxlabs = () => globalThis.OxLabsEngine || globalThis.window?.OxLabsEngine || (typeof window !== 'undefined' ? window.OxLabsEngine : null);
  function readSetting([key, id, label]) {
    if (key === 'mode') return {key, label, value: settings.mode, valueLabel: MODES[settings.mode]?.label || settings.mode, options: modeButtons().map(b => ({value: b.dataset.mode, label: MODES[b.dataset.mode]?.label || b.dataset.mode}))};
    const el = $(id);
    if (!el) return null;
     
    const board = key === 'oxlabsAutoOpenBoard';
    const out = {key, label, value: board ? el.checked : settings[key], available: board ? settings.platform === 'oxlabs' && !el.disabled : shown(el)};    
    if (el.tagName === 'SELECT') { const list = choices(el); out.valueLabel = list.find(o => o.value === String(settings[key] ?? ''))?.label; if (out.available) out.options = list; }
    else if (el.type === 'checkbox') out.options = 'true or false';
    else if (el.type === 'number') out.format = WHOLE_SECONDS[key] ? WHOLE_SECONDS[key]+' whole seconds':'0–30 seconds, one decimal (0 = middle of the video)';
    else out.format = 'folder name: letters, numbers, spaces, - and _, up to 60 characters';
    return out;
  }
  function getSettings() {
    return JSON.stringify({engine: settings.platform || 'flow', running: !!running, ...(settings.platform === 'oxlabs' && oxlabs()?.rateText ? {rate: oxlabs().rateText(settings)} : {}), settings: SETTINGS.map(readSetting).filter(Boolean)});
  }
  const shownValue = s => s.valueLabel || String(s.value);
  async function setSettings(ui, {changes}) {
    const busy = await busyReason(ui);
    if (busy) throw Error(busy + ' Settings were not changed.');
    const wanted = changes && typeof changes === 'object' ? changes : {};
    const unknown = Object.keys(wanted).filter(k => !SETTINGS.some(s => s[0] === k));
    if (unknown.length) throw Error('These cannot be changed by the AI assistant: ' + unknown.join(', ') + '. Nothing was changed.');
    const done = [], refused = [];
     
    const order = wanted.oxlabsVideoModel === 'omni' ? [SETTINGS[0], ...SETTINGS.filter(s => s[0] === 'oxlabsVideoModel'), ...SETTINGS.slice(1).filter(s => s[0] !== 'oxlabsVideoModel')] : SETTINGS;
    for (const entry of order) {
      const [key, id, label] = entry;
      if (!(key in wanted)) continue;
      const before = readSetting(entry), value = wanted[key];
      let expected = value;
      if (key === 'mode') {
        const button = modeButtons().find(b => b.dataset.mode === value);
        if (!button) { refused.push(label + ': "' + value + '" is not offered on this engine'); continue; }
        button.click();
      } else {
        const el = $(id);
        if (!before?.available || (el.tagName === 'SELECT' && !before.options)) { refused.push(label + ': not used with this engine or mode'); continue; }
        if (el.tagName === 'SELECT') {
          if (!before.options.some(o => o.value === String(value))) { refused.push(label + ': "' + value + '" is not a choice here (choices: ' + before.options.map(o => o.value || '(keep current)').join(', ') + ')'); continue; }
          el.value = String(value);
        } else if (el.type === 'checkbox') {
          if (typeof value !== 'boolean') { refused.push(label + ': use true or false'); continue; }
          el.checked = value;
        } else if (el.type === 'number') {
          const number = typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
          if (!Number.isFinite(number) || number < Number(el.min) || number > Number(el.max)) { refused.push(label + ': enter a number from ' + el.min + ' to ' + el.max); continue; }
          if (WHOLE_SECONDS[key] && !Number.isInteger(number)) { refused.push(label+': use whole seconds'); continue; }
          expected = WHOLE_SECONDS[key]?number:normalizeGrokIntermediateSeconds(number);
          el.value = String(expected);
        } else {
          const folder = String(value ?? '').trim();
          if (!/^[\p{L}\p{N} _-]{1,60}$/u.test(folder)) { refused.push(label + ': use letters, numbers, spaces, - and _ only (up to 60)'); continue; }
          el.value = folder;
          expected = folder;
        }
        el.dispatchEvent(new Event('change', {bubbles: true}));
        collectSettingsFromForm(); renderMode();    
      }
      const after = readSetting(entry);
      if (String(after.value) !== String(expected)) { refused.push(label + ': the panel kept ' + shownValue(after)); continue; }
      if (String(before.value) !== String(after.value)) done.push(label + ' ' + shownValue(before) + ' → ' + shownValue(after));
    }
    renderImages();
    await persistState();
    if (done.length) log('AI assistant changed: ' + done.join('; ') + '.');
    return (done.length ? 'Changed: ' + done.join('; ') + '.' : 'Nothing needed changing.') + (refused.length ? ' Not changed: ' + refused.join('; ') + '.' : '');
  }
  async function loadPrompts(ui, id, {mode, prompts, replace, durations}) {
    const busy = await busyReason(ui);
    if (busy) throw Error(busy);
    const label = MODES[mode]?.label;
    if (!label || sanitizeSettings({...settings, mode}).mode !== mode) throw Error((label || 'This mode') + ' is not available on the engine chosen in the panel.');
    if (settings.platform === 'oxlabs' && MODES[mode].resultKind !== 'video' && ['happywan', 'happywan-prime'].includes(settings.oxlabsVideoModel))
      throw Error('HappyWan makes videos only. For images on 0xLabs, choose Omni as the Video model in the panel. Nothing was loaded.');
     
    const lengths = Array.isArray(durations) && durations.length ? durations.map(Number) : null;
    if (lengths) {
      if (MODES[mode].resultKind !== 'video') throw Error('Lengths are only for video prompts. Nothing was loaded.');
      if (lengths.length !== prompts.length) throw Error('Give one length per prompt (' + prompts.length + '), or none. Nothing was loaded.');
      if (settings.platform === 'oxlabs' && !/^happywan/.test(settings.oxlabsVideoModel || '')) throw Error('Omni on 0xLabs chooses its own length (10 seconds). Leave the lengths out, or set oxlabsVideoModel to happywan. Nothing was loaded.');
      const offered = settings.platform==='oxlabs'?flowDurationChoices('oxlabs', settings.oxlabsVideoModel):settings.platform==='happywan'?Array.from({length:44},(_,i)=>i+2):flowDurationChoices(settings.platform || 'flow', settings.flowModel);
      const bad = lengths.findIndex(n => !offered.includes(n));
      if (bad >= 0) throw Error('Prompt ' + (bad + 1) + ': ' + lengths[bad] + 's is not offered for ' + ((settings.platform === 'oxlabs' ? 'HappyWan on 0xLabs' : settings.flowModel) || 'this model') + ' (lengths: ' + offered.join(', ') + 's). Nothing was loaded.');
    }
    const unfinished = queue.filter(i => ['pending', 'error'].includes(i.status)).length;
    if (unfinished && !replace) throw Error('The panel queue still has ' + unfinished + ' unfinished prompt(s). Ask the user if they can be replaced, then send again with replace=true. Nothing was loaded.');
    settings.mode = mode;
    renderMode();
    $('promptText').value = prompts.join('\n\n');
    sheetPrompts = [];
    const count = applyPromptsToQueue(null);
    if (lengths && count === prompts.length) queue.forEach((item, i) => { item.videoMode = lengths[i] + 's'; });
    if (lengths) oxlabs()?.paintRates?.();    
    renderImages();
    await persistState();
    if (count !== prompts.length) throw Error('Only ' + count + ' of ' + prompts.length + ' prompts could be loaded. Check them in the panel.');
    lastLoad = {id: id.slice(0, 8), signature: queueSignature()};
    queue.forEach(item => { item.mcpLoadId = lastLoad.id; item.mcpMode = mode; });    
    const lengthText = lengths ? ' with lengths ' + lengths.map(n => n + 's').join(', ') : '';
    log('AI assistant loaded ' + count + ' prompt(s) as ' + label + lengthText + '.');
    const paidRun = (settings.platform || 'flow') === 'happywan' ? happyWanRunSize() : settings.platform === 'oxlabs' ? oxlabsRunCost() : '';
    return 'Loaded ' + count + ' prompt(s) as ' + label + lengthText + '. Nothing has started. Load id: ' + lastLoad.id + '.' + (MODES[mode].needsImages ? ' The panel has ' + images.length + ' image(s) for them.' : '') + (paidRun ? ' ' + paidRun : '');
  }
   
   
   
  const happyProvider = () => (globalThis.HappyWanEngine || globalThis.window?.HappyWanEngine || (typeof window!=='undefined' && window.HappyWanEngine))?.providerName?.() || 'OPENF';
  const START_ENGINES = {flow: 'Flow', chatgpt: 'ChatGPT', oxlabs: '0xLabs Cloud', get happywan(){return 'HappyWan ('+happyProvider()+')';}};
  function oxlabsRunCost() {
    const cost = oxlabs()?.runCost?.(queue, settings);
    return cost ? '0xLabs cost: ' + cost + ', paid from the user\'s 0xLabs account.' : '';
  }
  function happyWanRunSize() {
    const hw = globalThis.HappyWanEngine || globalThis.window?.HappyWanEngine || (typeof window !== 'undefined' ? window.HappyWanEngine : null);
    if (!hw?.resolveDurationForItem || !hw.confirmRun) return '';
     
    const waiting = queue.filter(i => (!i.status || i.status === 'pending') && !i.groupParent && !i.happywanRequest);
    const seconds = waiting.reduce((sum, item) => sum + hw.resolveDurationForItem(item, settings), 0);
    return 'HappyWan run: ' + waiting.length + ' clip(s), ' + seconds + ' seconds in total, paid from the user\'s ' + happyProvider() + ' account.';
  }
  async function startLoaded(ui, {loadId}) {
    if (lastLoad?.id !== loadId) throw Error('That is not the latest load in the panel. Load the prompts again, or press Start in the panel.');
    const busy = await busyReason(ui);
    if (busy) throw Error(busy);
    const engine = settings.platform || 'flow';
    if (!START_ENGINES[engine]) throw Error('The AI assistant can start Flow, ChatGPT, HappyWan and 0xLabs runs only. Press Start in the panel for this engine.');
    if (queueSignature() !== lastLoad.signature) throw Error('The queue changed after it was loaded. Press Start in the panel, or load the prompts again.');
    let costNote = '';
    if (engine === 'happywan') {
      const size = happyWanRunSize();
      if (!size) throw Error('HappyWan is not ready in this panel. Press Start in the panel.');
      costNote = ' ' + size;
    }
    if (engine === 'oxlabs') { const cost = oxlabsRunCost(); costNote = cost ? ' ' + cost : ''; }
    const waiting = queue.filter(i => (!i.status || i.status === 'pending') && !i.groupParent).length;
    await startQueue({confirmed: true});
    if (!running) {
      const blocked = runPreflight().filter(x => x.level === 'error').map(x => x.message).join(' ');
      const status = $('applyStatus').textContent;
      throw Error(blocked || (/queued/.test(status) ? 'The panel did not start. Press Start in the panel to see why.' : status));
    }
     
    return 'Started ' + waiting + ' prompt(s) on ' + START_ENGINES[engine] + '.' + costNote + ' Progress is in get_status.';
  }
   
  async function stopRun(ui) {
    if ((await ui.mcpFactory?.().catch(() => null))?.status === 'running') throw Error('The Story Factory is running. Use stop_story_factory.');
    if (!running) return 'No queue is running in the panel.';
    stopQueue();
    for (let i = 0; i < 40 && (running || activeRuns.size); i++) await new Promise(r => setTimeout(r, 500));
    log('AI assistant stopped the queue.');
    const count = s => queue.filter(i => i.status === s).length;
    return (running || activeRuns.size ? 'Stopping: the panel is still closing the last prompt. Check get_status before changing settings.' : 'Stopped.') +
      ' ' + count('done') + ' done, ' + count('pending') + ' waiting, ' + count('error') + ' failed.' +
      (lastLoad && count('pending') ? ' start_queue with load id ' + lastLoad.id + ' continues.' : '');
  }
   
   
   
  const kindOf = item => item.builderImageId ? 'image' : item.builderSceneId || item.manualSceneId ? 'video' : MODES[item.mcpMode || settings.mode]?.resultKind || '';
  const STATUS_WORD = {pending: 'waiting', running: 'running', error: 'failed', done: 'done', skipped: 'skipped', combined: 'combined'};
  function listOutputs({status = 'all', projectId = '', offset = 0, limit = 50} = {}) {
    const short = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
    const part = id => { const m = /^(scene|asset)_0*(\d+)$/.exec(String(id || '')); return m ? (m[1] === 'scene' ? 'scene ' : 'ingredient ') + Number(m[2]) : ''; };
    const rows = queue.map((item, i) => {
      const word = item.status === 'pending' && (item.inProgress || activeRuns.has?.(item.id)) ? 'running' : STATUS_WORD[item.status] || short(item.status, 20) || 'waiting';
      const project = String(item.builderProjectId || item.manualProjectId || '').slice(0, 8);
      const sheet = Array.isArray(item.builderSheetIds) && item.builderSheetIds.length > 1 ? item.builderSheetIds.map(part).filter(Boolean) : [];
      const where = sheet.length ? sheet[0] + ' to ' + sheet.at(-1).replace(/^\D+/, '') : part(item.builderImageId) || part(item.builderSceneId || item.manualSceneId) || (item.builderImageId === 'cover' ? 'cover' : '');
      const kind = kindOf(item);
      return {n: i + 1, word, project, where, kind, item};
    }).filter(r => (!projectId || r.project === projectId) && (status === 'all' || status === r.word || (status === 'unfinished' && ['waiting', 'running'].includes(r.word))));
    const start = Math.max(0, Math.floor(Number(offset) || 0)), size = Math.min(50, Math.max(1, Math.floor(Number(limit) || 50)));
    const page = rows.slice(start, start + size);
    if (!page.length) return queue.length ? 'No prompts match' + (projectId ? ' project ' + projectId : '') + (status !== 'all' ? ' with status ' + status : '') + (start ? ' from ' + (start + 1) : '') + '. The queue has ' + queue.length + ' prompt(s).' : 'The panel queue is empty.';
    const loads = [...new Set(queue.map(i => i.mcpLoadId).filter(Boolean))];
     
    const lines = [];
    let used = 400;
    for (const r of page) {
      const it = r.item, head = r.n + '. ' + (r.project ? 'project ' + r.project + (r.where ? ' ' + r.where : '') + ' ' : '') + (r.kind || 'prompt') + ': ' + r.word;
      let line = head;
      if (r.word === 'done') {
        const extra = (Array.isArray(it.extraOutputs) ? it.extraOutputs : []).map(x => short(typeof x === 'string' ? x : x?.name, 120)).filter(Boolean);
        line += (it.outputName ? ', file ' + short(it.outputName, 160) + (it.savedWhere ? ' in ' + short(it.savedWhere, 120) : '') : ', no file name recorded (saved in the project only)') + (extra.length ? '; more outputs: ' + extra.slice(0, 4).join(', ') + (extra.length > 4 ? ' and ' + (extra.length - 4) + ' more' : '') : '');
      } else if (r.word === 'failed' || r.word === 'waiting') {
        const reason = globalThis.QueueReasons?.queueReason?.(it);
        line += (reason && reason !== r.word ? ' (' + reason + ')' : '') + ((r.word === 'failed' || (reason && r.word === 'waiting')) && it.detail ? ': ' + short(it.detail, 160) : '');
      }
      if (lines.length && used + line.length + 1 > 11000) break;
      lines.push(line); used += line.length + 1;
    }
    const next = start + lines.length;
    lines.unshift('Panel queue: ' + queue.length + ' prompt(s)' + (loads.length ? ', from load ' + loads.join(', ') : '') + '. Showing ' + (start + 1) + '–' + next + ' of ' + rows.length + ' match(es). Prompt numbers follow the order the prompts were loaded.');
    if (next < rows.length) lines.push('More: call list_outputs again with offset ' + next + '.');
    return lines.join('\n');
  }
   
   
  const recent = new Map(), RECENT_MAX = 40, RECENT_BYTES = 300 * 1024 * 1024, MIME = {png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp'};
  function outputSaved(item, buf, ext) {
    ext = String(ext || '').toLowerCase().replace('jpeg', 'jpg');
    if (!MIME[ext] || !item?.id || !(buf?.byteLength > 0) || buf.byteLength > 25 * 1024 * 1024) return;
    const key = item.id + (item.outputSuffix || '');
    recent.delete(key);
    recent.set(key, {bytes: new Uint8Array(buf.slice(0)), ext, text: item.text});
    let total = 0;
    for (const x of recent.values()) total += x.bytes.byteLength;
    for (const k of [...recent.keys()]) {
      if (recent.size <= RECENT_MAX && total <= RECENT_BYTES) break;
      total -= recent.get(k).bytes.byteLength; recent.delete(k);
    }
  }
  const toDataUrl = (bytes, type) => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return 'data:' + type + ';base64,' + btoa(s);
  };
  async function pictureOf(item) {
    const kept = recent.get(item.id);
    if (kept && kept.text === item.text) return kept;
     
    if (typeof outputDir !== 'undefined' && outputDir && item.outputName) {
      try {
        const file = await (await outputDir.getFileHandle(item.outputName)).getFile(), ext = String(item.outputName.split('.').pop()).toLowerCase().replace('jpeg', 'jpg');
        if (MIME[ext]) return {bytes: new Uint8Array(await file.arrayBuffer()), ext};
      } catch {   }
    }
    return null;
  }
  async function useOutputs(ui, {prompts = [], names = [], replace = false}) {
    const busy = await busyReason(ui);
    if (busy) throw Error(busy);
    const picked = [], skipped = [];
    for (const [i, n] of prompts.entries()) {
      const item = queue[n - 1];
      if (!item) { skipped.push('prompt ' + n + ' is not in the queue'); continue; }
      if (kindOf(item) !== 'image') { skipped.push('prompt ' + n + ' is not a picture'); continue; }
      if (item.status !== 'done') { skipped.push('prompt ' + n + ' is not finished'); continue; }
      const pic = await pictureOf(item);
      if (!pic) { skipped.push('the picture of prompt ' + n + ' is no longer in this panel (made before it was reopened, or more than 40 pictures ago): the user can add it by hand'); continue; }
      const stem = String(names[i] || String(item.outputName || '').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') || 'prompt_' + n).replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'prompt_' + n;
      picked.push({n, image: {name: stem + '.' + pic.ext, type: MIME[pic.ext], size: pic.bytes.byteLength, lastModified: Date.now(), dataUrl: toDataUrl(pic.bytes, MIME[pic.ext])}});
    }
    if (!picked.length) throw Error('No pictures were added: ' + skipped.join('; ') + '.');
    const twice = picked.find((p, i) => picked.findIndex(q => q.image.name.toLowerCase() === p.image.name.toLowerCase()) !== i);
    if (twice) throw Error('Two pictures would both be named ' + twice.image.name + '. Give each a different name. Nothing was added.');
    if (replace) images.splice(0, images.length);
    for (const {image} of picked) { const at = images.findIndex(x => x.name.toLowerCase() === image.name.toLowerCase()); if (at >= 0) images.splice(at, 1); }
    images.push(...picked.map(p => p.image));
    renderImages();
    await persistState();
    log('AI assistant added ' + picked.length + ' picture(s) from the queue to the Images card.');
    const order = images.map(x => x.name);
    return ('Added ' + picked.length + ' picture(s): ' + picked.map(p => 'prompt ' + p.n + ' as ' + p.image.name).join(', ') + '. The Images card now has ' + order.length + ' in this order: ' + order.join(', ') + '.' + (skipped.length ? ' Not added: ' + skipped.join('; ') + '.' : '')).slice(0, 1500);
  }
  const imageLimit = 8 * 1024 * 1024;
  function publicImageUrl(value) {
    let url;
    try { url = new URL(value); } catch { return null; }
    const host = url.hostname.replace(/\.+$/, '');
     
    if (url.protocol !== 'https:' || !url.href.startsWith(url.origin + '/') || !host.includes('.') ||
        /(^|\.)(localhost|local|internal|lan|home|home\.arpa)$/.test(host)) return null;
     
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      const [a, b] = host.split('.').map(Number);
      if ([0, 10, 127].includes(a) || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
          (a === 192 && (b === 168 || b === 0)) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && [18, 19].includes(b))) return null;
    }
    return url.href;
  }
  async function downloadPicture(value) {
    const url = publicImageUrl(value);
    if (!url) throw Error('use a public HTTPS link');
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15000);
    let oversized = false;
    try {
      const response = await fetch(url, {credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
        targetAddressSpace: 'public', signal: controller.signal});
      if (!response.ok) throw Error();
      oversized = Number(response.headers.get('content-length')) > imageLimit;
      if (oversized) throw Error();
      const reader = response.body.getReader(), chunks = [];
      let size = 0;
      for (;;) {
        const {done, value} = await reader.read();
        if (done) break;
        size += value.length;
        if (size > imageLimit) { oversized = true; throw Error(); }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      return bytes;
    } catch {
      controller.abort();
      throw Error(oversized ? 'over 8 MB' : 'could not read link; try a direct link or base64');
    } finally { clearTimeout(timer); }
  }
  function base64Picture(data) {
    if (typeof data !== 'string' || !data) throw Error('invalid base64');
    if (data.length > 4 * Math.ceil(imageLimit / 3)) throw Error('over 8 MB');
    let raw;
    try { raw = atob(data); } catch { throw Error('invalid base64'); }
    if (raw.length > imageLimit) throw Error('over 8 MB');
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes;
  }
  async function inputPicture(p) {
    if (p.error) throw Error(p.error);
    const stem = p.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 80).replace(/^[. ]+|[. ]+$/g, '');
    if (!stem) throw Error('invalid name');
    const bytes = p.url !== undefined ? await downloadPicture(p.url) : base64Picture(p.data);
    const header = String.fromCharCode(...bytes.subarray(0, 16));
    const ext = header.startsWith('\x89PNG\r\n\x1a\n') ? 'png' : header.startsWith('\xff\xd8\xff') ? 'jpg' :
      /^RIFF[\s\S]{4}WEBPVP8[ LX]/.test(header) ? 'webp' : '';
    if (!ext) throw Error('expected PNG, JPEG or WebP');
    const type = MIME[ext];
    try { (await createImageBitmap(new Blob([bytes], {type}))).close(); }
    catch { throw Error('invalid picture'); }
    return {name: stem + '.' + ext, type, size: bytes.length, lastModified: Date.now(), dataUrl: toDataUrl(bytes, type)};
  }
  async function addPictures(ui, {images: inputs, replace}) {
    const busy = await busyReason(ui);
    if (busy) throw Error(busy);
    const original = images.slice(), picked = [], skipped = [];
    for (const [i, input] of inputs.entries()) {
      try {
        const picture = await inputPicture(input);
        if (picked.some(x => x.name.toLowerCase() === picture.name.toLowerCase())) throw Error('duplicate name');
        picked.push(picture);
      } catch (e) { skipped.push('picture ' + (i + 1) + ': ' + e.message); }
    }
    if (!picked.length) throw Error('No pictures were added: ' + skipped.join('; '));
    const nowBusy = await busyReason(ui);
    if (nowBusy) throw Error(nowBusy);
    if (images.length !== original.length || original.some((x, i) => images[i] !== x)) throw Error('Images changed while loading. Try again.');
    await applyMcpImages(picked, replace === true);
    return 'Added ' + picked.length + ' picture(s).' + (skipped.length ? ' Not added: ' + skipped.join('; ') + '.' : '') +
      ' Images card order: ' + images.map(x => x.name).join(', ');
  }
  async function run(c) {
    const ui = window.FlowBuilderUI;
    if (!ui?.mcpStartFactory) throw Error('AI Story is still loading. Try again in a moment.');
    if (c.type === 'start-factory') return ui.mcpStartFactory(c.args || {});
    if (c.type === 'stop-factory') return ui.mcpStopFactory();
    if (c.type === 'load-prompts') return loadPrompts(ui, c.id, c.args || {});
    if (c.type === 'start-queue') return startLoaded(ui, c.args || {});
    if (c.type === 'stop-queue') return stopRun(ui);
    if (c.type === 'save-project') return ui.mcpSaveProject(c.args || {});
    if (c.type === 'run-project') return ui.mcpRunProject(c.args || {});
    if (c.type === 'get-settings') return getSettings();
    if (c.type === 'set-settings') return setSettings(ui, c.args || {});
    if (c.type === 'list-outputs') return listOutputs(c.args || {});
    if (c.type === 'use-outputs') return useOutputs(ui, c.args || {});
    if (c.type === 'add-images') return addPictures(ui, c.args || {});
    throw Error('Unknown command.');
  }
  async function poll() {
    clearTimeout(timer); timer = 0;
    let next = IDLE_MS;
    try {
      const r = await chrome.storage.local.get(['mcpBridgeOn', 'flowStatusDevice']);
      if (r.mcpBridgeOn && Date.now() >= quietUntil) {
        device = {id: r.flowStatusDevice || ''};
        const ui = window.FlowBuilderUI, q = typeof queue !== 'undefined' && Array.isArray(queue) ? queue : [];
        const answer = await call('/mcp/poll', {device, ...(ui?.mcpSnapshot?.() || {}), factory: await ui?.mcpFactory?.().catch(() => null) || null,
          queue: {running: typeof running !== 'undefined' && !!running, done: q.filter(i => i.status === 'done').length, errors: q.filter(i => i.status === 'error').length, total: q.length,
            reasons: globalThis.QueueReasons?.queueReasonCounts(q) || {}}});
        if (answer?.hasKey === false) await chrome.storage.local.set({mcpBridgeOn: false});
        else next = FAST_MS;
        for (const c of answer?.commands || []) {
          let done;
          try { done = {ok: true, message: String(await run(c) || 'Done.')}; } catch (e) { done = {ok: false, error: e.message || String(e)}; }
          await call('/mcp/done', {device, id: c.id, ...done}).catch(() => {});
        }
      }
    } catch (e) {
      if ([401, 403, 404, 503].includes(e.status) || e.code === 'NO_SERVER') quietUntil = Date.now() + QUIET_MS;
    }
    timer = setTimeout(poll, next);
  }
   
  const chip = typeof document !== 'undefined' ? document.getElementById('mcpChip') : null;
  const showChip = on => chip?.setAttribute('aria-pressed', String(!!on));
  if (chip) {
    chrome.storage.local.get('mcpBridgeOn').then(r => showChip(r.mcpBridgeOn)).catch(() => {});
    chip.addEventListener('click', async () => {
      await chrome.storage.local.set({studioSettingsOpenTab: 'mcp'});
      chrome.runtime.sendMessage({type: 'studio-open-settings'}).catch(() => {});
    });
  }
   
  chrome.storage.onChanged?.addListener((changes, area) => { if (area === 'local' && changes.mcpBridgeOn) { showChip(changes.mcpBridgeOn.newValue); quietUntil = 0; clearTimeout(timer); timer = setTimeout(poll, 500); } });
   
  window.flowMcpBridge = {poll, run, outputSaved, setSettings: changes => setSettings(window.FlowBuilderUI || {}, {changes})};
  timer = setTimeout(poll, 3000);
})();
