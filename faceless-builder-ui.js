 
 
(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-template-usage{display:flex;align-items:center;justify-content:space-between;gap:8px}#builderTabPanel .fb-template-usage-label{min-width:0}#builderTabPanel .fb-template-stars{flex-shrink:0;max-width:48%;color:#ffd45c;font:600 10px/1.25 system-ui;letter-spacing:1px;text-align:right;overflow-wrap:anywhere}';document.head.append(style);})();
 
(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-badge-language{background:#302545ed;color:#dcf9f4;text-transform:uppercase}#builderTabPanel .fb-cover-languages{position:absolute;left:8px;right:8px;bottom:6px;display:flex;flex-wrap:wrap;justify-content:flex-start;gap:3px;padding:0;pointer-events:none}#builderTabPanel .fb-cover-languages span{display:inline-block;padding:1px 2px;border:1px solid #c1afea88;border-radius:4px;background:#20182ce8;color:#fff;font:500 9px/1.2 system-ui,sans-serif;white-space:nowrap}@media(max-width:480px){#builderTabPanel .fb-cover-languages{left:5px;right:5px}#builderTabPanel .fb-cover-languages span{font-size:8px}}';document.head.append(style);})();
(() => {
  'use strict';
  const B=window.FacelessBuilder;
  const deletedProjects=new Set();
  let projectRenderRevision=0;
  let refreshWorkspaceProjectList=null;
  let templateUsage=null,templateUsageFetched=0,templateUsagePending=null;
  let buildWatchTimer=null,buildWatchBusy=false;
  let dbPromise,catalog=[],templates=[],answers={},step=0,selected=null,pollTimer=null,busy=false,mediaWrites=Promise.resolve(),quick=false,activeTemplate=null,target=null;
  const db=()=>dbPromise ||= new Promise((resolve,reject)=>{const r=indexedDB.open('flow-faceless-projects',1);r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>{dbPromise=null;reject(r.error);};});
  async function store(method,value){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('projects',method==='getAll'?'readonly':'readwrite');const r=tx.objectStore('projects')[method](...(value===undefined?[]:[value]));tx.oncomplete=()=>{resolve(r.result);if(method!=='getAll')window.dispatchEvent(new Event('first-project-change'));};tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
  let firstProjectDraft=null;
  function hasSeriesCast(p){return B.isDrama(p.setup?.niche)&&p.kind!=='topics'&&p.setup?.topicMode!=='Suggest five ideas'&&(Number(p.setup?.partsTotal||1)>1||p.parentProjectId||p.previousSeasonRootId||Array.isArray(p.seriesCast)||Boolean(p.seasonPlan)||Boolean(p.setup?.seasonEpisode));}
  async function rememberSeriesCast(p,additions,force=false){
    if(!force&&!hasSeriesCast(p))return null;
    const C=await import('./lib/character-library.mjs'),d=await db();
    return new Promise((resolve,reject)=>{
      const tx=d.transaction('projects','readwrite'),projects=tx.objectStore('projects'),get=projects.getAll();let result,failure;
      get.onsuccess=()=>{try{const state=C.seriesCastState(get.result,p),cast=additions===undefined?state.cast:C.mergeSeriesCast(state.cast,additions);
        if(cast.length||Array.isArray(state.root.seriesCast)){projects.put({...state.root,seriesCast:cast});if(state.root.id===p.id)p.seriesCast=cast;}result={rootId:state.root.id,cast};
      }catch(e){failure=e;tx.abort();}};
      tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(failure||tx.error);tx.onabort=()=>reject(failure||tx.error);
    });
  }
   
   
  if(typeof chrome!=='undefined'&&chrome.storage?.local)(async()=>{try{const k='sheetTriedCleanupV1';if((await chrome.storage.local.get(k))[k])return;for(const p of await store('getAll'))if(p.sheetTriedIds?.length){p.sheetTriedIds=[];await store('put',p);}await chrome.storage.local.set({[k]:Date.now()});}catch(e){console.warn('Storyboard sheet cleanup:',e);}})();
  function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
  function userText(tag,text,cls){const e=el(tag,text,cls);e.setAttribute('data-no-i18n','');return e;}
  function button(text,fn){const b=el('button',text);b.type='button';if(/^(Continue|Create|Build scene|＋ New)/.test(text))b.className='fb-primary';let pending=null;b.onclick=()=>{if(pending)return pending;pending=Promise.resolve().then(fn).catch(error).finally(()=>{pending=null;});return pending;};return b;}
  const dialog=el('section',undefined,'fb-dialog hidden'),body=el('div',undefined,'fb-body'),message=el('p','', 'fb-message');
  dialog.id='builderTabPanel';dialog.setAttribute('role','tabpanel');dialog.setAttribute('aria-labelledby','builderTabBtn');
  Object.defineProperty(dialog,'open',{get:()=>!dialog.classList.contains('hidden')});
  dialog.close=()=>{clearTimeout(pollTimer);$('controlTabBtn').click();};
   
   
   
   
  const statusToast=el('div',undefined,'fb-status-toast'),statusText=el('span'),statusClose=el('button','×');
  statusToast.setAttribute('role','status');statusToast.setAttribute('aria-live','polite');statusToast.hidden=true;
  statusClose.type='button';statusClose.setAttribute('aria-label','Hide status');statusClose.onclick=()=>{statusToast.hidden=true;};
  statusToast.append(el('i',undefined,'fb-status-spin'),statusText,statusClose);
  let statusTimer=0,statusIsError=false;
  new MutationObserver(()=>{
    const text=message.textContent.trim();clearTimeout(statusTimer);
    if(!text||statusIsError||!dialog.open){statusToast.hidden=true;statusIsError=false;return;}
    if(!statusToast.isConnected)document.body.append(statusToast);
    const working=/…$|\.\.\.$/.test(text);statusText.textContent=text;statusToast.classList.toggle('fb-status-working',working);statusToast.hidden=false;
    if(!working)statusTimer=setTimeout(()=>{statusToast.hidden=true;},7000);
  }).observe(message,{childList:true,characterData:true,subtree:true});
  new MutationObserver(()=>{if(!dialog.open)statusToast.hidden=true;}).observe(dialog,{attributes:true,attributeFilter:['class']});
  function error(e){
    const text=e?.message||String(e);
    if(/Builder capacity reached|Daily builder limit reached|Daily idea limit reached|Hourly limit reached/i.test(text)){message.textContent='';showLimitNotice(text);return;}
    statusIsError=true;message.textContent=text;
    showErrorNotice(text);
  }
   
   
  let errorNoticeClosed={text:'',at:0};
  function showErrorNotice(text){
    if(!text||/cancel+ed by user|stopped by user|^AbortError|the user aborted/i.test(text))return;
    if(errorNoticeClosed.text===text&&Date.now()-errorNoticeClosed.at<60000)return;
    const open=document.querySelector('.fb-error-dialog');if(open?.dataset.text===text)return;open?.remove();
    if(document.querySelector('.fb-limit-dialog[open]'))return;
    const notice=el('dialog',undefined,'fb-limit-dialog fb-error-dialog'),head=el('div',undefined,'fb-limit-head'),icon=el('span','!','fb-limit-icon'),copy=el('div'),close=button('×',()=>notice.close());
    notice.dataset.text=text;close.setAttribute('aria-label','Close notice');
    const title=el('h3','AI Story needs your attention');title.id='fb-error-title';copy.append(title,el('small','This step did not finish'));head.append(icon,copy,close);
    notice.setAttribute('aria-labelledby','fb-error-title');notice.setAttribute('role','alertdialog');
    const actions=el('div',undefined,'fb-limit-actions');actions.append(button('Got it',()=>notice.close()));
    notice.append(head,el('p',text,'fb-error-text'),actions);
    notice.addEventListener('close',()=>{errorNoticeClosed={text,at:Date.now()};notice.remove();},{once:true});
    document.body.append(notice);try{notice.showModal();}catch{notice.setAttribute('open','');}actions.lastElementChild.focus();
  }
   
   
  function limitOffersUpgrade(text){return /Daily builder limit/i.test(text)&&/upgrade to pro/i.test(text)||/capacity reached for (free|Discord Pro) accounts/i.test(text);}
  function showLimitNotice(text){
    document.querySelector('.fb-limit-dialog')?.remove();
    const notice=el('dialog',undefined,'fb-limit-dialog'),head=el('div',undefined,'fb-limit-head'),icon=el('span','!','fb-limit-icon'),copy=el('div'),close=button('×',()=>notice.close());
    const daily=/Daily builder limit/i.test(text),account=/Daily idea limit|Hourly limit/i.test(text),reserve=/capacity reached for (free|Discord Pro) accounts/i.test(text);copy.append(el('h3',account?(/Hourly/i.test(text)?'Hourly limit reached':'Daily idea limit reached'):daily?'Daily Builder limit reached':reserve?'AI Story is very busy':'Builder is at capacity'),el('small','Please try again later'));close.setAttribute('aria-label','Close notice');head.append(icon,copy,close);
    notice.setAttribute('aria-labelledby','fb-limit-title');copy.querySelector('h3').id='fb-limit-title';
    notice.append(head,el('p',account?text:reserve?text.replace(/^Builder capacity reached for [^:]*:\s*/i,'').replace(/^./,x=>x.toUpperCase()):daily?'You’ve used today’s Builder allowance. New stories and idea suggestions are paused until the daily limit resets. Your existing projects remain available.':'The Builder has reached its shared request limit or is handling too many builds. Please try again later.'),el('div','✓ Your existing projects are safe. You can return and try again.','fb-limit-saved'));
    const actions=el('div',undefined,'fb-limit-actions');
     
     
    if(limitOffersUpgrade(text)&&typeof usageUpgrade==='function'){const up=button('✦ Upgrade to Pro',async()=>{await usageUpgrade(up);});up.className='fb-limit-upgrade';actions.append(up);}
    actions.append(button('Got it',()=>notice.close()));notice.append(actions);notice.addEventListener('close',()=>notice.remove(),{once:true});document.body.append(notice);notice.showModal();actions.lastElementChild.focus();
  }
   
   
  let serverDownShownAt=0;
   
  let narrationPilot=false,savedBackgroundLife='Natural';
  if(typeof chrome!=='undefined'&&chrome.storage?.local){chrome.storage.local.get(['narrationPilot','facelessBackgroundLife']).then(x=>{narrationPilot=x.narrationPilot===true;savedBackgroundLife=x.facelessBackgroundLife==='Off'?'Off':'Natural';}).catch(()=>{});chrome.storage.onChanged?.addListener((c,area)=>{if(area==='local'){if(c.narrationPilot)narrationPilot=c.narrationPilot.newValue===true;if(c.facelessBackgroundLife)savedBackgroundLife=c.facelessBackgroundLife.newValue==='Off'?'Off':'Natural';}});}
  function applySavedBackgroundLife(a){if(!a)return a;if(B.isDrama(a.niche)){a.backgroundLife??=savedBackgroundLife==='Off'?'Off':'Natural';}else delete a.backgroundLife;return a;}
   
  let narrationUsedUp=false;
  async function checkNarration(){try{const N=await import('./lib/story-narration-generate.mjs'),c=await N.serverClient().capabilities(),was=narrationUsedUp;narrationUsedUp=!c.available||!!c.allowance&&c.allowance.remainingSeconds<1;return was!==narrationUsedUp;}catch{return false;}}
  const narrationOn=a=>narrationPilot&&!narrationUsedUp&&Boolean(B.narrationEligible?.(a));
  function serverDownWarning(){
    if(Date.now()-serverDownShownAt<600000||document.querySelector('dialog.fb-server-down'))return;serverDownShownAt=Date.now();
    const dialog=el('dialog',undefined,'gs-popup fb-server-down'),close=()=>dialog.close();dialog.setAttribute('aria-labelledby','fbServerDownTitle');
    const heading=el('div',undefined,'gs-popup-heading'),emblem=el('span','!','gs-popup-emblem'),text=el('div');emblem.setAttribute('aria-hidden','true');
    const title=el('h3','Can’t reach AI Story');title.id='fbServerDownTitle';text.append(el('span','CONNECTION','gs-popup-eyebrow'),title);heading.append(emblem,text);
    const ok=button('OK',close);ok.className='gs-google';const actions=el('div',undefined,'gs-popup-actions');actions.append(ok);
    dialog.append(heading,el('p','Check your internet connection. If it’s working, the AI Story server may be restarting, so please try again in a minute. New stories and idea suggestions need this connection; your saved projects stay safe on this device.'),actions);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();ok.focus();
  }
  async function ensureCloudRepairToken(){let c=await chrome.storage.local.get(['remoteRepairUrl','remoteRepairToken']);if(!c.remoteRepairToken||!c.remoteRepairUrl){if(typeof connectCloudRepair!=='function')throw Error('Cloud connection is not loaded on this page.');try{await connectCloudRepair();}catch(e){throw Error('Cloud repair could not connect: '+(e?.message||e));}c=await chrome.storage.local.get(['remoteRepairUrl','remoteRepairToken']);}return c;}
  async function request(route,payload){
    if(payload?.setup)payload={...payload,setup:B.compatibleLanguageSetup(payload.setup)};
    if(route==='/builder/jobs'&&payload!==undefined&&!payload.factoryRunId){
      await window.FlowGoogleSignIn?.refresh?.();
      const account=window.FlowGoogleSignIn?.current?.();
      if(account?.signedIn&&account.builder?.remaining===0)throw Error('Daily builder limit reached. Your story allowance is used up. New stories and idea suggestions are unavailable until it resets.');
    }
    const connection=await ensureCloudRepairToken();
    if(!connection.remoteRepairToken||!connection.remoteRepairUrl)throw Error('Connect cloud repair in the Auto-Fix tab first to use AI Story.');
     
     
     
    let result;try{result=await remoteRepairRequest(connection,route,payload);}catch(e){
      if(!e?.remoteTransportError)throw e;
      await new Promise(resolve=>setTimeout(resolve,2000));
      if(payload!==undefined&&!payload.factoryRunId){if(!await remoteRepairRequest(connection,'/builder/usage').then(()=>true,()=>false))serverDownWarning();throw e;}
      try{result=await remoteRepairRequest(connection,route,payload);}catch(e2){if(e2?.remoteTransportError)serverDownWarning();throw e2;}
    }
     
     
    if(result.status===404&&/^\/builder\/jobs\/[^/]+(?:\/cancel)?$/.test(route))return {state:'failed',error:'This story is no longer on the server: it finished while the panel was closed and was removed after a few days. Press Try again to write it again with the same settings.'};
    if(result.status===503&&result.body?.code==='MAINTENANCE'){maintenance=result.body.maintenance||{on:true};maintenancePaint().catch(()=>{});throw Object.assign(Error(result.body.error||'System in maintenance mode.'),{code:'MAINTENANCE'});}
    if(result.status>=400)throw Object.assign(Error(result.status===404?'AI Story is not enabled on this server yet.':result.body?.error||'Builder request failed.'),{status:result.status,code:result.body?.code});
     
    if(route==='/builder/jobs'&&payload!==undefined)templateUsageFetched=0;
    if(payload!==undefined&&/^\/builder\/jobs(?:\/[^/]+\/cancel)?$/.test(route))window.FlowGoogleSignIn?.refresh?.();
    return result.body;
  }
   
   
  function clear(){selected=null;factoryShown=false;refreshWorkspaceProjectList=null;projectRenderRevision++;body.replaceChildren();message.textContent='';}
  function ideaKey(text){return String(text).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
   
  function avoidIdeas(list){const out=[];for(const t of [...new Set(list.filter(Boolean))].reverse()){const next=[...out,t.slice(0,90)];if(JSON.stringify(next).length>950)break;out.push(t.slice(0,90));}return JSON.stringify(out);}
  async function ideaHistory(){const saved=await chrome.storage.local.get(['facelessIdeaHistory']);return Array.isArray(saved.facelessIdeaHistory)?saved.facelessIdeaHistory:[];}
  async function rememberIdeas(job,limit=Infinity){
    const history=await ideaHistory();
    const projects=await store('getAll');const previous=new Set([...history.filter(x=>x.id!==job.id).flatMap(x=>x.topics||[]),...projects.filter(x=>x.id!==job.id).flatMap(x=>x.topics||[x.setup?.topic||''])].map(ideaKey));
    const topics=job.topics.filter(t=>{const key=ideaKey(t);if(previous.has(key))return false;previous.add(key);return true;});
    if(!history.some(x=>x.id===job.id))await chrome.storage.local.set({facelessIdeaHistory:[...history,{id:job.id,topics:job.topics}].slice(-200)});
    job.topics=topics.slice(0,limit);
    if(topics.length<(Number.isFinite(limit)?limit:1)){
      job.state='failed';job.error=Number.isFinite(limit)?'The results did not include three fresh ideas. Try again.':'These ideas were already suggested. Request fresh ideas from a template.';delete job.topics;
    }
  }
  function nicheCategory(n){
    if(Number(n)===69)return 'History';
    if(Number(n)===70)return 'Comedy';
    if(Number(n)===62)return 'Horror';
    if(Number(n)===65)return 'Stories';
    if([66,67].includes(Number(n)))return 'Fact stories';
    if(Number(n)===68)return 'Health & wellness';
    if(Number(n)===63)return 'Fact stories';
    if(Number(n)===64)return 'Makeover';
    n=Number(n);if([45,52].includes(n))return 'Comedy';if([46,54].includes(n))return 'History';if([47].includes(n))return 'Finance';if([48,55].includes(n))return 'Lifestyle';if([49].includes(n))return 'Mystery';if([50].includes(n))return 'Seasonal';if([51,53].includes(n))return 'Drama';if(n===42)return 'ASMR';if(n===43)return 'History';if(n===41)return 'Miniature';if(n===57)return 'Health & wellness';if(n===59)return 'Animation';if(n===61)return 'Anime drama';if(n===60)return 'Stick figure';if([1,2,22].includes(n))return 'Cooking';if([3,4,25].includes(n))return 'Home';if([5,8,26].includes(n))return 'Health';if([6,21].includes(n))return 'Nature';if([7,9,24].includes(n))return 'Education';if([10,23].includes(n))return 'Technology';if([11,12].includes(n))return 'Product & craft';if([14,15,17,18,28].includes(n))return 'Animation';if([16,19,20,29,31,32].includes(n))return 'Character host';if([30,33].includes(n))return 'Documentary';return 'Story';
  }
  function seriesParts(records,root){
    const slots=new Map(),rank=p=>['queued','running'].includes(p.state)?3:['failed','cancelled'].includes(p.state)?0:2;
    for(const p of records.filter(x=>x.id===root||x.parentProjectId===root)){const number=Number(p.setup?.partNumber||1),old=slots.get(number);if(!old||rank(p)>rank(old)||(rank(p)===rank(old)&&(p.createdAt||0)>(old.createdAt||0)))slots.set(number,p);}
    return [...slots.values()].sort((a,b)=>Number(a.setup?.partNumber||1)-Number(b.setup?.partNumber||1));
  }
   
  const storyFolderRecords=p=>p.parentProjectId||p.previousSeasonRootId?store('getAll'):[];
  async function storyFolder(p){
    const {storyFolderTitle}=await import('./lib/story-folder.mjs');
    return storyFolderTitle(p,await storyFolderRecords(p));
  }
  function projectStatus(p,records=[]){
    if(p.kind==='manual')return {label:'Manual \u00b7 '+(p.videoDoneIds||[]).length+'/'+(p.project?.scenes?.length||0)+' clips saved',completed:p.state==='videos_finished'};
    const parts=seriesParts(records,p.parentProjectId||p.id),latest=parts.at(-1)||p;
    if(latest.kind==='topics'||latest.setup?.topicMode==='Suggest five ideas')return {label:({running:'Suggesting ideas',queued:'Ideas queued',finished:'Ideas ready',cancelled:'Suggestions cancelled',failed:'Needs attention'})[latest.state]||latest.state,completed:false};
    const finished=latest.state==='videos_finished'||(latest.setup?.exportProfile==='Image prompts only'&&latest.imagesReviewed);
    const total=Number(latest.setup?.partsTotal||1),number=Number(latest.setup?.partNumber||1);
    if(finished&&number>=total)return {label:'✓ Completed',completed:true};
    if(finished)return {label:'Part '+number+' complete · '+(total-number)+' remaining',completed:false};
    return {label:({video_ready:'Ready for video',prompts_ready:'Prompts ready',finished:'Prompts ready',images_generated:'Images ready',images_reviewed:'Images approved',running:'Writing',queued:'Queued',failed:'Needs attention',cancelled:'Cancelled'})[latest.state]||String(latest.state||'Needs attention').replaceAll('_',' '),completed:false};
  }
  function reverseProjectGroup(p){
    if(p.reverseSeries?.id)return 'series:'+p.reverseSeries.id;
    return p.reverseBatchId&&Number(p.reverseParts)>1?'batch:'+p.reverseBatchId:'';
  }
  const reverseSeriesTitle=title=>String(title||'').replace(/\s*·\s*Part\s+\d+\s*$/i,'').trim();
  function projectListEntries(projects){
    const entries=new Map();
    for(const p of projects){
      const group=reverseProjectGroup(p),key=group||'project:'+p.id;
      if(!entries.has(key))entries.set(key,{group,parts:[],createdAt:0});
      const entry=entries.get(key);
      entry.parts.push(p);entry.createdAt=Math.max(entry.createdAt,Number(p.createdAt)||0);
    }
    for(const entry of entries.values()){
      if(entry.parts.length>1)entry.parts.sort((a,b)=>(Number(a.reversePart)||0)-(Number(b.reversePart)||0));
    }
    return [...entries.values()].sort((a,b)=>b.createdAt-a.createdAt);
  }
  function reverseGroupStatus(parts){
    const done=parts.filter(p=>p.state==='videos_finished').length;
    if(done)return {label:done+' of '+parts.length+' videos done',completed:done===parts.length};
    const statuses=parts.map(p=>projectStatus(p,[p])),first=statuses[0];
    return statuses.every(s=>s.label===first.label)?first:{label:'Mixed progress',completed:false};
  }
  async function deleteProject(p,{seriesKey='',partOnly=false,afterDelete}={}){
    if(busy)throw Error('Wait for the current Builder action to finish.');
    const records=await store('getAll'),root=p.parentProjectId||p.id;
    if(busy)throw Error('Wait for the current Builder action to finish.');
    const parts=records.filter(x=>seriesKey?reverseProjectGroup(x)===seriesKey:partOnly?x.id===p.id:x.id===root||x.parentProjectId===root);
    if(!parts.length)return;
    const ids=new Set(parts.map(x=>x.id));
    if(running&&queue.some(x=>ids.has(x.builderProjectId||x.manualProjectId)))throw Error('Stop this project’s generation before deleting it.');
    const title=p.project?.title||'this project';
    const target=seriesKey?'all '+parts.length+' '+(parts.length===1?'part':'parts')+' of "'+reverseSeriesTitle(title)+'"':'"'+title+'"'+(parts.length>1?' and all '+parts.length+' parts':'');
    if(!confirm('Delete '+target+'? Saved prompts and images will be removed from this extension. Downloaded files stay on your computer.'))return;
    busy=true;
    try{
      for(const part of parts)if(part.kind!=='manual'&&['queued','running'].includes(part.state))await request('/builder/jobs/'+(part.jobId||part.id)+'/cancel',{});
      clearTimeout(pollTimer);for(const id of ids)deletedProjects.add(id);await mediaWrites;
      const cleared=[];
      for(const part of parts){
        if(!part.previousSeasonRootId)continue;
        const ep=Number(part.setup?.seasonEpisode?.episode||0),key=ep?'nextSeasonEp'+ep+'RequestId':'nextSeasonRequestId';
        for(const prev of records){
          if(ids.has(prev.id)||(prev.id!==part.previousSeasonRootId&&prev.parentProjectId!==part.previousSeasonRootId))continue;
          let dirty=false;
          if(key in prev){delete prev[key];dirty=true;}
          for(const k of Object.keys(prev))if(k.endsWith('RequestId')&&prev[k]===part.requestId){delete prev[k];dirty=true;}
          if(dirty&&!cleared.includes(prev))cleared.push(prev);
        }
      }
      const d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('projects','readwrite');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);const projects=tx.objectStore('projects');for(const id of ids)projects.delete(id);for(const prev of cleared)projects.put(prev);});
      const active=await chrome.storage.local.get(['facelessActiveProjectId','facelessDismissedProjectId']),changes={};for(const key of ['facelessActiveProjectId','facelessDismissedProjectId'])if(ids.has(active[key]))changes[key]='';if(Object.keys(changes).length)await chrome.storage.local.set(changes);
      await window.FlowBuilderUI?.removeWorkspaceProjects?.([...ids]);
      if(selected&&ids.has(selected.id))selected=null;
      await showContinuation();
      if(afterDelete)await afterDelete();else await home('projects');
    }finally{busy=false;}
  }
  function orderedTemplates(list){
    return list.map((template,index)=>({template,index})).sort((a,b)=>{
      const rank=t=>Number(t.answers.niche)===34?-1000:Number(t.answers.niche)===58?-999.5:Number(t.answers.niche)===61?-999.25:Number(t.answers.niche)===38?-999:Number(t.answers.niche)>=35?-Number(t.answers.niche):0;    
      return rank(a.template)-rank(b.template)||a.index-b.index;
    }).map(x=>x.template);
  }
  function templateHighlight(template,usage){
    if(Number(template.answers.niche)===34)return {label:'FEATURED',kind:'featured'};
    if([58,61,62,63,64,65,66,67,68,69,70].includes(Number(template.answers.niche)))return {label:'NEW',kind:'new'};
    if(usage?.trending)return {label:'TRENDING',kind:'trending'};
    if(usage?.popular)return {label:'POPULAR',kind:'popular'};
    return null;
  }
  const TEMPLATE_GROUPS=[
    {id:'all',label:'All'},
    {id:'stories',label:'Stories',description:'Drama, comedy, history and short films'},
    {id:'products',label:'UGC & Products',description:'Product ads, showcases and property listings'},
    {id:'explainers',label:'Tips & Explainers',description:'Health, food, money, technology and useful advice'},
    {id:'creative',label:'Creative & ASMR',description:'Miniature worlds, satisfying visuals, crafts and songs'},
    {id:'hosts',label:'Vlogs & Hosts',description:'Recurring presenters, podcasts and character-led videos'}
  ];
  function templateGroup(t){
    const n=Number(t.answers.niche);
    if([62,63,65,69,70].includes(n))return 'stories';
    if([13,14,22,30,34,58,61,35,36,37,38,39,40,43,46,50,51,52,53,54,59].includes(n))return 'stories';
    if([4,11,56].includes(n))return 'products';
    if([12,27,28,41,42,64].includes(n))return 'creative';
    if([16,17,18,19,20,29,31,44,45,55].includes(n))return 'hosts';
    return 'explainers';
  }
  const templateQuery=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  function discoverTemplates(list,group='all',{query='',recent=false,category=''}={}){
    const words=templateQuery(query).split(/\s+/).filter(Boolean);
    return orderedTemplates(list).filter(t=>{
      const g=TEMPLATE_GROUPS.find(x=>x.id===templateGroup(t)),niche=nicheCategory(t.answers.niche);
      const text=templateQuery([t.title,t.id.replace(/-/g,' '),niche,g.label,g.description,t.answers.language,t.answers.presetContext].filter(Boolean).join(' '));
      return (group==='all'||g.id===group)&&(!recent||(Number(t.answers.niche)>=45&&Number(t.answers.niche)<=57)||Number(t.answers.niche)>=59)&&(!category||niche===category)&&words.every(word=>text.includes(word));
    });
  }
  const workspaceOpening=new Map();
   
   
  const onPhone=()=>typeof mobileOverlayDevice==='function'&&mobileOverlayDevice();
  async function openStoryWorkspace(p,{auto=false}={}){
    if(auto&&onPhone()){if(typeof log==='function')log('Videos are saved. Open Story Workspace from AI Story to edit or export the story.');return null;}
    const owner=await chrome.windows.getCurrent(),base=chrome.runtime.getURL('story-workspace.html'),key=owner.id+':'+p.id;
    if(workspaceOpening.has(key))return workspaceOpening.get(key);
    const opening=(async()=>{
      const tabs=await chrome.tabs.query({}),existing=tabs.find(tab=>{try{const url=new URL(tab.url||'');return url.href.split(/[?#]/)[0]===base&&url.searchParams.get('project')===p.id&&(!url.searchParams.has('ownerWindow')||url.searchParams.get('ownerWindow')===String(owner.id));}catch{return false;}});
      if(existing){await chrome.tabs.update(existing.id,{active:true});if(chrome.windows.update)await chrome.windows.update(existing.windowId,{focused:true});return existing;}
      return chrome.tabs.create({windowId:owner.id,url:base+'?project='+encodeURIComponent(p.id)+'&ownerWindow='+owner.id,active:true});
    })();workspaceOpening.set(key,opening);try{return await opening;}finally{workspaceOpening.delete(key);}
  }
  async function characterLibrary(options){return (await import('./lib/character-library-ui.mjs')).openCharacterLibrary(options);}
   
   
  function seasonDraftServerSetup(raw){
    if(raw?.seasonMode!==true||!B.isDrama(raw.niche))return raw;
    const copy={...raw,partsTotal:'1'};
    delete copy.seriesLength;delete copy.seasonEpisode;delete copy.seasonMode;
    const scenes=B.steps(copy).find(x=>x.key==='sceneCount')?.options||['8'];
    if(!scenes.includes(String(copy.sceneCount)))copy.sceneCount=scenes.at(-1);
    return copy;
  }
  function hookCard(){
     
    if(answers.topicMode==='Suggest five ideas'||!String(answers.topic||'').trim()||Number(answers.niche)===64)return null;
    if(answers.hookTopic!==answers.topic){delete answers.hookOptions;delete answers.openingHook;}
    const card=el('div',undefined,'fb-card fb-hook-lab');let waiting=false;
    const paint=()=>{
      const hookSeconds=Number(answers.niche)===68?2:3;
      card.replaceChildren(el('strong',`Opening hook · the first ${hookSeconds} seconds`),el('small',answers.hookOptions?'Pick the line Scene 1 opens with, or let the writer decide.':'Get 3 different openings (an action and a first line) and pick the one that stops the scroll.','fb-muted'));
      if(answers.hookOptions){
        const list=el('div',undefined,'fb-hook-options');list.setAttribute('role','radiogroup');list.setAttribute('aria-label','Opening hook');
        const key=h=>h?(typeof h==='string'?h:h.line):'',chosen=key(answers.openingHook);
        for(const h of [...answers.hookOptions,'']){
          const pick=button('',async()=>{if(chosen===key(h))return;answers.openingHook=h;delete answers.requestId;await saveDraft();paint();});
          if(!h)pick.textContent='Let the writer decide';else{if(h.action)pick.append(el('span','🎬 '+h.action,'fb-hook-action'));pick.append(el('span','💬 “'+key(h)+'”','fb-hook-line'));}
          pick.setAttribute('role','radio');pick.setAttribute('aria-checked',String(chosen===key(h)));pick.classList.add('fb-hook-option');list.append(pick);
        }
        card.append(list);
      }
      const ask=button(waiting?'Writing hooks…':answers.hookOptions?'↻ New hooks':'✨ Suggest 3 hooks',async()=>{
        if(waiting)return;waiting=true;paint();
        try{
          const setup=B.validateSetup(seasonDraftServerSetup({...answers,presetContext:String(answers.presetContext||'').slice(0,1500)}));
          const j=await request('/builder/jobs',{setup,requestId:crypto.randomUUID(),templateId:activeTemplate?.id,kind:'hooks'});if(j.kind!=='hooks'){await request('/builder/jobs/'+(j.jobId||j.id)+'/cancel',{}).catch(()=>{});throw Error('Hook suggestions are not available on the server yet.');}
          const done=await pollJob(j.jobId||j.id,x=>Array.isArray(x.hooks)&&x.hooks.length>0);
          answers.hookOptions=done.hooks.slice(0,3);answers.hookTopic=answers.topic;answers.openingHook='';delete answers.requestId;await saveDraft();
        }catch(e){waiting=false;paint();card.append(el('small',e.message,'fb-message'));return;}
        waiting=false;paint();
      });
      ask.disabled=waiting||running;card.append(ask);
    };
    paint();return card;
  }
   
  function seasonTwistLabel(twistType,episode){
    if(episode===5||twistType==='midpoint_twist')return 'Ep 5 · Midpoint Twist';
    if(episode===10||twistType==='finale_hook')return 'Ep 10 · Finale Hook';
    return ({setup:'Opening',escalation:'Escalation',reveal:'Reveal',reversal:'Reversal'})[twistType]||twistType||'Beat';
  }
  function renderSeasonBible(plan){
    const details=el('details',undefined,'fb-season-bible');
    details.append(el('summary','Season Bible · '+(plan.cast?.length||0)+' cast · '+(plan.locations?.length||0)+' places'));
    const box=el('div',undefined,'fb-season-bible-body');
    box.append(userText('p',plan.logline,'fb-season-logline'));
    box.append(el('small','Tone: '+plan.tone+' · Setting: '+plan.setting,'fb-muted'));
    box.append(userText('p',plan.seasonArc,'fb-season-arc'));
    const castHead=el('strong','Core cast','fb-season-subhead'),castList=el('ul',undefined,'fb-season-list');
    for(const c of plan.cast||[]){
      const li=el('li');
      li.append(userText('strong',c.name+' — '+c.role),userText('small','Goal: '+c.goal+' · Secret: '+c.secret,'fb-muted'),userText('small','Look: '+c.look+' · Day 1 outfit: '+c.signatureOutfit,'fb-muted'));
      castList.append(li);
    }
    const locHead=el('strong','Recurring places','fb-season-subhead'),locList=el('ul',undefined,'fb-season-list');
    for(const l of plan.locations||[]){
      const li=el('li');
      li.append(userText('strong',l.name),userText('small',l.visual,'fb-muted'));
      locList.append(li);
    }
    box.append(castHead,castList,locHead,locList);
    details.append(box);
    return details;
  }
  function renderSeasonEpisodes(plan,{setup,episodesByNumber=null,currentEpisode=0,openByDefault=false,onOpen=null,onSavePlan=null}={}){
    const details=el('details',undefined,'fb-season-episodes');
    if(openByDefault)details.open=true;
    const done=episodesByNumber?[...episodesByNumber.values()].filter(x=>B.storyFinished(x)).length:0;
    details.append(el('summary','10-Episode Cliffhanger Map'+(episodesByNumber?' · '+done+'/10 finished':'')));
    const list=el('div',undefined,'fb-season-ep-list');
    for(const ep of plan.episodes||[]){
      const built=episodesByNumber?.get(ep.episode)||null;
      const isCurrent=currentEpisode===ep.episode;
      const isNext=currentEpisode>0&&ep.episode===currentEpisode+1;
      const item=el('div',undefined,'fb-season-ep'+(isCurrent?' is-current':'')+(isNext?' is-next':'')+(built&&B.storyFinished(built)?' is-done':''));
      const head=el('div',undefined,'fb-season-ep-head');
      const badgeText=seasonTwistLabel(ep.twistType,ep.episode);
      const badgeCls='fb-twist-badge'+(ep.episode===5||ep.episode===10?' is-major':'');
      head.append(userText('strong','Ep '+ep.episode+' · '+ep.title),el('span',badgeText,badgeCls));
      item.append(head);
      const statusText=isCurrent?'Current episode':built?(B.storyFinished(built)?'✓ Finished':String(built.state||'In progress').replaceAll('_',' ')):isNext?'Up next':'Planned';
      item.append(el('small',ep.storyDay+' · '+statusText,'fb-muted'));
      item.append(userText('p','Hook: '+ep.openingHook,'fb-season-ep-line'));
      item.append(userText('p','Beat: '+ep.beat,'fb-season-ep-line'));
      if(ep.newCharacters?.length)item.append(userText('p','New characters: '+ep.newCharacters.map(c=>c.name+' ('+c.role+')').join(', '),'fb-season-ep-line'));
      if(ep.places?.length)item.append(userText('p','Places: '+ep.places.join(', '),'fb-season-ep-line'));
      const newPlace=ep.newPlaces?.[0]??ep.newPlace;
      if(newPlace)item.append(userText('p','New place: '+newPlace.name+' — '+newPlace.visual,'fb-season-ep-line'));
      item.append(userText('p',(ep.episode===10?'Finale hook: ':'Cliffhanger (last 2s): ')+ep.cliffhanger,'fb-season-ep-cliff'));
      const row=el('div',undefined,'fb-actions');
      if(built&&!isCurrent&&onOpen)row.append(button('Open Ep '+ep.episode+' →',()=>onOpen(built)));
      if(!built&&onSavePlan){
        const editBox=el('div',undefined,'fb-season-edit');editBox.hidden=true;
        const beatIn=el('textarea');beatIn.rows=2;beatIn.maxLength=600;beatIn.value=ep.beat;beatIn.setAttribute('aria-label','Episode '+ep.episode+' beat');
        const cliffIn=el('textarea');cliffIn.rows=2;cliffIn.maxLength=350;cliffIn.value=ep.cliffhanger;cliffIn.setAttribute('aria-label','Episode '+ep.episode+' cliffhanger');
        const saveBtn=button('Save beat',async()=>{
          const nextPlan=structuredClone(plan),slot=nextPlan.episodes[ep.episode-1];
          slot.beat=beatIn.value.trim();slot.cliffhanger=cliffIn.value.trim();
          const clean=B.validateSeasonPlan(nextPlan,setup);
          await onSavePlan(clean);
        });
        saveBtn.classList.add('fb-primary');
        const cancelBtn=button('Cancel',()=>{beatIn.value=ep.beat;cliffIn.value=ep.cliffhanger;editBox.hidden=true;});
        editBox.append(el('small','Main beat','fb-muted'),beatIn,el('small',ep.episode===10?'Finale hook':'Last-2s cliffhanger','fb-muted'),cliffIn,el('div',undefined,'fb-actions'));
        editBox.lastElementChild.append(saveBtn,cancelBtn);
        row.append(button('✎ Edit Ep '+ep.episode,()=>{editBox.hidden=!editBox.hidden;}));
        item.append(row,editBox);
      }else if(row.childElementCount){
        item.append(row);
      }
      list.append(item);
    }
    details.append(list);
    return details;
  }
  function seasonPlannerCard(){
    if(answers.seasonMode!==true||!B.isDrama(answers.niche)||answers.topicMode==='Suggest five ideas'||answers.topicMode==='Existing script'||!String(answers.topic||'').trim())return null;
    if(answers.seasonPlanTopic!==answers.topic){delete answers.seasonPlan;delete answers.seasonPlanId;delete answers.seasonPlanTopic;delete answers.useSeasonPlan;}
    const card=el('div',undefined,'fb-card fb-season-planner');let waiting=false;
    const paint=()=>{
      const heading=el('div',undefined,'fb-season-planner-head');
      const title=el('strong','10-Episode Season Planner');
      if(!paidPro())title.append(el('span','PRO','fb-pro-tag'));
      heading.append(title);
      card.replaceChildren(heading,el('small',answers.seasonPlan?'Season bible + 10 cliffhanger beats ready. Episode 1 writes first; finish each episode and tap Continue to Episode N+1.':'Create plans the whole season first (cliffhangers, an Ep 5 twist, the finale in Ep 10), then writes Episode 1. Plan it now if you want to read and edit it before Episode 1.','fb-muted'));
      if(answers.seasonPlan){
        card.append(userText('div','Season: '+answers.seasonPlan.title,'fb-season-title-line'));
        card.append(renderSeasonBible(answers.seasonPlan));
        card.append(renderSeasonEpisodes(answers.seasonPlan,{setup:answers,openByDefault:false,onSavePlan:async clean=>{answers.seasonPlan=clean;delete answers.requestId;await saveDraft();paint();}}));
      }
      const actions=el('div',undefined,'fb-actions');
      const ask=button(waiting?'Planning 10 episodes…':answers.seasonPlan?'↻ Replan 10 episodes':'✨ Plan 10-episode season',async()=>{
        if(waiting)return;
        if(!paidPro()){if(typeof showUpgradePopup==='function'&&typeof UPGRADE_POPUPS!=='undefined')showUpgradePopup(UPGRADE_POPUPS.series);else throw Error('10-episode season planner is part of paid Pro.');return;}
        waiting=true;paint();
        try{await planSeasonForAnswers();}catch(e){waiting=false;paint();card.append(el('small',e.message,'fb-message'));return;}
        waiting=false;paint();
      });
      ask.disabled=waiting||running;
      actions.append(ask);
      if(answers.seasonPlan){
        const clearBtn=button('Clear plan',async()=>{delete answers.seasonPlan;delete answers.seasonPlanId;delete answers.seasonPlanTopic;delete answers.requestId;await saveDraft();paint();});
        clearBtn.disabled=waiting||running;
        actions.append(clearBtn);
      }
      card.append(actions);
    };
    paint();return card;
  }
   
  async function planSeasonForAnswers(){
    const baseSetup={...answers,partsTotal:'1',presetContext:storyContext(answers.presetContext).slice(0,1500)};
    delete baseSetup.seriesLength;delete baseSetup.seasonEpisode;delete baseSetup.seasonMode;
     
    if(!B.steps(baseSetup).find(x=>x.key==='sceneCount').options.includes(String(baseSetup.sceneCount)))baseSetup.sceneCount='8';
    const setup=B.validateSetup(baseSetup);
    const j=await request('/builder/jobs',{setup,requestId:crypto.randomUUID(),templateId:activeTemplate?.id,kind:'season_plan'});
    if(j.kind!=='season_plan'){await request('/builder/jobs/'+(j.jobId||j.id)+'/cancel',{}).catch(()=>{});throw Error('10-episode season planner is not available on the server yet.');}
    const done=await pollJob(j.jobId||j.id,x=>Boolean(x.seasonPlan));
    answers.seasonPlan=B.validateSeasonPlan(done.seasonPlan,setup);
    answers.seasonPlanTopic=answers.topic;
    answers.seasonPlanId=crypto.randomUUID();
    answers.useSeasonPlan=true;
    answers.partsTotal='1';
    delete answers.requestId;
    await saveDraft();
  }
  async function saveSeasonPlanForChain(p,cleanPlan,isNextSeason=false){
    const all=await store('getAll');
    if(isNextSeason){
      const latest=all.find(x=>x.id===p.id)||p;
      latest.plannedNextSeason={planId:latest.plannedNextSeason?.planId||crypto.randomUUID(),plan:cleanPlan};
      delete latest.nextSeasonEp1RequestId;delete p.nextSeasonEp1RequestId;
      p.plannedNextSeason=latest.plannedNextSeason;
      await store('put',latest);
      return;
    }
    const planId=p.seasonPlanId||B.seasonPlanState(all,p)?.planId||'';
    const targets=planId?all.filter(x=>x.seasonPlanId===planId||x.id===p.id):[all.find(x=>x.id===p.id)||p];
    for(const item of targets){item.seasonPlan=structuredClone(cleanPlan);if(planId)item.seasonPlanId=planId;for(const k of Object.keys(item))if(/^nextSeasonEp\d+RequestId$/.test(k))delete item[k];await store('put',item);}
    for(const k of Object.keys(p))if(/^nextSeasonEp\d+RequestId$/.test(k))delete p[k];
    p.seasonPlan=structuredClone(cleanPlan);
  }
  async function planSeasonFromFinished(p,parts){
    if(busy)throw Error('Wait for the current Builder action to finish, then try again.');
    if(running)throw Error('Finish the active generation first.');
    if(!paidPro()){if(typeof showUpgradePopup==='function'&&typeof UPGRADE_POPUPS!=='undefined')showUpgradePopup(UPGRADE_POPUPS.series);else throw Error('10-episode season planner is part of paid Pro.');return;}
    busy=true;message.textContent='Planning a 10-episode season…';
    try{
      const setup=B.nextSeasonSetup(p,parts,{partsTotal:'1',notes:p.nextSeasonNotes});
      const j=await request('/builder/jobs',{setup,requestId:crypto.randomUUID(),templateId:p.templateId,kind:'season_plan'});
      if(j.kind!=='season_plan'){await request('/builder/jobs/'+(j.jobId||j.id)+'/cancel',{}).catch(()=>{});throw Error('10-episode season planner is not available on the server yet.');}
      const done=await pollJob(j.jobId||j.id,x=>Boolean(x.seasonPlan));
      const cleanPlan=B.validateSeasonPlan(done.seasonPlan,setup);
      const latest=(await store('getAll')).find(x=>x.id===p.id)||p;
      latest.plannedNextSeason={planId:crypto.randomUUID(),plan:cleanPlan};
      delete latest.nextSeasonEp1RequestId;delete p.nextSeasonEp1RequestId;
      await store('put',latest);
      await openProject(latest);
    }finally{busy=false;}
  }
  async function continueSeasonEpisode(p,targetEpisode,plan,planId,options={}){
    if(busy)throw Error('Wait for the current Builder action to finish, then try again.');
    if(running)throw Error('Finish the active generation first.');
    if(!paidPro()){if(typeof showUpgradePopup==='function'&&typeof UPGRADE_POPUPS!=='undefined')showUpgradePopup(UPGRADE_POPUPS.series);else throw Error('Continue the story is part of paid Pro.');return;}
    busy=true;
    try{
      await mediaWrites;
      const all=await store('getAll'),root=p.parentProjectId||p.id,parts=seriesParts(all,root);
      const existing=all.filter(x=>x.previousSeasonRootId===root&&!x.parentProjectId&&Number(x.setup?.seasonEpisode?.episode||0)===Number(targetEpisode)).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))[0];
      if(existing&&['failed','cancelled'].includes(existing.state)){busy=false;return await retryBuild(existing);}
      if(existing){switchTab(dialog.id,$('builderTabBtn'));return await openProject(existing);}
      const setup=B.nextSeasonEpisodeSetup(p,parts,plan,{episodeNumber:targetEpisode,notes:options.notes??p.nextSeasonEpisodeNotes});
      const choice=await continuationCast(p,all);if(!choice)return;
      const epInfo=setup.seasonEpisode;
      if(!await confirmContinuation('Write Episode '+epInfo.episode+' of '+epInfo.total+' ("'+epInfo.episodeTitle+'")? This uses one Builder allowance. The same characters, voices and approved images are reused.',epInfo.episode,{title:'Continue to Episode '+epInfo.episode+'?',action:'Write Episode '+epInfo.episode}))return;
      const reqKey='nextSeasonEp'+epInfo.episode;
      const castFields=await acceptContinuationCast(p,setup,choice,reqKey);
      const reused=Boolean(p[reqKey+'RequestId']),requestId=p[reqKey+'RequestId']||crypto.randomUUID();p[reqKey+'RequestId']=requestId;await store('put',p);
      let j;try{j=await request('/builder/jobs',{setup,kind:'project',requestId,templateId:p.templateId});}catch(e){if(reused&&/Request ID already used/i.test(e?.message||'')){delete p[reqKey+'RequestId'];await store('put',p);}throw e;}
      if(['failed','cancelled'].includes(j.state)){delete p[reqKey+'RequestId'];await store('put',p);throw Error((j.error||'The previous build did not finish.')+' Try Continue again.');}
      const inherited=Object.fromEntries(setup.continuation.assets.map(x=>[x.id,p.media[x.id]]));
      const child={...j,setup,previousSeasonRootId:root,seasonPlanId:planId||crypto.randomUUID(),seasonPlan:structuredClone(plan),requestId,target:p.target,...(p.sceneImageMode?{sceneImageMode:p.sceneImageMode}:{}),...(p.aspect?{aspect:p.aspect}:{}),templateId:p.templateId,templateVersion:p.templateVersion,...castFields,media:inherited,imagesReviewed:false};
      if(j.project){child.project=B.validateProject(j.project,setup);child.state='prompts_ready';}
      await store('put',child);
      await chrome.storage.local.set({facelessActiveProjectId:child.id,facelessDismissedProjectId:''});
      scheduleBuildWatch();await showContinuation();switchTab(dialog.id,$('builderTabBtn'));await openProject(child);
    }finally{busy=false;}
  }
  async function seasonPlanProjectCard(p,parts,canContinue){
    if(!B.isDrama(p.setup?.niche))return null;
    const all=await store('getAll'),state=B.seasonPlanState(all,p);
    if(state?.plan){
      const card=el('div',undefined,'fb-card fb-season-planner fb-season-project-card');
      const head=el('div',undefined,'fb-season-planner-head');
      head.append(userText('strong','10-Episode Season · '+state.plan.title),el('span','Ep '+(state.currentEpisode||1)+' / '+state.total,'fb-standalone-tag'));
      card.append(head,el('small',state.completedCount+' of '+state.total+' episodes finished · Same cast, voices and approved images carry across episodes.','fb-muted'));
      {const length=B.seasonLengthText(p.project,p.setup);if(length)card.append(el('small','⏱ '+length,'fb-season-length'));}
      const cur=state.plan.episodes[(state.currentEpisode||1)-1];
      if(cur)card.append(userText('p',(cur.episode===10?'Planned finale hook: ':'Planned cliffhanger: ')+cur.cliffhanger,'fb-season-ep-cliff'));
      card.append(renderSeasonBible(state.plan));
      card.append(renderSeasonEpisodes(state.plan,{setup:p.setup,
        episodesByNumber:state.episodesByNumber,
        currentEpisode:state.currentEpisode,
        openByDefault:canContinue&&state.currentEpisode<state.total,
        onOpen:ep=>{switchTab(dialog.id,$('builderTabBtn'));return openProject(ep);},
        onSavePlan:async clean=>{await saveSeasonPlanForChain(p,clean,false);await openProject(p);}
      }));
      if(state.currentEpisode>=1&&state.currentEpisode<state.total){
        const nextEp=state.currentEpisode+1,existing=state.episodesByNumber.get(nextEp);
        if(existing){
          const open=button('Open Episode '+nextEp+' of '+state.total+' →',async()=>{switchTab(dialog.id,$('builderTabBtn'));await openProject(existing);});
          open.classList.add('fb-primary');card.append(open);
        }else if(canContinue){
          const nextBeat=state.plan.episodes[nextEp-1];
          const notes=el('textarea');notes.rows=2;notes.maxLength=600;notes.value=p.nextSeasonEpisodeNotes||'';notes.placeholder='Optional tweak for Episode '+nextEp+' (e.g. "sharper confrontation", "keep the secret longer")';notes.setAttribute('aria-label','Notes for Episode '+nextEp);notes.className='fb-next-notes';
          notes.onchange=async()=>{const value=notes.value.trim().slice(0,600);if(value===(p.nextSeasonEpisodeNotes||''))return;p.nextSeasonEpisodeNotes=value;delete p['nextSeasonEp'+nextEp+'RequestId'];await store('put',p);};
          const go=button('Continue to Episode '+nextEp+' of '+state.total+(paidPro()?' →':' · Pro'),async()=>{await notes.onchange();return continueSeasonEpisode(p,nextEp,state.plan,state.planId,{notes:notes.value});});
          go.classList.add('fb-primary');
          card.append(userText('small','Next: Ep '+nextEp+' — '+nextBeat.title+' ('+nextBeat.storyDay+')','fb-muted'),notes,go);
        }else{
          card.append(el('small','Finish and approve Episode '+state.currentEpisode+' first to continue to Episode '+nextEp+'.','fb-muted'));
        }
      }else if(state.currentEpisode===state.total&&canContinue){
        card.append(el('small','✓ All 10 episodes of this season are finished.','fb-muted'));
      }
      return card;
    }
    if(!canContinue)return null;
    const card=el('div',undefined,'fb-card fb-season-planner fb-season-project-card');
    const head=el('div',undefined,'fb-season-planner-head');
    const title=el('strong','10-Episode Season Planner');if(!paidPro())title.append(el('span','PRO','fb-pro-tag'));
    head.append(title);card.append(head);
    if(p.plannedNextSeason?.plan){
      const nextPlan=p.plannedNextSeason.plan;
      card.append(el('small','Your next 10-episode season bible is ready with the same cast. Start Episode 1 when ready.','fb-muted'));
      {const length=B.seasonLengthText(p.project,p.setup);if(length)card.append(el('small','⏱ '+length,'fb-season-length'));}
      card.append(renderSeasonBible(nextPlan));
      card.append(renderSeasonEpisodes(nextPlan,{setup:p.setup,openByDefault:true,onSavePlan:async clean=>{await saveSeasonPlanForChain(p,clean,true);await openProject(p);}}));
      const row=el('div',undefined,'fb-actions');
      const launch=button('Start Episode 1 of 10'+(paidPro()?' →':' · Pro'),()=>continueSeasonEpisode(p,1,nextPlan,p.plannedNextSeason.planId,{notes:p.nextSeasonNotes}));
      launch.classList.add('fb-primary');
      row.append(launch,button('↻ Replan',()=>planSeasonFromFinished(p,parts)));
      card.append(row);
      return card;
    }
    card.append(el('small','Want a full 10-episode cliffhanger arc with this cast? Plan the Season Bible + 10 beats first, then write one episode at a time.','fb-muted'));
    {const length=B.seasonLengthText(p.project,p.setup);if(length)card.append(el('small','⏱ '+length,'fb-season-length'));}
    const btn=button('✨ Plan a 10-episode season'+(paidPro()?'':' · Pro'),()=>planSeasonFromFinished(p,parts));
    card.append(btn);
    return card;
  }
  function castSetupButton(){
    const ids=answers.characterIds||[],row=el('div',undefined,'fb-card');row.append(el('strong','Saved characters'),el('small',ids.length?ids.length+' selected · used automatically in your story.':'Reuse their identity and voice; clothes can follow your story.'));
    row.append(button(ids.length?'Change saved cast':'Choose saved characters',async()=>{
      const dadJoke=Number(answers.niche)===70;
      const selectedIds=await characterLibrary({mode:'pick',selectedIds:ids,...(dadJoke?{max:1}:{})});if(selectedIds===null)return;
      if(dadJoke&&selectedIds.length)answers.characterWardrobe='saved';
      answers.characterIds=selectedIds;if(selectedIds.length)answers.imageWorkflow='Reference images first';delete answers.requestId;await saveDraft();if(quick)quickSummary();else reviewSetup();
    }));if(ids.length){import('./lib/character-library-ui.mjs').then(UI=>UI.ensureCharacterStyles());const label=el('label'),keep=el('input');keep.type='checkbox';keep.checked=answers.characterWardrobe!=='story';keep.setAttribute('aria-label','Keep saved outfit');keep.onchange=async()=>{answers.characterWardrobe=keep.checked?'saved':'story';delete answers.requestId;await saveDraft();};label.className='cl-outfit-option';label.append(keep,el('span','Keep saved outfit'));row.append(el('small','On: the saved outfit stays in every scene. Off: clothes follow the story.'),label);}return row;
  }
  async function autoApplySavedCast(p){
    const task=async()=>{
      if(!p.project||!p.libraryCastReview||running)return p;
      await mediaWrites;if(running)return p;
      const latest=(await store('getAll')).find(x=>x.id===p.id);if(!latest?.project||!latest.libraryCastReview)return latest||p;
      const C=await import('./lib/character-library.mjs'),allCast=latest.libraryCast||[],match=C.resolveCastBindings(latest.project,allCast);
       
      const cast=match.bindings?allCast:allCast.filter(c=>match.partial?.[c.id]);
      if(!cast.length){latest.libraryCastIssue='The story could not clearly include '+(match.missing.join(', ')||'your selected cast')+'.';return latest;}
      if(!match.bindings)match.bindings=match.partial;
      const mapped=C.mappedReferences(latest.project,cast,match.bindings);
      if(latest.project.scenes.some(s=>latest.media?.[s.id]?.blob)||(await savedVideoIds(latest)).length||mapped.some(m=>latest.media?.[m.assetId]?.blob&&latest.media[m.assetId].sha256!==m.image.sha256)){latest.libraryCastIssue='This story already has generated references or scenes. Rebuild to use your selected cast without replacing existing work.';return latest;}
      const project=C.castWardrobePrompts(latest.project,cast,match.bindings,latest.libraryWardrobe||'story');B.validateProject(project,latest.setup);
      if(running)return p;latest.project=project;latest.media ||= {};
      for(const m of mapped){if(running)return latest;if(latest.media[m.assetId]?.sha256===m.image.sha256)continue;await attach(latest,m.assetId,m.image.blob,m.image.blob.type==='image/jpeg'?'jpg':m.image.blob.type.split('/')[1]);latest.media[m.assetId].libraryCharacter={id:m.characterId,name:m.name};}
      latest.libraryBindings=match.bindings;latest.libraryWardrobe ||= 'story';latest.libraryCastReview=false;latest.libraryReferenceMode='applied';delete latest.libraryCastIssue;if(match.missing.length)latest.libraryCastNote=match.missing.join(', ')+(match.missing.length>1?' are':' is')+' not on screen in this part, so '+(match.missing.length>1?'their saved pictures are':'the saved picture is')+' not used here.';else delete latest.libraryCastNote;await store('put',latest);return latest;
    };
    const pending=(autoApplySavedCast.pending||Promise.resolve()).catch(()=>{}).then(task);autoApplySavedCast.pending=pending;return pending;
  }
  async function castReviewCard(p){
    const UI=await import('./lib/character-library-ui.mjs');UI.ensureCharacterStyles();
    const card=el('section',undefined,'cl-cast-box');card.append(el('h4','Your selected cast needs a story update'),el('p',running?'Finish the current run, then reopen this story to use your selected cast.':p.libraryCastIssue||'The story did not clearly name your selected characters.','cl-note'));
    const actions=el('div',undefined,'fb-actions'),rebuild=button('Review setup & rebuild',async()=>{if(busy||running)throw Error('Finish the current action first.');answers={...p.setup,presetContext:storyContext(p.libraryBaseContext??''),characterIds:(p.libraryCast||[]).map(c=>c.id),characterWardrobe:p.libraryWardrobe||'story'};delete answers.requestId;target=p.target||null;activeTemplate=templates.find(t=>t.id===p.templateId)||null;quick=Boolean(activeTemplate);step=B.steps(answers).length;await saveDraft();if(quick)quickSummary();else reviewSetup();}),skip=button('Use story-generated characters',async()=>{if(busy||running)throw Error('Finish the current action first.');p.libraryCastReview=false;p.libraryReferenceMode='skipped';await store('put',p);await openProject(p);});rebuild.classList.add('fb-primary');rebuild.disabled=skip.disabled=running;actions.append(rebuild,skip);card.append(actions,el('small','Rebuilding creates a new story package. This project stays saved.','cl-note'));return card;
  }
  async function saveReferenceCharacter(p,x){
    const media=p.media?.[x.id];if(!media?.blob)throw Error('Generate or upload this reference image first.');
    await characterLibrary({onSave:hasSeriesCast(p)?c=>rememberSeriesCast(p,[c]):null,seed:{name:p.media[x.id].libraryCharacter?.name||'',appearance:'',outfit:'',voice:'',style:p.setup.style==='Custom'?p.setup.customStyle:p.setup.style||'',sourcePrompt:x.imagePrompt,image:media.blob}});
  }
  async function useReferenceCharacter(p,x){
    if(running||busy)throw Error('Finish or stop generation before changing references.');if(autoPending?.id===p.id)await saveAutoRun({on:false});const ids=await characterLibrary({mode:'pick',max:1});if(!ids?.length)return;
    const C=await import('./lib/character-library.mjs'),[c]=await C.castSnapshot(ids);if(running||busy)throw Error('Finish or stop generation before changing references.');busy=true;
    try{await mediaWrites;if(running)throw Error('Stop generation before changing references.');const latest=(await store('getAll')).find(r=>r.id===p.id);if(!latest?.project.assets.some(a=>a.id===x.id))throw Error('Reference card no longer exists.');
      if(hasSeriesCast(latest)){
        const oldId=latest.media[x.id]?.libraryCharacter?.id,cast=(latest.libraryCast||[]).filter(item=>item.id!==oldId&&item.id!==c.id);
        C.validatePartCast([...cast,c]);await rememberSeriesCast(latest,[c]);latest.libraryCast=[...cast,c];latest.libraryBindings={...latest.libraryBindings,[c.id]:x.id};if(oldId&&oldId!==c.id)delete latest.libraryBindings[oldId];
      }
      await attach(latest,x.id,c.image.blob,c.image.blob.type==='image/jpeg'?'jpg':c.image.blob.type.split('/')[1]);latest.media[x.id].libraryCharacter={id:c.id,name:c.name};await store('put',latest);await openProject(latest);message.textContent=c.name+' reference applied. Review the scene prompts and regenerate any scenes marked stale.';}finally{busy=false;}
  }
  async function home(initialView='templates',projectOrigin=''){
     
    clear();const revision=projectRenderRevision;
    let saved=[],draft=null,projects=[],projectEntries=[],backupState={},helpers=null,projectsLoading=true,projectsError='';const usagePainters=[];
    let winners=null,winnerStats=new Map(),winnerAttempt=null;
    const winnerStorage=globalThis.chrome?.storage?.local;
    const expandedSeries=new Map(),filteredExpansion=new Map();
    const nav=el('div',undefined,'fb-library-tabs'),controls=el('div',undefined,'fb-library-controls'),results=el('div',undefined,'fb-library-results');let view=initialView==='projects'?'projects':'templates',page=0,discovery='all';
    const templatesButton=button('▦ Templates',()=>{view='templates';page=0;search.value=category.value=type.value='';render();}),projectsButton=button('Projects · …',()=>{view='projects';page=0;search.value=category.value=type.value='';filteredExpansion.clear();render();});const voiceLink=button('My voice',()=>ownVoiceScreen());voiceLink.classList.add('fb-voice-link');voiceLink.title='Make shorts from your own voice recording';voiceLink.setAttribute('aria-label','My voice (new): make shorts from your own voice recording');{const mic=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'12',height:'12',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))mic.setAttribute(k,v);for(const d of ['M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z','M18 10.5a6 6 0 0 1-12 0','M12 16.5V21']){const q=document.createElementNS('http://www.w3.org/2000/svg','path');q.setAttribute('d',d);mic.append(q);}const tag=el('span','NEW','fb-voice-new');tag.setAttribute('aria-hidden','true');voiceLink.prepend(mic);voiceLink.append(tag);}const charactersButton=button('Characters',()=>characterLibrary());charactersButton.setAttribute('aria-haspopup','dialog');const factoryButton=button('🏭 Factory',()=>factoryScreen());factoryButton.title='Overnight Auto-Factory · Pro';const videoButton=button('🎬 Video',()=>videoScreen());videoButton.title='Video → Story: rebuild a Tagalog drama from your video with Gemini';nav.append(templatesButton,projectsButton,charactersButton,factoryButton,videoButton,voiceLink);nav.setAttribute('role','tablist');
     
     
    {const NS='http://www.w3.org/2000/svg',tile=(b,label,paths)=>{const icon=document.createElementNS(NS,'svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))icon.setAttribute(k,v);for(const d of paths){const p=document.createElementNS(NS,'path');p.setAttribute('d',d);icon.append(p);}b.replaceChildren(icon,el('span',label));b.classList.add('fb-tool-tile');return b;};
     tile(templatesButton,'AI Story',['M3 10h15v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z','M3 10 2.4 6.6 16 4l.6 3.4Z','m6.5 5.9 2.3 3','m11 5 2.3 3','M9 13l4.5 2.5L9 18Z','M20.5 2.5v4M18.5 4.5h4']);templatesButton.title='Start with a template';
     tile(videoButton,'Reverse',['M3 5h18v14H3Z','M7 5v14','M17 5v14','M3 9h4M3 15h4M17 9h4M17 15h4','M10.5 9.5l4 2.5-4 2.5Z']);
     tile(factoryButton,'Factory',['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z','M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z']);
      
     const motionReady=!!globalThis.OxMotion;const motion=tile(button('',()=>{if(motionReady){globalThis.OxMotion.open().catch(e=>error(e));return;}motion.dataset.soon='1';setTimeout(()=>{delete motion.dataset.soon;},2200);}),'Motion',['M12 3 3 7.5l9 4.5 9-4.5Z','M3 12l9 4.5 9-4.5','M3 16.5 12 21l9-4.5']);if(motionReady){motion.title='Motion Studio · Beta';motion.setAttribute('aria-label','Motion Control · Beta');}else{motion.classList.add('fb-tool-locked');motion.setAttribute('aria-disabled','true');motion.title='Motion Control · coming soon';motion.append(el('small','Soon','fb-tool-soon'));}
      
     const dubmeReady=!!globalThis.OxDubme;const dubme=tile(button('',()=>{if(globalThis.OxDubme){dubmeScreen();return;}dubme.dataset.soon='1';setTimeout(()=>{delete dubme.dataset.soon;},2200);}),'DUBME',['M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z','M19 10v1a7 7 0 0 1-14 0v-1','M12 18v3','M8 21h8','M2 10v2','M22 10v2']);if(dubmeReady){dubme.title='DUBME · Dub video with your Muse';dubme.setAttribute('aria-label','DUBME · Dub video');}else{dubme.classList.add('fb-tool-locked');dubme.setAttribute('aria-disabled','true');dubme.title='DUBME · coming soon';dubme.append(el('small','Soon','fb-tool-soon'));}
     const tools=el('div',undefined,'fb-tool-row'),library=el('div',undefined,'fb-resource-row');for(const [b,c] of [[templatesButton,'story'],[videoButton,'video'],[motion,'motion'],[dubme,'dubme'],[factoryButton,'factory'],[projectsButton,'projects'],[charactersButton,'characters'],[voiceLink,'voice']])b.dataset.tone=c;tools.append(templatesButton,videoButton,motion,dubme,factoryButton);{const p=document.createElementNS(NS,'svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'12',height:'12',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','aria-hidden':'true'}))p.setAttribute(k,v);for(const d of ['M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z','M2.5 20a6.5 6.5 0 0 1 13 0','M16 4.3a3.5 3.5 0 0 1 0 6.4','M18 14.2a6.5 6.5 0 0 1 3.5 5.8']){const q=document.createElementNS(NS,'path');q.setAttribute('d',d);p.append(q);}charactersButton.prepend(p);}library.append(projectsButton,charactersButton,voiceLink);nav.replaceChildren(tools,library);nav.classList.add('fb-compact-nav');}
    const search=el('input');search.type='search';search.placeholder='Search templates…';search.setAttribute('aria-label','Search templates');
    const discoveryBar=el('div',undefined,'fb-template-discovery'),discoveryButtons=[];discoveryBar.setAttribute('role','group');discoveryBar.setAttribute('aria-label','Template groups');
    const chooseGroup=value=>{discovery=value;page=0;search.value=category.value='';render();};
    for(const {id,label,description} of TEMPLATE_GROUPS){const pick=button(label,()=>chooseGroup(id));pick.title=description||'Browse templates by group';pick.dataset.discovery=id;discoveryButtons.push([pick,id]);discoveryBar.append(pick);}
    const category=el('select');category.setAttribute('aria-label','Niche category');
    const type=el('select');type.setAttribute('aria-label','Output type');for(const [label,value] of [['All types',''],['Image','image'],['Image + Video','video']])type.append(new Option(label,value));
    let recentOnly=false;const recent=button('',()=>{recentOnly=!recentOnly;page=0;render();});recent.classList.add('fb-new-filter');recent.setAttribute('role','switch');recent.setAttribute('aria-label','New templates only');const track=el('span',undefined,'fb-switch-track');track.append(el('span',undefined,'fb-switch-thumb'));recent.append(track,el('span','New only'));const recentLabel=recent;
    const filters=el('div',undefined,'fb-library-filters');filters.append(category,type);
    const secondary=el('div',undefined,'fb-template-secondary');secondary.append(recentLabel);
    const resetFilters=button('Show all projects',()=>{projectOrigin='';search.value=category.value=type.value='';filteredExpansion.clear();page=0;render();});
    resetFilters.classList.add('fb-filter-reset');const browseHeading=el('strong','Choose a story template','fb-browse-heading');controls.append(search,discoveryBar,secondary,filters,resetFilters);body.append(nav,controls);
    const draftSlot=el('div');draftSlot.hidden=true;body.append(draftSlot,results);
    for(const input of [search,category,type])input.addEventListener(input===search?'input':'change',()=>{filteredExpansion.clear();page=0;render();});
    const projectTitle=p=>p.project?.title||catalog.find(n=>n.id===Number(p.setup?.niche))?.name||'Video project';
    function projectInfo(name,status,createdAt,seriesCount=0){
      const info=el('span',undefined,'fb-project-info'),title=userText('strong',name),meta=el('span',undefined,'fb-project-meta');
      title.title=name;
      if(seriesCount)meta.append(el('span','Series · '+seriesCount+' parts','fb-project-series-count'));
      meta.append(el('span',status.label,status.completed?'fb-project-completed':'fb-project-state'),el('small',new Date(createdAt).toLocaleDateString()));
      info.append(title,meta);return info;
    }
    function deleteButton(label,action){
      const remove=button('',action);remove.classList.add('fb-project-delete');remove.title=label;remove.setAttribute('aria-label',label);
      const trash=document.createElementNS('http://www.w3.org/2000/svg','svg');
      for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width:'16',height:'16',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))trash.setAttribute(key,value);
      for(const d of ['M3 6h18','M9 6V4h6v2','M5 6l1 14h12l1-14','M10 10v6','M14 10v6']){
        const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);trash.append(path);
      }
      remove.append(trash);return remove;
    }
    function projectRow(p,partOnly=false){
      const row=el('div',undefined,'fb-project-row'),title=projectTitle(p);
      row.append(projectInfo(title,projectStatus(p,saved),p.createdAt));
      if(winners?.canMarkWinner(p)){
        const metrics=winnerStats.get(p.id),label=metrics?'Edit winner metrics for '+title:'Mark '+title+' as a winner';
        const mark=button(metrics?'★':'☆',()=>winners.openWinnerEditor({title,metrics,onSave:async value=>{
          await winners.saveWinner(winnerStorage,p.id,value);
          if(value===null)winnerStats.delete(p.id);else winnerStats.set(p.id,value);
          if(stillHere()&&view==='projects')render();
        }}));
        mark.title=label;mark.setAttribute('aria-label',label);mark.setAttribute('aria-pressed',String(!!metrics));row.append(mark);
      }
      row.append(
        button('Open →',()=>openProject(partOnly?p:seriesParts(saved,p.id).at(-1)||p)),
        deleteButton('Delete '+title,()=>partOnly?deleteProject(p,{partOnly:true,afterDelete:loadProjects}):deleteProject(p)));
      return row;
    }
    async function makeWinnerIdeas(){
      if(busy)return;
      busy=true;message.textContent='Finding new ideas from your winners…';
      try{
        const records=await store('getAll'),metrics=await winners.readWinners(records,winnerStorage),history=await ideaHistory();
        const previous=avoidIdeas([...records.flatMap(p=>p.topics||[p.setup?.topic||'']),...history.flatMap(job=>job.topics||[])]);
        const idFor=key=>{
          if(winnerAttempt?.key!==key)winnerAttempt={key,id:crypto.randomUUID()};
          return winnerAttempt.id;
        };
        const job=await winners.requestWinnerIdeas(records,metrics,{validateSetup:B.validateSetup,cleanContext:storyContext,previous,request,idFor});
        if(job.topics)await rememberIdeas(job,winners.WINNER_IDEA_COUNT);
        await store('put',job);winnerAttempt=null;scheduleBuildWatch();
        if(stillHere()&&view==='projects'){firstProjectDraft=null;await openProject(job);}
      }finally{busy=false;}
    }
    function groupRow(entry,matching,filtering,index){
      const name=reverseSeriesTitle(projectTitle(entry.parts[0]));
      const group=el('div',undefined,'fb-project-group'),row=el('div',undefined,'fb-project-row fb-project-group-row');
      const parts=el('div',undefined,'fb-project-parts');
      parts.id='fb-project-parts-'+index;
      const expansion=filtering?filteredExpansion:expandedSeries;
      const toggle=button('',()=>setExpanded(parts.hidden));toggle.classList.add('fb-project-disclosure');
      const chevron=el('span','›','fb-project-chevron');chevron.setAttribute('aria-hidden','true');
      toggle.append(chevron,projectInfo(name,reverseGroupStatus(entry.parts),entry.createdAt,entry.parts.length));
      toggle.setAttribute('aria-controls',parts.id);
      function setExpanded(open){expansion.set(entry.group,open);parts.hidden=!open;toggle.setAttribute('aria-expanded',String(open));}
      parts.append(...matching.map(p=>projectRow(p,true)));
      setExpanded(expansion.get(entry.group)??filtering);
      row.append(toggle,deleteButton('Delete all '+entry.parts.length+' parts of '+name,()=>deleteProject(entry.parts[0],{seriesKey:entry.group,afterDelete:loadProjects})));
      group.append(row,parts);return group;
    }
    function render(){usagePainters.length=0;results.replaceChildren();search.hidden=false;search.placeholder=view==='projects'?'Search projects…':'Search templates… e.g. drama, UGC, herbal';search.setAttribute('aria-label',view==='projects'?'Search projects':'Search templates');discoveryBar.hidden=view!=='templates';browseHeading.hidden=recentLabel.hidden=view!=='templates';filters.hidden=view!=='projects';secondary.hidden=view!=='templates';recent.setAttribute('aria-checked',String(recentOnly));
      const oldCategory=category.value,groupCards=view==='templates'?templates.filter(t=>discovery==='all'||templateGroup(t)===discovery):templates;
      const categories=new Set(groupCards.map(t=>nicheCategory(t.answers.niche)));
      if(view==='projects')for(const p of projects)if(p.setup?.niche!=null)categories.add(nicheCategory(p.setup.niche));
      category.replaceChildren(new Option(view==='templates'?'All topics':'All niches',''));for(const name of [...categories].sort())category.append(new Option(name,name));category.value=oldCategory;if(!Array.from(category.children).some(o=>o.value===oldCategory))category.value='';
      for(const [pick,value] of discoveryButtons)pick.setAttribute('aria-pressed',String(discovery===value));for(const [b,v] of [[templatesButton,'templates'],[projectsButton,'projects']]){b.setAttribute('role','tab');b.setAttribute('aria-selected',String(view===v));}
      controls.hidden=false;resetFilters.hidden=view!=='projects';
      const query=search.value.trim().toLowerCase(),matches=(title,n)=>title.toLowerCase().includes(query)&&(!category.value||nicheCategory(n)===category.value);
      if(view==='templates'){
        const filtered=discoverTemplates(templates,discovery,{query,recent:recentOnly,category:category.value});
        results.append(el('small',filtered.length+' templates'+(' · '+(TEMPLATE_GROUPS.find(g=>g.id===discovery)?.label||'Search results')),'fb-muted'));
        const makeCard=t=>{const card=button('',()=>openTemplate(t,type.value));card.classList.add('fb-template');
          const coverBox=el('div',undefined,'fb-cover-box');if(t.preview){const cover=el('img',undefined,'fb-template-cover');cover.src=t.preview;cover.alt=t.title+' preview';cover.loading='lazy';cover.onerror=()=>{cover.style.visibility='hidden';};coverBox.append(cover);}const usage=templateUsage?.niches?.find(n=>n.niche===String(t.answers.niche));const badges=el('div',undefined,'fb-template-badges');
          const highlight=templateHighlight(t,usage);if(highlight)badges.append(el('span',highlight.label,'fb-card-badge fb-badge-'+highlight.kind));
          if(t.id==='ai-drama'||t.id==='anime-drama'){
            badges.replaceChildren(el('span','Any language','fb-card-badge fb-badge-language'));
             
            if(t.id==='ai-drama'){const languages=el('div',undefined,'fb-cover-languages');languages.setAttribute('aria-label','Example languages');
            for(const [name,lang] of [['English','en'],['Español','es'],['Tiếng Việt','vi'],['日本語','ja']]){const label=el('span',name);label.lang=lang;languages.append(label);}coverBox.append(languages);}
          }
          if(badges.childElementCount)coverBox.append(badges);card.append(coverBox,el('span',nicheCategory(t.answers.niche),'fb-template-category'),el('strong',t.title));
          const meta=el('div',undefined,'fb-template-meta');meta.append(el('span',type.value==='image'?'Image':'Image + Video','fb-type-badge'),el('small',t.answers.sceneCount+(String(t.answers.sceneCount)==='1'?' scene':' scenes')+' · '+t.answers.language));card.append(meta);
          if(B.requiresProNiche(t.answers.niche)&&!paidPro())meta.append(el('span','PRO','fb-pro-tag'));
          const count=el('small',undefined,'fb-template-usage');
          const paintUsage=()=>{const current=templateUsage?.niches?.find(n=>n.niche===String(t.answers.niche)),completed=Math.max(0,Math.floor(Number(current?.completed)||0)),starCount=Math.floor(completed/100);count.replaceChildren();if(!['ai-drama','anime-drama'].includes(t.id)){const next=templateHighlight(t,current);badges.replaceChildren(...(next?[el('span',next.label,'fb-card-badge fb-badge-'+next.kind)]:[]));if(next&&!badges.parentNode)coverBox.append(badges);}
          count.append(el('span',templateUsage?completed.toLocaleString()+' stories created':'Usage unavailable','fb-template-usage-label'));
          count.title='Recorded completed story/part builds across this niche. Excludes internal tests, suggestions, failures and cancellations. Historical records may be incomplete.';
          if(templateUsage&&starCount){const stars=el('span','★'.repeat(Math.min(10,starCount))+(starCount>10?' +'+(starCount-10):''),'fb-template-stars');stars.title=starCount+' milestone '+(starCount===1?'star':'stars')+' · one for every 100 completed stories';stars.setAttribute('role','img');stars.setAttribute('aria-label',stars.title);count.append(stars);}};paintUsage();usagePainters.push(paintUsage);card.append(count);return card;
        };
        const gallery=el('div',undefined,'fb-gallery');for(const t of filtered)gallery.append(makeCard(t));results.append(gallery);
        if(!filtered.length)results.append(el('p','No matching templates. Try another search, choose All or turn off New only.','fb-muted'));results.append(button('Customize everything',()=>{quick=false;activeTemplate=null;target=null;answers={};step=0;wizard();}));
      }else{
        if(projectsLoading){results.append(el('p','Loading saved projects…','fb-muted'));return;}
        if(projectsError){results.append(el('p',projectsError,'fb-message'),button('Try again',()=>home('projects',projectOrigin)));return;}
        if(winners&&saved.some(winners.canMarkWinner)){
          const coach=button('Make 3 more like my winners',makeWinnerIdeas);
          coach.disabled=!winnerStats.size;
          const box=el('div',undefined,'fb-actions');
          box.append(coach);
          if(!winnerStats.size)box.append(el('small','Use the star to mark a story as a winner.','fb-muted'));
          results.append(box);
        }
        const filtering=!!(query||category.value||type.value);
        const filtered=projectEntries.map(entry=>({entry,matching:entry.parts.filter(p=>{
          const image=p.setup?.exportProfile==='Image prompts only'||p.setup?.imageMode==='Prompts only';
          return (!projectOrigin||p.origin===projectOrigin)&&matches(projectTitle(p),p.setup?.niche)&&(!type.value||(type.value==='image')===image);
        })})).filter(({matching})=>matching.length);
        const pageSize=5;
        page=Math.min(page,Math.max(0,Math.ceil(filtered.length/pageSize)-1));
        const list=el('div',undefined,'fb-project-list');
        filtered.slice(page*pageSize,page*pageSize+pageSize).forEach(({entry,matching},i)=>{
          list.append(entry.parts.length>1?groupRow(entry,matching,filtering,i):projectRow(matching[0]));
        });
        results.append(list);
        results.append(el('small',filtered.length+' of '+projectEntries.length+' saved projects shown','fb-muted'));
         
        const due=helpers?.backupDue(saved,backupState.projectBackupCount)||0;
        if(due){const card=el('div',undefined,'fb-card fb-backup-reminder'),row=el('div',undefined,'fb-actions'),remember=async()=>{backupState.projectBackupCount=due;await chrome.storage.local.set({projectBackupCount:due});card.remove();};
          card.append(el('strong','Back up your '+due+' finished stories'),el('small','They are saved only in this browser. Removing the extension, another Chrome profile or clearing browsing data erases them. Restore later in Settings → Storage.','fb-muted'));
          const progress=el('small','','fb-muted');progress.setAttribute('role','status');
          const later=button('Later',remember), backup=button('Back up now',async()=>{
            backup.disabled=later.disabled=true;
            try{
              const {downloadProjectBackup}=await import('./lib/project-backup.mjs');
              backupState.projectBackupCount=await downloadProjectBackup(text=>{progress.textContent=text;});
              card.remove();
            }catch(e){progress.textContent='Backup failed. '+e.message;}
            finally{backup.disabled=later.disabled=false;}
          });
          row.append(backup,later);card.append(row,progress);results.append(card);}if(!filtered.length)results.append(el('p',projects.length?'Saved projects are hidden by your filters. Choose Show all projects.':'No saved projects in this Chrome profile. Restore a backup in Settings → Storage, or check your original browser profile.','fb-muted'));
        if(filtered.length>pageSize){const pager=el('div',undefined,'fb-project-pager'),prev=button('←',()=>{page--;render();}),next=button('→',()=>{page++;render();});prev.disabled=page===0;next.disabled=(page+1)*pageSize>=filtered.length;prev.setAttribute('aria-label','Previous projects');next.setAttribute('aria-label','Next projects');pager.append(prev,el('small',(page*pageSize+1)+'–'+Math.min(page*pageSize+pageSize,filtered.length)+' of '+filtered.length),next);results.append(pager);}
      }
    }render();
    const stillHere=()=>revision===projectRenderRevision;
     
    if(initialView!=='projects'&&(templateUsagePending||Date.now()-templateUsageFetched>60000)){
      if(!templateUsagePending){
        templateUsageFetched=Date.now();
        templateUsagePending=request('/builder/usage').then(value=>{templateUsage=value;}).catch(()=>{}).finally(()=>{templateUsagePending=null;});
      }
      templateUsagePending.then(()=>{if(stillHere()&&view==='templates')for(const paint of usagePainters)paint();});
    }
    async function loadProjects(){
      try{
        const records=await store('getAll');if(!stillHere())return;
        winners=winnerStorage?await import('./lib/story-winners.mjs').catch(()=>null):null;
        winnerStats=winners?await winners.readWinners(records,winnerStorage).catch(()=>new Map()):new Map();
        if(!stillHere())return;
        saved=records;draft=saved.find(x=>x.id==='draft');projectsError='';
        const ids=new Set(saved.map(x=>x.id));
        projects=saved.filter(x=>x.id!=='draft'&&(!x.parentProjectId||!ids.has(x.parentProjectId)));
        projectEntries=projectListEntries(projects);projectsButton.textContent='Projects · '+projectEntries.length;
        draftSlot.replaceChildren();draftSlot.hidden=!draft;
        if(draft){draftSlot.hidden=false;draftSlot.append(button('Resume setup',()=>{if(!allowStoryNiche(draft.answers.niche))return;answers=draft.answers;quick=Boolean(draft.quick);activeTemplate=templates.find(t=>t.id===draft.templateId)||null;target=draft.target||null;step=Math.min(draft.step,B.steps(answers).length);if(quick)return completeQuick();wizard();}));}
      }catch(e){if(stillHere()){projectsError='Could not load saved projects. Please try again.';projectsButton.textContent='Projects';console.warn('Project list:',e);}}
      finally{if(stillHere()){projectsLoading=false;if(view==='projects')render();}}
    }
    refreshWorkspaceProjectList=loadProjects;
    const loadingProjects=loadProjects();
    Promise.all([
      typeof chrome!=='undefined'&&chrome.storage?.local?chrome.storage.local.get('projectBackupCount').catch(()=>({})):{},
      import('./lib/story-helpers.mjs').catch(()=>null)
    ]).then(([state,module])=>{if(!stillHere())return;backupState=state;helpers=module;if(view==='projects'&&!projectsLoading)render();}).catch(()=>{});
    if(initialView==='projects')await loadingProjects;
  }
  async function openTemplate(template,exportType){
    await window.FlowGoogleSignIn?.refresh?.();
    if(!allowStoryNiche(template.answers.niche))return;
    firstProjectDraft=null;
    const account=window.FlowGoogleSignIn?.current?.();
    if(account?.signedIn&&account.builder?.remaining===0)throw Error('Daily builder limit reached. Your story allowance is used up. New stories and idea suggestions are unavailable until it resets.');
    quick=true;activeTemplate=template;target={...template.target};answers={...template.answers};
    if(typeof applySavedBackgroundLife==='function'){if(typeof chrome!=='undefined'&&chrome.storage?.local){try{const stored=await chrome.storage.local.get('facelessBackgroundLife');if(stored&&'facelessBackgroundLife' in stored)savedBackgroundLife=stored.facelessBackgroundLife==='Off'?'Off':'Natural';}catch{}}applySavedBackgroundLife(answers);}
    if(exportType==='image')answers.exportProfile='Image prompts only';step=0;topic();
  }
  async function saveDraft(){await store('put',{id:'draft',answers,step,quick,templateId:activeTemplate?.id,target,...(firstProjectDraft?{firstProjectDraft}: {})});}
  async function saveChosenIdea(suggestionId){
    const d=await db();
    await new Promise((resolve,reject)=>{
      const tx=d.transaction('projects','readwrite'),projects=tx.objectStore('projects');
      tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Could not save your chosen idea.'));
      projects.put({id:'draft',answers,step,quick,templateId:activeTemplate?.id,target});
      projects.delete(suggestionId);
    });
  }
  async function ugcSetup(){
    const U=await import('./lib/ugc-product.mjs');answers=U.defaults(answers);const draftAnswers=answers;quick=true;
    clear();body.append(el('h3','UGC Product Ad'),el('p','Add your product and its real benefits. We build a short ad from your facts.','fb-muted'));
     
    {const shop=el('div',undefined,'fb-card fb-ugc-shop');shop.append(el('strong','New · Shop product studio'),el('small','Selling on TikTok Shop or Shopee? Make up to 5 short Taglish videos from one product, each with a different selling angle.'));const row=el('div',undefined,'fb-actions');row.append(button('Open Shop studio',async()=>{collect();await saveDraft();await shopStudio();}));shop.append(row);body.append(shop);}
     
    const section=title=>{const sec=el('section',undefined,'fb-ugc-sec');sec.append(el('h4',title));body.append(sec);return sec;},grid=into=>{const g=el('div',undefined,'fb-ugc-grid');into.append(g);return g;};
    const productSec=section('1 · Product');
     
    const drop=el('label',undefined,'fb-upload'),file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/webp';file.setAttribute('aria-label','Product image');
    const thumb=el('div',undefined,'fb-upload-thumb'),info=el('div',undefined,'fb-upload-info'),title=el('strong','Product image · required'),imageStatus=el('small',answers.ugcProductImage?'Product image saved for this setup.':'PNG, JPG or WEBP · up to 15 MB'),action=el('span','Choose photo','fb-upload-action');
    info.append(title,imageStatus,action);drop.append(file,thumb,info);productSec.append(drop);
    let thumbUrl=null;const showThumb=blob=>{if(thumbUrl)URL.revokeObjectURL(thumbUrl);thumb.textContent='';if(!blob){thumb.textContent='＋';drop.classList.remove('has-image');return;}const img=el('img');img.alt='Uploaded product';thumbUrl=URL.createObjectURL(blob);img.src=thumbUrl;thumb.append(img);drop.classList.add('has-image');action.textContent='Change photo';};
    showThumb(answers.ugcProductImage?.blob||null);
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag');};drop.ondragleave=()=>drop.classList.remove('drag');
    drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');const f=e.dataTransfer?.files?.[0];if(!f)return;const dt=new DataTransfer();dt.items.add(f);file.files=dt.files;file.onchange();};
    const fields=new Map(),rows=new Map();let uploadingProduct=false;
    const field=(key,label,options=null,into=body)=>{const row=el('label',label),input=el(options?'select':['ugcDescription','ugcPresenter'].includes(key)?'textarea':'input');if(!options&&input.tagName==='INPUT')input.type='text';if(options)for(const option of options)input.append(new Option(...(Array.isArray(option)?option:[option,option])));else{input.rows=key==='ugcDescription'?3:2;input.maxLength=key==='ugcProductName'?120:key==='ugcDescription'?4000:1500;}input.value=answers[key]||'';input.setAttribute('aria-label',label);row.append(input);fields.set(key,input);rows.set(key,row);into.append(row);return input;};
    field('ugcProductName','Product name · required',null,productSec);field('ugcDescription','What does it do? Main benefits · required',null,productSec);
    const videoSec=section('2 · Video'),videoGrid=grid(videoSec);
    field('format','Video format',U.FORMATS,videoGrid);field('ugcVoice','Voice',['Male','Female'],videoGrid);
    field('language','Language',B.LANGUAGES,videoGrid);field('sceneDuration','Scene length',['8','10','15','20','30'],videoGrid);
    field('sceneCount','Scenes',['3','5','6','8','10'],videoGrid);field('customLanguage','Which language?',null,videoGrid);
    field('ugcPresenter','Describe your original adult presenter · optional',null,videoSec);
     
     
    const castBox=el('div',undefined,'fb-card fb-ugc-cast');videoSec.append(castBox);
    const paintCast=async()=>{const ids=(answers.characterIds||[]).slice(0,1);let who=null;if(ids.length)try{who=(await (await import('./lib/character-library.mjs')).castSnapshot(ids))[0];}catch{answers.characterIds=[];}
      castBox.replaceChildren(el('strong','Use your own character · optional'),el('small',who?'Presenter: '+who.name+'. Their face, age and hair come from your saved picture; clothes fit the product. Pick the Voice that matches them.':'Pick a saved character as the presenter. Leave empty for a new presenter in every ad.'));
      const row=el('div',undefined,'fb-actions');row.append(button(who?'Change character':'Choose character',async()=>{const picked=await characterLibrary({mode:'pick',selectedIds:who?[who.id]:[],max:1});if(picked===null)return;collect();answers.characterIds=picked.slice(0,1);delete answers.requestId;await saveDraft();await paintCast();}));
      if(who)row.append(button('Remove',async()=>{collect();answers.characterIds=[];delete answers.requestId;await saveDraft();await paintCast();}));castBox.append(row);};
    paintCast().catch(error);
    const lookSec=section('3 · Look'),lookGrid=grid(lookSec);
    field('ugcTheme','Ad theme',B.steps(answers).find(x=>x.key==='ugcTheme').options,lookGrid);
    field('ugcLocation','Location',B.steps(answers).find(x=>x.key==='ugcLocation').options,lookGrid);field('ugcCustomLocation','Describe the location',null,lookSec);
    const more=el('details',undefined,'fb-ugc-sec fb-ugc-more');more.append(el('summary','4 · Optional: audience, offer, call to action'));body.append(more);
    if(answers.ugcAudience||answers.ugcOffer||answers.ugcCTA)more.open=true;
    field('ugcAudience','Target audience · optional',null,more);field('ugcOffer','Price or offer · optional',null,more);field('ugcCTA','Where to buy / call to action · optional',null,more);
    const updateVisibility=()=>{for(const [key,show] of [['customLanguage',fields.get('language').value==='Custom'],['ugcCustomLocation',fields.get('ugcLocation').value==='Custom'],['ugcPresenter',fields.get('format').value==='Character host and B-roll']]){rows.get(key).hidden=!show;rows.get(key).style.display=show?'':'none';}castBox.hidden=fields.get('format').value!=='Character host and B-roll';};
    const collect=()=>{const before=JSON.stringify([...fields.keys()].map(key=>answers[key]||''));for(const [key,input] of fields)answers[key]=input.value.trim();answers.topic='Product ad: '+(answers.ugcProductName||'your product');if(before!==JSON.stringify([...fields.keys()].map(key=>answers[key]||'')))delete answers.requestId;updateVisibility();};
    for(const input of fields.values())input.onchange=()=>{collect();saveDraft().catch(error);};updateVisibility();
    file.onchange=async()=>{uploadingProduct=true;try{const selected=file.files?.[0];if(!selected)return;U.validateProductImage(selected);const bitmap=await createImageBitmap(selected);bitmap.close();const media=await U.productMedia(selected);if(answers!==draftAnswers)return;answers.ugcProductImage=media;delete answers.requestId;await saveDraft();imageStatus.textContent='Product image saved: '+selected.name;showThumb(media.blob||selected);}catch(e){file.value='';error(e);}finally{uploadingProduct=false;}};
    body.append(el('small','Product appearance follows your image. Exact label lettering may need an editing overlay.','fb-muted'));
    const ugcActions=el('div',undefined,'fb-actions fb-ugc-actions');body.append(ugcActions);ugcActions.append(button('Generation platforms',async()=>{collect();await saveDraft();platformEditor();}),button('Back to templates',async()=>{collect();await saveDraft();await home();}),button('Create video package',async()=>{if(uploadingProduct)throw Error('Wait for the product image to finish saving.');collect();B.validateSetup(answers);if(!answers.ugcProductImage?.blob)throw Error('Upload your product image first.');await saveDraft();await submit();}));
  }
   
   
   
  async function shopStudio(){
    const U=await import('./lib/ugc-product.mjs');
    if(!answers.shopPack){answers=U.defaults({...answers,language:'English and Tagalog',format:'Hands-only process'});answers.shopPack={id:crypto.randomUUID(),photos:[],angles:B.SHOP_ANGLES.map(x=>x.id),offerConfirmed:false,requestIds:{},done:{}};}
    else answers=U.defaults(answers);
    const pack=answers.shopPack,draftAnswers=answers;quick=true;
    if(!document.getElementById('fb-shop-style')){const st=document.createElement('style');st.id='fb-shop-style';st.textContent='.fb-shop-thumbs{display:flex;gap:8px;flex-wrap:wrap}.fb-shop-thumbs img{width:64px;height:64px;object-fit:cover;border-radius:8px;border:1px solid #2e2742;background:#fff}.fb-shop-angles{display:grid;gap:6px}.fb-shop-angles label,.fb-ugc-sec label.fb-shop-confirm{display:flex!important;align-items:center;gap:8px}.fb-shop-angles input,.fb-shop-confirm input{width:36px!important;min-width:36px!important;height:20px!important;min-height:20px!important;padding:0!important;margin:0;flex:none}.fb-shop-angles label,.fb-ugc-sec label.fb-shop-confirm{gap:10px!important;cursor:pointer}.fb-shop-check{display:grid;gap:6px;margin:0;padding:10px 12px;border-radius:12px;font-size:12px}.fb-shop-check.bad{border:1px solid #7a2f3f;background:#2a1219;color:#ffc9d2}.fb-shop-check.fixed{border:1px solid #6b5a22;background:#241f0f;color:#ffe9a8}.fb-shop-check ul{margin:0;padding-left:18px}';document.head.append(st);}
    clear();body.append(el('h3','Shop product studio'),el('p','One product, up to 5 short Taglish videos (about 24 s each) for TikTok Shop or Shopee. Each video sells it a different way.','fb-muted'));
    const section=title=>{const sec=el('section',undefined,'fb-ugc-sec');sec.append(el('h4',title));body.append(sec);return sec;};
     
    const photoSec=section('1 · Product photos'),drop=el('label',undefined,'fb-upload'),file=el('input'),thumbs=el('div',undefined,'fb-shop-thumbs'),photoInfo=el('small','');
    file.type='file';file.multiple=true;file.accept='image/png,image/jpeg,image/webp';file.setAttribute('aria-label','Product photos');
    const info=el('div',undefined,'fb-upload-info');info.append(el('strong','2 to 4 photos of the same product · required'),el('small','Front, back, label, in use. PNG, JPG or WEBP · up to 15 MB each.'),el('span','Choose photos','fb-upload-action'));drop.append(file,info);photoSec.append(drop,thumbs,photoInfo);
    let thumbUrls=[];const paintPhotos=()=>{thumbUrls.forEach(u=>URL.revokeObjectURL(u));thumbUrls=[];thumbs.replaceChildren();for(const f of pack.photos){const img=el('img');img.alt='Product photo';const u=URL.createObjectURL(f);thumbUrls.push(u);img.src=u;thumbs.append(img);}photoInfo.textContent=pack.photos.length?pack.photos.length+' photo'+(pack.photos.length===1?'':'s')+' saved. Choosing again replaces them.':'';};
    const takePhotos=async list=>{const picked=[...list].slice(0,U.SHOP_MAX_PHOTOS);if(!picked.length)return;picked.forEach(U.validateProductImage);for(const f of picked){const b=await createImageBitmap(f);b.close();}if(answers!==draftAnswers)return;pack.photos=picked;pack.requestIds={};pack.done={};await saveDraft();paintPhotos();if(list.length>U.SHOP_MAX_PHOTOS)message.textContent='Only the first 4 photos are used.';};
    file.onchange=()=>takePhotos(file.files||[]).catch(e=>{file.value='';error(e);});
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag');};drop.ondragleave=()=>drop.classList.remove('drag');
    drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');takePhotos(e.dataTransfer?.files||[]).catch(error);};
    paintPhotos();
     
    const factSec=section('2 · Product facts'),fields=new Map();
    const field=(key,label,{area=false,max=1500,into=factSec,hint=''}={})=>{const row=el('label',label),input=el(area?'textarea':'input');if(!area)input.type='text';else input.rows=key==='ugcDescription'?5:2;input.maxLength=max;input.value=answers[key]||'';if(hint)input.placeholder=hint;input.setAttribute('aria-label',label);row.append(input);into.append(row);fields.set(key,input);return input;};
    const readRow=el('div',undefined,'fb-actions');readRow.append(button('Read the open product tab',async()=>{
      const granted=await chrome.permissions.request({origins:U.SHOP_ORIGINS});
      if(!granted)throw Error('No permission to read the shop tab. Paste the product details instead.');
      const tabs=(await chrome.tabs.query({})).filter(t=>U.shopKind(t.url));
      if(!tabs.length)throw Error('Open the product page on Shopee PH or TikTok Shop in a tab first.');
      const tab=tabs.find(t=>t.active)||tabs.sort((a,b)=>(b.lastAccessed||0)-(a.lastAccessed||0))[0];
      const [res]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:U.pageReadProduct});
      const got=U.cleanProductText(res?.result||{});
      if(!got.name&&!got.bullets.length)throw Error('Could not read that page. Paste the product details instead.');
      if(got.name)fields.get('ugcProductName').value=got.name;if(got.bullets.length)fields.get('ugcDescription').value=U.bulletText(got.bullets);
      collect();await saveDraft();message.textContent='Read from the open tab. Check the text and remove anything that is not true.';
    }));
    factSec.append(readRow,el('small','Reads only the title and description of a Shopee PH or TikTok Shop page you already have open. Pasting works too.','fb-muted'));
    field('ugcProductName','Product name · required',{max:120});
    field('ugcDescription','Bullet points: what it is and what it does · required',{area:true,max:4000,hint:'- 1 liter, leak-proof lid\n- keeps drinks cold for 12 hours\n- BPA-free plastic'});
    field('ugcOffer','Price or offer · optional',{hint:'₱299'});
    const confirmRow=el('label','This price or offer is on the shop page now'),confirm=el('input');confirm.type='checkbox';confirm.checked=pack.offerConfirmed===true;confirmRow.prepend(confirm);confirmRow.className='fb-shop-confirm';factSec.append(confirmRow);
    field('ugcCTA','Where to buy · optional',{hint:'Check the yellow basket'});
    field('ugcBuyerQuestion','A buyer question to answer · optional',{max:300,hint:'Pwede ba ’to sa mainit na kape?'});
     
    const videoSec=section('3 · Videos'),angleBox=el('div',undefined,'fb-shop-angles'),checks=new Map();
    for(const angle of B.SHOP_ANGLES){const row=el('label',angle.label),box=el('input');box.type='checkbox';box.checked=pack.angles.includes(angle.id);row.prepend(box);angleBox.append(row);checks.set(angle.id,box);}
    videoSec.append(angleBox);const grid=el('div',undefined,'fb-ugc-grid');videoSec.append(grid);
    const pick=(key,label,options)=>{const row=el('label',label),input=el('select');for(const o of options)input.append(new Option(...(Array.isArray(o)?o:[o,o])));input.value=answers[key];input.setAttribute('aria-label',label);row.append(input);grid.append(row);fields.set(key,input);};
    pick('format','Video format',U.FORMATS);pick('ugcVoice','Voice',['Male','Female']);pick('language','Language',B.LANGUAGES.filter(l=>l!=='Custom').map(l=>[l==='English and Tagalog'?'Taglish (English and Tagalog)':l,l]));
    const checkBox=el('div');checkBox.hidden=true;body.append(checkBox);
    const showCheck=(kind,title,items)=>{checkBox.hidden=false;checkBox.className='fb-shop-check '+kind;const list=el('ul');for(const x of items)list.append(el('li',x.reason+' ('+x.phrase+')'));checkBox.replaceChildren(el('strong',title),list);};
    const chosen=()=>B.SHOP_ANGLES.filter(a=>checks.get(a.id).checked);
    const actions=el('div',undefined,'fb-actions fb-ugc-actions'),create=button('Create videos',()=>createPack());body.append(actions,el('small','Each video uses one story from your plan, like a normal UGC ad.','fb-muted'));
    const label=()=>{const n=chosen().length;create.textContent='Create '+n+' video'+(n===1?'':'s');create.disabled=!n;};
    function collect(){const before=JSON.stringify([...fields.keys()].map(k=>answers[k]||''))+pack.offerConfirmed+pack.angles;for(const [k,input] of fields)answers[k]=input.value.trim();pack.offerConfirmed=confirm.checked;pack.angles=chosen().map(a=>a.id);if(before!==JSON.stringify([...fields.keys()].map(k=>answers[k]||''))+pack.offerConfirmed+pack.angles){pack.requestIds={};pack.done={};}answers.topic='Shop videos: '+(answers.ugcProductName||'your product');label();}
    for(const input of [...fields.values(),confirm,...checks.values()])input.onchange=()=>{collect();saveDraft().catch(error);};
    actions.append(button('Back to UGC ad',async()=>{collect();await saveDraft();ugcSetup();}),create);label();
    async function createPack(){
      collect();checkBox.hidden=true;
      if(!pack.photos.length)throw Error('Add your product photos first.');
      const bullets=U.parseBullets(answers.ugcDescription);if(!answers.ugcProductName||!bullets.length)throw Error('Add the product name and at least one bullet point.');
      const keys=['ugcProductName','ugcDescription','ugcOffer','ugcCTA','ugcAudience','ugcBuyerQuestion'];
      const check=B.shopClaimCheck(Object.fromEntries(keys.filter(k=>answers[k]).map(k=>[k,k==='ugcDescription'?U.bulletText(bullets):answers[k]])),{offerConfirmed:pack.offerConfirmed});
      if(!check.ok){showCheck('bad','Fix these before we make your videos:',check.blocked);throw Error('Shop check: '+check.blocked[0].reason);}
      if(check.changed.length){for(const [k,v] of Object.entries(check.fields))if(fields.has(k))fields.get(k).value=v;collect();await saveDraft();showCheck('fixed','We removed some words. Check your text, then press Create again:',check.changed);return;}
      const angles=chosen();if(!angles.length)throw Error('Pick at least one video angle.');
      const base={...answers,ugcDescription:U.bulletText(bullets),ugcPhotoCount:pack.photos.length,ugcOfferConfirmed:pack.offerConfirmed===true};
      for(const k of ['shopPack','ugcProductImage','requestId','characterIds'])delete base[k];
      if(!base.ugcBuyerQuestion)delete base.ugcBuyerQuestion;
      const setups=U.shopPackSetups(base,angles);setups.forEach(s=>B.validateSetup(s));
      message.textContent='Preparing your product photos…';const sheet=await U.productSheet(pack.photos);
      await submitShopPack(setups,sheet,angles);
    }
  }
  async function submitShopPack(list,sheet,angles){
    if(busy)throw Error('Finish the current action first.');busy=true;const pack=answers.shopPack,made=[];
    try{
      for(const [i,a] of list.entries()){
        const key=a.ugcAngle;
        if(pack.done[key]){
          const old=await store('get',pack.done[key]);
          if(old){made.push(old);continue;}
          delete pack.done[key];delete pack.requestIds[key];
        }
        message.textContent='Writing video '+(i+1)+' of '+list.length+' ('+angles[i].label+')…';
        const requestId=pack.requestIds[key] ||= crypto.randomUUID();await saveDraft();
        const setup=B.validateSetup(a);
        setup.presetContext=[storyContext(setup.presetContext),'Image workflow: reference images first. Include only assets actually needed for recurring visual identity; omit unused references.'].filter(Boolean).join('\n');
        const j=await request('/builder/jobs',{setup,requestId,templateId:activeTemplate?.id,kind:'project'});
        const rec={...j,setup,requestId,target,templateId:activeTemplate?.id,templateVersion:activeTemplate?.version,libraryCast:[],libraryBaseContext:'',libraryWardrobe:'saved',libraryCastReview:false,media:{asset_001:sheet},shopPackId:pack.id,shopAngle:key};
        try{await finishBatchStory(rec);}
        catch(e){if(e.job?.id===rec.id){delete pack.requestIds[key];await saveDraft();}throw e;}
        made.push(rec);pack.done[key]=rec.id;await saveDraft();
      }
      await store('delete','draft');
    }catch(e){if(made.length)throw Error('Made '+made.length+' of '+list.length+' videos. '+(e?.message||e)+' Press Create again to finish the rest.');throw e;}
    finally{busy=false;scheduleBuildWatch();}
    await chrome.storage.local.set({facelessActiveProjectId:made[0].id,facelessDismissedProjectId:''});
    await openProject(made[0]);message.textContent='Your Shop pack is in Projects: '+made.length+' video'+(made.length===1?'':'s')+', one per selling angle.';
  }
  async function finishBatchStory(rec){
    const fail=async job=>{
      rec.state=job.state;rec.error=job.error||'AI Story could not write this story.';
      await store('put',rec);
      throw Object.assign(Error(rec.error),{job:{id:rec.id,state:rec.state}});
    };
    let result=rec;
    if(['queued','running'].includes(rec.state)){
      await store('put',rec);
      try{result=await pollJob(rec.id,job=>job.state==='finished');}
      catch(e){if(['failed','cancelled'].includes(e.job?.state))await fail(e.job);throw e;}
    }
    if(['failed','cancelled'].includes(result.state))await fail(result);
    if(!result.project)throw Error('AI Story did not return the finished story. Try again.');
    const project=B.validateProject(result.project,rec.setup);
    Object.assign(rec,result,{project,state:'prompts_ready'});
    await store('put',rec);
  }
  function isProductReference(p,id){return Number(p.setup?.niche)===56&&id==='asset_001';}
  function topic(){setupEditView=null;if(Number(answers.niche)===56)return ugcSetup();clear();body.append(el('small',activeTemplate?.title||'Your template'),el('h3','What is the video about?'));const input=el('textarea');input.rows=4;input.maxLength=24000;input.value=answers.topic||'';input.placeholder=Number(answers.niche)===57?'Describe the body concern to explain first, then the food, herbal or everyday wellness tip. Include source notes for health claims and any presenter or setting preferences.':'For example: a small act of kindness changes someone’s day';input.setAttribute('aria-label','What is the video about?');body.append(input);const actions=el('div',undefined,'fb-actions');actions.append(button('Back',home),button('Suggest 5 topics',async()=>{answers.topicMode='Suggest five ideas';answers.topic=input.value.trim()||'Suggest five concrete, engaging ideas for this template.';delete answers.requestId;await completeQuick();if(step===B.steps(answers).length)await submit();}),button('Continue',async()=>{if(!input.value.trim())throw Error('Enter your topic first.');answers.topicMode='Existing topic';answers.topic=input.value.trim();delete answers.requestId;await completeQuick();}));body.append(actions);restoreSetupView(null);input.focus({preventScroll:true});}
  async function completeQuick(){if(Number(answers.niche)===67&&!answers.counterSetting)answers.counterSetting='Counter';if(Number(answers.niche)===70){answers.language='English';delete answers.customLanguage;}const list=B.steps(answers);step=list.findIndex(s=>!String(answers[s.key]??s.defaultValue??'').trim()||(s.options&&!s.options.includes(answers[s.key]??s.defaultValue)));if(step<0)step=list.length;await saveDraft();if(step<list.length)wizard();else quickSummary();}
  function editAnswer(key){const list=B.steps(answers);step=list.findIndex(s=>s.key===key);if(step<0)throw Error('This style is locked by the selected niche. Choose another template to change it.');rememberSetupEdit(key);wizard();}
   
   
   
   
   
  const STORY_TYPES=[['1','Standalone story'],['2','Series · 2 parts'],['3','Series · 3 parts'],['long-3','Long series · 3 parts'],['long-4','Long series · 4 parts'],['season','10-episode season']];
  const proStoryType=value=>value.startsWith('long-')||value==='season';
  const paidPro=()=>window.FlowGoogleSignIn?.current?.()?.plan==='pro';
  function allowStoryNiche(niche){
    if(!B.requiresProNiche(niche)||paidPro())return true;
    const title='Animated History Shorts requires paid Pro';
    if(typeof showUpgradePopup==='function')showUpgradePopup({title,text:'Upgrade to Pro to create narrated history stories.'});
    else throw Error(title+'.');
    return false;
  }
  const storyTypeOf=a=>a.seasonMode===true?'season':a.seriesLength==='long'?'long-'+(a.partsTotal||3):String(a.partsTotal||1);
  function setStoryType(value){
    const long=value.startsWith('long-'),season=value==='season';
    if(proStoryType(value)&&!paidPro()){if(typeof showUpgradePopup==='function')showUpgradePopup(UPGRADE_POPUPS.series);return false;}
    if(season)answers.seasonMode=true;else delete answers.seasonMode;
    answers.useSeasonPlan=season;
    answers.partsTotal=long?value.slice(5):season?'1':value;
    if(long)answers.seriesLength='long';else delete answers.seriesLength;
     
    const options=B.steps(answers).find(s=>s.key==='sceneCount').options,fallback=activeTemplate?.answers?.sceneCount;
    if(!options.includes(answers.sceneCount))answers.sceneCount=long?'12':options.includes(fallback)?fallback:options.at(-1);
    delete answers.requestId;return true;
  }
   
  function setEpisodeLength(long){
    if(long)answers.seriesLength='long';else delete answers.seriesLength;
    const options=B.steps(answers).find(s=>s.key==='sceneCount').options,fallback=activeTemplate?.answers?.sceneCount;
    if(!options.includes(answers.sceneCount))answers.sceneCount=long?'12':options.includes(fallback)?fallback:options.at(-1);
    delete answers.requestId;
  }
   
   
   
  let setupEditView=null;
  function setupScrollers(){
    const scrollers=[],root=document.scrollingElement;
    for(let node=body;node&&node!==root;node=node.parentElement){
      if(/^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY))scrollers.push(node);
    }
    if(root)scrollers.push(root);
    return scrollers;
  }
  function setupControl(key){
    return key&&Array.from(body.querySelectorAll('[data-setting]')).find(node=>node.getAttribute('data-setting')===key);
  }
  function captureSetupView(key){
    const active=document.activeElement;
    const control=key?setupControl(key):active&&body.contains(active)?active.closest('[data-setting]'):null;
    return {draft:answers,key:control?.getAttribute('data-setting'),y:control?.getBoundingClientRect().top,
      scroll:setupScrollers().map(node=>({node,top:node.scrollTop}))};
  }
  function rememberSetupEdit(key){setupEditView=captureSetupView(key);}
  function restoreSetupView(view){
    if(!view){for(const node of setupScrollers())node.scrollTop=0;return;}
    const control=setupControl(view.key);
    control?.focus({preventScroll:true});
    for(const {node,top} of view.scroll)node.scrollTop=top;
     
    if(control&&view.y!==undefined){
      for(const {node} of view.scroll){
        const dy=control.getBoundingClientRect().top-view.y;
        if(Math.abs(dy)<1)break;
        node.scrollTop+=dy;
      }
    }
  }
  function quickSummary(){
    if(Number(answers.niche)===56)return ugcSetup();
    const currentSetup=body.firstElementChild?.className==='fb-ss';
    const previousFormat=currentSetup?body.querySelector('.fb-ss-type[aria-pressed="true"]')?.getAttribute('data-setting'):null;
    const view=setupEditView?.draft===answers?setupEditView:currentSetup?captureSetupView():null;
    setupEditView=null;clear();
    const wrap=el('div',undefined,'fb-ss'),chips=el('div',undefined,'fb-ss-rows'),videoRows=el('div',undefined,'fb-ss-rows fb-ss-video-rows');
    const glyph=(shape,cls)=>{
      const ns='http://www.w3.org/2000/svg';
      const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
      for(const [key,value] of Object.entries({class:cls,viewBox:'0 0 24 24','aria-hidden':'true',fill:'none',stroke:'currentColor','stroke-width':'1.55','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(key,value);
      path.setAttribute('d',shape);svg.append(path);return svg;
    };
    const icons={
      book:'M12 6c-3-2-6-3-9-2v15c3-1 6 0 9 2 3-2 6-3 9-2V4c-3-1-6 0-9 2zm0 0v15',
      clapper:'m3 9 17-4-1-4L2 5zm0 0v12h18V9zM6 4l4 3m2-4 4 3M8 14h8',
      language:'M3 6h11M8 3v3m4 0c-1 6-4 9-9 11m2-7c2 4 4 6 8 8m-1 3 5-11 5 11m-8-4h6',
      style:'M12 3c-5 0-9 4-9 9s4 9 9 9c2 0 3-1 2-3s0-3 2-3h2c2 0 3-1 3-3 0-5-4-9-9-9zM7 10h.1M10 7h.1M15 7h.1M18 10h.1',
      animeStory:'M3 5h18v14H3zM17 5v14M3 13h14m-13 5 4-4 4 4',
      country:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18z',
      setting:'M12 22s6-6 6-12a6 6 0 1 0-12 0c0 6 6 12 6 12zm0-14a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
      stickFigure:'M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm-7 7 7 1 7-1m-7 1v5m0 0-4 5m4-5 4 5',
      video:'M3 6h12v12H3zm12 4 6-4v12l-6-4',
      audio:'M9 4h6v11H9zM6 12v2a6 6 0 0 0 12 0v-2m-6 8v2m-3 0h6',
      backgroundLife:'M9 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM2 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2m1-15a3 3 0 0 1 0 6m2 3a4 4 0 0 1 3 4v2',
      castSize:'M8 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm-6 16v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2m4-15a2.5 2.5 0 1 1 0 5m-1 3h1a4 4 0 0 1 4 4v3',
      placeCount:'m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zm6-2v14m6-12v14',
      workflow:'M3 3h6v6H3zm12 12h6v6h-6zm-6-9h9v9m-12-6v9h9',
      sceneCount:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
      sceneDuration:'M12 6a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 0V2M9 2h6m-3 8v4l3 2m3-8 2-2',
      platforms:'M3 4h18v12H3zm5 17h8m-4-5v5',
      image:'M3 4h18v16H3zm0 12 5-5 4 4 3-3 6 6M15 9h.1',
    };
    const row=(control,key,kind='',unit='')=>{
      const text=String(control.textContent),cut=text.indexOf(' · ');
      const label=el('small',text.slice(0,cut),'fb-ss-label'),value=el('span',text.slice(cut+3),'fb-ss-value');
      const content=el('span',undefined,'fb-ss-row-content');
      if(unit&&answers[key])value.replaceChildren(el('strong',answers[key],'fb-ss-number'),el('small',unit,'fb-ss-unit'));
      content.append(label,value);
      control.setAttribute('aria-label',text);
      if(kind!=='fixed')control.setAttribute('data-setting',key);
      control.className='fb-ss-row'+(kind?' fb-ss-is-'+kind:'');
      control.replaceChildren(glyph(icons[key]||icons[key==='kitchenMode'?'video':'audio'],'fb-ss-row-icon'),content);
      if(kind==='switch')control.append(el('i',undefined,'fb-ss-switch'));
      else if(kind!=='fixed')control.append(glyph(kind==='cycle'?'M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4':'m9 6 6 6-6 6','fb-ss-chev'));
      return control;
    };
    const card=(title,subtitle,icon,rows)=>{
      const section=el('section',undefined,'fb-ss-card fb-ss-settings-section'),head=el('header',undefined,'fb-ss-settings-heading'),copy=el('div');
      copy.append(el('strong',title,'fb-ss-card-title'),el('small',subtitle));
      head.append(glyph(icons[icon],'fb-ss-section-icon'),copy);section.append(head,rows);return section;
    };
     
    const ingredients=answers.exportProfile==='Recurring assets + video',workflowLabel=ingredients?'Ingredients to Video':(answers.imageWorkflow||'Reference images first'),long=answers.seriesLength==='long';
    const hero=el('header',undefined,'fb-ss-hero'),quote=el('div',undefined,'fb-ss-topic'),editTopic=button('Edit',topic),pills=el('div',undefined,'fb-ss-pills');
    editTopic.className='fb-ss-mini';editTopic.setAttribute('aria-label','Edit the topic');quote.append(userText('p',answers.topic,'fb-ss-topic-text'),editTopic);
    const scenes=Number(answers.sceneCount),seconds=Number(answers.sceneDuration),total=Math.round(scenes*seconds);
    const scope=answers.seasonMode===true?' per episode':long?' per part':'';
    const estimate=scenes>0&&seconds>0&&Number.isFinite(total)?Math.floor(total/60)+'m '+String(total%60).padStart(2,'0')+'s':'';
    const pill=text=>pills.append(el('span',text,'fb-ss-pill'));
    if(estimate)pill(estimate+scope);
    if(scenes>0&&Number.isFinite(scenes))pill(scenes+' scenes'+scope);
    if(long&&!answers.seasonMode)pill(answers.partsTotal+' parts');
    hero.append(el('small',activeTemplate?.title||'Your template','fb-ss-eyebrow'),el('h3','Your video, ready to write'),quote,pills);
    if(long&&!answers.seasonMode)hero.append(el('small','Part 1 is written first; continue with the next part when it is finished.','fb-ss-note'));
    wrap.append(hero);
    if(B.isDrama(answers.niche)){
      const book='M12 6c-2.4-2-5.5-2.6-9-2v14c3.5-.6 6.6 0 9 2 2.4-2 5.5-2.6 9-2V4c-3.5-.6-6.6 0-9 2zm0 0v14';
      const clapper='m3 9 17-4-1-4L2 5zm0 0v12h18V9zM6 4l4 3m2-4 4 3M8 14h8';
      const typeDisplay={
        '1':['Standalone','Single story','M3 5h18v14H3zM7 5v14m10-14v14M3 10h4m-4 4h4m10-4h4m-4 4h4'],
        '2':['Short Series','2 parts','m3 9 9-5 9 5-9 5zm0 5 9 5 9-5'],
        '3':['Series','3 parts','M3 5h18v14H3zm6 0v14m6-14v14'],
        'long-3':['Long Series','3 parts',book+'m-6-9 3 .5m4 0 3-.5'],
        'long-4':['Extended Series','4 parts','M3 4h4v15H3zm4 3h4v12H7zm4-3h4v15h-4zm4 2 4-1 3 13-4 1zM2 21h20'],
        season:['Full Season','10 episodes','M3 6h18v15H3zM8 3v5m8-5v5M3 11h18m-13 4h1m3 0h1m3 0h1m-9 3h1m3 0h1'],
      };
      const current=storyTypeOf(answers),choice=el('section',undefined,'fb-story-type fb-ss-card'),options=el('div',undefined,'fb-ss-types');
      const heading=el('header',undefined,'fb-ss-format-heading'),intro=el('div');
      intro.append(el('strong','Story format','fb-ss-card-title'),el('small','Choose how your story will unfold.'));
      heading.append(intro,glyph(clapper,'fb-ss-format-clapper'));choice.append(heading);
      for(const [value] of STORY_TYPES){
        const [name,detail,shape]=typeDisplay[value],label=name+' · '+detail,selected=current===value,key='format-'+value;
        const pick=button(label,async()=>{if(!setStoryType(value))return;await saveDraft();quickSummary();});
        const top=el('span',undefined,'fb-ss-type-top'),radio=el('span',undefined,'fb-ss-type-radio');
        radio.setAttribute('aria-hidden','true');
        if(selected)radio.append(glyph('m5 12 4 4 10-10',previousFormat&&previousFormat!==key?'fb-ss-type-check fb-ss-type-check-enter':'fb-ss-type-check'));
        top.append(glyph(shape,'fb-ss-type-icon'),radio);
        pick.className='fb-ss-type';pick.setAttribute('aria-label',label);pick.setAttribute('aria-pressed',String(selected));pick.setAttribute('data-setting',key);
        pick.replaceChildren(top,el('span',name,'fb-ss-type-name'),el('small',detail,'fb-ss-type-count'));
        if(proStoryType(value)&&!paidPro())pick.append(el('span','PRO','fb-pro-tag'));
        options.append(pick);
      }
      const format=typeDisplay[current],footer=el('div',undefined,'fb-ss-format-footer');
      if(format){footer.append(glyph('m5 12 4 4 10-10','fb-ss-format-tick'),el('span','Selected: '+format[0]+' · '+format[1]));}
      choice.append(options,footer);
      if(answers.seasonMode===true){const lengthRow=el('div',undefined,'fb-actions fb-episode-length');lengthRow.append(el('small','Episode length','fb-muted'));for(const [long,label] of [[false,'Normal episodes · 6–8 scenes'],[true,'Long episodes · 10–18 scenes']]){const pick=button(label,async()=>{setEpisodeLength(long);await saveDraft();quickSummary();});pick.setAttribute('aria-pressed',String((answers.seriesLength==='long')===long));pick.setAttribute('data-setting',long?'episode-long':'episode-normal');lengthRow.append(pick);}choice.append(lengthRow);const length=B.seasonLengthText(null,answers);if(length)choice.append(el('small','⏱ '+length,'fb-season-length'));if(answers.seriesLength==='long')choice.append(el('small','Long episodes are written in pieces like a long series part, so each one takes a few minutes longer to write.','fb-muted'));}
      wrap.append(choice);
    }
     
    if(Number(answers.niche)===70){answers.language='English';delete answers.customLanguage;}
    for(const [key,label] of [['language','Language'],['style','Visual style']])chips.append(row(button(label+' · '+(answers[key]||'Niche default'),()=>editAnswer(key)),key));
    if(B.isDrama(answers.niche))for(const [key,label] of [['castSize','Cast size'],['placeCount','Places']]){
      chips.append(row(button(label+' · '+(answers[key]??'Normal'),()=>editAnswer(key)),key));
    }
     
    if(Number(answers.niche)===61)chips.append(row(button('Story world · '+(answers.animeStory||'Auto'),()=>editAnswer('animeStory')),'animeStory'));    
    if(Number(answers.niche)===67)chips.append(row(button('Setting · '+(answers.counterSetting||'Counter'),()=>editAnswer('counterSetting')),'counterSetting'));
    if(B.isWorldDrama(answers.niche))chips.append(row(button('Country · '+(answers.dramaCountry==='Custom'?answers.customCountry||'Custom':answers.dramaCountry==='Auto (match the language)'||!answers.dramaCountry?'Auto · '+B.storyCulture({...answers,dramaCountry:'Auto (match the language)'}):answers.dramaCountry),()=>editAnswer('dramaCountry')),'dramaCountry'));
     
    if(Number(answers.niche)===60)chips.append(row(button('Stick figure · '+(answers.stickFigure||'Clothed cartoon'),async()=>{answers.stickFigure=answers.stickFigure==='Classic line'?'Clothed cartoon':'Classic line';await saveDraft();quickSummary();}),'stickFigure','cycle'));
    if(Number(answers.niche)===57)for(const [key,label] of [['kitchenMode','Video type'],['kitchenVoice','Presenter voice']])chips.append(row(button(label+' · '+answers[key],()=>editAnswer(key)),key));
    if(B.isDrama(answers.niche)){
      applySavedBackgroundLife(answers);
      const natural=answers.backgroundLife==='Natural',status=natural?'On · ambient people':'Off';
      const bgChip=button('Background life · '+status,async()=>{savedBackgroundLife=answers.backgroundLife=natural?'Off':'Natural';delete answers.requestId;if(typeof chrome!=='undefined'&&chrome.storage?.local)await chrome.storage.local.set({facelessBackgroundLife:savedBackgroundLife}).catch(()=>{});await saveDraft();quickSummary();});
      const description=el('small','Busy places have softly blurred people who can react silently to big moments. Private scenes stay quiet.','fb-ss-row-note');
      description.id='fb-ss-background-note';
      bgChip.setAttribute('aria-pressed',String(natural));bgChip.setAttribute('aria-describedby',description.id);
      row(bgChip,'backgroundLife','switch').append(description);chips.append(bgChip);
    }
    wrap.append(card('Story settings','Define your creative direction','book',chips));
     
     
     
    if(Number(answers.niche)===57)videoRows.append(row(el('div','Workflow · Reference images first'),'workflow','fixed'));else {const workflow=row(button('Workflow · '+workflowLabel,async()=>{if((answers.characterIds||[]).length&&!ingredients){answers.exportProfile='Recurring assets + video';answers.imageWorkflow='Reference images first';}else if(ingredients){answers.exportProfile='Scene image + video';answers.imageWorkflow='Reference images first';}else if(answers.imageWorkflow==='Direct scene frames'){answers.exportProfile='Recurring assets + video';answers.imageWorkflow='Reference images first';}else{answers.exportProfile=answers.exportProfile==='Image prompts only'?answers.exportProfile:'Scene image + video';answers.imageWorkflow='Direct scene frames';}delete answers.requestId;await saveDraft();quickSummary();}),'workflow','cycle');if(ingredients)workflow.title='Uses character and location references as ingredients without generating scene images.';videoRows.append(workflow);}
    for(const [key,label,unit] of [['sceneCount','Scenes','scenes'],['sceneDuration','Scene length','sec']]){
      videoRows.append(row(button(label+' · '+(answers[key]?(key==='sceneDuration'?answers[key]+'s':answers[key]):'Niche default'),()=>editAnswer(key)),key,'number',unit));
    }
    if(estimate){
      const duration=el('div',undefined,'fb-ss-estimate');
      duration.append(el('span','Estimated video duration'+scope),el('strong',estimate));videoRows.append(duration);
    }
    if(narrationPilot&&narrationUsedUp&&B.narrationEligible?.(answers))videoRows.append(row(el('div','Audio · Original video audio (AI narration is used up this month)'),'audio','fixed'));
    if(narrationPilot&&B.narrationEligible?.(answers))checkNarration().then(changed=>{if(changed&&chips.isConnected)quickSummary();});
    if(narrationOn(answers))videoRows.append(row(button('Audio · '+(answers.narration==='AI narrator'?'AI narrator':'Original video audio'),async()=>{answers.narration=answers.narration==='AI narrator'?'Original video audio':'AI narrator';delete answers.requestId;await saveDraft();quickSummary();}),'audio','cycle'));
    const targets=B.generationTargets(target,settings);
    const pairs=[[targets.imagePlatform,'images','image'],[targets.videoPlatform,'videos','video']];
    const platformLabels=pairs.map(([id,what])=>(PLATFORM_NAMES[id]||id)+' '+what);
    const platforms=row(button('Generation platforms · '+platformLabels.join(' · '),()=>{rememberSetupEdit('platforms');platformEditor();}),'platforms','platforms');
    const value=el('span',undefined,'fb-ss-value fb-ss-platforms');
    for(const [index,[,,icon]] of pairs.entries()){
      const item=el('span',undefined,'fb-ss-platform');
      item.append(glyph(icons[icon],'fb-ss-chip-icon'),el('span',platformLabels[index]));value.append(item);
    }
    platforms.title=platformLabels.join(' · ');platforms.children[1].children[1].replaceWith(value);
    videoRows.append(platforms);wrap.append(card('Video production','Configure your generation pipeline','clapper',videoRows));
    wrap.append(castSetupButton());{const hooks=hookCard();if(hooks)wrap.append(hooks);}{const planner=seasonPlannerCard();if(planner)wrap.append(planner);}
     
    const actions=el('div',undefined,'fb-actions fb-ss-secondary'),edit=button('Edit topic',topic),custom=button('Customize everything',()=>{quick=false;step=0;wizard();});edit.className=custom.className='fb-vr-ghost';actions.append(edit,custom);
    const main=button(answers.topicMode==='Suggest five ideas'?'Suggest 5 topics':'Create video package',submit);main.className='fb-primary';
    const bar=el('div',undefined,'fb-ss-sticky');bar.append(el('small','Writes prompts first; generation starts only when you run it.','fb-ss-sticky-note'),main);
    wrap.append(actions,bar);body.append(wrap);
    restoreSetupView(view);
  }
   
   
   
  const STORY_VIDEO_PLATFORMS=['flow','gemini','grok','vids','higgsfield','muse','oxlabs'],platformIcon=x=>'assets/platforms/'+x+(x==='muse'||x==='vids'||x==='oxlabs'?'.svg':'.png');
  const PLATFORM_NAMES={flow:'Flow',gemini:'Gemini',chatgpt:'ChatGPT',grok:'Grok',vids:'Google Vids',higgsfield:'Higgsfield',muse:'Muse',oxlabs:'0xLabs Cloud'};
   
  const PILL_NAMES={...PLATFORM_NAMES,vids:'Vids',higgsfield:'Higgs',oxlabs:'0xLabs'};
   
  const storyHiggsModel=chosen=>chosen?.higgsModel??settings.higgsVideoModel??'';
  const storyHiggsQuality=chosen=>typeof higgsQualityPick==='function'?higgsQualityPick(storyHiggsModel(chosen),chosen?.higgsQuality??settings.higgsVideoQuality??''):'';
  function storyLengthCheck(platform,p,model,labsModel,higgsModel){const n=Number(p?.setup?.sceneDuration);
    if(platform==='higgsfield'){
      const info=typeof higgsModelInfo==='function'?higgsModelInfo(higgsModel||''):null,longest=Math.max(n||0,...(p?.project?.scenes||[]).map(s=>Number(s.durationSeconds)||0));
      if(info?.max&&longest>info.max)throw Error(info.name+' makes videos up to '+info.max+'s. This story has '+longest+'s scenes. Choose another Higgsfield model.');
    }
    if(platform==='oxlabs'){
      if(['happywan','happywan-prime'].includes(labsModel))return;
      if(![8,10].includes(n)||(['mixed','flex'].includes(p.setup.sceneLengths)&&p.project?.scenes.some(s=>s.durationSeconds!==n)))
        throw Error('Omni on 0xLabs needs uniform 8s or 10s scenes. Choose HappyWan for mixed lengths or 15s, 20s and 30s scenes.');
    }
    if(n>15&&platform!=='higgsfield'&&platform!=='muse')throw Error('This story uses '+n+'s scenes. Scenes longer than 15 seconds need Higgsfield or Muse, or HappyWan on 0xLabs.');
    if(platform==='vids'&&!(Number.isInteger(n)&&n>=3&&n<=15))throw Error('Google Vids makes 3–15 second videos. This story uses '+n+'s scenes.');
    if(n===15&&platform==='gemini')throw Error('This story uses 15s scenes. Choose Flow with Omni 1.2 Flash, Grok, Google Vids, Higgsfield, Muse or HappyWan on 0xLabs.');
    if(n===15&&platform==='flow'&&B.currentFlowModel(model||'')!=='Omni 1.2 Flash')throw Error('This story uses 15s scenes. In Flow choose Omni 1.2 Flash, or pick Grok, Google Vids, Higgsfield, Muse or HappyWan on 0xLabs.');}
  async function storyVideoAccess(platform){
    if(platform==='muse'&&typeof ensureMuseAccess==='function'&&!await ensureMuseAccess())throw Error('Allow Muse access before choosing Muse.');
    if(platform==='higgsfield'&&typeof ensureHiggsAccess==='function'&&!await ensureHiggsAccess())throw Error('Allow Higgsfield access before choosing Higgsfield.');}
  function labsPicker(parent,chosen,save){
    const panel=el('div',undefined,'fb-labs-picker');
    panel.style.cssText='width:100%;min-width:0';
    function field(key,title,options){
      const label=el('label',title),select=el('select');
      select.setAttribute('aria-label',title);
      for(const [value,name] of options)select.append(new Option(name,value));
      select.disabled=running;
      select.onchange=async()=>{
        try{await save({videoPlatform:'oxlabs',[key]:select.value});}
        catch(e){error(e);}
        paint();
      };
      label.append(select);panel.append(label);return select;
    }
    const model=field('oxlabsModel','Video model',[['','Choose a model'],['omni','Omni 1.2 Flash'],['happywan','HappyWan'],['happywan-prime','HappyWan Prime']]);
    model.options[0].disabled=true;
    const quality=field('oxlabsQuality','Quality',['480p','720p','1080p'].map(q=>[q,q]));
    panel.append(el('small','Omni supports 8s or 10s scenes. HappyWan uses your HappyWan balance and makes scenes under 8s at 8s.','fb-muted'));
    parent.append(panel);
    function paint(preview=false){
      panel.hidden=!preview&&chosen.videoPlatform!=='oxlabs';
      model.value=preview?'':chosen.oxlabsModel||'omni';
      for(const o of quality.options){const rate=globalThis.OxLabsEngine?.ratePerSecond?.(model.value,o.value);o.textContent=o.value+(rate?' · $'+rate.toFixed(2)+'/s':'');}
      quality.value=chosen.oxlabsQuality||'480p';
      quality.parentElement.hidden=!model.value||model.value==='omni';
      quality.parentElement.style.display=quality.parentElement.hidden?'none':'';
    }
    paint();return paint;
  }
  function higgsPicker(parent,chosen,save){
    const label=el('label','Higgsfield model','fb-higgs-picker'),select=el('select');label.style.cssText='width:100%;min-width:0';
    select.setAttribute('aria-label','Higgsfield video model');select.append(new Option('Keep the model chosen on Higgsfield',''));
    for(const [slug,name,max] of typeof HIGGS_VIDEO_MODELS==='undefined'?[]:HIGGS_VIDEO_MODELS)select.append(new Option(name+' · up to '+max+'s',slug));
    select.disabled=running;label.append(select);
    const qualityLabel=el('label','Video quality','fb-higgs-picker'),quality=el('select');qualityLabel.style.cssText='width:100%;min-width:0';
    quality.setAttribute('aria-label','Higgsfield video quality');quality.disabled=running;qualityLabel.append(quality);parent.append(label,qualityLabel);
    function paint(){
      for(const x of [label,qualityLabel]){x.hidden=chosen.videoPlatform!=='higgsfield';x.style.display=x.hidden?'none':'';}
      if(typeof higgsFillQualities==='function')higgsFillQualities(quality,storyHiggsModel(chosen),storyHiggsQuality(chosen));
      const value=storyHiggsModel(chosen);if(value&&!Array.from(select.options).some(x=>x.value===value))select.append(new Option(value,value));select.value=value;
    }
    select.onchange=async()=>{try{await save({videoPlatform:'higgsfield',higgsModel:select.value});}catch(e){error(e);}paint();};
    quality.onchange=async()=>{try{await save({videoPlatform:'higgsfield',higgsQuality:quality.value});}catch(e){error(e);}paint();};
    paint();return paint;
  }
  function quickPlatforms(p,images,videos,onChange){
    const chosen=B.generationTargets(p.target,settings),box=el('div',undefined,'fb-quick-platforms');box.setAttribute('aria-label','Generation platforms');
    const names=PLATFORM_NAMES;
    const save=async change=>{
      if(running)throw Error('Stop generation before changing platforms.');
      const picked={...chosen,...change};
      if(change.videoPlatform==='grok'&&typeof ensureGrokAccess==='function'&&!await ensureGrokAccess())throw Error('Allow Grok access before choosing Grok.');
      await storyVideoAccess(change.videoPlatform);
      if('videoPlatform' in change||'model' in change){
        try{storyLengthCheck(picked.videoPlatform,p,picked.model,picked.oxlabsModel,storyHiggsModel(picked));}
        catch(e){
           
          if(change.videoPlatform==='oxlabs'&&!change.oxlabsModel){paintLabs(true);modelPick.hidden=true;}
          throw e;
        }
      }
      const duration=Number(p.setup?.sceneDuration);
      if(picked.videoPlatform==='flow'&&/^veo/i.test(picked.model||'')&&duration!==8)throw Error('This story uses '+duration+'s scenes. Select Flow Omni, Gemini or Grok; Veo needs 8s scenes.');
      p.target=B.generationTargets(picked,settings);Object.assign(chosen,p.target);await store('put',p);paint();onChange?.();
    };
    let modelPick=null,paintLabs,paintHiggs;const paint=()=>{paintLabs?.();paintHiggs?.();for(const b of box.querySelectorAll('button[data-key]'))b.setAttribute('aria-pressed',String(chosen[b.dataset.key]===b.dataset.platform));for(const b of box.querySelectorAll('button[data-shape]'))b.setAttribute('aria-pressed',String((b.dataset.shape==='16:9')===!!globalThis.StoryShape?.isLandscape(p)));if(modelPick)modelPick.hidden=chosen.videoPlatform!=='flow';};
     
    const saveShape=async value=>{
      if((value==='16:9')===!!globalThis.StoryShape?.isLandscape(p))return;
      if(running)throw Error('Stop generation before changing the shape.');
      if(value==='16:9'){p.aspect='16:9';if(p.sceneImageMode==='sheets')p.sceneImageMode='single';}else delete p.aspect;
      await store('put',p);body.classList.toggle('fb-wide',!!globalThis.StoryShape?.isLandscape(p));paint();onChange?.();
      message.textContent=Object.keys(p.media||{}).length?'Pictures and videos already made keep their shape. Use Redo to make them again in the new shape.':'';
    };
    const rows=[];if(images)rows.push(['imagePlatform','Images',['gemini','chatgpt','flow','grok','oxlabs']]);if(videos)rows.push(['videoPlatform','Videos',STORY_VIDEO_PLATFORMS]);
    for(const [key,label,platforms] of rows){
      const row=el('div',undefined,'fb-quick-row'),group=el('div',undefined,'fb-quick-pills');row.append(el('span',label,'fb-quick-label'),group);group.setAttribute('role','group');group.setAttribute('aria-label',label+' platform');
      for(const platform of platforms){const pick=button('',()=>chosen[key]===platform?paint():save({[key]:platform}));pick.dataset.key=key;pick.dataset.platform=platform;const icon=el('img');icon.src=platformIcon(platform);icon.alt='';pick.append(icon,el('span',PILL_NAMES[platform]));pick.title=names[platform];pick.disabled=running;group.append(pick);}
      if(key==='videoPlatform'){
        const model=el('select');model.setAttribute('aria-label','Flow video model');for(const name of B.flowVideoModels())model.append(new Option(B.flowModelLabel(name),name));
        if(chosen.model&&!Array.from(model.options).some(x=>x.value===chosen.model))model.append(new Option(chosen.model,chosen.model));
        model.value=chosen.model||B.currentFlowModel('Omni 1.1 Flash');model.disabled=running;
        model.onchange=()=>save({model:model.value}).catch(e=>{model.value=chosen.model||B.currentFlowModel('Omni 1.1 Flash');error(e);});modelPick=model;group.append(model);
        paintLabs=labsPicker(group,chosen,save);paintHiggs=higgsPicker(group,chosen,save);
      }
      box.append(row);
    }
    {const row=el('div',undefined,'fb-quick-row'),group=el('div',undefined,'fb-quick-pills');row.append(el('span','Shape','fb-quick-label'),group);group.setAttribute('role','group');group.setAttribute('aria-label','Picture and video shape');
      for(const [value,label] of [['9:16','Vertical 9:16'],['16:9','Wide 16:9']]){const pick=button(label,()=>saveShape(value));pick.dataset.shape=value;pick.disabled=running;group.append(pick);}
      box.append(row);}
    paint();return box;
  }
  function platformEditor(p=null){
    if(running)throw Error('Finish or stop generation before changing platforms.');
    clear();body.append(el('h3','Generation platforms'));const chosen=B.generationTargets(p?p.target:target,settings),panel=el('div',undefined,'fb-platform-panel');
    const models=el('label','Flow video model'),model=el('select');for(const name of B.flowVideoModels())model.append(new Option(B.flowModelLabel(name),name));if(chosen.model&&!Array.from(model.options).some(x=>x.value===chosen.model))model.append(new Option(chosen.model,chosen.model));model.value=chosen.model||B.currentFlowModel('Omni 1.1 Flash');models.append(model);
    const labs=el('div'),paintLabs=labsPicker(labs,chosen,change=>Object.assign(chosen,change)),paintHiggs=higgsPicker(labs,chosen,change=>Object.assign(chosen,change));
    for(const [key,label,platforms] of [['imagePlatform','Images',['gemini','chatgpt','flow','grok','oxlabs']],['videoPlatform','Videos',STORY_VIDEO_PLATFORMS]]){
      const row=el('div',undefined,'fb-platform-row'),group=el('div',undefined,'fb-platform-options');row.append(el('strong',label),group);group.setAttribute('role','group');group.setAttribute('aria-label',label+' platform');
      for(const platform of platforms){const pick=button('',()=>{chosen[key]=platform;paintLabs();paintHiggs();for(const b of group.children)b.setAttribute('aria-pressed',String(b===pick));models.hidden=chosen.videoPlatform!=='flow';});const icon=el('img');icon.src=platformIcon(platform);icon.alt='';pick.append(icon,el('span',PILL_NAMES[platform]));pick.title=PLATFORM_NAMES[platform];pick.setAttribute('aria-pressed',String(chosen[key]===platform));group.append(pick);}panel.append(row);
    }
    models.hidden=chosen.videoPlatform!=='flow';panel.append(models,labs);const hint=el('small','Images and videos use separate platforms. Your saved story and images stay unchanged.','fb-muted');panel.append(hint);body.append(panel);
    const actions=el('div',undefined,'fb-actions');actions.append(button('Cancel',()=>p?openProject(p):quickSummary()),button('Save platforms',async()=>{if(running)throw Error('Stop generation before changing platforms.');if(chosen.videoPlatform==='grok'&&typeof ensureGrokAccess==='function'&&!await ensureGrokAccess())throw Error('Allow Grok access before saving this platform.');await storyVideoAccess(chosen.videoPlatform);chosen.model=model.value;const duration=Number((p?p.setup:answers).sceneDuration);storyLengthCheck(chosen.videoPlatform,p||{setup:{sceneDuration:duration}},chosen.model,chosen.oxlabsModel,storyHiggsModel(chosen));if(chosen.videoPlatform==='flow'&&/^veo/i.test(chosen.model)&&duration!==8)throw Error('This story uses '+duration+'s scenes. Select Flow Omni, Gemini or Grok; Veo needs 8s scenes.');if(p){p.target=B.generationTargets(chosen,settings);await store('put',p);await openProject(p);}else{target=B.generationTargets(chosen,settings);delete answers.requestId;await saveDraft();quickSummary();}}));body.append(actions);
  }
   
  const languageChoices=(niche,current)=>{const list=B.languagesFor(niche);if(Number(niche)===70)return list;return current&&!list.includes(current)&&B.LANGUAGES.includes(current)?[...list,current]:list;};
  function wizard(){
    if(Number(answers.niche)===67&&!answers.counterSetting)answers.counterSetting='Counter';
    if(Number(answers.niche)===70){answers.language='English';delete answers.customLanguage;}
    if(Number(answers.niche)===56)return ugcSetup();
    clear();const steps=B.steps(answers),s=steps[step];if(!s)return reviewSetup();
    body.append(el('small',quick?'A detail for '+(activeTemplate?.title||'your template'):`Guided setup · ${step+1} of ${steps.length}`),el('h3',s.label));
    let input;
    if(s.type==='text'){input=el('textarea');input.rows=6;input.maxLength=24000;input.placeholder='Enter your answer…';}
    else {input=el('select');input.append(new Option('Choose…',''));for(const option of s.type==='niche'?catalog.map(n=>[n.name,String(n.id)]):s.key==='partsTotal'?STORY_TYPES.map(([value,label])=>[label+(proStoryType(value)&&!paidPro()?' (Pro)':''),value]):s.key==='language'?languageChoices(answers.niche,answers.language).map(x=>[x,x]):s.options.map(x=>[x,x]))input.append(new Option(...option));}
    input.value=s.key==='partsTotal'?storyTypeOf(answers):answers[s.key]||s.defaultValue||(s.key==='topic'&&answers.topicMode==='Suggest five ideas'?'Suggest five beginner-friendly ideas for this niche.':'');input.setAttribute('aria-label',s.label);body.append(input);
    if(s.type==='niche')input.addEventListener('change',()=>{if(Number(input.value)===67)answers.counterSetting='Auto';if(Number(input.value)===70){answers.language='English';delete answers.customLanguage;}});
    if(s.key==='counterSetting')body.append(el('p','Auto chooses one setting to suit your topic. The whole story stays in that setting.','fb-muted'));
     
    if(s.key==='dramaCountry'){const note=el('p','','fb-muted'),show=()=>{const language=B.countryLanguage(input.value);note.textContent=language?'The language switches to '+language+'. You can still change it after with the Language button.':input.value==='Custom'?'Type the country next. The language stays '+(answers.language==='Custom'?answers.customLanguage||'Custom':answers.language)+'; change it with the Language button.':'Auto: the story is set in the main country of the language you chose.';};input.addEventListener('change',show);show();body.append(note);}
    if(s.key==='format')body.append(el('p','Hands-only works well for processes. Use B-roll for explainers, a host for character niches, or cinematic story for narratives.','fb-muted'));
    const actions=el('div',undefined,'fb-actions');actions.append(button('Back',async()=>{if(quick&&setupEditView?.draft===answers){step=steps.length;return quickSummary();}if(s.key!=='partsTotal')answers[s.key]=input.value;if(step>0){step--;await saveDraft();wizard();}else home();}),button(quick&&setupEditView?.draft===answers?'Save':'Continue',async()=>{if(!input.value.trim())throw Error('Choose an answer to continue.');if(s.key==='niche'&&!allowStoryNiche(input.value))return;
       
      if(s.key==='partsTotal'){if(storyTypeOf(answers)!==input.value&&!setStoryType(input.value))return;}
      else{const changed=answers[s.key]!==input.value.trim();if(changed){delete answers.requestId;if(['castSize','placeCount'].includes(s.key)&&input.value.trim()!==(answers[s.key]??s.defaultValue)){delete answers.seasonPlan;delete answers.seasonPlanTopic;delete answers.seasonPlanId;}if(s.key==='topicMode')delete answers.topic;if(s.key==='dramaCountry'&&B.countryLanguage(input.value.trim()))answers.language=B.countryLanguage(input.value.trim());}answers[s.key]=input.value.trim();if(s.key==='niche'&&changed)applySavedBackgroundLife(answers);}const remaining=B.steps(answers);step++;while(quick&&step<remaining.length){const field=remaining[step],value=answers[field.key]??field.defaultValue;if(!value||(field.options&&!field.options.includes(value)))break;step++;}await saveDraft();wizard();}));body.append(actions);input.focus();
  }
  function reviewSetup(){
    if(quick)return quickSummary();
    clear();body.append(el('h3','Ready to write your video?'));
    for(const s of B.steps(answers)){const row=el('div',undefined,'fb-card');row.append(el('small',s.label),el('p',s.key==='niche'?catalog.find(n=>String(n.id)===answers.niche)?.name:answers[s.key]),button('Edit',()=>{step=B.steps(answers).findIndex(x=>x.key===s.key);wizard();}));body.append(row);}
    body.append(castSetupButton());{const hooks=hookCard();if(hooks)body.append(hooks);}{const planner=seasonPlannerCard();if(planner)body.append(planner);}body.append(el('p','Creates prompts only. Image and video generation starts when you load and run a queue.','fb-muted'),button('Build scene prompts',submit));
  }
   
   
   
  function storyContext(text){return String(text||'').split('\nSuggest genuinely new stories')[0].split('\n').filter(l=>!/^(Image workflow: |OPENING HOOK chosen by the user: |Use these recurring character names for the suggested ideas: )/.test(l)).join('\n').trim();}
  async function submit(){if(busy||!allowStoryNiche(answers.niche))return;if(!narrationOn(answers))delete answers.narration;applySavedBackgroundLife(answers);if(firstProjectDraft)await window.FirstProject.authorize(firstProjectDraft.owner);const nonSeasonDraft=answers.seasonMode===true&&B.isDrama(answers.niche)&&(answers.topicMode==='Suggest five ideas'||answers.topicMode==='Existing script');let setup=B.validateSetup(nonSeasonDraft?seasonDraftServerSetup(answers):answers),seasonPlanFields=null;const productImage=answers.ugcProductImage;
    const seasonDraftFields=answers.seasonMode===true&&setup.topicMode==='Suggest five ideas'?{seasonDraft:{seasonMode:true,...(answers.seriesLength==='long'?{seriesLength:'long'}:{}),sceneCount:String(answers.sceneCount||setup.sceneCount)}}:null;
    const seasonRun=answers.seasonMode===true&&B.isDrama(setup.niche)&&setup.topicMode!=='Suggest five ideas'&&setup.topicMode!=='Existing script';
    if(seasonRun&&!paidPro()){if(typeof showUpgradePopup==='function'&&typeof UPGRADE_POPUPS!=='undefined')showUpgradePopup(UPGRADE_POPUPS.series);else throw Error('10-episode season is part of paid Pro.');return;}
    if(seasonRun&&!(answers.seasonPlan&&answers.seasonPlanTopic===answers.topic)){busy=true;message.textContent='Planning your 10-episode season…';try{await planSeasonForAnswers();}finally{busy=false;}setup=B.validateSetup(answers);}
    if(seasonRun&&answers.seasonPlan&&answers.seasonPlanTopic===answers.topic){setup=B.applySeasonEpisodeToSetup(setup,answers.seasonPlan,1);seasonPlanFields={seasonPlan:structuredClone(answers.seasonPlan),seasonPlanId:answers.seasonPlanId||crypto.randomUUID()};}if(setup.topicMode!=='Suggest five ideas')setup.presetContext=storyContext(setup.presetContext);if(Number(setup.niche)===56){const U=await import('./lib/ugc-product.mjs');U.validateProductImage(answers.ugcProductImage?.blob);}
    if(setup.topicMode==='Suggest five ideas'){
      const history=await ideaHistory(),projects=await store('getAll');
      const previous=avoidIdeas([...projects.flatMap(x=>x.topics||[x.setup?.topic||'']),...history.flatMap(x=>x.topics||[])]);
      setup.presetContext=[(setup.presetContext||'').slice(0,500),'Suggest genuinely new stories. Avoid these previously received ideas, including paraphrases or the same plot with renamed characters: '+previous].join('\n').slice(0,1500);
    }
    {const hook=answers.openingHook,line=typeof hook==='string'?hook:hook?.line,action=typeof hook==='object'?hook?.action:'';
     if(line&&answers.hookTopic===answers.topic&&setup.topicMode!=='Suggest five ideas')setup.presetContext=[setup.presetContext||'','OPENING HOOK chosen by the user: '+(action?'Scene 1 opens on this visible action: '+action+' (in a niche with a required silent opening, this action is that silent opening). Then ':'')+'the first spoken line of Scene 1 is exactly "'+line+'"'+(action?'':' (after any required silent opening)')+'. Build the story to follow from it.'].filter(Boolean).join('\n');}
    const castIds=Number(setup.niche)===56&&setup.format!=='Character host and B-roll'?[]:answers.characterIds||[];if(castIds.length)setup.imageWorkflow='Reference images first';
    if(setup.imageWorkflow)setup.presetContext=[setup.presetContext||'',setup.imageWorkflow==='Direct scene frames'&&setup.exportProfile!=='Recurring assets + video'?'Image workflow: direct scene frames. Return no reusable assets and no scene references. Describe all subjects and settings fully inside each scene image prompt.':'Image workflow: reference images first. Include only assets actually needed for recurring visual identity; omit unused references.'].filter(Boolean).join('\n');
    const C=await import('./lib/character-library.mjs'),libraryCast=await C.castSnapshot(Number(setup.niche)===70?castIds.slice(0,1):castIds),libraryBaseContext=setup.presetContext||'';
    if(Number(setup.niche)===56&&libraryCast.length)setup.ugcPresenter=('The presenter is the saved character '+libraryCast[0].name+': keep their face, age, hair and skin exactly as in the saved reference picture; ugcPresenterLook only chooses the outfit colours. '+(setup.ugcPresenter||'')).trim().slice(0,1500);
    if(libraryCast.length){setup.imageWorkflow='Reference images first';setup.presetContext=setup.topicMode==='Suggest five ideas'?[libraryBaseContext,'Use these recurring character names for the suggested ideas: '+libraryCast.map(c=>c.name).join(', ')].filter(Boolean).join('\n'):C.castContext(libraryBaseContext,libraryCast,answers.characterWardrobe||'saved');B.validateSetup(setup);}
    if(libraryCast.length){const key=JSON.stringify([answers.characterWardrobe||'saved',...libraryCast.map(c=>[c.id,c.updatedAt,c.image.sha256])]);if(answers.characterSnapshotKey!==key){delete answers.requestId;answers.characterSnapshotKey=key;}}
    busy=true;message.textContent='Sending your setup…';
    try{const guided=firstProjectDraft?{...firstProjectDraft}:null;const requestId=answers.requestId ||= crypto.randomUUID();await saveDraft();const j=await request('/builder/jobs',{setup,requestId,templateId:activeTemplate?.id,kind:setup.topicMode==='Suggest five ideas'?'topics':'project'});selected={...j,setup,requestId,target,templateId:activeTemplate?.id,templateVersion:activeTemplate?.version,libraryCast,libraryBaseContext,libraryWardrobe:answers.characterWardrobe||'saved',libraryCastReview:libraryCast.length>0,...(seasonPlanFields||{}),...(seasonDraftFields||{}),...(guided?{firstProjectOwner:guided.owner,firstProjectSession:guided.session}:{}),media:Number(setup.niche)===56?{asset_001:productImage}:{}};if(Number(setup.niche)===56&&j.project){selected.project=B.validateProject(j.project,setup);selected.state='prompts_ready';}await store('put',selected);firstProjectDraft=null;await store('delete','draft');await chrome.storage.local.set({facelessActiveProjectId:selected.id,facelessDismissedProjectId:''});scheduleBuildWatch();await showContinuation();await openProject(selected);}finally{busy=false;}}
  function buildProgress(p,now=Date.now()){
    if(p.project||p.topics)return 100;
    if(p.state!=='running')return 0;
    const elapsed=Math.max(0,now-(p.createdAt||now));
    return Math.min(95,Math.floor(5+90*(1-Math.exp(-elapsed/180000))));
  }
  function progressCard(p){
    const percent=buildProgress(p),ideas=p.kind==='topics'||p.setup?.topicMode==='Suggest five ideas';
    if(percent===100&&p.state!=='videos_finished'){
      const ready=el('div',undefined,'fb-package-ready'),icon=el('span',undefined,'fb-package-icon'),copy=el('div',undefined,'fb-package-copy');icon.setAttribute('aria-hidden','true');
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'19',height:'19',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(k,v);for(const d of ['M4 7l8-4 8 4v10l-8 4-8-4Z','M4 7l8 4 8-4','M12 11v10','M8 5l8 4']){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);svg.append(path);}icon.append(svg);
      copy.append(el('strong','Package ready'),el('small','Your prompts are prepared. Follow the next step below.'));ready.append(icon,copy,el('span','READY','fb-package-badge'));return ready;
    }
    const card=el('div',undefined,'fb-build-progress'),row=el('div',undefined,'fb-progress-label');
    row.append(el('strong',p.state==='videos_finished'?'✓ Videos complete':percent===100?'Package ready':p.state==='queued'?'Waiting to start':ideas?p.winnerCoach?'Finding three story ideas':'Finding five story ideas':'Creating your scenes'),el('span',percent+'%'));
    const track=el('div',undefined,'fb-progress-track'),fill=el('div',undefined,'fb-progress-fill');fill.style.width=percent+'%';
    track.setAttribute('role','progressbar');track.setAttribute('aria-label','Estimated build progress');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(percent));track.append(fill);
    card.append(row,track,el('small',p.state==='videos_finished'?'Your video generation is finished.':percent===100?'Your prompts are ready.':ideas?'Estimated progress · Generating ideas only, not a story.':'Estimated progress · AI writing time varies.'));return card;
  }
  async function openProject(p,{refreshOnly=false}={}){
    if(p.kind==='manual')return openManualProject(p,{refreshOnly});
    selected=p;clearTimeout(pollTimer);const revision=++projectRenderRevision;
    if(!refreshOnly){
      if(hasSeriesCast(p)){await rememberSeriesCast(p);if(revision!==projectRenderRevision)return;}
      if(p.libraryCast?.length){(await import('./lib/character-library-ui.mjs')).ensureCharacterStyles();if(revision!==projectRenderRevision)return;}
      if(p.project&&p.libraryCastReview){try{p=await autoApplySavedCast(p);}catch(e){p.libraryCastIssue='Your selected cast could not be applied: '+e.message;}if(revision!==projectRenderRevision)return;selected=p;}
      if(p.project){const normalized=B.healFlowTags(B.normalizeLegacySceneHeadings(p.project,p.setup));if(normalized!==p.project){p.project=normalized;await store('put',p);if(revision!==projectRenderRevision)return;}}
      if(p.reverseBatchId&&p.project){const shared=await shareReverseSheets(p);if(revision!==projectRenderRevision)return;if(shared)message.textContent='Using '+shared+' character sheet(s) already made in another part of this video story.';}
    }
    const parts=B.isDrama(p.setup?.niche)?seriesParts(await store('getAll'),p.parentProjectId||p.id):[];
    if(revision!==projectRenderRevision)return;
     
    body.replaceChildren();message.textContent='';body.classList.toggle('fb-wide',!!globalThis.StoryShape?.isLandscape(p));
     
    const nicheName=templates.find(t=>t.id===p.templateId)?.title||catalog.find(n=>n.id===Number(p.setup?.niche))?.name;
    const style=p.setup?.style==='Custom'?p.setup?.customStyle:p.setup?.style;
    if(nicheName){const tag=el('p',undefined,'fb-niche-tag');tag.append(el('span','Niche','fb-niche-label'),el('span',nicheName+(style?' · '+style:'')));body.append(tag);}
     
     
    const ideaStage=p.kind==='topics'||p.setup?.topicMode==='Suggest five ideas'||Boolean(p.topics);
    if(B.isDrama(p.setup?.niche)&&!ideaStage){const tabs=el('div',undefined,'fb-actions fb-part-tabs');
       
      if(Number(p.setup?.partsTotal||1)>1||parts.length>1)for(const part of parts){const b=button('Part '+(part.setup.partNumber||1),()=>openProject(part));b.setAttribute('aria-pressed',String(part.id===p.id));if(part.id===p.id)b.classList.add('fb-primary');tabs.append(b);}
      else tabs.append(el('span',p.setup?.seasonEpisode?'Episode '+p.setup.seasonEpisode.episode+' of '+p.setup.seasonEpisode.total:Number(p.setup?.season||1)>1?'Episode':'Standalone story','fb-standalone-tag'));
      if(Number(p.setup?.season||1)>1)tabs.prepend(el('span','Season '+p.setup.season,'fb-standalone-tag'));
      body.append(tabs);
    }
    if(p.topics){body.append(el('h3','Choose your video idea'));for(const topic of p.topics)body.append(button(topic,async()=>{if(busy)return;busy=true;try{const seasonDraft=p.seasonDraft?.seasonMode?{seasonMode:true,useSeasonPlan:true,partsTotal:'1',...(p.seasonDraft.seriesLength==='long'?{seriesLength:'long'}:{}),...(p.seasonDraft.sceneCount?{sceneCount:p.seasonDraft.sceneCount}:{})}:{};answers={...p.setup,...seasonDraft,presetContext:storyContext(p.libraryBaseContext??p.setup.presetContext),characterIds:(p.libraryCast||[]).map(c=>c.id),characterWardrobe:p.libraryWardrobe||'story',topicMode:'Existing topic',topic};target=p.target||null;activeTemplate=templates.find(t=>t.id===p.templateId)||null;quick=Boolean(activeTemplate);step=B.steps(answers).length;await saveChosenIdea(p.id);reviewSetup();}finally{busy=false;}}));body.append(button('Projects',home));return;}
    if(!p.project){const ideas=p.kind==='topics'||p.setup?.topicMode==='Suggest five ideas';body.append(el('h3',['failed','cancelled'].includes(p.state)?'Build '+p.state:ideas?p.winnerCoach?'Suggesting three story ideas':'Suggesting five story ideas':'Writing your scene package'));
      if(['queued','running'].includes(p.state))body.append(progressCard(p));else body.append(el('p',p.error||p.state));
      if(['failed','cancelled'].includes(p.state)){const actions=el('div',undefined,'fb-actions');actions.append(button('Try again',()=>retryBuild(p)),button('Delete this part',()=>deleteFailedPart(p)));body.append(actions);}
      body.append(button('Back to projects',home));
      if(['queued','running'].includes(p.state)){body.append(button(ideas?'Cancel suggestions':'Cancel build',async()=>{const j=await request('/builder/jobs/'+(p.jobId||p.id)+'/cancel',{});Object.assign(p,j,{id:p.id});await store('put',p);openProject(p);}));scheduleBuildWatch();}
      return;
    }
    body.append(userText('h3',p.project.title),el('p',`${p.project.scenes.length} ${p.project.scenes.length===1?'scene':'scenes'} · ${p.project.durationSeconds}s · ${p.state==='videos_finished'?'Completed':p.state.replaceAll('_',' ')}`,'fb-muted'));if(p.state!=='videos_finished')body.append(progressCard(p));
    const partAction=B.partAction(p.setup),partFinished=p.state==='videos_finished'||(p.setup.exportProfile==='Image prompts only'&&p.state==='images_reviewed'&&p.imagesReviewed);

    if(p.project.layoutReview?.remainingFindings?.length)body.append(el('p',p.project.layoutReview.warning+' Flagged scenes: '+[...new Set(p.project.layoutReview.remainingFindings.map(x=>x.sceneId))].join(', '),'fb-message'));
    if(p.libraryCastReview){const review=await castReviewCard(p);if(revision!==projectRenderRevision)return;body.append(review);}else if(p.libraryReferenceMode==='applied'){const confirmation=el('div',undefined,'cl-cast-confirmation');confirmation.append(el('strong',(p.libraryCast||[]).filter(c=>!p.libraryBindings||p.libraryBindings[c.id]).map(c=>c.name).join(', ')+' · in this story'),el('small',p.libraryWardrobe==='saved'?'Keep saved outfit':p.libraryWardrobe==='story'?'Outfits follow the scene · identity uses your saved references':'Identity uses your saved references'));if(p.libraryCastNote)confirmation.append(el('small',p.libraryCastNote));body.append(confirmation);}
    const missingAssets=p.project.assets.some(x=>(!p.media?.[x.id]||(p.redoIds||[]).includes(x.id))),missingScenes=p.setup.exportProfile!=='Recurring assets + video'&&p.project.scenes.some(x=>(!p.media?.[x.id]||(p.redoIds||[]).includes(x.id)));
    const imageOnly=p.setup.exportProfile==='Image prompts only';
    if(!imageOnly)body.append(button('↗ Open Story Workspace',()=>openStoryWorkspace(p)));
    if(p.state==='videos_finished'){const done=el('div',undefined,'fb-complete-panel'),icon=el('span','✓','fb-complete-icon'),copy=el('div',undefined,'fb-complete-copy');copy.append(el('strong','Videos complete'),el('small','All '+p.project.scenes.length+' clips generated · Project finished'));done.append(icon,copy,button('Open Control →',()=>dialog.close()));body.append(done);
      if(!p.imagesReviewed){const reviewCard=el('div',undefined,'fb-card');reviewCard.append(el('strong','Approve images to continue'));
        if(missingAssets||missingScenes){const loadMissing=button(missingAssets?'1 · Load reference images':'2 · Load scene images',()=>startFromProject(p,false,()=>loadImages(p,missingAssets?'assets':'scenes')));loadMissing.classList.add('fb-primary');loadMissing.disabled=running||p.libraryCastReview===true;reviewCard.append(el('small','Finish generating or uploading the missing images below, then approve to unlock the next part or episode.','fb-muted'),loadMissing);}
        else{const approveBtn=button('Approve images to continue',()=>approve(p));approveBtn.classList.add('fb-primary');approveBtn.disabled=running||p.libraryCastReview===true;reviewCard.append(el('small','All clips are finished, but image approval was reset. Approve your saved images to unlock the next part or episode.','fb-muted'),approveBtn);}
        body.append(reviewCard);}
    }else{
    const H=await import('./lib/story-helpers.mjs');if(revision!==projectRenderRevision)return;
    const next=el('div',undefined,'fb-card');next.append(el('strong','Next step'));
     
     
    let sheetRow=null;const accountSlot=el('div',undefined,'fb-account-slot'),onPlatform=()=>{paintEstimate();if(sheetRow)paintSheetRow();paintAccount();};
    if(missingAssets||missingScenes||p.imagesReviewed)next.append(quickPlatforms(p,true,!imageOnly,onPlatform));
     
    const estimate=el('small','','fb-muted fb-run-estimate');estimate.hidden=true;
    let estimateSavedIds;
    async function paintEstimate(){
      if(!estimate.parentNode)return;
      const doneIds=imageOnly?[]:await (estimateSavedIds ||= savedVideoIds(p));
      if(revision!==projectRenderRevision)return;
      const t=B.generationTargets(p.target,settings);
      estimate.textContent=H.estimateText(H.runEstimate(p,{sheets:p.sceneImageMode==='sheets'&&sheetsAvailable(p).ok,doneIds}),{...t,imagePlatform:missingAssets||missingScenes?t.imagePlatform:'',videoPlatform:t.videoPlatform,model:t.model,resolution:settings.videoGenerationResolution||'720p',oxlabsRate:globalThis.OxLabsEngine?.ratePerSecond?.(t.oxlabsModel,t.oxlabsQuality)});
      estimate.hidden=!estimate.textContent;
    }
    const action=missingAssets?['1 · Load reference images',()=>loadImages(p,'assets')]:missingScenes?['2 · Load scene images',()=>loadImages(p,'scenes')]:!p.imagesReviewed?['3 · Approve reviewed images',()=>approve(p)]:imageOnly?['4 · Save finished images',()=>exportImages(p)]:['4 · Load video prompts',()=>loadVideos(p)];
     
     
    if(missingScenes){
      if(typeof featureAllowance==='function'&&!(typeof usageState!=='undefined'&&usageState?.unlimited))await Promise.race([featureAllowance().catch(()=>null),new Promise(r=>setTimeout(r,1500))]);if(revision!==projectRenderRevision)return;
      sheetRow=el('div',undefined,'fb-sheet-choice');next.append(sheetRow);paintSheetRow();
    }
    function paintSheetRow(){
      const avail=sheetsAvailable(p),row=sheetRow,pick=document.createElement('select');row.replaceChildren();
      pick.innerHTML='<option value="single">One image per scene</option><option value="sheets">Storyboard sheets · 4 scenes per image · '+(avail.trial?avail.left+' free left this month':'Pro')+(avail.platform==='chatgpt'?' · slightly softer':'')+'</option>';
      pick.value=avail.ok&&p.sceneImageMode==='sheets'?'sheets':'single';pick.disabled=running||!avail.ok;pick.setAttribute('aria-label','Scene images');
      pick.onchange=async()=>{p.sceneImageMode=pick.value;if(pick.value==='sheets'){p.sheetTriedIds=[];p.sheetMisses={};p.sheetPlanEpoch=crypto.randomUUID();}await store('put',p);paintEstimate();};    
       
      const label=el('span','Scene images','fb-sheet-label');if(!avail.pro){const chip=button('PRO',()=>{if(typeof showUpgradePopup==='function'&&typeof UPGRADE_POPUPS!=='undefined')showUpgradePopup(UPGRADE_POPUPS.sheets);});chip.className='fb-pro-chip';chip.title='Storyboard sheets: unlimited with Pro';label.append(chip);row.onclick=e=>{if(pick.disabled&&!running&&e.target!==chip&&typeof showUpgradePopup==='function'&&typeof UPGRADE_POPUPS!=='undefined')showUpgradePopup(UPGRADE_POPUPS.sheets);};}else row.onclick=null;
      row.append(label,pick,el('small',!avail.flow?'Storyboard sheets need Flow or ChatGPT images.':avail.noCast?'ChatGPT storyboard sheets need known characters: create the story with "Reference images first", or use Flow.':avail.trial?(avail.left?'Free: '+avail.left+' of '+avail.limit+' storyboard sheets left this month (each sheet = 4 scenes, about 70% fewer image credits). Unlimited with Pro.':'This month\'s '+avail.limit+' free storyboard sheets are used. Unlimited with Pro.'):!avail.pro?'Pro: about 70% fewer image credits and more consistent characters.':avail.ok?'Sheets: about 70% fewer image credits. Scenes with 4+ people still get their own image.':'Not available for Ingredients projects.'));
    }
     
     
    function paintAccount(){const tg=B.generationTargets(p.target,settings),uses=new Set([...(missingAssets||missingScenes?[tg.imagePlatform]:[]),...(imageOnly?[]:[tg.videoPlatform])]);
      accountSlot.replaceChildren(...(uses.has('flow')&&window.manualAccountSwitch?.storyRow?[window.manualAccountSwitch.storyRow()]:[]),...(uses.has('gemini')&&window.geminiAccountSwitch?.storyRow?[window.geminiAccountSwitch.storyRow()]:[]),...(uses.has('vids')&&window.vidsAccountSwitch?.storyRow?[window.vidsAccountSwitch.storyRow()]:[]));}
    const startable=missingAssets||missingScenes||(p.imagesReviewed&&!imageOnly);
    if(startable){
      const stage=missingAssets?'1 · Reference images':missingScenes?'2 · Scene images':'4 · Videos';
      next.append(el('div',stage+(running?' · wait for the current run to finish':''),'fb-next-stage'));
      const row=el('div',undefined,'fb-start-choice'),auto=button('▶ Auto: run all steps',()=>startFromProject(p,true,action[1])),one=button('Run this step only',()=>startFromProject(p,false,action[1]));
      auto.classList.add('fb-primary');auto.title='Runs every remaining step by itself, straight through to the videos (no image review stop). Stops on any failure or a credit limit.';one.title='Runs only this step, so you can review the images before the videos.';
      auto.disabled=one.disabled=running||p.libraryCastReview===true;row.append(auto,one);next.append(row);
      next.append(estimate);paintEstimate();
       
      next.append(accountSlot);paintAccount();
    }else{
      const nextButton=button(...action);nextButton.classList.add('fb-primary');next.append(nextButton);
      if(!p.imagesReviewed&&!imageOnly){const go=button('Approve & generate videos',async()=>{await approve(p);await startFromProject(p,autoRun.on,()=>loadVideos(p));});go.disabled=running||p.libraryCastReview===true;next.append(go);}
      next.append(el('small',!p.imagesReviewed?'Review the images below before approving.':'Your images are ready to save.'));
    }
    body.append(next);
    }
    function viewerCommentFields(key,{required=false}={}){
      const draft=p[key+'Comment']&&typeof p[key+'Comment']==='object'?p[key+'Comment']:{};
      const box=el('div',undefined,'fb-comment-sequel'),label=el('span',required?'Answer a viewer comment':'Answer a viewer comment · optional','fb-comment-label');
      const input=el('textarea');input.rows=2;input.maxLength=B.MAX_VIEWER_COMMENT||300;input.value=draft.text||'';input.placeholder='Paste a viewer comment or question (Scene 1 opens with a comment card, no links)…';input.setAttribute('aria-label','Answer a viewer comment');input.className='fb-viewer-comment';
      const toggleRow=el('label',undefined,'fb-comment-author-toggle'),showName=el('input');showName.type='checkbox';showName.checked=draft.showAuthor===true;
      toggleRow.append(showName,el('span','Show commenter name on card'));
      const author=el('input');author.type='text';author.maxLength=B.MAX_VIEWER_AUTHOR||40;author.value=draft.author||'';author.placeholder='Display name (optional)';author.setAttribute('aria-label','Commenter display name');author.className='fb-viewer-author';author.hidden=!showName.checked;
      const save=async()=>{
        const next={text:input.value.trim().slice(0,B.MAX_VIEWER_COMMENT||300),author:author.value.replace(/^@+/,'').trim().slice(0,B.MAX_VIEWER_AUTHOR||40),showAuthor:showName.checked};
        const prev=JSON.stringify(p[key+'Comment']||null),stored=next.text||next.author||next.showAuthor?next:null;
        if(prev===JSON.stringify(stored))return;
        if(stored)p[key+'Comment']=stored;else delete p[key+'Comment'];
        delete p[key+'RequestId'];await store('put',p);
      };
      showName.onchange=()=>{author.hidden=!showName.checked;return save();};
      input.onchange=save;author.onchange=save;
      box.append(label,input,toggleRow,author);
      return {box,save};
    }
    if(partFinished&&partAction){
       
      const follow=el('div',undefined,'fb-follow-up fb-card'),part=Number(p.setup.partNumber||1),total=Number(p.setup.partsTotal||1),ending=(await import('./lib/story-helpers.mjs')).partEnding(p);
      follow.append(el('strong','Part '+part+(total>1?' of '+total:'')+' is finished'));if(ending)follow.append(el('p','Ends with: “'+ending+'”','fb-muted'));
       
      const notes=el('textarea');notes.rows=2;notes.maxLength=600;notes.value=p.nextPartNotes||'';notes.placeholder='Optional notes for Part '+(part+1)+': what viewers liked or skipped (e.g. "more of the mother-in-law", "faster start", "end with a twist")';notes.setAttribute('aria-label','Notes for the next part');notes.className='fb-next-notes';
      notes.onchange=async()=>{const value=notes.value.trim().slice(0,600);if(value===(p.nextPartNotes||''))return;p.nextPartNotes=value;delete p.nextPartRequestId;await store('put',p);};
      const commentBox=viewerCommentFields('nextPart');
      follow.append(notes,commentBox.box);
      const action=button(partAction.label,async()=>{await commentBox.save();await notes.onchange();return continuePart(p);});action.classList.add('fb-primary');follow.append(action);
      follow.append(el('small',partAction.hint||'Same characters and story; it continues from this ending.','fb-muted'));body.append(follow);}
     
     
    const midSeason=p.setup.seasonEpisode&&Number(p.setup.seasonEpisode.episode||0)<Number(p.setup.seasonEpisode.total||10);
    const seasonAction=!midSeason&&partFinished&&!partAction&&p.imagesReviewed?B.seasonAction(p.setup):null;
    const commentAction=!midSeason&&!seasonAction&&partFinished&&!partAction&&p.imagesReviewed?B.commentSequelAction?.(p.setup):null;
    if(seasonAction){
      const records=await store('getAll'),root=p.parentProjectId||p.id,nextSeason=records.filter(x=>x.previousSeasonRootId===root&&!x.parentProjectId).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))[0];
      const follow=el('div',undefined,'fb-follow-up fb-card fb-season-card'),ending=(await import('./lib/story-helpers.mjs')).partEnding(p);
      follow.append(el('strong',(Number(p.setup.season||1)>1?'Season '+p.setup.season+' is finished':'Your story is finished')));if(ending)follow.append(el('p','Ends with: “'+ending+'”','fb-muted'));
      if(nextSeason){
        const open=button('Open Season '+(nextSeason.setup?.season||seasonAction.season)+' →',async()=>{switchTab(dialog.id,$('builderTabBtn'));await openProject(nextSeason);});open.classList.add('fb-primary');follow.append(open);
      }else{
        follow.append(el('p','Keep it going: the same characters, outfits and places start a new chapter after this ending. Your approved images are reused.','fb-muted'));
        const long=B.isLong?B.isLong(p.setup):p.setup.seriesLength==='long',choices=long?(p.setup.seasonEpisode?[['3','3 parts'],['4','4 parts'],['1','1 episode'],['2','2 parts']]:[['3','3 parts'],['4','4 parts']]):[['1','1 episode'],['2','2 parts'],['3','3 parts']];
        const size=el('select');size.setAttribute('aria-label','Length of the next season');size.className='fb-season-size';for(const [value,label] of choices){const o=el('option',label);o.value=value;size.append(o);}
        size.value=choices.some(([v])=>v===String(p.nextSeasonParts||''))?String(p.nextSeasonParts):choices[0][0];
        size.onchange=async()=>{if(String(p.nextSeasonParts||'')===size.value)return;p.nextSeasonParts=size.value;delete p.nextSeasonRequestId;await store('put',p);};
        const sizeRow=el('label',undefined,'fb-season-size-row');sizeRow.append(el('span','Season '+seasonAction.season+' length'),size);follow.append(sizeRow);
        const notes=el('textarea');notes.rows=2;notes.maxLength=600;notes.value=p.nextSeasonNotes||'';notes.placeholder='Optional: what should happen next, or what viewers asked for (e.g. "Rosa opens her own shop", "the ex comes back")';notes.setAttribute('aria-label','Notes for the next season');notes.className='fb-next-notes';
        notes.onchange=async()=>{const value=notes.value.trim().slice(0,600);if(value===(p.nextSeasonNotes||''))return;p.nextSeasonNotes=value;delete p.nextSeasonRequestId;await store('put',p);};
        const commentBox=viewerCommentFields('nextSeason');
        follow.append(notes,commentBox.box);
        const action=button(seasonAction.label+(paidPro()?'':' · Pro'),async()=>{await commentBox.save();await notes.onchange();await size.onchange();return continueStory(p,{partsTotal:size.value});});action.classList.add('fb-primary');follow.append(action);
        follow.append(el('small','Pro · Same characters and looks, a new conflict that starts after this ending.','fb-muted'));
      }
      body.append(follow);}
    else if(commentAction){
      const records=await store('getAll'),root=p.parentProjectId||p.id,nextEpisode=records.filter(x=>x.previousSeasonRootId===root&&!x.parentProjectId).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))[0];
      const follow=el('div',undefined,'fb-follow-up fb-card fb-season-card');
      follow.append(el('strong','Continue the story · Answer a viewer comment'));
      if(nextEpisode){
        const open=button('Open follow-up episode →',async()=>{switchTab(dialog.id,$('builderTabBtn'));await openProject(nextEpisode);});open.classList.add('fb-primary');follow.append(open);
      }else{
        follow.append(el('p','Turn a real viewer question or comment into a follow-up video ("A viewer asked…"). Scene 1 opens with a comment card and keeps your voice and approved references.','fb-muted'));
        const commentBox=viewerCommentFields('nextSeason',{required:true});
        const notes=el('textarea');notes.rows=2;notes.maxLength=600;notes.value=p.nextSeasonNotes||'';notes.placeholder='Optional extra notes for this follow-up episode';notes.setAttribute('aria-label','Notes for the follow-up episode');notes.className='fb-next-notes';
        notes.onchange=async()=>{const value=notes.value.trim().slice(0,600);if(value===(p.nextSeasonNotes||''))return;p.nextSeasonNotes=value;delete p.nextSeasonRequestId;await store('put',p);};
        follow.append(commentBox.box,notes);
        const action=button(commentAction.label+(paidPro()?'':' · Pro'),async()=>{await commentBox.save();await notes.onchange();return continueStory(p,{partsTotal:'1'});});action.classList.add('fb-primary');follow.append(action);
        follow.append(el('small','Pro · Scene 1 shows the comment card and answers what the viewer asked.','fb-muted'));
      }
      body.append(follow);}
    {const planCard=await seasonPlanProjectCard(p,parts,partFinished&&!partAction&&p.imagesReviewed);if(revision!==projectRenderRevision)return;if(planCard)body.append(planCard);}
    if(partAction&&!partFinished&&p.imagesReviewed&&!imageOnly&&['images_reviewed','video_ready'].includes(p.state)){
      const external=el('div',undefined,'fb-card'),nextNumber=Number(p.setup.partNumber||1)+1;
       
      const notes=el('textarea');notes.rows=2;notes.maxLength=600;notes.value=p.nextPartNotes||'';notes.placeholder='Optional notes for Part '+nextNumber+': what viewers liked or skipped (e.g. "more of the mother-in-law", "faster start", "end with a twist")';notes.setAttribute('aria-label','Notes for the next part');notes.className='fb-next-notes';
      notes.onchange=async()=>{const value=notes.value.trim().slice(0,600);if(value===(p.nextPartNotes||''))return;p.nextPartNotes=value;delete p.nextPartRequestId;await store('put',p);};
      const commentBox=viewerCommentFields('nextPart');
      external.append(notes,commentBox.box,button('Videos finished elsewhere · Continue to Part '+nextNumber+' →',async()=>{await commentBox.save();await notes.onchange();return continuePart(p,{videosFinishedElsewhere:true});}),el('small','Use this if you generated this part’s videos in another browser profile or outside the extension.','fb-muted'));body.append(external);
    }
     
     
     
     
    let redoBar=null;
    if(p.setup.imageMode!=='Prompts only'){
      const sceneList=p.setup.exportProfile==='Recurring assets + video'?[]:p.project.scenes,pending=(p.redoIds||[]).length;
       
      const refsDone=p.project.assets.some(x=>p.media[x.id]),scenesDone=sceneList.some(x=>p.media[x.id]);
      const pill=(text,tip,fn)=>{const b=button('',fn),tag=el('span','Redo','fb-niche-label');b.className='fb-niche-tag fb-redo-pill';b.title=tip;b.append(tag,document.createTextNode(text));b.disabled=running;return b;};
      const mark=async(kind,list)=>{
        if(running)throw Error('Wait for the current run to finish.');
        if(!confirm('Make new '+(kind==='assets'?'reference':'scene')+' images for all '+list.length+'? Your current images stay until each new one is saved. This uses image credits.'+(kind==='assets'?' Scenes made with the old references will be marked to review or regenerate.':'')))return;
        const latest=(await store('getAll')).find(x=>x.id===p.id)||p;
        if(!latest.redoIds?.length)latest.redoPrevState=latest.state;
        latest.redoIds=[...new Set([...(latest.redoIds||[]),...list.map(x=>x.id)])];if(kind==='scenes')latest.sheetTriedIds=[];if(kind==='scenes')latest.sheetMisses={};
        latest.imagesReviewed=false;latest.state='prompts_ready';await store('put',latest);await openProject(latest);
      };
      if(refsDone||scenesDone||pending){
        redoBar=el('div',undefined,'fb-redo-bar');
        if(refsDone&&p.project.assets.some(x=>!isProductReference(p,x.id)))redoBar.append(pill('All reference images','Make a new version of every reference image. Current images stay until each new one is saved.',()=>mark('assets',p.project.assets.filter(x=>!isProductReference(p,x.id)))));
        if(scenesDone)redoBar.append(pill('All scene images','Make a new version of every scene image (one per scene or storyboard sheets). Current images stay until each new one is saved.',()=>mark('scenes',sceneList)));
        if(pending)redoBar.append(pill(pending+' marked · Cancel redo','Unmark them and keep the current images.',async()=>{
          if(running)throw Error('Wait for the current run to finish.');
          const latest=(await store('getAll')).find(x=>x.id===p.id)||p;latest.redoIds=[];
          if(latest.redoPrevState&&reviewImages(latest).every(x=>latest.media[x.id])){latest.state=latest.redoPrevState;latest.imagesReviewed=['images_reviewed','video_ready','videos_finished'].includes(latest.state);}
          delete latest.redoPrevState;await store('put',latest);await openProject(latest);
        }));
      }
    }
    const actions=el('div',undefined,'fb-actions');actions.append(button('All projects',()=>home('projects')));body.append(actions);
     
    const looks=B.restyleOptions?.(p.setup)||[];
    if(p.reverseBatchId&&p.reverseParts>1){const differ=Object.keys(B.reverseShared?.(p,await store('getAll'),{replace:true})||{}).length;
      if(differ){const use=button('👥 Use the characters from the other part ('+differ+')',async()=>{if(busy||running)throw Error('Finish the current action first.');const n=await shareReverseSheets(p,{replace:true});await openProject(p);message.textContent='This part now uses '+n+' character sheet(s) from the other part of this video story. Scene images made with the old sheets stay until you regenerate them.';});use.title='Replace this part\'s character sheets with the ones another part of this video story already made, so the people look the same in every part.';actions.append(use);}}
    if(looks.length){const lookCard=el('div',undefined,'fb-card fb-look-card'),row=el('div',undefined,'fb-actions');lookCard.hidden=true;
      lookCard.append(el('strong','Make this story in another look'),el('small','Makes a copy with the same story, lines and shots in the new look. This project stays as it is. The copy starts without pictures: all character sheets, scene images and videos are made again (uses Flow credits). Other parts copied to the same look reuse these character sheets.','cl-note'));
      for(const o of looks)row.append(button(o.label,async()=>{if(busy||running)throw Error('Finish the current action first.');
        const r=B.restyleProject(p.project,p.setup,o.value),now=Date.now();
        const copy={id:crypto.randomUUID(),kind:'project',state:'prompts_ready',origin:p.origin||'video-reverse',reverseBatchId:crypto.randomUUID(),reversePart:p.reversePart,reverseParts:p.reverseParts,createdAt:now,day:new Date(now).toISOString().slice(0,10),requestId:crypto.randomUUID(),setup:r.setup,project:r.project,media:{},imagesReviewed:false,restyledFrom:p.id,...(p.aspect?{aspect:p.aspect}:{}),...(p.target?{target:structuredClone(p.target)}:{}),...(p.templateId?{templateId:p.templateId}:{})};
        await store('put',copy);await openProject(copy);message.textContent='Made a '+r.label+' copy: '+r.project.title+'. Press Auto: run all steps to make its character sheets, scene images and videos.'+(r.missing?' '+r.missing+' prompt(s) had no style line, so the new look was added at their start.':'');}));
      lookCard.append(row);const toggle=button('🎨 Change look',()=>{lookCard.hidden=!lookCard.hidden;});toggle.disabled=running;toggle.setAttribute('aria-expanded','false');toggle.onclick=()=>{lookCard.hidden=!lookCard.hidden;toggle.setAttribute('aria-expanded',String(!lookCard.hidden));};actions.append(toggle);actions.after(lookCard);}
    const exports=el('details',undefined,'fb-card');exports.append(el('summary','Download prompts & images'));const exportActions=el('div',undefined,'fb-actions');exportActions.append(button('JSON project',()=>download(p)),button('Character / reference prompts',()=>exportText(p,'references')),button('Scene image prompts',()=>exportText(p,'scenes')),button('Video prompts',()=>exportText(p,'videos')),button('CSV prompts',()=>exportCsv(p)),button('Save images',()=>exportImages(p)));exports.append(exportActions);body.append(exports);if(redoBar)body.append(redoBar);
    for(const x of [...p.project.assets,...p.project.scenes]){const card=el('article',undefined,'fb-card fb-media-card'),visual=el('div',undefined,'fb-visual');visual.append(el('strong',x.id));card.append(visual);
      if(p.media[x.id]){const img=el('img');img.alt=x.id;img.src=URL.createObjectURL(p.media[x.id].blob);img.onload=()=>URL.revokeObjectURL(img.src);visual.append(img);}
      const upload=el('input');upload.type='file';upload.accept='image/png,image/jpeg,image/webp';upload.setAttribute('aria-label','Upload '+x.id);upload.disabled=running;
      upload.onchange=async()=>{try{if(running)throw Error('Wait for the current run to finish.');const f=upload.files[0];if(isProductReference(p,x.id)){const U=await import('./lib/ugc-product.mjs');U.validateProductImage(f);}if(!f||!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>20*1024*1024)throw Error('Choose a PNG, JPEG or WebP below 20MB.');await attach(p,x.id,f,f.type.split('/')[1]);await openProject(p);}catch(e){error(e);}};visual.append(upload);
      const regenerate=button(p.media[x.id]?'↻ Regenerate':'＋ Generate image',async()=>{if(busy)throw Error('Wait for the current Builder action.');busy=true;try{await mediaWrites;await startFromProject(p,false,()=>loadImages(p,x.id.startsWith('asset_')?'assets':'scenes',[x.id]));}finally{busy=false;}});regenerate.classList.add('fb-regenerate');regenerate.setAttribute('aria-label',(p.media[x.id]?'Regenerate ':'Generate ')+x.id);regenerate.disabled=running||isProductReference(p,x.id);if(isProductReference(p,x.id)){regenerate.textContent='Uploaded product · replace with Choose File';regenerate.title='Your original product is never regenerated.';}visual.append(regenerate);
      if(x.id.startsWith('asset_')&&!isProductReference(p,x.id)){const use=button('Use saved character',()=>useReferenceCharacter(p,x)),save=button('Save to Character Library',()=>saveReferenceCharacter(p,x));use.disabled=running;if(p.restyledFrom){use.disabled=true;use.title='Saved characters are in the original look; this copy makes its own';}save.disabled=!p.media[x.id]?.blob;visual.append(use,save);}
      if(p.staleSceneIds?.includes(x.id))visual.append(el('small','Reference changed · review or regenerate','fb-stale-image'));
      const editor=el('div',undefined,'fb-editors');card.append(editor);const fields={};
      for(const key of ['speech','caption','imagePrompt','videoPrompt'])if(key in x){const label=el('label',({speech:'Narration / dialogue',caption:'Caption',imagePrompt:'Image prompt',videoPrompt:'Video prompt'})[key]);const t=el('textarea');t.rows=key.endsWith('Prompt')?7:3;t.value=x[key];t.setAttribute('aria-label',x.id+' '+label.textContent);t.spellcheck=true;if(key!=='speech')t.disabled=running;fields[key]=t;t.onchange=async()=>{const before=x[key];try{if(running)throw Error('Wait for the current run to finish.');x[key]=t.value;B.validateProject(p.project,p.setup);p.imagesReviewed=false;p.state='prompts_ready';await store('put',p);message.textContent='Changes saved. Review images again before loading videos.';}catch(e){x[key]=before;t.value=before;error(e);}};label.append(t);editor.append(label);}
       
      if(fields.speech){const t=fields.speech,bar=el('div',undefined,'fb-actions fb-speech-actions');t.readOnly=true;t.onchange=null;
        const done=()=>{t.readOnly=true;edit.hidden=false;save.hidden=cancel.hidden=true;};
        const edit=button('✎ Edit',()=>{t.readOnly=false;edit.hidden=true;save.hidden=cancel.hidden=false;t.focus();});
        const cancel=button('Cancel',()=>{t.value=x.speech;done();});
        const save=button('Save',async()=>{const before={speech:x.speech,videoPrompt:x.videoPrompt};
          try{const r=B.speechEditPrompt(x,t.value);x.speech=t.value.trim();x.videoPrompt=r.videoPrompt;B.validateProject(p.project,p.setup);p.imagesReviewed=false;p.state='prompts_ready';await store('put',p);
            t.value=x.speech;if(fields.videoPrompt)fields.videoPrompt.value=x.videoPrompt;done();
            message.textContent=r.changed?'Narration saved and the spoken lines in the video prompt updated. Review images again before loading videos.':'Narration saved. This video prompt has no spoken lines, so it stays as it was.';}
          catch(e){Object.assign(x,before);t.value=before.speech;if(fields.videoPrompt)fields.videoPrompt.value=before.videoPrompt;error(e);}});
        save.hidden=cancel.hidden=true;edit.disabled=running;edit.setAttribute('aria-label','Edit '+x.id+' narration');save.setAttribute('aria-label','Save '+x.id+' narration');bar.append(edit,save,cancel);t.parentElement.after(bar);}
      body.append(card);
    }
  }
  async function retryBuild(p){
    if(busy)return;if(running)throw Error('Finish the current generation first.');if(!['failed','cancelled'].includes(p.state))throw Error('Only failed or cancelled builds can be retried.');busy=true;
    try{
      const requestId=p.retryRequestId||crypto.randomUUID();p.retryRequestId=requestId;await store('put',p);
      const j=await request('/builder/jobs',{setup:B.validateSetup(p.setup),kind:p.kind||'project',requestId,templateId:p.templateId,...(p.factoryRunId?{factoryRunId:p.factoryRunId}:{})});
      if(p.winnerCoach&&j.topics)await rememberIdeas(j,3);
      const replacement={...p,...j,id:p.id,jobId:j.id,requestId,createdAt:j.createdAt||Date.now(),media:p.media||{}};delete replacement.retryRequestId;delete replacement.error;delete replacement.project;delete replacement.topics;if(j.project){replacement.project=B.validateProject(j.project,p.setup);replacement.state='prompts_ready';}if(j.topics)replacement.topics=j.topics;
      if(p.winnerCoach&&j.error)replacement.error=j.error;
      await store('put',replacement);await chrome.storage.local.set({facelessActiveProjectId:p.id,facelessDismissedProjectId:''});scheduleBuildWatch();await showContinuation();switchTab(dialog.id,$('builderTabBtn'));await openProject(replacement);
    }finally{busy=false;}
  }
  async function deleteFailedPart(p){
    if(!p.parentProjectId)return deleteProject(p);
    if(!['failed','cancelled'].includes(p.state))throw Error('Only failed or cancelled parts can be removed here.');
    if(!confirm('Delete this failed part? Earlier parts and their approved images will stay saved.'))return;
    deletedProjects.add(p.id);await store('delete',p.id);
    const parent=(await store('getAll')).find(x=>x.id===p.parentProjectId);if(parent){delete parent.nextPartRequestId;await store('put',parent);}
    await chrome.storage.local.set({facelessActiveProjectId:parent?.id||'',facelessDismissedProjectId:''});await showContinuation();await home('projects');
  }
  function confirmContinuation(text,number,labels={}){
    return new Promise((resolve,reject)=>{
      const popup=el('dialog',undefined,'fb-limit-dialog'),actions=el('div',undefined,'fb-limit-actions');let accepted=false;
      const title=el('h3',labels.title||'Continue to Part '+number+'?');title.id='fb-continue-title';popup.setAttribute('aria-labelledby',title.id);
      const cancel=button('Cancel',()=>popup.close()),proceed=button(labels.action||'Write Part '+number,()=>{accepted=true;popup.close();});proceed.classList.add('fb-primary');
      actions.append(cancel,proceed);popup.append(title,el('p',text),actions);
      popup.addEventListener('close',()=>{popup.remove();resolve(accepted);},{once:true});
      document.body.append(popup);try{popup.showModal();cancel.focus();}catch(e){popup.remove();reject(e);}
    });
  }
  async function continuationCast(p,all,options={}){
    if(!hasSeriesCast(p))return {noCast:true};
    const C=await import('./lib/character-library.mjs'),state=C.seriesCastState(all,p);
    if(!state.cast.length&&!p.libraryCast?.length)return {noCast:true};
    const selectedIds=C.previousPartCast(state.cast,p);
    const choice=options.factory?{cast:C.pickPartCast(state.cast,selectedIds),seriesCast:state.cast}:await (await import('./lib/character-library-ui.mjs')).openSeriesCastPicker({cast:state.cast,selectedIds});
    if(!choice)return null;
    const base=p.libraryBaseContext??p.setup.presetContext??'',wardrobe=p.libraryWardrobe||'story';
    return {...choice,base,context:C.partCastContext(base,choice.cast,wardrobe),key:JSON.stringify([wardrobe,...choice.cast.map(c=>[c.id,c.image.sha256])])};
  }
  async function acceptContinuationCast(p,setup,choice,requestKey){
    if(choice.noCast)return {libraryCast:p.libraryCast||[],libraryBindings:p.libraryBindings||{},libraryWardrobe:p.libraryWardrobe||'story',libraryReferenceMode:p.libraryReferenceMode,libraryCastReview:false};
    setup.presetContext=choice.context;
    if(choice.cast.length)setup.imageWorkflow='Reference images first';
    B.validateSetup(setup);
    await rememberSeriesCast(p,choice.seriesCast,true);
    const previousKey=p[requestKey+'CastKey']||JSON.stringify([p.libraryWardrobe||'story',...(p.libraryCast||[]).map(c=>[c.id,c.image.sha256])]);
    if(previousKey!==choice.key)delete p[requestKey+'RequestId'];
    p[requestKey+'CastKey']=choice.key;
    return {libraryCast:choice.cast,libraryBaseContext:choice.base,libraryBindings:Object.fromEntries(Object.entries(p.libraryBindings||{}).filter(([id])=>choice.cast.some(c=>c.id===id))),libraryWardrobe:p.libraryWardrobe||'story',libraryReferenceMode:choice.cast.length?'pending':'skipped',libraryCastReview:choice.cast.length>0};
  }
  async function continuePart(p,options={}){
    if(busy)throw Error('Wait for the current Builder action to finish, then try Continue again.');if(running)throw Error('Finish the active generation first.');busy=true;
    try{await mediaWrites;const all=await store('getAll'),root=p.parentProjectId||p.id,parts=seriesParts(all,root);
      const number=Number(p.setup.partNumber||1)+1,existing=parts.find(x=>Number(x.setup.partNumber||1)===number);
       
      if(existing&&options.factory){if(['failed','cancelled'].includes(existing.state))throw Error('Part '+number+' could not be written: '+(existing.error||existing.state));return existing;}
      if(existing&&['failed','cancelled'].includes(existing.state)){busy=false;return await retryBuild(existing);}if(existing){switchTab(dialog.id,$('builderTabBtn'));return await openProject(existing);}
      const commentOption=options.viewerComment!==undefined?{viewerComment:options.viewerComment}:!options.factory&&p.nextPartComment?{viewerComment:p.nextPartComment}:{};
      const setup=B.nextPartSetup(p,parts.filter(x=>Number(x.setup.partNumber||1)<number),{...options,notes:options.factory?'':p.nextPartNotes,...commentOption});
      const choice=await continuationCast(p,all,options);if(!choice)return;
      const confirmation=options.videosFinishedElsewhere===true
        ? 'Confirm you finished Part '+(number-1)+' videos outside this extension. Write Part '+number+' using the saved story and approved references? This uses one Builder allowance. Local clips will not be marked as saved.'
        : ('Write Part '+number)+'? This uses one Builder allowance. Approved asset images will be reused.';
      if(!options.factory&&!await confirmContinuation(confirmation,number))return;
      const castFields=await acceptContinuationCast(p,setup,choice,'nextPart');
      const requestId=p.nextPartRequestId||crypto.randomUUID();p.nextPartRequestId=requestId;await store('put',p);
      const factoryFields=options.factoryRunId?{factoryRunId:options.factoryRunId}:{};
      const j=await request('/builder/jobs',{setup,kind:'project',requestId,templateId:p.templateId,...factoryFields});const inherited=Object.fromEntries(setup.continuation.assets.map(x=>[x.id,p.media[x.id]]));
      const child={...j,setup,parentProjectId:root,requestId,target:p.target,...factoryFields,...(p.sceneImageMode?{sceneImageMode:p.sceneImageMode}:{}),...(p.aspect?{aspect:p.aspect}:{}),templateId:p.templateId,templateVersion:p.templateVersion,...castFields,media:inherited,imagesReviewed:false};if(j.project){child.project=B.validateProject(j.project,setup);child.state='prompts_ready';}await store('put',child);if(options.factory)return child;await chrome.storage.local.set({facelessActiveProjectId:child.id,facelessDismissedProjectId:''});scheduleBuildWatch();await showContinuation();switchTab(dialog.id,$('builderTabBtn'));await openProject(child);
    }finally{busy=false;}
  }
   
  async function continueStory(p,options={}){
    if(busy)throw Error('Wait for the current Builder action to finish, then try again.');if(running)throw Error('Finish the active generation first.');
    if(!paidPro()){if(typeof showUpgradePopup==='function'&&typeof UPGRADE_POPUPS!=='undefined')showUpgradePopup(UPGRADE_POPUPS.series);else throw Error('Continue the story is part of paid Pro.');return;}
    busy=true;
    try{await mediaWrites;const all=await store('getAll'),root=p.parentProjectId||p.id,parts=seriesParts(all,root);
      const existing=all.filter(x=>x.previousSeasonRootId===root&&!x.parentProjectId).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))[0];
      if(existing&&['failed','cancelled'].includes(existing.state)){busy=false;return await retryBuild(existing);}if(existing){switchTab(dialog.id,$('builderTabBtn'));return await openProject(existing);}
      const commentOption=options.viewerComment!==undefined?{viewerComment:options.viewerComment}:p.nextSeasonComment?{viewerComment:p.nextSeasonComment}:{};
      const setup=B.nextSeasonSetup(p,parts,{partsTotal:options.partsTotal,notes:p.nextSeasonNotes,...commentOption});
      const choice=await continuationCast(p,all);if(!choice)return;
      const total=Number(setup.partsTotal||1),drama=B.isDrama(setup.niche);
      if(!await confirmContinuation(drama?'Write Season '+setup.season+(total>1?', Part 1 of '+total:'')+'? This uses one Builder allowance. The same characters and approved images are reused, and the story starts after this ending.':'Write a follow-up episode answering this viewer comment? This uses one Builder allowance. Your voice and approved reference images are reused.',1,{title:drama?'Continue the story?':'Answer a viewer comment?',action:drama?'Write Season '+setup.season:'Write follow-up'}))return;
      const castFields=await acceptContinuationCast(p,setup,choice,'nextSeason');
      const reused=Boolean(p.nextSeasonRequestId),requestId=p.nextSeasonRequestId||crypto.randomUUID();p.nextSeasonRequestId=requestId;await store('put',p);
      let j;try{j=await request('/builder/jobs',{setup,kind:'project',requestId,templateId:p.templateId});}catch(e){if(reused&&/Request ID already used/i.test(e?.message||'')){delete p.nextSeasonRequestId;await store('put',p);}throw e;}
      if(['failed','cancelled'].includes(j.state)){delete p.nextSeasonRequestId;await store('put',p);throw Error((j.error||'The previous build did not finish.')+' Try Continue again.');}
      const inherited=Object.fromEntries(setup.continuation.assets.map(x=>[x.id,p.media[x.id]]));
      const child={...j,setup,previousSeasonRootId:root,requestId,target:p.target,...(p.sceneImageMode?{sceneImageMode:p.sceneImageMode}:{}),...(p.aspect?{aspect:p.aspect}:{}),templateId:p.templateId,templateVersion:p.templateVersion,...castFields,media:inherited,imagesReviewed:false};if(j.project){child.project=B.validateProject(j.project,setup);child.state='prompts_ready';}
      await store('put',child);await chrome.storage.local.set({facelessActiveProjectId:child.id,facelessDismissedProjectId:''});scheduleBuildWatch();await showContinuation();switchTab(dialog.id,$('builderTabBtn'));await openProject(child);
    }finally{busy=false;}
  }
  function scheduleBuildWatch(){if(buildWatchTimer||buildWatchBusy)return;buildWatchTimer=setTimeout(async()=>{buildWatchTimer=null;buildWatchBusy=true;let active=[];try{active=(await store('getAll')).filter(p=>['queued','running'].includes(p.state)&&p.id!=='draft');for(const p of active)await refresh(p);}catch(e){console.warn('Builder status:',e);}finally{buildWatchBusy=false;if(active.length)scheduleBuildWatch();}},3000);}
  async function refresh(p){try{const j=await request('/builder/jobs/'+(p.jobId||p.id));if(deletedProjects.has(p.id))return;if(j.topics)await rememberIdeas(j,p.winnerCoach?3:undefined);Object.assign(p,j,{id:p.id});if(j.state==='failed')delete p.topics;if(j.project){p.project=B.validateProject(B.normalizeLegacySceneHeadings(j.project,p.setup),p.setup);p.state='prompts_ready';}await store('put',p);await showContinuation();if(dialog.open&&selected?.id===p.id)await openProject(p);}catch(e){error(e);}}
  function download(p){const {media,...data}=p;data.media=Object.fromEntries(Object.entries(media).map(([id,m])=>[id,{name:m.name,sha256:m.sha256}]));return saveFile(p,'faceless-'+p.id+'.json',JSON.stringify(data,null,2),'application/json');}
  async function saveFile(p,name,content,type='text/plain',records){
    const {saveToStoryFolder}=await import('./lib/story-folder.mjs');
    const blob=content instanceof Blob?content:new Blob([content],{type});
    return saveToStoryFolder(blob,name,p,records??await storyFolderRecords(p),{downloadSubfolder:settings.downloadSubfolder});
  }
  function exportText(p,kind){
    const groups={references:[p.project.assets,'imagePrompt'],scenes:[p.project.scenes,'imagePrompt'],videos:[p.project.scenes,'videoPrompt']};
    const group=groups[kind];if(!group)throw Error('Choose a prompt type to download.');
     
     
    const rule='═'.repeat(40),title={references:'REFERENCE',scenes:'SCENE',videos:'SCENE'}[kind],what={references:'IMAGE PROMPT',scenes:'START FRAME IMAGE PROMPT',videos:'VIDEO PROMPT'}[kind];
    const prompts=group[0].map(x=>String(x[group[1]]||'').replace(/\r\n?/g,'\n').split('\n').map(l=>l.replace(/[ \t]+/g,' ').trim()).filter(Boolean).join('\n')).filter(Boolean);
    if(!prompts.length)throw Error('No '+({references:'character or reference',scenes:'scene image',videos:'video'}[kind])+' prompts in this project.');
    const head=(p.project.title?p.project.title+'\n':'')+prompts.length+' '+what.toLowerCase()+(prompts.length===1?'':'s');
    return saveFile(p,'faceless-'+p.id+'-'+kind+'.txt',head+'\n\n'+prompts.map((x,i)=>rule+'\n'+title+' '+(i+1)+' — '+what+'\n'+rule+'\n\n'+x).join('\n\n\n')+'\n');
  }
  function exportCsv(p){const rows=[['scene','duration_seconds','speech','caption','image_prompt','video_prompt','references'],...p.project.scenes.map(s=>[s.id,s.durationSeconds,s.speech,s.caption,s.imagePrompt,s.videoPrompt,s.references.join(';')])];const cell=v=>{let text=String(v);if(/^\s*[=+\-@]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};return saveFile(p,'faceless-'+p.id+'.csv','\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv');}
  async function exportImages(p){
    const images=Object.values(p.media);if(!images.length)throw Error('No generated or uploaded images to save yet.');
    const records=await storyFolderRecords(p);
    for(const image of images)await saveFile(p,image.name,image.blob,undefined,records);
  }
   
   
  let quietLoad=false;
   
   
  function mobileQueueConfirm(text){
    return new Promise((resolve,reject)=>{
      const popup=el('dialog',undefined,'fb-limit-dialog'),actions=el('div',undefined,'fb-limit-actions');let accepted=false;
      const title=el('h3','Replace the queue?');title.id='fb-replace-title';popup.setAttribute('aria-labelledby',title.id);
      const cancel=button('Keep current',()=>popup.close()),proceed=button('Replace queue',()=>{accepted=true;popup.close();});proceed.classList.add('fb-primary');
      actions.append(cancel,proceed);popup.append(title,el('p',text),actions);
      popup.addEventListener('close',()=>{popup.remove();resolve(accepted);},{once:true});
      document.body.append(popup);try{popup.showModal();cancel.focus();}catch(e){popup.remove();reject(e);}
    });
  }
  async function guard(){if(globalThis.MobileFlowPilot?.isActive?.())throw Error('Stop the mobile background queue first.');if(running)throw Error('Stop the active run before loading a builder queue.');
    if(!quietLoad&&queue.some(x=>x.status==='pending'||x.status==='error')){
      const question='Replace the current prompt queue with this project?';
      if(typeof mobileOverlayDevice==='function'&&mobileOverlayDevice()){if(!await mobileQueueConfirm(question))return false;}
      else if(!confirm(question))return false;
    }if(running)throw Error('Stop the active run before loading a builder queue.');return true;}
  async function imageData(m){const dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(m.blob);});return {name:globalThis.FacelessBuilder?.flowName?.(m)??m.name,type:m.blob.type,size:m.blob.size,dataUrl};}
   
  async function vidsImageData(m){
    if(/^image\/(png|jpeg)$/i.test(m.blob?.type||''))return imageData(m);
    const bitmap=await createImageBitmap(m.blob),canvas=new OffscreenCanvas(bitmap.width,bitmap.height);canvas.getContext('2d').drawImage(bitmap,0,0);bitmap.close?.();
    return imageData({...m,blob:await canvas.convertToBlob({type:'image/png'})});
  }
   
  function builderQueueText(text){return String(text).replace(/@(?=[\p{L}\p{N}_-])/gu,'');}
   
   
  const SAFER_LOOK='Every person is a clearly adult, ordinary-looking original fictional character with a mature face; no celebrity likeness, no idol styling, no youthful or teenage appearance.';
   
  async function shareReverseSheets(p,options){
    if(!p?.reverseBatchId||!B.reverseShared)return 0;
    const all=await store('getAll'),found=B.reverseShared(p,all,options),byId=new Map(all.map(x=>[x.id,x]));
    const ids=Object.keys(found);if(!ids.length)return 0;
    p.media={...p.media};for(const id of ids)p.media[id]=byId.get(found[id]).media[id];
    if(p.redoIds?.length)p.redoIds=p.redoIds.filter(id=>!ids.includes(id));
    p.imagesReviewed=false;await store('put',p);return ids.length;
  }
  async function loadImages(p,stage,selectedIds=null){
    if(stage==='assets'&&!selectedIds&&p.reverseBatchId)await shareReverseSheets(p);
    const folderName=typeof storyFolder==='function'?await storyFolder(p):'';
    if(p.libraryCastReview)throw Error('Review and apply or skip your saved character references in AI Story first.');
    if(!await guard())return;p.project=B.validateProject(p.project,p.setup);
    if(p.setup.imageMode==='Prompts only')throw Error('This project is set to prompts only. Export its prompts or create a project with image generation enabled.');
    if(stage==='scenes'&&p.project.assets.some(x=>(!p.media?.[x.id]||(p.redoIds||[]).includes(x.id))))throw Error('Generate or upload every recurring asset first.');
    if(selectedIds&&(!selectedIds.length||selectedIds.some(id=>!p.project[stage].some(x=>x.id===id))))throw Error('Choose a valid image to regenerate.');
    if(stage==='assets'&&p.project.assets.some(x=>isProductReference(p,x.id)&&(!p.media?.[x.id]||(p.redoIds||[]).includes(x.id))))throw Error('Upload the original product image in its reference card. It cannot be AI-regenerated.');
    if(stage==='assets'&&selectedIds?.some(id=>isProductReference(p,id)))throw Error('Your product image cannot be AI-regenerated. Replace it with an uploaded image.');
    let entries=p.project[stage].filter(x=>selectedIds?selectedIds.includes(x.id):(!p.media?.[x.id]||(p.redoIds||[]).includes(x.id)));if(!entries.length)throw Error('All images in this stage are already saved.');
    const usesRefs=stage==='scenes'&&Boolean(entries[0].references.length);
    if(stage==='scenes')entries=entries.filter(x=>Boolean(x.references.length)===usesRefs);
     
     
    const isSheet=x=>/character reference sheet/i.test(x.imagePrompt||'');
    if(stage==='assets'&&entries.some(isSheet)&&!entries.every(isSheet))entries=entries.filter(isSheet);
    const aspect=!!globalThis.StoryShape?.isLandscape(p)?'landscape':stage==='assets'&&entries.every(isSheet)?'square':'portrait';
     
     
    const lookRefs=new Map(),passed=new Set(p.videoDoneIds||[]),safeIds=p.imageSafeIds||[];
    if(stage==='scenes'&&selectedIds)for(const x of entries){
      if(!safeIds.includes(x.id))continue;
      const at=p.project.scenes.findIndex(s=>s.id===x.id);
      const near=p.project.scenes.map((s,j)=>({id:s.id,d:Math.abs(j-at),after:j>at})).filter(c=>c.id!==x.id&&p.media[c.id]&&passed.has(c.id)&&!safeIds.includes(c.id)).sort((a,b)=>a.d-b.d||a.after-b.after).slice(0,2).map(c=>c.id);
      if(near.length)lookRefs.set(x.id,near);
    }
    if(lookRefs.size!==entries.length)lookRefs.clear();
    const lookIds=[...new Set([...lookRefs.values()].flat())],withRefs=usesRefs||lookIds.length>0;
    const loaded=[...(usesRefs?await Promise.all(p.project.assets.map(x=>imageData(p.media[x.id]))):[]),...await Promise.all(lookIds.map(id=>imageData(p.media[id])))];
     
    if(B.generationTargets(p.target,settings).imagePlatform==='grok'&&typeof ensureGrokAccess==='function'&&!await ensureGrokAccess())throw Error('Allow Grok access before loading images.');
    if(running)throw Error('Stop the active run before loading a builder queue.');images=loaded;
    settings.platform=B.generationTargets(p.target,settings).imagePlatform;
    settings.mode=withRefs?'image-to-image':'text-to-image';settings.aspectRatio=aspect;loadSettingsIntoForm();
    if(settings.platform==='oxlabs'){settings.oxlabsAspectRatio=aspect;if($('oxlabsAspectRatio'))$('oxlabsAspectRatio').value=aspect;if(typeof refreshOxlabsStatus==='function')refreshOxlabsStatus(true).catch(()=>{});}
     
     
    const {groups,sheetText}=stage==='scenes'&&!selectedIds&&p.sceneImageMode==='sheets'&&sheetsAvailable(p).supported
      ?await planBuilderSheetGroups(p,entries,settings.platform,aspect==='landscape')
      :{groups:entries.map(x=>[x]),sheetText:new Map()};
    if(running)throw Error('Stop the active run before loading a builder queue.');
     
     
     
    const kids=g=>/\b(?:girl|boy|child|children|kid|kids|toddler|baby|infant|daughter|son)\b|\b(?:[1-9]|1[0-7])\s*-?\s*years?\s*old\b/i.test(g[0].imagePrompt+' '+(p.project.scenes.find(s=>s.id===g[0].id)?.videoPrompt||''));
    const KIDS_SAFE='The children wear plain, fully covering t-shirts and everyday clothes and are safe in a calm, ordinary moment; the adults are clearly adult; all are original fictional characters with no celebrity likeness.';
    const safer=g=>g.length!==1||!safeIds.includes(g[0].id)?'':lookRefs.has(g[0].id)
      ?' Keep exactly the same people as in the attached frames '+lookRefs.get(g[0].id).map(id=>globalThis.FacelessBuilder?.flowName?.(p.media[id])??p.media[id].name).join(' and ')+' (the scenes around this one): the same faces, hair'+(kids(g)?', room and adult clothes. '+KIDS_SAFE:', clothes and room. All characters are adults.')
      :' '+(kids(g)?KIDS_SAFE:SAFER_LOOK);
    let SS=null;if(stage==='scenes')try{SS=await import('./lib/storyboard-sheets.mjs');}catch{}const clothes=g=>SS&&g.length===1?SS.sceneClothesLine({...g[0],videoPrompt:p.project.scenes.find(x=>x.id===g[0].id)?.videoPrompt||g[0].videoPrompt}):'';    
    const prompts=groups.map(g=>({text:(t=>globalThis.StoryShape?globalThis.StoryShape.text(p,t):t)(builderQueueText(g.length>1?sheetText.get(g):g[0].imagePrompt)+clothes(g)+safer(g)),imageName:''}));$('promptText').value=prompts.map(x=>x.text).join('\n\n');applyPromptsToQueue(prompts);
    queue.forEach((item,i)=>{const g=groups[i],refs=[...new Set([...g.flatMap(x=>x.references||[]),...(g.length===1?lookRefs.get(g[0].id)||[]:[])])];Object.assign(item,{builderProjectId:p.id,builderFolder:folderName,builderImageId:g[0].id,builderPartNumber:Number(p.setup.partNumber||1),plannedOutputName:g.length>1?'sheet_'+g[0].id+'-'+g.at(-1).id.slice(-3)+'.png':g[0].id+'.png',referenceNames:refs.map(id=>globalThis.FacelessBuilder?.flowName?.(p.media[id])??p.media[id].name)},g.length>1?{builderSheetIds:g.map(x=>x.id)}:{});});
    renderImages();renderQueue();schedulePersist();dialog.close();await chrome.storage.local.set({facelessActiveProjectId:p.id,facelessDismissedProjectId:''});await showContinuation();return true;
  }
  function reviewImages(p){return p.setup.exportProfile==='Recurring assets + video'?p.project.assets:[...p.project.assets,...p.project.scenes];}
  async function attach(p,id,blob,ext){const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());p.media[id]={blob,name:'p'+String(p.setup.partNumber||1).padStart(2,'0')+'_'+id+'.'+ext,sha256:Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')};if(id.startsWith('asset_')&&p.project.scenes.some(s=>s.references.includes(id)&&p.media[s.id]))p.staleSceneIds=[...new Set([...(p.staleSceneIds||[]),...p.project.scenes.filter(s=>s.references.includes(id)&&p.media[s.id]).map(s=>s.id)])];else if(id.startsWith('scene_'))p.staleSceneIds=(p.staleSceneIds||[]).filter(x=>x!==id);p.videoDoneIds=id.startsWith('asset_')?[]:(p.videoDoneIds||[]).filter(sceneId=>sceneId!==id);p.imagesReviewed=false;if(p.redoIds?.length){p.redoIds=p.redoIds.filter(x=>x!==id);if(!p.redoIds.length)delete p.redoPrevState;}p.state=reviewImages(p).every(x=>!(!p.media?.[x.id]||(p.redoIds||[]).includes(x.id)))?'images_generated':'prompts_ready';await store('put',p);}
   
  async function planBuilderSheetGroups(p,entries,platform,wide){
    const S=await import('./lib/storyboard-sheets.mjs'),byId=new Map(entries.map(x=>[x.id,x]));
    const groups=S.planSheets(entries,p.project.assets,{tried:p.sheetTriedIds||[]}).map(g=>g.ids.map(id=>byId.get(id)));
    const sheets=groups.filter(g=>g.length>1),sheetText=new Map();
    if(!sheets.length){
      if(typeof log==='function')log('Builder: no four-scene groups are eligible for sheets; making single images.');
      return {groups,sheetText};
    }
    const scene=s=>({id:s.id,imagePrompt:s.imagePrompt,references:s.references,videoPrompt:s.videoPrompt||''});
    const request=sheets.map(g=>({key:[p.id,p.sheetPlanEpoch||'',...g.map(s=>s.id)],entries:g.map(scene)}));
    const planned=await requestSheetPlans(request,{mode:'story',platform,wide,
      assets:p.project.assets.map(a=>({id:a.id,imagePrompt:a.imagePrompt})),
      story:p.project.scenes.map(s=>({videoPrompt:s.videoPrompt||''})),
      voice:p.project.voice||'',castLooks:(p.project.castLooks||[]).map(({name,look})=>({name,look}))});
    planned.forEach((prompt,index)=>sheetText.set(sheets[index],prompt));
    return {groups:groups.flatMap(g=>g.length>1&&!sheetText.has(g)?g.map(x=>[x]):[g]),sheetText};
  }
  function sheetsAvailable(p){
    const pro=typeof usageState!=='undefined'&&!!usageState?.unlimited,platform=B.generationTargets(p.target,settings).imagePlatform,supported=['flow','chatgpt'].includes(platform);
     
     
    const noCast=platform==='chatgpt'&&!p.project?.assets?.length&&!(p.project?.scenes||[]).some(s=>/CHARACTERS\s*[—–-][\s\S]*?Screen side/.test(s.videoPrompt||''));    
     
     
    const f=typeof featureState!=='undefined'?featureState:null,trial=!pro&&f?.plan==='free'&&!!f.sheets?.included&&!f.sheets?.unlimited&&!!globalThis.FlowGoogleSignIn?.current?.()?.signedIn,left=trial?Math.max(0,Number(f.sheets.remaining)||0):0;
    const wide=!!globalThis.StoryShape?.isLandscape(p);    
    const eligible=supported&&!noCast&&p.setup.exportProfile!=='Recurring assets + video';
    return {ok:(pro||left>0)&&eligible,supported:eligible,wide,pro,trial,left,limit:trial?Number(f.sheets.limit)||0:0,flow:supported,platform,noCast};
  }
  function captureSheet(item,buf){
    const write=mediaWrites.catch(()=>{}).then(async()=>{
      const p=(await store('getAll')).find(x=>x.id===item.builderProjectId),ids=item.builderSheetIds;
      if(!p||!ids.every(id=>p.project.scenes.some(x=>x.id===id)))throw Error('Builder project no longer exists.');
      const S=await import('./lib/storyboard-sheets.mjs'),bitmap=await createImageBitmap(new Blob([buf]));
      const canvas=new OffscreenCanvas(bitmap.width,bitmap.height),ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);
      const grid=S.findGrid(ctx.getImageData(0,0,bitmap.width,bitmap.height),{wide:!!globalThis.StoryShape?.isLandscape(p)});
      const say=m=>{if(typeof log==='function')log(item.id+': '+m);};
      if(!grid.ok){item.sheetUnusable=true;const again=!ids.some(id=>(p.sheetMisses||{})[id]);say('storyboard sheet not usable ('+grid.reason+'); '+ids.join(', ')+(again?' will be asked once more as a sheet next.':' will be made as single images next.'));return;}
      let upscaled=0;const each=[];
      for(const [i,box] of grid.boxes.entries()){
        const frame=new OffscreenCanvas(box.w,box.h);frame.getContext('2d').drawImage(bitmap,box.x,box.y,box.w,box.h,0,0,box.w,box.h);
         
        const up=typeof upscaleSheetFrame==='function'?await upscaleSheetFrame(frame,{type:'image/jpeg',quality:0.93}):null;if(up){upscaled++;each.push(up.seconds.toFixed(1));}
        const blob=up?.blob||await frame.convertToBlob({type:'image/jpeg',quality:0.93});
        await attach(p,ids[i],blob,'jpg');    
         
         
         
        if(typeof saveOutput==='function')await saveOutput({...item,builderSheetIds:null,builderImageId:ids[i],skipBuilderCapture:true,text:p.project.scenes.find(x=>x.id===ids[i])?.imagePrompt||''},await blob.arrayBuffer(),'jpg').catch(e=>say('scene frame '+ids[i]+' is in the story but could not be saved to the folder ('+e.message+').'));
      }
       
       
      let timing='';
      if(upscaled){const first=typeof upscaleEngineStarted!=='undefined'&&!upscaleEngineStarted,gpu=typeof upscaleGpuLogged!=='undefined'&&!upscaleGpuLogged?(upscaleGpuLogged=true,(await import('./lib/upscale.mjs')).graphicsName()):'';
        timing='; upscale '+each.join(' + ')+' s'+(first?', the first includes the engine start':'')+(gpu?'; graphics: '+gpu:'');if(typeof upscaleEngineStarted!=='undefined')upscaleEngineStarted=true;}
      say('storyboard sheet cut into '+ids.length+' scene frames ('+grid.boxes[0].w+'x'+grid.boxes[0].h+(upscaled?', AI-upscaled to '+grid.boxes[0].w*2+'x'+grid.boxes[0].h*2+timing:grid.boxes[0].w<600?', smaller than a normal scene image':'')+').');
    });mediaWrites=write;return write;
  }
  function captureImage(item,buf,ext){if(item.builderCoverRequestId)return captureCover(item,buf,ext);if(item.builderSheetIds)return captureSheet(item,buf);const write=mediaWrites.catch(()=>{}).then(async()=>{const p=(await store('getAll')).find(x=>x.id===item.builderProjectId);if(!p||![...p.project.assets,...p.project.scenes].some(x=>x.id===item.builderImageId))throw Error('Builder project no longer exists.');await attach(p,item.builderImageId,new Blob([buf],{type:'image/'+(ext==='jpg'?'jpeg':ext)}),ext);});mediaWrites=write;return write;}
  function captureCover(item,buf,ext){
    const write=mediaWrites.catch(()=>{}).then(async()=>{
      if(!(await store('getAll')).some(p=>p.id===item.builderProjectId))throw Error('This story no longer exists.');
      const workspace=await import('./lib/story-workspace.mjs');
      await workspace.saveGeneratedCover(item.builderProjectId,item.builderCoverRequestId,new Blob([buf],{type:'image/'+(ext==='jpg'?'jpeg':ext)}),{headline:item.builderCoverHeadline,position:item.builderCoverPosition});
      item.workspaceCoverCaptured=true;
    });mediaWrites=write;return write;
  }
  async function generateCover(projectId,options){
    if(busy||running)throw Error('Wait for the current run to finish.');
    if(queue.some(item=>['pending','error','running'].includes(item.status)))throw Error('Finish or clear the current queue in Control before generating a cover.');
    busy=true;
    try{
      await mediaWrites.catch(()=>{});
      const p=(await store('getAll')).find(x=>x.id===projectId);if(!p?.project)throw Error('This story no longer exists.');
      const kit=await import('./lib/publish-kit.mjs'),workspace=await import('./lib/story-workspace.mjs');
      if(!['flow','gemini','chatgpt','oxlabs'].includes(options?.platform))throw Error('Choose Flow, Gemini, ChatGPT or 0xLabs for the cover.');
      if(typeof options.requestId!=='string'||!/^[a-zA-Z0-9-]{10,80}$/.test(options.requestId))throw Error('Invalid cover request.');
      const text=kit.coverPrompt(p,options),refs=options.referenceIds;
      const loaded=await Promise.all(refs.map(id=>imageData(p.media[id])));
      if(running)throw Error('Wait for the current run to finish.');
      await saveAutoRun({on:false});
      await workspace.requestCover(p.id,options.requestId);
      images=loaded;settings.platform=options.platform;settings.mode=refs.length?'image-to-image':'text-to-image';settings.aspectRatio=globalThis.StoryShape?globalThis.StoryShape.aspect(p,'portrait'):'portrait';settings.flowOutputCount=1;loadSettingsIntoForm();
      if(settings.platform==='oxlabs'){settings.oxlabsAspectRatio=settings.aspectRatio;if($('oxlabsAspectRatio'))$('oxlabsAspectRatio').value=settings.aspectRatio;if(typeof refreshOxlabsStatus==='function')refreshOxlabsStatus(true).catch(()=>{});}
      $('promptText').value=builderQueueText(text);applyPromptsToQueue([{text:builderQueueText(text),imageName:''}]);
      Object.assign(queue[0],{builderProjectId:p.id,builderFolder:typeof storyFolder==='function'?await storyFolder(p):'',builderImageId:'cover',builderCoverRequestId:options.requestId,builderCoverHeadline:kit.coverTitle(p,options.headline),builderCoverPosition:options.position==='top'?'top':'bottom',builderPartNumber:Number(p.setup.partNumber||1),referenceNames:refs.map(id=>globalThis.FacelessBuilder?.flowName?.(p.media[id])??p.media[id].name)});
      renderImages();renderQueue();schedulePersist();dialog.close();
      await startQueue();if(!running&&!queue[0]?.workspaceCoverCaptured)throw Error('Check Control for the pre-start requirements, then press Start. Your previous cover is kept.');
    }finally{busy=false;}
  }
  async function savedVideoIds(p,workspace=null){
    const valid=new Set(p.project.scenes.map(s=>s.id));
    const done=new Set((p.state==='videos_finished'?[...valid]:p.videoDoneIds||[]).filter(id=>valid.has(id)));
    try{
      workspace ||= await import('./lib/story-workspace.mjs');
      for(const clip of await workspace.clips(p.id))if(valid.has(clip.sceneId)&&clip.blob?.size&&clip.sourceVersion===workspace.sceneVersion(p,clip.sceneId))done.add(clip.sceneId);
    }catch(e){console.warn('Builder saved video recovery:',e);}
    return [...done];
  }
   
   
  function repairedDialogue(p,item){
    const quotes=t=>[...String(t||'').matchAll(/"([^"\n]+)"|“([^”\n]+)”/g)].map(m=>m[1]||m[2]);
    const scene=p.project?.scenes?.find(s=>s.id===item.builderSceneId),before=quotes(item.originalText),after=quotes(item.text);
    if(!scene||!item.originalText||Number(p.setup?.partNumber||1)!==Number(item.builderPartNumber||1))return;
    if(!before.length||before.length!==after.length||before.join('\n')===after.join('\n')||scene.speech!==before.join(' '))return;
     
     
    if(after.some(q=>q.includes('@')))return;
    let prompt=String(scene.videoPrompt||''),from=0;
    for(let i=0;i<before.length;i++){const at=prompt.indexOf(before[i],from);if(at<0)return;prompt=prompt.slice(0,at)+after[i]+prompt.slice(at+before[i].length);from=at+after[i].length;}
    scene.speech=after.join(' ');scene.videoPrompt=prompt;return true;
  }
  async function captureHook(workspace,item,buf,ext){
    const hook=item.storyHook;
    await workspace.putClip(item.builderProjectId||item.manualProjectId,item.builderSceneId||item.manualSceneId,
      new Blob([buf],{type:'video/'+ext}),'Hook '+hook.id+'.'+ext,{expectedVersion:hook.sourceVersion,hook});
    item.workspaceVideoCaptured=true;
  }
  function captureVideo(item,buf,ext='mp4'){
    const write=mediaWrites.catch(()=>{}).then(async()=>{
      const workspace=await import('./lib/story-workspace.mjs');
      if(item.storyHook)return captureHook(workspace,item,buf,ext);
       
       
      const p=(await store('getAll')).find(x=>x.id===item.builderProjectId);
      if(p&&repairedDialogue(p,item))await store('put',p);
      await workspace.putClip(item.builderProjectId,item.builderSceneId,new Blob([buf],{type:'video/'+ext}),`p${String(item.builderPartNumber||1).padStart(2,'0')}_${item.builderSceneId}.${ext}`);item.workspaceVideoCaptured=true;
      if(p&&item.builderSceneId==='scene_001'&&p.setup?.viewerComment?.text){
        const {commentCardCaption}=await import('./lib/story-overlays.mjs'),saved=(await workspace.clips(p.id)).find(c=>c.sceneId==='scene_001');
        if(saved)await workspace.saveTrim(p.id,'scene_001',saved.updatedAt,null,Number(p.setup.sceneDuration)||8,commentCardCaption(p.setup.viewerComment));
      }
      if(p){p.videoDoneIds=await savedVideoIds(p,workspace);await store('put',p);}
    });mediaWrites=write;return write;
  }
  const manualModule=()=>import('./lib/manual-projects.mjs');
  let manualSaveStatus='';
  function manualQueueSaving(){
    if(!manualSaveStatus)return false;
    $('applyStatus').textContent=manualSaveStatus;
    return true;
  }
  async function manualInput(item,cache){
    const M=await manualModule();let chosen=imagesForItem(item);
    if(settings.mode==='frame-to-video'){
      chosen=chosen.slice(0,1);
      const end=settings.platform==='happywan'&&endFrameForItem(item);
      if(end)chosen.push(end);
    }
    const duration=settings.platform==='happywan'?window.HappyWanEngine.resolveDurationForItem(item,settings)
      :settings.platform==='oxlabs'?window.OxLabsEngine.videoSpec(item,settings).duration:undefined;
    return M.snapshotInput(item,settings,chosen,cache,item.dramaVideo?.clip??duration);
  }
  async function prepareManualQueue(){
    if(manualQueueSaving())return false;
    if(queue.some(x=>x.builderProjectId)||!settings.mode?.endsWith('-to-video'))return;
    const items=queue.filter(x=>!x.groupParent),list=queue;
    if(!items.length)return;
    const showProgress=count=>{
      manualSaveStatus=`Saving the video project… ${count}/${items.length}`;
      manualQueueSaving();
    };
    manualSaveStatus=`Saving the video project… 0/${items.length}`;
    try{
      const M=await manualModule();
      if(!M.supportsQueue(settings))return;
      if(items.every(x=>x.manualProjectId===items[0].manualProjectId)&&items[0].manualProjectId){
        const p=(await store('getAll')).find(x=>x.id===items[0].manualProjectId);
         
        if(M.isManual(p)){await saveAutoRun({on:false});return;}
      }
      if(items.length<5)return;
      const started=performance.now(),inputs=[],cache=new Map(),carry=[];
      showProgress(0);
       
      for(let i=0;i<items.length;i+=10){
        await new Promise(resolve=>setTimeout(resolve,0));
        if(queue!==list)throw Error('The queue changed while saving. Press Start again.');
        inputs.push(...await Promise.all(items.slice(i,i+10).map(item=>manualInput(item,cache))));
        showProgress(inputs.length);
      }
      const S=await import('./lib/story-workspace.mjs');
      for(let i=0;i<items.length;i++)if(items[i].status==='done'&&items[i].manualProjectId){
        const old=(await store('getAll')).find(p=>p.id===items[i].manualProjectId),scene=old?.project.scenes.find(s=>s.id===items[i].manualSceneId);
        const clip=scene&&(await S.clips(old.id)).find(c=>c.sceneId===scene.id&&c.blob?.size&&c.sourceVersion===S.sceneVersion(old,scene.id));
        if(clip){inputs[i]={...inputs[i],text:scene.videoPrompt,references:scene.references.map(id=>old.media[id]),duration:scene.durationSeconds};carry.push({index:i,clip});}
      }
      const p=M.createProject(items,settings,inputs);
      if(settings.platform==='oxlabs'&&settings.mode==='ingredients-to-video'){
        const used=new Set(p.project.assets.map(asset=>asset.name));
        p.manual.imageOrder=images.map(image=>image.name).filter(name=>used.has(name));
      }
      if(typeof outputDir!=='undefined'&&outputDir){p.manual.outputDirectory=outputDir;p.manual.outputDirectoryName=outputDirName;}
      if(queue!==list)throw Error('The queue changed while saving. Press Start again.');
      await store('put',p);if(queue!==list)throw Error('The queue changed while saving. Press Start again.');
      items.forEach((item,i)=>Object.assign(item,{manualProjectId:p.id,manualSceneId:p.project.scenes[i].id}));
      for(const {index,clip} of carry)await S.putClip(p.id,p.project.scenes[index].id,clip.blob,clip.name);
      if(carry.length)await store('put',M.reconcile(p,items,await S.clips(p.id),S.sceneVersion));
      await saveAutoRun({on:false});await chrome.storage.local.set({facelessActiveProjectId:p.id,facelessDismissedProjectId:''});
      log(`Manual project saved locally: ${p.project.title} (${((performance.now()-started)/1000).toFixed(2)} s)`);queueChanged();
    }finally{
      if($('applyStatus').textContent===manualSaveStatus)$('applyStatus').textContent='';
      manualSaveStatus='';
    }
  }
  async function rememberManualInput(item){
    if(!item.manualProjectId||item.storyHook)return;
    const input=await manualInput(item),write=mediaWrites.catch(()=>{}).then(async()=>{
      const p=(await store('getAll')).find(x=>x.id===item.manualProjectId);if(!p)throw Error('The manual project was deleted.');
      p.manual.inputs[item.manualSceneId]=input;await store('put',p);
    });mediaWrites=write;await write;
  }
  function captureManualVideo(item,buf,ext='mp4'){
    const write=mediaWrites.catch(()=>{}).then(async()=>{
      if(item.storyHook)return captureHook(await import('./lib/story-workspace.mjs'),item,buf,ext);
      const M=await manualModule(),S=await import('./lib/story-workspace.mjs'),p=(await store('getAll')).find(x=>x.id===item.manualProjectId);
      if(!M.isManual(p))throw Error('The manual project was deleted.');
      const input=p.manual.inputs[item.manualSceneId],next=input?M.commitInput(p,item.manualSceneId,input):p;
      await store('put',next);
      try{await S.putClip(p.id,item.manualSceneId,new Blob([buf],{type:'video/'+ext}),'p01_'+item.manualSceneId+'.'+ext);}
      catch(e){await store('put',p);throw e;}
      item.workspaceVideoCaptured=true;
      await store('put',M.reconcile(next,queue,await S.clips(p.id),S.sceneVersion));
    });mediaWrites=write;return write;
  }
  async function finishManualQueue({clean=false}={}){
    if(!['text-to-video','frame-to-video','ingredients-to-video'].includes(settings.mode))return false;
    const ids=[...new Set(queue.map(x=>x.manualProjectId).filter(Boolean))];if(!ids.length)return false;
    await mediaWrites.catch(()=>{});const M=await manualModule(),S=await import('./lib/story-workspace.mjs'),queueNow=queue;
    for(const id of ids){const p=(await store('getAll')).find(x=>x.id===id);if(!M.isManual(p))continue;
      const next=M.reconcile(p,queue,await S.clips(id),S.sceneVersion);
      if(settings.chainLastFrame&&typeof chainedFrame!=='undefined'&&chainedFrame?.b64){const input=await M.snapshotInput({text:''},settings,[{name:'manual-last-frame.png',dataUrl:'data:image/png;base64,'+chainedFrame.b64}]);next.manual.resumeFrame=input.references[0];}
      await store('put',next);
      if(clean&&ids.length===1&&next.state==='videos_finished'&&queue===queueNow&&!running){
        if(typeof hideMiniProgress==='function')await hideMiniProgress();
        if(queue===queueNow&&!running)await openStoryWorkspace(next,{auto:true});
      }
    }
    await showContinuation();return true;
  }
  async function loadManualVideos(p,ids=null,hook=null){
    if(running)throw Error('Wait for the active generation to finish.');if(!await guard())return false;
    const M=await manualModule(),S=await import('./lib/story-workspace.mjs');p=M.reconcile(p,[],await S.clips(p.id),S.sceneVersion);
    const wanted=ids||p.project.scenes.filter(s=>!p.videoDoneIds.includes(s.id)&&p.manual.scenes[s.id]?.status!=='done').map(s=>s.id);if(!wanted.length){await openStoryWorkspace(p,{auto:true});return false;}
    const entries=M.restoredEntries(p,wanted),snapshot=ids?.length===1?p.manual.inputs[ids[0]]?.settings:null;
    if(queue.some(item=>item.happywanRequest||item.oxlabsJobId||item.oxlabsSubmission))
      throw Error('Control has an existing provider request. Check its status there before replacing the queue.');
    if(hook)entries[0].text=hook.opening(entries[0].text);
    settings=sanitizeSettings(snapshot||p.manual.settings);settings.chainLastFrame=ids?false:Boolean(p.manual.settings.chainLastFrame);
    if(hook)settings.flowOutputCount=1;
    const resume=!ids&&settings.chainLastFrame&&!p.manual.inputs[entries[0].manualSceneId]&&p.manual.resumeFrame;
    if(resume)entries[0].referenceNames=[resume.name];
    const sources=entries.flatMap((e,i)=>{if(i===0&&resume)return [resume];const scene=p.project.scenes.find(s=>s.id===e.manualSceneId),input=p.manual.inputs[scene.id];return input?.references||scene.references.map(id=>p.media[id]);});
    const unique=new Map();for(const image of sources){const prior=unique.get(image.name);if(prior&&prior.sha256!==image.sha256)throw Error('Saved references share a name with different images. Restore these scenes separately.');unique.set(image.name,image);}
    if(typeof outputDir!=='undefined'){outputDir=p.manual.outputDirectory||null;outputDirName=p.manual.outputDirectoryName||'';}
     
    const refs=[...unique.values()];
    if(p.manual.imageOrder){
      const order=new Map(p.manual.imageOrder.map((name,i)=>[name,i]));
      refs.sort((a,b)=>(order.get(a.name)??Infinity)-(order.get(b.name)??Infinity));
    }
    images=await Promise.all(refs.map(async ref=>({...await imageData(ref),name:ref.name})));loadSettingsIntoForm();$('promptText').value=entries.map(e=>e.text).join('\n\n');applyPromptsToQueue(entries);
     
     
     
    queue.forEach((item,i)=>Object.assign(item,{manualProjectId:p.id,manualSceneId:entries[i].manualSceneId,referenceNames:entries[i].referenceNames,videoMode:entries[i].videoMode,manualRestoreFrame:Boolean(!settings.chainLastFrame||(i===0&&resume)||p.manual.inputs[entries[i].manualSceneId])}));
    queue.forEach((item,i)=>{
      if(entries[i].dramaVideo)Object.assign(item,{dramaStem:entries[i].dramaStem,dramaVideo:entries[i].dramaVideo});
    });
    if(hook)queue[0].storyHook=hook.take;
    renderImages();renderQueue();schedulePersist();await saveAutoRun({on:false});await chrome.storage.local.set({facelessActiveProjectId:p.id,facelessDismissedProjectId:''});return true;
  }
  async function runManualVideos(p,ids=null){if(await loadManualVideos(p,ids)){dialog.close();await startQueue();}}
  async function openManualProject(p,{refreshOnly=false}={}){
    selected=p;clearTimeout(pollTimer);projectRenderRevision++;body.replaceChildren();message.textContent='';
    if(!refreshOnly){const M=await manualModule(),S=await import('./lib/story-workspace.mjs');p=M.reconcile(p,[],await S.clips(p.id),S.sceneVersion);await store('put',p);}
    body.append(el('span','MANUAL','fb-standalone-tag'),userText('h3',p.project.title),el('p',p.videoDoneIds.length+'/'+p.project.scenes.length+' clips saved on this device. Prompts and reference images are kept with this project.','fb-muted'));
    const name=el('input');name.value=p.project.title;name.maxLength=100;name.setAttribute('aria-label','Manual project name');const rename=button('Save name',async()=>{if(running)throw Error('Wait for the active run to finish.');const latest=(await store('getAll')).find(x=>x.id===p.id);if(!latest)throw Error('This project was deleted.');latest.project.title=name.value.trim()||latest.project.title;await store('put',latest);await openManualProject(latest);});name.disabled=rename.disabled=running;body.append(name,rename);
    if(p.project.scenes.some(s=>!p.videoDoneIds.includes(s.id)&&p.manual.scenes[s.id]?.status==='done'))body.append(el('p','Some videos finished without a workspace copy. Add their existing clips in Story Workspace. Retry unfinished will not regenerate those videos.','fb-muted'));
    body.append(button('↗ Open Story Workspace',()=>openStoryWorkspace(p)),button('Retry unfinished videos',()=>runManualVideos(p)),button('Delete project',()=>deleteProject(p)),button('Back to projects',()=>home('projects')));
    for(const scene of p.project.scenes){const card=el('details'),status=p.manual.scenes[scene.id];card.append(el('summary',scene.id+' · '+(p.videoDoneIds.includes(scene.id)?'Saved':status?.detail||'Not saved')),el('p',p.manual.inputs[scene.id]?.text||scene.videoPrompt));body.append(card);}
  }
  async function approve(p){if(p.libraryCastReview)throw Error('Review your saved cast first.');const needed=reviewImages(p);if(!needed.length||needed.some(x=>(!p.media?.[x.id]||(p.redoIds||[]).includes(x.id))))throw Error('Generate or upload all required images, then review them first.');const finished=p.state==='videos_finished';p.imagesReviewed=true;p.staleSceneIds=[];if(!finished)p.state='images_reviewed';await store('put',p);await showContinuation();if(finished)await openProject(p);else dialog.close();}
   
  function flowReferenceTags(text,names){return String(text).replace(/\bImage\s+(\d+)\b/g,(all,n)=>{const name=names?.[Number(n)-1];return name?'@'+String(name).replace(/\.[a-z0-9]+$/i,''):all;});}
  async function loadVideos(p,selectedSceneIds=null,hook=null){
    const folderName=typeof storyFolder==='function'?await storyFolder(p):'';
    if(p.libraryCastReview)throw Error('Review and apply or skip your saved character references in AI Story first.');
    const chosen=B.generationTargets(p.target,settings),platform=chosen.videoPlatform,model=chosen.model;
    if(platform==='grok'&&typeof ensureGrokAccess==='function'&&!await ensureGrokAccess())throw Error('Allow Grok access before loading videos.');
    if(platform==='muse'||platform==='higgsfield')await storyVideoAccess(platform);
    const plan=B.videoPlan(p.project,p.media,p.imagesReviewed,platform,platform==='oxlabs'?chosen.oxlabsModel:model);
    if(selectedSceneIds&&(!selectedSceneIds.length||selectedSceneIds.some(id=>!plan.entries.some(e=>e.sceneId===id))))throw Error('Choose a valid video scene.');
    const completed=await savedVideoIds(p);
    const selectedEntries=plan.entries.filter(e=>selectedSceneIds?selectedSceneIds.includes(e.sceneId):!completed.includes(e.sceneId));
    if(!selectedEntries.length){p.videoDoneIds=completed;p.state='videos_finished';await store('put',p);await showContinuation();return false;}
    const selectedImages=plan.ids.filter(id=>selectedEntries.some(e=>e.referenceNames.includes(globalThis.FacelessBuilder?.flowName?.(p.media[id])??p.media[id].name)));
     
    const higgsModel=platform==='higgsfield'?storyHiggsModel(chosen):'',higgsQuality=platform==='higgsfield'?storyHiggsQuality(chosen):'';
    if(platform==='higgsfield'){const n=selectedEntries.length,cap=Number(settings.higgsMaxCredits)||0,info=typeof higgsModelInfo==='function'?higgsModelInfo(higgsModel):null;
      storyLengthCheck(platform,p,model,'',higgsModel);
      if(!confirm('Higgsfield will make '+n+' video'+(n===1?'':'s')+(info?' in '+info.name:'')+(higgsQuality?' at '+higgsQuality:'')+' with your own Higgsfield credits.'+(cap?' A video that costs more than '+cap+' credits is not sent (at most '+n*cap+' credits in all).':' There is no credit limit set (Settings → Higgsfield).')+' Continue?'))return false;}
    if(!await guard())return;
    const loaded=await Promise.all(selectedImages.map(id=>platform==='vids'||platform==='higgsfield'||platform==='oxlabs'?vidsImageData(p.media[id]):imageData(p.media[id])));if(running)throw Error('Stop the active run before loading a builder queue.');
    if(hook)settings.flowOutputCount=1;
    images=loaded;settings.platform=platform;settings.flowModel=model;settings.mode=plan.mode;settings.flowDurationSeconds=Number(p.setup.sceneDuration);settings.aspectRatio=!!globalThis.StoryShape?.isLandscape(p)?'landscape':'portrait';
     
    if(platform==='vids'){settings.vidsDurationSeconds=Number(p.setup.sceneDuration);settings.vidsAspectRatio=settings.aspectRatio;}
    loadSettingsIntoForm();
    if(platform==='oxlabs'&&typeof refreshOxlabsStatus==='function')refreshOxlabsStatus(true).catch(()=>{});
     
     
    const flowTags=platform==='flow'&&plan.mode==='ingredients-to-video';
    const say=p.pronunciations?await import('./lib/story-helpers.mjs').catch(()=>null):null,sayPairs=say?say.parsePronunciations(p.pronunciations):[];
    const entries=(selectedSceneIds?selectedEntries:plan.entries).map(x=>{
      const raw=builderQueueText(x.text),text=globalThis.StoryShape?globalThis.StoryShape.text(p,raw):raw;
      const opening=hook?builderQueueText(hook.opening(text)):text;
      const line=sayPairs.length?say.pronunciationLine(sayPairs,p.project.scenes.find(s=>s.id===x.sceneId)?.speech):'',said=line?opening+'\n'+line:opening;
      return {...x,text:flowTags?flowReferenceTags(said,x.referenceNames):said};
    });$('promptText').value=entries.map(x=>x.text).join('\n\n');applyPromptsToQueue(entries);
    queue.forEach((item,i)=>{
       
       
      const mixed=['mixed','flex'].includes(p.setup.sceneLengths)&&platform==='flow';
       
      Object.assign(item,{builderProjectId:p.id,builderFolder:folderName,builderSceneId:entries[i].sceneId,builderPartNumber:Number(p.setup.partNumber||1),builderDurationSeconds:platform==='oxlabs'||mixed||platform==='higgsfield'||platform==='muse'?entries[i].durationSeconds:Number(p.setup.sceneDuration),referenceNames:entries[i].referenceNames},mixed?{videoMode:String(entries[i].durationSeconds)}:{});
      if(platform==='higgsfield'){item.builderHiggsModel=higgsModel;item.builderHiggsQuality=higgsQuality;}
      if(platform==='oxlabs')Object.assign(item,{
        builderOxlabsModel:chosen.oxlabsModel,builderOxlabsQuality:chosen.oxlabsQuality,
        builderOxlabsMode:plan.mode,builderOxlabsAspect:settings.aspectRatio,builderOxlabsResolution:settings.oxlabsResolution||'720p'
      });
       
      if(!selectedSceneIds&&completed.includes(item.builderSceneId))Object.assign(item,{status:'done',progressPercent:100,detail:'Already saved · kept from the previous run'});
    });
    if(hook)queue[0].storyHook=hook.take;
    else{p.videoDoneIds=selectedSceneIds?completed.filter(id=>!selectedSceneIds.includes(id)):completed;p.state='video_ready';await store('put',p);}
    renderImages();renderQueue();schedulePersist();dialog.close();await chrome.storage.local.set({facelessActiveProjectId:p.id,facelessDismissedProjectId:''});await showContinuation();return true;
  }
  async function regenerateScene(projectId,sceneId,hookRequest){
    if(busy||running)throw Error('Wait for the current run to finish.');
    const manual=(await store('getAll')).find(x=>x.id===projectId&&x.kind==='manual');
    if(manual&&!hookRequest){await runManualVideos(manual,[sceneId]);return;}
    if(queue.some(item=>['pending','error','running'].includes(item.status)))throw Error('Finish or clear the current queue in Control before regenerating a scene.');
    busy=true;
    try{
      await mediaWrites.catch(()=>{});
      const p=(await store('getAll')).find(x=>x.id===projectId);
      if(!p?.project?.scenes.some(s=>s.id===sceneId))throw Error('This scene no longer exists.');
      let hook=null;
      if(hookRequest){
        const [H,S]=await Promise.all([import('./lib/story-hooks.mjs'),import('./lib/story-workspace.mjs')]);
        const take=H.validateHook(hookRequest),saved=await S.clips(p.id),order=S.sceneOrder(p.project.scenes,(await S.edit(p.id)).order);
        if(order[0]!==sceneId||!order.every(id=>saved.some(c=>c.sceneId===id&&c.sourceVersion===S.sceneVersion(p,id))))throw Error('Hook Lab needs every current scene clip. Refresh the workspace and try again.');
        hook={take:{...take,sourceVersion:S.sceneVersion(p,sceneId)},opening:text=>H.withHookOpening(text,take)};
      }
      if(!manual&&!p.imagesReviewed)throw Error('Review and approve the project images in AI Story first.');
      await saveAutoRun({on:false});
      const loaded=manual?await loadManualVideos(p,[sceneId],hook):await loadVideos(p,[sceneId],hook);
      if(!loaded)throw Error('Video regeneration was not started.');
      await startQueue();
      if(!running)throw Error('Check Control for the pre-start requirements, then press Start. Your current clip is kept.');
    }finally{busy=false;}
  }
  let continuation,continuationTimer,reviewProjectId=null,continuationRevision=0;
  async function viewContinuationProject(p){
    if(p.state==='videos_finished'||(p.setup.exportProfile==='Image prompts only'&&p.imagesReviewed)){
      const active=await chrome.storage.local.get(['facelessActiveProjectId']);
      await chrome.storage.local.set({facelessDismissedProjectId:active.facelessActiveProjectId||p.id});
      continuationRevision++;if(continuation)continuation.hidden=true;
    }
    switchTab(dialog.id,$('builderTabBtn'));await openProject(p);
  }
  function queueChanged(){clearTimeout(continuationTimer);continuationTimer=setTimeout(()=>showContinuation().catch(e=>console.warn('Builder continuation:',e)),120);}
  function continuationActivity(items,projectId,isRunning){
    const active=items.filter(x=>x.builderProjectId===projectId);if(!isRunning||!active.length)return null;
    const videos=active.some(x=>x.builderSceneId),references=!videos&&active.some(x=>String(x.builderImageId).startsWith('asset_'));
    return {label:videos?'Generating videos':references?'Generating reference images':'Generating scene images',done:active.filter(x=>x.status==='done').length,total:active.length};
  }
  async function queueEnded(result={}){
    if(queue.length&&queue.every(x=>x.storyHook))return;
    if(queue.some(x=>x.manualProjectId)&&await finishManualQueue(result))return;
    autoMessage='';
    await mediaWrites.catch(()=>{});
     
     
    const failedTried=queue.filter(x=>x.builderSheetIds&&(x.status==='error'||x.sheetUnusable));
    for(const pid of new Set(failedTried.map(x=>x.builderProjectId))){
       
       
      const p=(await store('getAll')).find(x=>x.id===pid),misses={...(p?.sheetMisses||{})},add=[];
      for(const x of failedTried.filter(x=>x.builderProjectId===pid)){const first=x.status!=='error'&&!x.builderSheetIds.some(id=>misses[id]);for(const id of x.builderSheetIds){if(first)misses[id]=1;else add.push(id);}}
      if(p){p.sheetMisses=misses;p.sheetTriedIds=[...new Set([...(p.sheetTriedIds||[]),...add])];await store('put',p);}
    }
    const ids=[...new Set(queue.filter(x=>x.builderProjectId).map(x=>x.builderProjectId))];
    if(ids.length===1){await chrome.storage.local.set({facelessActiveProjectId:ids[0]});const p=(await store('getAll')).find(x=>x.id===ids[0]);
      if(p&&queue.some(x=>x.builderProjectId===p.id&&x.builderSceneId)){p.videoDoneIds=[...new Set([...(p.videoDoneIds||[]),...queue.filter(x=>x.builderProjectId===p.id&&x.builderSceneId&&x.status==='done').map(x=>x.builderSceneId)])];if(queue.length&&queue.every(x=>x.builderProjectId===p.id&&x.builderSceneId&&x.status==='done')&&p.project.scenes.every(s=>p.videoDoneIds.includes(s.id))){p.state='videos_finished';const needed=p.setup?.exportProfile==='Recurring assets + video'?(p.project.assets||[]):[...(p.project.assets||[]),...(p.project.scenes||[])];if(!p.imagesReviewed&&!p.libraryCastReview&&needed.length&&needed.every(x=>p.media?.[x.id]&&!(p.redoIds||[]).includes(x.id))){p.imagesReviewed=true;p.staleSceneIds=[];}}if(p.firstProjectSession)p.firstProjectSavedFolders=[...new Set([...(p.firstProjectSavedFolders||[]),...queue.filter(x=>x.builderProjectId===p.id&&x.builderSceneId&&x.status==='done').map(x=>x.savedWhere).filter(Boolean)])];await store('put',p);}}
    for(const id of new Set(queue.filter(x=>x.workspaceClipImportedDuringRun).map(x=>x.builderProjectId).filter(Boolean))){
      const workspace=await import('./lib/story-workspace.mjs');await workspace.updateImportedClipProgress(id);
    }
     
    const fixP=ids.length===1&&queue.some(x=>String(x.builderImageId||'').startsWith('scene_'))&&!queue.some(x=>x.builderSceneId)?(await store('getAll')).find(x=>x.id===ids[0]):null;
    if(fixP?.imageFixIds?.length){
      const made=fixP.imageFixIds.filter(id=>fixP.media[id]&&queue.some(x=>x.builderImageId===id&&x.status==='done'));
      fixP.imageFixIds=null;fixP.imageAutoMade={...(fixP.imageAutoMade||{}),...Object.fromEntries(made.map(id=>[id,fixP.media[id].sha256]))};await store('put',fixP);
      if(made.length&&!result.stopped&&!result.quota){
        autoNotice('New scene image'+(made.length>1?'s are':' is')+' ready. Making the video'+(made.length>1?'s':'')+' again for '+made.join(', ')+'…');
        setTimeout(()=>{(async()=>{const p2=(await store('getAll')).find(x=>x.id===fixP.id);if(!p2.imagesReviewed)await approve(p2);quietLoad=true;let ok;try{ok=await loadVideos(p2,made);}finally{quietLoad=false;}if(ok)await startQueue();})().catch(e=>{endAutoBackground();autoNotice(e.message);});},1500);
        return;
      }
    }
     
     
    const failedSheets=ids.length===1?queue.filter(x=>x.builderSheetIds?.length&&x.status==='error'):[];
    if(failedSheets.length&&!result.stopped&&!result.quota){
      const p=(await store('getAll')).find(x=>x.id===ids[0]),singles=p?[...new Set(failedSheets.flatMap(x=>x.builderSheetIds))].filter(id=>!p.media?.[id]):[];
      if(p&&singles.length){
        autoNotice('A storyboard sheet did not work. Making '+singles.join(', ')+' as single images…');
        if(typeof log==='function')log('Builder: storyboard sheet failed for '+singles.join(', ')+'; making them as single images now.');
        setTimeout(()=>{(async()=>{quietLoad=true;let ok;try{ok=await loadImages(p,'scenes',singles);}finally{quietLoad=false;}if(ok)await startQueue();})().catch(e=>{endAutoBackground();autoNotice(e.message);});},1500);
        return;
      }
    }
     
     
     
    const blocked=queue.filter(x=>x.imageSuspect&&x.builderSceneId&&x.status==='error');
    if(ids.length===1&&blocked.length){
      const p=(await store('getAll')).find(x=>x.id===ids[0]),sceneIds=[...new Set(blocked.map(x=>x.builderSceneId))];
      if(p&&p.setup.exportProfile!=='Recurring assets + video'){
         
         
         
         
         
        let softened=[];
        if(!p.lookSoftened){
          const soft=await import('./lib/soft-look.mjs').then(m=>m.softenProject(p.project,{done:p.videoDoneIds||[]})).catch(()=>null);
          if(soft?.changed){
            p.lookSoftened=true;softened=soft.imageIds.filter(id=>p.media?.[id]);
            if(typeof log==='function')log('Builder: Flow keeps refusing how a character is described'+(soft.example?' ("'+soft.example.from+'" is now "'+soft.example.to+'")':'')+'. The restraint wording was taken out of '+soft.prompts+' prompt(s) of this story (spoken lines are unchanged)'+(softened.length?'; '+softened.length+' scene picture(s) will be made again.':'.')+(soft.assetIds.length?' Character picture(s) '+soft.assetIds.join(', ')+' were made from the old words: use Redo on them if scenes are still refused.':''));
          }
        }
        const fresh=[...new Set([...sceneIds,...softened])].filter(id=>!p.media[id]?.sha256||(p.imageAutoMade||{})[id]!==p.media[id].sha256);
        p.imageSafeIds=[...new Set([...(p.imageSafeIds||[]),...sceneIds])];
        if(fresh.length&&!result.stopped&&!result.quota){
          p.imageFixIds=fresh;await store('put',p);
          autoNotice('Flow blocked '+fresh.length+' scene'+(fresh.length>1?'s':'')+' because of the start image. Making new scene image'+(fresh.length>1?'s':'')+', then the video'+(fresh.length>1?'s':'')+'…');
          if(typeof log==='function')log('Builder: start image blocked for '+fresh.join(', ')+'; regenerating '+(fresh.length>1?'those scene images':'that scene image')+' once (clearly adult, no celebrity likeness), then the videos.');
           
          setTimeout(()=>{(async()=>{quietLoad=true;let ok;try{ok=await loadImages(p,'scenes',fresh);}finally{quietLoad=false;}if(ok)await startQueue();})().catch(e=>{endAutoBackground();autoNotice(e.message);});},1500);
          return;
        } else await store('put',p);
      }
    }
     
    if(!result.clean)await factoryQueueEnded(result,ids).catch(e=>console.warn('Factory:',e));
    if(autoRun.on&&result.clean&&ids.length===1&&queue.every(x=>x.builderProjectId===ids[0]))scheduleAutoNext(ids[0],{stage:stageOf(queue),ids:queue.filter(x=>!x.sheetUnusable).map(x=>x.builderImageId).filter(Boolean)});    
    else await showContinuation();
  }
   
   
   
   
   
  let autoRun={on:false},autoPending=null,autoTick=null;
  let autoCompletion=null,autoCompletionTimer=null,autoRunEpoch=0;
  const AUTO_DELAY_MS=5000,AUTO_CLOSE_MS=8000;
  function stageOf(items){return items.some(x=>x.builderSceneId)?'videos':items.some(x=>String(x.builderImageId||'').startsWith('asset_'))?'assets':'scenes';}
  function autoRunOn(){return autoRun.on;}
   
  async function autoProgress(items=queue){
    if(!autoRun.on)return null;
    const ids=[...new Set(items.filter(x=>x.builderProjectId&&!x.groupParent).map(x=>x.builderProjectId))];
    if(ids.length!==1)return null;
    await mediaWrites.catch(()=>{});
    const p=(await store('getAll')).find(x=>x.id===ids[0]);if(!p?.project)return null;
    const assets=p.project.assets||[],scenes=p.project.scenes||[],media=p.media||{};
    const sceneImages=p.setup.exportProfile==='Recurring assets + video'?[]:scenes;
    const videoScenes=p.setup.exportProfile==='Image prompts only'?[]:scenes;
    const videoIds=new Set(videoScenes.length?await savedVideoIds(p):[]);
    for(const item of items)if(item.builderProjectId===p.id&&item.builderSceneId&&item.status==='done')videoIds.add(item.builderSceneId);
    const saved=list=>list.filter(x=>media[x.id]?.blob).length;
    const stages=[{id:'assets',label:'Reference images',done:saved(assets),total:assets.length},{id:'scenes',label:'Scene images',done:saved(sceneImages),total:sceneImages.length},{id:'videos',label:'Videos',done:videoScenes.filter(x=>videoIds.has(x.id)).length,total:videoScenes.length}];
    const current=items.find(x=>x.builderProjectId===p.id&&typeof activeRuns!=='undefined'&&activeRuns.has(x.id));
    const scene=scenes.find(x=>x.id===current?.builderSceneId);
    const frameId=scene&&(media[scene.id]?.blob?scene.id:(scene.references||[]).find(id=>media[id]?.blob));
    const available=[...assets,...sceneImages].filter(x=>media[x.id]?.blob);
    const selected=available.filter(x=>x.id!==frameId).slice(-5);
    if(frameId)selected.push([...assets,...scenes].find(x=>x.id===frameId));
    return {projectId:p.id,title:p.project.title||'AI Story',stages,previews:selected.filter(Boolean).map(x=>({id:x.id,label:x.name||x.title||x.id,blob:media[x.id].blob,version:media[x.id].sha256||media[x.id].name+':'+media[x.id].blob.size,current:x.id===frameId,kind:x.id===frameId&&x.id.startsWith('asset_')?'reference':'frame'}))};
  }
   
   
  async function startFromProject(p,auto,load){if(globalThis.MobileFlowPilot?.isActive?.())throw Error('Wait for the mobile background queue.');if(auto&&globalThis.MobileFlowPilot?.supportsStory?.(p)&&!(await factoryOwns(p.id))){await globalThis.MobileFlowPilot.startStory(p.id);return;}if(running)throw Error('Wait for the current run to finish.');autoMessage='';await saveAutoRun({on:auto});globalThis.aiStorySheetsRun=p.sceneImageMode==='sheets'&&sheetsAvailable(p).ok?p.id:null;if(await load())await startQueue();}
  async function cancelStoryAuto(){
    endAutoBackground();
    await saveAutoRun({on:false});
  }
  async function saveAutoRun(next){cancelAutoCompletion();autoRun={...autoRun,...next};await chrome.storage.local.set({facelessAutoRun:autoRun});if(!autoRun.on)cancelAutoNext();await showContinuation();}
  function cancelAutoCompletion(){clearTimeout(autoCompletionTimer);autoCompletionTimer=null;autoCompletion=null;autoRunEpoch++;}
  function scheduleAutoCompletion(p){
    if(autoCompletion?.id===p.id&&autoCompletion.epoch===autoRunEpoch)return;
    clearTimeout(autoCompletionTimer);
    const completion={id:p.id,epoch:autoRunEpoch,queueIds:queue.map(x=>x.id).join('|')};autoCompletion=completion;
    const current=()=>autoCompletion===completion&&autoRunEpoch===completion.epoch&&autoRun.on&&!running&&queue.map(x=>x.id).join('|')===completion.queueIds&&queue.every(x=>x.builderProjectId===p.id&&x.status==='done');
    autoCompletionTimer=setTimeout(async()=>{
      autoCompletionTimer=null;if(!current())return;
      try{
        await mediaWrites.catch(()=>{});if(!current())return;
        const latest=(await store('getAll')).find(x=>x.id===p.id);if(!latest?.project||!current())return;
        const imageOnly=latest.setup.exportProfile==='Image prompts only';
        if(imageOnly?!autoNextStep(latest).done:latest.state!=='videos_finished')return;
        const active=await chrome.storage.local.get(['facelessActiveProjectId']);if(active.facelessActiveProjectId!==p.id||!current())return;
        if(typeof hideMiniProgress==='function')await hideMiniProgress();if(!current())return;
        if(imageOnly)return;
        if(onPhone()){autoNotice('Videos are saved. Open Story Workspace from AI Story to edit or export the story.');return;}
        await openStoryWorkspace(latest);
        if(!current())return;
        await chrome.storage.local.set({facelessDismissedProjectId:p.id});
        continuationRevision++;if(continuation){continuation.hidden=true;continuation.replaceChildren();}
      }catch(e){console.warn('Builder finished workspace:',e);if(current())autoNotice('Videos are saved. Open Story Workspace from AI Story.');}
    },p.setup?.exportProfile==='Image prompts only'?AUTO_CLOSE_MS:0);
  }
  function cancelAutoNext(){if(autoPending){clearTimeout(autoPending.timer);autoPending=null;}}
   
  function endAutoBackground(){if(!running&&typeof stopBackgroundMode==='function')stopBackgroundMode('');}
   
  function autoNextStep(p){
    if(p.libraryCastReview)return {stop:'Review the saved character references in AI Story first.'};
    const assets=p.project.assets.filter(x=>(!p.media?.[x.id]||(p.redoIds||[]).includes(x.id))),scenes=p.setup.exportProfile==='Recurring assets + video'?[]:p.project.scenes.filter(x=>(!p.media?.[x.id]||(p.redoIds||[]).includes(x.id)));
    if(assets.length)return {stage:'assets',label:'reference images',missing:assets.map(x=>x.id),run:()=>loadImages(p,'assets')};
    if(scenes.length)return {stage:'scenes',label:'scene images',missing:scenes.map(x=>x.id),run:()=>loadImages(p,'scenes')};
     
    if(p.staleSceneIds?.length&&!p.imagesReviewed)return {stop:'Reference images changed. Review the scenes marked "Reference changed" (regenerate them, or use Redo all scene images), then continue.'};
    if(p.setup.exportProfile==='Image prompts only')return {stop:'Images are ready. Review them, then save the finished images.',done:true};
    if(p.state==='videos_finished')return {stop:B.partAction(p.setup)?'Videos are done. Start the next part when you are ready.':'Videos are done.',done:true};
    return {stage:'videos',label:'videos',run:async()=>{if(!p.imagesReviewed)await approve(p);return loadVideos(p);}};
  }
  function scheduleAutoNext(id,finished){
    cancelAutoNext();
     
    if(finished.stage==='videos'){runAutoNext(id,finished).catch(e=>{endAutoBackground();autoNotice(e.message);});return;}
    const at=Date.now()+AUTO_DELAY_MS;
    autoPending={id,finished,at,timer:setTimeout(()=>runAutoNext(id,finished).catch(e=>{endAutoBackground();autoNotice(e.message);}),AUTO_DELAY_MS)};
    showContinuation().catch(()=>{});
  }
  let autoMessage='';
  let autoMessageDone=false;
  function autoNotice(text,done=false){autoMessage=text;autoMessageDone=done;if(typeof log==='function')log('Builder Auto: '+text);showContinuation().catch(()=>{});if(typeof pushMiniProgress==='function')pushMiniProgress().catch(()=>{});}
   
  function autoStatus(){return autoRun.on&&autoMessage?(autoMessageDone?'All done: ':'Waiting for you: ')+autoMessage:'';}
  async function runAutoNext(id,finished){
    autoPending=null;
    if(running)return;
    if(!autoRun.on){endAutoBackground();return;}
    const p=(await store('getAll')).find(x=>x.id===id);if(!p?.project){endAutoBackground();return;}
    const next=autoNextStep(p);
    if(next.stop){endAutoBackground();autoNotice(next.stop,Boolean(next.done));
       
       
      if(next.done&&!await factoryStoryDone(p))scheduleAutoCompletion(p);
      else if(!next.done)await factoryStoryProblem(p.id,next.stop);
      if(typeof notifyUser==='function'&&!await factoryOwns(p.id))await notifyUser('0xFlow Builder',next.stop);
      return;}
     
     
    if(next.missing?.some(x=>finished.ids.includes(x))){endAutoBackground();autoNotice('Some '+next.label+' were not saved. Check the project, then continue.');await factoryStoryProblem(p.id,'some '+next.label+' were not saved');return;}
    if(next.stage==='videos'&&finished.stage==='videos'){endAutoBackground();await factoryStoryProblem(p.id,'some videos were not saved');return;}
    if(next.stage==='videos'&&globalThis.MobileFlowPilot?.supportsStory?.(p)&&!(await factoryOwns(p.id))){
      endAutoBackground();await saveAutoRun({on:false});
      autoNotice('Starting Flow videos in the mobile background queue…');
      await globalThis.MobileFlowPilot.startStory(p.id);return;
    }
    autoNotice('Starting '+next.label+'…');
     
     
    quietLoad=true;let loaded;try{loaded=await next.run();}finally{quietLoad=false;}
    if(loaded){autoMessage='';await startQueue();}
    else if(next.stage==='videos'){const completed=(await store('getAll')).find(x=>x.id===id);if(completed?.state==='videos_finished'){endAutoBackground();autoNotice(autoNextStep(completed).stop,true);if(!await factoryStoryDone(completed))scheduleAutoCompletion(completed);}}
  }
  function writingProject(records,current){if(!current)return null;const root=current.parentProjectId||current.id;return records.filter(p=>(p.id===root||p.parentProjectId===root)&&['queued','running'].includes(p.state)).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))[0]||null;}
  function renderWritingStatus(p,records){
    continuation.replaceChildren();continuation.hidden=false;
    const ideas=p.kind==='topics'||p.setup?.topicMode==='Suggest five ideas';const active=['queued','running'].includes(p.state),number=Number(p.setup?.partNumber||1),series=Number(p.setup?.partsTotal||1)>1,parent=records.find(x=>x.id===p.parentProjectId),label=ideas?'Your story ideas':series?'Part '+number:'Your story';
    const row=el('div',undefined,'fb-writing-row'),icon=el('span','✎','fb-writing-pencil'),copy=el('div',undefined,'fb-writing-copy');icon.setAttribute('aria-hidden','true');
    copy.append(el('strong',active?(p.state==='queued'?label+' is queued':ideas?'Finding five story ideas…':label+' is writing…'):'Build '+p.state),el('small',parent?.project?.title||p.setup?.topic||'Preparing your scene package'));row.append(icon,copy);icon.classList.toggle('is-writing',active);continuation.append(el('small',ideas?'BUILDER · IDEA SUGGESTIONS':'BUILDER · STORY CREATION','fb-continue-label'),row);
    if(active){const track=el('div',undefined,'fb-writing-track'),fill=el('div');fill.style.width=buildProgress(p)+'%';track.append(fill);track.setAttribute('aria-label',ideas?'Estimated idea suggestion progress':'Estimated story writing progress');continuation.append(track,el('small',buildProgress(p)+(ideas?'% estimated · Ideas only. Your daily story allowance is unchanged.':'% estimated · Prompts are being prepared. Images and videos start later.')));scheduleBuildWatch();}else{continuation.append(el('small',p.error||'Open the build to review its status.'));if(['failed','cancelled'].includes(p.state)){const actions=el('div',undefined,'fb-actions');actions.append(button('Try again',()=>retryBuild(p)),button('Delete this part',()=>deleteFailedPart(p)));continuation.append(actions);}}
    const links=el('div',undefined,'fb-continue-links');links.append(button(active?(ideas?'View suggestion progress ↗':'View writing progress ↗'):'View build ↗',async()=>{switchTab(dialog.id,$('builderTabBtn'));await openProject(p);}),button('Open projects →',async()=>{switchTab(dialog.id,$('builderTabBtn'));await home('projects');}));continuation.append(links);
  }
   
  function autoControls(id){
    const box=el('div',undefined,'fb-auto');
    if(autoPending?.id===id){const wait=el('div',undefined,'fb-auto-wait');const secs=Math.max(1,Math.ceil((autoPending.at-Date.now())/1000));wait.append(el('span','Next step starts in '+secs+' s'),button('Cancel',()=>{cancelAutoNext();endAutoBackground();autoNotice('Auto run cancelled for this step.');}));box.append(wait);clearTimeout(autoTick);autoTick=setTimeout(()=>{if(autoPending?.id===id)showContinuation().catch(()=>{});},1000);}
    else if(autoMessage&&autoRun.on)box.append(el('small',autoMessage,'fb-auto-note'));
    return box;
  }
  async function showContinuation(){
    if(!continuation)return;
    const revision=++continuationRevision;
    const {facelessActiveProjectId:id,facelessDismissedProjectId:dismissed}=await chrome.storage.local.get(['facelessActiveProjectId','facelessDismissedProjectId']);
    if(dismissed===id&&!running){if(revision===continuationRevision)continuation.hidden=true;return;}
    const records=await store('getAll');let p=records.find(x=>x.id===id);p=writingProject(records,p)||p;if(revision!==continuationRevision)return;
    if(p&&!p.project){renderWritingStatus(p,records);return;}
    if(p?.kind==='manual'){continuation.replaceChildren();continuation.hidden=false;continuation.append(el('strong','Manual project'),userText('small',p.project.title),button('Open Story Workspace',()=>openStoryWorkspace(p)),button('View project / retry unfinished',()=>openManualProject(p).then(()=>switchTab(dialog.id,$('builderTabBtn')))));return;}
    if(!p?.project)return;continuation.replaceChildren();continuation.hidden=false;
    const assets=p.project.assets.filter(x=>(!p.media?.[x.id]||(p.redoIds||[]).includes(x.id))),scenes=p.setup.exportProfile==='Recurring assets + video'?[]:p.project.scenes.filter(x=>(!p.media?.[x.id]||(p.redoIds||[]).includes(x.id)));
    const imageOnly=p.setup.exportProfile==='Image prompts only',failed=queue.some(x=>x.builderProjectId===id&&x.status==='error');
    let status,help,label,run;
    if(assets.length){status=failed?'Reference images need attention':'Reference images in progress';help=assets.length+' reference images still needed. Saved images are kept.';label='Generate '+assets.length+' missing references →';run=()=>loadImages(p,'assets');}
    else if(scenes.length){status=failed?'Scene images need attention':p.project.assets.length?'✓ Reference images ready':'Your scene frames are next';help='Next: create '+scenes.length+' scene frames using your saved images.';label=failed?'Retry '+scenes.length+' missing scene images →':'Generate scene images →';run=()=>loadImages(p,'scenes');}
    else if(!p.imagesReviewed){status='✓ Scene images ready';help='Review your images before generating videos.';label='Review & approve images →';}
    else if(imageOnly){status='✓ Images approved';help='Your images are ready to save.';label='Save finished images →';}
    else if(p.state==='videos_finished'){status='✓ Video generation complete';help='Your clips were saved by the generation queue.';label=B.partAction(p.setup)?B.partAction(p.setup).label:'View project →';}
    else if(queue.some(x=>x.builderProjectId===id&&x.builderSceneId&&x.status!=='done')&&queue.some(x=>x.builderProjectId===id&&x.builderSceneId&&['done','error','skipped'].includes(x.status))){status='Videos need attention';help='Retry only failed or unfinished clips; saved clips are kept.';label='Retry unfinished videos →';run=async()=>{if(running)throw Error('Wait for the active run to finish.');const completed=await savedVideoIds(p);p.videoDoneIds=completed;await store('put',p);for(const item of queue)if(item.builderProjectId===id){if(completed.includes(item.builderSceneId))item.status='done';else if(item.status!=='done'){item.status='pending';item.attempts=0;}}renderQueue();schedulePersist();return true;};}
    else{status='✓ Images reviewed and approved';help='Next: generate videos from your approved images.';label='Generate videos →';run=()=>loadVideos(p);}
    const activity=continuationActivity(queue,id,running);
     
     
    if(autoRun.on&&(activity||autoPending?.id===id)){continuation.hidden=true;continuation.replaceChildren();return;}
    if(activity){status=activity.label+'…';help=activity.done+' / '+activity.total+' saved. The next step unlocks when this run finishes.';label=activity.label+'… '+activity.done+'/'+activity.total;}
    else if(!p.imagesReviewed&&!assets.length&&!scenes.length&&reviewProjectId===id)label='Approve reviewed images →';
    continuation.append(el('small','CONTINUE YOUR BUILDER PROJECT','fb-continue-label'),userText('strong',p.project.title),el('div',status,'fb-continue-status'),el('small',help));
    const actions=el('div',undefined,'fb-actions');const next=button(label,async()=>{try{if(running)throw Error('Wait for the active generation to finish.');next.disabled=true;if(p.state==='videos_finished'&&B.partAction(p.setup)){await continuePart(p);}else if(run){if(await run())await startQueue();}else if(!p.imagesReviewed){if(reviewProjectId===id)await approve(p);else{reviewProjectId=id;await showContinuation();}}else if(imageOnly&&p.imagesReviewed)await exportImages(p);else{await viewContinuationProject(p);}}catch(e){notice.textContent=e.message;}finally{next.disabled=running;}});next.classList.add('fb-primary');next.disabled=running;next.classList.toggle('fb-stage-running',Boolean(activity));next.setAttribute('aria-busy',String(Boolean(activity)));
    const partAction=B.partAction(p.setup);if(imageOnly&&p.imagesReviewed&&partAction)actions.append(button(partAction.label,()=>continuePart(p)));
    actions.append(next);continuation.append(actions);
    const auto=autoControls(id);if(auto.childElementCount)continuation.append(auto);
    if(!activity&&reviewProjectId===id&&!p.imagesReviewed&&!assets.length&&!scenes.length){const previews=el('div',undefined,'fb-inline-review');for(const item of reviewImages(p)){const image=el('img');image.alt=item.id;image.src=URL.createObjectURL(p.media[item.id].blob);image.onload=()=>URL.revokeObjectURL(image.src);const card=el('div');card.append(image,el('small',item.id));previews.append(card);}continuation.append(el('small','Check faces, outfits and each scene before approving.'),previews);}
    const links=el('div',undefined,'fb-continue-links');links.append(button('View project ↗',()=>viewContinuationProject(p)),button('Open projects →',async()=>{switchTab(dialog.id,$('builderTabBtn'));await home('projects');}));continuation.append(links);
    const notice=el('small','','fb-message');notice.setAttribute('aria-live','polite');continuation.append(notice);
  }
   
   
  const FACTORY_KEY='facelessFactory',factoryModule=()=>import('./lib/factory.mjs');
  let factoryBusy=false,factoryFlowPreparing=false,factoryTimer=null,factoryLock=null,factoryShown=false,factoryWrites=Promise.resolve();
  async function factoryGet(){return (await chrome.storage.local.get([FACTORY_KEY]))[FACTORY_KEY]||null;}
  async function factoryPut(f,requireRunning=false){
    const snapshot=structuredClone(f),write=factoryWrites.catch(()=>{}).then(async()=>{
      if(requireRunning){const current=await factoryGet();if(!current||current.id!==snapshot.id||current.status!=='running')throw Error('Factory stopped or changed; unfinished work is kept.');}
      await chrome.storage.local.set({[FACTORY_KEY]:snapshot});
    });factoryWrites=write;await write;if(factoryShown&&dialog.open)factoryScreen().catch(()=>{});
  }
  async function restoreFactory(){
    const f=await factoryGet();if(f?.status!=='running')return;
    if(Number.isFinite(f.retryAt)&&!f.stories.some(x=>['building','running','exporting'].includes(x.status))){await factoryAwake(true);factoryLater(250);return;}
    f.status='stopped';f.stopReason='The panel was closed while the Factory was running. Press Resume Factory to continue.';
    for(const x of f.stories)if(['building','running','exporting'].includes(x.status)){x.status='paused';x.reason='interrupted';}
    await factoryPut(f);
  }
  function factorySay(text){if(typeof log==='function')log('Factory: '+text);}
  async function factoryWaitHourly(f,index,reason){
    const latest=await factoryGet();if(!latest||latest.id!==f.id||latest.status!=='running')return;f=latest;
    const F=await factoryModule(),wait=F.scheduleHourlyRetry(f,index,reason);await factoryPut(f,true);
    factorySay('Hourly limit: retrying automatically at '+new Date(f.retryAt).toLocaleTimeString()+'.');factoryLater(wait.ms);
  }
  async function factoryWaitMaintenance(f,index,reason){
    const latest=await factoryGet();if(!latest||latest.id!==f.id||latest.status!=='running')return;f=latest;
    const F=await factoryModule(),wait=F.scheduleMaintenanceRetry(f,index,reason);await factoryPut(f,true);
    factorySay('System maintenance: the next story waits and is tried again at '+new Date(f.retryAt).toLocaleTimeString()+'.');factoryLater(wait.ms);
  }
  async function factoryOwns(projectId){const f=await factoryGet();return !!f&&f.status==='running'&&f.stories.some(x=>x.projectId===projectId&&['running','building','exporting'].includes(x.status));}
  function factoryLater(ms=1500){clearTimeout(factoryTimer);factoryTimer=setTimeout(()=>factoryStep().catch(e=>factorySay(e.message||String(e))),ms);}
  async function factoryAwake(on){
     
    try{if(on&&!factoryLock&&navigator.wakeLock)factoryLock=await navigator.wakeLock.request('screen');if(!on&&factoryLock){await factoryLock.release();factoryLock=null;}}catch{}
  }
  async function pollJob(id,until,assertCurrent=async()=>{}){
    for(let i=0;i<300;i++){
      await assertCurrent();const j=await request('/builder/jobs/'+id);await assertCurrent();if(until(j))return j;
      if(['failed','cancelled'].includes(j.state))throw Object.assign(Error(j.error||'AI Story could not write this story.'),{job:j});
      await new Promise(r=>setTimeout(r,4000));
    }
    throw Error('AI Story took more than 20 minutes to write this story.');
  }
  async function factoryHalt(f,reason){const current=await factoryGet();if(!current||current.id!==f.id)return;if(current.status!=='running'){if(current.status==='stopped')await factoryAwake(false);return;}f.status='stopped';f.stopReason=reason;f.endedAt=Date.now();await factoryPut(f,true);await factoryAwake(false);factorySay('stopped: '+reason);if(typeof notifyUser==='function')await notifyUser('0xFlow Factory stopped',reason);}
  async function factoryStart(options){
    const F=await factoryModule(),allowed=await factoryAllowedNow();if(!allowed.ok)throw Error(allowed.reason);
    const existing=await factoryGet();if(existing?.status==='running')throw Error('A Factory run is already in progress.');
     
     
    const features=typeof featureAllowance==='function'?await featureAllowance(true):null;
    if(allowed.trial){
      const trial=features?.factory;
      if(trial?.included&&!trial.unlimited&&trial.remaining<1){
        if(typeof upgradeNudge==='function')upgradeNudge('Discord Pro: this month\'s free Factory run is used. '+(typeof PRO_PITCH==='string'?PRO_PITCH:''),'factory');
        return false;
      }
    }
     
    if(allowed.trial&&options?.switchAccounts&&(options.accounts||[]).length>2)throw Error('Discord Pro switches between 2 Flow accounts. Upgrade to paid Pro for up to 10.');
    const f=F.createFactory(options);
    if(features?.factoryAdmission===true)f.factoryRunId=crypto.randomUUID();
    if(f.switching)await factoryUseAccount(f.switching.accounts[0]);
    await factoryPut(f);
    if(allowed.trial&&!f.factoryRunId&&typeof featureRecord==='function')featureRecord('factory',1);
    factorySay('started: '+(f.series?(F.seriesTotal(f)>1?F.seriesTotal(f)+' series of '+f.parts+' parts.':'a series of '+f.stories.length+' parts.'):f.stories.length+(f.stories.length===1?' story.':' stories.')));await factoryAwake(true);factoryLater(200);
    return true;
  }
   
   
  async function factoryUseAccount(n){
    const F=await factoryModule(),url=F.flowAccountUrl(n);
    const open=(await chrome.tabs.query({url:['https://flow.google.com/*','https://flow.google/*','https://labs.google/fx/*']}).catch(()=>[]))
      .filter(t=>/^https:\/\/(?:flow\.google(?:\.com)?(?:\/|$)|labs\.google\/fx\/(?:[a-z-]+\/)?tools\/flow(?:\/|$))/i.test(t.url||''))
      .sort((a,b)=>(b.lastAccessed||0)-(a.lastAccessed||0));
    const tab=open[0]?await chrome.tabs.update(open[0].id,{url}):await chrome.tabs.create({url,active:false});
    for(let i=0;i<45;i++){
      await new Promise(r=>setTimeout(r,1000));
      const t=await chrome.tabs.get(tab.id).catch(()=>null);if(!t)throw Error('the Flow tab was closed');
      if(t.status==='complete'&&/^https:\/\/(?:flow\.google|labs\.google)/i.test(t.url||'')&&F.flowAccountOf(t.url)===Number(n))return t;
    }
    throw Error('Flow did not open on that account');
  }
  async function factoryAllowedNow(){await window.FlowGoogleSignIn?.refresh?.();return (await factoryModule()).factoryAllowed(window.FlowGoogleSignIn?.current?.());}
  async function factoryFlowTab(items){
    const f=await factoryGet();if(!f||f.status!=='running')return null;
    const ids=new Set(items.filter(x=>x.status==='pending').map(x=>x.builderProjectId).filter(Boolean));
    const owned=f.stories.map((s,i)=>({s,i})).filter(x=>ids.has(x.s.projectId)&&['running','building'].includes(x.s.status));
    if(!owned.length)return null;
    if(owned.length!==1||ids.size!==1)throw Error('Factory must generate one saved part at a time');
    if(factoryFlowPreparing)throw Error('Factory is already opening this part’s Flow project. Wait for it to finish.');
    factoryFlowPreparing=true;
    const {s:story,i:index}=owned[0];
    const active=async()=>{const current=await factoryGet();if(!current||current.id!==f.id||current.status!=='running'||current.stories[index]?.projectId!==story.projectId)throw Error('Factory stopped or changed while opening Flow');};
    try{
      const F=await factoryModule(),P=await import('./lib/factory-flow-project.mjs');
       
       
      const realClick=!!chrome.debugger&&typeof flowCdpClick==='function',phone=typeof flowMobileUa==='function'&&flowMobileUa();
      const tab=await P.ensureFactoryFlowProject(f,index,{tabs:chrome.tabs,account:F.currentAccount(f),inspect:id=>exec(id,P.factoryFlowPage,[!realClick]),click:realClick?(id,at)=>flowCdpClick(id,at.x,at.y):null,scriptClick:realClick&&phone?id=>{factorySay('the tap on New project opened no project; pressing it the old way.');return exec(id,P.factoryFlowPage,[true]);}:null,sleep:ms=>new Promise(r=>setTimeout(r,ms)),assertActive:active,save:async()=>{await active();const current=await factoryGet();current.stories[index].flowProjects=story.flowProjects;await factoryPut(current,true);}});
      factorySay('part '+(index+1)+' uses its own Flow project.');return tab;
    }catch(error){
      const current=await factoryGet();
      if(current?.id===f.id&&current.status==='running'){current.stories[index].status='paused';current.stories[index].reason=error.message;await saveAutoRun({on:false});await factoryHalt(current,'Flow project setup: '+error.message);}
      throw error;
    }finally{factoryFlowPreparing=false;}
  }
  async function factoryStep(){
    if(factoryBusy||running){const waiting=await factoryGet();if(waiting?.status==='running'&&Number.isFinite(waiting.retryAt))factoryLater(3000);return;}factoryBusy=true;
    try{
      const F=await factoryModule(),f=await factoryGet();if(!f||f.status!=='running')return;
      const assertCurrent=async()=>{const current=await factoryGet();if(!current||current.id!==f.id||current.status!=='running')throw Error('Factory stopped or changed; unfinished work is kept.');};
      const put=()=>factoryPut(f,true);
      const step=F.nextStep(f);
      if(step.kind==='cooldown')return factoryLater(step.ms);
      if(step.kind==='suggest-topics'){
        const template=templates.find(t=>t.id===f.templateId),history=await ideaHistory();
        const setup=B.validateSetup({...f.answers,topicMode:'Suggest five ideas',topic:'Suggest five concrete, engaging ideas for this template.',presetContext:[(f.answers.presetContext||'').slice(0,500),'Suggest genuinely new stories. Avoid these previous ideas: '+avoidIdeas(history.flatMap(x=>x.topics||[]))].join('\n').slice(0,1500)});
        factorySay('asking AI Story for topics ('+(template?.title||'template')+')…');
        let j;try{await assertCurrent();j=await request('/builder/jobs',{setup,requestId:crypto.randomUUID(),templateId:f.templateId,kind:'topics'});}
        catch(e){if(e.code==='MAINTENANCE')return factoryWaitMaintenance(f,-1,e.message);if(/hourly limit/i.test(e.message||''))return factoryWaitHourly(f,-1,e.message);return factoryHalt(f,'Topics could not be requested: '+e.message);}
        let done;try{done=await pollJob(j.jobId||j.id,x=>Array.isArray(x.topics)&&x.topics.length>0,assertCurrent);}catch(e){return factoryHalt(f,'Topics could not be suggested: '+e.message);}
        await rememberIdeas(done);F.fillTopics(f,done.topics||[]);await put();return factoryLater();
      }
      if(step.kind==='build'){
        const allowed=await factoryAllowedNow();if(!allowed.ok)return factoryHalt(f,allowed.reason);
        const story=f.stories[step.index];story.status='building';story.reason='';await put();
        factorySay('writing '+(f.series?F.storyLabel(f,step.index).toLowerCase():'story '+(step.index+1)+' of '+f.stories.length)+': '+story.topic.slice(0,60));
        let setup;try{setup=B.validateSetup({...f.answers,topic:story.topic,topicMode:'Existing topic',partsTotal:f.series?String(f.parts||f.stories.length):'1'});}catch(e){F.storyEnded(f,step.index,'failed','setup: '+e.message);await put();return factoryLater();}
        const requestId=story.requestId ||= crypto.randomUUID(),factoryFields=f.factoryRunId?{factoryRunId:f.factoryRunId}:{};let j;
        await put();
        try{await assertCurrent();j=await request('/builder/jobs',{setup,requestId,templateId:f.templateId,kind:'project',...factoryFields});}
        catch(e){const msg=e.message||String(e);if(e.code==='MAINTENANCE')return factoryWaitMaintenance(f,step.index,msg);if(/hourly limit/i.test(msg))return factoryWaitHourly(f,step.index,msg);
          if(e.code==='FEATURE_LIMIT'||/daily .*limit|allowance is used up/i.test(msg))return factoryHalt(f,(F.storyEnded(f,step.index,'daily-limit',msg),msg));
          F.storyEnded(f,step.index,'failed','AI Story: '+msg);await put();return factoryLater();}
        const record={...j,setup,requestId,target:f.target,templateId:f.templateId,media:{},factoryId:f.id,...factoryFields,...(f.storyboard?{sceneImageMode:'sheets'}:{})};
        await store('put',record);story.projectId=record.id;await put();
        try{await pollJob(record.jobId||record.id,x=>!!x.project,assertCurrent);}catch(e){F.storyEnded(f,step.index,'failed','AI Story: '+e.message);await put();return factoryLater();}
        await assertCurrent();await refresh(record);
      }
      if(step.kind==='continue'){
         
        const allowed=await factoryAllowedNow();if(!allowed.ok)return factoryHalt(f,allowed.reason);
        const story=f.stories[step.index],prev=f.stories[step.index-1],pp=(await store('getAll')).find(x=>x.id===prev?.projectId);
        const fail=async msg=>{const r=F.storyEnded(f,step.index,'failed',msg);await put();return r.action==='stop'?factoryHalt(f,r.reason):factoryLater();};
        const part=F.partOf(f,step.index);
        const incomplete=prev?.status==='incomplete'&&F.canContinueWrittenPart(pp);
        if(!pp?.project||(pp.state!=='videos_finished'&&!incomplete))return fail('Part '+(part-1)+' has no approved written story and references for continuation');
        story.status='building';story.reason='';await put();factorySay('writing '+F.storyLabel(f,step.index)+'…');
        let child;
        try{await assertCurrent();child=await continuePart(pp,{factory:true,allowIncompleteMedia:incomplete,factoryRunId:f.factoryRunId});}
        catch(e){const msg=e.message||String(e);if(e.code==='MAINTENANCE')return factoryWaitMaintenance(f,step.index,msg);if(/hourly limit/i.test(msg))return factoryWaitHourly(f,step.index,msg);if(e.code==='FEATURE_LIMIT'||/daily .*limit|allowance is used up/i.test(msg))return factoryHalt(f,(F.storyEnded(f,step.index,'daily-limit',msg),msg));return fail('Part '+part+': '+msg);}
        if(!child)return fail('Part '+part+' was not written');
        story.projectId=child.id;await put();
        if(!child.project){try{await pollJob(child.jobId||child.id,x=>!!x.project,assertCurrent);}catch(e){return fail('AI Story: '+e.message);}await assertCurrent();await refresh(child);}
      }
      if(step.kind==='build'||step.kind==='resume'||step.kind==='continue'){
        const story=f.stories[step.index];let p=(await store('getAll')).find(x=>x.id===story.projectId);
        if(!p?.project){F.storyEnded(f,step.index,'failed','the written story was not found');await put();return factoryLater();}
        if(p.libraryCastReview)p=await autoApplySavedCast(p);
        const next=autoNextStep(p);
        if(next.stop&&next.done){story.status='running';await put();if(!await factoryStoryDone(p))factoryLater();return;}
        if(next.stop){F.storyEnded(f,step.index,'failed',next.stop);await put();return factoryLater();}
        story.status='running';story.account=(await factoryModule()).currentAccount(f);
         
        const freshChat=!story.chatgptNewChat&&!(f.series&&F.partOf(f,step.index)>1);story.chatgptNewChat=true;await put();
        if(freshChat&&typeof chatgptStartFreshChat==='function')chatgptStartFreshChat();
        factorySay('story '+(step.index+1)+': '+next.label+'…');
         
        await assertCurrent();await startFromProject(p,true,async()=>{quietLoad=true;try{return await next.run();}finally{quietLoad=false;}});
        return;
      }
      if(step.kind==='finish'){F.finish(f);await put();await factoryAwake(false);const lines=F.report(f);factorySay(lines.join(' · '));if(typeof notifyUser==='function')await notifyUser('0xFlow Factory finished',lines.join('\n'));}
    }finally{factoryBusy=false;}
  }
   
  async function factoryStoryDone(p){
    const F=await factoryModule(),f=await factoryGet();if(!f||f.status!=='running')return false;
    const index=f.stories.findIndex(x=>x.projectId===p.id);if(index<0)return false;
    F.storyEnded(f,index,'finished');await factoryPut(f,true);factorySay('story '+(index+1)+' videos done, exporting the MP4…');
    await chrome.storage.local.set({facelessDismissedProjectId:p.id});
    if(onPhone()){f.stories[index].status='done';f.stories[index].reason='videos saved; on phones the MP4 is not exported automatically, export it in Story Workspace';
      await factoryPut(f,true);factorySay('story '+(index+1)+' videos saved; export the MP4 in Story Workspace.');factoryLater(3000);return true;}
    await chrome.tabs.create({url:chrome.runtime.getURL('story-workspace.html?project='+encodeURIComponent(p.id)+'&factoryExport=1'),active:false});
    return true;
  }
  async function factoryExportDone(message){
    const F=await factoryModule(),f=await factoryGet();if(!f||f.status!=='running')return;
    const index=f.stories.findIndex(x=>x.projectId===message.projectId&&x.status==='exporting');if(index<0)return;
    if(message.ok){F.storyEnded(f,index,'exported');factorySay('story '+(index+1)+' exported.');}
    else{f.stories[index].status='done';f.stories[index].reason='videos saved; the MP4 export failed ('+String(message.error||'').slice(0,120)+'), export it in Story Workspace';factorySay('story '+(index+1)+' export failed: '+message.error);}
    await factoryPut(f,true);factoryLater(3000);
  }
  async function factoryStoryProblem(projectId,reason){
    const F=await factoryModule(),f=await factoryGet();if(!f||f.status!=='running')return;
    const index=f.stories.findIndex(x=>x.projectId===projectId&&x.status==='running');if(index<0)return;
    if(/were not saved/i.test(reason)){const retry=F.scheduleMediaRetry(f,index,reason);if(retry){await factoryPut(f,true);factorySay('story '+(index+1)+': '+f.stories[index].reason+' at '+new Date(f.retryAt).toLocaleTimeString()+'.');return factoryLater(retry.ms);}}
    const p=(await store('getAll')).find(x=>x.id===projectId),kind=F.canContinueWrittenPart(p)?'media-incomplete':'failed';
    const r=F.storyEnded(f,index,kind,reason);await factoryPut(f,true);if(r.action==='stop')return factoryHalt(f,r.reason);factorySay('story '+(index+1)+(kind==='media-incomplete'?' needs attention; continuing. ':' skipped: ')+reason);factoryLater(5000);
  }
   
   
  let reverseRun=null,reverseDesk=null;
   
   
  function dubmeScreen(){
    clear();
    const wrap=el('div',undefined,'fb-dubme');
    const back=button('Back',()=>home());back.className='fb-vr-ghost';back.style.marginBottom='10px';
    const frame=document.createElement('iframe');frame.className='fb-dubme-frame';frame.title='DUBME';frame.src='dubme/index.html?embed=1';
    Object.assign(frame.style,{display:'block',width:'100%',height:'640px',border:'0',background:'transparent'});
    let resize=null;
    frame.addEventListener('load',()=>{try{const doc=frame.contentDocument;const fit=()=>{if(!frame.isConnected){resize?.disconnect();return;}frame.style.height=Math.max(420,Math.ceil(doc.body.scrollHeight))+'px';};resize?.disconnect();resize=new ResizeObserver(fit);resize.observe(doc.body);fit();}catch{frame.style.height='900px';}});
    wrap.append(back,frame);body.append(wrap);
  }
   
   
   
  let ownVoice=null;
  const OWN_VOICE_PREFS='ownVoicePrefs',OWN_VOICE_CSS='.fb-ov{display:grid;gap:12px}.fb-ov-parts{display:grid;gap:8px}.fb-ov-part{display:grid;gap:6px}.fb-ov-part p{margin:0;font-size:12px;color:#d8cfe8}.fb-ugc-sec label.fb-ov-pick{display:flex!important;align-items:center;gap:8px}.fb-ov-pick input{width:36px!important;min-width:36px!important;height:20px!important;min-height:20px!important;padding:0!important;margin:0!important;flex:none!important}.fb-ov-pick strong{flex:1;min-width:0;line-height:1.3}.fb-ov-done{color:#7ee2a8}#builderTabPanel .fb-ov-top{margin:0}#builderTabPanel .fb-ov>*,#builderTabPanel .fb-ov-step>*{min-width:0}#builderTabPanel .fb-ov-step[hidden]{display:none}#builderTabPanel .fb-ov label.fb-ov-pick,#builderTabPanel .fb-ov .fb-ugc-grid label{margin:0}#builderTabPanel .fb-ov-hero{position:relative;display:flex;align-items:center;gap:14px;padding:14px 14px 14px 10px;border:1px solid #a274ff4d;border-radius:16px;background:radial-gradient(120% 140% at 0% 0%,#2a2147 0%,#181427 55%,#141220 100%);box-shadow:inset 0 1px 0 #ffffff12,0 8px 24px #0006;overflow:hidden}#builderTabPanel .fb-ov-hero::after{content:"";position:absolute;right:-40px;top:-40px;width:140px;height:140px;border-radius:50%;background:radial-gradient(#3ee6c829,transparent 70%);pointer-events:none}#builderTabPanel .fb-ov-hero-art{flex:none;width:84px;height:84px;filter:drop-shadow(0 0 10px #9be37a40)}#builderTabPanel .fb-ov-hero-copy{min-width:0;display:grid;gap:4px}#builderTabPanel .fb-ov-hero h3{margin:0;font:700 17px/1.2 "0xFlow Inter","Segoe UI",system-ui,sans-serif;letter-spacing:-.2px;color:#fff}#builderTabPanel .fb-ov-sub{margin:0;font-size:12px;color:#cfc6e6}#builderTabPanel .fb-ov-how{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0 0;padding:0;list-style:none}#builderTabPanel .fb-ov-how li{display:inline-flex;align-items:center;gap:5px;padding:3px 8px 3px 3px;border:1px solid #ffffff1c;border-radius:99px;background:#ffffff0a;font-size:10.5px;color:#e4dcf5;white-space:nowrap}#builderTabPanel .fb-ov-how b{display:grid;place-items:center;width:16px;height:16px;border-radius:50%;background:linear-gradient(135deg,#9be37a,#3ee6c8);color:#13101c;font-size:9.5px;font-weight:800}#builderTabPanel .fb-ov-step{position:relative;gap:10px;padding:12px;border-radius:14px;transition:opacity .2s,border-color .2s}#builderTabPanel .fb-ov-step[data-state=active]{border-color:#a274ff80;box-shadow:0 0 0 1px #a274ff26,0 6px 18px #0005}#builderTabPanel .fb-ov-step[data-state=locked]{opacity:.55}#builderTabPanel .fb-ov-step-head{display:flex;align-items:center;gap:9px;margin:0;font:650 13.5px/1.25 "0xFlow Inter","Segoe UI",system-ui,sans-serif;letter-spacing:0;text-transform:none;color:#f1ecfb}#builderTabPanel .fb-ov-step-title{flex:none}#builderTabPanel .fb-ov-badge{flex:none;display:grid;place-items:center;width:24px;height:24px;border-radius:50%;border:1px solid #ffffff2e;background:#221d33;color:#cfc6e6;font-size:12px;font-weight:800}#builderTabPanel .fb-ov-step[data-state=active] .fb-ov-badge{border-color:transparent;background:linear-gradient(135deg,#c0a1ff,#8ce3dc);color:#171020;box-shadow:0 0 10px #a274ff80}#builderTabPanel .fb-ov-step[data-state=done] .fb-ov-badge{border-color:#9be37a99;background:#9be37a26;color:#9be37a}#builderTabPanel .fb-ov-sum{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;font-size:11px;font-weight:500;color:#9be37a}#builderTabPanel .fb-ov-hint{margin:0;font-size:12px;line-height:1.4;color:#b9b0cc}#builderTabPanel .fb-ov-hint[hidden]{display:none}#builderTabPanel .fb-ov-file{position:absolute!important;width:1px!important;min-width:0!important;height:1px!important;min-height:0!important;padding:0!important;border:0!important;opacity:0;overflow:hidden;clip:rect(0 0 0 0);pointer-events:none}#builderTabPanel .fb-ov-drop{display:grid;justify-items:center;gap:4px;padding:18px 12px 16px;border:1.5px dashed #a274ff80;border-radius:14px;background:linear-gradient(180deg,#a274ff12,#3ee6c80a);text-align:center;cursor:pointer;transition:border-color .18s,background .18s,box-shadow .18s}#builderTabPanel .fb-ov-drop[hidden],#builderTabPanel .fb-ov-chip[hidden],#builderTabPanel .fb-ov-progress[hidden],#builderTabPanel .fb-ov-error[hidden],#builderTabPanel .fb-ov-success[hidden],#builderTabPanel .fb-ov-or[hidden]{display:none}#builderTabPanel .fb-ov-drop:hover,#builderTabPanel .fb-ov-over .fb-ov-drop{border-color:#9be37a;background:linear-gradient(180deg,#9be37a1a,#3ee6c812);box-shadow:0 0 0 3px #9be37a1f}#builderTabPanel .fb-ov-drop:focus-visible{outline:2px solid #c4a2ff;outline-offset:2px}#builderTabPanel .fb-ov-over{border-color:#9be37a}#builderTabPanel .fb-ov-up{width:64px;height:64px;margin-bottom:2px;filter:drop-shadow(0 4px 12px #a274ff59)}#builderTabPanel .fb-ov-drop strong{font-size:14px;color:#fff}#builderTabPanel .fb-ov-or{font-size:12px;color:#cfc6e6}#builderTabPanel .fb-ov-or u{color:#8ee5df;text-underline-offset:2px}#builderTabPanel .fb-ov-formats{margin-top:4px;padding:2px 9px;border-radius:99px;background:#ffffff0d;font-size:10.5px;letter-spacing:.3px;color:#b9b0cc}#builderTabPanel .fb-ov-reading .fb-ov-up{animation:fb-ov-pulse 1.4s ease-in-out infinite}@keyframes fb-ov-pulse{50%{transform:translateY(-3px);opacity:.75}}#builderTabPanel .fb-ov-chip{display:flex;align-items:center;gap:10px;padding:10px;border:1px solid #9be37a4d;border-radius:12px;background:#9be37a0d}#builderTabPanel .fb-ov-chip-icon{flex:none;width:34px;height:34px;padding:8px;box-sizing:border-box;border-radius:10px;background:#9be37a24;color:#9be37a}#builderTabPanel .fb-ov-chip-info{flex:1;min-width:0;display:grid;gap:2px}#builderTabPanel .fb-ov-chip-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;color:#fff}#builderTabPanel .fb-ov-chip-meta{font-size:11px;color:#b9b0cc}#builderTabPanel .fb-ov-wave{display:block;width:100%;height:20px;margin-top:3px;fill:#8ee5df;opacity:.8}#builderTabPanel button.fb-ov-mini{flex:none;min-height:26px;padding:3px 10px;border:1px solid #ffffff26;border-radius:99px;background:#ffffff0d;color:#e9e4f6;font-size:11px;font-weight:600}#builderTabPanel button.fb-ov-mini:hover:not(:disabled){border-color:#c4a2ff;background:#a274ff26}#builderTabPanel button.fb-ov-mini:disabled{opacity:.45}#builderTabPanel .fb-ov-progress{display:grid;gap:7px;padding:10px;border:1px solid #3ee6c840;border-radius:12px;background:#3ee6c80d}#builderTabPanel .fb-ov-progress-top{display:flex;align-items:baseline;gap:8px}#builderTabPanel .fb-ov-status{flex:1;min-width:0;font-size:12px;font-weight:600;color:#e9fbf6}#builderTabPanel .fb-ov-elapsed{flex:none;font-size:11px;font-variant-numeric:tabular-nums;color:#8ee5df}#builderTabPanel .fb-ov-bar{position:relative;height:5px;border-radius:99px;background:#ffffff14;overflow:hidden}#builderTabPanel .fb-ov-bar i{position:absolute;left:0;top:0;bottom:0;width:3%;border-radius:inherit;background:linear-gradient(90deg,#a274ff,#3ee6c8);transition:width .6s}#builderTabPanel .fb-ov-bar-busy i{width:35%;animation:fb-ov-slide 1.4s ease-in-out infinite}@keyframes fb-ov-slide{from{left:-35%}to{left:100%}}#builderTabPanel button.fb-ov-stop{border:1px solid #ff6b7a99;background:#ff6b7a1f;color:#ffd5da}#builderTabPanel .fb-ov-error{display:flex;align-items:flex-start;gap:9px;padding:10px;border:1px solid #ff6b7a80;border-radius:12px;background:#ff6b7a14}#builderTabPanel .fb-ov-error-icon{flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#ff6b7a;color:#1b0d10;font-size:12px;font-weight:900}#builderTabPanel .fb-ov-error>div{flex:1;min-width:0;display:grid;gap:2px}#builderTabPanel .fb-ov-error strong{font-size:12px;color:#ffe1e5;overflow-wrap:anywhere}#builderTabPanel .fb-ov-error small{font-size:11.5px;color:#f3c3ca}#builderTabPanel button.fb-ov-x{flex:none;min-height:0;width:22px;height:22px;padding:0;border:0;background:transparent;color:#ffd5da;font-size:16px;line-height:1}#builderTabPanel .fb-ov-pickbar{display:flex;align-items:center;gap:6px}#builderTabPanel .fb-ov-count{flex:1;font-size:12px;font-weight:600;color:#e9e4f6}#builderTabPanel .fb-ov-part{gap:8px;padding:11px;border:1px solid #ffffff17;border-radius:13px;background:#1a1726;transition:border-color .18s,background .18s}#builderTabPanel .fb-ov-part.fb-ov-chosen{border-color:#a274ff8c;background:linear-gradient(180deg,#211b35,#1a1726)}#builderTabPanel .fb-ov-pick strong{font-size:13px;color:#fff}#builderTabPanel .fb-ov-pill{flex:none;padding:2px 8px;border-radius:99px;background:#a274ff2e;border:1px solid #a274ff66;color:#e6dbff;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums}#builderTabPanel .fb-ov-secs{flex:none;font-size:11px;color:#8ee5df}#builderTabPanel .fb-ov-tags{display:flex;flex-wrap:wrap;gap:4px}#builderTabPanel .fb-ov-tag{padding:1px 7px;border-radius:6px;background:#3ee6c814;border:1px solid #3ee6c833;color:#b8f2e7;font-size:10.5px}#builderTabPanel .fb-ov-part p.fb-ov-quote{padding:7px 9px;border-left:2px solid #a274ff;border-radius:0 8px 8px 0;background:#ffffff08;font-size:12.5px;line-height:1.5;color:#e7e0f4}#builderTabPanel .fb-ov-part-foot{display:flex;align-items:center;gap:8px}#builderTabPanel button.fb-ov-listen{min-height:30px;padding:3px 12px;border-radius:99px;font-size:12px}#builderTabPanel button.fb-ov-listen.fb-ov-playing{border-color:#9be37a;background:#9be37a26;color:#e4ffd8;box-shadow:0 0 8px #9be37a59}#builderTabPanel .fb-ov-sticky{position:sticky;bottom:0;z-index:3;display:flex;align-items:center;gap:10px;margin:0 -12px;padding:10px 12px;border-top:1px solid #ffffff17;border-radius:0 0 14px 14px;background:#15121ff2;backdrop-filter:blur(6px);box-shadow:0 -8px 18px #0007}#builderTabPanel .fb-ov-sticky-note{flex:1;min-width:0;font-size:11px;color:#b9b0cc}#builderTabPanel .fb-ov-sticky button.fb-primary{flex:none;min-height:36px;padding:6px 16px;border-radius:10px}#builderTabPanel .fb-ov-success{display:grid;gap:6px;padding:12px;border:1px solid #9be37a73;border-radius:12px;background:linear-gradient(180deg,#9be37a1c,#9be37a08)}#builderTabPanel .fb-ov-success strong{font-size:14px;color:#e4ffd8}#builderTabPanel .fb-ov-success small{font-size:12px;color:#cfe8c4}#builderTabPanel .fb-ov button.fb-primary:disabled{opacity:.5;filter:grayscale(.3)}@media (max-width:400px){#builderTabPanel .fb-ov-hero{gap:10px;padding:12px 10px}#builderTabPanel .fb-ov-hero-art{width:64px;height:64px}#builderTabPanel .fb-ov-sum{display:none}}@media (prefers-reduced-motion:reduce){#builderTabPanel .fb-ov-reading .fb-ov-up,#builderTabPanel .fb-ov-bar-busy i{animation:none}#builderTabPanel .fb-ov-bar-busy i{left:0;width:100%;opacity:.5}#builderTabPanel .fb-ov-step,#builderTabPanel .fb-ov-drop,#builderTabPanel .fb-ov-part,#builderTabPanel .fb-ov-bar i{transition:none}}';
   
  const REVERSE_BUSY_FOR_OWN_VOICE='Video → Story is using Gemini right now. Wait for it to finish, then try again.',OWN_VOICE_BUSY_FOR_REVERSE='Own voice is writing down your words with Gemini right now. Wait for it to finish, or press Stop there, then try again.';
  async function ownVoiceScreen(){
    const V=await import('./lib/own-voice.mjs'),G=await import('./lib/own-voice-gemini.mjs');
    if(reverseRun)throw Error(REVERSE_BUSY_FOR_OWN_VOICE);
    const st=ownVoice ||= {file:null,seconds:0,audio:null,pauses:[],lines:[],picks:[],chosen:new Set(),templateId:'',language:'English and Tagalog',requestIds:{},done:{},run:null};
     
     
    if(document.getElementById('fb-ov-style')?.dataset.v!=='2'){document.getElementById('fb-ov-style')?.remove();const css=document.createElement('style');css.id='fb-ov-style';css.dataset.v='2';css.textContent=OWN_VOICE_CSS;document.head.append(css);}
    if(!st.prefsLoaded){st.prefsLoaded=true;try{const p=(await chrome.storage.local.get(OWN_VOICE_PREFS))[OWN_VOICE_PREFS];if(typeof p?.templateId==='string'&&p.templateId)st.templateId=p.templateId;if(B.LANGUAGES.includes(p?.language)&&p.language!=='Custom')st.language=p.language;}catch{}}
    const savePrefs=()=>chrome.storage.local.set({[OWN_VOICE_PREFS]:{templateId:st.templateId,language:st.language}}).catch(()=>{});
    clear();
    const NS='http://www.w3.org/2000/svg',sv=(tag,attrs={},...kids)=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);n.append(...kids);return n;};
    const grad=(id,a,b,x2='1',y2='1')=>sv('linearGradient',{id,x1:'0',y1:'0',x2,y2},sv('stop',{offset:'0','stop-color':a}),sv('stop',{offset:'1','stop-color':b}));
    const wrap=el('div',undefined,'fb-ov'),head=el('div',undefined,'fb-actions fb-ov-top');
    head.append(button('← AI Story',()=>{if(st.run)throw Error('Wait for the transcript to finish, or press Stop.');home();}));
     
    const hero=el('header',undefined,'fb-ov-hero'),heroCopy=el('div',undefined,'fb-ov-hero-copy'),how=el('ol',undefined,'fb-ov-how');
    const heroArt=sv('svg',{viewBox:'0 0 96 96',class:'fb-ov-hero-art','aria-hidden':'true'},
      sv('defs',{},sv('radialGradient',{id:'fbov-glow'},sv('stop',{offset:'0','stop-color':'#9be37a','stop-opacity':'.5'}),sv('stop',{offset:'.55','stop-color':'#8b5cf6','stop-opacity':'.22'}),sv('stop',{offset:'1','stop-color':'#8b5cf6','stop-opacity':'0'})),grad('fbov-mic','#c4a2ff','#8ee5df'),grad('fbov-ring','#9be37a','#a274ff','1','0')),
      sv('circle',{cx:'48',cy:'48',r:'47',fill:'url(#fbov-glow)'}),sv('circle',{cx:'48',cy:'48',r:'31',fill:'#1b1630',stroke:'url(#fbov-ring)','stroke-width':'1.6'}),
      ...[[13,40,16],[19,34,28],[25,38,20],[71,38,20],[77,33,30],[83,40,16]].map(([x,y,h])=>sv('rect',{x:String(x-1.5),y:String(y),width:'3',height:String(h),rx:'1.5',fill:x<48?'#9be37a':'#8ee5df',opacity:'.85'})),
      sv('rect',{x:'40',y:'25',width:'16',height:'29',rx:'8',fill:'url(#fbov-mic)'}),
      sv('path',{d:'M43 33h10M43 38h10M43 43h10',stroke:'#1b1630','stroke-width':'1.4','stroke-linecap':'round',opacity:'.55'}),
      sv('path',{d:'M34.5 45a13.5 13.5 0 0 0 27 0M48 58.5V67M41 68h14',fill:'none',stroke:'#e9e4f6','stroke-width':'2.4','stroke-linecap':'round'}));
    for(const [n,t] of [['1','Upload your voice'],['2','Gemini writes it down'],['3','Pick your best 45–60 s']]){const li=el('li');li.append(el('b',n),el('span',t));how.append(li);}
    heroCopy.append(el('h3','Own voice → Shorts'),el('p','Your real voice, turned into illustrated shorts.','fb-ov-sub'),how);hero.append(heroArt,heroCopy);
    wrap.append(head,hero);
    body.append(wrap);
    const step=(n,title)=>{const sec=el('section',undefined,'fb-ugc-sec fb-ov-step'),h=el('h4',undefined,'fb-ov-step-head'),badge=el('span',String(n),'fb-ov-badge'),sum=el('small','','fb-ov-sum'),hint=el('p','','fb-ov-hint'),errBox=el('div',undefined,'fb-ov-error');
      const name=el('span',title,'fb-ov-step-title');h.append(badge,name,sum);errBox.hidden=true;errBox.setAttribute('role','alert');sec.append(h,hint,errBox);wrap.append(sec);
      return {sec,n,badge,sum,hint,errBox,state(s,summary=''){sec.dataset.state=s;badge.textContent=s==='done'?'✓':String(n);sum.textContent=summary;sum.title=summary;}};};
    const fail=(where,e,next)=>{const text=e?.message||String(e);st.error={step:where,text:/abort|stopped/i.test(e?.name+' '+text)&&where===3?'Stopped.':text,next};paint();};
     
    const s1=step(1,'Your recording'),pick=el('input'),drop=el('div',undefined,'fb-ov-drop'),chip=el('div',undefined,'fb-ov-chip');
    pick.type='file';pick.accept='audio/*,video/mp4,video/quicktime,video/webm,.mp3,.m4a,.wav,.mp4';pick.setAttribute('aria-label','Voice recording');pick.className='fb-ov-file';pick.tabIndex=-1;
    const upIcon=sv('svg',{viewBox:'0 0 64 64',class:'fb-ov-up','aria-hidden':'true'},
      sv('defs',{},grad('fbov-cloud','#a274ff','#3ee6c8'),grad('fbov-cloud-line','#c4a2ff','#8ee5df')),
      sv('path',{d:'M17 47h29a12 12 0 0 0 1.6-23.9A16 16 0 0 0 17.4 20.4 13.3 13.3 0 0 0 17 47Z',fill:'url(#fbov-cloud)','fill-opacity':'.22',stroke:'url(#fbov-cloud-line)','stroke-width':'2'}),
      ...[[22,6],[26,12],[30,18],[34,10],[38,15],[42,7]].map(([x,h])=>sv('rect',{x:String(x-1.2),y:String(35-h/2),width:'2.4',height:String(h),rx:'1.2',fill:'#e9e4f6',opacity:'.9'})),
      sv('circle',{cx:'47',cy:'47',r:'10',fill:'#9be37a'}),sv('path',{d:'M47 52v-10M42.5 46.2 47 41.7l4.5 4.5',fill:'none',stroke:'#13101c','stroke-width':'2.4','stroke-linecap':'round','stroke-linejoin':'round'}));
    const dropTitle=el('strong','Drop your recording here'),dropOr=el('span',undefined,'fb-ov-or');dropOr.append('or ',el('u','browse files'));
    drop.append(upIcon,dropTitle,dropOr,el('small','MP3 · M4A · WAV · MP4 · 1–30 min','fb-ov-formats'));
    drop.setAttribute('role','button');drop.tabIndex=0;drop.setAttribute('aria-label','Choose your voice recording: drop a file here or press Enter to browse');
    let reading='';
    const browse=()=>{if(!reading&&!st.run&&!busy)pick.click();};
    drop.onclick=browse;drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();browse();}};
    for(const t of ['dragenter','dragover'])s1.sec.addEventListener(t,e=>{if(![...(e.dataTransfer?.types||[])].includes('Files'))return;e.preventDefault();e.dataTransfer.dropEffect='copy';s1.sec.classList.add('fb-ov-over');});
    s1.sec.addEventListener('dragleave',e=>{if(!s1.sec.contains(e.relatedTarget))s1.sec.classList.remove('fb-ov-over');});
    s1.sec.addEventListener('drop',e=>{e.preventDefault();s1.sec.classList.remove('fb-ov-over');const f=e.dataTransfer?.files?.[0];if(!f||reading||st.run||busy)return;try{pick.files=e.dataTransfer.files;}catch{}readFile(f);});
    pick.onchange=()=>{const f=pick.files?.[0];if(f)readFile(f);};
    s1.sec.append(pick,drop,chip);
    async function readFile(f){
      reading='Checking the length…';st.error=null;paint();
      try{
        V.validateVoiceFile(f);const seconds=V.checkSeconds(await V.mediaSeconds(f));
        reading='Reading your voice… (a long file takes a moment)';paint();const audio=await V.decodeVoice(f,seconds);
        const pauses=V.findPauses(V.envelope(audio.samples,audio.rate));
        stopPlayer();if(playerUrl){URL.revokeObjectURL(playerUrl);playerUrl='';}
        Object.assign(st,{file:f,seconds:audio.seconds,audio,pauses,lines:[],picks:[],chosen:new Set(),requestIds:{},done:{},wave:null,made:null});
      }catch(e){pick.value='';reading='';fail(1,e,'Choose another file: MP3, M4A, WAV or MP4, 1 to 30 minutes.');return;}
      reading='';paint();
    }
    const waveOf=()=>{if(st.wave)return st.wave;const s=st.audio.samples,n=56,size=Math.max(1,Math.floor(s.length/n)),hop=Math.max(1,size>>7),out=[];let top=1e-6;
      for(let i=0;i<n;i++){let m=0;for(let j=i*size,end=Math.min(s.length,j+size);j<end;j+=hop){const a=Math.abs(s[j]);if(a>m)m=a;}out.push(m);if(m>top)top=m;}
      return st.wave=out.map(m=>Math.max(.08,m/top));};
     
    const s2=step(2,'Look of the shorts'),grid=el('div',undefined,'fb-ugc-grid');s2.sec.append(grid);
    const eligible=templates.filter(t=>{if(Number(t.answers?.niche)===56||!B.narrationEligible({...t.answers,narration:'AI narrator'}))return false;try{B.validateSetup({...t.answers,narration:'AI narrator',topicMode:'Existing script',topic:'Scene 1\nA short test line.'});return true;}catch{return false;}});
    const style=el('select'),lang=el('select');style.setAttribute('aria-label','Template');lang.setAttribute('aria-label','Language of your voice');
    for(const t of eligible)style.append(new Option(t.title||t.id,t.id));if(!eligible.some(t=>t.id===st.templateId))st.templateId=eligible[0]?.id||'';style.value=st.templateId;
    const langName=l=>l==='English and Tagalog'?'Taglish (English and Tagalog)':l;
    for(const l of B.LANGUAGES.filter(l=>l!=='Custom'))lang.append(new Option(langName(l),l));lang.value=st.language;
    const row=(label,input)=>{const r=el('label',label);r.append(input);grid.append(r);};row('Template',style);row('Language you speak',lang);
    style.onchange=()=>{st.templateId=style.value;st.requestIds={};st.done={};savePrefs();paint();};lang.onchange=()=>{st.language=lang.value;st.requestIds={};st.done={};savePrefs();paint();};
     
    const s3=step(3,'Find the best parts'),progress=el('div',undefined,'fb-ov-progress'),textInfo=el('small','','fb-ov-status'),bar=el('div',undefined,'fb-ov-bar'),fill=el('i'),elapsed=el('small','','fb-ov-elapsed');
    bar.append(fill);const progressTop=el('div',undefined,'fb-ov-progress-top');progressTop.append(textInfo,elapsed);progress.append(progressTop,bar);
    const textActions=el('div',undefined,'fb-actions');s3.sec.append(progress,textActions);
    const progressOf=t=>{const m=/part (\d+) of (\d+)/i.exec(t||''),i=m?+m[1]:1,n=m?+m[2]:1;if(/opening/i.test(t||''))return .03;if(/uploading/i.test(t||''))return ((i-1)+.15)/n;if(/writing down/i.test(t||''))return ((i-1)+.6)/n;return null;};
    let ticker=0;
    const tick=()=>{if(!wrap.isConnected){clearInterval(ticker);ticker=0;return;}if(!st.run){clearInterval(ticker);ticker=0;paint();return;}
      textInfo.textContent=st.status||'Working…';elapsed.textContent=V.clock((Date.now()-(st.runStarted||Date.now()))/1000);const p=progressOf(st.status);bar.classList.toggle('fb-ov-bar-busy',p==null);fill.style.width=p==null?'':Math.round(p*100)+'%';};
     
    const s4=step(4,'Your shorts'),pickBar=el('div',undefined,'fb-ov-pickbar'),chosenCount=el('small','','fb-ov-count'),parts=el('div',undefined,'fb-ov-parts'),success=el('div',undefined,'fb-ov-success');success.hidden=true;
    const selectAll=button('Select all',()=>setAll(true)),selectNone=button('Select none',()=>setAll(false));selectAll.className=selectNone.className='fb-ov-mini';
    pickBar.append(chosenCount,selectAll,selectNone);
    const createActions=el('div',undefined,'fb-actions fb-ov-sticky');s4.sec.append(success,pickBar,parts,createActions,el('small','Each short uses one story from your plan. Your voice stays on this computer; only your Gemini chat hears it, and the chat is deleted after the transcript.','fb-muted'));
    const player=new Audio();let playerUrl='',creating=false;const boxes=[],listens=[];
    const stopPlayer=()=>{clearTimeout(player._stop);if(!player.paused)player.pause();st.playing=null;paintListen();};
    const play=(from,to,i)=>{if(!st.file)return;if(st.playing===i){stopPlayer();return;}stopPlayer();if(!playerUrl){playerUrl=URL.createObjectURL(st.file);player.src=playerUrl;}player.currentTime=from;st.playing=i;paintListen();player.play().catch(()=>{st.playing=null;paintListen();});player._stop=setTimeout(stopPlayer,(to-from)*1000);};
    player.onended=player.onpause=()=>{if(st.playing!=null&&player.paused){st.playing=null;paintListen();}};
    function paintListen(){for(const [i,b] of listens.entries()){if(!b)continue;const on=st.playing===i;b.textContent=on?'■ Stop':'▶ Listen';b.classList.toggle('fb-ov-playing',on);b.setAttribute('aria-pressed',String(on));}}
    function setAll(on){st.chosen=new Set(on?st.picks.map((_,i)=>i):[]);for(const [i,b] of boxes.entries()){b.checked=st.chosen.has(i);b.closest('.fb-ov-part')?.classList.toggle('fb-ov-chosen',b.checked);}paintCreate();}
    function showError(s){const e=st.error&&st.error.step===s.n?st.error:null;s.errBox.hidden=!e;s.errBox.replaceChildren();if(!e)return;
      const x=button('×',()=>{st.error=null;paint();});x.className='fb-ov-x';x.setAttribute('aria-label','Hide this message');
      const t=el('div');t.append(el('strong',e.text),el('small',e.next||''));s.errBox.append(el('span','!','fb-ov-error-icon'),t,x);}
    function paint(){
      textActions.replaceChildren();parts.replaceChildren();createActions.replaceChildren();boxes.length=listens.length=0;
      const has=!!st.audio,running=!!st.run;
       
      drop.hidden=has&&!reading;chip.hidden=!has||!!reading;drop.classList.toggle('fb-ov-reading',!!reading);
      dropTitle.textContent=reading||'Drop your recording here';dropOr.hidden=!!reading;drop.setAttribute('aria-busy',String(!!reading));
      if(has){const name=el('strong',st.file.name,'fb-ov-chip-name');name.title=st.file.name;
        const info=el('div',undefined,'fb-ov-chip-info'),wave=sv('svg',{viewBox:'0 0 112 24',preserveAspectRatio:'none',class:'fb-ov-wave','aria-hidden':'true'},...waveOf().map((h,i)=>sv('rect',{x:String(i*2),y:String(12-h*11),width:'1.3',height:String(h*22),rx:'.6'})));
        info.append(name,el('small',V.clock(st.seconds)+' · '+(st.file.size/1048576).toFixed(1)+' MB · '+st.pauses.length+' pauses','fb-ov-chip-meta'),wave);
        const icon=sv('svg',{viewBox:'0 0 24 24',class:'fb-ov-chip-icon','aria-hidden':'true',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round'},sv('path',{d:'M9 18V6l11-2v12'}),sv('circle',{cx:'6.5',cy:'18',r:'2.5'}),sv('circle',{cx:'17.5',cy:'16',r:'2.5'}));
        const change=button('Change',browse);change.className='fb-ov-mini';change.disabled=running||busy;change.setAttribute('aria-label','Choose a different recording');
        chip.replaceChildren(icon,info,change);}
      s1.state(has?'done':'active',has?V.clock(st.seconds):'');s1.hint.textContent=has?'':'Talk naturally, like you are telling a story. 1 to 30 minutes.';s1.hint.hidden=has;
       
      style.disabled=lang.disabled=!has;s2.state(has?'done':'locked',has?(eligible.find(t=>t.id===st.templateId)?.title||'')+' · '+langName(st.language):'');
      s2.hint.textContent=has?'':'Choose your recording first.';s2.hint.hidden=has;
       
      s3.state(!has?'locked':st.lines.length&&!running?'done':'active',st.lines.length&&!running?st.lines.length+' lines · '+st.picks.length+' parts':'');
      progress.hidden=!running;s3.hint.hidden=false;
      if(!has){s3.hint.textContent='Choose your recording first.';}
      else if(running){s3.hint.textContent='Gemini is writing down your words in a new chat. Keep this panel open.';st.runStarted ||= Date.now();const stop=button('Stop',()=>{st.run?.abort();});stop.className='fb-ov-stop';textActions.append(stop);if(!ticker)ticker=setInterval(tick,1000);tick();}
      else{st.runStarted=0;s3.hint.textContent=st.lines.length?(st.picks.length?'Done. Your best parts are below.':'No 45-60 second part was found. Try a longer recording.'):'Opens gemini.google.com in this browser (sign in there first). Gemini writes down your words with times. About 1-3 minutes per 10 minutes of voice.';
        const go=button(st.lines.length?'Write it down again':'Write down my words with Gemini',()=>{st.error=null;return transcribe().catch(e=>fail(3,e,/stopped/i.test(e?.message||'')||e?.name==='AbortError'?'Press "Write down my words with Gemini" to start again.':'Open gemini.google.com, check you are signed in, then try again.'));});
        go.className=st.lines.length?'fb-vr-ghost':'fb-primary';go.disabled=busy;textActions.append(go);}
       
      s4.sec.hidden=!st.picks.length&&!st.made;s4.state(st.made?'done':'active',st.made?st.made.length+' made':'');
      success.replaceChildren();success.hidden=!st.made;
      if(st.made){const open=button('Open short 1',()=>openProject(st.made[0])),projects=button('Go to Projects',()=>home('projects'));open.className='fb-primary';projects.className='fb-vr-ghost';
        const acts=el('div',undefined,'fb-actions');acts.append(open,projects);
        success.append(el('strong','✓ '+st.made.length+' short'+(st.made.length===1?' is':'s are')+' in Projects'),el('small','When the clips are done, open the story in the Workspace and press 🎙 to place your voice on the scenes.'),acts);}
      for(const [i,p] of st.picks.entries()){
        const card=el('div',undefined,'fb-card fb-ov-part'),top=el('label',undefined,'fb-ov-pick'),box=el('input');box.type='checkbox';box.checked=st.chosen.has(i);boxes[i]=box;card.classList.toggle('fb-ov-chosen',box.checked);
        box.onchange=()=>{box.checked?st.chosen.add(i):st.chosen.delete(i);card.classList.toggle('fb-ov-chosen',box.checked);paintCreate();};
        top.append(box,el('strong','Short '+(i+1)),el('span',V.clock(p.start)+'–'+V.clock(p.end),'fb-ov-pill'),el('small',Math.round(p.seconds)+' s','fb-ov-secs'));
        const tags=el('div',undefined,'fb-ov-tags');for(const r of (p.reasons.length?p.reasons:['Clear part']))tags.append(el('span',r,'fb-ov-tag'));
        const listen=button('▶ Listen',()=>play(p.start,p.end,i));listen.className='fb-vr-ghost fb-ov-listen';listens[i]=listen;
        const foot=el('div',undefined,'fb-ov-part-foot');foot.append(listen);if(st.done[p.start])foot.append(el('small','✓ Made','fb-ov-done'));
        card.append(top,tags,userText('p',p.text.length>260?p.text.slice(0,260)+'…':p.text,'fb-ov-quote'),foot);parts.append(card);
      }
      paintListen();paintCreate();
      for(const s of [s1,s2,s3,s4])showError(s);
    }
    function paintCreate(){createActions.replaceChildren();const n=st.chosen.size,all=st.picks.length;
      chosenCount.textContent=n+' of '+all+' chosen';selectAll.disabled=n===all;selectNone.disabled=!n;
      const make=button(creating?'Creating shorts…':'Create '+n+' short'+(n===1?'':'s'),()=>{st.error=null;creating=true;paintCreate();return createShorts().catch(e=>fail(4,e,/Press Create again/.test(e?.message||'')?'':'Press Create again to try again.')).finally(()=>{creating=false;paintCreate();});});
      make.className='fb-primary';make.disabled=!n||creating||!!st.run;make.dataset.count=String(n);
      createActions.append(el('small',creating?'Writing the stories. Keep this panel open.':n?'Each short uses one story from your plan.':'Pick at least one short.','fb-ov-sticky-note'),make);}
    async function transcribe(){
      if(st.run)return;if(reverseRun)throw Error(REVERSE_BUSY_FOR_OWN_VOICE);const control=new AbortController();st.run=control;st.status='Preparing your voice…';paint();
      try{
        const chunks=V.chunkPlan(st.seconds,st.pauses).map(c=>({...c,blob:V.encodeWav(st.audio.samples,st.audio.rate,c.start,c.end)}));
        const out=await G.transcribe(chunks,{signal:control.signal,onStatus:t=>{st.status=t;textInfo.textContent=t;}});
        st.lines=V.snapToPauses(out.lines,st.pauses);st.picks=V.pickBest(V.scoreWindows(st.lines,st.pauses),V.MAX_PICKS);
        st.chosen=new Set(st.picks.map((_,i)=>i).slice(0,3));st.requestIds={};st.done={};st.made=null;
        message.textContent=out.chatDeleted?'Transcript ready. The Gemini chat was deleted.':'Transcript ready. Delete the Gemini chat yourself if you want it gone.';
      }finally{st.run=null;paint();}
    }
    async function createShorts(){
      if(busy)throw Error('Finish the current action first.');
      const template=templates.find(t=>t.id===st.templateId);if(!template)throw Error('Choose a template.');
      const chosen=[...st.chosen].sort((a,b)=>a-b).map(i=>st.picks[i]);if(!chosen.length)throw Error('Pick at least one part.');
      busy=true;const made=[];
      try{
        const S=await import('./lib/story-workspace.mjs'),N=await import('./lib/story-narration.mjs');
        for(const [k,p] of chosen.entries()){
          if(st.done[p.start]){made.push(st.done[p.start]);continue;}
          message.textContent='Writing short '+(k+1)+' of '+chosen.length+'…';
          const base={...template.answers,language:st.language,narration:'AI narrator'};
          const opts=B.steps(base),counts=opts.find(s=>s.key==='sceneCount').options,durations=opts.find(s=>s.key==='sceneDuration').options.filter(x=>['8','10'].includes(x));
          const plan=V.planScenes(st.lines.slice(p.from,p.to+1),{counts,durations:durations.length?durations:['8']});
          const setup=B.validateSetup({...base,topicMode:'Existing script',topic:V.scriptFor(plan.scenes),sceneCount:plan.sceneCount,sceneDuration:plan.sceneDuration});
          setup.presetContext=storyContext(setup.presetContext);
          const requestId=st.requestIds[p.start] ||= crypto.randomUUID();
          const j=await request('/builder/jobs',{setup,requestId,templateId:template.id,kind:'project'});
          const voice=V.encodeWav(st.audio.samples,st.audio.rate,p.start,p.end),name=(st.file.name.replace(/\.[^.]+$/,'')||'My voice').slice(0,80)+' '+V.clock(p.start)+'-'+V.clock(p.end)+'.wav';
          const rec={...j,setup,requestId,target:null,templateId:template.id,templateVersion:template.version,libraryCast:[],libraryBaseContext:'',libraryWardrobe:'saved',libraryCastReview:false,media:{},ownVoice:{name,start:p.start,end:p.end,scenes:plan.scenes.map(s=>({start:s.start-p.start,end:s.end-p.start}))}};
          try{await finishBatchStory(rec);}
          catch(e){if(e.job?.id===rec.id)delete st.requestIds[p.start];throw e;}
           
          const bytes=await voice.arrayBuffer(),sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
          const take={id:N.newTakeId(),source:'imported',name,mimeType:'audio/wav',durationSeconds:Math.round((p.end-p.start)*1000)/1000,sampleRate:st.audio.rate,channels:1,bytes:voice.size,sha256,scriptHash:'',createdAt:Date.now()};
          const empty={version:N.NARRATION_VERSION,mode:'story',enabled:false,selectedTakeId:take.id,volume:1,originalVolume:0.35,draft:{sceneTexts:{},language:st.language,voiceId:'',delivery:'calm',revision:1},takes:[],timing:null};
          await S.addNarrationTake(rec.id,empty,take,voice);
          st.done[p.start]=rec;made.push(rec);
        }
      }catch(e){throw made.length?Error('Made '+made.length+' of '+chosen.length+' shorts. '+(e?.message||e)+' Press Create again to finish the rest.'):e;}
      finally{busy=false;scheduleBuildWatch();}
      await chrome.storage.local.set({facelessActiveProjectId:made[0].id,facelessDismissedProjectId:''});
      st.made=made;paint();message.textContent=made.length+' short'+(made.length===1?' is':'s are')+' in Projects. When the clips are done, open the story in the Workspace and press 🎙 to place your voice on the scenes.';
    }
    paint();
  }
  function videoScreen(){
    clear();
    if(reverseDesk){body.append(reverseDesk);return;}
    const wrap=reverseDesk=el('div',undefined,'fb-vr');
    const SERIES_RESUME_KEY='videoReverseSeriesResume',VR=()=>window.VideoReverse;
    let seriesOn=false,seriesFiles=[],view='create',lastTitle='',pausePending=false,unpause=null;
    let studioStatus='setup';
    const previews=new WeakMap();
    const title=el('strong','New story','fb-vr-story-title');
    const header=el('div',undefined,'fb-vr-header');
    const back=button('←',()=>{if(!reverseRun)home();});back.setAttribute('aria-label','Back to AI Story');
    const connection=el('span','Checking account…','fb-vr-connection');
    const settingsLink=button('⚙',()=>{$('settingsTabBtn')?.click();});settingsLink.setAttribute('aria-label','Open settings');settingsLink.title='Settings';
    header.append(back,el('h3','Video → Story'),connection,settingsLink);
    function paintConnection(){
      const signedIn=window.FlowGoogleSignIn?.current?.()?.signedIn;
      connection.dataset.connected=String(!!signedIn);
      connection.textContent=signedIn?'● Connected':'○ Signed out';
    }
    const storyHeader=el('div',undefined,'fb-vr-story-header');
    storyHeader.append(title);
    const nav=el('div',undefined,'fb-vr-nav');nav.setAttribute('role','group');nav.setAttribute('aria-label','Director’s Desk');
    const setup=el('section',undefined,'fb-vr-pane fb-vr-setup');
    const queue=el('section',undefined,'fb-vr-pane fb-vr-queue');
    const panels={create:setup,queue};
    const tabs=Object.entries({create:'✦ Create',queue:'▱ Queue'}).map(([key,label])=>{
      const tab=button(label,()=>setView(key));tab.setAttribute('aria-label',label.slice(2));nav.append(tab);return [key,tab];
    });
    function setView(next){
      view=next;nav.dataset.view=next;
      for(const [key,tab] of tabs){tab.setAttribute('aria-pressed',String(key===view));panels[key].hidden=key!==view;}
      panels[next].append(settingsGroup);
      paintActions();
    }
    const steps=el('ol',undefined,'fb-vr-steps');
    const stepEls=['Clips','Story','Generate'].map((name,i)=>{
      const li=el('li');li.append(el('span',String(i+1),'fb-vr-dot'),el('span',name));steps.append(li);return li;
    });
    const setStage=at=>stepEls.forEach((li,i)=>{
      if(at===i)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
      li.dataset.done=String(i<at);
    });
    const input=el('input');input.type='file';input.accept='video/*';input.setAttribute('aria-label','Video file');input.hidden=true;
    const drop=el('div',undefined,'fb-vr-drop');
     
    const dropIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');
    for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.6','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'fb-vr-drop-icon'}))dropIcon.setAttribute(k,v);
    for(const d of ['M7 18a4.5 4.5 0 0 1-.9-8.9A6 6 0 0 1 17.7 8a4.5 4.5 0 0 1-.7 10','M12 12v8','M9 15l3-3 3 3']){const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);dropIcon.append(p);}
    const dropMain=el('strong','Drop a video clip');
    const browse=button('Browse files',()=>input.click());browse.className='fb-vr-browse';
    drop.append(input,dropIcon,dropMain,el('small','MP4, MOV, WEBM · up to 200 MB, 15 min each'),browse);
    const seriesRow=el('label',undefined,'fb-vr-series-toggle'),seriesBox=el('input');seriesBox.type='checkbox';seriesBox.setAttribute('aria-label','Series mode: many clips of one video');
    seriesRow.append(seriesBox,el('span','Series · 2–12 clips','fb-vr-series-label'),el('span','PRO','fb-vr-pro'));
    const seriesList=el('ol',undefined,'fb-vr-series-list');
    const seriesTotal=el('p','','fb-vr-series-total');
    const clock=s=>[Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':');
    const span=m=>m<60?m+' min':(Math.round(m/30)/2)+' h';
    const seriesNote=n=>n>=2?'About '+span(n*5)+'–'+span(n*15)+' for '+n+' clips (5–15 min each) · keep this panel open':'About 5–15 minutes per clip · keep this panel open';
    const picked=()=>seriesOn?seriesFiles:Array.from(input.files||[]).slice(0,1);
    const clipTitle=name=>{
      const stem=name?.replace(/\.[^.]+$/,'')||'';
      return seriesOn?(stem.replace(/[ ._-]+(?:part|clip)[ ._-]*\d+$/i,'')||stem):stem;
    };
    const updateTitle=()=>{title.textContent=lastTitle||clipTitle(picked()[0]?.name)||'New story';};
    function readPreview(file){
      const meta={seconds:0,src:'',loading:false,listeners:new Set()};previews.set(file,meta);
      try{VR().validateVideo(file);}catch{return meta;}
      meta.loading=true;
      const video=el('video'),url=URL.createObjectURL(file);
      video.preload='auto';video.muted=true;
      const finish=()=>{
        clearTimeout(timeout);meta.loading=false;video.onloadeddata=video.onerror=null;URL.revokeObjectURL(url);
        video.removeAttribute('src');video.load();
        for(const update of meta.listeners)update();
        meta.listeners.clear();
      };
      const timeout=setTimeout(finish,8000);
      video.onerror=finish;
      video.onloadeddata=()=>{
        try{
          meta.seconds=Number.isFinite(video.duration)?Math.round(video.duration):0;
          const canvas=el('canvas');canvas.width=200;canvas.height=112;
          const scale=Math.max(canvas.width/video.videoWidth,canvas.height/video.videoHeight);
          const w=video.videoWidth*scale,h=video.videoHeight*scale;
          canvas.getContext('2d').drawImage(video,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
          meta.src=canvas.toDataURL('image/jpeg',.78);
        }catch{ }
        finally{finish();}
      };
      video.src=url;
      return meta;
    }
    function thumbnail(file){
      const frame=el('div',undefined,'fb-vr-thumb'),img=el('img'),fallback=el('span','▣');
      const length=el('small');img.alt='';frame.setAttribute('aria-hidden','true');frame.append(fallback,img,length);
      const meta=file&&(previews.get(file)||readPreview(file));
      const update=()=>{if(meta?.src)img.src=meta.src;img.hidden=!meta?.src;fallback.hidden=!!meta?.src;length.hidden=!meta?.seconds;if(meta?.seconds)length.textContent=clock(meta.seconds);};
      update();if(meta?.loading)meta.listeners.add(update);
      return frame;
    }
    function paintSeriesTotal(){
      const files=picked(),seconds=files.map(f=>previews.get(f)?.seconds||0),total=seconds.reduce((x,y)=>x+y,0);
       
      note.textContent=(seriesOn?seriesNote(files.length):SINGLE_NOTE)+(seconds.some(s=>s>300)?' · Over 5 minutes: a free Gemini account cannot read this video. Use a Google AI Pro account, or cut it into parts of 5 minutes.':'');
      seriesTotal.hidden=!seriesOn||!files.length;
      seriesTotal.textContent=files.length+' clip'+(files.length===1?'':'s')+(total?' · '+clock(total)+(seconds.includes(0)?'+':'')+' total':'')+
        (files.length<2?' · add at least 2':files.length>=12?' · 12 is the most':'');
    }
    function paintSeries(){
      const files=picked();
      seriesList.hidden=!files.length;seriesList.replaceChildren();
      for(const [i,file] of files.entries()){
        const li=el('li',undefined,'fb-vr-clip'),info=el('div',undefined,'fb-vr-clip-info');
        const name=el('strong',file.name,'fb-vr-clip-name');name.title=file.name;
        info.append(el('span','Clip '+String(i+1).padStart(2,'0'),'fb-vr-clip-part'),name,el('small',(file.size/1048576).toFixed(1)+' MB','fb-vr-clip-meta'));
        const menu=el('details',undefined,'fb-vr-clip-tools'),toggle=el('summary','⋮');
        toggle.setAttribute('aria-label','Clip actions for '+file.name);
        const actions=el('div',undefined,'fb-vr-clip-menu');menu.append(toggle,actions);
        if(seriesOn){
          for(const [label,delta] of [['Move up',-1],['Move down',1]]){
            const move=button(label,()=>{seriesFiles=VR().moveClip(seriesFiles,i,delta);paintSeries();seriesList.children[i+delta]?.querySelector('summary')?.focus();});
            move.setAttribute('aria-label','Move '+file.name+(delta<0?' up':' down'));move.disabled=i+delta<0||i+delta>=files.length;actions.append(move);
          }
        }
        const remove=button('Remove',()=>{if(seriesOn)seriesFiles=seriesFiles.filter(f=>f!==file);else input.value='';paintSeries();(seriesList.children[Math.min(i,picked().length-1)]?.querySelector('summary')||browse).focus();});
        remove.setAttribute('aria-label','Remove '+file.name);actions.append(remove);
        li.append(thumbnail(file),info,menu);seriesList.append(li);
        const meta=previews.get(file);if(meta.loading)meta.listeners.add(paintSeriesTotal);
      }
      paintSeriesTotal();
      dropMain.textContent=seriesOn?(files.length?'Add more clips':'Drop video clips'):'Drop a video clip';
      updateTitle();setStage(files.length>=(seriesOn?2:1)?1:0);
    }
    const addSeriesFiles=files=>{
      const seen=new Set(seriesFiles.map(f=>f.name+'|'+f.size)),add=Array.from(files||[]).filter(f=>!seen.has(f.name+'|'+f.size));
      let next=VR().sortClips([...seriesFiles,...add]);
      if(next.length>12){next=next.slice(0,12);say('A series has at most 12 clips, so the first 12 by name are kept.');}
      seriesFiles=next;paintSeries();
    };
    seriesBox.onchange=()=>{
      if(seriesBox.checked&&!paidPro()){seriesBox.checked=false;say('Series mode is part of paid Pro.');if(typeof showUpgradePopup==='function'&&typeof UPGRADE_POPUPS!=='undefined')showUpgradePopup(UPGRADE_POPUPS.reverseSeries||UPGRADE_POPUPS.series);return;}
      seriesOn=seriesBox.checked;input.multiple=seriesOn;status.textContent='';paintSeries();
    };
    input.onchange=()=>{if(seriesOn){addSeriesFiles(input.files);input.value='';}else paintSeries();};
    drop.ondragover=e=>{e.preventDefault();drop.dataset.over='1';};
    drop.ondragleave=()=>{drop.dataset.over='';};
    drop.ondrop=e=>{
      e.preventDefault();drop.dataset.over='';if(input.disabled)return;
      if(seriesOn){addSeriesFiles(e.dataTransfer?.files);return;}
      const f=e.dataTransfer?.files?.[0];if(!f)return;
      const dt=new DataTransfer();dt.items.add(f);input.files=dt.files;paintSeries();
    };
     
     
    const flowModelSelect=document.getElementById('flowModel'),modelRow=el('div',undefined,'fb-vr-model'),modelPick=el('select'),modelNote=el('small','','fb-vr-model-note');
    modelPick.setAttribute('aria-label','Flow video model');modelRow.append(modelPick,modelNote);
    const paintModel=()=>{if(!flowModelSelect)return;modelPick.textContent='';for(const o of flowModelSelect.options)if(!o.hidden&&!o.disabled)modelPick.append(new Option(o.text,o.value));modelPick.value=flowModelSelect.value;
      const flex=/^omni\s*1\.2\s*flash$/i.test(modelPick.value.trim());modelNote.textContent=flex?'Scenes 3–15 s, each as long as the original shot.':/^veo\b/i.test(modelPick.value.trim())&&!/lower[\s_-]*priority/i.test(modelPick.value)?'Scenes 4, 6, 8 or 10 s. Veo always makes 8 s videos, so Omni 1.2 Flash matches the original timing best.':'Scenes 4, 6, 8 or 10 s. Choose Omni 1.2 Flash for any length from 3 to 15 s.';};
    modelPick.onchange=()=>{if(!flowModelSelect||reverseRun)return;flowModelSelect.value=modelPick.value;flowModelSelect.dispatchEvent(new Event('change'));paintModel();};
    paintModel();
     
    const OPTS_KEY='videoReverseOptions',optsRow=el('div',undefined,'fb-vr-options');
    const charPick=el('select');charPick.setAttribute('aria-label','Characters');
    charPick.append(new Option('Keep the faces from the video','keep'),new Option('New faces and looks','new'));
    const charHint=el('input');charHint.type='text';charHint.maxLength=160;charHint.placeholder='Optional look hint (e.g. Filipino office workers)';charHint.setAttribute('aria-label','New look hint');charHint.className='fb-vr-hint';charHint.hidden=true;
    const langPick=el('select');langPick.setAttribute('aria-label','Spoken language');
    langPick.append(new Option('Same as the video','same'));
    for(const l of (B.LANGUAGES||[]).filter(x=>x!=='Custom'))langPick.append(new Option(l==='English and Tagalog'?'Taglish (English and Tagalog)':l,l));
     
    langPick.append(new Option('Custom…','Custom'));
    const langHint=el('input');langHint.type='text';langHint.maxLength=40;langHint.placeholder='Which language? (e.g. Cebuano)';langHint.setAttribute('aria-label','Custom language');langHint.className='fb-vr-hint';langHint.hidden=true;
     
    const storyPick=el('select');storyPick.setAttribute('aria-label','Story');
    storyPick.append(new Option('Keep the story','keep'),new Option('New story, same style','new'),new Option('My changes','custom'));
    const storyHint=el('textarea');storyHint.maxLength=300;storyHint.rows=2;storyHint.placeholder='Your changes (e.g. a revenge story, set it in a school, happy ending)';storyHint.setAttribute('aria-label','Story changes');storyHint.className='fb-vr-hint fb-vr-story-hint';storyHint.hidden=true;
     
    const hideRow=el('label',undefined,'fb-vr-hide'),hideBox=el('input');hideBox.type='checkbox';hideBox.checked=true;hideBox.setAttribute('aria-label','Hide the Gemini chat while it works');
    hideRow.append(hideBox,el('span','Hide the Gemini chat while it works','fb-vr-hide-label'));
    function optionRow(label,pick,...fields){
      const row=el('details',undefined,'fb-vr-option'),heading=el('summary'),value=el('small'),values=el('div',undefined,'fb-vr-fields');
      heading.append(el('strong',label),value);values.append(pick,...fields);row.append(heading,values);optsRow.append(row);
      row.ontoggle=()=>{if(picked().length>=(seriesOn?2:1))setStage(row.open?1:2);};
      return ()=>{value.textContent=pick.selectedOptions[0]?.text||'';};
    }
    const optionLabels=[optionRow('Story direction',storyPick,storyHint),optionRow('Characters',charPick,charHint),optionRow('Language',langPick,langHint)];
    appendAdvanced();
    function appendAdvanced(){
      const section=el('details',undefined,'fb-vr-option fb-vr-advanced');
      const summary=el('summary');summary.append(el('strong','Advanced'));
      const diagnostics=button('Open Debug log',()=>$('logsTabBtn')?.click());diagnostics.className='fb-vr-link';
      section.append(summary,hideRow,diagnostics);optsRow.append(section);
      return section;
    }
    const showHints=()=>{
      charHint.hidden=charPick.value!=='new';storyHint.hidden=storyPick.value!=='custom';langHint.hidden=langPick.value!=='Custom';
      for(const refresh of optionLabels)refresh();
    };
    const saveOpts=()=>{showHints();chrome.storage.local.set({[OPTS_KEY]:{characters:charPick.value,characterHint:charHint.value.slice(0,160),language:langPick.value,customLanguage:langHint.value.slice(0,40),story:storyPick.value,storyHint:storyHint.value.slice(0,300),hideGemini:hideBox.checked}}).catch(()=>{});};
    charPick.onchange=saveOpts;langPick.onchange=saveOpts;charHint.oninput=saveOpts;langHint.oninput=saveOpts;storyPick.onchange=saveOpts;storyHint.oninput=saveOpts;hideBox.onchange=saveOpts;
    chrome.storage.local.get(OPTS_KEY).then(x=>{const o=x?.[OPTS_KEY];if(!o)return;if(o.hideGemini===false)hideBox.checked=false;if(o.characters==='new')charPick.value='new';if(typeof o.characterHint==='string')charHint.value=o.characterHint.slice(0,160);if(typeof o.language==='string'&&Array.from(langPick.options).some(opt=>opt.value===o.language))langPick.value=o.language;if(typeof o.customLanguage==='string')langHint.value=o.customLanguage.slice(0,40);if(['keep','new','custom'].includes(o.story))storyPick.value=o.story;if(typeof o.storyHint==='string')storyHint.value=o.storyHint.slice(0,300);showHints();}).catch(()=>{});
    showHints();
    function fold(label,contents){
      const details=el('details',undefined,'fb-vr-fold'),summary=el('summary');
      summary.append(el('strong',label),el('span','⌄','fb-vr-fold-chevron'));details.append(summary,contents);
      return details;
    }
    const settingsGroup=el('div',undefined,'fb-vr-settings'),modelFold=fold('Video model',modelRow);
    modelFold.hidden=!flowModelSelect;
    settingsGroup.append(fold('Story settings',optsRow),modelFold);

    const status=el('p','','fb-vr-status');status.setAttribute('role','status');
    const say=t=>{status.textContent=t;};
    const progress=el('div',undefined,'fb-vr-progress');
    const progressHead=el('strong','','fb-vr-progress-head'),progressText=el('p','','fb-vr-progress-text');
    progressText.setAttribute('role','status');
    const progressIcon=el('span',undefined,'fb-vr-spinner');progressIcon.setAttribute('aria-hidden','true');
    const progressCopy=el('div',undefined,'fb-vr-progress-copy');progressCopy.append(progressHead,progressText);
    const elapsed=el('time','00:00'),timer=el('div',undefined,'fb-vr-timer');timer.append(elapsed,el('small','Elapsed'));
    const progressBanner=el('div',undefined,'fb-vr-banner');progressBanner.append(progressIcon,progressCopy,timer);
    const task=el('section',undefined,'fb-vr-task');task.append(el('strong','Current task'),progressBanner);
    const progressCount=el('strong','','fb-vr-progress-count');
    const progressList=el('ol',undefined,'fb-vr-progress-list');progressList.setAttribute('aria-label','Clip progress');
    const progressError=el('p','','fb-vr-error');progressError.setAttribute('role','alert');
    const dismissError=button('Dismiss message',()=>{progressError.textContent='';dismissError.hidden=true;});
    dismissError.hidden=true;
    progress.append(task,progressCount,progressList,progressError,dismissError);
    const ready=el('div',undefined,'fb-vr-ready');ready.hidden=true;
    const phases=['Reading the video','Writing scenes','Fixing scenes','Saving'];
    const stateLabel={done:'Complete',running:'In progress',waiting:'Queued',failed:'Needs attention'};
    let prog=null,ticker=null,savedTitleChanged=false;
    const partState=n=>n<=prog.done?'done':n===prog.failed?'failed':n===prog.current&&studioStatus!=='paused'?'running':'waiting';
    const stateBadge=state=>{
      const label=state==='failed'&&prog.cancelled?'Canceled':state==='running'&&prog.phase===0?'Analyzing':stateLabel[state];
      const badge=el('span',label,'fb-vr-state');badge.dataset.state=state;return badge;
    };
    const refreshElapsed=()=>{const seconds=Math.floor((Date.now()-prog.started)/1000);elapsed.textContent=clock(seconds);elapsed.dateTime='PT'+seconds+'S';};
    function paintProgress(){
      progress.hidden=!prog||prog.finished;
      if(!prog)return;
      const total=prog.names.length;
      progressBanner.dataset.failed=String(!!prog.failed);
      progressHead.textContent=taskHeading();
      progressText.textContent=prog.failed?'':prog.step;
      progressCount.textContent=prog.done+' of '+total+' complete';
      timer.hidden=!!prog.failed;
      const focused=Number(document.activeElement?.closest('.fb-vr-prow')?.dataset.clip);
      progressList.replaceChildren();
      prog.names.forEach((name,i)=>{
        const n=i+1,state=partState(n),li=el('li',undefined,'fb-vr-prow');li.dataset.state=state;li.dataset.clip=n;
        const row=el('details'),summary=el('summary'),nm=el('span',name,'fb-vr-prow-name');nm.title=name;
        const info=el('span',undefined,'fb-vr-prow-info');
        info.append(el('strong','Clip '+String(n).padStart(2,'0')),nm);
        summary.append(thumbnail(prog.files[i]),info,stateBadge(state));row.append(summary);
        row.open=prog.expanded.get(n)??(state==='running'||state==='failed');
        summary.addEventListener('click',()=>prog.expanded.set(n,!row.open));
        if(state==='running'){
          const track=el('div',undefined,'fb-vr-track');track.append(el('div',undefined,'fb-vr-fill'));row.append(track);
          row.append(el('p',prog.step,'fb-vr-prow-step'));
        }
        const list=el('ol',undefined,'fb-vr-checklist'),seen=prog.phases.get(n)||new Set();
        for(const [j,label] of phases.entries()){
          const item=el('li',label);
          item.dataset.state=(state==='running'||state==='failed')&&j===prog.phase?state:seen.has(j)?'done':'waiting';list.append(item);
        }
        row.append(list);li.append(row);progressList.append(li);
      });
      if(focused)progressList.children[focused-1]?.querySelector('summary')?.focus({preventScroll:true});
    }
    function taskHeading(){
      const prefix=prog.failed?(prog.cancelled?'Stopped at part ':'Failed at part '):studioStatus==='paused'?'Paused before part ':
        studioStatus==='stopping'?'Stopping clip ':prog.phase===0?'Analyzing clip ':prog.phase===3?'Saving clip ':prog.phase===2?'Fixing clip ':prog.phase===1?'Writing clip ':'Preparing clip ';
      return prefix+prog.current+' of '+prog.names.length;
    }
    function beginProgress(files,names,done=0){
      prog={files,names,done,current:done+1,step:'Starting…',phase:-1,phases:new Map(),expanded:new Map(),failed:0,started:Date.now()};
      studioStatus='running';pausePending=false;
      progressError.textContent='';dismissError.hidden=true;ready.hidden=true;emptyQueue.hidden=true;
      const name=clipTitle(names[0]);if(name){lastTitle=name;savedTitleChanged=true;updateTitle();}
      setStage(2);setView('queue');refreshElapsed();ticker=setInterval(refreshElapsed,1000);paintProgress();progressHead.focus();
    }
    function sayPart(text){
      const match=/^Part (\d+) of \d+ · ([^]*)$/.exec(String(text));
      const step=match?match[2]:text,current=match?Number(match[1]):prog.current;
      const phase=/^Saving\b/i.test(step)?3:{pre:0,script:1,edit:2,wrap:3}[VR().coverInfo(step).stage];
      const changed=current!==prog.current||phase!==undefined&&phase!==prog.phase;
      if(current!==prog.current){prog.phase=-1;prog.expanded.delete(current);}
      prog.current=current;if(studioStatus!=='stopping')prog.step=step;
      if(phase!==undefined){prog.phase=phase;if(!prog.phases.has(current))prog.phases.set(current,new Set());prog.phases.get(current).add(phase);}
      if(changed)paintProgress();else if(studioStatus!=='stopping'){
        progressText.textContent=step;
        const active=progressList.querySelector('.fb-vr-prow-step');if(active)active.textContent=step;
      }
      paintActions();
    }
    function markSaved(clip,done){
      if(!prog.phases.has(clip))prog.phases.set(clip,new Set());
      prog.phases.get(clip).add(3);prog.done=done;paintProgress();paintActions();
    }
    function showFailure(err,part=prog.current){
      prog.current=prog.failed=part;prog.cancelled=/cancelled/i.test(err.message||'');
      studioStatus=prog.cancelled?'canceled':'failed';
      progressError.textContent=err.message||String(err);dismissError.hidden=false;paintProgress();
    }
    const storyName=record=>record.project.title.replace(/ · Part \d+$/,'');
    function savedRows(records){
      const list=el('ol',undefined,'fb-vr-saved-parts');
      records.forEach(record=>{
        const li=el('li'),open=button(record.project.title,()=>openProject(record));
        li.append(open,el('small',record.project.scenes.length+' scenes'));list.append(li);
      });
      return list;
    }
    const openProjects=()=>home('projects','video-reverse');
    function showReady(records,count,name){
      studioStatus='done';prog.finished=true;paintProgress();progress.hidden=true;ready.hidden=false;
      lastTitle=name||storyName(records[0]);savedTitleChanged=true;updateTitle();
      const scenes=records.reduce((total,r)=>total+r.project.scenes.length,0);
      const mark=el('span','✓','fb-vr-ready-check');mark.setAttribute('aria-hidden','true');
      const hero=el('div',undefined,'fb-vr-ready-heading');
      hero.append(mark,el('h3','Your story is ready'),el('p',count+' '+(count===1?'clip':'clips')+' processed · '+scenes+' scenes'));
      const card=el('article',undefined,'fb-vr-story-card'),scene=records[0].project.scenes[0],media=records[0].media?.[scene?.id];
      if(media?.blob instanceof Blob){
        const cover=el('img'),url=URL.createObjectURL(media.blob);cover.alt='First scene';cover.src=url;
        cover.onload=cover.onerror=()=>URL.revokeObjectURL(url);card.append(cover);
      }
      card.append(el('h4',lastTitle),el('small',records.length+' '+(records.length===1?'part':'parts')+' · '+scenes+' scenes'));
      if(!media?.blob&&scene?.imagePrompt){
        const preview=el('div',undefined,'fb-vr-prompt');
        preview.append(el('strong','First scene'),el('p',scene.imagePrompt));card.append(preview);
      }
      const completed=el('details',undefined,'fb-vr-completed');completed.append(el('summary','Saved parts ('+records.length+')'),savedRows(records));
      ready.replaceChildren(hero,card,completed);
    }
     
     
     
    const reverseSignIn=()=>window.FlowGoogleSignIn?.showSignInPopup?.({eyebrow:'VIDEO → STORY',title:'Sign in to use Video → Story',text:'Video → Story works with your 0xFlow account. Sign in to rebuild a video.',benefits:[['Free','1 Video → Story a day'],['Pro','Unlimited']]});
    const RESUME_KEY='videoReverseResume',retry=button('',()=>launch(()=>go(true)));retry.hidden=true;retry.className='fb-vr-ghost';
    let singleResume=null,seriesResume=null;
    const showRetry=r=>{singleResume=r;if(r)retry.textContent='↻ Retry from batch '+r.n+' (same Gemini chat)';paintActions();};
    chrome.storage.local.get(RESUME_KEY).then(x=>{const r=x[RESUME_KEY];if(!prog&&!reverseRun)showRetry(r&&Date.now()-r.at<86400000?r:null);}).catch(()=>{});
    const go=async resumeRun=>{
      if(reverseRun)return;
      if(ownVoice?.run){status.dataset.tone='error';say(OWN_VOICE_BUSY_FOR_REVERSE);return;}
      const signIn=window.FlowGoogleSignIn;if(!signIn?.current?.()?.signedIn){say('Sign in to use Video → Story.');reverseSignIn();return;}
      const file=input.files?.[0];if(!file&&!resumeRun){say('Choose a video first.');browse.focus();return;}
      if(!resumeRun)try{VR().validateVideo(file);}catch(e){status.dataset.tone='error';say(e.message);return;}
      const resume=resumeRun?(await chrome.storage.local.get(RESUME_KEY))[RESUME_KEY]:null;
      if(reverseRun)return;
      if(ownVoice?.run){status.dataset.tone='error';say(OWN_VOICE_BUSY_FOR_REVERSE);return;}
      if(resumeRun&&!resume){showRetry(null);return;}
      const control=new AbortController();reverseRun=control;seriesBusy(true);
      beginProgress([file],[file?.name||lastTitle||'Video clip']);
      let committed=false;
      const persist=async records=>{
        sayPart('Saving your story…');
        for(const r of records)await store('put',r);
        await chrome.storage.local.set({facelessActiveProjectId:records[0].id,facelessDismissedProjectId:''});
        await chrome.storage.local.remove(RESUME_KEY);
        markSaved(1,1);committed=true;
      };
      try{
        await clearPreviousRetries(resumeRun?RESUME_KEY:null);
        const records=await VR().run(file,{resume,signal:control.signal,onStatus:sayPart,onRebuilt:persist,...currentOptions()});
        if(!committed)await persist(records);
        showReady(records,1);
      }catch(e){
        showFailure(e);if(e.code==='SIGN_IN_REQUIRED')reverseSignIn();
        if(e.resume){const r={...e.resume,at:Date.now()};await chrome.storage.local.set({[RESUME_KEY]:r}).catch(()=>{});showRetry(r);}
        else await chrome.storage.local.remove(RESUME_KEY).catch(()=>{});
      }finally{finishRun();}
    };
    const seriesRetry=button('',()=>launch(()=>goSeries(true)));seriesRetry.hidden=true;seriesRetry.className='fb-vr-ghost';
    const showSeriesRetry=r=>{seriesResume=r;if(r)seriesRetry.textContent='Retry series from part '+(r.done+1)+' of '+r.clips;paintActions();};
    chrome.storage.local.get(SERIES_RESUME_KEY).then(x=>{const r=x[SERIES_RESUME_KEY];if(!prog&&!reverseRun)showSeriesRetry(r&&Date.now()-r.at<86400000?r:null);}).catch(()=>{});
    async function clearPreviousRetries(keep){
      showRetry(null);showSeriesRetry(null);
      await chrome.storage.local.remove([RESUME_KEY,SERIES_RESUME_KEY].filter(key=>key!==keep)).catch(()=>{});
    }
    const currentOptions=()=>({hideGemini:hideBox.checked,characters:charPick.value,characterHint:charHint.value,
      language:langPick.value,customLanguage:langHint.value,story:storyPick.value,storyHint:storyHint.value});
    function seriesBusy(on){
      for(const control of [start,retry,seriesRetry,browse,back,settingsLink,input,seriesBox,modelPick,charPick,charHint,langPick,langHint,storyPick,storyHint,hideBox])control.disabled=on;
      wrap.dataset.running=on?'1':'';seriesList.inert=on;
      cancel.hidden=!on;
      if(on)status.textContent='';
    }
    function finishRun(){
      clearInterval(ticker);ticker=null;pausePending=false;
      reverseRun=null;seriesBusy(false);paintActions();
    }
     
    const seriesRecords=async id=>(await store('getAll')).filter(x=>x.reverseSeries?.id===id).sort((a,b)=>(a.reversePart||0)-(b.reversePart||0));
    const goSeries=async resumeRun=>{
      if(reverseRun)return;
      if(ownVoice?.run){status.dataset.tone='error';say(OWN_VOICE_BUSY_FOR_REVERSE);return;}
      const signIn=window.FlowGoogleSignIn;if(!signIn?.current?.()?.signedIn){say('Sign in to use Video → Story.');reverseSignIn();return;}
      if(!paidPro()){say('Series mode is part of paid Pro.');if(typeof showUpgradePopup==='function'&&typeof UPGRADE_POPUPS!=='undefined')showUpgradePopup(UPGRADE_POPUPS.reverseSeries||UPGRADE_POPUPS.series);return;}
      const resume=resumeRun?(await chrome.storage.local.get(SERIES_RESUME_KEY))[SERIES_RESUME_KEY]:null;
      if(reverseRun)return;
      if(ownVoice?.run){status.dataset.tone='error';say(OWN_VOICE_BUSY_FOR_REVERSE);return;}
      if(resumeRun&&!resume){showSeriesRetry(null);return;}
      if(resume&&!(seriesFiles.length===resume.clips&&seriesFiles.every((f,i)=>f.name===resume.names[i]))){
        if(!seriesOn){seriesBox.checked=true;seriesBox.onchange();}
        setView('create');status.dataset.tone='error';
        say('Pick the same '+resume.clips+' clips again in the same order, then press Retry.');browse.focus();return;
      }
      if(!resume)try{VR().validateSeries(seriesFiles);}catch(e){status.dataset.tone='error';say(e.message);return;}
      const control=new AbortController();reverseRun=control;seriesBusy(true);
      beginProgress(seriesFiles,seriesFiles.map(f=>f.name),resume?.done||0);
      prog.series=true;paintActions();
      try{
        await clearPreviousRetries(resumeRun?SERIES_RESUME_KEY:null);
        const previousRecords=resume?await seriesRecords(resume.id):[];
        const state=await VR().runSeries(seriesFiles,{resume,signal:control.signal,onStatus:sayPart,previousRecords,...currentOptions(),
          onPart:async(records,state)=>{
            sayPart('Saving part '+state.done+' of '+state.clips+'…');
            for(const r of records)await store('put',r);
            await chrome.storage.local.set({[SERIES_RESUME_KEY]:{...state,inChat:null,at:Date.now()}}).catch(()=>{});
            if(state.lock?.title){lastTitle=state.lock.title;updateTitle();}
            markSaved(state.done,state.done);
          },
          onBoundary:async state=>{
            if(pausePending&&state.done<state.clips&&!control.signal.aborted)await pauseAtBoundary(control.signal);
          }});
        const parts=await seriesRecords(state.id);for(const r of parts){r.reverseParts=parts.length;await store('put',r);}
        await chrome.storage.local.remove(SERIES_RESUME_KEY);showSeriesRetry(null);
        if(parts[0]){
          await chrome.storage.local.set({facelessActiveProjectId:parts[0].id,facelessDismissedProjectId:''});
          showReady(parts,state.clips,state.lock?.title);
        }
      }catch(e){
        prog.done=e.seriesResume?.done??prog.done;
        showFailure(e,e.seriesResume?.failedPart||prog.current);if(e.code==='SIGN_IN_REQUIRED')reverseSignIn();
        if(e.seriesResume){
          const r={...e.seriesResume,at:Date.now()};await chrome.storage.local.set({[SERIES_RESUME_KEY]:r}).catch(()=>{});showSeriesRetry(r.done<r.clips?r:null);
          const parts=await seriesRecords(r.id);for(const p of parts){p.reverseParts=parts.length;await store('put',p);}
        }else await chrome.storage.local.remove(SERIES_RESUME_KEY).catch(()=>{});
      }finally{finishRun();}
    };
    const launch=async task=>{
      paintConnection();
      const result=await navigator.locks.request('oxflow-reverse-run',{ifAvailable:true},lock=>lock?task():false);
      if(result===false)say('Video → Story is already running in another 0xFlow panel.');
    };
    const start=button('',()=>launch(()=>seriesOn?goSeries(false):go(false)));start.className='fb-vr-go';start.textContent='▷  Generate Story';
    const cancel=button('■  Stop',stop);cancel.hidden=true;cancel.className='fb-vr-ghost fb-vr-stop';
    const pause=button('Pause after this part',togglePause);pause.className='fb-vr-ghost';pause.hidden=true;
    const libraryLink=button('Library',openProjects);libraryLink.className='fb-vr-link';
    const emptyQueue=el('p','No story is processing.','fb-vr-note');
    const actionbar=el('div',undefined,'fb-vr-actionbar');actionbar.append(start,pause,cancel,retry,seriesRetry);
    const SINGLE_NOTE='About 5–15 minutes · keep this panel open',note=el('p',SINGLE_NOTE,'fb-vr-note');
    status.setAttribute('aria-live','polite');progressHead.tabIndex=-1;progress.hidden=true;
    setup.append(steps,drop,seriesRow,seriesList,seriesTotal,note);
    queue.append(emptyQueue,progress,ready);
    wrap.append(header,storyHeader,nav,setup,queue,status,libraryLink,actionbar);body.append(wrap);
    function canPause(){return !!reverseRun&&studioStatus==='running'&&!!prog.series&&prog.current<prog.names.length;}
    function paintActions(){
      start.hidden=view!=='create'||!!reverseRun;
      retry.hidden=!!reverseRun||!singleResume;
      seriesRetry.hidden=!!reverseRun||!seriesResume;
      cancel.hidden=!reverseRun;
      cancel.disabled=studioStatus==='stopping';
      cancel.textContent=cancel.disabled?'Stopping…':'■  Stop';
      pause.hidden=!canPause()&&studioStatus!=='paused';
      pause.textContent=studioStatus==='paused'?'Resume':pausePending?'Keep going after this part':'Pause after this part';
      libraryLink.disabled=!!reverseRun;
    }
    function togglePause(){
      if(studioStatus==='paused'){unpause?.();return;}
      if(canPause()){pausePending=!pausePending;paintActions();}
    }
    function stop(){
      if(!reverseRun||studioStatus==='stopping')return;
      studioStatus='stopping';pausePending=false;prog.step='Stopping… The current Gemini operation may take a moment to close.';
      reverseRun.abort();paintProgress();paintActions();
    }
    async function pauseAtBoundary(signal){
      studioStatus='paused';prog.current=prog.done+1;prog.phase=-1;prog.step='Resume to start the next clip.';
      paintProgress();paintActions();
      await new Promise(resolve=>{
        unpause=resolve;signal.addEventListener('abort',resolve,{once:true});
      }).finally(()=>{signal.removeEventListener('abort',unpause);unpause=null;});
      pausePending=false;
      if(!signal.aborted){studioStatus='running';prog.step='Starting the next clip…';paintProgress();paintActions();}
    }
    setView('create');paintSeries();
    paintConnection();window.addEventListener('focus',paintConnection);
    window.addEventListener('pagehide',()=>{window.removeEventListener('focus',paintConnection);clearInterval(ticker);},{once:true});
    chrome.storage.local.get('facelessActiveProjectId').then(async({facelessActiveProjectId})=>{
      const records=(await store('getAll')).filter(r=>r.origin==='video-reverse'&&r.project);
      const last=records.find(r=>r.id===facelessActiveProjectId)||records.sort((a,b)=>b.createdAt-a.createdAt)[0];
      if(last&&!savedTitleChanged&&!picked().length){lastTitle=storyName(last);updateTitle();}
    }).catch(()=>{});
  }
  async function factoryScreen(){
    const F=await factoryModule(),f=await factoryGet(),allowed=await factoryAllowedNow();
    clear();factoryShown=true;body.append(el('small','Overnight Auto-Factory · Pro'),el('h3','Make up to 5 stories while you sleep'));
    body.append(el('p','Each story is written, its images and videos are made with Auto, and the final MP4 is exported (no subtitles, no music). Keep the PC on, Chrome open and this panel open; the screen stays awake while the Factory runs.','fb-muted'));
    if(f){
      const list=el('div',undefined,'fb-factory-list');
      f.stories.forEach((x,i)=>{const row=el('div',undefined,'fb-factory-row fb-factory-'+x.status);row.append(el('strong',f.series?F.storyLabel(f,i)+(F.partOf(f,i)>1?'':' · '+(x.topic||'topic coming from AI Story')):(i+1)+'. '+(x.topic||'Topic coming from AI Story')),el('small',({waiting:'Waiting',building:'Writing the story…',running:'Making images and videos…',exporting:'Exporting the MP4…',done:'✓ Done',incomplete:'Needs attention',skipped:'Skipped',paused:'Paused'})[x.status]+(x.retryAt>Date.now()?' · automatic retry at '+new Date(x.retryAt).toLocaleTimeString():'')+(x.reason?' · '+x.reason:'')));if(x.projectId&&x.status!=='building')row.append(button('Open',async()=>{const p=(await store('getAll')).find(r=>r.id===x.projectId);if(p)openProject(p);}));list.append(row);});
      if(f.status==='running'&&f.retryAt>Date.now())body.append(el('p',(f.retryReason==='media'?'Some images or videos failed. The Factory makes the missing ones again at ':'Hourly limit reached. Factory will retry automatically at ')+new Date(f.retryAt).toLocaleTimeString()+'. Keep this panel open.','fb-next-stage'));
      body.append(el('div',f.status==='running'?'Running · '+F.report(f)[0]:f.status==='done'?'Finished · '+F.report(f)[0]:'Stopped · '+(f.stopReason||''),'fb-next-stage'),list);
      const actions=el('div',undefined,'fb-actions');
      if(f.status==='running')actions.append(button('Stop the Factory',async()=>{const latest=await factoryGet();if(latest){latest.status='stopped';latest.stopReason='Stopped by you.';latest.endedAt=Date.now();for(const x of latest.stories)if(['building','running','exporting'].includes(x.status)){x.status='paused';x.reason='stopped by you';}await factoryPut(latest);}await factoryAwake(false);if(running&&typeof stopQueue==='function')stopQueue();}));
      else{
        const left=f.stories.some(x=>['waiting','paused'].includes(x.status));
        if(left&&allowed.ok)actions.append(button('Resume Factory',async()=>{if(running)throw Error('Wait for the current run to finish.');const latest=await factoryGet();latest.status='running';latest.stopReason='';await factoryPut(latest);await factoryAwake(true);factoryLater(200);}));
        actions.append(button('New Factory run',async()=>{await chrome.storage.local.remove(FACTORY_KEY);factoryScreen();}));
      }
      actions.append(button('Back',()=>{factoryShown=false;home();}));body.append(actions);return;
    }
    if(!allowed.ok){body.append(el('p',allowed.reason,'fb-message'));body.append(button('Back',()=>{factoryShown=false;home();}));return;}
    const form=el('div',undefined,'fb-factory-form');
    const pick=el('select');pick.setAttribute('aria-label','Template');for(const t of orderedTemplates(templates).filter(factoryTemplate))pick.append(new Option(t.title,t.id));
    const mode=el('select');mode.setAttribute('aria-label','Topics');mode.append(new Option('AI picks the topics','auto'),new Option('I type my topics','list'));
    const list=el('textarea');list.rows=5;list.placeholder='One topic per line (up to 5)';list.hidden=true;list.setAttribute('aria-label','Your topics');
    const count=el('select');count.setAttribute('aria-label','How many stories');for(let n=1;n<=5;n++)count.append(new Option(n+(n===1?' story':' stories'),String(n)));count.value='3';
    const sheets=el('input');sheets.type='checkbox';sheets.id='fbFactorySheets';const sheetsLabel=el('label','Storyboard sheets (about 70% fewer image credits)');sheetsLabel.htmlFor=sheets.id;const sheetsRow=el('div',undefined,'fb-factory-check');sheetsRow.append(sheets,sheetsLabel);
    const kind=el('select');kind.setAttribute('aria-label','Stories or series');kind.append(new Option('Separate stories','stories'),new Option('One series (Part 1, 2, 3…)','series'),new Option('Several series (each Part 1, 2, 3…)','multi'));
    const parts=el('select');parts.setAttribute('aria-label','Parts in the series');for(const n of [2,3])parts.append(new Option(n+' parts',String(n)));
     
     
    let chosen={};const platPanel=el('div',undefined,'fb-platform-panel fb-factory-platforms');platPanel.append(el('strong','Generation platforms'));
    const platModels=el('label','Flow video model'),platModel=el('select');for(const name of B.flowVideoModels())platModel.append(new Option(B.flowModelLabel(name),name));platModels.append(platModel);
    const platGroups={};
    for(const [key,label,platforms] of [['imagePlatform','Images',['gemini','chatgpt','flow','grok','oxlabs']],['videoPlatform','Videos',['flow','gemini','grok']]]){
      const row=el('div',undefined,'fb-platform-row'),group=el('div',undefined,'fb-platform-options');row.append(el('strong',label),group);group.setAttribute('role','group');group.setAttribute('aria-label',label+' platform');platGroups[key]=group;
      for(const platform of platforms){const b=button('',()=>{chosen[key]=platform;paintPlatforms();});b.dataset.platform=platform;const icon=el('img');icon.src=platformIcon(platform);icon.alt='';b.append(icon,el('span',PILL_NAMES[platform]));group.append(b);}
      platPanel.append(row);
    }
    platPanel.append(platModels);
     
     
     
    const WORKFLOW_NOTES={refs:'Makes each character and place once, then every scene image from them, so faces stay the same.',direct:'Makes each scene image straight from its prompt: faster, but faces can change between scenes.',ingredients:'Makes only the character and place images; each video is made from them, with no scene images.'};
    let workflow='refs';const flowRow=el('div',undefined,'fb-platform-row'),flowGroup=el('div',undefined,'fb-platform-options'),flowNote=el('small','','fb-muted fb-workflow-note');
    flowRow.append(el('strong','Workflow'),flowGroup);flowGroup.setAttribute('role','group');flowGroup.setAttribute('aria-label','Workflow');
    for(const [value,label] of [['refs','Character images first'],['direct','Direct scene images'],['ingredients','Ingredients to Video']]){const b=button(label,()=>{workflow=value;paintWorkflow();});b.dataset.workflow=value;flowGroup.append(b);}
    platPanel.insertBefore(flowRow,platPanel.children[1]);platPanel.insertBefore(flowNote,flowRow.nextSibling);
    const workflowLocked=t=>!!t&&[56,57].includes(Number(t.answers.niche)),hasCast=t=>!!(t?.answers.characterIds||[]).length;
    const paintWorkflow=()=>{const t=templates.find(x=>x.id===pick.value),locked=workflowLocked(t);
      for(const b of flowGroup.children){b.disabled=locked&&b.dataset.workflow!=='refs'||hasCast(t)&&b.dataset.workflow==='direct';b.setAttribute('aria-pressed',String(b.dataset.workflow===workflow));}
      flowNote.textContent=locked?'This template always makes character images first.':WORKFLOW_NOTES[workflow];
      sheets.disabled=workflow==='ingredients';if(sheets.disabled)sheets.checked=false;};
    const loadWorkflow=()=>{const t=templates.find(x=>x.id===pick.value),a=t?.answers||{};workflow=workflowLocked(t)?'refs':a.exportProfile==='Recurring assets + video'?'ingredients':a.imageWorkflow==='Direct scene frames'&&!hasCast(t)?'direct':'refs';paintWorkflow();};
    pick.addEventListener('change',loadWorkflow);
    const paintPlatforms=()=>{for(const [key,group] of Object.entries(platGroups))for(const b of group.children)b.setAttribute('aria-pressed',String(b.dataset.platform===chosen[key]));platModels.hidden=chosen.videoPlatform!=='flow';};
    const loadPlatforms=()=>{const t=templates.find(x=>x.id===pick.value);chosen=B.generationTargets(t?.target,settings);if(!['flow','gemini','grok'].includes(chosen.videoPlatform))chosen.videoPlatform='flow'; if(chosen.model&&!Array.from(platModel.options).some(x=>x.value===chosen.model))platModel.append(new Option(chosen.model,chosen.model));platModel.value=chosen.model||B.currentFlowModel('Omni 1.1 Flash');paintPlatforms();};
    pick.addEventListener('change',loadPlatforms);
     
     
    const lang=el('select');lang.setAttribute('aria-label','Viewer language');
    const customLang=el('input');customLang.type='text';customLang.maxLength=80;customLang.placeholder='Which language? (e.g. Bangla)';customLang.setAttribute('aria-label','Which language?');
    const country=el('select');country.setAttribute('aria-label','Story country');for(const name of B.DRAMA_COUNTRIES)country.append(new Option(name,name));
    const customCountry=el('input');customCountry.type='text';customCountry.maxLength=120;customCountry.placeholder='Which country or culture?';customCountry.setAttribute('aria-label','Which country or culture?');
    const loadLanguage=()=>{const t=templates.find(x=>x.id===pick.value),want=Number(t?.answers.niche)===70?'English':B.LANGUAGES.includes(t?.answers.language)?t.answers.language:'English';lang.textContent='';for(const name of languageChoices(t?.answers.niche,want))lang.append(new Option(name,name));lang.value=want;customLang.value=t?.answers.customLanguage||'';country.value=B.DRAMA_COUNTRIES.includes(t?.answers.dramaCountry)?t.answers.dramaCountry:'Auto (match the language)';customCountry.value=t?.answers.customCountry||'';};
    country.addEventListener('change',()=>{const main=B.countryLanguage(country.value);if(main)lang.value=main;sync();});lang.addEventListener('change',()=>sync());
    pick.addEventListener('change',loadLanguage);loadLanguage();
    const extras=el('div',undefined,'fb-factory-extras');let extraInputs=[];
    const loadExtras=()=>{const t=templates.find(x=>x.id===pick.value);extras.textContent='';extraInputs=factoryTextSteps(t?.answers).map(s=>{const input=el('textarea');input.rows=3;input.maxLength=24000;input.placeholder=s.auto?'Optional · leave empty and each story follows its topic (for example the speaker you describe in the topic)':'Used for every story of this run';input.setAttribute('aria-label',s.label);input.dataset.key=s.key;input.dataset.auto=s.auto;const row=el('label',undefined,'fb-factory-field');row.append(el('span',s.label+(s.auto?' (optional)':'')),input);extras.append(row);return input;});extras.hidden=!extraInputs.length;};
    pick.addEventListener('change',loadExtras);loadExtras();
    let listRow=null,kindRow=null,partsRow=null,countRow=null,customLangRow=null,countryRow=null,customCountryRow=null;
    const sync=()=>{const t=templates.find(x=>x.id===pick.value),drama=!!t&&B.isDrama(t.answers.niche);if(!drama)kind.value='stories';const series=kind.value==='series',multi=kind.value==='multi';
      if(kindRow)kindRow.hidden=!drama;if(partsRow)partsRow.hidden=!series&&!multi;if(countRow)countRow.hidden=series;
      const aiDrama=!!t&&B.isWorldDrama(t.answers.niche);if(customLangRow)customLangRow.hidden=lang.value!=='Custom';if(countryRow)countryRow.hidden=!aiDrama;if(customCountryRow)customCountryRow.hidden=!aiDrama||country.value!=='Custom';
      for(const o of count.options)o.text=o.value+(multi?' series':o.value==='1'?' story':' stories');
      if(listRow)listRow.hidden=mode.value!=='list';list.placeholder=series?'The series topic (one line)':multi?'One series topic per line (up to 5)':'One topic per line (up to 5)';count.disabled=mode.value==='list';};
    mode.onchange=sync;kind.onchange=sync;pick.addEventListener('change',sync);
    for(const [label,input] of [['Template',pick],['Story country',country],['',customCountry],['Language',lang],['',customLang],['Make',kind],['Parts',parts],['Topics',mode],['',list],['How many tonight',count]]){const row=el('label',undefined,'fb-factory-field');if(label)row.append(el('span',label));row.append(input);if(input===list){listRow=row;row.hidden=true;}if(input===kind)kindRow=row;if(input===parts)partsRow=row;if(input===count)countRow=row;if(input===customLang)customLangRow=row;if(input===country)countryRow=row;if(input===customCountry)customCountryRow=row;form.append(row);}
    sync();form.firstChild.after(extras);
     
    const sw=el('input');sw.type='checkbox';sw.id='fbFactorySwitch';const swLabel=el('label','When Flow credits run out, switch to my next Flow account');swLabel.htmlFor=sw.id;const swRow=el('div',undefined,'fb-factory-check');swRow.append(sw,swLabel);
     
    const accBox=el('div',undefined,'fb-factory-accounts');accBox.hidden=true;accBox.append(el('div','▸ FLOW ACCOUNTS · USED IN ORDER','fb-acc-head'));
    const accGrid=el('div',undefined,'fb-acc-grid');accBox.append(accGrid);
    const ACC_NAMES=['Main','2nd','3rd','4th','5th','6th','7th','8th','9th','10th'];const accChecks=ACC_NAMES.map((name,n)=>{const c=el('input');c.type='checkbox';c.id='fbFactoryAcc'+n;c.value=String(n);c.checked=n<2;c.className='fb-acc-input';const l=el('label',name);l.htmlFor=c.id;l.className='fb-acc-chip';l.title=n===0?'Your main Google account in Flow':'The '+name+' account in Flow\'s account menu';accGrid.append(c,l);return c;});
    const paid=el('input');paid.type='checkbox';paid.id='fbFactoryPaid';const paidLabel=el('label','Each chosen account has its own paid Flow plan');paidLabel.htmlFor=paid.id;const paidRow=el('div',undefined,'fb-factory-check fb-factory-paid');paidRow.append(paid,paidLabel);
    accBox.append(el('small','Order of Flow\'s account menu · max 10 (Discord Pro 2) · sign in to each in Chrome first · ~2½ min pause before a switch · unusual activity stops all.','fb-acc-note'),paidRow);
    sw.onchange=()=>{accBox.hidden=!sw.checked;};
    const sep=()=>el('hr',undefined,'fb-factory-sep');form.append(sep(),platPanel,sep(),sheetsRow,swRow,accBox,sep());body.append(form);loadPlatforms();loadWorkflow();
    const start=button('▶ Start the Factory',async()=>{
      if(running)throw Error('Wait for the current run to finish first.');
      const t=templates.find(x=>x.id===pick.value);if(!t)throw Error('Choose a template.');
      const target={...t.target,imagePlatform:chosen.imagePlatform,videoPlatform:chosen.videoPlatform,model:platModel.value};
      const duration=Number(t.answers.sceneDuration);if(target.videoPlatform==='flow'&&/^veo/i.test(target.model)&&duration!==8)throw Error('This template uses '+duration+'s scenes. Select Flow Omni, Gemini or Grok; Veo needs 8s scenes.');
      if(workflow==='ingredients'&&target.videoPlatform==='grok')throw Error('Grok Ingredients to Video needs 2 or more character images in every scene. Choose Flow or Gemini videos, or another workflow.');
      if((target.videoPlatform==='grok'||target.imagePlatform==='grok')&&typeof ensureGrokAccess==='function'&&!await ensureGrokAccess())throw Error('Allow Grok access before starting.');
      const flowImages=['flow','chatgpt'].includes(B.generationTargets(target,settings).imagePlatform);
      const answers={...t.answers,language:lang.value};delete answers.customLanguage;
      if(!workflowLocked(t)){answers.exportProfile=workflow==='ingredients'?'Recurring assets + video':t.answers.exportProfile==='Recurring assets + video'||!t.answers.exportProfile?'Scene image + video':t.answers.exportProfile;answers.imageWorkflow=workflow==='direct'?'Direct scene frames':'Reference images first';}
      if(lang.value==='Custom'){if(!customLang.value.trim())throw Error('Type the language for the stories.');answers.customLanguage=customLang.value.trim();}
      for(const input of extraInputs){const v=input.value.trim()||input.dataset.auto;if(!v)throw Error('Fill in: '+input.getAttribute('aria-label'));answers[input.dataset.key]=v;}
      if(B.isWorldDrama(t.answers.niche)){answers.dramaCountry=country.value;delete answers.customCountry;if(country.value==='Custom'){if(!customCountry.value.trim())throw Error('Type the story country.');answers.customCountry=customCountry.value.trim();}}
      await factoryStart({templateId:t.id,answers,target,count:mode.value==='list'?5:Number(count.value),topicMode:mode.value,topics:list.value,storyboard:sheets.checked&&flowImages,switchAccounts:sw.checked,accounts:accChecks.filter(c=>c.checked).map(c=>Number(c.value)),confirmedPaid:paid.checked,series:kind.value!=='stories',parts:Number(parts.value),seriesCount:kind.value==='multi'?(mode.value==='list'?5:Number(count.value)):1});
      factoryScreen();
    });start.classList.add('fb-primary');
    body.append(el('small','Stops cleanly when Flow credits run out (everything made so far is kept) and at once if Flow reports unusual activity.','fb-muted'));
    const actions=el('div',undefined,'fb-actions');actions.append(button('Back',()=>{factoryShown=false;home();}),start);body.append(actions);
  }
   
  async function factoryQueueEnded(result,ids){
    if(result.clean||ids.length!==1)return;
    const F=await factoryModule(),f=await factoryGet();if(!f||f.status!=='running')return;
    const index=f.stories.findIndex(x=>x.projectId===ids[0]&&x.status==='running');if(index<0)return;
    let kind=F.classifyQueueEnd(result);
    if(kind==='hourly-limit')return factoryWaitHourly(f,index,result.reason);
     
     
    if(kind==='failed'&&result.refusedOnly)factorySay('story '+(index+1)+': Flow refused the same prompt twice; it is not resent automatically.');
    if(kind==='failed'&&!result.refusedOnly){const retry=F.scheduleMediaRetry(f,index,result.reason);if(retry){await factoryPut(f,true);factorySay('story '+(index+1)+': '+f.stories[index].reason+' at '+new Date(f.retryAt).toLocaleTimeString()+'.');return factoryLater(retry.ms);}}
    if(kind==='failed'){const p=(await store('getAll')).find(x=>x.id===ids[0]);if(F.canContinueWrittenPart(p))kind='media-incomplete';}
    const action=F.storyEnded(f,index,kind,kind==='failed'||kind==='media-incomplete'?'some prompts failed after repair':result.reason||'');await factoryPut(f,true);
    if(action.action==='stop')return factoryHalt(f,action.reason);
    if(action.action==='switch'){
       
      const label=F.flowAccountLabel(action.account);
      factorySay('Flow credits ran out. Switching to '+label+' in about '+Math.round(action.pauseMs/60000*10)/10+' minutes…');
      await new Promise(r=>setTimeout(r,action.pauseMs));
      const latest=await factoryGet();if(!latest||latest.status!=='running')return;
      try{await factoryUseAccount(action.account);}catch(e){return factoryHalt(latest,'Could not switch Flow to '+label+': '+(e.message||e)+'. Sign in to that account in Chrome, then resume the Factory.');}
      factorySay('now on '+label+'; continuing story '+(index+1)+'.');return factoryLater(3000);
    }
    if(action.action==='next'){factorySay('story '+(index+1)+(kind==='media-incomplete'?' needs attention; continuing: ':' skipped: ')+f.stories[index].reason);factoryLater(5000);}
  }
   
   
   
  let maintenance={on:false},maintenanceLayer=null,maintenanceBanner=null;
  function maintenanceNodes(){
    if(!maintenanceLayer){maintenanceLayer=el('div',undefined,'fb-maintenance');maintenanceBanner=el('div',undefined,'fb-maintenance-banner');maintenanceLayer.hidden=true;maintenanceBanner.hidden=true;maintenanceLayer.setAttribute('role','alertdialog');maintenanceLayer.setAttribute('aria-modal','true');maintenanceBanner.setAttribute('role','status');}
    return [maintenanceLayer,maintenanceBanner];
  }
  async function maintenanceBusy(){if(typeof running!=='undefined'&&running)return true;try{return (await factoryGet())?.status==='running';}catch{return false;}}
   
   
  async function maintenanceRefresh(){
    try{const connection=await chrome.storage.local.get(['remoteRepairUrl','remoteRepairToken']);if(!connection.remoteRepairToken||!connection.remoteRepairUrl)return maintenance;
      const r=await remoteRepairRequest(connection,'/builder/maintenance');maintenance=r.status===200&&r.body?.on===true?r.body:{on:false};announcements=r.status!==200?[]:(Array.isArray(r.body?.announcements)?r.body.announcements:[r.body?.announcement]).filter(a=>a?.text&&a?.id).slice(0,2);}catch{}
    await maintenancePaint();await announcementPaint().catch(()=>{});return maintenance;
  }
  async function maintenancePaint(){
    maintenanceNodes();const m=maintenance,title=m.mode==='upgrading'?'System is upgrading':'System in maintenance mode';
    const lock=on=>{maintenanceLayer.hidden=!on;dialog.classList.toggle('fb-locked',on);body.inert=on;message.inert=on;};
    if(!m.on){lock(false);maintenanceBanner.hidden=true;return;}
    if(m.pass||await maintenanceBusy()){
      lock(false);maintenanceBanner.replaceChildren(el('strong',title),el('span',m.pass?'Members are locked out. Your account passes.':'Your running story keeps going. New stories start after maintenance ends.'));maintenanceBanner.hidden=false;return;
    }
    maintenanceBanner.hidden=true;
    const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))icon.setAttribute(k,v);
    for(const d of ['M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z','M8 11V7a4 4 0 0 1 8 0v4','M12 15v2']){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);icon.append(path);}
    const badge=el('div',undefined,'fb-maintenance-lock');badge.append(icon);
    const card=el('div',undefined,'fb-maintenance-card'),heading=el('h3',title);heading.id='fbMaintenanceTitle';maintenanceLayer.setAttribute('aria-labelledby',heading.id);
    const status=el('p','','fb-maintenance-note');status.setAttribute('aria-live','polite');
    const again=button('Check again',async()=>{again.disabled=true;status.textContent='Checking…';try{const next=await maintenanceRefresh();if(next.on)status.textContent='Still in progress. Please check again in a few minutes.';}finally{again.disabled=false;}});
    card.append(badge,heading);if(m.message)card.append(userText('p',m.message,'fb-maintenance-message'));
    card.append(el('p','AI Story is paused for a short time. Your saved projects are safe on this device.'),again,status);
    maintenanceLayer.replaceChildren(card);lock(true);
  }
   
   
   
   
   
   
  const ANNOUNCEMENT_SLIDE_MS=6000;
  let announcements=[],announcementOpen=[],announcementIndex=0,announcementNode=null,announcementResize=null,announcementTimer=null;
  const announcementClosedNow=new Set();    
  function announcementMarquee(box,track){
    const fit=()=>{const cw=box.clientWidth,tw=track.scrollWidth;if(!cw||!tw)return;track.style.setProperty('--fb-from',cw+'px');track.style.setProperty('--fb-to',-tw+'px');track.style.setProperty('--fb-marquee',Math.max(6,(cw+tw)/55).toFixed(1)+'s');};
    fit();announcementResize?.disconnect();if(typeof ResizeObserver==='function'){announcementResize=new ResizeObserver(fit);announcementResize.observe(box);}
  }
  async function announcementPaint(){
    if(!announcementNode){
      announcementNode=el('aside',undefined,'fb-announcement');announcementNode.hidden=true;announcementNode.setAttribute('role','status');
      const anchor=document.getElementById('updateBanner')||document.querySelector('.top-tabs');if(!anchor){announcementNode=null;return;}
      anchor.id==='updateBanner'?anchor.after(announcementNode):anchor.before(announcementNode);
    }
    const stored=await chrome.storage.local.get(['announcementClosed','announcementClosedIds']);
    const closed=new Set([...(Array.isArray(stored.announcementClosedIds)?stored.announcementClosedIds:[]),stored.announcementClosed,...announcementClosedNow].filter(Boolean));
    const before=announcementOpen.map(a=>a.id).join('|');
    announcementOpen=announcements.filter(a=>!closed.has(a.id));
    clearInterval(announcementTimer);announcementTimer=null;
    if(!announcementOpen.length){announcementNode.hidden=true;announcementNode.replaceChildren();delete announcementNode.dataset.id;announcementResize?.disconnect();return;}
     
    const at=announcementOpen.findIndex(a=>a.id===announcementNode.dataset.id);
    if(at<0||announcementNode.hidden||before!==announcementOpen.map(a=>a.id).join('|'))announcementShow(at<0?0:at,false);
    if(announcementOpen.length>1)announcementTimer=setInterval(()=>{
      if(document.hidden||announcementNode.matches(':hover,:focus-within'))return;
      announcementShow((announcementIndex+1)%announcementOpen.length,true);
    },ANNOUNCEMENT_SLIDE_MS);
  }
  function announcementShow(index,slide){
    const a=announcementOpen[index];if(!a)return;announcementIndex=index;
    announcementNode.dataset.id=a.id;announcementNode.dataset.style=a.style||'info';
    const content=el('span',undefined,'fb-announcement-slide');if(slide)content.classList.add('fb-announcement-slide-in');
    const icon=el('span',a.style==='important'?'⚠':a.style==='promo'?'🎁':'📣','fb-announcement-icon');icon.setAttribute('aria-hidden','true');
    const marquee=el('span',undefined,'fb-announcement-marquee'),track=el('span',undefined,'fb-announcement-track');
    marquee.title=a.text;track.append(userText('span',a.text,'fb-announcement-text'));marquee.append(track);content.append(icon,marquee);
    if(a.link){const link=el('a',a.label||'Open','fb-announcement-link');if(a.label)link.setAttribute('data-no-i18n','');link.href=a.link;link.target='_blank';link.rel='noopener noreferrer';content.append(link);}
    const parts=[content];
    if(announcementOpen.length>1){
      const dots=el('span',undefined,'fb-announcement-dots');
      announcementOpen.forEach((_,i)=>{const dot=el('button','','fb-announcement-dot');dot.type='button';dot.setAttribute('aria-label','Announcement '+(i+1)+' of '+announcementOpen.length);if(i===index)dot.setAttribute('aria-current','true');dot.onclick=()=>{if(i!==announcementIndex)announcementShow(i,true);};dots.append(dot);});
      parts.push(dots);
    }
    const close=el('button','×','fb-announcement-close');close.type='button';close.setAttribute('aria-label','Close announcement');close.title='Close';
    close.onclick=async()=>{announcementClosedNow.add(a.id);try{const {announcementClosedIds:ids}=await chrome.storage.local.get('announcementClosedIds');await chrome.storage.local.set({announcementClosedIds:[...(Array.isArray(ids)?ids:[]).filter(id=>id!==a.id),a.id].slice(-20)});}catch{}announcementPaint().catch(()=>{});};
    parts.push(close);announcementNode.replaceChildren(...parts);announcementNode.hidden=false;announcementMarquee(marquee,track);
  }
  async function refreshWorkspaceProgress(projectId){
    if(selected?.id===projectId&&dialog.open){
      const revision=projectRenderRevision,p=(await store('getAll')).find(x=>x.id===projectId);
      if(p&&revision===projectRenderRevision&&dialog.open)await openProject(p,{refreshOnly:true});
    }else if(!selected)await refreshWorkspaceProjectList?.();
    await showContinuation();
    window.dispatchEvent(new Event('first-project-change'));
  }
  async function init(){
    const data=await Promise.all([fetch('lib/faceless-niches.json').then(r=>r.json()),fetch('lib/faceless-templates.json').then(r=>r.json())]);catalog=data[0];templates=data[1].templates;
    const style=el('style');style.textContent='.fb-dialog{color:#eee;background:#12111d;border:1px solid #776493;border-radius:20px;width:min(560px,90vw);max-height:85vh;padding:20px}.fb-dialog::backdrop{background:#070611c9;backdrop-filter:blur(6px)}.fb-body{display:grid;gap:12px}.fb-dialog h2,.fb-dialog h3,.fb-dialog p{margin:4px 0}.fb-dialog h2{font-size:18px;margin-right:auto}.fb-dialog .fb-primary{background:linear-gradient(110deg,#bea0ff,#8ee5df);color:#171020;font-weight:700}.fb-dialog select,.fb-dialog textarea{width:100%;box-sizing:border-box;background:#191724;color:#eee;border:1px solid #443950;border-radius:10px;padding:10px;font:inherit}.fb-dialog button{padding:9px 12px;border:1px solid #594b76;border-radius:10px;background:#282136;color:#eee;font:inherit;cursor:pointer}.fb-dialog button:hover{border-color:#82e8e3;background:#342a48}.fb-card{display:grid;gap:8px;border:1px solid #363044;border-radius:12px;padding:12px}.fb-card img{max-width:160px;max-height:130px;object-fit:contain}.fb-actions{display:flex;flex-wrap:wrap;gap:8px}.fb-muted,.fb-dialog small{color:#b7adc9;font-size:12px}.fb-message{color:#ffcf97;white-space:pre-wrap}.fb-launch{margin:8px 0}.fb-gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.fb-dialog .fb-template{display:grid;gap:7px;text-align:left;padding:14px;background:linear-gradient(145deg,#211c32,#151924);transition:transform .16s,border-color .16s}.fb-dialog .fb-template:hover{transform:translateY(-2px);border-color:#ba9bfa}.fb-template-icon{color:#9eece8;font-size:22px}.fb-template strong{font-size:13px}.fb-dialog .fb-template small{font-size:11px}@media(max-width:360px){.fb-gallery{grid-template-columns:1fr}}';document.head.append(style);
    const top=el('div',undefined,'fb-actions fb-builder-head'),mark=el('span',undefined,'fb-builder-mark');mark.setAttribute('aria-hidden','true');
    const movieIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');
    for(const [name,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round'}))movieIcon.setAttribute(name,value);
    for(const d of ['M3 10h18v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z','M3 10 2 5l18-3 1 5Z','m7 4 3 4','m13 3 3 4','M10 13l5 3-5 3Z']){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);movieIcon.append(path);}mark.append(movieIcon);top.append(mark,el('h2','AI Story'),el('span',templates.length+' templates','fb-builder-count'),button('Control →',()=>dialog.close()));maintenanceNodes();dialog.append(top,maintenanceBanner,message,body,maintenanceLayer);$('controlTabPanel').after(dialog);
     
    maintenanceRefresh();setInterval(()=>{if(!document.hidden)maintenanceRefresh();},120000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)maintenanceRefresh();});
    const builderTab=button('AI Story',async()=>{const alreadyBrowsing=dialog.open&&Boolean(body.querySelector('.fb-gallery'));switchTab(dialog.id,builderTab);if(!alreadyBrowsing)await home();});builderTab.id='builderTabBtn';builderTab.className='top-tab';builderTab.setAttribute('role','tab');builderTab.setAttribute('aria-controls',dialog.id);builderTab.setAttribute('aria-selected','false');$('controlTabBtn').after(builderTab);
    try{const saved=(await chrome.storage.local.get('facelessAutoRun')).facelessAutoRun;if(saved)autoRun={on:saved.on===true};}catch{}
    await restoreFactory();
    if(typeof BroadcastChannel==='function'){
      const channel=new BroadcastChannel('flow-story-workspace');
      channel.onmessage=({data})=>{if(data?.progressChanged&&data.projectId)refreshWorkspaceProgress(data.projectId).catch(e=>console.warn('Workspace progress:',e));};
      window.addEventListener('pagehide',()=>channel.close());
    }
    chrome.runtime.onMessage.addListener((message,sender,reply)=>{
      if(message?.type!=='workspace-clip-progress-active'||sender.id!==chrome.runtime.id)return false;
      const page=String(sender.url||'').split(/[?#]/)[0];
      if(!['story-workspace.html','control.html'].some(file=>page===chrome.runtime.getURL(file)))return false;
      const item=(running||(typeof activeRuns!=='undefined'&&activeRuns.size>0))&&queue.find(x=>(x.builderProjectId||x.manualProjectId)===message.projectId);
       
      if(item){item.workspaceClipImportedDuringRun=true;reply({active:true});}
      return false;
    });
    chrome.runtime.onMessage.addListener((message,sender)=>{if(message?.type==='factory-export-done'&&sender.id===chrome.runtime.id&&String(sender.url||'').startsWith(chrome.runtime.getURL('story-workspace.html')))factoryExportDone(message).catch(e=>factorySay(e.message));return false;});
    continuation=el('section',undefined,'fb-continuation');continuation.hidden=true;$('runCard').after(continuation);await showContinuation();scheduleBuildWatch();window.dispatchEvent(new Event('first-project-change'));
  }
   
   
  function mcpSnapshot(){return{templates:templates.map(x=>({id:x.id,title:x.title,language:x.answers.language||'English'})),languages:B.LANGUAGES.filter(x=>x!=='Custom')};}
  async function mcpFactory(){const f=await factoryGet();return f&&{status:f.status,stopReason:f.stopReason||'',startedAt:f.startedAt,endedAt:f.endedAt||0,stories:f.stories.map(s=>({topic:s.topic,status:s.status,reason:s.reason||''}))};}
   
   
   
  function factoryTemplate(t){return Number(t?.answers?.niche)!==56;}
   
   
   
  function factoryAuto(a,key){const n=Number(a?.niche);if(key==='topicLane')return 'Not chosen in the Factory: follow each topic.';if(key!=='special')return '';
    return ({29:'Not chosen in the Factory: the object named in each topic speaks; if the topic names none, pick an everyday object that fits the topic.',
      31:'Not chosen in the Factory: follow the character described in each topic; if the topic describes none, create one consistent host who fits the topic.',
      32:'Not chosen in the Factory: follow the speaker described in each topic (real or AI, look, age, clothing, place); if the topic describes none, use a realistic AI presenter who fits the topic.'})[n]||'';}
  function factoryTextSteps(a){if(!a)return[];return B.steps({...a,topic:'-',topicMode:'Existing topic',partsTotal:String(a.partsTotal||1)}).filter(s=>s.type==='text'&&!['topic','customLanguage','customCountry'].includes(s.key)&&!String(a[s.key]??'').trim()).map(s=>({...s,auto:factoryAuto(a,s.key)}));}
  async function mcpStartFactory({templateId,topics,language}){
    if(running)throw Error('A queue is already running in the panel. Wait for it to finish.');
    const t=templates.find(x=>x.id===templateId);if(!t)throw Error('Unknown template "'+templateId+'". Use list_templates.');
    if(!factoryTemplate(t))throw Error('The template "'+t.title+'" cannot run in the Factory yet. Make it with AI Story → New story.');
    const answers={...t.answers};
    const missing=factoryTextSteps(answers).filter(s=>!s.auto||!(answers[s.key]=s.auto));if(missing.length)throw Error('The template "'+t.title+'" needs: '+missing.map(s=>s.label).join('; ')+'. Start it from the Factory in the panel.');
    if(language&&language!==answers.language){if(Number(answers.niche)===70&&language!=='English')throw Error('Dad Joke Shorts is English only.');if(!B.LANGUAGES.includes(language)||language==='Custom')throw Error('Unknown language "'+language+'".');answers.language=language;delete answers.customLanguage;}
    const g=B.generationTargets(t.target,settings),target={...t.target,imagePlatform:g.imagePlatform,videoPlatform:g.videoPlatform,model:g.model};
    if(target.videoPlatform!=='flow')throw Error('The AI assistant can only start Flow runs. Choose Flow in AI Story settings.');
     
    if(target.imagePlatform==='grok'&&!await chrome.permissions.contains({origins:['https://grok.com/*','https://*.grok.com/*']}).catch(()=>false))throw Error('This template makes its images on Grok. Allow Grok access once in the panel (AI Story → Factory → Start with Grok images), then try again.');
    if(/^veo/i.test(target.model||'')&&Number(t.answers.sceneDuration)!==8)throw Error('This template uses '+t.answers.sceneDuration+'s scenes; Veo needs 8s scenes. Choose Flow Omni in AI Story.');
    const list=(topics||[]).map(x=>String(x).trim()).filter(Boolean).slice(0,5);
    if(await factoryStart({templateId:t.id,answers,target,count:list.length,topicMode:'list',topics:list.join('\n'),storyboard:false,switchAccounts:false,accounts:[],series:false})===false)throw Error('This month\'s Factory run is used. Upgrade to Pro for more.');
    return 'Story Factory started: '+list.length+(list.length===1?' story':' stories')+' with '+t.title+'.';
  }
   
  async function mcpSaveProject(args){
     
    const M=await import('./lib/mcp-project.mjs'),library=M.castNames(args).length?await (await import('./lib/character-library.mjs')).listCharacters():[],p=M.buildProject(args,settings,B,{library}),pictures=p.castPictures;delete p.castPictures;
    p.media ||= {};for(const c of pictures){await attach(p,c.assetId,c.blob,c.blob.type==='image/jpeg'?'jpg':String(c.blob.type||'image/png').split('/')[1]||'png');p.media[c.assetId].libraryCharacter={id:c.characterId,name:c.name};}
    await store('put',p);
    if(!running){await chrome.storage.local.set({facelessActiveProjectId:p.id,facelessDismissedProjectId:''});await showContinuation();}
    log('AI assistant saved a project: '+p.project.title);
    const steps=p.setup.exportProfile==='Recurring assets + video'?p.project.assets.length+' ingredient image(s), then videos':'scene images, then videos';
    return 'Saved "'+p.project.title.slice(0,60)+'": '+p.project.scenes.length+' scene(s), '+steps+'. Images: '+p.target.imagePlatform+'. Videos: '+(p.target.model||'Flow')+'.'+(pictures.length?' Cast: '+pictures.length+' saved character(s).':'')+' Nothing has started. Project id: '+p.id.slice(0,8)+'. It is in AI Story > Projects.';
  }
  async function mcpRunProject({projectId}){
    if(running)throw Error('A queue is already running in the panel. Wait for it to finish.');
    const unfinished=queue.filter(x=>['pending','error'].includes(x.status)).length;if(unfinished)throw Error('The panel queue still has '+unfinished+' unfinished prompt(s). Finish or clear them in the panel first.');
    if((await mcpFactory())?.status==='running')throw Error('The Story Factory is running. Wait for it to finish.');
    const p=(await store('getAll')).find(x=>x.origin==='ai-chat'&&String(x.id).slice(0,8)===projectId);if(!p)throw Error('That project is not on this device. Save it again.');
    const next=autoNextStep(p);if(next.stop)throw Error(next.stop);
    const g=B.generationTargets(p.target,settings),engines=[...(next.stage==='videos'?[]:[g.imagePlatform]),g.videoPlatform],{chatInTheWay}=await import('./lib/mcp-project.mjs'),[tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true}).catch(()=>[]),inTheWay=chatInTheWay(tab?.url,engines);
    if(inTheWay)throw Error('This project runs on '+inTheWay+', and starting it from this chat would type into the chat. Press Auto: run all steps in the panel. Nothing was started.');
    if(engines.includes('grok')&&!await chrome.permissions.contains({origins:['https://grok.com/*','https://*.grok.com/*']}).catch(()=>false))throw Error('This project uses Grok. Press Auto: run all steps in the panel once to allow Grok.');
    await startFromProject(p,true,async()=>{quietLoad=true;try{return await next.run();}finally{quietLoad=false;}});
    if(!running)throw Error($('applyStatus').textContent||'The panel did not start. Open the project in AI Story to see why.');
    return 'Started "'+p.project.title.slice(0,60)+'": '+next.label+', then every remaining step. Progress is in get_status.';
  }
  async function mcpStopFactory(){
    const f=await factoryGet();if(f?.status!=='running')return 'The Story Factory is not running.';
    f.status='stopped';f.stopReason='Stopped by your AI assistant.';f.endedAt=Date.now();for(const x of f.stories)if(['building','running','exporting'].includes(x.status)){x.status='paused';x.reason='stopped by your AI assistant';}
    await factoryPut(f);await factoryAwake(false);if(running&&typeof stopQueue==='function')stopQueue();return 'Story Factory stopped. Everything made so far is kept.';
  }
   
  const firstProject={
    async snapshot(session){
      const records=await store('getAll'),p=session?records.find(p=>p.firstProjectSession===session&&p.id!=='draft'):null;
      const finished=p=>p.kind!=='topics'&&p.setup?.exportProfile!=='Image prompts only'&&p.state==='videos_finished'&&p.project?.scenes?.length>0&&p.project.scenes.every(s=>p.videoDoneIds?.includes(s.id));
      const draft=records.find(p=>p.id==='draft');
      return {ready:templates.length>0,hasFinished:records.some(p=>p.id!=='draft'&&p.kind!=='topics'&&p.setup?.exportProfile!=='Image prompts only'&&p.state==='videos_finished'),
        templates:templates.filter(t=>window.FirstProject?.TEMPLATES.includes(t.id)).map(t=>({id:t.id,title:t.title})),
        draft:draft?{guided:draft.firstProjectDraft?.session===session,owner:draft.firstProjectDraft?.owner}:null,
        project:p?{id:p.id,owner:p.firstProjectOwner,state:p.state,ready:!!p.project,finished:finished(p),sceneCount:p.project?.scenes?.length||0,
          reviewed:!!p.imagesReviewed,next:p.project?autoNextStep(p).stage:null,blocked:p.project?autoNextStep(p).stop:'',
          savedFolders:p.firstProjectSavedFolders||[],running:running&&queue.some(x=>x.builderProjectId===p.id),
          failed:queue.some(x=>x.builderProjectId===p.id&&x.status==='error')}:null};
    },
    async choose(id,owner,session){
      if(busy||running)throw Error('Wait for the current run to finish.');
      const draft=(await store('getAll')).find(p=>p.id==='draft');
      if(draft&&draft.firstProjectDraft?.session!==session)throw Error('A saved setup already exists. Open AI Story to finish it first.');
      const t=templates.find(t=>t.id===id&&window.FirstProject.TEMPLATES.includes(t.id));if(!t)throw Error('Choose a template first.');
      await window.FirstProject.authorize(owner);
      switchTab(dialog.id,$('builderTabBtn'));
      if(draft){answers=draft.answers;step=draft.step;quick=draft.quick;target=draft.target;activeTemplate=t;firstProjectDraft={owner,session};if(step>=B.steps(answers).length)quickSummary();else topic();return;}
      const guideTemplate={...t,answers:{...t.answers,sceneCount:'3',partsTotal:'1'},target:{...t.target,platform:'flow',imagePlatform:'flow',videoPlatform:'flow',model:B.FLOW_VIDEO_MODEL}};
      await openTemplate(guideTemplate);firstProjectDraft={owner,session};
    },
    async view(id,owner){
      await window.FirstProject.authorize(owner,false);
      const p=(await store('getAll')).find(p=>p.id===id&&p.firstProjectOwner===owner);if(!p)throw Error('This project is unavailable.');
      switchTab(dialog.id,$('builderTabBtn'));await openProject(p);
    },
    async generate(id,owner){
      if(busy||running)throw Error('Wait for the current run to finish.');
      await window.FirstProject.authorize(owner);
      const p=(await store('getAll')).find(p=>p.id===id&&p.firstProjectOwner===owner);if(!p?.project)throw Error('Review your scenes first.');
      const next=autoNextStep(p);if(next.stop)throw Error(next.stop);
       
      if(next.stage==='videos'&&!p.imagesReviewed){switchTab(dialog.id,$('builderTabBtn'));await openProject(p);return;}
      await startFromProject(p,false,next.run);
      switchTab('controlTabPanel',$('controlTabBtn'));
    },
    async all(){firstProjectDraft=null;switchTab(dialog.id,$('builderTabBtn'));await home('templates');},
    leave(){firstProjectDraft=null;},
    notice:error
  };
  window.FlowBuilderUI={factoryOwns,mcpSnapshot,mcpFactory,mcpStartFactory,mcpStopFactory,mcpSaveProject,mcpRunProject,manualQueueSaving,prepareManualQueue,rememberManualInput,captureManualVideo,removeWorkspaceProjects:async ids=>{const workspace=await import('./lib/story-workspace.mjs');for(const id of ids)await workspace.removeProject(id);},generateCover,regenerateScene,captureVideo,captureImage,queueEnded,queueChanged,autoRunOn,cancelStoryAuto,autoStatus,flowReferenceTags,autoProgress,factoryFlowTab,firstProject};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>init().catch(console.error));else init().catch(console.error);
})();




 
(()=>{const style=document.createElement('style');style.textContent=`
.fb-build-progress{padding:16px;border:1px solid #65508d;border-radius:14px;background:linear-gradient(120deg,#2a2042,#142d35);box-shadow:0 0 22px #a179ff15;display:grid;gap:12px}
.fb-progress-label{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:13px}.fb-progress-label span{color:#9ff3e8;font-weight:700;font-variant-numeric:tabular-nums}
.fb-progress-track{height:9px;background:#090c18;border-radius:20px;overflow:hidden}.fb-progress-fill{position:relative;height:100%;min-width:3px;border-radius:inherit;background:linear-gradient(90deg,#ad83ff,#80e8df);transition:width 2.8s ease;box-shadow:0 0 12px #a98bff88;overflow:hidden}
.fb-progress-fill::after{content:'';position:absolute;inset:0;background:linear-gradient(100deg,transparent,#ffffff80,transparent);transform:translateX(-100%);animation:fb-build-shimmer 1.8s linear infinite}.fb-build-progress small{font-size:11px;color:#bdb5cf}
@keyframes fb-build-shimmer{to{transform:translateX(100%)}}@media(prefers-reduced-motion:reduce){.fb-progress-fill{transition:none}.fb-progress-fill::after{animation:none}}
`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent=`
#builderTabPanel{width:auto;max-height:none;margin:16px 0;padding:16px;border-radius:16px;box-sizing:border-box}#builderTabPanel.hidden{display:none}#builderTabPanel .fb-body{margin-top:14px}#builderTabPanel .fb-card img{max-width:100%;max-height:240px;border-radius:10px}#builderTabPanel .fb-editors{min-width:0}#builderTabPanel summary{cursor:pointer;padding:6px 0;color:#cbb9f5;font-size:13px}#builderTabPanel label{display:grid;gap:7px;margin-top:14px;color:#bdb4d0;font-size:12px}#builderTabPanel textarea{display:block;min-height:84px;resize:vertical;line-height:1.65;font:13px/1.65 system-ui,sans-serif;color:#eae6f3;padding:12px;border-radius:10px;max-width:100%}#builderTabPanel textarea:focus{outline:2px solid #a994e5;outline-offset:2px}#builderTabPanel .fb-card{min-width:0}#builderTabPanel .fb-actions{gap:8px}#builderTabPanel input[type=file]{max-width:100%;font-size:12px}#builderTabBtn{white-space:nowrap}
`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent=`
.top-tabs{grid-template-columns:repeat(5,minmax(0,1fr));gap:2px;padding:3px;border-radius:10px}.top-tabs .top-tab{padding:8px 2px;font-size:11px;line-height:1.2;white-space:nowrap;border-radius:7px;min-height:32px}
#builderTabPanel{width:100%;max-width:none;padding:12px}#builderTabPanel .fb-body{width:100%;min-width:0;justify-items:stretch}#builderTabPanel .fb-media-card{display:grid;grid-template-columns:minmax(100px,30%) minmax(0,1fr);gap:14px;width:100%;max-width:none;box-sizing:border-box;align-items:start;margin:0;padding:12px}#builderTabPanel .fb-visual{display:grid;gap:10px;min-width:0}#builderTabPanel .fb-visual strong{font-size:11px}#builderTabPanel .fb-visual img{width:100%;max-height:280px;object-fit:contain;background:#0c0b14}#builderTabPanel .fb-editors label{margin-top:10px;font-size:10px;gap:5px}#builderTabPanel .fb-editors label:first-child{margin-top:0}#builderTabPanel .fb-editors textarea{font:11px/1.55 system-ui,sans-serif;padding:9px;min-height:66px;border-radius:8px}#builderTabPanel .fb-visual input{font-size:10px;width:100%;min-width:0}#builderTabPanel .fb-visual input::file-selector-button{font:10px system-ui;padding:5px;border:1px solid #65517d;border-radius:6px;background:#2a233b;color:#ddd}
@media(max-width:350px){#builderTabPanel .fb-media-card{grid-template-columns:minmax(80px,28%) minmax(0,1fr);gap:8px;padding:8px}.top-tabs .top-tab{font-size:10px}}
`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent=`
#builderTabPanel .fb-template{overflow:hidden;padding:10px;align-content:start}#builderTabPanel .fb-template-cover{display:block;width:100%;aspect-ratio:3/2;height:auto;object-fit:cover;border-radius:8px;background:#191624}#builderTabPanel .fb-template:has(.fb-template-cover) .fb-template-icon{display:none}
`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent=`#builderTabPanel .fb-template-section>summary{padding:12px;border:1px solid #645080;border-radius:10px;background:#251d35;color:#e1d4f7;font-weight:600;margin-bottom:12px}#builderTabPanel .fb-template-section .fb-gallery{margin-top:12px}`;document.head.append(style);})();

 
(()=>{const style=document.createElement('style');style.textContent=`
#builderTabPanel .fb-media-card{align-items:stretch}
#builderTabPanel .fb-media-card .fb-editors{display:flex;flex-direction:column;gap:10px;align-self:stretch;min-height:0}
#builderTabPanel .fb-media-card .fb-editors label{display:flex;flex-direction:column;flex:1 1 auto;margin:0;min-height:0}
#builderTabPanel .fb-media-card .fb-editors textarea{flex:1 1 auto;min-height:110px;height:auto;box-sizing:border-box;margin:0}
#builderTabPanel .fb-media-card .fb-editors label:only-child textarea{min-height:280px}
#builderTabPanel .fb-media-card .fb-visual{align-content:start}
`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent=`
#builderTabPanel .fb-project-section{width:100%;box-sizing:border-box;border:1px solid #40354f;border-radius:12px;overflow:hidden;background:#15121f}#builderTabPanel .fb-project-section>summary{font-size:12px;padding:10px 12px;margin:0;color:#e0d6ef;font-weight:600}#builderTabPanel .fb-project-list{display:grid;gap:0}#builderTabPanel .fb-project-row{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;box-sizing:border-box;padding:9px 12px;border-top:1px solid #30283e;min-height:58px}#builderTabPanel .fb-project-info{display:grid;gap:4px;min-width:0;flex:1}#builderTabPanel .fb-project-info strong{font-size:12px;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#builderTabPanel .fb-project-info small{font-size:10px;color:#a69bb9}#builderTabPanel .fb-project-row button{font-size:11px;padding:6px 9px;flex:none;width:auto;min-height:28px}#builderTabPanel .fb-project-pager{display:flex;align-items:center;justify-content:center;gap:12px}#builderTabPanel .fb-project-pager:not(:empty){padding:8px;border-top:1px solid #30283e}#builderTabPanel .fb-project-pager button{padding:4px 10px;font-size:12px}#builderTabPanel .fb-project-pager button:disabled{opacity:.35;cursor:default}
`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent=`
#builderTabPanel .fb-library-tabs{display:flex;gap:6px;border-bottom:1px solid #393044;padding-bottom:10px}#builderTabPanel .fb-library-tabs button{font-size:12px;padding:7px 12px;background:transparent;border-color:transparent}#builderTabPanel .fb-library-tabs button[aria-selected=true]{background:#302640;border-color:#745b95;color:#efe3ff}#builderTabPanel .fb-library-controls{display:grid;gap:8px}#builderTabPanel .fb-library-controls input{width:100%;box-sizing:border-box;border:1px solid #40374f;border-radius:9px;padding:10px;background:#15121d;color:#eee;font:12px system-ui}#builderTabPanel .fb-library-filters{display:grid;grid-template-columns:1fr 1fr;gap:8px}#builderTabPanel .fb-library-filters select{font-size:11px;padding:7px}#builderTabPanel .fb-library-results{display:grid;gap:12px;min-width:0}#builderTabPanel .fb-cover-box{position:relative;width:100%;aspect-ratio:3/2;border-radius:7px;background:linear-gradient(135deg,#2a2140,#191624);overflow:hidden}#builderTabPanel .fb-niche-badge{position:absolute;top:6px;left:6px;background:#251833e8;color:#e8d7ff;border:1px solid #b294cf77;border-radius:5px;padding:3px 6px;font-size:9px;font-weight:700}#builderTabPanel .fb-template-meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center}#builderTabPanel .fb-type-badge{font-size:9px;border-radius:5px;background:#17332f;color:#8be3cd;padding:3px 5px}#builderTabPanel .fb-template-meta small{font-size:9px}#builderTabPanel .fb-library-results .fb-project-list{border:1px solid #393044;border-radius:10px;overflow:hidden}#builderTabPanel .fb-template-cover{border-radius:7px}
`;document.head.append(style);})();

 
(()=>{const style=document.createElement('style');style.textContent=`
#builderTabPanel{padding:12px;margin-top:10px}#builderTabPanel>.fb-actions{align-items:center;gap:8px}#builderTabPanel>.fb-actions h2{font:800 17px/1.2 system-ui,sans-serif;letter-spacing:-.5px;background:linear-gradient(105deg,#eee4ff 10%,#b79aff 50%,#8ce9e0);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:0 0 18px #b292ff15;margin:0 auto 0 0}#builderTabPanel>.fb-actions>button{font-size:11px;padding:6px 9px;min-height:28px;border-radius:8px}#builderTabPanel .fb-body{gap:9px;margin-top:10px}#builderTabPanel .fb-message:empty{display:none}#builderTabPanel .fb-library-tabs{padding-bottom:7px;gap:4px}#builderTabPanel .fb-library-tabs button{font-size:11px;padding:6px 9px;border-radius:7px;min-height:28px}#builderTabPanel .fb-library-controls{gap:6px}#builderTabPanel .fb-library-controls input{padding:8px 10px;font-size:11px;min-height:32px;border-radius:8px}#builderTabPanel .fb-library-filters{gap:6px}#builderTabPanel .fb-library-filters select{padding:6px 8px;font-size:10px;min-height:30px;border-radius:8px}#builderTabPanel .fb-library-results{gap:9px}#builderTabPanel .fb-library-results>.fb-muted{font-size:10px}
html{scrollbar-gutter:stable}
.fb-status-toast{position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;display:flex;align-items:center;gap:10px;max-width:560px;margin:0 auto;padding:10px 10px 10px 14px;border:1px solid #8f73d8;border-radius:12px;background:#1d1830f2;color:#ffe2b8;font:600 13px/1.35 system-ui,sans-serif;box-shadow:0 10px 30px #0009,0 0 18px #a27cff33;animation:fbStatusIn .18s ease-out}.fb-status-toast[hidden]{display:none}.fb-status-toast>span{flex:1;white-space:pre-wrap}.fb-status-toast>button{flex:none;width:26px;height:26px;padding:0;border:0;border-radius:7px;background:#ffffff14;color:#ddd;font-size:16px;cursor:pointer}.fb-status-toast>button:hover{background:#ffffff26}.fb-status-spin{display:none;flex:none;width:15px;height:15px;border:2px solid #b79aff55;border-top-color:#8ce9e0;border-radius:50%;animation:fbStatusSpin .8s linear infinite}.fb-status-working .fb-status-spin{display:block}@keyframes fbStatusSpin{to{transform:rotate(360deg)}}@keyframes fbStatusIn{from{opacity:0;transform:translateY(8px)}}
`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent=`.fb-continuation{margin:12px 0;padding:14px;border:1px solid #796095;border-radius:13px;background:linear-gradient(115deg,#241a36,#15272d);display:grid;gap:7px}.fb-continuation[hidden]{display:none}.fb-continuation>strong{font-size:12px}.fb-continuation small{font-size:11px;color:#b6a9c8}.fb-continuation .fb-continue-label{font-size:9px;letter-spacing:1px;color:#ac94d3}.fb-continue-status{color:#a5e5cf;font-size:13px;font-weight:650}.fb-continuation .fb-actions{display:flex;gap:8px;margin-top:5px}.fb-continuation button{font:11px system-ui;padding:9px;border:1px solid #65517e;border-radius:8px;background:#282035;color:#ddd;cursor:pointer}.fb-continuation button.fb-primary{flex:1;background:linear-gradient(110deg,#c0a1ff,#8ce3dc);color:#181020;font-weight:750;border:0}.fb-continuation button:disabled{opacity:.45;cursor:default}`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent=`
.fb-continuation .fb-stage-running{position:relative;overflow:hidden;opacity:1!important;background:linear-gradient(110deg,#644a8f,#276c74)!important;color:#efe7ff!important}.fb-stage-running::before{content:'';display:inline-block;width:3px;height:13px;border:0;border-radius:2px;background:#b8fbef;box-shadow:-5px 0 0 #cbb4ff,5px 0 0 #8fe5df;vertical-align:-2px;margin:0 13px 0 5px;transform-origin:center;animation:fb-stage-bars 1s ease-in-out infinite}.fb-stage-running::after{content:'';position:absolute;inset:0;background:linear-gradient(110deg,transparent,#ffffff18,transparent);animation:fb-stage-sweep 2s linear infinite;pointer-events:none}.fb-continue-links{display:flex;justify-content:space-between;gap:8px}.fb-continuation .fb-continue-links button{border:0;background:none;padding:3px 0;color:#c3b3d9;font-size:10px}.fb-inline-review{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;max-height:300px;overflow:auto;padding:6px 0}.fb-inline-review img{display:block;width:100%;height:120px;object-fit:contain;background:#101019;border-radius:7px}.fb-inline-review small{font-size:9px}.fb-inline-review>div{min-width:0}@keyframes fb-stage-bars{0%,100%{transform:scaleY(.45);box-shadow:-5px -3px 0 #cbb4ff,5px 3px 0 #8fe5df;opacity:.65}50%{transform:scaleY(1);box-shadow:-5px 2px 0 #cbb4ff,5px -2px 0 #8fe5df;opacity:1}}@keyframes fb-stage-sweep{from{transform:translateX(-100%)}to{transform:translateX(100%)}}@media(prefers-reduced-motion:reduce){.fb-stage-running::before,.fb-stage-running::after{animation:none}}.fb-start-choice{display:grid;grid-template-columns:1.4fr 1fr;gap:8px}.fb-hook-options{display:grid;gap:6px;margin:8px 0}#builderTabPanel .fb-hook-option{text-align:left;white-space:normal;line-height:1.35;padding:8px 10px}#builderTabPanel .fb-hook-option{display:grid;gap:3px}.fb-hook-action{font-size:12px;opacity:.85}#builderTabPanel .fb-hook-option[aria-checked=true]{border-color:#8b6cff;background:rgba(139,108,255,.18);box-shadow:0 0 0 1px #8b6cff inset}.fb-run-estimate:not([hidden]){display:block;margin:6px 0}.fb-next-notes,.fb-say textarea{width:100%;box-sizing:border-box;margin:8px 0;resize:vertical}.fb-season-size-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:6px 0 0;font-size:12px}.fb-season-size{min-width:120px}.fb-say{margin:6px 0}.fb-say summary{cursor:pointer;font-size:12px}#builderTabPanel .fb-start-choice button{min-height:44px;transition:filter .15s,box-shadow .15s,transform .15s,background .15s}#builderTabPanel .fb-start-choice button.fb-primary{border:0;background:linear-gradient(110deg,#c0a1ff,#8ce3dc);color:#181020;font-weight:750}#builderTabPanel .fb-start-choice button.fb-primary:hover:not(:disabled){background:linear-gradient(110deg,#c0a1ff,#8ce3dc);filter:brightness(1.08) saturate(1.08);box-shadow:0 6px 20px #a98bff3d;transform:translateY(-1px)}#builderTabPanel .fb-start-choice button:not(.fb-primary):hover:not(:disabled){background:#2f2642;border-color:#9b82c4}#builderTabPanel .fb-start-choice button:disabled{opacity:.45;cursor:not-allowed;transform:none;box-shadow:none}#builderTabPanel label.fb-auto-row{display:flex;align-items:center;gap:9px;margin:2px 0 0;font-size:12px;color:#cfc4e4;cursor:pointer}#builderTabPanel label.fb-auto-row input{margin:0;flex:none}.fb-next-stage{font-size:12px;color:#c9bce6}.fb-sheet-choice{display:grid;gap:5px;margin:2px 0 4px}.fb-sheet-choice .fb-sheet-label{font-size:11px;color:#a99cc4;letter-spacing:.3px}#builderTabPanel .fb-pro-chip{display:inline-block;min-height:0;margin-left:6px;padding:1px 6px;border:1px solid #c9a24a;border-radius:999px;background:linear-gradient(135deg,#f6d36555,#c9a24a33);color:#f6d365;font-size:9px;font-weight:800;letter-spacing:.8px;line-height:1.5;vertical-align:1px;cursor:pointer}.fb-sheet-choice select{width:100%;min-height:34px;border-radius:9px;background:#1b1527;color:#e6dcf7;border:1px solid #4a3d63;padding:0 8px;font-size:12px}.fb-sheet-choice select:disabled{opacity:.6}.fb-sheet-choice small{font-size:10.5px;color:#9a8fb3}.fb-factory-form{display:grid;grid-template-columns:1fr 1fr;gap:8px 10px;margin:6px 0}.fb-factory-form>*:not(.fb-factory-field),.fb-factory-form>.fb-factory-field:has(textarea){grid-column:1/-1}.fb-factory-field select{min-height:0!important;height:32px;padding:4px 8px!important}.fb-factory-field>span{font-size:11px}.fb-factory-field[hidden]{display:none!important}.fb-factory-field{display:grid;gap:4px;font-size:12px;color:#c9bce6}.fb-factory-field select,.fb-factory-field textarea{width:100%;box-sizing:border-box;border-radius:9px;background:#1b1527;color:#e6dcf7;border:1px solid #4a3d63;padding:6px 8px;font-size:12px}.fb-factory-check{display:flex;gap:8px;align-items:center;font-size:12px;color:#c9bce6}.fb-factory-check{min-height:22px}.fb-factory-check label{margin:0!important;padding:0!important;display:inline-block!important;line-height:20px!important;align-self:center}.fb-factory-sep{border:0;height:1px;margin:2px 0;width:100%;background:linear-gradient(90deg,transparent,#00e5ff55,#ff2bd655,transparent)}.fb-factory-accounts{display:grid;gap:7px;margin:0;padding:9px 10px;border:1px solid #00e5ff40;border-radius:8px;background:linear-gradient(135deg,#0a0714 0%,#140b26 100%);box-shadow:inset 0 0 14px #00e5ff14,0 0 10px #ff2bd60f}.fb-factory-accounts[hidden]{display:none!important}.fb-acc-head{font:600 10px/1 ui-monospace,Consolas,monospace;letter-spacing:.14em;color:#00e5ff;text-shadow:0 0 6px #00e5ff88}.fb-acc-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}.fb-acc-grid input.fb-acc-input[type=checkbox]{position:absolute!important;opacity:0!important;width:1px!important;height:1px!important;min-height:0!important;pointer-events:none}.fb-acc-chip{display:block!important;margin:0!important;padding:6px 0!important;text-align:center;border:1px solid #3b2f57;border-radius:6px;font:600 11px/1 ui-monospace,Consolas,monospace!important;letter-spacing:.06em;color:#8f82b3!important;background:#120c1f;cursor:pointer;transition:border-color .15s,box-shadow .15s,color .15s}.fb-acc-chip:hover{border-color:#6c58a0;color:#cbbdf0!important}.fb-acc-input:checked+.fb-acc-chip{border-color:#00e5ff;color:#eafdff!important;background:#00e5ff14;box-shadow:0 0 8px #00e5ff66,inset 0 0 6px #00e5ff33}.fb-acc-input:focus-visible+.fb-acc-chip{outline:2px solid #ff2bd6;outline-offset:2px}.fb-acc-note{font-size:10.5px!important;line-height:1.35;color:#8a7dab}.fb-factory-paid{border-top:1px dashed #ff2bd640;padding-top:7px}@media(prefers-reduced-motion:reduce){.fb-acc-chip{transition:none}}.fb-factory-list{display:grid;gap:6px;margin:8px 0}.fb-factory-row{display:grid;grid-template-columns:1fr auto;gap:2px 8px;align-items:center;padding:8px 10px;border:1px solid #3a2f52;border-radius:10px;background:#18132400}.fb-factory-row strong{font-size:12.5px;overflow-wrap:anywhere}.fb-factory-row small{grid-column:1;font-size:11px;color:#a79fbb}.fb-factory-row button{grid-row:1/span 2;grid-column:2;font-size:11px;padding:4px 10px}.fb-factory-done{border-color:#2f6b55}.fb-factory-skipped,.fb-factory-paused{border-color:#6b5a2f}.fb-auto{display:grid;gap:5px;padding:8px 10px;border:1px solid #3a3150;border-radius:10px;background:#ffffff06}.fb-auto-row{display:flex;align-items:center;gap:8px;font-size:11px;color:#d9cfee;cursor:pointer}.fb-auto-row input{accent-color:#9ee8e1;margin:0}.fb-auto-wait{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:#9ff0e8}.fb-continuation .fb-auto-wait button{padding:3px 10px;font-size:11px}.fb-auto-note{color:#ffcf97;font-size:11px}
`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent=`#builderTabPanel .fb-project-meta{display:flex;gap:7px;align-items:center;flex-wrap:wrap;font-size:10px}#builderTabPanel .fb-project-completed{color:#8be3bf;background:#18352c;border:1px solid #2f5c48;border-radius:5px;padding:1px 6px;font-size:9px;font-weight:650}#builderTabPanel .fb-project-state{font-size:10px;color:#ab9fbc}`;document.head.append(style);})();
(()=>{const style=document.createElement('style');style.textContent=`
#builderTabPanel .fb-project-group{min-width:0}
#builderTabPanel .fb-project-group-row{gap:6px;background:#1c1728}
#builderTabPanel .fb-project-group-row .fb-project-disclosure{display:flex;align-items:center;gap:9px;flex:1;min-width:0;padding:3px 0;border:0;background:transparent;text-align:left;color:inherit}
#builderTabPanel .fb-project-group-row .fb-project-disclosure:hover{color:#ddd0ff}
#builderTabPanel .fb-project-group-row .fb-project-disclosure:focus-visible{outline:2px solid #bba8ff;outline-offset:2px}
#builderTabPanel .fb-project-chevron{display:grid;place-items:center;width:17px;flex:none;font-size:19px;line-height:1;color:#bba8ff}
#builderTabPanel .fb-project-disclosure[aria-expanded=true] .fb-project-chevron{transform:rotate(90deg)}
#builderTabPanel .fb-project-series-count{color:#d8c8f5;font-weight:650}
#builderTabPanel .fb-project-parts{margin-left:12px;border-left:1px solid #5b4676;background:#15121f}
#builderTabPanel .fb-project-parts[hidden]{display:none}
@media(max-width:380px){#builderTabPanel .fb-project-parts{margin-left:8px}#builderTabPanel .fb-project-parts .fb-project-row{gap:5px;padding-inline:7px}}
`;document.head.append(style);})();


 
(()=>{const style=document.createElement('style');style.textContent=`
#builderTabPanel>.fb-builder-head{display:flex;flex-wrap:nowrap;align-items:center;gap:10px;padding:12px;border:1px solid #725b92;border-radius:12px;background:linear-gradient(110deg,#402d60,#294e5b 60%,#252133);min-height:58px;box-shadow:inset 0 1px 0 #ffffff05}#builderTabPanel>.fb-builder-head h2{font:750 14px/1.3 system-ui,sans-serif;letter-spacing:-.2px;background:none;color:#f1eaff;text-shadow:none;margin:0;flex:0 1 auto;min-width:0}#builderTabPanel .fb-builder-mark{display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:50%;background:#8e72cf35;color:#c5b5ff;font-size:19px}#builderTabPanel .fb-builder-count{flex:none;border:1px solid #a2a5cf55;background:#c0c8e21b;color:#dce7f6;border-radius:20px;padding:3px 9px;font-size:10px;font-weight:650;white-space:nowrap}#builderTabPanel>.fb-builder-head>button{margin-left:auto;border:0;background:none;padding:4px;font-size:10px;min-height:25px;white-space:nowrap;color:#e0d9f3}#builderTabPanel>.fb-builder-head>button:hover{background:#b69be518}#builderTabPanel .fb-body{margin-top:10px}@media(max-width:380px){#builderTabPanel>.fb-builder-head{gap:6px;padding:9px}#builderTabPanel>.fb-builder-head h2{font-size:13px}#builderTabPanel .fb-builder-count{font-size:9px;padding:2px 6px}#builderTabPanel .fb-builder-mark{width:25px;height:25px;font-size:17px}}
`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent=`
#builderTabPanel .fb-card{width:100%;max-width:none;box-sizing:border-box;justify-self:stretch}#builderTabPanel .fb-complete-panel{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;border:1px solid #345b4b;border-left:3px solid #71d3a5;border-radius:11px;background:#14251f;padding:14px}#builderTabPanel .fb-complete-icon{display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:50%;background:#244d3b;color:#9ce7bb;font-size:19px}#builderTabPanel .fb-complete-copy{display:grid;gap:3px;flex:1;min-width:0}#builderTabPanel .fb-complete-copy strong{font-size:13px;color:#c0f0cf}#builderTabPanel .fb-complete-copy small{font-size:10px;color:#96b6a4}#builderTabPanel .fb-complete-panel button{font-size:10px;padding:6px 9px;background:#1a3227;border-color:#3f6a53;color:#bce1c9;white-space:nowrap}#builderTabPanel .fb-follow-up{display:grid;gap:3px;padding:3px 0}#builderTabPanel .fb-follow-up small{font-size:11px;margin:0}#builderTabPanel .fb-follow-up.fb-card{padding:14px 16px;gap:10px}#builderTabPanel .fb-follow-up.fb-card>p{margin:0;line-height:1.45}#builderTabPanel .fb-follow-up.fb-card>strong{font-size:14px}#builderTabPanel .fb-follow-up.fb-card .fb-next-notes{margin:0;min-height:58px;padding:8px 10px;border-radius:8px;font-size:12px}#builderTabPanel .fb-follow-up.fb-card>small{text-align:center}#builderTabPanel .fb-season-size-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:2px 0}#builderTabPanel .fb-season-size-row span{font-size:12px;font-weight:600}#builderTabPanel .fb-season-size{width:auto;min-width:120px;height:32px;min-height:0;padding:4px 10px;margin:0;font-size:12px;border-radius:8px}#builderTabPanel .fb-part-tabs button{padding:5px 10px;font-size:11px;min-height:27px;border-radius:7px}#builderTabPanel .fb-part-tabs button.fb-primary{background:#332842;color:#dfcef7;border:1px solid #806598;box-shadow:none}#builderTabPanel .fb-niche-tag{display:inline-flex;align-items:center;gap:7px;max-width:100%;margin:2px 0 6px;padding:4px 10px 4px 4px;border:1px solid #806598;border-radius:999px;background:#241c33;color:#e6dbf5;font-size:11.5px;line-height:1.3;overflow-wrap:anywhere}#builderTabPanel .fb-niche-tag .fb-niche-label{padding:2px 7px;border-radius:999px;background:#3b2d55;color:#c9b3f2;font-size:9.5px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;flex-shrink:0}#builderTabPanel .fb-standalone-tag{display:inline-flex;align-items:center;padding:5px 10px;font-size:11px;font-weight:600;min-height:27px;box-sizing:border-box;border-radius:7px;background:#332842;color:#dfcef7;border:1px solid #806598}#builderTabPanel .fb-body>h3{margin-bottom:0;font-size:16px}#builderTabPanel .fb-body>.fb-muted{margin-top:0}#builderTabPanel .fb-body>.fb-actions button{font-size:11px;padding:7px 10px}@media(max-width:380px){#builderTabPanel .fb-complete-panel{gap:8px;padding:10px}#builderTabPanel .fb-complete-panel button{font-size:9px;padding:5px}#builderTabPanel .fb-complete-icon{width:26px;height:26px}}
`;document.head.append(style);})();

 
(()=>{const style=document.createElement('style');style.textContent=`
#builderTabPanel{font-family:"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;font-size:12px;line-height:1.5;font-weight:400}
#builderTabPanel button,#builderTabPanel input,#builderTabPanel select,#builderTabPanel textarea{font-family:inherit}
#builderTabPanel>.fb-builder-head h2{font-family:"Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;font-size:15px;font-weight:700;letter-spacing:-.35px;line-height:1.25}
#builderTabPanel .fb-builder-mark{width:32px;height:32px;border-radius:9px;background:linear-gradient(145deg,#bca1ff26,#80e6df14);border:1px solid #c8b3ff40;color:#e1d5ff;box-shadow:inset 0 1px 0 #ffffff12}
#builderTabPanel .fb-builder-mark svg{display:block;width:21px;height:21px}
#builderTabPanel .fb-body>h3{font-family:"Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;font-weight:650;letter-spacing:-.25px;line-height:1.4}
#builderTabPanel .fb-template strong,#builderTabPanel .fb-project-info strong{font-weight:600;letter-spacing:-.1px}
#builderTabPanel .fb-builder-count{font-weight:600;font-variant-numeric:tabular-nums}
@media(max-width:380px){#builderTabPanel>.fb-builder-head h2{font-size:13px}#builderTabPanel .fb-builder-mark{width:27px;height:27px}#builderTabPanel .fb-builder-mark svg{width:18px;height:18px}}
`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-story-type{display:grid;gap:7px;padding:10px;border:1px solid #514364;border-radius:10px;background:#1c1728}#builderTabPanel .fb-story-type button{font-size:11px;padding:7px 10px}#builderTabPanel .fb-story-type button[aria-pressed=true]{border-color:#bba0f1;background:#3a2c51;color:#f1e6ff}#builderTabPanel .fb-pro-tag{margin-left:6px;padding:1px 5px;border-radius:5px;background:linear-gradient(90deg,#b49cff,#7ee6ef);color:#120d27;font-size:8.5px;font-weight:800;letter-spacing:.5px;vertical-align:1px}';document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel button.fb-project-delete{width:28px;min-height:28px;padding:3px;font-size:17px;background:transparent;border-color:transparent;color:#ef7e91;display:grid;place-items:center}#builderTabPanel button.fb-project-delete:hover{background:#462330;border-color:#99546c;color:#ffb6c8}';document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-platform-panel{display:grid;gap:14px;padding:12px;border:1px solid #493d5c;border-radius:11px;background:#181421}#builderTabPanel .fb-platform-row{display:grid;grid-template-columns:44px minmax(0,1fr);align-items:center;gap:8px}#builderTabPanel .fb-platform-row>strong{font-size:11px;font-weight:600}#builderTabPanel .fb-platform-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}#builderTabPanel .fb-platform-options button{display:flex;justify-content:center;align-items:center;gap:5px;min-width:0;padding:8px 3px;font-size:11px;border-radius:8px;background:#211b2d;border-color:#43364f}#builderTabPanel .fb-platform-options button img{width:15px;height:15px;object-fit:contain}#builderTabPanel .fb-platform-options button[data-workflow]{text-align:center;line-height:1.25}#builderTabPanel .fb-platform-options button[data-workflow]:disabled{opacity:.4;cursor:not-allowed}#builderTabPanel .fb-workflow-note{margin-top:-8px;font-size:10.5px}#builderTabPanel .fb-platform-options button[aria-pressed=true]{border-color:#b89ae9;color:#f3eaff;background:#3c2e52;box-shadow:inset 0 0 0 1px #b89ae925}#builderTabPanel .fb-platform-panel label{margin:0;gap:5px}#builderTabPanel .fb-platform-panel label[hidden]{display:none}#builderTabPanel .fb-platform-panel select{padding:8px;font-size:11px}@media(max-width:350px){#builderTabPanel .fb-platform-row{grid-template-columns:1fr;gap:5px}}#builderTabPanel .fb-quick-platforms{display:grid;gap:14px;margin:12px 0 8px;padding:14px;border:1px solid #ffffff12;border-radius:12px;background:#ffffff03}#builderTabPanel .fb-quick-row{display:grid;grid-template-columns:minmax(0,1fr);gap:7px;min-width:0}#builderTabPanel .fb-quick-label{font-size:12px;font-weight:600;line-height:1.4;color:#c9bfdc}#builderTabPanel .fb-quick-pills{display:flex;flex-wrap:wrap;align-items:stretch;gap:6px;min-width:0}#builderTabPanel .fb-quick-pills button{display:inline-flex;flex:1 1 76px;justify-content:center;align-items:center;gap:5px;padding:7px 8px;font-size:12px;line-height:18px;min-height:36px;border-radius:9px;background:#211b2d;border-color:#43364f;white-space:normal}#builderTabPanel .fb-quick-pills button span,#builderTabPanel .fb-platform-options button span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#builderTabPanel .fb-quick-pills button img{width:13px;height:13px;object-fit:contain}#builderTabPanel .fb-quick-pills button[aria-pressed=true]{border-color:#b89ae9;color:#f3eaff;background:#3c2e52}#builderTabPanel .fb-wide .fb-visual img{aspect-ratio:16/9}#builderTabPanel .fb-quick-pills select[hidden]{display:none}#builderTabPanel .fb-quick-pills select{flex:1 1 100%;width:100%;min-width:0;max-width:100%;min-height:38px;margin:2px 0 0;padding:7px 10px;font-size:12px;border-radius:9px}#builderTabPanel .fb-quick-pills button:focus-visible{outline:2px solid #a4e3df;outline-offset:2px}#builderTabPanel .fb-quick-pills button:disabled{opacity:.5;cursor:not-allowed}@media(max-width:480px){#builderTabPanel .fb-quick-pills button[data-key="imagePlatform"]{flex-basis:calc(50% - 6px)}}';document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-package-ready{display:flex;align-items:center;gap:10px;padding:12px;border:1px solid #514638;border-left:3px solid #d8af6c;border-radius:9px;background:#211d19;box-shadow:none}#builderTabPanel .fb-package-icon{display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:8px;background:#382e20;color:#e4c28b}#builderTabPanel .fb-package-copy{display:grid;gap:3px;min-width:0;flex:1}#builderTabPanel .fb-package-copy strong{font-size:12px;font-weight:650;color:#f0dfc4}#builderTabPanel .fb-package-copy small{font-size:10px;line-height:1.5;color:#b8aa96}#builderTabPanel .fb-package-badge{font-size:8px;font-weight:650;letter-spacing:.8px;padding:3px 6px;border:1px solid #6a5536;border-radius:5px;color:#e0bd83;background:#30271c;flex:none}@media(max-width:350px){#builderTabPanel .fb-package-ready{gap:7px;padding:9px}#builderTabPanel .fb-package-badge{font-size:7px;padding:3px 4px}}';document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='.fb-ugc-sec{display:grid;gap:10px;margin:0;padding:12px;border:1px solid #2e2742;border-radius:14px;background:#15121f}.fb-ugc-sec>h4{margin:0;font:700 11.5px/1.2 system-ui,sans-serif;letter-spacing:.07em;text-transform:uppercase;color:#b79aff}.fb-ugc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 10px}.fb-ugc-sec label:not(.fb-upload){display:grid;gap:4px;margin:0;font-size:12px;color:#c9bedb}.fb-ugc-sec label:not(.fb-upload)>select,.fb-ugc-sec label:not(.fb-upload)>input,.fb-ugc-sec label:not(.fb-upload)>textarea{width:100%;box-sizing:border-box;margin:0}.fb-ugc-more>summary{cursor:pointer;font:700 11.5px/1.2 system-ui,sans-serif;letter-spacing:.07em;text-transform:uppercase;color:#b79aff}.fb-ugc-more:not([open]){padding:10px 12px}.fb-ugc-actions{display:flex;flex-wrap:wrap;gap:8px}.fb-ugc-actions>button:last-child{flex:1 1 100%;order:-1}@media (max-width:420px){.fb-ugc-grid{grid-template-columns:1fr}}.fb-upload{position:relative;display:flex;align-items:center;gap:14px;padding:14px;border:1.5px dashed #6d5a8c;border-radius:14px;background:linear-gradient(135deg,#1c1730,#16131f);cursor:pointer;transition:border-color .15s,background .15s}.fb-upload:hover,.fb-upload.drag{border-color:#b79aff;background:linear-gradient(135deg,#251d3d,#1a1626)}.fb-upload.has-image{border-style:solid;border-color:#5b4a78}.fb-upload input[type=file]{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.fb-upload-thumb{flex:none;display:grid;place-items:center;width:84px;height:84px;border-radius:11px;background:#251f36;border:1px solid #3c3253;color:#b79aff;font-size:30px;overflow:hidden}.fb-upload-thumb img{width:100%;height:100%;object-fit:contain;background:#fff}.fb-upload-info{display:grid;gap:4px;min-width:0}.fb-upload-info strong{font-size:13.5px;color:#eee4ff}.fb-upload-info small{color:#a99cbd;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fb-upload-action{justify-self:start;margin-top:4px;padding:4px 12px;border-radius:999px;background:#3a2c58;color:#e6dbf5;font-size:12px;font-weight:600}.fb-upload:hover .fb-upload-action{background:#4a3870}.fb-redo-bar{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}#builderTabPanel button.fb-redo-pill{display:inline-flex;align-items:center;gap:7px;width:auto;max-width:100%;min-height:0;margin:0;padding:4px 10px 4px 4px;border:1px solid #806598;border-radius:999px;background:#241c33;color:#e6dbf5;font-family:inherit;font-size:11.5px;font-weight:400;line-height:1.3;box-shadow:none;cursor:pointer;text-align:left}#builderTabPanel button.fb-redo-pill:hover:not(:disabled){border-color:#b294cf;background:#2c2240}#builderTabPanel button.fb-redo-pill:disabled{opacity:.45;cursor:default}';document.head.append(style);})();
(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel button.fb-regenerate{width:100%;padding:7px 5px;min-height:29px;font-size:10px;font-weight:600;color:#ccebe6;background:#192b2e;border-color:#35585d;border-radius:8px}#builderTabPanel button.fb-regenerate:hover{background:#223b40;border-color:#72bfb6}#builderTabPanel button.fb-regenerate:disabled{opacity:.45;cursor:default}#builderTabPanel .fb-stale-image{font-size:9px;color:#e8bd80;line-height:1.4}';document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='.fb-limit-dialog{box-sizing:border-box;width:min(360px,calc(100vw - 32px));padding:18px;border:1px solid #62506f;border-radius:15px;background:#191421;color:#eee7f5;box-shadow:0 20px 65px #0009;font:12px/1.6 "Segoe UI",system-ui,sans-serif}.fb-limit-dialog::backdrop{background:#080610b8;backdrop-filter:blur(4px)}.fb-limit-head{display:flex;gap:10px;align-items:center}.fb-limit-icon{display:grid;place-items:center;flex:none;width:33px;height:33px;background:#45321e;border:1px solid #88643c;border-radius:10px;color:#f0c780;font-size:21px;font-weight:650}.fb-limit-head>div{flex:1;min-width:0}.fb-limit-head h3{font-size:14px;line-height:1.4;margin:0;font-weight:650}.fb-limit-head small{font-size:10px;color:#b5a8c2}.fb-limit-dialog button{font:inherit;cursor:pointer}.fb-limit-head>button{border:0;background:transparent;color:#b5a8c2;font-size:21px;line-height:1;padding:5px}.fb-limit-dialog>p{margin:16px 0 12px;color:#c5bace;font-size:12px}.fb-error-dialog>p.fb-error-text{color:#ffcf97;white-space:pre-wrap;overflow-wrap:anywhere;max-height:45vh;overflow:auto}.fb-limit-saved{border:1px solid #345346;background:#1b2c25;color:#a9d7bc;border-radius:8px;padding:9px 10px;font-size:11px}.fb-limit-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}.fb-limit-actions button.fb-limit-upgrade{border:0;color:#181020;background:linear-gradient(110deg,#c0a1ff,#8ce3dc);font-weight:800;box-shadow:0 3px 14px #b798ff44}.fb-limit-actions button{border:1px solid #967bb5;border-radius:8px;background:#49355f;color:#f5edff;padding:7px 20px;font-size:11px;font-weight:600}.fb-limit-dialog button:focus-visible{outline:2px solid #c9a5f4;outline-offset:3px}';document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='.fb-writing-row{display:flex;align-items:center;gap:10px}.fb-writing-pencil{display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:9px;border:1px solid #8065a3;background:#322541;color:#dac0ff;font-size:23px}.fb-writing-pencil.is-writing{animation:fb-pencil-write 1.2s ease-in-out infinite}.fb-writing-copy{display:grid;gap:3px;min-width:0;flex:1}.fb-writing-copy strong{font-size:12px;color:#e6d8ff}.fb-writing-copy small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}.fb-writing-track{height:4px;border-radius:8px;overflow:hidden;background:#100e1b;margin:3px 0}.fb-writing-track>div{height:100%;background:#b798ed;border-radius:inherit;transition:width 3s linear}.fb-continuation:has(.fb-writing-row){background:#1b1627;border-color:#574367;padding:12px;gap:8px}@keyframes fb-pencil-write{0%,100%{transform:rotate(-10deg) translateX(-1px)}50%{transform:rotate(8deg) translateX(2px)}}@media(prefers-reduced-motion:reduce){.fb-writing-pencil.is-writing{animation:none}.fb-writing-track>div{transition:none}}';document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-comment-sequel{display:grid;gap:6px;padding:9px 10px;border:1px solid #3c3154;border-radius:10px;background:#161221}#builderTabPanel .fb-comment-sequel [hidden]{display:none!important}#builderTabPanel .fb-comment-label{font-size:11.5px;font-weight:650;color:#dfd4f7}#builderTabPanel .fb-comment-author-toggle{display:inline-flex;align-items:center;gap:7px;margin:0;font-size:11px;color:#b8abc9;cursor:pointer}#builderTabPanel .fb-comment-author-toggle input{margin:0}#builderTabPanel .fb-viewer-author,#builderTabPanel .fb-viewer-comment{width:100%;box-sizing:border-box;margin:0}';document.head.append(style);})();

 
(()=>{const style=document.createElement('style');style.textContent=`#builderTabPanel>.fb-builder-head{min-height:42px;padding:7px 10px;gap:8px;border-radius:10px;box-sizing:border-box}#builderTabPanel>.fb-builder-head h2{font-size:13px;letter-spacing:-.2px}#builderTabPanel .fb-builder-mark{width:25px;height:25px;border-radius:7px;box-sizing:border-box}#builderTabPanel .fb-builder-mark svg{width:17px;height:17px}#builderTabPanel .fb-builder-count{font-size:9px;padding:2px 7px;line-height:1.4}#builderTabPanel>.fb-builder-head>button{font-size:9px;min-height:23px;padding:3px}@media(max-width:380px){#builderTabPanel>.fb-builder-head{padding:6px 8px;gap:6px;min-height:39px}#builderTabPanel>.fb-builder-head h2{font-size:12px}#builderTabPanel .fb-builder-mark{width:23px;height:23px}}`;document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-library-controls[hidden]{display:none}';document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-library-tabs{align-items:flex-end}';document.head.append(style);})();



(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-visual img{aspect-ratio:9/16;max-height:280px;object-fit:contain}#builderTabPanel .fb-body{overflow-anchor:none}';document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='.fb-template-category{position:static;display:block;width:fit-content;justify-self:start;background:#2d213a;color:#cbb9df;border:1px solid #63497555;border-radius:4px;padding:2px 6px;font-size:9px;font-weight:600;line-height:1.3;margin-top:2px}.fb-template-badges{position:absolute;top:8px;left:8px;right:8px;display:flex;flex-wrap:wrap;gap:4px;pointer-events:none}.fb-card-badge{padding:3px 6px;border-radius:5px;font-size:9px;font-weight:800;letter-spacing:.4px;line-height:1.2;box-shadow:0 2px 8px #0005}.fb-badge-featured{background:#aa8ae8;color:#190e2b}.fb-badge-new{background:#4ee6a3;color:#06261a}.fb-badge-popular{background:#e52b65;color:#fff}.fb-badge-trending{background:#e8b64c;color:#251707}.fb-template-usage{display:block;color:#b8aec9;font-size:10px;border-top:1px solid #ffffff12;padding-top:7px;margin-top:2px}';document.head.append(style);})();

(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-template-discovery{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;width:100%}#builderTabPanel .fb-template-discovery button{width:100%;min-width:0;box-sizing:border-box;min-height:30px;padding:4px 3px;border:1px solid var(--filter-border,#554069);border-radius:7px;background:var(--filter-bg,#291f38);color:var(--filter-text,#dac8f3);font:600 10px/1.25 system-ui;white-space:normal;--filter-accent:#b99af5}#builderTabPanel .fb-template-discovery button[data-discovery=stories]{--filter-bg:#342135;--filter-border:#674068;--filter-text:#efb4de;--filter-accent:#eda1d3}#builderTabPanel .fb-template-discovery button[data-discovery=products]{--filter-bg:#352b18;--filter-border:#68532b;--filter-text:#f3cf80;--filter-accent:#e8bf78}#builderTabPanel .fb-template-discovery button[data-discovery=explainers]{--filter-bg:#153330;--filter-border:#315e58;--filter-text:#9be8dc;--filter-accent:#8ee5df}#builderTabPanel .fb-template-discovery button[data-discovery=creative]{--filter-bg:#1d2d42;--filter-border:#37577d;--filter-text:#abcfff;--filter-accent:#8bbcff}#builderTabPanel .fb-template-discovery button[data-discovery=hosts]{--filter-bg:#38241f;--filter-border:#71483c;--filter-text:#f4bba3;--filter-accent:#eead8b}#builderTabPanel .fb-template-discovery button[aria-pressed=true]{border-color:var(--filter-accent);box-shadow:inset 0 0 0 1px var(--filter-accent);color:#fff;background:var(--filter-bg,#291f38)}#builderTabPanel .fb-template-discovery button:focus-visible{outline:2px solid #8ee5df;outline-offset:2px}#builderTabPanel .fb-template-discovery[hidden],#builderTabPanel .fb-library-controls input[hidden],#builderTabPanel .fb-library-controls [hidden]{display:none}#builderTabPanel .fb-browse-heading{font-size:12px;color:#e5daf4}#builderTabPanel .fb-filter-reset{justify-self:end;width:auto;min-height:24px;padding:3px 7px;font-size:10px;background:transparent;border-color:#4b3d60}#builderTabPanel .fb-template-secondary{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}#builderTabPanel .fb-new-filter{display:inline-flex;align-items:center;gap:8px;white-space:nowrap;font:500 11px/1.3 system-ui;color:#b5e3da;min-height:30px;padding:4px 2px;background:transparent;border:0;border-radius:5px;box-shadow:none}#builderTabPanel .fb-switch-track{display:block;position:relative;width:30px;height:18px;box-sizing:border-box;border-radius:99px;border:1px solid #78648d;background:#40364d;flex-shrink:0;transition:background .15s,border-color .15s}#builderTabPanel .fb-switch-thumb{position:absolute;left:2px;top:2px;width:12px;height:12px;border-radius:50%;background:#d6c8e6;transition:transform .15s}#builderTabPanel .fb-new-filter[aria-checked=true] .fb-switch-track{background:#83e4d6;border-color:#83e4d6}#builderTabPanel .fb-new-filter[aria-checked=true] .fb-switch-thumb{background:#163d37;transform:translateX(12px)}#builderTabPanel .fb-new-filter:focus-visible{outline:2px solid #8ee5df;outline-offset:2px}';document.head.append(style);})();
 
(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-library-tabs{flex-wrap:nowrap;gap:3px;overflow-x:auto;scrollbar-width:none}#builderTabPanel .fb-library-tabs::-webkit-scrollbar{display:none}#builderTabPanel .fb-library-tabs button{flex:0 0 auto;white-space:nowrap}@media (max-width:540px){#builderTabPanel .fb-library-tabs{gap:1px}#builderTabPanel .fb-library-tabs button{padding:6px 6px}}';document.head.append(style);})();
 
(()=>{const style=document.createElement('style');style.textContent=`
#builderTabPanel .fb-vr{--vr-bg:#101116;--vr-card:#191b24;--vr-border:#ffffff19;--vr-text:#f3f4f7;--vr-muted:#c1bfd0;--vr-a:#9b87ff;--vr-b:#55d6be;display:grid;gap:9px;min-width:0;padding:9px;border:1px solid var(--vr-border);border-radius:13px;background:var(--vr-bg);color:var(--vr-text)}
#builderTabPanel:has(.fb-vr)>.fb-builder-head{display:none}
#builderTabPanel .fb-vr [hidden]{display:none!important}
#builderTabPanel .fb-vr :is(h3,h4,p,ol){margin:0}
#builderTabPanel .fb-vr button{font:inherit;cursor:pointer}
#builderTabPanel .fb-vr button:disabled{opacity:.5;cursor:default}
#builderTabPanel .fb-vr :is(button,summary,input,select,textarea):focus-visible{outline:2px solid var(--vr-a);outline-offset:2px}
#builderTabPanel .fb-vr-pane{display:grid;gap:9px;min-width:0}
#builderTabPanel .fb-vr-header{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
#builderTabPanel .fb-vr-header h3,#builderTabPanel .fb-vr-ready h3{font-family:"0xFlow Inter",system-ui,sans-serif}
#builderTabPanel .fb-vr-header h3{font-size:13px;margin-right:auto}
#builderTabPanel .fb-vr-connection{color:var(--vr-muted);font-size:10px;white-space:nowrap}
#builderTabPanel .fb-vr-connection[data-connected=true]{color:var(--vr-b)}
#builderTabPanel .fb-vr-header button{padding:1px 7px;min-height:24px;border:0;background:transparent;color:var(--vr-a);font-size:17px}
#builderTabPanel .fb-vr-story-header{display:flex;align-items:center;gap:9px;min-width:0;padding:10px 11px;border:1px solid var(--vr-border);border-radius:9px;background:var(--vr-card);color:var(--vr-text);text-align:left}
#builderTabPanel .fb-vr-story-title{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#builderTabPanel .fb-vr-icon{color:var(--vr-a)}
#builderTabPanel .fb-vr-nav{position:relative;isolation:isolate;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:3px;border:1px solid var(--vr-border);border-radius:10px;background:var(--vr-card)}
#builderTabPanel .fb-vr-nav::before{content:"";position:absolute;z-index:-1;inset:3px auto 3px 3px;width:calc((100% - 6px)/2);border-radius:7px;background:#6549b8;transform:translateX(var(--vr-tab,0%));transition:transform 180ms ease}
#builderTabPanel .fb-vr-nav[data-view=queue]{--vr-tab:100%}
#builderTabPanel .fb-vr-nav button{padding:5px 2px;min-height:31px;border:0;background:none;color:var(--vr-muted);font-size:12px;white-space:nowrap}
#builderTabPanel .fb-vr-nav button[aria-pressed=true]{color:#fff;font-weight:700}
#builderTabPanel .fb-vr-steps{display:flex;justify-content:space-between;align-items:center;list-style:none;padding:4px 0;color:var(--vr-muted);font-size:11px}
#builderTabPanel .fb-vr-steps li{display:flex;align-items:center;gap:5px}
#builderTabPanel .fb-vr-steps li:not(:last-child){flex:1}
#builderTabPanel .fb-vr-steps li:not(:last-child)::after{content:"";height:1px;flex:1;margin:0 7px 0 2px;background:#6a627a}
#builderTabPanel .fb-vr-dot{display:grid;place-items:center;width:19px;height:19px;border:1px solid #8a819c;border-radius:50%;font-weight:700}
#builderTabPanel .fb-vr-steps [aria-current] .fb-vr-dot{background:#7859dd;color:#fff;border-color:#aa92ff}
#builderTabPanel .fb-vr-steps [data-done=true] .fb-vr-dot{color:var(--vr-b);border-color:#58d8c493}
#builderTabPanel .fb-vr-drop{display:grid;justify-items:center;gap:6px;padding:18px 10px 16px;border:1px dashed #ffffff2e;border-radius:12px;background:#ffffff05;text-align:center;transition:border-color .15s,background .15s}
#builderTabPanel .fb-vr-drop:hover{border-color:#9b87ff66}
#builderTabPanel .fb-vr-drop[data-over="1"]{border-color:var(--vr-b);background:#55d6be12}
#builderTabPanel .fb-vr-drop-icon{width:30px;height:30px;color:#d9d3ea}
#builderTabPanel .fb-vr-drop strong{font-size:14px;font-weight:700;color:var(--vr-text)}
#builderTabPanel .fb-vr-drop small{margin-bottom:6px}
#builderTabPanel .fb-vr-drop small,#builderTabPanel .fb-vr-note,#builderTabPanel .fb-vr-series-total{font-size:11px;color:var(--vr-muted)}
#builderTabPanel .fb-vr .fb-vr-browse{padding:7px 18px;border:1px solid #9b87ff;border-radius:9px;background:#9b87ff1f;color:#e4dcff;font-size:12.5px;font-weight:700;box-shadow:0 0 14px #9b87ff40,inset 0 0 10px #9b87ff1a;transition:background .14s,box-shadow .14s}
#builderTabPanel .fb-vr .fb-vr-browse:hover{background:#9b87ff33;box-shadow:0 0 18px #9b87ff66,inset 0 0 10px #9b87ff26}
#builderTabPanel .fb-vr-series-toggle,#builderTabPanel .fb-vr-hide{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--vr-muted);cursor:pointer}
#builderTabPanel .fb-vr-series-toggle{padding:3px 2px}
#builderTabPanel .fb-vr-series-label{flex:1}
#builderTabPanel .fb-vr-pro{padding:1px 6px;border-radius:5px;background:#332551;color:#e3d8ff;font-size:10px;font-weight:700}
#builderTabPanel .fb-vr-series-list,#builderTabPanel .fb-vr-progress-list,#builderTabPanel .fb-vr-saved-parts{display:grid;gap:6px;list-style:none;padding:0;min-width:0}
#builderTabPanel .fb-vr-clip{display:grid;grid-template-columns:minmax(76px,30%) minmax(0,1fr) auto;align-items:center;gap:8px;padding:4px;background:var(--vr-card);border:1px solid var(--vr-border);border-radius:9px}
#builderTabPanel .fb-vr-thumb{position:relative;display:grid;place-items:center;aspect-ratio:16/9;overflow:hidden;min-width:0;border:1px solid #ffffff16;border-radius:6px;background:linear-gradient(140deg,#302744,#1c1927);color:var(--vr-a)}
#builderTabPanel .fb-vr-thumb img{position:absolute;width:100%;height:100%;object-fit:cover}
#builderTabPanel .fb-vr-thumb small{position:absolute;bottom:2px;right:2px;padding:1px 3px;border-radius:3px;background:#100e1bef;color:#fff;font-variant-numeric:tabular-nums;font-size:9px}
#builderTabPanel .fb-vr-clip-info{display:grid;min-width:0;gap:1px}
#builderTabPanel .fb-vr-clip-part{font-size:12px;font-weight:700}
#builderTabPanel .fb-vr-clip-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;font-weight:500;color:var(--vr-muted)}
#builderTabPanel .fb-vr-clip-meta{font-size:10px;color:var(--vr-muted)}
#builderTabPanel .fb-vr-clip-tools{position:relative}
#builderTabPanel .fb-vr-clip-tools summary{display:grid;place-items:center;width:25px;height:31px;font-size:19px}
#builderTabPanel .fb-vr-clip-menu{position:absolute;z-index:3;top:100%;right:0;display:grid;gap:2px;width:128px;padding:4px;border:1px solid #6a577b;border-radius:7px;background:#242031;box-shadow:0 5px 14px #000a}
#builderTabPanel .fb-vr-clip-menu button{padding:5px;border:0;border-radius:4px;text-align:left;background:none}
#builderTabPanel .fb-vr-clip-menu button:hover:not(:disabled){background:#463663}
#builderTabPanel .fb-vr-settings{display:grid;gap:7px}
#builderTabPanel .fb-vr-fold,#builderTabPanel .fb-vr-options{border:1px solid var(--vr-border);border-radius:9px;background:var(--vr-card)}
#builderTabPanel .fb-vr-fold>summary{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 10px;color:var(--vr-text);font-size:13px}
#builderTabPanel .fb-vr-fold-chevron{color:var(--vr-a)}
#builderTabPanel .fb-vr-fold[open]>summary .fb-vr-fold-chevron{transform:rotate(180deg)}
#builderTabPanel .fb-vr-fold .fb-vr-options{margin:0 5px 5px}
#builderTabPanel .fb-vr-option,#builderTabPanel .fb-vr-completed{border-bottom:1px solid var(--vr-border)}
#builderTabPanel .fb-vr summary{list-style:none;cursor:pointer}
#builderTabPanel .fb-vr summary::-webkit-details-marker{display:none}
#builderTabPanel .fb-vr-option summary{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;padding:7px 10px}
#builderTabPanel .fb-vr-option strong,#builderTabPanel .fb-vr-model strong{font-size:12px}
#builderTabPanel .fb-vr-option small{grid-row:2;color:var(--vr-muted);font-size:11px}
#builderTabPanel .fb-vr-option summary::after,#builderTabPanel .fb-vr-completed summary::before{content:"›";color:var(--vr-a);align-self:center}
#builderTabPanel .fb-vr-option summary::after{grid-area:1/2/3/3;transform:rotate(90deg)}
#builderTabPanel .fb-vr-option[open] summary::after{transform:rotate(-90deg)}
#builderTabPanel .fb-vr-fields{display:grid;gap:6px;padding:0 10px 9px}
#builderTabPanel .fb-vr-option[open] .fb-vr-fields{animation:fbvrOption 200ms ease-out}
@keyframes fbvrOption{from{opacity:0;transform:translateY(-3px)}}
#builderTabPanel .fb-vr :is(select,input[type=text],textarea){box-sizing:border-box;min-width:0;width:100%}
#builderTabPanel .fb-vr-hide{padding:6px 10px}
#builderTabPanel .fb-vr-model{display:grid;gap:5px;padding:0 9px 8px}
#builderTabPanel .fb-vr-model-note{grid-column:1/-1;color:var(--vr-muted);font-size:10px}
#builderTabPanel .fb-vr .fb-vr-go{min-height:37px;padding:6px 10px;border:1px solid #b59cff78;border-radius:8px;background:linear-gradient(105deg,#7653df,#875de9);color:#fff;font-size:13px;font-weight:700}
#builderTabPanel .fb-vr .fb-vr-go:hover:not(:disabled){background:#6745cf}
#builderTabPanel .fb-vr-ghost{min-height:35px;padding:5px 10px;border:1px solid #77639e;border-radius:8px;background:#211a32;color:#ede6ff;cursor:pointer}
#builderTabPanel .fb-vr-status,#builderTabPanel .fb-vr-error{font-size:12px;line-height:1.4;overflow-wrap:anywhere}
#builderTabPanel .fb-vr-status:empty,#builderTabPanel .fb-vr-error:empty,#builderTabPanel .fb-vr-actionbar:not(:has(button:not([hidden]))){display:none}
#builderTabPanel .fb-vr-status[data-tone=error],#builderTabPanel .fb-vr-error{color:#ffb3c0}
#builderTabPanel .fb-vr-note{text-align:center}
#builderTabPanel .fb-vr-actionbar{position:sticky;z-index:4;bottom:0;display:flex;flex-wrap:wrap;gap:6px;padding:7px;border:1px solid var(--vr-border);border-radius:9px;background:var(--vr-bg)}
#builderTabPanel .fb-vr-actionbar button{flex:1 1 auto}
#builderTabPanel .fb-vr .fb-vr-stop{border-color:#aa94ff;background:linear-gradient(105deg,#7356d9,#9172f2);color:#fff;font-weight:700;flex-grow:2}
#builderTabPanel .fb-vr .fb-vr-link{justify-self:start;padding:2px 3px;border:0;background:transparent;color:var(--vr-muted);text-decoration:underline;font-size:11px}
#builderTabPanel .fb-vr-advanced .fb-vr-link{margin:0 9px 7px}
#builderTabPanel .fb-vr-progress,#builderTabPanel .fb-vr-ready{display:grid;gap:10px;min-width:0}
#builderTabPanel .fb-vr-task{display:grid;gap:5px;padding:7px;border:1px solid #61508a;border-radius:10px;background:#262239}
#builderTabPanel .fb-vr-task>strong{color:#e1d5ff;font-size:11px}
#builderTabPanel .fb-vr-banner{display:grid;grid-template-columns:21px minmax(0,1fr) auto;gap:7px;align-items:center;border:1px solid #7460ac;border-radius:8px;padding:7px;background:linear-gradient(120deg,#3d315e,#4c4172)}
#builderTabPanel .fb-vr-banner[data-failed=true]{grid-template-columns:minmax(0,1fr);border-color:#b96176;background:#391b2b;color:#ffdae4}
#builderTabPanel .fb-vr-spinner{width:19px;height:19px;border:3px dotted #bba8ff59;border-top-color:var(--vr-a);border-radius:50%;animation:fbvrSpin 1.1s linear infinite}
#builderTabPanel .fb-vr-banner[data-failed=true] .fb-vr-spinner{display:none}
@keyframes fbvrSpin{to{transform:rotate(360deg)}}
#builderTabPanel .fb-vr-progress-head{font-size:14px}
#builderTabPanel .fb-vr-progress-text,#builderTabPanel .fb-vr-timer small{font-size:11px;color:var(--vr-muted)}
#builderTabPanel .fb-vr-progress-text{overflow-wrap:anywhere}
#builderTabPanel .fb-vr-timer{display:grid;justify-items:center;font-variant-numeric:tabular-nums;padding-left:8px;border-left:1px solid #bba8ff52}
#builderTabPanel .fb-vr-progress-count{font-size:13px}
#builderTabPanel .fb-vr-prow,#builderTabPanel .fb-vr-completed{min-width:0;border:1px solid var(--vr-border);border-radius:8px;background:var(--vr-card)}
#builderTabPanel .fb-vr-prow[data-state=running]{background:#29233e;border-color:#9b87ff}
#builderTabPanel .fb-vr-prow[data-state=failed]{background:#311927;border-color:#9c4d65}
#builderTabPanel .fb-vr-prow summary{display:grid;grid-template-columns:minmax(45px,26%) minmax(0,1fr) auto auto;gap:5px;align-items:center;padding:6px;font-size:11px}
#builderTabPanel .fb-vr-prow summary::after{content:"›";color:var(--vr-a);font-size:14px}
#builderTabPanel .fb-vr-prow details[open] summary::after,#builderTabPanel .fb-vr-completed[open] summary::before{transform:rotate(90deg)}
#builderTabPanel .fb-vr-prow .fb-vr-thumb{aspect-ratio:1.6}
#builderTabPanel .fb-vr-prow-info{display:grid;gap:1px;min-width:0}
#builderTabPanel .fb-vr-prow-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--vr-muted);font-size:10px}
#builderTabPanel .fb-vr .fb-vr-prow-step{margin:4px 6px 0;padding:5px 7px;border-radius:6px;background:#383054;color:#f1eaff;font-size:11px;overflow-wrap:anywhere}
#builderTabPanel .fb-vr-state{padding:2px 6px;border-radius:99px;background:#ffffff12;font-weight:700;font-size:10px;color:var(--vr-muted);white-space:nowrap}
#builderTabPanel .fb-vr-state[data-state=done]{background:#214238;color:#82eed7}
#builderTabPanel .fb-vr-state[data-state=running]{background:#42315f;color:#decaff}
#builderTabPanel .fb-vr-state[data-state=failed]{background:#591e32;color:#ffb3c0}
#builderTabPanel .fb-vr-prow .fb-vr-state::before{content:"○ "}
#builderTabPanel .fb-vr-prow .fb-vr-state[data-state=done]::before{content:"✓ "}
#builderTabPanel .fb-vr-prow .fb-vr-state[data-state=running]::before{content:"◉ "}
#builderTabPanel .fb-vr-prow .fb-vr-state[data-state=failed]::before{content:"! "}
#builderTabPanel .fb-vr-checklist{list-style:none;padding:5px 11px 8px;display:grid;gap:6px;font-size:11px;color:var(--vr-muted)}
#builderTabPanel .fb-vr-checklist li::before{content:"○";display:inline-block;width:17px;font-size:13px}
#builderTabPanel .fb-vr-checklist li[data-state=done]::before{content:"✓";color:var(--vr-b)}
#builderTabPanel .fb-vr-checklist li[data-state=running]{color:#fff;font-weight:650}
#builderTabPanel .fb-vr-checklist li[data-state=running]::before{content:"◉";color:var(--vr-a)}
#builderTabPanel .fb-vr-checklist li[data-state=failed]::before{content:"!";color:#ffb3c0}
#builderTabPanel .fb-vr-track{height:3px;margin:0 9px;border-radius:99px;background:#151020;overflow:hidden}
#builderTabPanel .fb-vr-fill{width:40%;height:100%;border-radius:99px;background:linear-gradient(90deg,#7966eb,#b89aff,#58d8c4);animation:fbvrTravel 1.7s ease-in-out infinite alternate}
@keyframes fbvrTravel{to{transform:translateX(150%)}}
#builderTabPanel .fb-vr-error:not(:empty){background:#311927;padding:8px 10px;border:1px solid #9c4d65;border-radius:8px}
#builderTabPanel .fb-vr-ready-heading{display:grid;justify-items:center;text-align:center;gap:5px;padding:9px 0}
#builderTabPanel .fb-vr-ready-heading h3{font-size:19px}
#builderTabPanel .fb-vr-ready-heading p{font-size:12px;color:var(--vr-muted)}
#builderTabPanel .fb-vr-ready-check{display:grid;place-items:center;width:43px;height:43px;border:3px solid var(--vr-b);border-radius:50%;color:var(--vr-b);font-size:26px;animation:fbvrCheck 250ms ease-out both}
@keyframes fbvrCheck{from{opacity:0;transform:scale(.7)}}
#builderTabPanel .fb-vr-story-card{min-width:0;display:grid;gap:6px;padding:9px;border:1px solid var(--vr-border);border-radius:11px;background:var(--vr-card);animation:fbvrReveal 300ms ease-out both}
@keyframes fbvrReveal{from{opacity:0;transform:translateY(6px)}}
#builderTabPanel .fb-vr-story-card img{width:100%;max-height:170px;object-fit:cover;border-radius:7px}
#builderTabPanel .fb-vr-story-card h4{font-size:15px;overflow-wrap:anywhere}
#builderTabPanel .fb-vr-story-card small{color:var(--vr-muted)}
#builderTabPanel .fb-vr-prompt{border-radius:7px;background:linear-gradient(135deg,#33264e,#211d30);padding:9px;color:#ede6ff;font-size:12px}
#builderTabPanel .fb-vr-prompt p{margin-top:4px;line-height:1.45;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;overflow-wrap:anywhere}
#builderTabPanel .fb-vr-completed summary{display:flex;gap:7px;align-items:center;padding:8px 10px;font-size:12px;font-weight:700}
#builderTabPanel .fb-vr-completed .fb-vr-saved-parts{padding:0 8px 8px}
#builderTabPanel .fb-vr-saved-parts li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px;align-items:center;padding:3px 7px;border-radius:6px;background:#ffffff08}
#builderTabPanel .fb-vr-saved-parts button{min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#builderTabPanel .fb-vr-saved-parts small{font-size:10px;color:var(--vr-muted)}
@media(prefers-reduced-motion:reduce){#builderTabPanel .fb-vr-nav::before{transition:none}#builderTabPanel .fb-vr :is(.fb-vr-spinner,.fb-vr-fill,.fb-vr-ready-check,.fb-vr-story-card,.fb-vr-fields){animation:none}}
`;document.head.append(style);})();
 
(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-library-tabs.fb-compact-nav{display:grid;gap:8px;padding-bottom:10px;overflow:visible;border-bottom:1px solid #ffffff12}#builderTabPanel .fb-tool-row{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}#builderTabPanel .fb-compact-nav .fb-tool-tile{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:68px;padding:8px 4px 7px;border:1px solid #ffffff17;border-radius:13px;background:linear-gradient(180deg,#221f31,#17151f);color:#e9e4f6;font-size:11.5px;font-weight:600;letter-spacing:.1px;line-height:1.15;text-align:center;white-space:nowrap;box-shadow:inset 0 1px 0 #ffffff0f,0 4px 12px #00000040;transition:border-color .18s,box-shadow .18s,transform .18s}.fb-announcement{--fb-glow:#a274ff;position:relative;display:flex;align-items:center;gap:7px;height:30px;margin:8px 0 0;padding:0 4px 0 10px;box-sizing:border-box;border-radius:99px;border:1px solid #a274ffa6;background:linear-gradient(90deg,#2a1d4df2,#1a1430f2 55%,#2a1d4df2);color:#efe7ff;font-size:12px;line-height:1;overflow:hidden;box-shadow:0 0 0 1px #a274ff26,0 0 12px #8b5cf659,inset 0 0 10px #8b5cf62e;animation:fb-ann-glow 2.8s ease-in-out infinite}.fb-announcement[hidden]{display:none}.fb-announcement[data-style=important]{--fb-glow:#ffb84a;border-color:#ffb84aa6;background:linear-gradient(90deg,#3a2a14f2,#1d1626f2 55%,#3a2a14f2);color:#ffe9c4}.fb-announcement[data-style=promo]{background:linear-gradient(90deg,#3a1d5cf2,#1d1433f2 55%,#2b1d55f2)}@keyframes fb-ann-glow{0%,100%{box-shadow:0 0 0 1px #a274ff26,0 0 10px #8b5cf64d,inset 0 0 8px #8b5cf626}50%{box-shadow:0 0 0 1px #a274ff59,0 0 20px #8b5cf6a6,inset 0 0 14px #8b5cf640}}.fb-announcement[data-style=important]{animation-name:fb-ann-glow-amber}@keyframes fb-ann-glow-amber{0%,100%{box-shadow:0 0 0 1px #ffb84a26,0 0 10px #ffb84a40}50%{box-shadow:0 0 0 1px #ffb84a59,0 0 20px #ffb84a8c}}.fb-announcement-icon{flex:none;font-size:13px;filter:drop-shadow(0 0 5px var(--fb-glow))}.fb-announcement-marquee{flex:1;min-width:0;overflow:hidden;white-space:nowrap;-webkit-mask-image:linear-gradient(90deg,transparent,#000 18px,#000 calc(100% - 18px),transparent);mask-image:linear-gradient(90deg,transparent,#000 18px,#000 calc(100% - 18px),transparent)}.fb-announcement-track{display:inline-block;will-change:transform;transform:translateX(var(--fb-from,100%));animation:fb-ann-marquee var(--fb-marquee,14s) linear infinite}.fb-announcement-text{display:inline-block;padding:2px 0;font:650 13px/1.2 "Segoe UI Variable Display","Segoe UI",system-ui,-apple-system,Roboto,sans-serif;letter-spacing:.2px;background:linear-gradient(90deg,#ffffff,#eadcff 45%,#c9a8ff 70%,#ffffff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 6px #a274ff8c)}.fb-announcement[data-style=important] .fb-announcement-text{background-image:linear-gradient(90deg,#fff6e6,#ffd89a 60%,#fff6e6)}.fb-announcement:hover .fb-announcement-track,.fb-announcement:focus-within .fb-announcement-track{animation-play-state:paused}@keyframes fb-ann-marquee{from{transform:translateX(var(--fb-from,100%))}to{transform:translateX(var(--fb-to,-100%))}}.fb-announcement-link{flex:none;height:22px;display:inline-flex;align-items:center;padding:0 10px;border-radius:99px;border:1px solid #c4a2ff99;background:#8b5cf633;color:#fff;font-size:11px;font-weight:700;text-decoration:none;white-space:nowrap;box-shadow:0 0 8px #8b5cf659}.fb-announcement[data-style=important] .fb-announcement-link{border-color:#ffd08a99;background:#ffb84a26;box-shadow:0 0 8px #ffb84a4d}.fb-announcement-link:hover{background:#8b5cf666}.fb-announcement-close{flex:none;width:22px;height:22px;padding:0;border:0;border-radius:50%;background:transparent;color:inherit;font-size:16px;line-height:1;cursor:pointer;opacity:.7}.fb-announcement-close:hover{opacity:1;background:#ffffff1a}.fb-announcement-slide{flex:1;min-width:0;height:100%;display:flex;align-items:center;gap:7px}.fb-announcement-slide-in{animation:fb-ann-slide .45s cubic-bezier(.2,.8,.2,1)}@keyframes fb-ann-slide{from{transform:translateX(60%);opacity:0}to{transform:none;opacity:1}}.fb-announcement-dots{flex:none;display:inline-flex;align-items:center;gap:4px;padding:0 2px}.fb-announcement button.fb-announcement-dot{all:unset;box-sizing:border-box;flex:0 0 6px;width:6px!important;height:6px!important;min-width:0!important;min-height:0!important;max-height:6px;padding:0!important;margin:0!important;border:0!important;border-radius:50%!important;background:#ffffff47;cursor:pointer}.fb-announcement button.fb-announcement-dot:focus-visible{outline:1px solid #fff;outline-offset:2px}.fb-announcement button.fb-announcement-dot[aria-current=true]{background:#fff;box-shadow:0 0 6px var(--fb-glow)}@media (prefers-reduced-motion:reduce){.fb-announcement,.fb-announcement-track,.fb-announcement-slide-in{animation:none}.fb-announcement-track{display:block;transform:none;overflow:hidden;text-overflow:ellipsis}}#builderTabPanel.fb-locked{position:relative;min-height:440px}#builderTabPanel .fb-maintenance{position:absolute;inset:0;z-index:40;display:flex;justify-content:center;align-items:flex-start;padding:72px 16px 16px;border-radius:inherit;background:#0b0912a8;backdrop-filter:blur(9px) saturate(.8);-webkit-backdrop-filter:blur(9px) saturate(.8)}#builderTabPanel .fb-maintenance[hidden]{display:none}#builderTabPanel .fb-maintenance-card{position:sticky;top:72px;width:100%;max-width:340px;box-sizing:border-box;text-align:center;padding:22px 18px 16px;border:1px solid #a274ff66;border-radius:16px;background:linear-gradient(180deg,#221b36f2,#15121ff2);box-shadow:0 12px 40px #000a,0 0 24px #8b5cf633}#builderTabPanel .fb-maintenance-lock{width:56px;height:56px;margin:0 auto 12px;display:grid;place-items:center;border-radius:50%;background:#8b5cf624;border:1px solid #a274ff66;color:#c4a2ff;box-shadow:0 0 18px #8b5cf640}#builderTabPanel .fb-maintenance-lock svg{width:28px;height:28px}#builderTabPanel .fb-maintenance-card h3{margin:0 0 8px;font-size:16px;line-height:1.25;color:#fff}#builderTabPanel .fb-maintenance-card p{margin:0 0 10px;color:#cfc8dd}#builderTabPanel .fb-maintenance-card .fb-maintenance-message{color:#fff;font-weight:600}#builderTabPanel .fb-maintenance-card button{margin-top:4px}#builderTabPanel .fb-maintenance-card .fb-maintenance-note{min-height:1em;margin:8px 0 0;font-size:11px;color:#a99fbd}#builderTabPanel .fb-maintenance-banner{display:grid;gap:2px;margin:0 0 10px;padding:8px 12px;border-radius:10px;border:1px solid #ffb84a66;background:#ffb84a14;color:#ffd79a;font-size:12px}#builderTabPanel .fb-maintenance-banner[hidden]{display:none}#builderTabPanel .fb-compact-nav .fb-tool-tile{min-width:0}#builderTabPanel .fb-compact-nav .fb-tool-tile>span{display:block;max-width:100%;white-space:normal;text-wrap:balance;overflow-wrap:anywhere}@media (max-width:440px){#builderTabPanel .fb-compact-nav .fb-tool-tile{font-size:10px;padding:7px 2px 6px;gap:5px}#builderTabPanel .fb-compact-nav .fb-tool-tile svg{width:22px;height:22px}}#builderTabPanel .fb-compact-nav .fb-tool-tile svg{width:24px;height:24px;stroke-width:1.9;overflow:visible}#builderTabPanel .fb-compact-nav .fb-tool-tile:not(.fb-tool-locked):hover{transform:translateY(-1px);border-color:#ffffff30;background:linear-gradient(180deg,#27233a,#1a1824)}#builderTabPanel .fb-compact-nav .fb-tool-tile[aria-selected=true]{border-color:#a274ff;background:linear-gradient(180deg,#2e2350,#1c1631);color:#fff;box-shadow:0 0 0 1px #a274ff59,0 0 18px #8b5cf661,inset 0 0 18px #8b5cf62e}#builderTabPanel .fb-compact-nav .fb-tool-tile[aria-selected=true]::after{content:"";position:absolute;left:22%;right:22%;bottom:-1px;height:2px;border-radius:2px;background:#c4a2ff;box-shadow:0 0 8px #b892ff}#builderTabPanel .fb-compact-nav .fb-tool-tile[data-tone=story] svg{color:#b892ff;filter:drop-shadow(0 0 6px #b892ff8c)}#builderTabPanel .fb-compact-nav .fb-tool-tile[data-tone=video] svg{color:#4fa3ff;filter:drop-shadow(0 0 6px #4fa3ff8c)}#builderTabPanel .fb-compact-nav .fb-tool-tile[data-tone=motion] svg{color:#3ee6c8;filter:drop-shadow(0 0 6px #3ee6c88c)}#builderTabPanel .fb-compact-nav .fb-tool-tile[data-tone=factory] svg{color:#ffb84a;filter:drop-shadow(0 0 6px #ffb84a8c)}#builderTabPanel .fb-compact-nav .fb-tool-tile[data-tone=dubme] svg{color:#ff7ac6;filter:drop-shadow(0 0 6px #ff7ac68c)}#builderTabPanel .fb-compact-nav .fb-tool-locked{cursor:not-allowed}#builderTabPanel .fb-compact-nav .fb-tool-locked span{color:#cfc8dd}#builderTabPanel .fb-tool-soon{position:absolute;top:4px;right:5px;padding:1px 6px;border-radius:99px;font-size:8px;font-weight:700;letter-spacing:.5px;color:#3ee6c8;background:#3ee6c814;border:1px solid #3ee6c859;text-transform:uppercase}#builderTabPanel .fb-tool-locked[data-soon] .fb-tool-soon{left:50%;right:auto;transform:translateX(-50%);white-space:nowrap}#builderTabPanel .fb-resource-row{display:flex;justify-content:center;align-items:center;gap:0}#builderTabPanel .fb-compact-nav .fb-resource-row button{position:relative;flex:0 1 auto;display:inline-flex;align-items:center;gap:6px;min-height:28px;padding:3px 13px;border:0;border-radius:0;background:transparent;color:#b9b1cc;font-size:11.5px;font-weight:500;box-shadow:none}#builderTabPanel .fb-compact-nav .fb-resource-row button+button{border-left:1px solid #ffffff1a}#builderTabPanel .fb-compact-nav .fb-resource-row button svg{color:#cfc8e2}#builderTabPanel .fb-compact-nav .fb-resource-row button[data-tone=projects]::before{content:"";width:13px;height:13px;background:#cfc8e2;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'black\' stroke-width=\'2\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M12 3 3 7.5l9 4.5 9-4.5Z\'/%3E%3Cpath d=\'M3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5\'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'black\' stroke-width=\'2\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M12 3 3 7.5l9 4.5 9-4.5Z\'/%3E%3Cpath d=\'M3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5\'/%3E%3C/svg%3E") center/contain no-repeat}#builderTabPanel .fb-compact-nav .fb-resource-row button:hover{color:#fff;background:transparent}#builderTabPanel .fb-compact-nav .fb-resource-row button[aria-selected=true]{color:#fff;background:transparent}#builderTabPanel .fb-compact-nav .fb-resource-row button.fb-voice-link{color:#d9f5c9}#builderTabPanel .fb-compact-nav .fb-resource-row button.fb-voice-link svg{color:#9be37a}#builderTabPanel .fb-compact-nav .fb-resource-row button.fb-voice-link:hover{color:#fff}#builderTabPanel .fb-voice-new{position:absolute;top:-4px;right:1px;padding:0 3px;border-radius:5px;background:#ff3d57;color:#fff;font:800 7.5px/1.5 "Segoe UI",sans-serif;letter-spacing:.3px;box-shadow:0 0 0 2px #0d0b14;pointer-events:none}body:not(:has(#builderTabBtn[aria-selected=true])) .gs-bar{display:none!important}body .gs-bar{padding:5px 10px;gap:8px;margin:8px 0 0;border-radius:10px}body .gs-bar .gs-info{flex-direction:row;align-items:baseline;gap:8px}body .gs-bar .gs-info strong{font-size:11px;font-weight:600;color:#ddd5ee}body .gs-bar .gs-muted{font-size:10px}body .gs-bar .gs-actions button{min-height:22px;padding:2px 9px;font-size:10px;border-radius:7px}#builderTabPanel:has(.fb-compact-nav)>.fb-builder-head{display:none}#builderTabPanel:has(.fb-compact-nav) .fb-browse-heading{position:relative;margin-top:4px;padding-left:11px;font-size:14px;color:#f1ecfb}#builderTabPanel:has(.fb-compact-nav) .fb-browse-heading::before{content:"";position:absolute;left:0;top:2px;bottom:2px;width:3px;border-radius:3px;background:linear-gradient(180deg,#c4a2ff,#7c4dff);box-shadow:0 0 8px #8b5cf6}';document.head.append(style);})();
(()=>{const style=document.createElement('style');style.textContent='#builderTabPanel .fb-episode-length{align-items:center;gap:6px}#builderTabPanel .fb-episode-length>small{flex-basis:100%}#builderTabPanel .fb-episode-length button[aria-pressed=true]{border-color:#b79aff;background:#3a2d55}#builderTabPanel .fb-season-length{color:#9eece8;font-size:12px;font-weight:600}#builderTabPanel .fb-season-planner{display:grid;gap:8px;border:1px solid #5c4982;background:#191527}#builderTabPanel .fb-season-planner-head{display:flex;align-items:center;justify-content:space-between;gap:8px}#builderTabPanel .fb-season-title-line{font-size:12.5px;font-weight:650;color:#f1e8ff}#builderTabPanel .fb-season-bible,#builderTabPanel .fb-season-episodes{border:1px solid #3c3154;border-radius:9px;background:#141020;padding:8px 10px}#builderTabPanel .fb-season-bible>summary,#builderTabPanel .fb-season-episodes>summary{cursor:pointer;font-size:12px;font-weight:600;color:#d6c6f5}#builderTabPanel .fb-season-bible-body{display:grid;gap:6px;margin-top:8px}#builderTabPanel .fb-season-logline,#builderTabPanel .fb-season-arc{margin:0;font-size:11.5px;color:#ddd5ee;line-height:1.45}#builderTabPanel .fb-season-subhead{font-size:11px;text-transform:uppercase;letter-spacing:.4px;color:#b79aff;margin-top:4px}#builderTabPanel .fb-season-list{margin:0;padding-left:16px;display:grid;gap:5px;font-size:11px}#builderTabPanel .fb-season-list li{display:grid;gap:2px}#builderTabPanel .fb-season-ep-list{display:grid;gap:7px;margin-top:8px;max-height:360px;overflow:auto}#builderTabPanel .fb-season-ep{display:grid;gap:4px;padding:8px 9px;border:1px solid #362c4d;border-radius:8px;background:#1b162a}#builderTabPanel .fb-season-ep.is-current{border-color:#9e7bff;background:#261d3f}#builderTabPanel .fb-season-ep.is-next{border-color:#53bfa9}#builderTabPanel .fb-season-ep.is-done{border-color:#345b4b}#builderTabPanel .fb-season-ep-head{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}#builderTabPanel .fb-season-ep-head>strong{font-size:12px;color:#f1eaff}#builderTabPanel .fb-twist-badge{padding:2px 6px;border-radius:999px;font-size:9.5px;font-weight:700;background:#31264b;color:#cdb8f7;border:1px solid #594480}#builderTabPanel .fb-twist-badge.is-major{background:#472959;color:#ffd479;border-color:#a8724b}#builderTabPanel .fb-season-ep-line,#builderTabPanel .fb-season-ep-cliff{margin:0;font-size:11.5px;line-height:1.4;color:#d7cee8}#builderTabPanel .fb-season-ep-cliff{color:#ffd8a6}#builderTabPanel .fb-season-edit{display:grid;gap:5px;margin-top:4px;padding-top:6px;border-top:1px solid #3a2f52}#builderTabPanel .fb-season-edit textarea{margin:0;font-size:11.5px;padding:6px 8px;border-radius:7px}';document.head.append(style);})();
 
(()=>{const style=document.createElement('style');style.textContent=`#builderTabPanel .fb-ss{display:grid;gap:12px}#builderTabPanel .fb-ss>*{min-width:0}#builderTabPanel .fb-ss-hero{position:relative;display:grid;gap:8px;padding:14px;border:1px solid #a274ff4d;border-radius:16px;background:radial-gradient(120% 140% at 0% 0%,#2a2147 0%,#181427 55%,#141220 100%);box-shadow:inset 0 1px 0 #ffffff12,0 8px 24px #0006;overflow:hidden}#builderTabPanel .fb-ss-hero::after{content:"";position:absolute;right:-50px;top:-50px;width:150px;height:150px;border-radius:50%;background:radial-gradient(#3ee6c824,transparent 70%);pointer-events:none}#builderTabPanel .fb-ss-eyebrow{justify-self:start;padding:2px 9px;border:1px solid #c4a2ff59;border-radius:99px;background:#a274ff1f;color:#e3d6ff;font-size:10.5px;font-weight:700;letter-spacing:.4px;text-transform:uppercase}#builderTabPanel .fb-ss-hero h3{margin:0;font:700 17px/1.2 "0xFlow Inter","Segoe UI",system-ui,sans-serif;letter-spacing:-.2px;color:#fff}#builderTabPanel .fb-ss-topic{display:flex;align-items:flex-start;gap:8px;padding:9px 10px;border-left:2px solid #a274ff;border-radius:0 10px 10px 0;background:#ffffff0a}#builderTabPanel .fb-ss-topic-text{flex:1;min-width:0;margin:0;font-size:13px;line-height:1.5;color:#efe9fa;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}#builderTabPanel button.fb-ss-mini{flex:none;min-height:24px;margin:0;padding:2px 10px;border:1px solid #ffffff26;border-radius:99px;background:#ffffff0d;color:#e9e4f6;font-size:11px;font-weight:600}#builderTabPanel button.fb-ss-mini:hover{border-color:#c4a2ff;background:#a274ff26}#builderTabPanel .fb-ss-pills{display:flex;flex-wrap:wrap;gap:5px}#builderTabPanel .fb-ss-pill{padding:2px 9px;border-radius:99px;border:1px solid #3ee6c847;background:#3ee6c814;color:#c4f5ec;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums}#builderTabPanel .fb-ss-note{font-size:11.5px;line-height:1.4;color:#b9b0cc}#builderTabPanel .fb-ss .fb-ss-card{display:grid;gap:9px;margin:0;padding:12px;border:1px solid #2e2742;border-radius:14px;background:#15121f}#builderTabPanel .fb-ss-card-title{font:650 13px/1.25 "0xFlow Inter","Segoe UI",system-ui,sans-serif;color:#f1ecfb;letter-spacing:.1px}
#builderTabPanel .fb-ss .fb-story-type{container:story-format / inline-size;gap:11px;background:#14131c;border-color:#302e3d}
#builderTabPanel .fb-ss-format-heading{display:flex;align-items:center;justify-content:space-between;gap:10px}
#builderTabPanel .fb-ss-format-heading>div{display:grid;gap:3px}
#builderTabPanel .fb-ss-format-heading strong{font-size:15px;color:#f5f3ff}
#builderTabPanel .fb-ss-format-heading small{color:#9492a6;font-size:11px;line-height:1.35}
#builderTabPanel .fb-ss-format-clapper{flex:none;width:19px;height:19px;color:#a78bfa}
#builderTabPanel .fb-ss-types{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:1fr;gap:8px}
#builderTabPanel .fb-ss button.fb-ss-type{--tile-tint:#a78bfa;position:relative;display:grid;align-content:start;justify-items:start;gap:3px;min-width:0;min-height:100px;margin:0;padding:9px 10px;border:1px solid #302e3d;border-radius:12px;background:#1c1b27;color:#f5f3ff;text-align:left;font-size:12px;font-weight:650;line-height:1.25;white-space:normal;box-shadow:none;transition:transform .18s ease,border-color .18s ease,background .18s ease,box-shadow .18s ease}
#builderTabPanel .fb-ss button.fb-ss-type:nth-child(2){--tile-tint:#7dd3fc}
#builderTabPanel .fb-ss button.fb-ss-type:nth-child(3){--tile-tint:#a5b4fc}
#builderTabPanel .fb-ss button.fb-ss-type:nth-child(4){--tile-tint:#facc7e}
#builderTabPanel .fb-ss button.fb-ss-type:nth-child(5){--tile-tint:#fdab79}
#builderTabPanel .fb-ss button.fb-ss-type:nth-child(6){--tile-tint:#6ee7ce}
#builderTabPanel .fb-ss button.fb-ss-type[aria-pressed=true]{border-color:#a78bfa;background:linear-gradient(145deg,#302447,#211c31 75%);box-shadow:0 2px 10px #a78bfa19}
#builderTabPanel .fb-ss button.fb-ss-type:hover{transform:translateY(-2px);border-color:#bcabed;background-color:#272439;box-shadow:0 4px 10px #08070d66}
#builderTabPanel .fb-ss button.fb-ss-type:active{transform:scale(.98)}
#builderTabPanel .fb-ss button[data-setting]:focus-visible{outline:2px solid #cfbcff;outline-offset:2px}
#builderTabPanel .fb-ss-type-top{display:flex;align-items:flex-start;justify-content:space-between;gap:4px;width:100%;margin-bottom:3px}
#builderTabPanel .fb-ss-type-name{overflow-wrap:anywhere}
#builderTabPanel .fb-ss-type-icon{display:block;flex:none;width:34px;height:34px;padding:7px;border-radius:9px;background:color-mix(in srgb,var(--tile-tint) 16%,#1a1725);color:var(--tile-tint);box-sizing:border-box;transition:background .18s ease}
#builderTabPanel .fb-ss-type:hover .fb-ss-type-icon{background:color-mix(in srgb,var(--tile-tint) 26%,#1a1725)}
#builderTabPanel .fb-ss-type-radio{display:grid;place-items:center;flex:none;width:17px;height:17px;border:1px solid #747185;border-radius:50%;box-sizing:border-box}
#builderTabPanel .fb-ss-type[aria-pressed=true] .fb-ss-type-radio{background:#c5adff;border-color:#c5adff;color:#231838}
#builderTabPanel .fb-ss-type-check{width:13px;height:13px;stroke-width:2.5}
#builderTabPanel .fb-ss-type-check-enter{animation:fb-ss-check-in .18s ease-out}
@keyframes fb-ss-check-in{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:scale(1)}}
#builderTabPanel .fb-ss-type-count{color:#a19eb2;font-size:10.5px;font-weight:550}
#builderTabPanel .fb-ss-type[aria-pressed=true] .fb-ss-type-count{color:#d7c7f3}
#builderTabPanel .fb-ss button.fb-ss-type .fb-pro-tag{position:absolute;top:31px;right:8px;margin:0}
#builderTabPanel .fb-ss-format-footer{display:flex;align-items:center;gap:6px;padding-top:9px;border-top:1px solid #302e3d;color:#dbcef6;font-size:11px;line-height:1.35}
#builderTabPanel .fb-ss-format-tick{flex:none;width:14px;height:14px;color:#a78bfa;stroke-width:2}
@container story-format (width < 330px){#builderTabPanel .fb-ss-types{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container story-format (width < 185px){#builderTabPanel .fb-ss-types{grid-template-columns:1fr}}
#builderTabPanel .fb-ss .fb-ss-settings-section{container:story-settings / inline-size;gap:12px;padding:14px;border-radius:16px;background:#181722;border-color:#302d3d}
#builderTabPanel .fb-ss-settings-heading{display:flex;align-items:center;gap:10px}
#builderTabPanel .fb-ss-settings-heading>div{display:grid;gap:3px}
#builderTabPanel .fb-ss-settings-heading strong{font-size:15px;color:#f5f3ff}
#builderTabPanel .fb-ss-settings-heading small{font-size:11px;line-height:1.3;color:#9692aa}
#builderTabPanel .fb-ss-section-icon,#builderTabPanel .fb-ss-row-icon{display:block;flex:none;width:34px;height:34px;padding:8px;box-sizing:border-box;border-radius:9px;background:#a78bfa21;color:#bca4ff}
#builderTabPanel .fb-ss-section-icon{width:36px;height:36px}
#builderTabPanel .fb-ss-rows{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#builderTabPanel .fb-ss .fb-ss-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px;min-height:60px;min-width:0;box-sizing:border-box;margin:0;padding:9px 10px;border:1px solid #302d3d;border-radius:11px;background:#201e2c;color:#f5f3ff;text-align:left;white-space:normal;box-shadow:none;transition:background .18s,border-color .18s,transform .18s}
#builderTabPanel .fb-ss button.fb-ss-row:hover{background:#292639;border-color:#55496e}
#builderTabPanel .fb-ss button.fb-ss-row:active{transform:scale(.985)}
#builderTabPanel .fb-ss-row-content{display:grid;gap:3px;min-width:0}
#builderTabPanel .fb-ss-label{font-size:11px;line-height:1.25;font-weight:550;color:#a7a2ba}
#builderTabPanel .fb-ss-value{min-width:0;font-size:13px;line-height:1.3;font-weight:650;color:#f5f3ff;overflow-wrap:anywhere}
#builderTabPanel .fb-ss-chev{display:block;width:15px;height:15px;color:#aaa3bf}
#builderTabPanel .fb-ss-is-fixed .fb-ss-value{color:#cec9dd}
#builderTabPanel .fb-ss .fb-ss-is-switch{grid-column:1/-1}
#builderTabPanel .fb-ss-is-switch .fb-ss-row-icon{background:#70dcc021;color:#70dcc0}
#builderTabPanel .fb-ss-is-switch[aria-pressed=true] .fb-ss-value{color:#70dcc0}
#builderTabPanel .fb-ss-switch{position:relative;width:40px;height:22px;border:1px solid #696578;border-radius:99px;background:#403d50;box-sizing:border-box;transition:background .18s,border-color .18s}
#builderTabPanel .fb-ss-switch::after{content:"";position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:#e0ddec;transition:transform .18s}
#builderTabPanel .fb-ss-is-switch[aria-pressed=true] .fb-ss-switch{background:#70dcc0;border-color:#70dcc0}
#builderTabPanel .fb-ss-is-switch[aria-pressed=true] .fb-ss-switch::after{transform:translateX(18px);background:#173c34}
#builderTabPanel .fb-ss-row-note{grid-column:1/-1;font-size:11px;line-height:1.45;font-weight:400;color:#aaa5bd}
#builderTabPanel .fb-ss-video-rows>:not(.fb-ss-is-number){grid-column:1/-1}
#builderTabPanel .fb-ss .fb-ss-is-number{min-height:67px}
#builderTabPanel .fb-ss-is-number .fb-ss-value{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 5px}
#builderTabPanel .fb-ss-number{font-size:21px;line-height:1;font-weight:750;font-variant-numeric:tabular-nums}
#builderTabPanel .fb-ss-unit{font-size:11px;color:#a7a2ba}
#builderTabPanel .fb-ss-estimate{display:flex;justify-content:space-between;align-items:center;gap:7px;padding:8px 10px;border:1px solid #a78bfa32;border-radius:10px;background:#a78bfa13;color:#d8c9f7;font-size:11px;line-height:1.3}
#builderTabPanel .fb-ss-estimate strong{white-space:nowrap;color:#efe6ff;font-size:13px;font-variant-numeric:tabular-nums}
#builderTabPanel .fb-ss .fb-ss-is-platforms{grid-template-columns:minmax(0,1fr) auto}
#builderTabPanel .fb-ss-is-platforms>.fb-ss-row-icon{display:none}
#builderTabPanel .fb-ss-platforms{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-top:2px}
#builderTabPanel .fb-ss-platform{display:inline-flex;align-items:center;gap:4px;min-width:0;padding:3px 6px;border:1px solid #a78bfa38;border-radius:6px;background:#a78bfa10;font-size:11px;line-height:1.2}
#builderTabPanel .fb-ss-platform>span{min-width:0;overflow-wrap:anywhere}
#builderTabPanel .fb-ss-chip-icon{width:13px;height:13px;flex:none;color:#bca4ff}
@container story-settings (width < 300px){#builderTabPanel .fb-ss-rows{grid-template-columns:minmax(0,1fr)}}
@media (prefers-reduced-motion:reduce){#builderTabPanel .fb-ss button.fb-ss-row:active{transform:none}}
#builderTabPanel .fb-ss .fb-card{margin:0;border-color:#2e2742;border-radius:14px;background:#15121f}#builderTabPanel .fb-ss .fb-card>strong:first-child{font:650 13px/1.25 "0xFlow Inter","Segoe UI",system-ui,sans-serif;color:#f1ecfb}#builderTabPanel .fb-ss-secondary{margin:0;gap:6px}#builderTabPanel .fb-ss-secondary button{flex:1}#builderTabPanel .fb-ss-sticky{position:sticky;bottom:0;z-index:3;display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid #a274ff4d;border-radius:14px;background:#15121ff2;backdrop-filter:blur(6px);box-shadow:0 -8px 18px #0007}#builderTabPanel .fb-ss-sticky-note{flex:1;min-width:0;font-size:11px;line-height:1.35;color:#b9b0cc}#builderTabPanel .fb-ss-sticky button.fb-primary{flex:none;min-height:38px;margin:0;padding:6px 16px;border-radius:10px}@media (max-width:400px){#builderTabPanel .fb-ss-rows{grid-template-columns:1fr}}@media (prefers-reduced-motion:reduce){#builderTabPanel .fb-ss button.fb-ss-type,#builderTabPanel .fb-ss .fb-ss-row,#builderTabPanel .fb-ss-switch,#builderTabPanel .fb-ss-switch::after,#builderTabPanel .fb-ss-type-icon{transition:none}#builderTabPanel .fb-ss button.fb-ss-type:hover,#builderTabPanel .fb-ss button.fb-ss-type:active{transform:none}#builderTabPanel .fb-ss-type-check-enter{animation:none}}`;document.head.append(style);})();
