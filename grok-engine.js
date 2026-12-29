 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
 
const GROK_URL = 'https://grok.com/imagine';
const GROK_MODES = ['text-to-image', 'image-to-image', 'text-to-video', 'frame-to-video', 'ingredients-to-video'];
const GROK_ORIGINS = ['https://grok.com/*', 'https://*.grok.com/*'];
function isGrokTab(tab) { return /^https:\/\/(?:[a-z0-9-]+\.)?grok\.com(?:\/|$)/i.test(tab?.url || ''); }
function grokIsVideoMode() { return /video/.test(settings.mode); }

 
 
async function ensureGrokAccess() {
  try {
    if (await chrome.permissions.contains({origins: GROK_ORIGINS})) return true;
    return await chrome.permissions.request({origins: GROK_ORIGINS});
  } catch (error) { return false; }
}

 
 
 
async function zoomGrokTab(tabId) {
  if (typeof chrome.tabs.setZoom !== 'function') return;
  try {
     
     
    const current = await chrome.tabs.get(tabId).catch(() => null);
    if (current && !isGrokTab(current)) return;
    const zoom = await chrome.tabs.getZoomSettings(tabId);
    const before = await chrome.tabs.getZoom(tabId);
    if (zoom?.scope !== 'per-tab') await chrome.tabs.setZoomSettings(tabId, {mode: 'automatic', scope: 'per-tab'});
    if (Math.abs((await chrome.tabs.getZoom(tabId)) - 0.5) > 0.01) {
      await chrome.tabs.setZoom(tabId, 0.5); await sleep(600);
      const now = await chrome.tabs.getZoom(tabId);
      if (typeof log === 'function') log(Math.abs(now - 0.5) <= 0.01 ? `Grok tab zoom set to 50% (was ${Math.round(before * 100)}%).` : `Grok tab zoom is ${Math.round(now * 100)}% after setting 50%.`);
    }
  } catch (e) { if (typeof log === 'function') log(`Grok zoom could not be set: ${e.message || e}`); }
}

