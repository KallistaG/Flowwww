 
 
 
 
 
export const LOOKS = Object.freeze({natural: 0, balanced: 0.5, sharp: 1});
const TF_URL = new URL('../vendor/tf-4.22.0.min.js', import.meta.url).href;
const MODEL_URL = new URL('../assets/upscale/realesr-general-x4v3-pair.f16', import.meta.url).href;
const MANIFEST_URL = new URL('../assets/upscale/realesr-general-x4v3-pair.json', import.meta.url).href;
 
 
const TILE = 96, PAD = 8, BREATHE_MS = 15;

let tfReady = null, modelReady = null;
const networks = new Map();

function loadTf() {
  if (globalThis.tf?.conv2d) return Promise.resolve(globalThis.tf);
  return tfReady ||= new Promise((resolve, reject) => {
     
     
     
    if (!('regeneratorRuntime' in globalThis)) globalThis.regeneratorRuntime = undefined;
    const script = document.createElement('script');
    script.src = TF_URL;
    script.onload = () => {
      if (!globalThis.tf) return reject(Error('TensorFlow.js did not start.'));
       
       
      if (halfFloatRenderable()) globalThis.tf.env().set('WEBGL_FORCE_F16_TEXTURES', true);
      resolve(globalThis.tf);
    };
    script.onerror = () => { tfReady = null; reject(Error('TensorFlow.js could not be loaded.')); };
    document.head.append(script);
  });
}
function halfFloatRenderable() {
  try {
    const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
    return !!gl && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  } catch { return false; }
}
 
export function halfToFloat(u16) {
  const out = new Float32Array(u16.length);
  for (let i = 0; i < u16.length; i++) {
    const h = u16[i], sign = h & 0x8000 ? -1 : 1, exp = (h >> 10) & 31, frac = h & 1023;
    out[i] = exp === 0 ? sign * 2 ** -14 * (frac / 1024) : exp === 31 ? (frac ? NaN : sign * Infinity) : sign * 2 ** (exp - 15) * (1 + frac / 1024);
  }
  return out;
}
 
 
 
