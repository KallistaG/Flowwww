 
 
 
 
import * as N from './story-narration.mjs';
import {generationRequest, estimateSeconds, speechSeconds, generationControls, generationOrder, sceneSummary} from './story-narration-generate.mjs';
import {inspectNarration} from './story-render.mjs';

export const KEYS = 'narrationApiKeys';           
export const MAX_TAKE_SECONDS = 300, MAX_TEXT = 15000;
export const PROVIDERS = {
  google: {label: 'Google AI Studio', keyUrl: 'https://aistudio.google.com/apikey'},
  elevenlabs: {label: 'ElevenLabs', keyUrl: 'https://elevenlabs.io/app/settings/api-keys', origins: ['https://api.elevenlabs.io/*']}};
 
export const GOOGLE_VOICES = [
  {id: 'calm-male', label: 'Calm male', voice: 'Charon'}, {id: 'warm-female', label: 'Warm female', voice: 'Kore'},
  {id: 'bright-male', label: 'Bright male', voice: 'Puck'}, {id: 'soft-female', label: 'Soft female', voice: 'Aoede'},
  {id: 'grizzled-detective', label: 'Grizzled Detective · low, gravelly', voice: 'Algenib'}, {id: 'meditation-guide', label: 'Meditation Guide · airy, soothing', voice: 'Enceladus'},
  {id: 'hype-announcer', label: 'Hype Announcer · big energy', voice: 'Fenrir'}, {id: 'regal-monarch', label: 'Regal Monarch · poised, commanding', voice: 'Gacrux'},
  {id: 'late-night-dj', label: 'Late-Night DJ · smooth, velvety', voice: 'Algieba'}, {id: 'cheeky-sidekick', label: 'Cheeky Sidekick · bright, playful', voice: 'Sadachbia'}];
 
 
 
export const CUSTOM = 'narrationCustomVoices', MAX_CUSTOM = 10, CUSTOM_PICK = '__custom__';
export const ELEVEN_ID = /^[A-Za-z0-9]{8,40}$/;
 
export const GEMINI_VOICES = ['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Leda', 'Orus', 'Aoede', 'Callirrhoe', 'Autonoe', 'Enceladus', 'Iapetus',
  'Umbriel', 'Algieba', 'Despina', 'Erinome', 'Algenib', 'Rasalgethi', 'Laomedeia', 'Achernar', 'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima',
  'Achird', 'Zubenelgenubi', 'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat'];
export const geminiVoice = name => { const n = String(name ?? '').trim().toLowerCase(); return GEMINI_VOICES.find(v => v.toLowerCase() === n) || ''; };
const customOk = (provider, id) => provider === 'google' ? /^voice:/.test(id) && !!geminiVoice(id.slice(6)) : ELEVEN_ID.test(id);
export function customVoices(saved, provider) {
  const list = Array.isArray(saved?.[provider]) ? saved[provider] : [];
  return list.filter(v => typeof v?.id === 'string' && customOk(provider, v.id)).map(v => ({id: v.id, name: String(v.name || v.id).slice(0, 60)})).slice(0, MAX_CUSTOM);
}
export const withCustomVoice = (saved, provider, voice) => ({...(saved || {}), [provider]: [{id: voice.id, name: String(voice.name || voice.id).slice(0, 60)}, ...customVoices(saved, provider).filter(v => v.id !== voice.id)].slice(0, MAX_CUSTOM)});
export const withoutCustomVoice = (saved, provider, id) => ({...(saved || {}), [provider]: customVoices(saved, provider).filter(v => v.id !== id)});
export const UNCHECKED_NOTE = 'Could not check this voice; ElevenLabs will tell us when you press Generate.';
export const ELEVEN_MODELS =[{id: 'eleven_multilingual_v2', label: 'Multilingual v2'}, {id: 'eleven_v3', label: 'v3 · expressive'}, {id: 'eleven_flash_v2_5', label: 'Flash v2.5 · cheaper'}];
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/', ELEVEN = 'https://api.elevenlabs.io/v1/';

 
export const storyText = body => body.scenes.filter(s => s.text).map(s => s.text).join('\n\n');

