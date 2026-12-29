 
 
if (/Android/i.test(globalThis.navigator?.userAgent || '') || /MOBILE WORKER/.test(chrome.runtime.getManifest().version_name || '')) {
  importScripts('mobile-worker-flow-adapters.js', 'frame-readiness.js', 'lib/faceless-builder.js', 'story-shape.js', 'mobile-story-store.js', 'mobile-flow-worker.js');
}
 
 
const OLD_REPAIR_ORIGIN = 'https://repair.corethea.com', NEW_REPAIR_ORIGIN = 'https://api.0xflow.app';
function movedRepairUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (url.origin !== OLD_REPAIR_ORIGIN || url.search || url.hash) return '';
    return NEW_REPAIR_ORIGIN + url.pathname.replace(/\/+$/, '');
  } catch { return ''; }
}
async function moveRepairDomain() {
  const {remoteRepairUrl} = await chrome.storage.local.get('remoteRepairUrl');
  const moved = movedRepairUrl(remoteRepairUrl);
  if (moved) await chrome.storage.local.set({remoteRepairUrl: moved});
}
moveRepairDomain().catch(() => {});
 
 
 
 
 
 
const ENGLISH_SITE_RULE_IDS = [9101, 9102];
const ENGLISH_SITE_DOMAINS = ['labs.google', 'flow.google', 'flow.google.com', 'gemini.google.com', 'grok.com', 'chatgpt.com', 'higgsfield.ai', 'muse.ai'];
function englishSiteRules() {
  const action = {type: 'modifyHeaders', requestHeaders: [{header: 'accept-language', operation: 'set', value: 'en-US,en;q=0.9'}]};
  const resourceTypes = ['main_frame', 'sub_frame', 'xmlhttprequest'];
  return [
    {id: ENGLISH_SITE_RULE_IDS[0], priority: 1, action, condition: {requestDomains: ENGLISH_SITE_DOMAINS, resourceTypes}},
     
    {id: ENGLISH_SITE_RULE_IDS[1], priority: 1, action, condition: {urlFilter: '||docs.google.com/videos/', resourceTypes}}
  ];
}
async function askSitesForEnglish() {
  const dnr = chrome.declarativeNetRequest;
  if (!dnr?.updateDynamicRules) return;
  await dnr.updateDynamicRules({removeRuleIds: ENGLISH_SITE_RULE_IDS, addRules: englishSiteRules()});
}
askSitesForEnglish().catch(() => {});
 
 
 

function studioNeedsTabPanel() {
  const n = globalThis.navigator;
  return /iPhone|iPad|iPod/i.test(n?.userAgent || '') || (n?.platform === 'MacIntel' && n?.maxTouchPoints > 1);
}
async function initSidePanel() {
  if (studioNeedsTabPanel() || !chrome.sidePanel?.setPanelBehavior || !chrome.sidePanel?.setOptions) return;
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    await chrome.sidePanel.setOptions({ path: 'control.html', enabled: true });
  } catch (e) {
    console.warn('side panel init failed', e);
  }
}
chrome.runtime.onInstalled.addListener(initSidePanel);
chrome.runtime.onStartup.addListener(initSidePanel);
initSidePanel();

