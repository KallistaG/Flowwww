import {captionSettings,commentCardCaption,audioSettings,MAX_MUSIC_BYTES} from './story-overlays.mjs';
import {trimRange} from './story-trim.mjs';
import {publishDraft,MAX_COVER_BYTES} from './publish-kit.mjs';
import {narrationSettings,narrationState,MAX_NARRATION_BYTES} from './story-narration.mjs';
import {timelineHash} from './narration-timeline.mjs';
import {validateHook} from './story-hooks.mjs';
import {sfxPreset} from './story-sfx.mjs';
 
export const MAX_CLIP_BYTES=150*1024*1024, MAX_TOTAL_GB=6, MAX_TOTAL_BYTES=MAX_TOTAL_GB*1024**3;
export function projectTitle(p){
  const part=Number(p.setup?.partNumber||1);
  return String(p.project?.title||'Untitled story').replace(new RegExp('\\s*(?:[Â·â€”â€“-]\\s*Part\\s+'+part+'|\\(Part\\s+'+part+'\\))\\s*$','i'),'').trim()||'Untitled story';
}
export function sceneOrder(scenes, saved=[]){
  const valid=new Set(scenes.map(s=>s.id));
  return [...new Set([...saved.filter(id=>valid.has(id)),...scenes.map(s=>s.id)])];
}
export function moveScene(order,id,delta){
  const next=[...order],from=next.indexOf(id),to=from+delta;
  if(from>=0&&to>=0&&to<next.length)[next[from],next[to]]=[next[to],next[from]];
  return next;
}
export function matchingScene(name,project){
   
  const base=String(name).split(/[\\/]/).pop().toLowerCase().replace(/ \(\d+\)(?=\.mp4$)/,'');
  const part=String(project.setup?.partNumber||1).padStart(2,'0');
  return project.project.scenes.find(s=>base===`p${part}_${s.id}.mp4`.toLowerCase())?.id||null;
}
export function validateClip(blob){
  if(!(blob instanceof Blob)||!blob.size)throw Error('Choose a video file.');
  if(blob.size>MAX_CLIP_BYTES)throw Error('This clip exceeds the 150 MB local limit. Choose a smaller video.');
}
export function sceneVersion(project,id){
  const s=project.project.scenes.find(s=>s.id===id);
  if(!s)return '';
  return JSON.stringify([s.videoPrompt||'',s.speech||'',project.media?.[id]?.sha256||'',(s.references||[]).map(ref=>[ref,project.media?.[ref]?.sha256||''])]);
}
let database;
function db(){return database ||= new Promise((resolve,reject)=>{
  const r=indexedDB.open('flow-story-workspace',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('clips',{keyPath:'key'});r.result.createObjectStore('edits',{keyPath:'id'});};
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});}
async function run(store,mode,fn){const d=await db();return new Promise((resolve,reject)=>{
  const tx=d.transaction(store,mode),r=fn(tx.objectStore(store));
  tx.oncomplete=()=>resolve(r?.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Local save cancelled.'));
});}
function projectDb(){
  return new Promise((resolve,reject)=>{const r=indexedDB.open('flow-faceless-projects',1);r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
}
export async function projects(){
  const d=await projectDb();
  try{return await new Promise((resolve,reject)=>{const tx=d.transaction('projects','readonly'),r=tx.objectStore('projects').getAll();tx.oncomplete=()=>resolve(r.result.filter(p=>p.project?.scenes));tx.onerror=()=>reject(tx.error);});}finally{d.close();}
}
async function projectClips(projectId){return (await run('clips','readonly',s=>s.getAll())).filter(c=>c.projectId===projectId);}
export async function clips(projectId){return (await projectClips(projectId)).filter(c=>!c.hook);}
export async function hookClips(project,sceneId){
  const version=sceneVersion(project,sceneId);
  return (await projectClips(project.id)).filter(c=>c.hook&&c.sceneId===sceneId&&c.sourceVersion===version);
}
export async function putClip(projectId,sceneId,blob,name,{expectedVersion,hook}={}){
  validateClip(blob);
  if(hook)hook=validateHook(hook);
   
  const p=(await projects()).find(p=>p.id===projectId);
  if(!p?.project.scenes.some(s=>s.id===sceneId))throw Error('This scene no longer exists.');
  const sourceVersion=sceneVersion(p,sceneId);
  if(expectedVersion!==undefined&&sourceVersion!==expectedVersion)throw Error('This scene changed. Open the current scene and try adding the clip again.');
  const key=projectId+':'+sceneId+(hook?':hook:'+hook.id:'');
  const caption=!hook&&sceneId==='scene_001'&&p.setup?.viewerComment?.text?commentCardCaption(p.setup.viewerComment):null;
  try{
    let exceedsLimit=false;
    await run('clips','readwrite',store=>{
      const request=store.getAll();
      request.onsuccess=()=>{
        const bytes=request.result.filter(c=>c.projectId===projectId&&c.key!==key).reduce((n,c)=>n+c.blob.size,blob.size);
        exceedsLimit=bytes>MAX_TOTAL_BYTES;
        if(!exceedsLimit)store.put({key,projectId,sceneId,blob,name:String(name||sceneId+'.mp4'),updatedAt:Date.now(),sourceVersion,...(caption?.enabled?{caption}:{}),...(hook?{hook}:{})});
      };
    });
    if(exceedsLimit)throw Error('This project exceeds the '+MAX_TOTAL_GB+' GB local clip limit.');
  }catch(error){
    if(error?.name==='QuotaExceededError')throw Error('There is not enough local storage for this clip. Free up disk space and try again.');
    throw error;
  }
  const channel=new BroadcastChannel('flow-story-workspace');channel.postMessage({projectId});channel.close();
}

export async function importClip(projectId,sceneId,blob,name,expectedVersion){
  await putClip(projectId,sceneId,blob,name,{expectedVersion});
  return updateImportedClipProgress(projectId);
}

export async function updateImportedClipProgress(projectId){
  const localClips=await clips(projectId);
  let active=false;
  try{active=(await globalThis.chrome?.runtime?.sendMessage({type:'workspace-clip-progress-active',projectId}))?.active===true;}catch{}
  const d=await projectDb();
  let changed=false,completed=false;
  try{await new Promise((resolve,reject)=>{
    const tx=d.transaction('projects','readwrite'),store=tx.objectStore('projects'),request=store.get(projectId);
    request.onsuccess=()=>{
      const p=request.result,scenes=p?.project?.scenes;
      if(!scenes?.length)return;
      const versions=new Map(scenes.map(s=>[s.id,sceneVersion(p,s.id)]));
      const valid=new Set(localClips.filter(c=>c.blob?.size&&versions.get(c.sceneId)===c.sourceVersion&&versions.has(c.sceneId)).map(c=>c.sceneId));
      const previous=p.videoDoneIds||[];
       
      const done=[...new Set([...previous,...valid])];
      completed=!active&&p.state!=='videos_finished'&&p.setup?.exportProfile!=='Image prompts only'&&valid.size===scenes.length;
      changed=completed||done.length!==previous.length;
      if(!changed)return;
      p.videoDoneIds=done;
      if(completed){
        p.state='videos_finished';
        if(p.kind==='manual'&&p.manual)p.manual.queueState='complete';
        else if(!p.imagesReviewed&&!p.libraryCastReview){
          const required=p.setup?.exportProfile==='Recurring assets + video'?(p.project.assets||[]):[...(p.project.assets||[]),...scenes];
          if(required.length&&required.every(x=>p.media?.[x.id]&&!(p.redoIds||[]).includes(x.id))){p.imagesReviewed=true;p.staleSceneIds=[];}
        }
      }
      store.put(p);
    };
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Project progress could not be saved.'));
  });}finally{d.close();}
  if(changed){const channel=new BroadcastChannel('flow-story-workspace');channel.postMessage({projectId,progressChanged:true});channel.close();}
  return {completed};
}
export async function edit(projectId){return await run('edits','readonly',s=>s.get(projectId))||{id:projectId,order:[]};}
export async function saveOrder(projectId,order){return patchEdit(projectId,{order:[...order]});}
 
export async function saveFinish(projectId,finish){return patchEdit(projectId,{finish});}
export async function savePublish(projectId,draft){return patchEdit(projectId,{publish:publishDraft(draft)});}
export async function requestCover(projectId,requestId){return patchEdit(projectId,{coverRequestId:requestId});}
export async function saveGeneratedCover(projectId,requestId,blob,poster={}){
  if(!(blob instanceof Blob)||!blob.size||blob.size>MAX_COVER_BYTES||!/^image\//.test(blob.type))throw Error('Cover must be an image under 20 MB.');
  const d=await db();await new Promise((resolve,reject)=>{
    const tx=d.transaction('edits','readwrite'),s=tx.objectStore('edits'),r=s.get(projectId);let error;
    r.onsuccess=()=>{if(r.result?.coverRequestId!==requestId){error=Error('This cover request is no longer current.');tx.abort();return;}s.put({...r.result,cover:{blob,requestId,updatedAt:Date.now(),headline:String(poster.headline||'').slice(0,90),position:poster.position==='top'?'top':'bottom'}});};
    tx.oncomplete=resolve;tx.onerror=()=>reject(error||tx.error);tx.onabort=()=>reject(error||tx.error||Error('Cover could not be saved.'));
  });
  const channel=new BroadcastChannel('flow-story-workspace');channel.postMessage({projectId});channel.close();
}
async function patchEdit(projectId,patch){
  const d=await db();await new Promise((resolve,reject)=>{
    const tx=d.transaction('edits','readwrite'),store=tx.objectStore('edits'),request=store.get(projectId);
    request.onsuccess=()=>store.put({...request.result,id:projectId,...patch});
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Story settings could not be saved.'));
  });
  const channel=new BroadcastChannel('flow-story-workspace');channel.postMessage({projectId});channel.close();
}
export async function saveAudio(projectId,audio){const levels=audioSettings(audio);if(audio.music&&(!(audio.music instanceof Blob)||audio.music.size>MAX_MUSIC_BYTES))throw Error('Choose an audio file under 30 MB.');return patchEdit(projectId,{audio:{...levels,sfxPreset:sfxPreset(audio.sfxPreset),music:audio.music||null,name:String(audio.name||''),libraryId:audio.music?String(audio.libraryId||''):'',updatedAt:Date.now()}});}
export async function removeProject(projectId){
  for(const c of await projectClips(projectId))await run('clips','readwrite',s=>s.delete(c.key));
  await run('edits','readwrite',s=>s.delete(projectId));
  await removeNarration(projectId).catch(()=>{});
}
 
 
 
 
let narrationDb;
function ndb(){return narrationDb ||= new Promise((resolve,reject)=>{
  const r=indexedDB.open('flow-story-narration',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('records',{keyPath:'projectId'});r.result.createObjectStore('audio',{keyPath:'takeId'}).createIndex('projectId','projectId');};
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});}
async function nrun(stores,mode,fn){const d=await ndb();return new Promise((resolve,reject)=>{
  const tx=d.transaction(stores,mode),out=fn(tx);
  tx.oncomplete=()=>resolve(out?.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Narration could not be saved.'));
});}
const notifyNarration=projectId=>{const channel=new BroadcastChannel('flow-story-workspace');channel.postMessage({projectId});channel.close();};
export async function narration(projectId){const r=await nrun('records','readonly',tx=>tx.objectStore('records').get(projectId));if(!r)return null;const {projectId:_,...rest}=r;return rest;}
export async function saveNarration(projectId,record){
  const clean=narrationSettings(record);
  await nrun('records','readwrite',tx=>tx.objectStore('records').put({projectId,...clean}));notifyNarration(projectId);return clean;
}
export async function narrationAudio(takeId){return (await nrun('audio','readonly',tx=>tx.objectStore('audio').get(takeId)))?.blob||null;}
 
export async function addNarrationTake(projectId,record,take,blob){
  if(!(blob instanceof Blob)||!blob.size||blob.size>MAX_NARRATION_BYTES)throw Error('Choose a narration file under 30 MB.');
  const clean=narrationSettings({...record,takes:[...(record.takes||[]),take]});
  await nrun(['records','audio'],'readwrite',tx=>{tx.objectStore('audio').put({takeId:take.id,projectId,blob});tx.objectStore('records').put({projectId,...clean});});
  notifyNarration(projectId);return clean;
}
export async function removeNarrationTake(projectId,record,takeId){
  const clean=narrationSettings({...record,takes:record.takes.filter(t=>t.id!==takeId),selectedTakeId:record.selectedTakeId===takeId?'':record.selectedTakeId,timing:record.timing?.takeId===takeId?null:record.timing});
  await nrun(['records','audio'],'readwrite',tx=>{tx.objectStore('audio').delete(takeId);tx.objectStore('records').put({projectId,...clean});});
  notifyNarration(projectId);return clean;
}
 
export async function* backupNarrations(){
  for(const projectId of await narrationIds()){
    const record=await narration(projectId),take=record?.takes?.find(t=>t.id===record.selectedTakeId);
    const blob=take&&await narrationAudio(take.id);
    if(!blob)continue;
    const segments=[];
    if(take.fitted)for(const t of record.takes.filter(t=>t.sceneId&&take.sceneTakeIds?.includes(t.id))){
      const audio=await narrationAudio(t.id);
      if(audio)segments.push({take:t,blob:audio});
    }
    yield {projectId,blob,segments,record:{...record,takes:[take],timing:record.timing?.takeId===take.id?record.timing:null}};
  }
}
export async function narrationIds(){return (await nrun('records','readonly',tx=>tx.objectStore('records').getAllKeys()))||[];}
export async function restoreNarration(projectId,record,take,blob,segments=[]){
  const clean=narrationSettings({...record,takes:[take,...segments.map(s=>s.take)]});
  if([blob,...segments.map(s=>s.blob)].some(b=>!(b instanceof Blob)||!b.size||b.size>MAX_NARRATION_BYTES))throw Error('Narration backup audio is invalid.');
  let added=false;
  await nrun(['records','audio'],'readwrite',tx=>{
    const records=tx.objectStore('records'), existing=records.getKey(projectId);
    existing.onsuccess=()=>{
      if(existing.result!==undefined)return;
      records.add({projectId,...clean});
      for(const s of [{take,blob},...segments])tx.objectStore('audio').add({takeId:s.take.id,projectId,blob:s.blob});
      added=true;
    };
  });
  if(added)notifyNarration(projectId);
  return added;
}
export async function removeNarration(projectId){
  await nrun(['records','audio'],'readwrite',tx=>{
    tx.objectStore('records').delete(projectId);const req=tx.objectStore('audio').index('projectId').openCursor(IDBKeyRange.only(projectId));
    req.onsuccess=()=>{const c=req.result;if(c){c.delete();c.continue();}};
  });
}

 
export async function rebaseNarrationTrim(projectId,before,after,order){
  const oldHash=timelineHash(before),newHash=timelineHash(after);
  if(oldHash===newHash)return;
  let saved=false;
  await nrun('records','readwrite',tx=>{
    const store=tx.objectStore('records'),request=store.get(projectId);
    request.onsuccess=()=>{
      const record=request.result,timing=record?.timing;
      if(timing?.timelineHash!==oldHash)return;
      const withHash=hash=>({...record,enabled:true,timing:{...timing,reviewed:true,timelineHash:hash}});
      if(!narrationState(withHash(oldHash),before,order).active||!narrationState(withHash(newHash),after,order).active)return;
      store.put({...record,timing:{...timing,timelineHash:newHash}});saved=true;
    };
  });
  if(saved)notifyNarration(projectId);
}

export async function saveTrim(projectId,sceneId,expectedVersion,trim,duration,caption,{expectedTrim}={}){
  const range=trimRange(duration,trim),text=caption===undefined?undefined:captionSettings(caption),d=await db(),key=projectId+':'+sceneId;
  await new Promise((resolve,reject)=>{
    const tx=d.transaction('clips','readwrite'),store=tx.objectStore('clips'),request=store.get(key);let error;
    request.onsuccess=()=>{
      const clip=request.result;
      const changedTrim=expectedTrim!==undefined&&(clip?.trim?.start!==expectedTrim?.start||clip?.trim?.end!==expectedTrim?.end);
      if(!clip||clip.updatedAt!==expectedVersion||changedTrim){error=Object.assign(Error('This clip changed. Reopen Trim for the new video.'),{code:'CLIP_CHANGED'});tx.abort();return;}
      store.put({...clip,trim:trim?{start:range.start,end:range.end}:null,...(text===undefined?{}:{caption:text})});
    };
    tx.oncomplete=resolve;tx.onerror=()=>reject(error||tx.error);tx.onabort=()=>reject(error||tx.error||Error('Trim could not be saved.'));
  });
  const channel=new BroadcastChannel('flow-story-workspace');channel.postMessage({projectId});channel.close();
}
