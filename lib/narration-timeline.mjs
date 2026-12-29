 
 
 
 
 
const round = t => Math.round(t * 1000) / 1000;
export const MAX_SPILL = 1.5;

export function timelineHash(rows) {
  return JSON.stringify((rows || []).map(r => [r.id, round(r.offset), round(r.trimStart || 0), round(r.keptDuration)]));
}

 
export function schedule(marks, rows) {
  const byId = new Map((rows || []).map(r => [r.id, r]));
  return (marks || []).filter(m => byId.has(m.sceneId) && m.to > m.from).map(m => {
    const row = byId.get(m.sceneId);
    return {sceneId: m.sceneId, at: row.offset + Math.max(0, m.delay || 0), from: m.from, length: m.to - m.from};
  }).sort((a, b) => a.at - b.at);
}

 
export function timingIssues(marks, rows, takeDuration, sceneIds = (rows || []).map(r => r.id)) {
  const issues = [], byScene = new Map((marks || []).map(m => [m.sceneId, m])), rowById = new Map((rows || []).map(r => [r.id, r]));
  let lastTo = 0;
  for (const id of sceneIds) {
    const m = byScene.get(id), row = rowById.get(id);
    if (!row) { issues.push({sceneId: id, code: 'no-clip', text: 'This scene has no clip in the story.'}); continue; }
    if (!m) { issues.push({sceneId: id, code: 'no-mark', text: 'Place this scene in the narration.'}); continue; }
    if (!(m.from >= 0) || !(m.to > m.from)) { issues.push({sceneId: id, code: 'empty', text: 'This scene has no narration selected.'}); continue; }
    if (m.to > takeDuration + 0.01) issues.push({sceneId: id, code: 'past-end', text: 'The selection runs past the end of the narration.'});
    if (m.from < lastTo - 0.01) issues.push({sceneId: id, code: 'overlap', text: 'This scene repeats narration from the scene before.'});
     
     
    const next = (rows || []).find(r => Math.abs(r.offset - (row.offset + row.keptDuration)) < 0.01), nextMark = next && sceneIds.includes(next.id) ? byScene.get(next.id) : null;
    const spill = !next ? 0 : Math.min(MAX_SPILL, nextMark ? Math.max(0, nextMark.delay || 0) : next.keptDuration);
    const room = row.keptDuration - Math.max(0, m.delay || 0) + spill, need = m.to - m.from;
    if (need > room + 0.05) issues.push({sceneId: id, code: 'overflow', text: 'The narration is ' + (need - room).toFixed(1) + ' s longer than this clip. Trim the selection, start it earlier, or use a longer clip.'});
    lastTo = Math.max(lastTo, m.to);
  }
  return issues;
}

 
export function narrationAt(slices, t) {
  for (const s of slices || []) if (t >= s.at && t < s.at + s.length) return {audioTime: s.from + (t - s.at), sceneId: s.sceneId, remaining: s.at + s.length - t};
  return null;
}

 
export function clipWindows(slices, row) {
  const start = row.offset, end = row.offset + row.keptDuration, out = [];
  for (const s of slices || []) {
    const a = Math.max(start, s.at), b = Math.min(end, s.at + s.length);
    if (b > a) out.push({start: (row.trimStart || 0) + a - start, end: (row.trimStart || 0) + b - start});
  }
  return out;
}

 
 
export function sliceCuesToClip(cues, mark, row) {
  const shift = (row.trimStart || 0) + Math.max(0, mark.delay || 0), limit = (row.trimStart || 0) + row.keptDuration;
  return (cues || []).map(c => ({...c, start: c.start + shift, end: Math.min(limit, c.end + shift), words: (c.words || []).map(w => ({...w, start: w.start + shift, end: Math.min(limit, w.end + shift)}))})).filter(c => c.end > c.start);
}

 
export function sliceSegments(segments, from, to) {
  return (segments || []).map(s => ({start: Math.max(from, s.start) - from, end: Math.min(to, s.end) - from})).filter(s => s.end - s.start > 0.02);
}

 
 
 
export function firstPassMarks(scenes, takeDuration, segments = []) {
  const weights = scenes.map(s => Math.max(1, String(s.text || '').replace(/\s+/g, '').length)), total = weights.reduce((a, b) => a + b, 0);
  const speech = (segments || []).filter(s => s.end > s.start);
  const start = speech.length ? Math.max(0, speech[0].start - 0.15) : 0, end = speech.length ? Math.min(takeDuration, speech[speech.length - 1].end + 0.35) : takeDuration;
  const gaps = speech.slice(1).map((s, i) => (speech[i].end + s.start) / 2);
  const cuts = [start];let acc = 0;
  for (let i = 0; i < scenes.length - 1; i++) {
    acc += weights[i];
    let cut = start + (end - start) * acc / total;
    const near = gaps.filter(g => g > cuts[cuts.length - 1] + 0.3 && g < end - 0.3).sort((a, b) => Math.abs(a - cut) - Math.abs(b - cut))[0];
    if (near !== undefined) cut = near;
    cuts.push(Math.max(cuts[cuts.length - 1], cut));
  }
  cuts.push(end);
  return scenes.map((s, i) => ({sceneId: s.id, from: round(cuts[i]), to: round(cuts[i + 1]), delay: 0}));
}

 
 
 
 
 
 
