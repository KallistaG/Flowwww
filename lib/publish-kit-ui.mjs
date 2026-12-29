import * as S from './story-workspace.mjs';
import {saveToStoryFolder} from './story-folder.mjs';
import {publishDraft,suggestedPost,coverReferences,defaultCoverReferences,coverReferenceLabel,coverPreviewDraft,fallbackCoverScene,drawCover,coverWide,SAFE_ZONE_PLATFORMS,SAFE_ZONE_LABELS,drawSafeZoneOverlay,PUBLISH_PLATFORMS,platformPublishPack,platformCaptionFileText,platformFileName} from './publish-kit.mjs';

export function createPublishKit({getProject,isBusy,stop,onChange,request}){
  const $=id=>document.getElementById(id),dialog=$('publishDialog');
  let project=null,draft=null,generated=null,source='scene',pending=null,saving=false,painting=0,timer=null,urls=[],checking=false,previewReady=false,coverSafeZone='off',activePlatform='tiktok';
  const info=text=>$('publishInfo').textContent=text;
  function controls(){
    const locked=!!pending||saving;
    for(const id of ['generateCover','coverEngine','coverMoment','useSceneCover','useGeneratedCover','savePublish','downloadPlatformPack','savePlatformTxt']){const el=$(id);if(el)el.disabled=locked;}
    for(const el of $('coverReferences').querySelectorAll('input'))el.disabled=locked;
    $('downloadCover').disabled=saving||!previewReady||!(source==='generated'?generated?.blob:project?.media?.[draft?.sceneId]?.blob);
    $('useGeneratedCover').hidden=!generated?.blob;
  }
  function currentDraft(){return publishDraft({...draft,source,headline:$('coverHeadline').value,caption:$('postCaption').value,position:$('headlinePosition').value,sceneId:draft.sceneId});}
  function currentPlatformPack(){return platformPublishPack(project,currentDraft());}
  function renderCoverSafeZones(){
    const box=$('coverSafeZones');if(!box)return;
    box.replaceChildren(...SAFE_ZONE_PLATFORMS.map(id=>{
      const b=document.createElement('button');b.type='button';b.className='chip';b.textContent=SAFE_ZONE_LABELS[id];
      b.setAttribute('aria-pressed',String(coverSafeZone===id));
      b.onclick=()=>{coverSafeZone=id;renderCoverSafeZones();paint();};
      return b;
    }));
  }
  function renderPlatformPack(){
    const tabs=$('platformTabs');if(!tabs||!project)return;
    const pack=currentPlatformPack();
    const entry=pack.find(x=>x.id===activePlatform)||pack[0];
    activePlatform=entry.id;
    tabs.replaceChildren(...pack.map(item=>{
      const b=document.createElement('button');b.type='button';b.className='chip';b.textContent=item.shortName;
      b.setAttribute('aria-pressed',String(item.id===activePlatform));
      b.onclick=()=>{activePlatform=item.id;renderPlatformPack();};
      return b;
    }));
    const titleEl=$('platformTitle'),capEl=$('platformCaption'),tagsEl=$('platformHashtags'),noteEl=$('platformNote');
    if(titleEl){titleEl.maxLength=entry.titleMax;titleEl.value=entry.title;}
    if(capEl){capEl.maxLength=entry.captionMax;capEl.value=entry.caption;}
    if(tagsEl){tagsEl.value=entry.hashtags;}
    if(noteEl){noteEl.textContent=entry.note;}
    const copyBtn=$('copyPlatformText'),saveBtn=$('savePlatformTxt');
    if(copyBtn)copyBtn.textContent='Copy '+entry.shortName;
    if(saveBtn)saveBtn.textContent='↓ Save '+entry.shortName+' .txt';
  }
  function updatePlatformField(key,value){
    if(!draft)return;
    draft.platforms={...(draft.platforms||{}),[activePlatform]:{...(draft.platforms?.[activePlatform]||{}),[key]:value}};
  }
  async function paint({withSafeZone=true}={}){
    if(!project)return false;draft=currentDraft();const revision=++painting;previewReady=false;controls();
    const buffer=document.createElement('canvas');
    try{await drawCover(buffer,source==='generated'?generated?.blob:project.media?.[draft.sceneId]?.blob,coverPreviewDraft(draft,generated),{wide:coverWide(project)});if(revision!==painting||!dialog.open)return false;const canvas=$('coverCanvas');canvas.width=buffer.width;canvas.height=buffer.height;const ctx=canvas.getContext('2d');ctx.drawImage(buffer,0,0);if(withSafeZone&&coverSafeZone!=='off')drawSafeZoneOverlay(ctx,canvas.width,canvas.height,coverSafeZone,{wide:coverWide(project)});previewReady=true;controls();return true;}
    catch(e){if(revision===painting)info('Could not preview this image: '+e.message);return false;}
  }
  function dispose(){painting++;for(const u of urls)URL.revokeObjectURL(u);urls=[];clearInterval(timer);timer=null;}
  async function open(){
    if(isBusy()||!getProject())return;stop();project=getProject();saving=true;dialog.showModal();onChange();info('Loading cover and caption…');controls();
    try{
      const edits=await S.edit(project.id);draft=publishDraft(edits.publish||suggestedPost(project));generated=edits.cover||null;pending=edits.coverRequestId&&edits.cover?.requestId!==edits.coverRequestId?edits.coverRequestId:null;
      draft.sceneId=fallbackCoverScene(project,draft.sceneId);
      source=generated?.blob&&(!edits.publish||edits.publish.source==='generated')?'generated':'scene';
      $('coverHeadline').value=draft.headline;$('postCaption').value=draft.caption;$('headlinePosition').value=draft.position;
      $('coverEngine').value=['flow','gemini','chatgpt'].includes(project.target?.imagePlatform)?project.target.imagePlatform:'flow';$('coverMoment').value='';
      const defaults=new Set(defaultCoverReferences(project));
      $('coverReferences').replaceChildren(...coverReferences(project).map((a,i)=>{
        const label=document.createElement('label'),input=document.createElement('input'),image=document.createElement('img'),text=document.createElement('span');
        const name=coverReferenceLabel(project,a.id,i);input.type='checkbox';input.value=a.id;input.checked=defaults.has(a.id);input.setAttribute('aria-label','Use '+name);
        const url=URL.createObjectURL(project.media[a.id].blob);urls.push(url);image.src=url;image.alt=name;text.textContent=name;
        label.append(input,image,text);input.onchange=()=>{if($('coverReferences').querySelectorAll('input:checked').length>3){input.checked=false;info('Choose up to three references for one cover.');}};return label;
      }));
      $('coverReferenceNote').textContent=coverReferences(project).length?'Choose the characters to feature (up to 3). Character references are preselected when recognized.':'No saved character references yet. You can generate from the scene description or use a scene image.';
      info('Edit your cover and post caption, then save. Suggested caption uses the title and opening dialogue; review before posting.');
      renderCoverSafeZones();renderPlatformPack();
      saving=false;controls();await paint();timer=setInterval(()=>poll().catch(e=>info(e.message)),2000);await poll();
    }catch(e){pending=null;saving=false;info(e.message);controls();}
  }
  async function poll(){
    if(!dialog.open||!pending||checking)return;checking=true;const id=pending,p=project.id;
    try{
      const edits=await S.edit(p);if(!dialog.open||project.id!==p||pending!==id)return;
      if(edits.cover?.requestId===id){generated=edits.cover;pending=null;source='generated';info('New cover saved. The generated poster includes its title. Download it, or change the title and regenerate.');await paint();return;}
      const status=await request('story-cover-status',{projectId:p,requestId:id});
      if(['starting','running'].includes(status.state))info('Generating your cover · '+(status.detail||'Keep the original side panel open.'));
      else{pending=null;info(status.state==='failed'?'Cover generation failed. Your previous cover is kept. Check Control before retrying.':status.state==='missing'?'The cover was generated but not saved here. Check Control and your downloads.':'Cover is stopped or waiting. Check Control to continue, or start a new cover when the queue is clear.');}
    }catch(e){if(dialog.open&&project.id===p){pending=null;info(e.message+' Your previous cover is kept.');}}finally{checking=false;controls();}
  }
  async function save(){await S.savePublish(project.id,currentDraft());}
  async function close(){
    if(saving)return;saving=true;controls();try{await save();dispose();dialog.close();project=null;pending=null;}catch(e){info('Could not save: '+e.message);}finally{saving=false;onChange();}
  }
  $('openPublish').onclick=()=>open();$('savePublish').onclick=async()=>{saving=true;controls();try{await save();info('Cover headline and caption saved on this device.');}catch(e){info(e.message);}finally{saving=false;controls();}};
  $('closePublish').onclick=close;dialog.oncancel=e=>{e.preventDefault();close();};
  for(const id of ['coverHeadline','headlinePosition'])$(id).oninput=()=>{if(source==='generated'&&generated?.headline)info('This poster’s title is part of its artwork. Click Generate story cover to apply a different title or placement.');if(id==='coverHeadline'&&!draft?.platforms?.[activePlatform])renderPlatformPack();paint();};
  if($('platformTitle'))$('platformTitle').oninput=e=>updatePlatformField('title',e.target.value);
  if($('platformCaption'))$('platformCaption').oninput=e=>updatePlatformField('caption',e.target.value);
  if($('platformHashtags'))$('platformHashtags').oninput=e=>updatePlatformField('hashtags',e.target.value);
  if($('resetPlatformText'))$('resetPlatformText').onclick=()=>{if(draft?.platforms){delete draft.platforms[activePlatform];}renderPlatformPack();info('Reset '+activePlatform+' caption and hashtags.');};
  if($('copyPlatformText'))$('copyPlatformText').onclick=async()=>{try{const entry=currentPlatformPack().find(x=>x.id===activePlatform);const text=entry.id==='shorts'?`${entry.title}\n\n${entry.postText}`:entry.postText;await navigator.clipboard.writeText(text);await save();info(entry.name+' caption and hashtags copied.');}catch(e){info('Copy unavailable. Select the text and copy it manually. '+e.message);}};
  if($('savePlatformTxt'))$('savePlatformTxt').onclick=async()=>{
    if(saving)return;saving=true;controls();
    try{
      await save();
      const entry=currentPlatformPack().find(x=>x.id===activePlatform);
      const blob=new Blob([platformCaptionFileText(entry)],{type:'text/plain;charset=utf-8'});
      const folder=await saveToStoryFolder(blob,platformFileName(project,entry.fileSuffix),project,await S.projects());
      info(`${entry.name} caption file saved to ${folder}.`);
    }catch(e){info(e.message);}finally{saving=false;controls();}
  };
  if($('downloadPlatformPack'))$('downloadPlatformPack').onclick=async()=>{
    if(saving)return;saving=true;controls();
    try{
      await save();
      const pack=currentPlatformPack(),allProjects=await S.projects();
      let folder='';
      for(const entry of pack){
        const blob=new Blob([platformCaptionFileText(entry)],{type:'text/plain;charset=utf-8'});
        folder=await saveToStoryFolder(blob,platformFileName(project,entry.fileSuffix),project,allProjects);
      }
      info(`Saved ${pack.length} platform caption files (TikTok, Shorts, Reels, Shopee Video) to ${folder}.`);
    }catch(e){info(e.message);}finally{saving=false;controls();}
  };
  $('useSceneCover').onclick=()=>{source='scene';paint();};$('useGeneratedCover').onclick=()=>{source='generated';paint();};
  $('generateCover').onclick=async()=>{
    if(pending||saving)return;saving=true;controls();
    const requestId=crypto.randomUUID(),p=project.id;
    try{
      await save();const refs=Array.from($('coverReferences').querySelectorAll('input:checked'),x=>x.value);
      info('Starting cover generation. This uses image-generation credits.');
      pending=requestId;
      await request('story-cover',{projectId:p,requestId,platform:$('coverEngine').value,referenceIds:refs,moment:$('coverMoment').value,headline:$('coverHeadline').value,position:$('headlinePosition').value});
      if(dialog.open&&project?.id===p)info('Cover generation started. You can close this editor; the result will be saved to this story.');
    }catch(e){if(dialog.open&&project?.id===p){pending=null;info(e.message);}}finally{saving=false;controls();}
  };
  $('copyPostCaption').onclick=async()=>{try{await navigator.clipboard.writeText($('postCaption').value);await save();info('Post caption copied.');}catch(e){info('Copy unavailable. Select the caption text and copy it manually. '+e.message);}};
  $('downloadCover').onclick=async()=>{
    if(saving)return;saving=true;controls();
    try{
      if(!await paint({withSafeZone:false}))throw Error('Wait for a valid cover preview before downloading.');
      await save();
      const blob=await new Promise(r=>$('coverCanvas').toBlob(r,'image/jpeg',.93));if(!blob)throw Error('Cover export failed.');
      const name=(project.project.title||'Story').replace(/[<>:"/\\|?*\x00-\x1f]/g,'').slice(0,90)+'-cover.jpg';
      const folder=await saveToStoryFolder(blob,name,project,await S.projects());
      info(`Portrait cover downloaded to ${folder} · 1080 × 1920.`);
    }catch(e){info(e.message);}finally{saving=false;controls();if(typeof coverSafeZone!=='undefined'&&coverSafeZone!=='off')paint();}
  };
  window.addEventListener('pagehide',dispose);
  return {isOpen:()=>dialog.open};
}
