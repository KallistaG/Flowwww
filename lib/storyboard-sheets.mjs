 
 
 
 

export const SHEET_SIZE = 4;
export const MAX_PEOPLE = 3;

const isCharacterCard = asset => /\bcharacter reference (?:sheet|image|card)\b/i.test(asset?.imagePrompt || '');

 
 
export function peopleIn(scene, assets = []) {
  const cards = (scene.references || []).map(id => assets.find(a => a.id === id)).filter(isCharacterCard);
  if (cards.length) return cards.length;
  const text = String(scene.imagePrompt || '');
   
  const names = new Set([...text.matchAll(/(?<![\p{L}])(\p{Lu}[\p{L}'-]+(?:\s\p{Lu}[\p{L}'-]+)?)(?:\s+\p{Ll}+){0,3}\s+(?:camera|screen)\s+(?:LEFT|RIGHT|CENTER|CENTRE)\b/gu)].map(m => m[1]));
   
  for (const m of text.matchAll(/(?<![\p{L}])(\p{Lu}[\p{L}'-]+(?:\s\p{Lu}[\p{L}'-]+)?)\s+and\s+(?=\p{Lu}[^.;]{0,60}?(?:camera|screen)\s+(?:LEFT|RIGHT|CENTER|CENTRE)\b)/gu)) names.add(m[1]);
   
   
   
   
  const all = [...names].filter(n => n !== n.toUpperCase());
   
   
  const people = all.filter(n => !all.some(m => m !== n && (m.startsWith(n + ' ') || m.endsWith(' ' + n))));
  return Math.max(1, people.length);
}

 
 
 
export function planSheets(scenes, assets = [], {tried = [], maxPeople = MAX_PEOPLE} = {}) {
  const triedSet = new Set(tried), plan = [];
  let run = [];
  const flush = () => { for (const s of run) plan.push({kind: 'single', ids: [s.id]}); run = []; };
  for (const scene of scenes) {
    const eligible = !triedSet.has(scene.id) && peopleIn(scene, assets) <= maxPeople;
    if (!eligible) { flush(); plan.push({kind: 'single', ids: [scene.id]}); continue; }
    if (run.length && Boolean(run[0].references?.length) !== Boolean(scene.references?.length)) flush();
    run.push(scene);
    if (run.length === SHEET_SIZE) { plan.push({kind: 'sheet', ids: run.map(s => s.id)}); run = []; }
  }
  flush();
  return plan;
}

 
 
 
const CHILD_LOOK = /\b(?:girl|boy|child|kid|toddler|baby|infant|schoolgirl|schoolboy|daughter|son)\b|\b(?:[1-9]|1[0-7])\s*-?\s*years?\s*old\b/i;
const BARE_CLOTHES = /\b(?:sando|undershirt|under-shirt|tank[- ]?top|singlet|camisole|sleeveless(?:\s+(?:shirt|top|vest))?|swim(?:suit|wear|ming\s+trunks)|bikini|trunks|shirtless|bare[- ]chested|topless|no\s+shirt|diaper|underwear|briefs)\b/gi;
export function childClothes(look) {
  if (!CHILD_LOOK.test(look)) return look;
  return String(look).replace(BARE_CLOTHES, 't-shirt').replace(/\bt-shirt(?:,?\s+t-shirt)+\b/gi, 't-shirt');
}
function sceneLooks(scene) {
  const block = String(scene.videoPrompt || '').match(/CHARACTERS\s*[—–-][^:]*:\s*([\s\S]*?)(?=\bTIMELINE\b|\bAUDIO\b|$)/)?.[1] || '';
   
   
  const outfit = s => s.replace(/^.*?;\s*wearing\s+(.+?),\s*the same outfit as in the start frame for the whole clip$/, '$1');
  return new Map([...block.matchAll(/(\p{Lu}[\p{L}'.-]+(?:\s\p{Lu}[\p{L}'.-]+)?)\s+[—–-]\s+([^.\n]+?)\.?\s*Screen side/gu)].map(m => [m[1], childClothes(outfit(m[2].trim()))]));
}
 
const CLOTHES = /\b(?:shirt|t-shirt|blouse|dress|gown|suit|tuxedo|uniform|jacket|cardigan|coat|overcoat|vest|waistcoat|blazer|sweater|hoodie|polo|skirt|pants|trousers|jeans|apron|barong|duster|robe|pajamas|sando|tank top|scrubs|sweatshirt)\b/i;
 
 
 
