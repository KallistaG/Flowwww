 
const BAD = /[<>:"/\\|?*\x00-\x1f]/g;
export function storyFolderName(title) {
  return String(title || '').replace(BAD, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/g, '').trim();
}
export function baseFolder(setting) {
  return String(setting || 'Flow Automation').replace(BAD, '_').replace(/[. ]+$/g, '').trim() || 'Flow Automation';
}
export function storyRoot(project, records = []) {
  return project?.parentProjectId ? records.find(r => r.id === project.parentProjectId) || project : project;
}
export function storyFolderTitle(project, records = []) {
  if (project?.kind === 'manual') return '';
  const root = storyRoot(project, records);
  const planned = root?.setup?.seasonEpisode;
  const episode = Number(planned?.episode);
  if (Number.isInteger(episode) && episode > 0) {
    const total = Number(planned.total) || 10;
    const sequence = Number(root.setup.season) || episode;
    const season = Math.floor((sequence - 1) / total) + 1;
    const label = (season > 1 ? 'Season ' + season + ' - ' : '') + 'Episode ' + String(episode).padStart(2, '0');
    return [label, root?.project?.title || project?.project?.title].filter(Boolean).join(' - ');
  }
  if (root?.previousSeasonRootId && Number(root.setup?.season) > 1) {
    const byId = new Map(records.map(record => [record.id, record]));
    const seen = new Set();
    let first = root;
    while (first?.previousSeasonRootId && !seen.has(first.id)) {
      seen.add(first.id);
      first = byId.get(first.previousSeasonRootId);
    }
    const title = !first?.previousSeasonRootId && first?.project?.title?.trim();
    if (title) {
      const suffix = ' - Season ' + root.setup.season;
      return storyFolderName(title).slice(0, 60 - suffix.length).trimEnd() + suffix;
    }
  }
  return root?.project?.title || project?.project?.title || '';
}
export function downloadFolderPath(setting, title) {
  const base = baseFolder(setting), name = storyFolderName(title);
  return name ? base + '/' + name : base;
}
export function storyFolderPath(setting, project, records = []) {
  return downloadFolderPath(setting, storyFolderTitle(project, records));
}
 
export function exportBaseName(project) {
  const title = String(project?.project?.title || 'My story').replace(BAD, '').trim().slice(0, 100) || 'My story';
  const total = Number(project?.setup?.partsTotal || 1), part = Number(project?.setup?.partNumber || 1);
  return total > 1 && !/part\s*\d/i.test(title) ? title + ' - Part ' + part : title;
}
 
export async function waitForStoryDownload(id,{signal,timeoutMs=10*60000,pollMs=500}={}) {
  if(!Number.isInteger(id)||id<0)throw Error('Browser did not identify this download. Check Downloads before retrying.');
  const until=Date.now()+timeoutMs;
  for(;;){
    if(signal?.aborted){await chrome.downloads.cancel?.(id).catch(()=>{});throw new DOMException('Export cancelled.','AbortError');}
    const [record]=await chrome.downloads.search({id});
    if(record?.state==='complete')return record;
    if(record?.state==='interrupted')throw Error('Download interrupted'+(record.error?' ('+record.error+')':'')+'. Your source clips are kept.');
    if(Date.now()>=until)throw Error('Download completion could not be confirmed. Check browser Downloads before retrying. Your source clips are kept.');
    await new Promise(r=>setTimeout(r,pollMs));
  }
}
 
export async function freeOutputName(dir, name) {
  const dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? name : `${base} (${n})${ext}`;
    try { await dir.getFileHandle(candidate); } catch (error) { if (error?.name === 'NotFoundError') return candidate; throw error; }
  }
  throw new Error(`Too many files named like ${name} in the project folder`);
}
 
 
export async function saveStoryVideo(render,fileName,project,records=[],options={}) {
  const {signal}=options;
  const selected=project?.kind==='manual'&&project.manual?.outputDirectory;
  let directory,name,handle,writable,committed=false;
  const checkCancelled=()=>{if(signal?.aborted)throw new DOMException('Export cancelled.','AbortError');};
  try {
    const blob=await render(async()=>{
      checkCancelled();
      if(selected){
        directory=selected;
        name=await freeOutputName(directory,fileName);
      }else{
        if(!globalThis.navigator?.storage?.getDirectory)throw Error('Long exports need browser file storage or a selected project output folder.');
        const root=await navigator.storage.getDirectory();
        directory=await root.getDirectoryHandle('story-exports',{create:true});
        name=crypto.randomUUID()+'.mp4';
      }
      handle=await directory.getFileHandle(name,{create:true});
      writable=await handle.createWritable();
      return new WritableStream({write(chunk){checkCancelled();return writable.write(chunk);}});
    });
    checkCancelled();
    if(!handle)return await saveToStoryFolder(blob,fileName,project,records,options);
    await writable.close();
    committed=true;
    if(selected)return project.manual.outputDirectoryName||directory.name||'the selected project folder';
     
    return await saveToStoryFolder(await handle.getFile(),fileName,project,records,{...options,cancelOnFailure:true});
  }catch(error){
    checkCancelled();
    if(error?.name==='QuotaExceededError')throw Error('There is not enough local storage for the export. Free up disk space and try again.');
    throw error;
  }finally{
    if(writable&&!committed)await writable.abort().catch(()=>{});
    if(handle&&(!selected||!committed))await directory.removeEntry(name).catch(()=>{});
  }
}
export async function saveToStoryFolder(blob,fileName,project,records=[],options={}) {
  if(options.signal?.aborted)throw new DOMException('Export cancelled.','AbortError');
  const dir=project?.kind==='manual'&&project.manual?.outputDirectory;
  if(dir){
    const folder=project.manual.outputDirectoryName||dir.name||'the selected project folder';
    try{
      const handle=await dir.getFileHandle(await freeOutputName(dir,fileName),{create:true});
      const writable=await handle.createWritable();
      try{await writable.write(blob);await writable.close();}
      catch(error){await writable.abort?.().catch(()=>{});throw error;}
    }catch(error){throw Error(`Could not save ${fileName} in ${folder}. ${error.message}`);}
    return folder;
  }
  const url=URL.createObjectURL(blob);let completed=false;
  try {
    const setting=options.downloadSubfolder??(await chrome.storage.local.get('faState')).faState?.settings?.downloadSubfolder;
    const folder=storyFolderPath(setting,project,records),wanted=folder+'/'+fileName;let id,record;
     
     
    const naming=(d,suggest)=>{if(d.url===url||d.finalUrl===url)suggest({filename:wanted,conflictAction:'uniquify'});else suggest();};
    const namingEvents=chrome.downloads.onDeterminingFilename;
    namingEvents?.addListener?.(naming);
    try{
      try{id=await chrome.downloads.download({url,filename:wanted,conflictAction:'uniquify',saveAs:false});}
      catch(error){
        if(options.signal?.aborted)throw new DOMException('Export cancelled.','AbortError');
        throw Error(`Could not save ${fileName} in Downloads/${folder}. ${error.message}`);
      }
      try{record=await waitForStoryDownload(id,options);completed=true;}
      catch(error){
        if(options.cancelOnFailure&&error?.name!=='AbortError'&&Number.isInteger(id))await chrome.downloads.cancel?.(id).catch(()=>{});
        throw error;
      }
    }finally{namingEvents?.removeListener?.(naming);}
    const actual=record.filename?.replaceAll('\\','/'),parent=actual?.slice(0,actual.lastIndexOf('/'));
    if(actual&&parent!==folder&&!parent.endsWith('/'+folder))throw Error(`Chrome saved ${fileName} to ${record.filename} instead of Downloads/${folder}.`);
    return 'Downloads/'+folder;
  } finally {
    if(completed)URL.revokeObjectURL(url);
    else {const timer=setTimeout(()=>URL.revokeObjectURL(url),120000);timer?.unref?.();}
  }
}