async function getGrokTab(slot) {
  const known = slotTabs.get(slot);
  if (known != null) {
    const tab = await chrome.tabs.get(known).catch(() => null);
    if (tab && isGrokTab(tab)) return tab;
  }
  const [active] = await chrome.tabs.query({active: true, lastFocusedWindow: true});
  const tab = isGrokTab(active) ? active : await chrome.tabs.create({url: GROK_URL, active: !!settings.openTabWhileGenerating});
  slotTabs.set(slot, tab.id);
  await zoomGrokTab(tab.id);
  return tab;
}

 
function grokLimitText(text) {
  const t = String(text || '').toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
  return [/(?:daily|generation|usage|creation)s? limit/, /reached (?:your|the) (?:daily |free )?(?:limit|quota)/, /out of (?:generations|credits|creations)/,
    /too many requests/, /come back (?:later|tomorrow)/, /limit (?:has been )?reached/].some(re => re.test(t));
}
function grokAnswerKind(text) {
  const t = String(text || '').toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
  if (!t) return null;
  if (grokLimitText(t)) return 'limit';
  if (/content moderated|moderated|violates (?:our|the) (?:content )?polic|against (?:our|the) (?:content )?polic|can't (?:generate|create|make) (?:this|that|an image|a video|images|videos)|i'?m sorry,? i can'?t (?:help|assist)|can'?t help with that|cannot help with that|unable to (?:generate|create) (?:this|that)|not allowed|try a different (?:prompt|idea)|(?:image|video|content) (?:was )?(?:blocked|rejected)/.test(t)) return 'refused';
  if (/something went wrong|failed to generate|couldn't generate|could not generate|generation failed|try again later|an error occurred|network error/.test(t)) return 'failed';
  return 'text';
}

 
function pg_grokState(wantFramePosition = '', wantIntermediateSeconds = 0) {
  const visible = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const label = e => (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim();
  const editor = Array.from(document.querySelectorAll('div.tiptap.ProseMirror, [contenteditable="true"][aria-label*="Ask Grok" i]')).find(visible) || null;
  const form = editor ? (editor.closest('form') || editor.parentElement?.parentElement?.parentElement) : null;
  const scope = form || document;
  const attachmentRow = () => form?.querySelector('[data-attachment-row]');
  const midZone = () => attachmentRow()?.querySelector('[data-testid="frame-pin-mid-zone"]');
  const intermediateTime = () => {
    const match = (midZone()?.textContent || '').match(/(\d+(?:\.\d+)?)\s*s\b/);
    return match ? Number(match[1]) : null;
  };
  const framePosition = () => {
    const row = attachmentRow();
    if (!row?.querySelector('button[aria-label="Remove image"]')) return '';
    const pill = row.querySelector('[data-testid="frame-group-pill"]');
    if (!pill) return 'reference';
    if (!pill.querySelector('button[aria-label="Remove image"]')) return '';
    const firstEmpty = !!pill.querySelector('[aria-label="Add first frame"]');
    const lastEmpty = !!pill.querySelector('[aria-label="Add last frame"]');
    const mid = pill.querySelector('[data-testid="frame-pin-mid-zone"]');
    const midEmpty = !!pill.querySelector('[aria-label="Add intermediate frame"]');
    if (firstEmpty && lastEmpty && mid?.querySelector('img')) return 'intermediate';
    if (!midEmpty) return '';
    if (firstEmpty) return lastEmpty ? '' : 'last';
    return lastEmpty ? 'first' : 'loop';
  };
  const waitFor = async (read, polls = 25, delay = 100) => {
    for (let i = 0; i < polls; i++) {
      const found = read();
      if (found) return found;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
    return null;
  };
  const hover = (target, anchor = target) => {
    const rect = anchor.getBoundingClientRect();
    const position = {bubbles: true, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2};
    for (const type of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove']) {
      target.dispatchEvent(type.startsWith('pointer')
        ? new PointerEvent(type, {...position, pointerType: 'mouse'}) : new MouseEvent(type, position));
    }
  };
  const openFrameMenu = () => {
    const thumbs = Array.from(attachmentRow()?.querySelectorAll('img') || []).filter(visible);
    if (thumbs.length !== 1 || !thumbs[0].parentElement) return false;
    hover(thumbs[0].parentElement, thumbs[0]);
    return true;
  };
  const findFrameOption = (label, selector = 'button[aria-pressed]') => Array.from(document.querySelectorAll(selector)).find(button =>
    visible(button) && button.querySelector('span span')?.textContent.trim() === label);
   
  async function pg_grokSetFramePosition(want) {
    const before = framePosition();
    const result = error => ({ok: !error, before, after: framePosition(), error});
    const labels = {first: 'First frame', intermediate: 'Intermediate frame', last: 'Last frame', loop: 'Loop'};
    if (!Object.hasOwn(labels, want)) return result('unsupported frame position');
    const label = labels[want];
    if (before === want) return result('');
    if (!openFrameMenu()) return result('one attached thumbnail is required');
    const option = await waitFor(() => findFrameOption(label));
    if (!option) return result(label + ' menu option not found');
    option.click();
    return result(await waitFor(() => framePosition() === want) ? '' : 'timeline did not confirm ' + label);
  }

  async function pg_grokSetIntermediateTime(requested) {
    let target = requested;
    const fail = error => ({ok: false, target, error});
    if (framePosition() !== 'intermediate' || !openFrameMenu()) return fail('Intermediate frame thumbnail not found');
    const option = await waitFor(() => findFrameOption('Intermediate frame', 'button[aria-pressed][aria-haspopup="true"]'));
    if (!option) return fail('Intermediate frame submenu not found');
    hover(option);
    const findSlider = () => Array.from(document.querySelectorAll('[role="slider"][aria-label="Keyframe time"]')).find(visible);
    const slider = await waitFor(findSlider);
    if (!slider) return fail('Keyframe time slider not found');
    const value = (name, node = findSlider()) => Number.parseFloat(node?.getAttribute('aria-value'+name));
    const min = value('min', slider), max = value('max', slider);
    let now = value('now', slider);
    if (![min, max, now].every(Number.isFinite) || max < min) return fail('invalid Keyframe time slider values');
    const clamped = Math.max(min, Math.min(max, requested));
    target = clamped;
    const epsilon = 1e-6;
    const move = async direction => {
      const current = findSlider();
      if (!current) return null;
      current.focus();
      const key = direction > 0 ? 'ArrowRight' : 'ArrowLeft';
      current.dispatchEvent(new KeyboardEvent('keydown', {key, code: key, bubbles: true}));
      const found = await waitFor(() => {
        const next = value('now');
        return Number.isFinite(next) && direction * (next - now) > epsilon ? {next} : null;
      }, 10, 25);
      return found?.next ?? null;
    };
    if (Math.abs(now - clamped) > epsilon) {
      const direction = Math.sign(clamped - now);
      let snapped = false;
       
      for (let press = 0; press < 119; press++) {
        const previous = now;
        const next = await move(direction);
        if (next === null) return fail('Keyframe time slider did not move');
        now = next;
        if (direction * (now - clamped) < -epsilon) continue;
        const step = Math.abs(now - previous);
        if (Math.abs(clamped - previous) < step / 2 - epsilon) {
          const restored = await move(-direction);
          if (restored === null || Math.abs(restored - previous) > epsilon) return fail('Keyframe time slider did not return to the nearest frame');
          now = restored;
        }
        snapped = true;
        break;
      }
      if (!snapped) return fail('Keyframe time slider exceeded the key press limit');
    }
    target = Number(now.toFixed(1));
    const matches = await waitFor(() => {
      const seconds = intermediateTime();
      return framePosition() === 'intermediate' && seconds !== null && Math.abs(seconds - target) <= 0.05;
    });
    if (!matches) return fail('timeline did not confirm the keyframe time');
    return {ok: true, target, capped: clamped !== requested};
  }
  if (wantFramePosition) return pg_grokSetFramePosition(wantFramePosition);
  if (wantIntermediateSeconds > 0) return pg_grokSetIntermediateTime(wantIntermediateSeconds);
  const buttons = Array.from(scope.querySelectorAll('button, [role="radio"]')).filter(visible);
  const radios = buttons.filter(b => b.getAttribute('role') === 'radio');
  const checked = b => b.getAttribute('aria-checked') === 'true';
   
  const mode = radios.find(b => checked(b) && /^(image|video|agent)$/i.test(label(b)))
    || Array.from(document.querySelectorAll('button[aria-pressed="true"]')).find(b => visible(b) && /^(image|video|agent)$/i.test(b.getAttribute('aria-label') || ''));
  const res = radios.filter(b => /^\d{3,4}p$/i.test(label(b))), dur = radios.filter(b => /^\d{1,2}s$/i.test(label(b)));
  const aspect = buttons.find(b => /^aspect ratio$/i.test(b.getAttribute('aria-label') || ''));
   
  const submit = buttons.find(b => /^submit$/i.test(b.getAttribute('aria-label') || ''))
    || buttons.find(b => form?.contains?.(b) && b.getAttribute('type') === 'submit' && !/remove|attach|upload/i.test(label(b)))
    || buttons.find(b => form?.contains?.(b) && /^(send|generate|create|make (?:video|image))$/i.test(b.getAttribute('aria-label') || ''));
   
  const thumbs = form ? Array.from(form.querySelectorAll('img')).filter(i => i.getBoundingClientRect().width > 0 && /^blob:/.test(i.src) && !editor.contains(i)) : [];
  const removes = buttons.filter(b => /^remove image$/i.test(b.getAttribute('aria-label') || ''));
  const busyTray = form ? Array.from(form.querySelectorAll('[role="progressbar"], [class*="spinner" i], [class*="animate-spin"], [aria-busy="true"]')).some(e => e.getClientRects().length > 0) : false;
  const dialog = Array.from(document.querySelectorAll('[role="dialog"]')).find(visible);
  const postId = (location.pathname.match(/^\/imagine\/post\/([0-9a-f-]{36})/i) || [])[1] || '';
  const videos = Array.from(document.querySelectorAll('video')).map(v => ({src: v.currentSrc || v.src || '', dur: v.duration || 0, w: v.videoWidth || 0, h: v.videoHeight || 0, big: v.getBoundingClientRect().width > 150}));
  const myVideo = postId ? videos.find(v => v.src.includes(`/generated/${postId}/`) && /generated_video/.test(v.src)) : null;
  const cards = Array.from(document.querySelectorAll('[class*="media-post-masonry-card"]')).map(card => {
    const img = card.querySelector('img'), a = card.querySelector('a[href*="/imagine/post/"]');
    return {href: a ? a.getAttribute('href') : '', placeholder: !a || /placeholder/.test(a.getAttribute('href') || ''), src: img ? (img.src.startsWith('data:') ? 'data:' : img.src) : '', ready: !!(img && img.complete && img.naturalWidth >= 256), w: img ? img.naturalWidth : 0, h: img ? img.naturalHeight : 0};
  });
   
  const postImg = postId ? Array.from(document.querySelectorAll('img')).find(i => i.src.includes(`/generated/${postId}/`) && /\/image\./.test(i.src) && i.getBoundingClientRect().width > 150) : null;
  const generating = String(document.body.innerText || '').match(/Generating\s+(\d{1,3})%/);
  const percent = generating ? [generating[1] + '%'] : [];
  const main = document.querySelector('main') || document.body;
  const point = e => { if (!e) return null; const r = e.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
  return {
    url: location.href, path: location.pathname, postId,
    editor: !!editor, editorText: editor ? editor.innerText.replace(/\s+/g, ' ').trim() : '',
    signedOut: !editor && Array.from(document.querySelectorAll('a,button')).some(e => /^(sign in|log in|sign up)$/i.test((e.innerText || '').trim())),
    mode: mode ? label(mode).toLowerCase() : '', resolutions: res.map(b => ({t: label(b), on: checked(b)})), durations: dur.map(b => ({t: label(b), on: checked(b)})),
    aspect: aspect ? label(aspect) + ' ' + (aspect.innerText || '').trim() : '', hasAspect: !!aspect,
    attachments: removes.length, thumbs: thumbs.length, thumbsReady: thumbs.filter(i => i.complete && i.naturalWidth > 0).length, busyTray, framePosition: framePosition(), intermediateSeconds: intermediateTime(),
    submit: !!(submit && !submit.disabled && submit.getAttribute('aria-disabled') !== 'true'), submitFound: !!submit, submitPoint: point(submit),
    dialogText: dialog ? String(dialog.innerText || '').replace(/\s+/g, ' ').slice(0, 600) : '',
    videoSrc: myVideo && myVideo.dur > 0 ? myVideo.src : '', videoDims: myVideo ? [myVideo.w, myVideo.h, myVideo.dur] : null,
    hdVideoSrc: (videos.find(v => postId && v.src.includes(`/generated/${postId}/`) && /generated_video_hd/.test(v.src) && (v.dur > 0 || v.w > 0)) || {}).src || '',
    upscaling: /\bUpscaling\b/.test(String(document.body.innerText || '')),
    resNow: (() => { const on = res.find(checked); const txt = on ? label(on) : (buttons.find(b => /^video resolution$/i.test(b.getAttribute('aria-label') || '')) || {}).innerText; return Number(((txt || '').match(/(\d{3,4})p/i) || [])[1]) || 0; })(),
    postImage: postImg ? {src: postImg.src, w: postImg.naturalWidth, h: postImg.naturalHeight, ready: !!(postImg.complete && postImg.naturalWidth >= 256)} : null,
    upload: window.__grokUpload ? {started: window.__grokUpload.started, done: window.__grokUpload.done, failed: window.__grokUpload.failed, inflight: window.__grokUpload.inflight, ms: Date.now() - window.__grokUpload.at} : null,
    cards, percent, notes: Array.isArray(window.__grokNotes) ? window.__grokNotes.slice(-12) : [], pageText: String(main.innerText || '').replace(/\s+/g, ' ').slice(0, 5000),
  };
}

 
 
function pg_grokInstallWatcher() {
  if (window.__grokObserver) { window.__grokNotes = []; return {ok: true, reused: true}; }
  window.__grokNotes = [];
  const wanted = /sorry|can'?t help|cannot (?:help|assist|create|generate)|moderat|not allowed|violat|unable to|went wrong|failed|try again|limit|too many|blocked|rejected|polic/i;
  const note = text => { const t = String(text || '').replace(/\s+/g, ' ').trim(); if (t.length > 3 && t.length < 300 && wanted.test(t) && !window.__grokNotes.includes(t)) window.__grokNotes.push(t); };
  window.__grokObserver = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) { if (node.nodeType === 3) note(node.textContent); else if (node.nodeType === 1) note(node.innerText || node.textContent); }
      if (record.type === 'characterData') note(record.target.textContent);
    }
  });
  window.__grokObserver.observe(document.body, {childList: true, subtree: true, characterData: true});
  return {ok: true};
}
 
