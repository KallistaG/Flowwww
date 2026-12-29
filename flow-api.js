 
 
 
 
 
 
 
(function () {
  const RPC = 'ogiZ0b';
  const RECAPTCHA_ACTION = 'IMAGE_GENERATION';
  const TOKEN_MARK = '__OXFLOW_RECAPTCHA_TOKEN__';
   
   
  const MODEL_CODES = {'': 'BELUGA', 'Nano Banana 2': 'BELUGA'};
   
   
  const SHAPES = {square: 1, portrait: 2, landscape: 3};
   
   
  const THINKING_HIGH = 4;
  const MAX_PROMPT = 8000;
  const FAST_MODES = ['text-to-image', 'image-to-image'];
  const MAX_REFERENCES = 10;
  const UPLOAD_RPC = 'maseQ';
  const UPLOAD_ACTION = 'UPLOAD_IMAGE';
   
  const VIDEO_RPC = 'eb1hJf';
  const VIDEO_ACTION = 'VIDEO_GENERATION';
  const POLL_RPC = 'jwpduf';       
  const MEDIA_RPC = 'as29s';       
   
   
   
   
   
  const VIDEO_FAMILIES = {
    'Omni 1.2 Flash': {family: 'macaron_cookie', seconds: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], draft360: true, firstLast: [3, 4, 5, 6, 7, 8, 9, 10]},
    'Omni 1.1 Flash': {family: 'abra', seconds: [4, 6, 8, 10], draft360: false, firstLast: []},
  };
   
   
   
  const RETIRE_AT = Date.UTC(2026, 11, 5);
  function currentVideoModel(model, now = Date.now()) {
    const s = String(model ?? '').trim();
    return now >= RETIRE_AT && /^(omni\s*1\.1\b|omni\s*flash$|veo\s*3\.1\s*-?\s*(fast|quality)\b)/i.test(s) ? 'Omni 1.2 Flash' : s;
  }
   
  const FIRST_LAST_RPC = 'nprQif';
  function videoModelKey(model, seconds, resolution = '720p', firstLast = false) {
    const f = VIDEO_FAMILIES[String(model || '').trim()];
    const s = Number(seconds);
    if (firstLast) {
      if (!f || !f.firstLast.includes(s)) return '';
      if (resolution === '360p') return `${f.family}_i2v_fl_${s}s_360p`;
      return resolution === '720p' ? `${f.family}_i2v_fl_${s}s` : '';
    }
    if (!f || !f.seconds.includes(s)) return '';
    if (resolution === '360p') return f.draft360 ? `${f.family}_i2v_${s}s_360p` : '';
    return resolution === '720p' ? `${f.family}_i2v_${s}s` : '';
  }
   
   
   
   
  const INGREDIENTS_RPC = 'MZZa6b';
   
  const MAX_INGREDIENTS = 10;
   
   
  const INGREDIENT_KEYS = {'Omni 1.2 Flash': {
    '8|360p|portrait': 'macaron_cookie_r2v_8s_360p',
    '8|720p|portrait': 'macaron_cookie_r2v_8s',
    '8|720p|landscape': 'macaron_cookie_r2v_8s',
     
    '10|720p|portrait': 'macaron_cookie_r2v_10s',
     
    '10|720p|landscape': 'macaron_cookie_r2v_10s',
    '10|360p|portrait': 'macaron_cookie_r2v_10s_360p',
  }};
  function ingredientsModelKey(model, seconds, resolution = '720p', aspectRatio = 'portrait') {
    return INGREDIENT_KEYS[String(model || '').trim()]?.[`${Number(seconds)}|${resolution}|${aspectRatio}`] || '';
  }
   
  const VIDEO_SHAPES = {portrait: 1, landscape: 2};
  const VIDEO_RATIO = {portrait: 9 / 16, landscape: 16 / 9};
   
  const VIDEO_DONE = 3, VIDEO_WAITING = [1, 2, 6];
  const VIDEO_TIMEOUT_MS = 15 * 60 * 1000;

  const upperUuid = () => {
    const c = globalThis.crypto;
    if (c?.randomUUID) return c.randomUUID().toUpperCase();
    const b = new Uint8Array(16); c.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`.toUpperCase();
  };
  const randomSeed = () => { const b = new Uint32Array(1); globalThis.crypto.getRandomValues(b); return 1 + (b[0] % 2147483646); };
  const isProjectId = id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(String(id || ''));

   
  function unsupportedReason({settings = {}, item = {}, mobile = false} = {}) {
    if (!settings.flowApiImages) return 'off';
    if (mobile) return 'phones use the normal path';
    if (settings.mode === 'frame-to-video') return videoUnsupportedReason(settings, item);
    if (settings.mode === 'ingredients-to-video') return videoUnsupportedReason(settings, item, true);
    if (!FAST_MODES.includes(settings.mode)) return 'only Text to Image, Image to Image, Frame to Video and Ingredients to Video';
    if (!Object.prototype.hasOwnProperty.call(MODEL_CODES, settings.flowImageModel || '')) return `${settings.flowImageModel} is not supported yet`;
    if (!SHAPES[settings.aspectRatio]) return `${settings.aspectRatio} shape is not supported yet`;
    if ((Number(settings.flowOutputCount) || 1) !== 1) return 'only 1 image per prompt';
    if (item.builderSheetIds || item.manualSheetIds) return 'storyboard sheets need the 2K download';
    const text = String(item.generationText || item.text || '');
    if (!text.trim()) return 'empty prompt';
    if (text.length > MAX_PROMPT) return 'prompt too long';
    if (settings.mode !== 'image-to-image' && /@[\p{L}\p{N}_-]+/u.test(text)) return 'prompts with @ references';
    return '';
  }
   
  function wantsEndFrame(settings = {}) {
    return (settings.platform || 'flow') === 'flow' && settings.mode === 'frame-to-video' && settings.imageProcessing === 'start-end';
  }
   
   
   
  const FLOW_SETTINGS_KEY = 'flow-prompt-box-settings';
  function modelForFamily(familyId) {
    const id = String(familyId || '');
    return Object.keys(VIDEO_FAMILIES).find(name => VIDEO_FAMILIES[name].family === id) || '';
  }
   
  function pageFlowVideoFamily(key) {
    try { const id = JSON.parse(localStorage.getItem(key) || '{}')?.videoModelFamilyId; return typeof id === 'string' && /^[a-z0-9_]{1,40}$/.test(id) ? id : ''; }
    catch { return ''; }
  }
   
  function videoModelReason(model, settings, ingredients = settings.mode === 'ingredients-to-video') {
    if (ingredients) return ingredientsModelReason(model, settings);
    const family = VIDEO_FAMILIES[model];
    if (!family) return `${model || 'Flow default model'} is not supported yet (Omni 1.2 Flash or Omni 1.1 Flash)`;
    const seconds = Number(settings.flowDurationSeconds) || 8;
    const firstLast = wantsEndFrame(settings);
    if (firstLast && !family.firstLast.length) return `end frames are not supported for ${model} yet (Omni 1.2 Flash)`;
    if (firstLast && !family.firstLast.includes(seconds)) return `${seconds} s is not a ${model} length with an end frame (${family.firstLast[0]}-${family.firstLast.at(-1)} s)`;
    if (!family.seconds.includes(seconds)) return `${seconds} s is not a ${model} length`;
    const generation = settings.videoGenerationResolution || '720p';
    if (!videoModelKey(model, seconds, generation, firstLast)) return `${generation} is not supported for ${model}`;
    return '';
  }
   
  function ingredientsModelReason(model, settings) {
    if (!INGREDIENT_KEYS[model]) return `${model || 'Flow default model'} is not supported yet with ingredients (Omni 1.2 Flash)`;
    const seconds = Number(settings.flowDurationSeconds) || 8;
    if (![8, 10].includes(seconds)) return `${seconds} s with ingredients is not supported yet (8 or 10 s)`;
    const generation = settings.videoGenerationResolution || '720p';
    if (!['360p', '720p'].includes(generation)) return `${generation} with ingredients is not supported yet (360p or 720p)`;
    if (!VIDEO_SHAPES[settings.aspectRatio]) return `${settings.aspectRatio} shape with ingredients is not supported yet (9:16 or 16:9)`;
    return ingredientsModelKey(model, seconds, generation, settings.aspectRatio) ? '' : `${seconds} s ${generation} ${settings.aspectRatio} with ingredients is not supported yet (recorded: 8 and 10 s at 360p 9:16, 720p 9:16 and 16:9)`;
  }
  function videoUnsupportedReason(settings, item, ingredients = false) {
    const model = currentVideoModel(settings.flowModel);
    if (model) { const why = videoModelReason(model, settings, ingredients); if (why) return why; }
    if (!VIDEO_SHAPES[settings.aspectRatio]) return `${settings.aspectRatio} shape is not supported yet (9:16 or 16:9)`;
    const generation = settings.videoGenerationResolution || '720p';
     
     
    const downloads = generation === '360p' ? ['', 'default', '360p', '720p', 'none'] : ['', 'default', '720p', '1080p', 'none'];
    if (!downloads.includes(String(settings.videoResolution || ''))) return `${settings.videoResolution} download uses Flow's upscale (normal path)`;
    if ((Number(settings.flowOutputCount) || 1) !== 1) return 'only 1 video per prompt';
    if (settings.chainLastFrame) return 'last-frame chaining';
    if (item.builderSheetIds || item.manualSheetIds) return 'storyboard sheets';
    const text = String(item.generationText || item.text || '');
    if (!text.trim()) return 'empty prompt';
    if (text.length > MAX_PROMPT) return 'prompt too long';
     
    if (!ingredients && /@[\p{L}\p{N}_-]+/u.test(text)) return 'prompts with @ references';
    return '';
  }

   
   
  function frameCrop(width, height, ratio = 9 / 16) {
    const w = Number(width), h = Number(height);
    if (!(w > 0 && h > 0 && ratio > 0)) throw new Error('start frame size unknown');
    const round = n => Math.round(n * 1e7) / 1e7;  
    let top = 0, left = 0, bottom = 1, right = 1;
    if (w / h > ratio) { const keep = ratio / (w / h); left = round((1 - keep) / 2); right = round(1 - left); }
    else if (w / h < ratio) { const keep = (w / h) / ratio; top = round((1 - keep) / 2); bottom = round(1 - top); }
    return [top || null, left || null, bottom, right];
  }

   
   
   
   
  function buildVideoPayload({prompt, projectId, modelKey, frameId, crop, endFrameId, endCrop, aspectRatio = 'portrait', ids} = {}) {
    if (!isProjectId(projectId)) throw new Error('Flow project id not found');
    const mediaId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!mediaId.test(String(frameId || ''))) throw new Error('start frame media id missing');
    const shape = VIDEO_SHAPES[aspectRatio];
    if (!modelKey || !shape) throw new Error('unsupported video model or shape');
    if (!Array.isArray(crop) || crop.length !== 4) throw new Error('start frame crop missing');
    const firstLast = endFrameId != null;
    if (firstLast !== /_i2v_fl_/.test(String(modelKey))) throw new Error('end frame and model key do not match');
    if (firstLast && !mediaId.test(String(endFrameId))) throw new Error('end frame media id missing');
    if (firstLast && !(Array.isArray(endCrop) && endCrop.length === 4)) throw new Error('end frame crop missing');
    const client = [null, 22, null, null, null, projectId, null, null, null, null, [TOKEN_MARK, 1]];
    const entry = [[null, null, [[[String(prompt)]]]], String(modelKey), shape, null, [null, String(frameId), null, null, null, crop]];
    if (firstLast) entry.push([null, String(endFrameId), null, null, null, endCrop]);
    entry.push([null, null, null, null, ids?.[0] ?? upperUuid(), ids?.[1] ?? upperUuid()]);
    if (!firstLast && /_360p$/.test(String(modelKey))) entry.push(null, null, null, [4]);
    return [[entry], client, [ids?.[2] ?? upperUuid(), 2]];
  }

   
   
   
   
  function buildIngredientsPayload({prompt, projectId, modelKey, references, aspectRatio = 'portrait', ids} = {}) {
    if (!isProjectId(projectId)) throw new Error('Flow project id not found');
    const mediaId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!/^[a-z0-9_]+_r2v_\d+s(_360p)?$/.test(String(modelKey || ''))) throw new Error('unsupported ingredients model key');
    if (!VIDEO_SHAPES[aspectRatio]) throw new Error('unsupported ingredients shape');
    const draft = /_360p$/.test(modelKey);
    if (draft && aspectRatio !== 'portrait') throw new Error('360p 16:9 is not recorded for ingredients');
    const refs = Array.isArray(references) ? references.map(String) : [];
    if (!refs.length || refs.length > MAX_INGREDIENTS) throw new Error(`1-${MAX_INGREDIENTS} ingredient pictures are needed`);
    if (!refs.every(id => mediaId.test(id)) || new Set(refs).size !== refs.length) throw new Error('ingredient media id missing');
    const client = [null, 22, null, null, null, projectId, null, null, null, null, [TOKEN_MARK, 1]];
     
    const parts = Array.isArray(prompt) ? prompt : [[String(prompt)]];
    const entry = [[null, null, [parts]], refs.map(id => [null, id]), String(modelKey), VIDEO_SHAPES[aspectRatio], null,
      [null, null, null, null, ids?.[0] ?? upperUuid(), ids?.[1] ?? upperUuid()]];
    if (draft) entry.push(null, null, null, null, null, [4]);
    return [[entry], client, [ids?.[2] ?? upperUuid(), 2]];
  }

   
   
  function videoMediaId(inner) {
    const id = inner?.[3]?.[0]?.[0] ?? inner?.[2]?.[0]?.[3]?.[4];
    return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : '';
  }
   
  function videoStatus(record) {
    const s = record?.[5]?.[8]?.[0];
    return Number.isInteger(s) ? s : null;
  }
   
   
   
   
   
  const FAILURE_CODE = /PUBLIC_ERROR_[A-Z0-9_]+|MEDIA_GENERATION_PAYGATE_TIER/g;
  function failureForCode(code) {
    const label = String(code).replace(/^PUBLIC_ERROR_|^MEDIA_GENERATION_/, '').toLowerCase().replace(/_/g, ' ');
    if (/UNUSUAL_ACTIVITY/.test(code)) return `Flow unusual activity detected: ${label} (fast mode, Flow code ${code})`;
    if (/QUOTA|PAYGATE/.test(code)) return `Flow quota message detected: ${label} (fast mode, Flow code ${code})`;
     
     
    if (/_UPLOAD$|_INPUT_IMAGE$/.test(code) && /UNSAFE|PROMINENT|SEXUAL|MINOR|PHOTOREAL|IP_INPUT/.test(code))
      return `Flow image refused: ${label} (fast mode, Flow code ${code})`;
    if (/UNSAFE|SAFETY|FILTER|SEXUAL|VIOLENCE|DANGER|MINOR_HARM|PUBLIC_ERROR_MINOR$|MINOR_INPUT|MINOR_UPLOAD|REPUTATIONAL|PROMINENT|PHOTOREAL|IP_INPUT|_IP_|UNDERSPECIFIED_ANIMAL|NON_ENGLISH_PROMPT|AUDIO_FILTERED/.test(code))
      return `Flow policy rejection: ${label} (fast mode, Flow code ${code})`;
    if (/HIGH_TRAFFIC|DUE_TO_TRAFFIC|THROTTLED|OVERLOADED|CONCURRENT_LIMIT|TIMED_OUT|SOMETHING_WENT_WRONG|UNSPECIFIED|SERVICE_UNAVAILABLE|ALREADY_IN_PROGRESS/.test(code))
      return `Flow generation failed: ${label} (fast mode, Flow code ${code}); nothing was made`;
    return `Flow fast mode: Flow said "${label}" (code ${code}). Check Flow before Retry; it was not sent a second time.`;
  }
   
   
  function failureFromReply(value) {
    let json = '';
    try { json = typeof value === 'string' ? value : JSON.stringify(value ?? ''); } catch { return ''; }
    const codes = json.match(FAILURE_CODE) || [];
    const code = codes.find(c => c !== 'PUBLIC_ERROR_UNSPECIFIED') || codes[0];
    return code ? failureForCode(code) : '';
  }
   
  function failureFromStatus(record) {
    const st = record?.[5]?.[8];
    if (!Array.isArray(st) || st[0] !== 4) return '';
    const byCode = failureFromReply(st);
    if (byCode) return byCode;
    const texts = [];
    const walk = v => { if (typeof v === 'string') texts.push(v); else if (Array.isArray(v)) v.forEach(walk); };
    walk(st.slice(1));
    const msg = texts.find(s => s.trim()) || '';
    if (!msg || /operation data for media not found/i.test(msg)) return '';
    const short = msg.replace(/\s+/g, ' ').trim().slice(0, 160);
    if (/unusual activity/i.test(msg)) return `Flow unusual activity detected: ${short} (fast mode)`;
    if (/quota|not enough credits|out of credits|credits? (?:limit|ran out)|daily limit/i.test(msg)) return `Flow quota message detected: ${short} (fast mode)`;
    if (/violat|polic|safety|unsafe|prominent|blocked|harmful|sexual|minor|inappropriate/i.test(msg)) return `Flow policy rejection: ${short} (fast mode)`;
    if (/traffic|overloaded|busy|try again|timed? ?out|something went wrong/i.test(msg)) return `Flow generation failed: ${short} (fast mode); nothing was made`;
    return '';
  }
   
  const MAPPED_FAILURE = /^Flow (?:policy rejection|quota message detected|unusual activity detected|generation failed|image refused):/;

  function pollRecord(inner, mediaId) {
    const list = Array.isArray(inner?.[2]) ? inner[2] : [];
    return list.find(r => Array.isArray(r) && r[0] === mediaId) || null;
  }
   
   
   
  function videoFileUrl(inner) {
    const all = [];
    const walk = v => { if (typeof v === 'string') all.push(v); else if (Array.isArray(v)) v.forEach(walk); };
    walk(inner);
    const video = all.find(s => /^https:\/\/flow-content\.google\/video\/[^\s"]+$/.test(s));
    if (!video) return null;
    const poster = all.find(s => /^https:\/\/flow-content\.google\/image\/[^\s"]+$/.test(s)) || '';
    return {video, poster};
  }

   
   
   
  const UPSCALE_RPC = 'p0UkFb';
  const UPSCALE_MODEL = 'omni_upsampler_360p';
   
   
  const UPSCALES = {
    '720p': {model: UPSCALE_MODEL, target: 1, from: '360p'},
    '1080p': {model: 'veo_3_1_upsampler_1080p', target: 2, from: '720p'},
  };
   
   
  function buildUpscalePayload({projectId, videoId, workflowId, aspectRatio = 'portrait', to = '720p', ids} = {}) {
    if (!isProjectId(projectId)) throw new Error('Flow project id not found');
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuid.test(String(videoId || '')) || !uuid.test(String(workflowId || ''))) throw new Error('video id missing for the upscale');
    const shape = VIDEO_SHAPES[aspectRatio];
    if (!shape) throw new Error('unsupported video shape for the upscale');
    const up = UPSCALES[to];
    if (!up) throw new Error(`no ${to} upscale`);
    const entry = [[null, String(videoId)], null, shape, null, [null, String(workflowId), null, null, ids?.[0] ?? upperUuid()], null, up.target];
    while (entry.length < 31) entry.push(null);
    entry.push(up.model);
    const client = [null, 22, null, null, null, projectId, null, null, null, null, [TOKEN_MARK, 1]];
    return [[entry], client, [ids?.[1] ?? upperUuid()]];
  }
  const upscaledId = videoId => `${videoId}_720p_upsampled`;
   
   
  function upscaleMediaId(inner, videoId) {
    const id = inner?.[3]?.[0]?.[0];
    return typeof id === 'string' && id.startsWith(String(videoId)) && /^[0-9a-f-]{36}_[a-z0-9_]+$/i.test(id) ? id : upscaledId(videoId);
  }
   
  function videoWorkflowId(inner) {
    const id = inner?.[3]?.[0]?.[2] ?? inner?.[2]?.[0]?.[0];
    return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : '';
  }

   
   
   
  function promptParts(segments, idsByName) {
    const parts = [];
    for (const segment of segments || []) {
      if (segment.type === 'photo') {
        const id = idsByName.get(segment.name);
        if (!id) throw new Error(`no uploaded picture for @${segment.name}`);
        parts.push([null, [[String(id), String(segment.name)]]]);
      } else if (segment.text) parts.push([String(segment.text)]);
    }
    if (!parts.length) throw new Error('empty prompt');
    return parts;
  }

   
   
   
  function buildImagePayload({prompt, projectId, model = '', aspectRatio = 'portrait', count = 1, seeds, ids, references = []} = {}) {
    if (!isProjectId(projectId)) throw new Error('Flow project id not found');
    const code = MODEL_CODES[model || ''], shape = SHAPES[aspectRatio];
    if (!code || !shape) throw new Error('unsupported model or shape');
    const client = () => [null, 22, null, null, null, projectId, null, null, null, null, [TOKEN_MARK, 1]];
    const entries = [];
    for (let i = 0; i < count; i++) {
      const refs = references.length ? references.map(id => [String(id), null, null, null, 1]) : null;
      const parts = Array.isArray(prompt) ? prompt : [[String(prompt)]];
      entries.push([null, null, refs, seeds?.[i] ?? randomSeed(), shape, code, null, client(), [parts], null, null, null,
        ids?.[i * 2] ?? upperUuid(), ids?.[i * 2 + 1] ?? upperUuid(), THINKING_HIGH]);
    }
    return [null, entries, 1, client(), [ids?.[count * 2] ?? upperUuid()]];
  }

   
  function buildUploadPayload({projectId, base64, mime = 'image/png', name = 'image.png', ids} = {}) {
    if (!isProjectId(projectId)) throw new Error('Flow project id not found');
    if (!/^[A-Za-z0-9+/]+=*$/.test(String(base64 || '')) || String(base64).length < 100) throw new Error('reference picture data is not valid');
    if (!/^image\/(png|jpe?g|webp)$/.test(mime)) throw new Error('reference picture type ' + mime + ' is not supported');
    const client = [null, 22, null, null, null, projectId, null, null, null, null, [TOKEN_MARK, 1]];
    return [client, String(base64), mime, 1, null, null, null, null, String(name).slice(0, 200), null, ids?.[0] ?? upperUuid(), ids?.[1] ?? upperUuid()];
  }
   
  function uploadedMediaId(inner) {
    const id = Array.isArray(inner?.[0]) ? inner[0][0] : '';
    return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : '';
  }

   
  function buildFreq(payload, rpc = RPC) { return JSON.stringify([[[rpc, JSON.stringify(payload), null, 'generic']]]); }

   
  function parseBatchReply(text, rpc = RPC) {
    let inner = null, error = '';
    for (const line of String(text || '').split('\n')) {
      const s = line.trim();
      if (!s.startsWith('[')) continue;
      let rows; try { rows = JSON.parse(s); } catch { continue; }
      for (const row of Array.isArray(rows) ? rows : []) {
        if (!Array.isArray(row)) continue;
        if (row[0] === 'wrb.fr' && row[1] === rpc) {
          if (typeof row[2] === 'string') { try { inner = JSON.parse(row[2]); } catch { error = 'unreadable reply'; } }
          else error = `Flow refused the request (code ${JSON.stringify(row[5] ?? null).slice(0, 60)})`;
        } else if (row[0] === 'er') error = `Flow returned an error (${JSON.stringify(row.slice(1, 4)).slice(0, 80)})`;
      }
    }
    if (!inner && !error) error = 'no reply from Flow';
    return {inner, error};
  }

   
  function extractImages(inner) {
    const out = [];
    const firstUrl = v => {
      if (typeof v === 'string') return /^https:\/\/flow-content\.google\//.test(v) ? v : '';
      if (Array.isArray(v)) for (const x of v) { const u = firstUrl(x); if (u) return u; }
      return '';
    };
    const size = v => {
      if (Array.isArray(v) && v.length === 2 && v.every(n => Number.isInteger(n) && n >= 64 && n <= 8192)) return v;
      if (Array.isArray(v)) for (const x of v) { const s = size(x); if (s) return s; }
      return null;
    };
    const media = Array.isArray(inner?.[0]) ? inner[0] : [];
    const titles = Array.isArray(inner?.[1]) ? inner[1] : [];
    for (const m of media) {
      if (!Array.isArray(m)) continue;
      const url = firstUrl(m);
      if (!url) continue;
      const [width, height] = size(m) || [0, 0];
      const meta = titles.find(t => Array.isArray(t) && Array.isArray(t[3]) && t[3][4] === m[0]);
      out.push({mediaId: typeof m[0] === 'string' ? m[0] : '', url, width, height, title: typeof meta?.[3]?.[0] === 'string' ? meta[3][0] : ''});
    }
    return out;
  }

   
   
  async function pageSendImageRequest(freqWithMark, mark, action, expectedProject, rpc = 'ogiZ0b') {
    try {
      const wiz = window.WIZ_global_data || {};
      const at = wiz.SNlM0e, sid = wiz.FdrFJe, bl = wiz.cfb2h;
      if (typeof at !== 'string' || !at || typeof bl !== 'string' || !/^boq_labs-ai-sandbox-frontend_/.test(bl)) return {ok: false, sent: false, error: 'Flow page data not found (Flow changed)'};
      const project = location.pathname.match(/\/project\/([0-9a-f-]{36})/)?.[1];
      if (!project || project !== expectedProject) return {ok: false, sent: false, error: 'the Flow project changed'};
      let freq = freqWithMark;
       
      if (action) {
        const ent = window.grecaptcha?.enterprise;
        const src = [...document.scripts].map(s => s.src).find(s => /recaptcha\/enterprise\.js\?/.test(s)) || '';
        const key = (src.match(/[?&]render=([^&]+)/) || [])[1];
        if (!ent?.execute || !key) return {ok: false, sent: false, error: 'Flow reCAPTCHA not ready'};
        await new Promise(resolve => ent.ready ? ent.ready(resolve) : resolve());
        const token = await ent.execute(decodeURIComponent(key), {action});
        if (typeof token !== 'string' || token.length < 100 || !/^[\w.-]+$/.test(token)) return {ok: false, sent: false, error: 'Flow reCAPTCHA gave no token'};
        freq = freqWithMark.split(JSON.stringify(mark).slice(1, -1)).join(token);
      } else if (freqWithMark.includes(JSON.stringify(mark).slice(1, -1))) return {ok: false, sent: false, error: 'a read must not carry a token mark'};
      const reqid = 100000 + Math.floor(Math.random() * 800000);
      if (!/^[A-Za-z0-9]{4,8}$/.test(String(rpc))) return {ok: false, sent: false, error: 'bad request name'};
      const url = `/_/AiSandboxAngularFrontend/data/batchexecute?rpcids=${rpc}&source-path=${encodeURIComponent('/project/' + project)}`
        + `&bl=${encodeURIComponent(bl)}${sid ? `&f.sid=${encodeURIComponent(sid)}` : ''}&hl=en&_reqid=${reqid}&rt=c`;
      const body = new URLSearchParams({'f.req': freq, at}).toString() + '&';
      const r = await fetch(url, {method: 'POST', credentials: 'include', headers: {'content-type': 'application/x-www-form-urlencoded;charset=UTF-8', 'x-same-domain': '1'}, body});
      const text = await r.text();
      return {ok: r.ok, sent: true, status: r.status, text: text.slice(0, 200000)};
    } catch (e) {
      return {ok: false, sent: null, error: String(e?.message || e).slice(0, 200)};
    }
  }

   
   
   
   
   
  function pageBoard(op, data = {}) {
    const ID = 'oxflow-fast-board';
    let board = document.getElementById(ID);
     
     
    if (op === 'font') {
      if (globalThis.__oxFlowInter) return {ok: true};
      try {
        const bin = atob(String(data.b64 || '')), bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const face = new FontFace('0xFlow Inter', bytes.buffer, {weight: '100 900'});
        return face.load().then(loaded => { document.fonts.add(loaded); globalThis.__oxFlowInter = true; return {ok: true}; }, e => ({ok: false, error: String(e)}));
      } catch (e) { return {ok: false, error: String(e)}; }
    }
    if (op === 'close' || op === 'hide') {
      if (board) { clearInterval(board.__timer); clearInterval(board.__countdown); board.remove(); }
      return {ok: true, had: !!board};
    }
    if (!board) {
      board = document.createElement('div');
      board.id = ID;
      const css = [
        `#${ID}{position:fixed;inset:0;z-index:2147483646;background:#100e1b;color:#f3f1fc;font:1.15vw/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;flex-direction:column}`,
        `#${ID} .ox-head{display:flex;align-items:center;gap:.8vw;padding:.8vw 1.1vw;border-bottom:1px solid #40365f;background:#191827;flex-wrap:wrap}`,
        `#${ID} .ox-brand{font-family:"0xFlow Inter","Segoe UI",Arial,sans-serif;font-weight:700;font-size:1.75vw;letter-spacing:-.01em;color:#f3f1fc}`,
        `#${ID} .ox-count{background:#2a2140;color:#d9cdf7;border-radius:999px;padding:.15em .7em;font-weight:700}`,
        `#${ID} .ox-chip{border:1px solid #bba8ff66;color:#bba8ff;background:#2a214080;border-radius:999px;padding:.2em .75em;font-weight:700}`,
        `#${ID} .ox-note{color:#aaa6bd;margin-left:auto}`,
        `#${ID} .ox-x{background:#2a2140;border:1px solid #40365f;color:#e6defc;border-radius:8px;padding:.3em .8em;cursor:pointer;font:inherit}`,
        `#${ID} .ox-grid{flex:1 1 0;min-height:0;overflow:auto;padding:14px;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-auto-rows:max-content;gap:12px;align-content:start}`,
         
         
        `#${ID} .ox-tile{position:relative;height:0;padding-bottom:177.78%;border:1px solid #40365f;border-radius:12px;overflow:hidden;background:radial-gradient(120% 80% at 30% 20%,#2a2140,#100e1b)}`,
        `#${ID} .ox-tile.wide{padding-bottom:56.25%}`,
         
        `#${ID} .ox-tile:not(.done):not(.queued):not(.failed){border-color:#bba8ff99;box-shadow:0 0 0 1px #bba8ff33,0 0 18px #a77dff22}`,
         
         
        `#${ID} .ox-grid.wide{grid-template-columns:repeat(3,minmax(0,1fr))}`,
        `#${ID} .ox-tile img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}`,
        `#${ID} .ox-num{position:absolute;top:.75vw;left:.75vw;font-size:.9vw;font-weight:700;text-shadow:0 1px 3px #000}`,
        `#${ID} .ox-state{position:absolute;top:.6vw;right:.6vw;font-size:.9vw;font-weight:700;border-radius:6px;padding:.15em .55em;background:#2a2140;color:#d9cdf7;border:1px solid #bba8ff66}`,
        `#${ID} .ox-tile.done .ox-state{background:#14352a;color:#8fe6bd;border-color:#29b36b66}`,
        `#${ID} .ox-tile.failed .ox-state{background:#4a1520;color:#ffb3c0;border-color:#8a2a3a}`,
        `#${ID} .ox-tile.repairing .ox-state,#${ID} .ox-tile.repairwait .ox-state,#${ID} .ox-tile.retrying .ox-state{background:#4a3510;color:#ffd58a;border-color:#8a6a2a}`,
        `#${ID} .ox-mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.6vw;font-size:.9vw;font-family:ui-monospace,Consolas,monospace}`,
        `#${ID} .ox-spin{width:2vw;height:2vw;border-radius:50%;border:.25vw solid #3a3157;border-top-color:#bba8ff;animation:oxspin 1s linear infinite}`,
        `#${ID} .ox-tile.done .ox-mid,#${ID} .ox-tile.failed .ox-spin,#${ID} .ox-tile.queued .ox-spin{display:none}`,
        `#${ID} .ox-tile.queued{border-color:#2c2645;background:#141221}`,
        `#${ID} .ox-tile.queued .ox-state{background:#1f1c30;color:#aaa6bd;border-color:#40365f}`,
        `#${ID} .ox-tile.queued .ox-time{color:#6f6a86}`,
        `#${ID} .ox-foot{position:absolute;left:0;right:0;bottom:0;padding:.45vw .75vw;font-size:.95vw;background:linear-gradient(transparent,#000a);display:flex;justify-content:space-between}`,
        '@keyframes oxspin{to{transform:rotate(360deg)}}',
      ].join('\n');
      const style = document.createElement('style'); style.textContent = css; board.appendChild(style);
      const head = document.createElement('div'); head.className = 'ox-head';
      for (const [cls, text] of [['ox-brand', '0xFlow'], ['', 'Beast mode results'], ['ox-count', '0'], ['ox-chip', 'Generating'], ['ox-note', "Flow's own grid shows these when the run ends."]]) {
        const span = document.createElement('span'); if (cls) span.className = cls; span.textContent = text; head.appendChild(span);
      }
      const hide = document.createElement('button'); hide.type = 'button'; hide.className = 'ox-x'; hide.textContent = 'Hide';
      hide.addEventListener('click', () => { clearInterval(board.__timer); clearInterval(board.__countdown); board.remove(); });
      head.appendChild(hide);
      const gridEl = document.createElement('div'); gridEl.className = 'ox-grid';
      board.append(head, gridEl);
      document.documentElement.appendChild(board);
      board.__timer = setInterval(() => {
        for (const t of board.querySelectorAll('.ox-tile:not(.done):not(.failed):not(.queued):not(.repairing):not(.repairwait):not(.retrying)')) {
          const sec = Math.max(0, Math.floor((Date.now() - Number(t.dataset.start)) / 1000));
          t.querySelector('.ox-time').textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
        }
      }, 1000);
    }
    const grid = board.querySelector('.ox-grid');
     
     
    if (data.run && board.dataset.run !== String(data.run)) {
      if (board.dataset.run) grid.replaceChildren();
      board.dataset.run = String(data.run);
      grid.classList.remove('wide');
    }
    if (op === 'countdown') {
       
      clearInterval(board.__countdown);
      const until = Date.now() + Math.max(0, Number(data.seconds) || 0) * 1000;
      const show = () => {
        const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
        board.querySelector('.ox-chip').textContent = 'Finished';
        board.querySelector('.ox-note').textContent = `Flow reloads in ${left} s to show these in its own grid.`;
        if (!left) clearInterval(board.__countdown);
      };
      show(); board.__countdown = setInterval(show, 250);
       
      for (const t of grid.querySelectorAll('.ox-tile.queued, .ox-tile.uploading')) {
        t.classList.remove('uploading'); t.classList.add('queued');
        t.querySelector('.ox-state').textContent = 'Not run'; t.querySelector('.ox-time').textContent = '';
      }
      return {ok: true};
    }
    if (board.__countdown) { clearInterval(board.__countdown); board.__countdown = null; board.querySelector('.ox-note').textContent = "Flow's own grid shows these when the run ends."; }
    const makeTile = key => {
      const tile = document.createElement('div');
      tile.className = 'ox-tile';
      tile.dataset.id = key; tile.dataset.start = String(Date.now());
      const mid = document.createElement('div'); mid.className = 'ox-mid';
      const spin = document.createElement('div'); spin.className = 'ox-spin';
      const time = document.createElement('div'); time.className = 'ox-time'; time.textContent = '00:00';
      mid.append(spin, time);
      const num = document.createElement('span'); num.className = 'ox-num';
      const state = document.createElement('span'); state.className = 'ox-state'; state.textContent = 'Processing';
      const foot = document.createElement('div'); foot.className = 'ox-foot';
      const model = document.createElement('span'); model.className = 'ox-model';
      const ratio = document.createElement('span'); ratio.className = 'ox-ratio';
      foot.append(model, ratio);
      tile.append(mid, num, state, foot);
      grid.appendChild(tile);
      return tile;
    };
    const fill = (tile, info) => {
      tile.classList.toggle('wide', info.ratio === '16:9');
      grid.classList.toggle('wide', info.ratio === '16:9');
      tile.querySelector('.ox-num').textContent = info.label || tile.dataset.id;
      tile.querySelector('.ox-model').textContent = info.model || '';
      tile.querySelector('.ox-ratio').textContent = info.ratio || '';
    };
    const key = String(data.id || '');
    let tile = [...grid.children].find(t => t.dataset.id === key);
     
    if (data.existingOnly) {
      if (!tile) return {ok: true, missing: true};
      const words = {repairing: ['Repairing', 'fixing the prompt'], repairwait: ['Flagged', 'repair is next'], retrying: ['Retrying', 'sending again soon'], failed: ['Failed', 'see the panel']}[data.state];
      if (!words) return {ok: true};
      tile.classList.remove('done', 'failed', 'repairing', 'repairwait', 'retrying', 'queued', 'uploading');
      tile.classList.add(data.state);
      tile.querySelector('.ox-state').textContent = words[0]; tile.querySelector('.ox-time').textContent = words[1];
      return {ok: true};
    }
     
    if (tile && ['uploading', 'processing'].includes(data.state)) {
      tile.classList.remove('failed', 'repairing', 'repairwait', 'retrying');
      tile.querySelector('img')?.remove(); tile.dataset.start = String(Date.now());
      tile.querySelector('.ox-state').textContent = 'Processing'; tile.querySelector('.ox-time').textContent = '00:00';
    }
    if (data.remove) tile?.remove();
    else {
      if (tile?.classList.contains('queued')) {
         
        tile.classList.remove('queued'); tile.dataset.start = String(Date.now());
        tile.querySelector('.ox-state').textContent = 'Processing'; tile.querySelector('.ox-time').textContent = '00:00';
      }
      if (!tile && key) tile = makeTile(key);
      if (tile) fill(tile, {...data, label: data.label || key});
       
      if (tile && data.state === 'uploading') { tile.classList.add('uploading'); tile.querySelector('.ox-state').textContent = 'Uploading'; }
      else if (tile?.classList.contains('uploading') && data.state === 'processing') { tile.classList.remove('uploading'); tile.querySelector('.ox-state').textContent = 'Processing'; }
      if (!tile) {   }
      else if (data.state === 'done') {
        tile.classList.add('done'); tile.querySelector('.ox-state').textContent = 'Saved';
        if (/^https:\/\/(?:flow-content\.google|flow\.google\.com\/asb)\//.test(String(data.src || '')) && !tile.querySelector('img')) {
          const img = document.createElement('img'); img.alt = ''; img.src = data.src; tile.insertBefore(img, tile.firstChild);
        }
      } else if (data.state === 'failed') {
        tile.classList.add('failed'); tile.querySelector('.ox-state').textContent = 'Failed';
        tile.querySelector('.ox-time').textContent = 'see the panel';
      }
    }
     
    for (const next of Array.isArray(data.queued) ? data.queued : []) {
      const nextKey = String(next?.id || '');
      if (!nextKey || [...grid.children].some(t => t.dataset.id === nextKey)) continue;
      const queuedTile = makeTile(nextKey); queuedTile.classList.add('queued');
      queuedTile.querySelector('.ox-state').textContent = 'In queue'; queuedTile.querySelector('.ox-time').textContent = 'waiting';
      fill(queuedTile, {...data, ...next, label: next.label});
    }
    const tiles = [...grid.children];
    board.querySelector('.ox-count').textContent = `${tiles.filter(t => t.classList.contains('done')).length}/${tiles.length}`;
    const busy = tiles.some(t => !t.classList.contains('done') && !t.classList.contains('failed'));
    board.querySelector('.ox-chip').textContent = busy ? 'Generating' : 'Finished';
    if (!tiles.length) { clearInterval(board.__timer); board.remove(); }
    return {ok: true, needFont: !globalThis.__oxFlowInter};
  }

  const boardTabs = new Set();       
  const savedTabs = new Set();       
   
  function tileLabel(item) { return '#' + (Number.isInteger(item?.index) && item.index > 0 ? item.index : String(item?.id || '').replace(/^p0*/, '')); }
   
  function queuedTiles(list, current, ctx = {}) {
    return (Array.isArray(list) ? list : [])
       
       
      .filter(entry => entry && entry !== current && entry.id !== current?.id && ['pending', 'running'].includes(entry.status)
        && !unsupportedReason({settings: ctx.settings || {}, item: entry, mobile: !!ctx.mobile}))
      .slice(0, 200).map(entry => ({id: entry.id, label: tileLabel(entry)}));
  }
  let closeTimer = null;
   
   
  const boardOff = new Set();
  const parallelRun = () => typeof flowParallelCount === 'function' && flowParallelCount() > 1;
   
  let interFont = null;
  function interFontB64() {
    if (!interFont) interFont = (async () => {
      try {
        const buf = new Uint8Array(await (await fetch(chrome.runtime.getURL('assets/fonts/InterVariable.woff2'))).arrayBuffer());
        let bin = '';
        for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
        return btoa(bin);
      } catch { return ''; }
    })();
    return interFont;
  }
  async function boardTile(tab, item, state, extra = {}) {
    if (boardOff.has(tab?.id)) {
      if (parallelRun()) return;
      boardOff.delete(tab.id);    
    }
    try {
       
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
      const model = settings.mode === 'frame-to-video' ? (item.fastModel || currentVideoModel(settings.flowModel) || 'Flow video') : (settings.flowImageModel || 'Nano Banana 2');
      const ratio = settings.aspectRatio === 'landscape' ? '16:9' : settings.aspectRatio === 'square' ? '1:1' : '9:16';
      const queued = ['processing', 'uploading'].includes(state) && typeof queue !== 'undefined' ? queuedTiles(queue, item, {settings, mobile: false}) : [];
      const run = typeof runToken !== 'undefined' ? String(runToken) : '';
      if (!extra.remove) { tileTabs.set(item.id, tab.id); tileStates.set(item.id, state); } else tileTabs.delete(item.id);
      const shown = await exec(tab.id, pageBoard, ['tile', {id: item.id, label: tileLabel(item), model, ratio, state, queued, run, ...extra}]);
      if (shown?.needFont) { const b64 = await interFontB64(); if (b64) await exec(tab.id, pageBoard, ['font', {b64}]); }
      boardTabs.add(tab.id);
    } catch {   }
  }
   
   
  const tileTabs = new Map(), tileStates = new Map();
  function boardStateFor(item) {
    if (item.status === 'error') return 'failed';
     
    if (/waiting for another repair/i.test(String(item.detail || ''))) return 'repairwait';
    if (item.status === 'running' && /\brepair/i.test(String(item.detail || ''))) return 'repairing';
    if (item.status === 'pending' && (item.repairPendingError || /repair/i.test(String(item.detail || '')))) return 'repairing';
    if (item.status === 'pending' && item.retryAt) return 'retrying';
    return '';
  }
  function syncBoard(items) {
    if (!tileTabs.size || !Array.isArray(items)) return;
    for (const item of items) {
      const tabId = tileTabs.get(item?.id);
      if (tabId == null || boardOff.has(tabId)) continue;
      const state = boardStateFor(item);
       
      if (!state || state === tileStates.get(item.id) || ['uploading', 'processing', 'done'].includes(tileStates.get(item.id))) continue;
      tileStates.set(item.id, state);
      exec(tabId, pageBoard, ['tile', {id: item.id, state, existingOnly: true}]).catch(() => null);
    }
  }
   
  async function hideBoard(tab) {
    if (!tab?.id) return;
    boardOff.add(tab.id);
    if (!boardTabs.has(tab.id)) return;
     
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
    await exec(tab.id, pageBoard, ['hide']).catch(() => null);
  }
   
   
  const CLOSE_DELAY_MS = 10000;
  async function closeBoards({delayMs = CLOSE_DELAY_MS} = {}) {
    boardOff.clear();
    if (!boardTabs.size) return;
    if (closeTimer) clearTimeout(closeTimer);
    for (const tabId of boardTabs) await exec(tabId, pageBoard, ['countdown', {seconds: Math.round(delayMs / 1000)}]).catch(() => null);
    if (delayMs <= 0) return finishBoards();
    closeTimer = setTimeout(() => { closeTimer = null; finishBoards().catch(() => {}); }, delayMs);
  }
  async function finishBoards() {
    const tabs = [...boardTabs], reload = new Set(savedTabs);
    boardTabs.clear(); savedTabs.clear(); tileTabs.clear(); tileStates.clear();
    for (const tabId of tabs) {
      await exec(tabId, pageBoard, ['close']).catch(() => null);
      if (reload.has(tabId)) {
        try { await chrome.tabs.reload(tabId); log('Fast mode: Flow page reloaded so its grid shows the new images.'); } catch {   }
      }
    }
  }

   
  const uploadedRefs = new Map();
  function referenceKey(projectId, {name = '', base64 = ''} = {}) {
    let h = 2166136261;
    for (let i = 0; i < base64.length; i += 7) { h ^= base64.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return `${projectId}|${name}|${base64.length}|${h.toString(16)}`;
  }
  async function uploadReference(tab, projectId, file) {
    const key = referenceKey(projectId, file);
    if (uploadedRefs.has(key)) return {id: uploadedRefs.get(key)};
    let payload;
    try { payload = buildUploadPayload({projectId, base64: file.base64, mime: file.type || 'image/png', name: file.name}); }
    catch (e) { return {id: '', error: String(e?.message || e)}; }
    const sent = await exec(tab.id, pageSendImageRequest, [buildFreq(payload, UPLOAD_RPC), TOKEN_MARK, UPLOAD_ACTION, projectId, UPLOAD_RPC], 'MAIN')
      .catch(e => ({ok: false, sent: null, error: String(e?.message || e)}));
    if (!sent?.ok || !sent.text) return {id: '', error: sent?.error || `Flow answered ${sent?.status || 'nothing'}`};
    const reply = parseBatchReply(sent.text, UPLOAD_RPC);
    const id = reply.error ? '' : uploadedMediaId(reply.inner);
    if (!id) {
       
       
      const mapped = failureFromReply(sent.text);
      const refused = MAPPED_FAILURE.test(mapped) && !/^Flow generation failed:/.test(mapped) ? `${mapped}, picture ${file.name}` : '';
      return {id: '', error: reply.error || 'no media id in the reply', refused};
    }
    uploadedRefs.set(key, id);
    log(`Fast mode: uploaded reference ${file.name} to Flow.`);
    return {id};
  }

   
   
   
  async function runFastImage(tab, item, token, markSubmitted) {
    if (settings.mode === 'frame-to-video' || settings.mode === 'ingredients-to-video') return runFastVideo(tab, item, token, markSubmitted);
    const projectId = flowProjectKey((await chrome.tabs.get(tab.id).catch(() => tab))?.url);
    if (!isProjectId(projectId)) { log(`${item.id}: fast mode not used (no Flow project open); using the normal path.`); await hideBoard(tab); return false; }
    let prompt = String(item.generationText || item.text || '');
    let references = [];
    if (settings.mode === 'image-to-image') {
      const pictures = typeof imagesForItem === 'function' ? imagesForItem(item) : [];
      if (pictures.length > MAX_REFERENCES) { log(`${item.id}: fast mode not used (more than ${MAX_REFERENCES} reference pictures); using the normal path.`); await hideBoard(tab); return false; }
      item.detail = pictures.length ? `fast mode: uploading ${pictures.length} reference picture(s)` : item.detail; renderQueue();
       
      if (pictures.length) await boardTile(tab, item, 'uploading');
      const files = [];
       
      let segments = null;
      if (/@[\p{L}\p{N}_-]+/u.test(prompt)) {
        try { segments = P().promptReferenceSegments(prompt, pictures.map(picture => picture.name)); }
        catch (error) { log(`${item.id}: fast mode not used (${error.message}); using the normal path.`); await hideBoard(tab); return false; }
      }
      const idsByName = new Map();
      for (const picture of pictures) {
        assertRunActive(token);
        const {b64, type} = dataUrlToB64(picture.dataUrl);
        const got = await uploadReference(tab, projectId, {name: picture.name, base64: b64, type});
         
         
        if (got.refused) { await boardTile(tab, item, 'failed'); throw new Error(got.refused); }
        if (!got.id) { log(`${item.id}: fast mode not used (reference upload: ${got.error}); using the normal path.`); await hideBoard(tab); return false; }
        if (!references.includes(got.id)) references.push(got.id);
        files.push({name: picture.name}); idsByName.set(picture.name, got.id);
      }
      if (segments) prompt = promptParts(segments, idsByName);
      else if (files.length && typeof buildPromptForItem === 'function') prompt = buildPromptForItem(item, files);
    }
    const payload = buildImagePayload({prompt, projectId, model: settings.flowImageModel || '', aspectRatio: settings.aspectRatio, count: 1, references});
    await flowPacePause(settings.flowPace, 'generate');
    assertRunActive(token);
    if (quotaStop) throw new Error('Flow quota pause: no new submission');
    item.detail = 'fast mode: sending to Flow'; renderQueue();
    await boardTile(tab, item, 'processing');
    markSubmitted();
    let image = null;
    try {
      const sent = await exec(tab.id, pageSendImageRequest, [buildFreq(payload), TOKEN_MARK, RECAPTCHA_ACTION, projectId], 'MAIN')
        .catch(e => ({ok: false, sent: null, error: String(e?.message || e)}));
      if (sent?.sent === false) {
        log(`${item.id}: fast mode not used (${sent.error}); nothing was sent, using the normal path.`);
        await boardTile(tab, item, '', {remove: true});
        await hideBoard(tab);
        return false;
      }
      if (!sent?.sent) throw new Error(`Flow fast mode could not confirm the request (${sent?.error || 'no answer'}). Check Flow for a new image before Retry; it was not sent a second time.`);
      if (!sent.ok) throw new Error(`Flow fast mode: Flow answered ${sent.status}. Check Flow before Retry; it was not sent a second time.`);
      const reply = parseBatchReply(sent.text);
      const images = reply.error ? [] : extractImages(reply.inner);
      const refused = images.length ? '' : failureFromReply(sent.text);
      if (refused) throw new Error(refused);
      if (reply.error) throw new Error(`Flow fast mode: ${reply.error}. Check Flow before Retry; it was not sent a second time.`);
      if (!images.length) throw new Error('Flow fast mode: Flow answered without an image (the prompt may have been refused). Check Flow before Retry.');
      image = images[0];
      savedTabs.add(tab.id);
      log(`${item.id}: fast mode image ready: ${image.title || 'untitled'} (${image.width}x${image.height}).`);
      if (typeof reportRepairOutcome === 'function') reportRepairOutcome(item, {passed: true});
      if (autoDownloadOff('image', item)) { finishWithoutDownload(item, 'Flow', 'image'); renderQueue(); await boardTile(tab, item, 'done', {src: image.url}); return true; }
      item.detail = 'fast mode: downloading the image'; renderQueue();
      const buf = await downloadMediaBuffer(tab.id, {src: image.url, host: 'flow-content.google'}, item.id);
      if (buf.byteLength < 10 * 1024) throw new Error(`Flow fast mode: refusing to save, the image is only ${buf.byteLength} bytes`);
      if (!P().bufferHasImageSignature(buf)) throw new Error('Flow fast mode: refusing to save, the downloaded bytes do not look like an image');
      const fingerprint = await flowImageFingerprint(buf);
      const owner = flowSavedImages.get(fingerprint);
      if (owner && owner !== item.id) throw new Error(`Flow fast mode: refusing to save, this is the same picture already saved for ${owner}.`);
      flowSavedImages.set(fingerprint, item.id);
      item.detail = 'saving output'; renderQueue();
      const saved = await saveOutput(item, buf, guessImageExt(buf, ''), platformFileName(image.url));
      item.status = 'done';
      try { window.flowStatusReport?.saved(tab?.url); } catch {}
      item.outputName = saved.name; item.savedWhere = saved.where;
      if (typeof reportRepairOutcome === 'function') reportRepairOutcome(item);
      const size = buf.byteLength >= 1048576 ? `${(buf.byteLength / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(buf.byteLength / 1024))} KB`;
      item.detail = `saved ${saved.name} (${size}) → ${saved.where} (fast mode)`;
      renderQueue();
      log(`${item.id}: done - ${saved.name} (${size}) → ${saved.where} (fast mode).`);
      await boardTile(tab, item, 'done', {src: image.url});
      return true;
    } catch (e) {
      await boardTile(tab, item, 'failed', image ? {src: image.url} : {});
      throw afterSendError(e, 'image');
    }
  }

   
  async function pictureSize(dataUrl) {
    const blob = await (await fetch(dataUrl)).blob();
    const bitmap = await createImageBitmap(blob);
    try { return {width: bitmap.width, height: bitmap.height}; } finally { bitmap.close?.(); }
  }
   
  async function pageRead(tab, rpc, payload, projectId) {
    const r = await exec(tab.id, pageSendImageRequest, [buildFreq(payload, rpc), TOKEN_MARK, '', projectId, rpc], 'MAIN')
      .catch(e => ({ok: false, error: String(e?.message || e)}));
    if (!r?.ok || !r.text) return {inner: null, error: r?.error || `Flow answered ${r?.status || 'nothing'}`};
    return parseBatchReply(r.text, rpc);
  }

   
   
   
  async function runFastVideo(tab, item, token, markSubmitted) {
    const normalPath = async why => { log(`${item.id}: fast mode not used (${why}); using the normal path.`); await hideBoard(tab); return false; };
    const firstLast = wantsEndFrame(settings);
    const ingredients = settings.mode === 'ingredients-to-video';
     
    const normal = firstLast
      ? async why => { await hideBoard(tab); throw new Error(`Flow fast mode: the end frame could not be used (${why}); nothing was sent.`); }
      : normalPath;
    const projectId = flowProjectKey((await chrome.tabs.get(tab.id).catch(() => tab))?.url);
    if (!isProjectId(projectId)) return normal('no Flow project open');
    let model = currentVideoModel(settings.flowModel);
    const seconds = Number(settings.flowDurationSeconds) || 8;
    if (!model) {
       
      const familyId = await exec(tab.id, pageFlowVideoFamily, [FLOW_SETTINGS_KEY]).catch(() => '');
      model = currentVideoModel(modelForFamily(familyId));
      if (!model) return normal(`Flow's current model${familyId ? ` (${familyId})` : ''} is not supported yet (Omni 1.2 Flash${ingredients ? '' : ' or Omni 1.1 Flash'})`);
      const why = videoModelReason(model, settings, ingredients);
      if (why) return normal(why);
      log(`${item.id}: fast mode uses Flow's current model, ${model}.`);
    }
    const modelKey = ingredients
      ? ingredientsModelKey(model, seconds, settings.videoGenerationResolution || '720p', settings.aspectRatio)
      : videoModelKey(model, seconds, settings.videoGenerationResolution || '720p', firstLast);
    if (!modelKey) return normal(`${model} ${seconds} s${ingredients ? ' with ingredients' : ''} not recorded`);
    item.fastModel = model;    
    const pictures = typeof imagesForItem === 'function' ? imagesForItem(item) : [];
    if (ingredients) {
      if (!pictures.length) return normal('no ingredient pictures');
      if (pictures.length > MAX_INGREDIENTS) return normal(`more than ${MAX_INGREDIENTS} ingredient pictures`);
    } else if (pictures.length !== 1) return normal(pictures.length ? 'more than one frame' : 'no start frame');
    const end = firstLast && typeof endFrameForItem === 'function' ? endFrameForItem(item) : null;
    if (firstLast && !end) return normal('no end frame: Start + End frame needs 2 pictures per prompt');
    const frames = ingredients
      ? pictures.map((picture, i) => ({picture, what: `ingredient ${i + 1} (${picture.name})`}))
      : [{picture: pictures[0], what: 'start frame'}];
    if (end) frames.push({picture: end, what: 'end frame'});
     
    for (const frame of ingredients ? [] : frames) {
      try {
        const {width, height} = await pictureSize(frame.picture.dataUrl);
        frame.crop = frameCrop(width, height, VIDEO_RATIO[settings.aspectRatio]);
      } catch (e) { return normal(`${frame.what}: ${e.message}`); }
    }
     
     
     
    let reuse = item.fastKept || null;
    if (reuse) {
      const why = keptReuseProblem(reuse, item, projectId);
      if (why) { item.fastKept = null; reuse = null; log(`${item.id}: the finished video is not reused (${why}); making a new one.`); }
    }
    let payload = null;
    const rpc = ingredients ? INGREDIENTS_RPC : firstLast ? FIRST_LAST_RPC : VIDEO_RPC;
    if (!reuse) {
       
      await boardTile(tab, item, 'uploading');
      for (const frame of frames) {
        assertRunActive(token);
        item.detail = `fast mode: uploading the ${frame.what}`; renderQueue();
        const {b64, type} = dataUrlToB64(frame.picture.dataUrl);
        const got = await uploadReference(tab, projectId, {name: frame.picture.name, base64: b64, type});
        if (got.refused) { await boardTile(tab, item, 'failed'); throw new Error(`${got.refused} (${frame.what})`); }
        if (!got.id) return normal(`${frame.what} upload: ${got.error}`);
        frame.id = got.id;
      }
      if (ingredients) {
         
        const files = frames.map(frame => ({name: frame.picture.name}));
        const text = String(item.generationText || item.text || '');
        let prompt, references = [...new Set(frames.map(frame => frame.id))];
        try {
          if (/@[\p{L}\p{N}_-]+/u.test(text)) {
             
             
            const segments = P().promptReferenceSegments(text, files.map(file => file.name));
            const idsByName = new Map(frames.map(frame => [frame.picture.name, frame.id]));
            prompt = promptParts(segments, idsByName);
            const mentioned = segments.filter(s => s.type === 'photo').map(s => idsByName.get(s.name));
            references = [...new Set([...mentioned, ...references])];
          } else prompt = typeof buildPromptForItem === 'function' ? buildPromptForItem(item, files) : text;
          payload = buildIngredientsPayload({prompt, projectId, modelKey, references, aspectRatio: settings.aspectRatio});
        }
        catch (e) { return normal(e.message); }
      } else payload = buildVideoPayload({prompt: String(item.generationText || item.text || ''), projectId, modelKey, frameId: frames[0].id, crop: frames[0].crop,
        endFrameId: end ? frames[1].id : undefined, endCrop: end ? frames[1].crop : undefined, aspectRatio: settings.aspectRatio});
      await flowPacePause(settings.flowPace, 'generate');
      assertRunActive(token);
      if (quotaStop) throw new Error('Flow quota pause: no new submission');
      item.detail = 'fast mode: sending to Flow'; renderQueue();
      await boardTile(tab, item, 'processing');
      markSubmitted();
    } else {
      assertRunActive(token);
      await boardTile(tab, item, 'processing');
      item.detail = 'fast mode: saving the video that is already finished in Flow (no new generation)'; renderQueue();
      log(`${item.id}: Retry saves the video that is already finished in Flow; no new generation, no credits.`);
    }
    let poster = '';
    try {
       
       
       
      const waitDone = async (id, what, mapFailure = false) => {
        const started = Date.now();
        let readFails = 0, odd = 0;
        for (;;) {
          await sleep(5000);
          assertRunActive(token);
          const poll = await pageRead(tab, POLL_RPC, [null, null, [[id]]], projectId);
          const record = poll.error ? null : pollRecord(poll.inner, id);
          const status = videoStatus(record);
          if (status === VIDEO_DONE) return;
          const mapped = mapFailure ? failureFromStatus(record) : '';
          if (mapped) throw new Error(mapped);
          if (status === null) { if (++readFails >= 6) throw new Error(`Flow fast mode: could not read the ${what} status (${poll.error || 'no record'}). Check Flow; it was not sent a second time.`); }
          else if (!VIDEO_WAITING.includes(status)) { readFails = 0; if (++odd >= 2) throw new Error(`Flow fast mode: Flow stopped the ${what} (status ${status}; it may have been refused). Check Flow before Retry; it was not sent a second time.`); }
          else { readFails = 0; odd = 0; }
          if (Date.now() - started > VIDEO_TIMEOUT_MS) throw new Error(`Flow fast mode: the ${what} was not finished after 15 minutes. Check Flow; it was not sent a second time.`);
          item.detail = `fast mode: Flow is making the ${what} (${Math.round((Date.now() - started) / 1000)} s)`; renderQueue();
        }
      };
      const readFile = async (id, what) => {
        const media = await pageRead(tab, MEDIA_RPC, [id], projectId);
        const file = media.error ? null : videoFileUrl(media.inner);
        if (!file) throw new Error(`Flow fast mode: the ${what} is finished but its link was not found (${media.error || 'no link'}). It is in Flow; download it there.`);
        return file;
      };
      let mediaId, workflowId, generated;
      if (reuse) {
        ({videoId: mediaId, workflowId, generated} = reuse);
      } else {
        const sent = await exec(tab.id, pageSendImageRequest, [buildFreq(payload, rpc), TOKEN_MARK, VIDEO_ACTION, projectId, rpc], 'MAIN')
          .catch(e => ({ok: false, sent: null, error: String(e?.message || e)}));
        if (sent?.sent === false) {
          await boardTile(tab, item, '', {remove: true});
          if (firstLast) { await hideBoard(tab); throw new Error(`Flow fast mode: the end-frame video could not be sent (${sent.error}); nothing was sent.`); }
          log(`${item.id}: fast mode not used (${sent.error}); nothing was sent, using the normal path.`);
          await hideBoard(tab);
          return false;
        }
        if (!sent?.sent) throw new Error(`Flow fast mode could not confirm the video request (${sent?.error || 'no answer'}). Check Flow for a new video before Retry; it was not sent a second time.`);
        if (!sent.ok) throw new Error(`Flow fast mode: Flow answered ${sent.status}. Check Flow before Retry; it was not sent a second time.`);
        const reply = parseBatchReply(sent.text, rpc);
        mediaId = reply.error ? '' : videoMediaId(reply.inner);
        const refused = mediaId ? '' : failureFromReply(sent.text);
        if (refused) throw new Error(refused);
        if (reply.error) throw new Error(`Flow fast mode: ${reply.error}. Check Flow before Retry; it was not sent a second time.`);
        if (!mediaId) throw new Error('Flow fast mode: Flow answered without a video (the prompt may have been refused). Check Flow before Retry.');
        workflowId = videoWorkflowId(reply.inner);
        generated = settings.videoGenerationResolution || '720p';
        savedTabs.add(tab.id);
        log(`${item.id}: fast mode video started in Flow (${model}, ${seconds} s${ingredients ? `, ${frames.length} ingredient${frames.length === 1 ? '' : 's'}` : ''}).`);
        await waitDone(mediaId, 'video', true);
        if (typeof reportRepairOutcome === 'function') reportRepairOutcome(item, {passed: true});
      }
       
      item.fastKept = {videoId: mediaId, workflowId, generated, project: projectId, text: item.text, at: reuse?.at || Date.now()};
      let file = await readFile(mediaId, 'video');
      poster = file.poster;
      log(`${item.id}: fast mode video ready.`);
      if (autoDownloadOff('video', item)) { item.fastKept = null; finishWithoutDownload(item, 'Flow', 'video'); renderQueue(); await boardTile(tab, item, 'done', {src: poster}); return true; }
       
      const to = String(settings.videoResolution || '');
      if (UPSCALES[to] && UPSCALES[to].from === generated) {
        const up = buildUpscalePayload({projectId, videoId: mediaId, workflowId, aspectRatio: settings.aspectRatio, to});
        item.detail = `fast mode: asking Flow for the ${to} upscale`; renderQueue();
        assertRunActive(token);
        const sentUp = await exec(tab.id, pageSendImageRequest, [buildFreq(up, UPSCALE_RPC), TOKEN_MARK, VIDEO_ACTION, projectId, UPSCALE_RPC], 'MAIN')
          .catch(e => ({ok: false, sent: null, error: String(e?.message || e)}));
        if (!sentUp?.ok) throw new Error(`the ${to} upscale request failed (${sentUp?.error || sentUp?.status || 'no answer'})`);
        const upReply = parseBatchReply(sentUp.text, UPSCALE_RPC);
        if (upReply.error) throw new Error(`Flow refused the ${to} upscale (${upReply.error})`);
        const upId = upscaleMediaId(upReply.inner, mediaId);
        log(`${item.id}: fast mode ${to} upscale started in Flow.`);
        await waitDone(upId, `${to} upscale`);
        file = await readFile(upId, `${to} upscale`);
        log(`${item.id}: fast mode ${to} upscale ready.`);
      }
      item.detail = 'fast mode: downloading the video'; renderQueue();
      const buf = await downloadMediaBuffer(tab.id, {src: file.video, host: 'flow-content.google'}, item.id);
      if (buf.byteLength < 100 * 1024) throw new Error(`the downloaded video is only ${buf.byteLength} bytes`);
      if (!P().bufferHasMp4Signature(buf)) throw new Error('the downloaded bytes are not an MP4 video');
      item.detail = 'saving output'; renderQueue();
      const saved = await saveOutput(item, buf, 'mp4', platformFileName(file.video));
      item.fastKept = null;
      item.status = 'done';
      try { window.flowStatusReport?.saved(tab?.url); } catch {}
      item.outputName = saved.name; item.savedWhere = saved.where;
      if (typeof reportRepairOutcome === 'function') reportRepairOutcome(item);
      const size = buf.byteLength >= 1048576 ? `${(buf.byteLength / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(buf.byteLength / 1024))} KB`;
      item.detail = `saved ${saved.name} (${size}) → ${saved.where} (fast mode${reuse ? ', no new generation' : ''})`;
      renderQueue();
      log(`${item.id}: done - ${saved.name} (${size}) → ${saved.where} (fast mode).`);
      await boardTile(tab, item, 'done', {src: poster});
      return true;
    } catch (e) {
      await boardTile(tab, item, 'failed', poster ? {src: poster} : {});
      throw keptVideoError(e, item) || afterSendError(e, 'video');
    }
  }

   
   
  const KEPT_MAX_MS = 12 * 3600 * 1000;
  function keptReuseProblem(kept, item, projectId, now = Date.now()) {
    if (!kept?.videoId) return 'nothing kept';
    if (kept.text !== item.text) return 'the prompt was changed';
    if (!kept.project || kept.project !== projectId) return 'another Flow project is open';
    if (now - kept.at > KEPT_MAX_MS) return 'it was made more than 12 hours ago';
    return '';
  }
   
   
  function keptVideoError(e, item) {
    const text = String(e?.message || e || '');
    if (!item.fastKept || /cancelled by user|quota pause/i.test(text)) return null;
    const why = text.replace(/^Flow fast mode:\s*/i, '').replace(/\s*(?:It is in Flow; download it there\.|Check Flow[^.]*\.|It was not sent a second time[^.]*\.)\s*$/i, '')
      .replace(/^the [^,]*? is finished but /i, '').replace(/[.\s]+$/, '');
    return new Error(`Flow requested download failed: the video is finished in Flow, but ${why || 'a later step failed'}. Retry saves it from Flow without making a new video.`);
  }

   
   
   
  function afterSendError(e, what = 'image') {
    const text = String(e?.message || e || '');
    if (/^Flow fast mode/i.test(text) || MAPPED_FAILURE.test(text) || /cancelled by user|quota pause/i.test(text)) return e;
    return new Error(`Flow fast mode: the ${what} was made in Flow, but ${text || 'a later step failed'}. It was not sent a second time; download it from Flow.`);
  }

  const api = {RPC, RECAPTCHA_ACTION, TOKEN_MARK, MODEL_CODES, SHAPES, unsupportedReason, buildImagePayload, buildFreq, parseBatchReply, extractImages, pageSendImageRequest, isProjectId, runFastImage, pageBoard, hideBoard, closeBoards, tileLabel, buildUploadPayload, uploadedMediaId, referenceKey, promptParts, queuedTiles, CLOSE_DELAY_MS,
    INGREDIENTS_RPC, MAX_INGREDIENTS, ingredientsModelKey, buildIngredientsPayload,
    VIDEO_RPC, VIDEO_ACTION, FIRST_LAST_RPC, wantsEndFrame, videoModelKey, videoModelReason, currentVideoModel, RETIRE_AT, modelForFamily, pageFlowVideoFamily, FLOW_SETTINGS_KEY, POLL_RPC, MEDIA_RPC, frameCrop, buildVideoPayload, videoMediaId, videoStatus, pollRecord, videoFileUrl, runFastVideo,
    UPSCALE_RPC, UPSCALE_MODEL, UPSCALES, buildUpscalePayload, upscaledId, upscaleMediaId, videoWorkflowId, afterSendError,
    failureForCode, failureFromReply, failureFromStatus, MAPPED_FAILURE, keptReuseProblem, keptVideoError, KEPT_MAX_MS, syncBoard, boardStateFor};
  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.FlowApi = api;
})();
