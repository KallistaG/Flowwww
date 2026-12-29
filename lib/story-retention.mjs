 
 
 
 
 

export const STATIC_DIFF = 3;           
export const SAME_BEAT = 0.6;           
export const OPEN_SILENCE = 1.2;        
export const LONG_SILENCE = 2.5;        
export const DISCLAIMER = 'These checks help people keep watching. They do not guarantee views, reach or monetization.';
const SKIP_KEY = 'storyRetentionSkip', LABEL_KEY = 'storyRetentionAiLabel:';
const s1 = x => (Math.round(x * 10) / 10).toFixed(1);

 
export function motionScore(frames) {
  if (!frames || frames.length < 2) return null;
  let total = 0;
  for (let f = 1; f < frames.length; f++) { const a = frames[f - 1], b = frames[f]; let sum = 0; for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]); total += sum / a.length; }
  return total / (frames.length - 1);
}
 
 
export function voiceGaps(voice, trimStart, kept) {
  const end = trimStart + kept, parts = (voice || []).map(v => ({start: Math.max(trimStart, v.start), end: Math.min(end, v.end)})).filter(v => v.end - v.start > 0.05).sort((a, b) => a.start - b.start);
  if (!parts.length) return {lead: kept, tail: kept, gaps: [], voiced: 0};
  const gaps = []; let voiced = 0, at = parts[0].end;
  for (const p of parts) { if (p.start - at > 0) gaps.push({start: at - trimStart, end: p.start - trimStart}); at = Math.max(at, p.end); voiced += p.end - p.start; }
  return {lead: parts[0].start - trimStart, tail: end - at, gaps, voiced};
}
 
 
export function retentionReport({scenes = [], narrationOn = false, aiLabelDone = false} = {}) {
  const items = [], add = item => items.push(item);
   
  const measured = scenes.filter(s => Number.isFinite(s.motion)), still = measured.filter(s => s.motion < STATIC_DIFF);
  for (const s of still) add({key: 'static:' + s.id, level: 'fix', sceneId: s.id, title: 'Scene ' + s.number + ' barely moves',
    reason: 'A still shot is where many viewers swipe away. Regenerate it with camera or subject movement, or trim it to 2-3 seconds.'});
  if (measured.length && !still.length) add({key: 'static', level: 'ok', title: 'Every scene has movement', reason: 'No scene looks like a still picture.'});
   
  if (scenes.length >= 4) {
    const lengths = scenes.map(s => s.kept), spread = Math.max(...lengths) - Math.min(...lengths), mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    if (spread < SAME_BEAT) add({key: 'rhythm', level: 'tip', sceneId: scenes[0].id, title: 'Every cut comes on the same beat (about ' + s1(mean) + ' s)',
      reason: 'When every scene is the same length, the video feels like a metronome. Make a few scenes shorter (2-5 s) with ✂ Edit trim so the cuts land at different moments.'});
    else add({key: 'rhythm', level: 'ok', title: 'Scene lengths change', reason: 'Cuts come at different moments (' + s1(Math.min(...lengths)) + '-' + s1(Math.max(...lengths)) + ' s).'});
  }
   
  const heard = scenes.filter(s => Array.isArray(s.voice)), gaps = heard.map(s => ({s, g: voiceGaps(s.voice, s.trimStart, s.kept)}));
  const keptTotal = heard.reduce((n, s) => n + s.kept, 0), voicedTotal = gaps.reduce((n, x) => n + x.g.voiced, 0);
  if (narrationOn) add({key: 'silence', level: 'info', title: 'Narration is on', reason: 'Your narration carries the voice. Check its timing in 🎙 Narration.'});
  else if (!heard.length) {}
  else if (voicedTotal < keptTotal * 0.1) add({key: 'silence', level: 'info', title: 'Almost no speech in this story', reason: 'Fine for silent or music-only videos, so the silence check was skipped.'});
  else {
    let found = 0;
    const first = gaps[0];
    if (first && first.s === scenes[0] && first.g.lead >= OPEN_SILENCE) { found++; add({key: 'open:' + first.s.id, level: 'fix', sceneId: first.s.id, title: 'The first ' + s1(first.g.lead) + ' s have no voice',
      reason: 'Viewers decide in the first 2 seconds. Use ✂ Cut dead air, or trim the start of scene 1.'}); }
    for (const [i, {s, g}] of gaps.entries()) {
      const inner = g.gaps.filter(x => x.end - x.start >= LONG_SILENCE).sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
      if (inner) { found++; add({key: 'gap:' + s.id, level: 'tip', sceneId: s.id, title: 'Scene ' + s.number + ' has ' + s1(inner.end - inner.start) + ' s without a voice', reason: 'A long quiet stretch loses people. Trim it, or add a sound or a line there.'}); }
      const next = gaps[i + 1];
      if (next && next.s.number === s.number + 1 && g.voiced > 0 && next.g.voiced > 0 && g.tail + next.g.lead >= LONG_SILENCE) { found++; add({key: 'between:' + next.s.id, level: 'tip', sceneId: next.s.id, title: s1(g.tail + next.g.lead) + ' s of silence between scene ' + s.number + ' and ' + next.s.number, reason: 'Use ✂ Cut dead air to close the gap between the lines.'}); }
    }
    if (!found) add({key: 'silence', level: 'ok', title: 'No long silences', reason: 'The voice keeps going from start to end.'});
  }
   
  add({key: 'ai-label', level: aiLabelDone ? 'ok' : 'fix', title: 'Turn on the AI label when you post',
    reason: 'TikTok, YouTube and Facebook ask creators to label realistic AI-made video. Switch on the platform’s AI-generated (or altered content) setting when you upload.'});
  const order = {fix: 0, tip: 1, info: 2, ok: 3};
  items.sort((a, b) => order[a.level] - order[b.level]);
  return {items, fixes: items.filter(i => i.level === 'fix').length, tips: items.filter(i => i.level === 'tip').length};
}

 
 