const REMOTE_MODEL_URL = 'https://repair.corethea.com/models/realesr-general-x4v3-pair.f16';
const MODEL_CACHE = 'flow-upscale-model-v1';
async function sha256(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function modelBytes(manifest) {
  try { const r = await fetch(MODEL_URL); if (r.ok) { const b = await r.arrayBuffer(); if (b.byteLength === manifest.values * 4) return b; } } catch {}
  const cache = globalThis.caches ? await caches.open(MODEL_CACHE).catch(() => null) : null;
  const hit = cache && await cache.match(REMOTE_MODEL_URL).catch(() => null);
  if (hit) { const b = await hit.arrayBuffer(); if (await sha256(b) === manifest.sha256) return b; await cache.delete(REMOTE_MODEL_URL).catch(() => {}); }
  const r = await fetch(REMOTE_MODEL_URL, {cache: 'no-store'});
  if (!r.ok) throw Error('the upscale model could not be downloaded (' + r.status + ')');
  const b = await r.arrayBuffer();
  if (await sha256(b) !== manifest.sha256) throw Error('the downloaded upscale model did not match');
  if (cache) await cache.put(REMOTE_MODEL_URL, new Response(b.slice(0), {headers: {'Content-Type': 'application/octet-stream'}})).catch(() => {});
  return b;
}
 
export async function prepareModel() { await loadModel(); }
async function loadModel() {
  return modelReady ||= (async () => {
    const manifest = await fetch(MANIFEST_URL).then(r => r.json()), bytes = await modelBytes(manifest);
    const all = halfToFloat(new Uint16Array(bytes));
    if (all.length !== manifest.values * 2) throw Error('The upscale model file is incomplete.');
    return {manifest, smooth: all.subarray(0, manifest.values), texture: all.subarray(manifest.values)};
  })().catch(error => { modelReady = null; throw error; });
}
 
 
function rendererName() {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2') || new OffscreenCanvas(1, 1).getContext('webgl');
  if (!gl) return '';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
}
export function softwareGraphics() {
  try {
    const renderer = rendererName();
    if (!renderer) return 'no WebGL';
    return /swiftshader|llvmpipe|software|basic render/i.test(renderer) ? renderer : '';
  } catch { return ''; }
}
 
 
export function graphicsName() {
  try {
    const r = rendererName(), m = r.match(/^ANGLE \([^,]*,\s*(.+?)(?:\s*\(0x[0-9a-f]+\))?(?:\s+Direct3D|\s+OpenGL|\s+Vulkan|,|\)$)/i);
    return (m ? m[1] : r).trim();
  } catch { return ''; }
}
 
 
 
let quietGpuWarning = false;
function hideGpuMemoryWarning() {
  if (quietGpuWarning) return;
  quietGpuWarning = true;
  const warn = console.warn.bind(console);
  console.warn = (...args) => { if (/^High memory usage in GPU/.test(String(args[0] ?? ''))) return; warn(...args); };
}
 
async function network(look) {
  const software = softwareGraphics();
  if (software) throw Error(`this PC has no hardware graphics for AI upscaling (${software})`);
  const tf = await loadTf();
  if (!['webgl', 'webgpu'].includes(tf.getBackend())) {
    if (!(await tf.setBackend('webgl').catch(() => false))) throw Error('This PC has no WebGL graphics for AI upscaling.');
    await tf.ready();
  }
  hideGpuMemoryWarning();
  const key = String(look);
  if (networks.has(key)) return {tf, layers: networks.get(key)};
  const {manifest, smooth, texture} = await loadModel();
  const mixed = new Float32Array(smooth.length);
  for (let i = 0; i < mixed.length; i++) mixed[i] = look * smooth[i] + (1 - look) * texture[i];
  let at = 0;
  const take = n => mixed.subarray(at, at += n);
  const layers = manifest.layers.map(l => ({
    kernel: tf.tensor4d(take(9 * l.in * l.out), [3, 3, l.in, l.out]),
    bias: tf.tensor1d(take(l.out)),
    alpha: l.prelu ? tf.tensor1d(take(l.out)) : null
  }));
  if (at !== mixed.length) throw Error('The upscale model layout does not match.');
  networks.set(key, layers);
  return {tf, layers};
}
function run(tf, layers, input) {    
  return tf.tidy(() => {
    let y = input;
    for (const l of layers) {
      y = tf.add(tf.conv2d(y, l.kernel, 1, 'same'), l.bias);
      if (l.alpha) y = tf.prelu(y, l.alpha);
    }
    const [, h, w] = input.shape;
    return tf.clipByValue(tf.add(tf.depthToSpace(y, 4), tf.image.resizeNearestNeighbor(input, [h * 4, w * 4])), 0, 1);
  });
}
 
 
function breathe() {
  if (document.visibilityState === 'visible') return new Promise(resolve => setTimeout(resolve, BREATHE_MS));
  return new Promise(resolve => { const channel = new MessageChannel(); channel.port1.onmessage = () => resolve(); channel.port2.postMessage(0); });
}
 
export async function upscaleFrame(source, {look = LOOKS.balanced, scale = 2, type = 'image/png', quality} = {}) {
  const {tf, layers} = await network(look);
  const w = source.width, h = source.height;
  const read = new OffscreenCanvas(w, h), readCtx = read.getContext('2d', {willReadFrequently: true});
  readCtx.drawImage(source, 0, 0);
  const rgba = readCtx.getImageData(0, 0, w, h).data, rgb = new Float32Array(w * h * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) { rgb[j] = rgba[i] / 255; rgb[j + 1] = rgba[i + 1] / 255; rgb[j + 2] = rgba[i + 2] / 255; }
  const image = tf.tensor4d(rgb, [1, h, w, 3]);
   
   
  const gpuScale = scale === 2 ? 2 : 4, outW = w * gpuScale, outH = h * gpuScale, pixels = new Uint8ClampedArray(outW * outH * 4);
   
  const tileSize = document.visibilityState === 'visible' ? TILE : TILE * 2;
  try {
    for (let y0 = 0; y0 < h; y0 += tileSize) for (let x0 = 0; x0 < w; x0 += tileSize) {
      const x1 = Math.min(w, x0 + tileSize), y1 = Math.min(h, y0 + tileSize);
      const px0 = Math.max(0, x0 - PAD), py0 = Math.max(0, y0 - PAD), px1 = Math.min(w, x1 + PAD), py1 = Math.min(h, y1 + PAD);
      const tile = tf.slice(image, [0, py0, px0, 0], [1, py1 - py0, px1 - px0, 3]);
      const out = run(tf, layers, tile);
      let core = tf.slice(out, [0, (y0 - py0) * 4, (x0 - px0) * 4, 0], [1, (y1 - y0) * 4, (x1 - x0) * 4, 3]);
      if (gpuScale === 2) { const half = tf.avgPool(core, 2, 2, 'valid'); core.dispose(); core = half; }
       
       
      const values = core.dataSync(), tw = (x1 - x0) * gpuScale, th = (y1 - y0) * gpuScale;
       
      for (let yy = 0, j = 0; yy < th; yy++) {
        for (let o = ((y0 * gpuScale + yy) * outW + x0 * gpuScale) * 4, end = o + tw * 4; o < end; o += 4, j += 3) {
          pixels[o] = values[j] * 255; pixels[o + 1] = values[j + 1] * 255; pixels[o + 2] = values[j + 2] * 255; pixels[o + 3] = 255;
        }
      }
      tf.dispose([tile, out, core]);
      await breathe();    
    }
  } finally { image.dispose(); }
  const result = new OffscreenCanvas(outW, outH);
  result.getContext('2d').putImageData(new ImageData(pixels, outW, outH), 0, 0);
  let final = result;
  if (gpuScale !== scale) {    
    final = new OffscreenCanvas(Math.round(w * scale), Math.round(h * scale));
    const ctx = final.getContext('2d'); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(result, 0, 0, final.width, final.height);
  }
  return final.convertToBlob(quality == null ? {type} : {type, quality});
}
