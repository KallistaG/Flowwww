 
 
 
import {finishedStories} from './story-helpers.mjs';

export const BACKUP_FORMAT = 'flow-studio-project-backup';
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024 * 1024;

const blobToDataUrl = blob => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });

async function packProject(project) {
  const entries = [];
  for (const [id, media] of Object.entries(project.media || {})) {
    if (media?.blob) entries.push([id, {name: media.name, sha256: media.sha256, type: media.blob.type, dataUrl: await blobToDataUrl(media.blob)}]);
  }
  return {...project, media: Object.fromEntries(entries)};
}

const packAudio = async blob => ({type: blob.type, dataUrl: await blobToDataUrl(blob)});
async function packNarration(narration) {
  const {projectId, record, blob, segments} = narration;
  const packed = {projectId, record, audio: await packAudio(blob)};
  if (segments?.length) {
    packed.segments = [];
    for (const segment of segments) packed.segments.push({take: segment.take, audio: await packAudio(segment.blob)});
  }
  return packed;
}

 
export async function packBackup(records, now = Date.now(), narrations = []) {
  const projects = [];
  for (const p of records) if (p.id !== 'draft') projects.push(await packProject(p));
  const backup = {format: BACKUP_FORMAT, version: 1, exportedAt: now, projects};
  if (narrations.length) {
    backup.narrations = [];
    for (const narration of narrations) backup.narrations.push(await packNarration(narration));
  }
  return backup;
}

const JSON_LINES_TYPE = 'application/x-ndjson';
const MAX_LINE_CHARS = 256 * 1024 * 1024;
const INVALID_BACKUP = 'This is not a 0xFlow project backup.';
const paint = () => new Promise(resolve => setTimeout(resolve, 0));

function backupLine(value) {
  let json;
  try { json = JSON.stringify(value); } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw Error('A single story or narration is too large to back up in this browser.');
  }
  if (json.length > MAX_LINE_CHARS) throw Error('A single story or narration is too large to back up in this browser.');
  return new Blob([json, '\n'], {type: JSON_LINES_TYPE});
}

 
export async function buildBackup(projectIds, readProject, {now = Date.now(), narrations = [], onProgress = () => {}} = {}) {
  const ids = projectIds.filter(id => id !== 'draft'), parts = [];
  let finished = 0, projectCount = 0, voiceCount = 0;
  for (const [index, id] of ids.entries()) {
    onProgress('Backing up ' + (index + 1) + ' / ' + ids.length + ' stories…');
    await paint();
    const project = await readProject(id);
    if (!project) continue;
    parts.push(backupLine({project: await packProject(project)}));
    projectCount++;
    finished += finishedStories([project]);
  }
  for await (const narration of narrations) {
    onProgress('Backing up narration ' + (voiceCount + 1) + '…');
    await paint();
    parts.push(backupLine({narration: await packNarration(narration)}));
    voiceCount++;
  }
  const header = backupLine({format: BACKUP_FORMAT, version: 2, exportedAt: now, projectCount});
  return {parts: [header, ...parts], finished};
}

 
export function narrationRestorePlan(data, existingIds, validate = r => r) {
  const have = new Set(existingIds), out = [];
  for (const n of Array.isArray(data?.narrations) ? data.narrations : []) {
    if (typeof n?.projectId !== 'string' || !n.projectId || have.has(n.projectId) || !n.audio?.dataUrl) continue;
    try { const record = validate(n.record); if (record.takes.length !== 1) continue;
      const segments=(n.segments||[]).map(s=>({take:validate({...record,takes:[s.take]}).takes[0],blob:dataUrlToBlob(s.audio.dataUrl,s.audio.type)}));
      if(segments.some(s=>!s.take.sceneId)||new Set([record.takes[0].id,...segments.map(s=>s.take.id)]).size!==segments.length+1)continue;
      out.push({projectId: n.projectId, record, take: record.takes[0], blob: dataUrlToBlob(n.audio.dataUrl, n.audio.type), ...(segments.length?{segments}:{})}); have.add(n.projectId); } catch {   }
  }
  return out;
}

