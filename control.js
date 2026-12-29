 
 
 
 
 
 
 
 
 
 
 
 
 

 
const APP_VERSION = (globalThis.chrome && chrome.runtime && chrome.runtime.getManifest && chrome.runtime.getManifest().version) || 'dev';
 
 
 
const FLOW_PROJECT_URL_RE = /^https:\/\/(?:flow\.google(?:\.com)?\/(?:u\/\d+\/)?project\/|labs\.google\/fx\/(?:[a-z]{2,3}(?:-[a-z0-9]+)?\/)?(?:u\/\d+\/)?tools\/flow\/(?:u\/\d+\/)?project\/)/i;

 
function summarizeFlowFailure(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const phrases = [
    /(?:we (?:noticed|detected) (?:some )?)?unusual activity[^.]*\.?/i,
    /this generation might violate our policies[^.]*\.?/i, /can[’']?t (?:make|create) videos? of real people[^.]*\.?/i,
    /violates? (?:our )?polic(?:y|ies)[^.]*\.?/i, /having a hard time fulfilling[^.]*\.?/i, /try a different prompt[^.]*\.?/i,
    /(?:could not|unable to) generate[^.]*\.?/i, /something went wrong[^.]*\.?/i, /(?:encountered|ran into) an error[^.]*\.?/i,
    /seem to be encountering an error[^.]*\.?/i, /can i (?:try something else for you|help you with something else)[^.]*\.?/i,
  ];
  for (const re of phrases) { const m = t.match(re); if (m) return m[0].trim().slice(0, 200); }
  return /\bfailed\b/i.test(t) ? 'generation failed' : (t.slice(0, 120) + (t.length > 120 ? '…' : ''));
}
const POLL_MS = 4000;
const BACKGROUND_WAKE_AFTER_MS = 90 * 1000;
const BACKGROUND_WAKE_INTERVAL_MS = 2 * 60 * 1000;
const MEDIA_WAKE_VISIBLE_MS = 3000;
const STORAGE_ROOT = 'faState';

const FLOW_SELECTORS = Object.freeze({
  editor: 'textarea, input[type="text"], [contenteditable="true"], [role="textbox"]',
  buttons: 'button',
  video: 'video',
  uploadInput: 'input[type="file"]',
  uploadDropTarget: '[data-testid*="drop" i], [aria-label*="drop" i], main, body',
});

const MODES = {
  'text-to-video': { label: 'Text to Video', flowMode: 'video', needsImages: false, resultKind: 'video' },
  'frame-to-video': { label: 'Frame to Video', flowMode: 'frames', needsImages: true, resultKind: 'video' },
  'ingredients-to-video': { label: 'Ingredients to Video', flowMode: 'ingredients', needsImages: true, resultKind: 'video' },
  'text-to-image': { label: 'Text to Image', flowMode: 'image', needsImages: false, resultKind: 'image' },
  'image-to-image': { label: 'Image to Image', flowMode: 'image', needsImages: true, resultKind: 'image' },
  'agent': { label: 'Agent Automation', flowMode: 'agent', needsImages: false, resultKind: 'video' },
};

function mobileOverlayDevice() {
  return typeof navigator !== 'undefined' && (!!navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
}

 
 
 
 
let mobileKeepAliveAudio = null;
function mobileRunKeepAlive(on) {
  if (!mobileOverlayDevice()) return;
  try {
    if (on && !mobileKeepAliveAudio) {
      mobileKeepAliveAudio = new Audio('data:audio/wav;base64,UklGRoQJAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YWAJAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIA=');
      const audio = mobileKeepAliveAudio;
      audio.loop = true;
      audio.play()
        .then(() => {
          if (mobileKeepAliveAudio !== audio) return;  
          log('Mobile keep-alive on: the queue keeps running while you switch tabs.');
           
          try {
            navigator.mediaSession.metadata = new MediaMetadata({title: '0xtnp Flow Studio', artist: 'Queue running · you can switch tabs'});
            navigator.mediaSession.playbackState = 'playing';
          } catch {}
        })
        .catch(() => { if (mobileKeepAliveAudio === audio) mobileKeepAliveAudio = null; });    
    } else if (!on && mobileKeepAliveAudio) {
      mobileKeepAliveAudio.pause();
      mobileKeepAliveAudio.src = '';
      mobileKeepAliveAudio = null;
      try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch {}
    }
  } catch {}
}

const FLOW_IMAGE_SHAPES = ['8:1','4:1','21:9','16:9','3:2','4:3','5:4','1:1','4:5','3:4','2:3','9:16','1:4','1:8'];
const DEFAULT_SETTINGS = Object.freeze({
  settingsSchemaVersion: 1,
  platform: 'flow',
  mode: 'text-to-video',
  concurrentPrompts: 1,
  delayMinSeconds: 1,
  delayMaxSeconds: 5,
   
  afterResultMinSeconds: 0,
  afterResultMaxSeconds: 0,
   
  flowPace: 'normal',
  imageProcessing: 'start-frame',
  autoMatchIngredientImages: true,
  imageOrder: 'custom',
  flowProjectUrl: 'https://flow.google.com/',
  flowImageModel: '',  
  flowImageShape: '',
  flowImageResolution: '',
  flowImageThinking: '',
  flowApiImages: false,  
  beastModeOffApplied: false,
  flowModel: 'Omni 1.2 Flash',  
  aspectRatio: 'portrait',
  flowDurationSeconds: 8,
  flowOutputCount: 1,
  flowParallel: 1,    
  videoResolution: 'default',
  videoGenerationResolution: '720p',
  vidsVideoModel: 'Omni',
  vidsAspectRatio: 'landscape',
  vidsResolution: '720p',
  vidsDurationSeconds: 10,
  oxlabsAspectRatio: 'portrait',
  oxlabsResolution: '720p',
  oxlabsVideoModel: 'omni',
  oxlabsHappywanDuration: 10,
  oxlabsHappywanResolution: '480p',
  oxlabsParallel: 0,            
  happywanTier: 'standard',     
  happywanAspectRatio: 'portrait',
  happywanResolution: '480p',
  happywanDuration: 10,         
  happywanParallel: 2,          
  happywanAudio: true,          
  higgsVideoModel: '',          
  higgsImageModel: '',          
  higgsVideoQuality: '',        
  museDuration: 10,
  higgsDuration: 0,             
  higgsMaxCredits: 30,          
  grokImageQuality: 'speed',    
  grokFramePosition: 'first',
  grokIntermediateSeconds: 0,
  geminiModel: '',              
  geminiThinking: '',           
  chainLastFrame: false,
  manualSheets: false,           
  sheetUpscale: 'balanced',      
  downloadSubfolder: 'Flow Automation',
  savePromptCopy: 'no',
  imageDownload: 'save',    
  renameOutputs: true,      
  referenceImageNames: false,  
  maxWaitMinutes: 15,
  maxAttempts: 3,
  retryDelaySeconds: 5,
  uploadSettleSeconds: 6,
  openTabWhileGenerating: true,
  autoWake: true,
  mobileOverlayDefaultsApplied: false,
   
   
  miniProgress: false,       
  miniProgressOffApplied: false,
});

let settings = { ...DEFAULT_SETTINGS };
let promptPage = 0, queuePage = 0;
function pagedItems(items, kind) {
  const size = kind === 'prompt' ? ($('promptCardsDisclosure')?.open ? 5 : 3) : 10;
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(kind === 'prompt' ? promptPage : queuePage, pages - 1);
  if (kind === 'prompt') promptPage = page; else queuePage = page;
  if ($(kind+'PageInfo')) $(kind+'PageInfo').textContent = `${page+1} / ${pages} · ${items.length} prompts`;
  if ($(kind+'Prev')) $(kind+'Prev').disabled = page===0;
  if ($(kind+'Next')) $(kind+'Next').disabled = page===pages-1;
  return items.slice(page*size,(page+1)*size);
}
let images = [];             
let queue = [];              
let sheetPrompts = [];       
let logs = [];
let running = false;
let queueRejectionFlashTimer = null;
let stopRequested = false;
let quotaStop = false;
 
let quotaSolo = false;
let queueStopReason = '';
let runToken = 0;
let outputDir = null;        
let outputDirName = '';
let chainedFrame = null;     
const activeRuns = new Map();  
const slotTabs = new Map();    
const preloadedProjectImages = new Map();  
const blobUrls = new Set();

 
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const P = () => self.FlowParsers;

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

 
 
 
let narrowSidePanel = false;
function renderKeepOpenHint() {
  const hint = $('keepOpenHint');
  if (!hint) return;
  hint.classList.toggle('is-running', !!running);
  hint.firstElementChild.textContent = '✦';    
  $('keepOpenText').textContent = running ? 'Keep this panel open. Closing it stops the queue.'
    : narrowSidePanel ? 'Tip: drag the left edge of this panel to make it wider. Chrome remembers the size.'
    : 'Automate Flow, ChatGPT, Gemini & Grok, or let AI Story make the video.';
}
 
async function currentRealTab() {
  try {
    const tab = await chrome.tabs.getCurrent();
    if (tab?.id == null || !Number.isInteger(tab.windowId) || tab.windowId < 0) return null;
    const tabs = await chrome.tabs.query({});
    return tabs.some(candidate => candidate.id === tab.id) ? tab : null;
  } catch { return null; }
}

async function checkPanelWidth() {
  const inTab = !!(await currentRealTab());
  const touch = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const narrow = !inTab && !touch && window.innerWidth < 540;
  if (narrow !== narrowSidePanel) { narrowSidePanel = narrow; renderKeepOpenHint(); }
}
if (typeof window !== 'undefined' && typeof chrome !== 'undefined') {
  checkPanelWidth();
  window.addEventListener('resize', () => { clearTimeout(checkPanelWidth.timer); checkPanelWidth.timer = setTimeout(checkPanelWidth, 200); });
}

function setRunState(text, cls) {
  if (typeof window !== 'undefined') window.FlowGoogleSignIn?.renderCommunitySupport?.();
  if (typeof window !== 'undefined') window.manualAccountSwitch?.render?.();
  if (typeof window !== 'undefined') window.geminiAccountSwitch?.render?.();
  if (typeof window !== 'undefined') window.vidsAccountSwitch?.render?.();
  const el = $('runState');
  if (!el) return;
  el.textContent = text;
  el.className = cls || 'status-warn';
  renderKeepOpenHint();
  try { window.FlowBuilderUI?.queueChanged(); } catch {}
  if (typeof scheduleMiniProgress === 'function') scheduleMiniProgress();
}

function log(line) {
  const stamped = `[${new Date().toLocaleTimeString()}] ${String(line)}`;
  logs.push(stamped);
  if (logs.length > 2000) logs = logs.slice(-1500);
  const el = $('log');
  if (el) {
    el.textContent += `${stamped}\n`;
    el.scrollTop = el.scrollHeight;
  }
  schedulePersist();
}

let persistTimer = null;
function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(async () => {
    persistTimer = null;
    await persistState().catch(() => {});
  }, 800);
}

async function persistState() {
   
  await chrome.storage.local.set({ [STORAGE_ROOT]: { settings } });
}

async function loadPersisted() {
  const { [STORAGE_ROOT]: saved } = await chrome.storage.local.get(STORAGE_ROOT);
  settings = sanitizeSettings(saved?.settings || {});
  if (!saved) { await persistState(); return; }
  images = []; queue = []; logs = []; sheetPrompts = []; outputDirName = '';
   
  await persistState();
}

 
const GEMINI_PANEL_MODES = ['text-to-image', 'image-to-image', 'text-to-video', 'frame-to-video', 'ingredients-to-video'];
const MUSE_PANEL_MODES = ['text-to-image', 'image-to-image', 'text-to-video', 'frame-to-video', 'ingredients-to-video'];
const VIDS_PANEL_MODES = ['text-to-video', 'frame-to-video', 'ingredients-to-video', 'text-to-image'];
const OXLABS_PANEL_MODES = ['text-to-video', 'frame-to-video', 'ingredients-to-video', 'text-to-image', 'image-to-image'];
 
 
function oxlabsModesFor(s) {
  if (!['happywan', 'happywan-prime'].includes(s.oxlabsVideoModel)) return OXLABS_PANEL_MODES;
  return OXLABS_PANEL_MODES.filter(mode => MODES[mode].resultKind === 'video');
}
const HAPPYWAN_PANEL_MODES = ['text-to-video', 'frame-to-video', 'ingredients-to-video'];
const HIGGS_PANEL_MODES = ['text-to-image', 'image-to-image', 'text-to-video', 'frame-to-video', 'ingredients-to-video'];
const GROK_PANEL_MODES = ['text-to-image', 'image-to-image', 'text-to-video', 'frame-to-video', 'ingredients-to-video'];
const normalizeGrokFramePosition = value => ['intermediate', 'last', 'loop'].includes(value) ? value : 'first';
function normalizeGrokIntermediateSeconds(value) {
  const seconds = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(seconds) && seconds >= 0 ? Math.round(Math.min(30, seconds) * 10) / 10 : 0;
}
function sanitizeSettings(source) {
  const out = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (source[key] !== undefined) out[key] = source[key];
  }
   
   
  if (mobileOverlayDevice() && !source.mobileOverlayDefaultsApplied) {
    out.miniProgress = false;
    out.mobileOverlayDefaultsApplied = true;
  }
   
  if (!source.miniProgressOffApplied) {
    out.miniProgress = false;
    out.miniProgressOffApplied = true;
  }
   
   
  if (!source.beastModeOffApplied) {
    out.flowApiImages = false;
    out.beastModeOffApplied = true;
  }
   
   
  out.openTabWhileGenerating = true;
  out.autoWake = true;
  out.miniProgress = false;
   
  if (/^https:\/\/labs\.google\/fx\/tools\/flow\/?$/i.test(String(out.flowProjectUrl || ''))) {
    out.flowProjectUrl = 'https://flow.google.com/';
  }
  out.platform = ['chatgpt', 'gemini', 'grok', 'muse', 'higgsfield', 'vids', 'oxlabs', 'happywan'].includes(out.platform) ? out.platform : 'flow';
  if(!['custom','name-asc','name-desc','newest','oldest'].includes(out.imageOrder))out.imageOrder='custom';
  if (out.platform === 'chatgpt' && !['text-to-image','image-to-image'].includes(out.mode)) out.mode = 'text-to-image';
  if (out.platform === 'gemini' && !GEMINI_PANEL_MODES.includes(out.mode)) out.mode = 'text-to-video';
  if (out.platform === 'grok' && !GROK_PANEL_MODES.includes(out.mode)) out.mode = 'text-to-video';
  if(out.platform==='vids'){if(!VIDS_PANEL_MODES.includes(out.mode))out.mode='text-to-video';out.concurrentPrompts=1;out.chainLastFrame=false;out.manualSheets=false;}
  if(out.platform==='oxlabs'){if(!OXLABS_PANEL_MODES.includes(out.mode))out.mode='text-to-video';out.chainLastFrame=false;out.manualSheets=false;}
  if(out.platform==='happywan'){if(!HAPPYWAN_PANEL_MODES.includes(out.mode))out.mode='text-to-video';out.chainLastFrame=false;out.manualSheets=false;}
  if(out.platform==='muse'){if(!MUSE_PANEL_MODES.includes(out.mode))out.mode='text-to-image';out.concurrentPrompts=1;out.chainLastFrame=false;out.manualSheets=false;}
  if(out.platform==='higgsfield'){if(!HIGGS_PANEL_MODES.includes(out.mode))out.mode='text-to-video';out.concurrentPrompts=1;out.chainLastFrame=false;out.manualSheets=false;}
  out.mode = MODES[out.mode] ? out.mode : DEFAULT_SETTINGS.mode;
  if(out.flowImageModel==='Nano Banana Pro')out.flowImageModel='Nano Banana 3';
  out.flowImageModel = ['Nano Banana 3','Nano Banana 2','Nano Banana 2 Lite'].includes(out.flowImageModel) ? out.flowImageModel : '';
  out.flowImageShape = out.flowImageShape && FLOW_IMAGE_SHAPES.includes(out.flowImageShape) ? out.flowImageShape : '';
  out.flowImageResolution = ['1k','2k'].includes(out.flowImageResolution) ? out.flowImageResolution : '';
  out.flowImageThinking = ['Low','Medium','High'].includes(out.flowImageThinking) ? out.flowImageThinking : '';
  out.flowModel = String(out.flowModel || '').trim();
  if (flowModelLeaving(out.flowModel)) out.flowModel = DEFAULT_SETTINGS.flowModel;
  if (/^veo 3\.1 lite$/i.test(out.flowModel)) out.flowModel = 'Veo 3.1 - Lite';
  if (/^veo 2\b/i.test(out.flowModel)) out.flowModel = '';
  out.flowModel = flowModelCurrent(out.flowModel);
  if (!['save', 'none'].includes(out.imageDownload)) out.imageDownload = 'save';
  out.renameOutputs = out.renameOutputs !== false;
  out.referenceImageNames = out.referenceImageNames === true;
  out.grokImageQuality = out.grokImageQuality === 'quality' ? 'quality' : 'speed';
  out.grokFramePosition = normalizeGrokFramePosition(out.grokFramePosition);
  out.grokIntermediateSeconds = normalizeGrokIntermediateSeconds(out.grokIntermediateSeconds);
  for (const k of ['higgsVideoModel', 'higgsImageModel']) out[k] = /^[a-z0-9_.-]{2,60}$/.test(String(out[k] || '')) ? String(out[k]) : '';
  out.higgsVideoQuality = ['480p', '720p', '1080p', '4K'].includes(out.higgsVideoQuality) ? out.higgsVideoQuality : '';
  out.museDuration = Math.round(clampNumber(out.museDuration, 1, 30, 10));
  out.higgsDuration = Number(out.higgsDuration) >= 1 ? clampNumber(out.higgsDuration, 1, 30, 0) : 0;
  out.higgsMaxCredits = clampNumber(out.higgsMaxCredits, 0, 1000, DEFAULT_SETTINGS.higgsMaxCredits);
  out.geminiModel = ['auto', 'flash-lite', 'flash', 'pro', 'argon'].includes(out.geminiModel) ? out.geminiModel : '';
  out.geminiThinking = ['low', 'medium', 'high'].includes(out.geminiThinking) ? out.geminiThinking : '';
  out.concurrentPrompts = clampNumber(out.concurrentPrompts, 1, 5, 1);
  out.delayMinSeconds = clampNumber(out.delayMinSeconds, 0, 3600, DEFAULT_SETTINGS.delayMinSeconds);
  out.delayMaxSeconds = clampNumber(out.delayMaxSeconds, 0, 3600, DEFAULT_SETTINGS.delayMaxSeconds);
  if (out.delayMaxSeconds < out.delayMinSeconds) out.delayMaxSeconds = out.delayMinSeconds;
  out.afterResultMinSeconds = clampNumber(out.afterResultMinSeconds, 0, 3600, 0);
  out.afterResultMaxSeconds = Math.max(out.afterResultMinSeconds, clampNumber(out.afterResultMaxSeconds, 0, 3600, 0));
  out.flowPace = ['off', 'normal', 'slow'].includes(out.flowPace) ? out.flowPace : 'normal';
  out.flowApiImages = out.flowApiImages === true;
  out.flowDurationSeconds = flowDurationChoices(out.platform, out.flowModel).includes(Number(out.flowDurationSeconds)) ? Number(out.flowDurationSeconds) : clampNumber(out.flowDurationSeconds, 4, 10, DEFAULT_SETTINGS.flowDurationSeconds);
  out.flowOutputCount = clampNumber(out.flowOutputCount, 1, 4, 1);
   
  out.flowParallel = Number(out.flowParallel) > 1 ? 2 : 1;
  out.maxWaitMinutes = clampNumber(out.maxWaitMinutes, 3, 60, DEFAULT_SETTINGS.maxWaitMinutes);
  out.maxAttempts = clampNumber(out.maxAttempts, 2, 10, DEFAULT_SETTINGS.maxAttempts);
  out.retryDelaySeconds = clampNumber(out.retryDelaySeconds, 5, 600, DEFAULT_SETTINGS.retryDelaySeconds);
  out.uploadSettleSeconds = clampNumber(out.uploadSettleSeconds, 3, 120, DEFAULT_SETTINGS.uploadSettleSeconds);
  if (!['start-frame', 'all-each', 'first-only', 'pair', 'start-end'].includes(out.imageProcessing)) out.imageProcessing = 'start-frame';
  if (!['portrait', 'landscape', 'square'].includes(out.aspectRatio)) out.aspectRatio = 'portrait';
  out.vidsVideoModel = 'Omni';
  out.vidsAspectRatio = out.vidsAspectRatio === 'portrait' ? 'portrait' : 'landscape';
  out.vidsResolution = out.vidsResolution === '1080p' ? '1080p' : '720p';
  out.vidsDurationSeconds = Math.round(clampNumber(out.vidsDurationSeconds, 3, 15, 10));
  out.oxlabsAspectRatio = ['portrait', 'landscape', 'square'].includes(out.oxlabsAspectRatio) ? out.oxlabsAspectRatio : 'portrait';
  out.oxlabsResolution = out.oxlabsResolution === '1080p' ? '1080p' : '720p';
  out.oxlabsVideoModel = ['happywan', 'happywan-prime'].includes(out.oxlabsVideoModel) ? out.oxlabsVideoModel : 'omni';
  out.oxlabsHappywanDuration = Math.round(clampNumber(out.oxlabsHappywanDuration ?? 10, 8, 45, 10));
  out.oxlabsHappywanResolution = ['720p', '1080p'].includes(out.oxlabsHappywanResolution) ? out.oxlabsHappywanResolution : '480p';
  out.oxlabsParallel = Math.round(clampNumber(out.oxlabsParallel ?? 0, 0, 14, 0));
  out.happywanTier = out.happywanTier === 'prime' ? 'prime' : 'standard';
  out.happywanAspectRatio = ['portrait', 'landscape', 'square', 'adaptive', '4:3', '3:4', '21:9'].includes(out.happywanAspectRatio) ? out.happywanAspectRatio : 'portrait';
  out.happywanResolution = ['480p', '720p', '1080p'].includes(out.happywanResolution) ? out.happywanResolution : '480p';
  out.happywanDuration = Math.round(clampNumber(out.happywanDuration ?? 10, 2, 45, 10));
  out.happywanParallel = Math.round(clampNumber(out.happywanParallel ?? 2, 1, 5, 2));
  out.happywanAudio = out.happywanAudio !== false;
  return out;
}

 
 
function flowModelCurrent(model, now = Date.now()) { const s = String(model ?? '').trim(); return now >= FLOW_RETIRE_AT && flowModelLeaving(s) ? 'Omni 1.2 Flash' : s; }
const FLOW_RETIRE_AT = Date.UTC(2026, 11, 5);
function flowModelLeaving(model) { return /^(omni\s*1\.1\b|omni\s*flash$|veo\s*3\.1\s*-?\s*(fast|quality)\b)/i.test(String(model ?? '').trim()); }
 
function flowModelIsSlider(model) { return /^omni\s*1\.2\s*flash$/i.test(String(model || "").trim()); }
 
function flowDurationChoices(platform, model) {
  if (platform === 'happywan') return Array.from({length:44}, (_,i)=>i+2);
  if (platform === 'grok') return [4, 6, 8, 10, 15];
   
  if (platform === 'oxlabs' && /^happywan(-prime)?$/.test(String(model || ''))) return Array.from({length:38}, (_,i)=>i+8);
   
   
  if ((platform || 'flow') === 'flow' && (flowModelIsSlider(model) || !String(model ?? '').trim())) return [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  return [4, 6, 8, 10];
}
function flowModelIsFixed8s(model) { return /^veo\b/i.test(String(model || '').trim()) && !/lower[\s_-]*priority/i.test(String(model || '')); }

 
function renderMode() {
  $('referenceImageNames')?.closest('.switch-row')?.classList.toggle('hidden', settings.mode !== 'text-to-image');
  const chat = settings.platform === 'chatgpt';
  const gemini = settings.platform === 'gemini';
  const grok = settings.platform === 'grok';
  const muse = settings.platform === 'muse';
  const higgs = settings.platform === 'higgsfield';
   
  const vids = settings.platform === 'vids';
  const oxlabs = settings.platform === 'oxlabs';
  const happywan = settings.platform === 'happywan';
  const notFlow = chat || gemini || grok || muse || higgs || vids || oxlabs || happywan;
  $('vidsEnginePanel')?.classList.toggle('hidden', !vids);
  $('oxlabsEnginePanel')?.classList.toggle('hidden', !oxlabs);
  $('higgsEnginePanel')?.classList.toggle('hidden', !higgs);
  $('happywanEnginePanel')?.classList.toggle('hidden', !happywan);
  $('platformSelect').value = settings.platform || 'flow';
  $('platformSelect').disabled = running;
  if(muse||higgs||vids){settings.concurrentPrompts=1;settings.chainLastFrame=false;$('concurrentPrompts').value='1';$('chainLastFrame').checked=false;}
  if(oxlabs||happywan){settings.chainLastFrame=false;$('chainLastFrame').checked=false;}
  $('concurrentPrompts').disabled=running||muse||higgs||vids;
   
  $('platformTabs').querySelectorAll('[data-platform]').forEach(button => {
    const on = button.dataset.platform === (settings.platform || 'flow');
    button.setAttribute('aria-checked', String(on));
    button.tabIndex = on ? 0 : -1;
    button.disabled = running;
  });
  $('platformNotice').textContent = chat ? 'Images · one shared chat · sign in first'
    : gemini ? 'Images & video · new chat per prompt · sign in first'
    : grok ? 'Images & video · new page per prompt · sign in first' : muse ? 'Images & video · one at a time · sign in first' : higgs ? 'Images & video · one at a time · sign in first' : vids ? 'Omni video and Vids images · one at a time' : oxlabs ? 'Cloud video & images · no Google tab · parallel API' : happywan ? 'HappyWan API · 2–45s video with native audio · no browser tab' : 'Images & video · sign in first';
  $('backgroundModeBtn').hidden = oxlabs || happywan;    
  if (typeof window.OxLiveBoardSyncSpeedCards === 'function') window.OxLiveBoardSyncSpeedCards();
  if (typeof window.updateHappyWanCostHint === 'function') window.updateHappyWanCostHint();
  if (typeof renderBackgroundTargetText === 'function') renderBackgroundTargetText();
  $('promptModesHeading').textContent = chat ? 'References per Prompt' : gemini || grok || muse || higgs || vids || oxlabs || happywan ? 'Images per Prompt' : 'Video Mode per Prompt';
  const flowImageMode = !notFlow && ['text-to-image','image-to-image'].includes(settings.mode);
  $('flowImageModel')?.closest('.field')?.classList.toggle('hidden',!flowImageMode);
  $('flowImageShape')?.closest('.field')?.classList.toggle('hidden',!flowImageMode);
  $('flowImageResolution')?.closest('.field')?.classList.toggle('hidden',!flowImageMode || !['','Nano Banana 3'].includes(settings.flowImageModel));
  $('flowImageThinking')?.closest('.field')?.classList.toggle('hidden',!flowImageMode || !['Nano Banana 3','Nano Banana 2'].includes(settings.flowImageModel));
  $('flowModel')?.closest('.field')?.classList.toggle('hidden',notFlow || ['text-to-image','image-to-image'].includes(settings.mode));
  if($('maxSpeedControl')) $('maxSpeedControl').hidden = notFlow;
  if($('flowParallel')) $('flowParallel').disabled = running || Boolean(settings.chainLastFrame && settings.mode === 'frame-to-video');
  for (const id of ['flowOutputCount']) $(id)?.closest('.field')?.classList.toggle('hidden',notFlow);
  for(const card of document.querySelectorAll('.prompt-config')) { const select=card.querySelector('select'); if(select)select.hidden=notFlow; }
  const platformModes = chat ? ['text-to-image','image-to-image'] : gemini ? GEMINI_PANEL_MODES : grok ? GROK_PANEL_MODES : muse ? MUSE_PANEL_MODES : higgs ? HIGGS_PANEL_MODES : vids ? VIDS_PANEL_MODES : oxlabs ? [...oxlabsModesFor(settings), settings.mode] : happywan ? HAPPYWAN_PANEL_MODES : null;
  document.querySelectorAll('.mode-btn').forEach(btn=>{btn.hidden=!!platformModes&&!platformModes.includes(btn.dataset.mode);btn.classList.toggle('hidden',btn.hidden);});
   
  const modeOrder = gemini || grok || muse || higgs ? [...GEMINI_PANEL_MODES, 'agent'] : ['text-to-video','frame-to-video','ingredients-to-video','text-to-image','image-to-image','agent'];
  const modeButtons = [...document.querySelectorAll('.mode-btn')];
  if (modeButtons.length && modeButtons.map(b => b.dataset.mode).join() !== modeOrder.filter(m => modeButtons.some(b => b.dataset.mode === m)).join()) {
    for (const mode of modeOrder) { const btn = modeButtons.find(b => b.dataset.mode === mode); if (btn) btn.parentElement.appendChild(btn); }
  }

  for (const id of ['imageProcessingControls','imageProcessingHint']) {
    $(id).hidden = settings.mode !== 'frame-to-video' && !((vids || oxlabs || happywan) && settings.mode === 'ingredients-to-video');
    $(id).classList.toggle('hidden', $(id).hidden);
  }
   
  const endFrameOption = document.querySelector('#imageProcessing option[value="start-end"]');
  const endFramesHere = ((settings.platform || 'flow') === 'flow' || happywan) && settings.mode === 'frame-to-video';
  if (endFrameOption) { endFrameOption.hidden = !endFramesHere; endFrameOption.disabled = !endFramesHere; }
  if (!endFramesHere && settings.imageProcessing === 'start-end' && settings.mode === 'frame-to-video') { settings.imageProcessing = 'start-frame'; $('imageProcessing').value = 'start-frame'; }
  $('imagesCard').classList.toggle('hidden', !MODES[settings.mode].needsImages);
  for(const id of ['imageOrder','imageOrderHint'])if($(id))$(id).hidden=!imageOrderApplies();
  $('ingredientMatchingCard').classList.toggle('hidden', !['ingredients-to-video', 'image-to-image'].includes(settings.mode));
  $('chainFrameRow').classList.toggle('hidden', gemini || grok || muse || higgs || vids || oxlabs || happywan || settings.mode !== 'frame-to-video' || settings.concurrentPrompts !== 1);
  $('manualSheetsRow')?.classList.toggle('hidden', !['chatgpt', 'flow'].includes(settings.platform || 'flow') || !['text-to-image', 'image-to-image'].includes(settings.mode));
  const videoMode = MODES[settings.mode].resultKind === 'video';
  $('aspectRatio')?.closest('.field').classList.toggle('hidden', vids || oxlabs || happywan);
  for (const id of ['vidsVideoModel', 'vidsAspectRatio', 'vidsResolution', 'vidsDurationSeconds']) {
    $(id)?.closest('.field').classList.toggle('hidden', !vids || !videoMode);
  }
  for (const id of ['oxlabsAspectRatio', 'oxlabsParallel']) {
    $(id)?.closest('.field').classList.toggle('hidden', !oxlabs);
  }
  const labsVideo = oxlabs && videoMode;
  const labsPaid = ['happywan','happywan-prime'].includes(settings.oxlabsVideoModel);
  for (const suffix of ['', 'Quick']) {
    $('oxlabsVideoModel'+suffix)?.closest('.field').classList.toggle('hidden', !labsVideo);
    $('oxlabsResolution'+suffix)?.closest('.field').classList.toggle('hidden', !labsVideo || labsPaid);
    for (const id of ['oxlabsHappywanResolution','oxlabsHappywanDuration']) {
      $(id+suffix)?.closest('.field').classList.toggle('hidden', !labsVideo || !labsPaid);
    }
  }
  $('oxlabsModelNote')?.classList.toggle('hidden', !labsVideo);
  globalThis.OxLabsEngine?.paintRates?.();
  globalThis.window?.OxLabsEngine?.syncParallelDropdownLabels?.();
  for (const id of ['happywanTier', 'happywanAspectRatio', 'happywanResolution', 'happywanDuration', 'happywanParallel', 'happywanAudio']) {
    $(id)?.closest('.field').classList.toggle('hidden', !happywan);
  }
  for (const id of ['flowDurationSeconds', 'videoResolution', 'videoGenerationResolution']) $(id).closest('.field').classList.toggle('hidden', !videoMode || gemini || muse || higgs || vids || oxlabs || happywan);
  $('museDuration')?.closest('.field').classList.toggle('hidden', !muse || !videoMode);
  for (const id of ['higgsVideoModel', 'higgsVideoModelQuick', 'higgsVideoQuality', 'higgsVideoQualityQuick', 'higgsDuration']) if ($(id)) $(id).closest('.field').classList.toggle('hidden', !higgs || !videoMode);
  for (const id of ['higgsImageModel', 'higgsImageModelQuick']) if ($(id)) $(id).closest('.field').classList.toggle('hidden', !higgs || videoMode);
  if ($('higgsMaxCredits')) $('higgsMaxCredits').closest('.field').classList.toggle('hidden', !higgs);
   
  if ($('grokImageQuality')) $('grokImageQuality').closest('.field').classList.toggle('hidden', !grok || videoMode);
  $('grokFramePosition')?.closest('.field').classList.toggle('hidden', !grok || settings.mode !== 'frame-to-video');
  $('grokIntermediateSeconds')?.closest('.field').classList.toggle('hidden', !grok || settings.mode !== 'frame-to-video' || settings.grokFramePosition !== 'intermediate');
  for (const id of ['geminiModel', 'geminiThinking']) if ($(id)) $(id).closest('.field').classList.toggle('hidden', !gemini);
  if ($('engineSettingsHeading')) $('engineSettingsHeading').textContent = chat ? 'ChatGPT' : gemini ? 'Gemini' : grok ? 'Grok' : muse ? 'Muse' : higgs ? 'Higgsfield' : vids ? 'Google Vids' : oxlabs ? '0xLabs Cloud' : happywan ? 'HappyWan' : 'Flow';
   
  const veoLocked = !notFlow && flowModelIsFixed8s(settings.flowModel);
  const lowerPriority = !notFlow && /lower[\s_-]*priority/i.test(settings.flowModel);
  const durationChoices = flowDurationChoices(settings.platform, settings.flowModel);
   
  for (const option of $('flowDurationSeconds').options) option.textContent = `${option.value}s${!notFlow && Number(option.value) > 10 ? ' · 2× credits after 10s' : ''}`;
  for (const option of $('flowDurationSeconds').options) { const offered=durationChoices.includes(Number(option.value)); option.hidden=!offered; option.disabled=!offered||(veoLocked&&option.value!=='8')||(lowerPriority&&!['4','6','8'].includes(option.value)); }
   
  if(!durationChoices.includes(Number(settings.flowDurationSeconds))){settings.flowDurationSeconds=8;$('flowDurationSeconds').value='8';}
  if (veoLocked && settings.flowDurationSeconds !== 8) { settings.flowDurationSeconds = 8; $('flowDurationSeconds').value = '8'; }
  if (lowerPriority && ![4,6,8].includes(Number(settings.flowDurationSeconds))) {settings.flowDurationSeconds=8;$('flowDurationSeconds').value='8';}
  if ($('flowDurationHint')) { $('flowDurationHint').hidden = !(veoLocked||lowerPriority); $('flowDurationHint').textContent=lowerPriority?'Lower Priority: 4s, 6s or 8s only.':'Veo is always 8s. Use Omni 1.2 Flash for other lengths.'; }
   
  const gen480 = $('videoGenerationResolution').querySelector('option[value="480p"]'); if (gen480) { gen480.hidden = !grok; gen480.disabled = !grok; }
  if (!grok && $('videoGenerationResolution').value === '480p') { $('videoGenerationResolution').value = '720p'; settings.videoGenerationResolution = '720p'; }
   
  const genDefault = $('videoGenerationResolution').querySelector('option[value="default"]'); if (genDefault) genDefault.textContent = notFlow ? 'Default' : 'Flow default';
  if ($('genResHint')) $('genResHint').textContent = grok ? 'Free Grok makes 480p, paid Grok 720p. Choose 720p below to upscale.' : 'Choose 1080p below to upscale on download. 360p is a cheap draft (about 1/3 of the credits).';
   
  $('flowPace')?.closest('.field')?.classList.toggle('hidden', notFlow);
  if ($('flowApiControl')) $('flowApiControl').hidden = notFlow || !['text-to-image', 'image-to-image', 'frame-to-video', 'ingredients-to-video'].includes(settings.mode);
   
   
  const no360 = notFlow || !(flowModelIsSlider(settings.flowModel) || !String(settings.flowModel || '').trim());
  const gen360 = $('videoGenerationResolution').querySelector('option[value="360p"]'); if (gen360) { gen360.hidden = no360; gen360.disabled = no360; }
  if (no360 && $('videoGenerationResolution').value === '360p') { $('videoGenerationResolution').value = '720p'; settings.videoGenerationResolution = '720p'; }
   
  const draft = !no360 && $('videoGenerationResolution').value === '360p';
  const dl360 = $('videoResolution').querySelector('option[value="360p"]'); if (dl360) { dl360.hidden = !draft; dl360.disabled = !draft; }
  const dl720 = $('videoResolution').querySelector('option[value="720p"]'); if (dl720) dl720.textContent = draft ? '720p upscaled' : '720p';
  if (!draft && $('videoResolution').value === '360p') { $('videoResolution').value = 'default'; settings.videoResolution = 'default'; }
  const dlLabel = $('videoResolution').closest('.field').querySelector('label'); if (dlLabel) dlLabel.textContent = grok ? 'Video download quality' : 'Video download resolution';
   
   
  for (const id of ['videoResolution', 'imageDownload']) { const note = $(id)?.closest('.field')?.querySelector('.muted'); if (note) note.hidden = $(id).value !== 'none'; }
  $('uploadSettleSeconds').closest('.field').classList.toggle('hidden', !MODES[settings.mode].needsImages);
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.mode === settings.mode));
  });
}

const IMAGE_PROCESSING_HINTS = {
  'start-frame': 'Prompt 1 uses image 1, prompt 2 uses image 2, wrapping back around. Exactly 1 image per prompt.',
  'all-each': 'Every prompt receives every uploaded image.',
  'first-only': 'All prompts use the first uploaded image.',
  'pair': 'Prompt N uses image N. Prompts beyond the image count run without images.',
  'start-end': 'Prompt 1 uses images 1 (start) + 2 (end), prompt 2 uses images 3 + 4, and so on. Needs Beast mode (Beta) and Omni 1.2 Flash, 3-10 s.',
};

 
 
 
function imageOrderApplies(mode = settings.mode) { return mode === 'frame-to-video' || mode === 'ingredients-to-video'; }
let draggedImageIndex = null;
function changeImagePosition(from,to) {
  if(running || (typeof projectImportBusy!=='undefined' && projectImportBusy))return;
  if(!self.FlowImageOrder.move(images,from,to))return;
  settings.imageOrder='custom';renderImages();schedulePersist();
}
function renderImages() {
  const wrap = $('thumbs');
  if (!wrap) return;
  if(imageOrderApplies())self.FlowImageOrder.sort(images,settings.imageOrder);
  if($('imageOrder'))$('imageOrder').value=settings.imageOrder;
  if ($('imageOrderHint')) {
    const hint = $('imageOrderHint');
    hint.hidden = settings.mode === 'ingredients-to-video';
    hint.textContent = hint.hidden ? '' : settings.imageOrder === 'custom'
      ? 'Drag images or use the arrows to set their order. Frame selection follows this sequence.'
      : 'Frame selection follows this sequence. Move an image to switch to Custom Order.';
  }
  wrap.textContent = '';
  images.forEach((img, idx) => {
    const cell = document.createElement('div');
    cell.className = 'thumb';
    const el = document.createElement('img');
    el.src = img.dataUrl;
    el.alt = img.name;
    el.draggable=false;
    if(imageOrderApplies()) {
      cell.classList.add('is-orderable');cell.draggable=!running;cell.setAttribute('aria-label',`Image ${idx+1}: ${img.name}`);
      const position=document.createElement('span');position.className='order-position';position.textContent=String(idx+1);
      const moves=document.createElement('div');moves.className='order-controls';
      for(const [offset,label] of [[-1,'←'],[1,'→']]) {
        const button=document.createElement('button');button.type='button';button.className='order-move';button.textContent=label;
        button.title=`Move ${img.name} ${offset<0?'earlier':'later'}`;button.setAttribute('aria-label',button.title);
        button.disabled=running || idx+offset<0 || idx+offset>=images.length;
        button.dataset.orderBoundary=String(idx+offset<0 || idx+offset>=images.length);
        button.addEventListener('click',()=>changeImagePosition(idx,idx+offset));moves.append(button);
      }
      cell.append(position,moves);
      cell.addEventListener('dragstart',e=>{if(running){e.preventDefault();return;}draggedImageIndex=idx;e.dataTransfer.setData('application/x-flow-studio-image-order',String(idx));e.dataTransfer.effectAllowed='move';});
      cell.addEventListener('dragover',e=>{if(running||draggedImageIndex===null)return;e.preventDefault();cell.classList.add('order-target');e.dataTransfer.dropEffect='move';});
      cell.addEventListener('dragleave',()=>cell.classList.remove('order-target'));
      cell.addEventListener('drop',e=>{if(running||draggedImageIndex===null)return;e.preventDefault();const from=draggedImageIndex;draggedImageIndex=null;changeImagePosition(from,idx);});
      cell.addEventListener('dragend',()=>{draggedImageIndex=null;for(const node of wrap.querySelectorAll('.order-target'))node.classList.remove('order-target');});
    }
    const rm = document.createElement('button');
    rm.className = 'rm';
    rm.type = 'button';
    rm.textContent = '\u00d7';
    rm.title = 'Remove image';
    rm.addEventListener('click', () => {
      if (running) return;
      images.splice(idx, 1);
      renderImages();
      schedulePersist();
    });
    const nm = document.createElement('div');
    nm.className = 'nm';
    nm.textContent = img.name;
    cell.append(el, rm, nm);
    wrap.append(cell);
  });
  $('imageCount').textContent = `${images.length} uploaded`;
  $('imageProcessingHint').textContent = IMAGE_PROCESSING_HINTS[settings.imageProcessing] || '';
  renderPromptModes();
}

function renderPromptModes() {
  if ($('promptCardsTotal')) $('promptCardsTotal').textContent = `${queue.length} ${queue.length === 1 ? 'prompt' : 'prompts'}`;
  const wrap = $('promptModes');
  if (!wrap) return;
  wrap.textContent = '';
  if (!queue.length) { wrap.textContent = 'Type a prompt to see duration controls and image previews.'; return; }
  pagedItems(queue, 'prompt').forEach((item, index) => {
    const card = document.createElement('div'); card.className = 'prompt-config';
    const select = document.createElement('select'); select.setAttribute('aria-label', `Video mode for prompt ${item.index}`);
     
    ['default', '4', '6', '8', '10', '4-concat', '6-concat'].forEach(value => {
      const option = document.createElement('option'); option.value = value;
      option.textContent = value === 'default' ? `Default (${settings.flowDurationSeconds}s)` : value.replace('-concat', 's Concat') + (value.includes('-') ? '' : 's');
      select.append(option);
    });
    select.hidden = settings.platform !== 'flow'||Boolean(item.dramaVideo); select.value = item.videoMode || 'default'; select.disabled = running || item.status === 'done';
    select.addEventListener('change', () => { item.videoMode = select.value; schedulePersist(); });
    const info = document.createElement('div');
    const title = document.createElement('strong'); title.textContent = `${item.index}. Prompt ${item.index}`;
    if(item.dramaVideo)title.textContent=item.dramaStem+' · '+item.dramaVideo.clip+'s';
    const subtitle = document.createElement('div'); subtitle.className = 'muted'; subtitle.textContent = `${item.text.length} characters`;
    info.append(title, subtitle); card.append(select, info);
    if ((settings.mode === 'ingredients-to-video' || settings.mode === 'image-to-image') && settings.autoMatchIngredientImages !== false) {
      const missing = P().missingImageMentions(item.text, images.map(image => image.name));
      if (missing.length) {
        const warning = document.createElement('div'); warning.className = 'status-bad'; warning.textContent = `Missing uploaded images: ${missing.map(name => '@' + name).join(', ')}`;
        info.append(warning);
      }
    }
    const previews = document.createElement('div'); previews.className = 'thumbs';
    const selectedImages = imagesForItem({...item, groupMemberIds: null}, true);
    for (const image of selectedImages) {
      const thumb = document.createElement('div'); thumb.className = 'thumb';
      const img = document.createElement('img'); img.src = image.dataUrl; img.alt = image.name;
      const name = document.createElement('div'); name.className = 'nm'; name.textContent = image.name; thumb.title = image.name;
      thumb.append(img, name); previews.append(thumb);
    }
    card.append(previews); wrap.append(card);
  });
}

 
 
function planQueueGroups(items) {
  const labs = settings.platform === 'oxlabs', labsPaid = labs && ['happywan', 'happywan-prime'].includes(settings.oxlabsVideoModel);
  return planPromptGroups(items, labsPaid ? settings.oxlabsHappywanDuration : settings.flowDurationSeconds, settings.platform, labs ? settings.oxlabsVideoModel : settings.flowModel);
}

function planPromptGroups(items, defaultDuration, platform='flow', model=undefined) {
  const groups = [];
  for (let i = 0; i < items.length; i++) {
    if (items[i].status === 'done' || items[i].status === 'skipped') continue;
    const members = [items[i]];
    while (String(members[members.length - 1].videoMode || '').endsWith('-concat')) {
      const next = items[++i];
      if (!next || next.status === 'done' || next.status === 'skipped') throw new Error('Concat requires a following unfinished prompt.');
      members.push(next);
    }
     
     
     
    const labsPaid = platform === 'oxlabs' && /^happywan/.test(String(model || ''));
    const own = item => platform !== 'oxlabs' ? Number.parseInt(item.videoMode, 10) : labsPaid && /^\d+s$/.test(String(item.videoMode || '')) ? Number.parseInt(item.videoMode, 10) : NaN;
    const durations = members.map(item => (labsPaid && item.dramaVideo?.clip) || own(item) || defaultDuration);
    const duration = durations.reduce((a, b) => a + b, 0);
     
     
    const single = members.length === 1 && typeof flowDurationChoices === 'function' && flowDurationChoices(platform, model).includes(duration);
    if (!single && members.length === 1 && !(platform==='grok'&&duration===15) && (platform === 'oxlabs' || ![4, 6, 8, 10].includes(duration))) throw new Error(`Prompt ${members[0].index}: ${duration}s is unsupported on ${platform === 'oxlabs' ? (/^happywan/.test(String(model || '')) ? '0xLabs HappyWan (8-45 s)' : '0xLabs Omni (4, 6, 8 or 10 s)') : 'this model'}. ${platform === 'oxlabs' ? 'Paste the prompt again to use the 0xLabs Length, or switch Engine to HappyWan.' : 'Set the prompt to Default or choose another length.'}`);
    if (!single && ![4, 6, 8, 10].includes(duration)&&!(platform==='grok'&&members.length===1&&duration===15)) throw new Error(`Prompt ${members[0].index}: combined duration ${duration}s is unsupported. Use 4s + 4s, 4s + 6s, or 6s + 4s.`);
    let offset = 0;
    const text = members.length === 1 ? members[0].text : 'Create one continuous video with these timed scenes:\n' + members.map((item, j) => {
      const start = offset; offset += durations[j]; return `[${start}s–${offset}s] ${item.text}`;
    }).join('\n');
    groups.push({members, duration, text});
  }
  return groups;
}

let storyFolders;
function downloadFolder(item = null) {
  return storyFolders.downloadFolderPath(settings.downloadSubfolder,item?.builderFolder);
}

let queueRetryTimer = null;
function queueRetryPresentation(item, now = Date.now()) {
  if (item.status !== 'pending' || !Number.isFinite(item.retryAt)) return null;
  const repaired = /^Repair \d+\/\d+ validated/.test(item.detail || '');
  if (!running || stopRequested) return repaired ? {waiting:false,badge:'Paused',detail:'Repair complete · Queue paused. Press Start to continue.'} : null;
  const seconds = Math.max(0, Math.ceil((item.retryAt - now) / 1000));
  return {waiting:true,badge:seconds ? `Starting in ${seconds}s` : 'Starting again',
    detail:(repaired ? `Repair ${item.repairCount} complete · ` : '') + (seconds
      ? `Generation resumes automatically in ${seconds}s.` : 'Generation resumes automatically shortly.')};
}
function updateQueueRetryCountdowns() {
  const body = $('queueBody');
  for (const el of body?.querySelectorAll('[data-retry-id]') || []) {
    const item = queue.find(p => p.id === el.dataset.retryId), view = item && queueRetryPresentation(item);
    if (view) el.textContent = el.dataset.retryPart === 'badge' ? view.badge : [item.attempts ? `attempt ${item.attempts}` : '', item.imageName ? `image: ${item.imageName}` : '', view.detail].filter(Boolean).join(' · ');
  }
}
function flashQueueRejection() {
  const card = $('queueCard');
  if (!card || !running || stopRequested) return;
  if (queueRejectionFlashTimer) clearTimeout(queueRejectionFlashTimer);
  card.classList.remove('is-rejection-flash');
  void card.offsetWidth;
  card.classList.add('is-rejection-flash');
  queueRejectionFlashTimer = setTimeout(() => {
    card.classList.remove('is-rejection-flash');
    queueRejectionFlashTimer = null;
  }, 1350);
}
 
 
 
function requeueItem(item) {
  item.status = 'pending';
  item.attempts = 0;
  item.technicalFailures = 0;
  item.retryAt = null;
  item.detail = 'requeued';
  item.refusedText = null; item.refusedUnchanged = false;
  if (item.vidsRejected) item.vidsRejected = false;
  globalThis.QueueReasons?.setQueueReason(item, 'requeued');
}
function queueRunButtonLabel(isRunning, items) {
  if (isRunning) {
    const repairing = items.some(item => item.status === 'running' &&
      (item._repairLightActive || /^(repairing\b|repair round\b)/i.test(String(item.detail || ''))));
    return repairing ? 'Repairing…' : 'Generating…';
  }
  return items.some(item => item.status === 'pending' && item.attempts > 0)
    ? '▶ Resume generation' : '▶ Start generation';
}

function renderQueue() {
   
  try { window.flowBuddy?.queueChanged(); } catch {}
  try { window.FlowBuilderUI?.queueChanged(); } catch {}
   
  try { globalThis.FlowApi?.syncBoard?.(queue); } catch {}
  try { window.OxLiveBoard?.schedulePublish?.(); } catch {}
  try { globalThis.OxLabsEngine?.paintRates?.(); } catch {}
  if (typeof renderManualSheetAllowance === 'function') renderManualSheetAllowance();
  if (typeof scheduleMiniProgress === 'function') scheduleMiniProgress();
  if (stopRequested && queueRejectionFlashTimer) {
    clearTimeout(queueRejectionFlashTimer);
    queueRejectionFlashTimer = null;
    $('queueCard')?.classList.remove('is-rejection-flash');
  }
  $('queueCard')?.classList.toggle('is-neon-active', running && !stopRequested);
  const importing = typeof projectImportBusy !== 'undefined' && projectImportBusy;
  if($('dramaImport')&&!queue.some(q=>q.dramaStem))$('dramaImport').hidden=true;
  for(const button of document.querySelectorAll?.('#thumbs .order-move') || [])button.disabled=running || importing || button.dataset.orderBoundary==='true';
  for (const id of ['loadProjectBtn', 'clearProjectBtn','checkDramaBtn']) {
    if ($(id)) $(id).disabled = running || importing;
  }
  for (const el of document.querySelectorAll?.('.mode-btn, #controlTabPanel input, #controlTabPanel select, #controlTabPanel textarea, #settingsTabPanel input, #settingsTabPanel select, #saveSettingsBtn, #resetSettingsBtn, #clearImagesBtn, #uploadTxtBtn, #uploadSheetBtn, #thumbs .rm') || []) {
    if (el.id !== 'queueFilter') el.disabled = running || importing || (el.id === 'concurrentPrompts' && ['muse', 'higgsfield', 'vids'].includes(settings.platform));
  }
  const body = $('queueBody');
  if (!body) return;
  const previousProgress = new Map();
  for (const track of body.querySelectorAll('[data-progress-id]')) {
    const fill=track.querySelector('.flow-progress-fill');
    const width=track.getBoundingClientRect().width;
    if(fill && width>0 && !track.classList.contains('is-waiting')) previousProgress.set(track.dataset.progressId,Math.min(100,fill.getBoundingClientRect().width/width*100));
  }
  body.textContent = '';
  const counts = { pending: 0, running: 0, done: 0, error: 0, skipped: 0 };
  for (const item of queue) {
    if (counts[item.status] === undefined) counts[item.status] = 0;
    counts[item.status] += 1;
  }
  const total = queue.length;
  const resuming = queue.filter(item => queueRetryPresentation(item)?.waiting).length;
  const finished = counts.done + counts.error + counts.skipped;
  const pct = total ? Math.round((finished / total) * 100) : 0;
  $('progressBar').style.width = `${pct}%`;
  $('progressText').textContent = `${pct}%`;
  $('queueStatus').textContent = total
    ? `${counts.done} done \u00b7 ${counts.running} running${resuming ? ` \u00b7 ${resuming} resuming automatically` : ''} \u00b7 ${counts.pending - resuming} pending \u00b7 ${counts.error} error${counts.skipped ? ` \u00b7 ${counts.skipped} skipped` : ''}`
    : 'No queue';
   
  const sheetCount = queue.filter(item => item.manualSheetIds?.length).length;
  $('visibleCount').textContent = total ? `${total} prompt(s)${sheetCount ? ` · ${sheetCount} storyboard sheet${sheetCount > 1 ? 's' : ''}` : ''}` : '';
  const retryableErrors = counts.error - queue.filter(item => item.status === 'error' && item.vidsRejected).length;
  $('retryErrorsBtn').disabled = running || retryableErrors === 0;
  $('startBtn').disabled = running || total === 0;
  $('startBtn').textContent = queueRunButtonLabel(running, queue);
  $('stopBtn').textContent = '■ Stop';
  $('retryErrorsBtn').textContent = `↻ Retry failed (${retryableErrors})`;
  if ($('runCard')) $('runCard').dataset.running = String(running);
  $('stopBtn').disabled = !running;
  $('promptText').disabled = running;
  renderPromptModes();
  $('queueGroupSummary').textContent = ` · ${counts.done}/${total} complete · ${counts.running + resuming} active${resuming ? ` (${resuming} resuming automatically)` : ''}`;
  clearInterval(queueRetryTimer); queueRetryTimer = null;
  if (resuming) queueRetryTimer = setInterval(updateQueueRetryCountdowns, 1000);
  if (!total) {
    const empty = document.createElement('div'); empty.className = 'empty-state';
    empty.textContent = 'Your next creation starts here. Type a prompt above to build your queue.';
    body.append(empty);
  }

  for (const item of pagedItems(queue.filter(item => !$('queueFilter') || $('queueFilter').value === 'all' || item.status === $('queueFilter').value || ($('queueFilter').value === 'running' && queueRetryPresentation(item)?.waiting)), 'queue')) {
    const retryView = queueRetryPresentation(item);
    const tr = document.createElement('div'); tr.className = `queue-item ${item.status === 'running' || retryView?.waiting ? 'is-running' : ''}`;
    const tdNum = document.createElement('strong');
    tdNum.textContent = `Prompt ${item.index}`;
    const tdStatus = document.createElement('div');
    const badge = document.createElement('span');
    const needsHumanRepair = item.status === 'error' && /repair limit reached|needs prompt edit|manual revision required/i.test(item.detail || '');
    badge.className = `badge b-${needsHumanRepair ? 'human-repair' : retryView?.waiting ? 'running' : item.status}`;
    badge.textContent = item.status === 'error' && item.vidsRejected ? 'Rejected by Vids'
      : needsHumanRepair ? 'Needs human repair' : retryView?.badge || item.status;
    if (retryView) { badge.dataset.retryId = item.id; badge.dataset.retryPart = 'badge'; }
    tdStatus.append(badge);
    const tdPrompt = document.createElement('div'); tdPrompt.className = 'queue-prompt';
    const detail = document.createElement('div');
    detail.className = item.status === 'done' && item.outputName ? 'queue-output-name' : 'muted';
    if (detail.className === 'muted') detail.style.fontSize = '10px';
    if (retryView) { detail.dataset.retryId = item.id; detail.dataset.retryPart = 'detail'; }
    detail.textContent = item.status === 'done' && item.outputName ? item.outputName : [
      item.attempts ? `attempt ${item.attempts}` : '',
      item.imageName ? `image: ${item.imageName}` : '',
      retryView?.detail || item.detail || '',
    ].filter(Boolean).join(' \u00b7 ');
    tdPrompt.append(detail);
    if (item.status === 'running' || item.status === 'done') {
      const progressWrap = document.createElement('div'); progressWrap.className = 'item-progress';
      const progress = document.createElement('div'); progress.className = 'flow-progress-track'; progress.dataset.progressId = item.id;
      progress.setAttribute('role', 'progressbar'); progress.setAttribute('aria-label', `Prompt ${item.index} progress`);
      progress.setAttribute('aria-valuemin', '0'); progress.setAttribute('aria-valuemax', '100');
      const saving = item.status === 'running' && (item.downloadStarted || /^downloading|^saving output/i.test(item.detail || ''));
      if (saving && item.platform !== 'chatgpt') progress.classList.add('is-saving');
      const chatProgress = item.platform === 'chatgpt';
      if(chatProgress && item.status==='running') progress.classList.add('is-chatgpt-running');
      const percent = item.status === 'done' ? 100 : chatProgress ? Math.min(99,item.progressPercent || 0) : saving ? null : item.progressPercent;
      const fill = document.createElement('div'); fill.className = 'flow-progress-fill';
      if (Number.isFinite(percent)) {
        const value = Math.min(100, Math.max(0, Math.round(percent)));
        fill.style.width = `${value}%`; progress.setAttribute('aria-valuenow', String(value));
        const previous = previousProgress.get(item.id);
        if (fill.animate && Number.isFinite(previous) && Math.abs(previous-value)>.1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          fill.animate([{width:previous+'%'},{width:value+'%'}],{duration:1400,easing:'cubic-bezier(.22,.61,.36,1)',fill:'none'});
        }
      } else {
        progress.classList.add('is-waiting'); progress.setAttribute('aria-valuetext', 'Waiting for Flow progress');
      }
      if (item.status === 'done') progress.classList.add('is-complete');
      progress.append(fill);
      const label = document.createElement('span'); label.className = 'flow-progress-label'; label.textContent = item.status === 'done' ? (chatProgress ? '100% ✓ Saved' : '✓ Saved') : saving && !chatProgress ? '↓ Saving' : Number.isFinite(percent) ? `${Math.min(100, Math.max(0, Math.round(percent)))}%` : 'Loading';
      progressWrap.append(progress, label); tdPrompt.append(progressWrap);
    }
    const tdActions = document.createElement('div'); tdActions.className = 'queue-actions';
    if ((item.status === 'error' || item.status === 'skipped') && !item.groupParent) {
      const retry = document.createElement('button');
      retry.className = 'small';
      retry.type = 'button';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => {
        requeueItem(item);
        renderQueue();
        schedulePersist();
      });
      tdActions.append(retry);
      if (item.higgsUnconfirmed) {
        const again = document.createElement('button');
        again.className = 'small';
        again.type = 'button';
        again.textContent = 'Send again';
        again.disabled = running;
        again.addEventListener('click', async () => {
          if (!await higgsSendAgain(item)) return;
          requeueItem(item);
          renderQueue();
          schedulePersist();
        });
        tdActions.append(again);
      }
    }
    if (item.status === 'pending') {
      const skip = document.createElement('button');
      skip.className = 'small ghost';
      skip.type = 'button';
      skip.textContent = 'Skip';
      skip.addEventListener('click', () => {
        item.status = 'skipped';
        item.detail = 'skipped by user';
        renderQueue();
        schedulePersist();
      });
      tdActions.append(skip);
    }
    tr.append(tdNum, tdStatus, tdPrompt, tdActions);
    body.append(tr);
  }
}

function renderLogs() {
  const el = $('log');
  if (!el) return;
  el.textContent = logs.length ? `${logs.join('\n')}\n` : '';
  el.scrollTop = el.scrollHeight;
}

 
 
function syncHiggsQuality() {
  for (const id of ['higgsVideoQuality', 'higgsVideoQualityQuick']) if ($(id)) {
    if (typeof higgsFillQualities === 'function') settings.higgsVideoQuality = higgsFillQualities($(id), settings.higgsVideoModel, settings.higgsVideoQuality);
    else $(id).value = settings.higgsVideoQuality || '';
  }
}
function loadSettingsIntoForm() {
  $('concurrentPrompts').value = String(settings.concurrentPrompts);
  $('delayMin').value = String(settings.delayMinSeconds);
  $('delayMax').value = String(settings.delayMaxSeconds);
  $('imageProcessing').value = settings.imageProcessing;
   
  if (settings.flowModel && ![...$('flowModel').options].some(option => option.value === settings.flowModel)) $('flowModel').append(new Option(settings.flowModel, settings.flowModel));
  $('flowModel').value = settings.flowModel;
  for(const id of ['flowImageModel','flowImageShape','flowImageResolution','flowImageThinking']) if($(id)) $(id).value = settings[id] || '';
  $('aspectRatio').value = settings.aspectRatio;
  for (const id of ['vidsVideoModel', 'vidsAspectRatio', 'vidsResolution', 'vidsDurationSeconds', 'oxlabsAspectRatio', 'oxlabsResolution', 'oxlabsParallel', 'happywanTier', 'happywanAspectRatio', 'happywanResolution', 'happywanDuration', 'happywanParallel']) if ($(id)) $(id).value = String(settings[id] ?? '');
  if ($('oxlabsParallelQuick')) $('oxlabsParallelQuick').value = String(settings.oxlabsParallel ?? 0);
  for (const id of ['oxlabsVideoModel','oxlabsHappywanDuration','oxlabsHappywanResolution']) {
    for (const suffix of ['', 'Quick']) if ($(id+suffix)) $(id+suffix).value = String(settings[id]);
  }
  if ($('oxlabsResolutionQuick')) $('oxlabsResolutionQuick').value = settings.oxlabsResolution === '1080p' ? '1080p' : '720p';
  if ($('happywanTierQuick')) $('happywanTierQuick').value = settings.happywanTier === 'prime' ? 'prime' : 'standard';
  if ($('happywanResolutionQuick')) $('happywanResolutionQuick').value = ['480p', '720p', '1080p'].includes(settings.happywanResolution) ? settings.happywanResolution : '480p';
  if ($('happywanDurationQuick')) {
    const durStr = String(settings.happywanDuration ?? 10);
    if (![...$('happywanDurationQuick').options].some(o => o.value === durStr)) $('happywanDurationQuick').append(new Option(`${durStr}s`, durStr));
    $('happywanDurationQuick').value = durStr;
  }
  if ($('happywanParallelQuick')) $('happywanParallelQuick').value = String(settings.happywanParallel ?? 2);
  if ($('happywanAudio')) $('happywanAudio').checked = settings.happywanAudio !== false;
  if ($('happywanAudioQuick')) $('happywanAudioQuick').checked = settings.happywanAudio !== false;
  $('flowDurationSeconds').value = String(settings.flowDurationSeconds);
  $('flowOutputCount').value = String(settings.flowOutputCount);
  if ($('flowParallel')) $('flowParallel').checked = settings.flowParallel > 1;
  $('videoResolution').value = settings.videoResolution;
  $('videoGenerationResolution').value = settings.videoGenerationResolution;
  if ($('grokImageQuality')) $('grokImageQuality').value = settings.grokImageQuality;
  if ($('grokFramePosition')) $('grokFramePosition').value = settings.grokFramePosition;
  if ($('grokIntermediateSeconds')) $('grokIntermediateSeconds').value = settings.grokIntermediateSeconds;
   
  for (const k of ['higgsVideoModel', 'higgsImageModel']) for (const id of [k, k + 'Quick']) if ($(id) && settings[k] && ![...$(id).options].some(o => o.value === settings[k])) $(id).append(new Option(settings[k], settings[k]));
  for (const k of ['museDuration', 'higgsVideoModel', 'higgsImageModel', 'higgsDuration', 'higgsMaxCredits']) if ($(k)) $(k).value = String(settings[k] ?? '');
  for (const k of ['higgsVideoModel', 'higgsImageModel']) if ($(k + 'Quick')) $(k + 'Quick').value = settings[k] || '';
  syncHiggsQuality();
  if ($('geminiModel')) $('geminiModel').value = settings.geminiModel || '';
  if ($('geminiThinking')) $('geminiThinking').value = settings.geminiThinking || '';
  $('chainLastFrame').checked = !!settings.chainLastFrame;
  if ($('manualSheets')) $('manualSheets').checked = !!settings.manualSheets;
  if (typeof renderManualSheetAllowance === 'function') renderManualSheetAllowance();
  if ($('sheetUpscale')) $('sheetUpscale').value = ['off', 'natural', 'balanced', 'sharp'].includes(settings.sheetUpscale) ? settings.sheetUpscale : 'balanced';
  $('downloadSubfolder').value = settings.downloadSubfolder;
  $('autoMatchIngredientImages').checked = settings.autoMatchIngredientImages !== false;
  $('savePromptCopy').value = settings.savePromptCopy;
  if ($('imageDownload')) $('imageDownload').value = settings.imageDownload;
  if ($('renameOutputs')) $('renameOutputs').checked = settings.renameOutputs !== false;
  if ($('referenceImageNames')) $('referenceImageNames').checked = settings.referenceImageNames === true;
  $('maxWaitMinutes').value = String(settings.maxWaitMinutes);
  $('maxAttempts').value = String(settings.maxAttempts);
  $('retryDelaySeconds').value = String(settings.retryDelaySeconds);
  $('afterResultMin').value = String(settings.afterResultMinSeconds);
  $('afterResultMax').value = String(settings.afterResultMaxSeconds);
  $('flowPace').value = settings.flowPace;
  if ($('flowApiImages')) $('flowApiImages').checked = settings.flowApiImages === true;
  $('uploadSettleSeconds').value = String(settings.uploadSettleSeconds);
  renderMode();
  renderImages();
}

function collectSettingsFromForm() {
  settings.concurrentPrompts = clampNumber($('concurrentPrompts').value, 1, 5, 1);
  settings.delayMinSeconds = clampNumber($('delayMin').value, 0, 3600, DEFAULT_SETTINGS.delayMinSeconds);
  settings.delayMaxSeconds = clampNumber($('delayMax').value, 0, 3600, DEFAULT_SETTINGS.delayMaxSeconds);
  if (settings.delayMaxSeconds < settings.delayMinSeconds) settings.delayMaxSeconds = settings.delayMinSeconds;
  settings.imageProcessing = $('imageProcessing').value;
  settings.flowModel = String($('flowModel').value || '').trim();
  for(const id of ['flowImageModel','flowImageShape','flowImageResolution','flowImageThinking']) if($(id)) settings[id] = $(id).value;
  settings.aspectRatio = $('aspectRatio').value;
  if ($('vidsVideoModel')) settings.vidsVideoModel = $('vidsVideoModel').value;
  if ($('vidsAspectRatio')) settings.vidsAspectRatio = $('vidsAspectRatio').value;
  if ($('vidsResolution')) settings.vidsResolution = $('vidsResolution').value;
  if ($('vidsDurationSeconds')) {
    settings.vidsDurationSeconds = Math.round(clampNumber($('vidsDurationSeconds').value || 10, 3, 15, 10));
    $('vidsDurationSeconds').value = settings.vidsDurationSeconds;
  }
  if ($('oxlabsAspectRatio')) settings.oxlabsAspectRatio = ['portrait', 'landscape', 'square'].includes($('oxlabsAspectRatio').value) ? $('oxlabsAspectRatio').value : 'portrait';
  if ($('oxlabsResolution')) settings.oxlabsResolution = $('oxlabsResolution').value === '1080p' ? '1080p' : '720p';
  if ($('oxlabsVideoModel')) settings.oxlabsVideoModel = ['happywan','happywan-prime'].includes($('oxlabsVideoModel').value) ? $('oxlabsVideoModel').value : 'omni';
  if ($('oxlabsHappywanResolution')) settings.oxlabsHappywanResolution = ['720p','1080p'].includes($('oxlabsHappywanResolution').value) ? $('oxlabsHappywanResolution').value : '480p';
  if ($('oxlabsHappywanDuration')) settings.oxlabsHappywanDuration = Math.round(clampNumber($('oxlabsHappywanDuration').value || 10, 8, 45, 10));
  for (const id of ['oxlabsVideoModel','oxlabsHappywanDuration','oxlabsHappywanResolution']) {
    for (const suffix of ['', 'Quick']) if ($(id+suffix)) $(id+suffix).value = String(settings[id]);
  }
  if ($('oxlabsParallel')) settings.oxlabsParallel = Math.round(clampNumber($('oxlabsParallel').value ?? 0, 0, 14, 0));
  if ($('oxlabsParallelQuick')) $('oxlabsParallelQuick').value = String(settings.oxlabsParallel);
  if ($('oxlabsResolutionQuick')) $('oxlabsResolutionQuick').value = settings.oxlabsResolution;
  if ($('happywanTier')) settings.happywanTier = $('happywanTier').value === 'prime' ? 'prime' : 'standard';
  if ($('happywanAspectRatio')) settings.happywanAspectRatio = ['portrait', 'landscape', 'square', 'adaptive', '4:3', '3:4', '21:9'].includes($('happywanAspectRatio').value) ? $('happywanAspectRatio').value : 'portrait';
  if ($('happywanResolution')) settings.happywanResolution = ['480p', '720p', '1080p'].includes($('happywanResolution').value) ? $('happywanResolution').value : '480p';
  if ($('happywanDuration')) {
    settings.happywanDuration = Math.round(clampNumber($('happywanDuration').value || 10, 2, 45, 10));
    $('happywanDuration').value = String(settings.happywanDuration);
  }
  if ($('happywanParallel')) settings.happywanParallel = Math.round(clampNumber($('happywanParallel').value ?? 2, 1, 5, 2));
  if ($('happywanAudio')) settings.happywanAudio = $('happywanAudio').checked;
  if ($('happywanTierQuick')) $('happywanTierQuick').value = settings.happywanTier;
  if ($('happywanResolutionQuick')) $('happywanResolutionQuick').value = settings.happywanResolution;
  if ($('happywanDurationQuick')) {
    const durStr = String(settings.happywanDuration);
    if (![...$('happywanDurationQuick').options].some(o => o.value === durStr)) $('happywanDurationQuick').append(new Option(`${durStr}s`, durStr));
    $('happywanDurationQuick').value = durStr;
  }
  if ($('happywanParallelQuick')) $('happywanParallelQuick').value = String(settings.happywanParallel);
  if ($('happywanAudioQuick')) $('happywanAudioQuick').checked = settings.happywanAudio;
  if (typeof window.updateHappyWanCostHint === 'function') window.updateHappyWanCostHint();
  settings.flowDurationSeconds = flowDurationChoices(settings.platform, String($('flowModel').value || '').trim()).includes(Number($('flowDurationSeconds').value)) ? Number($('flowDurationSeconds').value) : clampNumber($('flowDurationSeconds').value, 4, 10, 8);
  settings.flowOutputCount = clampNumber($('flowOutputCount').value, 1, 4, 1);
  if ($('flowParallel')) settings.flowParallel = $('flowParallel').checked ? 2 : 1;
  settings.videoResolution = $('videoResolution').value;
  settings.videoGenerationResolution = $('videoGenerationResolution').value;
  if ($('grokImageQuality')) settings.grokImageQuality = $('grokImageQuality').value === 'quality' ? 'quality' : 'speed';
  if ($('grokFramePosition')) settings.grokFramePosition = normalizeGrokFramePosition($('grokFramePosition').value);
  if ($('grokIntermediateSeconds')) {
    settings.grokIntermediateSeconds = normalizeGrokIntermediateSeconds($('grokIntermediateSeconds').value);
    $('grokIntermediateSeconds').value = settings.grokIntermediateSeconds;
  }
  for (const k of ['higgsVideoModel', 'higgsImageModel']) if ($(k)) settings[k] = /^[a-z0-9_.-]{2,60}$/.test($(k).value) ? $(k).value : '';
  for (const k of ['higgsVideoModel', 'higgsImageModel']) if ($(k + 'Quick')) $(k + 'Quick').value = settings[k];
  if ($('higgsVideoQuality')) { settings.higgsVideoQuality = $('higgsVideoQuality').value; syncHiggsQuality(); }
  if ($('museDuration')) settings.museDuration = Math.round(clampNumber($('museDuration').value || 10, 1, 30, 10));
  if ($('higgsDuration')) settings.higgsDuration = Number($('higgsDuration').value) || 0;
  if ($('higgsMaxCredits')) settings.higgsMaxCredits = clampNumber($('higgsMaxCredits').value, 0, 1000, 30);
  if ($('geminiModel')) settings.geminiModel = $('geminiModel').value;
  if ($('geminiThinking')) settings.geminiThinking = $('geminiThinking').value;
  settings.chainLastFrame = $('chainLastFrame').checked;
   
  if ($('manualSheets') && !$('manualSheets').dataset.aiStory) settings.manualSheets = $('manualSheets').checked;
  if ($('sheetUpscale')) settings.sheetUpscale = $('sheetUpscale').value;
  settings.downloadSubfolder = String($('downloadSubfolder').value || 'Flow Automation');
  settings.autoMatchIngredientImages = $('autoMatchIngredientImages').checked;
  settings.savePromptCopy = $('savePromptCopy').value;
  if ($('imageDownload')) settings.imageDownload = $('imageDownload').value === 'none' ? 'none' : 'save';
  if ($('renameOutputs')) settings.renameOutputs = $('renameOutputs').checked;
  if ($('referenceImageNames')) settings.referenceImageNames = $('referenceImageNames').checked;
  settings.maxWaitMinutes = clampNumber($('maxWaitMinutes').value, 3, 60, 15);
  settings.maxAttempts = clampNumber($('maxAttempts').value, 2, 10, 3);
  settings.retryDelaySeconds = clampNumber($('retryDelaySeconds').value, 5, 600, DEFAULT_SETTINGS.retryDelaySeconds);
  settings.afterResultMinSeconds = clampNumber($('afterResultMin').value, 0, 3600, 0);
  settings.afterResultMaxSeconds = Math.max(settings.afterResultMinSeconds, clampNumber($('afterResultMax').value, 0, 3600, 0));
  settings.flowPace = ['off', 'normal', 'slow'].includes($('flowPace').value) ? $('flowPace').value : 'normal';
  if ($('flowApiImages')) settings.flowApiImages = $('flowApiImages').checked === true;
  settings.uploadSettleSeconds = clampNumber($('uploadSettleSeconds').value, 3, 120, 6);
  if (settings.miniProgress === false && typeof hideMiniProgress === 'function') hideMiniProgress();
}

 
function applyPromptsToQueue(source, preserveModes = false) {
  if (running) return queue.length;
   
  if(!source&&queue[0]?.dramaStem&&$('promptText').value===queue.map(q=>q.text).join('\n\n'))return queue.length;
  promptPage = 0; queuePage = 0;
  const previous = queue;
  const entries = Array.isArray(source) && source.length
    ? source
    : P().parsePromptText($('promptText').value).map((text) => ({ text, imageName: '' }));
   
   
  const reusable = preserveModes ? previous.filter(item => item.oxlabsJobId || item.oxlabsSubmission || ['done', 'error', 'skipped'].includes(item.status)) : [];
  let kept = 0;
  queue = entries.map((entry, idx) => {
    const id = `p${String(idx + 1).padStart(3, '0')}`;
    const sameText = item => (item.sourceText ?? item.text) === entry.text && (item.imageName || '') === (entry.imageName || '');
    let at = reusable.findIndex(item => sameText(item) && item.index === idx + 1);
    if (at < 0) at = reusable.findIndex(sameText);
    if (at >= 0) {
      kept++;
      return Object.assign(reusable.splice(at, 1)[0], {id, index: idx + 1, sourceText: entry.text, groupParent: null, groupMemberIds: null});
    }
    return {
      id,
      index: idx + 1,
      text: entry.text,
      sourceText: entry.text,
      imageName: entry.imageName || '',
      videoMode: preserveModes ? (previous[idx]?.videoMode || 'default') : 'default',
      status: 'pending',
      detail: '',
      attempts: 0,
      retryAt: null,
      outputName: '',
    };
  });
   
  $('promptCount').textContent = `${entries.length} loaded`;
  $('applyStatus').textContent = kept ? `${entries.length} prompt(s) queued · ${kept} unchanged prompt(s) keep their results` : `${entries.length} prompt(s) queued`;
  renderQueue();
  schedulePersist();
  return queue.length;
}

async function readTextFile(file) {
  return file.text();
}

async function importTxtFile(file) {
  if (running) return;
  const text = await readTextFile(file);
  if (running) return;
  $('promptText').value = text.trim();
  sheetPrompts = [];
  const count = applyPromptsToQueue(null);
  log(`Imported ${count} prompt(s) from ${file.name}.`);
}

async function importSheetFile(file) {
  if (running) return;
  let rows = null;
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    if (typeof XLSX === 'undefined') {
      log(`Cannot parse ${file.name}: xlsx library failed to load (vendor/xlsx.full.min.js missing). Use .csv instead.`);
      $('applyStatus').textContent = 'xlsx library unavailable \u2014 use .csv';
      return;
    }
    const buf = await file.arrayBuffer();
    const workbook = XLSX.read(buf, { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
  } else {
    const text = await readTextFile(file);
    rows = P().parseDelimited(text);
  }
  if (running) return;
  sheetPrompts = P().sheetRowsToPrompts(rows);
  if (!sheetPrompts.length) {
    log(`No prompts found in ${file.name}.`);
    $('applyStatus').textContent = 'no prompts found in file';
    return;
  }
  $('promptText').value = '';
  const withImages = sheetPrompts.filter((p) => p.imageName).length;
  const count = applyPromptsToQueue(sheetPrompts);
  log(`Imported ${count} prompt(s) from ${file.name}${withImages ? ` (${withImages} with image column)` : ''}.`);
}

 
function addImageFiles(files) {
  if (running) return Promise.resolve();
  files = Array.from(files || []).filter(file => file.type.startsWith('image/'));
  let added = 0;
  const loaded = new Array(files.length);
  let pending = files.length;
  return new Promise((resolve) => {
    if (!pending) return resolve();
    for (const [index, file] of files.entries()) {
      if (!file.type.startsWith('image/')) { pending -= 1; continue; }
      const reader = new FileReader();
      reader.onload = () => {
        if (!running) {
          loaded[index] = { name: file.name, type: file.type, size: file.size, lastModified:file.lastModified, dataUrl: String(reader.result) };
          added += 1;
        }
        if (--pending <= 0) done();
      };
      reader.onerror = () => {
        if (--pending <= 0) done();
      };
      reader.readAsDataURL(file);
    }
    function done() {
      if (!running) images.push(...loaded.filter(Boolean));
      renderImages();
      schedulePersist();
      log(`Added ${added} image(s); library now holds ${images.length}.`);
      window.flowBuddy?.event('images-added', {added, total: images.length});
      resolve();
    }
  });
}

function requiredProjectImages(items) {
  return [...new Map(items.filter(entry => !['done','skipped'].includes(entry.status))
    .flatMap(entry => imagesForItem(entry)).map(image => [image.name.toLowerCase(),image])).values()];
}

function dataUrlToB64(dataUrl) {
  const comma = dataUrl.indexOf(',');
  return {
    b64: dataUrl.slice(comma + 1),
    type: (dataUrl.slice(0, comma).match(/^data:([^;]+)/) || [])[1] || 'image/png',
  };
}

 
 
 
function imagesForItem(item, preview = false) {
  const savedProjectFrame=Boolean(item.builderProjectId||item.manualRestoreFrame);
  if (!savedProjectFrame && !preview && chainedFrame && settings.mode === 'frame-to-video' && settings.chainLastFrame) {
    return [{name:`chained_frame_${Date.now()}.png`,type:'image/png',dataUrl:`data:image/png;base64,${chainedFrame.b64}`}];
  }
  if (!item.groupMemberIds?.length && item.referenceNames?.length && MODES[settings.mode].needsImages) {
    const selected = item.referenceNames.map(name => images.find(image => image.name === name)).filter(Boolean);
    if (settings.mode === 'frame-to-video') return selected.slice(0,1);
    return selected;
  }
  if (item.groupMemberIds?.length) {
    const selected = item.groupMemberIds.flatMap(id => {
      const member = queue.find(entry => entry.id === id);
      return member ? imagesForItem({...member, groupMemberIds: null}) : [];
    });
    return [...new Map(selected.map(image => [image.name, image])).values()];
  }
  const modeDef = MODES[settings.mode] || MODES['text-to-video'];
  if (!modeDef.needsImages) return [];
  const names = images.map((img) => img.name);
  if (item.imageName) {
     
    const idx = P().matchImageByName(item.imageName, names);
    if (idx != null && idx >= 0) return [images[idx]];
    if (!preview) log(`${item.id}: CSV image "${item.imageName}" not found in uploaded images; falling back to ${settings.imageProcessing}.`);
  }
  if ((settings.mode === 'ingredients-to-video' || settings.mode === 'image-to-image') && settings.autoMatchIngredientImages !== false) {
    const mentions = P().imageIndicesMentionedInPrompt(item.text, names);
     
    if (settings.mode === 'ingredients-to-video') mentions.sort((a, b) => a - b);
    if (mentions.length || /@[\p{L}\p{N}_-]+/u.test(item.text)) return mentions.map(index => images[index]);
  }
  if (!savedProjectFrame && chainedFrame && settings.mode === 'frame-to-video' && settings.chainLastFrame) {
    return [{ name: `chained_frame_${Date.now()}.png`, type: 'image/png', dataUrl: `data:image/png;base64,${chainedFrame.b64}` }];
  }
  if (settings.mode === 'image-to-image') return images.slice();
  const indices = P().imageIndicesForPrompt(item.index - 1, images.length, settings.imageProcessing);
   
  if (settings.mode === 'frame-to-video' && settings.imageProcessing === 'start-end') return indices.slice(0, 1).map((i) => images[i]).filter(Boolean);
  return indices.map((i) => images[i]).filter(Boolean);
}

 
 
function endFrameForItem(item) {
  if (settings.mode !== 'frame-to-video' || settings.imageProcessing !== 'start-end') return null;
  if (settings.platform === 'happywan' && item.manualProjectId && item.manualRestoreFrame && item.referenceNames?.length === 2)
    return images.find(image => image.name === item.referenceNames[1]) || null;
  if (item.builderProjectId || item.manualRestoreFrame || item.groupMemberIds?.length || item.referenceNames?.length || item.imageName) return null;
  const indices = P().imageIndicesForPrompt(item.index - 1, images.length, 'start-end');
  return indices.length === 2 ? images[indices[1]] || null : null;
}

 
 
async function wakeMobilePanelAfterSave() {
  if (!mobileOverlayDevice()) return false;
  try {
    const panel = await currentRealTab();
    if (panel?.id == null || String(panel.url || '').split(/[?#]/)[0] !== chrome.runtime.getURL('control.html')) return false;
    await chrome.tabs.update(panel.id, {active:true});
    return true;
  } catch { return false; }
}

 
function assertRunActive(token) {
  if (stopRequested || token !== runToken) throw new Error('Automation cancelled by user');
}

async function waitForTabComplete(tabId, timeoutMs = 180000) {
  if (stopRequested) throw new Error('Automation cancelled by user');
  const existing = await chrome.tabs.get(tabId);
  if (existing.status === 'complete') return;
  return new Promise((resolve, reject) => {
    let finished = false, checking = false;
    const finish = (error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer); clearInterval(stopCheck);
      chrome.tabs.onUpdated.removeListener(listener);
      if (error) reject(error); else resolve();
    };
    const timer = setTimeout(() => finish(new Error(`Flow tab did not finish loading within ${Math.round(timeoutMs / 1000)} seconds`)), timeoutMs);
     
     
    const check = async () => {
      if (finished) return;
      if (stopRequested) { finish(new Error('Automation cancelled by user')); return; }
      if (checking) return;
      checking = true;
      try {
        const current = await chrome.tabs.get(tabId);
        if (stopRequested) finish(new Error('Automation cancelled by user'));
        else if (current.status === 'complete') finish();
      } catch (error) { finish(error); }
      finally { checking = false; }
    };
    const stopCheck = setInterval(check, 500);
    function listener(id, info) {
      if (id === tabId && info.status === 'complete') finish(stopRequested ? new Error('Automation cancelled by user') : undefined);
    }
    chrome.tabs.onUpdated.addListener(listener);
    void check();
  });
}

 
 
 
async function exec(tabId, func, args = [], world) {
  const target = { tabId };
  const opts = { target, func, args };
  if (world) opts.world = world;
  const [injection] = await chrome.scripting.executeScript(opts);
  if (injection && injection.error) {
    throw new Error(typeof injection.error === 'string' ? injection.error : JSON.stringify(injection.error));
  }
  return injection ? injection.result : undefined;
}

 
 
 
const PANEL_ID = globalThis.crypto?.randomUUID?.() || `panel-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const PANEL_HEARTBEAT_MS = 30 * 1000;
const PANEL_STALE_MS = 3 * PANEL_HEARTBEAT_MS;
async function beatPanelHeartbeat() {
  const { automationPanelHeartbeats = {} } = await chrome.storage.local.get('automationPanelHeartbeats');
  const now = Date.now();
  const live = Object.fromEntries(Object.entries(automationPanelHeartbeats).filter(([, at]) => now - at < PANEL_STALE_MS));
  await chrome.storage.local.set({ automationPanelHeartbeats: { ...live, [PANEL_ID]: now } });
}

async function registerAutomationTab(tabId) {
  const { automationTabIds = [] } = await chrome.storage.local.get('automationTabIds');
  const entries = automationTabIds.filter((entry) => (entry?.tabId ?? entry) !== tabId);
  await chrome.storage.local.set({ automationTabIds: [...entries, { tabId, panel: PANEL_ID }] });
  await beatPanelHeartbeat();
}

async function cleanupOrphanTabs() {
  const { automationTabIds = [], automationPanelHeartbeats = {} } = await chrome.storage.local.get(['automationTabIds', 'automationPanelHeartbeats']);
  const now = Date.now();
  const kept = [];
  for (const entry of automationTabIds) {
     
    const tabId = entry?.tabId ?? entry;
    const ownerAlive = entry?.panel && entry.panel !== PANEL_ID && now - (automationPanelHeartbeats[entry.panel] || 0) < PANEL_STALE_MS;
    if (ownerAlive) { kept.push(entry); continue; }
    try {
      const tab = await chrome.tabs.get(tabId);
      if (/^https:\/\/(?:labs\.google|flow\.google)\//i.test(tab.url || '')) await chrome.tabs.remove(tabId);
    } catch {   }
  }
  await chrome.storage.local.set({ automationTabIds: kept });
}

 
 
async function wakeFlowTab(tabId) {
  try {
    const automationTab = await chrome.tabs.get(tabId);
    const [previousTab] = await chrome.tabs.query({ active: true, windowId: automationTab.windowId });
    if (previousTab && previousTab.id === tabId) {
      await sleep(MEDIA_WAKE_VISIBLE_MS);
      return { ok: true, switched: false };
    }
    await chrome.tabs.update(tabId, { active: true });
    await sleep(MEDIA_WAKE_VISIBLE_MS);
    const [currentTab] = await chrome.tabs.query({ active: true, windowId: automationTab.windowId });
    if (currentTab && currentTab.id === tabId && previousTab && previousTab.id != null) {
      await chrome.tabs.update(previousTab.id, { active: true }).catch(() => {});
    }
    return { ok: true, switched: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
}

function base64ToBuffer(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function showFlowActivityWarning() {
  if (typeof document === 'undefined') return;
  let dialog = document.getElementById('flowActivityWarning');
  if (!dialog) {
    dialog = document.createElement('dialog'); dialog.id = 'flowActivityWarning';
    dialog.setAttribute('aria-labelledby', 'flowActivityWarningTitle');
    const heading = document.createElement('h2'); heading.id = 'flowActivityWarningTitle'; heading.textContent = 'Your queue is paused';
    const message = document.createElement('p');
    message.textContent = 'Flow paused your run. Other Flow extensions can cause this. Switch them off in chrome://extensions, even if you aren’t using them. If you have no other extensions, wait a few minutes and try again.';
    const note = document.createElement('p'); note.textContent = 'Then reload the Flow tab and start the queue again. Closing this message will not restart it.';
    const close = document.createElement('button'); close.type = 'button'; close.className = 'primary'; close.textContent = 'Understood'; close.addEventListener('click', () => dialog.close());
    dialog.append(heading, message, note, close); document.body.append(dialog);
  }
  if (!dialog.open) dialog.showModal();
}
async function notifyUser(title, message) {
  await chrome.runtime.sendMessage({ type: 'notify', title, message }).catch(() => {});
}

 
async function flowInsertPrompt(tabId, text) {
  const mobile = typeof navigator !== 'undefined' && (!!navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || ''));
   
   
  if (mobile) {
    const dom = await exec(tabId, pg_flowInsertPrompt, [text, FLOW_SELECTORS], 'MAIN').catch(() => null);
    if (dom?.ok) return dom;
    log('Mobile Flow prompt insert was not confirmed; trying real typing.');
  }
  try {
    return await flowInsertPromptWithDebugger(tabId, text);
  } catch (e) {
    const message = String(e && e.message ? e.message : e);
     
     
     
    if (!mobile && chrome.debugger) {
      log(`Real typing did not take (${message}); closing any open Flow panel with Esc and typing once more.`);
      await flowCdpEscape(tabId).catch(() => {});
      await sleep(600);
      try { return await flowInsertPromptWithDebugger(tabId, text); }
      catch (again) { throw new Error(`Flow prompt typing failed twice (${String(again?.message || again)}); the prompt was not written into Flow's page by script`); }
    }
    log(`Debugger typing unavailable (${message}); trying direct DOM insert.`);
    const dom = await exec(tabId, pg_flowInsertPrompt, [text, FLOW_SELECTORS], 'MAIN');
    if (dom && dom.ok) return dom;
    throw dom && dom.error ? new Error(dom.error) : e;
  }
}

async function flowInsertPromptWithDebugger(tabId, text) {
  if (!chrome.debugger) throw new Error('Chrome debugger permission is not available for real Flow typing');
  const target = { tabId };
  let attached = false;
  try {
    await chrome.debugger.attach(target, '1.3');
    attached = true;
  } catch (e) {
    const message = String(e && e.message ? e.message : e);
    if (!/another debugger|already attached/i.test(message)) throw e;
  }
  try {
    const point = await exec(tabId, pg_flowPromptEditorPoint, []);
    if (!point || !point.ok) throw new Error(`Flow prompt editor point failed: ${point ? point.error : 'no response'}`);
    const key = (method, params) => chrome.debugger.sendCommand(target, method, params);
    await key('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y, button: 'none' });
    await key('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
    await key('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
    await sleep(200);
     
     
    const focused = await exec(tabId, pg_flowEditorFocused, []).catch(() => false);
    if (!focused) throw new Error('the prompt box did not take the cursor');
     
     
    await key('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, nativeVirtualKeyCode: 17, modifiers: 2 });
    await key('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: 2 });
    await key('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: 2 });
    await key('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, nativeVirtualKeyCode: 17 });
    await key('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8, nativeVirtualKeyCode: 8 });
    await key('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8, nativeVirtualKeyCode: 8 });
    await sleep(150);
    await key('Input.insertText', { text: String(text || '') });
    await sleep(500);
    const verify = await exec(tabId, pg_flowVerifyPromptText, [text]);
    if (!verify || !verify.ok) throw new Error(`Flow prompt verification failed after real typing: ${verify ? verify.error : 'no response'}`);
    return verify;
  } finally {
    if (attached) await chrome.debugger.detach(target).catch(() => {});
  }
}

function pg_flowNativePicker(action, name, pointOnly) {
  const visible = element => { const rect = element.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility !== 'hidden'; };
   
   
   
  const findPicker = () => {
    const popover = Array.from(document.querySelectorAll("flow-add-menu-popover-content")).find(visible);
    if (popover) return popover;
    const search = Array.from(document.querySelectorAll("input")).find(input => visible(input) && /search assets/i.test((input.getAttribute("placeholder") || "") + " " + (input.getAttribute("aria-label") || "")));
    if (!search) return null;
    const panel = search.closest("[role=\"dialog\"], .flow-menu-panel, .cdk-overlay-pane, [role=\"menu\"]");
    if (panel && visible(panel)) return panel;
    for (let node = search.parentElement; node && node !== document.body; node = node.parentElement) if (node.querySelector("[role=\"option\"]")) return node;
    return search.parentElement;
  };
  const picker = findPicker();
  if (!picker) return {ok:false, error:'Native @ picker is not open'};
  if (action === 'search') {
    const input = picker.querySelector('input[placeholder="Search assets"], input[aria-label="Search assets"]') || picker.querySelector('input');
    if (!input) return {ok:false, error:'Native asset search missing'};
     
    if (pointOnly) { input.scrollIntoView?.({block:'nearest', inline:'nearest'}); const rect = input.getBoundingClientRect(); return {ok:true, x:rect.left + Math.min(rect.width / 2, 60), y:rect.top + rect.height / 2}; }
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, name.replace(/\.[^.]+$/, ''));
    input.dispatchEvent(new Event('input', {bubbles:true}));
    return {ok:true};
  }
  const target = action === 'row'
    ? Array.from(picker.querySelectorAll('[role="option"]')).find(button => button.querySelector('.asset-title, .footer-title')?.textContent.trim().toLowerCase() === name.toLowerCase())
    : Array.from(picker.querySelectorAll('button, [role="button"]')).find(button => /^(?:add|add to prompt)$/i.test(button.innerText.trim()));
  if (!target || !visible(target) || target.disabled) return {ok:false, error:`Native picker ${action} not ready for ${name}`};
   
  target.scrollIntoView?.({block:'nearest', inline:'nearest'});
  const rect = target.getBoundingClientRect();
  const preview = action === 'row' ? target.querySelector('img') : null;
  return {ok:true, x:rect.left + rect.width/2, y:rect.top + rect.height/2,
    preview: preview ? {src: preview.currentSrc || preview.src, mediaId: preview.getAttribute('data-media-id')} : null};
}

 
 
 
function pg_flowSearchState() {
  const a = document.activeElement;
  const ok = !!a && a.tagName === 'INPUT' && /search assets/i.test((a.getAttribute('placeholder') || '') + ' ' + (a.getAttribute('aria-label') || ''));
  return {focused: ok, value: ok ? a.value : ''};
}
async function flowNativeSearch(tabId, name) {
  if (!chrome.debugger || flowMobileUa()) return exec(tabId, pg_flowNativePicker, ['search', name]);
  const at = await exec(tabId, pg_flowNativePicker, ['search', name, true]);
  if (!at?.ok) return at;
  const text = String(name).replace(/\.[^.]+$/, ''), target = {tabId};
  let owned = false;
  try {
    try { await chrome.debugger.attach(target, '1.3'); owned = true; }
    catch (e) { if (!/another debugger|already attached/i.test(String(e?.message || e))) throw e; }
    const send = (method, params) => chrome.debugger.sendCommand(target, method, params);
    await flowCdpClick(tabId, at.x, at.y, true);
    await sleep(150);
    const focus = await exec(tabId, pg_flowSearchState, []);
    if (!focus?.focused) throw Error('the search box did not take the cursor');
    if (focus.value) {
      await send('Input.dispatchKeyEvent', {type: 'rawKeyDown', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, nativeVirtualKeyCode: 17, modifiers: 2});
      await send('Input.dispatchKeyEvent', {type: 'rawKeyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: 2});
      await send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: 2});
      await send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, nativeVirtualKeyCode: 17});
      await send('Input.dispatchKeyEvent', {type: 'rawKeyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8, nativeVirtualKeyCode: 8});
      await send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8, nativeVirtualKeyCode: 8});
    }
    await send('Input.insertText', {text});
    await sleep(200);
    const after = await exec(tabId, pg_flowSearchState, []);
    if (after?.value !== text) throw Error('the search text did not land');
    return {ok: true};
  } catch (e) {
    log(`Flow library search: typed by the page instead (${String(e?.message || e).slice(0, 80)}).`);
    return exec(tabId, pg_flowNativePicker, ['search', name]);
  } finally { if (owned) await chrome.debugger.detach(target).catch(() => {}); }
}

async function flowSelectNativePhoto(tabId, name) {
  const before = await exec(tabId, pg_flowMentionState, [false]);
  const beforeCount = (before.names || []).filter(value => value.toLowerCase() === name.toLowerCase()).length;
  let preview;
  for (const action of ['search', 'row', 'add']) {
    const startedAt = Date.now(); let point;
    while (Date.now() - startedAt < 15000) {
      point = action === 'search' ? await flowNativeSearch(tabId, name) : await exec(tabId, pg_flowNativePicker, [action, name]);
      if (point?.ok) break;
      await sleep(250);
    }
    if (!point?.ok) throw new Error(point?.error || `Native picker ${action} timed out`);
    if (action === 'row') preview = point.preview;
    if (action !== 'search') await flowCdpClick(tabId, point.x, point.y);
    await sleep(400);
     
     
    if (action === 'row' || action === 'add') {
      const state = await exec(tabId, pg_flowMentionState, [false]);
      if ((state.names || []).filter(value => value.toLowerCase() === name.toLowerCase()).length > beforeCount) return preview;
    }
  }
}

function pg_flowMentionState(focusEnd) {
  const editor = document.querySelector('div.ProseMirror[contenteditable="true"]');
  if (!editor) return {ok:false, error:'Flow native prompt editor missing'};
  if (focusEnd) {
    editor.focus();
    const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false);
    const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
  }
  return {ok:true, mentionPrefix: /\S$/.test(editor.textContent || '') ? ' ' : '', names:Array.from(editor.querySelectorAll('.mention-chip[data-mention-id]')).map(chip=>chip.textContent.trim())};
}

 
 
function pg_flowAssetMenuState() {
  const visible = element => { const rect = element.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility !== 'hidden'; };
   
   
   
  const findPicker = () => {
    const popover = Array.from(document.querySelectorAll("flow-add-menu-popover-content")).find(visible);
    if (popover) return popover;
    const search = Array.from(document.querySelectorAll("input")).find(input => visible(input) && /search assets/i.test((input.getAttribute("placeholder") || "") + " " + (input.getAttribute("aria-label") || "")));
    if (!search) return null;
    const panel = search.closest("[role=\"dialog\"], .flow-menu-panel, .cdk-overlay-pane, [role=\"menu\"]");
    if (panel && visible(panel)) return panel;
    for (let node = search.parentElement; node && node !== document.body; node = node.parentElement) if (node.querySelector("[role=\"option\"]")) return node;
    return search.parentElement;
  };
  const open = !!findPicker();
  const plus = [...document.querySelectorAll('button[aria-label="Add ingredients to the prompt box"]'),
    ...document.querySelectorAll('button[aria-label="Magdagdag ng mga ingredient sa prompt box"]')].find(visible);
  const rect = plus?.getBoundingClientRect();
  return {open, plus: rect ? {x: rect.left + rect.width / 2, y: rect.top + rect.height / 2} : null,
    attached: Array.from(document.querySelectorAll('img[alt="Ingredient image"]')).filter(visible).length};
}

 
 
 
 
 
 
 
 
 
const FLOW_PACE_STEPS = {normal: {attach: [0.8, 1.8], prompt: [1, 2], generate: [1.5, 3]}, slow: {attach: [2, 4], prompt: [2, 4], generate: [3, 6]}};
function flowPaceMs(level, step, random = Math.random) {
  const range = FLOW_PACE_STEPS[level]?.[step];
  return range ? Math.round((range[0] + random() * (range[1] - range[0])) * 1000) : 0;
}
async function flowPacePause(level, step) {
  const ms = flowPaceMs(level, step);
  if (ms) await sleep(ms);
}

async function flowAttachFromAssetMenu(tabId, names, token, pace) {
  const target = { tabId };
  let ownsDebugger = false;
  try {
    await chrome.debugger.attach(target, '1.3');
    ownsDebugger = true;
  } catch (e) {
    if (!/another debugger|already attached/i.test(String(e?.message || e))) throw e;
  }
  try {
    await sleep(400);  
    const previews = [];
    for (const name of names) {
      if (pace) await flowPacePause(pace, 'attach');
      const preview = await attachOneFromAssetMenu(tabId, name, token);
      if (preview) previews.push({name, ...preview});
    }
    return previews;
  } finally {
    await cdpEscape((method, params) => chrome.debugger.sendCommand(target, method, params)).catch(() => {});
    if (ownsDebugger) await chrome.debugger.detach(target).catch(() => {});
  }
}

 
 
async function flowClearComposerIngredients(tabId, token) {
  let state = await exec(tabId, pg_flowAssetMenuState, []);
  if (!state.attached) return;
  let lastClear = '';
  const target = { tabId };
  let ownsDebugger = false;
  try {
    await chrome.debugger.attach(target, '1.3');
    ownsDebugger = true;
  } catch (e) {
    if (!/another debugger|already attached/i.test(String(e?.message || e))) throw e;
  }
  try {
    await sleep(400);  
    if (await exec(tabId, pg_flowBlurPromptEditor, [])) await sleep(600);  
    for (let attempt = 1; attempt <= 3 && state.attached; attempt++) {
      assertRunActive(token);
      const clear = await exec(tabId, pg_flowClearIngredientDraft, []);
      if (!clear) { lastClear = 'no visible Clear prompt (×) button'; break; }
      lastClear = `tap ${Math.round(clear.x)},${Math.round(clear.y)} hit ${clear.hit}; ${clear.view}`;
      if (attempt < 3) await flowCdpClick(tabId, clear.x, clear.y, true);
      else if (chrome.debugger && !flowMobileUa()) { lastClear += '; third real click'; const again = await exec(tabId, pg_flowClearDraftByScript, [true]); if (again?.clickAt) await flowCdpClick(tabId, again.clickAt.x, again.clickAt.y, true); }
      else { lastClear += '; pressed from the page'; await exec(tabId, pg_flowClearDraftByScript, []); }
      await sleep(700);
      state = await exec(tabId, pg_flowAssetMenuState, []);
       
       
       
      if (state.attached) {
        await wakeFlowTab(tabId);
        state = await exec(tabId, pg_flowAssetMenuState, []);
      }
    }
  } finally {
    if (ownsDebugger) await chrome.debugger.detach(target).catch(() => {});
  }
  if (state.attached) throw new Error(`Flow attachment failed: composer still holds ${state.attached} reference image(s) from the upload; prompt was not submitted so it cannot use the wrong references.${lastClear ? ` (Clear prompt: ${lastClear})` : ''}`);
  log(`Cleared upload references from the Flow composer${/pressed from the page/.test(lastClear) ? ' (the × had to be pressed from the page; taps did not reach it)' : ''}.`);
}

async function attachOneFromAssetMenu(tabId, name, token) {
  const click = point => flowCdpClick(tabId, point.x, point.y, true);
  let lastError = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    assertRunActive(token);
    let state = await exec(tabId, pg_flowAssetMenuState, []);
    const before = state.attached;
    if (!state.open) {
      if (!state.plus) throw new Error('Could not add uploaded Flow media to prompt: composer + button not found');
      await click(state.plus);
      const openedAt = Date.now();
      do { await sleep(250); state = await exec(tabId, pg_flowAssetMenuState, []); } while (!state.open && Date.now() - openedAt < 5000);
      if (!state.open) { lastError = 'asset menu did not open'; continue; }
    }
    let closedEarly = false, preview = null;
    for (const action of ['search', 'row', 'add']) {
      const startedAt = Date.now(); let point;
      while (Date.now() - startedAt < 10000) {
        assertRunActive(token);
        point = action === 'search' ? await flowNativeSearch(tabId, name) : await exec(tabId, pg_flowNativePicker, [action, name]);
        if (point?.ok) break;
         
        if (/not open/i.test(point?.error || '')) break;
        await sleep(300);
      }
      if (!point?.ok) { lastError = point?.error || `${action} step timed out`; closedEarly = /not open/i.test(lastError); break; }
      if (action === 'row') preview = point.preview;
      if (action !== 'search') await click(point);
      await sleep(action === 'search' ? 900 : 500);
    }
    const addedAt = Date.now();
    do { state = await exec(tabId, pg_flowAssetMenuState, []); if (state.attached > before) break; await sleep(300); } while (Date.now() - addedAt < (closedEarly ? 1000 : 6000));
    if (state.attached > before) {
      log(`Attached ${name} to the Flow prompt (${state.attached} ingredient image${state.attached === 1 ? '' : 's'}).`);
      return preview;
    }
    if (!lastError) lastError = `Flow did not show ${name} as an ingredient`;
    if (attempt < 3) log(`Attaching ${name} to the Flow prompt: ${lastError}; retrying (${attempt + 1}/3).`);
  }
  throw new Error(`Could not add uploaded Flow media to prompt: ${name}: ${lastError}`);
}

async function flowInsertNativeReferences(tabId, text, names) {
  const segments = P().promptReferenceSegments(text, names);
  await flowInsertPromptWithDebugger(tabId, '');
  const expected = [], previews = [];
  for (const segment of segments) {
    const focus = await exec(tabId, pg_flowMentionState, [true]);
    if (!focus.ok) throw new Error(focus.error);
    const target = {tabId}; let attached = false;
    try {
      try { await chrome.debugger.attach(target, '1.3'); attached = true; }
      catch (error) { if (!/already attached|another debugger/i.test(String(error))) throw error; }
       
       
      await chrome.debugger.sendCommand(target, 'Input.insertText', {text: segment.type === 'photo' ? (focus.mentionPrefix || '') + '@' : segment.text});
    } finally { if (attached) await chrome.debugger.detach(target).catch(()=>{}); }
    if (segment.type === 'photo') {
      await sleep(500);
      const preview = await flowSelectNativePhoto(tabId, segment.name);
      if (preview) previews.push({...preview, name: segment.name});
      expected.push(segment.name);
      let state;
      const chipStartedAt = Date.now();
      do {
        state = await exec(tabId, pg_flowMentionState, [false]);
        if (state.names?.length >= expected.length) break;
        await sleep(200);
      } while (Date.now() - chipStartedAt < 10000);
      if (!state?.ok) throw new Error(state?.error || 'Flow native prompt editor missing');
      for (const name of new Set(expected)) {
        if (state.names.filter(value=>value.toLowerCase()===name.toLowerCase()).length < expected.filter(value=>value===name).length) throw new Error(`Flow did not insert a native photo chip for ${name}`);
      }
    }
  }
  return {ok:true, method:'native-photo-mentions', previews};
}

 
 
 
const FLOW_OPTION_REJECT = 'settings trigger|start generation|add ingredients|what do you want|generating will use|credits|upload|import|open file|add media|browse|select model|new project';

async function cdpMouseClick(sendCmd, x, y) {
  await sendCmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await sendCmd('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sendCmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}

 
 
 
function flowDebuggerHold() {
  const api = globalThis.chrome?.debugger;
  if (!api) return null;
  if (api.flowHold) return api.flowHold;
  const hold = api.flowHold = {on: false, tabs: new Set()}, attach = api.attach.bind(api), detach = api.detach.bind(api);
  api.attach = async (target, version) => {
    if (hold.on && hold.tabs.has(target?.tabId)) return;
    await attach(target, version);
    if (hold.on && target?.tabId != null) hold.tabs.add(target.tabId);
  };
  api.detach = async target => { if (hold.on && hold.tabs.has(target?.tabId)) return; return detach(target); };
  hold.release = async () => { const tabs = [...hold.tabs]; hold.on = false; hold.tabs.clear(); for (const tabId of tabs) await detach({tabId}).catch(() => {}); };
  api.onDetach?.addListener?.(source => hold.tabs.delete(source?.tabId));
  return hold;
}
function flowDebuggerKeep() { const hold = flowDebuggerHold(); if (hold) hold.on = true; }
async function flowDebuggerRelease() { await flowDebuggerHold()?.release?.(); }

async function cdpEscape(sendCmd) {
  await sendCmd('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await sendCmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
}

 
 
 
async function flowCdpMouseMove(tabId, x, y, connected = false) {
  const target = { tabId };
  const send = (method, params) => chrome.debugger.sendCommand(target, method, params);
  if (connected) return send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  let attached = false;
  try {
    await chrome.debugger.attach(target, '1.3');
    attached = true;
  } catch (e) {
    const message = String(e && e.message ? e.message : e);
    if (!/another debugger|already attached/i.test(message)) throw e;
  }
  try {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  } finally {
    if (attached) await chrome.debugger.detach(target).catch(() => {});
  }
}

 
 
 
async function restoreTabZoom(tabId) {
  try {
    const zoom = await chrome.tabs.getZoomSettings(tabId);
    if (zoom?.scope !== 'per-tab') return;
    await chrome.tabs.setZoom(tabId, 1);
  } catch {}
}

 
 
async function flowAttachPhotos(tabId, files, settleMs) {
   
  if (!chrome.debugger) return exec(tabId, pg_flowAttachStart, [files, settleMs, FLOW_SELECTORS]);
   
   
   
   
  if (!flowMobileUa()) {
    const real = await flowUploadReal(tabId, files, settleMs).catch(e => ({ok: false, error: String(e?.message || e)}));
    if (real.ok) return {state: 'working', method: 'upload-media', count: files.length};
    log(`Flow upload: real "Upload media" route not used (${real.error}); using the page upload instead.`);
  }
  const first = await exec(tabId, pg_flowAttachStart, [files, settleMs, FLOW_SELECTORS, 'direct']);
  if (first?.state !== 'needs-menu') return first;
  await flowCdpClick(tabId, first.point.x, first.point.y);
  await sleep(400);
  const menu = await exec(tabId, pg_flowAttachStart, [files, settleMs, FLOW_SELECTORS, 'after-menu']);
  if (menu?.state !== 'needs-drop') return menu;
   
   
  await flowCdpEscape(tabId);
  await sleep(300);
  return exec(tabId, pg_flowAttachStart, [files, settleMs, FLOW_SELECTORS, 'drop']);
}

 
 
 
const downloadNamers = new Set();
let downloadNamingWired = false;
function addDownloadNamer(namer) {
  const events = chrome?.downloads?.onDeterminingFilename;
  if (!events?.addListener) return;
  if (!downloadNamingWired) {
    downloadNamingWired = true;
    events.addListener((item, suggest) => {
      for (const each of [...downloadNamers]) {
        let pick = null;
        try { each(item, s => { pick = s || null; }); } catch {}
        if (pick) { suggest(pick); return; }
      }
      suggest();
    });
  }
  downloadNamers.add(namer);
}
function removeDownloadNamer(namer) { downloadNamers.delete(namer); }

 
const FLOW_UPLOAD_TEMP = '0xFlow-upload-temp';
 
 
 
 
 
 
async function flowFileAccessAllowed() {
  try { return typeof chrome.extension?.isAllowedFileSchemeAccess !== 'function' || await chrome.extension.isAllowedFileSchemeAccess(); }
  catch { return true; }
}
const flowUploadTempIds = new Set();
 
 
const flowUploadBusy = new Map();
async function flowUploadTempDone(tabId) {
  for (const [token, tab] of flowUploadBusy) if (tab === tabId) flowUploadBusy.delete(token);
  await flowUploadTempCleanup();
}
 
 
 
 
 
 
 
let flowUploadUiHidden = false;
async function flowUploadDownloadUi(show) {
  if (typeof chrome.downloads?.setUiOptions !== 'function' || flowUploadUiHidden === !show) return;
  flowUploadUiHidden = !show;
  await chrome.downloads.setUiOptions({enabled: show}).catch(() => {});
}
async function flowUploadTempSave(files) {
  const folder = FLOW_UPLOAD_TEMP, out = [];
  await flowUploadDownloadUi(false);
  let saved = false;
  try { for (const file of files) {
    const name = String(file.name || 'image.png').replace(/[\\/:*?"<>|]+/g, '_');
    const url = URL.createObjectURL(new Blob([base64ToBuffer(file.base64)], {type: file.type || 'image/png'}));
    const wanted = folder + '/' + name;
    const naming = (d, suggest) => { if (d.url === url || d.finalUrl === url) suggest({filename: wanted, conflictAction: 'overwrite'}); else suggest(); };
    addDownloadNamer(naming);
    try {
      const id = await chrome.downloads.download({url, filename: wanted, saveAs: false, conflictAction: 'overwrite'});
      flowUploadTempIds.add(id);
      let record = null;
      for (let i = 0; i < 60; i++) { [record] = await chrome.downloads.search({id}); if (record?.state !== 'in_progress') break; await sleep(250); }
      if (record?.state !== 'complete' || !record.filename) throw Error('temporary copy of ' + name + ' was not saved' + (record?.error ? ' (' + record.error + ')' : ''));
      if (!record.filename.endsWith(name)) throw Error('temporary copy of ' + name + ' was renamed by the browser');
      out.push(record.filename);
    } finally { removeDownloadNamer(naming); URL.revokeObjectURL(url); }
  } saved = true; } finally { if (!saved && !flowUploadBusy.size && !flowUploadTempIds.size) await flowUploadDownloadUi(true); }
  return out;
}
 
async function flowUploadTempCleanup() {
  if (flowUploadBusy.size) return;
  const old = await chrome.downloads.search({filenameRegex: '0xFlow-upload-temp', limit: 200}).catch(() => []);
  const ids = new Set([...flowUploadTempIds, ...old.map(x => x.id)]);
  flowUploadTempIds.clear();
  for (const id of ids) { await chrome.downloads.removeFile(id).catch(() => {}); await chrome.downloads.erase({id}).catch(() => {}); }
  if (!flowUploadBusy.size) await flowUploadDownloadUi(true);
}
 
function pg_flowUploadMenuPoint() {
  const shown = e => { const r = e.getBoundingClientRect(), st = getComputedStyle(e); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'; };
  const label = e => ((e.innerText || e.textContent || '') + ' ' + (e.getAttribute('aria-label') || '')).replace(/\s+/g, ' ').trim();
  const items = Array.from(document.querySelectorAll('[role="menuitem"], [role="option"], button, li, [role="button"]')).filter(shown)
    .filter(e => /^(?:upload(?: media| images?| files?| from (?:your )?(?:computer|device))?|add (?:media|from (?:your )?computer))$/i.test(label(e).replace(/^\S{1,24}\s+(?=upload|add)/i, '')))
    .sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height);
   
   
  const iconHit = items.length ? null : Array.from(document.querySelectorAll('button, [role="menuitem"], [role="button"]')).filter(shown)
    .find(e => Array.from(e.querySelectorAll('mat-icon, .material-icons, .material-symbols-outlined, .google-symbols, i'))
      .some(icon => (icon.textContent || '').trim() === 'upload'));
  const hit = items[0] || iconHit;
  if (!hit) return {ok: false, error: '"Upload media" not in the + menu'};
  const r = hit.getBoundingClientRect();
  return {ok: true, x: r.left + r.width / 2, y: r.top + r.height / 2, label: label(hit).slice(0, 40)};
}
 
function pg_flowAttachMark(names, settleMs, method) {
  window.__flowAttach = {state: 'working', want: names.length, names, start: Date.now(), stableSince: 0, settleMs: Number(settleMs) || 6000, method, error: null};
  return true;
}
async function flowUploadReal(tabId, files, settleMs) {
  if (!chrome.debugger?.onEvent || !chrome.downloads?.download) return {ok: false, error: 'debugger or downloads not available'};
  if (!await flowFileAccessAllowed()) return {ok: false, error: '"Allow access to file URLs" is off for 0xFlow'};
   
   
  const openMenu = async () => {
    const plus = await exec(tabId, pg_flowAttachStart, [[], settleMs, FLOW_SELECTORS, 'point']).catch(() => null);
    if (!plus?.point) return {ok: false, error: plus?.error || 'the + button was not found'};
    await flowCdpClick(tabId, plus.point.x, plus.point.y); await sleep(400);
    let at = await exec(tabId, pg_flowUploadMenuPoint, []).catch(() => null);
    for (let wait = 0; !at?.ok && wait < 5; wait++) { await sleep(400); at = await exec(tabId, pg_flowUploadMenuPoint, []).catch(() => null); }
    if (!at?.ok) { await flowCdpEscape(tabId); await sleep(300); }
    return at || {ok: false, error: 'menu not read'};
  };
  const token = {};
  flowUploadBusy.set(token, tabId);
  let paths;
  try { paths = await flowUploadTempSave(files); }
  catch (e) { flowUploadBusy.delete(token); await flowUploadTempCleanup(); return {ok: false, error: String(e?.message || e)}; }
  const target = {tabId}, send = (method, params) => chrome.debugger.sendCommand(target, method, params);
  let chooser = null, wake = null, sent = 0;
  const onEvent = (source, method, params) => { if (source?.tabId === tabId && !source.sessionId && method === 'Page.fileChooserOpened') { chooser = params; wake?.(); } };
  chrome.debugger.onEvent.addListener(onEvent);
  try {
    await send('Page.enable');
    await send('Page.setInterceptFileChooserDialog', {enabled: true});
     
    for (let round = 0; sent < paths.length && round < paths.length; round++) {
      const point = await openMenu();
      if (!point.ok) { if (!round) return {ok: false, error: point.error}; break; }
      chooser = null;
      await flowCdpClick(tabId, point.x, point.y);
      if (!chooser) await new Promise(resolve => { wake = resolve; setTimeout(resolve, 4000); });
      wake = null;
      if (!chooser?.backendNodeId) { await flowCdpEscape(tabId); await sleep(300); if (!round) return {ok: false, error: 'Chrome\'s file picker did not open after "Upload media"'}; break; }
      const take = chooser.mode === 'selectMultiple' ? paths.slice(sent) : paths.slice(sent, sent + 1);
      await send('DOM.setFileInputFiles', {files: take, backendNodeId: chooser.backendNodeId});
      sent += take.length;
      if (sent < paths.length) await sleep(800);
    }
    if (sent < paths.length) log(`Flow upload: ${sent} of ${paths.length} photos went in through "Upload media"; the readiness check retries the rest.`);
    await exec(tabId, pg_flowAttachMark, [files.map(x => x.name), settleMs, 'upload-media']);
     
    setTimeout(() => { flowUploadBusy.delete(token); flowUploadTempCleanup().catch(() => {}); }, 10 * 60000);
    return {ok: true, sent};
  } finally {
    chrome.debugger.onEvent.removeListener(onEvent);
    await send('Page.setInterceptFileChooserDialog', {enabled: false}).catch(() => {});
    if (!sent) { flowUploadBusy.delete(token); await flowUploadTempCleanup().catch(() => {}); }
  }
}

 
 
 
 
function flowReplyWatch(tabId, mimePattern) {
  const send = (method, params, sessionId) => chrome.debugger.sendCommand(sessionId ? {tabId, sessionId} : {tabId}, method, params);
  const buffers = {maxResourceBufferSize: 64 * 1048576, maxTotalBufferSize: 192 * 1048576};
  const replies = new Map(), seen = new Map(), workers = new Set(), held = [];
  let on = false, readError = '', paused = 0, fetchOn = false;
   
   
  const onEvent = (source, method, params) => {
    if (source?.tabId !== tabId || !params) return;
    const sid = source.sessionId || '', key = `${sid}|${params.requestId}`;
    if (method === 'Fetch.requestPaused' && !sid) {
      paused++;
       
       
      const type = (params.responseHeaders || []).find(h => /^content-type$/i.test(h.name))?.value || '';
      const keep = params.responseStatusCode === 200 && mimePattern.test(type);
      (keep ? send('Fetch.getResponseBody', {requestId: params.requestId}).then(body => {
        if (body?.body) held.unshift(body.base64Encoded ? base64ToBuffer(body.body) : new TextEncoder().encode(body.body).buffer);
        held.length = Math.min(held.length, 3);
      }).catch(e => { readError = 'copy: ' + String(e?.message || e).slice(0, 60); }) : Promise.resolve())
        .finally(() => send('Fetch.continueRequest', {requestId: params.requestId}).catch(() => {}));
    } else if (method === 'Target.attachedToTarget') {
      if (/worker/i.test(params.targetInfo?.type || '') && params.sessionId) { workers.add(params.sessionId); send('Network.enable', buffers, params.sessionId).catch(() => {}); }
    } else if (method === 'Network.responseReceived') {
      const r = params.response || {};
      if (seen.size < 30 && (params.type !== 'Image' || /^image\//i.test(mimePattern.source))) seen.set(key, {where: sid ? 'worker' : 'page', type: params.type || '?', status: r.status, mime: r.mimeType || '?', size: 0, end: ''});
      if (r.status === 200 && mimePattern.test(r.mimeType || '')) replies.set(key, {sid, requestId: params.requestId, done: false, size: 0});
    } else if (method === 'Network.loadingFinished') {
      if (seen.has(key)) Object.assign(seen.get(key), {size: params.encodedDataLength || 0, end: 'done'});
      if (replies.has(key)) Object.assign(replies.get(key), {done: true, size: params.encodedDataLength || 0});
    } else if (method === 'Network.loadingFailed' && seen.has(key)) {
      seen.get(key).end = String(params.errorText || 'failed').slice(0, 40);
    }
  };
  const stop = () => {
    if (!on) return;
    on = false;
    chrome.debugger.onEvent.removeListener(onEvent);
    for (const sid of workers) { send('Network.disable', undefined, sid).catch(() => {}); send('Target.detachFromTarget', {sessionId: sid}).catch(() => {}); }
    workers.clear();
    send('Fetch.disable').catch(() => {});
    send('Target.setAutoAttach', {autoAttach: false, waitForDebuggerOnStart: false, flatten: true}).catch(() => {});
    send('Network.disable').catch(() => {});
  };
  return {
    async start() {
      if (!chrome.debugger?.onEvent || on) return;
      chrome.debugger.onEvent.addListener(onEvent);
      try { await send('Network.enable', buffers); on = true; }
      catch { chrome.debugger.onEvent.removeListener(onEvent); return; }
      await send('Fetch.enable', {patterns: ['Fetch', 'XHR'].map(resourceType => ({urlPattern: '*', resourceType, requestStage: 'Response'}))})
        .then(() => { fetchOn = true; }).catch(e => { readError = 'pass-through off: ' + String(e?.message || e).slice(0, 60); });
      await send('Target.setAutoAttach', {autoAttach: true, waitForDebuggerOnStart: false, flatten: true,
        filter: [{type: 'worker'}, {type: 'shared_worker'}, {type: 'service_worker'}]}).catch(() => {});
    },
     
    async bytes(size) {
      if (!on || !(size > 0)) { stop(); return null; }
      try {
        for (let i = 0; i < 20 && !held.some(b => b.byteLength === size) && [...replies.values()].some(r => !r.done); i++) await new Promise(r => setTimeout(r, 250));
        const copy = held.find(b => b.byteLength === size);
        if (copy) return copy;
        if (held.length) readError = 'copied ' + held.map(b => b.byteLength).join('/') + ' bytes, saved file ' + size;
        const candidates = [...replies.values()].reverse().filter(reply => reply.done && (!reply.size || Math.abs(reply.size - size) < 262144)).slice(0, 6);
        for (const reply of candidates) {
          const body = await send('Network.getResponseBody', {requestId: reply.requestId}, reply.sid).catch(e => { readError = readError || 'read: ' + String(e?.message || e).slice(0, 60); return null; });
          if (!body?.body || !body.base64Encoded) { if (body) readError = readError || 'read: reply came back as text'; continue; }
          const buf = base64ToBuffer(body.body);
          if (buf.byteLength === size) return buf;
          readError = readError || `read ${buf.byteLength} bytes, saved file ${size}`;
        }
        return null;
      } finally { stop(); }
    },
     
    summary() {
      if (!seen.size) return (on || workers.size ? 'no replies seen' : 'reply watch was not running') + (readError ? '; ' + readError : '');
      const mb = n => n ? `${(n / 1048576).toFixed(1)} MB` : 'no size';
      return [...seen.values()].slice(-8).map(s => `${s.where} ${s.type} ${s.status} ${s.mime} ${mb(s.size)}${s.end && s.end !== 'done' ? ' ' + s.end : ''}`).join('; ') + (readError ? '; ' + readError : '') + `; pass-through ${fetchOn ? paused + ' paused' : 'off'}`;
    },
    stop,
  };
}

 
 
 
 
async function flowExecWithRealClick(tabId, fn, args = [], {clicks = 1, waitMs = 0} = {}) {
  if (!chrome.debugger || flowMobileUa()) return exec(tabId, fn, args);
  let result = await exec(tabId, fn, [...args, true]);
  for (let n = 0; n < clicks && result?.clickAt; n++) {
    await flowCdpClick(tabId, result.clickAt.x, result.clickAt.y);
    const until = Date.now() + waitMs;
    do { await sleep(waitMs ? 400 : 0); result = await exec(tabId, fn, [...args, true]); } while (result?.clickAt && Date.now() < until);
  }
  if (result?.clickAt) { const { clickAt, ...rest } = result; return {...rest, ok: false, error: rest.error || 'Flow did not react to the click'}; }
  return result;
}

function flowMobileUa() {
  return typeof navigator !== 'undefined' && (!!navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || ''));
}
 
function pg_flowEnterSubmitReady() {
  const active = document.activeElement;
  const editor = active?.closest?.('[contenteditable="true"], [role="textbox"], textarea');
  if (!editor) return false;
  const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  return !Array.from(document.querySelectorAll('[role="listbox"], [role="menu"], [role="dialog"], .cdk-overlay-pane')).some(visible);
}
async function flowCdpEnter(tabId) {
  const target = {tabId};
  let attached = false;
  try { await chrome.debugger.attach(target, '1.3'); attached = true; }
  catch (e) { if (!/another debugger|already attached/i.test(String(e?.message || e))) throw e; }
  try {
    const key = {key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13};
    await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {type: 'rawKeyDown', ...key});
    await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {type: 'char', ...key, text: '\r', unmodifiedText: '\r'});
    await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {type: 'keyUp', ...key});
  } finally { if (attached) await chrome.debugger.detach(target).catch(() => {}); }
}

async function flowCdpEscape(tabId) {
  const target = {tabId};
  let attached = false;
  try { await chrome.debugger.attach(target, '1.3'); attached = true; }
  catch (e) { if (!/another debugger|already attached/i.test(String(e?.message || e))) throw e; }
  try { await cdpEscape((method, params) => chrome.debugger.sendCommand(target, method, params)); }
  finally { if (attached) await chrome.debugger.detach(target).catch(() => {}); }
}

 
async function flowCdpClick(tabId, x, y, connected = false, resolvePoint) {
  const target = { tabId };
  if (connected) return cdpMouseClick((method, params) => chrome.debugger.sendCommand(target, method, params), x, y);
  let attached = false;
  try {
    await chrome.debugger.attach(target, '1.3');
    attached = true;
  } catch (e) {
    const message = String(e && e.message ? e.message : e);
    if (!/another debugger|already attached/i.test(message)) throw e;
  }
  try {
     
    if (resolvePoint) {
      const point = await resolvePoint();
      if (!point) return false;
      ({ x, y } = point);
    }
    await cdpMouseClick((method, params) => chrome.debugger.sendCommand(target, method, params), x, y);
    return true;
  } finally {
    if (attached) await chrome.debugger.detach(target).catch(() => {});
  }
}

 
function pg_flowModelDropdown() {
  const visible = element => { const rect = element.getBoundingClientRect(); const style = getComputedStyle(element); return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'; };
   
   
  const drops = Array.from(document.querySelectorAll('button, [role="button"]')).filter(visible)
    .filter(element => (element.getAttribute('aria-label') === 'Select model family' || /arrow_drop_down/.test(element.innerText || '')) && element.closest('flow-prompt-box-settings, .cdk-overlay-container, [role="dialog"], [role="menu"]'))
    .filter(element => !/^aspect ratio/i.test(element.getAttribute('aria-label') || '') && !element.classList.contains('aspect-ratio-menu-trigger'));
  const button = drops.find(element => element.getAttribute('aria-label') === 'Select model family') || drops.find(element => /model/i.test(element.getAttribute('aria-label') || '')) || drops[0];
  if (!button) return {ok:false, error:'Flow model selector not found'};
  const rect = button.getBoundingClientRect();
  return {ok:true, text:String(button.innerText || '').replace(/arrow_drop_down/g, '').replace(/\s+/g, ' ').trim(), x:rect.left + rect.width / 2, y:rect.top + rect.height / 2};
}

 
 
function pg_flowImageAspectMenu(exact) {
  const visible = element => { const rect = element.getBoundingClientRect(); const style = getComputedStyle(element); return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'; };
  const point = element => { const rect = element.getBoundingClientRect(); return {x: rect.left + rect.width / 2, y: rect.top + rect.height / 2}; };
  const trigger = Array.from(document.querySelectorAll('button, [role="button"]')).filter(visible)
    .find(element => (/^aspect ratio/i.test(element.getAttribute('aria-label') || '') || element.classList.contains('aspect-ratio-menu-trigger')) && element.closest('.cdk-overlay-container, [role="dialog"]'));
  if (!trigger) return {ok: false, error: 'no aspect ratio menu'};
  const current = ((trigger.getAttribute('aria-label') || '').match(/(\d+\s*:\s*\d+)/) || String(trigger.innerText || '').match(/(\d+\s*:\s*\d+)/) || [])[1]?.replace(/\s+/g, '') || '';
  const items = Array.from(document.querySelectorAll('[role="menuitemradio"], [role="menuitem"]')).filter(visible);
  const item = exact ? items.find(element => (String(element.innerText || '').trim().match(/^(\d+\s*:\s*\d+)/) || [])[1]?.replace(/\s+/g, '') === exact) : null;
  return {ok: true, current, open: items.length > 0, ...point(trigger), item: item ? point(item) : null};
}

 
function pg_flowLengthSlider() {
  const visible = element => { const rect = element.getBoundingClientRect(); const style = getComputedStyle(element); return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'; };
  const scope = element => element.closest('.cdk-overlay-container, [role="dialog"], [role="menu"], [data-radix-popper-content-wrapper]');
  const el = Array.from(document.querySelectorAll('[role="slider"], input[type="range"]')).filter(visible).find(scope);
  if (!el) return {ok:false, error:'no length slider'};
  const num = value => value === null || value === undefined || value === '' ? NaN : Number(value);
  let min = num(el.getAttribute('aria-valuemin') ?? el.min), max = num(el.getAttribute('aria-valuemax') ?? el.max), now = num(el.getAttribute('aria-valuenow') ?? el.value);
  const label = (String(scope(el).innerText || "").match(/(\d{1,2})\s*Sec\b/i) || [])[1];
  if (!Number.isFinite(now) && label) now = Number(label);
   
   
  if (label && min === 0 && [1, 12, 100].includes(max)) { min = 3; max = 15; }
   
   
  else if (label && Number.isInteger(min) && Number.isInteger(max) && Number.isInteger(now) && Number(label) !== now && max - min <= 20) {
    const shift = Number(label) - now; min += shift; max += shift; now = Number(label);
  }
  if (!Number.isFinite(min)) min = 3;
  if (!Number.isFinite(max)) max = 15;
  if (label && min === 3 && max === 15) now = Number(label);
   
  let track = el;
  if (el.tagName !== 'INPUT') { for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) { if (node.getBoundingClientRect().width > el.getBoundingClientRect().width * 3) { track = node; break; } } }
  const rect = track.getBoundingClientRect(), thumb = el.getBoundingClientRect(), pad = el.tagName === 'INPUT' ? 8 : thumb.width / 2;
  return {ok:true, min, max, now, label: label ? Number(label) : null, left: rect.left + pad, right: rect.right - pad, y: thumb.top + thumb.height / 2};
}

 
 
function pg_flowImageSettingsOption(exact, modelMenu = false) {
  const normalize = value => {
    const text = String(value || '').trim().replace(/\s+/g,' ').toLowerCase();
     
    return modelMenu ? text.replace(/^[^\p{L}\p{N}]+/u,'') : text;
  };
  const wanted = normalize(exact);
  const visible = el => {
    const rect = el.getBoundingClientRect(), style = getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const modelAnchor = document.querySelectorAll('button[aria-label="Select model family"]');
  const settings = Array.from(modelAnchor).find(visible)?.closest('flow-prompt-box-settings, .cdk-overlay-pane, [role="dialog"], [role="menu"]');
  const candidates = modelMenu
    ? document.querySelectorAll('.cdk-overlay-pane [role="menuitem"], .cdk-overlay-pane [role="menuitemradio"], .cdk-overlay-pane [role="option"], .cdk-overlay-pane button[role="radio"], .cdk-overlay-pane button[mat-menu-item], .cdk-overlay-pane button.mat-mdc-menu-item, [role="menu"] [role="menuitem"], flow-prompt-box-settings button[role="radio"]')
    : settings?.querySelectorAll('mat-button-toggle button[role="radio"][aria-checked], button.mat-button-toggle-button[role="radio"][aria-checked]') || [];
  const matches = Array.from(candidates).filter(el => visible(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && normalize(el.innerText || el.textContent) === wanted);
  if(matches.length !== 1)return {ok:false};
  const option = matches[0], rect = option.getBoundingClientRect();
  return {ok:true,selected:option.getAttribute('aria-checked') === 'true',x:rect.left + rect.width / 2,y:rect.top + rect.height / 2};
}

const loggedFlowPreferences = new Set();
function logModelPreference(model, confirmed) {
  if (!model) return;
   
  if (!confirmed && loggedFlowPreferences.has(`model:${model}:true`)) return;
  const key = `model:${model}:${confirmed}`;
  if (loggedFlowPreferences.has(key)) return;
  loggedFlowPreferences.add(key);
  log(confirmed ? `Flow model "${model}" confirmed in the settings chip.`
    : `Flow model "${model}" could not be confirmed in the settings chip; Flow may keep its current model.`);
}

function pg_flowCommandChipPoint() {
  const visible = el => {
    const r = el.getBoundingClientRect(), style = window.getComputedStyle(el);
    return r.width > 0 && r.height > 0 && style.display !== 'none' &&
      style.visibility !== 'hidden' && style.opacity !== '0';
  };
  const chips = [...document.querySelectorAll('flow-direct-command-chip')].filter(visible);
  if (!chips.length) return null;
  const editor = [...document.querySelectorAll('textarea,[contenteditable="true"],[role="textbox"]')]
    .filter(visible).sort((a,b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0];
  const box = editor?.getBoundingClientRect();
  for (const chip of chips) {
    const r = chip.getBoundingClientRect();
    if (box ? (r.bottom < box.top - 110 || r.top > box.bottom + 100 ||
      r.right < box.left - 30 || r.left > box.right + 30) : r.top < window.innerHeight / 2) continue;
    for (const button of chip.querySelectorAll('button,[role="button"]')) {
      if (!visible(button) || button.disabled || button.getAttribute('aria-disabled') === 'true') continue;
      if (![button.getAttribute('aria-label'), button.innerText || button.textContent]
        .some(label => /^remove\s+command$/i.test((label || '').trim()))) continue;
      const b = button.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (hit && button.contains(hit)) return {x, y};
    }
    return {blocked: true};
  }
  return null;
}

async function flowRemoveCommandChip(tabId, promptState = {}, checkActive = () => {}) {
  let removed = false;
  for (let attempt = 0; attempt <= 2; attempt++) {
    checkActive();
    const point = await exec(tabId, pg_flowCommandChipPoint, []);
    if (!point) {
      if (removed && !promptState.logged) {
        log("Flow's prompt box held a command chip; removed it so the settings and frame boxes show.");
        promptState.logged = true;
      }
      return;
    }
    promptState.seen = true;
    if (attempt === 2) throw Error('Remove the Flow command chip (the X in the prompt box), then press Retry.');
    if (!point.blocked) {
      checkActive();
      await flowCdpClick(tabId, point.x, point.y, true);
      removed = true;
    }
    await sleep(500);
  }
}

async function flowSetupViaDebugger(tabId, opts) {
  if (!chrome.debugger) throw new Error('Chrome debugger permission is not available for Flow settings clicks');
  const target = { tabId };
  let attached = false;
  try {
    await chrome.debugger.attach(target, '1.3');
    attached = true;
  } catch (e) {
    const message = String(e && e.message ? e.message : e);
    if (!/another debugger|already attached/i.test(message)) throw e;
  }
  const sendCmd = (method, params) => chrome.debugger.sendCommand(target, method, params);
  try {
    const mode = (opts && opts.mode) || 'video';
    const videoFamily = mode === 'video' || mode === 'frames' || mode === 'ingredients';
    const aspectRatio = (opts && opts.aspectRatio) || 'portrait';
    const durationSeconds = String((opts && opts.durationSeconds) || 8);
    const outputCount = String((opts && opts.outputCount) || 1);
    const resolutionMap = { '360p': '360p', '720p': '720p', '1080p': '1080p', '2k': '2k', '4k': '4k' };
    const resolutionExact = resolutionMap[opts && opts.videoResolution] || null;
    const imageShape = mode === 'image' && opts?.imageShape && FLOW_IMAGE_SHAPES.includes(opts.imageShape) ? opts.imageShape : '';
    const aspectExact = imageShape || (aspectRatio === 'landscape' ? '16:9' : aspectRatio === 'square' ? '1:1' : '9:16');
     
     
    const want = [];
     
     
    const requestedModel = String((opts && opts.model) || '').trim();
    const model = mode === 'image' && requestedModel === 'Nano Banana Pro' ? 'Nano Banana 3' : requestedModel;
    const imageModelLabel = model === 'Nano Banana 2' ? 'Nano Banana 2.1' : model;
    const strictLowerPriority = videoFamily && model.toLowerCase().replace(/[^a-z0-9.]/g,'') === 'veo3.1litelowerpriority';
    if(strictLowerPriority&&!['4','6','8'].includes(durationSeconds))return {ok:false,durationUnavailable:true,error:'duration unavailable: Veo 3.1 - Lite [Lower Priority] supports 4s, 6s or 8s. Choose a supported duration before restarting.'};
    if (videoFamily) {
      want.push({ label: 'mode', exact: 'video' });
      if (mode === 'frames') want.push({ label: 'video type', exact: 'frames' });
      if (mode === 'ingredients') want.push({ label: 'video type', exact: 'ingredients' });
      want.push({ label: 'aspect', exact: aspectExact });
      want.push({ label: 'duration', exact: `${durationSeconds}s` });
      want.push({ label: 'outputs', exact: `x${outputCount}` });
      if (resolutionExact) want.push({ label: 'resolution', exact: resolutionExact });
    } else if (mode === 'image') {
      want.push({ label: 'mode', exact: 'image' });
       
      want.push({ label: 'outputs', exact: `x${outputCount}` });
    }
    let lastChip = '';
     
     
    let durationOffered = false, flowModelName = '', forceModeClick = false;
     
     
    await cdpEscape(sendCmd).catch(() => {});
    await sleep(300);
     
     
    if (mode !== 'agent' && typeof pg_flowAgentChip === 'function') {
       
       
      const panel = await exec(tabId, pg_flowCloseAgentPanel, [!!chrome.debugger && !flowMobileUa()]).catch(() => null);
      if (panel?.clickAt) await flowCdpClick(tabId, panel.clickAt.x, panel.clickAt.y);
      if (panel?.closed) { log('Flow opened its Agent side panel; closed it to use the normal prompt box.'); await sleep(1500); }
      const agentChip = await exec(tabId, pg_flowAgentChip, []).catch(() => null);
      if (agentChip?.pressed) {
        await cdpMouseClick(sendCmd, agentChip.x, agentChip.y);
        await sleep(1200);
        const after = await exec(tabId, pg_flowAgentChip, []).catch(() => null);
        log(after?.pressed ? 'Flow Agent is switched on and could not be turned off; turn off Agent in Flow, then press Retry.' : 'Flow Agent was switched on; turned it off so the settings and frame slots show.');
      }
    }
    const typeName = mode === 'frames' ? 'Frames' : mode === 'ingredients' ? 'Ingredients' : '';
    if (mode !== 'agent' && typeof flowRemoveCommandChip === 'function') {
      try { await flowRemoveCommandChip(tabId, opts.commandChip); }
      catch (e) { return {ok:false, error:e.message}; }
    }
    let typeConfirmed = !typeName;
    for (let pass = 1; pass <= 3; pass++) {
      if (mode === 'agent') {
         
         
         
        const chip = typeof pg_flowAgentChip === 'function' ? await exec(tabId, pg_flowAgentChip, []).catch(() => null) : null;
        const pt = chip ? { ok: true, x: chip.x, y: chip.y, pressed: chip.pressed ? 'true' : 'false' }
          : await exec(tabId, pg_flowOptionPoint, ['agent', 'settings trigger|add ingredients|start generation|upload|import|browse', true]);
        if (pt && pt.ok && pt.pressed !== 'true') {
          await cdpMouseClick(sendCmd, pt.x, pt.y);
          await sleep(400);
          return { ok: true, settingsText: 'agent' };
        }
        if (pt && pt.ok) return { ok: true, settingsText: 'agent already on' };
        lastChip = 'agent toggle not found';
        await sleep(700);
        continue;
      }
      const trigger = await exec(tabId, pg_flowSettingsTriggerPoint, []);
      if (!trigger || !trigger.ok) {
        lastChip = trigger ? trigger.error : 'no response';
        await sleep(700);
        continue;
      }
      lastChip = trigger.text;
      await cdpMouseClick(sendCmd, trigger.x, trigger.y);
      await sleep(500);
      const clicked = [], kept = [], missing = [];
      let imageAspectNow = '';
       
      const compactText = value => String(value || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
      const imageModelMatches = value => compactText(value) === compactText(imageModelLabel);
      const modelMatches = value => strictLowerPriority ? compactText(String(value||'').replace(/\bvolume_up\b/gi,''))===compactText(model) : mode==='image'?imageModelMatches(value):compactText(value).includes(compactText(model));
      for (const w of want) {
        const pt = await exec(tabId, pg_flowOptionPoint, [w.exact, FLOW_OPTION_REJECT]);
        if (pt && pt.ok) {
           
           
           
          if (pt.selected && !(w.label === 'mode' && forceModeClick)) { kept.push(w.label); if (w.label === 'duration') durationOffered = true; continue; }
          await cdpMouseClick(sendCmd, pt.x, pt.y);
          clicked.push(w.label);
          if (w.label === 'duration') durationOffered = true;
          await sleep(w.label === 'mode' ? 600 : 250);
        } else missing.push(w.label);
      }
      if (videoFamily && !durationOffered && clicked.length) {
        const current = await exec(tabId, pg_flowModelDropdown, []).catch(() => null);
        if (current?.ok) flowModelName = current.text;
      }
       
       
      let modelConfirmed = false;
       
      if (model && (videoFamily || mode === 'image')) {
        let dropdown = await exec(tabId, pg_flowModelDropdown, []);
        modelConfirmed = !!dropdown?.ok && modelMatches(dropdown.text);
        if (dropdown?.ok && !modelConfirmed) {
          await cdpMouseClick(sendCmd, dropdown.x, dropdown.y);
          await sleep(400);
          let pt = mode === 'image'
            ? await exec(tabId, pg_flowImageSettingsOption, [imageModelLabel, true])
            : await exec(tabId, pg_flowOptionPoint, [model, 'arrow_drop_down|settings trigger|start generation|upload']);
          if(strictLowerPriority&&!pt?.ok)pt=await exec(tabId,pg_flowOptionPoint,[model.replace('[Lower Priority]','(Lower Priority)'),'arrow_drop_down|settings trigger|start generation|upload']);
           
           
          if (!pt?.ok && videoFamily && typeof flowModelLeaving === 'function' && flowModelLeaving(model)) {
            pt = await exec(tabId, pg_flowOptionPoint, ['Omni 1.2 Flash', 'arrow_drop_down|settings trigger|start generation|upload']);
            if (pt?.ok) log(`Flow no longer offers ${model}; using Omni 1.2 Flash for this prompt. Choose Omni 1.2 Flash in Settings to stop this message.`);
          }
          if (pt?.ok) { await cdpMouseClick(sendCmd, pt.x, pt.y); await sleep(400); clicked.push('model'); }
          else { await cdpEscape(sendCmd); await sleep(200); }
          dropdown = await exec(tabId, pg_flowModelDropdown, []);
          modelConfirmed = !!dropdown?.ok && modelMatches(dropdown.text);
        }
      }
      if(mode === 'image' && (!model || modelConfirmed)){
         
        let menu = typeof pg_flowImageAspectMenu !== 'undefined'
          ? await exec(tabId, pg_flowImageAspectMenu, [aspectExact]).catch(() => null) : null;
        if(menu?.ok){
          imageAspectNow = menu.current;
          if(imageAspectNow === aspectExact)kept.push('aspect');
          else {
            if(!menu.item && !menu.open){
              await cdpMouseClick(sendCmd, menu.x, menu.y);
              await sleep(400);
              menu = await exec(tabId, pg_flowImageAspectMenu, [aspectExact]).catch(() => null);
            }
            if(menu?.item){
              await cdpMouseClick(sendCmd, menu.item.x, menu.item.y);
              await sleep(400);
            }else if(menu?.open){
              await cdpEscape(sendCmd);
              await sleep(200);
            }
            imageAspectNow = (await exec(tabId, pg_flowImageAspectMenu, ['']).catch(() => null))?.current || '';
            if(imageAspectNow === aspectExact)clicked.push('aspect');
            else missing.push('aspect');
          }
        }else if(!imageShape){
           
          const point = await exec(tabId, pg_flowOptionPoint, [aspectExact,FLOW_OPTION_REJECT]);
          if(point?.selected)kept.push('aspect');
          else if(point?.ok){await cdpMouseClick(sendCmd, point.x, point.y);await sleep(250);clicked.push('aspect');}
          else missing.push('aspect');
        }
        const imageOptions = [];
        if((!model || model === 'Nano Banana 3') && ['1k','2k'].includes(opts?.imageResolution)) imageOptions.push(['Image resolution',opts.imageResolution]);
        if(['Nano Banana 3','Nano Banana 2'].includes(model) && ['Low','Medium','High'].includes(opts?.imageThinking)) imageOptions.push(['Thinking level',opts.imageThinking]);
        for(const [label,exact] of imageOptions){
          let option;
          try {
            option = await exec(tabId, pg_flowImageSettingsOption, [exact]);
            if(option?.ok && !option.selected){
              await cdpMouseClick(sendCmd, option.x, option.y);
              await sleep(250);
              option = await exec(tabId, pg_flowImageSettingsOption, [exact]);
              if(option?.selected){clicked.push(label);continue;}
            } else if(option?.selected){kept.push(label);continue;}
          } catch {   }
          const key = 'image-option:' + label + ':' + exact;
          if(!loggedFlowPreferences.has(key)){
            loggedFlowPreferences.add(key);
            log('Flow ' + label.toLowerCase() + ' "' + exact + '" could not be confirmed; Flow will use its current setting.');
          }
        }
      }
       
       
      if (videoFamily && !clicked.includes('duration') && !kept.includes('duration') && typeof pg_flowLengthSlider === 'function') {
        const wantSeconds = Number(durationSeconds);
        let slider = await exec(tabId, pg_flowLengthSlider, []).catch(() => null);
        if (slider?.ok && wantSeconds >= slider.min && wantSeconds <= slider.max) {
          if (slider.now !== wantSeconds) {
            const frac = (wantSeconds - slider.min) / Math.max(1, slider.max - slider.min);
            await cdpMouseClick(sendCmd, slider.left + frac * (slider.right - slider.left), slider.y);
            await sleep(300);
          }
          for (let step = 0; step < 20; step++) {
            slider = await exec(tabId, pg_flowLengthSlider, []).catch(() => null);
            if (!slider?.ok || slider.now === wantSeconds || !Number.isFinite(slider.now)) break;
            const right = slider.now < wantSeconds, key = right ? 'ArrowRight' : 'ArrowLeft', code = right ? 39 : 37;
            await sendCmd('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
            await sendCmd('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
            await sleep(150);
          }
          if (slider?.ok && slider.now === wantSeconds) { durationOffered = true; clicked.push('duration'); }
        } else if (slider?.ok) {
          durationOffered = false; flowModelName = flowModelName || (await exec(tabId, pg_flowModelDropdown, []).catch(() => null))?.text || '';
        }
      }
       
      if (typeName) {
        const type = await exec(tabId, pg_flowOptionPoint, [mode, FLOW_OPTION_REJECT]);
        typeConfirmed = !missing.includes('video type') && type?.ok && (type.selected === true || type.checked === 'true');
      }
      await cdpEscape(sendCmd);
      await sleep(300);
      if(strictLowerPriority&&!modelConfirmed)return {ok:false,modelUnavailable:true,error:'model unavailable: Veo 3.1 - Lite [Lower Priority] could not be confirmed on this Flow account. Queue paused; no paid model will be used. Check the model in Flow or choose another model explicitly.'};
      const chipPt = await exec(tabId, pg_flowSettingsTriggerPoint, []);
      lastChip = chipPt && chipPt.ok ? chipPt.text : lastChip;
      const chip = lastChip;
      const durationOk = new RegExp(`\\b${durationSeconds}s\\b`).test(chip);
      const outputOk = new RegExp(`\\bx${outputCount}\\b`).test(chip);
       
      const aspectOk = mode === 'image' && (imageShape || imageAspectNow) ? imageAspectNow === aspectExact : (aspectRatio === 'landscape'
        ? /16\s*:\s*9|crop_16_9/.test(chip)
        : aspectRatio === 'square' ? /1\s*:\s*1/.test(chip) : /9\s*:\s*16|crop_9_16/.test(chip));
      if (!typeConfirmed) {
        log(`Flow settings pass ${pass}: ${typeName} was not confirmed; chip shows "${chip}".`);
        continue;
      }
      if (videoFamily && durationOk && outputOk && aspectOk) {
         
         
         
        if (resolutionExact && !new RegExp(`\\b${resolutionExact}\\b`).test(chip)) {
          log(`Flow resolution preference ${resolutionExact} is not available on this account; Flow will use its current resolution.`);
        }
        logModelPreference(model, modelConfirmed || compactText(chip).includes(compactText(model)));
        return { ok: true, settingsText: chip, clicked, kept };
      }
       
       
       
      const imageCountOk = outputOk || !/\bx[1-4]\b/.test(chip);
      if (mode === 'image' && imageCountOk && (/image\s*·|\bimage\b|nano\s*banana|banana\s*pro/i.test(chip)) && !/video\s*·/.test(chip)) {
        const aspectLogKey = 'image-aspect:' + aspectExact;
        if (!aspectOk && !loggedFlowPreferences.has(aspectLogKey)) {
          loggedFlowPreferences.add(aspectLogKey);
          log('Flow image shape '+aspectExact+' could not be confirmed; keeping Flow\'s current ratio.');
        }
        if(model && !modelConfirmed) return {ok:false,error:`Flow image model "${model}" could not be confirmed. Select an available image model or choose Flow default.`};
        logModelPreference(model, modelConfirmed);
        return { ok: true, settingsText: chip, clicked, kept };
      }
      log(`Flow settings pass ${pass}: chip "${chip}" (clicked: ${clicked.join(', ') || 'none'}${kept.length ? `; already set: ${kept.join(', ')}` : ''}${missing.length ? `; not found: ${missing.join(', ')}` : ''}).`);
      if (mode === 'image' && /video\s*·/.test(chip)) {
         
         
        forceModeClick = true;
        await cdpEscape(sendCmd).catch(() => {});
        await sleep(300);
        await cdpEscape(sendCmd).catch(() => {});
        await sleep(1200);
      }
    }
    if (!typeConfirmed) return {ok:false, settingsText:lastChip,
      error:`Flow did not switch to ${typeName}; chip shows "${lastChip}"`};
    if (mode === 'agent') return { ok: false, error: `Flow Agent toggle not found: ${lastChip}` };
    if (mode === 'image') return { ok: false, settingsText: lastChip, error: !/video\s*·/.test(lastChip) && /\bx[1-4]\b/.test(lastChip) && !new RegExp(`\\bx${outputCount}\\b`).test(lastChip)
      ? `Flow image output count did not change to x${outputCount}; chip shows "${lastChip}"`
      : `Flow did not switch to Image mode; chip shows "${lastChip}"` };
     
     
    if (videoFamily && !durationOffered && flowModelName) {
      const fixed = (lastChip.match(/\b(\d{1,2})s\b/) || [])[1];
      return { ok: false, durationUnavailable: true, settingsText: lastChip,
        error: `duration unavailable: Flow's model "${flowModelName}" has no ${durationSeconds}s option in this mode${fixed ? ` (it makes ${fixed}s videos)` : ''}. Set Duration to ${fixed ? `${fixed}s` : 'a length Flow offers'} in the extension, or choose Omni 1.2 Flash (any length from 3s to 15s) as the Flow model, then press Start` };
    }
    return {
      ok: false,
      error: `Flow settings did not apply: wanted ${durationSeconds}s x${outputCount} ${aspectRatio}${resolutionExact ? ` ${resolutionExact}` : ''}, chip shows "${lastChip}"`,
      settingsText: lastChip,
    };
  } finally {
    if (attached) await chrome.debugger.detach(target).catch(() => {});
  }
}

 
 
 

 
 
 
 
 
 

async function pg_flowEnsureProject(pointOnly = false) {
  let clickAt = null;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textOf = (element) => `${element.innerText || ''} ${element.textContent || ''} ${element.getAttribute('aria-label') || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const clickElement = (element) => {
    if (!element) return false;
    const target = element.closest?.('button, [role="button"], a[href]') || element;
     
    if (pointOnly) { try { target.scrollIntoView?.({block: 'center', inline: 'center'}); } catch {   } const r = target.getBoundingClientRect(); clickAt = {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}; return true; }
    let nativeClicked = false;
    try {
      if (typeof target.click === 'function') {
        target.click();
        nativeClicked = true;
      }
    } catch {   }
    try {
      if (!nativeClicked && typeof HTMLElement !== 'undefined') {
        HTMLElement.prototype.click.call(target);
        nativeClicked = true;
      }
    } catch {   }
    const rect = target.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y) || target;
    let sent = false;
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      let event = null;
      if (type.startsWith('pointer') && typeof PointerEvent === 'function') {
        event = new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y });
      } else if (typeof MouseEvent === 'function') {
        event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
      } else if (typeof Event === 'function') {
        event = new Event(type, { bubbles: true, cancelable: true });
      }
      if (event) {
        hit.dispatchEvent(event);
        if (hit !== target) target.dispatchEvent(event);
        sent = true;
      }
    }
    return nativeClicked || sent;
  };
  const editor = () => Array.from(document.querySelectorAll('textarea, input[type="text"], [contenteditable="true"], [role="textbox"]'))
    .filter(visible)
    .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0] || null;
  if (/\/trash\b/i.test(location.href) || /trash is empty/i.test(document.body?.innerText || '')) {
    const back = Array.from(document.querySelectorAll('button, [role="button"], a[href], div, span'))
      .filter(visible)
      .map((item) => ({ item, text: textOf(item), rect: item.getBoundingClientRect() }))
      .filter(({ text }) => /\bback to\b|arrow_back/.test(text))
      .sort((a, b) => (a.rect.left + a.rect.top) - (b.rect.left + b.rect.top))[0];
    if (back) clickElement(back.item);
    else history.back();
    return { ok: false, creatingProject: true, error: 'Returning from Flow trash view', clickAt };
  }
  if (/\/project\//i.test(location.href)) {
    return editor()?{ ok: true, url: location.href, hasEditor: true }:{ok:false,waitingForEditor:true,error:'Waiting for Flow composer'};
  }
  let created = false;
  const newProject = Array.from(document.querySelectorAll('button, [role="button"]'))
    .filter(visible)
    .map((item) => ({ item, text: textOf(item) }))
    .filter(({ text }) => text.includes('new project'))
    .sort((a, b) => (a.text.length <= 24 && b.text.length > 24) ? -1 : 1)[0];
  if (newProject && !newProject.item.disabled && newProject.item.getAttribute('aria-disabled') !== 'true') {
    created = clickElement(newProject.item);
  } else if (!newProject) {
     
    const tourSkip = Array.from(document.querySelectorAll('button, [role="button"]'))
      .filter(visible)
      .find((item) => textOf(item) === 'skip' && Array.from(item.parentElement?.parentElement?.querySelectorAll('button, [role="button"]') || []).some((other) => /^next$/.test(textOf(other))));
    if (tourSkip && clickElement(tourSkip)) return { ok: false, creatingProject: false, error: 'Closing the Flow home tour', clickAt };
     
    const projectsTab = Array.from(document.querySelectorAll('[role="tab"]'))
      .filter(visible)
      .find((item) => item.getAttribute('aria-selected') !== 'true' && /(?:^|\s)projects$/i.test(String(item.innerText || '').replace(/\s+/g, ' ').trim()));
    if (projectsTab && clickElement(projectsTab)) return { ok: false, creatingProject: false, error: 'Opening Flow Projects tab', clickAt };
  }
  return { ok: false, creatingProject: created, error: created ? 'Creating Flow project' : 'Flow project editor not found', clickAt };
}

 
 
 
function pg_flowSettingsTriggerPoint() {
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textOf = (element) => `${element.innerText || ''} ${element.textContent || ''} ${element.getAttribute('aria-label') || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const candidates = Array.from(document.querySelectorAll('button, [role="button"], [aria-label]'))
    .filter(visible)
    .map((item) => ({ item, text: textOf(item), rect: item.getBoundingClientRect() }))
    .filter(({ text, rect }) =>
      rect.top > window.innerHeight * 0.5 &&
      (text.includes('settings trigger') || /video\s*·|image\s*·/.test(text)) &&
      !/agent|add ingredients|start generation|upload|new project/.test(text)
    )
    .sort((a, b) => {
      const score = (c) =>
        (c.text.includes('settings trigger') ? 9000 : 0) +
        (c.rect.width < 320 ? 500 : 0) + c.rect.left;
      return score(b) - score(a);
    });
  const best = candidates[0];
  if (!best) return { ok: false, error: 'Flow settings trigger not found' };
  try { best.item.scrollIntoView({ block: 'center', inline: 'center' }); } catch {   }
  const rect = best.item.getBoundingClientRect();
  return {
    ok: true,
    x: Math.max(1, Math.min(window.innerWidth - 2, rect.left + rect.width / 2)),
    y: Math.max(1, Math.min(window.innerHeight - 2, rect.top + rect.height / 2)),
    text: best.text,
  };
}

 
 
 
 
 
 
 
function pg_flowCloseAgentPanel(pointOnly = false) {
  const visible = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const panel = [...document.querySelectorAll('flow-agent-panel')].find(visible);
  if (!panel) return { closed: false };
  const close = [...panel.querySelectorAll('button')].filter(visible)
    .find(b => (b.innerText || '').trim().toLowerCase() === 'close' || /^close$/i.test(b.getAttribute('aria-label') || ''));
  if (!close) return { closed: false, error: 'Agent panel close button not found' };
  if (pointOnly) { const r = close.getBoundingClientRect(); return { closed: true, clickAt: {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)} }; }
  close.click();
  return { closed: true };
}

 
 
 
function pg_flowAgentChip() {
  const visible = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const chip = [...document.querySelectorAll('flow-agent-mode-switch button[aria-pressed]')].find(visible)
    || [...document.querySelectorAll('button.agent-mode-chip')].find(visible)
    || [...document.querySelectorAll('button[aria-pressed]')].find(e => visible(e) && /^agent$/i.test((e.innerText || '').trim()));
  if (!chip) return null;
  const r = chip.getBoundingClientRect();
  return { pressed: chip.getAttribute('aria-pressed') === 'true', x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function pg_flowOptionPoint(exactText, rejectSource, allowOutsideSelectable) {
  const wanted = String(exactText || '').toLowerCase().replace(/\s+/g, '');
  if (!wanted) return { ok: false, error: 'No option text given' };
  const reject = rejectSource ? new RegExp(rejectSource, 'i') : null;
   
   
   
   
   
  const SELECTABLE = '[role="radio"], [role="option"], [role="menuitemradio"], [role="menuitem"], [role="menu"], [role="listbox"], [role="dialog"]';
  const inSelectable = (item) => {
    if (!item || !item.closest) return false;
    return item.matches('[role="radio"], [role="option"], [role="menuitemradio"], [role="menuitem"]') ||
      !!item.closest(SELECTABLE);
  };
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textOf = (element) => `${element.innerText || ''} ${element.textContent || ''} ${element.getAttribute('aria-label') || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const candidates = Array.from(document.querySelectorAll('button, [role="button"], [role="radio"], [role="option"], [role="menuitemradio"], label, div, span'))
    .filter(visible)
    .map((item) => ({ item, text: textOf(item), rect: item.getBoundingClientRect() }))
    .filter(({ item, text, rect }) => {
      if (!allowOutsideSelectable && !inSelectable(item)) return false;
      if (reject && reject.test(text)) return false;
       
      if (/upload|import|open file|add media|browse/i.test(text)) return false;
      const compact = text.toLowerCase().replace(/\s+/g, '');
      if (compact === wanted) return true;
       
       
      return compact.includes(wanted) &&
        compact.length <= wanted.length + 40 &&
        rect.width > 0 && rect.width <= 280 &&
        rect.height > 0 && rect.height <= 64;
    })
    .sort((a, b) => {
      const score = (c) => {
        const compact = c.text.toLowerCase().replace(/\s+/g, '');
        return (compact === wanted ? 5000 : 0) +
          (c.rect.width <= 280 && c.rect.height <= 64 ? 1000 : 0) +
          (c.text.length <= 16 ? 500 : 0) - c.text.length;
      };
      return score(b) - score(a);
    });
  const best = candidates[0];
  if (!best) return { ok: false, error: `Option "${exactText}" not found in Flow settings` };
  try { best.item.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch {   }
  const rect = best.item.getBoundingClientRect();
  return {
    ok: true,
    x: Math.max(1, Math.min(window.innerWidth - 2, rect.left + Math.max(8, rect.width / 2))),
    y: Math.max(1, Math.min(window.innerHeight - 2, rect.top + Math.min(20, rect.height / 2))),
    text: best.text,
    pressed: best.item.getAttribute('aria-pressed'),
    checked: best.item.getAttribute('aria-checked'),
     
    selected: [best.item, best.item.closest('[role="radio"], [role="menuitemradio"], [role="option"], [role="tab"], button')].some(el => !!el && (
      el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-pressed') === 'true' ||
      /^(on|checked|active|selected)$/.test(el.getAttribute('data-state') || ''))),
  };
}

function pg_flowComposerReady() {
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const editor = Array.from(document.querySelectorAll('textarea, input[type="text"], [contenteditable="true"], [role="textbox"]'))
    .filter(visible)
    .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0] || null;
  const overlayText = Array.from(document.querySelectorAll('[role="listbox"], [role="menu"], [role="dialog"]'))
    .filter(visible)
    .map((item) => `${item.innerText || ''} ${item.textContent || ''}`.toLowerCase().replace(/\s+/g, ' ').trim())
    .filter((text) => /omni flash|veo 3|veo 3\.1|veo 2|4s|6s|8s|10s|x1|x2|x3|x4|nano banana/.test(text));
   
  const mobile = typeof navigator !== 'undefined' && (!!navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || ''));
  const settingsPanel = mobile && Array.from(document.querySelectorAll('flow-prompt-box-settings')).find(visible);
  if (settingsPanel) {
    const trigger = document.querySelector('button[aria-label="Settings trigger"]');
    if (visible(trigger)) trigger.click();
    return {ok:false, hasEditor:!!editor, overlayCount:Math.max(1,overlayText.length), overlayText, closingSettings:!!trigger};
  }
  return {
    ok: !!editor && overlayText.length === 0,
    hasEditor: !!editor,
    overlayCount: overlayText.length,
    overlayText: overlayText.slice(0, 2),
  };
}

function pg_nudgeMediaIntoView() {
  const videos = Array.from(document.querySelectorAll('video'));
  for (const video of videos) {
    try { video.preload = 'auto'; } catch {   }
    try { video.scrollIntoView({ block: 'center', inline: 'center' }); } catch {   }
  }
  try { window.scrollTo(0, Math.max(0, window.scrollY || 0)); } catch {   }
  return { videoCount: videos.length };
}

 
 
 
function pg_flowClearIngredientDraft() {
  const button = document.querySelector('button[aria-label="Clear prompt"]');
  if (!button) return null;
  const rect = button.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2, vv = window.visualViewport;
  const ox = Math.round(vv?.offsetLeft || 0), oy = Math.round(vv?.offsetTop || 0);
  const under = document.elementFromPoint(cx, cy), hitButton = under?.closest?.('button');
  const hit = hitButton === button ? 'clear button' : under ? `${under.tagName.toLowerCase()}${hitButton ? ` in button "${(hitButton.getAttribute('aria-label') || hitButton.innerText || '').trim().slice(0, 30)}"` : ''}` : 'nothing';
  return {x: cx - ox, y: cy - oy, hit, view: `page ${innerWidth}x${innerHeight}, visible ${Math.round(vv?.width || innerWidth)}x${Math.round(vv?.height || innerHeight)} at ${ox},${oy} zoom ${vv?.scale || 1}`};
}

 
function pg_flowBlurPromptEditor() {
  const active = document.activeElement;
  if (!active?.matches?.('textarea,input,[contenteditable="true"],[role="textbox"]')) return false;
  active.blur();
  return true;
}

 
function pg_flowClearDraftByScript(pointOnly = false) {
  const button = document.querySelector('button[aria-label="Clear prompt"]');
  if (!button || button.disabled) return false;
  if (pointOnly) { const r = button.getBoundingClientRect(); return {clickAt: {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}}; }
  button.click();
  return true;
}

 
 
 
function pg_flowStartResultTracking(key, expectedTiles = 1, kind = 'video', parallel = false, promptText = '') {
   
  const flowMarks = window.__flowStudioMarks || (window.__flowStudioMarks = {sub: new WeakMap(), res: new WeakMap()});
  const markOf = (el, kind) => (el && typeof el === 'object' && flowMarks[kind].get(el)) || null;
   
   
  const trackers = window.__flowStudioResultTrackers || (window.__flowStudioResultTrackers = {});
  if (!parallel) {
    window.__flowStudioResultTracker?.observer?.disconnect();
    for (const other of Object.values(trackers)) other.observer?.disconnect();
    window.__flowStudioResultTrackers = {};
  }
  const image = kind === 'image';
  const tiles = () => image
    ? Array.from(document.querySelectorAll('flow-grid-tile-container')).filter(tile => tile.querySelector('flow-image-tile'))
    : Array.from(document.querySelectorAll('flow-video-tile'));
  const progress = tile => /\b\d{1,3}\s*%/.test(tile.innerText || '');
   
   
   
   
   
  const claimed = tile => !!markOf(tile, 'sub');
   
   
  if (parallel ? tiles().some(tile => progress(tile) && !claimed(tile)) : tiles().some(progress)) return {ok:false,error:`Flow already has a rendering ${image ? 'image' : 'video'}. Wait for it to finish before submitting another prompt.`};
   
  const before = new Set(tiles());
  const allowed = Math.max(1, Number(expectedTiles) || 1);
  const norm = value => String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const virtual = () => !!document.querySelector?.('cdk-virtual-scroll-viewport, .virtual-scroll-container');
  const tracker = {key, kind, tile:null, tiles:[], identity:null, identities:{}, error:null, before, parallel:!!parallel, open:!!parallel,
    prompt:norm(promptText), allowed, slots:[], tilesFn:tiles};
  const previousImagePrompt = image && flowMarks.lastImagePrompt;
  const isPreviousImage = tile => {
    if (!previousImagePrompt || previousImagePrompt === tracker.prompt) return false;
    const title = norm(tile.querySelector?.('.footer-title')?.textContent).replace(/(?:…|\.{3})$/, '').trim();
    return !!title && (title === previousImagePrompt || (title.length >= 20 && previousImagePrompt.startsWith(title)))
      && !tracker.prompt.startsWith(title);
  };
  const active = () => Object.values(window.__flowStudioResultTrackers || {}).filter(owner => owner.kind === kind);
  const reservations = window.__flowStudioClaimReservations || (window.__flowStudioClaimReservations = new WeakMap());
  const mediaLink = tile => (tile.querySelector?.('a[href*="/edit/"]')
    || tile.closest?.('flow-grid-tile-container')?.querySelector?.('a[href*="/edit/"]'))?.getAttribute?.('href')?.split(/[?#]/)[0] || '';
   
  const promptMatches = (tile, owners) => {
    const text = norm(tile.innerText);
    let best = 0, matches = [];
    for (const owner of owners) {
      const start = owner.prompt.length >= 20 ? text.indexOf(owner.prompt.slice(0, 20)) : -1;
      if (start < 0) continue;
      let length = 20;
      while (length < owner.prompt.length && text[start + length] === owner.prompt[length]) length++;
      if (length > best) { best = length; matches = []; }
      if (length === best) matches.push(owner);
    }
    return matches;
  };
   
   
   
  const retag = () => {
    const owners = active(), list = tiles(), isVirtual = virtual();
    const claim = owners.find(owner => owner.open);
    if (claim) {
      const growth = list.length - claim.before.size;
      const newestFirst = window.__flowStudioNewTilesFirst !== false;
      list.forEach((tile, index) => {
        if (claim.before.has(tile) || claimed(tile) || reservations.has(tile)) return;
        if (isVirtual || growth <= 0 || (newestFirst ? index < growth : index >= list.length - growth)) {
          reservations.set(tile, claim.key);
        }
      });
    }
    for (const owner of owners) {
      owner.tiles.forEach((element, index) => {
        const slot = owner.slots[index];
        if (element?.isConnected && list.includes(element)) {
          slot.link ||= mediaLink(element);
          return;
        }
        const want = index ? owner.key + '#' + (index + 1) : owner.key;
        const available = tile => !claimed(tile) || markOf(tile, 'sub') === want;
        const byLink = slot.link ? list.filter(tile => available(tile) && mediaLink(tile) === slot.link) : [];
        const byPrompt = owner.allowed === 1 ? list.filter(tile => {
          if (!available(tile)) return false;
          const matches = promptMatches(tile, owners);
          if (matches.length !== 1 || matches[0] !== owner) return false;
           
          const reserved = reservations.get(tile);
          return !reserved || reserved === owner.key || owners.some(other => other.key === reserved && other.prompt);
        }) : [];
        const position = slot.front ? slot.index + (list.length - slot.total) : slot.index;
        const positional = !isVirtual && list[position];
        const safePosition = positional && available(positional)
          && (!reservations.has(positional) || reservations.get(positional) === owner.key)
          && promptMatches(positional, owners).every(other => other === owner);
        const candidate = byLink.length === 1 ? byLink[0] : byPrompt.length === 1 ? byPrompt[0] : safePosition && positional;
        if (!candidate) return;
        slot.link ||= mediaLink(candidate);
        flowMarks.sub.set(candidate, want);
        owner.tiles[index] = candidate; if (!index) owner.tile = candidate;
      });
    }
  };
  tracker.retag = retag;
  window.__flowStudioRetag = () => {
    const byKind = new Map(Object.values(window.__flowStudioResultTrackers || {}).map(owner => [owner.kind, owner.retag]));
    for (const retagKind of byKind.values()) retagKind();
  };
   
   
   
  const refused = tile => /failed|violat|polic(?:y|ies)|something went wrong|could not generate|unable to generate|try a different prompt/i.test(tile.innerText || '');
  const finished = tile => !progress(tile) && !refused(tile) && Array.from(tile.querySelectorAll?.('img') || []).some(img => /^https:\/\//i.test(img.currentSrc || img.src || '') && img.complete && img.naturalWidth > 0);
   
   
   
   
  const refusedCount = () => tiles().filter(tile => refused(tile) && !progress(tile)
     
    && !Object.values(window.__flowStudioResultTrackers || {}).some(owner => owner !== tracker && owner.tiles?.includes(tile))).length;
  const refusedBefore = parallel ? refusedCount() : 0;
  const scan = tracker.scan = () => {
    if (tracker.parallel) window.__flowStudioRetag?.();
    if (image && !tracker.parallel && tracker.tiles.some(isPreviousImage)) {
      tracker.tiles = tracker.tiles.filter(tile => {
        if (!isPreviousImage(tile)) return true;
        flowMarks.sub.delete(tile);
        return false;
      });
      tracker.tile = tracker.tiles[0] || null;
    }
    if (tracker.error || tracker.tiles.length >= allowed) return;
    if (tracker.parallel && !tracker.open) return;
     
     
     
     
    const list = tiles();
    const owners = tracker.parallel ? active() : [];
    const isVirtual = tracker.parallel && virtual();
    const missingOwner = owners.some(owner => owner !== tracker && owner.tiles.some(tile => !list.includes(tile)));
    let fresh = tracker.parallel
      ? list.filter(tile => {
        if (before.has(tile) || claimed(tile) || finished(tile) || (reservations.has(tile) && reservations.get(tile) !== tracker.key)) return false;
        const matches = promptMatches(tile, owners);
        if (matches.length) return matches.length === 1 && matches[0] === tracker;
        if (missingOwner && (isVirtual || list.length <= before.size)) return false;
        return progress(tile) || refused(tile);
      })
      : list.filter(tile => (progress(tile) || (!image && !before.has(tile) && /\bvideo\s+failed\s+to\s+load\b/i.test(tile.innerText || '')))
        && !tracker.tiles.includes(tile) && !(image && (before.has(tile) || claimed(tile) || isPreviousImage(tile))));
    if (tracker.parallel) {
      const freshRefused = fresh.filter(tile => refused(tile) && !progress(tile));
      if (freshRefused.length) {
        const room = Math.max(0, refusedCount() - refusedBefore), newestFirst = window.__flowStudioNewTilesFirst !== false;
        freshRefused.sort((a, b) => newestFirst ? list.indexOf(a) - list.indexOf(b) : list.indexOf(b) - list.indexOf(a));
        const keep = new Set(freshRefused.slice(0, room));
        fresh = fresh.filter(tile => !freshRefused.includes(tile) || keep.has(tile));
      }
    }
    if (!fresh.length) return;
    if (tracker.tiles.length + fresh.length > allowed) {
      if (isVirtual) return;
       
      if (!tracker.tile) tracker.error = 'More new rendering tiles appeared than requested; result is ambiguous';
      else tracker.tiles.length = allowed;
      return;
    }
    fresh.sort((a, b) => {
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return Math.abs(ra.top - rb.top) > 40 ? ra.top - rb.top : ra.left - rb.left;
    });
    for (const tile of fresh) {
      flowMarks.sub.set(tile, tracker.tiles.length ? `${key}#${tracker.tiles.length + 1}` : key);
      tracker.tiles.push(tile);
      if (tracker.parallel) {
         
        const index = list.indexOf(tile);
        if (list.length >= 2 && window.__flowStudioNewTilesFirst === undefined) window.__flowStudioNewTilesFirst = index <= (list.length - 1) / 2;
        tracker.slots.push({index, total:list.length, front:window.__flowStudioNewTilesFirst ?? true, link:mediaLink(tile)});
      }
    }
    tracker.tile = tracker.tiles[0];
  };
  tracker.observer = new MutationObserver(scan);
  tracker.observer.observe(document.body, {childList:true,subtree:true,characterData:true,attributes:true});
  if (parallel) window.__flowStudioResultTrackers[key] = tracker; else window.__flowStudioResultTracker = tracker;
  return {ok:true};
}

 
function pg_flowClaimWindow(key, close = false) {
  const tracker = window.__flowStudioResultTrackers?.[key];
  if (!tracker) return {ok:false,error:'Submission tracker was lost'};
  if (close) tracker.open = false;
  return {ok:true,count:tracker.tiles.length,expected:tracker.allowed,error:tracker.error || null};
}

function pg_flowTrackedResult(key, index = 0) {
  const markOf = (tile, kind) => window.__flowStudioMarks?.[kind]?.get(tile) || null;
  const tracker = window.__flowStudioResultTrackers?.[key] || window.__flowStudioResultTracker;
  if (!tracker || tracker.key !== key) return {ready:false,error:'Submission tracker was lost'};
  if (tracker.kind === 'image' && !tracker.parallel) tracker.scan?.();
  if (tracker.error) return {ready:false,error:tracker.error};
  if (tracker.parallel) window.__flowStudioRetag?.();
  const tile = index ? tracker.tiles?.[index] : tracker.tile;
  if (!tile) return {ready:false,waiting:true};
  if (tracker.parallel && (!tile.isConnected || !tracker.tilesFn().includes(tile))) return {ready:false,waiting:true,trackingUnavailable:true};
  if (!tile.isConnected) return {ready:false,error:'Tracked rendering tile was replaced; result cannot be confirmed safely'};
  const keyOf = src => String(src || '').split('?')[0].split('#')[0];
  const text = tile.innerText || '';
  const title = tile.querySelector?.('.footer-title')?.textContent;
  if (tracker.kind === 'video' && /\bvideo\s+failed\s+to\s+load\b/i.test(title ? text.split(title).join(' ') : text)) {
    return {ready:false,waiting:true,loadWarning:true};
  }
  const percentage = text.match(/\b(\d{1,3})\s*%/);
  if (tracker.kind === 'image') {
     
    const picture = Array.from(tile.querySelectorAll('img')).find(img => /^https:\/\//i.test(img.currentSrc || img.src || '') && img.complete && img.naturalWidth >= 256);
    const pending = !!tile.querySelector('flow-pending-tile');
    const src = picture ? (picture.currentSrc || picture.src) : '';
    if (!percentage && !pending && src && tracker.prompt && window.__flowStudioMarks) {
      window.__flowStudioMarks.lastImagePrompt = tracker.prompt;
    }
    return {ready:!percentage && !pending && !!src, progressPercent:percentage?Number(percentage[1]):null, src,
      width:picture?.naturalWidth || 0, height:picture?.naturalHeight || 0, title:tile.getAttribute('aria-label') || tile.querySelector('.footer-title')?.textContent || ''};
  }
   
  const image = tile.querySelector('img[alt="Generated video thumbnail"]')
    || tile.querySelector('img[alt="Nabuong thumbnail ng video"]')
    || Array.from(tile.querySelectorAll?.('img') || []).find(img => /^https:\/\//i.test(img.currentSrc || img.src || '') && img.complete && img.naturalWidth > 0);
  const video = tile.querySelector('video');
  const poster = keyOf(image?.currentSrc || image?.src);
  const videoSource = keyOf(video?.currentSrc || video?.src);
  const known = tracker.identities || (tracker.identities = {});
  if (!percentage && poster) known[index] = {posterSources:[poster]};
  if (!index && known[0]) tracker.identity = known[0];
  const identity = {tileId:markOf(tile, 'res') || null,
    posterSources:poster?[poster]:(known[index]?.posterSources || []),videoSource:videoSource||null};
  return {ready:!percentage && !!(poster || (videoSource && video.readyState >= 1)),progressPercent:percentage?Number(percentage[1]):null,identity,title:tile.querySelector('.footer-title')?.textContent || ''};
}

function pg_flowStopResultTracking(key) {
  const tracker = window.__flowStudioResultTracker;
  if (tracker?.key === key) { tracker.observer?.disconnect(); delete window.__flowStudioResultTracker; }
  const parallel = window.__flowStudioResultTrackers?.[key];
  if (parallel) { parallel.observer?.disconnect(); delete window.__flowStudioResultTrackers[key]; }
}

function pg_flowVideoSnapshot(selectors) {
   
  const flowMarks = window.__flowStudioMarks || (window.__flowStudioMarks = {sub: new WeakMap(), res: new WeakMap()});
  const markOf = (el, kind) => (el && typeof el === 'object' && flowMarks[kind].get(el)) || null;
  selectors = selectors || { video: 'video' };
  const sources = Array.from(document.querySelectorAll(selectors.video || 'video'))
    .map((video) => video.currentSrc || video.src)
    .filter(Boolean);
   
   
  for (const tile of new Set([...document.querySelectorAll('flow-video-tile'), ...document.querySelectorAll('flow-grid-tile-container, flow-tile-container')])) {
    let id = markOf(tile, 'res');
    if (!id) { id = `${Date.now()}-${Math.random().toString(36).slice(2)}`; flowMarks.res.set(tile, id); }
    sources.push(`tile:${id}`);
    for (const img of tile.querySelectorAll('img')) {
      if (img.currentSrc || img.src) sources.push(`poster:${img.currentSrc || img.src}`);
    }
  }
   
  const scopeText = (element) => {
    let value = String(element.innerText || '');
    const title = element.querySelector?.('.footer-title')?.textContent;
    if (title && title.trim()) value = value.split(title).join(' ');
    return value.toLowerCase().replace(/\s+/g, ' ').trim();
  };
   
  const failureBaselineScopes = Array.from(document.querySelectorAll('flow-video-tile,flow-grid-tile-container,[role="alert"]'))
    .map(scopeText).filter(Boolean);
  return { sources, count: sources.length, failureBaselineText: (document.body?.innerText || '').toLowerCase(), failureBaselineScopes };
}

 
 
 
 
function pg_flowVideoCardPoint(excludeSourcesArg, expectedResult = null) {
   
  const flowMarks = window.__flowStudioMarks || (window.__flowStudioMarks = {sub: new WeakMap(), res: new WeakMap()});
  const markOf = (el, kind) => (el && typeof el === 'object' && flowMarks[kind].get(el)) || null;
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textOf = (element) => `${element.innerText || ''} ${element.textContent || ''} ${element.getAttribute('aria-label') || ''} ${element.getAttribute('title') || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
   
   
   
   
  const sourceKey = value => String(value || '').split('?')[0].split('#')[0];
  const exclude = new Set((excludeSourcesArg || []).filter(Boolean).map(sourceKey));
   
   
   
  const assetKey = value => {
    const source = sourceKey(value);
    const flow = /^https:\/\/flow-content\.google\/(?:image|video)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(source);
    if (flow) return `flow-asset:${flow[1].toLowerCase()}`;
     
     
     
    const asb = /^(https:\/\/flow\.google\.com\/asb\/[A-Za-z0-9_-]+)(?:=[^/]*)?$/.exec(source);
    return asb ? `flow-asb:${asb[1]}` : source;
  };
  const mediaSources = tile => [...tile.querySelectorAll('img'), ...tile.querySelectorAll('video')]
    .flatMap(media => [media.currentSrc,media.src]).filter(Boolean);
  const excludeAssets = new Set((excludeSourcesArg || []).filter(Boolean).map(src=>assetKey(String(src).replace(/^poster:/,''))));
  const resultCard = element => element.closest('flow-video-tile') || element.closest('flow-grid-tile-container, flow-tile-container');
  const matchesExpected = element => {
    if (!expectedResult) return true;
    const tile = resultCard(element) || element;
    const wanted = (expectedResult.posterSources?.length ? expectedResult.posterSources
      : [expectedResult.videoSource]).filter(Boolean).map(assetKey);
    if (wanted.length) return mediaSources(tile).some(src=>wanted.includes(assetKey(src)));
    return !!expectedResult.tileId && markOf(tile, 'res') === expectedResult.tileId;
  };
  const excludedCard = element => {
    const tile = resultCard(element);
    if (!tile) return false;
    if (exclude.has(`tile:${markOf(tile, 'res')}`)) return true;
    return mediaSources(tile).some(src => excludeAssets.has(assetKey(src)));
  };
  const candidates = Array.from(document.querySelectorAll('video'))
    .filter((v) => visible(v) && (v.currentSrc || v.src) && v.readyState >= 1 && !excludeAssets.has(assetKey(v.currentSrc || v.src)) && !excludedCard(v) && matchesExpected(v))
     
     
    .filter(v => !excludeSourcesArg || !!resultCard(v))
    .map((v) => {
      const rect = v.getBoundingClientRect();
      return {
        v,
        rect,
        isNew: !exclude.has(v.currentSrc || v.src),
        top: rect.top,
        area: v.videoWidth * v.videoHeight,
      };
    });
  candidates.sort((a, b) => {
    if (a.isNew !== b.isNew) return a.isNew ? -1 : 1;    
    if (Math.abs(a.top - b.top) > 40) return a.top - b.top;  
    return b.area - a.area;                                  
  });
  let video = candidates[0] && candidates[0].v;
   
   
  let posterCard = null;
   
   
   
   
  const flowCards = Array.from(document.querySelectorAll('flow-video-tile')).filter(tile => {
    const thumbnail = tile.querySelector('img[alt="Generated video thumbnail"]');
    const media = tile.querySelector('video');
    const finished = !!(thumbnail && (thumbnail.currentSrc || thumbnail.src)) || !!(media && (media.currentSrc || media.src) && media.readyState >= 1);
    return visible(tile) && !excludedCard(tile) && finished && matchesExpected(tile) && !/\b\d{1,3}\s*%/.test(textOf(tile));
  });
  flowCards.sort((a,b) => {
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    return Math.abs(ra.top-rb.top) > 40 ? ra.top-rb.top : ra.left-rb.left;
  });
  if (flowCards.length) { posterCard = flowCards[0]; video = null; }
  if (!video && !posterCard) {
    const seen = new Set();
    const cards = [];
    for (const leaf of Array.from(document.querySelectorAll('*')).filter((e) => e.children.length === 0 && (e.textContent || '').trim() === 'play_circle')) {
      if (leaf.closest('flow-video-tile')) continue;
      let node = leaf;
      for (let i = 0; i < 10 && node.parentElement; i++) {
        node = node.parentElement;
        const r0 = node.getBoundingClientRect();
        if (r0.width > 100 && r0.height > 150 && r0.height < 520) break;
      }
      if (!visible(node)) continue;
      if (!matchesExpected(node) || Array.from(node.querySelectorAll('img')).some(img => exclude.has(`poster:${sourceKey(img.currentSrc || img.src)}`))) continue;
      const r = node.getBoundingClientRect();
      const key = `${Math.round(r.left)},${Math.round(r.top)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (/\b\d{1,3}%\b|generating|processing|rendering|queued|loading/.test(textOf(node))) continue;
      cards.push(node);
    }
    cards.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      if (Math.abs(ra.top - rb.top) > 40) return ra.top - rb.top;
      return ra.left - rb.left;
    });
    posterCard = cards[0] || null;
  }
  const anchor = video || posterCard;
  if (!anchor) return { ok: false, error: 'No completed video card found' };
  try { anchor.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); } catch {   }
  const videoRect = anchor.getBoundingClientRect();
  let card = anchor;
  const tile = anchor.closest('flow-grid-tile-container, flow-tile-container, flow-video-tile');
  if (tile) {
    card = tile;
  } else if (!posterCard) {
    for (let depth = 0; depth < 7 && card.parentElement; depth++) {
      card = card.parentElement;
      const rect = card.getBoundingClientRect();
      if (rect.width > 120 && rect.height > 160 && rect.height < 900) break;
    }
  }
  const cardRect = card.getBoundingClientRect();
  const buttons = Array.from(card.querySelectorAll('button, [role="button"], [aria-label]'))
    .filter((item) => {
      if (!visible(item)) return false;
      const rect = item.getBoundingClientRect();
      return rect.width > 8 && rect.width <= 60 && rect.height > 8 && rect.height <= 60;
    })
    .map((item) => ({ item, text: textOf(item), rect: item.getBoundingClientRect() }))
    .filter(({ text }) => /download|more_vert|more options|kebab|ellipsis|\bmore\b/.test(text));
  const download = buttons.find(({ text }) => /\bdownload\b/.test(text)) || buttons[0] || null;
  const pointOf = (rect) => ({
    x: Math.max(1, Math.min(window.innerWidth - 2, rect.left + rect.width / 2)),
    y: Math.max(1, Math.min(window.innerHeight - 2, rect.top + rect.height / 2)),
  });
  const cardVideo = video || card.querySelector('video');
  const identity = {
    tileId: markOf(card, 'res') || null,
    posterSources: Array.from(card.querySelectorAll('img')).map(img => sourceKey(img.currentSrc || img.src)).filter(Boolean),
    videoSource: cardVideo ? sourceKey(cardVideo.currentSrc || cardVideo.src) : null,
  };
   
   
   
  const scrollParents = [];
  for (let parent = card.parentElement; parent; parent = parent.parentElement) {
    if (parent.scrollHeight > parent.clientHeight || parent.scrollWidth > parent.clientWidth) {
      scrollParents.push({element:parent,top:parent.scrollTop,left:parent.scrollLeft});
    }
  }
  const views = window.__flowStudioResultViews || (window.__flowStudioResultViews = new Map());
  const view = {x:window.scrollX || 0,y:window.scrollY || 0,parents:scrollParents};
  for (const key of [...identity.posterSources, identity.videoSource].filter(Boolean)) {
    views.delete(key);
    views.set(key, view);
  }
  while (views.size > 40) views.delete(views.keys().next().value);
  return {
    ok: true,
    identity,
    hover: pointOf(videoRect),
    button: download ? { ...pointOf(download.rect), text: download.text } : null,
    corner: {
      x: Math.max(1, Math.min(window.innerWidth - 2, cardRect.right - 22)),
      y: Math.max(1, Math.min(window.innerHeight - 2, cardRect.top + 22)),
    },
  };
}

function pg_flowRestoreConfirmedVideoView(expectedResult) {
  const views = window.__flowStudioResultViews;
  const keyOf = src => String(src || '').split('?')[0].split('#')[0];
  const keys = [...(expectedResult?.posterSources || []), expectedResult?.videoSource].filter(Boolean).map(keyOf);
  const view = keys.map(key => views?.get(key)).find(Boolean);
  if (!view) return {restored:false};
  for (const parent of [...view.parents].reverse()) {
    if (!parent.element.isConnected) continue;
    try { parent.element.scrollTo({top:parent.top,left:parent.left,behavior:'instant'}); }
    catch { parent.element.scrollTop = parent.top; parent.element.scrollLeft = parent.left; }
  }
  window.scrollTo({left:view.x,top:view.y,behavior:'instant'});
  return {restored:true};
}

 
 
 
 
 
function pg_flowOpenMenuTexts() {
  const visible = e => { const r = e.getBoundingClientRect(), st = getComputedStyle(e); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'; };
  const rows = [];
  for (const menu of Array.from(document.querySelectorAll('[role="menu"], [role="listbox"], [role="dialog"]')).filter(visible))
    for (const item of Array.from(menu.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], button, a[href]')).filter(visible)) {
      const text = (item.innerText || item.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (text) rows.push(text + (item.matches(':disabled, [aria-disabled="true"]') ? ' (off)' : ''));
    }
  return rows.slice(0, 30);
}

function pg_flowMenuItemPoint(patternSource, rejectSource) {
  const pattern = new RegExp(String(patternSource || ''), 'i');
  const reject = rejectSource ? new RegExp(rejectSource, 'i') : null;
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textOf = (element) => `${element.innerText || ''} ${element.textContent || ''} ${element.getAttribute('aria-label') || ''} ${element.getAttribute('title') || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const menus = Array.from(document.querySelectorAll('[role="menu"], [role="dialog"], [role="listbox"], [class*="popover" i], [class*="dropdown" i]')).filter(visible);
  const scopes = menus.length ? menus : [document];
  const candidates = [];
  for (const scope of scopes) {
    for (const item of Array.from(scope.querySelectorAll('button, [role="menuitem"], [role="menuitemradio"], [role="button"], [role="option"], a[href], div, span'))) {
      if (!visible(item)) continue;
       
       
      const actionable = item.closest('button, [role="menuitem"], [role="menuitemradio"], [role="button"], [role="option"], a[href]');
      if (actionable && actionable !== item) continue;
      if (item.matches(':disabled, [aria-disabled="true"]')) continue;
      const text = textOf(item);
      if (!text || text.length > 240) continue;
      if (reject && reject.test(text)) continue;
      if (!pattern.test(text)) continue;
      const rect = item.getBoundingClientRect();
      if (rect.width <= 0 || rect.width > 320 || rect.height <= 0 || rect.height > 80) continue;
      candidates.push({ item, text, rect, inMenu: menus.includes(scope) || !!item.closest('[role="menu"], [role="dialog"], [role="listbox"]') });
    }
  }
  candidates.sort((a, b) => {
    const score = (c) => (c.inMenu ? 3000 : 0) +
      (c.item.matches('button, [role="menuitem"], [role="menuitemradio"], [role="option"], a[href]') ? 2000 : 0) +
      (/original size|original resolution/.test(c.text) ? 1000 : 0) +
      (c.text.length <= 24 ? 800 : 0) - c.text.length;
    return score(b) - score(a);
  });
  const best = candidates[0];
  if (!best) return { ok: false, error: `No menu item matching ${patternSource}` };
  return {
    ok: true,
    x: Math.max(1, Math.min(window.innerWidth - 2, best.rect.left + best.rect.width / 2)),
    y: Math.max(1, Math.min(window.innerHeight - 2, best.rect.top + best.rect.height / 2)),
    text: best.text,
    href: best.item.tagName === 'A' ? best.item.href : null,
  };
}

 
const flowSavedImages = new Map();
async function flowImageFingerprint(buf) {
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

 
 
function pg_flowFailedUploadCount() {
  const visible = element => { const rect = element.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; };
  return Array.from(document.querySelectorAll('div, span, p'))
    .filter(element => !element.children.length && /^failed to load image\.?$/i.test(String(element.textContent || '').trim()) && visible(element)).length;
}

function pg_flowExistingImages(fileNames, verifyDraft = false, previews = [], allowEmpty = false) {
  const normalize = name => String(name || '').trim().split(/[\\/]/).pop().toLowerCase();
  const wanted = new Set((fileNames || []).map(normalize));
  const stem = name => normalize(name).replace(/\.(?:png|jpe?g|webp|gif|avif)$/i, '');
  const resolveName = value => {
    const name = normalize(value);
    if (wanted.has(name)) return name;
     
     
    if (/\.(?:png|jpe?g|webp|gif|avif)$/i.test(name)) return null;
    const matches = Array.from(wanted).filter(file => stem(file) === name);
    return matches.length === 1 ? matches[0] : null;
  };
  const found = new Set();
  const attached = new Set();
  const mediaKey = src => String(src || '').split('?')[0];
  const identities = img => {
    const src = mediaKey(img.currentSrc || img.src);
    const asb = /\/asb\/([A-Za-z0-9_-]+)(?:=[^/]*)?$/.exec(src);
    return [img.mediaId || img.getAttribute?.('data-media-id'), asb && 'asb:' + asb[1], src && src.replace(/=s\d+[^/]*$/i, '')].filter(Boolean);
  };
  const ingredients = Array.from(document.querySelectorAll('img[alt="Ingredient image"]'));
  const composerSources = new Set(ingredients.map(img => mediaKey(img.currentSrc || img.src)));
  const chips = verifyDraft ? ingredients.filter(img => {
    const rect = img.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && window.getComputedStyle(img).visibility !== 'hidden';
  }).map(img => ({ ids: identities(img), names: new Set() })) : [];
  if (verifyDraft && !chips.length) return {exact: allowEmpty || fileNames.length === 0};
  if (verifyDraft && chips.length !== fileNames.length) return {exact:false};
  const identify = (name, keys) => {
    for (const chip of chips) if (keys.some(key => chip.ids.includes(key))) chip.names.add(name);
  };
   
  for (const preview of previews) {
    const name = resolveName(preview.name);
    if (name) identify(name, identities(preview));
  }
  for (const tile of document.querySelectorAll('flow-grid-tile-container, flow-image-tile')) {
    const thumbnail = tile.querySelector('img[alt="Tile displaying a user\'s image"], img[alt="Tile na nagpapakita ng larawan ng user"], flow-image-tile img')
      || (tile.matches?.('flow-image-tile') ? tile.querySelector('img') : null);
    if (!thumbnail || !(thumbnail.currentSrc || thumbnail.src) || !thumbnail.complete || !(thumbnail.naturalWidth > 0)) continue;
     
    const progress = tile.querySelector('[role="progressbar"], [aria-busy="true"]');
    if (progress && (progress.getAttribute?.('aria-busy') === 'true' || progress.getAttribute?.('aria-valuenow') !== '100')) continue;
    const labels = [tile, thumbnail, ...tile.querySelectorAll('.footer-title, [role="button"], button, [title], [aria-label], [data-filename], [data-file-name]')];
    for (const label of labels) {
      const values = [label.textContent, ...['title', 'aria-label', 'data-filename', 'data-file-name'].map(attr => label.getAttribute?.(attr))];
      for (const value of values) {
        const name = resolveName(value);
        if (name) {
          found.add(name);
          if (composerSources.has(mediaKey(thumbnail.currentSrc || thumbnail.src))) attached.add(name);
          if (verifyDraft) identify(name, identities(thumbnail));
        }
      }
    }
  }
  if (verifyDraft) {
    const names = chips.filter(chip => chip.names.size === 1).map(chip => [...chip.names][0]);
    return { exact: names.length === chips.length && new Set(names).size === names.length };
  }
  return { names: Array.from(found), attachedNames: Array.from(attached) };
}

 
 
async function pg_flowAttachStart(fileB64s, settleMs, selectors, mode) {
  selectors = selectors || { uploadInput: 'input[type="file"]' };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textOf = (element) => `${element.innerText || ''} ${element.textContent || ''} ${element.getAttribute?.('aria-label') || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const clickElement = (element) => {
    if (!element) return false;
    const target = element.closest?.('button, [role="button"], [role="menuitem"], [role="option"], a[href]') || element;
    try {
      if (typeof target.click === 'function') target.click();
    } catch {   }
    const rect = target.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y) || target;
    let sent = false;
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      let event = null;
      if (type.startsWith('pointer') && typeof PointerEvent === 'function') {
        event = new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y });
      } else if (typeof MouseEvent === 'function') {
        event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
      } else if (typeof Event === 'function') {
        event = new Event(type, { bubbles: true, cancelable: true });
      }
      if (event) {
        hit.dispatchEvent(event);
        if (hit !== target) target.dispatchEvent(event);
        sent = true;
      }
    }
    return sent;
  };
  const clickPoint = (x, y) => {
    const hit = document.elementFromPoint(x, y);
    return hit ? clickElement(hit) : false;
  };
  const findPromptEditor = () => Array.from(document.querySelectorAll('textarea, input[type="text"], [contenteditable="true"], [role="textbox"]'))
    .filter(visible)
    .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0] || null;
  let preComposerUploadInputs = [];
  const openComposerUpload = async () => {
    preComposerUploadInputs = Array.from(document.querySelectorAll(selectors.uploadInput || 'input[type="file"]'));
    const editor = findPromptEditor();
    if (!editor) return { ok: false, error: 'Flow prompt editor not found before composer upload' };
    const editorRect = editor.getBoundingClientRect();
    const composer = Array.from(document.querySelectorAll('button, [role="button"], [aria-label], div'))
      .filter(visible)
      .map((item) => ({ item, text: textOf(item), rect: item.getBoundingClientRect() }))
      .filter(({ text, rect }) =>
        rect.top > window.innerHeight * 0.55 &&
        rect.width > 260 &&
        rect.height > 45 &&
        rect.height < 180 &&
        rect.left <= editorRect.left + 120 &&
        rect.right >= editorRect.right - 80 &&
        /agent|video|what do you want|create|change|nano banana/.test(text)
      )
      .sort((a, b) => (b.rect.width * b.rect.height) - (a.rect.width * a.rect.height))[0] || { rect: editorRect };
     
     
    const labelledPlus = Array.from(document.querySelectorAll('button[aria-label]')).find((item) => visible(item) && /^add ingredients to the prompt box$/i.test(item.getAttribute('aria-label') || ''));;
    const plusButton = labelledPlus ? {item: labelledPlus, rect: labelledPlus.getBoundingClientRect()} : Array.from(document.querySelectorAll('button, [role="button"], [aria-label], div, span'))
      .filter(visible)
      .map((item) => ({ item, text: textOf(item), rect: item.getBoundingClientRect() }))
      .filter(({ item, text, rect }) => {
        const nearComposer = rect.top >= composer.rect.top - 18 && rect.bottom <= composer.rect.bottom + 18;
        const leftSide = rect.left >= composer.rect.left - 8 && rect.left <= composer.rect.left + 95;
        const small = rect.width >= 18 && rect.width <= 74 && rect.height >= 18 && rect.height <= 74;
        return nearComposer && leftSide && small && !/agent|video|10s|x1|settings|crop|trash|delete|ingredient/.test(text) && !item.closest?.('[class*="chip"], [aria-label="Ingredient"]');
      })
      .sort((a, b) => (a.rect.left + a.rect.top) - (b.rect.left + b.rect.top))[0];
    if (mode === 'direct' || mode === 'point') {
      window.__flowAttachPreInputs = preComposerUploadInputs;
      const r = plusButton ? plusButton.rect : null;
      return { ok: true, menuPoint: r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: composer.rect.left + 24, y: composer.rect.bottom - 24 } };
    }
    const opened = (plusButton ? clickElement(plusButton.item) : false) ||
      clickPoint(composer.rect.left + 24, composer.rect.bottom - 24);
    if (!opened) return { ok: false, error: 'Flow composer + button not found' };
     
     
     
     
     
     
    for (let wait = 0; wait < 20; wait++) {
      await sleep(200);
      const inputs = Array.from(document.querySelectorAll(selectors.uploadInput || 'input[type="file"]'));
      const fresh = inputs.filter((item) => !preComposerUploadInputs.includes(item) && !item.disabled);
      const anyEnabled = inputs.filter((item) => !item.disabled);
      if (fresh.length || (anyEnabled.length && !preComposerUploadInputs.length)) {
        return { ok: true, method: 'plus-menu-file-input' };
      }
    }
    return { ok: false, error: 'Flow file input did not appear after opening the attach menu' };
  };
  const waitForMenuInput = async () => {
    preComposerUploadInputs = window.__flowAttachPreInputs || [];
    for (let wait = 0; wait < 20; wait++) {
      const inputs = Array.from(document.querySelectorAll(selectors.uploadInput || 'input[type="file"]'));
      if (inputs.some((item) => !preComposerUploadInputs.includes(item) && !item.disabled) || (inputs.some((item) => !item.disabled) && !preComposerUploadInputs.length)) return { ok: true };
      await sleep(200);
    }
    return { ok: false, error: 'Flow file input did not appear after opening the attach menu' };
  };
  const files = (fileB64s || []).map((f) => {
    const bin = atob(f.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], f.name, { type: f.type || 'image/png' });
  });
   
  if (mode === 'point') { const plus = await openComposerUpload(); return plus.ok ? {state: 'needs-menu', point: plus.menuPoint} : {state: 'error', error: plus.error}; }
  window.__flowAttach = {
    state: 'working',
    want: files.length,
    names: files.map((file) => file.name),
    start: Date.now(),
    stableSince: 0,
    settleMs: Number(settleMs) || 6000,
    method: null,
    error: null,
  };
  if (!files.length) {
    window.__flowAttach = { state: 'done', want: 0, count: 0, method: 'none' };
    return { state: 'done', want: 0, count: 0 };
  }
  try {
    const dt = new DataTransfer();
    for (const file of files) dt.items.add(file);
    const setFiles = (input) => {
      input.files = dt.files;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
     
     
     
    const latentInputs = Array.from(document.querySelectorAll(selectors.uploadInput || 'input[type="file"]')).filter((item) => !item.disabled);
    if (latentInputs.length) {
      setFiles(latentInputs[latentInputs.length - 1]);
      window.__flowAttach.method = 'latent-file-input';
      return { state: 'working', method: window.__flowAttach.method, count: files.length };
    }
     
     
    if (mode === 'direct') {
      const plus = await openComposerUpload();
      window.__flowAttach = plus.ok ? { state: 'idle' } : { state: 'error', want: files.length, count: 0, error: plus.error };
      return plus.ok ? { state: 'needs-menu', point: plus.menuPoint } : window.__flowAttach;
    }
    const opened = mode === 'after-menu' ? await waitForMenuInput() : mode === 'drop' ? null : await openComposerUpload();
    const inputs = Array.from(document.querySelectorAll(selectors.uploadInput || 'input[type="file"]'));
    const newInputs = inputs.filter((item) => !preComposerUploadInputs.includes(item));
    const enabledInputs = inputs.filter((item) => !item.disabled);
    const input = mode === 'drop' ? null : newInputs.find((item) => !item.disabled) || enabledInputs[enabledInputs.length - 1] || null;
    if (input) {
      setFiles(input);
      window.__flowAttach.method = 'composer-file-input';
      return { state: 'working', method: window.__flowAttach.method, count: files.length };
    }
     
    if (mode === 'after-menu') {
      window.__flowAttach = { state: 'idle' };
      return { state: 'needs-drop', note: opened && opened.error };
    }
     
     
    const dropTarget = findPromptEditor() ||
      document.querySelector(selectors.uploadDropTarget || 'main') ||
      document.body;
    try {
      dropTarget.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
       
       
      const dropTaken = !dropTarget.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
      if (!dropTaken) dropTarget.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    } catch {   }
    window.__flowAttach.method = 'drop-paste';
    return { state: 'working', method: 'drop-paste', count: files.length, note: opened && opened.error };
  } catch (e) {
    window.__flowAttach.state = 'error';
    window.__flowAttach.error = String(e && e.message ? e.message : e);
    return window.__flowAttach;
  }
}

function pg_flowAttachPoll(projectImages) {
  const state = window.__flowAttach || { state: 'done', want: 0, count: 0 };
  const now = Date.now();
  if (state.state === 'working') {
    const text = `${document.body ? document.body.innerText || '' : ''}`.toLowerCase().replace(/\s+/g, ' ');
    const names = Array.isArray(state.names) ? state.names : [];
    const readyNames = new Set((projectImages?.names || []).map(name => String(name).toLowerCase()));
    const readyCount = names.filter(name => readyNames.has(String(name).toLowerCase())).length;
    const projectHasAll = names.length > 0 && readyCount === names.length;
    const matchedNames = names.filter((name) => text.includes(String(name || '').toLowerCase()));
    const bottomImages = Array.from(document.querySelectorAll('img, video'))
      .filter((item) => {
        if (!item) return false;
        const rect = item.getBoundingClientRect();
        const style = window.getComputedStyle(item);
        return rect.width > 12 &&
          rect.height > 12 &&
          rect.top > window.innerHeight * 0.55 &&
          style.visibility !== 'hidden' &&
          style.display !== 'none';
      }).length;
    const percentValues = Array.from(text.matchAll(/\b(\d{1,3})\s*%\b/g), (match) => Number(match[1]))
      .filter((value) => Number.isFinite(value) && value >= 0 && value <= 100);
    const activePercents = percentValues.filter((value) => value > 0 && value < 100);
    const missingNames = names.filter((name) => projectImages
      ? !readyNames.has(String(name || '').toLowerCase())
      : !text.includes(String(name || '').toLowerCase()));
    const count = projectImages ? readyCount : Math.max(names.length ? matchedNames.length : 0, state.count || 0);
    const hasAllNames = names.length
      ? matchedNames.length >= Math.min(state.want || names.length, names.length)
      : true;
    const uploadBusy = activePercents.length > 0 || /uploading|processing|preparing|adding media/.test(text);
     
     
     
     
    const composerHasAll = state.want > 0 && bottomImages >= state.want;
    if (projectHasAll || (!projectImages && hasAllNames && (composerHasAll || !uploadBusy))) {
      state.stableSince = state.stableSince || now;
    } else {
      state.stableSince = 0;
    }
    state.count = count;
    state.progress = percentValues.length ? Math.max(...percentValues) : null;
    state.busyCount = activePercents.length;
    state.bottomImages = bottomImages;
    state.missingNames = missingNames.slice(0, 3);
    const neededStability = projectHasAll ? Math.min(state.settleMs, 2000) : composerHasAll ? Math.min(state.settleMs, 4000) : state.settleMs;
    if ((projectHasAll || (!projectImages && hasAllNames)) && state.stableSince && now - state.stableSince >= neededStability) {
      state.state = 'done';
      state.count = state.want;
      if (projectHasAll) state.detectedVia = 'loaded project images';
    } else if (!projectImages && hasAllNames && state.start && now - state.start > Math.max(state.settleMs * 6, 45000)) {
       
       
       
      state.state = 'done';
      state.count = state.want;
      state.forced = true;
    } else if ((projectImages ? !projectHasAll : !hasAllNames) && state.start && now - state.start > 150000) {
      state.state = 'error';
      state.error = `Upload readiness not confirmed after ${Math.round((now - state.start) / 1000)}s; missing ready project images: ${names.filter(name => !readyNames.has(String(name).toLowerCase())).join(', ')}`;
    }
  }
  return {
    state: state.state,
    count: state.count || 0,
    want: state.want || 0,
    method: state.method || null,
    error: state.error || null,
    progress: state.progress,
    busyCount: state.busyCount || 0,
    bottomImages: state.bottomImages || 0,
    missingNames: state.missingNames || [],
    stableMs: state.stableSince ? Math.max(0, now - state.stableSince) : 0,
    elapsedMs: state.start ? Math.max(0, now - state.start) : 0,
    forced: !!state.forced,
    detectedVia: state.detectedVia || null,
  };
}

async function pg_flowInsertPrompt(text, selectors) {
  selectors = selectors || { editor: 'textarea, input[type="text"], [contenteditable="true"], [role="textbox"]' };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const editorText = (element) => {
    const clone = element.cloneNode(true);
    for (const placeholder of Array.from(clone.querySelectorAll('[data-slate-placeholder="true"]'))) placeholder.remove();
    const valueText = 'value' in element ? String(element.value || '') : '';
    const visibleText = String(clone.innerText || '').trim();
    const fallbackText = String(clone.textContent || '').trim();
    const content = valueText.trim() || visibleText || fallbackText;
    return content
      .replace(/\uFEFF/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  };
  const findPromptEditor = () => {
    const candidates = Array.from(document.querySelectorAll(selectors.editor))
      .filter(visible);
    let best = null;
    let bestScore = -Infinity;
    for (const candidate of candidates) {
      const rect = candidate.getBoundingClientRect();
      const text = `${candidate.getAttribute('placeholder') || ''} ${candidate.getAttribute('aria-label') || ''} ${candidate.innerText || ''} ${candidate.textContent || ''}`.toLowerCase();
      let score = rect.top;
      if (/what do you want|create|prompt|describe/.test(text)) score += 5000;
      if (/search|find scene|all statuses|aug \d/.test(text)) score -= 5000;
      if (candidate.isContentEditable || candidate.getAttribute('role') === 'textbox') score += 500;
      if (rect.width > 250) score += 200;
      if (rect.top > window.innerHeight * 0.45) score += 700;
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
    return best;
  };
  const editor = findPromptEditor();
  if (!editor) return { ok: false, error: 'No Flow prompt editor found' };
  const source = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!source) return { ok: false, error: 'Prompt is empty' };
  editor.focus();
  if ('value' in editor) {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(editor), 'value')?.set;
    if (setter) setter.call(editor, source);
    else editor.value = source;
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    editor.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(editor);
    selection.removeAllRanges();
    selection.addRange(range);
    document.execCommand('insertText', false, source);
    if (!editorText(editor).toLowerCase().includes(source.toLowerCase().replace(/\s+/g, ' ').trim())) {
      try {
        range.selectNodeContents(editor);
        selection.removeAllRanges();
        selection.addRange(range);
        const dt = new DataTransfer();
        dt.setData('text/plain', source);
        editor.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      } catch {   }
    }
  }
  await sleep(300);
  const pageText = `${document.body ? document.body.innerText || '' : ''}`.toLowerCase();
  if (/application error.*client-side exception|client-side exception has occurred/.test(pageText)) {
    return { ok: false, error: 'Flow page crashed after prompt insert' };
  }
  const actual = editorText(editor).replace(/\s+/g, ' ').trim();
  const expected = source.replace(/\s+/g, ' ').trim();
  const actualCompact = actual.toLowerCase().replace(/\s+/g, '');
  const expectedCompact = expected.toLowerCase().replace(/\s+/g, '');
  return actual === expected || actual.includes(expected) || actualCompact.includes(expectedCompact)
    ? { ok: true, length: actual.length, expected: source.length, lines: source.split('\n').length, method: 'flow-editor' }
    : { ok: false, error: `Flow prompt verification failed: editor has ${actual.length}/${expected.length} normalized chars` };
}

async function pg_flowReturnToProjectComposer(pointOnly = false) {
  let clickAt = null;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textOf = (element) => `${element.innerText || ''} ${element.textContent || ''} ${element.getAttribute?.('aria-label') || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const clickElement = (element) => {
    if (!element) return false;
    const target = element.closest?.('button, [role="button"], a[href]') || element;
    if (pointOnly) { const r = target.getBoundingClientRect(); clickAt = {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}; return true; }
    try {
      if (typeof target.click === 'function') { target.click(); return true; }
    } catch {   }
    const rect = target.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y) || target;
    let sent = false;
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      let event = null;
      if (type.startsWith('pointer') && typeof PointerEvent === 'function') {
        event = new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y });
      } else if (typeof MouseEvent === 'function') {
        event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
      } else if (typeof Event === 'function') {
        event = new Event(type, { bubbles: true, cancelable: true });
      }
      if (event) {
        hit.dispatchEvent(event);
        if (hit !== target) target.dispatchEvent(event);
        sent = true;
      }
    }
    return sent;
  };
  const pageLooksLikeMediaDetail = () => {
    const bodyText = `${document.body ? document.body.innerText || '' : ''}`.toLowerCase();
    return /\/edit\//i.test(location.href) ||
      bodyText.includes('what do you want to change?') ||
      (bodyText.includes('hide history') && bodyText.includes('done'));
  };
  const hasProjectCreateComposer = () => {
    const bodyText = `${document.body ? document.body.innerText || '' : ''}`.toLowerCase();
    return bodyText.includes('what do you want to create?') && !bodyText.includes('what do you want to change?');
  };
  if (!pageLooksLikeMediaDetail()) {
    const project = /\/project\/[^/?#]+\/?(?:[?#]|$)/i.test(location.href);
    return { ok: project || hasProjectCreateComposer(), alreadyProject: project || hasProjectCreateComposer(), url: location.href };
  }
  for (let attempt = 1; attempt <= 3 && pageLooksLikeMediaDetail(); attempt++) {
    const done = Array.from(document.querySelectorAll('button, [role="button"], a[href], div, span'))
      .filter(visible)
      .map((item) => ({ item, text: textOf(item), rect: item.getBoundingClientRect() }))
      .filter(({ text, rect }) =>
        /\bdone\b|arrow_back|go back/.test(text) &&
        rect.top < 100 &&
        !/hide history|delete|download|favorite/.test(text)
      )
      .sort((a, b) => {
        const score = (candidate) =>
          (/^done$/.test(candidate.text) ? 5000 : 0) +
          (candidate.text.includes('arrow_back') ? 2000 : 0) +
          (candidate.rect.right > window.innerWidth - 220 ? 1000 : 0) -
          candidate.rect.left;
        return score(b) - score(a);
      })[0];
    if (done) clickElement(done.item);
    else history.back();
    if (clickAt) return { ok: false, returning: true, clickAt, url: location.href };
    const startedAt = Date.now();
    while (Date.now() - startedAt < 8000) {
      if (!pageLooksLikeMediaDetail() && (/\/project\/[^/?#]+\/?(?:[?#]|$)/i.test(location.href) || hasProjectCreateComposer())) {
        return { ok: true, returned: true, url: location.href };
      }
      await sleep(400);
    }
  }
  return {
    ok: !pageLooksLikeMediaDetail(),
    returned: !pageLooksLikeMediaDetail(),
    error: pageLooksLikeMediaDetail() ? 'Flow stayed on uploaded image detail page after upload' : null,
    url: location.href,
  };
}

 
function pg_flowEditorFocused() {
  const active = document.activeElement;
  const editor = active?.closest?.('textarea, [contenteditable="true"], [role="textbox"]') || (active?.matches?.('input[type="text"]') ? active : null);
  if (!editor) return false;
  const label = `${editor.getAttribute('placeholder') || ''} ${editor.getAttribute('aria-label') || ''}`.toLowerCase();
  return !/search/.test(label);
}

function pg_flowPromptEditorPoint() {
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textOf = (element) => `${element.getAttribute?.('placeholder') || ''} ${element.getAttribute?.('aria-label') || ''} ${element.innerText || ''} ${element.textContent || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const editor = Array.from(document.querySelectorAll('textarea, input[type="text"], [contenteditable="true"], [role="textbox"]'))
    .filter(visible)
    .map((item) => ({ item, text: textOf(item), rect: item.getBoundingClientRect() }))
    .filter(({ text }) => !/search assets|search|all statuses/.test(text))
    .sort((a, b) => {
      const score = (candidate) =>
        candidate.rect.top +
        (/what do you want|create|change|prompt/.test(candidate.text) ? 6000 : 0) +
        (candidate.rect.top > window.innerHeight * 0.55 ? 1500 : 0) +
        (candidate.rect.width > 220 ? 700 : 0);
      return score(b) - score(a);
    })[0];
  if (!editor) return { ok: false, error: 'Flow prompt editor not found' };
  try { editor.item.scrollIntoView({ block: 'center', inline: 'center' }); } catch {   }
  const rect = editor.item.getBoundingClientRect();
  return {
    ok: true,
    x: Math.max(1, Math.min(window.innerWidth - 2, rect.left + Math.min(80, rect.width / 2))),
    y: Math.max(1, Math.min(window.innerHeight - 2, rect.top + Math.min(28, rect.height / 2))),
    text: editor.text,
  };
}

function pg_flowVerifyPromptText(text) {
  const expected = String(text || '').replace(/\s+/g, ' ').trim();
  const expectedCompact = expected.toLowerCase().replace(/\s+/g, '');
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const cleanText = (element) => {
    const clone = element.cloneNode(true);
    for (const placeholder of Array.from(clone.querySelectorAll?.('[data-slate-placeholder="true"]') || [])) {
      placeholder.remove();
    }
    const valueText = 'value' in element ? String(element.value || '') : '';
    const visibleText = String(clone.innerText || '').trim();
    const fallbackText = String(clone.textContent || '').trim();
    return (valueText.trim() || visibleText || fallbackText).replace(/\s+/g, ' ').trim();
  };
  const editors = Array.from(document.querySelectorAll('textarea, input[type="text"], [contenteditable="true"], [role="textbox"]'))
    .filter(visible)
    .map((item) => ({ item, text: cleanText(item), rect: item.getBoundingClientRect() }))
    .filter(({ item, rect }) => {
      const hint = `${item.getAttribute?.('placeholder') || ''} ${item.getAttribute?.('aria-label') || ''}`;
      if (/search|find scene|all statuses/i.test(hint) || item.closest?.('flow-video-tile')) return false;
       
      return rect.top > window.innerHeight * 0.45 || !!item.matches?.('.ProseMirror[contenteditable="true"], [data-slate-editor="true"]');
    })
    .sort((a, b) => b.text.length - a.text.length);
  const actual = editors[0]?.text || '';
  const actualCompact = actual.toLowerCase().replace(/\s+/g, '');
   
   
   
  let composer = editors.slice().sort((a, b) => b.rect.top - a.rect.top)[0]?.item || null;
  for (let depth = 0; composer?.parentElement && depth < 3; depth++) composer = composer.parentElement;
  const composerText = composer && !composer.closest?.('flow-video-tile') && !composer.querySelector?.('flow-video-tile') ? String(composer.innerText || '') : '';
  const bodyText = composerText.replace(/\s+/g, ' ').trim();
  const bodyCompact = bodyText.toLowerCase().replace(/\s+/g, '');
  const expectedLower = expected.toLowerCase();
  const anchors = [
    expectedLower.match(/\bscene\s+\d+[^.]{0,80}/)?.[0],
    expectedLower.match(/\bduration:\s*\d+s/)?.[0],
    expectedLower.match(/\bnegative:[^.]{0,100}/)?.[0],
    expectedLower.match(/\baction:[^.]{0,120}/)?.[0],
  ].filter(Boolean);
  const anchorHits = anchors.filter((anchor) => bodyText.toLowerCase().includes(anchor)).length;
   
  const visibleEnough = (anchors.length >= 2 && anchorHits >= 2) ||
    (expectedCompact.length > 100 && bodyCompact.includes(expectedCompact.slice(Math.max(0, expectedCompact.length - 500))));
  return actual === expected || actual.includes(expected) || actualCompact.includes(expectedCompact) || visibleEnough
    ? { ok: true, length: actual.length, expected: expected.length, method: visibleEnough && !actual ? 'debugger-insertText-visible-body' : 'debugger-insertText' }
    : { ok: false, error: `editor has ${actual.length}/${expected.length} normalized chars`, actualPreview: actual.slice(0, 120), bodyPreview: bodyText.slice(-180) };
}

function pg_flowVerifyImagePrompt(text, segments) {
  const normalize = value => String(value || '').replace(/[\u200B\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
  const editors = Array.from(document.querySelectorAll('textarea, input[type="text"], [contenteditable="true"], [role="textbox"]'))
    .filter(editor => {
      const rect = editor.getBoundingClientRect();
      const style = window.getComputedStyle(editor);
      const hint = (editor.getAttribute('placeholder') || '') + ' ' + (editor.getAttribute('aria-label') || '');
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'
        && !/search|find scene|all statuses/i.test(hint) && !editor.closest('flow-grid-tile-container');
    });
  const editor = editors.find(el => el.matches('.ProseMirror[contenteditable="true"], [data-slate-editor="true"]'))
    || editors.find(el => el === document.activeElement)
    || editors.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0];
  if (!editor) return false;
  const chipSelector = '.mention-chip[data-mention-id]';
  const chips = Array.from(editor.querySelectorAll(chipSelector));
  if (!segments) return !chips.length && normalize(editor.value ?? editor.innerText) === normalize(text);
  const mentions = segments.filter(segment => segment.type === 'photo').map(segment => segment.name.toLowerCase());
  if (chips.length !== mentions.length || chips.some((chip, index) => normalize(chip.textContent).toLowerCase() !== mentions[index])) return false;
   
  const marker = '\uFFFC';
  const read = node => {
    if (node.nodeType === 3) return node.textContent;
    if (node.matches?.(chipSelector)) return marker;
    if (node.matches?.('[data-slate-placeholder="true"]')) return '';
    const content = Array.from(node.childNodes).map(read).join('');
    return node.matches?.('p, div, br') ? content + ' ' : content;
  };
  const exact = value => normalize(value).replace(/ *\uFFFC */g, marker);
  return exact(read(editor)) === exact(segments.map(segment => segment.type === 'photo' ? marker : segment.text).join(''));
}

async function flowAssertImageDraft(tabId, text, names, segments = null, previews = [], world) {
  const fail = reason => new Error('Flow image draft changed: ' + reason + '. No generation submitted.');
  if (!await exec(tabId, pg_flowVerifyImagePrompt, [text, segments], world)) throw fail('composer text or inline references do not match this item');
   
  const attachedNames = segments ? [...new Set(segments.filter(segment => segment.type === 'photo').map(segment => segment.name.toLowerCase()))] : names;
  if (!(await exec(tabId, pg_flowExistingImages, [attachedNames, true, previews, Boolean(segments)], world))?.exact) throw fail('attached references do not match this item');
}

function pg_flowGeneratePoint() {
  const pageText = `${document.body ? document.body.innerText || '' : ''}`.toLowerCase();
  if (/application error.*client-side exception|client-side exception has occurred/.test(pageText)) {
    return { ok: false, crashed: true, error: 'Flow page crashed before generation could start' };
  }
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textOf = (element) => `${element.innerText || ''} ${element.textContent || ''} ${element.getAttribute('aria-label') || ''} ${element.getAttribute('title') || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const candidates = Array.from(document.querySelectorAll('button, [role="button"], [aria-label]'))
    .filter(visible)
    .map((item) => {
      const rect = item.getBoundingClientRect();
      const text = textOf(item);
      const disabled = item.disabled || item.getAttribute('aria-disabled') === 'true';
      return { item, text, disabled, rect };
    })
    .filter(({ text, rect }) =>
      rect.top > window.innerHeight * 0.6 &&
      /start generation|arrow_forward|\bgenerate\b|\bsend\b|submit/.test(text) &&
      !/add_2|add media|add ingredients|cancel|delete|trash|settings trigger|download/.test(text)
    )
    .sort((a, b) => {
      const score = (c) =>
        (c.text.includes('start generation') ? 9000 : 0) +
        (c.rect.width <= 90 && c.rect.height <= 90 ? 2000 : 0) +
        c.rect.left;
      return score(b) - score(a);
    });
  const best = candidates[0];
  if (!best) return { ok: false, error: 'Flow generate button not found' };
  return {
    ok: true,
    x: Math.max(1, Math.min(window.innerWidth - 2, best.rect.left + best.rect.width / 2)),
    y: Math.max(1, Math.min(window.innerHeight - 2, best.rect.top + best.rect.height / 2)),
    disabled: best.disabled,
    text: best.text.slice(0, 60),
  };
}

 
 
function pg_flowCreditState() {
  const clean = value => String(value || '').toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  const labels = Array.from(document.querySelectorAll('[aria-label], [title], [data-tooltip], [role="tooltip"], [role="alert"], [role="dialog"]'))
    .map(element => [element.getAttribute('aria-label'), element.getAttribute('title'), element.getAttribute('data-tooltip'),
      /^(?:tooltip|alert|dialog)$/.test(element.getAttribute('role') || '') ? element.innerText : ''].join(' '))
    .map(clean).filter(text => /credit|quota|limit/.test(text));
  const text = clean(`${document.body ? document.body.innerText || '' : ''} ${labels.join(' ')}`);
  return { text, lowCredits: /running low on (?:google flow |ai |flow )?credits|add ai credits|top up to get more/.test(text) };
}

 
 
function pg_flowComposerCleared() {
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const editors = Array.from(document.querySelectorAll('textarea, [contenteditable="true"], [role="textbox"]'))
    .filter(visible)
    .filter((el) => el.getBoundingClientRect().top > window.innerHeight * 0.5)
    .filter(el => !el.querySelector?.('textarea,[contenteditable="true"],[role="textbox"]'));
  if (!editors.length) return { cleared: false, editorCount: 0 };
  const chars = editors.reduce((total, el) => {
    const clone = el.cloneNode(true);
    for (const placeholder of Array.from(clone.querySelectorAll?.('[data-slate-placeholder="true"]') || [])) placeholder.remove();
    const valueText = 'value' in el ? String(el.value || '') : '';
    const visibleText = String(clone.innerText || '').trim();
    return total + (valueText.trim() || visibleText).replace(/\uFEFF/g, '').trim().length;
  }, 0);
  return { cleared: chars === 0, editorCount: editors.length, chars };
}

function pg_flowCheckStatus(selectors, baselineSources, failureBaselineText, failureBaselineScopes, promptText, ownKey = '') {
   
  const flowMarks = window.__flowStudioMarks || (window.__flowStudioMarks = {sub: new WeakMap(), res: new WeakMap()});
  const markOf = (el, kind) => (el && typeof el === 'object' && flowMarks[kind].get(el)) || null;
  selectors = selectors || { video: 'video' };
  const text = (document.body ? document.body.innerText : '').toLowerCase();
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textOf = (element) => `${element.innerText || ''} ${element.textContent || ''} ${element.getAttribute?.('aria-label') || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const mediaCardText = (element) => {
    const tile = element.closest('flow-video-tile');
    if (tile) return textOf(tile);
    let node = element;
    let best = '';
    for (let depth = 0; node && depth < 8; depth++, node = node.parentElement) {
      const rect = node.getBoundingClientRect();
      const txt = textOf(node);
      if (
        txt &&
        rect.width >= element.getBoundingClientRect().width &&
        rect.height >= element.getBoundingClientRect().height &&
        rect.height < 520
      ) {
        best = txt;
      }
    }
    return best;
  };
  const videos = Array.from(document.querySelectorAll(selectors.video || 'video')).filter(visible);
  const statusVideos = videos.map((video) => {
    const cardText = mediaCardText(video);
    const playable =
      !!(video.currentSrc || video.src) &&
      video.readyState >= 1 &&
      (video.videoWidth > 0 || (Number.isFinite(video.duration) && video.duration > 0));
    const inProgress = /\b\d{1,3}\s*%/.test(cardText) || (!playable && /\bgenerating\b|\bprocessing\b|\brendering\b|\bqueued\b|\bloading\b/.test(cardText));
    return { playable, inProgress, cardText };
  });
  const completedVideos = statusVideos.filter((item) => item.playable && !item.inProgress);
   
   
   
  const posterKeys = new Set();
  const posterBusy = new Set();
   
   
  for (const tile of document.querySelectorAll('flow-video-tile')) {
    if (!visible(tile)) continue;
    const rect = tile.getBoundingClientRect();
    const key = `${Math.round(rect.left)},${Math.round(rect.top)}`;
    const thumbnail = tile.querySelector('img[alt="Generated video thumbnail"]');
    const video = tile.querySelector('video');
    const finished = !!(thumbnail && (thumbnail.currentSrc || thumbnail.src)) ||
      !!(video && (video.currentSrc || video.src) && video.readyState >= 1);
    posterKeys.add(key);
    if (!finished || /\b\d{1,3}\s*%/.test(textOf(tile))) posterBusy.add(key);
  }
  for (const leaf of Array.from(document.querySelectorAll('*')).filter((e) => e.children.length === 0 && (e.textContent || '').trim() === 'play_circle')) {
    if (leaf.closest('flow-video-tile')) continue;
    let node = leaf;
    for (let i = 0; i < 10 && node.parentElement; i++) {
      node = node.parentElement;
      const r0 = node.getBoundingClientRect();
      if (r0.width > 100 && r0.height > 150 && r0.height < 520) break;
    }
    if (!visible(node)) continue;
    const r = node.getBoundingClientRect();
    const key = `${Math.round(r.left)},${Math.round(r.top)}`;
    posterKeys.add(key);
    if (/\b\d{1,3}%\b|generating|processing|rendering|queued|loading/.test(textOf(node))) posterBusy.add(key);
  }
  const posterCompleted = Array.from(posterKeys).filter((k) => !posterBusy.has(k)).length;
  const playableVideo = completedVideos.length > 0 || posterCompleted > 0;
  const baseline = new Set(baselineSources || []);
   
   
  if (ownKey) window.__flowStudioRetag?.();
  const ownTile = tile => { const value = markOf(tile, 'sub') || ''; return value === ownKey || value.startsWith(ownKey + '#'); };
  const newTiles = Array.from(new Set([...document.querySelectorAll('flow-video-tile'), ...document.querySelectorAll('flow-grid-tile-container')]))
    .filter(tile => ownKey ? ownTile(tile) : !baseline.has(`tile:${markOf(tile, 'res')}`));
  const failurePhrases = [
    'failed', 'could not generate', 'unable to generate', 'try a different prompt',
    'violates', 'policy', 'something went wrong',
    'seem to be encountering an error', 'encountered an error', 'ran into an error',
    'can i try something else for you',
    'videos of real people', 'having a hard time fulfilling', 'can i help you with something else',
  ];
   
   
  const scopeText = (element) => {
    let value = String(element.innerText || '');
    const title = element.querySelector?.('.footer-title')?.textContent;
    if (title && title.trim()) value = value.split(title).join(' ');
    return value.toLowerCase().replace(/\s+/g, ' ').trim();
  };
  const finishedTile = (tile) => {
    const thumbnail = tile.querySelector?.('img[alt="Generated video thumbnail"]');
    return !!(thumbnail && (thumbnail.currentSrc || thumbnail.src)) && !/\b\d{1,3}\s*%/.test(textOf(tile));
  };
  let candidateScopes = baselineSources && document.querySelectorAll('flow-video-tile,flow-grid-tile-container').length
    ? [...newTiles.filter(tile => !finishedTile(tile)), ...Array.from(document.querySelectorAll('[role="alert"]'))].filter(visible).map(scopeText)
    : [text.slice(-3000)];
  let scopedFailures = false;
  if (ownKey) {
     
    scopedFailures = true;
    candidateScopes = [...newTiles.filter(tile => !finishedTile(tile)).filter(visible).map(scopeText),
      ...Array.from(document.querySelectorAll('[role="alert"]')).filter(visible).map(scopeText).filter(value => /unusual activity|browser extensions that modify the page/.test(value))];
  } else if (Array.isArray(failureBaselineScopes)) {
    const currentScopes = Array.from(document.querySelectorAll('flow-video-tile,flow-grid-tile-container,[role="alert"]')).filter(visible).map(scopeText);
     
     
    if (currentScopes.length) {
      scopedFailures = true;
      candidateScopes = candidateScopes.filter(scope =>
        currentScopes.filter(value => value === scope).length > failureBaselineScopes.filter(value => value === scope).length);
    }
  }
   
   
   
  const promptNorm = String(promptText || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const withoutPrompt = (value) => {
    let out = String(value || '');
    if (promptNorm.length < 20) return out;
    out = out.split(promptNorm).join(' ');
    const head = promptNorm.slice(0, 80);
    for (let at = out.indexOf(head), guard = 0; at >= 0 && guard < 20; at = out.indexOf(head), guard++) out = out.slice(0, at) + ' ' + out.slice(at + promptNorm.length);
    return out;
  };
  const videoLoadWarning = /\b(?:warning\s+)?(?:failed[.:\s]+)?(?:the\s+)?video\s+failed\s+to\s+load\b(?:[.!\s]+refresh\b)?/gi;
  const loadWarning = newTiles.some(tile => visible(tile) && withoutPrompt(scopeText(tile)).search(videoLoadWarning) >= 0);
  const generationWarning = value => withoutPrompt(value).replace(videoLoadWarning, ' ').trim();
  const failureScope = candidateScopes.map(generationWarning).find(scope => failurePhrases.some(phrase => {
    if (!scope.includes(phrase)) return false;
     
     
     
    if (scopedFailures || typeof failureBaselineText !== 'string') return true;
    return generationWarning(text).split(phrase).length > generationWarning(failureBaselineText).split(phrase).length;
  })) || '';
   
   
  const currentStillRendering = newTiles.some(tile => visible(tile) && /\b\d{1,3}\s*%/.test(textOf(tile)));
  const accountWarning = /unusual activity|browser extensions that modify the page/.test(failureScope);
  const failureText = failureScope && (!currentStillRendering || accountWarning) ? failureScope.trim().slice(0,4000) : null;
   
   
   
  const progressPercent = Math.max(
    0,
    ...statusVideos
      .filter((item) => item.inProgress)
      .map((item) => {
        const match = String(item.cardText || '').match(/\b(\d{1,3})\s*%/);
        return match ? Number(match[1]) : 0;
      })
  ) || null;
  return {
    text: text.slice(-2000),
    hasVideo: playableVideo,
    ready: playableVideo,
    loadWarning,
    failureText,
    failureKind: failureText && /polic(?:y|ies)|violat|different prompt|real people/.test(failureScope) ? 'policy' : (failureText ? 'transient' : null),
    videoCount: Math.max(completedVideos.length, posterCompleted),
    rawVideoCount: Math.max(videos.length, posterKeys.size),
    generatingCount: Math.max(statusVideos.filter((item) => item.inProgress).length, posterBusy.size),
    progressPercent,
  };
}

function pg_getVideoSource(selectors, options) {
   
  const flowMarks = window.__flowStudioMarks || (window.__flowStudioMarks = {sub: new WeakMap(), res: new WeakMap()});
  const markOf = (el, kind) => (el && typeof el === 'object' && flowMarks[kind].get(el)) || null;
  selectors = selectors || { video: 'video' };
  options = options || {};
  const excludeSources = new Set((options.excludeSources || []).filter(Boolean));
  const completedOnly = !!options.completedOnly;
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const textOf = (element) => `${element.innerText || ''} ${element.textContent || ''} ${element.getAttribute?.('aria-label') || ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const cardText = (element) => {
    let node = element;
    let best = '';
    for (let depth = 0; node && depth < 8; depth++, node = node.parentElement) {
      const rect = node.getBoundingClientRect();
      const txt = textOf(node);
      if (txt && rect.width >= element.getBoundingClientRect().width && rect.height >= element.getBoundingClientRect().height && rect.height < 560) {
        best = txt;
      }
    }
    return best;
  };
  const videos = Array.from(document.querySelectorAll(selectors.video))
    .filter((video) => {
      const src = video.currentSrc || video.src;
      if (!src) return false;
      if (excludeSources.has(src)) return false;
      const tile = video.closest('flow-video-tile');
      if (tile && (excludeSources.has(`tile:${markOf(tile, 'res')}`) ||
        Array.from(tile.querySelectorAll('img')).some(img => excludeSources.has(`poster:${img.currentSrc || img.src}`)))) return false;
      if (completedOnly && !visible(video)) return false;
      const text = cardText(video);
      if (completedOnly && /\b\d{1,3}%\b|generating|processing|rendering|queued|loading/.test(text)) return false;
      return !completedOnly || (
        video.readyState >= 1 &&
        (video.videoWidth > 0 || (Number.isFinite(video.duration) && video.duration > 0))
      );
    })
    .sort((a, b) => {
      const score = (video) => {
        const rect = video.getBoundingClientRect();
        const topLeftScore = (window.innerHeight - rect.top) + (window.innerWidth - rect.left);
        return (
          (video.readyState >= 1 ? 1000000 : 0) +
          (video.videoWidth * video.videoHeight) +
          (video.getClientRects().length ? 100000 : 0) +
          topLeftScore
        );
      };
      return score(b) - score(a);
    });
  const video = videos[0];
  if (!video) return { ok: false, error: 'No completed new video element with a source found' };
  const src = video.currentSrc || video.src;
  let host = 'page blob';
  try { host = new URL(src).hostname || new URL(src).protocol; } catch {   }
  return {
    ok: true,
    src,
    host,
    readyState: video.readyState,
    width: video.videoWidth,
    height: video.videoHeight,
    count: videos.length,
  };
}

 
 
 
 
function pg_flowTrackedTilePoint(key) {
  const tracker = window.__flowStudioResultTrackers?.[key] || window.__flowStudioResultTracker;
  const tile = tracker && tracker.key === key ? tracker.tile : null;
  if (!tile || !tile.isConnected) return {ok:false, error:'tracked image tile not found'};
  tile.scrollIntoView({block:'center', inline:'center'});
  const picture = tile.querySelector('img') || tile, rect = picture.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 ? {ok:true, x:rect.left + rect.width / 2, y:rect.top + rect.height / 2} : {ok:false, error:'tracked image tile is not visible'};
}

function pg_startMediaExtraction(sourceUrl) {
  window.__flowMedia = { state: 'working', b64: null, error: null };
  const requestState = window.__flowMedia;
  if (!sourceUrl) {
    window.__flowMedia = { state: 'error', b64: null, error: 'No media source URL' };
    return 'no-media';
  }
  fetch(sourceUrl, { credentials: 'include' })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.arrayBuffer();
    })
    .then((buf) => {
      if (window.__flowMedia !== requestState) return;
      const bytes = new Uint8Array(buf);
      let binary = '';
      const CHUNK = 0x8000;  
      for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
      }
      window.__flowMedia = { state: 'done', b64: btoa(binary), error: null, byteLength: bytes.length };
    })
    .catch((e) => {
      if (window.__flowMedia === requestState) window.__flowMedia = { state: 'error', b64: null, error: String(e) };
    });
  return 'started';
}

function pg_pollMediaExtraction() {
  const v = window.__flowMedia;
  if (!v) return { state: 'missing' };
  return { state: v.state, error: v.error, byteLength: v.byteLength || 0 };
}

function pg_readMediaChunk(offset, size) {
  const v = window.__flowMedia;
  if (!v || v.state !== 'done' || !v.b64) return null;
  return v.b64.slice(offset, offset + size);
}

function pg_mediaB64Length() {
  const v = window.__flowMedia;
  return (v && v.b64) ? v.b64.length : 0;
}

 
 
 
function pg_extractLastFrame(excludeSources = [], expectedResult = null) {
   
  const flowMarks = window.__flowStudioMarks || (window.__flowStudioMarks = {sub: new WeakMap(), res: new WeakMap()});
  const markOf = (el, kind) => (el && typeof el === 'object' && flowMarks[kind].get(el)) || null;
  return new Promise((resolve) => {
    const visible = (element) => {
      if (!element) return false;
      const rect = element.getBoundingClientRect();
      const style = window.getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    };
    const videos = Array.from(document.querySelectorAll('video'))
      .filter(v => !excludeSources.includes(v.currentSrc || v.src) && !excludeSources.includes(`tile:${markOf(v.closest('flow-video-tile'), 'res')}`))
      .filter(v => {
        if (!expectedResult) return true;
        const key = value => String(value || '').split('?')[0].split('#')[0];
        const tile = v.closest('flow-video-tile') || v.closest('flow-grid-tile-container, flow-tile-container');
        if (expectedResult.posterSources?.length) return !!tile && Array.from(tile.querySelectorAll('img')).some(img => expectedResult.posterSources.some(src => key(src) === key(img.currentSrc || img.src)));
        if (expectedResult.videoSource) return key(v.currentSrc || v.src) === key(expectedResult.videoSource);
        return !!tile && !!expectedResult.tileId && markOf(tile, 'res') === expectedResult.tileId;
      })
      .filter((v) => visible(v) && (v.currentSrc || v.src) && Number.isFinite(v.duration) && v.duration > 0 && v.videoWidth > 0)
      .sort((a, b) => ((b.videoWidth * b.videoHeight) - (a.videoWidth * a.videoHeight)));
    const video = videos[0];
    if (!video) {
      resolve({ ok: false, error: 'No completed video element for last-frame extraction' });
      return;
    }
    const finish = (b64) => resolve({ ok: true, b64, width: video.videoWidth, height: video.videoHeight });
    try {
      const onSeeked = () => {
        video.removeEventListener('seeked', onSeeked);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          canvas.getContext('2d').drawImage(video, 0, 0);
          const b64 = canvas.toDataURL('image/png').split(',')[1];
          finish(b64);
        } catch (e) {
          resolve({ ok: false, error: `Canvas protected: ${String(e && e.message ? e.message : e)}` });
        }
      };
      video.addEventListener('seeked', onSeeked);
      video.currentTime = Math.max(0, video.duration - 0.15);
      setTimeout(() => {
        video.removeEventListener('seeked', onSeeked);
        resolve({ ok: false, error: 'Timed out seeking to the last frame' });
      }, 5000);
    } catch (e) {
      resolve({ ok: false, error: String(e && e.message ? e.message : e) });
    }
  });
}

 
 
 

function buildPromptForItem(item, fileB64s) {
  const source = String(item.generationText || item.text || '').trim();
  const names = (fileB64s || [])
    .map((file) => String(file?.name || '').trim())
    .filter(Boolean);
  if (!names.length) return source;
   
  if (settings.mode === 'frame-to-video' && (fileB64s || []).length === 1) return source;
  const alreadyMentionsAll = names.every((name) => source.toLowerCase().includes(name.toLowerCase()));
  if (alreadyMentionsAll) return source;
  return [
    `UPLOADED ASSETS TO USE: ${names.join(', ')}`,
    'Use the uploaded asset filename(s) above as the visual reference for the matching scene or character names in this prompt.',
    '',
    source,
  ].join('\n');
}

function flowLaunchUrl(source) {
  try {
    const url=new URL(source);
    if(!['flow.google','flow.google.com','labs.google'].includes(url.hostname))return DEFAULT_SETTINGS.flowProjectUrl;
    const home=url.hostname==='labs.google'?'/fx/tools/flow/':'/';
    const accountPath=url.pathname.match(/\/u\/(\d+)\//);
    url.pathname=accountPath ? home+'u/'+accountPath[1]+'/' : home;
    url.hash='';
    const authuser=url.searchParams.get('authuser');url.search='';
    if(authuser!==null)url.searchParams.set('authuser',authuser);
    return url.href;
  }catch{return DEFAULT_SETTINGS.flowProjectUrl;}
}

function pg_flowPageLanguage() { return document.documentElement.lang || ''; }

 
 
 
async function ensureFlowEnglish(tabId, item, beforeReload = null) {
  const lang = await exec(tabId, pg_flowPageLanguage, []).catch(() => '');
  if (typeof lang !== 'string' || !lang || /^en\b/i.test(lang)) return;
  const current = await chrome.tabs.get(tabId);
  const url = new URL(current.url);
  url.searchParams.set('hl', 'en');
  log(`${item.id}: Flow page language is "${lang}"; reloading Flow in English (hl=en) so its labels match the automation.`);
  if (beforeReload) await beforeReload();    
  item.detail = 'switching Flow to English';
  renderQueue();
  await chrome.tabs.update(tabId, {url: url.href});
  await sleep(500);
  await waitForTabComplete(tabId);
  await sleep(2500);
  const after = await exec(tabId, pg_flowPageLanguage, []).catch(() => '');
  if (typeof after === 'string' && after && !/^en\b/i.test(after)) log(`${item.id}: Flow still shows language "${after}" after hl=en; some steps may not find Flow's buttons. Set Flow or the Google account language to English.`);
}

 
async function ensureFlowProjectReady(tabId,item,token){
  for(let attempt=0;attempt<20;attempt++){
    assertRunActive(token);
    const nav=await flowExecWithRealClick(tabId,pg_flowEnsureProject,[],{waitMs:1500});
    if(nav?.ok)return;
    item.detail=nav?.creatingProject?'creating Flow project':'waiting for Flow composer';renderQueue();
    await sleep(1500);
  }
  throw Error('Flow composer did not become ready. Open the project and press Retry.');
}

function pg_flowCurrentUrl() { return location.href; }
async function getFlowTab(slot) {
  if (typeof flowParallelCount === 'function' && flowParallelCount() > 1 && slot !== 0 && !slotTabs.has(slot)) { const shared = await getFlowTab(0); slotTabs.set(slot, shared.id); return shared; }
  if (slotTabs.has(slot)) {
    let tab;
    try {
      const requestedId = slotTabs.get(slot);
      tab = await chrome.tabs.get(requestedId);
       
       
      if (tab.id !== requestedId) {
        const mobile = typeof navigator !== 'undefined' && (!!navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || ''));
        tab = mobile ? (await chrome.tabs.query({})).find(candidate => candidate.id === requestedId) : null;
        if (!tab) throw new Error('Requested Flow tab is unavailable');
      }
    } catch { throw Object.assign(new Error('The selected Flow tab was closed. Open Flow with the intended account and restart the queue.'), {code:'FLOW_TAB_CHANGED'}); }
     
     
    const flowUrl = /^https:\/\/(?:labs\.google|flow\.google(?:\.com)?)\//i;
    if (!flowUrl.test(tab.url || tab.pendingUrl || '')) {
      const actual = await exec(tab.id, pg_flowCurrentUrl, []).catch(() => '');
      if (!flowUrl.test(actual)) throw Object.assign(new Error('The Flow tab used by this queue is no longer on Google Flow. Open your Flow project in that tab again, then press Start.'), {code:'FLOW_TAB_CHANGED'});
    }
    return tab;
  }
  const specific = /^https:\/\/(?:labs\.google|flow\.google(?:\.com)?)\//i.test(settings.flowProjectUrl)
    ? settings.flowProjectUrl
    : DEFAULT_SETTINGS.flowProjectUrl;
   
   
  const url = settings.concurrentPrompts <= 1 || (typeof flowParallelCount === 'function' && flowParallelCount() > 1) ? specific : flowLaunchUrl(specific);
  const tab = await chrome.tabs.create({ url, active: settings.openTabWhileGenerating });
  slotTabs.set(slot, tab.id);
  await registerAutomationTab(tab.id);
  return tab;
}

 
 
 
 
let flowDownloadTurn = Promise.resolve();

 
 
 
 
function flowParallelCount() {
  if ((settings.platform || 'flow') !== 'flow') return 1;
  if (settings.chainLastFrame && settings.mode === 'frame-to-video') return 1;    
  return Math.min(2, Math.max(1, Number(settings.flowParallel) || 1));
}
function runConcurrency() { if (typeof quotaSolo !== 'undefined' && quotaSolo) return 1; if (settings.platform === 'vids') return 1; if (settings.platform === 'oxlabs') { const ox = globalThis.window?.OxLabsEngine; const cap = ox?.knownParallelLimit?.() || 3; return ox?.resolveOxlabsConcurrency ? ox.resolveOxlabsConcurrency(settings.oxlabsParallel, cap) : Math.max(1, Math.min(14, Number(settings.oxlabsParallel) || cap)); } if (settings.platform === 'happywan') { const hw = globalThis.window?.HappyWanEngine; return hw?.resolveConcurrency ? hw.resolveConcurrency(settings.happywanParallel) : Math.max(1, Math.min(5, Number(settings.happywanParallel) || 2)); } return ['muse','higgsfield'].includes(settings.platform)?1:(settings.platform || 'flow') === 'flow' ? flowParallelCount() : settings.concurrentPrompts; }
let flowPageTurn = Promise.resolve();
function flowPageLock() {
  let release;
  const previous = flowPageTurn;
  flowPageTurn = new Promise(resolve => { release = resolve; });
  return previous.then(() => { let done = false; return () => { if (!done) { done = true; release(); } }; });
}
const flowInFlight = new Set();    
let flowDraining = null;           
async function flowLockForSend(item, token) {
  for (;;) {
    const release = await flowPageLock();
    if (!flowDraining || flowDraining === item.id) return release;
    release(); await sleep(1000); assertRunActive(token);
  }
}
 
async function flowDrainOthers(item, token, why, page) {
  const others = () => [...flowInFlight].some(id => id !== item.id);
  if (flowParallelCount() <= 1 || !others()) return;
  flowDraining = item.id;
  page.release?.(); page.release = null;
  while (others()) { item.detail = `waiting for the other Flow prompts to finish before ${why}`; renderQueue(); await sleep(2000); assertRunActive(token); }
  page.release = await flowPageLock();
}
let flowDownloadsPending = 0;
 
 
const flowDownloadUnsafeTabs = new Set();
 
 
 
function flowOthersInFlight(id) {
  if (typeof flowInFlight !== 'undefined' && typeof flowParallelCount === 'function' && flowParallelCount() > 1) return [...flowInFlight].some(other => other !== id);
   
   
  return typeof activeRuns !== 'undefined' && [...activeRuns.keys()].some(other => other !== id);
}
async function downloadVideoViaMenu(...args) {
   
   
  const previous = flowDownloadTurn;
  const waiting = flowDownloadsPending > 0;
  flowDownloadsPending++;
  let release;
  flowDownloadTurn = new Promise((resolve) => { release = resolve; });
  if (waiting) {
    try { args[3]?.('generation complete — waiting for the previous Flow download/upscale; this download has not started'); }
    catch {   }
  }
  await previous;
  try { return await downloadVideoViaMenuUnlocked(...args); }
  finally { flowDownloadsPending--; release(); }
}

function matchesFlowDownload(item, tabUrl, startedAt) {
  if (Date.parse(item.startTime || '') < startedAt) return false;
  const flowOrigin = /^https:\/\/(?:flow\.google\.com|labs\.google|flow\.google)(?:\/|$)/i;
  const knownMp4 = /video\/mp4/i.test(item.mime || '') || /\.mp4(?:$|[?#])/i.test(item.filename || '') || /\.mp4(?:$|[?#])/i.test(item.url || '');
   
   
   
  const mime = String(item.mime || '').toLowerCase();
  const unknownType = !mime || /^(?:application|binary)\/octet-stream$/.test(mime);
  const clearlyOther = /^(?:image|text|audio)\//.test(mime) || /json|html|zip|pdf/.test(mime) || /\.(?:png|jpe?g|webp|gif|txt|json|zip|csv|html?)(?:$|[?#])/i.test(item.filename || '');
  const fromFlow = flowOrigin.test(item.referrer || '') || flowOrigin.test(String(item.url || '').replace(/^blob:/, '')) ||
    flowOrigin.test(String(item.finalUrl || '').replace(/^blob:/, '')) || /^https:\/\/flow-content\.google\//i.test(item.url || '');
  const media = knownMp4 || (unknownType && fromFlow && !clearlyOther);
  if (!media) return false;
  if (item.referrer) {
    if (!flowOrigin.test(item.referrer)) return false;
    try {
      const ref = new URL(item.referrer);
      return ref.pathname === '/' || ref.pathname === new URL(tabUrl).pathname;
    } catch { return false; }
  }
   
   
  return flowOrigin.test((item.url || '').replace(/^blob:/, '')) ||
    /^https:\/\/flow-content\.google\//i.test(item.url || '');
}

async function downloadVideoViaMenuUnlocked(tabId, promptId, excludeSources, onStage, targetMp4Name, onDownloadStarted, expectedResult, captureForWorkspace=false) {
  const recoverTimedOutPage = async () => {
    if (!flowDownloadUnsafeTabs.has(tabId)) return;
    if (typeof flowOthersInFlight === 'function' && flowOthersInFlight(promptId)) { try { onStage?.('Flow refresh postponed until the other prompts are saved'); } catch {   } return; }
    try { onStage?.('refreshing Flow after the previous download timeout'); } catch {   }
     
     
    await chrome.tabs.reload(tabId);
    await waitForTabComplete(tabId, 60000);
    flowDownloadUnsafeTabs.delete(tabId);
  };
  await recoverTimedOutPage();
  const downloadStartedAt = Date.now();
  const stage = (text) => {
    try { onStage && onStage(text); } catch {   }
    if (/^(locating|opening|hovering|clicking|settling)\b/.test(text)) log(`${promptId}: ${text} (+${Math.round((Date.now() - downloadStartedAt) / 1000)}s after download lookup started).`);
  };
  let openedAnyMenu = false;
  let handedOff = false;
  let videoReplies = null;
  const target = { tabId };
  let ownsDebugger = false;
  const releaseDebugger = async () => {
    if (!ownsDebugger) return;
    ownsDebugger = false;
    await chrome.debugger.detach(target).catch(() => {});
  };
  try {
     
     
     
    try {
      await chrome.debugger.attach(target, '1.3');
      ownsDebugger = true;
    } catch (e) {
      if (!/another debugger|already attached/i.test(String(e?.message || e))) throw e;
    }
    await sleep(350);
    stage('locating the finished video card');
    let resultPin = expectedResult;
    const locateConfirmedCard = async () => {
      let lastError = 'card lookup: no response';
      for (let attempt = 0; attempt < 20; attempt++) {
        if (typeof stopRequested !== 'undefined' && stopRequested) throw new Error('Cancelled by user');
        const found = await exec(tabId, pg_flowVideoCardPoint, [excludeSources || [], resultPin]);
        if (found?.ok) return found;
        lastError = found?.error || 'card lookup: no response';
         
        if (!resultPin || attempt === 19) break;
        stage(`restoring the confirmed video card (lookup retry ${attempt + 1}/19)`);
        await exec(tabId, pg_flowRestoreConfirmedVideoView, [resultPin]);
        await sleep(800);
      }
      throw new Error(lastError);
    };
    const card = await locateConfirmedCard();
    resultPin = expectedResult || card.identity;
    const mobileMenu = typeof navigator !== 'undefined' && (!!navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || ''));
    const openDownloadSizes = async () => {
    if (mobileMenu) {
       
       
       
      stage('opening the confirmed video touch menu');
      const send = (method, params) => chrome.debugger.sendCommand(target, method, params);
      const current = await locateConfirmedCard();
      openedAnyMenu = true;
      await send('Input.dispatchMouseEvent', {type:'mouseMoved', x:current.hover.x, y:current.hover.y, button:'none'});
      await send('Input.dispatchMouseEvent', {type:'mousePressed', x:current.hover.x, y:current.hover.y, button:'right', clickCount:1});
      await send('Input.dispatchMouseEvent', {type:'mouseReleased', x:current.hover.x, y:current.hover.y, button:'right', clickCount:1});
      await sleep(700);
    } else {
       
      stage('hovering the video card for its download menu');
      await flowCdpMouseMove(tabId, card.hover.x, card.hover.y, true);
      await sleep(700);
      let button = null;
      for (let attempt = 0; attempt < 8 && !button; attempt++) {
        const re = await locateConfirmedCard();
        button = re && re.ok ? re.button : null;
        if (!button) {
           
           
          if (attempt === 4) { await cdpEscape((method, params) => chrome.debugger.sendCommand(target, method, params)).catch(() => {}); await sleep(300); }
          await flowCdpMouseMove(tabId, re.hover.x, re.hover.y, true); await sleep(400);
        }
      }
      if (!button) throw new Error('Finished card download button did not appear after hover');
      const openTarget = button;
      openedAnyMenu = true;
      await flowCdpClick(tabId, openTarget.x, openTarget.y, true);
      await sleep(700);
    }
     
     
     
    let option = await exec(tabId, pg_flowMenuItemPoint, ['\\d{3,4}p|\\b4k\\b', 'animated|\\bgif\\b|upscale note|watermark']).catch(() => null);
    if (!option || !option.ok) {
      stage('opening the card Download menu');
      const downloadItem = await exec(tabId, pg_flowMenuItemPoint, ['\\bdownload\\b', 'downloading|downloaded|download failed']);
      if (!downloadItem || !downloadItem.ok) throw new Error('Download item not found on the video card menu');
      await flowCdpClick(tabId, downloadItem.x, downloadItem.y, true);
      await sleep(700);
       
       
      const attempts = 24;
      for (let attempt = 0; attempt < attempts; attempt++) {
        if (typeof stopRequested !== 'undefined' && stopRequested) throw new Error('Cancelled by user');
        option = await exec(tabId, pg_flowMenuItemPoint, ['\\d{3,4}p|\\b4k\\b', 'animated|\\bgif\\b']).catch(() => null);
        if (option?.ok) break;
        if (attempt + 1 < attempts) await sleep(500);
      }
    }
    return option;
    };
     
     
     
    let option = null, menuError = '', menuShown = '';
    const sendKey = (method, params) => chrome.debugger.sendCommand(target, method, params);
    for (let round = 0; round < 3 && !(option && option.ok); round++) {
      if (round) {
        log(`${promptId}: ${menuError}; the open menu shows: ${menuShown || 'nothing'}. Closing it and opening the Download menu again (try ${round + 1} of 3).`);
        for (let i = 0; i < 3; i++) { await cdpEscape(sendKey).catch(() => {}); await sleep(300); }
        await sleep(900);
      }
      try { option = await openDownloadSizes(); menuError = option && option.ok ? '' : 'No resolution options appeared after clicking Download'; }
       
      catch (e) { if (!/Download item not found/i.test(e?.message || '')) throw e; option = null; menuError = String(e?.message || e); }
      if (!(option && option.ok)) menuShown = ((await exec(tabId, pg_flowOpenMenuTexts).catch(() => null)) || []).join(' | ');
    }
    if (!option || !option.ok) throw new Error(`${menuError}${menuShown ? ` (the menu showed: ${menuShown})` : ''}`);
     
    const wanted = String(settings.videoResolution || 'default').toLowerCase();
    let pick = option;
    if (wanted !== 'default' && !new RegExp(`\\b${wanted}\\b`, 'i').test(option.text || '')) {
      const all = await exec(tabId, pg_flowMenuItemPoint, [`\\b${wanted}\\b`, 'animated|\\bgif\\b']).catch(() => null);
      if (all && all.ok) pick = all;
       
       
      else if (String(settings.videoGenerationResolution || '').toLowerCase() === '360p') log(`${promptId}: Flow offers no ${wanted} download for this 360p draft; saving ${(/(\d{3,4}p|\b4k\b)/i.exec(option.text || '') || [option.text || 'its default size'])[0]} instead.`);
      else throw new Error(`Flow download resolution unavailable: ${wanted}. Generated video is retained in Flow; choose an available download resolution.`);
    }
    const pickedLabel = /(\d{3,4}p)/i.exec(pick.text || option.text || '')?.[1] || (pick.text || '').slice(0, 12);
    const detail = `download menu, picked ${pickedLabel}`;
     
     
     
     
     
    const targetName = outputDir ? `flowstudio-temp-${Date.now()}-${Math.random().toString(36).slice(2,10)}.mp4`
      : targetMp4Name || `flow_${String(Date.now() % 1000).padStart(3, '0')}.mp4`;
    const folder = downloadFolder(typeof queue !== 'undefined' ? queue.find(x => x.id === promptId) : null);
    const subfolder = `${folder}/`;
    stage(`clicking ${pickedLabel} — Chrome is saving it`);
    let downloadId = null, suggestedName = targetName;
    let menuClosed = false;
    let mobileSaveReady = !mobileMenu;
     
     
     
     
     
    let detectionLogged = false;
    const handOffDownload = () => {
      if (downloadId !== null && !detectionLogged) {
        detectionLogged = true;
        log(`${promptId}: browser download detected for ${pickedLabel} (+${Math.round((Date.now() - captureStartedAt) / 1000)}s after resolution selection).`);
      }
      if (!mobileSaveReady || !menuClosed || handedOff) return;
      if (downloadId === null && mobileMenu) return;
      handedOff = true;
      if (downloadId === null) log(`${promptId}: Flow is preparing ${pickedLabel}; the next prompt can start while this video is prepared and saved.`);
      if (onDownloadStarted) onDownloadStarted();
    };
    let downloadDone = null;
    let completionTimer;
    let pollTimer;
    let polling = true;
    const flowTab = await chrome.tabs.get(tabId);
    const captureStartedAt = Date.now();
    const isFlowDownload = (item) => {
      if (!polling) return false;
      if (downloadId !== null) return item.id === downloadId;
      return matchesFlowDownload(item, flowTab.url, captureStartedAt);
    };
    const determiningListener = (downloadItem, suggest) => {
      if (!isFlowDownload(downloadItem)) { suggest(); return; }
      downloadId = downloadItem.id;
      handOffDownload();
      const ownName = !outputDir && settings.renameOutputs === false ? outputFileName({id: promptId}, 'mp4', platformFileName(downloadItem.filename)) : '';
      suggestedName = ownName || targetName;
      suggest({ filename: `${subfolder}${suggestedName}`, conflictAction: 'uniquify' });
    };
    const createdListener = (item) => {
      if (isFlowDownload(item)) { downloadId = item.id; handOffDownload(); }
    };
    const changedListener = (delta) => {
      if (delta.id !== downloadId) return;
      if (delta.state && (delta.state.current === 'complete' || delta.state.current === 'interrupted')) {
        if (downloadDone) downloadDone({ state: delta.state.current, id: delta.id, error: delta.error?.current });
      }
    };
    chrome.downloads.onCreated.addListener(createdListener);
     
    if (typeof addDownloadNamer === 'function') addDownloadNamer(determiningListener);
    else chrome.downloads.onDeterminingFilename.addListener(determiningListener);
    chrome.downloads.onChanged.addListener(changedListener);
    let outcome = null;
    try {
      downloadDone = null;  
      const waitMinutes = 5;
      const completion = new Promise((resolve) => { downloadDone = resolve; completionTimer = setTimeout(() => { polling = false; resolve({ state: 'timeout' }); }, waitMinutes * 60 * 1000); });
      let lastStageAt = 0;
       
       
      const poll = async () => {
         
         
        if (typeof stopRequested !== 'undefined' && stopRequested && downloadId === null) { polling = false; downloadDone({ state: 'cancelled' }); return; }
        if (Date.now() - lastStageAt > 5000) {
          const elapsed = Math.floor((Date.now() - captureStartedAt) / 1000);
           
           
          const blockedHint = elapsed >= 20 && mobileMenu ? ' — tap Download in the browser\'s save prompt (or turn off "Ask Before Downloading" in its download settings)'
            : elapsed >= 20 && !/1080|2160|4k/i.test(pickedLabel) ? ' — if Chrome asks to allow multiple downloads from flow.google.com, click Allow' : '';
          stage(downloadId === null
            ? `${elapsed >= 120 ? 'Taking longer than expected — ' : ''}waiting for Flow ${pickedLabel} preparation/upscaling (${elapsed}s; timeout ${waitMinutes}m)${blockedHint}`
            : `${elapsed >= 120 ? 'Taking longer than expected — ' : ''}Chrome is saving ${pickedLabel} (${elapsed}s; timeout ${waitMinutes}m)`);
          lastStageAt = Date.now();
        }
        try {
          const records = await chrome.downloads.search(downloadId !== null ? { id: downloadId } : { startedAfter: new Date(captureStartedAt).toISOString() });
          if (!polling) return;
          const record = records.find(isFlowDownload);
          if (record) {
            downloadId = record.id;
            handOffDownload();
            if (record.state === 'complete' || record.state === 'interrupted') {
              downloadDone({state: record.state, id: record.id, error: record.error});
              return;
            }
          }
        } catch {   }
        if (polling) pollTimer = setTimeout(poll, 500);
      };
       
      if (typeof flowReplyWatch === 'function') { videoReplies = flowReplyWatch(tabId, /^video\/|octet-stream/i); await videoReplies.start().catch(() => {}); }
      await flowCdpClick(tabId, pick.x, pick.y, true);
      await sleep(700);
       
       
      await cdpEscape((method,params)=>chrome.debugger.sendCommand(target,method,params));
       
       
      if (!(mobileMenu && videoReplies)) await releaseDebugger();
      menuClosed = true;
      handOffDownload();
      await poll();
      outcome = await completion;
    } finally {
      polling = false;
      clearTimeout(completionTimer);
      clearTimeout(pollTimer);
      chrome.downloads.onCreated.removeListener(createdListener);
      if (typeof removeDownloadNamer === 'function') removeDownloadNamer(determiningListener);
      else chrome.downloads.onDeterminingFilename.removeListener(determiningListener);
      chrome.downloads.onChanged.removeListener(changedListener);
    }
    if (!outcome || outcome.state !== 'complete') {
      if (outcome?.state === 'cancelled') {
         
        flowDownloadUnsafeTabs.add(tabId);
        throw new Error('Automation cancelled by user');
      }
      if (outcome?.state === 'timeout') {
         
         
         
        let recoveryDetail = '';
        if (downloadId === null && typeof flowOthersInFlight === 'function' && flowOthersInFlight(promptId)) {
          flowDownloadUnsafeTabs.add(tabId);
          recoveryDetail = '. Flow will be refreshed after the other prompts are saved';
        } else if (downloadId === null) {
          flowDownloadUnsafeTabs.add(tabId);
          try {
            await recoverTimedOutPage();
            recoveryDetail = '. Flow refreshed; the next video will get its own download attempt';
          } catch (error) {
            recoveryDetail = '. Flow refresh failed: ' + String(error?.message || error) + '; recovery will be retried before the next download';
          }
        }
        throw new Error('Flow download wait expired: 5-minute limit reached; video retained in Flow; generation will not be retried' + recoveryDetail);
      }
      throw new Error(`browser download did not complete (${outcome ? outcome.error || outcome.state : 'no signal'})`);
    }
     
     
     
    const [record] = await chrome.downloads.search({ id: outcome.id });
    const bytes = (record && record.fileSize) || 0;
    if (bytes < 100 * 1024) throw new Error(`downloaded file is only ${bytes} bytes`);
    const replyBytes = videoReplies ? await videoReplies.bytes(bytes).catch(() => null) : null;
    if (mobileMenu) await releaseDebugger();
    if (videoReplies) log(`${promptId}: ${replyBytes ? 'copy for the workspace read from Flow\'s own reply' : `Flow's reply could not be read back (${videoReplies.summary()}); the workspace copy falls back to the download link`}.`);
    if (mobileMenu && !(typeof stopRequested !== 'undefined' && stopRequested)) {
      if (typeof wakeMobilePanelAfterSave === 'function') await wakeMobilePanelAfterSave();
      stage('settling mobile save for 3 seconds before continuing');
       
       
       
      for (let i = 0; i < 6; i++) {
        if (typeof stopRequested !== 'undefined' && stopRequested) break;
        await sleep(500);
      }
      if (!(typeof stopRequested !== 'undefined' && stopRequested)) {
        try {
          await chrome.tabs.update(tabId, {active:true});
          const currentUrl = await exec(tabId, pg_flowCurrentUrl, []);
          if (String(currentUrl).split(/[?#]/)[0] !== String(flowTab.url).split(/[?#]/)[0]) throw new Error('the original Flow project is no longer open');
          try { await chrome.debugger.attach(target, '1.3'); ownsDebugger = true; }
          catch (error) { if (!/another debugger|already attached/i.test(String(error?.message || error))) throw error; }
          const send = (method, params) => chrome.debugger.sendCommand(target, method, params);
          let composerReady = false;
          for (let attempt = 0; attempt < 10; attempt++) {
            if (typeof stopRequested !== 'undefined' && stopRequested) break;
            await cdpEscape(send);
            const composer = await exec(tabId, pg_flowComposerReady, []);
            if (composer?.ok) { composerReady = true; break; }
            await sleep(500);
          }
          await releaseDebugger();
          if (!composerReady && !(typeof stopRequested !== 'undefined' && stopRequested)) throw new Error('Flow composer or video settings are still covered');
          mobileSaveReady = composerReady;
        } catch (error) {
           
           
          stopRequested = true;
          queueStopReason = `Video saved. Return to the original Flow project, then press Start (${String(error?.message || error)}).`;
          log(`${promptId}: ${queueStopReason}`);
        }
      }
      if (!(typeof stopRequested !== 'undefined' && stopRequested)) handOffDownload();
    }
     
     
    const contentUri = /^content:\/\//i.test(String(record?.filename || ''));
    const actualName = contentUri ? suggestedName : String(record?.filename || '').split(/[\\/]/).pop() || targetName;
     
    const savedPath = String(record?.filename || '').replace(/\\/g, '/');
    const parent = savedPath.slice(0, savedPath.lastIndexOf('/'));
    const inFolder = contentUri || (!!savedPath && parent.toLowerCase().endsWith(`/${folder.toLowerCase()}`));
    if (!inFolder) log(`${promptId}: WARNING — Chrome saved the video as "${actualName}" in your Downloads folder, not in "${folder}" (the download was not renamed). Full path: ${record.filename}`);
    else if (contentUri) log(`${promptId}: video saved via Flow ${detail} to Android Downloads as ${subfolder}${actualName} (${bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`}).`);
    else log(`${promptId}: video saved via Flow ${detail} → ${subfolder}${actualName} (${bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`}). Full path: ${record.filename}`);
    return { placedName: inFolder ? `${subfolder}${actualName}` : actualName, actualFilename:record?.filename || '', destinationVerified:inFolder, where:contentUri ? `Android Downloads/${folder}` : inFolder ? `Chrome Downloads/${folder}` : 'Chrome Downloads (requested folder not verified)', bytes, downloadId:outcome.id, sourceUrl: record?.finalUrl || record?.url, replyBytes };
  } finally {
    videoReplies?.stop();
     
     
    if (openedAnyMenu && !handedOff) {
      try {
        await cdpEscape((method, params) => chrome.debugger.sendCommand(target, method, params));
      } catch {   }
    }
    await releaseDebugger();
  }
}

 
 
async function flowEnsureDownloadFolder(tab, item, placed, token) {
  if (outputDir || placed.destinationVerified !== false) return placed;
   
   
  const android = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');
  if (android) {
    log(`${item.id}: video retained in Android Downloads; skipping unsupported subfolder recovery to avoid a duplicate download.`);
    return {...placed, where:'Android Downloads'};
  }
  const stopped = () => (typeof stopRequested !== 'undefined' && stopRequested) || (token !== undefined && token !== runToken);
  if (stopped()) return placed;
  try {
    const bytes = placed.replyBytes || await downloadMediaBuffer(tab.id, {src:placed.sourceUrl,host:'Flow folder recovery'}, item.id);
    if (!P().bufferHasMp4Signature(bytes) || bytes.byteLength !== placed.bytes) throw Error('Selected-resolution MP4 verification failed');
    if (stopped()) return placed;
    const saved = await saveOutput(item, bytes, 'mp4', platformFileName(placed.placedName));
    log(`${item.id}: folder recovery: ${saved.name} -> ${saved.where}; original Chrome download retained.`);
    return {...placed, placedName:saved.name, where:saved.where, destinationVerified:saved.where === `Chrome Downloads/${downloadFolder(item)}`};
  } catch (error) {
    log(`${item.id}: folder recovery unavailable (${error.message}). Video remains at ${placed.actualFilename || 'Chrome Downloads'}; move it manually. Do not regenerate it.`);
    return placed;
  }
}

const mediaExtractionTurns = new Map();
 
 
 
async function flowDownloadTile2K(tabId, trackingKey, item) {
  const target = {tabId}, send = (method, params) => chrome.debugger.sendCommand(target, method, params);
  let attached = false, created = null, finished = '', sheetReplies = null;
  try { await chrome.debugger.attach(target, '1.3'); attached = true; }
  catch (e) { if (!/another debugger|already attached/i.test(String(e?.message || e))) throw e; }
  const startedAt = Date.now();
  const fromFlow = d => /flow\.google|labs\.google|flow-content\.google/i.test(`${d.url || ''} ${d.finalUrl || ''} ${d.referrer || ''}`) || /^blob:https:\/\/(?:flow|labs)\.google/i.test(d.url || '');
  const onCreated = d => { if (!created && Date.parse(d.startTime || '') >= startedAt - 1000 && fromFlow(d) && !/video/i.test(d.mime || '')) created = d; };
  const onChanged = delta => { if (created && delta.id === created.id && delta.state && ['complete', 'interrupted'].includes(delta.state.current)) finished = delta.state.current; };
  chrome.downloads.onCreated.addListener(onCreated); chrome.downloads.onChanged.addListener(onChanged);
  const escape = async () => { for (let i = 0; i < 2; i++) { await send('Input.dispatchKeyEvent', {type:'keyDown', key:'Escape', code:'Escape', windowsVirtualKeyCode:27}).catch(() => {}); await send('Input.dispatchKeyEvent', {type:'keyUp', key:'Escape', code:'Escape', windowsVirtualKeyCode:27}).catch(() => {}); } };
  try {
    await exec(tabId, pg_flowTrackedTilePoint, [trackingKey]); await sleep(600);
    const tile = await exec(tabId, pg_flowTrackedTilePoint, [trackingKey]);
    if (!tile?.ok) throw new Error(tile?.error || 'tracked image tile not found');
    await send('Input.dispatchMouseEvent', {type:'mouseMoved', x:tile.x, y:tile.y, button:'none'});
    await send('Input.dispatchMouseEvent', {type:'mousePressed', x:tile.x, y:tile.y, button:'right', clickCount:1});
    await send('Input.dispatchMouseEvent', {type:'mouseReleased', x:tile.x, y:tile.y, button:'right', clickCount:1});
    await sleep(800);
    const download = await exec(tabId, pg_flowMenuItemPoint, ['\\bdownload\\b', 'downloading|downloaded|failed']);
    if (!download?.ok) throw new Error('Download was not in the image menu');
    await flowCdpMouseMove(tabId, download.x, download.y, true); await sleep(700);
    const find2K = () => exec(tabId, pg_flowMenuItemPoint, ['\\b2k\\s+(?:upscaled|original size)\\b', '\\b(?:1k|4k|8k|upgrade)\\b']);
    let option = await find2K();
    if (!option?.ok) { await cdpMouseClick(send, download.x, download.y); await sleep(700); option = await find2K(); }
    if (!option?.ok) {
       
       
       
      await escape();
      for (const t0 = Date.now(); !(created && finished) && Date.now() - t0 < 15000 && (created || Date.now() - t0 < 5000);) await sleep(500);
      if (created) { await chrome.downloads.cancel(created.id).catch(() => {}); await chrome.downloads.removeFile(created.id).catch(() => {}); await chrome.downloads.erase({id: created.id}).catch(() => {}); }
      return null;
    }
    sheetReplies = typeof flowReplyWatch === 'function' ? flowReplyWatch(tabId, /^image\/|octet-stream/i) : null;
    await sheetReplies?.start().catch(() => {});
    await cdpMouseClick(send, option.x, option.y);
     
    for (const limit = Date.now() + 120000; !(created && finished) && Date.now() < limit;) { if (typeof stopRequested !== 'undefined' && stopRequested) throw new Error('Cancelled by user'); await sleep(500); }
    if (!created) throw new Error('Flow did not start the 2K download within 2 minutes');
    if (finished !== 'complete') throw new Error('the 2K download did not finish');
    const [record] = await chrome.downloads.search({id: created.id});
    const src = created.finalUrl || created.url || record?.finalUrl || record?.url;
    let buf = sheetReplies ? await sheetReplies.bytes(record?.fileSize || 0).catch(() => null) : null;
    if (!buf) buf = await downloadMediaBuffer(tabId, {src, host:'Flow 2K download'}, item.id);
    return buf;
  } finally {
     
    if (created) { if (finished !== 'complete') await chrome.downloads.cancel(created.id).catch(() => {}); await chrome.downloads.removeFile(created.id).catch(() => {}); await chrome.downloads.erase({id: created.id}).catch(() => {}); }
    chrome.downloads.onCreated.removeListener(onCreated); chrome.downloads.onChanged.removeListener(onChanged);
    sheetReplies?.stop();
    if (attached) await chrome.debugger.detach(target).catch(() => {});
  }
}

async function downloadMediaBuffer(tabId, source, label) {
  const previous = mediaExtractionTurns.get(tabId) || Promise.resolve();
  let release;
  const turn = new Promise(resolve => { release = resolve; });
  mediaExtractionTurns.set(tabId, turn);
  await previous;
  try { return await downloadMediaBufferUnlocked(tabId, source, label); }
  finally { release(); if (mediaExtractionTurns.get(tabId) === turn) mediaExtractionTurns.delete(tabId); }
}
async function downloadMediaBufferUnlocked(tabId, source, label) {
   
   
  if (/^https:\/\/flow\.google\.com\/asb\//i.test(source.src || '')) {
    const original = new URL(source.src);
    if (/=s\d+(?:-[a-z0-9]+)*$/i.test(original.pathname)) {
      original.pathname = original.pathname.replace(/=s\d+(?:-[a-z0-9]+)*$/i, '=s0');
      source = {...source, src: original.href};
    }
  }
  let buf = null;
  let extensionFetchError = null;
  if (/^https?:/i.test(source.src)) {
    for (let attempt = 1; attempt <= 3 && !buf; attempt++) {
      try {
        const response = await fetch(source.src, { credentials: 'include', cache: 'no-store', signal:AbortSignal.timeout(120000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('text/html') || contentType.includes('application/json')) {
          throw new Error(`unexpected content type ${contentType}`);
        }
        buf = await response.arrayBuffer();
        log(`${label}: media downloaded from ${source.host} via extension fetch.`);
      } catch (e) {
        extensionFetchError = String(e && e.message ? e.message : e);
        if (attempt < 3) await sleep(1500);
      }
    }
    if (!buf) log(`${label}: extension fetch from ${source.host} failed; trying page extraction.`);
  }
  if (!buf) {
    await exec(tabId, pg_startMediaExtraction, [source.src]);
    let extractState = null;
    const extractStart = Date.now();
    while (Date.now() - extractStart < 120000) {
      extractState = await exec(tabId, pg_pollMediaExtraction, []);
      if (extractState && (extractState.state === 'done' || extractState.state === 'error')) break;
      await sleep(1000);
    }
    if (!extractState || extractState.state !== 'done') {
      const pageError = extractState ? (extractState.error || extractState.state) : 'timed out';
      const extensionDetail = extensionFetchError ? `; extension fetch: ${extensionFetchError}` : '';
      throw new Error(`Media extraction failed from ${source.host}: page fetch: ${pageError}${extensionDetail}`);
    }
    const b64Len = await exec(tabId, pg_mediaB64Length, []);
    if (!b64Len) throw new Error('Media extraction produced an empty result');
    const CHUNK = 4 * 1024 * 1024;
    let mediaB64 = '';
    for (let off = 0; off < b64Len; off += CHUNK) {
      const part = await exec(tabId, pg_readMediaChunk, [off, CHUNK]);
      if (part == null) throw new Error(`Lost media data at offset ${off}`);
      mediaB64 += part;
    }
    if (mediaB64.length !== b64Len) {
      throw new Error(`Media data incomplete: got ${mediaB64.length} of ${b64Len} base64 chars`);
    }
    buf = base64ToBuffer(mediaB64);
    log(`${label}: media downloaded from ${source.host} via page extraction.`);
  }
  return buf;
}

 
 
function outputNameForItem(item, ext) {
  if(item.dramaStem && /^(?:E\d{2,}S\d{2,}|\d{2,}_[a-z][a-z0-9_]*)$/i.test(item.dramaStem))
    return item.dramaStem+'.'+String(ext).replace(/[^a-z0-9]/gi,'').toLowerCase();
  if(item.storyHook)return 'hook-'+item.storyHook.id.toLowerCase()+'-take.'+String(ext).replace(/[^a-z0-9]/gi,'').toLowerCase();
   
  if(item.builderProjectId&&item.builderSheetIds?.length)return `p${String(item.builderPartNumber||1).padStart(2,'0')}_sheet_${item.builderSheetIds[0].replace(/^\D+/,'')}-${item.builderSheetIds.at(-1).replace(/^\D+/,'')}.${String(ext).replace(/[^a-z0-9]/gi,'').toLowerCase()}`;
  if(item.builderProjectId&&(item.builderImageId||item.builderSceneId))return `p${String(item.builderPartNumber||1).padStart(2,'0')}_${item.builderImageId||item.builderSceneId}.${String(ext).replace(/[^a-z0-9]/gi,'').toLowerCase()}`;
  const flowNamePromptStart = text => {
    const trim = value => value.replace(/^[\s"'*#>_\-]+/, '');
    let rest = trim(String(text || ''));
    const label = /^(?:\[[^\]\n]{0,200}\]|\([^)\n]{0,30}\d[^)\n]{0,30}\)|(?:scene|shot|frame|clip|part|prompt|eksena|kuha|video prompt|image prompt)\s*#?\s*\d*[a-z]?(?=\s*[:.)|\-–—(]|\s*$|\s+\d))\s*[:.)|\-–—]?\s*/i;
    for (let i = 0; i < 5; i++) { const next = trim(rest.replace(label, '')); if (next === rest) break; rest = next; }
    if (!/\p{L}/u.test(rest)) return String(text || '');
     
    const sentence = rest.split(/(?<=[.!?])\s+|\n+/)[0];
    return (sentence.match(/[\p{L}\p{N}]+/gu) || []).length >= 3 ? sentence : rest;
  };
   
   
   
   
  const skipReferences = text => {
    const head = text.match(/^\s*(?:reference(?:\s+role)?\s+mapping|role\s+mapping|references?|reference\s+images?|character\s+references?)\s*:?[ \t]*\r?\n/i);
    if (!head) return text;
    const lines = text.slice(head[0].length).split(/\r?\n/);
    let i = 0;
    while (i < lines.length && lines[i].trim() && !/^\s*(?:shot|scene|eksena|clip|part)\b/i.test(lines[i])
      && /^\s*(?:[-*\u2022]\s*)?(?:image|img|ref|reference|char|loc|prop|@)|[=\u2192\u2014\u2013:]/i.test(lines[i])) i++;
    const rest = lines.slice(i).join('\n');
    return /\p{L}/u.test(rest) ? rest.replace(/^\s+/, '') : text;
  };
  const original = String(item.text || item.generationText || '');
  let source = skipReferences(original);
  const ownLabel = source.match(/^\s*((?:scene|shot|eksena|clip|part)[\s_#-]*\d+[a-z]?)[ \t]*\r?\n/i);
  if (ownLabel && source === original) source = source.slice(0, ownLabel[0].length) + skipReferences(source.slice(ownLabel[0].length));
  const prompt = flowNamePromptStart((ownLabel ? source.slice(ownLabel[0].length) : source).normalize('NFKD').replace(/[\u0300-\u036f]/g,''));
  let words = (prompt.match(/[\p{L}\p{N}]+/gu) || []).filter(word=>/^\p{L}/u.test(word) || /^\d+(?:st|nd|rd|th)$/i.test(word));
  if (ownLabel) words = [ownLabel[1].replace(/[\s_#-]+/g, '_'), ...words];
  words = words.slice(0, ownLabel ? 5 : 6);
   
  const jsonScene = String(item.text || '').trim().match(/^\{[\s\S]*?"scene_number"\s*:\s*"?([\p{L}\p{N}_-]{1,20})/u)?.[1];
  const title = jsonScene ? `scene_${jsonScene}` : words.length ? words.join('_').slice(0,120).replace(/_+$/,'') : 'Prompt';
  return `${String(item.index).padStart(3,'0')}_${title}${item.outputSuffix || ''}.${String(ext).replace(/[^a-z0-9]/gi,'').toLowerCase()}`;
}

 
 
 
function autoDownloadOff(kind, item = null) {
  if (item?.builderProjectId) return false;
  return kind === 'video' ? settings.videoResolution === 'none' : settings.imageDownload === 'none';
}
function finishWithoutDownload(item, platform, kind) {
  item.status = 'done'; item.outputName = ''; item.progressPercent = 100; item.retryAt = null;
  item.detail = `${kind} generated — kept in ${platform} (auto download is off)`;
  if (typeof reportRepairOutcome === 'function') reportRepairOutcome(item);
  log(`${item.id}: ${item.detail}.`);
}
 
function platformFileName(source) {
  const raw = String(source || '');
  if (!raw || /^(?:blob|data):/i.test(raw)) return '';
  let last = raw;
  try { if (/^https?:/i.test(raw)) last = new URL(raw).pathname; } catch {   }
  last = last.split(/[\\/]/).pop() || '';
  try { last = decodeURIComponent(last); } catch {   }
  return last;
}
 
 
 
 
 
 
function referenceNameMiss(item) {
  if (!item?.id || item.referenceNameMissLogged || typeof log !== 'function') return;
  item.referenceNameMissLogged = true;
  log(`${item.id}: "Save images using reference names" is on, but the first line does not start with a name. Write it as NAME, description (for example GAB, Filipino man...). This image keeps its normal file name.`);
}
function referenceImageFileName(item, ext) {
  if (!settings.referenceImageNames || item.builderProjectId || !/^(png|jpe?g|webp|avif|gif|heic)$/i.test(ext)) return '';
   
   
   
  const firstLine = String(item.text || item.generationText || '').normalize('NFC').replace(/[​-‍﻿]/g, '').trim().split(/\r?\n/)[0]
    .replace(/^[\s>#"“”'‘’]+/, '');
  const match = firstLine.match(/^@?(?:\*\*|__)?([\p{L}\p{N}][\p{L}\p{M}\p{N}_'’ .()&-]{0,63}?)(?:\*\*|__)?\s*["”’]?\s*[,:]\s*\S/u);
  if (!match) { referenceNameMiss(item); return ''; }
  const name = match[1].trim().replace(/\.(?:png|jpe?g|webp|avif|gif|heic)$/i, '').replace(/\s+/g, '_').replace(/[._-]+$/, '');
  if (!name || name.startsWith('.') || /^(?:scene|shot|frame|clip|part|prompt|eksena|kuha)_?#?\d*$/i.test(name) || /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(name)) { referenceNameMiss(item); return ''; }
  const suffix = String(item.outputSuffix || '').replace(/[^a-z0-9_-]/gi, '');
  return `${name}${suffix}.${String(ext).toLowerCase()}`;
}
function outputFileName(item, ext, platformName = '') {
  if(item.builderProjectId||item.storyHook||item.dramaStem)return outputNameForItem(item,ext);
  const referenceName = referenceImageFileName(item, ext);
  if (referenceName) return referenceName;
  if (settings.renameOutputs !== false) return outputNameForItem(item, ext);
  const cleanExt = String(ext).replace(/[^a-z0-9]/gi, '').toLowerCase();
  let name = String(platformName || '').replace(/[\u0000-\u001f<>:"\/\\|?*]+/g, '_').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 120);
  if (name && !/\.[a-z0-9]{2,5}$/i.test(name)) name += `.${cleanExt}`;
  return name || `${item.platform || settings.platform || 'flow'}_${item.id}.${cleanExt}`;
}

function canCleanupTemporaryDownload(downloadPath, finalName) {
  const base = String(downloadPath || '').split(/[\\/]/).pop().toLowerCase();
  return base !== String(finalName || '').toLowerCase() && /^flowstudio-temp-[a-z0-9-]+\.mp4$/.test(base);
}
 
 
async function freeOutputName(dir, name) {
  return storyFolders.freeOutputName(dir,name);
}

async function saveOutput(item, buf, ext, platformName = '') {
  if (item.manualSheetIds?.length && /^(png|jpe?g|webp)$/i.test(ext)) return await saveManualSheet(item, buf, ext, platformName);
  if(item.manualProjectId&&item.manualSceneId&&/^(mp4|webm)$/i.test(ext)&&window.FlowBuilderUI?.captureManualVideo){
    try{await window.FlowBuilderUI.captureManualVideo(item,buf,ext);}catch(error){log(`${item.id}: video downloaded, but manual workspace copy could not be saved (${error.message}). Import the downloaded clip in Story Workspace.`);}
  }
  if (item.builderProjectId && !item.skipBuilderCapture && /^(png|jpg|jpeg|webp|avif)$/i.test(ext)) {
    await window.FlowBuilderUI.captureImage(item, buf, ext);
  }
  if(item.builderProjectId&&item.builderSceneId&&String(ext).toLowerCase()==='mp4'&&window.FlowBuilderUI?.captureVideo){
    try{await window.FlowBuilderUI.captureVideo(item,buf,ext);}catch(error){log(`${item.id}: workspace clip could not be saved locally (${error.message}); import the downloaded MP4 in Story Workspace.`);}
  }
  let name = typeof outputFileName === 'function' ? outputFileName(item, ext, platformName) : outputNameForItem(item, ext);
  try { void window.OxLiveBoard?.onOutputSaved?.(item, buf, ext, name); } catch {}
  try { window.flowMcpBridge?.outputSaved?.(item, buf, ext); } catch {}    
  if (outputDir) {
    name = await freeOutputName(outputDir, name);
    const outHandle = await outputDir.getFileHandle(name, { create: true });
    const writable = await outHandle.createWritable();
    await writable.write(buf);
    await writable.close();
    if (settings.savePromptCopy === 'yes') {
      const txtHandle = await outputDir.getFileHandle(`${name.replace(/\.[^.]+$/, '')}.txt`, { create: true });
      const txtWritable = await txtHandle.createWritable();
      await txtWritable.write(item.text || '');
      await txtWritable.close();
    }
    return { name, where: outputDirName || 'selected folder' };
  }
  const mimes = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', heic: 'image/heic', mp4: 'video/mp4' };
  const blob = new Blob([buf], { type: mimes[String(ext).toLowerCase()] || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  blobUrls.add(url);
   
   
  const folder = downloadFolder(item);
  const wanted = `${folder}/${name}`;
  const naming = (d, suggest) => { if (d.url === url || d.finalUrl === url) suggest({ filename: wanted, conflictAction: 'uniquify' }); else suggest(); };
  const namingEvents = chrome.downloads.onDeterminingFilename;
  const sharedNaming = typeof addDownloadNamer === 'function';
  if (namingEvents?.addListener) { if (sharedNaming) addDownloadNamer(naming); else namingEvents.addListener(naming); }
  let savedRecord = null;
  try {
     
     
    const mobile = typeof navigator !== 'undefined' && (!!navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || ''));
    const saveHint = 'Waiting for the browser to save the file: tap Download in its prompt. To skip the prompt for every file, turn off "Ask Before Downloading" in the browser\'s download settings (Quetta: menu → Downloads → settings).';
    let complete = false;
    for (let attempt = 1; !complete; attempt++) {
      const downloadId = await chrome.downloads.download({ url, filename: wanted, saveAs: false });
       
       
      const started = Date.now(), limit = mobile ? 600000 : 120000; let interrupted = '', hinted = false;
      while (Date.now() - started < limit && !(mobile && typeof stopRequested !== 'undefined' && stopRequested)) {
        const [record] = await chrome.downloads.search({id: downloadId});
        if (record?.state === 'complete') { complete = true; savedRecord = record; if (mobile && typeof wakeMobilePanelAfterSave === 'function') await wakeMobilePanelAfterSave(); break; }
        if (record?.state === 'interrupted') { interrupted = record.error || 'check Chrome Downloads'; break; }
        if (mobile && !hinted && Date.now() - started > 20000) { hinted = true; log(`${item.id}: ${saveHint}`); }
        await sleep(500);
      }
      if (complete) break;
      if (!interrupted) throw Error(mobile ? `Media download did not finish: the browser's Download prompt was not tapped. The image is still in Flow; press Retry. ${saveHint}` : 'Media download did not finish. Check Chrome Downloads before retrying.');
      if (!(mobile && interrupted === 'USER_CANCELED' && attempt < 3)) throw Error('Media download interrupted: ' + interrupted + (mobile && interrupted === 'USER_CANCELED' ? ' (the browser\'s Download prompt was not tapped; the image is still in the ChatGPT/Flow tab)' : ''));
      log(`${item.id}: the browser's save prompt was closed without saving — tap Download to save ${name} (try ${attempt + 1} of 3).`);
      await sleep(1500);
    }
  } finally {
    if (sharedNaming) removeDownloadNamer(naming); else if (namingEvents?.removeListener) namingEvents.removeListener(naming);
    setTimeout(() => { URL.revokeObjectURL(url); blobUrls.delete(url); }, 5 * 60 * 1000);
  }
   
  const savedPath = String(savedRecord?.filename || '').replace(/\\/g, '/');
  const savedParent = savedPath.slice(0, savedPath.lastIndexOf('/'));
   
   
  if (/^content:\/\//i.test(savedPath)) {
    log(`${item.id}: saved to Android Downloads as ${wanted}.`);
    return { name, where: `Android Downloads/${folder}` };
  }
  if (!savedPath || !savedParent.toLowerCase().endsWith(`/${folder.toLowerCase()}`)) {
    const actual = savedPath.split('/').pop() || name;
    const mobileDownload = typeof navigator !== 'undefined' && (!!navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || ''));
    if (mobileDownload) {
      log(`${item.id}: saved ${actual} in Android Downloads; this browser did not apply the requested subfolder.`);
      return {name:actual, where:'Android Downloads'};
    }
    log(`WARNING — Chrome saved "${name}" as "${actual}" in your Downloads folder, not in "${downloadFolder(item)}". Another extension or a Chrome download setting overrode the name (try turning off other download-manager extensions). Full path: ${savedRecord.filename}`);
    return { name: actual, where: 'Chrome Downloads (not in the subfolder)' };
  }
  return { name: savedPath.split('/').pop() || name, where: `Chrome Downloads/${folder}` };
}

 
 
 
function flowWantsExtraOutputs(item) {
  return (Number(settings.flowOutputCount) || 1) > 1 && !item?.builderProjectId && !autoDownloadOff(MODES[settings.mode]?.resultKind === 'video' ? 'video' : 'image', item);
}
async function flowSaveExtraOutputs(tab, item, trackingKey, wantsVideo, token) {
  if (!tab?.id || !flowWantsExtraOutputs(item)) return;
  const count = Math.min(4, Number(settings.flowOutputCount) || 1), mainDetail = item.detail, savedNames = [];
  const stopped = () => stopRequested || token !== runToken;
  for (let index = 1; index < count && !stopped(); index++) {
    const label = `output ${index + 1}/${count}`;
    let tracked = null, stableSince = null, lastKey = '';
    const start = Date.now();
    while (!stopped() && Date.now() - start < settings.maxWaitMinutes * 60 * 1000) {
      tracked = await exec(tab.id, pg_flowTrackedResult, [trackingKey, index]).catch(() => null);
      if (!tracked || tracked.error) break;
      if (tracked.waiting && Date.now() - start > 60000) break;    
      if (tracked.ready) {
        const key = JSON.stringify(wantsVideo ? tracked.identity : tracked.src);
        if (key !== lastKey) { lastKey = key; stableSince = Date.now(); }
        if (Date.now() - stableSince >= 3000) break;
      } else { stableSince = null; lastKey = ''; }
      item.detail = `saving the other Flow results (${label}${Number.isFinite(tracked.progressPercent) ? `, ${tracked.progressPercent}%` : ''})`;
      renderQueue();
      await sleep(POLL_MS);
    }
    if (stopped()) break;
    if (!tracked?.ready) {
      log(`${item.id}: ${label} not saved — ${tracked?.error || (tracked?.waiting ? 'Flow showed no extra result tile' : 'it did not finish in time')}. It stays in Flow.`);
      continue;
    }
    const extra = Object.assign({}, item, {outputSuffix: `_${index + 1}`});
    delete extra.manualProjectId; delete extra.manualSceneId;  
    try {
      let saved;
      if (wantsVideo) {
        let placed = await downloadVideoViaMenu(tab.id, item.id, [], text => { item.detail = `${label}: ${text}`; renderQueue(); },
          outputNameForItem(extra, 'mp4'), null, tracked.identity);
        placed = await flowEnsureDownloadFolder(tab, extra, placed, token);
        if (outputDir) {
          const bytes = placed.replyBytes || await downloadMediaBuffer(tab.id, {src: placed.sourceUrl, host: 'Flow download'}, item.id);
          if (!P().bufferHasMp4Signature(bytes)) throw new Error('Invalid MP4 data');
          saved = await saveOutput(extra, bytes, 'mp4', platformFileName(placed.placedName));
          if (canCleanupTemporaryDownload(placed.actualFilename, saved.name)) await chrome.downloads.removeFile(placed.downloadId).catch(() => {});
        } else saved = {name: placed.placedName, where: placed.where || 'Chrome Downloads'};
      } else {
        let host = 'page'; try { host = new URL(tracked.src).hostname; } catch {   }
        const buf = await downloadMediaBuffer(tab.id, {ok: true, src: tracked.src, host}, item.id);
        if (buf.byteLength < 10 * 1024 || !P().bufferHasImageSignature(buf)) throw new Error('the downloaded bytes are not a valid image');
        saved = await saveOutput(extra, buf, guessImageExt(buf, ''), platformFileName(tracked.src));
      }
      savedNames.push(saved.name);
      log(`${item.id}: ${label} saved - ${saved.name} \u2192 ${saved.where}.`);
    } catch (error) {
      log(`${item.id}: ${label} could not be saved (${String(error?.message || error)}). It stays in Flow.`);
    }
  }
  item.extraOutputs = savedNames;
  item.detail = savedNames.length ? `${mainDetail} (+${savedNames.length} more result${savedNames.length > 1 ? 's' : ''})` : mainDetail;
  renderQueue();
}

 
function flowProjectKey(url) { return String(url || '').match(/\/project\/([^/?#]+)/)?.[1] || ''; }

async function runPrompt(item, slot, token) {
  if (item.manualProjectId && ['vids','oxlabs','happywan'].includes(settings.platform)) {
    await window.FlowBuilderUI.rememberManualInput(item);
    if (token !== runToken || stopRequested) return;
  }
  if (settings.platform === 'vids') return runMainVidsPrompt(item, slot, token);
  if (settings.platform === 'oxlabs') return runOxlabsPrompt(item, slot, token);
  if (settings.platform === 'happywan') return runHappyWanPrompt(item, slot, token);
  if(settings.platform === 'chatgpt') return runChatgptPrompt(item,slot,token);
  item.platform = settings.platform === 'gemini' ? 'gemini' : settings.platform === 'grok' ? 'grok' : settings.platform==='muse'?'muse':settings.platform==='higgsfield'?'higgsfield':'flow';
   
   
   
  if (item.repairPendingError && typeof repairFailedPrompt === 'function') {
    const pendingError = item.repairPendingError;
    const editedByHand = item.repairPendingText != null && item.text !== item.repairPendingText;
    item.repairPendingError = null; item.repairPendingText = null;
    if (!editedByHand) {
      item.status = 'running'; item.detail = 'repairing the refused prompt before generating'; renderQueue();
      const handled = await repairFailedPrompt(item, pendingError, token);
      if (handled) { schedulePersist(); return; }               
      if (token !== runToken || stopRequested) {                
        item.status = 'pending'; item.repairPendingError = pendingError; item.repairPendingText = item.text;
        item.detail = 'waiting - will repair before generating'; globalThis.QueueReasons?.setQueueReason(item, 'repair_pending'); renderQueue(); schedulePersist(); return;
      }
       
    }
  }
  if(item.manualProjectId)await window.FlowBuilderUI.rememberManualInput(item);
   
  if(settings.platform === 'gemini') return runGeminiPrompt(item,slot,token);
  if(settings.platform === 'grok') return runGrokPrompt(item,slot,token);
  if(settings.platform === 'muse') return runMusePrompt(item,slot,token);
  if(settings.platform === 'higgsfield') return runHiggsPrompt(item,slot,token);
  item.downloadStarted = false;
  const modeDef = MODES[settings.mode] || MODES['text-to-video'];
  item.attempts = (item.attempts || 0) + 1;
  item.retryAt = null;
  item.status = 'running';
  item.detail = 'opening Flow tab';
  renderQueue();
  let tab = null;
  let flowSubmitted = false;
  const assertFlowActive = () => {
    assertRunActive(token);
    if (quotaStop && !flowSubmitted) throw new Error('Flow quota pause: no new submission');
  };
  let chainPause = '';
   
   
  const pauseForChainFailure = () => {
    if (!chainPause) return;
    stopRequested = true;
    queueStopReason = chainPause;
    log(`${item.id}: ${chainPause}`);
    chainPause = '';
  };
  const trackingKey = `${token}:${item.id}:${item.attempts}`;
   
   
  const finishPlacedVideo = async placed => {
    const wantsVideo = true;
    item.flowKept = null;
    placed = await flowEnsureDownloadFolder(tab, item, placed, token);
    if (outputDir) {
      try {
        const folderBytes = placed.replyBytes || await downloadMediaBuffer(tab.id, {src:placed.sourceUrl,host:'Flow download'},item.id);
        if (!P().bufferHasMp4Signature(folderBytes)) throw new Error('Invalid MP4 data');
        const saved = await saveOutput(item,folderBytes,'mp4',platformFileName(placed.placedName));
        const savedFile = await (await outputDir.getFileHandle(saved.name)).getFile();
        if (savedFile.size !== folderBytes.byteLength || !P().bufferHasMp4Signature(await savedFile.slice(0,512).arrayBuffer())) throw new Error('Project copy verification failed');
        if (canCleanupTemporaryDownload(placed.actualFilename, saved.name)) {
          await chrome.downloads.removeFile(placed.downloadId).catch(error=>log(`${item.id}: project copy verified, but temporary download cleanup failed: ${error.message}`));
        } else log(`${item.id}: retained Chrome download to protect the final output from cleanup.`);
        item.status='done';item.outputName=saved.name;item.savedWhere=saved.where;try { window.flowStatusReport?.saved(tab?.url); } catch {}if (typeof reportRepairOutcome === 'function') reportRepairOutcome(item);item.detail=`saved ${saved.name} → ${saved.where}`;
        renderQueue();log(`${item.id}: done - ${saved.name} → ${saved.where}.`);await flowSaveExtraOutputs(tab, item, trackingKey, wantsVideo, token);pauseForChainFailure();return;
      } catch(error) { throw new Error(`Project output folder save failed (Chrome copy remains at ${placed.placedName}): ${error.message}`); }
    }
    if((item.builderProjectId&&item.builderSceneId||item.manualProjectId&&item.manualSceneId)&&window.FlowBuilderUI?.captureVideo){
      try{
        const workspaceBytes=placed.replyBytes||await downloadMediaBuffer(tab.id,{src:placed.sourceUrl,host:'Flow download'},item.id);
        if(!P().bufferHasMp4Signature(workspaceBytes))throw Error('Invalid MP4 data');
        await (item.manualProjectId?window.FlowBuilderUI.captureManualVideo(item,workspaceBytes,'mp4'):window.FlowBuilderUI.captureVideo(item,workspaceBytes,'mp4'));
      }catch(error){log(`${item.id}: video is downloaded; workspace copy unavailable (${error.message}). Import the downloaded MP4 in Story Workspace.`);}
    }
    item.status='done';item.outputName=placed.placedName;try { window.flowStatusReport?.saved(tab?.url); } catch {}
    if (typeof reportRepairOutcome === 'function') reportRepairOutcome(item);
    item.detail=`saved ${placed.placedName} (${placed.bytes >= 1048576 ? `${(placed.bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(placed.bytes / 1024))} KB`}) → ${placed.where || 'Chrome Downloads'}`;
    renderQueue();log(`${item.id}: done - ${item.detail}`);await flowSaveExtraOutputs(tab, item, trackingKey, wantsVideo, token);pauseForChainFailure();return;
  
  };
  const parallel = typeof flowParallelCount === 'function' && flowParallelCount() > 1, page = {release: null};
  try {
    if (parallel) { item.detail = 'waiting for its turn to send to Flow'; renderQueue(); page.release = await flowLockForSend(item, token); }
    tab = await getFlowTab(slot);
     
    const sharedTab = typeof confirmBackgroundTab === 'function' && await confirmBackgroundTab(tab.id);
    if (settings.openTabWhileGenerating && !sharedTab) await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
    await waitForTabComplete(tab.id);
    assertFlowActive();
    await sleep(2500);
    await ensureFlowEnglish(tab.id, item, parallel ? () => flowDrainOthers(item, token, 'switching Flow to English', page) : null);
    assertFlowActive();

    item.detail = 'opening Flow project';
    renderQueue();
    await ensureFlowProjectReady(tab.id,item,token);
     
    const mobileFlow = typeof navigator !== 'undefined' && (!!navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || ''));
    if (!mobileFlow) {
      await chrome.tabs.setZoomSettings(tab.id, {mode: 'automatic', scope: 'per-tab'});
      await chrome.tabs.setZoom(tab.id, 0.5);
      await sleep(800);
    }
    assertRunActive(token);

     
    const imagePopoverNeeded = modeDef.flowMode === 'image' && (item.dramaShape || settings.flowImageShape ||
      (['','Nano Banana 3'].includes(settings.flowImageModel) && settings.flowImageResolution) ||
      (['Nano Banana 3','Nano Banana 2'].includes(settings.flowImageModel) && settings.flowImageThinking));
    const fastWhy = imagePopoverNeeded ? 'image shape, resolution or thinking needs Flow settings'
      : globalThis.FlowApi ? FlowApi.unsupportedReason({settings, item, mobile: mobileFlow}) : 'off';
    if (!fastWhy) {
       
       
       
      const fastSent = () => {
        flowSubmitted = true;
        flowInFlight.add(item.id);
        { const own = activeRuns.get(item.id); if (own) own.rendering = true; }
        if (flowDraining === item.id) flowDraining = null;
        page.release?.(); page.release = null;
      };
      if (await FlowApi.runFastImage(tab, item, token, fastSent)) return;
       
      flowInFlight.delete(item.id);
      { const own = activeRuns.get(item.id); if (own) own.rendering = false; }
      if (parallel && !page.release) { item.detail = 'waiting for its turn to send to Flow'; renderQueue(); page.release = await flowLockForSend(item, token); }
    } else {
       
      if (globalThis.FlowApi?.wantsEndFrame?.(settings)) {
        await globalThis.FlowApi?.hideBoard?.(tab);
        throw new Error(`Flow fast mode: Start + End frame needs Beast mode (Beta) on with Omni 1.2 Flash, 3-10 s (${fastWhy === 'off' ? 'Beast mode is off' : fastWhy}); nothing was sent.`);
      }
      if (settings.flowApiImages && fastWhy !== 'off') log(`${item.id}: fast mode not used (${fastWhy}); using the normal path.`);
      await globalThis.FlowApi?.hideBoard?.(tab);    
    }

     
    if (item.flowKept && modeDef.resultKind === 'video') {
      const kept = item.flowKept, here = flowProjectKey((await chrome.tabs.get(tab.id).catch(() => tab))?.url);
      const why = kept.text !== item.text ? 'the prompt was changed' : !kept.project || kept.project !== here ? 'another Flow project is open' : Date.now() - kept.at > 12 * 3600 * 1000 ? 'it was made more than 12 hours ago' : '';
      if (why) { item.flowKept = null; log(`${item.id}: the finished video is not reused (${why}); generating a new one.`); }
      else {
        item.detail = 'saving the finished video from Flow (no new generation)'; renderQueue();
        log(`${item.id}: Retry saves the video that is already finished in Flow; no new generation, no credits.`);
        let placed;
        try {
          placed = await downloadVideoViaMenu(tab.id, item.id, [], stageText => { item.detail = `downloading: ${stageText}`; renderQueue(); },
            outputNameForItem(item, 'mp4'), null, kept.identity, Boolean((item.builderProjectId && item.builderSceneId) || (item.manualProjectId && item.manualSceneId)));
        } catch (e) {
          const message = String(e?.message || e);
          if (/cancelled by user/i.test(message)) throw e;
           
          if (/No resolution options|Download item not found|download button did not appear|Flow download wait expired|browser download did not complete|downloaded file is only|resolution unavailable/i.test(message))
            throw new Error(`Flow requested download failed: could not download the confirmed result: ${message}. Generated video retained in Flow; Retry tries the download again without making a new video.`);
           
          item.flowKept = null;
          throw new Error(`Flow requested download failed: the finished video was not found in this Flow project any more (${message}). Press Retry to generate it again (this uses credits).`);
        }
        await finishPlacedVideo(placed);
        return;
      }
    }

    item.detail = `setting up Flow (${modeDef.flowMode}, ${settings.aspectRatio})`;
    renderQueue();
    const commandChip = {};
    const setup = await flowSetupViaDebugger(tab.id, {
      commandChip,
      aspectRatio: settings.aspectRatio,
      durationSeconds: item.generationDuration || Number.parseInt(item.videoMode, 10) || settings.flowDurationSeconds,
      outputCount: settings.flowOutputCount,
      mode: modeDef.flowMode,
      videoResolution: settings.videoGenerationResolution,
      model: modeDef.flowMode === 'image' ? settings.flowImageModel : flowModelCurrent(settings.flowModel),
      imageShape: item.dramaShape || settings.flowImageShape, imageResolution: settings.flowImageResolution, imageThinking: settings.flowImageThinking
    });
    if (!setup || !setup.ok) throw new Error(`Flow setup failed: ${setup ? setup.error : 'no response'}`);
    await sleep(800);
    assertFlowActive();
    item.detail = 'confirming Flow composer';
    renderQueue();
    let composer = null;
    const composerStart = Date.now();
    while (Date.now() - composerStart < 30000) {
      composer = await exec(tab.id, pg_flowComposerReady, []);
      if (composer && composer.ok) break;
      await sleep(1000);
      assertFlowActive();
    }
    if (!composer || !composer.ok) {
      throw new Error(`Flow composer not ready after setup: ${composer ? `${composer.overlayCount || 0} setup overlay(s) still open` : 'no response'}`);
    }

     
    let fileB64s = [];
    let ingredientPreviews = [];
    const chosenImages = imagesForItem(item);
    if (modeDef.flowMode === 'frames' && !chosenImages.length) throw new Error('Flow frame attachment failed: no start image assigned to this prompt');
    if (chosenImages.length) {
      item.detail = `attaching Flow images (${chosenImages.length})`;
      renderQueue();
      fileB64s = chosenImages.map((img) => {
        const { b64, type } = dataUrlToB64(img.dataUrl);
        return { name: img.name, base64: b64, type };
      });
      const preload = (modeDef.flowMode === 'ingredients' || settings.mode === 'image-to-image') && preloadedProjectImages.get(tab.id) !== token;
      const preloadImages = preload ? requiredProjectImages(queue) : chosenImages;
      const uploadFiles = preload ? preloadImages.map(img => { const {b64,type}=dataUrlToB64(img.dataUrl);return {name:img.name,base64:b64,type}; }) : fileB64s;
      if (preload) log(`${item.id}: preloading ${uploadFiles.length} required project images before generation.`);
      const existingProject = preload ? await exec(tab.id,pg_flowExistingImages,[uploadFiles.map(file=>file.name)]) : {names:[]};
      const missingFiles = uploadFiles.filter(file=>!existingProject.names.includes(file.name.toLowerCase()));
      const batches = [];
      for (let offset=0;offset<missingFiles.length;offset+=preload?10:1) batches.push(missingFiles.slice(offset,offset+(preload?10:1)));
      for (const batch of batches) {
      const file = {name:batch.map(entry=>entry.name).join(', ')};
      assertRunActive(token);
      const existing = modeDef.needsImages
        ? await exec(tab.id, pg_flowExistingImages, [batch.map(entry=>entry.name)]) : {names: []};
      if (batch.every(entry=>existing.names.includes(entry.name.toLowerCase()))) {
        log(`${item.id}: reusing existing Flow image ${file.name}; upload skipped.`);
        continue;
      }
       
       
       
      let attach = null;
      let pendingUpload = batch;
      for (let uploadTry = 1; uploadTry <= 2; uploadTry++) {
        item.detail = `${uploadTry > 1 ? 're-uploading' : 'uploading'} ${pendingUpload.length} image(s): ${pendingUpload.map(entry => entry.name).join(', ')}`;
        renderQueue();
        const failedBefore = await exec(tab.id, pg_flowFailedUploadCount, []);
        await flowAttachPhotos(tab.id, pendingUpload, settings.uploadSettleSeconds * 1000);
        attach = null;
        const attachStart = Date.now();
        let flowFailed = 0, lastReady = -1, progressAt = Date.now();
        while (Date.now() - attachStart < 300000) {
          const projectImages = await exec(tab.id, pg_flowExistingImages, [pendingUpload.map(entry => entry.name)]);
          attach = await exec(tab.id, pg_flowAttachPoll, [projectImages]);
          if (attach && (attach.state === 'done' || attach.state === 'error')) break;
          const readyNow = (projectImages.names || []).length;
          if (readyNow !== lastReady) { lastReady = readyNow; progressAt = Date.now(); }
          flowFailed = Math.max(0, (await exec(tab.id, pg_flowFailedUploadCount, [])) - failedBefore);
           
          if (flowFailed && Date.now() - progressAt >= 10000) break;
          const attachCount = `${attach?.count || 0}/${pendingUpload.length} images`;
          const progress = Number.isFinite(attach?.progress) ? `, ${attach.progress}%` : '';
          const stable = attach?.stableMs ? `, stable ${Math.floor(attach.stableMs / 1000)}/${settings.uploadSettleSeconds}s` : '';
          const failed = flowFailed ? `, ${flowFailed} failed in Flow` : '';
          const elapsed = `, ${Math.floor((attach?.elapsedMs || 0) / 1000)}s elapsed`;
          item.detail = `waiting for Flow uploads (${attachCount}${progress}${stable}${failed}${elapsed})`;
          renderQueue();
          await sleep(1000);
          assertRunActive(token);
        }
        if (flowUploadTempIds.size) await flowUploadTempDone(tab.id).catch(() => {});
        if (attach?.state === 'done') break;
        let ready = await exec(tab.id, pg_flowExistingImages, [pendingUpload.map(entry => entry.name)]);
        let missing = pendingUpload.filter(entry => !(ready.names || []).includes(entry.name.toLowerCase()));
         
         
         
         
         
        if (missing.length) {
          item.detail = flowFailed ? `Flow could not show ${flowFailed} uploaded image(s) — refreshing Flow to load them` : 'upload not confirmed — refreshing Flow to look for it before any re-upload';
          renderQueue();
          log(flowFailed ? `${item.id}: Flow showed ${flowFailed} upload(s) as "Failed to load image"; refreshing Flow to check them before any re-upload.` : `${item.id}: ${attach ? attach.error || attach.state : 'no response'}; refreshing Flow to look for ${missing.map(entry => entry.name).join(', ')} before any re-upload.`);
          if (typeof parallel !== 'undefined' && parallel) await flowDrainOthers(item, token, 'refreshing Flow', page);
          await chrome.tabs.reload(tab.id);
          await waitForTabComplete(tab.id, 60000);
          const refreshedAt = Date.now();
          do {
            await sleep(2000);
            assertRunActive(token);
            ready = await exec(tab.id, pg_flowExistingImages, [pendingUpload.map(entry => entry.name)]);
            missing = pendingUpload.filter(entry => !(ready.names || []).includes(entry.name.toLowerCase()));
          } while (missing.length && Date.now() - refreshedAt < 45000);
          if (!missing.length) {
            log(`${item.id}: after the refresh all ${pendingUpload.length} uploaded image(s) are in the project; nothing re-uploaded.`);
            attach = {state: 'done', method: attach?.method || 'drop-paste', detectedVia: 'project images after a Flow refresh'};
            break;
          }
        }
        const reason = flowFailed ? `Flow could not process ${missing.length} upload(s) even after a refresh` : (attach ? attach.error || attach.state : 'no response');
        if (!missing.length) { attach = {...attach, state: 'done'}; break; }
        if (uploadTry === 2) throw new Error(`Flow attachment failed: ${reason}: ${missing.map(entry => entry.name).join(', ')}`);
        log(`${item.id}: ${reason} (${missing.map(entry => entry.name).join(', ')}); re-uploading only those images.`);
        pendingUpload = missing;
      }
      if (!attach || attach.state !== 'done') {
        throw new Error(`Flow attachment failed: ${attach ? attach.error || attach.state : 'no response'}`);
      }
      if (attach.detectedVia) log(`${item.id}: upload complete — ${batch.length}/${batch.length} required images confirmed via ${attach.detectedVia}.`);
      if (modeDef.needsImages) {
        let ready = false;
        const verifyStart = Date.now();
        while (Date.now() - verifyStart < 120000) {
          assertRunActive(token);
          const uploaded = await exec(tab.id, pg_flowExistingImages, [batch.map(entry=>entry.name)]);
          if (batch.every(entry=>uploaded.names.includes(entry.name.toLowerCase()))) { ready = true; break; }
          item.detail = `waiting for uploaded image to finish: ${file.name}`;
          renderQueue(); await sleep(1000);
        }
        if (!ready) throw new Error(`Flow attachment failed: ${file.name} did not become a ready project image`);
      }
      log(`${item.id}: Flow accepted ${file.name} via ${attach.method || 'unknown method'}.`);
      if (preload) {
         
        await flowExecWithRealClick(tab.id,pg_flowReturnToProjectComposer,[],{clicks:3,waitMs:8000});
        await flowClearComposerIngredients(tab.id, token);
      }
      }
      if (preload) preloadedProjectImages.set(tab.id,token);

      item.detail = 'returning to Flow project composer';
      renderQueue();
      const returnedToComposer = await flowExecWithRealClick(tab.id, pg_flowReturnToProjectComposer, [], {clicks: 3, waitMs: 8000});
      if (!returnedToComposer || !returnedToComposer.ok) {
        throw new Error(`Flow did not return to project composer after upload: ${returnedToComposer ? returnedToComposer.error || returnedToComposer.url : 'no response'}`);
      }
      await sleep(800);
       
       
      if (modeDef.flowMode !== 'frames') await flowClearComposerIngredients(tab.id, token);

      if (modeDef.flowMode === 'frames') {
        item.detail='selecting and confirming Flow start frame';renderQueue();
        item.flowStartFrameIdentity=await ensureFlowStartFrame(tab.id,fileB64s[0].name,token,commandChip);
        log(`${item.id}: start frame confirmed: ${fileB64s[0].name}`);
      }
       
       
      if (modeDef.flowMode !== 'frames' && !((modeDef.flowMode === 'ingredients' || settings.mode === 'image-to-image') && /@[\p{L}\p{N}_-]+/u.test(item.generationText || item.text))) {
        item.detail = 'adding uploaded Flow media to prompt';
        renderQueue();
        const current = await exec(tab.id, pg_flowExistingImages, [fileB64s.map(file => file.name)]);
        const toAttach = fileB64s.map(file => file.name).filter(name => !(current.attachedNames || []).includes(name.toLowerCase()));
        if (toAttach.length) ingredientPreviews = await flowAttachFromAssetMenu(tab.id, toAttach, token, settings.flowPace);
      }

      item.detail = 'restoring Flow settings after media attach';
      renderQueue();
      const postAttachSetup = await flowSetupViaDebugger(tab.id, {
        commandChip,
        aspectRatio: settings.aspectRatio,
        durationSeconds: item.generationDuration || Number.parseInt(item.videoMode, 10) || settings.flowDurationSeconds,
        outputCount: settings.flowOutputCount,
        mode: modeDef.flowMode,
        videoResolution: settings.videoGenerationResolution,
        model: modeDef.flowMode === 'image' ? settings.flowImageModel : flowModelCurrent(settings.flowModel),
        imageShape: item.dramaShape || settings.flowImageShape, imageResolution: settings.flowImageResolution, imageThinking: settings.flowImageThinking
      });
      if (!postAttachSetup || !postAttachSetup.ok) {
        throw new Error(`Flow setup failed after media attach: ${postAttachSetup ? postAttachSetup.error : 'no response'}`);
      }
      if (postAttachSetup.kept) log(`${item.id}: Flow settings after attach: ${postAttachSetup.kept.length} already set${postAttachSetup.kept.length ? ' (' + postAttachSetup.kept.join(', ') + ')' : ''}, clicked ${postAttachSetup.clicked?.length ? postAttachSetup.clicked.join(', ') : 'none'}.`);
      await sleep(500);
    }

    const composerBeforeSubmit = await flowExecWithRealClick(tab.id, pg_flowReturnToProjectComposer, [], {clicks: 3, waitMs: 8000});
    if (!composerBeforeSubmit?.ok) throw new Error('Flow project composer not found before prompt submission');
    assertFlowActive();
    const wantsVideo = modeDef.resultKind === 'video';
    if (!wantsVideo && !fileB64s.length) {
      await flowClearComposerIngredients(tab.id, token);
      assertFlowActive();
    }
     
    item.detail = 'submitting Flow prompt';
    renderQueue();
    const nativeReferences = (modeDef.flowMode === 'ingredients' || settings.mode === 'image-to-image') && /@[\p{L}\p{N}_-]+/u.test(item.generationText || item.text);
    const flowPrompt = nativeReferences ? (item.generationText || item.text) : buildPromptForItem(item, fileB64s);
    await flowPacePause(settings.flowPace, 'prompt');
    assertFlowActive();
    const ins = nativeReferences
      ? await flowInsertNativeReferences(tab.id, flowPrompt, fileB64s.map(file=>file.name))
      : await flowInsertPrompt(tab.id, flowPrompt);
    if (!ins || !ins.ok) throw new Error(`Could not enter Flow prompt: ${ins ? ins.error : 'no response'}`);

    if (!wantsVideo && ins.previews?.length) ingredientPreviews = ins.previews;

     
    if(modeDef.flowMode==='frames') {
      const frame=await exec(tab.id,pg_flowFrameState,[fileB64s[0].name,item.flowStartFrameIdentity||null]);
      if(!frame?.ready)throw new Error('Flow frame attachment failed: start frame changed before generation. Prompt was not submitted.');
    }
     
    const imageNames = wantsVideo ? [] : fileB64s.map(file => file.name);
    const imageSegments = !wantsVideo && nativeReferences ? P().promptReferenceSegments(flowPrompt, imageNames) : null;
    const baselineStatus = await exec(tab.id, pg_flowCheckStatus, [FLOW_SELECTORS]).catch(() => null);
    const baselineVideoCount = Number(baselineStatus?.videoCount || 0);
    const baselineVideos = await exec(tab.id, pg_flowVideoSnapshot, [FLOW_SELECTORS]);
    const baselineVideoSources = Array.isArray(baselineVideos?.sources) ? baselineVideos.sources : [];
     
    {
      let tracking = await exec(tab.id, pg_flowStartResultTracking, [trackingKey, settings.flowOutputCount, wantsVideo ? 'video' : 'image', parallel, flowPrompt]);
       
       
      const waitStart = Date.now();
      while (!tracking?.ok && /already has a rendering/i.test(tracking?.error || '') && Date.now() - waitStart < 5 * 60 * 1000) {
        item.detail = `waiting for Flow to finish the ${wantsVideo ? 'video' : 'image'} that is still rendering`;
        renderQueue();
        await sleep(5000);
        assertRunActive(token);
        tracking = await exec(tab.id, pg_flowStartResultTracking, [trackingKey, settings.flowOutputCount, wantsVideo ? 'video' : 'image', parallel, flowPrompt]);
      }
      if (Date.now() - waitStart > 6000 && tracking?.ok) log(`${item.id}: waited ${Math.round((Date.now() - waitStart) / 1000)}s for an earlier Flow result to finish rendering.`);
      if (!tracking?.ok) throw new Error(`Flow requested download failed: ${tracking?.error || 'Submission tracking unavailable'}. No new generation was submitted.`);
    }
    let trackedImage = null;

    let sent = null, blockedSince = 0;
    let submitClicks = 0;
    const submitStart = Date.now();
     
     
     
     
     
    while (Date.now() - submitStart < 180000) {
      assertFlowActive();
      const pt = await exec(tab.id, pg_flowGeneratePoint, []);
      if (pt && pt.crashed) { sent = pt; break; }
      if (pt && pt.ok && !pt.disabled) {
        blockedSince = 0;
        if(submitClicks >= 1) throw new Error('Flow submission unconfirmed after one click. Check Flow for a generated result before Retry; 0xFlow never presses Generate twice for the same prompt.');    
        await flowPacePause(settings.flowPace, 'generate');
        assertFlowActive();
         
         
        let enterReady = !flowMobileUa() && await exec(tab.id, pg_flowEnterSubmitReady, []).catch(() => false);
        if (!wantsVideo) {
          await flowAssertImageDraft(tab.id, flowPrompt, imageNames, imageSegments, ingredientPreviews);
          assertFlowActive();
        }
        submitClicks++;
        if (enterReady) await flowCdpEnter(tab.id);
        else await flowCdpClick(tab.id, pt.x, pt.y);
        let confirmed = false, enterFallback = !enterReady;
        const verifyStart = Date.now();
        while (Date.now() - verifyStart < 45000) {
          await sleep(1500);
          const after = await exec(tab.id, pg_flowComposerCleared, []).catch(() => null);
          if (after && after.cleared) { confirmed = true; break; }
          const result = await exec(tab.id, pg_flowTrackedResult, [trackingKey]).catch(() => null);
          if (result && !result.error && (result.ready || result.loadWarning || Number.isFinite(result.progressPercent))) { confirmed = true; break; }
           
           
          if (!enterFallback && Date.now() - verifyStart >= 6000) {
            enterFallback = true;
            const again = await exec(tab.id, pg_flowGeneratePoint, []).catch(() => null);
            if (again?.ok && !again.disabled && !(result && (result.ready || Number.isFinite(result.progressPercent)))) {
              if (!wantsVideo) {
                const unchanged = await flowAssertImageDraft(tab.id, flowPrompt, imageNames, imageSegments, ingredientPreviews)
                  .then(() => true, () => false);
                 
                if (!unchanged) continue;
                assertFlowActive();
              }
              log(`${item.id}: Flow did not take the Enter key; sending with one click on Create.`);
              await flowCdpClick(tab.id, again.x, again.y);
              enterReady = false;
            }
          }
        }
        if (confirmed) { sent = { ok: true, method: enterReady ? 'cdp-enter-key' : 'cdp-start-generation', buttonText: enterReady ? 'Enter' : pt.text }; break; }
        log(`${item.id}: Flow did not confirm the submit within 45 s; not clicking again.`);
        throw new Error('Flow submission unconfirmed after one click. Check Flow for a generated result before Retry; 0xFlow never presses Generate twice for the same prompt.');
      } else {
         
         
        const credit = await exec(tab.id, pg_flowCreditState, []).catch(() => null);
        try { if (credit?.lowCredits) window.flowStatusReport?.credit(tab.url, 'low'); } catch {}
        if (credit && P().isFlowQuotaText(credit.text)) throw new Error(`Flow quota message detected: ${quotaSnippet(credit.text)}`);
        blockedSince ||= Date.now();
        if (credit?.lowCredits && Date.now() - blockedSince >= 30000) {
          throw new Error('Flow quota message detected: submit stayed blocked for 30 s while Flow shows its low-credit warning (credits used up)');
        }
        item.detail = `waiting for Flow submit button (${pt && pt.disabled ? 'disabled' : 'not found'})`;
        renderQueue();
        await sleep(2000);
      }
    }
    if (!sent || !sent.ok) throw new Error(`Could not start Flow generation: ${sent ? sent.error || 'submit click never confirmed' : 'no response'}`);
    flowSubmitted = true;
    log(`${item.id}: generation submitted${sent.buttonText ? ` ("${sent.buttonText}")` : ''} via ${sent.method || 'cdp'}.`);
    if (parallel) {
      flowInFlight.add(item.id);
       
      let claim = null;
      const claimStart = Date.now();
      while (Date.now() - claimStart < 45000) {
        claim = await exec(tab.id, pg_flowClaimWindow, [trackingKey, false]).catch(() => null);
        if (!claim?.ok || claim.error || claim.count >= claim.expected) break;
        await sleep(1000);
      }
      if (claim?.ok && !claim.error && claim.count >= claim.expected) {
        await exec(tab.id, pg_flowClaimWindow, [trackingKey, true]).catch(() => {});
        if (flowDraining === item.id) flowDraining = null;
        page.release?.(); page.release = null;
        { const own = activeRuns.get(item.id); if (own) own.rendering = true; }    
        log(`${item.id}: ${claim.count} result tile(s) claimed; the next prompt may be sent while this one renders.`);
      } else {
        log(`${item.id}: ${claim?.error ? `result tiles unclear (${claim.error})` : `Flow did not show all ${claim?.expected || settings.flowOutputCount} result tile(s) within 45 s`}; the next prompt waits until this one is finished (parallel paused for safety).`);
      }
    }
    if (item._cloudRepairMemory) item._cloudRepairMemory.generationId = crypto.randomUUID();

     
    item.detail = 'generating in Flow...';
    renderQueue();
    const startedAt = Date.now();
    let lastWakeAt = 0;
    let ready = false;
    let readyStableSince = null;
    let resultSource = null;
    let resultIdentity = null;
    let sawVideoLoadWarning = false;
    let trackingUnavailable = false;
    while (Date.now() - startedAt < settings.maxWaitMinutes * 60 * 1000) {
      await sleep(POLL_MS);
      assertRunActive(token);
      const status = await exec(tab.id, pg_flowCheckStatus, [FLOW_SELECTORS, baselineVideoSources, baselineVideos.failureBaselineText, baselineVideos.failureBaselineScopes, flowPrompt, parallel ? trackingKey : '']);
      item.progressPercent = status.progressPercent;
       
       
       
      if (P().isFlowQuotaText(status.text) && !activeRuns.get(item.id)?.rendering) {
        throw new Error(`Flow quota message detected: ${quotaSnippet(status.text)}`);
      }
      if (status.failureText) {
         
        log(`${item.id}: Flow failure text (full): ${String(status.failureText).replace(/\s+/g, ' ').slice(0, 1500)}`);
        if (/unusual activity|browser extensions that modify the page/i.test(status.failureText)) throw new Error(`Flow unusual activity detected: ${summarizeFlowFailure(status.failureText)}`);
        if (status.failureKind === 'policy') {
          flashQueueRejection();
          if (typeof reportRepairOutcome === 'function') reportRepairOutcome(item, {passed: false, warning: summarizeFlowFailure(status.failureText)});
          throw new Error(`Flow policy rejection: ${summarizeFlowFailure(status.failureText)}`);
        }
        throw new Error(`Flow generation failed: ${summarizeFlowFailure(status.failureText)}`);
      }
      if (wantsVideo) {
        const tracked = await exec(tab.id, pg_flowTrackedResult, [trackingKey]);
        sawVideoLoadWarning ||= !!(status.loadWarning || tracked?.loadWarning);
        trackingUnavailable = !!tracked?.trackingUnavailable;
        if (tracked?.error) throw new Error(`Flow requested download failed: ${tracked.error}. Generated video retained in Flow; no guessed tile will be downloaded.`);
        if (tracked?.progressPercent != null) item.progressPercent = tracked.progressPercent;
        const completedCount = Number(status.videoCount || 0);
        const newCard = tracked?.ready
          ? await exec(tab.id, pg_flowVideoCardPoint, [[], tracked.identity]) : null;
        const hasNewCompletedVideo = !!newCard?.ok;
        if (hasNewCompletedVideo) {
           
           
          const nextIdentity = {...newCard.identity, posterSources:tracked.identity.posterSources.length
            ? tracked.identity.posterSources : newCard.identity.posterSources};
          if (resultIdentity && JSON.stringify(resultIdentity) !== JSON.stringify(nextIdentity)) readyStableSince = null;
          resultIdentity = nextIdentity;
          if (readyStableSince == null) readyStableSince = Date.now();
          if (Date.now() - readyStableSince >= Math.max(3000, settings.uploadSettleSeconds * 1000)) {
            log(`${item.id}: tracked generated result confirmed: ${tracked.title || 'untitled'}; thumbnail ${tracked.identity.posterSources.join(', ') || tracked.identity.videoSource}.`);
            ready = true;
            break;
          }
        } else {
          readyStableSince = null;
        }
        const generatingCount = Number(status.generatingCount || 0);
        const rawCount = Number(status.rawVideoCount || completedCount);
        const stable = readyStableSince ? `, stable ${Math.floor((Date.now() - readyStableSince) / 1000)}s` : '';
        item.detail = `generating in Flow... (${completedCount}/${baselineVideoCount + 1} complete, ${generatingCount}/${rawCount} rendering${Number.isFinite(status.progressPercent) && status.progressPercent > 0 ? `, ${status.progressPercent}%` : ''}${stable})`;
      } else {
         
        const tracked = await exec(tab.id, pg_flowTrackedResult, [trackingKey]);
        trackingUnavailable = !!tracked?.trackingUnavailable;
        if (tracked?.error) throw new Error(`Flow requested download failed: ${tracked.error}. Generated image retained in Flow; no guessed tile will be downloaded.`);
        if (tracked?.progressPercent != null) item.progressPercent = tracked.progressPercent;
        if (tracked?.ready) {
          if (trackedImage?.src !== tracked.src) readyStableSince = null;
          trackedImage = tracked;
          if (readyStableSince == null) readyStableSince = Date.now();
          if (Date.now() - readyStableSince >= Math.max(3000, settings.uploadSettleSeconds * 1000)) {
            log(`${item.id}: tracked generated image confirmed: ${tracked.title || 'untitled'} (${tracked.width}x${tracked.height}).`);
            ready = true;
            break;
          }
        } else {
          readyStableSince = null;
        }
        const pct = tracked?.progressPercent ?? status.progressPercent;
        item.detail = `generating image in Flow... (${tracked?.waiting ? 'waiting for the new tile' : tracked?.ready ? 'finished' : 'rendering'}${Number.isFinite(pct) && pct > 0 ? `, ${pct}%` : ''}${readyStableSince ? `, stable ${Math.floor((Date.now() - readyStableSince) / 1000)}s` : ''})`;
      }
      renderQueue();
      const now = Date.now();
      if (settings.autoWake && !(typeof backgroundModeActiveFor === 'function' && backgroundModeActiveFor(tab.id)) && now - startedAt >= BACKGROUND_WAKE_AFTER_MS && now - lastWakeAt >= BACKGROUND_WAKE_INTERVAL_MS) {
        item.detail = 'briefly waking Flow tab to load media';
        renderQueue();
        await wakeFlowTab(tab.id);
        lastWakeAt = Date.now();
        item.detail = wantsVideo ? 'generating in Flow...' : 'generating image in Flow...';
        renderQueue();
      }
    }
    if (!ready && sawVideoLoadWarning) throw new Error('Flow requested download failed: Flow could not load the generated video. Refresh Flow to check the result before retrying.');
    if (!ready && trackingUnavailable) throw new Error('Flow requested download failed: the tracked result is outside the mounted grid. Check the existing result in Flow before retrying.');
    if (!ready) throw new Error('Timed out waiting for Flow result');
    if (wantsVideo && !resultIdentity) throw new Error('Flow requested download failed: completed result identity could not be confirmed. Video retained in Flow; no tile was downloaded.');
     
    if (typeof reportRepairOutcome === 'function') reportRepairOutcome(item, {passed: true});

     
    if (parallel && !page.release) {
      item.detail = 'finished — waiting for its turn to save from Flow'; renderQueue();
      page.release = await flowPageLock();
       
       
    }
     
    const noDownload = autoDownloadOff(wantsVideo ? 'video' : 'image', item);
    item.detail = noDownload ? 'finishing (auto download is off)' : 'downloading Flow media bytes';
    renderQueue();
     
     
    if (!wantsVideo && !noDownload) await exec(tab.id, pg_nudgeMediaIntoView, []).catch(() => null);
    let buf = null;
    let placed = null;
    if (wantsVideo && !noDownload) {
       
       
       
       
       
      try {
        placed = await downloadVideoViaMenu(tab.id, item.id, [], (stageText) => {
          item.detail = `downloading: ${stageText}`;
          renderQueue();
        }, outputNameForItem(item, 'mp4'), () => {
          if (token !== runToken || stopRequested) return;
          const run = activeRuns.get(item.id);
          if (run && !(settings.chainLastFrame && settings.mode === 'frame-to-video') && !flowWantsExtraOutputs(item)) run.generationDone = true;
          item.downloadStarted = true;
          item.detail = 'upscaling/downloading in background';
          renderQueue();
        }, resultIdentity, Boolean((item.builderProjectId&&item.builderSceneId)||(item.manualProjectId&&item.manualSceneId)));
      } catch (e) {
         
         
        if (resultIdentity) {
          item.flowKept = {identity: resultIdentity, project: flowProjectKey(tab?.url), text: item.text, at: Date.now()};
          throw new Error(`Flow requested download failed: could not download the confirmed result: ${String(e?.message || e)}. Generated video retained in Flow; no other tile will be used. Retry saves it from Flow without making a new video.`);
        }
        if (settings.videoResolution && settings.videoResolution !== 'default') throw new Error(`Flow requested download failed (${settings.videoResolution}): ${String(e?.message || e)}. Generated video retained in Flow; no lower-resolution fallback.`);
        if (item.downloadStarted) throw new Error(`Flow background download failed; generated video retained: ${String(e?.message || e)}`);
        if (/^Flow download wait expired/i.test(String(e?.message || e))) throw e;
        log(`${item.id}: download-menu path failed (${String(e && e.message ? e.message : e)}); falling back to the video source fetch.`);
      }
    }
     
     
    const chainUsed = queue.some(e => e !== item && !['done','skipped'].includes(e.status) && !(e.builderProjectId || e.manualRestoreFrame));
    if (settings.chainLastFrame && settings.mode === 'frame-to-video' && !chainUsed) chainedFrame = null;
    if (settings.chainLastFrame && settings.mode === 'frame-to-video' && chainUsed) {
      const frame = await exec(tab.id, pg_extractLastFrame, [baselineVideoSources, resultIdentity]).catch(() => null);
      if (!frame?.ok || !frame.b64) {
        chainedFrame = null;
        chainPause = `Last-frame chaining unavailable: ${frame?.error || 'could not capture this video'}. Queue paused after saving this video to prevent using the wrong frame`;
      } else {
        chainedFrame = {b64:frame.b64};
        log(`${item.id}: captured this video's last frame before the next prompt.`);
      }
    }
     
    if (noDownload) { finishWithoutDownload(item, 'Flow', wantsVideo ? 'video' : 'image'); renderQueue(); pauseForChainFailure(); return; }
    if (placed) { await finishPlacedVideo(placed); return; }
    let mediaSourceUrl = '';    
    if (!buf) {
      let resultSource;
      if (wantsVideo) {
        resultSource = await exec(tab.id, pg_getVideoSource, [FLOW_SELECTORS, {
          excludeSources: baselineVideoSources,
          completedOnly: true,
        }]);
        if (!resultSource || !resultSource.ok) {
          throw new Error(`Flow video source lookup failed: ${resultSource ? resultSource.error : 'no response'}`);
        }
      } else {
         
        const tracked = await exec(tab.id, pg_flowTrackedResult, [trackingKey]).catch(() => null);
        const src = (tracked?.ready && tracked.src) || trackedImage?.src;
        if (!src) throw new Error('Flow requested download failed: the tracked image tile has no picture any more. Generated image retained in Flow; no guessed tile will be downloaded.');
        let host = 'page'; try { host = new URL(src).hostname; } catch {   }
        resultSource = { ok: true, src, host };
      }
      mediaSourceUrl = resultSource.src || '';
       
      if (!wantsVideo && (item.builderSheetIds || item.manualSheetIds)) {
        item.detail = 'downloading the storyboard sheet in 2K'; renderQueue();
        try { buf = await flowDownloadTile2K(tab.id, trackingKey, item); if (buf) log(`${item.id}: storyboard sheet downloaded in 2K (${Math.round(buf.byteLength / 1024)} KB).`); }
        catch (error) { if (stopRequested) throw error; log(`${item.id}: 2K sheet download failed (${error.message}); using the 1K picture, so the scene frames will be smaller.`); }
        if (!buf) log(`${item.id}: Flow offered no 2K download; using Flow's original picture.`);
      }
      if (!buf) buf = await downloadMediaBuffer(tab.id, resultSource, item.id);
    }
    const ext = wantsVideo ? 'mp4' : guessImageExt(buf, '');
    if (wantsVideo) {
      if (buf.byteLength < 100 * 1024) throw new Error(`Refusing to save: video is only ${buf.byteLength} bytes`);
      if (!P().bufferHasMp4Signature(buf)) throw new Error('Refusing to save: downloaded bytes do not contain a valid MP4 ftyp signature');
    } else {
      if (buf.byteLength < 10 * 1024) throw new Error(`Refusing to save: image is only ${buf.byteLength} bytes`);
      if (!P().bufferHasImageSignature(buf)) throw new Error('Refusing to save: downloaded bytes do not look like a supported image');
       
       
      const fingerprint = await flowImageFingerprint(buf);
      const owner = flowSavedImages.get(fingerprint);
      if (owner && owner !== item.id) throw new Error(`Refusing to save: this is the same picture already saved for ${owner}. Flow showed no new image for this prompt; check Flow for a failed tile`);
      flowSavedImages.set(fingerprint, item.id);
    }

    item.detail = 'saving output';
    renderQueue();
    const saved = await saveOutput(item, buf, ext, platformFileName(mediaSourceUrl));
    item.status = 'done';
    try { window.flowStatusReport?.saved(tab?.url); } catch {}
    item.outputName = saved.name;
    if (typeof reportRepairOutcome === 'function') reportRepairOutcome(item);
    item.savedWhere = saved.where;
    item.detail = `saved ${saved.name} (${buf.byteLength >= 1048576 ? `${(buf.byteLength / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(buf.byteLength / 1024))} KB`}) \u2192 ${saved.where}`;
    renderQueue();
    log(`${item.id}: done - ${saved.name} (${buf.byteLength >= 1048576 ? `${(buf.byteLength / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(buf.byteLength / 1024))} KB`}) \u2192 ${saved.where}.`);
    await flowSaveExtraOutputs(tab, item, trackingKey, wantsVideo, token);
    pauseForChainFailure();
  } catch (e) {
    const errorText = String(e && e.message ? e.message : e);
    const flowCrashed = /client-side exception|flow page crashed/i.test(errorText);
    let quotaHit = /^Flow quota message detected/.test(errorText);
     
     
    if (!quotaHit && tab?.id && !stopRequested && token === runToken
      && /^Could not start Flow generation|Start frame selector|composer not found|generate button not found/i.test(errorText)) {
      const credit = await exec(tab.id, pg_flowCreditState, []).catch(() => null);
       
       
       
       
      const soloPending = queue.some(x => x.quotaSoloRetry && x.status === 'pending');
       
       
      const frameBox = /Start frame selector/i.test(errorText);
      if (credit && ((!soloPending && P().isFlowQuotaText(credit.text)) || (credit.lowCredits && !frameBox && (item.technicalFailures || 0) >= 1))) {
        quotaHit = true;
        log(`${item.id}: ${errorText} — Flow shows a credit warning (${quotaSnippet(credit.text)}).`);
      }
    }
    const retryable = !/^(Project output folder save failed|Flow download wait expired|Flow background download failed|Flow requested download failed)/i.test(errorText) && !/^Flow fast mode/i.test(errorText) && (flowCrashed || /settings did not apply|attachment failed|media extraction failed|failed to fetch|timed out waiting|generation failed|policy rejection|video source lookup failed|No completed video card|could not enter|not found|prompt typing failed twice|native (?:@ )?picker|native asset search|tab was closed|frame with id|cannot access contents/i.test(errorText));
    if (stopRequested || token !== runToken || /cancelled by user|^Flow quota pause:/i.test(errorText)) {
      item.status = 'pending';
      item.retryAt = null;
      item.detail = /^Flow quota pause:/i.test(errorText) ? 'Waiting for Flow credits — not submitted' : 'cancelled - ready to resume';
      globalThis.QueueReasons?.setQueueReason(item, /^Flow quota pause:/i.test(errorText) ? 'quota_wait' : 'stopped_resumable');
      if (!/cancelled by user/i.test(errorText)) log(`${item.id}: stopped during: ${errorText}`);
      renderQueue();
    } else if (e?.code === 'FLOW_TAB_CHANGED' || (/Flow prompt verification failed/i.test(errorText) && typeof navigator !== 'undefined' && (!!navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '')))) {
      stopRequested = true;
      queueStopReason = e?.code === 'FLOW_TAB_CHANGED' ? 'return to the original Flow project, then press Start' : 'Flow mobile prompt entry needs attention; close the asset picker and press Start';
      item.status = 'pending'; item.retryAt = null; item.detail = errorText; globalThis.QueueReasons?.setQueueReason(item, 'tab_changed');
      renderQueue();log(`${item.id}: ${errorText}. Queue paused; remaining prompts are kept for resume.`);
    } else if (/^Flow setup failed(?: after media attach)?: model unavailable:/i.test(errorText)) {
      stopRequested=true;queueStopReason='requested Flow Lower Priority model is unavailable';item.status='pending';item.retryAt=null;item.detail=errorText;globalThis.QueueReasons?.setQueueReason(item,'model_unavailable');renderQueue();log(`${item.id}: ${errorText}. Remaining prompts are kept for resume.`);
    } else if (/^Flow setup failed: duration unavailable:/i.test(errorText)) {
       
      stopRequested = true;
      queueStopReason = 'the chosen duration is not offered by Flow\'s current model';
      item.status = 'pending'; item.retryAt = null;
      item.detail = errorText.replace(/^Flow setup failed: duration unavailable: /i, ''); globalThis.QueueReasons?.setQueueReason(item, 'duration_unavailable');
      renderQueue();
      log(`${item.id}: ${item.detail}. Queue paused; nothing was sent to Flow.`);
    } else if (/^Flow unusual activity detected:/i.test(errorText)) {
      stopRequested = true;
      queueStopReason = 'Flow unusual activity';
      item.status = 'pending'; item.retryAt = null;
      item.detail = 'Flow unusual activity — queue paused; check Flow manually before resuming'; globalThis.QueueReasons?.setQueueReason(item, 'unusual_activity');
      renderQueue(); showFlowActivityWarning();
      log(`${item.id}: ${errorText}. Queue paused; no automatic retry or prompt repair.`);
       
      if (settings.miniProgress !== false && typeof hideMiniProgress === 'function') {
        settings.miniProgress = false; if ($('miniProgress')) $('miniProgress').checked = false; hideMiniProgress(); schedulePersist();
        log('The progress window on the Flow page is now off, in case it contributed to this warning. Turn it back on in Settings → "Show a small progress window on the page".');
      }
      await notifyUser('0xtnp Flow Studio paused', 'Your queue is paused. Open 0xFlow to see what to do next.');
     
     
    } else if (quotaHit && !item.quotaSoloRetry && [...activeRuns.entries()].some(([id, run]) => id !== item.id && run.rendering && !run.generationDone)) {
       
       
       
      const others = [...activeRuns.entries()].filter(([id, run]) => id !== item.id && run.rendering && !run.generationDone).length;
      item.quotaSoloRetry = true; quotaSolo = true;
      item.status = 'pending'; item.retryAt = null;
      item.detail = 'Flow had no free credits while other videos render; retrying alone when they finish'; globalThis.QueueReasons?.setQueueReason(item, 'solo_retry');
      renderQueue();
      log(`${item.id}: Flow said "not enough credits" while ${others} other video(s) were still rendering. Flow reserves credits for each running video, so this prompt is retried once on its own after they finish; the rest of this run sends one prompt at a time.`);
    } else if (quotaHit) {
      quotaStop = true;
      queueStopReason = 'Flow credits or usage limit reached';
      item.status = 'pending';
      item.retryAt = null;
      item.detail = `quota reached - retry later`; globalThis.QueueReasons?.setQueueReason(item, 'quota_wait');
      renderQueue();
      log(`${item.id}: Flow quota/credit limit hit (${errorText.replace(/^Flow quota message detected: /, '')}). New submissions paused; already-submitted results will finish saving. Press Start once your credits reset.`);
      await notifyUser('0xtnp Flow Studio quota stop', 'Flow reported a credit/usage limit. The queue paused; restart it after the limit resets.');
    } else if (running && item.manualSheetIds && /policy rejection/i.test(errorText)) {
       
       
      item.status = 'error'; item.retryAt = null;
      item.detail = `Flow refused the sheet (${errorText})`; globalThis.QueueReasons?.setQueueReason(item, 'sheet_refused');
      renderQueue();
    } else if (/^Flow image refused:/i.test(errorText)) {
       
       
       
      item.status = 'error'; item.retryAt = null; item.imageSuspect = true;
      item.detail = `Start image likely blocked: ${errorText.replace(/^Flow image refused:\s*/i, '')}. Regenerate the scene image (or its character pictures), then Retry`;
      globalThis.QueueReasons?.setQueueReason(item, 'policy_refused');
      renderQueue();
      log(`${item.id}: ${item.detail}.`);
    } else if (running && typeof repairFailedPrompt === 'function' && await repairFailedPrompt(item, errorText, token)) {
       
    } else if (running && /^Flow policy rejection:/i.test(errorText) && item.refusedText === (item.generationText || item.text)) {
       
       
      item.status = 'error'; item.retryAt = null; item.refusedUnchanged = true;
      item.detail = 'Flow refused this exact prompt twice; not sent again. Change the wording or the start image (or turn on cloud repair), then Retry'; globalThis.QueueReasons?.setQueueReason(item, 'refused_twice');
       
       
      if (/prominent people/i.test(errorText) && item.builderSceneId && settings.mode === 'frame-to-video') item.imageSuspect = true;
      renderQueue();
      log(`${item.id}: ${errorText}. Same prompt refused twice — not resent. Edit it or turn on cloud repair, then Retry.`);
    } else if (running && settings.mode === 'ingredients-to-video' && /^Flow generation failed:/i.test(errorText)
      && !item.referenceSimplificationTried && (item.technicalFailures || 0) < settings.maxAttempts - 1
      && P().simplifyRepeatedShotReferences(item.generationText || item.text, images.map(image => image.name)) !== (item.generationText || item.text)) {
      const before = item.generationText || item.text;
      item.referenceSimplificationTried = true;
      item.technicalFailures = (item.technicalFailures || 0) + 1;
      item.referenceSimplificationOriginal = before;
      item.text = P().simplifyRepeatedShotReferences(before, images.map(image => image.name));
      item.generationText = item.text;
      item.status = 'pending'; item.retryAt = Date.now() + settings.retryDelaySeconds * 1000;
      item.detail = 'Retrying with repeated shot/dialogue image tags simplified; story and reference anchors preserved'; globalThis.QueueReasons?.setQueueReason(item, 'retry_scheduled');
      renderQueue();
      log(`${item.id}: generic generation failure — removed redundant @ tags in shots/dialogue only. One simplified retry; dialogue, timing and character references unchanged.`);
    } else if (running && retryable && (item.technicalFailures = (item.technicalFailures || 0) + 1) < settings.maxAttempts) {
      if (/^Flow policy rejection:/i.test(errorText)) item.refusedText = item.generationText || item.text;
      if (flowCrashed && tab?.id) {
        item.detail = 'Flow crashed - reloading project before retry';
        renderQueue();
        await chrome.tabs.reload(tab.id).catch(() => {});
        await sleep(5000);
      }
      item.status = 'pending';
      item.retryAt = Date.now() + settings.retryDelaySeconds * 1000;
      item.detail = `technical retry ${item.technicalFailures + 1}/${settings.maxAttempts} scheduled`; globalThis.QueueReasons?.setQueueReason(item, 'retry_scheduled');
      renderQueue();
      log(`${item.id}: technical failure ${item.technicalFailures}/${settings.maxAttempts}: ${errorText}. Retrying in ${settings.retryDelaySeconds} seconds.`);
    } else {
      item.status = 'error';
      item.retryAt = null;
      item.detail = `Error after ${item.attempts || 1} attempt(s): ${errorText}`; globalThis.QueueReasons?.setQueueReason(item, globalThis.QueueReasons?.classifyQueueError(errorText) || 'failed');
      renderQueue();
      log(`${item.id}: failed after ${item.attempts || 1} attempt(s): ${errorText}`);
      await notifyUser('0xtnp Flow Studio error', `${item.id} failed after ${item.attempts || 1} attempt(s).`);
    }
     
    pauseForChainFailure();
  } finally {
    if (tab?.id) await exec(tab.id, pg_flowStopResultTracking, [trackingKey]).catch(() => {});
    if (typeof flowInFlight !== 'undefined') flowInFlight.delete(item.id);
    if (typeof flowDraining !== 'undefined' && flowDraining === item.id) flowDraining = null;
    page.release?.(); page.release = null;
  }
}

function quotaSnippet(text) {
  const value = String(text || '').toLowerCase().replace(/\s+/g, ' ');
  const match = value.match(/.{0,60}(limit|credit|quota).{0,80}/);
  return match ? match[0].trim() : value.slice(0, 140);
}

function guessImageExt(buf, src) {
  const bytes = new Uint8Array(buf);
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpg';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57) return 'webp';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'gif';
  const brand = P().isoImageBrand(buf);
  if (brand) return brand;
  const path = String(src || '').split('?')[0];
  if (/\.png$/i.test(path)) return 'png';
  if (/\.jpe?g$/i.test(path)) return 'jpg';
  if (/\.webp$/i.test(path)) return 'webp';
  return 'png';
}

function freeSlotIndex() {
  const used = new Set([...activeRuns.values()].filter(run => !run.generationDone).map((run) => run.slot));
  for (let i = 0; i < (typeof runConcurrency === 'function' ? runConcurrency() : settings.concurrentPrompts); i++) {
    if (!used.has(i)) return i;
  }
  return -1;
}

 
function runPreflight() {
  if (settings.platform === 'vids') return vidsQueueIssues();
  if (settings.platform === 'oxlabs') return typeof oxlabsQueueIssues === 'function' ? oxlabsQueueIssues() : [];
  if (settings.platform === 'happywan') return typeof happywanQueueIssues === 'function' ? happywanQueueIssues() : [];
  if (typeof preflightCheck !== 'function') return [];
  const items = queue.filter(item => item.status === 'pending' && !item.groupParent);
   
  if(settings.platform==='higgsfield'&&items.some(i=>/-concat$/.test(i.videoMode||'')))return [{level:'error',hard:true,message:'Higgsfield makes one video per prompt; use a queue without combined scenes.'}];
  if(settings.platform==='higgsfield'&&items.some(i=>i.builderProjectId&&(!i.builderSceneId||!MODES[settings.mode]?.resultKind||MODES[settings.mode].resultKind!=='video')))return [{level:'error',hard:true,message:'Higgsfield makes AI Story videos only. Choose another engine for the story images.'}];
  if(settings.platform==='muse'){
    if(items.some(i=>/-concat$/.test(i.videoMode||'')))return [{level:'error',hard:true,message:'Muse makes one video per prompt. Use a queue without combined scenes.'}];
    if(items.some(i=>i.builderProjectId&&(!i.builderSceneId||MODES[settings.mode]?.resultKind!=='video')))return [{level:'error',hard:true,message:'Muse makes AI Story videos only. Choose another engine for the story images.'}];
    if(settings.mode==='ingredients-to-video'&&items.some(i=>i.referenceNames?.length>3))return [{level:'error',hard:true,message:'Muse accepts at most 3 pictures per scene. Reduce the references or choose Scene image + video.'}];
  }
  return preflightCheck({items, settings, images, modeDef: MODES[settings.mode] || {},
    imagesFor: item => imagesForItem({...item, groupMemberIds: null}, true),
    missingMentions: (text, names) => P().missingImageMentions(text, names),
    matchImageByName: (name, names) => P().matchImageByName(name, names),
    rawFolder: settings.downloadSubfolder, folder: downloadFolder()});
}
function renderPreflight(issues = [], retry) {
  const box = $('preflightBox');
  if (!box) return;
  box.hidden = !issues.length;
  if (!issues.length) { box.innerHTML = ''; return; }
  const errors = issues.filter(issue => issue.level === 'error');
  box.className = errors.length ? 'preflight preflight-error' : 'preflight preflight-warning';
  box.replaceChildren();
  const title = document.createElement('strong');
  title.textContent = errors.length ? 'Fix these before starting' : 'Started — please check';
  const list = document.createElement('ul');
  for (const issue of issues) { const li = document.createElement('li'); li.dataset.level = issue.level; li.textContent = issue.message; list.append(li); }
  box.append(title, list);
  const row = document.createElement('div'); row.className = 'toolbar';
  if (errors.length && !errors.some(issue => issue.hard)) {
    const anyway = document.createElement('button'); anyway.type = 'button'; anyway.className = 'small'; anyway.textContent = 'Start anyway';
    anyway.addEventListener('click', () => { renderPreflight([]); startQueue({skipPreflight: true}); });
    row.append(anyway);
  }
  if (retry) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'small'; button.textContent = 'Retry';
    button.onclick = async () => { button.disabled = true; try { await retry(); } finally { button.disabled = false; } };
    row.append(button);
  }
  const close = document.createElement('button'); close.type = 'button'; close.className = 'small ghost'; close.textContent = 'Dismiss';
  close.addEventListener('click', () => renderPreflight([]));
  row.append(close); box.append(row);
}

 
 
 
async function browserInfoText() {
  try {
    const data = navigator.userAgentData;
    const values = data?.getHighEntropyValues ? await data.getHighEntropyValues(['fullVersionList', 'platformVersion']) : null;
    const brands = (values?.fullVersionList || data?.brands || []).filter(b => !/not.?a.?brand|chromium/i.test(b.brand));
    const main = brands.find(b => /edge/i.test(b.brand)) || brands.find(b => /chrome/i.test(b.brand)) || brands[0];
    if (main) return `${main.brand} ${main.version} (${data.platform || 'unknown OS'})`;
  } catch {   }
  const ua = navigator.userAgent || '';
  const m = ua.match(/Edg\/([\d.]+)/) || ua.match(/Chrome\/([\d.]+)/);
  return m ? `${/Edg\//.test(ua) ? 'Microsoft Edge' : 'Chrome'} ${m[1]}` : ua.slice(0, 120);
}
 
 
async function deviceInfoText() {
  const parts = [navigator.userAgentData?.mobile || /Android|Mobile/i.test(navigator.userAgent || '') ? 'phone/tablet' : 'computer'];
  try { parts.push(`screen ${screen.width}x${screen.height} @${Math.round((devicePixelRatio || 1) * 10) / 10}x`, `panel ${innerWidth}x${innerHeight}`); } catch {}
  const own = await currentRealTab();
  parts.push(own ? `panel open as a tab${own.active ? ' (in front)' : ''}` : 'panel in the side panel or a popup');
  return parts.join(', ');
}
function pg_tabHealth() {
  return {visibility: document.visibilityState, focused: document.hasFocus(), wasDiscarded: !!document.wasDiscarded, readyState: document.readyState, size: `${innerWidth}x${innerHeight}`};
}
async function logTabHealth(item, slot) {
  const tabId = slotTabs.get(slot);
  if (tabId == null) return;
  try {
    const tab = await chrome.tabs.get(tabId);
    const page = await exec(tabId, pg_tabHealth, []).catch(error => ({error: String(error?.message || error).slice(0, 120)}));
    const parts = [`status ${tab.status}`, `active ${!!tab.active}`, `discarded ${!!tab.discarded}`];
    if ('frozen' in tab) parts.push(`frozen ${!!tab.frozen}`);
    if (page?.error) parts.push(`page not reachable (${page.error})`);
    else parts.push(`page ${page.visibility}`, `focused ${page.focused}`, `was asleep ${page.wasDiscarded}`, `document ${page.readyState}`);
    if (page.size) parts.push(`page size ${page.size}`);
    log(`${item.id}: tab state when it ended: ${parts.join(', ')}.`);
  } catch (error) { log(`${item.id}: tab state when it ended: tab not available (${String(error?.message || error).slice(0, 120)}).`); }
}
 
function watchTabSleep(token) {
  const listener = (tabId, change) => {
    if (token !== runToken) { try { chrome.tabs.onUpdated.removeListener(listener); } catch {} return; }    
    if (![...slotTabs.values()].includes(tabId)) return;
    if (change.discarded === true) log(`WARNING: the browser discarded (put to sleep) a working tab (id ${tabId}) during the run. In Edge: Settings → System and performance → add the site to "Never put these sites to sleep".`);
    if (change.frozen === true) log(`WARNING: the browser froze a working tab (id ${tabId}) during the run (sleeping tabs / efficiency mode).`);
  };
   
   
  const detached = (source, reason) => {
    if (token !== runToken || ![...slotTabs.values()].includes(source?.tabId)) return;
    log(`WARNING: the browser ended the debugger connection to a working tab (id ${source.tabId}): ${reason}${reason === 'canceled_by_user' ? ' (the "started debugging" bar was closed, or the browser cancelled it)' : reason === 'target_closed' ? ' (the tab closed or reloaded)' : ''}.`);
  };
  try { chrome.debugger?.onDetach?.addListener(detached); } catch {}
  try { chrome.tabs.onUpdated.addListener(listener); } catch { try { chrome.debugger?.onDetach?.removeListener(detached); } catch {} return () => {}; }
  return () => { try { chrome.tabs.onUpdated.removeListener(listener); } catch {} try { chrome.debugger?.onDetach?.removeListener(detached); } catch {} };
}

async function mainLoop(token) {
  let nextSubmissionAt = 0, afterResultUntil = 0;
  const effectiveConc = typeof runConcurrency === 'function' ? runConcurrency() : settings.concurrentPrompts;
  const startedLog = `Queue started: ${queue.length} prompt(s), mode ${MODES[settings.mode].label}, ${settings.platform === 'oxlabs' ? `${effectiveConc} parallel on 0xLabs Cloud` : settings.platform === 'happywan' ? `${effectiveConc} parallel on HappyWan` : typeof flowParallelCount === 'function' && flowParallelCount() > 1 ? `parallel in Flow ${flowParallelCount()}` : `${effectiveConc} concurrent`}, delay ${settings.delayMinSeconds}-${settings.delayMaxSeconds}s${settings.afterResultMaxSeconds > 0 ? `, wait after each result ${settings.afterResultMinSeconds}-${settings.afterResultMaxSeconds}s` : ''}.`;
  log(startedLog);
  try { mobileRunKeepAlive(true); } catch {}    
  try { window.flowBuddy?.event('queue-start', {total: queue.length, platform: settings.platform || 'flow'}); } catch {}
  try { if ((settings.platform || 'flow') === 'flow') window.flowStatusReport?.queueStart(); } catch {}    
  const stopWatchingSleep = typeof watchTabSleep === 'function' ? watchTabSleep(token) : () => {};
  if (typeof browserInfoText === 'function') browserInfoText().then(async text => log(`Browser: ${text} · extension v${APP_VERSION} · platform ${settings.platform || 'flow'} · ${await deviceInfoText()}.`)).catch(() => {});
  while (running && !stopRequested && !quotaStop && token === runToken) {
    const activeCount = [...activeRuns.values()].filter(run => !run.generationDone).length;
     
    const pending = queue.filter((p) => p.status === 'pending' && !p.groupParent && !activeRuns.has(p.id));
    const retryBarrier = settings.platform === 'oxlabs' ? -1 : settings.platform === 'happywan' ? -1 : queue.findIndex(p => !p.groupParent &&
      ((p.status === 'pending' && p.retryAt) ||
       (activeRuns.has(p.id) && !activeRuns.get(p.id).generationDone && p.attempts > 1)));
    const candidate = pending[0];
    const canSubmit = candidate && (!candidate.retryAt || candidate.retryAt <= Date.now()) &&
      (retryBarrier < 0 || queue.indexOf(candidate) <= retryBarrier);
    if (canSubmit && activeCount < (typeof runConcurrency === 'function' ? runConcurrency() : settings.concurrentPrompts)) {
      if (Date.now() < nextSubmissionAt) {
        await sleep(250);
        continue;
      }
       
      if (Date.now() < afterResultUntil) {
        const left = Math.ceil((afterResultUntil - Date.now()) / 1000), detail = `waiting ${left}s before the next prompt (your Wait after each result setting)`;
        if (candidate.detail !== detail) { candidate.detail = detail; renderQueue(); }
        await sleep(250);
        continue;
      }
      if (/^waiting \d+s before the next prompt/.test(candidate.detail || '')) candidate.detail = '';
      const item = pending[0];
      const slot = freeSlotIndex();
      if (slot < 0) { await sleep(250); continue; }
       
      if (typeof usageAllowsNext === 'function') {
        const gate = await usageAllowsNext(activeCount);
        if (!gate.ok) {
          stopRequested = true; queueStopReason = gate.reason;
          log(gate.message); renderQueue();
          await notifyUser('0xFlow free plan', gate.message);
          break;
        }
      }
      nextSubmissionAt = Date.now() + ((settings.platform === 'oxlabs' || settings.platform === 'happywan') ? 400 : P().randomDelayMs(settings.delayMinSeconds, settings.delayMaxSeconds));
      const entry = { item, slot, settled: false };
      activeRuns.set(item.id, entry);
      runPrompt(item, slot, token)
        .catch((e) => { item.status = 'error'; item.retryAt = null; item.detail = `Unexpected runner error: ${String(e && e.message ? e.message : e)}`; globalThis.QueueReasons?.setQueueReason(item, 'failed'); log(`${item.id}: ${item.detail}`); })
        .finally(() => {
          if (item.status === 'done' && typeof usageRecordSaved === 'function') usageRecordSaved(item);    
          if (token !== runToken) return;
           
          if (item.status === 'error' || (item.status === 'pending' && item.retryAt) || /timed out/i.test(item.detail || '')) { if (typeof logTabHealth === 'function') logTabHealth(item, slot).catch(() => {}); }
          if (item.manualSheetIds && item.status === 'error') manualSheetFallback(item);
          for (const member of queue.filter(entry => entry.groupParent === item.id)) {
            member.status = item.status === 'pending' ? 'combined' : item.status;
            member.outputName = item.outputName;
            member.detail = `Combined with prompt ${item.index} · ${item.detail}`;
          }
          activeRuns.delete(item.id);
           
          if (item.status !== 'pending' && settings.afterResultMaxSeconds > 0) afterResultUntil = Math.max(afterResultUntil, Date.now() + P().randomDelayMs(settings.afterResultMinSeconds, settings.afterResultMaxSeconds));
          if (settings.platform === 'oxlabs' || settings.platform === 'happywan') afterResultUntil = 0;
          renderQueue();
          schedulePersist();
        });
      renderQueue();
      continue;
    }
    if (!queue.some(item => item.status === 'pending' && !item.groupParent) && activeCount === 0) {
       
      if (typeof sheetUpscaleJobs !== 'undefined' && sheetUpscaleJobs.size) { await Promise.allSettled([...sheetUpscaleJobs]); continue; }
      break;
    }
    await sleep(500);
  }
   
  if (token !== runToken) return;
  while (activeRuns.size) {
    await sleep(500);
    if (token !== runToken) return;
  }
  running = false;
  stopWatchingSleep();
   
   
   
  const autoContinues = !quotaStop && !stopRequested && queue.length > 0 && queue.every(item => item.status === 'done' && item.builderProjectId)
    && Boolean(window.FlowBuilderUI?.autoRunOn?.());
  if (typeof stopBackgroundMode === 'function' && !autoContinues) stopBackgroundMode('');    
  if (!autoContinues) { try { mobileRunKeepAlive(false); } catch {} }    
   
  for (const tabId of slotTabs.values()) await restoreTabZoom(tabId).catch(() => {});
   
  try { await globalThis.FlowApi?.closeBoards?.(); } catch {}
  setRunState(quotaStop ? 'quota stop' : 'idle', quotaStop ? 'status-bad' : 'status-warn');
  const doneCount = queue.filter((p) => p.status === 'done').length;
  const errCount = queue.filter((p) => p.status === 'error').length;
  if (!quotaStop && !stopRequested && errCount === 0 && doneCount === queue.length && queue.length) {
    log(`Queue complete: ${doneCount}/${queue.length} saved.`);
    await notifyUser('0xtnp Flow Studio complete', `All ${doneCount} prompt(s) finished.`);
  } else if (stopRequested && !quotaStop) {
    log(queueStopReason ? `Queue paused: ${queueStopReason}.` : 'Queue stopped by user.');
  }
  try { window.flowBuddy?.event('queue-end', {done: doneCount, errors: errCount, total: queue.length, stopped: stopRequested, quota: quotaStop, reason: queueStopReason}); } catch {}
   
  try { if ((settings.platform || 'flow') === 'flow') window.flowStatusReport?.queueEnd({quota: !!quotaStop, stopped: !!stopRequested, reason: queueStopReason || '', errors: errCount}); } catch {}
   
  const clean = !quotaStop && !stopRequested && errCount === 0 && doneCount === queue.length && queue.length > 0;
   
  const refusedOnly = errCount > 0 && queue.filter((p) => p.status === 'error').every((p) => p.refusedUnchanged);
  const endInfo = {tabId:slotTabs.get(0),projectUrl:settings.flowProjectUrl,clean, quota: !!quotaStop, stopped: !!stopRequested, reason: queueStopReason || '', errors: errCount, refusedOnly};
  stopRequested = false;
  renderQueue();
  schedulePersist();
  if (typeof flowDebuggerRelease === 'function') await flowDebuggerRelease();
  if (!endInfo.stopped && !endInfo.quota && typeof finishSheetAllowance === 'function') finishSheetAllowance();
  try { await window.FlowBuilderUI?.queueEnded(endInfo); } catch(e) { console.warn('Builder continuation:',e); }
   
  if (quotaStop && !window.manualAccountSwitch) log('Account switching is not loaded in this panel; reload the extension.');
  try { await window.manualAccountSwitch?.queueEnded(endInfo, queue); } catch(e) { log('Account switching failed: ' + (e?.message || e)); }
  try { await window.geminiAccountSwitch?.queueEnded(endInfo, queue); } catch(e) { log('Gemini account switching failed: ' + (e?.message || e)); }
  try { await window.vidsAccountSwitch?.queueEnded(endInfo, queue); } catch(e) { log('Google Vids account switching failed: ' + (e?.message || e)); }
}

function flowAutomationCapabilityIssue() {
  if (typeof chrome.scripting?.executeScript !== 'function') return 'This browser does not provide the page-scripting API required for Flow automation. The 0xFlow interface can open, but Flow generation is not supported here yet.';
  if (typeof chrome.debugger?.attach !== 'function' || typeof chrome.debugger?.sendCommand !== 'function') return 'This browser does not provide the debugger API required for Flow automation. The 0xFlow interface can open, but Flow generation is not supported here yet.';
  return '';
}

function showQueueConnectionPause(gate, retry) {
  $('applyStatus').textContent = gate.message;
  renderPreflight([{level: 'error', message: gate.message, hard: true}], gate.retry ? retry : null);
}

 
 
 
async function startQueue(options = {}) {
  if (startQueue.starting) return;
  startQueue.starting = true;
  try { return await startQueueOnce(options); } finally { startQueue.starting = false; }
}
async function startQueueOnce(options = {}) {
  if (typeof phonePanelSwitching !== 'undefined' && phonePanelSwitching) return;
  if (globalThis.window?.FlowBuilderUI?.manualQueueSaving?.()) return;
   
  const startBlocked = message => { $('applyStatus').textContent = message; renderPreflight([{level:'error', message, hard:true}]); log('Cannot start: ' + message); };
  if(globalThis.OxMotion?.busy && !(await globalThis.OxMotion.releaseIfOrphaned?.())){startBlocked('Motion Studio is using Flow right now (generating, or waiting for you in the Flow tab). Pause it in the Motion Studio window or let it finish, then press Start.');return;}
  globalThis.window?.manualAccountSwitch?.cancelPending?.();
  globalThis.window?.geminiAccountSwitch?.cancelPending?.();
  globalThis.window?.vidsAccountSwitch?.cancelPending?.();
  if (running) return;
  if (activeRuns.size) { startBlocked('The last run is still closing (' + activeRuns.size + ' prompt' + (activeRuns.size === 1 ? '' : 's') + '). Wait a few seconds, then press Start again.'); return; }
  if (typeof projectImportBusy !== 'undefined' && projectImportBusy) { startBlocked('A project is still loading. Wait for it to finish, then press Start.'); return; }
  const skipPreflight = options?.skipPreflight === true;    
  if (outputDir) try {
    let permission = await outputDir.queryPermission({mode:'readwrite'});
    if (permission !== 'granted') permission = await outputDir.requestPermission({mode:'readwrite'});
    if (permission !== 'granted') throw new Error('Allow access to the imported project output folder before starting.');
  } catch (error) {
    $('projectImportStatus').textContent=error.message;
    $('settingsTabBtn').click();$('loadProjectBtn').closest('details').open=true;
    log(`Cannot start: ${error.message}`);return;
  }
  collectSettingsFromForm();
  if(typeof dramaStartIssue==='function'){
    const issue=dramaStartIssue();
    if(issue){startBlocked(issue);return;}
  }
  if (queue.some(item => item.status === 'pending' && !item.groupParent)) {
    const gate = await usageQueueCheck();
    if (!gate.ok) { showQueueConnectionPause(gate, () => startQueue(options)); return; }
    if (running || (typeof phonePanelSwitching !== 'undefined' && phonePanelSwitching)) return;
    $('applyStatus').textContent = '';
    renderPreflight([]);
  }
  if (settings.platform === 'vids') {
    try { await startMainVidsQueue(); } catch (error) { startBlocked(error.message); }
    return;
  }
  if (queue.some(item => item.vidsPending)) { startBlocked('Recover the submitted result in Google Vids before starting another engine.'); return; }
   
  if ((settings.platform || 'flow') === 'flow' && queue.some(item => item.status === 'pending' && !item.groupParent) && typeof flowAutomationCapabilityIssue === 'function') {
    const issue = flowAutomationCapabilityIssue();
    if (issue) { $('applyStatus').textContent = issue; log('Cannot start: ' + issue); return; }
  }
  if (settings.platform === 'oxlabs' && typeof refreshOxlabsStatus === 'function') {
    await refreshOxlabsStatus(true).catch(() => {});
    if (running) return;
  }
   
   
  if (queue.some(item => item.status === 'pending' && !item.groupParent)) {
    const issues = runPreflight();
    const errors = issues.filter(issue => issue.level === 'error');
    if (errors.length && !(skipPreflight && !errors.some(issue => issue.hard))) {
      renderPreflight(issues);
      log(`Cannot start yet: ${errors.map(issue => issue.message).join(' | ')}`);
      return;
    }
    renderPreflight(issues.filter(issue => issue.level === 'warning'));
    for (const issue of issues) log(`Check before start (${issue.level}${skipPreflight && issue.level === 'error' ? ', started anyway' : ''}): ${issue.message}`);
  }
  let factoryFlowTab=null;
  try{if((settings.platform||'flow')==='flow'&&queue.some(i=>i.status==='pending'))factoryFlowTab=await window.FlowBuilderUI?.factoryFlowTab?.(queue)||null;}
  catch(e){$('applyStatus').textContent=e.message;log('Factory Flow project: '+e.message);return;}
  try { if (!factoryFlowTab && await globalThis.window?.manualAccountSwitch?.beforeStart?.(queue) === false) return; } catch (e) { log('Account switching failed: ' + (e?.message || e)); return; }
  try { if (!factoryFlowTab && await globalThis.window?.geminiAccountSwitch?.beforeStart?.(queue) === false) return; } catch (e) { log('Gemini account switching failed: ' + (e?.message || e)); return; }
  let [activeTab] = await chrome.tabs.query({active:true,lastFocusedWindow:true});
  let capturedTabId = typeof getBackgroundFlowTabId === 'function' ? getBackgroundFlowTabId() : null;
  if(factoryFlowTab){if(capturedTabId!=null&&capturedTabId!==factoryFlowTab.id)stopBackgroundMode('Factory is using its own part project');capturedTabId=null;activeTab=factoryFlowTab;}
  const bgPlatform = settings.platform || 'flow';
  const bgName = bgPlatform === 'chatgpt' ? 'ChatGPT' : bgPlatform === 'gemini' ? 'Gemini' : bgPlatform === 'grok' ? 'Grok' : bgPlatform==='muse'?'Muse':bgPlatform==='higgsfield'?'Higgsfield':'Flow';
  const activeIsTarget = (bgPlatform === 'chatgpt' ? /^https:\/\/chatgpt\.com(?:\/|$)/i : bgPlatform === 'gemini' ? /^https:\/\/gemini\.google\.com(?:\/|$)/i : bgPlatform === 'grok' ? /^https:\/\/grok\.com(?:\/|$)/i : bgPlatform==='muse'?/^https:\/\/(?:[a-z0-9-]+\.)?muse\.ai(?:\/|$)/i: bgPlatform==='higgsfield'?/^https:\/\/(?:[a-z0-9-]+\.)?higgsfield\.ai(?:\/|$)/i: /^https:\/\/(?:flow\.google(?:\.com)?(?:\/|$)|labs\.google\/fx\/tools\/flow(?:\/|$))/i).test(activeTab?.url || '');
  if (capturedTabId != null && activeIsTarget && activeTab.id !== capturedTabId) {
    stopBackgroundMode(`${bgName} tab changed — enable sharing again for this account`);
  } else if (capturedTabId != null) {
    activeTab = await chrome.tabs.get(capturedTabId).catch(()=>null);
    if (!activeTab) { stopBackgroundMode(`${bgName} tab closed · sharing stopped`); return; }
  }
  if(!factoryFlowTab){const prepared=globalThis.window?.manualAccountSwitch?.takeStartTab?.()||globalThis.window?.geminiAccountSwitch?.takeStartTab?.();if(prepared){activeTab=prepared;capturedTabId=null;}}
  if (running) return;
  const activeFlow = (settings.platform || 'flow') === 'flow' && /^https:\/\/(?:flow\.google(?:\.com)?(?:\/|$)|labs\.google\/fx\/tools\/flow(?:\/|$))/i.test(activeTab?.url || '');
  settings.flowProjectUrl = activeFlow ? activeTab.url : DEFAULT_SETTINGS.flowProjectUrl;
  if (settings.platform === 'chatgpt' || settings.platform === 'gemini' || settings.platform === 'grok' || settings.platform==='muse' || settings.platform==='higgsfield' || activeFlow || (settings.chainLastFrame && settings.mode === 'frame-to-video')) { settings.concurrentPrompts = 1; $('concurrentPrompts').value = '1'; }
  slotTabs.clear();
  if (settings.platform !== 'oxlabs') {
  if(settings.platform==='gemini' && typeof isGeminiTab==='function' && isGeminiTab(activeTab)) { slotTabs.set(0,activeTab.id); log('Using the active Gemini tab and its signed-in account.'); }
  if(settings.platform==='grok' && typeof isGrokTab==='function' && isGrokTab(activeTab)) {
    slotTabs.set(0,activeTab.id);
    if (typeof zoomGrokTab === 'function') await zoomGrokTab(activeTab.id);
    log('Using the active Grok tab and its signed-in account.');
  }
  if(settings.platform==='higgsfield'&&typeof isHiggsTab==='function'&&isHiggsTab(activeTab)){slotTabs.set(0,activeTab.id);log('Using the active Higgsfield tab and its signed-in account.');}
  if(settings.platform==='muse'&&typeof isMuseTab==='function'&&isMuseTab(activeTab)){slotTabs.set(0,activeTab.id);log('Using the active Muse chat and its signed-in account.');}
  if(settings.platform==='chatgpt' && typeof isChatgptTab==='function' && isChatgptTab(activeTab)) {
    rememberChatgptTaskTab(activeTab);slotTabs.set(0,activeTab.id);
    if (typeof zoomChatgptTab === 'function') await zoomChatgptTab(activeTab.id);
    log('Using the active ChatGPT tab and its current conversation.');
  }
  if (activeFlow) { slotTabs.set(0,activeTab.id); log('Using the active Flow tab and its current signed-in account.'); }
  else if ((settings.platform || 'flow') === 'flow') {
     
     
    const open = (await chrome.tabs.query({url:['https://flow.google.com/*','https://flow.google/*','https://labs.google/fx/*']}).catch(()=>[]))
      .filter(t => /^https:\/\/(?:flow\.google(?:\.com)?(?:\/|$)|labs\.google\/fx\/(?:[a-z-]+\/)?tools\/flow(?:\/|$))/i.test(t.url || ''))
      .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    if (open[0]) {
      settings.flowProjectUrl = open[0].url; settings.concurrentPrompts = 1; $('concurrentPrompts').value = '1';
      slotTabs.set(0, open[0].id); log('Using your open Flow tab and its signed-in account (not a new tab).');
    }
  }
  }
  const modeDef = MODES[settings.mode];
  if (!queue.length) {
    $('applyStatus').textContent = 'load prompts first';
    return;
  }
  if (!queue.some(item => item.status === 'pending' && !item.groupParent)) {
    $('applyStatus').textContent = 'No pending prompts. Completed prompts are already saved; use Retry on failed prompts.';
    return;
  }
  if (modeDef.needsImages && !images.length && !(settings.platform === 'oxlabs' && queue.every(i => i.status !== 'pending' || i.oxlabsJobId))) {
    $('applyStatus').textContent = `${modeDef.label} needs at least one uploaded image`;
    log(`Cannot start: ${modeDef.label} requires uploaded images.`);
    return;
  }
  quotaStop = false; quotaSolo = false;
  for (const q of queue) delete q.quotaSoloRetry;
  queueStopReason = '';
   
  try {
    const groups = planQueueGroups(queue);
    if (groups.some(group => group.members.length > 1) && modeDef.resultKind !== 'video') throw new Error('Concat is available in video modes.');
    for (const group of groups) {
      const parent = group.members[0];
      parent.groupParent = null;
      parent.generationText = group.text; parent.generationDuration = group.duration;
      parent.groupMemberIds = group.members.length > 1 ? group.members.map(member => member.id) : null;
      for (const member of group.members.slice(1)) { member.groupParent = parent.id; member.status = 'combined'; member.detail = `Combined with prompt ${parent.index}`; }
    }
  } catch (error) { startBlocked(error.message); return; }
   
  if (settings.platform === 'happywan' && options?.confirmed !== true && !window.HappyWanEngine.confirmRun(queue, settings)) {
    startBlocked('HappyWan run cancelled before submission.');
    return;
  }
  try { await planManualSheets(); }
  catch (error) { log('Storyboard sheets could not be planned (' + error.message + '); every prompt runs as a single image.'); }
  if (running) return;
  try { if (await window.FlowBuilderUI?.prepareManualQueue?.() === false) return; }
  catch(error) { log('Manual project could not be saved: '+error.message); $('applyStatus').textContent=error.message; return; }
  if (typeof phonePanelSwitching !== 'undefined' && phonePanelSwitching) return;
  if (settings.platform === 'oxlabs') {
    const blocker = oxlabsQueueIssues().find(issue => issue.hard);
    if (blocker) { startBlocked(blocker.message); return; }
    if (!window.OxLabsEngine.confirmRun(queue, settings, {ask: options?.confirmed !== true})) {
      startBlocked('HappyWan run cancelled before submission.');
      if (queue.some(item => item.builderProjectId && item.status === 'pending')) {
        await window.FlowBuilderUI?.cancelStoryAuto?.();
      }
      return;
    }
  }
  stopRequested = false;
  chainedFrame = null;
  running = true;
  if (typeof flowDebuggerKeep === 'function') flowDebuggerKeep();
  setRunState('running', 'status-ok');
  renderQueue();
  try { void window.OxLiveBoard?.onQueueStarted?.(); } catch {}
  mainLoop(++runToken);
}

 
 
 
 
 
const SHEET_MAX_REFS = 8;
function manualSheetsActive() {
  return !!settings.manualSheets && ['chatgpt', 'flow'].includes(settings.platform || 'flow') && ['text-to-image', 'image-to-image'].includes(settings.mode)
    && settings.aspectRatio === 'portrait';
}
async function planManualSheets() {
   
  for (const x of queue) {
    if (x.manualSheetIds) { x.manualSheetIds = null; x.groupMemberIds = null; x.generationText = x.text; }
    if (x.sheetParent) { if (x.status === 'combined') x.status = 'pending'; x.groupParent = null; x.sheetParent = null; }
  }
  if (!manualSheetsActive()) return 0;
  const eligible = x => x.status === 'pending' && !x.groupParent && !x.groupMemberIds?.length && !x.sheetFallback && !x.builderProjectId;
  const groups = [], planningQueue = queue;
  let run = [];
  for (const x of queue) {
    if (!eligible(x)) continue;
    const refs = new Set([...run, x].flatMap(m => imagesForItem({...m, groupMemberIds: null}, true).map(image => image.name)));
    if (refs.size > SHEET_MAX_REFS) run = [];
    run.push(x);
    if (run.length === 4) { groups.push(run); run = []; }
  }
  if (!groups.length) return 0;
  for (const group of groups) for (const item of group) item.sheetPlanKey ||= crypto.randomUUID();
  const prompts = await requestSheetPlans(groups.map(group => ({
    key: group.map(item => item.sheetPlanKey), entries: group.map(item => item.text)
  })), {mode: 'manual', platform: settings.platform || 'flow'});
  if (queue !== planningQueue) return 0;
  prompts.forEach((prompt, index) => {
    const [parent, ...members] = groups[index];
    parent.manualSheetIds = groups[index].map(m => m.id); parent.groupMemberIds = parent.manualSheetIds;
    parent.generationText = prompt;
    for (const m of members) Object.assign(m, {groupParent: parent.id, sheetParent: parent.id, status: 'combined', detail: 'In storyboard sheet with prompt ' + parent.index});
  });
  if (prompts.length) log('Storyboard sheets: ' + prompts.length + ' sheet(s) of 4 prompts; the other prompts run as single images.');
  return prompts.length;
}
 
 
 
const UPSCALE_BELOW_WIDTH = 700, UPSCALE_TOO_SLOW_S = 60;    
let upscaleWarned = false, upscaleTooSlow = false, upscaleGpuLogged = false, upscaleEngineStarted = false;
 
 
const upscaleOnMobile = () => !!navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
 
let sheetUpscaleChain = Promise.resolve();
const sheetUpscaleJobs = new Set();
function sheetUpscaleWanted(frame) {
  const look = settings.sheetUpscale || 'balanced';
  return look !== 'off' && !upscaleTooSlow && frame.width < UPSCALE_BELOW_WIDTH && !upscaleOnMobile();
}
async function upscaleSheetFrame(frame, options = {}) {
  const look = settings.sheetUpscale || 'balanced';
  if (look === 'off' || upscaleTooSlow || !(frame.width < UPSCALE_BELOW_WIDTH)) return null;
  if (upscaleOnMobile()) {
    if (!upscaleWarned) { upscaleWarned = true; log('AI upscale is skipped on phones and tablets; sheet frames are saved at their normal size.'); }
    return null;
  }
  try {
    const U = await import('./lib/upscale.mjs');
    await U.prepareModel?.();
    const started = Date.now();
    const blob = await U.upscaleFrame(frame, {...options, look: U.LOOKS[look] ?? U.LOOKS.balanced});
    const seconds = (Date.now() - started) / 1000;
     
    if (seconds > UPSCALE_TOO_SLOW_S) { upscaleTooSlow = true; log(`AI upscale took ${Math.round(seconds)} s for one frame on this PC; the next frames are saved at normal size. Set "AI upscale small frames" to Off to skip it, or reload the panel to try again.`); }
    return {blob, seconds};
  } catch (error) {
    if (!upscaleWarned) { upscaleWarned = true; log(`AI upscale skipped (${error.message}); sheet frames are saved at their normal size.`); }
    return null;
  }
}
function manualSheetFallback(parent) {
  const ids = parent.manualSheetIds || [];
  log(`${parent.id}: storyboard sheet did not work (${parent.detail || 'failed'}); its ${ids.length} prompts run as single images.`);
  for (const id of ids) {
    const m = queue.find(x => x.id === id);
    if (m) Object.assign(m, {status: 'pending', retryAt: null, groupParent: null, sheetParent: null, sheetFallback: true, attempts: 0, technicalFailures: 0, chatgptFlagAttempts: 0, chatgptErrorAttempts: 0, repairCount: 0, detail: 'single image (storyboard sheet did not work)'});
  }
  delete parent.chatgptResult;
  Object.assign(parent, {manualSheetIds: null, groupMemberIds: null, generationText: parent.text});
}
async function saveManualSheet(parent, buf, ext, platformName) {
  const S = await import('./lib/storyboard-sheets.mjs'), bitmap = await createImageBitmap(new Blob([buf]));
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = canvas.getContext('2d', {willReadFrequently: true});
  ctx.drawImage(bitmap, 0, 0);
  const grid = S.findGrid(ctx.getImageData(0, 0, bitmap.width, bitmap.height));
  if (!grid.ok) throw Object.assign(Error(`Storyboard sheet not usable (${grid.reason})`), {sheetUnusable: true});
  const members = parent.manualSheetIds.map(id => queue.find(x => x.id === id));
   
  const sheetSaved = await saveOutput({...parent, manualSheetIds: null, outputSuffix: '_storyboard_sheet'}, buf, ext, platformName).catch(error => { log(`${parent.id}: the whole sheet could not be saved (${error.message}).`); return null; });
  const frames = grid.boxes.map(box => { const frame = new OffscreenCanvas(box.w, box.h); frame.getContext('2d').drawImage(bitmap, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h); return frame; });
  const where = `prompts ${members.filter(Boolean).map(m => m.index).join(', ')}`;
  const saveFrame = async (i, blob, upscaled) => {
    const member = members[i];
    if (!member) return null;
    const saved = await saveOutput({...member, manualSheetIds: null}, await blob.arrayBuffer(), 'png', platformName);
    Object.assign(member, {outputName: saved.name, detail: `saved ${saved.name} → ${saved.where} (${i ? `from storyboard sheet with prompt ${parent.index}` : 'storyboard sheet frame'}${upscaled ? ', AI-upscaled' : ''})`});
    if (i) Object.assign(member, {status: 'done', progressPercent: 100, groupParent: null, retryAt: null});
    return saved;
  };
  if (!sheetUpscaleWanted(frames[0])) {
    let first = null;
    for (const [i, frame] of frames.entries()) { const saved = await saveFrame(i, await frame.convertToBlob({type: 'image/png'}), false); if (i === 0) first = saved; }
    log(`${parent.id}: storyboard sheet cut into ${frames.length} frames (${frames[0].width}x${frames[0].height}) for ${where}.`);
    return first;
  }
   
   
  for (const m of members.slice(1)) if (m) Object.assign(m, {groupParent: null, detail: `AI upscaling this frame… (storyboard sheet with prompt ${parent.index})`});
  log(`${parent.id}: storyboard sheet cut into ${frames.length} frames (${frames[0].width}x${frames[0].height}) for ${where}; AI upscale runs in the background.`);
  const job = sheetUpscaleChain.then(async () => {
    let upscaled = 0, seconds = 0;
    const each = [];
    for (const [i, frame] of frames.entries()) {
      const member = members[i];
      try {
        const up = await upscaleSheetFrame(frame, {type: 'image/png'});
        if (up) { upscaled++; seconds += up.seconds; each.push(up.seconds.toFixed(1)); }
        await saveFrame(i, up?.blob || await frame.convertToBlob({type: 'image/png'}), !!up);
      } catch (error) {
        if (member) Object.assign(member, {status: 'error', groupParent: null, retryAt: null, detail: `storyboard frame could not be saved: ${error.message}`});
        log(`${member?.id || parent.id}: storyboard frame could not be saved (${error.message}).`);
      }
      if (typeof renderQueue === 'function') renderQueue();
      if (typeof schedulePersist === 'function') schedulePersist();
    }
     
     
    if (upscaled) {
      const gpu = upscaleGpuLogged ? '' : (upscaleGpuLogged = true, (await import('./lib/upscale.mjs')).graphicsName());
      log(`${parent.id}: AI-upscaled ${upscaled} frame(s) to ${frames[0].width * 2}x${frames[0].height * 2} in ${Math.round(seconds)} s (${each.join(' + ')} s${upscaleEngineStarted ? '' : '; the first includes the engine start'}${gpu ? '; graphics: ' + gpu : ''}) and saved them for ${where}.`);
      upscaleEngineStarted = true;
    }
  });
  sheetUpscaleChain = job.catch(() => {});
  sheetUpscaleJobs.add(job); job.finally(() => sheetUpscaleJobs.delete(job)).catch(() => {});
  return sheetSaved || {name: `${parent.id} storyboard sheet`, where: 'frames are being saved'};
}

function stopQueue() {
  globalThis.window?.manualAccountSwitch?.cancelPending?.();
  globalThis.window?.geminiAccountSwitch?.cancelPending?.();
  globalThis.window?.vidsAccountSwitch?.cancelPending?.();
  if (!running) return;
  stopRequested = true;
  if (typeof renderQueue === 'function') renderQueue();
  queueStopReason = 'Stopped by user';
  setRunState('stopping\u2026', 'status-warn');
  log('Stop requested; finishing cancellations.');
}

 
function switchTab(panelId, btn) {
  for (const id of ['controlTabPanel', 'builderTabPanel', 'settingsTabPanel', 'repairTabPanel', 'logsTabPanel']) {
    $(id)?.classList.toggle('hidden', id !== panelId);
  }
  document.querySelectorAll('.top-tab').forEach((tab) => tab.setAttribute('aria-selected', String(tab === btn)));
   
  window.scrollTo({top: 0, left: 0, behavior: 'instant'});
}

function wireUi() {
   
  const platformOptions = Array.from($('platformTabs').querySelectorAll('[data-platform]'));
  const pickPlatform = (button) => {
    if (running || !button) return;
    if ($('platformSelect').value !== button.dataset.platform) {
      $('platformSelect').value = button.dataset.platform;
      $('platformSelect').dispatchEvent(new Event('change'));
    }
    button.focus();
  };
  platformOptions.forEach(button => button.addEventListener('click', () => {
    if (button.dataset.platform === 'vids' && $('platformSelect').value === 'vids') {
      openVidsEngine().catch(reportVidsConnectionError);
    }
    pickPlatform(button);
  }));
  $('platformTabs').addEventListener('keydown', event => {
    const keys = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1};
    if (!(event.key in keys) && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const index = Math.max(0, platformOptions.indexOf(document.activeElement));
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? platformOptions.length - 1 : (index + keys[event.key] + platformOptions.length) % platformOptions.length;
    pickPlatform(platformOptions[next]);
  });
  $('platformSelect').addEventListener('change',()=>{
    if(running)return;
    if(typeof stopBackgroundMode==='function')stopBackgroundMode('');
    settings.platform=$('platformSelect').value;
    if(settings.platform==='chatgpt'&&!['text-to-image','image-to-image'].includes(settings.mode))settings.mode='text-to-image';
    if(settings.platform==='gemini'&&!GEMINI_PANEL_MODES.includes(settings.mode))settings.mode='text-to-video';
    if(settings.platform==='grok'&&!GROK_PANEL_MODES.includes(settings.mode))settings.mode='text-to-video';
    if(settings.platform==='vids'){
      if(!VIDS_PANEL_MODES.includes(settings.mode))settings.mode='text-to-video';
      openVidsEngine().catch(reportVidsConnectionError);
    }
    if(settings.platform==='oxlabs'){
      if(!oxlabsModesFor(settings).includes(settings.mode))settings.mode='text-to-video';
      settings.chainLastFrame=false;
      if(typeof refreshOxlabsStatus==='function')refreshOxlabsStatus(true).catch(()=>{});
    }
    if(settings.platform==='happywan'){
      const hwModes = typeof HAPPYWAN_PANEL_MODES !== 'undefined' ? HAPPYWAN_PANEL_MODES : ['text-to-video', 'frame-to-video', 'ingredients-to-video'];
      if(!hwModes.includes(settings.mode))settings.mode='text-to-video';
      settings.chainLastFrame=false;
      if(typeof refreshHappyWanStatus==='function')refreshHappyWanStatus(true).catch(()=>{});
    }
    if(settings.platform==='higgsfield'){if(!HIGGS_PANEL_MODES.includes(settings.mode))settings.mode='text-to-video';settings.concurrentPrompts=1;settings.chainLastFrame=false;if(typeof ensureHiggsAccess==='function')ensureHiggsAccess().then(ok=>{if(!ok)log('Higgsfield access was not granted. Select Higgsfield again before starting.');else higgsOpenPage().catch(e=>log('Higgsfield page: '+e.message));}).catch(e=>log('Higgsfield permission: '+e.message));}
    if(settings.platform==='muse'){if(!MUSE_PANEL_MODES.includes(settings.mode))settings.mode='text-to-image';settings.concurrentPrompts=1;settings.chainLastFrame=false;if(typeof ensureMuseAccess==='function')ensureMuseAccess().then(ok=>{if(!ok)log('Muse access was not granted. Select Muse again before starting.');else museOpenPage().catch(e=>log('Muse page: '+e.message));}).catch(e=>log('Muse permission: '+e.message));}
    if(settings.platform==='grok'&&typeof ensureGrokAccess==='function')ensureGrokAccess().then(ok=>{if(!ok)log('Grok access was not granted. Pick Grok again and allow the permission before starting.');});
    renderMode();renderPromptModes();persistState().catch(()=>{});
  });
  $('promptCardsDisclosure').addEventListener('toggle',()=>{promptPage=0;renderPromptModes();});
  for (const kind of ['prompt','queue']) {
    for (const [direction,delta] of [['Prev',-1],['Next',1]]) $(kind+direction).addEventListener('click',()=>{
      if(kind==='prompt'){promptPage+=delta;renderPromptModes();}else{queuePage+=delta;renderQueue();}
    });
  }
  $('queueFilter').addEventListener('change',()=>{queuePage=0;renderQueue();});
  $('controlTabBtn').addEventListener('click', (e) => switchTab('controlTabPanel', e.currentTarget));
  $('settingsTabBtn').addEventListener('click', (e) => switchTab('settingsTabPanel', e.currentTarget));
  $('repairTabBtn').addEventListener('click', (e) => switchTab('repairTabPanel', e.currentTarget));
  $('logsTabBtn').addEventListener('click', (e) => switchTab('logsTabPanel', e.currentTarget));

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (running) return;
      settings.mode = btn.dataset.mode;
      renderMode();
       
      if (settings.platform === 'higgsfield' && typeof higgsOpenPage === 'function') higgsOpenPage().catch((e) => log('Higgsfield page: ' + e.message));
      if (settings.platform === 'muse' && typeof museOpenPage === 'function') museOpenPage().catch((e) => log('Muse page: ' + e.message));
       
      renderImages();
       
       
      persistState().catch(() => {});
    });
  });
  for (const id of ['concurrentPrompts', 'imageProcessing', 'flowOutputCount', 'flowParallel', 'downloadSubfolder', 'flowDurationSeconds', 'flowModel', 'flowImageModel', 'flowImageShape', 'flowImageResolution', 'flowImageThinking', 'autoMatchIngredientImages', 'imageDownload', 'renameOutputs', 'referenceImageNames', 'videoResolution', 'grokImageQuality', 'grokFramePosition', 'grokIntermediateSeconds', 'geminiModel', 'geminiThinking', 'manualSheets', 'sheetUpscale']) {
    $(id).addEventListener('change', () => {
      if (running) { if(id === 'flowParallel') $('flowParallel').checked = settings.flowParallel > 1; if (id === 'manualSheets') $('manualSheets').checked = !!settings.manualSheets; return; }
      collectSettingsFromForm();
      renderMode();
      renderImages();
      schedulePersist();
    });
  }
  for (const id of ['museDuration', 'vidsVideoModel', 'vidsAspectRatio', 'vidsResolution', 'vidsDurationSeconds', 'oxlabsAspectRatio', 'oxlabsResolution', 'oxlabsParallel', 'happywanTier', 'happywanAspectRatio', 'happywanResolution', 'happywanDuration', 'happywanParallel', 'happywanAudio']) {
    $(id)?.addEventListener('change', () => {
      if (running) return;
      collectSettingsFromForm();
      schedulePersist();
    });
  }
  for (const [quickId, mainId, prop] of [
    ['happywanTierQuick', 'happywanTier', 'happywanTier'],
    ['happywanResolutionQuick', 'happywanResolution', 'happywanResolution'],
    ['happywanDurationQuick', 'happywanDuration', 'happywanDuration'],
    ['happywanParallelQuick', 'happywanParallel', 'happywanParallel']
  ]) {
    $(quickId)?.addEventListener('change', () => {
      if (running) { $(quickId).value = String(settings[prop] ?? ''); return; }
      if ($(mainId)) $(mainId).value = $(quickId).value;
      collectSettingsFromForm();
      schedulePersist();
    });
  }
  $('happywanAudioQuick')?.addEventListener('change', () => {
    if (running) { $('happywanAudioQuick').checked = settings.happywanAudio !== false; return; }
    if ($('happywanAudio')) $('happywanAudio').checked = $('happywanAudioQuick').checked;
    collectSettingsFromForm();
    schedulePersist();
  });
  $('flowApiImages')?.addEventListener('change', () => {
    if (running) { $('flowApiImages').checked = settings.flowApiImages === true; return; }
    collectSettingsFromForm(); schedulePersist();
  });
  for (const id of ['oxlabsVideoModel','oxlabsHappywanDuration','oxlabsHappywanResolution']) {
    for (const suffix of ['', 'Quick']) {
      $(id+suffix)?.addEventListener('change', () => {
        if (running) { $(id+suffix).value = String(settings[id]); return; }
        $(id).value = $(id+suffix).value;
        collectSettingsFromForm();
        renderMode();
        schedulePersist();
      });
    }
  }
  $('higgsVideoQualityQuick')?.addEventListener('change', () => {
    if (!running) { $('higgsVideoQuality').value = $('higgsVideoQualityQuick').value; collectSettingsFromForm(); schedulePersist(); }
    syncHiggsQuality();
  });
   
  for (const k of ['higgsVideoModel', 'higgsImageModel']) $(k + 'Quick')?.addEventListener('change', () => {
    if (running) { $(k + 'Quick').value = settings[k] || ''; return; }
    $(k).value = $(k + 'Quick').value;
    collectSettingsFromForm(); schedulePersist();
    if (settings[k] && typeof higgsOpenPage === 'function') higgsOpenPage().catch((e) => log('Higgsfield page: ' + e.message));
  });
  $('oxlabsParallelQuick')?.addEventListener('change', () => {
    if (running) { $('oxlabsParallelQuick').value = String(settings.oxlabsParallel ?? 0); return; }
    if ($('oxlabsParallel')) $('oxlabsParallel').value = $('oxlabsParallelQuick').value;
    collectSettingsFromForm();
    schedulePersist();
  });
  $('oxlabsResolutionQuick')?.addEventListener('change', () => {
    if (running) { $('oxlabsResolutionQuick').value = settings.oxlabsResolution || '720p'; return; }
    if ($('oxlabsResolution')) $('oxlabsResolution').value = $('oxlabsResolutionQuick').value;
    collectSettingsFromForm();
    schedulePersist();
  });
   
  $('miniProgress')?.addEventListener('change', () => {
    settings.miniProgress = $('miniProgress').checked;
    if (!settings.miniProgress && typeof hideMiniProgress === 'function') hideMiniProgress();
    schedulePersist();
  });
   
  $('videoGenerationResolution').addEventListener('change', () => {
    if (running) return;
    collectSettingsFromForm(); renderMode(); schedulePersist();
  });
  for (const id of ['delayMin', 'delayMax']) {
    $(id).addEventListener('change', () => {
      if (running) return;
      collectSettingsFromForm();
      $('delayMin').value = String(settings.delayMinSeconds);
      $('delayMax').value = String(settings.delayMaxSeconds);
      schedulePersist();
    });
  }
  $('promptText').addEventListener('input', () => {
    sheetPrompts = [];
    applyPromptsToQueue(null, true);
  });
  $('applyPromptsBtn').addEventListener('click', () => applyPromptsToQueue(null));
  $('uploadTxtBtn').addEventListener('click', () => $('txtFileInput').click());
  $('uploadSheetBtn').addEventListener('click', () => $('sheetFileInput').click());
  $('txtFileInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (file) await importTxtFile(file);
    e.target.value = '';
  });
  $('sheetFileInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (file) await importSheetFile(file);
    e.target.value = '';
  });

  const dz = $('dropzone');
  const fileInput = $('imageFileInput');
  dz.addEventListener('click', () => fileInput.click());
  dz.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  for (const type of ['dragenter', 'dragover']) {
    dz.addEventListener(type, (e) => { e.preventDefault(); dz.classList.add('drag'); });
  }
  for (const type of ['dragleave', 'drop']) {
    dz.addEventListener(type, (e) => { e.preventDefault(); dz.classList.remove('drag'); });
  }
  dz.addEventListener('drop', async (e) => {
    const files = Array.from(e.dataTransfer?.files || []).filter((f) => f.type.startsWith('image/'));
    if (files.length) await addImageFiles(files);
  });
  fileInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length) await addImageFiles(files);
    e.target.value = '';
  });
  $('clearImagesBtn').addEventListener('click', () => {
    if (running) return;
    images = [];
    chainedFrame = null;
    renderImages();
    schedulePersist();
    log('Cleared the image library.');
  });
  $('imageOrder').addEventListener('change',()=>{
    if(running)return;
    settings.imageOrder=$('imageOrder').value;renderImages();schedulePersist();
  });

  $('startBtn').addEventListener('click', () => startQueue());
  $('stopBtn').addEventListener('click', stopQueue);
  $('retryErrorsBtn').addEventListener('click', () => {
    let reset = 0;
    for (const item of queue) {
      if (item.vidsRejected) continue;
      if ((item.status === 'error' || item.status === 'skipped') && !item.groupParent) {
        requeueItem(item);
        reset += 1;
      }
    }
    log(`Requeued ${reset} prompt(s).`);
    renderQueue();
    schedulePersist();
  });

  $('saveSettingsBtn').addEventListener('click', () => {
    if (running) return;
    collectSettingsFromForm();
    loadSettingsIntoForm();
    schedulePersist();
    $('saveStatus').textContent = 'saved';
    setTimeout(() => { $('saveStatus').textContent = ''; }, 2000);
    log('Settings saved.');
  });
  $('resetSettingsBtn').addEventListener('click', () => {
    if (running) return;
    settings = { ...DEFAULT_SETTINGS };
    loadSettingsIntoForm();
    schedulePersist();
    log('Settings reset to defaults.');
  });

  $('copyLogBtn').addEventListener('click', async () => {
    await navigator.clipboard.writeText(logs.join('\n')).catch(() => {});
  });
  $('exportLogBtn').addEventListener('click', () => {
    const blob = new Blob([logs.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    chrome.downloads.download({ url, filename: `${downloadFolder()}/debug-log.txt`, saveAs: true }).catch(() => {});
    setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
  });
  $('clearLogBtn').addEventListener('click', () => {
    logs = [];
    renderLogs();
    schedulePersist();
  });
}

 
const PHONE_PANEL_CHANNEL = '0xflow-phone-panel';
let phonePanelSwitching = false;

function hasPanelDraft() {
  return Boolean(queue.length || images.length || sheetPrompts.length || outputDir || $('promptText').value.trim());
}

function phonePanelBusy() {
  return running || activeRuns.size > 0 || globalThis.MobileFlowPilot?.isActive?.()
    || globalThis.OxMotion?.busy || (typeof projectImportBusy !== 'undefined' && projectImportBusy)
    || (typeof vidsStarting !== 'undefined' && vidsStarting);
}

function receivePhonePanelDraft(tabId) {
  if (typeof BroadcastChannel !== 'function') return;
  const channel = new BroadcastChannel(PHONE_PANEL_CHANNEL);
  channel.onmessage = ({data}) => {
    if (data?.tabId !== tabId) return;
    const reply = kind => channel.postMessage({id: data.id, kind});
    if (data.kind === 'offer') { reply('ready'); return; }
    if (data.kind !== 'draft') return;
    if (phonePanelBusy() || hasPanelDraft()) { reply('busy'); return; }
    const draft = data.draft;
    ({queue, images, sheetPrompts, logs, outputDir, outputDirName, chainedFrame} = draft);
    $('promptText').value = draft.text;
    $('promptCount').textContent = queue.length + ' loaded';
    renderImages(); renderLogs(); renderQueue();
    reply('received');
  };
  window.addEventListener('pagehide', () => channel.close(), {once: true});
}

function sendPhonePanelDraft(tabId, draft) {
  return new Promise((resolve, reject) => {
    const channel = new BroadcastChannel(PHONE_PANEL_CHANNEL), id = crypto.randomUUID();
    const offer = () => channel.postMessage({id, tabId, kind: 'offer'});
    const poll = setInterval(offer, 150);
    const deadline = setTimeout(() => complete(Error('Full screen did not receive this draft. Try again.')), 10000);
    function complete(error) {
      clearInterval(poll); clearTimeout(deadline); channel.close();
      if (error) reject(error); else resolve();
    }
    let sent = false;
    channel.onmessage = ({data}) => {
      if (data?.id !== id) return;
      if (data.kind === 'ready' && !sent) {
        sent = true;
        clearInterval(poll);
        try { channel.postMessage({id, tabId, kind: 'draft', draft}); }
        catch { complete(Error('This draft could not be moved to full screen.')); }
      } else if (data.kind === 'received') complete();
      else if (data.kind === 'busy') complete(Error('The full-screen tab already has a draft or a running queue.'));
    };
    offer();
  });
}

async function wirePhoneFullscreen() {
  const button = $('headerFullScreenBtn');
  if (!button || !mobileOverlayDevice()) return;
   
   
   
  const tab = await currentRealTab();
  if (tab) { receivePhonePanelDraft(tab.id); return; }

  button.hidden = false;
  button.addEventListener('click', async () => {
    if (phonePanelSwitching) return;
    phonePanelSwitching = true;
    button.disabled = true;
    let moved = false, opened;
    const report = message => {
      $('controlTabBtn')?.click();
      $('applyStatus').textContent = message;
    };
    try {
      const {facelessFactory} = await chrome.storage.local.get('facelessFactory');
      if (phonePanelBusy() || facelessFactory?.status === 'running') {
        report('Finish or stop the current run before opening full screen.');
        return;
      }
      const draft = hasPanelDraft() ? {queue, images, sheetPrompts, logs, outputDir, outputDirName, chainedFrame, text: $('promptText').value} : null;
      if (draft && typeof BroadcastChannel !== 'function') throw Error('This browser could not move the draft to full screen.');
      document.body.inert = true;
      await persistState();
      let sourceWindow;
      try { sourceWindow = await chrome.windows?.getCurrent?.(); } catch {}
      opened = await chrome.runtime.sendMessage({type: 'studio-open-panel-tab', active: !draft});
      if (!opened?.ok || opened.mode !== 'tab' || opened.tabId == null) throw Error('Full screen could not open. Try again.');
      if (draft) {
        await sendPhonePanelDraft(opened.tabId, draft);
        await chrome.tabs.update(opened.tabId, {active: true});
      }
      moved = true;
      if (sourceWindow?.id != null) {
        try { chrome.sidePanel?.close?.({windowId: sourceWindow.id})?.catch?.(() => {}); } catch {}
      }
      window.close();
    } catch (error) {
      if (opened?.created && !moved) await chrome.tabs.remove(opened.tabId).catch(() => {});
      report(error.message || 'Full screen could not open. Try again.');
    } finally {
      if (!moved) { phonePanelSwitching = false; button.disabled = false; document.body.inert = false; }
    }
  });
}

 
function resetPanelSession() {
  stopRequested = true; runToken++; running = false;
  quotaStop = false; quotaSolo = false;
  images = []; queue = []; sheetPrompts = []; logs = []; chainedFrame = null;
  activeRuns.clear(); slotTabs.clear(); outputDir = null; outputDirName = '';
  preloadedProjectImages.clear(); if (typeof flowSavedImages !== 'undefined') flowSavedImages.clear();
  promptPage = 0; queuePage = 0;
  if ($('queueFilter')) $('queueFilter').value = 'all';
  $('promptText').value = ''; $('promptCount').textContent = '0 loaded';
  if ($('projectImportStatus')) $('projectImportStatus').textContent = 'Load scene prompts and their reference images together.';
  if(typeof clearDramaImport==='function')clearDramaImport();
  document.querySelectorAll('input[type="file"]').forEach(input => { input.value = ''; });
  $('applyStatus').textContent = '';
  setRunState('idle', 'status-warn');
  loadSettingsIntoForm(); renderQueue(); renderLogs();
  persistState().catch(()=>{});
}

(async function init() {
   
  try { chrome.downloads?.setUiOptions?.({enabled: true})?.catch?.(() => {}); } catch {}
  const versionLabel = document.getElementById('versionLabel');
  if (versionLabel) versionLabel.textContent = `v${APP_VERSION}`;
  const versionBadge = document.getElementById('versionBadge');
  if (versionBadge) versionBadge.textContent = `v${APP_VERSION}`;
  await loadPersisted();
  storyFolders=await import('./lib/story-folder.mjs');
  wireUi();
  loadSettingsIntoForm();
  renderLogs();
  renderQueue();
  setRunState('idle', 'status-warn');
  $('promptCount').textContent = `${queue.length} loaded`;
  await wirePhoneFullscreen();
  await cleanupOrphanTabs().catch(() => {});
  await beatPanelHeartbeat().catch(() => {});
  setInterval(() => { beatPanelHeartbeat().catch(() => {}); }, PANEL_HEARTBEAT_MS);
  log(`0xtnp Flow Studio v${APP_VERSION} ready. Mode: ${MODES[settings.mode].label}.`);
  chrome.sidePanel?.onClosed?.addListener(async info => {
    if (phonePanelSwitching || await currentRealTab()) return;
    const window = await chrome.windows.getCurrent();
    if (info.windowId === window.id) resetPanelSession();
  });
})();

















































 
let studioDeferredSettings=null;
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area!=='local'||!changes.faState?.newValue?.settings)return;
 const incoming=changes.faState.newValue.settings;
 const patch={};for(const key of ['imageDownload','videoResolution','downloadSubfolder'])if(incoming[key]!==undefined&&incoming[key]!==settings[key])patch[key]=incoming[key];
 if(!Object.keys(patch).length)return;
 if(running){studioDeferredSettings={...(studioDeferredSettings||{}),...patch};return}
 Object.assign(settings,patch);loadSettingsIntoForm();
});
setInterval(()=>{if(studioDeferredSettings&&!running){Object.assign(settings,studioDeferredSettings);studioDeferredSettings=null;loadSettingsIntoForm();schedulePersist();}},1000);

 
function pg_firstProjectAccess() {
  const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';};
  const signedOut=Array.from(document.querySelectorAll('a,button')).some(e=>visible(e)&&/^(sign in|log in)$/i.test((e.innerText||e.textContent||'').trim()));
  const composer=Array.from(document.querySelectorAll('textarea,[contenteditable="true"],[role="textbox"]')).some(e=>visible(e)&&!e.disabled&&e.getAttribute('aria-disabled')!=='true');
  return {ready:!signedOut&&composer};
}
window.FirstProjectFlow={
  async check(){
    const tabs=await chrome.tabs.query({currentWindow:true});
    const flow=tabs.filter(t=>/^https:\/\/(?:labs\.google|flow\.google(?:\.com)?)\//i.test(t.url||''));
     
    const projects=flow.filter(t=>FLOW_PROJECT_URL_RE.test(t.url||''));
    const tab=projects.find(t=>t.url===settings.flowProjectUrl)||projects.find(t=>t.active)||(projects.length===1?projects[0]:null);
    if(!tab)return {ready:false,reason:flow.length?'Open your Flow project, then check again.':'Open Flow and sign in, then check again.'};
    try{const result=await exec(tab.id,pg_firstProjectAccess,[]);return {ready:result?.ready===true,reason:'Open your Flow project, sign in if needed, then check again.',tabId:tab.id};}
    catch{return {ready:false,reason:'Flow access could not be confirmed. Open your project, then check again.',tabId:tab.id};}
  },
  async open(){await chrome.tabs.create({url:DEFAULT_SETTINGS.flowProjectUrl,active:true});}
};

 
async function applyMcpImages(pictures, replace) {
  if (replace) images.splice(0);
  for (const picture of pictures) {
    const index = images.findIndex(image => image.name.toLowerCase() === picture.name.toLowerCase());
    if (index < 0) images.push(picture);
    else images[index] = picture;
  }
  renderImages();
  await persistState();
  log('AI assistant added ' + pictures.length + ' picture(s) to the Images card.');
  window.flowBuddy?.event('images-added', {added: pictures.length, total: images.length});
}