export function sceneClothesLine(scene) {
  const looks = [...sceneLooks(scene)].filter(([, look]) => CLOTHES.test(look));
  const prompt = String(scene.imagePrompt || '');
  if (!looks.length || /\bCLOTHES:/.test(prompt)) return '';
  const kids = looks.some(([, look]) => CHILD_LOOK.test(look)) || CHILD_LOOK.test(prompt);
  return ' CLOTHES: ' + looks.map(([name, look]) => name + ' — ' + look).join('; ') + '.' + (kids ? ' The children are fully clothed in these clothes; no one kisses or touches the children.' : '');
}

 
 
 
export function findGrid(image, {white = 228, share = 0.85, wide = false} = {}) {
  const {width: w, height: h, data} = image;
  const lineWhite = (axis, i) => {
    let hit = 0, n = 0;
    if (axis === 'row') for (let x = 0; x < w; x += 3) { const o = (i * w + x) * 4; n++; if (data[o] >= white && data[o + 1] >= white && data[o + 2] >= white) hit++; }
    else for (let y = 0; y < h; y += 3) { const o = (y * w + i) * 4; n++; if (data[o] >= white && data[o + 1] >= white && data[o + 2] >= white) hit++; }
    return hit / n >= share;
  };
  const spans = axis => {
    const size = axis === 'row' ? h : w, out = [];
    let start = 0, inWhite = true;    
    for (let i = 0; i <= size; i++) {
      const white = i < size && lineWhite(axis, i);
      if (!white && inWhite) { start = i; inWhite = false; }
      else if ((white || i === size) && !inWhite) { if (i - start > size * 0.12) out.push([start, i]); inWhite = true; }
    }
    return out;
  };
  const rows = spans('row'), cols = spans('col');
  if (rows.length !== 2 || cols.length !== 2) return {ok: false, reason: `the sheet has ${cols.length} column(s) x ${rows.length} row(s), not a 2x2 grid`};
   
   
   
   
   
  const lum = (x, y) => { const o = (y * w + x) * 4; return (data[o] + data[o + 1] + data[o + 2]) / 3; };
  const residue = (edge, inward) => {    
    let hit = 0;
    for (let i = 0; i < edge.length; i++) { const e = lum(...edge[i]); if (e >= 170 && e - lum(...inward[i]) >= 35) hit++; }
    return edge.length ? hit / edge.length : 0;
  };
  const rowLine = (b, y) => Array.from({length: b.w}, (_, i) => [b.x + i, y]);
  const colLine = (b, x) => Array.from({length: b.h}, (_, i) => [x, b.y + i]);
  const shave = (b, row, col) => {
     
     
    if (row === 1) { b.y++; b.h--; } else b.h--;
    if (col === 1) { b.x++; b.w--; } else b.w--;
    if (row === 1) for (let k = 0; k < 6 && b.h > 8 && residue(rowLine(b, b.y), rowLine(b, b.y + 3)) > 0.1; k++) { b.y++; b.h--; }
    if (row === 0) for (let k = 0; k < 6 && b.h > 8 && residue(rowLine(b, b.y + b.h - 1), rowLine(b, b.y + b.h - 4)) > 0.1; k++) b.h--;
    if (col === 1) for (let k = 0; k < 6 && b.w > 8 && residue(colLine(b, b.x), colLine(b, b.x + 3)) > 0.1; k++) { b.x++; b.w--; }
    if (col === 0) for (let k = 0; k < 6 && b.w > 8 && residue(colLine(b, b.x + b.w - 1), colLine(b, b.x + b.w - 4)) > 0.1; k++) b.w--;
    return b;
  };
  const boxes = rows.flatMap(([y0, y1], r) => cols.map(([x0, x1], c) => shave({x: x0, y: y0, w: x1 - x0, h: y1 - y0}, r, c)));
  const ws = boxes.map(b => b.w), hs = boxes.map(b => b.h);
   
   
  if (Math.max(...ws) - Math.min(...ws) > w * 0.12 || Math.max(...hs) - Math.min(...hs) > h * 0.12) return {ok: false, reason: 'the four panels are not equal'};
   
   
   
   
  if (wide) {
    for (const b of boxes) { const shape = b.w / b.h; if (shape < 1.4 || shape > 16 / 9 + 0.12) return {ok: false, reason: `the panels are not 16:9 (${shape.toFixed(2)})`}; }
    return {ok: true, boxes: boxes.map(b => {
      const w = Math.min(b.w, Math.round(b.h * 16 / 9)), h = Math.min(b.h, Math.round(b.w * 9 / 16));
      return {x: b.x + Math.floor((b.w - w) / 2), y: b.y + Math.floor((b.h - h) / 4), w, h};
    })};
  }
  for (const b of boxes) { const shape = b.w / b.h; if (shape < 9 / 16 - 0.06 || shape > 0.7) return {ok: false, reason: `the panels are not 9:16 (${shape.toFixed(2)})`}; }
  const fitted = boxes.map(b => {
    const w = Math.min(b.w, Math.round(b.h * 9 / 16)), h = b.w / b.h < 9 / 16 - 0.04 ? Math.round(b.w * 16 / 9) : b.h;    
    return {x: b.x + Math.floor((b.w - w) / 2), y: b.y + Math.floor((b.h - h) / 4), w, h};
  });
  return {ok: true, boxes: fitted};
}