async function pg_grokSetImageQuality(want) {       
  const label = b => (b.getAttribute('aria-label') || b.innerText || '').trim();
   
  const on = b => (b.getAttribute('aria-checked') || b.getAttribute('aria-pressed')) === 'true';
  const radio = Array.from(document.querySelectorAll('[role="radio"], button[aria-pressed]')).find(b => b.getBoundingClientRect().width > 0 && (want === 'quality' ? /^quality\b/i : /^speed$/i).test(label(b)));
  if (!radio) return {ok: false, error: `${want === 'quality' ? 'Quality' : 'Speed'} option not found`};
  if (!on(radio)) { radio.click(); await new Promise(r => setTimeout(r, 500)); }
  return {ok: on(radio), label: label(radio)};
}
 
 
 
async function pg_grokTypeWithMentions(segments) {
  const editor = document.querySelector('div.tiptap.ProseMirror');
  if (!editor) return {ok: false, error: 'Grok composer not found'};
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const chips = () => editor.querySelectorAll('[data-mention-type="attachment"]').length;
   
   
   
  const shown = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const popupOf = e => e.closest('[role="listbox"], [role="menu"], [data-tippy-root], [data-radix-popper-content-wrapper], [data-floating-ui-portal], [class*="suggestion" i], [class*="mention" i], [class*="popover" i]')
    || (() => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const p = getComputedStyle(a).position; if (p === 'fixed' || p === 'absolute') return a; } return null; })();
  const grokMentionText = e => String(e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const numbers = new WeakMap();       
  const grokMentionNumber = e => numbers.get(e) || 0;
  const popupSelector = '[role="listbox"], [role="menu"], [data-tippy-root], [data-radix-popper-content-wrapper], [data-floating-ui-portal]';
  const openPopups = () => Array.from(document.querySelectorAll(popupSelector)).filter(p => shown(p) && !editor.contains(p) && !p.contains(editor));
  const grokMentionCandidates = () => {
    const found = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
       
      if (!/Image|\d/i.test(node.textContent || '')) continue;
      const host = node.parentElement;
      if (!host || !/^\s*Image\s*\d+\s*$/i.test(host.textContent || '')) continue;
      if (editor.contains(host) || host.closest('[data-mention-type]') || !popupOf(host)) continue;
       
      const outer = host.closest('button, [role="option"], [role="menuitem"], [cmdk-item], li, [tabindex]');
      const item = outer && (outer.textContent || '').match(/Image\s*\d+/gi)?.length === 1 ? outer : host;
      if (!editor.contains(item) && shown(item) && !found.includes(item)) { found.push(item); numbers.set(item, Number(host.textContent.match(/\d+/)[0])); }
    }
    return found;
  };
  const grokMentionOption = labelText => { const n = Number((labelText.match(/\d+/) || [])[0]); return grokMentionCandidates().find(e => grokMentionNumber(e) === n) || null; };
  const lastChipLabel = () => { const all = editor.querySelectorAll('[data-mention-type="attachment"]'); return all.length ? String(all[all.length - 1].textContent || '').replace(/\s+/g, ' ').trim() : ''; };
  const grokMentionActive = () => grokMentionCandidates().find(e => e.matches('[aria-selected="true"], [data-selected="true"], [data-highlighted], [data-active="true"], .is-selected, .is-active')) || null;
  const plain = []; let plainMenu = '';
  editor.focus();
  document.execCommand('selectAll', false); document.execCommand('delete', false);
  for (const segment of segments) {
    if (segment.type === 'text') { if (segment.text) document.execCommand('insertText', false, segment.text); continue; }
    const before = chips();
     
    const text = editor.innerText;       
    if (text.trim() && !/\s$/.test(text)) document.execCommand('insertText', false, ' ');
    document.execCommand('insertText', false, '@');
    let pick = null;
     
     
    for (let round = 0; round < 12 && !pick; round++) {
      if (round) {
        if (/@\s*$/.test(editor.innerText)) document.execCommand('delete', false);
        document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
        await wait(1500); editor.focus();
        document.execCommand('insertText', false, '@');
      }
      for (let i = 0; i < 8 && !pick; i++) { await wait(150); pick = grokMentionOption(segment.label); }
    }
    if (pick) {
      const point = pick.getBoundingClientRect(), at = {bubbles: true, cancelable: true, clientX: point.left + point.width / 2, clientY: point.top + point.height / 2};
      pick.dispatchEvent(new PointerEvent('pointerdown', at)); pick.dispatchEvent(new MouseEvent('mousedown', at));
      pick.dispatchEvent(new PointerEvent('pointerup', at)); pick.dispatchEvent(new MouseEvent('mouseup', at)); pick.click();
      for (let i = 0; i < 20 && chips() <= before; i++) await wait(100);
    }
     
     
    if (chips() <= before && grokMentionCandidates().length) {
      const n = Number((segment.label.match(/\d+/) || [])[0]) || 1;
      const key = k => editor.dispatchEvent(new KeyboardEvent('keydown', {key: k, code: k, bubbles: true, cancelable: true}));
      for (let i = 1; i < n; i++) { key('ArrowDown'); await wait(60); }
      const active = grokMentionActive();
      if (!active || grokMentionNumber(active) === n) { key('Enter'); for (let i = 0; i < 20 && chips() <= before; i++) await wait(100); }
    }
     
     
     
    if (chips() <= before && !pick && !grokMentionCandidates().length) {
      const popup = openPopups().map(p => String(p.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean)[0] || '';
      if (/@\s*$/.test(editor.innerText)) document.execCommand('delete', false);
      document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
      document.execCommand('insertText', false, segment.label + ' ');
      plain.push(segment.label); if (popup) plainMenu = popup;
      editor.focus(); continue;
    }
    if (chips() <= before) {
       
      const offered = grokMentionCandidates().map(e => grokMentionText(e)).filter(Boolean).slice(0, 8);
      const popup = offered.length ? '' : openPopups().map(p => String(p.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 120)).filter(Boolean)[0] || '';
      const seen = offered.length ? ` (menu showed: ${offered.join(' | ')})` : popup ? ` (menu showed: ${popup})` : ' (no @ menu opened)';
      return {ok: false, error: pick ? `Grok did not insert the ${segment.label} chip` : `Grok's @ menu did not offer ${segment.label}${seen}`};
    }
     
    const chipText = lastChipLabel();
    if (/\d/.test(chipText) && !new RegExp(`\\b${segment.label.match(/\d+/)[0]}\\b`).test(chipText)) return {ok: false, error: `Grok inserted ${chipText} where ${segment.label} was asked`};
    editor.focus();
  }
  await wait(400);
  return {ok: true, chips: chips(), plain, plainMenu, text: editor.innerText.replace(/\s+/g, ' ').trim()};
}
async function pg_grokSetMode(want) {       
   
   
  const on = b => (b.getAttribute('aria-checked') || b.getAttribute('aria-pressed')) === 'true';
  const shown = b => b.getBoundingClientRect().width > 0;
  const named = b => (b.getAttribute('aria-label') || b.innerText || '').trim().toLowerCase() === want;
  const radio = Array.from(document.querySelectorAll('[role="radio"]')).find(b => named(b) && shown(b))
    || Array.from(document.querySelectorAll('[role="group"][aria-label="Generation mode"] button, button[aria-pressed]')).find(b => named(b) && shown(b))
    || Array.from(document.querySelectorAll('[role="radio"]')).find(named);
  if (!radio) return {ok: false, error: `${want} switch not found`};
  if (!on(radio)) { radio.click(); await new Promise(r => setTimeout(r, 700)); }
  return {ok: on(radio)};
}
async function pg_grokPickRadio(kind, wanted) {    
  const re = kind === 'res' ? /^(\d{3,4})p$/i : /^(\d{1,2})s$/i;
  const shown = b => b.getBoundingClientRect().width > 0;
  const unit = kind === 'res' ? 'p' : 's';
   
  let radios = Array.from(document.querySelectorAll('[role="radio"]')).filter(b => re.test((b.innerText || '').trim()) && shown(b));
  let opener = null;
  if (!radios.length) {
    opener = Array.from(document.querySelectorAll('button')).find(b => (b.getAttribute('aria-label') || '') === (kind === 'res' ? 'Video resolution' : 'Video duration') && shown(b));
    if (!opener) return {ok: false, options: []};
    opener.click(); await new Promise(r => setTimeout(r, 600));
    radios = Array.from(document.querySelectorAll('[role="menuitemradio"]')).filter(b => re.test((b.innerText || '').trim()) && shown(b));
  }
  const options = radios.map(b => ({n: Number(re.exec((b.innerText || '').trim())[1]), b}));
  if (!options.length) { document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); return {ok: false, options: []}; }
  let pick = options.find(o => o.n === wanted);
  if (!pick) {       
    const below = options.filter(o => o.n <= wanted).sort((a, b) => b.n - a.n)[0];
    pick = kind === 'res' ? (below || options.sort((a, b) => a.n - b.n)[0]) : options.sort((a, b) => Math.abs(a.n - wanted) - Math.abs(b.n - wanted) || b.n - a.n)[0];
  }
  const optionList = options.map(o => o.n);
  if (pick.b.getAttribute('aria-checked') !== 'true') { pick.b.click(); await new Promise(r => setTimeout(r, 500)); }
   
  else if (opener) {
    pick.b.click(); await new Promise(r => setTimeout(r, 500));
    if (opener.getAttribute('aria-expanded') === 'true') document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
  }
  const nowOn = opener ? (opener.innerText || '').trim().toLowerCase() === `${pick.n}${unit}` : pick.b.getAttribute('aria-checked') === 'true';
  return {ok: nowOn, chosen: pick.n, exact: pick.n === wanted, options: optionList};
}
async function pg_grokSetAspect(ratio) {           
  const button = Array.from(document.querySelectorAll('button')).find(b => /^aspect ratio$/i.test(b.getAttribute('aria-label') || '') && b.getBoundingClientRect().width > 0);
  if (!button) return {ok: false, error: 'no aspect ratio button'};
  if ((button.innerText || '').trim() === ratio) return {ok: true};
  button.click(); await new Promise(r => setTimeout(r, 700));
  const item = Array.from(document.querySelectorAll('[role="menuitemradio"]')).find(e => (e.innerText || '').trim().startsWith(ratio));
  if (!item) { document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); return {ok: false, error: `${ratio} not offered`}; }
  item.click(); await new Promise(r => setTimeout(r, 600));
  return {ok: (button.innerText || '').trim() === ratio};
}
 