let studioPanelTabOpening = null;
async function openStudioPanel(tab, {tabOnly = false, active = true} = {}) {
  if (!tabOnly && !studioNeedsTabPanel() && chrome.sidePanel?.open && tab?.id != null) {
    try { await chrome.sidePanel.open({tabId:tab.id}); return {ok:true,mode:'side-panel'}; }
    catch {   }
  }
  if (studioPanelTabOpening) return studioPanelTabOpening;
  studioPanelTabOpening = (async () => {
    const url = chrome.runtime.getURL('control.html');
     
     
    if (!tabOnly && !studioNeedsTabPanel() && !/Android/i.test(globalThis.navigator?.userAgent || '') && chrome.windows?.create) {
      try { return await openStudioPanelWindow(url, tab); } catch (e) { console.warn('0xFlow panel window failed; opening a tab', e); }
    }
    const tabs = await chrome.tabs.query({url}).catch(() => chrome.tabs.query({}).catch(() => []));
    const existing = tabs.find(t => t.url === url || t.pendingUrl === url);
    if (existing && active) await chrome.tabs.update(existing.id, {active: true});
    const opened = existing || await chrome.tabs.create({url, active});
    return {ok: true, mode: 'tab', tabId: opened.id, created: !existing};
  })();
  try { return await studioPanelTabOpening; } finally { studioPanelTabOpening = null; }
}
let studioPanelWindowId = null;
async function openStudioPanelWindow(url, tab) {
   
   
  const open = (await chrome.tabs.query({url}).catch(() => [])).filter(t => t.url === url);
  for (const t of open) {
    const w = await chrome.windows.get(t.windowId).catch(() => null);
    if (w?.type === 'popup' && (studioPanelWindowId == null || studioPanelWindowId === w.id)) { studioPanelWindowId = w.id; await chrome.windows.update(w.id, {focused: true, state: 'normal'}); return {ok: true, mode: 'window'}; }
  }
  for (const t of open) await chrome.tabs.remove(t.id).catch(() => {});
  const host = await (tab?.windowId != null ? chrome.windows.get(tab.windowId) : chrome.windows.getLastFocused()).catch(() => null);
  const width = 480, height = Math.max(500, host?.height || 800), top = host?.top ?? 0;
  const left = host?.width ? Math.max(0, (host.left || 0) + host.width - width) : undefined;
  const w = await chrome.windows.create({url, type: 'popup', width, height, top, ...(left != null ? {left} : {}), focused: true});
  studioPanelWindowId = w.id;
  return {ok: true, mode: 'window'};
}
chrome.windows?.onRemoved?.addListener(id => { if (id === studioPanelWindowId) studioPanelWindowId = null; });
 
(chrome.action?.onClicked || chrome.browserAction?.onClicked)?.addListener(tab => {
  return openStudioPanel(tab).catch(e => console.warn('0xFlow could not open', e));
});

 
 
 
 
async function panelOpen() {
  try { return (await chrome.runtime.getContexts({contextTypes: ['SIDE_PANEL', 'TAB']})).length > 0; }
  catch { return panelPorts.size > 0; }
}
async function applyWaitingUpdate() {
  const {pendingUpdate} = await chrome.storage.local.get('pendingUpdate');
  if (pendingUpdate && pendingUpdate.version !== chrome.runtime.getManifest().version && !(await panelOpen())) chrome.runtime.reload();
}
chrome.runtime.onUpdateAvailable?.addListener(async (details) => {
  await chrome.storage.local.set({pendingUpdate: {version: details.version, at: Date.now()}});
  await applyWaitingUpdate();
});
chrome.runtime.onInstalled.addListener((details) => {
   
  if (details.reason === 'update') chrome.storage.local.remove(['pendingUpdate', 'justUpdated']);
});
 
const panelPorts = new Set();
chrome.runtime.onConnect?.addListener((port) => {
  if (port.name !== 'flow-studio-panel') return;
  panelPorts.add(port);
  port.onDisconnect.addListener(() => { panelPorts.delete(port); setTimeout(() => applyWaitingUpdate().catch(() => {}), 1000); });
});
 
applyWaitingUpdate().catch(() => {});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'notify') {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icon128.png'),
      title: String(msg.title || '0xtnp Flow Studio'),
      message: String(msg.message || ''),
    }, (notificationId) => {
       
      const error = chrome.runtime.lastError;
      sendResponse(error ? { ok: false, error: error.message } : { ok: true, notificationId });
    });
    return true;
  }
  return false;
});



let studioSettingsWindowId=null;
async function openStudioSettings(){
 if(studioSettingsWindowId!==null){try{await chrome.windows.update(studioSettingsWindowId,{focused:true});return}catch{studioSettingsWindowId=null}}
 const existing=await chrome.tabs.query({url:chrome.runtime.getURL('studio-settings.html')});if(existing[0]){studioSettingsWindowId=existing[0].windowId;await chrome.windows.update(studioSettingsWindowId,{focused:true});return}
 const w=await chrome.windows.create({url:chrome.runtime.getURL('studio-settings.html'),type:'popup',width:570,height:790});studioSettingsWindowId=w.id;
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type==='studio-open-settings'){openStudioSettings().then(()=>reply({ok:true})).catch(e=>reply({ok:false,error:e.message}));return true}
 if(msg?.type==='studio-open-panel-tab'&&sender.url===chrome.runtime.getURL('control.html')){
   openStudioPanel(sender.tab,{tabOnly:true,active:msg.active!==false}).then(reply).catch(e=>reply({ok:false,error:e.message}));return true;
 }
 if(msg?.type==='studio-open-panel'&&sender.tab){openStudioPanel(sender.tab).then(reply).catch(e=>reply({ok:false,error:e.message}));return true}
});
