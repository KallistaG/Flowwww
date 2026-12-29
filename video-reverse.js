 
 
 
 
 
(() => {
  'use strict';
  const MAX_BYTES = 200 * 1024 * 1024, MAX_SECONDS = 15 * 60, PART_MAX = 18, BATCH_MAX = 8, MAX_BATCHES = 15, REPAIRS = 3;
   
   
  const FILES = {analyzer: '0xflow-video-reader.md', builder: '0xflow-scene-rebuilder.md'};

  const AUTOMATION = [
    '',
    '---',
    'Start now with batch 1: reply with ONE fenced json block and nothing before or after it, holding at most ' + BATCH_MAX + ' scenes in the Section 9 shape, with "done": true only in the batch that holds the last line of RECORD 6.'
  ].join('\n');
  const NEXT = 'tuloy — next batch: ONE fenced json block in the same shape (only new cards in "assets", scene IDs continuing, "done" true only on the last batch).';

   

   
  function looseJson(text) {
    try { return JSON.parse(text); } catch {}
    let out = '', inString = false, escaped = false;
    for (const c of String(text)) {
      if (inString) {
        if (escaped) escaped = false;
        else if (c === '\\') escaped = true;
        else if (c === '"') inString = false;
        else if (c === '\n') { out += '\\n'; continue; }
        else if (c === '\r') continue;
        else if (c === '\t') { out += '\\t'; continue; }
      } else if (c === '"') inString = true;
      out += c;
    }
    return JSON.parse(out.replace(/,\s*([}\]])/g, '$1'));
  }

   
   
   
   
  const CUT_W = 64, CUT_H = 36, CUT_STEP = 0.1, CUT_MIN_SHOT = 0.5;
  function frameSignature(rgba, w = CUT_W, h = CUT_H) {
    const hist = new Float32Array(48), grey = new Float32Array(144), n = w * h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      hist[r >> 4]++; hist[16 + (g >> 4)]++; hist[32 + (b >> 4)]++;
      grey[Math.floor(y * 9 / h) * 16 + Math.floor(x * 16 / w)] += (r * 0.299 + g * 0.587 + b * 0.114) / 255;
    }
    for (let i = 0; i < 48; i++) hist[i] /= n;
    const cell = n / 144; for (let i = 0; i < 144; i++) grey[i] /= cell;
    return {hist, grey};
  }
   
   
  function frameDifference(a, b) {
    let h = 0, p = 0;
    for (let i = 0; i < 48; i++) h += Math.abs(a.hist[i] - b.hist[i]);
    for (let i = 0; i < 144; i++) p += Math.abs(a.grey[i] - b.grey[i]);
    return {hist: h / 6, pix: p / 144};
  }
   
   
   
  const CUT_PIX = 0.1, CUT_HIST = 0.4;
   
  const isCut = d => d.hist >= CUT_HIST || d.pix >= CUT_PIX || (d.hist >= 0.25 && d.pix >= 0.06);
  const sameShot = d => d.hist < 0.2 && d.pix < 0.07;
   
   
  function cutsFromFrames(frames, {minShot = CUT_MIN_SHOT} = {}) {
    const diffs = frames.map((x, i) => i ? frameDifference(frames[i - 1].sig, x.sig) : {hist: 0, pix: 0}), cuts = [];
    for (let i = 1; i < frames.length; i++) {
      const d = diffs[i];
      if (!isCut(d) && !(d.hist >= 0.12 && d.pix >= 0.06)) continue;
      const around = [];
      for (let j = i - 1; j >= 1 && frames[i].t - frames[j].t <= 1.5; j--) if (frames[i].t - frames[j].t > 0.25) around.push(diffs[j].pix);
      for (let j = i + 1; j < frames.length && frames[j].t - frames[i].t <= 1.5; j++) if (frames[j].t - frames[i].t > 0.25) around.push(diffs[j].pix);
      around.sort((x, y) => x - y);
      const usual = around.length ? around[around.length >> 1] : 0;
      if (d.hist < CUT_HIST && d.pix < usual * 4) continue;
       
       
      if (!isCut(d) && d.pix < Math.max(usual * 8, 0.06)) continue;
      const next = frames[i + 1];
      if (next && next.t - frames[i].t < 0.35 && sameShot(frameDifference(frames[i - 1].sig, next.sig))) continue;
      const before = frames[i - 2];    
      if (before && frames[i].t - before.t < 0.35 && sameShot(frameDifference(before.sig, frames[i].sig))) continue;
      const t = Math.round(frames[i].t * 10) / 10, last = cuts.length ? cuts[cuts.length - 1] : 0;
      if (t - last < minShot) continue;
      cuts.push(t);
    }
     
     
     
     
     
    const moving = d => d.hist >= 0.08;
    for (let i = 1; i < frames.length;) {
      if (!moving(diffs[i])) { i++; continue; }
      let j = i; while (j + 1 < frames.length && moving(diffs[j + 1])) j++;
      const span = frames[j].t - frames[i - 1].t;
      if (span >= 0.4 && span <= 3.5) {
        const ends = frameDifference(frames[i - 1].sig, frames[j].sig);
        let peak = i; for (let k = i; k <= j; k++) if (diffs[k].hist + diffs[k].pix > diffs[peak].hist + diffs[peak].pix) peak = k;
        const t = Math.round(frames[peak].t * 10) / 10;
        if ((ends.hist >= CUT_HIST || ends.pix >= CUT_PIX) && !cuts.some(c => c >= frames[i - 1].t - minShot && c <= frames[j].t + minShot)) cuts.push(t);
      }
      i = j + 1;
    }
    cuts.sort((x, y) => x - y);
     
    const end = frames.length ? frames[frames.length - 1].t : 0;
    return cuts.filter((t, k) => end - t >= 1 && (!k || t - cuts[k - 1] >= minShot));
  }
  const clockTime = t => { const m = Math.floor(t / 60), sec = t - m * 60; return String(m).padStart(2, '0') + ':' + (sec < 10 ? '0' : '') + sec.toFixed(1); };
   
   
  function cutsMessage(cuts, seconds) {
    if (!Array.isArray(cuts) || !cuts.length || !(seconds > 0)) return '';
    const shots = [0, ...cuts].map((start, i, all) => ({start, end: i + 1 < all.length ? all[i + 1] : seconds}));
    const avg = seconds / shots.length;
    return ['', '---', 'MEASURED CAMERA CUTS — 0xFlow measured the cuts of this video from its frames (' + shots.length + ' shots, ' + clockTime(seconds) + ' long, about ' + avg.toFixed(1) + ' s per shot). A new shot starts at each of these times (mm:ss.s):',
      cuts.map(clockTime).join(', '),
      'Use these real times: every [mm:ss] in RECORD 6 and RECORD 7 sits in the shot where it really happens, write a [mm:ss] SHOT: line in RECORD 6 at 00:00 and at each of these cuts (size, camera style/move, angle, looks into lens yes/no), a CUT TO is written only at one of these cuts, and the rebuilt shots keep the original\'s rhythm (short where the original cuts fast, long where it holds). A slow fade or dissolve may not be listed; add it if you see one. The word limit of each shot still comes first: a line too long for a short shot gets a longer shot or continues in the next one.'].join('\n');
  }

   
  function geminiFailed(text) {
    const t = String(text || '').trim();
    return t.length < 300 && /encountered an error|something went wrong|could you try again|try again later/i.test(t);
  }
   
  function parseBatch(reply) {
    const codes = (Array.isArray(reply?.codes) ? reply.codes : []).slice().sort((a, b) => b.length - a.length);
    const text = String(reply?.text ?? reply ?? '');
    const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map(m => m[1]);
    const brace = text.indexOf('{') >= 0 ? [text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)] : [];
    for (const raw of [...codes, ...fenced, ...brace]) {
      let data;
      try { data = looseJson(String(raw).trim()); } catch { continue; }
      if (!data || !Array.isArray(data.scenes)) continue;
      return {
        title: String(data.title || '').trim(), voice: String(data.voice || '').trim(), done: data.done === true,
        assets: (Array.isArray(data.assets) ? data.assets : []).filter(a => a && typeof a.id === 'string').map(a => ({id: a.id.trim(), imagePrompt: String(a.imagePrompt || '').trim()})),
        scenes: data.scenes.filter(s => s && typeof s === 'object').map(s => ({
          id: String(s.id || ''), durationSeconds: Number(s.durationSeconds) || 10, speech: String(s.speech ?? '').replace(/\s+/g, ' ').trim(),
          caption: String(s.caption ?? ''), imagePrompt: String(s.imagePrompt || '').trim(), videoPrompt: String(s.videoPrompt || '').replace(/\r\n?/g, '\n').trim(),
          references: Array.isArray(s.references) ? [...new Set(s.references.map(String))] : [], source: String(s.source ?? '').trim()}))
      };
    }
    return null;
  }

   
   
  const REVERSE_HINT_MAX = 160;
   
  const REVERSE_STORY_HINT_MAX = 300;
  const STORY_MODES = ['keep', 'new', 'custom'];
  const DEFAULT_LANGUAGES = ['English', 'Tagalog', 'English and Tagalog', 'Spanish', 'Portuguese', 'French', 'German', 'Vietnamese', 'Indonesian', 'Thai', 'Hindi', 'Korean', 'Japanese', 'Chinese (Mandarin)', 'Arabic', 'Bangla', 'Urdu', 'Romanian', 'Burmese'];
   
   
  const REVERSE_LANGUAGE_MAX = 40;
   
   
  const NEW_LANGUAGES = ['Burmese'];
  function sanitizeCharacterHint(hint, max = REVERSE_HINT_MAX) {
    return String(hint || '').replace(/[\u0000-\u001f\u007f-\u009f\u2027-\u202f\u2060-\u206f]+/g, ' ').replace(/[`"]+/g, "'").replace(/\s+/g, ' ').trim().slice(0, max);
  }
  function sanitizeStoryHint(hint) { return sanitizeCharacterHint(hint, REVERSE_STORY_HINT_MAX); }
  function sanitizeLanguageName(name) { const n = sanitizeCharacterHint(name, REVERSE_LANGUAGE_MAX).replace(/[{}<>\\]+/g, ' ').replace(/\s+/g, ' ').trim(); return /\p{L}/u.test(n) ? n : ''; }
  function normalizeOptions(options = {}, B = globalThis.FacelessBuilder) {
    const characters = options?.characters === 'new' ? 'new' : 'keep';
    const characterHint = characters === 'new' ? sanitizeCharacterHint(options?.characterHint) : '';
    const allowed = (Array.isArray(B?.LANGUAGES) ? B.LANGUAGES : DEFAULT_LANGUAGES).filter(l => l !== 'Custom');
    const rawLang = String(options?.language || '').trim(), typed = sanitizeLanguageName(options?.customLanguage);
     
     
    let language = '', customLanguage = '';
    if (rawLang === 'Custom' || (typed && rawLang === typed)) {
      const listed = allowed.find(l => l.toLowerCase() === typed.toLowerCase());
      language = listed || typed; customLanguage = listed ? '' : typed;
    } else if (rawLang && rawLang !== 'same' && allowed.includes(rawLang)) language = rawLang;
     
    let story = STORY_MODES.includes(options?.story) ? options.story : 'keep';
    const storyHint = story === 'custom' ? sanitizeStoryHint(options?.storyHint) : '';
    if (story === 'custom' && !storyHint) story = 'new';
    return {characters, characterHint, language, customLanguage, story, storyHint};
  }
  function languageLabelFor(language) {
    const lang = String(language || '').trim();
    if (!lang) return '';
    return lang === 'English and Tagalog' ? 'in natural Taglish' : 'in natural ' + lang;
  }
  function detectVideoLanguage(recordText, languages = globalThis.FacelessBuilder?.LANGUAGES) {
    const m = String(recordText || '').match(/^\s*(?:[-*•]\s*)?(?:\*\*)?Spoken language(?:\*\*)?\s*:\s*(.+)$/im);
    if (!m) return '';
    const full = m[1].replace(/\*\*/g, '').trim();
    const main = full.split(/\s*[—–]\s*|\s+-\s+|\(/)[0].trim() || full;
    const allowed = (Array.isArray(languages) ? languages : DEFAULT_LANGUAGES).filter(l => l !== 'Custom' && l !== 'English and Tagalog');
    const candidates = [
      ...allowed.map(lang => ({lang, re: new RegExp('\\b' + lang.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i')})),
      {lang: 'Tagalog', re: /\bfilipino\b/i},
      {lang: 'Chinese (Mandarin)', re: /\b(?:mandarin|chinese)\b/i},
      {lang: 'Bangla', re: /\bbengali\b/i},
      {lang: 'Burmese', re: /\bmyanmar\b/i}
    ];
    const matchIn = text => {
      if (/\btaglish\b/i.test(text) || (/\b(?:tagalog|filipino)\b/i.test(text) && /\benglish\b/i.test(text))) return 'English and Tagalog';
      let best = null;
      for (const c of candidates) {
        if (!allowed.includes(c.lang)) continue;
        const hit = text.match(c.re);
        if (hit && (!best || hit.index < best.index)) best = {lang: c.lang, index: hit.index};
      }
      return best ? best.lang : '';
    };
    return matchIn(main) || matchIn(full);
  }
  function setupFor(title, count, mixed = false, language = 'Tagalog') {
    const lang = String(language || '').trim(), listed = Array.isArray(globalThis.FacelessBuilder?.LANGUAGES) ? globalThis.FacelessBuilder.LANGUAGES : DEFAULT_LANGUAGES;
     
    const custom = lang && lang !== 'same' && lang !== 'Custom' && !listed.includes(lang) ? sanitizeLanguageName(lang) : '';
    return {niche: '34', topicMode: 'Reference description', topic: 'Rebuilt from the user’s own video: ' + (title || 'Tagalog drama'), ...(custom ? {language: 'Custom', customLanguage: custom} : {language: lang && lang !== 'same' && lang !== 'Custom' ? lang : 'Tagalog'}),
      sceneDuration: '10', sceneCount: String(count), format: 'Cinematic story', partsTotal: '1', partNumber: 1, style: 'Photorealistic cinematic',
      imageMode: 'Extension image queue', exportProfile: 'Scene image + video', destination: 'Save in extension', imageWorkflow: 'Reference images first', reverseVideo: true, ...(mixed ? {sceneLengths: mixed === 'flex' ? 'flex' : 'mixed'} : {})};
  }

   
   
   
   
  const SHOT_MAX = {2: 6, 2.5: 8, 3: 10, 3.5: 12, 4: 13, 4.5: 15, 5: 16};
  const clock = t => { const [m, sec] = String(t).split(':'); return Number(m) * 60 + Number(sec); };
  function shotBudgetDetails(scene, B, translateLanguage = '', newStory = false) {
    const out = [], count = typeof B?.spokenWords === 'function' ? B.spokenWords : text => String(text).trim().split(/\s+/).filter(Boolean).length;
    for (const m of String(scene.videoPrompt || '').matchAll(/\[(\d{1,2}:\d{2}(?:\.\d+)?)\s*[-–]\s*(\d{1,2}:\d{2}(?:\.\d+)?)\]\s*SHOT\s*(\d+)\s*[—-]([^]*?)(?=\[\d{1,2}:|\nAUDIO\s*[—-]|$)/g)) {
      const length = clock(m[2]) - clock(m[1]), max = SHOT_MAX[length] || Math.floor(length * 3.3);
      const words = count([...m[4].matchAll(/["“]([^"”]+)["”]/g)].map(x => x[1]).join(' '));
      if (words > max) out.push('SHOT ' + m[3] + ' [' + m[1] + '-' + m[2] + '] is ' + length + ' s and holds ' + words + ' spoken words; a ' + length + ' s shot may hold at most ' + max);
    }
    if (!out.length) return '';
    const fix = translateLanguage
      ? 'Fix: shorten the ' + translateLanguage + ' translation so it keeps the same meaning and fits the shot\'s word limit (or make that shot longer by taking time from a shot with fewer words or a silent shot, keeping the scene length). Never split one line into extra lines.'
      : newStory
        ? 'Fix: shorten your new line so it fits the shot\'s word limit (same meaning), or make that shot longer by taking time from a shot with fewer words or a silent shot, keeping the scene length.'
        : 'Fix: make that shot longer by taking time from a shot with fewer words or a silent shot, keeping the scene length, or move the words that do not fit into the next shot of the same speaker or the next scene. Never drop or change a spoken word.';
    return ' (' + out.join('; ') + '. ' + fix + ')';
  }
   
   
  function sceneBudgetDetails(scene, B, mode = false, translateLanguage = '', newStory = false) {
    const count = typeof B?.spokenWords === 'function' ? B.spokenWords : text => String(text).trim().split(/\s+/).filter(Boolean).length;
    const words = count(String(scene.speech || '')), len = Number(scene.durationSeconds) || 10, max = Math.floor(len * 2.5);
    if (words <= max) return '';
    const need = Math.ceil(words / 2.5 - 1e-9);
     
    const longer = mode === 'flex' ? (need <= 10 ? Math.max(3, need) : 0) : mode ? (LENGTHS.find(l => l >= need) || 0) : 0;
    const extra = words - max;
    const move = (newStory ? 'shorten your new lines (same meaning), or ' : translateLanguage ? 'shorten the ' + translateLanguage + ' translation of its lines (same meaning, never split a line into extra lines), or ' : '') + 'move its last spoken line(s) (at least ' + extra + ' words) ' + (translateLanguage || newStory ? '' : 'word for word ') + 'to the start of the next scene, or into a new scene right after it (renumber the scenes after it and keep the quotes equal to speech)';
    const fix = longer
      ? 'Make it a ' + longer + '-second scene (durationSeconds, the heading, OUTPUT and the shot times up to 00:' + String(longer).padStart(2, '0') + '; a ' + longer + ' s scene holds ' + Math.floor(longer * 2.5) + ' words), or ' + move
      : move;
    const tail = newStory ? 'Keep the new story; never bring back a line of the original video.' : translateLanguage ? 'Keep every line, in the same order.' : 'Never drop or change a spoken word.';
    return ' (it is ' + len + ' s and holds ' + words + ' spoken words; a ' + len + ' s scene may hold at most ' + max + '. Fix: ' + fix + '. ' + tail + ')';
  }
  function sceneProblems(batch, known, B) {
    const assets = [...known.assets, ...batch.assets.filter(a => !known.assets.some(k => k.id === a.id))], voice = known.voice || batch.voice;
    const problems = [];
    if (!batch.scenes.length) problems.push('the batch has no scenes');
    batch.scenes.forEach((scene, i) => {
      const label = scene.id || 'scene ' + (i + 1);
       
       
      const used = assets.filter(a => scene.references.includes(a.id));
      const {source, ...plain} = scene;
      try { B.validateProject({title: known.title || batch.title || 'Video', voice, assets: used, scenes: [{...plain, id: 'scene_001'}]}, setupFor(known.title || batch.title, 1, known.mixed, known.language)); }
      catch (e) { const text = String(e.message || e); problems.push(label + ': ' + text.replace(/scene_001/g, label) + (/individual shot word budget/i.test(text) ? shotBudgetDetails(scene, B, known.translateLanguage, known.newStory) : /scene voice budget/i.test(text) ? sceneBudgetDetails(scene, B, known.mixed, known.translateLanguage, known.newStory) : '')); }
    });
    return problems;
  }

   
   
  const TAGALOG_WORDS = new Set('ang ng mga na sa si ni po ko mo ka siya ako ikaw kayo tayo kami sila hindi oo opo kaya lang pala ba naman nga ito iyan yan iyon yun natin namin ninyo nila din rin pa kung pero at may wala dito diyan doon saan bakit paano sino ano anak sige ngayon talaga muna ha eh kasi daw raw nang yung kay kina akin atin amin iyo kanya'.split(' '));
  const ENGLISH_WORDS = new Set('the a an your you i is are to of and it me my we us our sir maam ma\'am doesn\'t don\'t make money call give most good evening welcome please thank thanks yes no what why how this that be do does not with for at else anything everything'.split(' '));
  function englishOnly(line) {
    const words = line.toLowerCase().replace(/[^a-z'\s-]/g, ' ').split(/\s+/).filter(Boolean);
    return words.length >= 2 && !words.some(w => TAGALOG_WORDS.has(w.replace(/^'|'$/g, ''))) && words.some(w => ENGLISH_WORDS.has(w));
  }
   
   
   
  const BACK = /back (?:is )?(?:turned )?to(?:ward)? (?:the )?camera|(?:seen )?from behind|from the back|back of (?:her|his|their) head|(?:faces|facing|turned) away|shoulder (?:soft |blurred )?(?:at|on) the (?:left|right|frame) edge|out of frame/i;
   
  const WIDE = /\b(?:wide(?![- ](?:angle|eyed|open)\b)|full[- ]body|full[- ]length|full shot|long shot)\b/i;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function faceHidden(start, name, names) {
    if (new RegExp('\\b' + esc(name) + "['’]s (?:shoulder|back)\\b", 'i').test(start)) return true;
    const others = names.filter(n => n.toLowerCase() !== name.toLowerCase()).map(esc);
    const stop = new RegExp('[;.]' + (others.length ? '|\\b(?:' + others.join('|') + ')\\b' : ''), 'i');
    for (const m of start.matchAll(new RegExp('\\b' + esc(name) + '\\b', 'gi'))) {
      const rest = start.slice(m.index + m[0].length), end = rest.search(stop);
      if (BACK.test(end < 0 ? rest : rest.slice(0, end))) return true;
    }
    return false;
  }
  function faceWarnings(label, text, names) {
    const out = [], start = (text.match(/^START FRAME\s*[—-]\s*(.*)$/m) || [])[1] || '';
    const shots = text.split('\n').filter(l => /^\[\d\d:\d\d/.test(l)).map(l => l.replace(/"[^"]*"/g, ' '));
     
     
    const absent = names.filter(n => !new RegExp('\\b' + esc(n) + '\\b', 'i').test(start));
    const hidden = names.filter(n => absent.includes(n) || faceHidden(start, n, names));
    const wide = shots[0] && WIDE.test(shots[0].split(/\.\s/)[0].replace(/^\[[^\]]*\]\s*SHOT \d+\s*[—-]\s*/, ''));
    shots.forEach((shot, i) => {
      if (!i) return;
      const n = (shot.match(/SHOT (\d+)/) || [])[1] || String(i + 1);
      for (const name of hidden) if (new RegExp('(?:close[- ]?up|single|medium shot) on ' + esc(name) + '\\b|\\b' + esc(name) + ' is the only speaking face', 'i').test(shot))
        out.push(label + ' SHOT ' + n + ': ' + name + (absent.includes(name) ? ' is not in the START FRAME' : ' is seen from behind in the START FRAME') + ', so the video would invent ' + name + "'s face here. Either show " + name + "'s face three-quarter toward the camera in the START FRAME (and imagePrompt), or keep " + name + ' from behind in this scene and make the line an explicit off-screen voice over the listener.');
      if (wide && /close[- ]?up/i.test(shot))
        out.push(label + ' SHOT ' + n + ': Shot 1 is a wide shot, so the faces are too small to hold up in this close-up. Keep this scene wide or medium (a slow push-in at most), or start the scene on a medium shot.');
    });
    return out;
  }
   
   
   
   
  const LENGTHS = [4, 6, 8, 10];
  function sourceSeconds(source) {
    const m = String(source || '').match(/^(\d{1,2}):(\d\d(?:\.\d+)?)\s*[-–—]\s*(\d{1,2}):(\d\d(?:\.\d+)?)$/);
    return m ? Math.round(((m[3] * 60 + +m[4]) - (m[1] * 60 + +m[2])) * 100) / 100 : null;
  }
  function longestFor(span, words = 0, mode = 'mixed') {
     
    if (mode === 'flex') return Math.min(15, Math.max(3, Math.ceil(span + 1 - 1e-9), Math.ceil(words / 2.5 - 1e-9)));
    const fit = n => LENGTHS.find(l => l >= n) || 10;
    return Math.max(fit(span + 1), fit(words / 2.5));
  }
  function lengthWarnings(label, scene, mode = 'mixed') {
     
    const count = globalThis.FacelessBuilder?.spokenWords;
    const span = sourceSeconds(scene.source), words = typeof count === 'function' ? count(String(scene.speech || '')) : String(scene.speech || '').split(/\s+/).filter(Boolean).length;
    if (span == null) return [label + ': add "source": "mm:ss-mm:ss" — the RECORD 6 time span this scene covers, from its first line to where the next scene\'s first line starts (for example "00:12-00:16").'];
    if (span <= 0) return [label + ': "source" ' + scene.source + ' must end after it starts.'];
    const most = longestFor(span, words, mode);
    if (scene.durationSeconds > most) return [label + ': it covers only ' + span + ' s of the original video (' + scene.source + '), so it may be at most ' + most + ' seconds, not ' + scene.durationSeconds + '. Make it a ' + most + '-second scene (same words, shorter shots), or join it with the next scene.'];
    return [];
  }
  const ROOM_FILLER = new Set('soft softly blurred blur wall walls background light lighter beige cream warm muted neutral plain toned tone with and the out focus bokeh slightly gently color colour colored coloured dim dark pale white behind same'.split(' '));
   
  function roomWords(s) { return String(s || '').toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length >= 4 && !ROOM_FILLER.has(w)); }
  function promptWarnings(batch, known) {
    const voice = known.voice || batch.voice || '', out = [];
    const locked = voice.split(';').map(x => x.split(/\s[—-]\s/)[0].trim()).filter(Boolean);
    batch.scenes.forEach((scene, i) => {
      const label = scene.id || 'scene ' + (i + 1), text = String(scene.videoPrompt || '').replace(/\r\n?/g, '\n');
      if (known.mixed) out.push(...lengthWarnings(label, scene, known.mixed));
       
      const spoken = (text.match(/^\[\d{1,2}:\d\d[^\n]*"[^"\n]+"/gm) || []).length;
      if (known.mixed === 'flex' && scene.durationSeconds > 10 && spoken > 1)
        out.push(label + ': it is ' + scene.durationSeconds + ' seconds with ' + spoken + ' separate lines. Above 10 seconds Flow charges double, so split it into two scenes of 10 seconds or less at a line break (each with its own source span); only one unbroken line or action may run longer than 10 seconds.');
       
       
      const comp = (String(scene.imagePrompt || '').match(/COMPOSITION:\s*([^.]*)/i) || [])[1] || '';
      if (/two[- ]shot/i.test(comp) && !/chest|close/i.test(comp) && text.split('\n').some(l => /^\[\d\d:\d\d/.test(l) && /close[- ]?up/i.test(l.replace(/"[^"]*"/g, ' '))))
        out.push(label + ': the clip has close-ups but its start frame is a "' + comp.trim().split(',')[0] + '", which comes out waist-up with small faces. In imagePrompt COMPOSITION write "close two-shot framed from the chest up, both heads in the upper half of the frame" (and match START FRAME), so the faces hold up in the close-ups.');
       
       
       
      if (String(scene.speech || '').split(/\s+/).filter(Boolean).length >= 4 && !/\p{P}/u.test(scene.speech))
        out.push(label + (known.translateLanguage || known.newStory ? ': the lines lost their punctuation. Give each line its own question mark, exclamation mark, comma or full stop, in both "speech" and the quoted lines.' : ': the lines lost their punctuation. Put back each line\'s own ? ! , . from RECORD 6, in both "speech" and the quoted lines (same words).'));
      const block = (text.match(/\nCHARACTERS\b[^\n]*\n([\s\S]*?)\nTIMELINE\b/) || [])[1] || '';
      const listed = block.split('\n').map(l => l.split(/\s[—-]\s/)[0].trim().toLowerCase()).filter(Boolean);
      const offscreen = new Set([...text.matchAll(/off[- ]screen voice of ([\p{L}][\p{L} .'-]*?)(?=[;,.])/giu)].map(m => m[1].trim().toLowerCase()));
       
      if (locked.length) for (const who of offscreen) if (!locked.some(n => n.toLowerCase() === who)) {
        const near = locked.find(n => n.toLowerCase().endsWith(who) || who.endsWith(n.toLowerCase()));
        out.push(label + ': "off-screen voice of ' + who.toUpperCase() + '" is not a name from the voice lock' + (near ? '; write ' + near : '') + '. Use the exact name of a person in the story.');
      }
      let rest = text.slice(0, text.search(/\nAUDIO\b/) > 0 ? text.search(/\nAUDIO\b/) : undefined).replace(/\nCHARACTERS\b[\s\S]*?\nTIMELINE\b/, '\n').replace(/"[^"]*"/g, ' ');
      for (const name of [...new Set([...locked, ...listed.map(n => n.toUpperCase())])].sort((a, b) => b.length - a.length)) {
        const re = new RegExp('(^|[^\\p{L}])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'giu');
        if (re.test(rest) && !listed.includes(name.toLowerCase()) && !offscreen.has(name.toLowerCase())) out.push(label + ': ' + name + ' is named in the prompt but has no line in its CHARACTERS block. Add a CHARACTERS line for ' + name + ' or remove the name.');
        rest = rest.replace(re, '$1#');
      }
      const rooms = {}, faceless = new Set();
       
       
      const shotLines = text.split('\n').filter(l => /^\[\d\d:\d\d/.test(l)).map(l => l.replace(/"[^"]*"/g, ' '));
      const who = shotLines.map(l => ((l.match(/close[- ]?up on ([\p{L}]+)/iu) || [])[1] || '').toUpperCase());
      if (/two[- ]shot/i.test(comp) && shotLines.length) {
        if (who.every(w => w && w === who[0]))
          out.push(label + ': every shot is on ' + who[0] + ', but the start frame is a two-shot. Start this scene on a medium close-up of ' + who[0] + ' (the other person only a soft shoulder at the edge) and write that in COMPOSITION and START FRAME; SHOT 1 then shows that frame as it is.');
        else if (/^\[00:00[^\]]*\]\s*SHOT 1\s*[—–-]\s*(?:punch[- ]in|(?:tight |medium )?close[- ]?up)/i.test(shotLines[0]))
          out.push(label + ' SHOT 1: it opens on a close-up at 00:00, but the start frame is a two-shot, so the clip would jump on its first frame. SHOT 1 shows the start frame as it is; move the punch-in to SHOT 2.');
      }
      for (const shot of text.split('\n').filter(l => /^\[\d\d:\d\d/.test(l))) {
         
        const span = shot.match(/^\[(\d\d):(\d\d(?:\.\d+)?)\s*-\s*(\d\d):(\d\d(?:\.\d+)?)\]/);
        if (span && (span[3] * 60 + +span[4]) - (span[1] * 60 + +span[2]) < 1.5 - 1e-9)
          out.push(label + ' ' + (shot.match(/SHOT \d+/) || ['a shot'])[0] + ' is only ' + ((span[3] * 60 + +span[4]) - (span[1] * 60 + +span[2])) + ' s long; every shot needs at least 1.5 seconds. Merge it into the shot before it, or drop it and give its time to that shot.');
        const n = (shot.match(/SHOT (\d+)/) || [])[1] || '?', who = (shot.match(/([\p{L}][\p{L} ]*?) is the only speaking face/u) || [])[1];
        if (who && (/\binsert\b/i.test(shot) || new RegExp(who.trim() + '[^.;]*off[- ](?:camera|screen)', 'i').test(shot)))
          out.push(label + ' SHOT ' + n + ': ' + who.trim() + ' speaks off-camera, so do not write "is the only speaking face". Write: Explicit off-screen voice of ' + who.trim() + '; all visible characters stay silent with mouths closed.');
         
         
        const plain = shot.replace(/"[^"]*"/g, ' '), subject = ((plain.match(/close[- ]?up on ([\p{L}]+)/iu) || [])[1] || '').toUpperCase();
        const behind = (plain.match(/behind (?:him|her|them)(?: is| are)?\s+([^.;]+)/i) || [])[1];
         
         
        if (subject && comp && listed.includes(subject.toLowerCase()) && !new RegExp('(^|[^\\p{L}])' + subject + '(?![\\p{L}])', 'iu').test(comp) && !faceless.has(subject)) {
          faceless.add(subject);
          out.push(label + ' SHOT ' + n + ': it shows ' + subject + ' close up, but the start frame (COMPOSITION: "' + comp.trim().split(';')[0] + '") does not show ' + subject + '\'s face. A face that is not in the start frame comes out changed (other face, other clothes). Start this scene on a close two-shot framed from the chest up with both faces (name both in COMPOSITION), or give ' + subject + '\'s shot its own scene.');
        }
        if (subject) {
          const prev = rooms[subject];
          if (prev && !(behind && roomWords(behind).some(w => roomWords(prev.text).includes(w))))
            out.push(label + ' SHOT ' + n + ': ' + (behind ? 'behind ' + subject + ' it says "' + behind.trim() + '"' : 'it does not say what is behind ' + subject) + ', but SHOT ' + prev.n + ' has "' + prev.text.trim() + '". A closer shot of the same person keeps the same room: repeat the same background words (same objects), or the video model invents a new wall.');
          if (behind && roomWords(behind).length && !prev) rooms[subject] = {n, text: behind};
        }
        if (known.translateLanguage) {
          const target = known.translateLanguage, expected = languageLabelFor(target);
          if (target === 'Tagalog') {
            for (const m of shot.matchAll(/in natural Tagalog:\s*"([^"]*)"/g)) if (englishOnly(m[1]))
              out.push(label + ' SHOT ' + n + ': the line "' + m[1] + '" is still in English; translate it into natural Tagalog.');
            for (const m of shot.matchAll(/(in English with a natural Filipino accent|in natural English|in natural Taglish):\s*"([^"]*)"/gi))
              out.push(label + ' SHOT ' + n + ': this run translates dialogue to Tagalog, so translate "' + m[2] + '" into Tagalog and write "in natural Tagalog:" instead of "' + m[1] + ':".');
          } else if (target !== 'English and Tagalog') {
            for (const m of shot.matchAll(/(in natural Tagalog|in natural Taglish|in English with a natural Filipino accent):\s*"([^"]*)"/gi)) {
              if (target === 'English' && /in English/i.test(m[1])) continue;
              out.push(label + ' SHOT ' + n + ': this run translates dialogue to ' + target + ', so write "' + expected + ':" instead of "' + m[1] + ':" and make sure the spoken line is in ' + target + '.');
            }
          }
        } else {
          for (const m of shot.matchAll(/in natural Tagalog:\s*"([^"]*)"/g)) if (englishOnly(m[1]))
            out.push(label + ' SHOT ' + n + ': the line "' + m[1] + '" is English, so write "in English with a natural Filipino accent:" instead of "in natural Tagalog:" (keep the words verbatim).');
        }
      }
      out.push(...faceWarnings(label, text, block.split('\n').map(l => l.split(/\s[—-]\s/)[0].trim()).filter(Boolean)));
    });
    return out;
  }

   
   
   
   
   
   
   
  const BUDGET_RE = /scene voice budget|individual shot word budget/i;
  const SHOT_LINE_RE = /\[(\d{1,2}:\d{2}(?:\.\d+)?)\s*[-–]\s*(\d{1,2}:\d{2}(?:\.\d+)?)\]\s*SHOT\s*(\d+)\s*[—-]([^]*?)(?=\[\d{1,2}:|\nAUDIO\s*[—-]|$)/g;
  const SCENE_WORDS_MAX = 25, SHOT_WORDS_MAX = 16, SPLIT_MAX_SECONDS = 10;
  const shotMax = d => SHOT_MAX[d] || Math.floor(d * 3.3);
  const wordsIn = (B, text) => typeof B?.spokenWords === 'function' ? B.spokenWords(String(text || '')) : String(text || '').trim().split(/\s+/).filter(Boolean).length;
  const isBudgetProblem = p => BUDGET_RE.test(String(p));
  function parseShots(scene) {
    const text = String(scene.videoPrompt || ''), shots = [];
    for (const m of text.matchAll(SHOT_LINE_RE)) {
      const bodyAt = m.index + m[0].length - m[4].length;
      shots.push({at: m.index, end: m.index + m[0].length, start: clock(m[1]), stop: clock(m[2]), n: Number(m[3]), body: m[4],
        quotes: [...m[4].matchAll(/["“]([^"”]+)["”]/g)].map(q => ({at: bodyAt + q.index, at0: q.index, length: q[0].length, open: q[0][0], close: q[0].at(-1), text: q[1]}))});
    }
    return shots;
  }
   
  function patchSceneLines(scene, lines) {
    const quotes = parseShots(scene).flatMap(s => s.quotes);
    const clean = (Array.isArray(lines) ? lines : []).map(l => String(l ?? '').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim());
    if (!quotes.length || clean.length !== quotes.length || clean.some(l => !l)) return null;
    let text = String(scene.videoPrompt);
    for (let i = quotes.length - 1; i >= 0; i--) { const q = quotes[i]; text = text.slice(0, q.at) + q.open + clean[i] + q.close + text.slice(q.at + q.length); }
    return {...scene, videoPrompt: text, speech: clean.join(' ')};
  }
  function parseLineReply(reply) {
    const codes = Array.isArray(reply?.codes) ? reply.codes : [], text = String(reply?.text ?? reply ?? '');
    const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map(m => m[1]);
    const brace = text.includes('{') ? [text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)] : [];
    for (const raw of [...codes, ...fenced, ...brace]) {
      let data; try { data = looseJson(String(raw).trim()); } catch { continue; }
      if (!Array.isArray(data?.scenes)) continue;
      return new Map(data.scenes.filter(s => s && typeof s.id === 'string' && Array.isArray(s.lines)).map(s => [s.id.trim(), s.lines]));
    }
    return new Map();
  }
  function rewriteMessage(items, B, known) {
    const how = known.translateLanguage
      ? 'shorten the ' + known.translateLanguage + ' translation of each line (same meaning, same speaker, same number of lines; never add or split a line)'
      : 'shorten each of your new lines (same meaning, same speaker, same number of lines; never bring back a line of the original video)';
    const parts = items.map(({scene}) => {
      const len = Number(scene.durationSeconds) || 10, max = Math.floor(len * 2.5), shots = parseShots(scene);
      let k = 0;
      const lines = shots.flatMap(s => s.quotes.map(q => '  line ' + (++k) + ' (SHOT ' + s.n + ', ' + (s.stop - s.start) + ' s, at most ' + Math.max(1, Math.floor(shotMax(s.stop - s.start) * 0.9 / s.quotes.length)) + ' words): "' + q.text + '"'));
      return scene.id + ' — ' + len + ' s, now ' + wordsIn(B, scene.speech) + ' spoken words; write at most ' + Math.max(1, Math.floor(max * 0.9)) + ' words in total:\n' + lines.join('\n');
    });
    return '0xFlow: these scenes have too many spoken words for their length. Rewrite ONLY their spoken lines: ' + how + '. Do not change anything else and do not resend the batch.\n\n' + parts.join('\n\n') +
      '\n\nReply with ONE fenced json block and nothing else, one string per line above in the same order:\n```json\n{"scenes":[{"id":"' + items[0].scene.id + '","lines":["line 1","line 2"]}]}\n```';
  }
   
  function chunkLine(text, max, B) {
    const greedy = (pieces, glue) => pieces.reduce((out, p) => { const last = out.at(-1); if (last != null && wordsIn(B, last + glue + p) <= max) out[out.length - 1] = last + glue + p; else out.push(p); return out; }, []);
    let pieces = greedy(String(text).trim().split(/(?<=[.!?…])\s+/), ' ');
    pieces = pieces.flatMap(p => wordsIn(B, p) <= max ? [p] : greedy(p.split(/(?<=[,;:])\s+/), ' '));
    pieces = pieces.flatMap(p => wordsIn(B, p) <= max ? [p] : greedy(p.split(/\s+/), ' '));
    return pieces.filter(Boolean);
  }
  const minShot = words => { if (!words) return 1.5; for (let d = 1.5; d <= 10; d += 0.5) if (shotMax(d) >= words) return d; return 10; };
  const stamp = t => '00:' + (t < 10 ? '0' : '') + (Number.isInteger(t) ? String(t) : t.toFixed(1));
  const srcStamp = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.round(t % 60)).padStart(2, '0');
   
   
  function splitScene(scene, known, B, assets = []) {
    const shots = parseShots(scene);
    if (!shots.length) return null;
    const units = [];
    for (const s of shots) {
      const lines = s.quotes.map(q => q.text), words = wordsIn(B, lines.join(' ')), length = s.stop - s.start;
      if (!s.quotes.length || (words <= SHOT_WORDS_MAX && words <= shotMax(length))) { units.push({body: s.body, words, length}); continue; }
       
      const head = s.body.slice(0, s.quotes[0].at0), tail = s.body.slice(s.quotes.at(-1).at0 + s.quotes.at(-1).length);
      const pieces = s.quotes.flatMap(q => chunkLine(q.text, SHOT_WORDS_MAX, B).map(chunk => ({chunk, open: q.open, close: q.close})));
      for (const p of pieces) units.push({body: head + p.open + p.chunk + p.close + tail, words: wordsIn(B, p.chunk), length: length / pieces.length});
    }
    for (const u of units) u.min = minShot(u.words);
    const groups = [];
    for (const u of units) {
      const g = groups.at(-1);
      if (g && g.words + u.words <= SCENE_WORDS_MAX && g.min + u.min <= SPLIT_MAX_SECONDS) { g.units.push(u); g.words += u.words; g.min += u.min; g.length += u.length; }
      else groups.push({units: [u], words: u.words, min: u.min, length: u.length});
    }
    const mode = known.mixed, need = g => Math.max(g.min, g.words / 2.5, g.length);
    const sceneLength = g => mode === 'flex' ? Math.min(SPLIT_MAX_SECONDS, Math.max(3, Math.ceil(need(g) - 1e-9)))
      : mode ? (LENGTHS.find(l => l >= need(g) - 1e-9) || SPLIT_MAX_SECONDS) : Number(scene.durationSeconds) || 10;
    const text = String(scene.videoPrompt), prefix = text.slice(0, shots[0].at), suffix = text.slice(shots.at(-1).end);
    const span = sourceSeconds(scene.source), from = span != null ? clock(String(scene.source).split(/\s*[-–—]\s*/)[0]) : 0, total = units.reduce((n, u) => n + u.words, 0) || 1;
    let before = 0;
    const out = groups.map(g => {
      const L = sceneLength(g);
      if (g.min > L + 1e-9) return null;
       
      const d = g.units.map(u => u.min);
      for (let left = Math.round((L - g.min) * 2); left > 0; left--) {
        let best = 0, gap = -Infinity;
        g.units.forEach((u, i) => { const want = u.length * L / (g.length || 1) - d[i]; if (want > gap + 1e-9) { gap = want; best = i; } });
        d[best] += 0.5;
      }
      let t = 0;
      const timeline = g.units.map((u, i) => { const a = t; t += d[i]; return '[' + stamp(a) + '-' + stamp(t) + '] SHOT ' + (i + 1) + ' —' + u.body.replace(/\s+$/, ''); }).join('\n');
      const videoPrompt = (prefix + timeline + suffix)
        .replace(/^(.*?)\b\d+(?:\.\d+)?-SECOND SCENE/, (all, lead) => lead + L + '-SECOND SCENE')
        .replace(/^(OUTPUT\s*[—–-][^\n]*?\bExactly\s+)\d+(?:\.\d+)?(\s+seconds?)/m, (all, lead, unit) => lead + L + unit);
      const speech = g.units.flatMap(u => [...u.body.matchAll(/["“]([^"”]+)["”]/g)].map(q => q[1])).join(' ');
      const part = {...scene, durationSeconds: L, videoPrompt, speech};
      if (span != null) { const a = from + span * before / total; before += g.words; part.source = srcStamp(a) + '-' + srcStamp(from + span * before / total); }
      return part;
    });
    if (out.some(s => !s)) return null;
    const check = {title: known.title || 'Video', voice: known.voice || '', assets, scenes: []};
    return out.every(s => !sceneProblems({...check, scenes: [s]}, known, B).length) ? out : null;
  }
   
  async function fitBudget(batch, known, B, {ask = null, say = () => {}, note = () => {}, tries = 2} = {}) {
    const check = s => sceneProblems({...batch, scenes: [s]}, known, B);
    let scenes = batch.scenes.slice();
    const failing = () => scenes.map((scene, i) => ({scene, i, problems: check(scene)})).filter(x => x.problems.length);
    if (!failing().length || !failing().every(x => x.problems.every(isBudgetProblem))) return {batch, failed: []};
     
    if (ask && (known.newStory || known.translateLanguage)) {
      for (let k = 0; k < tries && failing().length; k++) {
        const items = failing();
        say('Shortening ' + items.length + ' long scene' + (items.length > 1 ? 's' : '') + '…');
        let lines;
        try { lines = parseLineReply(await ask(rewriteMessage(items, B, known), 'Gemini is shortening ' + items.map(x => x.scene.id).join(', '))); } catch (e) { if (/cancelled/i.test(e?.message || '')) throw e; break; }
        for (const {scene, i} of items) {
          const fixed = patchSceneLines(scene, lines.get(scene.id));
          if (fixed && !check(fixed).length) { scenes[i] = fixed; note(scene.id + ' was too long for its ' + scene.durationSeconds + ' s; Gemini shortened its lines (' + wordsIn(B, scene.speech) + ' → ' + wordsIn(B, fixed.speech) + ' words).'); }
        }
      }
    }
    const failed = [];
    for (const {scene} of failing().reverse()) {
      const i = scenes.indexOf(scene), used = [...(known.assets || []), ...batch.assets].filter((a, j, all) => scene.references.includes(a.id) && all.findIndex(x => x.id === a.id) === j);
      const parts = splitScene(scene, {...known, voice: known.voice || batch.voice, title: known.title || batch.title}, B, used);
      if (!parts) { failed.push(scene.id); continue; }
      scenes.splice(i, 1, ...parts);
      note(parts.length > 1 ? scene.id + ' was too long for its ' + scene.durationSeconds + ' s (' + wordsIn(B, scene.speech) + ' words); it was split into ' + parts.length + ' scenes of ' + parts.map(p => p.durationSeconds + ' s').join(' + ') + ', every word kept.'
        : scene.id + ' had a shot with too many words; its shots were retimed' + (parts[0].durationSeconds !== scene.durationSeconds ? ' and the scene is now ' + parts[0].durationSeconds + ' s' : '') + ', every word kept.');
    }
    const first = Number(String(batch.scenes[0]?.id || '').replace(/^scene_0*/, '')) || 1;
    scenes = scenes.map((s, i) => ({...s, id: 'scene_' + String(first + i).padStart(3, '0')}));
    return {batch: {...batch, scenes}, failed};
  }

  function mergeBatches(batches) {
    const merged = {title: '', voice: '', assets: [], scenes: []};
    for (const b of batches) {
      merged.title ||= b.title; merged.voice ||= b.voice;
      for (const a of b.assets) if (!merged.assets.some(x => x.id === a.id)) merged.assets.push(a);
      merged.scenes.push(...b.scenes);
    }
    merged.scenes = merged.scenes.map((s, i) => ({...s, id: 'scene_' + String(i + 1).padStart(3, '0')}));
    return merged;
  }

   
   
   
   
  function polishScene(scene, voice) {
    const voices = new Map(String(voice || '').split(';').map(x => x.trim()).filter(Boolean).map(x => [x.split(/\s[—–-]\s/)[0].trim().toLowerCase(), x]));
    const videoPrompt = scene.videoPrompt
      .replace(/^OPENING STATE\s*:\s*/m, 'OPENING STATE — ')
      .replace(/Voice lock:\s*([^\n]*?)\.(?= No music)/, (all, list) => {
        if (/\s[—–-]\s/.test(list)) return all;    
        const names = list.split(/,|\band\b/).map(n => n.trim()).filter(Boolean);
        return names.every(n => voices.has(n.toLowerCase())) ? 'Voice lock: ' + names.map(n => voices.get(n.toLowerCase())).join('; ') + '.' : all;
      });
    return videoPrompt === scene.videoPrompt ? scene : {...scene, videoPrompt};
  }

  let wideRun = false;    
  function buildRecords(merged, B, now = Date.now(), uuid = () => crypto.randomUUID()) {
    const total = merged.scenes.length;
    if (!total) throw Error('Gemini returned no scenes.');
    const parts = Math.ceil(total / PART_MAX), size = Math.ceil(total / parts), records = [];
    const batchId = uuid();
    for (let p = 0; p < parts; p++) {
      const reverseSources = {};
      const scenes = merged.scenes.slice(p * size, (p + 1) * size).map(({source, ...s}, i) => {
        const id = 'scene_' + String(i + 1).padStart(3, '0');
        if (sourceSeconds(source) > 0) reverseSources[id] = source;
        return {...polishScene(s, merged.voice), id};
      });
      const title = (merged.title || 'Video rebuild') + (parts > 1 ? ' · Part ' + (p + 1) : '');
      const setup = setupFor(merged.title, scenes.length, merged.mixed, merged.language);
      const used = new Set(scenes.flatMap(s => s.references));
      const project = B.validateProject({title, voice: merged.voice, assets: merged.assets.filter(a => used.has(a.id)), scenes}, setup);
      records.push({id: uuid(), kind: 'project', state: 'prompts_ready', origin: 'video-reverse', reverseBatchId: batchId, reversePart: p + 1, reverseParts: parts,
        createdAt: now + p, day: new Date(now).toISOString().slice(0, 10), requestId: uuid(), setup, project, reverseSources, media: {}, imagesReviewed: false, ...(wideRun ? {aspect: '16:9'} : {})});
    }
    return records;
  }

  function validateVideo(file) {
    if (!(file instanceof Blob) || !file.size) throw Error('Choose a video file first.');
    if (file.size > MAX_BYTES) throw Error('The video is larger than 200 MB. Trim or compress it first.');
    if (file.type && !/^video\//i.test(file.type)) throw Error('That file is not a video (' + file.type + ').');
    return file;
  }

   
   
   
   
  const SERIES_MIN = 2, SERIES_MAX = 12, SERIES_LOCK_MAX = 6000;
  const naturalCompare = (a, b) => String(a).localeCompare(String(b), undefined, {numeric: true, sensitivity: 'base'});
  function sortClips(files) { return Array.from(files || []).sort((a, b) => naturalCompare(a?.name || '', b?.name || '')); }
  function moveClip(list, index, delta) {
    const out = Array.from(list || []), to = index + delta;
    if (index < 0 || index >= out.length || to < 0 || to >= out.length) return out;
    [out[index], out[to]] = [out[to], out[index]];
    return out;
  }
  function validateSeries(files) {
    const list = Array.from(files || []);
    if (list.length < SERIES_MIN) throw Error('Choose at least 2 clips for a series.');
    if (list.length > SERIES_MAX) throw Error('A series has at most ' + SERIES_MAX + ' clips. Remove ' + (list.length - SERIES_MAX) + '.');
    list.forEach((f, i) => { try { validateVideo(f); } catch (e) { throw Error('Clip ' + (i + 1) + ' (' + (f?.name || 'video') + '): ' + e.message); } });
    return list;
  }
  const lockLine = (text, max) => sanitizeCharacterHint(text, max);    
   
  function recordEight(text) {
    const m = String(text || '').match(/RECORD 8[^\n]*\n([\s\S]*?)(?=\n[#*\s]*RECORD \d|$)/i);
    if (!m) return [];
    return m[1].split('\n').map(l => lockLine(l.replace(/^\s*[-*•]\s*/, '').replace(/\*\*/g, ''), 200))
      .filter(l => l && !/^nothing to change\.?$/i.test(l) && !/^tuloy$/i.test(l)).slice(0, 20);
  }
  function cardOf(asset) {
    const prompt = String(asset?.imagePrompt || '');
    const person = prompt.match(/character reference sheet of ([^,]{1,60}),\s*([\s\S]*)/i);
    if (person) return {id: asset.id, kind: 'person', name: person[1].trim(), look: person[2], prompt};
    const place = prompt.match(/location reference of ([\s\S]*)/i);
    if (place) return {id: asset.id, kind: 'place', name: '', look: place[1], prompt};
    return {id: asset.id, kind: 'object', name: '', look: prompt.replace(/^Create (?:one|a)\s+/i, ''), prompt};
  }
  const voiceEntries = voice => String(voice || '').split(';').map(x => x.trim()).filter(Boolean);
  const voiceName = entry => entry.split(/\s[—–-]\s/)[0].trim().toLowerCase();
  function buildSeriesLock(merged, record8 = []) {
    return {title: lockLine(merged?.title, 120), voices: voiceEntries(merged?.voice), cards: (merged?.assets || []).map(cardOf),
      replacements: (Array.isArray(record8) ? record8 : []).slice(0, 20)};
  }
   
  function mergeSeriesLock(lock, merged, record8 = []) {
    if (!lock) return buildSeriesLock(merged, record8);
    const next = {...lock, voices: lock.voices.slice(), cards: lock.cards.slice(), replacements: lock.replacements.slice()};
    const names = new Set(next.voices.map(voiceName));
    for (const v of voiceEntries(merged?.voice)) if (!names.has(voiceName(v))) { next.voices.push(v); names.add(voiceName(v)); }
    const ids = new Set(next.cards.map(c => c.id));
    for (const a of merged?.assets || []) if (!ids.has(a.id)) { next.cards.push(cardOf(a)); ids.add(a.id); }
    for (const r of Array.isArray(record8) ? record8 : []) if (!next.replacements.includes(r) && next.replacements.length < 30) next.replacements.push(r);
    return next;
  }
   
   
  function seriesLockText(lock, max = SERIES_LOCK_MAX) {
    if (!lock) return '';
    const top = lock.cards.reduce((n, c) => Math.max(n, Number((String(c.id).match(/(\d+)$/) || [])[1]) || 0), 0);
    const nextId = 'asset_' + String(top + 1).padStart(3, '0');
    const render = (lookMax, objects, replacements) => [
      'SERIES TITLE: ' + (lock.title || 'Video rebuild'),
      'VOICES (the same name always keeps this voice):', ...lock.voices.map(v => '- ' + lockLine(v, 220)),
      'REFERENCE CARDS (reuse these exact ids for these people, outfits and places):',
      ...lock.cards.filter(c => objects || c.kind !== 'object').map(c => '- ' + c.id + ' · ' + c.kind + (c.name ? ' · ' + lockLine(c.name, 60) : '') + ' · ' + lockLine(c.look, lookMax)),
      'NEW CARDS START AT: ' + nextId,
      'In the assets list send only NEW cards: 0xFlow adds the locked cards above that your scenes use.',
      ...(replacements && lock.replacements.length ? ['NAME AND PLACE REPLACEMENTS (keep them):', ...lock.replacements.map(r => '- ' + lockLine(r, 200))] : [])
    ].join('\n');
    for (const [lookMax, objects, replacements] of [[400, true, true], [240, true, true], [160, false, true], [100, false, true], [60, false, false]]) {
      const text = render(lookMax, objects, replacements);
      if (text.length <= max) return text;
    }
    return render(30, false, false).slice(0, max);
  }
   
   
   
   
   
  function withLockedCards(batch, lock) {
    if (!batch || !lock) return batch;
    const own = Array.isArray(batch.assets) ? batch.assets : [], have = new Set(own.map(a => a.id)), cards = new Map(lock.cards.map(c => [c.id, c]));
    const add = [...new Set((Array.isArray(batch.scenes) ? batch.scenes : []).flatMap(s => Array.isArray(s.references) ? s.references : []))].filter(id => !have.has(id) && cards.has(id)).sort()
      .map(id => ({id, imagePrompt: cards.get(id).prompt}));
    return add.length ? {...batch, assets: [...own, ...add]} : batch;
  }
  function applySeriesLock(merged, lock) {
    if (!lock) return merged;
    const cards = new Map(lock.cards.map(c => [c.id, c]));
    const voices = new Map(lock.voices.map(v => [voiceName(v), v]));
    const same = a => { const c = cards.get(a.id), own = c && cardOf(a); return !!c && own.kind === c.kind && (c.kind !== 'person' || own.name.toLowerCase() === c.name.toLowerCase()); };
    return withLockedCards({...merged, voice: voiceEntries(merged.voice).map(v => voices.get(voiceName(v)) || v).join('; '),
      assets: merged.assets.map(a => same(a) ? {...a, imagePrompt: cards.get(a.id).prompt} : a)}, lock);
  }

   

  function pg_reverseState(transcriptMarker) {
    const shown = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const editor = Array.from(document.querySelectorAll('div.ql-editor[contenteditable="true"]')).find(shown) || null;
    const chips = Array.from(document.querySelectorAll('uploader-file-preview')).filter(c => !c.closest('user-query, model-response'));
    const busySelector = 'mat-spinner,mat-progress-spinner,mat-progress-bar,[role="progressbar"],[aria-busy="true"],[class*="spinner"],[class*="progress"],[class*="loading"]';
    let ready = 0, uploading = 0;
    for (const chip of chips) {
      const busy = Array.from(chip.querySelectorAll(busySelector)).some(e => e.getClientRects().length > 0) || /uploading|processing|preparing|\b\d{1,3}\s*%/i.test(chip.innerText || '');
      if (busy) uploading++; else ready++;
    }
    const buttons = Array.from(document.querySelectorAll('button')).filter(shown);
    const stop = buttons.some(b => /^stop( response| generating)?$/i.test(b.getAttribute('aria-label') || ''));
    const users = Array.from(document.querySelectorAll('user-query')), models = Array.from(document.querySelectorAll('model-response'));
    const last = models.at(-1), after = !!(users.at(-1) && last && (users.at(-1).compareDocumentPosition(last) & Node.DOCUMENT_POSITION_FOLLOWING));
    const body = after ? (last.querySelector('message-content .markdown, .markdown') || last) : null;
    const ownChatId = transcriptMarker && users[0]?.textContent.includes(transcriptMarker)
      ? (location.pathname.match(/^(?:\/u\/\d+)?\/app\/([A-Za-z0-9_-]+)\/?$/) || [])[1] || '' : '';
     
    const notice = Array.from(document.querySelectorAll('mat-snack-bar-container, simple-snack-bar, [role="alert"]')).filter(shown).map(e => (e.innerText || '').replace(/\s+/g, ' ').trim()).find(Boolean) || '';
    return {notice: notice.slice(0, 200), editor: !!editor, editorText: editor ? editor.innerText : '', chips: chips.length, chipsReady: ready, chipsBusy: uploading,
      busy: stop, userCount: users.length, ownChatId, answered: after && !!(body?.innerText || '').trim(),
      text: body ? body.innerText : '', codes: body ? Array.from(body.querySelectorAll('code')).map(c => c.innerText).filter(t => t.length > 20) : []};
  }

   
   
   
  function pg_reverseUploadPart(f) {
    if (f.index === 0) Object.defineProperty(window, f.key, {value: {parts: [], size: 0}, configurable: true, enumerable: false, writable: true});
    const store = window[f.key];
    if (!store || store.parts.length !== f.index) return {ok: false, lost: true, error: 'the page lost part of the video'};
    const bytes = Uint8Array.from(atob(f.base64), c => c.charCodeAt(0));
    store.parts.push(new Blob([bytes])); store.size += bytes.length;
    return {ok: true, size: store.size};
  }

   
   
  async function pg_reverseAttach(f) {
    const shown = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
     
    const findInput = () => { const all = Array.from(document.querySelectorAll('input[type=file]')).filter(i => !String(i.id || '').includes('xtnp')); return all.find(i => /video\//i.test(i.accept || '')) || all[0] || null; };
    const waitInput = async ms => { for (const until = Date.now() + ms; Date.now() < until;) { const i = findInput(); if (i) return i; await new Promise(r => setTimeout(r, 250)); } return null; };
    const store = window[f.key];
    if (!store || store.size !== f.size) return {ok: false, lost: true, error: 'the page lost part of the video'};
    const file = new File(store.parts, f.name, {type: f.type || 'video/mp4'});
    delete window[f.key];
    let input = await waitInput(500);
    if (!input) {
      const plus = Array.from(document.querySelectorAll('button[aria-label], button[mattooltip]')).find(b => shown(b) && /add|attach|insert|upload|plus/i.test(b.getAttribute('aria-label') || b.getAttribute('mattooltip') || ''));
      if (plus) { plus.click(); input = await waitInput(4000); }
    }
    if (!input) {
      const item = Array.from(document.querySelectorAll('button, [role=menuitem], label')).find(b => shown(b) && /upload\s*files?/i.test(b.innerText || b.textContent || ''));
      if (item) { item.click(); input = await waitInput(3000); }
    }
    try {
      const dt = new DataTransfer(); dt.items.add(file);
      if (!input) {
        const editor = Array.from(document.querySelectorAll('div.ql-editor[contenteditable="true"]')).find(shown);
        if (!editor) return {ok: false, error: 'no file input'};
        editor.focus(); editor.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData: dt}));
        return {ok: true};
      }
      input.value = '';
      const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'files');
      if (desc?.set) desc.set.call(input, dt.files); else input.files = dt.files;
      input.dispatchEvent(new Event('change', {bubbles: true}));
      return {ok: true};
    } catch (e) { return {ok: false, error: String(e?.message || e)}; }
  }

   
  function pg_reverseDismissReminder() {
    const dialog = Array.from(document.querySelectorAll('[role=dialog], mat-dialog-container, .cdk-overlay-pane')).find(d => /rights to any content|reminder about creating/i.test(d.innerText || ''));
    if (!dialog) return {ok: false};
    const buttons = Array.from(dialog.querySelectorAll('button')).filter(b => b.getBoundingClientRect().width > 0);
    const accept = buttons.find(b => !/cancel/i.test(b.innerText || '')) || buttons.at(-1);
    if (!accept) return {ok: false};
    accept.click(); return {ok: true};
  }

  function pg_reverseSend() {
    const shown = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const buttons = Array.from(document.querySelectorAll('button')).filter(b => shown(b) && (/^send message$|send|submit/i.test(b.getAttribute('aria-label') || b.getAttribute('mattooltip') || '') || b.classList.contains('send-button')));
    const send = buttons.find(b => !b.disabled && b.getAttribute('aria-disabled') !== 'true');
    if (!send) return {ok: false};
    send.click(); return {ok: true};
  }

   
   
   
   
   
   
  function pg_reverseCover(op, data = {}) {
    const ID = 'oxflow-reverse-cover';
    let host = document.getElementById(ID);
    if (op === 'close') {
      if (host) { host.__studio?.dispose(); host.remove(); }
      return {ok: true, had: !!host};
    }
    const make = (tag, cls, text) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    };
    const append = (el, ...children) => { el.append(...children); return el; };
    const jpeg = src => typeof src === 'string' && src.length <= 160000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src) ? src : '';
    const created = !host?.__studio;
    if (created) {
      host?.remove(); host = make('div'); host.id = ID;
      host.style.cssText = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none';
      const root = host.attachShadow({mode: 'open'});
      const style = make('style');
      style.textContent = [
        ':host{all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none}',
        '*{box-sizing:border-box}[hidden]{display:none!important}h1,h2,p,ol,dl,dd,pre{margin:0}',
        '.ox-set,.ox-mini{pointer-events:auto;color:#f3f4f7;background:#101116;font:14px/1.4 system-ui,sans-serif;color-scheme:dark}',
        '.ox-set{position:absolute;inset:0;display:flex;flex-direction:column;overflow:auto;background:radial-gradient(circle,#bba8ff18 1px,transparent 1.2px) 0 0/13px 13px,linear-gradient(145deg,#171923,#101116 64%)}',
        '.ox-top{display:flex;align-items:center;gap:14px;min-height:60px;padding:9px 20px;border-bottom:1px solid #343643;flex-wrap:wrap}',
        '.ox-brand{display:flex;align-items:center;gap:10px;font-size:22px;font-weight:780;white-space:nowrap}',
        '.ox-wordmark{font-family:"0xFlow Inter","Segoe UI",Arial,sans-serif;font-weight:700;letter-spacing:-.01em;color:#f3f1fc}',
        '.ox-title{font-weight:700;font-size:17px;border-left:1px solid #404250;padding-left:14px;min-width:0;flex:1 1 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '.ox-save{color:#55d6be;font-size:13px;font-weight:680}',
        'button,summary{-webkit-tap-highlight-color:transparent}button{font:inherit;color:inherit;cursor:pointer;background:#242633;border:1px solid #424555;border-radius:8px;padding:6px 11px;transition:background 140ms ease,border-color 140ms ease}',
        'button:hover{border-color:#9b87ff;background:#32284e}:focus-visible{outline:2px solid #9b87ff;outline-offset:2px}',
        '.ox-show{margin-left:auto;white-space:nowrap;font-size:12px}',
        '.ox-nav{display:flex;gap:5px;align-items:center;min-height:53px;padding:6px 20px;border-bottom:1px solid #343643}',
        '.ox-nav button{border-color:transparent;background:transparent;padding:7px 15px;font-weight:640;color:#d9d9e5}',
        '.ox-nav button[aria-pressed=true]{color:#fff;background:#6245c8;border-color:#8468ed}',
        '.ox-set main{display:grid;gap:12px;padding:14px 20px 12px;max-width:1640px;width:100%;margin:0 auto}',
        '.ox-view,.ox-board{display:grid;gap:12px;min-width:0}',
        '.ox-grid{display:grid;grid-template-columns:minmax(0,2.3fr) minmax(240px,1fr);gap:12px}',
        '.ox-preview,.ox-inspect,.ox-scene,.ox-activity,.ox-text-card{border:1px solid #303342;border-radius:12px;background:#191b24;min-width:0}',
        '.ox-preview{position:relative;display:grid;place-items:center;height:clamp(252px,46vh,460px);background:radial-gradient(ellipse at 25% 5%,#302844,#151720 65%);overflow:hidden}',
        '.ox-preview img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#12131b;animation:oxStudioFade 160ms ease-out}',
        '.ox-preview h1{position:absolute;z-index:1;left:12px;top:12px;max-width:calc(100% - 24px);padding:6px 10px;border-radius:8px;background:#13141ce8;font-size:17px;overflow-wrap:anywhere}',
        '.ox-scan{position:absolute;inset:9px;overflow:hidden;pointer-events:none;background:linear-gradient(#bba8ff10 1px,transparent 1px) 0 0/100% 36px,linear-gradient(90deg,#bba8ff10 1px,transparent 1px) 0 0/36px 100%}',
        '.ox-scan::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 41%,#9b87ff16 49%,#bba8ffb0 50%,#9b87ff2b 51%,transparent 59%);animation:oxStudioScan 4.8s ease-in-out infinite}',
        '.ox-scan i{position:absolute;width:25px;height:25px;border:solid #bba8ff9c;border-width:0;z-index:1}',
        '.ox-scan i:nth-child(1){top:0;left:0;border-top-width:2px;border-left-width:2px;border-top-left-radius:6px}',
        '.ox-scan i:nth-child(2){top:0;right:0;border-top-width:2px;border-right-width:2px;border-top-right-radius:6px}',
        '.ox-scan i:nth-child(3){bottom:0;left:0;border-bottom-width:2px;border-left-width:2px;border-bottom-left-radius:6px}',
        '.ox-scan i:nth-child(4){bottom:0;right:0;border-bottom-width:2px;border-right-width:2px;border-bottom-right-radius:6px}',
        '.ox-scan-tag{position:absolute;z-index:1;right:18px;bottom:17px;padding:4px 9px;border:1px solid #9b87ff88;border-radius:6px;background:#19152cea;color:#e6dbff;font-size:10px;font-weight:700;letter-spacing:.09em}',
        '.ox-set:not([data-working]) :is(.ox-scan,.ox-scan-tag){display:none}',
        '.ox-placeholder{padding:48px 22px 20px;text-align:center;color:#bbc0d1;max-width:48ch;overflow-wrap:anywhere}',
        '.ox-preview-note{position:absolute;bottom:10px;left:12px;background:#13141ce8;color:#eee;padding:3px 8px;border-radius:6px;font-size:11px}',
        '.ox-inspect{padding:14px;display:flex;flex-direction:column;gap:11px;max-height:clamp(252px,46vh,460px);overflow:auto}',
        '.ox-inspect h2{font-size:17px;border-bottom:1px solid #333645;padding-bottom:8px}',
        '.ox-inspect-switch{display:flex;gap:5px;align-items:center;flex:none}',
        '.ox-inspect-switch button{flex:1;padding:5px 8px;font-size:12px}',
        '.ox-inspect-switch button[aria-pressed=true]{border-color:#9b87ff88;background:#362957;color:#f5efff}',
        '.ox-inspect-switch button:disabled{cursor:default;opacity:.48}',
        '.ox-inspect-body{display:flex;flex-direction:column;gap:9px;min-height:0;flex:1}',
        '.ox-inspect-body.ox-details{overflow:auto}',
        '.ox-inspect dl{display:grid;gap:8px}.ox-inspect dl div{display:grid;grid-template-columns:92px minmax(0,1fr);align-items:start;gap:5px}',
        '.ox-inspect dt{color:#d2d4e0}.ox-inspect dd{justify-self:start;background:#2a2d3b;border-radius:7px;padding:3px 8px;overflow-wrap:anywhere}',
        '.ox-muted{color:#bec1d1}.ox-dialogue{background:#262935;border:1px solid #333645;border-radius:8px;padding:9px;white-space:pre-wrap;overflow-wrap:anywhere}',
        '.ox-frames{display:grid;gap:9px;grid-auto-flow:column;grid-auto-columns:minmax(142px,calc((100% - 36px)/5));overflow:auto;padding:3px 2px 5px;scrollbar-width:thin}',
        '.ox-scene{display:grid;gap:5px;padding:6px;text-align:left;align-content:start}',
        '.ox-scene[aria-pressed=true]{border-color:#9b87ff;box-shadow:0 0 0 1px #9b87ff;background:#29233c}',
        '.ox-scene[data-enter]{animation:oxStudioIn 200ms ease-out both}.ox-scene[data-empty]{cursor:default}',
        '.ox-thumb{position:relative;display:grid;place-items:center;aspect-ratio:2.35;width:100%;border-radius:7px;overflow:hidden;background:linear-gradient(145deg,#302944,#222431);color:#a9a6be}',
        '.ox-set[data-working] .ox-scene[data-empty] .ox-thumb::after,.ox-set[data-working] .ox-scene[data-pending] .ox-thumb::after,.ox-set[data-working] .ox-scene[aria-pressed=true] .ox-thumb::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 25%,#bba8ff44 50%,transparent 75%);transform:translateX(-105%);animation:oxStudioSweep 4.2s ease-in-out infinite;pointer-events:none}',
        '.ox-set[data-working] .ox-scene[aria-pressed=true] .ox-thumb::after{animation-duration:5.4s}',
        '.ox-thumb img{display:block;width:100%;height:100%;min-height:0;aspect-ratio:inherit;object-fit:cover;object-position:50% 28%}',
        '.ox-scene strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}',
        '.ox-chip{justify-self:start;display:inline-block;padding:2px 7px;border-radius:99px;background:#303340;color:#e0e3ed;font-size:11px;font-weight:650}',
        '.ox-chip[data-state=complete]{color:#92f0df;background:#1e443c}.ox-chip[data-state=draft]{color:#e4d7ff;background:#433463}',
        '.ox-steps{list-style:none;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;padding:0 4px}',
        '.ox-step{display:flex;align-items:center;gap:6px;font-weight:630;font-size:13px;color:#c2c4d1}',
        '.ox-step[data-state=done]{color:#55d6be}.ox-step[data-state=now]{color:#b7a6ff}',
        '.ox-stage-icon{display:grid;place-items:center;width:20px;height:20px;border:2px solid currentColor;border-radius:50%;font-size:11px;flex:none}',
        '.ox-step[data-state=done] .ox-stage-icon{background:#55d6be;color:#142522;border-color:#55d6be}',
        '.ox-step[data-state=now] .ox-stage-icon{animation:oxStudioRing 2.7s ease-in-out infinite}',
        '.ox-stage-line{position:relative;height:2px;flex:1;min-width:0;overflow:hidden;margin:0 3px;background:#73778965;border-radius:2px}',
        '.ox-step[data-state=done] .ox-stage-line{background:#55d6be80}',
        '.ox-step[data-state=now] .ox-stage-line::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent,#b7a6ff,transparent);animation:oxStudioSweep 3s ease-in-out infinite}',
        '.ox-activity{padding:8px 11px}.ox-activity[data-failed]{border-color:#93546a}.ox-foot{display:flex;align-items:center;gap:8px}',
        '.ox-step-text{font-weight:660;flex:1;min-width:0;overflow-wrap:anywhere}.ox-alert{color:#ffb5c5;margin:5px 0 0;overflow-wrap:anywhere}',
        '.ox-tc{color:#c2c4d1;font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}',
        '.ox-events{position:relative;list-style:none;padding:0;min-height:0;overflow:auto;overflow-anchor:none;scrollbar-width:thin;font-size:12px}',
        '.ox-events li{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;padding:7px 2px;border-bottom:1px solid #303342;overflow-wrap:anywhere;color:#e1e2ef}',
        '.ox-events li[data-enter]{animation:oxStudioFade 220ms ease-out}.ox-events time{color:#b2a8d5;font-variant-numeric:tabular-nums;white-space:nowrap}',
        '.ox-events [data-kind=debug] span{color:#babaca}.ox-events [data-kind=error] span{color:#ffb5c5}',
        '.ox-text-card{display:grid;gap:7px;padding:12px}.ox-text-card h2{font-size:16px}.ox-text-card pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;color:#d9dbe6}',
        '.ox-cast{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px}',
        '.ox-mini{position:absolute;right:14px;bottom:14px;display:flex;align-items:center;gap:8px;max-width:calc(100% - 28px);border:1px solid #45405d;border-radius:10px;padding:6px 10px}',
        '@keyframes oxStudioIn{from{opacity:0;transform:translateY(6px)}}@keyframes oxStudioFade{from{opacity:0}}',
        '@keyframes oxStudioScan{0%,100%{transform:translateY(-52%);opacity:.65}50%{transform:translateY(52%);opacity:1}}',
        '@keyframes oxStudioSweep{0%,16%{transform:translateX(-105%);opacity:0}42%{opacity:1}68%,100%{transform:translateX(105%);opacity:0}}',
        '@keyframes oxStudioRing{50%{transform:scale(.91);opacity:.63}}',
        '@media(max-width:940px){.ox-grid{grid-template-columns:minmax(0,1fr)}.ox-inspect{min-height:160px;max-height:260px}.ox-preview{height:clamp(210px,44vh,390px)}}',
        '@media(max-width:535px){.ox-top,.ox-nav{padding:7px 9px}.ox-top{gap:7px}.ox-brand{font-size:16px}.ox-title{font-size:13px;padding-left:7px}.ox-nav{gap:1px;flex-wrap:wrap}.ox-nav button{padding:5px 7px;font-size:12px}.ox-set main{padding:9px}.ox-step{font-size:10px}.ox-stage-icon{width:16px;height:16px}.ox-scan-tag{font-size:9px}}',
        '@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}'
      ].join('\n');
      let current = {}, view = 'Storyboard', selected = '', peek = !!data.peek, rendered = false, autoSelect = true;
      let inspectorView = 'activity', inspected = '', followEvents = true, eventPosition = 0;
      const entered = new Set();
      const button = (label, cls, act) => {
        const el = make('button', cls, label); el.type = 'button';
         
        el.tabIndex = -1; el.addEventListener('click', act); return el;
      };
      const title = make('strong', 'ox-title'), save = make('span', 'ox-save');
      const show = button('Show Gemini', 'ox-show', () => setPeek(true));
      const top = append(make('header', 'ox-top'), append(make('span', 'ox-brand'), make('span', 'ox-wordmark', '0xFlow'), 'Studio'), title, save, show);
      const nav = make('nav', 'ox-nav'), views = ['Storyboard', 'Script', 'Characters'];
      const tabs = views.map(name => button(name, '', () => { view = name; renderView(); }));
      nav.append(...tabs);
      const viewNode = make('section', 'ox-view'), stages = make('ol', 'ox-steps');
      const stageLabels = ['Analyze clips', 'Build story', 'Review scenes', 'Export'];
      stages.append(...stageLabels.map((name, i) => append(make('li', 'ox-step'), make('span', 'ox-stage-icon'), make('span', '', name),
        ...(i < stageLabels.length - 1 ? [make('span', 'ox-stage-line')] : []))));
      const step = make('p', 'ox-step-text'), error = make('p', 'ox-alert'), clock = make('time', 'ox-tc');
      step.setAttribute('aria-live', 'polite'); clock.setAttribute('aria-hidden', 'true');
      const events = make('ol', 'ox-events');
      const emptyEvents = make('p', 'ox-muted', 'Activity will appear here as the clip is processed.');
      const inspectorHeading = make('h2', '', 'Live activity');
      const details = make('div', 'ox-inspect-body ox-details');
      const eventBody = append(make('div', 'ox-inspect-body'), emptyEvents, events);
      const activityTab = button('Activity', '', () => { inspectorView = 'activity'; renderInspector(); });
      const detailsTab = button('Scene details', '', () => { rememberEvents(); inspectorView = 'details'; renderInspector(); });
      const inspector = append(make('aside', 'ox-inspect'), inspectorHeading,
        append(make('div', 'ox-inspect-switch'), activityTab, detailsTab), eventBody, details);
      const activity = append(make('section', 'ox-activity'), append(make('div', 'ox-foot'), step, clock), error);
      const set = append(make('div', 'ox-set'), top, nav, append(make('main'), viewNode, stages, activity));
      const miniText = make('span', 'ox-mini-text');
      const mini = append(make('div', 'ox-mini'), miniText, button('Hide Gemini', '', () => setPeek(false)));
      const started = Date.now();
      const tick = () => {
        const seconds = Math.floor(((current.ended || Date.now()) - started) / 1000);
        clock.textContent = [Math.floor(seconds / 60), seconds % 60].map(n => String(Math.max(n, 0)).padStart(2, '0')).join(':');
      };
      const ticker = setInterval(() => { if (host.isConnected) tick(); else clearInterval(ticker); }, 1000);
      const setPeek = value => { peek = value; set.hidden = value; mini.hidden = !value; };
      setPeek(peek);
      root.addEventListener('mousedown', e => e.preventDefault());
      root.append(style, set, mini);
      document.documentElement.appendChild(host);

      function rememberEvents() {
        if (!events.clientHeight) return;
        eventPosition = events.scrollTop;
        followEvents = events.scrollHeight - events.clientHeight - eventPosition < 16;
      }
      function restoreEvents() {
        if (events.clientHeight) events.scrollTop = followEvents ? events.scrollHeight : eventPosition;
      }
      events.addEventListener('scroll', rememberEvents);
      const eventTime = new Intl.DateTimeFormat(undefined, {hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'});
      function paintEvents(lines) {
        rememberEvents();
        const anchor = !followEvents && events.clientHeight && [...events.children].find(row => row.offsetTop + row.offsetHeight > eventPosition);
        const offset = anchor ? eventPosition - anchor.offsetTop : 0;
        const keep = new Set(lines.map(entry => String(entry.id)));
        const displayed = new Set();
        for (const row of events.children) if (keep.has(row.dataset.id)) displayed.add(row.dataset.id);
        for (const row of [...events.children]) if (!keep.has(row.dataset.id)) row.remove();
        for (const entry of lines) {
          if (displayed.has(String(entry.id))) continue;
          const when = new Date(entry.at), time = make('time', '', eventTime.format(when));
          time.dateTime = when.toISOString();
          const line = append(make('li'), time, make('span', '', entry.text));
          line.dataset.id = entry.id; line.dataset.kind = entry.kind; line.dataset.enter = '';
          line.addEventListener('animationend', () => { delete line.dataset.enter; }, {once:true});
          events.append(line);
        }
        emptyEvents.hidden = !!events.childElementCount;
        if (anchor) eventPosition = anchor.isConnected ? anchor.offsetTop + offset : 0;
        restoreEvents();
      }
      function renderInspector() {
        const scene = (current.cards || []).find(card => card.key === inspected);
        const reviewing = inspectorView === 'details' && !!scene;
        inspectorHeading.textContent = reviewing ? 'Scene details' : 'Live activity';
        activityTab.setAttribute('aria-pressed', String(!reviewing));
        detailsTab.setAttribute('aria-pressed', String(reviewing)); detailsTab.disabled = !scene;
        eventBody.hidden = reviewing; details.hidden = !reviewing;
        if (reviewing) {
          const facts = [['Location', scene.location], ['Mood', scene.mood], ['Characters', scene.names?.join(', ')], ['Source', scene.source]];
          const dl = make('dl');
          for (const [label, value] of facts) if (value) dl.append(append(make('div'), make('dt', '', label), make('dd', '', value)));
          details.replaceChildren();
          if (dl.childElementCount) details.append(dl);
          if (scene.dialogue) details.append(make('strong', '', 'Dialogue'), make('p', 'ox-dialogue', scene.dialogue));
          else if (scene.opening) details.append(make('strong', '', 'Opening state'), make('p', 'ox-dialogue', scene.opening));
          if (!details.childElementCount) details.append(make('p', 'ox-muted', 'No details are available for this scene.'));
        } else restoreEvents();
      }
      function refreshScan() {
        const scanning = current.stage === 'pre' && current.parts > 1 ? 'Reading clip ' + current.part + ' of ' + current.parts :
          current.stage === 'pre' ? 'Scanning source' : 'Building story';
        const tag = viewNode.querySelector('.ox-scan-tag');
        if (tag) tag.textContent = scanning.toUpperCase();
      }
      function scenePreview(scene) {
        const panel = make('div', 'ox-preview');
        const source = !scene || scene.key.startsWith((current.part || 1) + ':') ? current.sourceFrame : '';
        const image = jpeg(scene?.frame || source);
        panel.append(make('h1', '', scene ? 'Scene ' + scene.label : 'Source clip'));
        if (image) {
          const img = make('img'); img.alt = 'Source video frame'; img.src = image;
          const scan = append(make('span', 'ox-scan'), ...Array.from({length:4},()=>make('i')));
          scan.setAttribute('aria-hidden','true');
          const tag = make('span', 'ox-scan-tag'); tag.setAttribute('aria-hidden','true');
          const sourceNote = make('small', 'ox-preview-note', scene?.frame ? (scene.source || 'Source frame') : 'First frame of source clip');
          img.addEventListener('error', () => {
            img.replaceWith(make('p', 'ox-placeholder', scene?.opening || 'Source frame unavailable.'));
            scan.remove(); tag.remove(); sourceNote.remove();
          }, {once:true});
          panel.append(img, scan, tag, sourceNote);
        } else panel.append(make('p', 'ox-placeholder', scene?.opening || (scene ? 'Source frame unavailable for this scene.' : 'Scene previews will appear as the story is built.')));
        return panel;
      }
      function storyboard(scenes) {
        if (!scenes.some(scene => scene.key === selected) || autoSelect) {
          selected = scenes.find(scene => scene.key.startsWith((current.part || 1) + ':'))?.key || '';
        }
        const board = make('div', 'ox-board');
        const grid = append(make('div', 'ox-grid'), scenePreview(scenes.find(scene => scene.key === selected)), inspector);
        const strip = make('div', 'ox-frames');
        const previous = viewNode.querySelector('.ox-frames')?.scrollLeft || 0;
        for (const scene of scenes) {
          const card = button('', 'ox-scene', () => {
            rememberEvents();
            autoSelect = false; selected = inspected = scene.key; inspectorView = 'details';
            grid.firstElementChild.replaceWith(scenePreview(scene)); refreshScan(); renderInspector();
            for (const other of strip.children) other.setAttribute('aria-pressed', String(other === card));
            card.scrollIntoView({block: 'nearest', inline: 'nearest'});
          });
          card.setAttribute('aria-pressed', String(scene.key === selected)); card.title = scene.label;
          if (!entered.has(scene.key)) { card.dataset.enter = ''; entered.add(scene.key); }
          const thumb = make('span', 'ox-thumb');
          const frame = jpeg(scene.frame);
          if (frame) { const img = make('img'); img.src = frame; img.alt = ''; thumb.append(img); }
          else thumb.textContent = '▧';
          const state = scene.state, chip = make('small', 'ox-chip', state === 'complete' ? '✓ Complete' : state === 'draft' ? '◉ In progress' : '○ Pending');
          if (state === 'pending') card.dataset.pending = '';
          chip.dataset.state = state;
          card.append(thumb, make('strong', '', scene.label), chip); strip.append(card);
        }
        for (let i = scenes.length; i < 5 && current.save !== 'saved' && !current.error; i++) {
          const card = append(make('div', 'ox-scene'), make('span', 'ox-thumb', '▧'), make('small', 'ox-chip', '○ Pending'));
          card.dataset.empty = ''; strip.append(card);
        }
        board.append(grid, strip);
        return {board, strip, previous};
      }
      function renderView() {
        rememberEvents();
        const scenes = Array.isArray(current.cards) ? current.cards : [];
        tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(views[i] === view)));
        if (view === 'Storyboard') {
          const {board, strip, previous} = storyboard(scenes);
          viewNode.replaceChildren(board); strip.scrollLeft = previous;
          renderInspector(); refreshScan();
        } else if (view === 'Script') {
          const items = scenes.map(scene => append(make('article', 'ox-text-card'), make('h2', '', 'Scene ' + scene.label),
            make('pre', '', scene.dialogue || scene.opening || '')));
          if (items.length) {
            const status = make('span', 'ox-muted'); status.setAttribute('aria-live', 'polite');
            const copy = button('Copy script', '', async () => {
              const text = scenes.map(scene => 'Scene ' + scene.label + '\n' + (scene.dialogue || scene.opening || '')).join('\n\n');
              try { await navigator.clipboard.writeText(text); status.textContent = ' Copied'; }
              catch { status.textContent = ' Open the saved project in AI Story to copy your prompts.'; }
            });
            viewNode.replaceChildren(append(make('div'), copy, status), ...items);
          } else viewNode.replaceChildren(make('p', 'ox-muted', 'The story script will appear as scenes are built.'));
          if (current.analysis) viewNode.append(append(make('details', 'ox-text-card'), make('summary', '', 'Source analysis'), make('pre', '', current.analysis)));
        } else {
          const cast = make('div', 'ox-cast');
          for (const person of current.cast || []) cast.append(append(make('article', 'ox-text-card'), make('h2', '', person.name), make('pre', '', person.look)));
          viewNode.replaceChildren(cast.childElementCount ? cast : make('p', 'ox-muted', 'Character details will appear as reference cards are built.'));
        }
      }
      host.__studio = {
        update(patch) {
          const before = current; current = {...before, ...patch};
          title.textContent = String(current.title || 'New story').slice(0, 120); title.title = String(current.title || '');  
          save.textContent = current.save === 'saved' ? (current.part < current.parts ? '✓ Clip saved' : '✓ Saved') : current.save === 'saving' ? 'Saving…' : '';
          const final = current.save === 'saved' && !(current.part < current.parts);
          const part = current.parts > 1 ? ' · Clip ' + current.part + ' of ' + current.parts : '';
          const line = (current.step || 'Starting…') + part;
          if (step.textContent !== line) step.textContent = line;
          miniText.textContent = '0xFlow is working' + part;
          const failed = !!current.error;
          if (failed && current.error !== before.error) inspectorView = 'activity';
          const working = !failed && !current.save && ['pre','script','edit'].includes(current.stage);
          set.toggleAttribute('data-working', working);
          activity.toggleAttribute('data-failed', failed); error.hidden = !failed; error.textContent = current.error || '';
          const stage = final ? 2 : current.stage === 'pre' ? 0 : 1;
          [...stages.children].forEach((item, i) => {
            const state = i < stage ? 'done' : i === stage && !final && !failed ? 'now' : '';
            item.dataset.state = state; item.firstChild.textContent = state === 'done' ? '✓' : state === 'now' ? '●' : '';
            item.setAttribute('aria-label', stageLabels[i] + (state === 'done' ? ', complete' : state === 'now' ? ', in progress' : i >= 2 ? ', manual' : ', pending'));
          });
          const viewKeys = ['cards','sourceFrame','cast','save','analysis','error','part','parts'];
          if (!rendered || viewKeys.some(key => current[key] !== before[key])) { rendered = true; renderView(); }
          if (current.activity !== before.activity) paintEvents(current.activity || []);
          refreshScan();
          tick();
          return {ok: true, peek};
        },
        dispose() { clearInterval(ticker); }
      };
    }
    return {...host.__studio.update(data), ...(created ? {created: true} : {})};
  }

   

  const sleepMs = ms => new Promise(r => setTimeout(r, ms));
  const readDataUrl = file => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error || Error('The video could not be read.')); r.readAsDataURL(file); });
   
  const UPLOAD_PART = 4 * 1024 * 1024, NO_CHIP_WAIT = 90000;
  const uploadWait = size => 300000 + Math.round((Number(size) || 0) / (256 * 1024) * 1000);
   
  const FREE_GEMINI_SECONDS = 5 * 60;
  const freeGeminiHint = seconds => seconds > FREE_GEMINI_SECONDS ? ' This video is ' + Math.ceil(seconds / 60) + ' minutes long: a free Gemini account takes at most 5 minutes of video. Cut it into parts of 5 minutes, or use a Google AI Pro account.' : '';
  const videoSeconds = file => new Promise(resolve => {
    const v = document.createElement('video'), url = URL.createObjectURL(file); v.preload = 'metadata';
    const done = s => { URL.revokeObjectURL(url); resolve(s); };
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : 0); v.onerror = () => done(0); setTimeout(() => done(0), 8000); v.src = url;
  });

   
  const videoWide = file => new Promise(resolve => {
    const v = document.createElement('video'), url = URL.createObjectURL(file); v.preload = 'metadata';
    const done = wide => { URL.revokeObjectURL(url); resolve(wide); };
    v.onloadedmetadata = () => done(v.videoWidth > 0 && v.videoWidth / v.videoHeight >= 1.2); v.onerror = () => done(false); setTimeout(() => done(false), 8000); v.src = url;
  });

   
   
   
  async function measureCuts(file, {seconds = 0, onProgress = () => {}, signal = null, debug = null} = {}) {
    if (typeof document === 'undefined' || !(seconds > 1)) return null;
    const video = document.createElement('video');
    if (typeof video.requestVideoFrameCallback !== 'function') return null;
    const url = URL.createObjectURL(file), canvas = document.createElement('canvas');
    canvas.width = CUT_W; canvas.height = CUT_H;
    const ctx = canvas.getContext('2d', {willReadFrequently: true}), frames = [];
    video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = url;
    let finish;
    const done = new Promise(resolve => { finish = resolve; });
    const limit = setTimeout(() => finish(null), Math.max(60000, seconds / 6 * 1000 + 30000));
    const abort = () => finish(null); signal?.addEventListener?.('abort', abort);
    let lastT = -1, lastShown = 0;
    const onFrame = (now, meta) => {
      const t = Number(meta?.mediaTime ?? video.currentTime);
      if (t - lastT >= CUT_STEP - 0.02) {
        try { ctx.drawImage(video, 0, 0, CUT_W, CUT_H); frames.push({t, sig: frameSignature(ctx.getImageData(0, 0, CUT_W, CUT_H).data)}); lastT = t; }
        catch { finish(null); return; }
        const pct = Math.min(99, Math.floor(t / seconds * 100)); if (pct >= lastShown + 10) { lastShown = pct; onProgress(pct); }
      }
      if (!video.ended) video.requestVideoFrameCallback(onFrame);
    };
    video.onended = () => finish(frames);
    video.onerror = () => finish(null);
    try {
      await new Promise((resolve, reject) => { video.onloadeddata = resolve; setTimeout(() => reject(Error('load')), 15000); });
       
      video.playbackRate = seconds <= 90 ? 4 : 8;
      video.requestVideoFrameCallback(onFrame);
      await video.play();
      const result = await done;
      if (!result || result.length < 5 || result[result.length - 1].t < seconds * 0.9) return null;
      if (debug) debug.frames = result;
      return cutsFromFrames(result);
    } catch { return null; }
    finally { clearTimeout(limit); signal?.removeEventListener?.('abort', abort); video.pause(); video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); }
  }


   
  async function captureStudioFrames(file, times, {signal, onFrame} = {}) {
    if (!(file instanceof Blob) || typeof document === 'undefined' || signal?.aborted || !times.length) return;
    const video = document.createElement('video'), canvas = document.createElement('canvas');
    const url = URL.createObjectURL(file);
    video.muted = true; video.playsInline = true; video.preload = 'auto';
    const wait = (event, ready) => new Promise(resolve => {
      if (ready()) { resolve(true); return; }
      const done = success => {
        clearTimeout(timer);
        video.removeEventListener(event, accept);
        video.removeEventListener('error', cancel);
        signal?.removeEventListener('abort', cancel);
        resolve(success);
      };
      const accept = () => done(true), cancel = () => done(false);
      const timer = setTimeout(cancel, 2200);
      video.addEventListener(event, accept);
      video.addEventListener('error', cancel);
      signal?.addEventListener('abort', cancel, {once: true});
      if (signal?.aborted) cancel();
    });
    try {
      video.src = url;
      if (!await wait('loadeddata', () => video.readyState >= 2) || !video.videoWidth) return;
      const scale = Math.min(1, 320 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const paint = canvas.getContext('2d');
      for (const at of times) {
        if (signal?.aborted) break;
        if (at >= video.duration) continue;
        if (Math.abs(video.currentTime - at) > .01) {
          video.currentTime = at;
          if (!await wait('seeked', () => !video.seeking)) break;
        }
        paint.drawImage(video, 0, 0, canvas.width, canvas.height);
        onFrame?.(at, canvas.toDataURL('image/jpeg', .72));
      }
    } catch {   }
    finally { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); }
  }

  const studioHeading = (scene, label) => (scene.videoPrompt || '').match(new RegExp('^' + label + '\\s*[:—–-]\\s*([^\\r\\n]+)', 'im'))?.[1]?.trim() || '';
  function studioRows(merged, offset, part, frames, state) {
    const voiceNames = String(merged.voice || '').split(';').map(line => line.split(/\s[—–-]\s/)[0].trim()).filter(Boolean);
    return merged.scenes.map((scene, i) => {
      const opening = studioHeading(scene, 'OPENING STATE'), quotes = parseShots(scene);
      const refs = merged.assets.filter(asset => scene.references?.includes(asset.id));
      const visible = (scene.videoPrompt || '').split(/\nAUDIO\b/)[0].toLowerCase();
      const names = voiceNames.filter(name => visible.includes(name.toLowerCase()) || refs.some(asset => asset.name?.toLowerCase().includes(name.toLowerCase())));
      const dialogue = quotes.flatMap(shot => shot.quotes.map(q => {
        const spokenBy = shot.body.slice(0, q.at0).split(/["“”]/).at(-1);
        const speaker = names.find(name => new RegExp('(?:^|\\s)' + esc(name) + '\\b[^.!?]{0,130}\\b(?:says|asks|answers|replies|whispers|shouts|speaks)\\b', 'i').test(spokenBy));
        return (speaker ? speaker + ': ' : '') + '“' + q.text + '”';
      })).join('\n') || scene.speech || '';
      const start = sourceSeconds(scene.source) > 0 ? clock(scene.source.split(/\s*[-–—]\s*/)[0]) : null;
      const label = (opening || scene.speech || '').split(/\s+/).slice(0, 6).join(' ').replace(/[.,;:]$/, '');
      return {key: part + ':' + (i + 1), label: String(offset + i + 1).padStart(2, '0') + (label ? ' · ' + label : ''), state,
        opening: opening.slice(0, 800), location: studioHeading(scene, 'LOCATION').slice(0, 160), mood: studioHeading(scene, 'MOOD').slice(0, 160),
        names, dialogue: dialogue.slice(0, 1200), source: start == null ? '' : scene.source, frame: frames.get(start) || ''};
    });
  }

  function studioCast(merged) {
    return merged.assets.slice(0, 12).map(asset => {
      const prompt = asset.imagePrompt || '';
      const name = asset.name || prompt.match(/(?:character reference sheet|location reference)\s+of\s+([^.,\n]+)/i)?.[1]?.trim() || asset.id;
      return {name: name.slice(0, 120), look: prompt.slice(0, 1400)};
    });
  }

  function studioPreview(file, ctx, series) {
    const frames = new Map(), requested = new Set();
    const part = series?.part || 1, prior = series?.coverHistory?.cards || [];
    let merged, state = 'draft', sequence = Promise.resolve();
    const controller = new AbortController();
    ctx.stopPreview = () => controller.abort();
    function currentCards() {
      return merged ? studioRows(merged, series?.coverHistory?.offset || 0, part, frames, state) : [];
    }
    function push() {
      if (controller.signal.aborted) return;
      const cards = currentCards();
      const title = series?.lock?.title || merged?.title;
      ctx.cover?.update({cards: [...prior, ...cards], sourceFrame: frames.get(0) || '',
        ...(title ? {title} : {}), ...(merged ? {cast: studioCast(merged)} : {})});
    }
    function sample(starts) {
      if (!ctx.cover?.open || controller.signal.aborted) return;
      const next = [];
      for (const at of starts) {
        if (requested.size >= 6) break;
        if (!requested.has(at)) { requested.add(at); next.push(at); }
      }
      if (next.length) sequence = sequence.then(() => captureStudioFrames(file, next, {
        signal: controller.signal, onFrame(at, frame) { frames.set(at, frame); push(); }
      }));
    }
    return {
      start() { sample([0]); },
      draft(project) {
        if (!ctx.cover?.open) return;
        merged = project; push();
        sample(project.scenes.slice(0, 8).filter(scene => sourceSeconds(scene.source) > 0).map(scene => clock(scene.source.split(/\s*[-–—]\s*/)[0])));
      },
      saved() {
        state = 'complete'; push();
        if (series?.coverHistory && merged) {
          const history = series.coverHistory;
          const cards = currentCards(), withFrames = cards.filter(card => card.frame);
          history.cards = [...prior, ...(withFrames.length >= 2 ? withFrames : cards)].slice(-2);
          history.offset += merged.scenes.length;
        }
      }
    };
  }

   
   
  const RUN_KEY = 'videoReverseLastRun';
   
  async function loadInstructions(runId = '', options = {}, series = null) {
    if (typeof remoteRepairRequest !== 'function') throw Error('Cloud connection is not loaded on this page.');
    let connection = await chrome.storage.local.get(['remoteRepairUrl', 'remoteRepairToken']);
    if (!connection.remoteRepairToken || !connection.remoteRepairUrl) {
      if (typeof connectCloudRepair !== 'function') throw Error('Cloud connection is not loaded on this page.');
      try { await connectCloudRepair(); } catch (e) { throw Error('Cloud repair could not connect: ' + (e?.message || e)); }
      connection = await chrome.storage.local.get(['remoteRepairUrl', 'remoteRepairToken']);
    }
    if (!connection.remoteRepairToken || !connection.remoteRepairUrl) throw Error('Connect cloud repair in the Auto-Fix tab first to use Video → Story.');
    let result;
     
    const model = typeof settings === 'undefined' ? '' : typeof flowModelCurrent === 'function' ? flowModelCurrent(settings.flowModel) : settings.flowModel;
    const flex = /^omni\s*1\.2\s*flash$/i.test(String(model || '').trim());
    const opts = normalizeOptions(options), wire = opts.customLanguage || (NEW_LANGUAGES.includes(opts.language) ? opts.language : '');
    const route = '/builder/video-reverse?lengths=mixed'
      + (flex ? '&flex=1' : '')
      + (runId ? '&run=' + encodeURIComponent(runId) : '')
      + (opts.characters === 'new' ? '&characters=new' + (opts.characterHint ? '&hint=' + encodeURIComponent(opts.characterHint) : '') : '')
      + (wire ? '&language=Custom&customLanguage=' + encodeURIComponent(wire) : opts.language ? '&language=' + encodeURIComponent(opts.language) : '')
      + (opts.story === 'new' ? '&story=new' : opts.story === 'custom' ? '&story=custom&storyHint=' + encodeURIComponent(opts.storyHint) : '')
      + (series ? '&series=1&part=' + Number(series.part) + '&parts=' + Number(series.parts) : '');
    try { result = await remoteRepairRequest(connection, route); }
    catch (e) { throw Error('Could not reach the 0xFlow server to start Video → Story. Check your internet and try again.'); }
     
     
    if (result.body?.code === 'SIGN_IN_REQUIRED')
      throw Object.assign(Error('Sign in to use Video → Story.'), {code: 'SIGN_IN_REQUIRED', signIn: true});
    if (result.status === 401) throw Error('Sign in with Google to rebuild a video.');
    if (result.status === 429 && result.body?.code === 'FEATURE_LIMIT') {
      const message = result.body.error || "You've used today's free Video → Story try. Upgrade to Pro for unlimited use.";
      if (typeof upgradeNudge === 'function') upgradeNudge(message, 'reverse');
      throw Object.assign(Error(message), {code: 'FEATURE_LIMIT', upgrade: true});
    }
    if (result.body?.code === 'PRO_ONLY') {
      if (typeof showUpgradePopup === 'function' && typeof UPGRADE_POPUPS === 'object') showUpgradePopup(UPGRADE_POPUPS.reverseSeries || UPGRADE_POPUPS.reverse);
      throw Object.assign(Error(result.body.error || 'Series mode is part of paid Pro.'), {code: 'PRO_ONLY', upgrade: true});
    }
    if (result.status >= 400) throw Error(result.body?.error || 'Video → Story is not available on this server yet.');
    const {analyzer, builder} = result.body || {};
    if (typeof analyzer !== 'string' || typeof builder !== 'string' || analyzer.length < 1000 || builder.length < 1000) throw Error('Video → Story instructions did not load. Try again in a minute.');
     
     
    if ((opts.characters === 'new' || opts.language) && result.body?.reverseOptions !== true)
      throw Error('New faces and translation need the updated 0xFlow server. Choose "Keep the faces from the video" and "Same as the video", or try again later.');
     
    if (wire && result.body?.customLanguage !== true)
      throw Error('This language needs the updated 0xFlow server. Choose "Same as the video" or a language from the list, or try again later.');
     
    if (opts.story !== 'keep' && result.body?.storyOptions !== true)
      throw Error('A new story needs the updated 0xFlow server. Choose "Keep the story", or try again later.');
     
    if (series && (result.body?.series !== true || typeof result.body?.seriesLock !== 'string' || !result.body.seriesLock.includes('{{LOCK}}')))
      throw Error('Series mode needs the updated 0xFlow server. Rebuild one clip at a time, or try again later.');
    const lengths = result.body?.sceneLengths;
    return {analyzer, builder, mixed: lengths === 'flex' ? 'flex' : lengths === 'mixed' ? 'mixed' : false, ...(series ? {seriesLock: result.body.seriesLock} : {})};
  }

   
   
  async function pg_reverseDeleteChat(expectedId) {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const shown = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const label = e => ((e.getAttribute('aria-label') || '') + ' ' + (e.innerText || '')).replace(/\s+/g, ' ').trim();
    const find = (selector, re, root = document) => Array.from(root.querySelectorAll(selector)).filter(shown).find(e => re.test(label(e)));
    const idOnPath = path => (path.match(/^(?:\/u\/\d+)?\/app\/([A-Za-z0-9_-]+)\/?$/) || [])[1];
    const id = idOnPath(location.pathname);
    if (!id) return {ok: false, error: 'not a saved chat'};
    if (expectedId && id !== expectedId) return {ok: false, error: 'the tab shows another chat now'};
    const stillHere = () => idOnPath(location.pathname) === id;
     
    const row = Array.from(document.querySelectorAll('a[href*="/app/' + id + '"]'))
      .filter(a => idOnPath(new URL(a.href).pathname) === id)
      .map(a => a.closest('conversation, [data-test-id="conversation"], li, div[role="listitem"]') || a.parentElement).find(Boolean);
    let menu = row && (row.querySelector('[data-test-id="actions-menu-button"]') || find('button', /conversation actions|more|menu/i, row));
    if (!menu) menu = find('button', /open menu for conversation actions|conversation actions/i);
    if (!menu) return {ok: false, error: 'chat menu not found'};
    menu.click(); await wait(600);
    if (!stillHere()) return {ok: false, error: 'the tab shows another chat now'};
    const del = document.querySelector('[data-test-id="delete-button"]') || find('button,[role="menuitem"]', /^\s*delete\b/i);
    if (!del) return {ok: false, error: 'delete item not found'};
    del.click(); await wait(800);
    if (!stillHere()) return {ok: false, error: 'the tab shows another chat now'};
    const confirm = document.querySelector('[data-test-id="confirm-button"]') || find('button', /^\s*delete\s*$/i, document.querySelector('mat-dialog-container, [role="dialog"]') || document);
    if (!confirm) return {ok: false, error: 'confirm button not found'};
    confirm.click(); await wait(1500);
    return {ok: !stillHere()};
  }

   
   
  async function returnToTab(origin, geminiTabId) {
    if (!origin?.id || origin.id === geminiTabId) return false;
    try {
      await chrome.tabs.get(origin.id);
      await chrome.tabs.update(origin.id, {active: true});
      if (origin.windowId != null) await chrome.windows.update(origin.windowId, {focused: true});
      return true;
    } catch { return false; }
  }

   
   
   
   
   
  const SERIES_CHAT_WAIT = 90000;
  const isGeminiUrl = url => /^https:\/\/gemini\.google\.com\//.test(String(url || ''));
  function geminiAppUrl(tab) {    
    const m = String(tab?.url || '').match(/^https:\/\/gemini\.google\.com\/u\/(\d+)(?:\/|$|\?)/);
    return m ? 'https://gemini.google.com/u/' + m[1] + '/app' : 'https://gemini.google.com/app';
  }
  const withTimeout = (promise, ms, error) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(error), ms))]);

   
   
   
   
   
   
  const GEMINI_HOST_MESSAGE = 'Chrome could not open Gemini in the Gemini tab (it shows a Google sign-in, cookie or error page instead). Open the Gemini tab, sign in to gemini.google.com and accept Google\'s screen if one shows, then press Retry.';
  const HOST_DENIED_RE = /cannot access contents of (?:the page|url)|must request permission to access (?:the respective|this) host|cannot access a chrome(?:-extension)?:\/\/ url|cannot be scripted/i;
  function isHostDeniedError(error) { return HOST_DENIED_RE.test(String(error?.message || error || '')); }
  function geminiHostError() { return Object.assign(Error(GEMINI_HOST_MESSAGE), {geminiHost: true}); }
   
  async function assertGeminiTab(tabId, {alive = () => {}, sleep = sleepMs, waitMs = 20000, step = 500} = {}) {
    const get = async () => {
      const t = await chrome.tabs.get(tabId).catch(() => null);
      if (!t) throw Error('The Gemini tab was closed. Press Retry to open it again.');
      return t;
    };
    let t = await get();
    for (const until = Date.now() + waitMs; t.status !== 'complete' && Date.now() < until; t = await get()) { alive(); await sleep(step); }
    if (!isGeminiUrl(t.url || t.pendingUrl)) throw geminiHostError();
    return t;
  }
  async function openSeriesChat(start, {alive = () => {}, timeoutMs = SERIES_CHAT_WAIT, step = 500, pageCheckMs = 10000, run = (...a) => exec(...a)} = {}) {
    const deadline = Date.now() + timeoutMs, wait = ms => new Promise(r => setTimeout(r, ms));
    const late = () => Error('Gemini did not open a new chat within ' + Math.round(timeoutMs / 1000) + ' s. Click the Gemini tab once, then press Retry (the finished parts are saved).');
    let tab = start?.id != null ? await chrome.tabs.get(start.id).catch(() => null) : null;
     
     
     
    const loading = !!tab && !isGeminiUrl(tab.url) && isGeminiUrl(tab.pendingUrl);
    const url = geminiAppUrl(tab && (isGeminiUrl(tab.url) || loading) ? {url: tab.url || tab.pendingUrl} : start);
    const bare = u => String(u || '').replace(/[?#].*$/, '').replace(/\/$/, '');
    if (!tab || !(isGeminiUrl(tab.url) || loading)) {    
      tab = await chrome.tabs.create({url, active: true});
      if (typeof slotTabs !== 'undefined' && slotTabs?.set) slotTabs.set(0, tab.id);
    } else {
      await chrome.tabs.update(tab.id, {active: true});
      if (loading) { if (bare(tab.pendingUrl) !== url) await chrome.tabs.update(tab.id, {url}); }    
      else if (bare(tab.url) === url) await chrome.tabs.reload(tab.id);
      else await chrome.tabs.update(tab.id, {url});
    }
    if (tab.windowId != null) await chrome.windows.update(tab.windowId, {focused: true}).catch(() => {});
    const current = async () => { const t = await chrome.tabs.get(tab.id).catch(() => null); if (!t) throw Error('The Gemini tab was closed. Press Retry to open it again (the finished parts are saved).'); return t; };
     
    for (const until = Date.now() + 3000; Date.now() < until && (await current()).status !== 'loading'; await wait(Math.min(step, 250))) alive();
    while ((await current()).status !== 'complete') { if (Date.now() > deadline) throw late(); alive(); await wait(step); }
    let state = null;
    while (Date.now() < deadline) {
      alive();
      const now = await current();
      if (now.status === 'complete' && !isGeminiUrl(now.url || now.pendingUrl)) throw geminiHostError();    
      state = await withTimeout(run(tab.id, pg_reverseState, [], 'MAIN'), pageCheckMs, Error('page check timed out')).catch(e => { if (isHostDeniedError(e)) throw geminiHostError(); return null; });
      if (state?.editor) return {tab, state};
      await wait(step);
    }
    throw late();
  }

   
   
   
   
  const FRAME_REMOVED_RE = /\b(?:frame with id \d+ was removed|no frame with id \d+|the frame was removed|execution context was destroyed)\b/i;
  const FRAME_RELOAD_WAIT = 60000;
  function isFrameRemovedError(error) { return FRAME_REMOVED_RE.test(String(error?.message || error || '')); }
  async function waitForGeminiReload(tabId, {alive = () => {}, onStatus = () => {}, run = (...a) => exec(...a), sleep = sleepMs, timeoutMs = FRAME_RELOAD_WAIT, step = 500, pageCheckMs = 10000} = {}) {
    const deadline = Date.now() + timeoutMs;
    const checkTab = async () => {
      const t = await chrome.tabs.get(tabId).catch(() => null);
      if (!t) throw Error('The Gemini tab was closed while working on the video. Press Retry to try again.');
      const url = t.url || t.pendingUrl || '';
      if (url && !isGeminiUrl(url)) throw Error('Gemini redirected away from the chat (for example to sign in). Sign in to gemini.google.com, then press Retry.');
      return t;
    };
    alive();
    onStatus('Gemini reloaded the page; waiting for it to finish…');
    while (Date.now() < deadline) {
      alive();
      const t = await checkTab();
      if (t.status === 'complete') break;
      await sleep(step);
    }
    if ((await checkTab()).status !== 'complete') throw Error('Gemini reloaded the page and did not finish loading in time. Open the Gemini tab, check that you are signed in, and press Retry.');
    while (Date.now() < deadline) {
      alive();
      await checkTab();
      const state = await withTimeout(Promise.resolve().then(() => run(tabId, pg_reverseState, [], 'MAIN')), pageCheckMs, Error('page check timed out')).catch(e => {
        if (isFrameRemovedError(e) || /page check timed out/i.test(String(e?.message || e))) return null;
        throw e;
      });
      if (state?.editor) return {tab: await checkTab(), state};
      await sleep(step);
    }
    throw Error('Gemini reloaded the page and did not open the chat again in time. Open the Gemini tab, check that you are signed in, and press Retry.');
  }

   
   
   
  const COVER_WAIT = 4000, DELETE_WAIT = 15000;
  const chatIdOf = url => (String(url || '').match(/\/app\/([A-Za-z0-9_-]+)/) || [])[1] || '';
  function reverseCover(tabId, {enabled = true, run = (...a) => exec(...a), base = {}, timeoutMs = COVER_WAIT} = {}) {
    const on = !!enabled && tabId != null;
    let data = {...base}, sent = null, peek = false, open = on, chain = Promise.resolve();
    const send = (op, d) => withTimeout(Promise.resolve().then(() => run(tabId, pg_reverseCover, [op, d], 'MAIN')), timeoutMs, Error('cover timed out')).catch(() => null);
    return {
      update(patch = {}) {
        if (!open) return chain;
        Object.assign(data, patch);
        const snap = {...data};
        return chain = chain.then(async () => {
          const patch = sent ? Object.fromEntries(Object.entries(snap).filter(([key, value]) => value !== sent[key])) : snap;
          let r = await send('show', {...patch, peek});
          if (sent && r?.created) r = await send('show', {...snap, peek});
          sent = r?.ok ? snap : null;
          if (typeof r?.peek === 'boolean') peek = r.peek;
        });
      },
      close() { if (!open) return chain; open = false; return chain = chain.then(() => send('close', {})); },
      get open() { return open; },
      get peek() { return peek; }
    };
  }
   
  function coverInfo(text) {
    const t = String(text || ''), out = {};
    const ready = t.match(/Batch (\d+) ready · (\d+) scenes? so far/i), writing = t.match(/writing scenes · batch (\d+)/i);
    if (ready) Object.assign(out, {stage: 'script', take: Number(ready[1]), scenes: Number(ready[2])});
    else if (writing) Object.assign(out, {stage: 'script', take: Number(writing[1])});
    else if (/fixing|shortening|sending again/i.test(t)) out.stage = 'edit';
    else if (/removing the Gemini chat|^saved\b/i.test(t)) out.stage = 'wrap';
    else if (/reading the video|uploading|watching the video|finishing the transcript|same Gemini chat/i.test(t)) out.stage = 'pre';
    const fixing = t.match(/batch (\d+)/i);
    if (out.stage === 'edit' && fixing) out.take = Number(fixing[1]);
    return out;
  }
  const seriesRows = series => Array.isArray(series?.names) ? series.names.map((name, i) => ({n: i + 1, name: String(name || ''), state: i + 1 < series.part ? 'done' : i + 1 === series.part ? 'running' : 'waiting'})) : null;

   
   
  async function runInner(file, options = {}) {
    const ctx = {cover: null};
    try { return await runCore(file, options, ctx); }
    catch (error) {
       
      if (error && isHostDeniedError(error)) { try { error.message = GEMINI_HOST_MESSAGE; } catch {} error.geminiHost = true; }
       
      if (typeof log === 'function' && !/cancelled/i.test(error?.message || '')) log('Video → Story stopped: ' + String(error?.message || error).slice(0, 400));
      if (ctx.cover?.open && !/cancelled/i.test(error.message || '')) {
        const message = String(error.message || error).slice(0, 1000);
        await ctx.cover.update({step:'Needs attention', error:message, save:'', activity:ctx.recordActivity(message, 'error'), ended:Date.now()});
        if (typeof document !== 'undefined' && !ctx.cover.peek) await sleepMs(1400);
      }
      throw error;
    } finally { ctx.stopPreview?.(); await ctx.cover?.close(); }
  }

   
   
   
  async function runCore(file, {onStatus = () => {}, onRebuilt = null, signal = null, resume = null, characters = 'keep', characterHint = '', language = '', customLanguage = '', story = 'keep', storyHint = '', series = null, hideGemini = true, deleteWait = DELETE_WAIT, sleep = sleepMs, reloadStep = 500} = {}, ctx = {}) {
    const report = onStatus;
    let activity = series?.coverHistory?.activity || [];
    const recordActivity = (text, kind = 'status') => {
      const line = String(text).slice(0, 800);
      const last = activity.at(-1);
      if (line !== last?.text || kind !== last?.kind) {
        activity = [...activity.slice(-39), {id:(last?.id || 0) + 1, at:Date.now(), text:line, kind}];
        if (series?.coverHistory) series.coverHistory.activity = activity;
      }
      return activity;
    };
    ctx.recordActivity = recordActivity;
    const note = text => { if (typeof log === 'function') log('Video → Story: ' + text); recordActivity(text, 'debug'); ctx.cover?.update({activity}); };
    onStatus = text => { report(text); recordActivity(text); ctx.cover?.update({step: text, activity, ...coverInfo(text)}); };
    const preview = studioPreview(file, ctx, series);
    const coverTitle = String(series?.lock?.title || (series?.names?.[0] || file?.name || '').replace(/\.[^.]+$/, '') || '').slice(0, 120);
    const startCover = tabId => {
      ctx.cover = reverseCover(tabId, {enabled: hideGemini, base: {title: coverTitle, part: series?.part, parts: series?.parts,
        stage: resume ? 'script' : 'pre', cards: series?.coverHistory?.cards || [], activity}});
      preview.start();
    };
    const B = globalThis.FacelessBuilder;
    for (const name of ['getGeminiTab', 'waitForTabComplete', 'exec', 'pg_geminiFocusEditor', 'dataUrlToB64'])
      if (typeof globalThis[name] !== 'function') throw Error('The Gemini engine is not loaded on this page.');
    if (!resume) validateVideo(file);
    const opts = normalizeOptions(resume ? {characters: resume.characters, characterHint: resume.characterHint, language: resume.language, customLanguage: resume.customLanguage, story: resume.story, storyHint: resume.storyHint} : {characters, characterHint, language, customLanguage, story, storyHint}, B);
     
    const origin = series && 'origin' in series ? series.origin : (await chrome.tabs.query({active: true, lastFocusedWindow: true}).catch(() => []))[0] || null;
    const alive = () => { if (signal?.aborted) throw Error('Video → Story cancelled.'); if (typeof running !== 'undefined' && running) throw Error('A generation queue is running; wait for it to finish.'); };
    const seconds = resume ? 0 : await videoSeconds(file);
    const wide = resume ? !!resume.wide : await videoWide(file);
    wideRun = wide;
    if (!resume) note('Video of ' + Math.max(1, Math.round(file.size / 1048576)) + ' MB, ' + (seconds ? Math.round(seconds) + ' s' : 'unknown length') + '.');
    if (wide && !resume) note('The video is wide, so the story will be Wide 16:9 (change it under Shape on the project page).');
    if (seconds > MAX_SECONDS) throw Error('The video is ' + Math.round(seconds / 60) + ' minutes long. Use a video of 15 minutes or less.');
     
     
    const fileKey = resume || series ? '' : [file.name, file.size, file.lastModified].join('|');
    const lastRun = resume || series ? null : (await chrome.storage.local.get(RUN_KEY).catch(() => ({})))[RUN_KEY];
    const runId = resume?.runId || series?.runId || (lastRun?.key === fileKey && lastRun.runId) || crypto.randomUUID();
    if (!resume && !series) await chrome.storage.local.set({[RUN_KEY]: {key: fileKey, runId}}).catch(() => {});
    const {analyzer, builder, mixed, seriesLock} = await loadInstructions(runId, opts, series ? {part: series.part, parts: series.parts} : null);
     
    const lockText = series?.lock && seriesLock ? '\n\n' + seriesLock.replace('{{LOCK}}', () => seriesLockText(series.lock)) : '';
    alive();
    let state, tab, cutNote = '', uploadReloads = 0;
    const reloadError = () => Error('Gemini reloaded the page while working on the video. Keep the Gemini tab open and signed in, then press Retry.');
    const waitReload = (timeoutMs = FRAME_RELOAD_WAIT) => waitForGeminiReload(tab.id, {alive, onStatus, run: (...a) => exec(...a), sleep, timeoutMs, step: reloadStep});
    const readPage = async (retries = 1) => {
      for (let attempt = 0; ; attempt++) {
        try { return await exec(tab.id, pg_reverseState, [], 'MAIN'); }
        catch (e) {
          if (!isFrameRemovedError(e)) throw e;
          if (attempt >= retries) throw reloadError();
          ({state} = await waitReload());
          return state;
        }
      }
    };
    const attachFile = async () => {
      const key = '_' + crypto.randomUUID().replace(/-/g, ''), type = file.type || 'video/mp4', count = Math.ceil(file.size / UPLOAD_PART);
      for (let index = 0; index < count; index++) {
        alive();
        const {b64} = dataUrlToB64(await readDataUrl(file.slice(index * UPLOAD_PART, (index + 1) * UPLOAD_PART)));
        const sentPart = await exec(tab.id, pg_reverseUploadPart, [{key, index, base64: b64}], 'MAIN');
         
        if (sentPart?.lost) throw Error('Frame with ID 0 was removed.');
        if (!sentPart?.ok) throw Error('Gemini did not accept the video (' + (sentPart?.error || 'upload failed') + ').');
        if (count > 3) onStatus('Uploading the video… preparing ' + Math.round((index + 1) / count * 100) + '%');
      }
      const attached = await exec(tab.id, pg_reverseAttach, [{key, size: file.size, name: file.name || 'video.mp4', type}], 'MAIN');
      if (attached?.lost) throw Error('Frame with ID 0 was removed.');
      if (!attached?.ok) throw Error('Gemini did not accept the video (' + (attached?.error || 'attach failed') + ').');
    };
    const uploadVideo = async (needAttach = true) => {
      let bare = 0, notice = '';    
      for (const until = Date.now() + uploadWait(file.size); Date.now() < until;) {
        try {
          if (needAttach) { await attachFile(); needAttach = false; }
          await sleep(3000); alive();
          state = await exec(tab.id, pg_reverseState, [], 'MAIN');
          if (state.chipsReady >= 1 && !state.chipsBusy) return state;
          notice = state.notice || notice;
          if (state.chips) bare = 0; else bare = bare || Date.now();
          if (bare && Date.now() - bare > (notice ? 20000 : NO_CHIP_WAIT))
            throw Error('Gemini did not take the video' + (notice ? ': "' + notice + '".' : '.') + (freeGeminiHint(seconds) || ' Check the video in Gemini itself, or try a shorter one.'));
          onStatus('Uploading the video… ' + (state.chipsBusy ? 'processing' : 'waiting'));
        } catch (e) {
          if (!isFrameRemovedError(e)) throw e;
          if (++uploadReloads > 1) throw reloadError();
          ({state} = await waitReload());
          if (state.userCount > 0) throw reloadError();
          if (state.chipsReady >= 1 && !state.chipsBusy) return state;
          needAttach = state.chips === 0;
          onStatus(needAttach ? 'Gemini reloaded; uploading the video again…' : 'Uploading the video… ' + (state.chipsBusy ? 'processing' : 'waiting'));
        }
      }
      throw Error('The video upload did not finish in ' + Math.round(uploadWait(file.size) / 60000) + ' minutes. The internet is slow for this file (' + Math.round(file.size / 1048576) + ' MB). Use a smaller or shorter video.' + freeGeminiHint(seconds));
    };
    if (resume) {
      tab = await chrome.tabs.get(resume.tabId).catch(() => null);
      if (!tab || !/^https:\/\/gemini\.google\.com\//.test(tab.url || '')) throw Error('The Gemini chat of the last run was closed. Start again.');
      startCover(tab.id); ctx.cover.update({step: 'Going on in the same Gemini chat…'});
    } else {
    onStatus('Reading the video…');
    onStatus('Reading the video… finding the camera cuts');
    const cuts = await measureCuts(file, {seconds, signal, onProgress: p => onStatus('Reading the video… finding the camera cuts ' + p + '%')});
    alive();
    cutNote = cutsMessage(cuts, seconds);
    note(cuts ? 'Measured ' + cuts.length + ' camera cuts in ' + Math.round(seconds) + ' s of video.' : 'Camera cuts not measured; Gemini times the shots itself.');
    onStatus('Opening a new chat…');
    tab = await getGeminiTab(0);
    if (series) ({tab, state} = await openSeriesChat(tab, {alive}));
    else {
     
    await chrome.tabs.update(tab.id, {url: geminiAppUrl({url: isGeminiUrl(tab.url) ? tab.url : tab.pendingUrl})});
    await waitForTabComplete(tab.id); await sleep(2500); alive();
    let openReloads = 0, hostReloads = 0;
    for (const until = Date.now() + 60000; Date.now() < until; await sleep(1500)) {
      try {
         
        await assertGeminiTab(tab.id, {alive, sleep, step: reloadStep});
        state = await exec(tab.id, pg_reverseState, [], 'MAIN');
      } catch (e) {
         
        if (isHostDeniedError(e) && !hostReloads++) { await Promise.resolve().then(() => chrome.tabs.reload(tab.id)).catch(() => {}); await waitForTabComplete(tab.id); await sleep(2500); state = null; continue; }
        if (isHostDeniedError(e) || e?.geminiHost) throw geminiHostError();
        if (!isFrameRemovedError(e)) throw e;
        if (++openReloads > 1) throw reloadError();
        ({state} = await waitReload(Math.max(5000, until - Date.now())));
      }
      if (state?.editor) break; alive();
    }
    }
    if (!state?.editor) throw Error('Gemini did not open. Sign in to gemini.google.com in this browser, then try again.');
    startCover(tab.id);
    onStatus('Uploading the video…');
    state = await uploadVideo(true);
    }

    const target = {tabId: tab.id};
    let owned = false;
    const restoreFocus = () => chrome.debugger.sendCommand(target, 'Emulation.setFocusEmulationEnabled', {enabled: true}).catch(() => {});
     
     
    let chatId = resume ? chatIdOf(tab.url) : '', sent = false;
     
     
     
     
    const askOnce = async (text, label, minLength = 0) => {
      alive();
      let before = null, sendReloads = 0, alreadyAccepted = false;
      const baseCount = Number(state?.userCount || 0);
      for (;;) {
        try {
          await exec(tab.id, pg_geminiFocusEditor, [], 'MAIN').catch(() => false);
          await chrome.debugger.sendCommand(target, 'Input.insertText', {text});
          await sleep(1000);
          before = await exec(tab.id, pg_reverseState, [], 'MAIN');
          const probe = text.replace(/\s+/g, ' ').trim().slice(0, 60), typed = before.editorText.replace(/\s+/g, ' ');
          if (!typed.includes(probe)) throw Error('The message could not be typed into Gemini; nothing was sent.');
          if (!(await exec(tab.id, pg_reverseSend, [], 'MAIN'))?.ok) throw Error('Gemini’s send button was not found; nothing was sent.');
          sent = true;
          break;
        } catch (e) {
          if (!isFrameRemovedError(e)) throw e;
          if (++sendReloads > 1) throw reloadError();
          ({state} = await waitReload());
          await restoreFocus();
           
          if (state.userCount > baseCount || state.busy) {
            before = {userCount: baseCount};
            sent = true;
            alreadyAccepted = true;
            break;
          }
           
          if (!resume && !sent && state.chips === 0) {
            if (uploadReloads >= 1) throw reloadError();
            uploadReloads++;
            onStatus('Gemini reloaded; uploading the video again…');
            state = await uploadVideo(true);
          }
        }
      }
      let accepted = alreadyAccepted, waitReloads = 0;
      for (const until = Date.now() + 45000; !accepted && Date.now() < until;) {
        await sleep(1500); alive();
        try {
          await exec(tab.id, pg_reverseDismissReminder, [], 'MAIN');
          state = await exec(tab.id, pg_reverseState, [], 'MAIN');
        } catch (e) {
          if (!isFrameRemovedError(e)) throw e;
          if (++waitReloads > 1) throw reloadError();
          ({state} = await waitReload(Math.max(5000, until - Date.now())));
          await restoreFocus();
        }
        if (state.userCount > before.userCount || state.busy) { accepted = true; break; }
      }
      if (!accepted) throw Error('Gemini did not accept the message.');
      if (!chatId) chatId = chatIdOf((await chrome.tabs.get(tab.id).catch(() => null))?.url);
      const started = Date.now();
      let stable = 0, lastLength = -1;
      for (const until = Date.now() + 15 * 60000; Date.now() < until;) {
        await sleep(4000); alive();
        try {
          await exec(tab.id, pg_reverseDismissReminder, [], 'MAIN');
          state = await exec(tab.id, pg_reverseState, [], 'MAIN');
        } catch (e) {
          if (!isFrameRemovedError(e)) throw e;
          if (++waitReloads > 1) throw reloadError();
          ({state} = await waitReload());
          await restoreFocus();
          if (!chatId) chatId = chatIdOf((await chrome.tabs.get(tab.id).catch(() => null))?.url);
          if (state.userCount === 0 && !state.busy && !state.answered) throw reloadError();
        }
        if (state.answered && !state.busy) { stable = state.text.length === lastLength ? stable + 1 : 0; lastLength = state.text.length; if (stable >= (state.text.length < minLength ? 20 : 1)) return state; }
        onStatus(label + ' · ' + Math.round((Date.now() - started) / 1000) + 's');
      }
      throw Error('Gemini did not finish in time (' + label + ').');
    };
     
     
    const ask = async (text, label, minLength = 0) => {
      let state = await askOnce(text, label, minLength);
      for (let i = 0; i < 2 && geminiFailed(state.text); i++) { onStatus('The AI had an error; sending again…'); await sleep(5000); state = await askOnce(text, label, minLength); }
      return state;
    };

     
    const removeChat = async (text, stopped = false) => {
      onStatus(text);
      const here = chatIdOf((await chrome.tabs.get(tab.id).catch(() => null))?.url), own = chatId || (sent ? here : '');
      let done;
      if (!own) done = {ok: true, none: true};    
      else if (here !== own) done = {ok: false, error: 'the tab shows another chat now'};
      else done = await withTimeout(Promise.resolve().then(() => exec(tab.id, pg_reverseDeleteChat, [], 'MAIN')), deleteWait, Error('it did not close in time')).catch(e => ({ok: false, error: e?.message || String(e)}));
      if (!done?.ok) onStatus((stopped ? 'Stopped. Delete the Gemini chat yourself (' : 'Saved. Delete the Gemini chat yourself if you want it gone (') + (done?.error || 'it did not close') + ').');
      return done || {ok: false};
    };
    try {
      try { await chrome.debugger.attach(target, '1.3'); owned = true; }
      catch (e) { if (!/another debugger|already attached/i.test(String(e?.message || e))) throw e; }
       
       
      await chrome.debugger.sendCommand(target, 'Emulation.setFocusEmulationEnabled', {enabled: true}).catch(() => {});
      let answer, videoLanguage = resume?.videoLanguage || '', record8 = resume?.record8 || [], sourceAnalysis = '';
      if (!resume) {
        answer = await ask(analyzer + cutNote + lockText, 'Gemini is watching the video and writing the record', 400);
        if (answer.text.length < 400) throw Error('Gemini did not analyse the video: ' + answer.text.slice(0, 200) + freeGeminiHint(seconds));
        videoLanguage = detectVideoLanguage(answer.text, B?.LANGUAGES);
        sourceAnalysis = answer.text;
        for (let i = 0; i < 4 && /itutuloy|"tuloy"/i.test(answer.text.slice(-400)); i++) { answer = await ask('tuloy', 'Gemini is finishing the transcript'); sourceAnalysis += '\n' + answer.text; }
        if (series) record8 = recordEight(sourceAnalysis);
        ctx.cover?.update({analysis:sourceAnalysis.slice(0, 15000)});
      }
      const effectiveLanguage = opts.language || videoLanguage || 'Tagalog';
      const batches = resume ? resume.batches.slice() : [];
      const known = () => ({...applySeriesLock(mergeBatches(batches), series?.lock), mixed, language: effectiveLanguage, translateLanguage: opts.language, newStory: opts.story !== 'keep'});
      if (batches.length) preview.draft(known());
      const SERIES_REMINDER = series?.lock ? '\n\nSERIES: follow the SERIES LOCK from my first message. Locked people and places keep their exact card ids and the same names, outfits and voices; make new cards only for people or places that first appear in this clip, starting at the id it gives.' : '';
      let n = resume ? resume.n : 1;
      try {
      for (; n <= MAX_BATCHES; n++) {
         
        answer = resume && n === resume.n ? await readPage() : await ask(n === 1 ? builder + SERIES_REMINDER + '\n' + AUTOMATION : NEXT, 'Gemini is writing scenes · batch ' + n);
        const check = b => b ? [...sceneProblems(b, known(), B), ...promptWarnings(b, known())] : ['the reply was not one valid json block'];
        const parse = a => withLockedCards(parseBatch(a), series?.lock);
        let batch = parse(answer), problems = check(batch);
        for (let r = 0; r < REPAIRS && problems.length; r++) {
          onStatus('Fixing ' + problems.length + ' scene(s) in batch ' + n + '…');
          const repairNote = opts.story !== 'keep'
            ? 'keep your new story and its new lines' + (opts.language ? ' in natural ' + opts.language : '') + ' (never reuse a line of the original video); shorten any line that exceeded its shot budget; keep the 0xFlow format'
            : opts.language
            ? 'keep every spoken line translated into natural ' + opts.language + '; shorten any line that exceeded its shot budget without splitting it into extra lines; keep the 0xFlow format'
            : 'keep every spoken word verbatim, keep the 0xFlow format';
          answer = await ask('0xFlow rejected parts of your last batch:\n- ' + problems.join('\n- ') + '\nFix exactly these problems (' + repairNote + ') and re-send the WHOLE batch as ONE fenced json block in the same shape.', 'Gemini is fixing batch ' + n);
          batch = parse(answer); problems = check(batch);
        }
        if (problems.length) console.warn('Video → Story batch ' + n + ' kept with:', problems);
        problems = batch ? sceneProblems(batch, known(), B) : ['the reply was not one valid json block'];    
         
        if (batch && problems.length && problems.every(isBudgetProblem)) {
          const fit = await fitBudget(batch, known(), B, {ask: (text, label) => ask(text, label), say: onStatus, note});
          batch = fit.batch; problems = sceneProblems(batch, known(), B);
          if (problems.length) throw Error('Gemini could not fix batch ' + n + ': ' + (fit.failed.length ? fit.failed.join(', ') + ' had too many words and could not be split into scenes that pass the checks' : problems.slice(0, 3).join(' · ')) + '. The Gemini chat stays open so you can check it.');
        }
        if (problems.length) throw Error('Gemini could not fix batch ' + n + ': ' + problems.slice(0, 3).map(p => p.replace(/ \((?:SHOT \d+ \[|it is \d+ s and holds)[^]*$/, '')).join(' · ') + '. The Gemini chat stays open so you can check it.');
        batches.push(batch);
        const current = known();
        preview.draft(current);
        onStatus('Batch ' + n + ' ready · ' + current.scenes.length + ' scenes so far');
        if (batch.done) break;
        if (n === MAX_BATCHES) throw Error('Gemini kept sending batches without finishing.');
      }
      } catch (e) {
        if (!/cancelled/i.test(e.message || '')) e.resume = {tabId: tab.id, batches: batches.slice(), n, wide, runId, characters: opts.characters, characterHint: opts.characterHint, language: opts.customLanguage ? 'Custom' : opts.language, customLanguage: opts.customLanguage, story: opts.story, storyHint: opts.storyHint, videoLanguage, ...(series ? {record8} : {})};
        throw e;
      }
      if (!series) await chrome.storage.local.remove(RUN_KEY).catch(() => {});    
      const records = buildRecords(known(), B);
       
      if (series) Object.defineProperty(records, 'seriesResult', {value: {merged: known(), record8}});
      if (onRebuilt) {
        await ctx.cover?.update({save:'saving', stage:'wrap', step:'Saving your story…'});
        await onRebuilt(records);
        preview.saved();
        await ctx.cover?.update({save:'saved', step:series?.keepTab?'Clip saved':'Your story is ready'});
      }
      await removeChat(onRebuilt ? 'Video → Story saved; removing the Gemini chat…' : 'Video → Story rebuilt; removing the Gemini chat…');
      if (onRebuilt && !series?.keepTab && ctx.cover?.open && !ctx.cover.peek && typeof document !== 'undefined') await sleepMs(850);
      await ctx.cover?.close();
       
      if (!series?.keepTab) await returnToTab(origin, tab.id);
      return records;
    } catch (e) {
       
      if (/cancelled/i.test(e?.message || '')) {
        const gone = await removeChat('Stopped; removing the Gemini chat…', true);
        if (!gone.ok) e.message += ' Delete the Gemini chat yourself (' + (gone.error || 'it did not close') + ').';
        await ctx.cover?.close(); await returnToTab(origin, tab.id);
      }
      throw e;
    } finally {
      await chrome.debugger.sendCommand(target, 'Emulation.setFocusEmulationEnabled', {enabled: false}).catch(() => {});
      if (owned) { try { await chrome.debugger.detach(target); } catch {} }
    }
  }

   
   
   
  async function run(file, options) {
    const keepAlive = on => { try { if (typeof mobileRunKeepAlive === 'function') mobileRunKeepAlive(on); } catch {} };
    keepAlive(true);
    try { return await runInner(file, options); }
    finally { keepAlive(false); }
  }

   
   
   
   
  async function runSeries(files, {onStatus = () => {}, onPart = null, onBoundary = async () => {}, previousRecords = [], signal = null, resume = null, uuid = () => crypto.randomUUID(), runPart = run, hideGemini = true, ...options} = {}) {
    const list = validateSeries(files);
    if (resume && list.length !== resume.clips) throw Error('Pick the same ' + resume.clips + ' clips again, in the same order, then press Retry.');
    const state = resume ? {...resume, inChat: resume.inChat || null}
      : {id: uuid(), runId: uuid(), batchId: uuid(), clips: list.length, names: list.map(f => String(f.name || '')), done: 0, partCount: 0, title: '', lock: null, options: normalizeOptions(options), inChat: null};
     
    const origin = typeof chrome !== 'undefined' && chrome.tabs?.query ? (await chrome.tabs.query({active: true, lastFocusedWindow: true}).catch(() => []))[0] || null : null;
    const coverHistory = {cards: [], offset: 0};
    if (hideGemini) {
      for (const {id, project, reverseSources} of previousRecords) {
        const scenes = project.scenes.map(scene => ({...scene, source:reverseSources?.[scene.id]}));
        const rows = studioRows({...project, scenes:scenes.slice(-2)}, coverHistory.offset + Math.max(0, scenes.length - 2), id, new Map(), 'complete');
        coverHistory.cards = [...coverHistory.cards, ...rows].slice(-2);
        coverHistory.offset += scenes.length;
      }
    }
    for (let k = state.done + 1; k <= state.clips; k++) {
      if (signal?.aborted) {
        const tab = typeof chrome !== 'undefined' && chrome.tabs?.query ? (await chrome.tabs.query({active: true, lastFocusedWindow: true}).catch(() => []))[0] : null;
        if (tab && isGeminiUrl(tab.url)) await returnToTab(origin, tab.id);
        throw Object.assign(Error('Video → Story cancelled.'), {seriesResume: {...state, failedPart: k}});
      }
      const onRebuilt = async records => {
        const result = records.seriesResult || {merged: null, record8: []};
        const lock = mergeSeriesLock(state.lock, result.merged || {}, result.record8);
        const title = state.title || lock.title || 'Video rebuild';
        records.forEach((r, j) => {
          const n = state.partCount + j + 1;
          Object.assign(r, {reverseBatchId: state.batchId, reversePart: n, reverseParts: n, reverseSeries: {id: state.id, clip: k, clips: state.clips}});
          r.project = {...r.project, title: title + ' · Part ' + n};
        });
        const next = {...state, lock, title, partCount: state.partCount + records.length, done: k, inChat: null};
        await onPart?.(records, next);
        Object.assign(state, next);
      };
      try {
        const records = await runPart(list[k - 1], {...state.options, hideGemini, signal, onRebuilt: onPart && onRebuilt, onStatus: text => onStatus('Part ' + k + ' of ' + state.clips + ' · ' + text),
          resume: state.inChat?.part === k ? state.inChat : null, series: {part: k, parts: state.clips, runId: state.runId, lock: state.lock, names: state.names, origin, keepTab: k < state.clips, coverHistory}});
        if (state.done < k) await onRebuilt(records);
      } catch (e) {
        e.seriesResume = {...state, inChat: e.resume && !/cancelled/i.test(e.message || '') ? {...e.resume, part: k} : null, failedPart: k};
        if (k > 1 && !/^Part \d+ of/.test(e.message || '')) e.message = 'Part ' + k + ' of ' + state.clips + ': ' + e.message + (k === 2 ? ' Part 1 is saved.' : ' Parts 1–' + (k - 1) + ' are saved.');
        throw e;
      }
      await onBoundary({...state});
    }
    return {...state};
  }

  const api = {shotBudgetDetails, sceneBudgetDetails, frameSignature, frameDifference, cutsFromFrames, cutsMessage, measureCuts, FILES, AUTOMATION, MAX_BYTES, MAX_SECONDS, PART_MAX, REVERSE_HINT_MAX, REVERSE_STORY_HINT_MAX, REVERSE_LANGUAGE_MAX, sanitizeCharacterHint, sanitizeStoryHint, sanitizeLanguageName, normalizeOptions, languageLabelFor, detectVideoLanguage, looseJson, parseBatch, geminiFailed, setupFor, sceneProblems, promptWarnings, sourceSeconds, longestFor, englishOnly, polishScene, mergeBatches, buildRecords, validateVideo,
    pg_reverseState, pg_reverseDeleteChat, loadInstructions, returnToTab, pg_reverseUploadPart, uploadWait, freeGeminiHint, UPLOAD_PART, pg_reverseAttach, pg_reverseDismissReminder, pg_reverseSend, run, captureStudioFrames,
    SERIES_MIN, SERIES_MAX, SERIES_LOCK_MAX, naturalCompare, sortClips, moveClip, validateSeries, recordEight, buildSeriesLock, mergeSeriesLock,
    seriesLockText, applySeriesLock, withLockedCards, fitBudget, splitScene, patchSceneLines, parseShots, chunkLine, isBudgetProblem, runSeries, videoSeconds, openSeriesChat, geminiAppUrl, SERIES_CHAT_WAIT, isFrameRemovedError, waitForGeminiReload, FRAME_RELOAD_WAIT, isHostDeniedError, assertGeminiTab, GEMINI_HOST_MESSAGE, pg_reverseCover, reverseCover, seriesRows, runInner, COVER_WAIT, DELETE_WAIT, coverInfo, chatIdOf};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else globalThis.VideoReverse = api;
})();
