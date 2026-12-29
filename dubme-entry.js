 
 
function pg_dubmeChat(action, options = {}) {
   
  options = options || {};
  if (location.protocol !== 'https:' || !(location.hostname === 'muse.ai' || location.hostname.endsWith('.muse.ai'))) {
    return {ok: false};
  }
  const visible = el => {
    const box = el.getBoundingClientRect(), style = getComputedStyle(el);
    return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const clean = value => String(value || '').trim();
  const compact = value => clean(value).replace(/\s+/g, ' ');
  const editor = [...document.querySelectorAll('textarea[aria-label="Message"],[contenteditable="true"][aria-label="Message"]')].find(visible);
  const composer = editor?.closest('[data-hatch-composer-chrome]');
  const log = document.querySelector('[role="log"][aria-label="Chat messages"]');
   
  const busy = [...(composer?.querySelectorAll('[role="progressbar"],[aria-busy="true"],button[aria-label="Stop"],button[data-pel-click="chat_stop_response"]') || [])].some(visible)
    || [...(log?.querySelectorAll('[data-testid="hatch-chat-typing-indicator"]') || [])].some(visible);
  const text = compact(editor?.value ?? editor?.textContent);
  const button = [...(composer?.querySelectorAll('button') || [])]
    .find(el => visible(el) && /^send$/i.test(el.getAttribute('aria-label') || ''));
   
  const nameOf = el => [el.getAttribute('download'), el.getAttribute('data-file-name'),
    el.getAttribute('data-filename'), el.getAttribute('title'), el.getAttribute('aria-label'),
    el.getAttribute('alt'), el.textContent].map(v => /(?:^|\s)([^\s\/\\]+\.(?:mp4|json))$/i.exec(clean(v))?.[1]).find(Boolean);
  const pathName = url => {
    try { return decodeURIComponent(new URL(url).pathname.split('/').pop()); } catch { return ''; }
  };

  if (action === 'messages') {
    const messages = [...(log?.querySelectorAll('[data-message-item][data-message-id][data-message-role]') || [])].map(el => {
      const files = [];
      for (const anchor of el.querySelectorAll('a[href]')) {
        const url = anchor.href, name = nameOf(anchor) || pathName(url);
        if (/\.(mp4|json)$/i.test(name)) files.push({name, url});
      }
      for (const wrapper of el.querySelectorAll('[data-hatch-video-wrapper]')) {
        const video = wrapper.querySelector('video');
        const url = wrapper.getAttribute('data-hatch-video-src') || video?.currentSrc || video?.src;
        if (!url) continue;
        const name = nameOf(wrapper) || (video && nameOf(video)) || pathName(url);
        if (/\.mp4$/i.test(name)) files.push({name, url});
      }
      const lines = clean(el.innerText || el.textContent).split(/\r?\n/);
       
      const labels = new Set(files.map(file => file.name));
      const statusIndex = lines.findLastIndex(line => line.trimStart().startsWith('DUBME-STATUS:'));
      if (statusIndex >= 0 && lines.slice(statusIndex + 1).every(line => {
        const value = line.trim();
        return !value || labels.has(value) || [...labels].some(name => value === 'Download ' + name);
      })) lines.splice(statusIndex + 1);
      return {id: el.getAttribute('data-message-id'), role: el.getAttribute('data-message-role'),
        text: lines.join('\n'), files, busy: el.getAttribute('aria-busy') === 'true'};
    });
     
     
    const pill = [...document.querySelectorAll('[data-pel-impression="status_limit_reached_impression"]')].find(visible);
     
     
    return {ok: !!log || !!(editor && composer), busy, messages, activity: compact(pill?.textContent).slice(0, 80)};
  }

   
  const key = '__oxflowDubmeUpload';
  if (action === 'clear-upload') {
    if (globalThis[key]?.job === options.job) delete globalThis[key];
    return {ok: true};
  }
  if (!editor || !composer) return {ok: false};
  if (action === 'begin-upload') {
    if (text || busy || composer.querySelector('input[type="file"]')?.files?.length) return {ok: false};
    globalThis[key] = {job: options.job, files: options.files.map(file => ({...file, parts: [], length: 0}))};
    return {ok: true};
  }
  if (action === 'upload-chunk') {
    const upload = globalThis[key];
    const file = upload?.job === options.job && upload.files[options.index];
    if (!file || file.length !== options.offset) return {ok: false};
    const bytes = Uint8Array.from(atob(options.data), character => character.charCodeAt(0));
    if (file.length + bytes.length > file.size) return {ok: false};
    file.parts.push(bytes);
    file.length += bytes.length;
    return {ok: true};
  }
  if (action === 'attach') {
    const upload = globalThis[key];
    const input = composer.querySelector('input[type="file"]');
    if (upload?.job !== options.job || !input || !input.multiple || input.files.length
        || text || busy || upload.files.some(file => file.length !== file.size)) return {ok: false};
    const transfer = new DataTransfer();
    for (const file of upload.files) transfer.items.add(new File(file.parts, file.name, {type: file.type}));
    delete globalThis[key];
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', {bubbles: true}));
    return {ok: true};
  }

  const names = options.names || [];
  const shown = new Set();
  const chips = composer.querySelectorAll('[data-file-name],[data-filename],[title],[aria-label],img[alt],span');
  for (const el of chips) {
    if (!visible(el)) continue;
    const labels = [el.getAttribute('data-file-name'), el.getAttribute('data-filename'),
      el.getAttribute('title'), el.getAttribute('aria-label'), el.getAttribute('alt'),
      el.childElementCount ? '' : el.textContent].map(clean);
    for (const label of labels) {
      if (names.includes(label)) shown.add(label);
       
      if (label.startsWith('Remove ') && /\.[a-z0-9]{2,5}$/i.test(label.slice(7))) shown.add(label.slice(7));
      if (/\.(zip|mp4|mov|webm)$/i.test(label) &&
          (el.getAttribute('data-file-name') === label || el.getAttribute('data-filename') === label)) shown.add(label);
    }
  }
   
  const removers = [...composer.querySelectorAll('button[aria-label^="Remove"]')].filter(visible).length;
  const ready = names.every(name => shown.has(name)) && [...shown].every(name => names.includes(name))
    && (!removers || removers === names.length);
  if (action === 'composer') return {ok: true, text, busy, ready, hasFiles: !!composer.querySelector('input[type="file"]')?.files.length};
  if (action === 'send-point') {
    if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true'
        || busy || !ready || text !== compact(options.prompt) || (!names.length && shown.size)) return {ok: false};
    const rect = button.getBoundingClientRect(), x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    return button.contains(hit) ? {ok: true, x, y} : {ok: false};
  }
  return {ok: false};
}

