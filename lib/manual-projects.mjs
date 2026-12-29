 
export const VIDEO_MODES=new Set(['text-to-video','frame-to-video','ingredients-to-video']);
const engineDurations=new Set(['happywan','oxlabs','muse','higgsfield','vids']);
export function supportsQueue(settings){
  const platform=settings.platform||'flow';
  return VIDEO_MODES.has(settings.mode)&&(['flow','gemini','grok'].includes(platform)||engineDurations.has(platform));
}
 
export function projectAspect(settings){
  const shape=({happywan:settings.happywanAspectRatio,oxlabs:settings.oxlabsAspectRatio,vids:settings.vidsAspectRatio})[settings.platform]||settings.aspectRatio;
  return ['landscape','4:3','21:9'].includes(shape)?'16:9':'9:16';
}
export function isManual(p){return p?.kind==='manual'&&p?.manual?.version===1;}
async function decodeReference(dataUrl){
  const comma=dataUrl.indexOf(','),header=dataUrl.slice(0,comma),binary=atob(dataUrl.slice(comma+1));
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  const blob=new Blob([bytes],{type:header.slice(5,-7)});
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return {blob,sha256:Array.from(hash,v=>v.toString(16).padStart(2,'0')).join('')};
}
export async function snapshotInput(item,settings,selectedImages,cache=new Map(),engineSeconds){
  const references=[];
  for(const image of selectedImages){
    const {name,dataUrl}=image;
    let decoded=cache.get(dataUrl);
    if(!decoded){
      if(!/^data:image\/[a-z0-9.+-]+;base64,/i.test(dataUrl||''))throw Error('Cannot save the reference image '+name+'. Upload it again.');
      decoded=decodeReference(dataUrl);
      cache.set(dataUrl,decoded);
    }
    references.push({name,...await decoded});
  }
   
  const duration=engineDurations.has(settings.platform)
    ? engineSeconds??({happywan:settings.happywanDuration,muse:settings.museDuration,
        higgsfield:settings.higgsDuration,vids:settings.vidsDurationSeconds})[settings.platform]
    : item.generationDuration||parseInt(item.videoMode,10)||settings.flowDurationSeconds;
  return {settings:structuredClone(settings),text:String(item.generationText||item.text||''),sourceText:String(item.sourceText??item.text??''),references,duration:Number(duration)||8};
}
function applyInput(p,id,input){
  const media={...p.media},assets=[...p.project.assets],references=input.references.map(image=>{
    let asset=assets.find(a=>a.name===image.name&&media[a.id]?.sha256===image.sha256);
    if(!asset){asset={id:'asset_'+String(assets.length+1).padStart(3,'0'),name:image.name,imagePrompt:''};assets.push(asset);media[asset.id]=image;}
    return asset.id;
  });
  if(p.manual.settings.mode==='frame-to-video'&&references.length)media[id]=media[references[0]];
  const scenes=p.project.scenes.map(s=>s.id===id?{...s,videoPrompt:input.text,durationSeconds:input.duration,references}:s);
  return {...p,media,project:{...p.project,assets,scenes,durationSeconds:scenes.reduce((n,s)=>n+s.durationSeconds,0)}};
}
export function createProject(items,settings,inputs,{id='manual-'+crypto.randomUUID(),now=Date.now()}={}){
  if(!supportsQueue(settings))throw Error('Manual projects require a supported video mode.');
  if(!items.length||items.some(i=>i.builderProjectId))throw Error('Choose a manual video queue.');
  const scenes=items.map((item,i)=>({id:'scene_'+String(i+1).padStart(3,'0'),videoPrompt:inputs[i].text,speech:'',caption:'',imagePrompt:'',durationSeconds:inputs[i].duration,references:[]}));
  let p={id,kind:'manual',origin:'manual',aspect:projectAspect(settings),createdAt:now,state:'video_ready',imagesReviewed:true,videoDoneIds:[],media:{},setup:{niche:'manual',exportProfile:'Manual video',imageMode:'Manual images',partNumber:1,partsTotal:1,sceneDuration:String(inputs[0].duration),sceneCount:String(scenes.length)},project:{title:'Manual · '+new Date(now).toLocaleString(),assets:[],scenes},manual:{version:1,settings:structuredClone(settings),inputs:{},queueState:'ready',scenes:{}}};
  for(let i=0;i<scenes.length;i++)p=applyInput(p,scenes[i].id,inputs[i]);
  if(items.some(item=>item.dramaVideo)){
    p.manual.drama=Object.fromEntries(items.flatMap((item,i)=>item.dramaVideo?
      [[scenes[i].id,{dramaStem:item.dramaStem,dramaVideo:structuredClone(item.dramaVideo)}]]:[]));
  }
  return p;
}
export function commitInput(p,id,input){
  if(!isManual(p)||!p.project.scenes.some(s=>s.id===id))throw Error('This manual scene no longer exists.');
  return applyInput(p,id,input);
}
export function reconcile(p,items,clips,version){
  const valid=new Set(clips.filter(c=>c.blob?.size&&c.sourceVersion===version(p,c.sceneId)).map(c=>c.sceneId));
  const states={...p.manual.scenes};for(const item of items)if(item.manualProjectId===p.id&&item.manualSceneId)states[item.manualSceneId]={status:item.status,detail:String(item.detail||'').slice(0,1000),outputName:item.outputName||'',captured:valid.has(item.manualSceneId)};
  const complete=p.project.scenes.every(s=>valid.has(s.id));
  return {...p,state:complete?'videos_finished':'video_ready',videoDoneIds:[...valid],manual:{...p.manual,scenes:states,queueState:complete?'complete':'needs_attention'}};
}
export function restoredEntries(p,ids){
  if(!isManual(p))throw Error('This is not a manual project.');
  if(ids&&(!ids.length||ids.some(id=>!p.project.scenes.some(s=>s.id===id))))throw Error('Choose a valid manual scene.');
  return p.project.scenes.filter(s=>!ids||ids.includes(s.id)).map(s=>{
    const input=p.manual.inputs[s.id];
    const platform=(input?.settings||p.manual.settings).platform;
    const seconds=input?.duration||s.durationSeconds;
     
    const videoMode=platform==='happywan'||platform==='oxlabs'?seconds+'s':engineDurations.has(platform)?'default':String(seconds);
    return {text:input?.text||s.videoPrompt,imageName:'',manualProjectId:p.id,manualSceneId:s.id,referenceNames:input?input.references.map(r=>r.name):s.references.map(id=>p.media[id].name),videoMode,...p.manual.drama?.[s.id]};
  });
}
