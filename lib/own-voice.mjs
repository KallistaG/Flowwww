 
 
 
 
 
 

export const MIN_SECONDS = 60, MAX_SECONDS = 30 * 60, MAX_BYTES = 500 * 1024 * 1024;
export const CLIP_MIN = 45, CLIP_MAX = 60, CHUNK_SECONDS = 600, MAX_PICKS = 5;
const AUDIO_TYPE = /^(?:audio\/(?:mpeg|mp3|mp4|x-m4a|m4a|aac|wav|x-wav|wave|webm|ogg)|video\/(?:mp4|webm|quicktime))$/i;
const AUDIO_NAME = /\.(?:mp3|m4a|aac|wav|ogg|oga|webm|mp4|mov)$/i;

export function validateVoiceFile(file) {
  if (!(file instanceof Blob) || !file.size) throw Error('Choose your voice recording (MP3, M4A, WAV or MP4).');
  if (file.size > MAX_BYTES) throw Error('The file is larger than 500 MB. Use a shorter recording.');
  if (!AUDIO_TYPE.test(file.type || '') && !AUDIO_NAME.test(file.name || '')) throw Error('Use an MP3, M4A, WAV or MP4 file.');
  return file;
}
export function checkSeconds(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) throw Error('This file could not be played. Try an MP3 or MP4 file.');
  if (seconds < MIN_SECONDS) throw Error('The recording is shorter than 1 minute. Use 1 to 30 minutes of your voice.');
  if (seconds > MAX_SECONDS + 1) throw Error('The recording is ' + Math.round(seconds / 60) + ' minutes long. Use 30 minutes or less.');
  return seconds;
}
 
export function decodeRate(seconds) { return seconds <= 600 ? 32000 : seconds <= 1200 ? 22050 : 16000; }

 
export function mediaSeconds(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), media = document.createElement(/^video\//.test(file.type) ? 'video' : 'audio');
    const done = fn => v => { URL.revokeObjectURL(url); media.removeAttribute('src'); fn(v); };
    media.preload = 'metadata';
    media.onloadedmetadata = done(() => resolve(media.duration));
    media.onerror = done(() => reject(Error('This file could not be played. Try an MP3 or MP4 file.')));
    media.src = url;
  });
}
export async function decodeVoice(file, seconds) {
  const rate = decodeRate(seconds), ctx = new OfflineAudioContext(1, 1, rate);
  let buffer;
  try { buffer = await ctx.decodeAudioData(await file.arrayBuffer()); }
  catch { throw Error('The sound in this file could not be read. Try an MP3 or MP4 file.'); }
  const samples = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) { const ch = buffer.getChannelData(c); for (let i = 0; i < ch.length; i++) samples[i] += ch[i] / buffer.numberOfChannels; }
  return {samples, rate: buffer.sampleRate, seconds: buffer.length / buffer.sampleRate};
}

 
 
export function envelope(samples, rate, frameMs = 50) {
  const size = Math.max(1, Math.round(rate * frameMs / 1000)), out = new Float32Array(Math.ceil(samples.length / size));
  for (let f = 0; f < out.length; f++) {
    let sum = 0; const from = f * size, to = Math.min(samples.length, from + size);
    for (let i = from; i < to; i++) sum += samples[i] * samples[i];
    out[f] = 10 * Math.log10(sum / Math.max(1, to - from) + 1e-10);
  }
  return out;
}
const percentile = (arr, p) => { const s = Float32Array.from(arr).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : -100; };
 
 
export function findPauses(env, {frameMs = 50, minMs = 300} = {}) {
  if (!env.length) return [];
  const floor = percentile(env, 0.1), speech = percentile(env, 0.7), threshold = floor + Math.max(6, (speech - floor) * 0.35);
  const minFrames = Math.ceil(minMs / frameMs), pauses = [];
  let start = -1;
  for (let f = 0; f <= env.length; f++) {
    const quiet = f < env.length && env[f] < threshold;
    if (quiet && start < 0) start = f;
    if (!quiet && start >= 0) { if (f - start >= minFrames) pauses.push({start: start * frameMs / 1000, end: f * frameMs / 1000}); start = -1; }
  }
  return pauses;
}
 