(() => {
  const STORE = 'oxDubmeJobsV1', JOURNAL_LOCK = 'ox-dubme-journal';
  const SKILL = 'dubme/oxflow-autodub.zip', SKILL_NAME = 'oxflow-autodub.zip';
  const NEW_THREAD = 'https://muse.ai/thread/new';
  const LIMIT = 200 * 1024 * 1024, TIMEOUT = 25 * 60_000, CHUNK = 768 * 1024;
  const LANGUAGES = new Set('ar bn zh nl en fr de he hi id it ja kn ko ms mr pl pt es tl ta te th tr vi'.split(' '));
  const MIME = {mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm'};
  const FINISHED = new Set(['done', 'error', 'cancelled']);
  const PROGRESS = {opening: 5, uploading: 15, working: 25, installing: 32, analyzing: 45,
    voicing: 62, rendering: 80, downloading: 92, done: 100};
  const listeners = new Set(), runners = new Map(), previews = new Map();
  let journal = {}, writing = Promise.resolve(), opening, starting = false;
  const wait = milliseconds => sleep(milliseconds);
  const fail = message => { throw new Error(message); };
  const clean = (value, n = 240) => typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, n) : '';
  const norm = value => String(value || '').replace(/\s+/g, ' ').trim();

  function publicJob(job) {
    if (!job) return null;
    const {id, name, language, state, step, lines, changed, error, files, createdAt, updatedAt, threadUrl} = job;
    const result = {id, jobId: id, name, language, state, step, lines, changed, error, files, createdAt, updatedAt,
      threadUrl, progress: PROGRESS[state] ?? 0, previewUrl: previews.get(id)?.url || ''};
    return JSON.parse(JSON.stringify(result));
  }
  function notify(job) {
    for (const fn of listeners) {
      try { fn(publicJob(job)); } catch {   }
    }
  }
  const read = async () => (await chrome.storage.local.get(STORE))[STORE] || {};
  const ready = read().then(all => { journal = all; }).catch(() => {});
  chrome.storage.onChanged?.addListener((changes, area) => {
    if (area !== 'local' || !changes[STORE]?.newValue) return;
    const previous = journal;
    journal = changes[STORE].newValue;
    for (const job of Object.values(journal)) {
      if (JSON.stringify(previous[job.id]) !== JSON.stringify(job)) notify(job);
    }
  });

  function journalTurn(fn) {
    if (globalThis.navigator?.locks) return navigator.locks.request(JOURNAL_LOCK, fn);
    const next = writing.then(fn, fn);
    writing = next.catch(() => {});
    return next;
  }
  function update(id, changes, {newJob = false} = {}) {
    return journalTurn(async () => {
      const current = await read();
      const existing = current[id];
      if (newJob && Object.values(current).some(job => !FINISHED.has(job.state))) {
        fail('Finish or cancel the running DUBME job first.');
      }
      if (!newJob && (!existing || FINISHED.has(existing.state))) return existing;
      const job = {...existing, ...changes, id, updatedAt: Date.now()};
      current[id] = job;
       
      const finished = Object.values(current).filter(entry => FINISHED.has(entry.state))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      for (const entry of finished.slice(30)) delete current[entry.id];
      await chrome.storage.local.set({[STORE]: current});
      const changed = JSON.stringify(journal[id]) !== JSON.stringify(job);
      journal = current;
      if (changed) notify(job);
      return job;
    });
  }

  function threadLocation(url) {
    if (!isMuseTab({url})) return '';
    const {origin, pathname} = new URL(url);
    return /^\/(?:thread|chat)\/[a-zA-Z0-9_-]+\/?$/.test(pathname) && !/\/new\/?$/.test(pathname)
      ? origin + pathname.replace(/\/$/, '') : '';
  }
  const isNewThread = url => isMuseTab({url}) && new URL(url).pathname.replace(/\/$/, '') === '/thread/new';
  function attachmentUrl(url, thread) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) return parsed.href;
      if (parsed.protocol === 'blob:' && parsed.origin === new URL(thread).origin) return parsed.href;
    } catch {   }
    return '';
  }
  function matchFiles(files, reply, thread) {
    if (!Array.isArray(files) || files.length < 2 || files.length > 3 || new Set(files).size !== files.length
        || files.some(name => typeof name !== 'string' || !name || /[/\\\x00-\x1f]/.test(name))) {
      fail('Muse did not list the two dubbed MP4s. Check its final reply.');
    }
    const clips = files.filter(name => /\.mp4$/i.test(name));
    const report = files.filter(name => /\.json$/i.test(name));
    if (clips.length !== 2 || report.length > 1 || clips.length + report.length !== files.length) {
      fail('Muse did not list the expected MP4s. Check its final reply.');
    }
    const light = clips.find(name => /[-_. ]light\.mp4$/i.test(name)) || clips[1];
    const ordered = [['hq', clips.find(name => name !== light)], ['light', light], ['report', report[0]]];
    const results = ordered.map(([kind, name]) => {
      const urls = [...new Set((reply.files || []).filter(file => file.name === name)
        .map(file => attachmentUrl(file.url, thread)).filter(Boolean))];
      if (urls.length > 1) fail('Muse showed more than one attachment with the same result name.');
      return urls.length ? {kind, name, url: urls[0]} : null;
    });
     
     
    if (!results[0] || !results[1]) return null;
    return results.filter(Boolean);
  }

  function repliesFor(job, messages) {
    const expected = [job.prompt, ...(job.nudges || []).map(item => item.prompt)];
    const turns = messages.map((message, index) => ({message, index}))
      .filter(({message}) => message.role === 'user' && !job.baseline.includes(message.id));
    let last = -1;
    for (const [i, {message, index}] of turns.entries()) {
      if (!expected[i] || !norm(message.text).includes(norm(expected[i]))
          || (i === 0 && job.anchorId && job.anchorId !== message.id)) {
        fail('Another message changed this Muse thread. No result was taken from it.');
      }
      last = index;
    }
    return {anchor: turns[0]?.message.id, replies: turns.length === expected.length
      ? messages.slice(last + 1).filter(message => message.role === 'assistant') : []};
  }

  function validInput(input) {
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    const ext = name.split('.').pop().toLowerCase();
    if (name.length > 180 || /[/\\\x00-\x1f]/.test(name) || !/\.(mp4|mov|webm)$/i.test(name)) {
      fail('Choose an MP4, MOV, or WebM video.');
    }
    if (Object.prototype.toString.call(input.bytes) !== '[object ArrayBuffer]' ||
        !input.bytes.byteLength || input.bytes.byteLength > LIMIT) {
      fail('Choose a video no larger than 200 MB.');
    }
    const language = typeof input.language === 'string' ? input.language.trim().toLowerCase() : '';
    if (!LANGUAGES.has(language)) fail('Choose a supported DUBME language.');
    return {name, type: MIME[ext], language, bytes: input.bytes};
  }
  function checkDuration({bytes, type}) {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      const url = URL.createObjectURL(new Blob([bytes], {type}));
      const finish = error => {
        clearTimeout(timer);
        video.onloadedmetadata = video.onerror = null;
        video.removeAttribute('src');
        URL.revokeObjectURL(url);
        if (error) reject(new Error(error));
        else resolve();
      };
      const timer = setTimeout(() => finish('Could not read the video duration.'), 12_000);
      video.preload = 'metadata';
      video.onloadedmetadata = () => finish(!Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 180
        ? 'Choose a video at most 3 minutes long.' : '');
      video.onerror = () => finish('Could not read this video. Use a playable MP4, MOV, or WebM.');
      video.src = url;
    });
  }

  function guard(run) {
    if (run.cancelled || FINISHED.has(journal[run.id]?.state)) fail('DUBME job stopped.');
  }
  const page = (tabId, action, options = {}) => exec(tabId, pg_dubmeChat, [action, options], 'MAIN');
  async function tabState(id) {
    return chrome.tabs.get(id).catch(() => null);
  }
  async function waitOn(run, duration, condition, message) {
    const deadline = Date.now() + duration;
    while (Date.now() < deadline) {
      guard(run);
      const result = await condition();
      if (result) return result;
      await wait(350);
    }
    fail(message);
  }
  async function snapshotOn(tabId) {
    return page(tabId, 'messages').catch(() => null);
  }

  async function upload(run, tab, files) {
    const names = files.map(file => file.name), job = run.id;
    const options = {job, files: files.map(({name, type, bytes}) => ({name, type, size: bytes.byteLength}))};
    const begin = await page(tab.id, 'begin-upload', options);
    if (!begin?.ok) fail('Muse could not open an empty upload area.');
    try {
      for (const [index, file] of files.entries()) {
        const bytes = new Uint8Array(file.bytes);
        for (let offset = 0; offset < bytes.length; offset += CHUNK) {
          guard(run);
          const chunk = bytes.subarray(offset, offset + CHUNK);
          let raw = '';
          for (let i = 0; i < chunk.length; i += 8192) raw += String.fromCharCode(...chunk.subarray(i, i + 8192));
          const result = await page(tab.id, 'upload-chunk', {job, index, offset, data: btoa(raw)});
          if (!result?.ok) fail('Muse lost the selected upload. Retry with a new job.');
        }
      }
      guard(run);
      if (!(await page(tab.id, 'attach', {job}))?.ok) fail('Muse could not attach the skill ZIP and video.');
      let settledAt = null;
      await waitOn(run, 180_000, async () => {
        const state = await page(tab.id, 'composer', {names});
        if (!state?.ready || state.busy || state.text) { settledAt = null; return false; }
        if (settledAt === null) settledAt = Date.now();
        return Date.now() - settledAt >= 1200;
      }, 'Muse did not confirm both uploads. The job was not submitted.');
    } finally {
      await page(tab.id, 'clear-upload', {job}).catch(() => {});
    }
  }

  async function clickSend(run, tab, prompt, names, changes) {
    guard(run);
    const typed = await exec(tab.id, pg_museChat, ['type', {prompt}], 'MAIN');
    if (!typed?.ok) fail('Muse could not enter the message in an empty composer.');
    const options = {prompt, names};
    const clicked = await flowCdpClick(tab.id, 0, 0, false, async () => {
      guard(run);
      const checked = await page(tab.id, 'send-point', options);
      if (!checked?.ok) return null;
      const snapshot = await snapshotOn(tab.id);
      if (!snapshot?.ok) return null;
      if (changes.armedAt && snapshot.messages.some(message => message.role === 'user')) return null;
      if (changes.nudges) {
        const latest = repliesFor(journal[run.id], snapshot.messages).replies.at(-1);
        if (latest?.id !== changes.nudges.at(-1).replyId) return null;
      }
      await update(run.id, changes);  
      guard(run);
      const latest = await page(tab.id, 'send-point', options);
      if (!latest?.ok) return null;
      return latest;
    });
    if (!clicked) fail('Muse Send was not ready. Check the conversation before trying again.');
  }

  async function recoverTab(run, job) {
    if (job.threadUrl && !threadLocation(job.threadUrl)) fail('The saved Muse conversation is invalid.');
    const current = await tabState(job.tabId);
    if (!job.threadUrl) {
      if (current && (isNewThread(current.url) || threadLocation(current.url) || isNewThread(current.pendingUrl))) return current;
      fail('Muse did not confirm a conversation URL. Check the original Muse tab before starting another job.');
    }
    if ([current?.url, current?.pendingUrl].some(url => threadLocation(url) === job.threadUrl)) return current;
    const tabs = await chrome.tabs.query({url: MUSE_ORIGINS});
    const matching = tabs.find(tab => threadLocation(tab.url) === job.threadUrl);
    const tab = matching || await chrome.tabs.create({url: job.threadUrl, active: false});
    guard(run);
    await update(run.id, {tabId: tab.id});
    return tab;
  }

  const fileComponent = name => {
    let safe = name.replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, '_').replace(/^[ .]+|[ .]+$/g, '').slice(0, 120);
    if (!safe || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(safe)) safe = '_' + safe;
    return safe;
  };
  async function saveFiles(run, tab, selected) {
    const job = journal[run.id];
    await update(run.id, {state: 'downloading', step: 'Saving the two videos and report.'});
    const directory = '0xFlow DUBME/' + fileComponent(job.name.replace(/\.[^.]+$/, '')) + '/';
    for (const file of selected) {
      guard(run);
      const filename = directory + fileComponent(file.name.replace(/\.[^.]+$/, '')) + (file.kind === 'report' ? '.json' : '.mp4');
      const previous = journal[run.id].files.find(entry => entry.kind === file.kind);
      let id = previous?.downloadId, temporaryUrl;
      if (previous && previous.name !== file.name) fail('Muse changed a result attachment after saving started.');
      try {
        if (id == null) {
           
          if (previous) fail('A previous download may already have started. Check Chrome Downloads and the Muse reply.');
          let url = file.url;
          if (url.startsWith('blob:')) {
            const bytes = await downloadMediaBuffer(tab.id, {src: url, host: 'Muse'}, 'DUBME');
            guard(run);
            if (file.kind === 'report') {
              try { JSON.parse(new TextDecoder().decode(bytes)); } catch { fail('Muse returned an invalid JSON report.'); }
            } else if (!P().bufferHasMp4Signature(bytes)) {
              fail('Muse returned an invalid MP4 attachment.');
            }
            temporaryUrl = URL.createObjectURL(new Blob([bytes],
              {type: file.kind === 'report' ? 'application/json' : 'video/mp4'}));
            url = temporaryUrl;
          }
          const intent = {kind: file.kind, name: file.name, filename, state: 'starting'};
          await update(run.id, {files: [...journal[run.id].files, intent]});
          guard(run);
          id = await chrome.downloads.download({url, filename, conflictAction: 'uniquify', saveAs: false});
          if (run.cancelled || FINISHED.has(journal[run.id]?.state)) {
            await chrome.downloads.cancel(id).catch(() => {});
            guard(run);
          }
          await update(run.id, {files: journal[run.id].files.map(entry =>
            entry.kind === file.kind ? {...entry, downloadId: id, state: 'in_progress'} : entry)});
        }
        const saved = await waitOn(run, 180_000, async () => {
          const [record] = await chrome.downloads.search({id});
          if (record?.state === 'interrupted') fail('Chrome could not save a Muse attachment. Check Chrome Downloads.');
          if (record?.state !== 'complete') return null;
          if (/text\/html|application\/xhtml/i.test(record.mime || '')) fail('Muse returned a web page instead of an attachment.');
          return record;
        }, 'A Muse download did not finish in time. Check Chrome Downloads.');
        if (file.kind === 'light' && (!file.url.startsWith('blob:') || temporaryUrl)) {
          for (const [id, prior] of previews) {
            if (prior.object) URL.revokeObjectURL(prior.url);
            previews.delete(id);
          }
          previews.set(run.id, {url: temporaryUrl || file.url, object: !!temporaryUrl});
          temporaryUrl = null;
        }
        await update(run.id, {files: journal[run.id].files.map(entry =>
          entry.kind === file.kind ? {...entry, filename: saved.filename || filename, state: 'complete'} : entry)});
      } finally {
        if (temporaryUrl) URL.revokeObjectURL(temporaryUrl);
      }
    }
    await update(run.id, {state: 'done', step: 'Saved both dubbed videos and the report.'});
  }

  function question(text) {
    const prose = text.split(/\r?\n/).filter(line => !line.trimStart().startsWith('DUBME-STATUS:')).join('\n').trim();
    return /\?\s*$/.test(prose) || /\bplease (?:confirm|choose|specify|provide|tell me)\b/i.test(prose);
  }
  async function watch(run) {
    let previousReply = '', stableAt = 0;
    const parsedMessages = new Map();
    const first = journal[run.id], tab = await recoverTab(run, first);
    while (Date.now() - first.armedAt < TIMEOUT) {
      guard(run);
      let job = journal[run.id];
      const current = await tabState(tab.id);
      const currentThread = threadLocation(current?.url);
      if (!current || (!isNewThread(current.url) && !currentThread && !isNewThread(current.pendingUrl)
          && threadLocation(current.pendingUrl) !== job.threadUrl)) {
        fail('The DUBME Muse tab closed or left its chat. Check the saved conversation.');
      }
      if (job.threadUrl && currentThread !== job.threadUrl) {
        if (threadLocation(current.pendingUrl) === job.threadUrl) { await wait(1200); continue; }
        fail('The DUBME Muse tab changed conversations. No result was taken from it.');
      }
      const snapshot = await snapshotOn(tab.id);
      if (!snapshot?.ok) { await wait(1200); continue; }
      const owned = repliesFor(job, snapshot.messages);
      if (owned.anchor && currentThread && (!job.anchorId || !job.threadUrl)) {
        job = await update(run.id, {anchorId: owned.anchor, threadUrl: currentThread});
      }
       
      const protocol = globalThis.OxDubmePrompt;
      const replies = owned.replies.map(reply => {
        const cached = parsedMessages.get(reply.id);
        if (cached?.text === reply.text) return {...cached, reply};
        let parsed;
        try { parsed = protocol.parseReply(reply.text); } catch {   }
        const result = {text: reply.text, parsed, reply};
        parsedMessages.set(reply.id, result);
        return result;
      });
      const latest = replies.findLast(entry => entry.parsed?.job === run.id
        && ['done', 'error'].includes(entry.parsed.state)) || replies.at(-1);
      if (!latest || !job.threadUrl || !owned.anchor) { await wait(1200); continue; }
      const {reply, parsed} = latest;
      const signature = reply.id + '\n' + reply.text;
      if (signature !== previousReply || reply.busy || snapshot.busy) {
        previousReply = signature; stableAt = Date.now();
      }
      const status = parsed?.job === run.id ? parsed : {state: 'working'};
      const state = ['installing', 'analyzing', 'voicing', 'rendering'].includes(status.state) ? status.state : 'working';
      const step = clean(status.step) || (snapshot.activity ? 'Muse: ' + clean(snapshot.activity, 80) : 'Waiting for Muse.');
      const progress = {state, step};
      if (Number.isInteger(status.lines) && status.lines >= 0) progress.lines = status.lines;
      if (Array.isArray(status.changed)) progress.changed = status.changed;
      if (Object.entries(progress).some(([key, value]) => JSON.stringify(job[key]) !== JSON.stringify(value))
          && job.state !== 'downloading') job = await update(run.id, progress);
      const settled = !reply.busy && !snapshot.busy && Date.now() - stableAt >= 1200;
      if (settled && status.state === 'error') fail(clean(status.error) || 'Muse could not finish this dub.');
      if (settled && status.state === 'done') {
         
         
        const turnFiles = owned.replies.flatMap(item => item.files || []);
        const selected = matchFiles(status.files, {files: turnFiles}, job.threadUrl);
        if (selected) { await saveFiles(run, tab, selected); return; }
      }
      if (settled && ['working', 'installing', 'analyzing', 'voicing', 'rendering'].includes(status.state)
          && (!parsed?.job || parsed.job === run.id) && question(reply.text)) {
        if (job.nudges.length >= 3) fail('Muse still needs an answer after three follow-ups. Continue in the Muse conversation.');
        const prompt = protocol.nudgeMessage(status.state);
        if (typeof prompt !== 'string' || !prompt.trim()) fail('Muse asked for input. Continue in the Muse conversation.');
        await clickSend(run, tab, prompt, [], {nudges: [...job.nudges, {prompt, replyId: reply.id}]});
      }
      await wait(1200);
    }
    fail('Muse did not finish within 25 minutes. Check the conversation for a later result.');
  }

  async function submit(run, input) {
     
    const source = await getMuseTab('dubme', {check: () => guard(run)});
    guard(run);
     
     
    const tab = typeof museTakeAutoOpened === 'function' && museTakeAutoOpened('dubme', source.id)
      ? (await chrome.tabs.update(source.id, {url: NEW_THREAD, active: true})) || source
      : await chrome.tabs.create({url: NEW_THREAD, active: true,
        ...(Number.isInteger(source.windowId) ? {windowId: source.windowId} : {})});
    guard(run);
    await update(run.id, {tabId: tab.id, step: 'Waiting for the new Muse chat.'});
     
    let missing = 'the Muse page did not load';
    const initial = await waitOn(run, 30_000, async () => {
      const current = await tabState(tab.id);
      if (!isNewThread(current?.url) && !threadLocation(current?.url)) {
        missing = isMuseTab(current) ? 'Muse opened another page (sign-in?)' : 'the Muse page did not load';
        return null;
      }
      const snapshot = await snapshotOn(tab.id);
      const composer = await page(tab.id, 'composer').catch(() => null);
      if (!snapshot?.ok || !composer?.ok) { missing = 'no Muse message box was found'; return null; }
      return {snapshot, composer};
    }, 'Muse is not ready. Sign in to Muse before starting.').catch(error => {
      if (/not ready/.test(error?.message || '')) fail('Muse is not ready: ' + missing + '. Sign in to muse.ai in this Chrome and try again.');
      throw error;
    });
    if (initial.snapshot.messages.some(message => message.role === 'user') ||
        initial.composer.text || initial.composer.hasFiles || initial.composer.busy) {
      fail('The new Muse chat already has a draft or conversation. The video was not submitted.');
    }
    await update(run.id, {state: 'uploading', step: 'Uploading the Autodub skill and your video.'});
    const response = await fetch(chrome.runtime.getURL(SKILL));
    if (!response.ok) fail('This extension is missing its bundled Autodub skill. Update it before starting.');
    const zip = await response.arrayBuffer();
    if (!zip.byteLength) fail('The bundled Autodub skill ZIP is empty.');
    await upload(run, tab, [{name: SKILL_NAME, type: 'application/zip', bytes: zip}, input]);
    const baseline = initial.snapshot.messages.map(message => message.id);
    await clickSend(run, tab, journal[run.id].prompt, [SKILL_NAME, input.name], {
      baseline, armedAt: Date.now(), state: 'working', step: 'Waiting for Muse to acknowledge the job.',
    });
  }

  function launch(id, input) {
    if (runners.has(id)) return runners.get(id).promise;
    const run = {id, cancelled: false};
    const execute = async lock => {
      if (!lock) return;
      try {
        journal = await read();
        guard(run);
        if (input) await submit(run, input);
        else if (!journal[id]?.armedAt) fail('This job stopped before it was submitted. Select the video and start again.');
        input = null;
        await watch(run);
      } catch (error) {
        if (!run.cancelled && !FINISHED.has(journal[id]?.state)) {
          await update(id, {state: 'error', error: clean(error?.message) || 'DUBME could not finish this job.'});
        }
      }
    };
    runners.set(id, run);
    const task = globalThis.navigator?.locks
      ? navigator.locks.request('ox-dubme-job-' + id, {ifAvailable: true}, execute)
      : execute(true);
    run.promise = task.catch(() => {}).finally(() => { runners.delete(id); });
    return run.promise;
  }

  const api = {
    async open() {
      if (!opening) opening = (async () => {
        const url = chrome.runtime.getURL('dubme/index.html');
        const existing = (await chrome.tabs.query({})).find(tab => tab.url === url);
        if (existing) {
          await chrome.windows.update(existing.windowId, {focused: true});
          await chrome.tabs.update(existing.id, {active: true});
        } else {
          await chrome.windows.create({url, type: 'popup', width: 930, height: 810, focused: true});
        }
      })().finally(() => { opening = null; });
      await opening;
      await api.resume();
    },
    async start(input) {
      if (starting) fail('DUBME is already preparing a job.');
      const video = validInput(input);
      if (!globalThis.OxDubmePrompt) fail('This extension is missing the DUBME prompt module.');
      if (Object.values(journal).some(job => !FINISHED.has(job.state))) fail('Finish or cancel the running DUBME job first.');
      starting = true;
      try {
        if (!await ensureMuseAccess()) fail('Allow Muse site access to start DUBME.');
        await checkDuration(video);
        await ready;
        const id = crypto.randomUUID();
        const prompt = globalThis.OxDubmePrompt.jobMessage({
          jobId: id, language: video.language, videoName: video.name, skillZipName: SKILL_NAME,
        });
        if (typeof prompt !== 'string' || !prompt.trim()) fail('DUBME could not prepare the Muse message.');
        await update(id, {name: video.name, language: video.language, createdAt: Date.now(), state: 'opening',
          step: 'Opening a new Muse chat.', prompt, baseline: [], nudges: [], files: [], changed: [], error: ''}, {newJob: true});
        launch(id, video);
        return id;
      } finally { starting = false; }
    },
    jobs() {
      return Object.values(journal).sort((a, b) => b.createdAt - a.createdAt).map(publicJob);
    },
    job(id) { return publicJob(journal[id]); },
    async cancel(id) {
      await ready;
      const job = journal[id];
      if (!job || FINISHED.has(job.state)) return false;
      const run = runners.get(id);
      if (run) run.cancelled = true;
      const cancelled = await update(id, {state: 'cancelled', step: job.armedAt
        ? 'Cancelled here. Muse may still finish in its chat.' : 'Cancelled before submission.'});
      for (const file of cancelled?.files || []) {
        if (file.state === 'in_progress' && file.downloadId != null) await chrome.downloads.cancel(file.downloadId).catch(() => {});
      }
      return cancelled?.state === 'cancelled';
    },
    onChange(fn) {
      if (typeof fn !== 'function') fail('DUBME onChange requires a function.');
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    async resume() {
      await ready;
      if (!globalThis.OxDubmePrompt) return api.jobs();
      journal = await read();
      for (const job of Object.values(journal)) {
        if (FINISHED.has(job.state)) continue;
         
         
        if (!job.armedAt && Date.now() - job.createdAt < 5 * 60_000) continue;
        launch(job.id);
      }
      return api.jobs();
    },
  };
  globalThis.OxDubme = Object.freeze(api);
  void api.resume().catch(() => {});
})();