async function pg_grokAttach(files) {
  const editor = document.querySelector('div.tiptap.ProseMirror');
  const form = editor && (editor.closest('form') || editor.parentElement?.parentElement?.parentElement);
  const input = form && (Array.from(form.querySelectorAll('input[type="file"]')).find(i => i.multiple) || form.querySelector('input[type="file"]'));
  if (!input) return {ok: false, error: 'Grok upload input not found'};
  const transfer = new DataTransfer();
  for (const file of files) {
    const bytes = Uint8Array.from(atob(file.base64), c => c.charCodeAt(0));
    transfer.items.add(new File([bytes], file.name, {type: file.type || 'image/png'}));
  }
  const count = transfer.files.length;
   
   
   
  if (!window.__grokFetchWrapped) {
    const original = window.fetch;
    window.fetch = function (resource, options) {
      const url = String((resource && resource.url) || resource || '');
      const upload = /\/upload-file/i.test(url) ? window.__grokUpload : null;
      if (upload) { upload.started++; upload.inflight++; }
      const pending = original.apply(this, arguments);
      if (upload) pending.then(r => { if (r && r.ok) upload.done++; else upload.failed++; }, () => { upload.failed++; }).finally(() => { upload.inflight--; });
      return pending;
    };
    window.__grokFetchWrapped = true;
  }
  window.__grokUpload = {started: 0, done: 0, failed: 0, inflight: 0, at: Date.now()};
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', {bubbles: true}));
  return {ok: count > 0, count};
}
async function pg_grokClearAttachments() {
  for (let i = 0; i < 12; i++) {
    const remove = Array.from(document.querySelectorAll('button')).find(b => /^remove image$/i.test(b.getAttribute('aria-label') || '') && b.getBoundingClientRect().width > 0);
    if (!remove) break;
    remove.click(); await new Promise(r => setTimeout(r, 250));
  }
  return {ok: true};
}
async function pg_grokType(text) {
  const editor = document.querySelector('div.tiptap.ProseMirror');
  if (!editor) return {ok: false, error: 'Grok composer not found'};
  editor.focus();
  document.execCommand('selectAll', false); document.execCommand('delete', false);
  document.execCommand('insertText', false, text);
  await new Promise(r => setTimeout(r, 400));
  return {ok: true, text: editor.innerText.replace(/\s+/g, ' ').trim()};
}
 
 
function pg_grokSubmit() {
  const shown = b => b.getBoundingClientRect().width > 0, all = Array.from(document.querySelectorAll('button')).filter(shown);
  const editor = document.querySelector('div.tiptap.ProseMirror'), form = editor && editor.closest('form');
  const submit = all.find(b => /^submit$/i.test(b.getAttribute('aria-label') || ''))
    || all.find(b => form?.contains?.(b) && b.getAttribute('type') === 'submit' && !/remove|attach|upload/i.test(b.getAttribute('aria-label') || ''))
    || all.find(b => form?.contains?.(b) && /^(send|generate|create|make (?:video|image))$/i.test(b.getAttribute('aria-label') || ''));
  if (!submit || submit.disabled) return {ok: false};
  submit.click(); return {ok: true};
}
async function pg_grokCloseDialog() {
  const dialog = Array.from(document.querySelectorAll('[role="dialog"]')).find(d => d.getBoundingClientRect().width > 0);
  if (!dialog) return {ok: true};
  const close = Array.from(dialog.querySelectorAll('button')).find(b => /^close$/i.test(b.getAttribute('aria-label') || b.innerText || ''));
  if (close) close.click(); else document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
  await new Promise(r => setTimeout(r, 400));
  return {ok: true};
}
 