export function dataUrlToBlob(dataUrl, type) {
  const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(String(dataUrl || ''));
  if (!m) throw Error('A saved image in the backup is damaged.');
  const bytes = m[2] ? Uint8Array.from(atob(m[3]), c => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(m[3]));
  return new Blob([bytes], {type: type || m[1] || 'application/octet-stream'});
}

function restoreProjectRecord(p) {
  const entries = [];
  for (const [id, media] of Object.entries(p.media || {})) {
    if (media?.dataUrl) entries.push([id, {name: media.name, sha256: media.sha256, blob: dataUrlToBlob(media.dataUrl, media.type)}]);
  }
   
  const unfinished = ['queued', 'running'].includes(p.state);
  return {...p, media: Object.fromEntries(entries), ...(unfinished ? {state: 'failed', error: 'Restored from a backup while it was still being written. Rebuild it.'} : {})};
}

const isProject = p => typeof p?.id === 'string' && p.id !== '' && p.id !== 'draft';
const isLegacy = data => data?.format === BACKUP_FORMAT && data.version === 1 && Array.isArray(data.projects);

 
export function restorePlan(data, existingIds) {
  if (!isLegacy(data)) throw Error(INVALID_BACKUP);
  const have = new Set(existingIds), add = [];
  let skipped = 0;
  for (const p of data.projects) {
    if (!isProject(p)) continue;
    if (have.has(p.id)) { skipped++; continue; }
    add.push(restoreProjectRecord(p));
    have.add(p.id);
  }
  return {add, skipped};
}

 
async function readHeader(file) {
  const prefix = await file.slice(0, 4096).text();
  try {
    const header = JSON.parse(prefix.split('\n', 1)[0]);
    if (header?.format === BACKUP_FORMAT && header.version === 2) return header;
  } catch {   }
  return null;
}

 
async function* backupLines(file) {
  let pieces = [], length = 0;
  const stream = file.stream().pipeThrough(new TextDecoderStream());
  for await (const chunk of stream) {
    let start = 0;
    while (start < chunk.length) {
      const newline = chunk.indexOf('\n', start);
      const end = newline < 0 ? chunk.length : newline;
      length += end - start;
      if (length > MAX_LINE_CHARS) pieces = [];
      else pieces.push(chunk.slice(start, end));
      if (newline < 0) break;
      yield length > MAX_LINE_CHARS ? null : pieces.join('');
      pieces = [];
      length = 0;
      start = newline + 1;
    }
  }
  if (length) yield length > MAX_LINE_CHARS ? null : pieces.join('');
}

export async function restoreBackup(file, {existingIds = [], existingNarrationIds = [], addProject,
  addNarration = () => false, validateNarration, onProgress = () => {}}) {
  const header = await readHeader(file);
  const done = new Set(existingIds), voices = new Set(existingNarrationIds);
  const result = {restored: 0, skipped: 0, voices: 0, damaged: 0, narrationFailures: 0};
  let processed = 0, processedVoices = 0;
  const total = header?.projectCount;
  const restoreProject = async p => {
    onProgress('Restoring ' + (++processed) + (Number.isSafeInteger(total) && total >= processed ? ' / ' + total : '') + ' stories…');
    await paint();
    if (!isProject(p)) { result.damaged++; return; }
    if (done.has(p.id)) { result.skipped++; return; }
    let project;
    try { project = restoreProjectRecord(p); } catch { result.damaged++; return; }
    try {
      if (await addProject(project)) result.restored++;
      else result.skipped++;
      done.add(p.id);
    } catch (error) {
      const noun = result.restored === 1 ? ' story. ' : ' stories. ';
      throw Error('Restore stopped after saving ' + result.restored + noun + error.message, {cause: error});
    }
  };
  const restoreVoice = async n => {
    onProgress('Restoring narration ' + (++processedVoices) + '…');
    await paint();
    if (voices.has(n?.projectId)) return;
    const [entry] = narrationRestorePlan({narrations: [n]}, [], validateNarration);
    if (!entry) { result.damaged++; return; }
    try {
      if (await addNarration(entry)) result.voices++;
      voices.add(entry.projectId);
    } catch { result.narrationFailures++; }
  };

  if (header) {
    let first = true;
    for await (const line of backupLines(file)) {
      if (first) { first = false; continue; }
      if (line?.trim() === '') continue;
      let row;
      try { row = JSON.parse(line); } catch { result.damaged++; continue; }
      if (row && Object.hasOwn(row, 'project')) await restoreProject(row.project);
      else if (row && Object.hasOwn(row, 'narration')) await restoreVoice(row.narration);
      else result.damaged++;
    }
  } else {
    if (file.size > MAX_BACKUP_BYTES) throw Error('The legacy backup is larger than 2 GB.');
    let data;
    try { data = JSON.parse(await file.text()); } catch (error) {
      if (error instanceof RangeError) throw Error('This legacy backup is too large to read in this browser.');
      throw Error(INVALID_BACKUP);
    }
    if (!isLegacy(data)) throw Error(INVALID_BACKUP);
    for (const p of data.projects) if (isProject(p)) await restoreProject(p);
    if (Array.isArray(data.narrations)) for (const n of data.narrations) await restoreVoice(n);
  }
  return result;
}

