 
 
 
 
 
 
 
const WHO = '(?:young |old |older |elderly |adult |middle-aged |thin |tall |short |tired |nervous |frightened |weary )*(?:man|woman|boy|girl|person|suspect|prisoner|inmate|detainee|figure|teen|teenager|father|mother|son|daughter|husband|wife|worker|driver|guard)';
const HELD = '(?:hand-?cuffed|cuffed|shackled|zip-?tied|tied-?up|chained)';
const RULES = [
   
  [new RegExp('\\b' + HELD + '\\s+(?=' + WHO + '\\b)', 'gi'), ''],
   
  [new RegExp('\\b(his|her|their)\\s+(?:hands|wrists)\\s+(?:are\\s+|still\\s+)?' + HELD + '(?:\\s+(?:behind\\s+(?:his|her|their)\\s+back|in\\s+front(?:\\s+of\\s+(?:him|her|them))?|together))?', 'gi'), '$1 hands clasped together'],
   
  [/,?\s*\b(?:in|wearing|with|still in)\s+(?:steel |metal |police |heavy )?(?:handcuffs|hand-cuffs|cuffs|shackles|chains|zip-?ties)(?:\s+on(?:\s+(?:his|her|their)\s+wrists)?)?\b/gi, ''],
   
  [new RegExp('\\b' + HELD + '\\b', 'gi'), 'waiting'],
   
  [/\b(?:the\s+|a\s+pair\s+of\s+|his\s+|her\s+|their\s+)?(?:handcuffs|hand-cuffs|shackles)\b/gi, 'his wristwatch'],
];
const tidy = text => text.replace(/[ \t]{2,}/g, ' ').replace(/ ([,.;:])/g, '$1').replace(/,\s*,/g, ',').replace(/\(\s*\)/g, '');

 
export function softenLook(text) {
  const source = String(text ?? '');
  const parts = source.split(/("[^"\n]*"|“[^”\n]*”)/);
  const out = parts.map((part, i) => i % 2 ? part : RULES.reduce((value, [pattern, to]) => value.replace(pattern, to), part)).join('');
  return out === source ? source : tidy(out);
}

 
 
export function softenProject(project, {done = []} = {}) {
  const result = {changed: false, prompts: 0, imageIds: [], assetIds: [], example: null};
  if (!project) return result;
  const finished = new Set(done);
  const note = (from, to) => {
    result.changed = true; result.prompts++;
    if (!result.example) {
      const hit = new RegExp('[^.\\n,;:—–-]*\\b(?:' + HELD.slice(3, -1) + '|handcuffs|shackles)\\b[^.\\n,;:—–]*', 'i').exec(from);
      if (hit) result.example = {from: hit[0].trim().slice(0, 80), to: softenLook(hit[0]).trim().slice(0, 80)};
    }
    return to;
  };
  const apply = (holder, key) => { const from = holder?.[key]; if (typeof from !== 'string') return false; const to = softenLook(from); if (to === from) return false; holder[key] = note(from, to); return true; };
  for (const scene of project.scenes || []) {
    const image = apply(scene, 'imagePrompt');
    apply(scene, 'videoPrompt');
    if (image && !finished.has(scene.id)) result.imageIds.push(scene.id);
  }
  for (const asset of project.assets || []) if (apply(asset, 'imagePrompt')) result.assetIds.push(asset.id);
  if (Array.isArray(project.castLooks)) project.castLooks = project.castLooks.map(look => {
    if (typeof look === 'string') { const to = softenLook(look); return to === look ? look : note(look, to); }
    if (look && typeof look === 'object') for (const key of Object.keys(look)) apply(look, key);
    return look;
  });
  return result;
}
