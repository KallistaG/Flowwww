 
 
 
 
 
import {parseTranscript} from './own-voice.mjs';

export function transcriptPrompt(part, parts, seconds) {
  return [
    'Transcribe the attached audio recording' + (parts > 1 ? ' (part ' + part + ' of ' + parts + ')' : '') + ', about ' + Math.max(1, Math.round(seconds / 60)) + ' minute' + (Math.round(seconds / 60) === 1 ? '' : 's') + ' long.',
    'Write exactly what is said, word for word, in the language spoken. Keep Tagalog, English or Taglish exactly as spoken: do not translate, summarize or correct grammar.',
    'Reply with ONE fenced json block and nothing else: a list of lines, each {"s": start seconds, "e": end seconds, "t": "the exact words"}.',
    'Times count from the start of THIS attached file. Each line is one phrase or sentence of at most 8 seconds, in order, with no overlaps. Leave out music, noises and silence.',
    'If nobody speaks, reply with [] in the json block.'
  ].join('\n');
}
export const RETRY_PROMPT = 'Send the same transcript again as ONE fenced json block only: a list of {"s": start seconds, "e": end seconds, "t": "exact words"}.';

const sleepMs = ms => new Promise(r => setTimeout(r, ms));
export function blobToBase64(blob) {
  return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1] || ''); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
}
export function defaultDeps() {
  const VR = globalThis.VideoReverse, g = globalThis;
  for (const name of ['getGeminiTab', 'waitForTabComplete', 'exec', 'pg_geminiFocusEditor']) if (typeof g[name] !== 'function') throw Error('The Gemini engine is not loaded on this page.');
  if (!VR?.pg_reverseState) throw Error('The Gemini engine is not loaded on this page.');
  return {
    getTab: () => g.getGeminiTab(0), openApp: async id => { await chrome.tabs.update(id, {url: 'https://gemini.google.com/app'}); await g.waitForTabComplete(id); },
    tabUrl: async id => (await chrome.tabs.get(id).catch(() => null))?.url || '',
    state: (id, marker) => g.exec(id, VR.pg_reverseState, marker ? [marker] : [], 'MAIN'), attach: (id, f) => g.exec(id, VR.pg_reverseAttach, [f], 'MAIN'),
    focus: id => g.exec(id, g.pg_geminiFocusEditor, [], 'MAIN').catch(() => false), send: id => g.exec(id, VR.pg_reverseSend, [], 'MAIN'),
    dismiss: id => g.exec(id, VR.pg_reverseDismissReminder, [], 'MAIN').catch(() => null), deleteChat: (id, chatId) => g.exec(id, VR.pg_reverseDeleteChat, [chatId], 'MAIN'),
    attachDebugger: id => chrome.debugger.attach({tabId: id}, '1.3').then(() => true, e => { if (/another debugger|already attached/i.test(String(e?.message || e))) return false; throw e; }),
    detachDebugger: id => chrome.debugger.detach({tabId: id}).catch(() => {}),
    type: (id, text) => chrome.debugger.sendCommand({tabId: id}, 'Input.insertText', {text}),
    failed: text => VR.geminiFailed(text), sleep: sleepMs, base64: blobToBase64
  };
}
 
