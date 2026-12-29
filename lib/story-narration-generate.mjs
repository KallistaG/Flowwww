 
 
 
 
import * as N from './story-narration.mjs';
import * as F from './story-finish.mjs';
import {inspectNarration} from './story-render.mjs';
import {sceneFit, MAX_SPEECH_RATE} from './narration-fit.mjs';

export const jobKey = projectId => 'narrationJob:' + projectId;
const DELIVERY_LABELS = {calm: 'Calm', warm: 'Warm', curious: 'Curious', serious: 'Serious'};

export function generationOrder(api) {
  if (api.draft().mode !== 'scenes') return api.order();
  const plans = api.scenePlan?.();
  return api.order().filter(id => (!api.generationScene || id === api.generationScene) && (!plans || plans.some(p => p.id === id && p.hasClip)));
}
export function generationControls(a, node, box, redraw) {
  const label = node('label', 'Timing', 'narr-mode'), mode = node('select');
  for (const [value, text] of [['scenes', 'One recording per scene'], ['story', 'Whole story take']]) { const o = node('option', text); o.value = value; mode.append(o); }
  mode.value = a.draft().mode || 'story'; mode.onchange = () => { a.draft().mode = mode.value; a.generationScene = ''; a.refreshSceneUI?.(); redraw(); }; label.append(mode); box.append(label);
  if (mode.value === 'scenes') {
    const target = node('label', 'Generate'), select = node('select');
    const all = node('option', 'All scenes'); all.value = ''; select.append(all);
    for (const id of a.order()) { const o = node('option', 'Scene ' + (a.order().indexOf(id) + 1) + ' only'); o.value = id; select.append(o); }
    select.value = a.generationScene || ''; select.onchange = () => { a.generationScene = select.value; redraw(); }; target.append(select); box.append(target);
  }
}

export function sceneRequests(body) {
  return body.scenes.filter(s => s.text).map(s => ({...body, requestId: body.requestId + '_' + s.id, scenes: [s], storyScenes: body.scenes}));
}

 
export function generationRequest(draft, order, {voiceId, language, delivery}, requestId) {
  return {requestId, voiceId, language, delivery, revision: draft.draft.revision || 1,
    scenes: order.map(id => ({id, text: F.spokenText(draft.draft.sceneTexts[id] || '').replace(/\s+/g, ' ').trim()}))};
}
 
export function estimateSeconds(body) {
  const words = body.scenes.reduce((n, s) => n + (s.text ? s.text.split(' ').length : 0), 0);
  return words ? Math.ceil(words / 2.2 * 1.15) + 1 : 0;
}

 
 
 
export const VOICE_PACE = {'hype-announcer': 1, 'meditation-guide': 0.98, 'grizzled-detective': 1.1, 'cheeky-sidekick': 1.15, 'late-night-dj': 1.16, 'regal-monarch': 1.25};
export function speechSeconds(body, voiceId) {
  const words = body.scenes.reduce((n, s) => n + (s.text ? s.text.split(' ').length : 0), 0);
  return Math.round(words / 2.4 * (VOICE_PACE[voiceId] || 1.1) * 10) / 10;
}
const paceWord = id => (VOICE_PACE[id] || 1.1) >= 1.15 ? ' · slow' : (VOICE_PACE[id] || 1.1) <= 1 ? ' · brisk' : '';