export async function measureMotion(blob, range, {width = 24, height = 42} = {}) {
  const url = URL.createObjectURL(blob), video = document.createElement('video'), canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height; const ctx = canvas.getContext('2d', {willReadFrequently: true});
  video.muted = true; video.preload = 'auto'; video.src = url;
  const once = (ev, ms = 4000) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(Error('timeout')), ms); video.addEventListener(ev, () => { clearTimeout(t); resolve(); }, {once: true}); });
  try {
    await once('loadeddata');
    const from = range.start + 0.2, to = range.start + Math.max(0.4, range.duration - 0.2), n = Math.max(4, Math.min(8, Math.round(range.duration))), frames = [];
    for (let k = 0; k < n; k++) {
      video.currentTime = from + (to - from) * k / (n - 1); await once('seeked');
      ctx.drawImage(video, 0, 0, width, height); const d = ctx.getImageData(0, 0, width, height).data, g = new Uint8Array(width * height);
      for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000;
      frames.push(g);
    }
    return motionScore(frames);
  } finally { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); }
}
export function skipBeforeExport(store = globalThis.localStorage) { try { return store?.getItem(SKIP_KEY) === '1'; } catch { return false; } }

 
 
export function openChecklist({projectId, collect, narrationOn = false, jump, exportNow, doc = document, store = globalThis.localStorage}) {
  const node = (tag, text, cls) => { const e = doc.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  if (!doc.getElementById('retentionStyle')) { const st = node('style'); st.id = 'retentionStyle'; st.textContent = '.retention-dialog{max-width:560px;width:calc(100vw - 32px)}.retention-list{display:grid;gap:8px;margin:12px 0;padding:0;list-style:none;max-height:55vh;overflow:auto}.retention-list li{display:grid;grid-template-columns:auto 1fr auto;gap:4px 10px;align-items:start;padding:10px 12px;border:1px solid #2e2742;border-radius:12px;background:#15121f}.retention-list li[data-level=fix]{border-color:#7a5a22}.retention-list li[data-level=ok]{opacity:.75}.retention-list .mark{font-size:15px;line-height:1.3}.retention-list strong{display:block;font-size:13px}.retention-list small{display:block;color:#c9bedb;font-size:12px;line-height:1.45}.retention-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}.retention-note{color:#a99bbf;font-size:11.5px;margin:0}.retention-jump{outline:3px solid #f5c84c;outline-offset:3px;transition:outline-color .4s}'; doc.head.append(st); }
  let dialog = doc.getElementById('retentionDialog');
  if (!dialog) { dialog = node('dialog', undefined, 'retention-dialog'); dialog.id = 'retentionDialog'; doc.body.append(dialog); }
  const read = k => { try { return store?.getItem(k); } catch { return null; } }, write = (k, v) => { try { v === null ? store?.removeItem(k) : store?.setItem(k, v); } catch {} };
  return new Promise(resolve => {
    const status = node('p', 'Checking your scenes…', 'retention-note'), list = node('ul', undefined, 'retention-list');
    const exportButton = node('button', 'Export now', 'primary'), close = node('button', 'Close'), skip = node('label', ' Don’t show this before every export', 'retention-note'), skipBox = node('input');
    exportButton.type = close.type = 'button'; skipBox.type = 'checkbox'; skipBox.checked = read(SKIP_KEY) === '1'; skip.prepend(skipBox);
    const foot = node('div', undefined, 'retention-foot'), buttons = node('div'); buttons.append(close, exportButton); foot.append(skip, buttons);
    dialog.replaceChildren(node('h2', 'Before you export'), status, list, node('p', DISCLAIMER, 'retention-note'), foot);
    let finished = false;
    const finish = go => { if (finished) return; finished = true; write(SKIP_KEY, skipBox.checked ? '1' : null); dialog.close(); resolve(go); if (go) exportNow(); };
    exportButton.onclick = () => finish(true); close.onclick = () => finish(false); dialog.oncancel = e => { e.preventDefault(); finish(false); };
    let scenes = null;
    const paint = () => {
      const report = retentionReport({scenes, narrationOn, aiLabelDone: read(LABEL_KEY + projectId) === '1'});
      status.textContent = report.fixes || report.tips ? report.fixes + ' to fix, ' + report.tips + ' tip' + (report.tips === 1 ? '' : 's') + '. You can still export.' : 'Looks good.';
      list.replaceChildren(...report.items.map(item => {
        const li = node('li'); li.dataset.level = item.level;
        const text = node('div'); text.append(node('strong', item.title), node('small', item.reason));
        li.append(node('span', {fix: '⚠', tip: '•', ok: '✓', info: 'i'}[item.level], 'mark'), text);
        if (item.key === 'ai-label') { const box = node('input'); box.type = 'checkbox'; box.checked = item.level === 'ok'; box.setAttribute('aria-label', 'I will turn on the AI label'); box.onchange = () => { write(LABEL_KEY + projectId, box.checked ? '1' : null); paint(); }; li.append(box); }
        else if (item.sceneId && item.level !== 'ok') { const go = node('button', 'Go to scene'); go.type = 'button'; go.onclick = () => { finish(false); jump(item.sceneId); }; li.append(go); }
        else li.append(node('span'));
        return li;
      }));
    };
    dialog.showModal();
    Promise.resolve().then(() => collect(text => { status.textContent = text; })).then(s => { scenes = s; if (!finished) paint(); }, e => { scenes = []; if (!finished) { paint(); status.textContent = 'Some checks could not run (' + (e?.message || e) + '). You can still export.'; } });
  });
}
