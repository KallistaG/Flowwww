'use strict';
const $=id=>document.getElementById(id);let loaded;
async function refreshProjectCount(){
 const {savedProjectCount}=await import('./lib/project-backup.mjs');
 $('projectCount').textContent=(await savedProjectCount())+' saved projects';
}
async function init(){loaded=await chrome.storage.local.get(['faState','studioDeviceName','studioShortcuts','repairToken']);const s=loaded.faState?.settings||{};$('localCompanionToken').value=loaded.repairToken||'';$('repairExtensionId').textContent=chrome.runtime.id||'';$('images').checked=s.imageDownload!=='none';$('videos').checked=s.videoResolution!=='none';$('folder').value=s.downloadSubfolder||'Flow Automation';$('version').textContent='0xtnp Flow Studio · v'+chrome.runtime.getManifest().version;await refreshProjectCount();await cloudDetails()}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));for(const id of ['general','mcp','cloud','storage'])$(id).hidden=id!==b.dataset.tab;});
$('save').onclick=async()=>{try{const current=await chrome.storage.local.get('faState'),s={...(current.faState?.settings||{})};Object.assign(s,{imageDownload:$('images').checked?'save':'none',videoResolution:$('videos').checked?(s.videoResolution==='none'?'720p':s.videoResolution||'720p'):'none',downloadSubfolder:$('folder').value.trim()||'Flow Automation'});await chrome.storage.local.set({faState:{...current.faState,settings:s},repairToken:$('localCompanionToken').value.trim()});$('status').textContent='Settings saved.'}catch(e){$('status').textContent=e.message}};
function writeBackupStatus(text){$('status').textContent=text;}
function setBackupBusy(busy){$('export').disabled=$('restore').disabled=busy;}
$('export').onclick=async()=>{
 setBackupBusy(true);
 try{
  const {downloadProjectBackup}=await import('./lib/project-backup.mjs');
  await downloadProjectBackup(writeBackupStatus);
  writeBackupStatus('Project backup exported.');
 }catch(e){writeBackupStatus('Backup failed. '+e.message);}
 finally{setBackupBusy(false);}
};
 
$('restore').onclick=()=>$('restoreFile').click();
$('restoreFile').onchange=async()=>{
 const file=$('restoreFile').files[0];$('restoreFile').value='';if(!file||$('restore').disabled)return;
 setBackupBusy(true);
 try{
  const {restoreProjectBackup}=await import('./lib/project-backup.mjs');
  const {restored,skipped,voices,damaged,narrationFailures}=await restoreProjectBackup(file,writeBackupStatus);
  writeBackupStatus('Restored '+restored+' project'+(restored===1?'':'s')+(skipped?' · '+skipped+' already here, kept':'')
   +(voices?' · '+voices+' narration'+(voices===1?'':'s'):'')
   +(damaged?' · Skipped '+damaged+' damaged '+(damaged===1?'entry':'entries'):'')
   +(narrationFailures?' · Could not save '+narrationFailures+' narration '+(narrationFailures===1?'entry':'entries'):'')
   +'. Reopen AI Story to see them.');
 }catch(e){writeBackupStatus('Restore failed. '+e.message);}
 finally{
  await refreshProjectCount().catch(()=>{$('projectCount').textContent='Saved project count unavailable.';});
  setBackupBusy(false);
 }
};
init().catch(e=>$('status').textContent=e.message);

async function cloudDetails(){
 const c=await chrome.storage.local.get(['remoteRepairUrl','remoteRepairToken']);const state=$('cloudState');state.textContent='Checking…';delete state.dataset.state;$('checkCloud').disabled=true;$('cloudMessage').textContent='';
 try{
  $('cloudServer').textContent=c.remoteRepairUrl?new URL(c.remoteRepairUrl).host:'Not configured';
  if(!c.remoteRepairToken){state.textContent='Disconnected';$('cloudAllowance').textContent='Connect from the Auto-Fix tab';$('cloudMemory').textContent='—';return}
  const r=await remoteRepairRequest(c,'/account');if(r.status!==200)throw Error(r.body.error||'Connection needs attention');
  state.textContent='Connected';state.dataset.state='connected';$('cloudAllowance').textContent=r.body.private?'Private TEST connection':r.body.remaining+' / '+r.body.limit+' rounds remaining';
  const memory=await remoteRepairRequest(c,'/memory');$('cloudMemory').textContent=memory.status===200&&memory.body.enabled?(memory.body.confirmedFixes||0)+' confirmed fixes · '+(memory.body.remembered||0)+' remembered repairs':'Not available on this server';
  $('cloudMessage').textContent='Connection checked '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+(r.body.resetsAt?' · Repair allowance resets '+new Date(r.body.resetsAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'');
 }catch(e){state.textContent='Needs attention';state.dataset.state='error';$('cloudMessage').textContent=e.message;$('cloudAllowance').textContent='Unavailable';$('cloudMemory').textContent='—'}finally{$('checkCloud').disabled=false}
}
$('checkCloud').onclick=cloudDetails;
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&(changes.remoteRepairToken||changes.remoteRepairUrl))cloudDetails()});

async function checkLocalCompanion(){
 const status=$('localCompanionStatus');status.textContent='Checking local companion…';$('checkLocalCompanion').disabled=true;
 try{
  const reply=await new Promise((resolve,reject)=>{let done=false;const timer=setTimeout(()=>{done=true;reject(Error('Local companion check timed out.'));},15000);
   chrome.runtime.sendNativeMessage('com.flowstudio.repair_helper',{type:'health',body:null},r=>{if(done)return;done=true;clearTimeout(timer);if(chrome.runtime.lastError)reject(Error(chrome.runtime.lastError.message));else resolve(r);});
  });
  if(reply?.status!==200)throw Error(reply?.body?.error||'Local companion is not ready.');
  const info=reply.body||{};status.textContent='Local companion connected'+(info.version?' · v'+info.version:'')+'.';
  const parts=String(info.version||'0.0.0').split('.').map(Number),target=[1,10,11];let older=false;for(let i=0;i<3;i++){if(parts[i]!==target[i]){older=parts[i]<target[i];break;}}
  $('repairUpdateNotice').hidden=!older&&info.protocol===4;$('repairUpdateVersions').textContent='Installed: '+(info.version||'Unknown')+' · Recommended: 1.10.11';$('repairUpdateCompatibility').textContent=info.protocol===4?'Companion protocol is compatible.':'Reinstall the companion to update its protocol.';
 }catch(e){status.textContent=e.message;}finally{$('checkLocalCompanion').disabled=false;}
}
$('checkLocalCompanion').onclick=checkLocalCompanion;$('checkRepairUpdateBtn').onclick=checkLocalCompanion;



$('closeSettings').onclick=()=>window.close();
 
chrome.storage.local.get('narrationPilot').then(x=>{$('narrationPilot').checked=x.narrationPilot===true;}).catch(()=>{});$('narrationPilot').onchange=()=>chrome.storage.local.set({narrationPilot:$('narrationPilot').checked}).catch(()=>{});