export const narrationWords = text => F.spokenText(text || '').trim().split(/\s+/).filter(Boolean).length;
export function sceneChecks(record, order, plans, voiceId) {
  const wps = 2.4 / (VOICE_PACE[voiceId] || 1.1);
  return order.map(id => {
    const plan = plans.find(p => p.id === id) || {}, seconds = Number(plan.seconds) || 0, lead = Math.min(0.15, seconds * 0.05);
    const words = narrationWords(record.draft.sceneTexts[id]), budget = Math.max(0, Math.floor((seconds - lead) * wps * MAX_SPEECH_RATE));
    const recording = [...record.takes].reverse().find(t => t.sceneId === id && t.scriptHash === N.scriptHash(record.draft, [id]));
    const estimate = speechSeconds({scenes: [{text: F.spokenText(record.draft.sceneTexts[id])}]}, voiceId);
    const fit = recording && seconds > 0 ? sceneFit(recording.durationSeconds, seconds, id) : null;
    const long = !!seconds && (fit ? fit.status === 'long' : words > budget);
    const targetWords = long && recording ? words > 1 ? Math.max(1, Math.min(words - 1, Math.floor(words * Math.max(0, seconds - lead) * MAX_SPEECH_RATE / recording.durationSeconds))) : 0 : budget;
    const over = Math.max(0, (recording?.durationSeconds ?? estimate) - Math.max(0, seconds - lead));
    const text = !plan.hasClip ? 'Waiting for the video clip of scene ' + (order.indexOf(id) + 1)
      : !recording ? 'Not made yet'
      : fit.status === 'long' ? 'Recording is about ' + Math.max(1, Math.round(over)) + ' s too long: ' + (targetWords ? 'shorten to ' + targetWords + ' words or regenerate' : 'regenerate this recording')
      : fit.status === 'stretch' ? 'Gently shortened to fit.'
      : fit.status === 'short' ? 'Short recording; the remaining time is silent.' : 'Fits; the remaining time is silent.';
    return {id, hasClip: !!plan.hasClip, planned: !plan.hasClip, seconds, words, budget, targetWords, estimate, recording, long, text, tone: !plan.hasClip || !recording ? 'muted' : fit.status === 'long' ? 'bad' : fit.status === 'short' ? 'warn' : 'ok'};
  });
}
export function sceneSummary(api, voiceId) {
  const checks = sceneChecks(api.draft(), api.order(), api.scenePlan?.() || [], voiceId);
  const skipped = checks.filter(s => !s.hasClip && s.words).map(s => api.order().indexOf(s.id) + 1);
  return {checks, text: checks.filter(s => s.hasClip && s.words && !s.long).length + ' of ' + checks.length + ' scenes ready',
    skipped: skipped.length ? 'Scenes ' + skipped.join(', ') + ' will be made when their clips are ready.' : ''};
}

export function fitTextError(error) {
  return error?.status === 404 || /route (?:not found|does not exist)|cannot post.*narration\/fit-text|narration\/fit-text.*not found/i.test(error?.message || '')
    ? 'Make lines fit is not available on this server yet. Shorten the line by hand.' : error?.message || 'The shorter lines could not be made. Your text was kept.';
}

function base(value) {
  const url = new URL(String(value || '').trim()), loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback))) throw Error('The server address is not valid.');
  return url.href.replace(/\/+$/, '');
}
 
