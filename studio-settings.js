'use strict';
const $=id=>document.getElementById(id);let loaded;
async function refreshProjectCount(){
 const {savedProjectCount}=await import('./lib/project-backup.mjs');
 $('projectCount').textContent=(await savedProjectCount())+' saved projects';
}
async function connection(){const c=await chrome.storage.local.get(['remoteRepairUrl','remoteRepairToken']);$('disconnect').disabled=!c.remoteRepairToken;if(!c.remoteRepairToken){$('deviceInstallation').textContent='Not connected';$('connection').textContent='Cloud access is disconnected.';return}try{const r=await remoteRepairRequest(c,'/account');if(r.status!==200)throw Error('Cloud connection needs attention.');$('deviceInstallation').textContent=r.body.installationId?'Installation · '+r.body.installationId.slice(0,8).toUpperCase():r.body.private?'Private TEST installation':'';$('connection').textContent=r.body.private?'Private TEST connection active.':'Cloud connected · Installation '+String(r.body.installationId||'').slice(0,8); }catch(e){$('connection').textContent=e.message}}
async function init(){loaded=await chrome.storage.local.get(['faState','studioDeviceName','studioShortcuts','repairToken']);const s=loaded.faState?.settings||{};$('localCompanionToken').value=loaded.repairToken||'';$('repairExtensionId').textContent=chrome.runtime.id||'';$('images').checked=s.imageDownload!=='none';$('videos').checked=s.videoResolution!=='none';$('folder').value=s.downloadSubfolder||'Flow Automation';$('name').value=loaded.studioDeviceName||'My Windows PC';$('deviceName').textContent=$('name').value;$('deviceInfo').textContent=(navigator.userAgent.includes('Edg/')?'Edge':'Chrome')+' · '+(navigator.userAgent.includes('Windows')?'Windows':navigator.platform);$('version').textContent='0xtnp Flow Studio · v'+chrome.runtime.getManifest().version;await refreshProjectCount();await connection();await cloudDetails();await loadSettingsAccount()}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));for(const id of ['general','mcp','cloud','devices','storage'])$(id).hidden=id!==b.dataset.tab;if(b.dataset.tab==='general')loadSettingsAccount();if(b.dataset.tab==='devices')loadDevices();});
$('save').onclick=async()=>{try{const current=await chrome.storage.local.get('faState'),s={...(current.faState?.settings||{})};Object.assign(s,{imageDownload:$('images').checked?'save':'none',videoResolution:$('videos').checked?(s.videoResolution==='none'?'720p':s.videoResolution||'720p'):'none',downloadSubfolder:$('folder').value.trim()||'Flow Automation'});await chrome.storage.local.set({faState:{...current.faState,settings:s},studioDeviceName:$('name').value.trim()||'This browser',repairToken:$('localCompanionToken').value.trim()});$('deviceName').textContent=$('name').value.trim()||'This browser';$('deviceRename').hidden=true;$('status').textContent='Settings saved.';void loadDevices()}catch(e){$('status').textContent=e.message}};
$('disconnect').onclick=async()=>{if(!confirm('Disconnect this browser from cloud repair and Builder? Local projects stay saved.'))return;try{const c=await chrome.storage.local.get(['remoteRepairUrl','remoteRepairToken']);if(c.remoteRepairToken){const r=await remoteRepairRequest(c,'/account/sign-out',{});if(r.status>=400)throw Error(r.body.error||'Could not disconnect.')}await chrome.storage.local.set({remoteRepairToken:'',cloudAccessToken:'',repairEnabled:false});await connection();$('status').textContent='Cloud access disconnected.'}catch(e){$('status').textContent=e.message}};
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