export function chunkPlan(duration, pauses, max = CHUNK_SECONDS) {
  const chunks = [];let at = 0;
  while (duration - at > max) {
    const lo = at + max * 0.6, hi = at + max;
    const pause = pauses.filter(p => (p.start + p.end) / 2 > lo && (p.start + p.end) / 2 <= hi).sort((a, b) => (b.end - b.start) - (a.end - a.start) || b.start - a.start)[0];
    const cut = pause ? Math.round((pause.start + pause.end) / 2 * 1000) / 1000 : hi;
    chunks.push({start: at, end: cut}); at = cut;
  }
  chunks.push({start: at, end: duration});
  return chunks;
}
 
export function encodeWav(samples, rate, start = 0, end = samples.length / rate) {
  const from = Math.max(0, Math.floor(start * rate)), to = Math.min(samples.length, Math.ceil(end * rate)), n = Math.max(0, to - from);
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, samples[from + i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([buf], {type: 'audio/wav'});
}

 
const timeOf = v => {
  if (typeof v === 'number') return v;
  const m = String(v ?? '').trim().match(/^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$|^(\d+(?:\.\d+)?)s?$/);
  if (!m) return NaN;
  return m[4] !== undefined ? Number(m[4]) : Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
};
export function cleanSpeech(text) {
  return String(text || '').replace(/\[[^\]]*\]|\([^)]*\)|<[^>]*>|[*_#`]/g, ' ').replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 600);
}
export function parseTranscript(reply, offset = 0, length = Infinity) {
  const text = String(reply || ''), fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i), body = (fenced ? fenced[1] : text).trim();
  const from = body.indexOf('['), to = body.lastIndexOf(']');
  if (from < 0 || to <= from) throw Error('Gemini did not send the transcript as a list.');
  let rows;
  try { rows = JSON.parse(body.slice(from, to + 1).replace(/,\s*([\]}])/g, '$1')); } catch { throw Error('Gemini’s transcript could not be read.'); }
  if (!Array.isArray(rows)) throw Error('Gemini did not send the transcript as a list.');
  const lines = [];
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    let start = timeOf(r.s ?? r.start), end = timeOf(r.e ?? r.end);
    const words = cleanSpeech(r.t ?? r.text);
    if (!words || !Number.isFinite(start)) continue;
    if (!Number.isFinite(end) || end <= start) end = start + Math.max(1, words.split(' ').length / 2.6);
    start = Math.max(0, Math.min(start, length)); end = Math.min(end, length);
    if (end - start < 0.2) continue;
    lines.push({start, end, text: words});
  }
  lines.sort((a, b) => a.start - b.start);
  for (let i = 0; i + 1 < lines.length; i++) if (lines[i].end > lines[i + 1].start) lines[i].end = Math.max(lines[i].start + 0.2, lines[i + 1].start);
  return lines.map(l => ({start: round(l.start + offset), end: round(l.end + offset), text: l.text}));
}
const round = x => Math.round(x * 1000) / 1000;
 