export function serverClient(storage = globalThis.chrome?.storage?.local, fetchImpl = globalThis.fetch) {
  async function call(path, body, raw = false) {
    const c = await storage.get(['remoteRepairUrl', 'remoteRepairToken']);
    if (!c.remoteRepairUrl || !c.remoteRepairToken) throw Object.assign(Error('Connect cloud repair in the Auto-Fix tab first.'), {code: 'NO_SERVER'});
    const root = base(c.remoteRepairUrl);let r;
    try { r = await fetchImpl(root + path, {method: body === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(path === '/narration/fit-text' ? 120000 : 20000),
      headers: {Authorization: 'Bearer ' + c.remoteRepairToken, 'Content-Type': 'application/json'}, body: body === undefined ? undefined : JSON.stringify(body)}); }
    catch { throw Object.assign(Error('Could not reach the server. Your request may still be running; open Narration again to check.'), {transport: true}); }
    if (raw && r.ok) return r.blob();
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(Error(j.error || 'The server could not do this (' + r.status + ').'), {status: r.status, code: j.code});
    return j;
  }
   
  return {request: (path, body) => call(path, body), capabilities: () => call('/narration/capabilities'), create: body => call('/narration/jobs', body), job: id => call('/narration/jobs/' + id),
    audio: id => call('/narration/jobs/' + id + '/audio', undefined, true), cancel: id => call('/narration/jobs/' + id + '/cancel', {}), fitText: async body => {
      try { return await call('/narration/fit-text', body); } catch (e) { e.message = fitTextError(e); throw e; }
    }};
}

 
export function allowanceText(allowance, est) {
  const back = allowance.resetsAt ? new Date(allowance.resetsAt).toLocaleDateString(undefined, {month: 'long', day: 'numeric'}) : 'next month';
  if (!(allowance.limitSeconds > 0)) return 'AI narration is included with Pro. You can still import your own narration.';
  return allowance.remainingSeconds < 1
    ? 'You have used all ' + Math.round(allowance.limitSeconds) + ' s of AI narration for this month. It comes back on ' + back + '. You can still import your own narration.'
    : 'This narration needs about ' + est + ' s, but only ' + Math.floor(allowance.remainingSeconds) + ' s are left this month (back to ' + Math.round(allowance.limitSeconds) + ' s on ' + back + '). Shorten the lines or import your own narration.';
}