export async function transcribe(chunks, {onStatus = () => {}, signal = null, deps = null, timing = {}} = {}) {
  const d = deps || defaultDeps(), T = {open: 60000, upload: 300000, accept: 45000, answer: 900000, poll: 1500, answerPoll: 4000, cleanup: 10000, ...timing};
  const alive = () => { if (signal?.aborted) throw Error('Stopped.'); };
  onStatus('Opening a new Gemini chat…');
  const tab = await d.getTab(); await d.openApp(tab.id); await d.sleep(T.poll); alive();
  let state = null;
  for (const until = Date.now() + T.open; Date.now() < until; await d.sleep(T.poll)) { state = await d.state(tab.id); if (state?.editor) break; alive(); }
  if (!state?.editor) throw Error('Gemini did not open. Sign in to gemini.google.com in this browser, then try again.');
  const owned = await d.attachDebugger(tab.id);
  const marker = 'Transcript ID ' + crypto.randomUUID();
  let attempted = false, sent = false, chatId = '', chatDeleted = false;
  const readState = async () => {
    const current = await d.state(tab.id, marker);
     
    if (attempted && !chatId) chatId = current?.ownChatId || '';
    return current;
  };
  const lines = [];
   
  const ask = async (text, label) => {
    const before = Number(state?.userCount || 0);
    const prompt = sent ? text : text + '\n' + marker + '. Leave this ID out of the transcript.';
    await d.focus(tab.id); await d.type(tab.id, prompt); await d.sleep(T.poll);
    state = await readState();
    if (!String(state.editorText || '').replace(/\s+/g, ' ').includes(text.replace(/\s+/g, ' ').slice(0, 60))) throw Error('The message could not be typed into Gemini; nothing was sent.');
    alive();
    attempted = true;
    if (!(await d.send(tab.id))?.ok) throw Error('Gemini’s send button was not found; nothing was sent.');
    if (!sent) { sent = true; await readState().catch(() => null); }
    let accepted = false;
    for (const until = Date.now() + T.accept; !accepted && Date.now() < until;) { await d.sleep(T.poll); alive(); await d.dismiss(tab.id); state = await readState(); accepted = state.userCount > before || state.busy; }
    if (!accepted) throw Error('Gemini did not accept the message.');
    const started = Date.now(); let stable = 0, last = -1;
    for (const until = Date.now() + T.answer; Date.now() < until;) {
      await d.sleep(T.answerPoll); alive(); await d.dismiss(tab.id); state = await readState();
      if (state.answered && !state.busy) { stable = state.text.length === last ? stable + 1 : 0; last = state.text.length; if (stable >= 1) return state; }
      onStatus(label + ' · ' + Math.round((Date.now() - started) / 1000) + ' s');
    }
    throw Error('Gemini did not finish in time (' + label + ').');
  };
  try {
    for (const [i, chunk] of chunks.entries()) {
      alive();
      const label = chunks.length > 1 ? 'Writing down part ' + (i + 1) + ' of ' + chunks.length : 'Writing down your words';
      onStatus('Uploading ' + (chunks.length > 1 ? 'part ' + (i + 1) + ' of ' + chunks.length : 'your voice') + '…');
      const file = {name: 'voice-part-' + (i + 1) + '.wav', base64: await d.base64(chunk.blob), type: 'audio/wav'};
      alive();
      if (!(await d.attach(tab.id, file))?.ok) throw Error('Gemini did not accept the audio file.');
      let ready = false;
      for (const until = Date.now() + T.upload; Date.now() < until; await d.sleep(T.poll)) { state = await d.state(tab.id); if (state.chipsReady >= 1 && !state.chipsBusy) { ready = true; break; } alive(); }
      if (!ready) throw Error('The audio upload to Gemini did not finish in time.');
      let reply = await ask(transcriptPrompt(i + 1, chunks.length, chunk.end - chunk.start), label);
      for (let k = 0; k < 2 && d.failed(reply.text); k++) { onStatus('Gemini had an error; asking again…'); reply = await ask(transcriptPrompt(i + 1, chunks.length, chunk.end - chunk.start), label); }
      let part;
      const read = r => { const code = (r.codes || []).find(c => /\[/.test(c)); return parseTranscript(code ? '```json\n' + code + '\n```' : r.text, chunk.start, chunk.end - chunk.start); };
      try { part = read(reply); }
      catch { reply = await ask(RETRY_PROMPT, label); part = read(reply); }
      lines.push(...part);
    }
  } finally {
    if (owned) await Promise.resolve().then(() => d.detachDebugger(tab.id)).catch(() => {});
    if (attempted) {
      let timer, expired = false;
      try {
        chatDeleted = await Promise.race([
          (async () => {
            for (let i = 0; !chatId && !expired && i < 4; i++) {
              if (i) await d.sleep(250);  
              await readState();
            }
            if (!chatId || expired) return false;
            const here = String(await d.tabUrl(tab.id)).match(/^https:\/\/gemini\.google\.com(?:\/u\/\d+)?\/app\/([\w-]+)\/?(?:[?#]|$)/)?.[1];
            return !expired && here === chatId && !!(await d.deleteChat(tab.id, chatId))?.ok;
          })(),
          new Promise(resolve => { timer = setTimeout(() => { expired = true; resolve(false); }, T.cleanup); })
        ]);
      } catch {} finally { clearTimeout(timer); }
    }
  }
  if (!lines.length) throw Error('Gemini found no speech in this recording.');
  return {lines: lines.sort((a, b) => a.start - b.start), chatDeleted};
}