export function fitMarks(marks, rows, segments = []) {
  const rowOf = new Map((rows || []).map(r => [r.id, r])), list = (marks || []).map(m => ({...m}));
  const kept = m => rowOf.get(m.sceneId)?.keptDuration ?? Infinity, space = m => kept(m) - Math.max(0, m.delay || 0);
  const need = list.reduce((n, m) => n + Math.max(0, m.to - m.from), 0), have = list.reduce((n, m) => n + Math.max(0, space(m)), 0);
  const result = (out, moved = []) => ({marks: out, moved, over: round(Math.max(0, need - have))});
  if (!list.length || !timingIssues(list, rows, Infinity, list.map(m => m.sceneId)).some(i => i.code === 'overflow')) return result(list);
  const speech = (segments || []).filter(s => s.end > s.start);
   
  const pauses = speech.slice(1).map((s, i) => round((speech[i].end + s.start) / 2)), cand = [...new Set(pauses.length ? pauses : list.slice(1).map(m => m.from))].sort((a, b) => a - b);
  const start = list[0].from, end = list[list.length - 1].to, n = list.length;
  const adjacent = i => { const r = rowOf.get(list[i].sceneId), s = rowOf.get(list[i + 1]?.sceneId); return !!(r && s && Math.abs(s.offset - (r.offset + r.keptDuration)) < 0.01); };
   
  let states = [{at: start, delay: 0, cost: 0, path: []}];
  for (let i = 0; i < n && states.length; i++) {
    const last = i === n - 1, next = [];
    for (const st of states) {
      const room = kept(list[i]) - st.delay, longest = room + (!last && adjacent(i) ? MAX_SPILL - 0.2 : 0);
      for (const p of last ? [end] : cand.filter(p => p > st.at + 0.3 && p - st.at <= longest && p < end - 0.3)) {
        const over = Math.max(0, p - st.at - room);
        if (last && over > 0.05) continue;
        next.push({at: p, delay: over > 0.05 ? round(over + 0.15) : 0, cost: st.cost + (last ? 0 : Math.abs(p - list[i].to)) + over * 3, path: [...st.path, {...list[i], from: st.at, to: p, delay: st.delay}]});
      }
    }
     
    const byAt = new Map();for (const s of next) (byAt.get(s.at) || byAt.set(s.at, []).get(s.at)).push(s);
    states = [...byAt.values()].flatMap(group => { group.sort((a, b) => a.delay - b.delay || a.cost - b.cost); let best = Infinity; return group.filter(s => s.cost < best && (best = s.cost, true)); });
  }
  if (!states.length) return result(list);
  const out = states.reduce((a, b) => b.cost < a.cost ? b : a).path;
  return result(out, out.filter((m, i) => m.from !== list[i].from || m.to !== list[i].to || (m.delay || 0) !== (list[i].delay || 0)).map(m => m.sceneId));
}

 
 
export function quietGaps(marks, rows, minSeconds = 1.2) {
  const rowOf = new Map((rows || []).map(r => [r.id, r]));
  return (marks || []).flatMap(m => {
    const r = rowOf.get(m.sceneId), gap = r ? r.keptDuration - Math.max(0, m.delay || 0) - (m.to - m.from) : 0;
    return gap >= minSeconds ? [{sceneId: m.sceneId, seconds: round(gap)}] : [];
  });
}

 
export function quietEndTrims(marks, rows, protectedMarks = []) {
  const valid = (marks || []).filter(m => m.from >= 0 && m.to > m.from);
  const slices = schedule([...valid, ...protectedMarks], rows), rowOf = new Map(rows.map(r => [r.id, r]));
  return quietGaps(valid, rows).flatMap(gap => {
    const row = rowOf.get(gap.sceneId), start = row.trimStart || 0, clipEnd = row.offset + row.keptDuration;
    const voiceEnd = slices.reduce((last, s) => s.at < clipEnd && s.at + s.length > row.offset
      ? Math.max(last, s.at + s.length - row.offset) : last, 0);
    const kept = Math.min(row.keptDuration, Math.max(3, Math.ceil((voiceEnd + .4) * 1000 - 1e-7) / 1000));
    const shorter = row.keptDuration - kept;
    return shorter > .001 ? [{...gap, start, end: start + kept, shorter}] : [];
  });
}