export function snapToPauses(lines, pauses, reach = 0.8) {
  const near = (t, edge) => { let best = null; for (const p of pauses) { const at = edge === 'start' ? p.end : p.start, d = Math.abs(at - t); if (d <= reach && (!best || d < best.d)) best = {at, d}; } return best ? best.at : t; };
  return lines.map(l => { const start = near(l.start, 'start'), end = near(l.end, 'end'); return end - start >= 0.3 ? {...l, start: round(start), end: round(end)} : l; });
}
const wordCount = t => String(t || '').trim().split(/\s+/).filter(Boolean).length;
const gapBefore = (pauses, t) => Math.max(0, ...pauses.filter(p => p.start <= t + 0.1 && p.end >= t - 0.1).map(p => p.end - p.start));
const HOOK = /^(?:alam (?:mo|nyo|niyo) ba|did you know|bakit|why|paano|how|what if|ano ang|sino|here(?:'|’)s|ito ang|ganito|listen|makinig|tandaan|remember|the (?:secret|truth|reason)|ang sikreto|ang totoo|\d)/i;
const FILLER = /^(?:uh+|uhm+|um+|ah+|eh+|ano|parang|like|basically|so+)[,.]?$/i;
 
export function scoreWindows(lines, pauses = [], {min = CLIP_MIN, max = CLIP_MAX} = {}) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    for (let j = i; j < lines.length; j++) {
      const start = lines[i].start, end = lines[j].end, seconds = end - start;
      if (seconds > max) break;
      if (seconds < min) continue;
      const part = lines.slice(i, j + 1), text = part.map(l => l.text).join(' '), words = text.split(/\s+/).filter(Boolean), reasons = [];
      let score = 0;
      if (/[?？]\s*$/.test(lines[i].text) || HOOK.test(lines[i].text)) { score += 1.5; reasons.push('Opens with a hook'); }
      if (i === 0 || gapBefore(pauses, start) >= 0.5 || /[.!?]\s*$/.test(lines[i - 1].text)) { score += 1; reasons.push('Starts cleanly'); }
      if (/[.!?…]["”']?\s*$/.test(lines[j].text)) { score += 2; reasons.push('Ends on a full sentence'); }
      if (j + 1 === lines.length || lines[j + 1].start - end >= 0.6 || gapBefore(pauses, end) >= 0.6) score += 1;
      const wps = words.length / seconds;
      if (wps >= 1.6 && wps <= 3.6) score += 1; else if (wps < 1.2) { score -= 1.5; reasons.push('Many silent parts'); }
      let long = 0; for (let k = i; k < j; k++) if (lines[k + 1].start - lines[k].end > 2.5) long++;
      score -= long;
      const filler = words.filter(w => FILLER.test(w)).length / Math.max(1, words.length);
      if (filler > 0.06) { score -= 1; reasons.push('Some filler words'); }
      score += 0.5 * Math.max(0, 1 - Math.abs(seconds - 55) / 10);
      out.push({from: i, to: j, start: round(start), end: round(end), seconds: round(seconds), words: words.length, score: Math.round(score * 100) / 100, reasons, text});
    }
  }
  return out.sort((a, b) => b.score - a.score || a.start - b.start);
}
 
export function pickBest(windows, count = 3) {
  const picked = [];
  for (const w of windows) { if (picked.length >= Math.min(count, MAX_PICKS)) break; if (picked.every(p => w.end <= p.start || w.start >= p.end)) picked.push(w); }
  return picked.sort((a, b) => a.start - b.start);
}
 
 
 
export function planScenes(lines, {counts = ['3', '5', '6', '8', '10'], durations = ['8', '10'], rate = 3.2} = {}) {
  if (!lines.length) throw Error('This part has no words.');
  const start = lines[0].start, seconds = lines.at(-1).end - start, words = lines.reduce((n, l) => n + wordCount(l.text), 0);
  const plans = [];
  for (const d of durations.map(Number)) for (const n of counts.map(Number)) if (n * d >= seconds + 0.5 && words <= Math.floor(n * d * rate) && n <= lines.length) plans.push({n, d});
  plans.sort((a, b) => a.n * a.d - b.n * b.d || a.d - b.d);
  for (const {n, d} of plans) {
    const cuts = sceneCuts(lines, n, d);
    if (cuts) {
      const scenes = []; let from = 0;
      for (const to of [...cuts, lines.length]) { const part = lines.slice(from, to); scenes.push({start: round(part[0].start), end: round(part.at(-1).end), text: part.map(l => l.text).join(' ')}); from = to; }
      return {sceneCount: String(n), sceneDuration: String(d), scenes};
    }
  }
  throw Error('This part could not be split into scenes that fit the clips. Pick another part.');
}
 
function sceneCuts(lines, n, d) {
  const L = lines.length, t0 = lines[0].start, total = lines.at(-1).end - t0;
   
  const best = Array.from({length: n + 1}, () => new Array(L + 1).fill(Infinity)), back = Array.from({length: n + 1}, () => new Array(L + 1).fill(-1));
  best[0][0] = 0;
  for (let s = 1; s <= n; s++) for (let k = s; k <= L; k++) for (let j = s - 1; j < k; j++) {
    if (best[s - 1][j] === Infinity) continue;
    const span = lines[k - 1].end - lines[j].start;
    if (span > d + 0.05) continue;
    const ideal = t0 + total * s / n, cost = best[s - 1][j] + (k < L ? Math.abs(lines[k - 1].end - ideal) : 0);
    if (cost < best[s][k]) { best[s][k] = cost; back[s][k] = j; }
  }
  if (best[n][L] === Infinity) return null;
  const cuts = []; for (let s = n, k = L; s > 1; s--) { k = back[s][k]; cuts.unshift(k); }
  return cuts;
}
 
 
export function scriptFor(scenes) {
  return scenes.map((s, i) => 'Scene ' + (i + 1) + '\n' + s.text.replace(/^(\s*[\p{L}\p{M}][\p{L}\p{M}\p{N} .'’-]{0,28}):(?!\d)/u, '$1,')).join('\n\n');
}
export function clock(seconds) { const s = Math.max(0, Math.round(seconds)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