async function pg_grokUpscale(target) {
  const shown = e => e.getBoundingClientRect().width > 0;
  const find = () => Array.from(document.querySelectorAll('button')).find(b => (b.getAttribute('aria-label') || '') === 'Upscale' && shown(b));
  let button = find();
  if (!button) {       
    const actions = Array.from(document.querySelectorAll('button')).find(b => (b.getAttribute('aria-label') || '') === 'Post actions' && shown(b));
    if (actions) { actions.click(); await new Promise(r => setTimeout(r, 900)); button = find(); }
  }
  if (!button) return {ok: false, error: 'no Upscale button on this page'};
  button.click(); await new Promise(r => setTimeout(r, 700));
  const items = Array.from(document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')).filter(shown);
  const offered = items.map(e => (e.innerText || '').replace(/\s+/g, ' ').trim()).filter(t => /^upscale to/i.test(t));
  const item = items.find(e => (e.innerText || '').replace(/\s+/g, ' ').trim().toLowerCase() === `upscale to ${target}p`);
  if (!item) { document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); return {ok: false, error: `Upscale to ${target}p is not offered`, offered}; }
  item.click(); await new Promise(r => setTimeout(r, 1200));
  const paywall = Array.from(document.querySelectorAll('[role="dialog"]')).some(d => shown(d) && /upgrade|supergrok/i.test(d.innerText || ''));
  return {ok: !paywall, paywall, offered};
}
 
function pg_grokFirstImage(href) {
  const cards = Array.from(document.querySelectorAll('[class*="media-post-masonry-card"]'));
  const card = href ? cards.find(c => Array.from(c.querySelectorAll('a[href*="/imagine/post/"]')).some(a => a.getAttribute('href') === href)) : cards[0];
  const img = card && card.querySelector('img');
  if (!img || !img.complete || img.naturalWidth < 256) return {ok: false};
  const a = card.querySelector('a[href*="/imagine/post/"]');
  return {ok: true, src: img.src, w: img.naturalWidth, h: img.naturalHeight, href: a ? a.getAttribute('href') : ''};
}
 
function pg_grokPostImage() {
  const img = Array.from(document.querySelectorAll('img')).find(i => /assets\.grok\.com\/.+\/generated\/.+\/image\./.test(i.src) && i.getBoundingClientRect().width > 150);
  return img ? {ok: true, src: img.src, w: img.naturalWidth, h: img.naturalHeight} : {ok: false};
}

 
 
 
 