async function withProjects(task) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('flow-faceless-projects', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('projects', {keyPath: 'id'});
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try { return await task(db); } finally { db.close(); }
}

function projectRequest(db, mode, operation) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('projects', mode), request = operation(tx.objectStore('projects'));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error || Error('Project storage operation was cancelled.'));
  });
}

export function savedProjectCount() {
  return withProjects(db => new Promise((resolve, reject) => {
    const tx = db.transaction('projects', 'readonly'), request = tx.objectStore('projects').openCursor();
    let count = 0;
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (cursor.key !== 'draft' && !cursor.value.parentProjectId) count++;
      cursor.continue();
    };
    tx.oncomplete = () => resolve(count);
    tx.onabort = () => reject(tx.error || Error('Could not count saved projects.'));
  }));
}

async function saveBackupBlob(blob) {
  const url = URL.createObjectURL(blob);
  let id;
  try {
    id = await chrome.downloads.download({url, filename: '0xtnp-project-backup.jsonl', saveAs: true});
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }

  const {onChanged} = chrome.downloads;
  const terminal = state => state === 'complete' || state === 'interrupted';
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    clearTimeout(fallback);
    onChanged.removeListener(onChange);
    URL.revokeObjectURL(url);
  };
  const onChange = change => {
    if (change.id === id && terminal(change.state?.current)) release();
  };
  const fallback = setTimeout(release, 30 * 60_000);
  onChanged.addListener(onChange);
   
  void chrome.downloads.search({id}).then(([item]) => {
    if (terminal(item?.state)) release();
  }, () => {});
}

export async function downloadProjectBackup(onProgress) {
  onProgress('Preparing the backup…');
  const workspace = await import('./story-workspace.mjs');
  const {parts, finished} = await withProjects(async db => {
    const ids = await projectRequest(db, 'readonly', store => store.getAllKeys());
    return buildBackup(ids, id => projectRequest(db, 'readonly', store => store.get(id)), {
      narrations: workspace.backupNarrations(), onProgress,
    });
  });
  onProgress('Opening the save dialog…');
  await saveBackupBlob(new Blob(parts, {type: JSON_LINES_TYPE}));
  await chrome.storage.local.set({projectBackupCount: finished});
  return finished;
}

export async function restoreProjectBackup(file, onProgress) {
  onProgress('Reading the backup…');
  const workspace = await import('./story-workspace.mjs');
  const {narrationSettings} = await import('./story-narration.mjs');
  return withProjects(async db => restoreBackup(file, {
    onProgress,
    existingIds: await projectRequest(db, 'readonly', store => store.getAllKeys()),
    existingNarrationIds: await workspace.narrationIds().catch(() => []),
    validateNarration: narrationSettings,
    addProject: async project => {
       
      try { await projectRequest(db, 'readwrite', store => store.add(project)); return true; }
      catch (error) { if (error.name === 'ConstraintError') return false; throw error; }
    },
    addNarration: n => workspace.restoreNarration(n.projectId, n.record, n.take, n.blob, n.segments),
  }));
}
