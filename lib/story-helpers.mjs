 

 
 
export function runEstimate(p, {sheets = false, doneIds = p.videoDoneIds || []} = {}) {
  const redo = new Set(p.redoIds || []), missing = x => !p.media?.[x.id] || redo.has(x.id);
  const imageOnly = p.setup?.exportProfile === 'Image prompts only', noSceneImages = p.setup?.exportProfile === 'Recurring assets + video';
  const scenes = p.project?.scenes || [], references = (p.project?.assets || []).filter(missing).length;
  const scenesMissing = noSceneImages ? 0 : scenes.filter(missing).length;
  const sceneImages = sheets ? Math.ceil(scenesMissing / 4) : scenesMissing;
  const done = new Set(doneIds), videos = imageOnly ? 0 : scenes.filter(s => !done.has(s.id)).length;
  const happy = p.target?.videoPlatform === 'oxlabs' && ['happywan','happywan-prime'].includes(p.target.oxlabsModel);
  const lengths = happy && videos ? scenes.filter(s => !done.has(s.id)).map(s =>
    Math.max(8, Math.min(30, Math.round(s.durationSeconds || p.setup.sceneDuration)))) : [];
  return {references, scenes: scenesMissing, sceneImages, sheets: !!sheets && scenesMissing > 0, videos, ...(new Set(lengths).size > 1 ? {mixed:true} : {}), videoSeconds: lengths.length ? lengths.reduce((a,b)=>a+b,0) : videos * (Number(p.setup?.sceneDuration) || 8)};
}

 
 
export const FLOW_VIDEO_CREDITS = {'Omni 1.1 Flash': {4: 7, 6: 10, 8: 12, 10: 15}};
 
 
export const OMNI_12_PER_SECOND = {'360p': 1, '720p': 3};
export function videoCredits(model, seconds, count, resolution = '720p') {
  const s = Number(seconds), rate = OMNI_12_PER_SECOND[resolution];
  const per = model === 'Omni 1.2 Flash' ? (rate && s >= 3 && s <= 15 ? rate * Math.min(s, 10) + 2 * rate * Math.max(0, s - 10) : 0)
    : resolution === '720p' ? FLOW_VIDEO_CREDITS[model]?.[s] : 0;
  return per && count ? per * count : 0;
}

export function estimateText(e, {imagePlatform = '', videoPlatform = '', model = '', oxlabsModel, oxlabsQuality = '480p', oxlabsRate = 0, resolution = '720p'} = {}) {
  const name = x => ({oxlabs: '0xLabs', flow: 'Flow', chatgpt: 'ChatGPT', gemini: 'Gemini', grok: 'Grok', vids: 'Google Vids', higgsfield: 'Higgsfield'})[x] || x;
  const images = e.references + e.sceneImages, parts = [];
  if (images) parts.push(images + ' image' + (images === 1 ? '' : 's') + (e.sheets ? ' (' + e.sceneImages + ' storyboard sheet' + (e.sceneImages === 1 ? '' : 's') + ' for ' + e.scenes + ' scenes)' : '') + (imagePlatform ? ' on ' + name(imagePlatform) : ''));
  const happy = videoPlatform === 'oxlabs' && ['happywan','happywan-prime'].includes(oxlabsModel);
  const labs = happy ? (oxlabsModel === 'happywan-prime' ? 'HappyWan Prime' : 'HappyWan') + ' ' + oxlabsQuality : 'Omni 1.2 Flash';
  const length = e.mixed ? ' (' + e.videoSeconds + 's total)' : ' × ' + Math.round(e.videoSeconds / e.videos) + 's';
  if (e.videos) parts.push(e.videos + ' video' + (e.videos === 1 ? '' : 's') + length + (videoPlatform ? ' on ' + name(videoPlatform) + (videoPlatform === 'oxlabs' ? ' (' + labs + ')' : videoPlatform === 'flow' && model ? ' (' + model + ')' : '') : ''));
  const credits = videoPlatform === 'flow' && e.videos ? videoCredits(model, Math.round(e.videoSeconds / e.videos), e.videos, resolution) : 0;
  return parts.length ? 'This run makes ' + parts.join(' + ') + '.' + (happy && e.videos ? (oxlabsRate > 0 ? ' Videos cost about $' + (e.videoSeconds * oxlabsRate).toFixed(2) + ' from your HappyWan balance on 0xLabs ($' + oxlabsRate.toFixed(2) + ' per second).' : ' Videos use your HappyWan balance.') : '') + (credits ? ' The videos use about ' + credits + ' Flow credits (' + resolution + ').' : '') + ' Check you have enough credits first.' : '';
}

 
export const BACKUP_EVERY = 5;
export function finishedStories(records) {
  return records.filter(r => r.id !== 'draft' && (r.state === 'videos_finished' || (r.setup?.exportProfile === 'Image prompts only' && r.imagesReviewed))).length;
}
export function backupDue(records, lastCount = 0) {
  const n = finishedStories(records);
  return n - (Number(lastCount) || 0) >= BACKUP_EVERY ? n : 0;
}

 
export function partEnding(p) {
  const last = (p.project?.scenes || []).at(-1);
  if (!last) return '';
  const line = String(last.speech || '').replace(/\[[^\]]*\]/g, '').split(/\n/).map(x => x.trim()).filter(Boolean).at(-1) || '';
  return line.slice(0, 160);
}

 
 
export function parsePronunciations(text) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^\s*(.+?)\s*(?:=|→|->|:)\s*(.+?)\s*$/.exec(line);
    if (m && m[1].length <= 60 && m[2].length <= 80 && !out.some(x => x.word.toLowerCase() === m[1].toLowerCase())) out.push({word: m[1], say: m[2]});
  }
  return out.slice(0, 20);
}
export function pronunciationLine(pairs, speech) {
  const text = String(speech || '').toLowerCase();
  const used = pairs.filter(p => text.includes(p.word.toLowerCase()));
  return used.length ? 'PRONUNCIATION — ' + used.map(p => 'say "' + p.word + '" as "' + p.say + '"').join('; ') + '.' : '';
}