function grokMentionSegments(prompt, names) {
  const source = String(prompt || '');
  const bases = names.map(n => String(n).replace(/\.[^.]+$/, '')).filter(b => /[_\-\d]/.test(b));
  const escape = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const bare = bases.sort((a, b) => b.length - a.length).map(escape).join('|');
  const ext = '(?:\\.(?:png|jpe?g|webp))?';
  const re = new RegExp(`@([\\p{L}\\p{N}_-]+)${ext}` + (bare ? `|(?<![\\p{L}\\p{N}_@-])(${bare})${ext}(?![\\p{L}\\p{N}_-])` : ''), 'giu');
  const segments = [], used = new Set();
  let offset = 0;
  for (const match of source.matchAll(re)) {
    const index = P().matchImageByName(match[1] ?? match[2], names);
    if (match[1] != null) {
      if (index == null || index < 0) throw Error(`Missing image for ${match[0]}`);
      if (match.index > offset) segments.push({type: 'text', text: source.slice(offset, match.index)});
    } else {
      if (index == null || index < 0 || used.has(index)) continue;
      segments.push({type: 'text', text: source.slice(offset, match.index + match[0].length)});
    }
    used.add(index);
    segments.push({type: 'photo', label: `Image ${index + 1}`});
    offset = match.index + match[0].length;
  }
  if (!used.size) return null;
  if (offset < source.length) segments.push({type: 'text', text: source.slice(offset)});
  return segments;
}
function grokPromptText(item) { return String(item.generationText || item.text || '').trim(); }
function grokDataUrlToBuffer(dataUrl) {
  const b64 = String(dataUrl).split(',')[1] || '';
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
const GROK_RATIOS = {portrait: '9:16', landscape: '16:9', square: '1:1'};

 
async function grokWaitForAttachments(tabId, item, want, stableMs, timeoutMs, token, label) {
  let since = null, state = null;
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    assertRunActive(token);
    state = await exec(tabId, pg_grokState, [], 'MAIN');
    if (state.attachments > want) throw Error(`Grok image attachment failed: ${state.attachments} attachments for ${want} image(s) (duplicate upload)`);
    const up = state.upload;
    if (up && up.failed > 0) throw Error(`Grok image attachment failed: Grok's upload of ${up.failed} picture(s) did not go through`);
     
     
    const sent = !up || (up.inflight === 0 && up.done >= want) || (up.started === 0 && up.ms > 20000);
    const ready = state.attachments === want && state.thumbsReady === want && !state.busyTray && sent;
    if (ready) { since = since ?? Date.now(); if (Date.now() - since >= stableMs) return state; } else since = null;
    item.detail = ready ? `${label} (${Math.floor((Date.now() - since) / 1000)}/${Math.round(stableMs / 1000)}s stable)`
      : state.thumbsReady === want && up && !sent ? `sending ${want === 1 ? 'image' : 'images'} to Grok (${up.done}/${want} uploaded)`
      : `uploading ${want === 1 ? 'image' : 'images'} (${state.thumbsReady}/${want} ready)`;
    renderQueue();
    await sleep(500);
  }
  throw Error(`Grok image attachment failed: ${state?.thumbsReady || 0}/${want} ready, ${state?.attachments || 0} attachment(s)`);
}

 
let grokPaywall = {};
const GROK_FRAME_LABELS = {first: 'First frame', intermediate: 'Intermediate frame', last: 'Last frame', loop: 'Loop'};
function grokFrameError(position, reason) {
  return Error(`Grok frame attachment failed: start image is not set as ${GROK_FRAME_LABELS[position]} (${reason}); not sent`);
}
function grokFrameTimeError(seconds, reason) {
  return Error(`Grok frame attachment failed: intermediate time is not ${seconds.toFixed(1)}s (${reason}); not sent`);
}
function verifyGrokFramePosition(state, position, intermediateSeconds) {
  if (state.attachments !== 1) throw grokFrameError(position, `expected one image, found ${state.attachments}`);
  if (intermediateSeconds !== null && (state.framePosition !== 'intermediate' || !Number.isFinite(state.intermediateSeconds) || Math.abs(state.intermediateSeconds - intermediateSeconds) > 0.05)) {
    const reason = state.framePosition !== 'intermediate' ? 'position is ' + (state.framePosition || 'unconfirmed') :
      Number.isFinite(state.intermediateSeconds) ? 'timeline shows ' + state.intermediateSeconds.toFixed(1) + 's' : 'timeline time unconfirmed';
    throw grokFrameTimeError(intermediateSeconds, reason);
  }
  if (state.framePosition !== position) throw grokFrameError(position, state.framePosition || 'position not confirmed');
}
 
 
async function grokTrustedSubmit(tabId, framePosition, intermediateSeconds) {
  if (typeof flowCdpClick !== 'function' || !chrome.debugger) {
    if (framePosition) verifyGrokFramePosition(await exec(tabId, pg_grokState, [], 'MAIN'), framePosition, intermediateSeconds);
    return exec(tabId, pg_grokSubmit, [], 'MAIN');
  }
  const target = {tabId}; let attached = false;
  try {
    try { await chrome.debugger.attach(target, '1.3'); attached = true; }
    catch (error) { if (!/another debugger|already attached/i.test(String(error?.message || error))) throw error; }
    if (attached) await sleep(800);
    const s = await exec(tabId, pg_grokState, [], 'MAIN');
    if (framePosition) verifyGrokFramePosition(s, framePosition, intermediateSeconds);
    if (!s.submit || !s.submitPoint) return {ok: false};
    await flowCdpClick(tabId, s.submitPoint.x, s.submitPoint.y, true);
    return {ok: true, trusted: true};
  } finally { if (attached) await chrome.debugger.detach(target).catch(() => {}); }
}
async function runGrokPrompt(item, slot, token) {
  if (grokPaywall.token !== token) grokPaywall = {token};
  item.platform = 'grok';
  item.attempts = (item.attempts || 0) + 1; item.retryAt = null;
  const video = grokIsVideoMode(), kind = video ? 'video' : 'image';
  item.status = 'running'; item.progressPercent = null; item.detail = 'opening Grok Imagine'; renderQueue();
  let tab = null;
  try {
    assertRunActive(token);
     
    const cached = item.grokResult;
    if (cached && ((cached.prompt !== undefined && cached.prompt !== grokPromptText(item)) || (cached.mode !== undefined && cached.mode !== settings.mode))) {
      delete item.grokResult;
      log(`${item.id}: prompt or mode changed; previous grok result will not be reused.`);
    }
    if (!await ensureGrokAccess()) throw Error('Grok setup failed: allow Grok access (Chrome asks once when you pick Grok as the platform), then press Retry.');
    tab = await getGrokTab(slot);
    if (!item.grokResult) {
       
      const background = typeof confirmBackgroundTab === 'function' && await confirmBackgroundTab(tab.id);
      await chrome.tabs.update(tab.id, {url: GROK_URL, ...(settings.openTabWhileGenerating && !background ? {active: true} : {})});
      await waitForTabComplete(tab.id); await sleep(2500); assertRunActive(token); await zoomGrokTab(tab.id);
      let state = await exec(tab.id, pg_grokState, [], 'MAIN');
      for (let i = 0; i < 6 && !state.editor && !state.signedOut; i++) { await sleep(1000); state = await exec(tab.id, pg_grokState, [], 'MAIN'); }
      if (state.signedOut) throw Error('Grok setup failed: sign in to Grok in this browser, then press Retry.');
      if (!state.editor) throw Error('Grok setup failed: the Imagine composer did not load. Sign in to Grok in this browser, then retry.');
      if (state.dialogText) { if (grokLimitText(state.dialogText) || /upgrade|supergrok/i.test(state.dialogText)) await exec(tab.id, pg_grokCloseDialog, [], 'MAIN'); }
       
      item.detail = `setting Grok ${kind} options`; renderQueue();
      const modeSet = await exec(tab.id, pg_grokSetMode, [kind], 'MAIN');
      if (!modeSet?.ok) throw Error(`Grok setup failed: could not switch to ${kind} mode (${modeSet?.error || 'not selected'})`);
      if ((await exec(tab.id, pg_grokState, [], 'MAIN')).attachments) await exec(tab.id, pg_grokClearAttachments, [], 'MAIN');
      if (!video) {       
        const want = settings.grokImageQuality === 'quality' ? 'quality' : 'speed';
        const q = await exec(tab.id, pg_grokSetImageQuality, [want], 'MAIN');
        if (!q?.ok) log(`${item.id}: Grok ${want === 'quality' ? 'Quality 2.0' : 'Speed'} could not be selected (${q?.error || 'not applied'}); using Grok's current setting.`);
      }
      if (video) {
        const wantRes = {'480p': 480, '720p': 720, '1080p': 1080, '2k': 1080, '4k': 1080}[String(settings.videoGenerationResolution)] || 0;
        if (wantRes && !grokPaywall.res) {
          const r = await exec(tab.id, pg_grokPickRadio, ['res', wantRes], 'MAIN');
           
          if (r && !r.ok) { grokPaywall.res = true; await exec(tab.id, pg_grokCloseDialog, [], 'MAIN'); log(`${item.id}: Grok ${r.chosen}p is not available on this account (it needs a paid Grok plan); keeping Grok's current resolution.`); }
          else if (r?.ok && !r.exact) log(`${item.id}: Grok offers ${r.options.map(n => n + 'p').join('/')} on this account; using ${r.chosen}p.`);
        }
        const d = grokPaywall.dur ? null : await exec(tab.id, pg_grokPickRadio, ['dur', Number(item.generationDuration) || Number.parseInt(item.videoMode,10) || Number(settings.flowDurationSeconds) || 6], 'MAIN');
        if(item.dramaVideo&&(!d?.ok||!d.exact||Number(d.chosen)!==item.dramaVideo.clip))throw Error('Grok cannot confirm the imported scene length. No video was submitted.');
        if(item.builderProjectId&&(!d?.ok||!d.exact||Number(d.chosen)!==Number(item.builderDurationSeconds||settings.flowDurationSeconds)))throw Error('Grok cannot use this Builder scene duration on the current account. Choose Flow or Gemini, or enable the matching Grok duration before retrying.');
        if (d && !d.ok) { grokPaywall.dur = true; await exec(tab.id, pg_grokCloseDialog, [], 'MAIN'); log(`${item.id}: Grok ${d.chosen}s is not available on this account (it needs a paid Grok plan); keeping Grok's current duration.`); }
        else if (d?.ok && !d.exact) log(`${item.id}: Grok offers ${d.options.map(n => n + 's').join('/')} on this account; using ${d.chosen}s.`);
      }
      const ratio = GROK_RATIOS[settings.aspectRatio] || '9:16';
      const configuredFramePosition = ['intermediate', 'last', 'loop'].includes(settings.grokFramePosition) ? settings.grokFramePosition : 'first';
      const framePosition = settings.mode === 'frame-to-video' ? configuredFramePosition : '';
      const requestedTime = framePosition === 'intermediate' ? settings.grokIntermediateSeconds : 0;
      let intermediateSeconds = null;
      const references = framePosition ? imagesForItem(item).slice(0, 1) : settings.mode === 'ingredients-to-video' || settings.mode === 'image-to-image' ? imagesForItem(item) : [];
      if (framePosition && !references.length) throw grokFrameError(framePosition, 'no start image assigned to this prompt');
       
       
      if (settings.mode === 'image-to-image' && !references.length && !item.builderProjectId) throw Error('Grok Image to Image needs at least 1 reference image assigned to this prompt; not sent');
      const prompt = grokPromptText(item);
       
       
      let mentionSegments = null;
      if (references.length && (settings.mode === 'image-to-image' || settings.mode === 'ingredients-to-video')) {
        const modeName = settings.mode === 'image-to-image' ? 'Image to Image' : 'Ingredients to Video';
        try { mentionSegments = grokMentionSegments(prompt, references.map(image => image.name)); }
        catch (error) { throw Error(`Grok ${modeName}: ${error.message} (no attached picture has that name); not sent`); }
      }
      if (!references.length) {
        const a = await exec(tab.id, pg_grokSetAspect, [ratio], 'MAIN');
        if (!a?.ok) throw Error(`Grok setup failed: aspect ratio ${ratio} could not be set (${a?.error || 'not applied'})`);
      }
      const stableMs = Math.max(3000, (settings.uploadSettleSeconds || 3) * 1000);
      let wantImages = 0;
      if (references.length) {
        if (settings.mode === 'ingredients-to-video' && references.length < 2) throw Error('Grok needs at least 2 reference images for Ingredients to Video (one image is a start frame: use Frame to Video).');
        const files = references.map(image => { const {b64, type} = dataUrlToB64(image.dataUrl); return {name: image.name, base64: b64, type}; });
        item.detail = `uploading ${files.length} image(s): ${files.map(f => f.name).join(', ')}`; renderQueue();
        const pasted = await exec(tab.id, pg_grokAttach, [files], 'MAIN');
        if (!pasted?.ok) throw Error(`Grok image attachment failed: ${pasted?.error || 'upload not accepted'}`);
        wantImages = files.length;
        await grokWaitForAttachments(tab.id, item, wantImages, stableMs, 180000, token, wantImages === 1 ? 'verifying start image' : 'verifying reference images');
        if (framePosition) {
          let frame;
          try { frame = await exec(tab.id, pg_grokState, [framePosition], 'MAIN'); }
          catch (error) { throw grokFrameError(framePosition, error.message); }
          if (!frame?.ok || frame.after !== framePosition) throw grokFrameError(framePosition, frame?.error || 'position not confirmed');
          if (framePosition === 'first' && frame.before !== framePosition) log(`${item.id}: Grok moved the start image from ${frame.before || 'an unconfirmed position'} to First frame.`);
          if (framePosition !== 'first' && item.grokFramePositionLogged !== framePosition) {
            log(`${item.id}: Grok start image set to ${GROK_FRAME_LABELS[framePosition]}.`);
            item.grokFramePositionLogged = framePosition;
          }
          if (Number.isFinite(requestedTime) && requestedTime > 0) {
            let time;
            try { time = await exec(tab.id, pg_grokState, ['', requestedTime], 'MAIN'); }
            catch (error) { throw grokFrameTimeError(requestedTime, error.message); }
            if (!time?.ok || !Number.isFinite(time.target)) {
              throw grokFrameTimeError(Number.isFinite(time?.target) ? time.target : requestedTime, time?.error || 'timeline time unconfirmed');
            }
            intermediateSeconds = time.target;
            const loggedTime = `${requestedTime}/${intermediateSeconds}`;
            if (item.grokIntermediateTimeLogged !== loggedTime) {
              log(`${item.id}: Grok intermediate image set to ${intermediateSeconds.toFixed(1)}s (asked ${requestedTime}s${time.capped ? ', capped to slider range' : ''}).`);
              item.grokIntermediateTimeLogged = loggedTime;
            }
          }
        }
        log(`${item.id}: Grok ${wantImages} image(s) uploaded and stable: ${files.map(f => f.name).join(', ')}.`);
        if (wantImages >= 2 || settings.mode === 'image-to-image') {       
          const a = await exec(tab.id, pg_grokSetAspect, [ratio], 'MAIN');
          if (!a?.ok) log(`${item.id}: Grok aspect ratio ${ratio} could not be confirmed (${a?.error || 'not applied'}); using Grok's current setting.`);
        }
      }
      item.detail = 'typing the prompt into Grok'; renderQueue();
       
      const shownPrompt = mentionSegments ? mentionSegments.map(s => s.type === 'photo' ? ` ${s.label} ` : s.text).join('') : prompt;
      const typed = await exec(tab.id, mentionSegments ? pg_grokTypeWithMentions : pg_grokType, [mentionSegments || prompt], 'MAIN');
      const compact = s => String(s || '').replace(/\s+/g, '').toLowerCase();
      if (mentionSegments && !typed?.ok) throw Error(`Grok prompt could not be entered: ${typed?.error || 'mention not inserted'}; not sent`);
      const plainMentions = mentionSegments && Array.isArray(typed?.plain) ? typed.plain : [];
      if (mentionSegments && typed.chips + plainMentions.length !== mentionSegments.filter(s => s.type === 'photo').length) throw Error(`Grok prompt could not be entered: ${typed.chips} image chip(s) for ${mentionSegments.filter(s => s.type === 'photo').length} mention(s); not sent`);
      if (!typed?.ok || !compact(typed.text).includes(compact(shownPrompt).slice(0, 200))) throw Error('Grok prompt could not be entered (composer text does not match); not sent');
      if (plainMentions.length) log(`${item.id}: Grok's @ menu offered no attached pictures${typed.plainMenu ? ` ("${typed.plainMenu}")` : ''}; wrote ${plainMentions.join(', ')} as plain text instead (pictures stay attached in that order).`);
      if (mentionSegments && typed.chips) log(`${item.id}: Grok mentions inserted as ${mentionSegments.filter(s => s.type === 'photo').map(s => s.label).filter(l => !plainMentions.includes(l)).join(', ')}.`);
       
      if (wantImages) await grokWaitForAttachments(tab.id, item, wantImages, 3000, 120000, token, 'final image check');
      state = await exec(tab.id, pg_grokState, [], 'MAIN');
      if (framePosition) verifyGrokFramePosition(state, framePosition, intermediateSeconds);
      if (!compact(state.editorText).includes(compact(shownPrompt).slice(0, 200))) throw Error('Grok prompt was cleared before sending; not sent');
      if (!state.submit) {       
        for (let i = 0; i < 40 && !state.submit; i++) { await sleep(750); assertRunActive(token); state = await exec(tab.id, pg_grokState, [], 'MAIN'); }
        if (!state.submit) throw Error(`Grok Send is not ready (${state.submitFound ? 'the Send button stays disabled' : 'no Send button found'}); not sent`);
      }
      const genResNow = state.resNow || 0;       
      await exec(tab.id, pg_grokInstallWatcher, [], 'MAIN');
      const submitted = await grokTrustedSubmit(tab.id, framePosition, intermediateSeconds);
      if (!submitted?.ok) throw Error('Grok Send could not be clicked; not sent');
       
       
      const head = compact(shownPrompt).slice(0, 60);
      const taken = s => !!s.postId || !compact(s.editorText).includes(head);
      for (let round = 0; round < 2; round++) {
        let ok = false;
        for (const waitStart = Date.now(); Date.now() - waitStart < 15000;) {
          await sleep(1500); assertRunActive(token);
          state = await exec(tab.id, pg_grokState, [], 'MAIN');
          if (taken(state)) { ok = true; break; }
        }
        if (ok) break;
        if (round === 1) throw Error('Grok did not accept the Send click (the prompt is still in the box); not sent');
        log(`${item.id}: Grok did not take the prompt yet; clicking Send again.`);
        await grokTrustedSubmit(tab.id, framePosition, intermediateSeconds);
      }
      log(`${item.id}: Grok ${kind} request submitted.`);
      let upsellClosed = false;
      const started = Date.now(); let stableSince = 0, lastKey = '', answerSince = 0, lastAnswer = '';
      while (Date.now() - started < settings.maxWaitMinutes * 60000) {
        await sleep(2500); assertRunActive(token); await zoomGrokTab(tab.id);
        state = await exec(tab.id, pg_grokState, [], 'MAIN');
        const elapsed = Math.round((Date.now() - started) / 1000);
         
        const mine = !!state.postId || (compact(state.pageText).includes(head) && !compact(state.editorText).includes(head));
         
        const promptCompact = compact(shownPrompt);
         
         
        const resultText = (state.notes || []).filter(n => !promptCompact.includes(compact(n)) && !compact(n).includes(head)).join(' ');
         
         
        if (state.dialogText) {
          if (grokLimitText(state.dialogText) && !(video ? state.videoSrc : state.cards.some(c => c.ready))) {
            await exec(tab.id, pg_grokCloseDialog, [], 'MAIN');
            throw Object.assign(Error(`Grok ${kind} limit reached: ${state.dialogText.slice(0, 160)}`), {grokLimit: true});
          }
          if (/upgrade|supergrok/i.test(state.dialogText)) {
            await exec(tab.id, pg_grokCloseDialog, [], 'MAIN');
            if (!upsellClosed) { upsellClosed = true; log(`${item.id}: closed a Grok upgrade dialog while waiting (not a limit message).`); }
          }
        }
        if (video && state.videoSrc && !state.percent.length) {
          if (lastKey !== state.videoSrc) { lastKey = state.videoSrc; stableSince = Date.now(); }
          if (Date.now() - stableSince >= 2500) { item.grokResult = {kind, url: state.url.split('?')[0], src: state.videoSrc, postId: state.postId}; break; }
        } else if (!video && state.postId && state.postImage?.ready) {
           
           
          const key = state.postImage.src;
          if (lastKey !== key) { lastKey = key; stableSince = Date.now(); }
          if (Date.now() - stableSince >= 3000) {
            item.grokResult = {kind, image: true, src: state.postImage.src, dataUrl: '', postHref: `/imagine/post/${state.postId}`, size: `${state.postImage.w}x${state.postImage.h}`, count: 1};
            break;
          }
        } else if (!video && mine && state.path === '/imagine' && state.cards.length && state.cards[0].ready) {
           
          const key = `${state.cards[0].href}|${state.cards[0].w}`;
          if (lastKey !== key) { lastKey = key; stableSince = Date.now(); }
          if (Date.now() - stableSince >= 3000) {
             
            const first = await exec(tab.id, pg_grokFirstImage, [state.cards[0].href || ''], 'MAIN');
            if (!first?.ok) { lastKey = ''; stableSince = 0; continue; }
            item.grokResult = {kind, image: true, src: first.src.startsWith('data:') ? '' : first.src, dataUrl: first.src.startsWith('data:') ? first.src : '', postHref: first.href, size: `${first.w}x${first.h}`, count: state.cards.length};
            break;
          }
        } else { lastKey = ''; stableSince = 0; }
        if (!video && mine && state.cards.length && !state.cards.some(c => c.ready) && Date.now() - started > 150000)
          throw Error('Grok policy rejection: Grok never produced a picture for this prompt (only blank placeholders after 2.5 minutes); it is probably moderated.');
        if (mine) {
          const answerKind = grokAnswerKind(resultText.slice(-1500));
          if (answerKind === 'limit' && !(video ? state.videoSrc : state.cards.length)) throw Object.assign(Error(`Grok ${kind} limit reached: ${resultText.slice(-200)}`), {grokLimit: true});
          if (answerKind === 'refused') throw Error(`Grok policy rejection: ${resultText.slice(-300)}`);
          if (answerKind === 'failed') throw Error(`Grok generation failed: ${resultText.slice(-200)}`);
        }
        item.progressPercent = state.percent.length ? Math.min(95, Number(state.percent[0].replace('%', '')) || null) : item.progressPercent;
        item.detail = `generating ${kind} in Grok (${Math.floor(elapsed / 60)}m ${elapsed % 60}s)${state.percent.length ? ` ${state.percent[0]}` : ''}`; renderQueue();
      }
      if (!item.grokResult) throw Error(`Timed out waiting for the Grok ${kind}`);
      item.grokResult.prompt = grokPromptText(item); item.grokResult.mode = settings.mode;
      if (video) {
        const dims = (state.videoDims || []).slice(0, 2).filter(Boolean);
        const short = dims.length ? Math.min(...dims) : 0;       
        item.grokResult.genRes = genResNow || (short ? (short <= 480 ? 480 : short <= 760 ? 720 : 1080) : 0);
      }
      log(`${item.id}: Grok ${kind} ready${item.grokResult.count > 1 ? ` (${item.grokResult.count} images; saving the first)` : ''}.`);
    }
     
    const result = item.grokResult;
     
    if (typeof autoDownloadOff === 'function' && autoDownloadOff(result.image ? 'image' : 'video', item)) {
      finishWithoutDownload(item, 'Grok', result.image ? 'image' : 'video'); return;
    }
    const wantDownload = {'720p': 720, '1080p': 1080, '2k': 1080, '4k': 1080}[String(settings.videoResolution)] || 0;
    if (!result.image && wantDownload && !result.upscaled && !result.genRes) log(`${item.id}: Grok upscale to ${wantDownload}p skipped: the generated resolution could not be read; saving the video as generated.`);
    if (!result.image && wantDownload && !result.upscaled && result.genRes && wantDownload > result.genRes) {
      item.detail = `upscaling the Grok video to ${wantDownload}p`; renderQueue();
      const page = await chrome.tabs.get(tab.id);
      if (!String(page.url).includes(result.postId || '#')) { await chrome.tabs.update(tab.id, {url: result.url}); await waitForTabComplete(tab.id); await sleep(3000); }
      await zoomGrokTab(tab.id);
      let up = null;
      for (let attempt = 0; attempt < 6; attempt++) {       
        up = await exec(tab.id, pg_grokUpscale, [wantDownload], 'MAIN');
        if (up?.ok || !/no Upscale button/.test(up?.error || '')) break;
        await sleep(3000); assertRunActive(token);
      }
      if (!up?.ok) {
        await exec(tab.id, pg_grokCloseDialog, [], 'MAIN');
        log(`${item.id}: Grok upscale to ${wantDownload}p is not available (${up?.paywall ? 'it needs a higher Grok plan' : up?.error || 'not offered'}); saving the ${result.genRes}p video instead.`);
        result.upscaled = 'skipped';
      } else {
        const upStarted = Date.now(); let hd = '';
        while (Date.now() - upStarted < 5 * 60000) {
          await sleep(3000); assertRunActive(token);
          const s2 = await exec(tab.id, pg_grokState, [], 'MAIN');
          if (s2.hdVideoSrc && !s2.upscaling) { hd = s2.hdVideoSrc; break; }
          item.detail = `upscaling the Grok video to ${wantDownload}p (${Math.round((Date.now() - upStarted) / 1000)}s)`; renderQueue();
        }
        if (hd) { result.src = hd; result.upscaled = wantDownload; log(`${item.id}: Grok video upscaled to ${wantDownload}p.`); }
        else { log(`${item.id}: Grok upscale did not finish in 5 minutes; saving the ${result.genRes}p video instead.`); result.upscaled = 'skipped'; }
      }
    }
     
    item.detail = `saving the Grok ${kind}`; renderQueue();
    let src = result.src;
    if (result.image && !src && !result.dataUrl) {       
      await chrome.tabs.update(tab.id, {url: `https://grok.com${result.postHref}`}); await waitForTabComplete(tab.id); await sleep(2500);
      const full = await exec(tab.id, pg_grokPostImage, [], 'MAIN');
      if (!full?.ok) throw Error('Grok download failed: the image is not on the post page. It is kept in your Grok library.');
      src = full.src;
    }
    let saved;
    if (result.image) {
      const buf = result.dataUrl ? grokDataUrlToBuffer(result.dataUrl) : await downloadMediaBuffer(tab.id, {src, host: 'Grok'}, item.id);
      if (!P().bufferHasImageSignature(buf)) throw Error('Grok download failed: the data is not an image');
      saved = await saveOutput(item, buf, guessImageExt(buf, src || result.dataUrl), typeof platformFileName === 'function' ? platformFileName(src) : '');
      result.dataUrl = '';       
    } else {
      const buf = await downloadMediaBuffer(tab.id, {src, host: 'Grok'}, item.id);
      if (buf.byteLength < 100 * 1024 || !P().bufferHasMp4Signature(buf)) throw Error('Grok download failed: the data is not an MP4 video');
      saved = await saveOutput(item, buf, 'mp4', typeof platformFileName === 'function' ? platformFileName(src) : '');
    }
    item.status = 'done'; item.outputName = saved.name; item.progressPercent = 100;
    item.detail = `saved ${saved.name} → ${saved.where}`;
    if (typeof reportRepairOutcome === 'function') reportRepairOutcome(item);
    log(`${item.id}: done - ${item.detail}`);
  } catch (e) {
    const errorText = String(e?.message || e);
    if (stopRequested || token !== runToken || /cancelled by user/i.test(errorText)) {
      item.status = 'pending'; item.retryAt = null; item.detail = 'cancelled - ready to resume';
    } else if (e.grokLimit) {
      stopRequested = true; queueStopReason = `Grok ${kind} limit reached`;
      item.status = 'pending'; item.retryAt = null; item.detail = errorText;
      log(`${item.id}: ${errorText}. Queue paused; resume when the limit resets.`);
    } else if (/^Grok policy rejection/.test(errorText) && running && typeof repairFailedPrompt === 'function' && await repairFailedPrompt(item, errorText, token)) {
      if (typeof flashQueueRejection === 'function') flashQueueRejection();
    } else if (/^Grok policy rejection/.test(errorText)) {
      item.status = 'error'; item.retryAt = null; item.detail = `Needs prompt edit: ${errorText}`;
      log(`${item.id}: ${errorText}. Not resent unchanged.`);
    } else if (running && !/^Grok download failed|^Grok setup failed: (?:sign in|allow Grok)/.test(errorText) && (item.technicalFailures = (item.technicalFailures || 0) + 1) < settings.maxAttempts) {
      item.status = 'pending'; item.retryAt = Date.now() + settings.retryDelaySeconds * 1000;
      item.detail = `retry ${item.technicalFailures + 1}/${settings.maxAttempts} scheduled — ${errorText.slice(0, 120)}`;
      log(`${item.id}: Grok attempt failed (${item.technicalFailures}/${settings.maxAttempts}): ${errorText}`);
    } else {
      item.status = 'error'; item.retryAt = null; item.detail = errorText;
      log(`${item.id}: Grok ${errorText}`);
    }
  } finally {
    renderQueue(); schedulePersist();
  }
}
