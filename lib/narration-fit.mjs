 
export const MAX_SPEECH_RATE = 1.1;
export function sceneFit(seconds, clipSeconds, sceneId = '') {
  if (!(seconds > 0) || !(clipSeconds > 0)) return {sceneId, status: 'missing', reason: 'Add a kept clip and narration for this scene.'};
  const lead = Math.min(0.15, clipSeconds * 0.05), room = clipSeconds - lead;
  if (seconds > room * MAX_SPEECH_RATE + 1e-6) return {sceneId, status: 'long', reason: 'Narration is ' + (seconds - room).toFixed(1) + ' s too long — shorten the text or regenerate.'};
  if (seconds < clipSeconds * 0.6) return {sceneId, status: 'short', severity: 'warning', lead, rate: 1, seconds, pad: room - seconds, reason: 'Narration leaves ' + (room - seconds).toFixed(1) + ' s quiet — add text or regenerate.'};
  const rate = Math.max(1, seconds / room);
  return {sceneId, status: rate > 1 ? 'stretch' : 'fits', lead, rate, seconds: seconds / rate, pad: Math.max(0, room - seconds / rate)};
}

 
 
export function compressSpeech(input, rate, sampleRate) {
  if (!(rate >= 1 && rate <= MAX_SPEECH_RATE + 1e-6)) throw Error('Speech correction must stay within 10%.');
  if (rate === 1) return input.slice();
  const length = Math.round(input.length / rate), output = new Float32Array(length), weights = new Float32Array(length);
  const grain = Math.round(sampleRate * 0.04), hop = Math.round(grain / 4);
  for (let at = -grain + hop; at < length; at += hop) {
    let source = Math.round(at * rate);
     
    if (at >= 0 && at + grain < length) {
      let best = -Infinity, shift = 0;
      const search = Math.round(sampleRate * 0.008);
      for (let delta = -search; delta <= search; delta += 3) {
        let dot = 0, energy = 0, reference = 0;
        for (let j = 0; j < grain - hop; j += 6) {
          const src = source + delta + j, dst = at + j;
          if (src < 0 || src >= input.length || !weights[dst]) continue;
          const a = output[dst] / weights[dst], b = input[src];
          dot += a * b; energy += b * b; reference += a * a;
        }
        const score = dot / Math.sqrt(energy * reference + 1e-12);
        if (score > best) { best = score; shift = delta; }
      }
      source += shift;
    }
    for (let j = 0; j < grain; j++) {
      const dst = at + j, src = source + j;
      if (dst < 0 || dst >= length || src < 0 || src >= input.length) continue;
      const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * j / (grain - 1));
      output[dst] += input[src] * w; weights[dst] += w;
    }
  }
  for (let i = 0; i < length; i++) if (weights[i]) output[i] /= weights[i];
  return output;
}

export function monoWav(samples, sampleRate) {
  const bytes = new ArrayBuffer(44 + samples.length * 2), v = new DataView(bytes);
  const str = (at, text) => { for (let i = 0; i < text.length; i++) v.setUint8(at + i, text.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, bytes.byteLength - 8, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  return new Blob([bytes], {type: 'audio/wav'});
}

export async function assembleScenes(segments, rows, blobFor, decode = decodeMono) {
  const rate = 24000, marks = [], issues = [], decoded = [];
  for (const segment of segments) {
    const row = rows.find(r => r.id === segment.sceneId), pcm = await decode(await blobFor(segment.id), rate);
    const fit = sceneFit(pcm.length / rate, row?.keptDuration, segment.sceneId);
    if (!['fits', 'stretch'].includes(fit.status)) issues.push({...fit, severity: fit.severity || 'error'});
    decoded.push({segment, pcm, fit});
  }
  if (issues.some(i => i.severity !== 'warning')) return {issues};
  const duration = rows.reduce((n, r) => Math.max(n, r.offset + r.keptDuration), 0);
  if (duration > 600) throw Error('Narration must be at most 10 minutes.');
  const output = new Float32Array(Math.ceil(duration * rate));
  for (const {segment, pcm, fit} of decoded) {
    const row = rows.find(r => r.id === segment.sceneId), from = Math.round((row.offset + fit.lead) * rate), audio = compressSpeech(pcm, fit.rate, rate);
     
    const length = Math.min(audio.length, Math.max(0, output.length - from));
    output.set(audio.subarray(0, length), from);
    marks.push({sceneId: segment.sceneId, from: from / rate, to: (from + length) / rate, delay: fit.lead});
  }
  return {blob: monoWav(output, rate), marks, duration, issues};
}

async function decodeMono(blob, rate) {
  if (!blob) throw Error('A scene recording is missing. Regenerate that scene.');
  const context = new OfflineAudioContext(1, 1, rate);
  const audio = await context.decodeAudioData(await blob.arrayBuffer()), mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const channel = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / audio.numberOfChannels;
  }
  return mono;
}
