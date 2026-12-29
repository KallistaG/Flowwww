 
(function (root) {
  'use strict';

  const FAL_QUEUE_BASE = 'https://queue.fal.run';
  const FAL_API_BASE = 'https://api.fal.ai';
  const FAL_STORAGE_INITIATE_URL = 'https://rest.alpha.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3';
  const FAL_AUTH_HOSTS = new Set(['queue.fal.run', 'fal.run', 'api.fal.ai', 'rest.alpha.fal.ai']);
  const FAL_ORIGINS = [
    'https://queue.fal.run/*',
    'https://api.fal.ai/*',
    'https://rest.alpha.fal.ai/*',
    'https://*.fal.media/*',
    'https://fal.media/*'
  ];
  const STORAGE_KEY = 'happywanFalConfig';
  const HAPPYWAN_MODES = ['text-to-video', 'frame-to-video', 'ingredients-to-video'];
  const HAPPYWAN_TIERS = ['standard', 'prime'];
  const HAPPYWAN_RESOLUTIONS = ['480p', '720p', '1080p'];
  const HAPPYWAN_ASPECTS = ['portrait', 'landscape', 'square', 'adaptive', '4:3', '3:4', '21:9'];
  const MAX_REFERENCE_IMAGES = 50;
  const MIN_DURATION_SECONDS = 2;
  const MAX_DURATION_SECONDS = 45;
  const MAX_PARALLEL = 5;

  const happywanConfig = {provider:'openfield',openfield:'',fal:'',get apiKey(){return this[this.provider];}};
  const OPEN_BASE = 'https://www.myopenfield.com';
  const OPEN_FIELD_ORIGINS = [OPEN_BASE + '/*'];
  const isOpen = () => happywanConfig.provider === 'openfield';
  const providerName = () => isOpen() ? 'OPENF' : 'fal.ai';
  const validKey = key => isOpen() ? !!key && !/\s/.test(key) : isPlausibleFalKey(key);
  const taskId = /^[a-zA-Z0-9_-]{1,160}$/;
  const timeout = ms => typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined;
  function safeMessage(message, key) {
    return String(message || '').split(key || '\u0000').join('[redacted]')
      .replace(/https?:\/\/\S+/gi,'[link]').replace(/\s+/g,' ').trim().slice(0,240);
  }

   
  async function openField(action, {apiKey, id, payload, fetchImpl=globalThis.fetch}) {
    if (!['models','submit','poll','content'].includes(action)) throw Error('Unknown OPENF action.');
    const byId = action === 'poll' || action === 'content';
    if (byId && (typeof id !== 'string' || !taskId.test(id))) throw Error('Invalid OPENF task ID.');
    const path = action === 'models' ? '/models' : '/videos' + (byId ? '/' + id : '') + (action === 'content' ? '/content' : '');
    const init = {method:'GET', headers:{Authorization:'Bearer '+apiKey}, redirect:'error',
      credentials:'omit', cache:'no-store', signal:timeout(action==='content'?180000:45000)};
    if (action === 'submit') {
      init.method='POST';
      init.headers['Content-Type']='application/json';
      init.body=JSON.stringify(payload);
    }
    const res = await fetchImpl(OPEN_BASE+'/v1'+path,init);
    if (action==='content' && res.ok) return {ok:true,status:res.status,bytes:await res.arrayBuffer()};
    const raw=await res.text().catch(()=>'');
    let data={},plain='';
    try { data=JSON.parse(raw) || {}; } catch { if (!/^\s*</.test(raw)) plain=raw; }
     
    const reason=[data.error?.message,data.error,data.message,data.code,plain]
      .find(v=>typeof v==='string' && v.trim());
    const said=safeMessage(reason,apiKey);
    const error=said?(res.ok || data.error?.message?said:said+' (OPENF, HTTP '+res.status+')'):'OPENF request failed (HTTP '+res.status+').';
    if (action==='models') {
      const ok=res.ok && Array.isArray(data?.data) && data.data.some(m=>m?.id==='happywan');
      return {ok,error:ok?'':res.ok?'HappyWan is unavailable for this key.':error};
    }
    return {ok:res.ok,status:res.status,error,data:{request_id:data?.id,status:data?.status,
      progress:data?.progress,error:data?.error ? error : undefined}};
  }

  function openPayload(input,tier) {
    const seconds=Number(input.duration);
    if (!Number.isInteger(seconds) || seconds<2 || seconds>45) throw Error('Choose 2–45 whole seconds.');
    const refs=[input.start_image_url,input.end_image_url,...(input.reference_image_urls || [])].filter(Boolean);
    if (!refs.every(isSafeHttpsUrl)) throw Error('OPENF requires HTTPS reference images.');
    return {model:tier==='prime'?'happywan-prime':'happywan',prompt:input.prompt,
      seconds,resolution:input.resolution,ratio:input.aspect_ratio,generate_audio:input.audio,reference_images:refs};
  }

  let referenceRun;
  async function openReference({image,token}) {
    const raw=image?.dataUrl || image?.url;
    if (isSafeHttpsUrl(raw)) return raw;
    const parsed=parseDataUrl(raw);
    if (!parsed || !/^image\/(png|jpeg|webp)$/.test(parsed.contentType) || parsed.bytes.length>8*1024*1024)
      throw Error('Use a PNG, JPEG or WebP reference up to 8 MB.');
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',parsed.bytes))).join('.');
    if (referenceRun?.token!==token) referenceRun={token,cache:new Map()};
    const cache=referenceRun.cache;
    if (!cache.has(hash)) {
       
      const upload=async()=>{
        const {remoteRepairToken}=await chrome.storage.local.get('remoteRepairToken');
        if (!remoteRepairToken) throw Error('Sign in to 0xFlow to upload references.');
        const res=await fetch(CLOUD_REPAIR_URL+'/happywan/refs',{method:'POST',redirect:'error',credentials:'omit',
          headers:{Authorization:'Bearer '+remoteRepairToken,'Content-Type':parsed.contentType},
          body:parsed.bytes,signal:timeout(60000)});
        if (res.status===429 || res.status===507) {
          const reason=await res.json().catch(()=>null);
          throw Error(safeMessage(reason?.error,remoteRepairToken) || 'Reference uploads are temporarily limited. Retry later.');
        }
        if (!res.ok) throw Error('Reference upload failed (HTTP '+res.status+'). Check 0xFlow sign-in and image size.');
        const {url}=await res.json();
        const prefix=CLOUD_REPAIR_URL+'/happywan/refs/';
        if (!url?.startsWith(prefix) || !/^[a-f0-9]{32}\.(png|jpg|webp)$/.test(url.slice(prefix.length)))
          throw Error('Invalid reference link from 0xFlow.');
        return url;
      };
      cache.set(hash,upload().catch(err=>{cache.delete(hash);throw err;}));
    }
    return cache.get(hash);
  }

  function confirmRun(items, config) {
    const fresh=items.filter(i=>i.status==='pending' && !i.groupParent && !i.happywanRequest);
    if (!fresh.length) return true;
    const seconds=fresh.map(i=>resolveDurationForItem(i,config));
    const total=seconds.reduce((a,b)=>a+b,0);
    const count=seconds.every(n=>n===seconds[0])?fresh.length+' clips × '+seconds[0]+'s':fresh.length+' clips ('+total+'s total)';
    const notice=isOpen() && config.mode!=='text-to-video'?'\nReference images will be accessible to anyone with their links for 24 hours.':'';
    return confirm(providerName()+' · '+config.happywanResolution+' · '+config.happywanTier+'\n'+count+
      '\nThis run is paid from your '+providerName()+' account.'+notice+'\nStart generation?');
  }
  let happywanLoaded = false;
  let happywanKeyVerified = null;  
  const uploadedMediaCache = new Map();  

  function normalizeTier(tier) {
    return String(tier || '').toLowerCase() === 'prime' ? 'prime' : 'standard';
  }

  function normalizeResolution(resolution) {
    const raw = String(resolution || '').toLowerCase().trim();
    if (raw === '480p' || raw === '480') return '480p';
    if (raw === '1080p' || raw === '1080') return '1080p';
    return '720p';
  }

  function mapAspectToApi(aspectRatio) {
    const raw = String(aspectRatio || '').trim().toLowerCase();
    if (raw === 'landscape' || raw === '16:9') return '16:9';
    if (raw === 'square' || raw === '1:1') return '1:1';
    if (raw === 'adaptive') return 'adaptive';
    if (raw === '4:3' || raw === '3:4' || raw === '21:9') return raw;
    return '9:16';
  }

  function normalizeDuration(value, allowAuto = true) {
    if (value === null || value === undefined || value === '') return allowAuto ? 0 : 10;
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return allowAuto ? 0 : 10;
    if (allowAuto && n === 0) return 0;
    return Math.min(MAX_DURATION_SECONDS, Math.max(MIN_DURATION_SECONDS, n));
  }

  function resolveDurationForItem(item, s = {}) {
    if (/^(?:[2-9]|[1-3]\d|4[0-5])s$/.test(item?.videoMode)) return parseInt(item.videoMode,10);
    if (item?.builderSceneId && item?.builderDurationSeconds != null) {
      const sceneDur = Math.round(Number(item.builderDurationSeconds));
      if (Number.isFinite(sceneDur) && sceneDur >= MIN_DURATION_SECONDS && sceneDur <= MAX_DURATION_SECONDS) {
        return sceneDur;
      }
    }
    return normalizeDuration(s?.happywanDuration ?? 10, false);
  }

  function resolveConcurrency(requested) {
    const n = Math.round(Number(requested) || 2);
    return Math.max(1, Math.min(MAX_PARALLEL, n));
  }

  function resolveEndpointId(mode, tier = 'standard') {
    const t = normalizeTier(tier);
    const prefix = t === 'prime' ? 'alibaba/happy-wan/prime' : 'alibaba/happy-wan';
    if (mode === 'frame-to-video') return `${prefix}/image-to-video`;
    if (mode === 'ingredients-to-video') return `${prefix}/reference-to-video`;
    return `${prefix}/text-to-video`;
  }

  function isAllowedFalAuthUrl(rawUrl) {
    try {
      const u = new URL(String(rawUrl || ''));
      return u.protocol === 'https:' && FAL_AUTH_HOSTS.has(u.hostname);
    } catch {
      return false;
    }
  }

  function isSafeHttpsUrl(rawUrl) {
    try {
      const u = new URL(String(rawUrl || ''));
      return u.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function normalizeFalKey(raw) {
    let key = String(raw || '').trim();
    if (/^Key\s+/i.test(key)) key = key.replace(/^Key\s+/i, '').trim();
    if (/^Bearer\s+/i.test(key)) key = key.replace(/^Bearer\s+/i, '').trim();
    return key;
  }

  function isPlausibleFalKey(raw) {
    const key = normalizeFalKey(raw);
    return key.length >= 16 && !/\s/.test(key);
  }

  function buildRequestPayload({
    mode = 'text-to-video',
    prompt = '',
    aspectRatio = 'portrait',
    resolution = '720p',
    duration = 10,
    audio = true,
    startImageUrl = '',
    endImageUrl = '',
    referenceImageUrls = []
  } = {}) {
    const cleanPrompt = String(prompt || '').trim();
    const dur = normalizeDuration(duration, true);
    const payload = {
      prompt: cleanPrompt,
      resolution: normalizeResolution(resolution),
      aspect_ratio: mapAspectToApi(aspectRatio),
      audio: audio !== false
    };
    if (dur > 0) payload.duration = dur;

    if (mode === 'frame-to-video') {
      if (startImageUrl) payload.start_image_url = startImageUrl;
      if (endImageUrl) payload.end_image_url = endImageUrl;
    } else if (mode === 'ingredients-to-video') {
      const refs = (Array.isArray(referenceImageUrls) ? referenceImageUrls : [])
        .map((u) => String(u || '').trim())
        .filter(Boolean)
        .slice(0, MAX_REFERENCE_IMAGES);
      if (refs.length) payload.reference_image_urls = refs;
    }
    return payload;
  }

  function parseDataUrl(dataUrl) {
    const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl || '').trim());
    if (!match) return null;
    const contentType = match[1].toLowerCase();
    const b64 = match[2].replace(/\s+/g, '');
    let bytes;
    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      bytes = new Uint8Array(Buffer.from(b64, 'base64'));
    } else {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    }
    const ext = contentType.includes('jpeg') || contentType.includes('jpg')
      ? 'jpg'
      : contentType.includes('webp')
        ? 'webp'
        : 'png';
    return { contentType, bytes, ext };
  }

  async function uploadDataUrlToFal({
    dataUrl,
    fileName = '',
    apiKey,
    fetchImpl = globalThis.fetch
  } = {}) {
    const raw = String(dataUrl || '').trim();
    if (!raw) throw new Error('Empty image reference.');
    if (isSafeHttpsUrl(raw)) return raw;
    const key = normalizeFalKey(apiKey);
    if (!isPlausibleFalKey(key)) throw new Error('fal.ai API key is missing or invalid.');

    const cacheKey = `${key.slice(0, 8)}:${raw.length}:${raw.slice(0, 48)}:${raw.slice(-32)}`;
    if (uploadedMediaCache.has(cacheKey)) return uploadedMediaCache.get(cacheKey);

    const parsed = parseDataUrl(raw);
    if (!parsed) throw new Error('Reference image must be a base64 data URI or https URL.');
    const safeName = String(fileName || `ref_${Date.now()}.${parsed.ext}`).replace(/[^a-zA-Z0-9._-]/g, '_');

    const initRes = await fetchImpl(FAL_STORAGE_INITIATE_URL, {
      method: 'POST',
      headers: {
        Authorization: `Key ${key}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        file_name: safeName,
        content_type: parsed.contentType
      })
    });
    const initData = await initRes.json().catch(() => ({}));
    if (initRes.status === 401 || initRes.status === 403) {
      throw Object.assign(new Error('fal.ai API key rejected during image upload.'), { fatal: true });
    }
    if (!initRes.ok || !initData?.upload_url || !initData?.file_url) {
      throw new Error(formatFalError(initRes.status, initData, 'Could not initiate fal.ai image upload'));
    }
    if (!isSafeHttpsUrl(initData.upload_url) || !isSafeHttpsUrl(initData.file_url)) {
      throw new Error('fal.ai returned a non-HTTPS upload or file URL.');
    }

    const putRes = await fetchImpl(initData.upload_url, {
      method: 'PUT',
      headers: { 'Content-Type': parsed.contentType },
      body: parsed.bytes
    });
    if (!putRes.ok) {
      throw new Error(`fal.ai image upload failed (HTTP ${putRes.status}).`);
    }

    if (uploadedMediaCache.size > 200) uploadedMediaCache.clear();
    uploadedMediaCache.set(cacheKey, initData.file_url);
    return initData.file_url;
  }

  async function resolveMediaUrlForFal({ image, apiKey, fetchImpl = globalThis.fetch, allowDataUriFallback = true } = {}) {
    const raw = String(image?.url || image?.dataUrl || '').trim();
    if (!raw) return '';
    if (isSafeHttpsUrl(raw)) return raw;
    try {
      return await uploadDataUrlToFal({
        dataUrl: raw,
        fileName: image?.name || '',
        apiKey,
        fetchImpl
      });
    } catch (err) {
      if (err?.fatal) throw err;
       
      if (allowDataUriFallback && raw.startsWith('data:image/') && raw.length <= 4 * 1024 * 1024) {
        return raw;
      }
      throw err;
    }
  }

  function formatFalError(status, body, fallback = 'fal.ai request failed') {
    let detail = '';
    if (typeof body?.detail === 'string') {
      detail = body.detail;
    } else if (Array.isArray(body?.detail) && body.detail.length) {
      detail = body.detail
        .map((d) => {
          const loc = Array.isArray(d?.loc) ? d.loc.filter((p) => p !== 'body').join('.') : '';
          const msg = d?.msg || d?.message || '';
          return loc && msg ? `${loc}: ${msg}` : msg || loc;
        })
        .filter(Boolean)
        .join('; ');
    } else if (body?.detail?.message) {
      detail = String(body.detail.message);
    } else if (body?.error?.message) {
      detail = String(body.error.message);
    } else if (typeof body?.error === 'string') {
      detail = body.error;
    } else if (typeof body?.message === 'string') {
      detail = body.message;
    }
    const clean = String(detail || '').replace(/\s+/g, ' ').trim().slice(0, 240);
    if (status === 401 || status === 403) {
      return clean || 'fal.ai API key rejected or lacks permission. Check your key at fal.ai/dashboard/keys.';
    }
    if (status === 402) {
      return clean || 'fal.ai credits exhausted or billing required. Top up at fal.ai/dashboard/billing.';
    }
    if (status === 429) {
      return clean || 'fal.ai rate limit reached. Retrying shortly.';
    }
    return clean ? `${fallback}: ${clean}` : `${fallback} (HTTP ${status || 'error'})`;
  }

  function extractVideoUrl(result) {
    const url = result?.video?.url || result?.data?.video?.url || result?.output?.video?.url || '';
    return isSafeHttpsUrl(url) ? String(url) : '';
  }

  async function ensureHappyWanAccess(allowRequest = false) {
    const origins = isOpen() ? OPEN_FIELD_ORIGINS : FAL_ORIGINS;
    try {
      if (await chrome.permissions.contains({ origins })) return true;
      return allowRequest && Boolean(await chrome.permissions.request({ origins }));
    } catch {
      return false;
    }
  }

  async function testFalKey({ apiKey, fetchImpl = globalThis.fetch } = {}) {
    const key = normalizeFalKey(apiKey);
    if (!isPlausibleFalKey(key)) {
      return { ok: false, status: 400, error: 'Enter a valid fal.ai API key from fal.ai/dashboard/keys.' };
    }
    const res = await fetchImpl(`${FAL_API_BASE}/v1/models?limit=1`, {
      method: 'GET',
      headers: { Authorization: `Key ${key}` }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: formatFalError(res.status, data, 'fal.ai key check failed')
      };
    }
    return { ok: true, status: res.status };
  }

  async function submitFalJob({ endpointId, payload, apiKey, fetchImpl = globalThis.fetch } = {}) {
    const key = normalizeFalKey(apiKey);
    const submitUrl = `${FAL_QUEUE_BASE}/${endpointId}`;
    if (!isAllowedFalAuthUrl(submitUrl)) {
      throw Object.assign(new Error('Refused non-fal.ai endpoint URL.'), { fatal: true });
    }
    const res = await fetchImpl(submitUrl, {
      method: 'POST', redirect:'error', signal:timeout(60000),
      headers: {
        Authorization: `Key ${key}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  async function pollFalStatus({ statusUrl, apiKey, fetchImpl = globalThis.fetch } = {}) {
    const key = normalizeFalKey(apiKey);
    if (!isAllowedFalAuthUrl(statusUrl)) {
      throw Object.assign(new Error('fal.ai returned an unexpected status URL.'), { fatal: true });
    }
    const u = new URL(statusUrl);
    u.searchParams.set('logs', '1');
    const res = await fetchImpl(u.toString(), {
      method: 'GET', redirect:'error', signal:timeout(45000),
      headers: { Authorization: `Key ${key}` }
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  async function fetchFalResult({ responseUrl, apiKey, fetchImpl = globalThis.fetch } = {}) {
    const key = normalizeFalKey(apiKey);
    if (!isAllowedFalAuthUrl(responseUrl)) {
      throw Object.assign(new Error('fal.ai returned an unexpected response URL.'), { fatal: true });
    }
    const res = await fetchImpl(responseUrl, {
      method: 'GET', redirect:'error', signal:timeout(45000),
      headers: { Authorization: `Key ${key}` }
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  async function loadHappyWanConfig() {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const saved=(await chrome.storage.local.get(STORAGE_KEY))?.[STORAGE_KEY] || {};
      happywanConfig.provider=saved.provider==='fal'?'fal':'openfield';
      happywanConfig.fal=normalizeFalKey(saved.fal || saved.apiKey);
      happywanConfig.openfield=normalizeFalKey(saved.openfield);
    }
    happywanLoaded=true;
    syncHappyWanInputs();
    return getConfig();
  }

  function getConfig() {
    return {provider:happywanConfig.provider,hasKey:validKey(happywanConfig.apiKey)};
  }

  async function saveHappyWanConfig(next={}) {
    const {provider,fal,openfield}=happywanConfig;
    if (next.provider && !['openfield','fal'].includes(next.provider)) throw Error('Invalid HappyWan provider.');
    const saved={provider:next.provider || provider,fal,openfield};
    if (next.apiKey!==undefined) saved[provider]=normalizeFalKey(next.apiKey);
    await chrome.storage.local.set({[STORAGE_KEY]:saved});
    Object.assign(happywanConfig,saved);
    happywanKeyVerified=null;
    uploadedMediaCache.clear();
    syncHappyWanInputs();
    return getConfig();
  }

  function setStatusText(text, tone = '') {
    const el = typeof $ === 'function' ? $('happywanConnectionStatus') : null;
    if (!el) return;
    el.textContent = text;
    el.dataset.tone = tone;
  }

  function updateCostHint() {
    const el = typeof $ === 'function' ? $('happywanCostHint') : null;
    if (el) el.textContent = 'Videos are paid from your ' + providerName() + ' account.';
  }

  function syncHappyWanInputs() {
    if (typeof $ !== 'function') return;
    const {hasKey,provider}=getConfig();
    if ($('happywanProvider')) $('happywanProvider').value=provider;
    if ($('happywanKeyLink')) {
      $('happywanKeyLink').href=isOpen()?OPEN_BASE:'https://fal.ai/dashboard/keys';
       
      $('happywanKeyLink').classList.toggle('hidden',isOpen() && !(typeof CLOUD_REPAIR_URL==='string' && CLOUD_REPAIR_URL.endsWith('/memory-test')));
    }
    if ($('happywanApiKey')) $('happywanApiKey').placeholder=providerName()+' API key';
    $('happywanKeyBox')?.classList.toggle('hidden',hasKey);
    $('happywanConnectedBar')?.classList.toggle('hidden',!hasKey);
    if ($('happywanKeyLabel')) $('happywanKeyLabel').textContent=providerName()+' key '+(happywanKeyVerified?'verified':'saved');
    updateCostHint();
  }

  async function refreshHappyWanStatus(silent=false) {
    if (!happywanLoaded) await loadHappyWanConfig();
    const {apiKey,provider}=happywanConfig;
    if (!getConfig().hasKey) {
      setStatusText('Enter your '+providerName()+' key. Stored on this device only.');
      return null;
    }
    if (!await ensureHappyWanAccess(!silent)) {
      if (silent) return null;
      return setStatusText('Allow provider access to test this key.','error');
    }
    if (provider!==happywanConfig.provider) return;
    try {
      const result=await (isOpen()?openField('models',{apiKey}):testFalKey({apiKey}));
      if (provider!==happywanConfig.provider || apiKey!==happywanConfig.apiKey) return;
      happywanKeyVerified=result.ok;
      syncHappyWanInputs();
      setStatusText(result.ok?'Connected to '+providerName():safeMessage(result.error,apiKey),result.ok?'ok':'error');
      return result;
    } catch {
      if (provider===happywanConfig.provider) setStatusText('Could not reach '+providerName()+'. Try again.','error');
    }
  }

  function happywanQueueIssues() {
    const issues = [];
    if (!validKey(happywanConfig.apiKey)) {
      issues.push({ level: 'error', hard: true, message: 'Save your '+providerName()+' API key in the HappyWan panel before starting.' });
    }
    if (!HAPPYWAN_MODES.includes(settings.mode)) {
      issues.push({ level: 'error', hard: true, message: 'HappyWan supports Text to Video, Frame to Video, and Ingredients to Video.' });
    }
    const items = queue.filter((item) => item.status === 'pending' && !item.groupParent);
    if (items.some(i=>i.happywanRequest?.unconfirmed)) issues.push({level:'error',hard:true,message:'Submission unconfirmed. Check your provider history before replacing the prompt.'});
    if (items.some((i) => /-concat$/.test(i.videoMode || ''))) {
      issues.push({ level: 'error', hard: true, message: 'HappyWan makes one continuous video (2–45s) per prompt. Remove Concat before starting.' });
    }
    if (items.some((i) => i.builderProjectId && i.builderImageId)) {
      issues.push({ level: 'error', hard: true, message: 'HappyWan makes videos only. Choose an image engine for AI Story images.' });
    }
    if (settings.mode === 'frame-to-video' || settings.mode === 'ingredients-to-video') {
      for (const item of items) {
        const imgs = typeof imagesForItem === 'function' ? imagesForItem({ ...item, groupMemberIds: null }, true) : [];
        if (!imgs.length) {
          issues.push({ level: 'error', hard: true, message: `Prompt ${item.index}: ${MODES[settings.mode]?.label || settings.mode} requires at least 1 image.` });
          break;
        }
        if (settings.mode === 'ingredients-to-video' && imgs.length > MAX_REFERENCE_IMAGES) {
          issues.push({ level: 'warning', message: `Prompt ${item.index}: matched ${imgs.length} images; HappyWan attaches the first ${MAX_REFERENCE_IMAGES} references.` });
        }
      }
    }
    return issues;
  }

  async function runHappyWanPrompt(item, _slot, token) {
    if (!happywanLoaded) await loadHappyWanConfig();
    const apiKey = happywanConfig.apiKey;
    const source=happywanConfig.provider, open=isOpen(), provider=providerName();
    const media=options=>open?openReference({image:options.image,token}):resolveMediaUrlForFal(options);
    let prompt = String(item.generationText || item.text || '').trim();
    const attached = typeof imagesForItem === 'function' ? imagesForItem(item) : [];
    const endFrame = settings.mode === 'frame-to-video' && typeof endFrameForItem === 'function'
      ? endFrameForItem(item)
      : null;

    item.platform = 'happywan';
    item.attempts = (item.attempts || 0) + 1;
    item.retryAt = null;
    item.status = 'running';
    item.progressPercent = 5;
    item.detail=(item.happywanRequest?.requestId?'resuming job on ':'preparing request for ')+provider;
    renderQueue();

    const handleFailure = async (errMsg, errCode) => {
      const isPolicy = /policy|unsafe|violat|safety|blocked|content_policy|nsfw|moderation/i.test(`${errCode || ''} ${errMsg || ''}`);
      if (isPolicy && typeof repairFailedPrompt === 'function') {
        const handled = await repairFailedPrompt(item, `HappyWan (${provider}) policy rejection: ${errMsg}`, token);
        if (token !== runToken) return;
        if (handled) {
          schedulePersist();
          return;
        }
      }
      item.status = 'error';
      item.retryAt = null;
      item.progressPercent = null;
      item.detail = errMsg || 'HappyWan generation failed';
      globalThis.QueueReasons?.setQueueReason(item, isPolicy ? 'policy' : 'failed');
      log(`${item.id}: ${item.detail}`);
      schedulePersist();
    };

    try {
      if (!validKey(apiKey)) {
        throw Object.assign(new Error(provider+' API key missing or invalid. Save it in the HappyWan panel.'), { fatal: true });
      }
      const permitted = await ensureHappyWanAccess(!open);
      if (!permitted) {
        const message = open
          ? 'OPENF access is missing. Click Test in the HappyWan panel and allow access.'
          : 'fal.ai host access was not granted. Click Start and allow access to queue.fal.run.';
        throw Object.assign(new Error(message), { fatal: true });
      }

      const tier = normalizeTier(settings.happywanTier);
      const resolution = normalizeResolution(settings.happywanResolution);
      const aspectRatio = settings.happywanAspectRatio || settings.aspectRatio || 'portrait';
      const duration = resolveDurationForItem(item, settings);
      const audio = settings.happywanAudio !== false;

      let reqMeta = item.happywanRequest || null;

      if (reqMeta?.unconfirmed) throw Error('Check your provider history before replacing this prompt.');
      if (reqMeta && (reqMeta.provider || 'fal')!==source) throw Error('Switch back to the original provider to resume this task.');
      if (!reqMeta) {
        const endpointId = resolveEndpointId(settings.mode, tier);
        let startImageUrl = '';
        let endImageUrl = '';
        let referenceImageUrls = [];

        if (settings.mode === 'frame-to-video') {
          if (!attached.length) throw new Error('Frame to Video requires at least 1 uploaded image.');
          item.detail = endFrame ? 'uploading start & end frames to provider' : 'uploading start frame to provider';
          item.progressPercent = 8;
          renderQueue();
          startImageUrl = await media({ image: attached[0], apiKey });
          assertRunActive(token);
          if (endFrame) {
            endImageUrl = await media({ image: endFrame, apiKey });
            assertRunActive(token);
          }
        } else if (settings.mode === 'ingredients-to-video') {
          if (!attached.length) throw new Error('Ingredients to Video requires at least 1 reference image.');
          const refs = attached.slice(0, MAX_REFERENCE_IMAGES);
          item.detail = `uploading ${refs.length} reference image${refs.length === 1 ? '' : 's'} to provider`;
          item.progressPercent = 8;
          renderQueue();
          for (let i = 0; i < refs.length; i++) {
            assertRunActive(token);
            const url = await media({
              image: refs[i],
              apiKey,
              allowDataUriFallback: refs.length === 1
            });
            if (!url) throw new Error('Reference image ' + (i + 1) + ' has no upload link. Reattach it and retry.');
            referenceImageUrls.push(url);
          }
          prompt = root.FlowParsers.happyWanReferencePrompt(prompt, refs);
        }

        const payload = buildRequestPayload({
          mode: settings.mode,
          prompt,
          aspectRatio,
          resolution,
          duration,
          audio,
          startImageUrl,
          endImageUrl,
          referenceImageUrls
        });

        const body=open?openPayload(payload,tier):payload;
        item.detail='submitting HappyWan job to '+provider;
        renderQueue();
        assertRunActive(token);
         
        let res;
        for (let attempt=0; attempt<30; attempt++) {
          assertRunActive(token);
          item.happywanRequest={provider:source,unconfirmed:true};
          res=await (open?openField('submit',{apiKey,payload:body}):submitFalJob({endpointId,payload:body,apiKey}));
          if (res.status!==429 || attempt===29) break;
          item.happywanRequest=null;
          item.detail='Waiting for the '+provider+' rate limit…';
          renderQueue();
          await sleep(4000);
        }
        if (!res.ok && res.status>=400 && res.status<500 && res.status!==408) {
          item.happywanRequest=null;
          const message=open?res.error:safeMessage(formatFalError(res.status,res.data),apiKey);
          if (res.status===422 || res.status===400) { await handleFailure(message,'rejected'); return; }
          throw Object.assign(Error(message),{quota:res.status===402,fatal:true});
        }
        const submitted=res.data;
        const requestId=submitted?.request_id;
        if (!res.ok || typeof requestId!=='string' || !taskId.test(requestId)) throw Error('Submission unconfirmed.');
        reqMeta={provider:source,requestId};
        if (!open) {
          const base=FAL_QUEUE_BASE+'/'+endpointId+'/requests/'+requestId;
          reqMeta.endpointId=endpointId;
          reqMeta.statusUrl=isAllowedFalAuthUrl(submitted.status_url)?submitted.status_url:base+'/status';
          reqMeta.responseUrl=isAllowedFalAuthUrl(submitted.response_url)?submitted.response_url:base;
        }
        item.happywanRequest=reqMeta;
        schedulePersist();
        log(item.id+': queued on '+provider+' ('+resolution+', '+duration+'s).');
      }

      const deadline=Date.now()+60*60_000;
      const read=async operation=>{
        while (Date.now()<deadline) {
          assertRunActive(token);
          let response;
          try { response=await operation(); }
          catch (e) { if (e.fatal) throw e; }
          assertRunActive(token);
          if (response?.ok) return response;
          const status=response?.status;
          if (status && status<500 && ![408,429].includes(status)) {
            if (!open && status===422) return response;
            throw Error(response.error || provider+' read failed (HTTP '+status+').');
          }
          item.detail='Connection interrupted. Retrying the same '+provider+' job…';
          renderQueue();
          await sleep(5000);
        }
        throw Error('HappyWan is still waiting after 60 minutes.');
      };

      const id=reqMeta.requestId;
      for (;;) {
        const st=await read(()=>open?openField('poll',{id,apiKey}):pollFalStatus({statusUrl:reqMeta.statusUrl,apiKey}));
        const state=String(st.data?.status || '').toUpperCase();
        if (state==='COMPLETED') break;
        if (['FAILED','CANCELLED','ERROR'].includes(state) || st.status===422) {
          item.happywanRequest=null;
          await handleFailure(open?st.data.error || 'OPENF generation failed.':safeMessage(formatFalError(st.status,st.data),apiKey),state);
          return;
        }
        const waiting=state==='QUEUED' || state==='IN_QUEUE';
        const pct=Number(st.data?.progress);
        item.progressPercent=waiting?12:Number.isFinite(pct)?Math.max(0,Math.min(99,pct)):Math.min(92,(item.progressPercent||12)+3);
        item.detail=waiting?'queued on '+provider:'rendering on '+provider+' ('+item.progressPercent+'%)';
        renderQueue();
        await sleep(3000);
      }
      item.progressPercent=98;
      item.detail='downloading MP4 from '+provider;
      renderQueue();
      let bytes;
      if (open) {
        bytes=(await read(()=>openField('content',{id,apiKey}))).bytes;
      } else {
        const result=await read(()=>fetchFalResult({responseUrl:reqMeta.responseUrl,apiKey}));
        if (result.status===422) {
          item.happywanRequest=null;
          await handleFailure(safeMessage(formatFalError(422,result.data),apiKey),'rejected');
          return;
        }
        const url=extractVideoUrl(result.data);
        if (!url) throw Error('Missing video URL.');
        bytes=(await read(async()=>{
          const response=await fetch(url,{method:'GET',signal:timeout(180000)});
          return response.ok?{ok:true,bytes:await response.arrayBuffer()}:response;
        })).bytes;
      }
      assertRunActive(token);
      if (!bytes || bytes.byteLength<512 || (typeof P==='function' && P().bufferHasMp4Signature && !P().bufferHasMp4Signature(bytes)))
        throw Error('Invalid or truncated HappyWan MP4.');

      const saved = await saveOutput(item, bytes, 'mp4', 'HappyWan');
      if (token !== runToken) return;
      item.happywanRequest = null;
      item.status = 'done';
      item.progressPercent = 100;
      item.outputName = saved.name;
      item.detail = `saved ${saved.name} → ${saved.where}`;
      if (typeof reportRepairOutcome === 'function') void reportRepairOutcome(item, { passed: true });
      log(`${item.id}: HappyWan (${tier}, ${resolution}) video saved as ${saved.name} → ${saved.where}.`);
    } catch (error) {
      if (token !== runToken) return;
      let msg = safeMessage(error?.message,apiKey) || 'HappyWan error.';
      if (item.happywanRequest?.unconfirmed) msg='Submission unconfirmed. Check provider history before replacing the prompt.';
      else if (item.happywanRequest?.requestId) msg+=' Press Start to resume the same task.';
      if (stopRequested) {
        item.status = 'pending';
        item.detail = item.happywanRequest?.requestId
          ? 'stopped (will resume same HappyWan job on Start)'
          : 'stopped';
        return;
      }
      if (item.happywanRequest || error?.quota || error?.fatal) {
        item.status = 'pending';
        item.detail = msg;
        if (error.quota) quotaStop = true;
        stopRequested = true;
        queueStopReason = msg;
        if (typeof $ === 'function' && $('applyStatus')) $('applyStatus').textContent = msg;
        log(`${item.id}: ${msg}`);
        return;
      }
      item.status = 'error';
      item.progressPercent = null;
      item.detail = msg;
      globalThis.QueueReasons?.setQueueReason(item, 'failed');
      log(`${item.id}: ${msg}`);
    } finally {
      if (token === runToken) {
        renderQueue();
        schedulePersist();
      }
    }
  }

  function wireHappyWanPanel() {
    if (typeof $ !== 'function') return;
    const keyInput = $('happywanApiKey');
    const saveBtn = $('happywanSaveKeyBtn');
    const testBtn = $('happywanTestBtn');
    const clearBtn = $('happywanClearKeyBtn');

    const picker=$('happywanProvider');
    picker?.addEventListener('change',async()=>{
      if (typeof running!=='undefined' && running || saveBtn?.disabled) { syncHappyWanInputs(); return; }
      keyInput.value='';
      picker.disabled=true;
      try {
        await saveHappyWanConfig({provider:picker.value==='fal'?'fal':'openfield'});
        setStatusText(getConfig().hasKey?'Key saved for '+providerName()+'.':'Enter your '+providerName()+' key.');
      } catch { syncHappyWanInputs(); setStatusText('Could not save provider.','error'); }
      finally { picker.disabled=false; }
    });
    const doSaveKey=async()=>{
      if (!keyInput || !saveBtn || saveBtn.disabled || picker?.disabled) return;
      const apiKey=normalizeFalKey(keyInput.value);
      if (!validKey(apiKey)) return setStatusText('Enter a valid '+providerName()+' key.','error');
      saveBtn.disabled=true;
      setStatusText('Checking '+providerName()+' key…');
      try {
        if (!await ensureHappyWanAccess(true)) return setStatusText('Allow provider access to check the key.','error');
        const result=await (isOpen()?openField('models',{apiKey}):testFalKey({apiKey}));
        if (!result.ok) return setStatusText(safeMessage(result.error,apiKey),'error');
        await saveHappyWanConfig({apiKey});
        keyInput.value='';
        happywanKeyVerified=true;
        syncHappyWanInputs();
        setStatusText('Connected to '+providerName()+'.','ok');
      } catch { setStatusText('Unable to verify or save the key. Try again.','error'); }
      finally { saveBtn.disabled=false; }
    };

    if (saveBtn) saveBtn.addEventListener('click', doSaveKey);
    if (keyInput) {
      keyInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); doSaveKey(); }
      });
    }
    if (testBtn) {
      testBtn.addEventListener('click', async () => {
        testBtn.disabled = true;
        try { await refreshHappyWanStatus(false); }
        finally { testBtn.disabled = false; }
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', async () => {
        await saveHappyWanConfig({ apiKey: '' });
        if (keyInput) keyInput.value = '';
        setStatusText('Removed provider key.');
      });
    }

    loadHappyWanConfig().then((cfg) => {
      if (cfg.hasKey && typeof settings !== 'undefined' && settings.platform === 'happywan') {
        refreshHappyWanStatus(true);
      }
    });
  }

  const api = {
    openField, openPayload, openReference, providerName, confirmRun,
    FAL_QUEUE_BASE,
    FAL_API_BASE,
    FAL_STORAGE_INITIATE_URL,
    FAL_ORIGINS,
    HAPPYWAN_MODES,
    HAPPYWAN_TIERS,
    HAPPYWAN_RESOLUTIONS,
    HAPPYWAN_ASPECTS,
    MAX_REFERENCE_IMAGES,
    MIN_DURATION_SECONDS,
    MAX_DURATION_SECONDS,
    MAX_PARALLEL,
    normalizeTier,
    normalizeResolution,
    mapAspectToApi,
    normalizeDuration,
    resolveDurationForItem,
    resolveConcurrency,
    resolveEndpointId,
    isAllowedFalAuthUrl,
    isSafeHttpsUrl,
    normalizeFalKey,
    isPlausibleFalKey,
    buildRequestPayload,
    parseDataUrl,
    uploadDataUrlToFal,
    resolveMediaUrlForFal,
    formatFalError,
    extractVideoUrl,
    ensureHappyWanAccess,
    testFalKey,
    submitFalJob,
    pollFalStatus,
    fetchFalResult,
    loadHappyWanConfig,
    saveHappyWanConfig,
    refreshHappyWanStatus,
    updateCostHint,
    getConfig,
    isKeyVerified: () => happywanKeyVerified === true
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.HappyWanEngine = api;
    root.happywanQueueIssues = happywanQueueIssues;
    root.runHappyWanPrompt = runHappyWanPrompt;
    root.refreshHappyWanStatus = refreshHappyWanStatus;
    root.ensureHappyWanAccess = ensureHappyWanAccess;
    root.updateHappyWanCostHint = updateCostHint;
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', wireHappyWanPanel);
      } else {
        wireHappyWanPanel();
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