export function wavFromPcm(pcm, sampleRate) {
  const header = new ArrayBuffer(44), v = new DataView(header), text = (at, s) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); text(8, 'WAVE'); text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, pcm.length, true);
  return new Blob([header, pcm], {type: 'audio/wav'});
}
const bytesOf = b64 => { const s = atob(b64), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };

 
export function pickGoogleModel(models) {
  const tts = (models || []).filter(m => /tts/i.test(m.name || '') && (m.supportedGenerationMethods || []).includes('generateContent')).map(m => String(m.name).replace(/^models\//, ''));
  const version = n => (/(\d+(?:\.\d+)?)/.exec(n)?.[1] || '0') * 1;
  return tts.sort((a, b) => (/flash/i.test(b) - /flash/i.test(a)) || (version(b) - version(a)) || a.localeCompare(b))[0] || null;
}

 
export function providerError(provider, status, body) {
  const who = PROVIDERS[provider].label, detail = String(body?.error?.message || body?.detail?.message || body?.detail?.status || (typeof body?.detail === 'string' ? body.detail : '') || '');
  if (provider === 'elevenlabs' && /quota|credit|limit/i.test(detail + ' ' + (body?.detail?.status || ''))) return 'Not enough ElevenLabs credits for this narration. Add credits in ElevenLabs or shorten the lines.';
   
  const voiceWords = detail + ' ' + String(body?.detail?.status || '');
  if (provider === 'elevenlabs' && /voice_access_denied|library voice|shared voice|my voices|add (this|the) voice/i.test(voiceWords)) return 'Add this voice to My Voices on elevenlabs.io first, then press Generate again.';
  if (provider === 'elevenlabs' && (status === 404 || /voice_not_found|voice[^.]{0,40}(not found|does not exist)/i.test(voiceWords))) return 'ElevenLabs could not find this voice. Check the voice ID, or add the voice to My Voices on elevenlabs.io first.';
  if (status === 401 || /api key not valid|invalid api key|api_key_invalid/i.test(detail)) return 'The ' + who + ' key is not valid. Check it and save it again.';
  if (status === 403) return provider === 'google' ? 'This Google key cannot use speech. Make a new key in Google AI Studio.' : 'This ElevenLabs key has no Text to Speech permission. Turn it on for the key in ElevenLabs.';
  if (status === 429) return provider === 'google' ? 'Google\'s limit for this key was reached (free keys have a small daily limit). Try later, or turn on billing in Google AI Studio.' : 'ElevenLabs is busy or your plan\'s limit was reached. Try again in a minute.';
  if (status === 402) return 'Your ' + who + ' account needs payment or credits for this.';
  if (status >= 500) return who + ' had a problem. The voice may not have been made; try again in a minute.';
  return who + ' refused the request' + (detail ? ': ' + detail.slice(0, 160) : '.');
}
async function call(fetchImpl, provider, url, init, timeoutMs = 30000) {
  let r;
  try { r = await fetchImpl(url, {...init, signal: AbortSignal.timeout(timeoutMs)}); }
  catch { throw Object.assign(Error('No answer from ' + PROVIDERS[provider].label + '. If you pressed Generate, the voice may still have been made and charged: check your usage there before trying again.'), {transport: true}); }
  if (!r.ok) throw Object.assign(Error(providerError(provider, r.status, await r.json().catch(() => null))), {status: r.status});
  return r;
}

export function googleProvider({key, model, fetchImpl = globalThis.fetch}) {
  const headers = {'x-goog-api-key': key, 'Content-Type': 'application/json'};
  return {
    id: 'google',
    async test() {
      const list = await (await call(fetchImpl, 'google', GOOGLE + 'models?pageSize=1000', {headers})).json();
      const picked = pickGoogleModel(list.models);
      if (!picked) throw Error('This Google key has no speech (TTS) model. Make a key in Google AI Studio.');
      return {model: picked};
    },
    async voices() { return GOOGLE_VOICES.map(v => ({id: v.id, label: v.label})); },
     
    async checkVoice(input) {
      const name = geminiVoice(input);
      if (!name) throw Error('"' + String(input ?? '').trim().slice(0, 40) + '" is not a Gemini voice. Pick a name from the list, for example Zephyr or Kore.');
      return {id: 'voice:' + name, name, checked: true};
    },
    async synthesize({text, voiceId}) {
      const custom = /^voice:/.test(String(voiceId || '')) ? geminiVoice(String(voiceId).slice(6)) : '';
      if (/^voice:/.test(String(voiceId || '')) && !custom) throw Error('Choose a Gemini voice.');
      const voice = custom ? {voice: custom} : GOOGLE_VOICES.find(v => v.id === voiceId) || GOOGLE_VOICES[0];
       
      const r = await call(fetchImpl, 'google', GOOGLE + 'models/' + encodeURIComponent(model) + ':generateContent', {method: 'POST', headers,
        body: JSON.stringify({contents: [{parts: [{text}]}], generationConfig: {responseModalities: ['AUDIO'], speechConfig: {voiceConfig: {prebuiltVoiceConfig: {voiceName: voice.voice}}}}})}, 240000);
      const body = await r.json().catch(() => null), part = body?.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data);
      if (!part) throw Error('Google returned no audio. Try again, or shorten the lines.');
      const mime = String(part.inlineData.mimeType || ''), raw = bytesOf(part.inlineData.data);
      if (/^audio\/(wav|x-wav)/i.test(mime)) return new Blob([raw], {type: 'audio/wav'});
      const rate = Number(/rate=(\d+)/.exec(mime)?.[1] || 24000);
      if (!/^audio\/(L16|pcm)/i.test(mime) || rate < 8000 || rate > 48000 || !raw.length || raw.length % 2) throw Error('Google returned audio in an unexpected format.');
      return wavFromPcm(raw, rate);
    }};
}

export function elevenLabsProvider({key, model = ELEVEN_MODELS[0].id, fetchImpl = globalThis.fetch}) {
  const headers = {'xi-api-key': key, 'Content-Type': 'application/json'};
  const list = async () => ((await (await call(fetchImpl, 'elevenlabs', ELEVEN + 'voices', {headers})).json()).voices || []);
  return {
    id: 'elevenlabs',
    async test() { await list(); return {model: ELEVEN_MODELS.some(m => m.id === model) ? model : ELEVEN_MODELS[0].id}; },
     
    async voices() {
      return (await list()).slice(0, 200).map(v => {
        const l = v.labels || {}, about = [l.gender, l.accent, l.age].filter(Boolean).join(', ');
        return {id: String(v.voice_id), label: String(v.name || 'Voice').slice(0, 60) + (v.category === 'cloned' || v.category === 'professional' ? ' · your voice' : about ? ' · ' + about : '')};
      }).filter(v => ELEVEN_ID.test(v.id));
    },
     
     
     
    async checkVoice(input) {
      const id = String(input ?? '').trim();
      if (!ELEVEN_ID.test(id)) throw Error('An ElevenLabs voice ID is 8 to 40 letters and numbers. Copy it from the voice on elevenlabs.io.');
      const unchecked = {id, name: 'Voice ' + id.slice(0, 8), checked: false, note: UNCHECKED_NOTE};
      let r;
      try { r = await fetchImpl(ELEVEN + 'voices/' + id, {headers, signal: AbortSignal.timeout(30000)}); } catch { return unchecked; }
      if (r.ok) { const v = await r.json().catch(() => null); return v?.name ? {id, name: String(v.name).slice(0, 60), checked: true} : unchecked; }
      const message = providerError('elevenlabs', r.status, await r.json().catch(() => null));
      if (r.status === 429 || /key is not valid|Not enough ElevenLabs credits/.test(message)) throw Error(message);
      return unchecked;
    },
    async synthesize({text, voiceId}) {
      if (!ELEVEN_ID.test(String(voiceId || ''))) throw Error('Choose an ElevenLabs voice.');
      const r = await call(fetchImpl, 'elevenlabs', ELEVEN + 'text-to-speech/' + voiceId + '?output_format=mp3_44100_128', {method: 'POST', headers, body: JSON.stringify({text, model_id: model})}, 240000);
      const blob = await r.blob();
      if (!blob.size) throw Error('ElevenLabs returned no audio. Try again.');
      return new Blob([blob], {type: 'audio/mpeg'});
    }};
}
export const providerFor = (id, saved, fetchImpl) => id === 'elevenlabs' ? elevenLabsProvider({key: saved.key, model: saved.model, fetchImpl}) : googleProvider({key: saved.key, model: saved.model, fetchImpl});

 
export async function proAccount(client) { try { return (await client.request('/auth/me'))?.plan === 'pro'; } catch { return false; } }

export function createByokGenerator({storage = globalThis.chrome?.storage?.local, fetchImpl = (...a) => globalThis.fetch(...a), permissions = globalThis.chrome?.permissions, inspect = inspectNarration, confirmFn = q => confirm(q)} = {}) {
  const $ = id => document.getElementById(id), node = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  let api = null, keys = {}, provider = 'google', voices = {}, voicesError = '', choice = {}, editing = false, working = '', run = 0, customs = {}, picking = {};
   
  const allVoices = p => { const list = voices[p] || []; return [...list, ...customVoices(customs, p).filter(c => !list.some(v => v.id === c.id)).map(c => ({id: c.id, label: c.name + ' · your ID', custom: true}))]; };

  async function opened(a) {
    api = a; const mine = ++run;
    keys = (await storage.get(KEYS))[KEYS] || {};
    customs = (await storage.get(CUSTOM))[CUSTOM] || {};
    if (mine !== run) return;
    if (!keys[provider]?.key) provider = Object.keys(PROVIDERS).find(p => keys[p]?.key) || provider;
    editing = false; render(); loadVoices();
  }
  function stop() { run++; working = ''; }
  async function loadVoices(force = false) {
    const p = provider, saved = keys[p]; if (!saved?.key || (voices[p] && !force)) return;
    voicesError = '';
    try { voices[p] = await providerFor(p, saved, fetchImpl).voices(); } catch (e) { voicesError = e.message; }
    const locked = [...(api?.draft()?.takes || [])].reverse().find(t => t.sceneId && t.source === p)?.voiceId, all = allVoices(p);
    if (!choice[p] || !all.some(v => v.id === choice[p])) choice[p] = all.find(v => v.id === locked)?.id || all[0]?.id;
    render();
  }
  const label = () => PROVIDERS[provider].label;

  function render(a = api) {
    const box = $('narrGenerate'); if (!box || !a?.draft()) return;
    box.hidden = false; box.replaceChildren();
    const head = node('div', undefined, 'narr-gen-row'), service = node('label', 'Voice service'), pick = node('select');
    for (const [id, p] of Object.entries(PROVIDERS)) { const o = node('option', p.label + (keys[id]?.key ? '' : ' · add key')); o.value = id; pick.append(o); }
    pick.value = provider; pick.disabled = !!working; pick.onchange = () => { provider = pick.value; editing = false; render(); loadVoices(); };
    service.append(pick); head.append(service); box.append(head);
    if (working) { box.append(node('p', working, 'narr-gen-state')); return; }
    if (!keys[provider]?.key || editing) return keyForm(box);
     
    const list = voices[provider] || (voicesError ? [] : null), row = node('div', undefined, 'narr-gen-row');
    if (!list || voicesError) box.append(node('p', voicesError || 'Loading your voices…', 'narr-gen-state' + (voicesError ? ' error' : '')));
    if (list) {
      const v = node('label', 'Voice'), s = node('select');
      for (const x of allVoices(provider)) { const o = node('option', x.label); o.value = x.id; s.append(o); }
      const other = node('option', provider === 'google' ? 'Use another Gemini voice…' : 'Use a voice ID…'); other.value = CUSTOM_PICK; s.append(other);
      s.value = picking[provider] ? CUSTOM_PICK : choice[provider] || '';
      s.onchange = () => { picking[provider] = s.value === CUSTOM_PICK; if (!picking[provider]) choice[provider] = s.value; render(); }; v.append(s); row.append(v);
      if (provider === 'elevenlabs') {
        const m = node('label', 'Model'), ms = node('select');
        for (const x of ELEVEN_MODELS) { const o = node('option', x.label); o.value = x.id; ms.append(o); }
        ms.value = keys.elevenlabs.model || ELEVEN_MODELS[0].id; ms.onchange = async () => { keys.elevenlabs = {...keys.elevenlabs, model: ms.value}; await storage.set({[KEYS]: keys}); };
        m.append(ms); row.append(m);
      }
      generationControls(a, node, row, () => render());
      a.setNarrationVoice?.(provider === 'google' ? choice.google : '');
      const body = generationRequest(a.draft(), generationOrder(a), {voiceId: choice[provider]}, 'byok'), est = estimateSeconds(body), text = storyText(body);
      const go = node('button', 'Generate', 'primary'); go.type = 'button'; go.disabled = !est || !choice[provider] || est > MAX_TAKE_SECONDS || text.length > MAX_TEXT || !!picking[provider];
      if (a.textBusy?.()) go.disabled = true;
      go.onclick = () => generate().catch(e => { working = ''; api.info(e.message, true); render(); });
      row.append(go); box.append(row);
      if (picking[provider]) voiceForm(box);
      else if (customVoices(customs, provider).some(c => c.id === choice[provider]) && !voices[provider]?.some(x => x.id === choice[provider])) {
        const drop = node('button', '✕ Remove this saved voice', 'link-button'); drop.type = 'button';
        drop.onclick = () => removeCustom(provider, choice[provider]).catch(e => api.info(e.message, true));
        const line = node('small', undefined, 'trim-note'); line.append(drop); box.append(line);
      }
       
      const clips = a.clipSeconds?.() || 0, speak = speechSeconds(body, provider === 'google' ? choice.google : '');
      if (a.draft().mode === 'scenes') { const summary = sceneSummary(a, provider === 'google' ? choice.google : ''); box.append(node('small', summary.text + (summary.skipped ? '. ' + summary.skipped : ''), 'trim-note')); }
      else if (clips && est) box.append(node('small', speak > clips ? 'This narration will run about ' + speak + ' s, longer than the ' + Math.round(clips) + ' s of clips. Shorten the lines first.' : speak < clips * 0.8 ? 'About ' + speak + ' s of narration for ' + Math.round(clips) + ' s of clips: there will be quiet stretches. Add a few words to the lines.' : 'About ' + speak + ' s of narration, a good fit for the ' + Math.round(clips) + ' s of clips.', 'trim-note' + (speak > clips ? ' narr-issue' : '')));
      if (est > MAX_TAKE_SECONDS || text.length > MAX_TEXT) box.append(node('small', 'One take can be up to ' + MAX_TAKE_SECONDS + ' s. Shorten the lines.', 'trim-note narr-issue'));
    }
    const foot = node('small', 'Charged to your ' + label() + ' account, not your 0xFlow plan' + (provider === 'google' && keys.google?.model ? ' · model ' + keys.google.model : '') + '. Only the narration text is sent. ', 'trim-note');
    const change = node('button', 'Change key', 'link-button'), remove = node('button', 'Remove key', 'link-button'); change.type = remove.type = 'button';
    change.onclick = () => { editing = true; render(); };
    remove.onclick = async () => { if (!confirmFn('Remove your ' + label() + ' key from this computer?')) return; delete keys[provider]; delete voices[provider]; await storage.set({[KEYS]: keys}); render(); };
    foot.append(change, ' · ', remove); box.append(foot);
  }
  function keyForm(box) {
    const p = PROVIDERS[provider], form = node('div', undefined, 'narr-gen-row narr-key-row'), input = node('input');
    input.type = 'password'; input.autocomplete = 'off'; input.spellcheck = false; input.placeholder = p.label + ' API key'; input.setAttribute('aria-label', p.label + ' API key');
    const save = node('button', 'Save key', 'primary'); save.type = 'button';
    save.onclick = () => saveKey(input.value).catch(e => { working = ''; render(); api.info(e.message, true); });
    form.append(input, save);
    if (editing) { const cancel = node('button', 'Cancel'); cancel.type = 'button'; cancel.onclick = () => { editing = false; render(); }; form.append(cancel); }
    const get = node('a', 'Get a key'); get.href = p.keyUrl; get.target = '_blank'; get.rel = 'noopener';
    const note = node('small', 'Use your own ' + p.label + ' key: the voice is charged to your ' + p.label + ' account. The key is saved only on this computer and sent only to ' + p.label + '. ', 'trim-note');
    note.append(get); box.append(form, note);
  }
   
  function voiceForm(box) {
    const google = provider === 'google', form = node('div', undefined, 'narr-gen-row narr-key-row'), input = node('input');
    input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false;
    input.placeholder = google ? 'Gemini voice name, e.g. Zephyr' : 'ElevenLabs voice ID'; input.setAttribute('aria-label', input.placeholder);
    if (google) {
      const names = node('datalist'); names.id = 'narrGeminiVoices';
      for (const n of GEMINI_VOICES) { const o = node('option'); o.value = n; names.append(o); }
      input.setAttribute('list', names.id); form.append(names);
    }
    const check = node('button', 'Check', 'primary'), cancel = node('button', 'Cancel'); check.type = cancel.type = 'button';
    check.onclick = () => checkCustom(input.value).catch(e => { working = ''; render(); api.info(e.message, true); });
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); check.click(); } };
    cancel.onclick = () => { picking[provider] = false; render(); };
    form.append(input, check, cancel);
    box.append(form, node('small', google ? 'Any Gemini speech voice. It is saved on this computer only.' : 'Paste a voice ID from ElevenLabs (My Voices or the Voice Library). It is saved on this computer only, never sent to 0xFlow.', 'trim-note'));
  }
  async function checkCustom(value) {
    const p = provider; if (!keys[p]?.key) throw Error('Add your ' + label() + ' key first.');
    working = 'Checking the voice with ' + label() + '…'; render();
    const v = await providerFor(p, keys[p], fetchImpl).checkVoice(value);
    customs = withCustomVoice(customs, p, v); await storage.set({[CUSTOM]: customs});
    working = ''; picking[p] = false; choice[p] = v.id; render();
    api.info(v.checked ? 'Voice added: ' + v.name + '.' : v.note);
  }
  async function removeCustom(p, id) {
    customs = withoutCustomVoice(customs, p, id); await storage.set({[CUSTOM]: customs});
    if (choice[p] === id) choice[p] = allVoices(p)[0]?.id;
    render();
  }
  async function saveKey(value) {
    const key = String(value || '').trim();
    if (!/^[\x21-\x7e]{20,200}$/.test(key)) throw Error('Paste the whole API key.');
     
    const origins = PROVIDERS[provider].origins;
    if (origins && permissions && !(await permissions.request({origins}).catch(() => false))) throw Error('Allow 0xFlow to reach ' + label() + ' to use this key.');
    working = 'Checking the key with ' + label() + '…'; render();
    const checked = await providerFor(provider, {key, model: keys[provider]?.model}, fetchImpl).test();
    keys = {...keys, [provider]: {key, model: checked.model}}; await storage.set({[KEYS]: keys});
    working = ''; editing = false; delete voices[provider]; render(); api.info('Key saved. Choose a voice and press Generate.');
    await loadVoices(true);
  }

  async function generate() {
    const a = api, order = generationOrder(a), draft = a.draft(), p = provider, saved = keys[p], voiceId = choice[p];
    const body = generationRequest(draft, order, {voiceId}, 'byok'), est = estimateSeconds(body), text = storyText(body);
    const whole = generationRequest(draft, a.order(), {voiceId}, 'byok');
    if (estimateSeconds(whole) > MAX_TAKE_SECONDS || storyText(whole).length > MAX_TEXT) throw Error('Shorten the story narration before generating.');
    const voice = allVoices(p).find(v => v.id === voiceId)?.label || voiceId;
    if (!confirmFn('Make an AI narration with ' + PROVIDERS[p].label + '?\n\n' + voice + ' · about ' + est + ' s · ' + text.length + ' characters.\nThis is charged to your ' + PROVIDERS[p].label + ' account. Only the narration text is sent.')) return;
    const mine = ++run; working = 'Making the voice with ' + PROVIDERS[p].label + '… keep this window open.'; render();
    if (draft.mode === 'scenes') {
      const service = providerFor(p, saved, fetchImpl);
      const hashes = Object.fromEntries(order.map(id => [id, N.scriptHash(draft.draft, [id])])), generationHash = N.textHash([p, voiceId, saved.model || '']);
      for (const scene of body.scenes.filter(s => s.text)) {
        if (mine !== run || !a.draft()) return;
        working = 'Making scene ' + (a.order().indexOf(scene.id) + 1) + '…'; render();
        const blob = await service.synthesize({text: scene.text, voiceId}), meta = await inspect(blob);
        if (mine !== run || !a.draft()) return;
        await a.addTake({id: N.newTakeId(), sceneId: scene.id, source: p, voiceId, generationHash, model: saved.model || '', name: voice, mimeType: blob.type, durationSeconds: meta.duration, sampleRate: meta.sampleRate, channels: meta.channels, bytes: blob.size, scriptHash: hashes[scene.id], createdAt: Date.now()}, blob);
      }
      working = ''; render(); return;
    }
    const blob = await providerFor(p, saved, fetchImpl).synthesize({text, voiceId});
    const meta = await inspect(blob);
    const take = {id: N.newTakeId(), source: p, voiceId, model: saved.model || '', name: (voice + ' · ' + PROVIDERS[p].label).slice(0, 120), mimeType: blob.type, durationSeconds: meta.duration, sampleRate: meta.sampleRate, channels: meta.channels, bytes: blob.size, scriptHash: N.scriptHash(draft.draft, order), createdAt: Date.now()};
    working = '';
    if (mine !== run || !a.draft()) return;    
    await a.addTake(take, blob); render();
  }
  return {opened, render, stop, available: () => true};
}