async function loadSettingsAccount(){
 await window.FlowGoogleSignIn.refresh();renderSettingsAccount(window.FlowGoogleSignIn.current());
 if(!$('devices').hidden||!window.FlowGoogleSignIn.current()?.signedIn)void loadDevices();
}
let devicesView=0;
async function loadDevices(){
 const revision=++devicesView,box=$('registeredDevices'),status=$('devicesStatus'),refresh=$('refreshDevices');
 box.replaceChildren();
 if(!window.FlowGoogleSignIn.current()?.signedIn){status.textContent='Sign in to 0xFlow to see devices linked to your account.';refresh.disabled=false;return;}
 status.textContent='Connecting this device…';refresh.disabled=true;
 try{
  const result=await window.FlowGoogleSignIn.syncDevice(true);
  if(revision!==devicesView)return;
  if(!result||!window.FlowGoogleSignIn.current()?.signedIn){status.textContent='Account changed. Refresh to register this device.';return;}
  const when=time=>time?new Date(time).toLocaleString(): 'Not available';
  const current=result.devices.find(d=>d.current),others=result.devices.filter(d=>!d.current);
  if(current){
   $('deviceInfo').textContent=[current.browser,current.os,current.version?'v'+current.version:''].filter(Boolean).join(' · ');
   $('deviceInstallation').textContent='Installation '+current.id.slice(0,8).toUpperCase()+' · Last seen '+when(current.lastSeen);
  }
  status.textContent=result.devices.length+' connected device'+(result.devices.length===1?'':'s')+' · No device limit.';
  if(!others.length){const p=document.createElement('p');p.className='muted';p.textContent='No other devices are signed in.';box.append(p);}
  for(const device of others){
   const row=document.createElement('div');row.className='device settings-device-card registered-device';
   const icon=document.createElement('span');icon.className='device-icon';icon.textContent='▣';icon.setAttribute('aria-hidden','true');
   const info=document.createElement('div'),name=document.createElement('strong');name.textContent=device.name||[device.browser,device.os].filter(Boolean).join(' · ')||'Browser installation';
   const detail=document.createElement('small');detail.textContent=[device.browser,device.os,device.version?'v'+device.version:'',device.id.slice(0,8).toUpperCase()].filter(Boolean).join(' · ');
   const seen=document.createElement('small');seen.textContent='Last seen '+when(device.lastSeen)+(device.registered?'':' · Browser details not registered yet');
   info.append(name,detail,seen);const remove=document.createElement('button');remove.type='button';remove.className='danger';remove.textContent='Remove';remove.setAttribute('aria-label','Remove '+name.textContent);
   remove.onclick=async()=>{
    if(!confirm('Sign '+name.textContent+' out of your 0xFlow account? Local projects and its Flow/Gemini/ChatGPT/Grok sign-ins stay unchanged. Already-running jobs are not cancelled.'))return;
    remove.disabled=true;
    try{await window.FlowGoogleSignIn.removeDevice(device.id);await loadDevices();}catch(error){status.textContent=error.message||String(error);remove.disabled=false;}
   };
   row.append(icon,info,remove);box.append(row);
  }
 }catch(error){if(revision===devicesView)status.textContent=(error.message||'Device registration could not connect.')+' Use Refresh to retry.';}
 finally{if(revision===devicesView)refresh.disabled=false;}
}
$('refreshDevices').onclick=loadDevices;
function renderSettingsAccount(account){
 const signed=!!account?.signedIn,actions=$('settingsAccountActions');actions.replaceChildren();
 $('settingsAccountCard').classList.toggle('is-signed-out',!signed);
 $('settingsAccountName').textContent=signed?(account.name||account.email||'Discord account'):'Sign in to Flow Studio';
 $('settingsAccountEmail').textContent=signed?(account.email||'No email supplied by Discord'):'';
 $('settingsAccountName').title=signed?(account.email||account.name||''):'';
 $('settingsAccountAvatar').textContent=signed?(account.name||account.email||'D').trim().slice(0,1).toUpperCase():'◉';
 $('settingsAccountPlan').textContent=signed?({free:'Free plan',pro:'Pro',community:'Discord Pro',banned:'Access blocked'}[account.plan]||account.plan):'Google or Discord';
 $('settingsAccountProvider').textContent=signed?(account.via==='discord'?'Discord':'Google'):'';
 const quota=account?.builder;$('settingsAccountQuota').textContent=signed?(quota?quota.remaining+' / '+quota.limit+' stories remaining today':''):'';
 const add=(text,kind,action)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.className=kind;b.disabled=!account;b.onclick=()=>settingsAccountAction(action);actions.append(b);};
 if(signed)add('Sign out','account-logout',()=>window.FlowGoogleSignIn.signOut());
 else{add('Sign in with Google','account-google',()=>window.FlowGoogleSignIn.signIn());if(account?.discord?.available)add('Sign in with Discord','account-discord',()=>window.FlowGoogleSignIn.signInWithDiscord());}
 $('settingsAccountStatus').textContent=!account?'Connect cloud repair in the extension’s Auto-Fix tab to use account sign-in.':signed&&account.via==='discord'&&account.discord?.linked&&!account.discord.member&&account.plan!=='pro'?'Not a member of our Discord server. Sign out and use Google instead.':'';
}
async function settingsAccountAction(action){
 for(const b of $('settingsAccountActions').querySelectorAll('button'))b.disabled=true;$('settingsAccountStatus').textContent='Opening account connection…';
 try{const account=await action();renderSettingsAccount(account);await chrome.storage.local.set({studioAccountRevision:Date.now()});}
 catch(e){renderSettingsAccount(window.FlowGoogleSignIn.current());$('settingsAccountStatus').textContent=e.message||String(e);}
}
$('renameDevice').onclick=()=>{$('deviceRename').hidden=!$('deviceRename').hidden;if(!$('deviceRename').hidden){$('name').focus();$('name').select();}};
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&(changes.studioAccountRevision||changes.remoteRepairToken||changes.remoteRepairUrl))loadSettingsAccount();});

setInterval(()=>{if(document.visibilityState==='visible'&&(!$('general').hidden||!$('devices').hidden))loadSettingsAccount();},60000);

$('closeSettings').onclick=()=>window.close();
 
chrome.storage.local.get('narrationPilot').then(x=>{$('narrationPilot').checked=x.narrationPilot===true;}).catch(()=>{});$('narrationPilot').onchange=()=>chrome.storage.local.set({narrationPilot:$('narrationPilot').checked}).catch(()=>{});
