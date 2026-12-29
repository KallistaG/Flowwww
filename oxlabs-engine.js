 
 
(function (root) {
  const DEFAULT_OXLABS_URL = 'https://labs.0xflow.app';
  const STORAGE_KEY = 'oxlabsCloudConfig';
  const OXLABS_MODES = ['text-to-video', 'frame-to-video', 'ingredients-to-video', 'text-to-image', 'image-to-image'];

  let oxlabsConfig = { apiKey: '', baseUrl: DEFAULT_OXLABS_URL, accountEmail: '' };
  let oxlabsAccountInfo = null;
  let oxlabsLoaded = false;

  function isImageMode(mode) {
    return mode === 'text-to-image' || mode === 'image-to-image';
  }

   
   
  function normalizeBaseUrl(_raw) {
    return DEFAULT_OXLABS_URL;
  }

  function mapModeToApi(mode) {
    if (mode === 'frame-to-video') return 'sfv';
    if (mode === 'ingredients-to-video') return 'i2v';
    if (mode === 'text-to-image') return 't2i';
    if (mode === 'image-to-image') return 'i2i';
    return 't2v';
  }

  function mapAspectToApi(aspectRatio) {
    if (aspectRatio === 'landscape' || aspectRatio === '16:9') return '16:9';
    if (aspectRatio === 'square' || aspectRatio === '1:1') return '1:1';
    return '9:16';
  }

  function mapResolutionToApi(resolution) {
    return resolution === '1080p' || Number(resolution) === 1080 ? '1080p' : '720p';
  }

   
   
  const HAPPYWAN_RATES = {
    happywan: { '480p': 0.04, '720p': 0.08, '1080p': 0.17 },
    'happywan-prime': { '480p': 0.06, '720p': 0.13, '1080p': 0.25 }
  };
  function cleanRates(raw) {
    const out = {};
    for (const [model, list] of Object.entries(HAPPYWAN_RATES)) {
      out[model] = {};
      for (const size of Object.keys(list)) {
        const rate = Number(raw?.[model]?.[size]);
        if (!(rate > 0 && rate < 10)) return null;    
        out[model][size] = rate;
      }
    }
    return out;
  }
  const ratePerSecond = (model, resolution) => (oxlabsAccountInfo?.happywanRates || HAPPYWAN_RATES)[model]?.[quality(resolution)] || 0;
  const paidModel = model => model === 'happywan' || model === 'happywan-prime';
  const modelName = model => model === 'happywan-prime' ? 'HappyWan Prime' : 'HappyWan';
  const quality = value => ['720p', '1080p'].includes(value) ? value : '480p';
  const dollars = n => '$' + (Math.round(n * 1000) % 10 ? n.toFixed(3) : n.toFixed(2));
  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
   
  const FIFTEEN_SECONDS = [
    /(?<![\d.:])\b15(?:\.0+)?\s*(?:-| )?\s*(?:secs?|seconds?|s)(?![a-z0-9])/i,
    /\bfifteen\s*(?:-| )?\s*seconds?\b/i,
    /\b(?:total\s+)?(?:duration|length)\s*(?:[:=]|is|\])\s*(?:about|approx(?:imately)?|around|exactly)?\s*15(?:\.0+)?\b/i,
    /(?:^|[\s(\[\-–])0?0:15(?:\.0+)?(?=$|[\s)\],.;:])/
  ];
  function billedSeconds(duration, prompt) {
    const value = Number(duration ?? 10);
    const seconds = Number.isFinite(value) ? Math.max(8, Math.min(45, Math.round(value))) : 10;
    return seconds < 15 && FIFTEEN_SECONDS.some(rule => rule.test(prompt)) ? 15 : seconds;
  }

   
   
  function requestedSeconds(item, options) {
    if (item.builderProjectId) return Math.min(30, Number(item.builderDurationSeconds) || 8);
    if (item.dramaVideo?.clip != null) return item.dramaVideo.clip;
    const own = /^(\d+)s$/.exec(String(item.videoMode || ''));
    return own ? Number(own[1]) : options.oxlabsHappywanDuration;
  }

  function videoSpec(item, options) {
    if (item.oxlabsSubmission) return item.oxlabsSubmission;
    const mode = options.mode;
    const story = !!item.builderProjectId;
    const choice = story ? item.builderOxlabsModel : options.oxlabsVideoModel;
    const model = !isImageMode(mode) && paidModel(choice) ? choice : 'omni';
    const seconds = requestedSeconds(item, options);
    const prompt = String(item.generationText || item.text || '').trim();
    return { mode, model, prompt, aspectRatio: item.builderOxlabsAspect || options.oxlabsAspectRatio || options.aspectRatio,
      resolution: paidModel(model) ? quality(story ? item.builderOxlabsQuality : options.oxlabsHappywanResolution) : mapResolutionToApi(item.builderOxlabsResolution || options.oxlabsResolution),
      duration: paidModel(model) ? billedSeconds(seconds, prompt) : undefined };
  }

  function estimateRun(items, options) {
    const groups = new Map();
    let clips = 0, longer = 0, usd = 0, credits = 0, omni = 0, pictures = 0, seconds = 0;
    for (const item of items) {
      if (item.status !== 'pending' || item.groupParent || item.oxlabsJobId) continue;
      const {mode, model, prompt, resolution, duration} = videoSpec(item, options);
      if (isImageMode(mode)) { pictures++; continue; }
      if (!paidModel(model)) {
         
        omni++; credits += billedSeconds(10, prompt) > 10 ? 2 : 1;
        continue;
      }
      const rate = ratePerSecond(model, resolution);
      const key = `${duration}s · ${modelName(model)} ${resolution} · ${dollars(rate)}/s`;
      usd += Math.round(duration * rate * 10000) / 10000;
      seconds += duration;
      groups.set(key, (groups.get(key) || 0) + 1);
      clips++;
      if (duration === 15 && duration > billedSeconds(requestedSeconds(item, options), '')) longer++;
    }
    return { clips, longer, usd, credits, omni, pictures, seconds, lines: Array.from(groups, ([key, count]) => `${count} ${count === 1 ? 'clip' : 'clips'} × ${key}`) };
  }

   
  function runCost(items, options) {
    const { clips, usd, credits, omni, pictures, seconds } = estimateRun(items, options);
    const parts = [];
    if (clips) parts.push(`${plural(clips, 'HappyWan clip')}, ${seconds} seconds = ${dollars(usd)}`);
    if (omni) parts.push(`${plural(omni, 'Omni video')} = ` + (oxlabsAccountInfo?.apiUnlimited ? 'included in API Unlimited' : plural(credits, 'credit')));
    if (pictures) parts.push(`${plural(pictures, 'picture')} = free`);
    return parts.join('; ');
  }

   
  function rateText(options) {
    if (isImageMode(options.mode)) return 'Pictures: free after your first credit purchase on 0xLabs.';
    const model = options.oxlabsVideoModel;
    if (!paidModel(model)) return 'Omni 1.2 Flash: 1 credit per video (2 credits when the prompt asks for 15 seconds). Included in API Unlimited.';
    const size = quality(options.oxlabsHappywanResolution), rate = ratePerSecond(model, size), length = billedSeconds(options.oxlabsHappywanDuration, '');
    return `${modelName(model)} ${size}: ${dollars(rate)} per second. One ${length}s clip = ${dollars(length * rate)}.`;
  }

  function paintRates() {
    if (typeof $ !== 'function' || typeof settings === 'undefined') return;
    const el = $('oxlabsRates');
    if (!el || settings.platform !== 'oxlabs') return;
    for (const id of ['oxlabsHappywanResolution', 'oxlabsHappywanResolutionQuick']) {
      const model = paidModel(settings.oxlabsVideoModel) ? settings.oxlabsVideoModel : 'happywan';
      for (const option of $(id)?.options || []) {
        const text = option.value + ' · ' + dollars(ratePerSecond(model, option.value)) + '/s';
        if (option.textContent !== text) option.textContent = text;
      }
    }
    const cost = typeof queue === 'undefined' ? '' : runCost(queue, settings);
    const text = rateText(settings) + (cost ? '\nWaiting in the queue: ' + cost + '.' : '');
    if (el.textContent !== text) el.textContent = text;
  }

   
  let approved = new WeakMap();
   
  function confirmRun(items, options, { ask = true } = {}) {
    approved = new WeakMap();
    const {clips, longer, usd, lines} = estimateRun(items, options);
    if (!clips) return true;
    const balance = oxlabsAccountInfo?.happywanBalanceUsd;
    if (ask && !root.confirm([...lines,
      'Total: about ' + dollars(usd),
      ...(longer ? [(longer === 1 ? '1 clip is' : longer + ' clips are') + ' 15s because the prompt asks for 15 seconds.'] : []),
      'Your HappyWan balance on 0xLabs: ' + (balance == null ? 'unknown' : dollars(balance)),
      'HappyWan is not included in API Unlimited.', 'Start?'].join('\n'))) return false;
    for (const item of items) {
      if (item.status === 'pending' && !item.groupParent && !item.oxlabsJobId) approved.set(item, videoSpec(item, options));
    }
    return true;
  }

  function buildVideoRequestPayload({ mode, prompt, aspectRatio, resolution, images, model, duration }) {
    const apiMode = mapModeToApi(mode);
    const list = Array.isArray(images) ? images : [];
    const payload = {
      mode: apiMode,
      prompt: String(prompt || '').trim(),
      aspect: mapAspectToApi(aspectRatio),
      resolution: mapResolutionToApi(resolution)
    };
    if (paidModel(model)) {
      if (payload.aspect === '1:1') throw new Error('HappyWan requires portrait or landscape video.');
      payload.model = model;
      payload.duration = billedSeconds(duration, payload.prompt);
      payload.resolution = quality(resolution);
    }
    if (apiMode === 'sfv') {
      const first = list[0]?.dataUrl || '';
      if (first) payload.media = [first];
    } else if (apiMode === 'i2v') {
      const refs = list.slice(0, paidModel(model) ? 25 : 3).filter(img => img?.dataUrl);
      if (refs.length) {
        payload.media = refs.map(img => img.dataUrl);
        if (paidModel(model)) {
          const parsers = typeof module !== 'undefined' && module.exports ? require('./lib/parsers.js') : root.FlowParsers;
          payload.prompt = parsers.happyWanReferencePrompt(payload.prompt, refs);
        }
      }
    }
    return payload;
  }

  function buildImageRequestPayload({ mode, prompt, aspectRatio, images }) {
    const apiMode = mode === 'image-to-image' ? 'i2i' : 't2i';
    const list = Array.isArray(images) ? images : [];
    const payload = {
      mode: apiMode,
      prompt: String(prompt || '').trim(),
      aspect: mapAspectToApi(aspectRatio)
    };
    if (apiMode === 'i2i') {
      const refs = list.slice(0, 3).map((img) => img?.dataUrl).filter(Boolean);
      if (refs.length) payload.media = refs;
    }
    return payload;
  }

  function detectImageExtension(contentType, arrayBuffer) {
    const ct = String(contentType || '').toLowerCase();
    if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
    if (ct.includes('webp')) return 'webp';
    if (ct.includes('png')) return 'png';
    if (arrayBuffer && arrayBuffer.byteLength >= 12) {
      const b = new Uint8Array(arrayBuffer, 0, 12);
      if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
      if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp';
      if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
    }
    return 'png';
  }

  function resolveFreeImagesUnlocked(raw = {}) {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.free_images_unlocked === 'boolean') return raw.free_images_unlocked;
    if (typeof raw.has_purchased_credits === 'boolean') {
      return Boolean(raw.has_purchased_credits || raw.api_unlimited);
    }
    if (Boolean(raw.api_unlimited)) return true;
    return null;
  }

  function canUseOxlabsFreeImages(info) {
    if (!info?.ok) return null;
    if (info.apiUnlimited || info.freeImagesUnlocked === true) return true;
    if (info.freeImagesUnlocked === false) return false;
    return null;
  }

  async function checkOxlabsBalance({ apiKey, baseUrl = DEFAULT_OXLABS_URL, fetchImpl = globalThis.fetch } = {}) {
    const key = String(apiKey || '').trim();
    if (!key || !key.startsWith('0xl_')) {
      return { ok: false, status: 400, error: 'Enter a valid 0xLabs API key starting with 0xl_.' };
    }
    const base = normalizeBaseUrl(baseUrl);
    const res = await fetchImpl(`${base}/v1/external/balance`, {
      method: 'GET',
      headers: { 'x-api-key': key }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        status: res.status,
        error: data.error || data.detail || `0xLabs returned HTTP ${res.status}`
      };
    }
    return {
      ok: true,
      status: res.status,
      credits: Number(data.credits || 0),
      happywanBalanceUsd: data.happywan_balance_usd != null && Number.isFinite(Number(data.happywan_balance_usd))
        ? Number(data.happywan_balance_usd) : null,
      happywanRates: cleanRates(data.happywan_rates),
      apiUnlimited: Boolean(data.api_unlimited),
      apiUnlimitedUntil: data.api_unlimited_until || null,
      freeImagesUnlocked: resolveFreeImagesUnlocked(data),
      parallelLimit: Math.max(1, Number(data.parallel_limit || 3)),
      activeJobs: Number(data.active_jobs || 0),
      mediaTtlMinutes: Number(data.media_ttl_minutes || 60)
    };
  }

  async function signInOxlabs({ email, password, baseUrl = DEFAULT_OXLABS_URL, label = '0xFlow Extension', fetchImpl = globalThis.fetch } = {}) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');
    if (!cleanEmail || !cleanEmail.includes('@') || !rawPassword) {
      return { ok: false, status: 400, error: 'Enter your 0xLabs email and password.' };
    }
    const base = normalizeBaseUrl(baseUrl);
    const res = await fetchImpl(`${base}/v1/external/auth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, password: rawPassword, label })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok || !data.apiKey) {
      return {
        ok: false,
        status: res.status,
        error: data.error || data.detail || `Sign-in failed (HTTP ${res.status})`
      };
    }
    const u = data.user || {};
    return {
      ok: true,
      status: res.status,
      apiKey: data.apiKey,
      accountEmail: u.email || cleanEmail,
      info: {
        ok: true,
        credits: Number(u.credits || 0),
        apiUnlimited: Boolean(u.api_unlimited),
        apiUnlimitedUntil: u.api_unlimited_until || null,
        freeImagesUnlocked: resolveFreeImagesUnlocked(u),
        parallelLimit: Math.max(1, Number(u.parallel_limit || 3)),
        activeJobs: 0
      }
    };
  }

  function generateAuthState() {
    if (globalThis.crypto?.getRandomValues) {
      const bytes = new Uint8Array(24);
      globalThis.crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    if (globalThis.crypto?.randomUUID) {
      return globalThis.crypto.randomUUID().replace(/-/g, '') + globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    }
    return String(Date.now()) + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);
  }

  function buildExtensionAuthUrl({ baseUrl = DEFAULT_OXLABS_URL, redirectUri, state } = {}) {
    const base = normalizeBaseUrl(baseUrl);
    return `${base}/v1/external/auth/extension?redirect_uri=${encodeURIComponent(String(redirectUri || ''))}&state=${encodeURIComponent(String(state || ''))}`;
  }

  function parseExtensionAuthCallback(redirectedUrl, expectedState) {
    if (!redirectedUrl || typeof redirectedUrl !== 'string') {
      return { ok: false, cancelled: true, error: 'Discord sign-in cancelled.' };
    }
    let parsed;
    try {
      parsed = new URL(redirectedUrl);
    } catch {
      return { ok: false, error: 'Invalid sign-in response from 0xLabs.' };
    }
     
    const rawHash = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : '';
    const params = new URLSearchParams(rawHash);
    const err = String(params.get('error') || '').trim();
    if (err) {
      const cancelled = err === 'access_denied' || err === 'cancelled' || err === 'canceled';
      return {
        ok: false,
        cancelled,
        error: cancelled ? 'Discord sign-in cancelled.' : `0xLabs sign-in failed (${err}).`
      };
    }
    const returnedState = String(params.get('state') || '');
    if (!expectedState || !returnedState || returnedState !== String(expectedState)) {
      return { ok: false, error: 'Sign-in verification failed (state mismatch). Please try again.' };
    }
    const apiKey = String(params.get('key') || '').trim();
    if (!apiKey.startsWith('0xl_') || apiKey.length < 12 || /\s/.test(apiKey)) {
      return { ok: false, error: '0xLabs did not return a valid 0xl_ API key.' };
    }
    const accountEmail = String(params.get('email') || '').trim();
    return { ok: true, apiKey, accountEmail };
  }

  function launchAuthFlow(identity, details) {
    return new Promise((resolve, reject) => {
      try {
        let settled = false;
        const done = (url, err) => {
          if (settled) return;
          settled = true;
          if (err) reject(err);
          else resolve(url);
        };
        const maybePromise = identity.launchWebAuthFlow(details, (callbackUrl) => {
          const lastErr = globalThis.chrome?.runtime?.lastError;
          if (lastErr) done(null, new Error(lastErr.message || String(lastErr)));
          else done(callbackUrl, null);
        });
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then((url) => done(url, null), (err) => done(null, err));
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  async function signInOxlabsWithDiscord({
    baseUrl = DEFAULT_OXLABS_URL,
    identity = globalThis.chrome?.identity,
    checkBalance = checkOxlabsBalance,
    fetchImpl = globalThis.fetch,
    state = generateAuthState()
  } = {}) {
    if (!identity || typeof identity.getRedirectURL !== 'function' || typeof identity.launchWebAuthFlow !== 'function') {
      return { ok: false, error: 'Chrome identity sign-in is not available in this browser.' };
    }
    const redirectUri = identity.getRedirectURL();
    const url = buildExtensionAuthUrl({ baseUrl, redirectUri, state });
    let callbackUrl = '';
    try {
      callbackUrl = await launchAuthFlow(identity, { url, interactive: true });
    } catch (err) {
      const msg = String(err?.message || err || '');
      if (!msg || /did not approve|cancel|closed|user interaction|aborted/i.test(msg)) {
        return { ok: false, cancelled: true, error: 'Discord sign-in cancelled.' };
      }
      return { ok: false, error: `Discord sign-in could not complete: ${msg}` };
    }

    const parsed = parseExtensionAuthCallback(callbackUrl, state);
    if (!parsed.ok) return parsed;

    let info = { ok: true, credits: 0, apiUnlimited: false, apiUnlimitedUntil: null, freeImagesUnlocked: null, parallelLimit: 3, activeJobs: 0 };
    if (typeof checkBalance === 'function') {
      try {
        const checked = await checkBalance({ apiKey: parsed.apiKey, baseUrl, fetchImpl });
        if (checked?.ok) {
          info = checked;
        } else if (checked && (checked.status === 401 || checked.status === 403)) {
          return { ok: false, status: checked.status, error: checked.error || 'Returned 0xLabs key was rejected.' };
        }
      } catch {
         
      }
    }

    return {
      ok: true,
      apiKey: parsed.apiKey,
      accountEmail: parsed.accountEmail,
      info
    };
  }

  async function loadOxlabsConfig() {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return oxlabsConfig;
    try {
      const data = await chrome.storage.local.get(STORAGE_KEY);
      const saved = data?.[STORAGE_KEY] || {};
      oxlabsConfig = {
        apiKey: String(saved.apiKey || '').trim(),
        baseUrl: normalizeBaseUrl(saved.baseUrl),
        accountEmail: String(saved.accountEmail || '').trim()
      };
    } catch {
      oxlabsConfig = { apiKey: '', baseUrl: DEFAULT_OXLABS_URL, accountEmail: '' };
    }
    oxlabsLoaded = true;
    syncOxlabsInputs();
    return oxlabsConfig;
  }

  async function saveOxlabsConfig(next = {}) {
    oxlabsConfig = {
      apiKey: next.apiKey !== undefined ? String(next.apiKey || '').trim() : oxlabsConfig.apiKey,
      baseUrl: next.baseUrl !== undefined ? normalizeBaseUrl(next.baseUrl) : oxlabsConfig.baseUrl,
      accountEmail: next.accountEmail !== undefined ? String(next.accountEmail || '').trim() : oxlabsConfig.accountEmail
    };
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [STORAGE_KEY]: oxlabsConfig }).catch(() => {});
    }
    syncOxlabsInputs();
    return oxlabsConfig;
  }

  function resolveOxlabsConcurrency(requestedParallel, accountParallelLimit) {
    const cap = Math.max(1, Math.min(14, Number(accountParallelLimit) || 3));
    const req = Math.round(Number(requestedParallel) || 0);
    if (req <= 0) return cap;
    return Math.max(1, Math.min(cap, req));
  }

   
   
  const HAPPYWAN_PARALLEL = 14;
  function currentParallelLimit() {
    const active = typeof queue !== 'undefined' && Array.isArray(queue)
      ? queue.filter(i => !i.groupParent && ['pending', 'running'].includes(i.status)) : [];
    const happywan = typeof settings !== 'undefined' && settings?.platform === 'oxlabs'
      && !isImageMode(settings.mode) && (active.length
        ? active.every(i => paidModel(videoSpec(i, settings).model))
        : paidModel(settings.oxlabsVideoModel));
    return happywan ? HAPPYWAN_PARALLEL : oxlabsAccountInfo?.parallelLimit || null;
  }

  function syncParallelDropdownLabels() {
    if (typeof $ !== 'function') return;
    const limit = currentParallelLimit();
    const cap = limit ? Math.max(1, Math.min(14, Number(limit))) : null;
    const autoLabel = cap ? `Auto (${cap} parallel)` : 'Auto (account max)';
    for (const id of ['oxlabsParallelQuick', 'oxlabsParallel']) {
      const sel = $(id);
      if (!sel) continue;
      const opt0 = sel.querySelector('option[value="0"]');
      if (opt0) opt0.textContent = autoLabel;
    }
  }

  function formatStatusSummary(info) {
    if (!info?.ok) return info?.error || 'Not connected.';
    const tier = info.apiUnlimited
      ? `API Unlimited (${info.parallelLimit} parallel)`
      : `${info.credits} credit${info.credits === 1 ? '' : 's'} · up to ${info.parallelLimit} parallel`;
    const exp = info.apiUnlimited && info.apiUnlimitedUntil
      ? ` · until ${new Date(info.apiUnlimitedUntil).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
      : '';
    const freeImg = canUseOxlabsFreeImages(info);
    let note = '';
    if (freeImg === true) {
      note = !info.apiUnlimited && info.credits <= 0
        ? ' · Free images unlocked · Top up Credits or API Pass for videos'
        : ' · Free images unlocked';
    } else if (freeImg === false) {
      note = ' · Buy credits once at labs.0xflow.app to unlock free images & videos';
    } else if (!info.apiUnlimited && info.credits <= 0) {
      note = ' · Top up Credits or API Pass (Web Unlimited is website-only)';
    }
    const usd = info.happywanBalanceUsd == null ? '' : ' · HappyWan ' + dollars(info.happywanBalanceUsd) + ' USD (up to ' + HAPPYWAN_PARALLEL + ' parallel)';
    return `Connected · ${tier}${usd}${exp}${note}`;
  }

  function setStatusText(text, tone = '') {
    const el = typeof $ === 'function' ? $('oxlabsConnectionStatus') : null;
    if (!el) return;
    el.textContent = text;
    el.dataset.tone = tone;
  }

  function syncOxlabsInputs() {
    if (typeof $ !== 'function') return;
    const hasKey = Boolean(oxlabsConfig.apiKey && oxlabsConfig.apiKey.startsWith('0xl_'));
    $('oxlabsSignInBox')?.classList.toggle('hidden', hasKey);
    $('oxlabsSignedInBar')?.classList.toggle('hidden', !hasKey);
    const labelEl = $('oxlabsAccountLabel');
    if (labelEl) {
       
      labelEl.textContent = !hasKey
        ? 'Not signed in'
        : oxlabsConfig.accountEmail
          ? `Signed in as ${oxlabsConfig.accountEmail}`
          : 'Signed in';
    }
  }

  async function refreshOxlabsStatus(silent = false) {
    if (!oxlabsLoaded) await loadOxlabsConfig();
    if (!oxlabsConfig.apiKey) {
      oxlabsAccountInfo = null;
      if (!silent) setStatusText('Sign in with your labs.0xflow.app account (uses your credits, no daily extension cap, no Google tab needed).');
      return null;
    }
    if (!silent) setStatusText('Checking 0xLabs balance…');
    try {
      const info = await checkOxlabsBalance(oxlabsConfig);
      oxlabsAccountInfo = info.ok ? info : null;
      syncParallelDropdownLabels();
      paintRates();
      root.OxLiveBoardSyncSpeedCards?.();
      root.OxLiveBoard?.schedulePublish?.();
      setStatusText(formatStatusSummary(info), info.ok ? 'ok' : 'error');
      return info;
    } catch (err) {
      oxlabsAccountInfo = null;
      root.OxLiveBoardSyncSpeedCards?.();
      setStatusText(`Could not reach ${oxlabsConfig.baseUrl}: ${err?.message || err}`, 'error');
      return null;
    }
  }

  function oxlabsQueueIssues() {
    const issues = [];
    if (!oxlabsConfig.apiKey || !oxlabsConfig.apiKey.startsWith('0xl_')) {
      issues.push({ level: 'error', hard: true, message: 'Sign in to your 0xLabs Cloud account (email or Discord) before starting.' });
    }
    if (!OXLABS_MODES.includes(settings.mode)) {
      issues.push({ level: 'error', hard: true, message: '0xLabs Cloud supports Text to Video, Frame to Video, Ingredients to Video, Text to Image, and Image to Image.' });
    }
    if (isImageMode(settings.mode) && canUseOxlabsFreeImages(oxlabsAccountInfo) === false) {
      issues.push({
        level: 'error',
        hard: true,
        message: 'Free image generation on 0xLabs requires a credit purchase first. Buy credits once at labs.0xflow.app to unlock it.'
      });
    }
    const items = queue.filter((item) => item.status === 'pending' && !item.groupParent);
    const fresh = items.filter(i => !i.oxlabsJobId);
    if (fresh.some(i => i.builderOxlabsMode && i.builderOxlabsMode !== settings.mode)) {
      issues.push({level:'error', hard:true, message:'Restore the video mode selected by AI Story or reload the story scenes.'});
    }
    const {clips} = estimateRun(fresh, settings);
    const balance = oxlabsAccountInfo?.happywanBalanceUsd;
    if (clips && fresh.some(i => {
      const spec = videoSpec(i, settings);
      return paidModel(spec.model) && mapAspectToApi(spec.aspectRatio) === '1:1';
    })) issues.push({level:'error', hard:true, message:'HappyWan video requires portrait (9:16) or landscape (16:9). Square is unsupported.'});
    if (clips && balance != null && balance <= 0) {
       
      issues.push({level:'warning', message:'Your HappyWan USD balance on 0xLabs is empty. Unless your account runs free, top up at labs.0xflow.app first.'});
    }
    if (fresh.some((i) => /-concat$/.test(i.videoMode || ''))) {
      issues.push({ level: 'error', hard: true, message: '0xLabs Cloud generates one video per prompt. Remove Concat before starting.' });
    }
    if (items.some((i) => i.builderProjectId && (
      (i.builderSceneId && MODES[settings.mode]?.resultKind !== 'video') ||
      (i.builderImageId && MODES[settings.mode]?.resultKind !== 'image')
    ))) {
      issues.push({ level: 'error', hard: true, message: 'Switch 0xLabs Cloud mode to match the queued AI Story items (video mode for scenes, image mode for images).' });
    }
    if (settings.mode === 'frame-to-video' || settings.mode === 'ingredients-to-video' || settings.mode === 'image-to-image') {
      for (const item of fresh) {
        if (uncertainBodies.has(item)) continue;
        const imgs = typeof imagesForItem === 'function' ? imagesForItem({ ...item, groupMemberIds: null }, true) : [];
        if (item.builderSceneId && item.referenceNames?.some((name, n) => imgs[n]?.name !== name)) {
          issues.push({level:'error', hard:true, message:`Prompt ${item.index}: a story picture is missing or out of order. Reload the story scenes.`});
          break;
        }
        if (!imgs.length) {
          issues.push({ level: 'error', hard: true, message: `Prompt ${item.index}: ${MODES[settings.mode]?.label || settings.mode} requires at least 1 reference image.` });
          break;
        }
        const limit = paidModel(videoSpec(item, settings).model) ? 25 : 3;
        if ((settings.mode === 'ingredients-to-video' || settings.mode === 'image-to-image') && imgs.length > limit) {
          issues.push({ level: 'warning', message: `Prompt ${item.index}: matched ${imgs.length} images; 0xLabs Cloud attaches the first ${limit} references.` });
        }
      }
    }
    return issues;
  }

   
  const uncertainBodies = new WeakMap();
  function requestBody(payload) {
    let mediaSize = 0;
    for (const url of payload.media || []) {
      const base64 = url.slice(url.indexOf(',') + 1);
      if (base64.length > 15 * 1024 * 1024 * 4 / 3) throw new Error('0xLabs allows up to 15 MB per picture. Resize this reference.');
      mediaSize += url.length;
    }
    const max = 40 * 1024 * 1024;
    const tooLarge = '0xLabs request exceeds 40 MB. Use fewer or smaller pictures.';
    if (mediaSize > max) throw new Error(tooLarge);
    const body = JSON.stringify(payload);
    if (body.length > max || (body.length > max / 3 && new Blob([body]).size > max)) throw new Error(tooLarge);
    return body;
  }

  async function runOxlabsPrompt(item, _slot, token) {
    if (!oxlabsLoaded) await loadOxlabsConfig();
    const apiKey = oxlabsConfig.apiKey;
    const baseUrl = normalizeBaseUrl(oxlabsConfig.baseUrl);
    const spec = approved.get(item) || videoSpec(item, settings);
    const isImage = isImageMode(spec.mode);
    const paid = paidModel(spec.model);

    item.platform = 'oxlabs';
    item.attempts = (item.attempts || 0) + 1;
    item.retryAt = null;
    item.status = 'running';
    item.progressPercent = 5;
    item.detail = item.oxlabsJobId ? 'resuming 0xLabs cloud job' : 'submitting to 0xLabs cloud';
    renderQueue();

    const handleFailure = async (errMsg, errCode) => {
      const isPolicy = /policy|unsafe|violat|safety|blocked/i.test(`${errCode || ''} ${errMsg || ''}`);
      if (!paid && isPolicy && typeof repairFailedPrompt === 'function') {
        const handled = await repairFailedPrompt(item, `0xLabs policy rejection: ${errMsg}`, token);
        if (token !== runToken) return;
        if (handled) {
          schedulePersist();
          return;
        }
      }
      item.status = 'error';
      item.retryAt = null;
      item.progressPercent = null;
      item.detail = errMsg || '0xLabs generation failed';
      globalThis.QueueReasons?.setQueueReason(item, isPolicy ? 'policy' : 'failed');
      log(`${item.id}: ${item.detail}`);
      schedulePersist();
    };

    try {
      if (!apiKey || !apiKey.startsWith('0xl_')) {
        throw Object.assign(new Error('0xLabs API key missing or invalid (must start with 0xl_).'), { fatal: true });
      }

      let jobId = item.oxlabsJobId || null;

       
      if (!jobId) {
        if (paid && !approved.has(item)) throw new Error('Press Retry and Start to confirm a new HappyWan charge.');
        approved.delete(item);
        let attached = typeof imagesForItem === 'function' ? imagesForItem(item) : [];
        if (paid && !item.builderProjectId && !item.dramaVideo && spec.mode === 'ingredients-to-video' && typeof images !== 'undefined') {
          const order = new Map(images.map((img,i) => [img.name,i]));
          attached = attached.slice().sort((a,b) => order.get(a.name) - order.get(b.name));
        }
        const previous = uncertainBodies.get(item);
        if (previous && previous.apiKey !== apiKey) {
          throw new Error('A previous submission may already be charged. Reconnect the original 0xLabs account before retrying.');
        }
        const payload = previous ? JSON.parse(previous.body) : (isImage ? buildImageRequestPayload : buildVideoRequestPayload)({...spec, images:attached});
        if (payload.mode === 'sfv' && (!payload.media || !payload.media.length)) {
          throw new Error('Frame to Video requires 1 uploaded image.');
        }
        if (payload.mode === 'i2v' && (!payload.media || !payload.media.length)) {
          throw new Error('Ingredients to Video requires 1–' + (paid ? 25 : 3) + ' uploaded images.');
        }
        if (payload.mode === 'i2i' && (!payload.media || !payload.media.length)) {
          if (item.builderProjectId) {
            payload.mode = 't2i';
          } else {
            throw new Error('Image to Image requires 1–3 uploaded images.');
          }
        }

        const endpoint = isImage ? '/v1/external/images' : '/v1/external/videos';
        const body = previous?.body || requestBody(payload);
        const idemKey = item.oxlabsSubmission?.key || 'oxflow-' + crypto.randomUUID();
        item.oxlabsSubmission = {...spec, key:idemKey};
        uncertainBodies.set(item, {body, apiKey});
        let submitted = null;
        for (let waitTry = 0; waitTry < 60; waitTry++) {
          assertRunActive(token);
          const res = await fetch(`${baseUrl}${endpoint}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': apiKey,
              'Idempotency-Key': idemKey
            },
            body
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 429) {
            item.detail = `waiting for 0xLabs parallel slot (${data.active_jobs || '?'}/${data.parallel_limit || '?'})`;
            renderQueue();
            await sleep(4000);
            continue;
          }
          if (!previous && [400,401,402,403,413,422].includes(res.status)) {
            uncertainBodies.delete(item);
            delete item.oxlabsSubmission;
          }
          if (res.status === 402) {
            const fallback = isImage
              ? 'Free image generation on 0xLabs requires a credit purchase first. Buy credits once at labs.0xflow.app.'
              : '0xLabs credits exhausted. Top up at labs.0xflow.app.';
            throw Object.assign(new Error(paid ? 'Your HappyWan USD balance on 0xLabs is too low for this video. Top up at labs.0xflow.app.' : data.error || data.message || fallback), { quota: true });
          }
          if (res.status === 401 || res.status === 403) {
            throw Object.assign(new Error(data.error || '0xLabs API key rejected or account suspended.'), { fatal: true });
          }
          if (!res.ok || data.ok === false || !data.job_id) {
            throw new Error(data.error || data.detail || `0xLabs submit failed (HTTP ${res.status})`);
          }
          submitted = data;
          break;
        }
        if (!submitted) {
          throw new Error('Timed out waiting for a free 0xLabs parallel slot.');
        }
        jobId = submitted.job_id;
        item.oxlabsJobId = jobId;
        uncertainBodies.delete(item);
        item.oxlabsSubmission.aspectRatio = submitted.aspect || payload.aspect;
        let summary = isImage ? `${payload.aspect}, Nano Banana 2, free image` : `${payload.aspect}, ${payload.resolution}`;
        if (paid) {
          const model = paidModel(submitted.model) ? submitted.model : payload.model;
          const resolution = quality(submitted.resolution || payload.resolution);
          const duration = Number(submitted.duration) || payload.duration;
          Object.assign(item.oxlabsSubmission, {model, resolution, duration});
          summary = `${modelName(model)}, ${submitted.aspect || payload.aspect}, ${resolution}, ${duration}s`;
        }
        schedulePersist();
        const costNote = isImage || paid
          ? ''
          : (submitted.api_unlimited ? ', API Unlimited' : `, balance ${submitted.credit_balance} credit${submitted.credit_balance === 1 ? '' : 's'}`);
        log(`${item.id}: queued on 0xLabs Cloud (${jobId}, ${summary}${costNote}).`);
      }

       
      const deadline = Date.now() + Math.max(paid ? 30 : 3, Number(settings.maxWaitMinutes || 15)) * 60_000;
      let downloadPath = null;
      while (Date.now() < deadline) {
        assertRunActive(token);
        const res = await fetch(`${baseUrl}/v1/external/jobs/${encodeURIComponent(jobId)}`, {
          method: 'GET',
          headers: { 'x-api-key': apiKey }
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 || res.status === 403) {
          throw Object.assign(new Error(data.error || '0xLabs API key rejected while polling.'), { fatal: true });
        }
        if (res.status === 404) {
          throw new Error('0xLabs job was not found. Check the signed-in account and retry the same job.');
        }
        if (res.ok && data.ok && data.job) {
          const j = data.job;
          const pct = Number(j.progress || 0);
          item.progressPercent = pct > 0 ? pct : item.progressPercent;
          if (j.status === 'succeeded') {
            downloadPath = j.download_url || `/v1/external/jobs/${encodeURIComponent(jobId)}/download`;
            break;
          }
          if (j.status === 'failed') {
            item.oxlabsJobId = null;
            delete item.oxlabsSubmission;
            await handleFailure(j.error || (paid ? 'HappyWan generation failed (USD refunded).' : isImage ? '0xLabs image generation failed.' : '0xLabs generation failed (credit refunded).'), j.error_code);
            return;
          }
          item.detail = j.status === 'queued'
            ? 'queued on 0xLabs cloud'
            : `rendering on 0xLabs cloud (${pct}%)`;
          if (paid && item.builderProjectId) item.detail += ` · ${item.oxlabsSubmission?.duration || spec.duration}s`;
          renderQueue();
        }
        await sleep(3000);
      }

      if (!downloadPath) {
        throw Object.assign(new Error('Timed out waiting for 0xLabs cloud render. Press Start again to resume polling the same job.'), {pause:true});
      }

       
      assertRunActive(token);
      item.detail = isImage ? 'downloading image from 0xLabs' : 'downloading MP4 from 0xLabs';
      item.progressPercent = 98;
      renderQueue();

      const dlUrl = downloadPath.startsWith('http') ? downloadPath : `${baseUrl}${downloadPath}`;
      const dlRes = await fetch(dlUrl, {
        method: 'GET',
        headers: { 'x-api-key': apiKey }
      });
      if (dlRes.status === 410) {
        item.oxlabsJobId = null;
        delete item.oxlabsSubmission;
        throw new Error(`0xLabs result expired after TTL. Retry to render a fresh ${isImage ? 'image' : 'clip'}.`);
      }
      if (!dlRes.ok) {
        throw new Error(`Could not download 0xLabs ${isImage ? 'image' : 'MP4'} (HTTP ${dlRes.status}).`);
      }
      const bytes = await dlRes.arrayBuffer();
      assertRunActive(token);
      let ext = 'mp4';
      if (isImage) {
        if (!bytes || bytes.byteLength < 256) {
          throw new Error('0xLabs returned an empty or truncated image.');
        }
        ext = detectImageExtension(dlRes.headers?.get?.('content-type') || '', bytes);
      } else if (typeof P === 'function' && P().bufferHasMp4Signature && !P().bufferHasMp4Signature(bytes)) {
        throw new Error('0xLabs returned bytes that could not be verified as an MP4.');
      }

      const saved = await saveOutput(item, bytes, ext, '0xLabs');
      if (token !== runToken) return;
      item.oxlabsJobId = null;
      const result = item.oxlabsSubmission || spec;
      item.oxlabsResult = {model:result.model, resolution:result.resolution, duration:result.duration, aspectRatio:result.aspectRatio};
      delete item.oxlabsSubmission;
      item.status = 'done';
      item.progressPercent = 100;
      item.outputName = saved.name;
      item.detail = `saved ${saved.name} → ${saved.where}`;
      if (typeof reportRepairOutcome === 'function') void reportRepairOutcome(item, { passed: true });
      log(`${item.id}: 0xLabs Cloud ${isImage ? 'image' : 'video'} saved as ${saved.name} → ${saved.where}.`);
      refreshOxlabsStatus(true).catch(() => {});
    } catch (error) {
      if (token !== runToken) return;
      const msg = String(error?.message || error || '0xLabs Cloud error');
      if (stopRequested) {
        item.status = 'pending';
        item.detail = item.oxlabsJobId ? 'stopped (will resume same 0xLabs job on Start)' : 'stopped';
        return;
      }
      if (error?.quota || error?.fatal || error?.pause) {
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

  function wireOxlabsPanel() {
    if (typeof $ !== 'function') return;
    const emailEl = $('oxlabsEmail');
    const passEl = $('oxlabsPassword');
    const signInBtn = $('oxlabsSignInBtn');
    const discordSignInBtn = $('oxlabsDiscordSignInBtn');
    const refreshBtn = $('oxlabsRefreshBtn');
    const signOutBtn = $('oxlabsSignOutBtn');

    const doSignIn = async () => {
      if (!emailEl || !passEl || !signInBtn) return;
      signInBtn.disabled = true;
      if (discordSignInBtn) discordSignInBtn.disabled = true;
      setStatusText('Signing in to 0xLabs…');
      try {
        const res = await signInOxlabs({
          email: emailEl.value,
          password: passEl.value,
          baseUrl: oxlabsConfig.baseUrl
        });
        if (!res.ok) {
          setStatusText(res.error || 'Sign-in failed.', 'error');
          return;
        }
        passEl.value = '';
        await saveOxlabsConfig({ apiKey: res.apiKey, accountEmail: res.accountEmail });
        oxlabsAccountInfo = res.info;
        syncParallelDropdownLabels();
        root.OxLiveBoardSyncSpeedCards?.();
        root.OxLiveBoard?.schedulePublish?.();
        setStatusText(formatStatusSummary(res.info), 'ok');
        await refreshOxlabsStatus(true);
      } catch (err) {
        setStatusText(`Could not reach ${oxlabsConfig.baseUrl}: ${err?.message || err}`, 'error');
      } finally {
        signInBtn.disabled = false;
        if (discordSignInBtn) discordSignInBtn.disabled = false;
      }
    };

    const doDiscordSignIn = async () => {
      if (!discordSignInBtn) return;
      discordSignInBtn.disabled = true;
      if (signInBtn) signInBtn.disabled = true;
      setStatusText('Opening 0xLabs Discord sign-in…');
      try {
        const res = await signInOxlabsWithDiscord({ baseUrl: oxlabsConfig.baseUrl });
        if (res.cancelled) {
          setStatusText(res.error || 'Discord sign-in cancelled.');
          return;
        }
        if (!res.ok) {
          setStatusText(res.error || 'Discord sign-in failed.', 'error');
          return;
        }
        await saveOxlabsConfig({ apiKey: res.apiKey, accountEmail: res.accountEmail });
        oxlabsAccountInfo = res.info;
        syncParallelDropdownLabels();
        root.OxLiveBoardSyncSpeedCards?.();
        root.OxLiveBoard?.schedulePublish?.();
        setStatusText(formatStatusSummary(res.info), 'ok');
      } catch (err) {
        setStatusText(`Discord sign-in failed: ${err?.message || err}`, 'error');
      } finally {
        discordSignInBtn.disabled = false;
        if (signInBtn) signInBtn.disabled = false;
      }
    };

    if (signInBtn) signInBtn.addEventListener('click', doSignIn);
    if (discordSignInBtn) discordSignInBtn.addEventListener('click', doDiscordSignIn);
    if (passEl) {
      passEl.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); doSignIn(); }
      });
    }
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        refreshBtn.disabled = true;
        try { await refreshOxlabsStatus(false); }
        finally { refreshBtn.disabled = false; }
      });
    }
    if (signOutBtn) {
      signOutBtn.addEventListener('click', async () => {
        oxlabsAccountInfo = null;
        await saveOxlabsConfig({ apiKey: '', accountEmail: '' });
        if (passEl) passEl.value = '';
        root.OxLiveBoardSyncSpeedCards?.();
        root.OxLiveBoard?.schedulePublish?.();
        setStatusText('Signed out of 0xLabs. Sign in with your email or Discord.');
      });
    }

    loadOxlabsConfig().then((cfg) => {
      if (cfg.apiKey && typeof settings !== 'undefined' && settings.platform === 'oxlabs') {
        refreshOxlabsStatus(true);
      }
    });
  }

  const api = {
    DEFAULT_OXLABS_URL,
    OXLABS_MODES,
    isImageMode,
    normalizeBaseUrl,
    mapModeToApi,
    mapAspectToApi,
    mapResolutionToApi,
    estimateRun,
    videoSpec,
    requestedSeconds,
    confirmRun,
    runCost,
    rateText,
    ratePerSecond,
    paintRates,
    buildVideoRequestPayload,
    buildImageRequestPayload,
    detectImageExtension,
    resolveFreeImagesUnlocked,
    canUseOxlabsFreeImages,
    formatStatusSummary,
    checkOxlabsBalance,
    signInOxlabs,
    generateAuthState,
    buildExtensionAuthUrl,
    parseExtensionAuthCallback,
    signInOxlabsWithDiscord,
    loadOxlabsConfig,
    saveOxlabsConfig,
    refreshOxlabsStatus,
    resolveOxlabsConcurrency,
    knownParallelLimit: currentParallelLimit,
    syncParallelDropdownLabels,
    getAccountInfo: () => (oxlabsAccountInfo ? { ...oxlabsAccountInfo } : null),
    getConfig: () => ({ ...oxlabsConfig })
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OxLabsEngine = api;
    root.oxlabsQueueIssues = oxlabsQueueIssues;
    root.runOxlabsPrompt = runOxlabsPrompt;
    root.refreshOxlabsStatus = refreshOxlabsStatus;
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', wireOxlabsPanel);
      } else {
        wireOxlabsPanel();
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
