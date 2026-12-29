 
 
 
 
 
 

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const VIDEO_URL = /^https:\/\/flow-content\.google\/video\/[0-9a-f-]{36}(?:[?#]|$)/i;
export const POSTER_URL = /^https:\/\/storage\.googleapis\.com\/ai-sandbox-videofx\/image\/[0-9a-f-]{36}/i;
 
export const WATCHED_RPCS = ['YhhmEf', 'jwpduf', 'as29s'];

 
export function rpcFrames(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    if (!line.startsWith('[')) continue;
    let items;
    try { items = JSON.parse(line); } catch { continue; }
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      if (!Array.isArray(item) || item[0] !== 'wrb.fr' || typeof item[2] !== 'string') continue;
      try { out.push({rpc: item[1], data: JSON.parse(item[2])}); } catch {}
    }
  }
  return out;
}

const strings = (value, found = [], depth = 0) => {
  if (typeof value === 'string') found.push(value);
  else if (Array.isArray(value) && depth < 24) for (const v of value) strings(v, found, depth + 1);
  return found;
};

 
export function mediaRecords(data) {
  const out = [], seen = new Set();
  const walk = (v, depth) => {
    if (!Array.isArray(v) || depth > 20) return;
    if (UUID.test(v[0]) && UUID.test(v[1]) && UUID.test(v[2]) && v[3] == null && v[4] == null && Array.isArray(v[5])) {
      if (!seen.has(v[0])) {
        seen.add(v[0]);
        const all = strings(v);
        out.push({id: v[0], video: all.find(s => VIDEO_URL.test(s)) || null, poster: all.find(s => POSTER_URL.test(s)) || null});
      }
      return;
    }
    for (const x of v) walk(x, depth + 1);
  };
  walk(data, 0);
  return out;
}

const rpcsOf = url => { try { return (new URL(url).searchParams.get('rpcids') || '').split(','); } catch { return []; } };

 
export function createFlowWatch({tabId, debuggerApi = globalThis.chrome?.debugger, now = Date.now} = {}) {
  const target = {tabId}, pending = new Map(), media = new Map(), before = new Set(), fresh = new Set(), seenRpcs = new Map();
  let armedAt = 0, candidates = null, ambiguous = false, listening = false, notes = [];
  const note = text => { notes.push(text); if (notes.length > 20) notes.shift(); };
  const remember = record => { const old = media.get(record.id) || {}; media.set(record.id, {id: record.id, video: record.video || old.video || null, poster: record.poster || old.poster || null}); };
  async function read(requestId, rpcs) {
    let reply;
    try { reply = await debuggerApi.sendCommand(target, 'Network.getResponseBody', {requestId}); } catch (e) { note('reply not readable: ' + (e?.message || e)); return; }
    const text = reply?.base64Encoded ? atob(reply.body || '') : reply?.body;
    for (const frame of rpcFrames(text)) {
      const records = mediaRecords(frame.data);
      records.forEach(remember);
      if (armedAt) { const k = frame.rpc + ':' + records.length; seenRpcs.set(k, (seenRpcs.get(k) || 0) + 1); }
      if (!armedAt) { records.forEach(r => before.add(r.id)); continue; }
       
      if (frame.rpc === 'YhhmEf' && !candidates) {
        if (records.length === 1) candidates = [records[0].id];
        else if (records.length) { ambiguous = true; candidates = records.map(r => r.id); note('Generate reply had ' + records.length + ' videos'); }
      }
       
       
      for (const r of records) if (!before.has(r.id) && !media.get(r.id)?.video) fresh.add(r.id);
    }
  }
   
  const ours = () => candidates || (fresh.size === 1 ? [...fresh] : null);
  function onEvent(source, method, params) {
    if (source?.tabId !== tabId) return;
    if (method === 'Network.responseReceived') {
      const url = params?.response?.url || '';
      if (!/\/batchexecute\b/.test(url)) return;
      const rpcs = rpcsOf(url);
      if (rpcs.length) pending.set(params.requestId, rpcs);
    } else if (method === 'Network.loadingFinished' && pending.has(params?.requestId)) {
      const rpcs = pending.get(params.requestId); pending.delete(params.requestId);
      read(params.requestId, rpcs);
    } else if (method === 'Network.loadingFailed') pending.delete(params?.requestId);
  }
  return {
    async start() {
      if (listening || !debuggerApi?.onEvent) return false;
      debuggerApi.onEvent.addListener(onEvent); listening = true;
      try { await debuggerApi.sendCommand(target, 'Network.enable', {}); return true; }
      catch (e) { debuggerApi.onEvent.removeListener(onEvent); listening = false; note('Network.enable failed: ' + (e?.message || e)); return false; }
    },
    async stop() {
      if (!listening) return;
      debuggerApi.onEvent.removeListener(onEvent); listening = false;
      await debuggerApi.sendCommand(target, 'Network.disable', {}).catch(() => {});
    },
     
     
    async arm() {
      if (armedAt) for (const id of media.keys()) before.add(id);
      armedAt = now(); candidates = null; ambiguous = false; fresh.clear(); seenRpcs.clear();
      if (listening) await debuggerApi.sendCommand(target, 'Network.enable', {}).catch(e => note('Network.enable failed: ' + (e?.message || e)));
    },
     
    result() {
      if (ambiguous) return {ambiguous: true};
      if (fresh.size > 1 && !candidates) return {ambiguous: true};
      const c = ours(); if (!c) return null;
      const m = media.get(c[0]);
      return m ? {...m} : {id: c[0], video: null, poster: null};
    },
     
     
     
    named() { return !ambiguous && !!candidates; },
    get listening() { return listening; },
    notes: () => notes.slice(),
     
    summary() {
      const r = this.result();
      return 'Flow replies since Generate: ' + ([...seenRpcs].map(([k, n]) => k + 'x' + n).join(' ') || 'none')
        + '; our video: ' + (r?.ambiguous ? 'unclear (' + fresh.size + ' new)' : r?.id ? (r.video ? 'ready' : 'named, not ready') : 'not named yet')
        + (notes.length ? '; ' + notes.slice(-3).join('; ') : '');
    },
  };
}