export function createNarrationGenerator({client = serverClient(), storage = globalThis.chrome?.storage?.local, inspect = inspectNarration, pollMs = 2500, confirmFn = q => confirm(q)} = {}) {
  const $ = id => document.getElementById(id), node = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  let caps = null, capsError = '', loading = false, job = null, timer = 0, api = null, choice = {}, run = 0;

  async function opened(a) {
    api = a; const mine = ++run; caps = null; capsError = ''; loading = true; job = null; clearTimeout(timer); render(a);
    try { caps = await client.capabilities(); } catch (e) { capsError = e.message; }
    if (mine !== run) return;
    loading = false;
    choice = {voiceId: a.draft()?.draft.voiceId || choice.voiceId || caps?.voices?.[0]?.id, language: choice.language || (caps?.languages?.includes(a.language?.()) ? a.language() : caps?.languages?.[0]), delivery: choice.delivery || caps?.deliveries?.[0]};
     
    const pending = (await storage.get(jobKey(a.projectId())))[jobKey(a.projectId())];
    if (pending && caps) {
      try {
        if (!pending.jobId) { const joined = await client.create(pending.body); pending.jobId = joined.id; await storage.set({[jobKey(a.projectId())]: pending}); }
        job = {id: pending.jobId, state: 'queued', detail: 'Checking…'}; poll(mine, pending);
      } catch (e) { capsError = e.message; job = {state: 'unknown', detail: e.message}; a.info(e.message, true); }
    }
    render(a); a.redrawTakes?.();
  }
  function stop() { run++; clearTimeout(timer); }

  function render(a = api) {
    const box = $('narrGenerate'); if (!box || !a?.draft()) return;
     
    box.hidden = !loading && !caps?.available && !job;
    box.replaceChildren(); if (box.hidden) return;
    if (loading) { box.append(node('p', 'Checking AI voices…', 'trim-note')); return; }
    if (job) {
      box.append(node('p', jobText(job), 'narr-gen-state' + (['failed', 'invalid', 'unknown'].includes(job.state) ? ' error' : '')));
      if (['queued'].includes(job.state)) { const c = node('button', 'Cancel request'); c.type = 'button'; c.onclick = () => cancel().catch(e => a.info(e.message, true)); box.append(c); }
      if (['failed', 'invalid', 'cancelled', 'unknown'].includes(job.state)) { const d = node('button', 'Dismiss'); d.type = 'button'; d.onclick = () => forget().then(() => render()); box.append(d); }
      return;
    }
    const row = node('div', undefined, 'narr-gen-row');
    const pick = (title, key, list, labelOf) => { const f = node('label', title), s = node('select'); for (const v of list || []) { const o = node('option', labelOf(v)); o.value = typeof v === 'object' ? v.id : v; s.append(o); } s.value = choice[key] || ''; s.onchange = () => { choice[key] = s.value; render(); }; f.append(s); return f; };
    row.append(pick('Voice', 'voiceId', caps.voices, v => v.label + paceWord(v.id)), ...(caps.deliveries?.length ? [pick('Delivery', 'delivery', caps.deliveries, v => DELIVERY_LABELS[v] || v)] : []), pick('Language', 'language', caps.languages, v => v));
    generationControls(a, node, row, () => render());
    a.setNarrationVoice?.(choice.voiceId);
    const body = generationRequest(a.draft(), generationOrder(a), choice, 'preview'), est = a.draft().mode === 'scenes' ? sceneRequests(body).reduce((n, b) => n + estimateSeconds(b), 0) : estimateSeconds(body), allowance = caps.allowance;
    const go = node('button', 'Generate', 'primary'); go.type = 'button';  
    const usedUp = !!allowance && allowance.remainingSeconds < 1, short = !!allowance && !usedUp && est > allowance.remainingSeconds;
    go.disabled = !est || est > caps.maxStorySeconds || usedUp || short;
    if (a.textBusy?.()) go.disabled = true;
    go.onclick = () => generate().catch(e => { job = {state: 'unknown', detail: e.message}; a.info(e.message, true); render(); });
     
    const summary = a.draft().mode === 'scenes' ? sceneSummary(a, choice.voiceId) : null;
    const clips = a.clipSeconds?.() || 0, speak = speechSeconds(body, choice.voiceId), fit = summary ? node('small', summary.text + (summary.skipped ? '. ' + summary.skipped : ''), 'trim-note') : !clips || !est ? null
      : speak > clips ? node('small', 'With this voice the narration will run about ' + speak + ' s, longer than the ' + Math.round(clips) + ' s of clips. Choose a faster voice or shorten the lines first.', 'trim-note narr-issue')
      : speak < clips * 0.8 ? node('small', 'With this voice the narration will run about ' + speak + ' s for ' + Math.round(clips) + ' s of clips, so there will be quiet stretches. Add a few words to the lines, or choose a slower voice.', 'trim-note')
      : node('small', 'With this voice the narration will run about ' + speak + ' s, a good fit for the ' + Math.round(clips) + ' s of clips.', 'trim-note');
    row.append(go);
    if (usedUp || short) { box.append(row, node('small', allowanceText(allowance, est), 'trim-note narr-issue'), node('small', caps.privacy, 'trim-note')); return; }
    box.append(row, ...(fit ? [fit] : []), node('small', 'Uses up to ' + est + ' s of your monthly AI narration' + (allowance ? ' · ' + Math.floor(allowance.remainingSeconds) + ' s left this month' : '') + (est > caps.maxStorySeconds ? ' · the limit is ' + caps.maxStorySeconds + ' s per story' : ''), 'trim-note'), node('small', caps.privacy, 'trim-note'));
  }
  function jobText(j) {
    if (j.state === 'succeeded') return 'Ready. Saving the take…';
    if (j.state === 'unknown') return (j.detail || 'Still checking') + '. It is not sent again; contact support if it does not appear.';
    if (j.state === 'invalid') return (j.detail || 'The audio could not be used') + '. You can import your own narration instead.';
    if (j.state === 'failed') return (j.detail || 'Not made') + ' Your monthly narration time was not used.';
    return j.detail || j.state;
  }

  async function generate() {
    if (job) return;
    const a = api, order = generationOrder(a), draft = a.draft(), requestId = 'narr_' + crypto.randomUUID().replace(/-/g, ''), body = generationRequest(draft, order, choice, requestId);
    const est = draft.mode === 'scenes' ? sceneRequests(body).reduce((n, b) => n + estimateSeconds(b), 0) : estimateSeconds(body), voice = caps.voices.find(v => v.id === choice.voiceId)?.label || choice.voiceId;
    if (!confirmFn('Make an AI narration of this text?\n\n' + voice + ' · ' + choice.language + ' · about ' + est + ' s.\nIt uses about ' + est + ' s of your monthly AI narration. Only the narration text is sent.')) return;
    const pending = {requestId, body, scriptHash: N.scriptHash(draft.draft, order), voiceId: choice.voiceId, at: Date.now()};
    if (draft.mode === 'scenes') {
      pending.queue = sceneRequests(body); pending.body = pending.queue.shift();
      const storyScenes = generationRequest(draft, a.order(), choice, requestId).scenes;
      for (const b of [pending.body, ...pending.queue].filter(Boolean)) b.storyScenes = storyScenes;
      pending.hashes = Object.fromEntries(order.map(id => [id, N.scriptHash(draft.draft, [id])]));
      pending.generationHash = N.textHash(choice);
      if (!pending.body) return;
      pending.sceneId = pending.body.scenes[0].id;
      pending.scriptHash = N.scriptHash(draft.draft, [pending.sceneId]);
    }
     
    job = {state: 'queued', detail: 'Saving the request…'}; render();
    await storage.set({[jobKey(a.projectId())]: pending});
    const mine = ++run; let j;
    try { j = await client.create(pending.body); }
    catch (e) { job = {state: 'unknown', detail: e.message}; throw e; }
    pending.jobId = j.id; await storage.set({[jobKey(a.projectId())]: pending});
    job = j; render(); poll(mine, pending);
  }
  function poll(mine, pending) {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (mine !== run) return;
      try { job = await client.job(pending.jobId); } catch (e) { if (e.status === 404) { await forget(); api.info('That narration request is no longer on the server.', true); render(); return; } }
      if (mine !== run) return;
      if (job?.ready) { await collect(job, pending).catch(e => api.info(e.message, true)); return; }
      render();
      if (['queued', 'submitting'].includes(job?.state) || !job) poll(mine, pending);
    }, pollMs);
  }
  async function collect(j, pending) {
    const mine = run;
    const blob = await client.audio(j.id), meta = await inspect(blob);
    if (mine !== run || !api.draft()) return;
    const take = {id: N.newTakeId(), source: 'google', jobId: j.id, voiceId: j.voiceId || pending.voiceId, model: j.model || '', name: caps?.voices?.find(v => v.id === (j.voiceId || pending.voiceId))?.label || '', mimeType: blob.type || 'audio/wav', durationSeconds: meta.duration, sampleRate: meta.sampleRate, channels: meta.channels, bytes: blob.size, scriptHash: pending.scriptHash, createdAt: Date.now()};
     
    if (pending.sceneId) { take.sceneId = pending.sceneId; take.generationHash = pending.generationHash; }
    if (!api.draft()?.takes?.some(t => t.jobId === j.id)) await api.addTake(take, blob);
    if (pending.queue?.length) {
      pending.body = pending.queue.shift(); pending.sceneId = pending.body.scenes[0].id;
      pending.scriptHash = pending.hashes[pending.sceneId];
      delete pending.jobId; await storage.set({[jobKey(api.projectId())]: pending});
      job = {state: 'unknown', detail: 'Checking the next scene request. Reopen Narration to reconcile it if interrupted.'};
      let next;
      try { next = await client.create(pending.body); }
      catch (e) { job.detail = e.message; render(); throw e; }
      pending.jobId = next.id;
      await storage.set({[jobKey(api.projectId())]: pending}); job = next; render(); poll(run, pending); return;
    }
    await forget(); job = null;
    try { caps = await client.capabilities(); } catch {   }
    render();    
  }
  async function cancel() { if (!job?.id) return; job = await client.cancel(job.id); if (job.state === 'cancelled') await forget(); render(); }
  async function forget() { job = null; clearTimeout(timer); if (api) await storage.remove(jobKey(api.projectId())); }

  return {opened, render, stop, available: () => !!caps?.available};
}
