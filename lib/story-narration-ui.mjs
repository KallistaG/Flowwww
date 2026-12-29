 
 
 
import * as S from './story-workspace.mjs';
import * as N from './story-narration.mjs';
import * as T from './narration-timeline.mjs';
import * as F from './story-finish.mjs';
import {inspectNarration, analyzeVoice} from './story-render.mjs';
import {assembleScenes} from './narration-fit.mjs';
import {sceneChecks, serverClient, fitTextError} from './story-narration-generate.mjs';

 
export function createNarration({getProject, getOrder, storyTimeline, reloadTrimmedClips, stopPlayback, onChange, notice, generator = null, pilot = false, fitClient = serverClient()}) {
  const $ = id => document.getElementById(id), node = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  let projectId = '', record = null, rows = [], current = {active: false, reason: 'off'}, draft = null, open = false, inspecting = 0;
  const audioCache = new Map(), speechCache = new Map(), player = new Audio(); player.preload = 'auto'; player.hidden = true; document.body.append(player);
  let playerTake = '', playerUrl = '', review = null, stopTimer = 0, playRun = 0;
  let timingVoice = '', fittingText = false, trimmingQuiet = false;
  const trimQuietButton = $('narrTrimQuiet');
  const undoLines = new Map();
  function scenePlan() {
    return getOrder().map(id => { const row = rows.find(r => r.id === id), scene = scenesOf().find(s => s.id === id);
      return {id, hasClip: !!row, seconds: row?.keptDuration || Number(scene?.durationSeconds || scene?.seconds || getProject()?.setup?.sceneDuration) || 0}; });
  }
  const checks = () => sceneChecks(draft, getOrder(), scenePlan(), timingVoice);
  function changeLine(id, text) { draft.draft.sceneTexts[id] = text; draft.draft.revision++; if (draft.timing) draft.timing.reviewed = false; }
   
  const storyLanguage = (language, setup) => (language && language !== 'Custom' ? language : setup?.language === 'Custom' ? setup?.customLanguage : setup?.language) || 'English';
  async function fitLines(ids) {
    if (fittingText) return;
    const selected = checks().filter(s => ids.includes(s.id) && s.long && s.targetWords > 0);
    if (!selected.length) return;
    const original = Object.fromEntries(selected.map(s => [s.id, draft.draft.sceneTexts[s.id]])), project = projectId, activeDraft = draft;
    fittingText = true; renderDialog(); info('Making the lines shorter…');
    try {
      const names = (getProject()?.project?.assets || []).map(a => a.name || a.label).filter(n => typeof n === 'string' && selected.some(s => original[s.id].includes(n))).slice(0, 30);
      const result = await fitClient.fitText({language: storyLanguage(draft.draft.language, getProject()?.setup), names, scenes: selected.map(s => ({id: s.id, text: original[s.id], maxWords: s.targetWords}))});
      if (!open || project !== projectId || draft !== activeDraft) return;
      const lines = result.scenes || [];
      if (lines.length !== selected.length || new Set(lines.map(s => s.id)).size !== lines.length || lines.some(s => !selected.some(c => c.id === s.id) || typeof s.text !== 'string')) throw Error('The shorter lines could not be checked. Your text was kept.');
      let changed = 0;
      for (const line of lines) if (draft.draft.sceneTexts[line.id] === original[line.id]) { undoLines.set(line.id, original[line.id]); changeLine(line.id, line.text); changed++; }
      info(changed ? 'Lines shortened. Read them before generating. Use Undo to keep the previous text.' : 'The text changed while shortening. Your edits were kept.');
    } catch (e) { if (open && project === projectId) info(fitTextError(e), true); }
    finally { fittingText = false; if (open && project === projectId) renderDialog(); }
  }
  function fitButton(ids, title) { const b = node('button', title); b.type = 'button'; b.disabled = fittingText; b.onclick = () => fitLines(ids); return b; }

  async function blobFor(takeId) { if (!audioCache.has(takeId)) audioCache.set(takeId, S.narrationAudio(takeId)); return audioCache.get(takeId); }
  async function speechFor(takeId) { if (!speechCache.has(takeId)) speechCache.set(takeId, blobFor(takeId).then(b => b ? analyzeVoice(b) : [])); return speechCache.get(takeId); }
  const scenesOf = () => getProject()?.project?.scenes || [];
  const label = id => 'Scene ' + (getOrder().indexOf(id) + 1);

   
  async function refresh(id) {
    if (id !== projectId) { projectId = id; player.pause(); }
    const project = getProject(), order = getOrder();
    if (!project) { record = null; current = {active: false, reason: 'off'}; return current; }
    try { record = await S.narration(id); } catch { record = null; }
    rows = (await storyTimeline()).rows;
    current = record ? N.narrationState(record, rows, order) : {active: false, reason: 'off'};
    if (current.active) await preparePlayer(current.take.id); else player.pause();
    $('openNarration')?.classList.toggle('active', !!current.active);
    if ($('openNarration')) $('openNarration').hidden = !((typeof pilot === 'function' ? pilot() : pilot) && N.narrationFits(project.setup)) && !record;
    return current;
  }
  async function preparePlayer(takeId) {
    if (playerTake === takeId) return;
    const blob = await blobFor(takeId); if (!blob) return;
    player.pause(); if (playerUrl) URL.revokeObjectURL(playerUrl); playerUrl = URL.createObjectURL(blob); player.src = playerUrl; playerTake = takeId;
  }

   
  function sync(storyTime, playing) {
    clearTimeout(stopTimer);
    if (!current.active || !playing || storyTime === null) { player.pause(); return; }
    const at = T.narrationAt(T.schedule(current.marks, rows), storyTime);
    if (!at) { player.pause(); return; }
    player.volume = record.volume;
    if (Math.abs(player.currentTime - at.audioTime) > 0.15) player.currentTime = at.audioTime;
    if (player.paused) player.play().catch(() => {});
     
    stopTimer = setTimeout(() => player.pause(), Math.max(0, Math.min(at.remaining, at.audioTime + at.remaining - player.currentTime)) * 1000);
  }
  function pause() { clearTimeout(stopTimer); player.pause(); }

   
  async function cuesFor(id) {
    if (!current.active) return null;
    const mark = current.marks.find(m => m.sceneId === id), row = rows.find(r => r.id === id);
    if (!mark || !row) return [];
    const segments = T.sliceSegments(await speechFor(current.take.id), mark.from, mark.to);
    return T.sliceCuesToClip(F.timeCues(record.draft.sceneTexts[id] || '', mark.to - mark.from, segments), mark, row);
  }
  function voiceFor(id) { if (!current.active) return null; const row = rows.find(r => r.id === id); return row ? T.clipWindows(T.schedule(current.marks, rows), row) : []; }
  async function exportOptions() {
    if (!record?.enabled) return null;
    if (!current.active) throw Error((current.text || 'Narration needs review.') + ' Or turn narration off in 🎙 Narration to export with the original audio.');
    return {narration: {blob: await blobFor(current.take.id), slices: T.schedule(current.marks, rows), volume: record.volume}, originalVolume: record.originalVolume};
  }

   
  function info(text, bad = false) { $('narrInfo').textContent = text; $('narrInfo').classList.toggle('error', bad); }
  function takeOf(d = draft) { return d?.takes.find(t => t.id === d.selectedTakeId) || null; }
  async function openDialog() {
    if (!getProject()) return;
    stopPlayback(); open = true; undoLines.clear(); onChange();
    rows = (await storyTimeline()).rows;
    try { draft = record ? N.narrationSettings(record) : N.emptyNarration(getProject(), getOrder()); } catch (e) { draft = N.emptyNarration(getProject(), getOrder()); info(e.message, true); }
    if (record && !record.mode && !record.takes?.length) draft.mode = N.emptyNarration(getProject(), getOrder()).mode;
    for (const id of getOrder()) if (draft.draft.sceneTexts[id] === undefined) draft.draft.sceneTexts[id] = N.emptyNarration(getProject(), getOrder()).draft.sceneTexts[id];
     
    $('narrScriptStep').open = !draft.takes.length; $('narrMarks').classList.remove('fine'); $('narrFine').setAttribute('aria-pressed', 'false');
    $('narrFile').value = ''; info(''); renderDialog(); $('narrationDialog').showModal();
    generator?.opened?.(api);
     
    const take = takeOf(), marks = take && draft.timing && draft.timing.takeId === take.id ? draft.timing.sceneMarks : null;    
     
    if (take && !marks && rows.length) { await autoPlace().catch(e => info(e.message, true)); return; }
    if (take && marks?.length && !draft.timing.reviewed && T.timingIssues(marks, rows, take.durationSeconds, getOrder().filter(id => String(draft.draft.sceneTexts[id] || '').trim())).some(i => i.code === 'overflow')) await autoPlace().catch(e => info(e.message, true));
  }
  function closeDialog() { if (trimmingQuiet) return; inspecting++; playRun++; stopReview(); generator?.stop?.(); open = false; draft = null; $('narrationDialog').close(); onChange(); }
  function renderDialog() {
    $('narrEnabled').checked = !!draft.enabled; $('narrVolume').value = String(Math.round(draft.volume * 100)); $('narrVolumeOut').textContent = $('narrVolume').value + '%';
    $('narrOriginal').value = String(Math.round(draft.originalVolume * 100)); $('narrOriginalOut').textContent = $('narrOriginal').value + '%'; renderMix();
    const texts = $('narrScript'); texts.replaceChildren();
    const toolbar = node('div'); toolbar.id = 'narrFitLines'; texts.append(toolbar);
    for (const id of getOrder()) {
      const row = node('label', undefined, 'narr-line'), area = node('textarea'); area.rows = 2; area.maxLength = N.MAX_SCENE_TEXT; area.value = draft.draft.sceneTexts[id] || '';
       
      const fit = () => { area.style.height = 'auto'; area.style.height = area.scrollHeight + 2 + 'px'; };
      area.oninput = () => { changeLine(id, area.value); fit(); renderBudgets(); renderMarks(); renderState(); generator?.render?.(api); };
      requestAnimationFrame(fit); area.rows = 1;
      row.append(node('small', String(getOrder().indexOf(id) + 1)), area); area.setAttribute('aria-label', label(id) + ' narration'); texts.append(row);
      const meta = node('div', undefined, 'narr-script-meta'); meta.dataset.sceneId = id; row.append(meta);
    }
    renderBudgets();
    renderTakes(); renderMarks(); renderState(); generator?.render?.(api);
  }
  function renderBudgets() {
    const toolbar = $('narrFitLines');
    if (toolbar) { toolbar.replaceChildren(); const long = checks().filter(c => c.long && c.targetWords > 0); if (draft.mode === 'scenes' && long.length) toolbar.append(fitButton(long.map(c => c.id), 'Fit all long lines')); }
    for (const c of checks()) {
      const meta = $('narrScript').querySelector('[data-scene-id="' + c.id + '"]'); if (!meta) continue;
      meta.replaceChildren(); meta.hidden = draft.mode !== 'scenes';
      meta.append(node('span', c.words + ' / ' + (c.long && c.recording ? c.targetWords : c.budget) + ' words' + (c.planned ? ' · planned ' + c.seconds + ' s' : ''), c.long ? 'narr-issue' : 'trim-note'));
      if (c.long && c.targetWords > 0) meta.append(fitButton([c.id], 'Make lines fit'));
      if (undoLines.has(c.id)) { const undo = node('button', 'Undo'); undo.type = 'button'; undo.onclick = () => { changeLine(c.id, undoLines.get(c.id)); undoLines.delete(c.id); renderDialog(); }; meta.append(undo); }
    }
  }
   
  $('narrScriptStep').addEventListener('toggle', () => { for (const a of $('narrScript').querySelectorAll('textarea')) { a.style.height = 'auto'; a.style.height = a.scrollHeight + 2 + 'px'; } });
  function renderTakes() {
    const list = $('narrTakes'); list.replaceChildren();
     
    for (const t of draft.takes.filter(t => !t.sceneId)) {
      const row = node('div', undefined, 'narr-take'), pick = node('input'); pick.type = 'radio'; pick.name = 'narrTake'; pick.checked = draft.selectedTakeId === t.id;
      pick.onchange = () => { draft.selectedTakeId = t.id; if (draft.timing?.takeId !== t.id) draft.timing = null; renderMarks(); renderState(); };
      const text = node('span', (t.name || t.voiceId || (t.source !== 'imported' ? 'AI narrator' : 'Imported')) + ' · ' + t.durationSeconds.toFixed(1) + ' s');
      const listen = node('button', '▶'); listen.type = 'button'; listen.title = 'Listen to this take'; listen.setAttribute('aria-label', 'Listen to this take'); listen.onclick = () => listenTake(t.id, listen);
      const remove = node('button', '✕'); remove.type = 'button'; remove.title = 'Remove this take'; remove.setAttribute('aria-label', 'Remove this take');
      remove.onclick = async () => { if (!confirm('Remove this narration take from this story? It cannot be undone.')) return; try { draft = await S.removeNarrationTake(projectId, draft, t.id); record = draft; audioCache.delete(t.id); speechCache.delete(t.id); renderDialog(); } catch (e) { info(e.message, true); } };
      row.append(pick, text, listen, remove); list.append(row);
    }
  }
  function marksOf() { return draft.timing && draft.selectedTakeId && draft.timing.takeId === draft.selectedTakeId ? draft.timing.sceneMarks || [] : []; }
  function setMarks(marks, reviewed = false) { draft.timing = {takeId: draft.selectedTakeId, timelineHash: T.timelineHash(rows), scriptHash: N.scriptHash(draft.draft, getOrder()), reviewed, sceneMarks: marks}; }
  function quietPlans(){
    const take=takeOf();if(!take)return [];
    const marks=marksOf(),ids=getOrder().filter(id=>String(draft.draft.sceneTexts[id]||'').trim());
    const blocked=new Set(T.timingIssues(marks,rows,take.durationSeconds,ids).map(issue=>issue.sceneId));
    const protectedMarks=current.active&&record?.timing?.timelineHash===T.timelineHash(rows)?current.marks:[];
    return T.quietEndTrims(marks,rows,protectedMarks).filter(plan=>!blocked.has(plan.sceneId));
  }
  function quietAdvice(take,words,id){
    return take.source==='imported'?'Press Trim quiet ends to cut the silence.':
      'Add about '+words+' words to line '+(getOrder().indexOf(id)+1)+' in Script, then generate again.';
  }
  function renderMarks() {
    const box = $('narrMarks'); box.replaceChildren(); const take = takeOf();
    const gaps=quietPlans();
    if(trimQuietButton){trimQuietButton.hidden=!reloadTrimmedClips||!gaps.length;trimQuietButton.disabled=trimmingQuiet;}
    if (draft.mode === 'scenes') {
      const list = checks(), marks = marksOf(), placed = list.filter(c => c.hasClip && c.words);
      for (const c of list) {
        const line = node('div', undefined, 'narr-mark'), play = node('button', '▶', 'narr-play'); play.type = 'button'; play.disabled = !c.recording; play.setAttribute('aria-label', 'Play ' + label(c.id)); play.onclick = () => reviewScene(c.id, false, play).catch(e => info(e.message, true));
        line.append(play, node('strong', label(c.id)), node('span', c.text, 'narr-fit ' + c.tone));
        if (c.recording && c.hasClip && c.long && c.targetWords > 0) line.append(fitButton([c.id], 'Make lines fit'));
        const quiet=gaps.find(g=>g.sceneId===c.id);
        if(quiet)line.append(node('small',quiet.seconds.toFixed(1)+' s quiet at the end · '+quietAdvice(take,Math.max(2,Math.round(quiet.seconds*2.5)),c.id),'narr-quiet'));
        box.append(line);
      }
      const ready = !!take?.fitted && !!marks.length && placed.every(c => c.recording && !c.long) && !T.timingIssues(marks, rows, take.durationSeconds, placed.map(c => c.id)).length;
      $('narrFitSummary').textContent = placed.filter(c => c.recording).length + ' of ' + placed.length + ' recordings made';
      $('narrAuto').disabled = !placed.some(c => c.recording); $('narrFine').disabled = true; box.classList.remove('fine');
      $('narrReviewed').checked = ready && !!draft.timing?.reviewed; $('narrReviewed').disabled = !ready; $('narrPlayAll').disabled = !placed.some(c => c.recording && !c.long);
      return;
    }
    $('narrAuto').disabled = !take; $('narrReviewed').disabled = !take; $('narrPlayAll').disabled = !take; $('narrFine').disabled = !take;
    if (!take) { $('narrFitSummary').textContent = ''; box.append(node('p', 'Generate or import a take first; the scenes are placed for you.', 'trim-note')); return; }
    const marks = marksOf(), issues = T.timingIssues(marks, rows, take.durationSeconds, getOrder().filter(id => String(draft.draft.sceneTexts[id] || '').trim()));
    if (take.fitted) { $('narrFine').disabled = true; $('narrMarks').classList.remove('fine'); }
     
    const spoken = marks.reduce((n, m) => n + Math.max(0, m.to - m.from), 0);
    const pace = spoken > 0 ? marks.reduce((n, m) => n + F.spokenText(draft.draft.sceneTexts[m.sceneId] || '').split(/\s+/).filter(Boolean).length, 0) / spoken : 2.8;
    let quietCount = 0;
    for (const id of getOrder()) {
      const m = marks.find(x => x.sceneId === id), row = rows.find(r => r.id === id), line = node('div', undefined, 'narr-mark');
      const field = (key, title) => { const f = node('label', title), input = node('input'); input.type = 'number'; input.step = '0.05'; input.min = '0'; input.value = m ? String(m[key]) : ''; input.disabled = !m;
        input.onchange = () => { const v = Number(input.value); if (!Number.isFinite(v) || v < 0) return; setMarks(marksOf().map(x => x.sceneId === id ? {...x, [key]: Math.round(v * 1000) / 1000} : x)); renderMarks(); renderState(); }; f.append(input); return f; };
      const play = node('button', '▶', 'narr-play'); play.type = 'button'; play.disabled = !m || !row; play.title = 'Play ' + label(id) + ' with its narration'; play.setAttribute('aria-label', play.title); play.onclick = () => reviewScene(id);
      const own = issues.filter(i => i.sceneId === id), quiet = !own.length && gaps.find(g => g.sceneId === id);
       
      const status = !m ? ['not placed', 'warn'] : own.length ? ['needs a fix', 'bad'] : quiet ? [quiet.seconds.toFixed(1) + ' s quiet at the end', 'warn'] : ['✓ ' + (m.to - m.from).toFixed(1) + ' s' + (m.delay > 0 ? ', starts +' + m.delay.toFixed(1) + ' s' : '') + (row ? ' of ' + row.keptDuration.toFixed(1) + ' s' : ''), 'ok'];
      const fields = node('div', undefined, 'narr-fields'); fields.append(field('from', 'From (s)'), field('to', 'To (s)'), field('delay', 'Start after (s)'));
      line.append(play, node('strong', label(id)), node('span', status[0], 'narr-fit ' + status[1]), fields);
      for (const issue of own) line.append(node('small', issue.text, 'narr-issue'));
      if (quiet) { quietCount++; const add = Math.max(2, Math.round(quiet.seconds * pace * 0.9)); line.append(node('small',quietAdvice(take,add,id),'narr-quiet')); }
      box.append(line);
    }
    const bad = new Set(issues.map(i => i.sceneId)).size;
    $('narrFitSummary').textContent = !marks.length ? 'not placed yet' : bad ? bad + ' scene' + (bad === 1 ? ' needs' : 's need') + ' a fix' : quietCount ? '✓ all fit · ' + quietCount + ' quiet end' + (quietCount === 1 ? '' : 's') : '✓ all ' + marks.length + ' scenes fit';
    $('narrReviewed').checked = !!draft.timing?.reviewed && !issues.length; $('narrReviewed').disabled = !!issues.length || !marks.length;
  }
  async function trimQuietEnds(){
    if(trimmingQuiet||!reloadTrimmedClips)return;
    const plans=quietPlans();if(!plans.length)return;
    const id=projectId,before=rows,marks=marksOf(),kept=new Map(),dialog=$('narrationDialog');
    const reviewed=draft.timing?.reviewed&&draft.timing.timelineHash===T.timelineHash(before);
    let shorter=0,skipped=0,failure=null;
    trimmingQuiet=true;trimQuietButton.disabled=true;dialog.inert=true;
    playRun++;stopReview();$('narrPlayAll').textContent='▶ Play all';info('Trimming quiet ends…');
    try{
      for(const plan of plans){
        const row=before.find(r=>r.id===plan.sceneId);
        try{
           
          await S.saveTrim(id,row.id,row.clipVersion,{start:plan.start,end:plan.end},row.sourceDuration,undefined,{expectedTrim:row.trim});
          kept.set(row.id,plan.end-plan.start);shorter+=plan.shorter;
        }catch(e){if(e.code==='CLIP_CHANGED')skipped++;else{failure=e;break;}}
      }
      rows=(await reloadTrimmedClips(id)).rows;
      const trimsOnly=rows.length===before.length&&rows.every((r,i)=>{
        const old=before[i];
        return r.id===old.id&&r.clipVersion===old.clipVersion&&r.trimStart===old.trimStart&&
          Math.abs(r.keptDuration-(kept.get(r.id)??old.keptDuration))<.001;
      });
      setMarks(marks,reviewed&&trimsOnly);
      if(kept.size&&trimsOnly)await S.rebaseNarrationTrim(id,before,rows,getOrder());
      await refresh(id);
    }catch(e){failure ||= e;}
    finally{trimmingQuiet=false;dialog.inert=false;renderDialog();onChange();}
    const result=kept.size?'Trimmed '+kept.size+' scene'+(kept.size===1?'':'s')+' · the story is '+shorter.toFixed(1)+' s shorter. Reset any scene in its scene editor.':'No scenes were trimmed.';
    info(result+(skipped?' '+skipped+' changed clip'+(skipped===1?' was':'s were')+' skipped.':'')+(failure?' '+failure.message:''),!!failure||(!kept.size&&!!skipped));
  }
  function renderState() {
    const order = getOrder(), take = takeOf(), st = N.narrationState({...draft, enabled: true}, rows, order);
    const words = order.reduce((n, id) => n + F.spokenText(draft.draft.sceneTexts[id] || '').split(/\s+/).filter(Boolean).length, 0);
    $('narrSummary').textContent = words + ' words · ~' + Math.round(words / 2.5) + ' s' + (take ? ' · take ' + take.durationSeconds.toFixed(1) + ' s' : '');
    $('narrState').textContent = !take ? 'Narration is off for this story until you import or generate a take.' : st.active ? 'Ready: preview and export use this narration.' : (st.text || '');
    $('narrState').classList.toggle('error', !!take && !st.active && st.reason !== 'review');
  }
  function renderMix() { $('narrMixSummary').textContent = 'voice ' + Math.round(draft.volume * 100) + '% · clips ' + Math.round(draft.originalVolume * 100) + '%'; }
   
  async function listenTake(takeId, button) {
    const playing = review?.listen === takeId; playRun++; $('narrPlayAll').textContent = '▶ Play all'; stopReview(); if (playing) return;
    const audio = $('narrAudio'), blob = await blobFor(takeId); if (!blob) return;
    review = {urls: [URL.createObjectURL(blob)], timers: [], listen: takeId, button}; audio.src = review.urls[0]; audio.volume = draft.volume; button.textContent = '■';
    audio.onended = () => stopReview(); audio.play().catch(() => stopReview());
  }
   
  async function playAll() {
    const ids = draft.mode === 'scenes' ? checks().filter(c => c.hasClip && c.recording && !c.long).map(c => c.id) : getOrder().filter(id => marksOf().some(m => m.sceneId === id) && rows.some(r => r.id === id)); if (!ids.length) return;
    const run = ++playRun;
    for (const id of ids) {
      if (run !== playRun || !open) return;
      await reviewScene(id, true); if (run !== playRun || !open) return;
      const row = rows.find(r => r.id === id); if (!row) return;
      await new Promise(r => setTimeout(r, row.keptDuration * 1000 + 150));
    }
    if (run === playRun) { stopReview(); $('narrPlayAll').textContent = '▶ Play all'; }
  }
   
  async function reviewScene(id, chained = false, button = null) {
    if (!chained && review?.sceneId === id) { playRun++; stopReview(); $('narrPlayAll').textContent = '▶ Play all'; return; }
    if (!chained) { playRun++; $('narrPlayAll').textContent = '▶ Play all'; }
    stopReview(); const mine = playRun, row = rows.find(r => r.id === id);
    let m = marksOf().find(x => x.sceneId === id), blob;
    if (draft.mode === 'scenes') {
      const scene = checks().find(c => c.id === id); if (!scene?.recording) return;
      if (scene.long || !row) {
         
        const raw = await blobFor(scene.recording.id); if (!raw || mine !== playRun || !open) return;
        const audio = $('narrAudio'); review = {sceneId: id, urls: [URL.createObjectURL(raw)], timers: [], button};
        audio.src = review.urls[0]; audio.volume = draft.volume; if (button) button.textContent = '■';
        audio.onended = () => stopReview(); audio.play().catch(() => stopReview()); return;
      }
      const fitted = await assembleScenes([scene.recording], [{...row, offset: 0}], blobFor);
      if (!fitted.blob || mine !== playRun || !open) return;
      blob = fitted.blob; m = fitted.marks[0];
    } else blob = await blobFor(draft.selectedTakeId);
    if (!m || !row || !blob || mine !== playRun || !open) return;
    const clip = await S.clips(projectId).then(list => list.find(c => c.sceneId === id));
    if (mine !== playRun || !open) return;
    if (!clip && draft.mode !== 'scenes') return;
    const video = $('narrVideo'), audio = $('narrAudio');
    if (!clip) {
       
      review = {sceneId: id, urls: [URL.createObjectURL(blob)], timers: [], button};
      audio.src = review.urls[0]; audio.volume = draft.volume; audio.currentTime = draft.mode === 'scenes' ? 0 : m.from;
      if (button) button.textContent = '■'; audio.onended = () => stopReview(); audio.play().catch(() => stopReview()); return;
    }
    const session = review = {sceneId: id, urls: [URL.createObjectURL(clip.blob), URL.createObjectURL(blob)], timers: [], button};
    if (button) button.textContent = '■';
    video.src = review.urls[0]; audio.src = review.urls[1]; video.hidden = false; video.volume = draft.originalVolume; audio.volume = draft.volume;
    await new Promise(r => { video.onloadedmetadata = r; setTimeout(r, 1500); });
    if (mine !== playRun || review !== session || !open) return;
    video.currentTime = row.trimStart; audio.currentTime = m.from; await video.play().catch(() => {});
    if (mine !== playRun || review !== session || !open) return;
    review.timers.push(setTimeout(() => audio.play().catch(() => {}), (m.delay || 0) * 1000));
    review.timers.push(setTimeout(() => audio.pause(), ((m.delay || 0) + m.to - m.from) * 1000));
    review.timers.push(setTimeout(() => video.pause(), row.keptDuration * 1000));
  }
  function stopReview() { if (!review) return; if (review.button) review.button.textContent = '▶'; $('narrAudio').onended = null; $('narrVideo').hidden = true; for (const t of review.timers) clearTimeout(t); $('narrVideo').pause(); $('narrAudio').pause(); $('narrVideo').removeAttribute('src'); $('narrAudio').removeAttribute('src'); for (const u of review.urls) URL.revokeObjectURL(u); review = null; }

  async function importTake(file) {
    const run = ++inspecting; info('Checking the audio…');
    try {
      const meta = await inspectNarration(file); if (run !== inspecting || !open) return;
      const bytes = await file.arrayBuffer(), digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
      const take = {id: N.newTakeId(), source: 'imported', name: file.name, mimeType: file.type, durationSeconds: meta.duration, sampleRate: meta.sampleRate, channels: meta.channels, bytes: file.size, sha256: digest, scriptHash: N.scriptHash(draft.draft, getOrder()), createdAt: Date.now()};
      await addTake(take, new Blob([bytes], {type: file.type || 'audio/mpeg'}));
    } catch (e) { if (run === inspecting) info(e.message, true); }
  }
   
  async function addTake(take, blob) {
    if (take.sceneId) return addSceneTake(take, blob);
    draft.mode = 'story';
    draft = await S.addNarrationTake(projectId, {...draft, selectedTakeId: draft.selectedTakeId || take.id}, take, blob); record = draft;
    if (draft.selectedTakeId !== take.id && confirm('Use the new take for this story? The previous take is kept either way.')) { draft.selectedTakeId = take.id; draft.timing = null; }
    renderDialog();
     
    if (draft.selectedTakeId === take.id && !draft.timing) await autoPlace().catch(() => {});
  }
  async function autoPlace() {
    if (draft.mode === 'scenes' && draft.takes.some(t => t.sceneId)) return fitScenes();
    const take = takeOf(); if (!take) return; info('Finding pauses in the narration…');
    const scenes = getOrder().filter(id => String(draft.draft.sceneTexts[id] || '').trim()).map(id => ({id, text: draft.draft.sceneTexts[id]}));
    const speech = await speechFor(take.id), fit = T.fitMarks(T.firstPassMarks(scenes, take.durationSeconds, speech), rows, speech);
    setMarks(fit.marks); renderMarks(); renderState();
    const left = T.timingIssues(fit.marks, rows, take.durationSeconds, scenes.map(s => s.id)).filter(i => i.code === 'overflow').length;
     
    if (fit.over > 0.05) info('The narration is ' + fit.over.toFixed(1) + ' s longer than all the clips together, so ' + left + ' scene' + (left === 1 ? '' : 's') + ' cannot fit. Shorten the narration text and generate again, or use longer clips.', true);
    else if (left) info(left + ' scene' + (left === 1 ? ' is' : 's are') + ' still a little long (no pause to cut at). Lower its "to" time, or shorten that line and generate again.', true);
    else {
      const quiet = quietPlans().length;
      const advice=take.source==='imported'?' Press Trim quiet ends to cut the silence.':' The scene notes suggest how many words would fill the silence.';
      info('Placed: every scene fits its clip' + (fit.marks.some(m => m.delay > 0) ? '. A few lines run on a moment into the next clip, like a normal edit' : fit.moved.length ? '. A few words moved to the next scene where a line was too long' : '') + '.' + (quiet ? advice : '') + ' Press Play all to check, then tick the box.');
    }
  }
  function sceneTakes() {
    return getOrder().filter(id => rows.some(r => r.id === id) && String(draft.draft.sceneTexts[id] || '').trim()).map(id => {
      const hash = N.scriptHash(draft.draft, [id]);
      return [...draft.takes].reverse().find(t => t.sceneId === id && t.scriptHash === hash);
    });
  }
  async function addSceneTake(take, blob) {
    draft.draft.voiceId = take.voiceId;
    draft = await S.addNarrationTake(projectId, {...draft, mode: 'scenes', timing: null, enabled: false}, take, blob);
    record = draft; await fitScenes();
  }
  async function fitScenes() {
    const segments = sceneTakes();
    if (!segments.length) return;
    if (segments.some(t => !t)) { renderDialog(); info('Make the remaining narration lines when you are ready.'); return; }
    if (new Set(segments.map(t => [t.source, t.voiceId, t.model, t.generationHash].join('|'))).size > 1) { renderDialog(); info('Scene voices or settings differ. Generate all scenes with the same voice and settings.', true); return; }
    const result = await assembleScenes(segments, rows, blobFor);
    if (result.issues.some(i => i.severity !== 'warning')) {
      draft.timing = null; draft.enabled = false; renderDialog();
      info(result.issues.map(i => label(i.sceneId) + ': ' + i.reason).join(' '), true); return;
    }
    const take = {id: N.newTakeId(), fitted: true, sceneTakeIds: segments.map(t => t.id), source: segments[0]?.source || 'google', name: 'Fitted scene narration', durationSeconds: result.duration, mimeType: 'audio/wav', sampleRate: 24000, channels: 1, bytes: result.blob.size, scriptHash: N.scriptHash(draft.draft, getOrder()), createdAt: Date.now()};
    draft = await S.addNarrationTake(projectId, {...draft, selectedTakeId: take.id}, take, result.blob);
    setMarks(result.marks); record = draft; renderDialog(); info('Each scene is fitted to its own clip. Play all, then confirm the timing.' + (result.issues.length ? ' ' + result.issues.map(i => label(i.sceneId) + ': ' + i.reason).join(' ') : ''));
  }
  async function save() {
    try {
      $('saveNarration').disabled = true;
      if (draft.timing) draft.timing = {...draft.timing, timelineHash: T.timelineHash(rows), scriptHash: N.scriptHash(draft.draft, getOrder())};
      if (draft.enabled && !N.narrationState(draft, rows, getOrder()).active) throw Error('Finish the timing review before turning narration on, or save with narration off.');
      record = await S.saveNarration(projectId, draft); closeDialog(); await refresh(projectId); onChange();
      notice(record.enabled ? 'Narration saved. Preview, subtitles and export now use it.' : 'Narration saved (off). Playback and export use the original audio.');
    } catch (e) { info(e.message, true); } finally { $('saveNarration').disabled = false; }
  }

  $('openNarration').onclick = () => openDialog().catch(e => notice(e.message, true));
  $('narrFile').onchange = () => { const f = $('narrFile').files[0]; if (f) importTake(f); };
  $('narrAuto').onclick = () => autoPlace().catch(e => info(e.message, true));
  if(trimQuietButton)trimQuietButton.onclick = () => trimQuietEnds().catch(e => info(e.message, true));
  $('narrPlayAll').onclick = () => { if ($('narrPlayAll').textContent.startsWith('■')) { playRun++; stopReview(); $('narrPlayAll').textContent = '▶ Play all'; return; } $('narrPlayAll').textContent = '■ Stop'; playAll().catch(e => info(e.message, true)); };
  $('narrFine').onclick = () => { const on = $('narrMarks').classList.toggle('fine'); $('narrFine').setAttribute('aria-pressed', String(on)); };
   
  $('narrReviewed').onchange = () => { if (draft.timing) draft.timing.reviewed = $('narrReviewed').checked; if ($('narrReviewed').checked) { draft.enabled = true; $('narrEnabled').checked = true; } renderState(); };
  $('narrEnabled').onchange = () => { draft.enabled = $('narrEnabled').checked; };
  $('narrVolume').oninput = () => { draft.volume = Number($('narrVolume').value) / 100; $('narrVolumeOut').textContent = $('narrVolume').value + '%'; renderMix(); };
  $('narrOriginal').oninput = () => { draft.originalVolume = Number($('narrOriginal').value) / 100; $('narrOriginalOut').textContent = $('narrOriginal').value + '%'; renderMix(); };
  $('saveNarration').onclick = save; $('cancelNarration').onclick = closeDialog; $('closeNarration').onclick = closeDialog;
  $('narrationDialog').oncancel = e => { e.preventDefault(); closeDialog(); };
  window.addEventListener('pagehide', () => { player.pause(); if (playerUrl) URL.revokeObjectURL(playerUrl); stopReview(); });

  const api = {refresh, sync, pause, cuesFor, voiceFor, exportOptions, isOpen: () => open, state: () => current, originalVolume: () => record?.originalVolume ?? 0, draft: () => draft, projectId: () => projectId, addTake, info, order: getOrder, language: () => getProject()?.setup?.language || '', redrawTakes: () => { if (open && draft) renderTakes(); },
    scenePlan, refreshSceneUI: () => { if (open && draft) renderDialog(); }, setNarrationVoice: id => { if (timingVoice !== id) { timingVoice = id; if (open && draft) { renderBudgets(); renderMarks(); } } },
    textBusy: () => fittingText,
     
    clipSeconds: () => rows.filter(r => String(draft?.draft.sceneTexts[r.id] || '').trim()).reduce((n, r) => n + r.keptDuration, 0)};
  return api;
}
