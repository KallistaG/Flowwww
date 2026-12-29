 
 
 
 
 
(function (g) {
  'use strict';
   
   
  const SKILL_VERSION = '2026.11.29.1+8b42e22';
   
  const SKILL_DIR = '$HOME/workspace/custom-skills/oxflow-autodub';
  const JOBS_DIR = '$HOME/workspace/dubme';
  const MARKER = 'DUBME-STATUS';
  const STATES = ['installing', 'analyzing', 'voicing', 'rendering', 'done', 'error'];
  const MAX_FIT_ROUNDS = 3;

   
   
  const LANGUAGES = Object.freeze([
    ['tl', 'Tagalog'], ['en', 'English'], ['ar', 'Arabic'], ['bn', 'Bengali'], ['zh', 'Chinese'], ['nl', 'Dutch'],
    ['fr', 'French'], ['de', 'German'], ['he', 'Hebrew'], ['hi', 'Hindi'], ['id', 'Indonesian'], ['it', 'Italian'],
    ['ja', 'Japanese'], ['kn', 'Kannada'], ['ko', 'Korean'], ['ms', 'Malay'], ['mr', 'Marathi'], ['pl', 'Polish'],
    ['pt', 'Portuguese'], ['es', 'Spanish'], ['ta', 'Tamil'], ['te', 'Telugu'], ['th', 'Thai'], ['tr', 'Turkish'],
    ['vi', 'Vietnamese'],
  ].map(([code, name]) => Object.freeze({code, name})));
   
  const NEEDS_FONT = new Set(['ar', 'bn', 'zh', 'he', 'hi', 'ja', 'kn', 'ko', 'mr', 'ta', 'te', 'th']);

  function findLanguage(value) {
    const key = String(value == null ? '' : value).trim().toLowerCase();
    if (!key) return null;
    return LANGUAGES.find(l => l.code === key || l.name.toLowerCase() === key) ||
      (key === 'filipino' || key === 'fil' ? LANGUAGES[0] : null);
  }

   
  function safeJobId(jobId) {
    const id = String(jobId == null ? '' : jobId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
    if (!id) throw Error('DUBME: a job id is required');
    return id;
  }
   
  function safeStem(videoName) {
    const base = String(videoName == null ? '' : videoName).split(/[\\/]/).pop().replace(/\.[A-Za-z0-9]{1,5}$/, '');
    const stem = base.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '').slice(0, 60);
    return stem || 'video';
  }
  function videoExt(videoName) {
    const m = /\.(mp4|mov|webm|m4v|mkv)$/i.exec(String(videoName || ''));
    return m ? m[1].toLowerCase() : 'mp4';
  }
   
  const quoted = s => String(s == null ? '' : s).replace(/[\r\n\t"'`$\\]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, 120);

  function outputNames(jobId, videoName) {
    const stem = `${safeStem(videoName)}-${safeJobId(jobId)}`;
    return {stem, input: `${stem}.${videoExt(videoName)}`, hq: `${stem}-dub.mp4`, light: `${stem}-dub-light.mp4`,
      report: `${stem}-dub-report.json`};
  }

  function statusExample(job, state, extra) {
    return `${MARKER}: ${JSON.stringify(Object.assign({job, state}, extra))}`;
  }

  function jobMessage({jobId, language, videoName, skillZipName = 'oxflow-autodub.zip'} = {}) {
    const job = safeJobId(jobId);
    const lang = findLanguage(language);
    if (!lang) throw Error(`DUBME: unsupported language ${language}`);
    const names = outputNames(job, videoName);
    const zip = quoted(skillZipName) || 'oxflow-autodub.zip';
    const dir = `${JOBS_DIR}/${job}`;
    const fontStep = NEEDS_FONT.has(lang.code)
      ? `   ${lang.name} needs a font with its own letters: run \`fc-list :lang=${lang.code} family\`, pick one installed family whose name uses only letters, digits, spaces, dots, brackets or hyphens, and add \`--font "<that family>"\`. If none is installed, use \`--font "Noto Sans"\` when \`fc-list | grep -i "Noto Sans"\` finds it.\n`
      : '';
    const cmd = `python3 scripts/autodub.py --video "${dir}/${names.input}" --lang "${lang.name}" --lines "${dir}/lines.json" --engine muse --voices "${dir}/muse-voices.json" --out-dir "${dir}/out"`;
    return [
      `0xFlow DUBME job ${job}`,
      '',
      `You are running an automated dubbing job for a 0xFlow member. The member is NOT reading this chat and cannot answer questions, so never ask anything: make the sensible choice yourself and keep going until the job is done or truly impossible. The member already approved everything this job needs: watching the video, writing the lines, generating all voices with your built-in text-to-speech, and rendering the final videos. There is no voice-sample step and no review pause.`,
      '',
      `Attached: the skill package "${zip}" and the member's video "${quoted(videoName) || names.input}". Target language: ${lang.name} (code ${lang.code}).`,
      '',
      'Rules:',
      `- Use ONLY the oxflow-autodub skill from the attached ZIP for this job. Ignore any other installed skills, memories or notes, and do not use other tools to dub.`,
      `- Do not browse the web, send messages to anyone, buy anything, or upload files anywhere. Only reply in this chat.`,
      `- Work only inside ${SKILL_DIR} and ${dir}. Never print or save keys or tokens.`,
      `- End EVERY reply (including progress replies) with exactly one status line as the very last line, plain text, not in a code block:`,
      `  ${statusExample(job, '<state>', {step: '<short text>', lines: 0, changed: [], files: [], error: ''})}`,
      `  state is one of: ${STATES.join(', ')}. "lines" = number of dialogue lines, "changed" = numbers of lines you shortened, "files" = exact attachment names on "done", "error" = one plain sentence for the member on "error".`,
      '',
      'Steps:',
      `1. Install or upgrade the skill. Compare \`cat ${SKILL_DIR}/VERSION\` with "${SKILL_VERSION}". Only if it is missing or different: delete ${SKILL_DIR}, unzip the attached "${zip}" to a temporary folder, copy its \`oxflow-autodub\` folder to ${SKILL_DIR}, then run \`python3 -m unittest\` inside ${SKILL_DIR} once; it must end with OK (if it does not, stop with state "error"). If the VERSION already matches, skip this step and the tests.`,
      `   Status: ${statusExample(job, 'installing', {step: 'Installing the dubbing skill'})}`,
      `2. Make the job folder ${dir} and copy the attached video there as "${names.input}". Get its size and length with \`ffprobe -v error -select_streams v:0 -show_entries stream=width,height:format=duration -of json "${dir}/${names.input}"\` (if the video plays rotated, use the upright size for boxes).`,
      `3. Watch and listen to the whole video and write ${dir}/lines.json in the skill's schema (read ${SKILL_DIR}/SKILL.md, sections "Gemini (on a PC)" step 3 and "Running inside Muse" step 1):`,
      `   - top level: {"language": "${lang.name}", "lines": [...]} with "language" exactly "${lang.name}".`,
      `   - one entry per spoken line, in time order, no overlaps, all times inside the video: "start", "end" (seconds), "speaker" (a short name, the same for the same person every time), "gender" ("female", "male", or "neutral" only if truly unclear), "source" (what was said, in the original language), "translation" (natural ${lang.name}, no braces or backslashes), "box".`,
      `   - "box": null if there is no burned-in caption for that line; otherwise [x, y, width, height] in whole pixels of the displayed frame covering only the old caption text, never a logo or watermark.`,
      `   - keep each translation about as short as the original speech so it fits its time slot; correct grammar, same meaning.`,
      `   Status: ${statusExample(job, 'analyzing', {step: 'Writing the dub lines'})}`,
      `4. In ${SKILL_DIR}, run the voices and the render in one go (no --voice-samples, no --dry-run):`,
      `   ${cmd} --reviewed --allow-muse`,
      fontStep + `   Use a new cast file per job (the path above). Status while it runs: ${statusExample(job, 'voicing', {step: 'Generating voices'})} and then "rendering".`,
      `5. If the command says lines need shorter translations: open the fit-report.json it names, shorten ONLY the lines listed under "unfitted" (keep the meaning and correct ${lang.name} grammar), and run the same command again; unchanged voices are reused. At most ${MAX_FIT_ROUNDS} rounds. Remember which line numbers you shortened for "changed". If it still does not fit after ${MAX_FIT_ROUNDS} rounds, stop with state "error".`,
      `6. For any other failure, read the message, fix what is clearly yours to fix (a path, a typo in lines.json, a missing font) and retry once; otherwise stop with state "error" and a plain sentence.`,
      `7. When it succeeds, attach these three files from ${dir}/out to your final reply, with exactly these names: "${names.hq}", "${names.light}", "${names.report}". Give a two-line summary (number of lines, voices used), then the status line with your real numbers, for example:`,
      `   ${statusExample(job, 'done', {step: 'Finished', lines: 12, changed: [3, 7], files: [names.hq, names.light, names.report], error: ''})}`,
      '',
      `Start now with step 1.`,
    ].join('\n');
  }

  function nudgeMessage(state) {
    const info = state && typeof state === 'object' ? state : {state};
    const job = info.job ? safeJobId(info.job) : '';
    const where = STATES.includes(info.state) && info.state !== 'done' && info.state !== 'error'
      ? ` You were at "${info.state}"${info.step ? ` (${quoted(info.step)})` : ''}.` : '';
    return [
      `0xFlow DUBME${job ? ` job ${job}` : ''}: please continue without asking anything.${where}`,
      `The member is not reading this chat and has already approved the lines, all voices and the full render. Make the sensible choice yourself, follow the steps of the first message, and finish the dub with the oxflow-autodub skill.`,
      `If the job really cannot be finished, stop and explain why in one plain sentence.`,
      `End your reply with the status line: ${statusExample(job || '<id>', '<state>', {step: '<short text>', lines: 0, changed: [], files: [], error: ''})}`,
    ].join('\n');
  }

   
  const EMPTY = () => ({state: 'working', step: '', lines: null, changed: [], files: [], error: '', job: ''});

   
  function objectAt(text, start) {
    let depth = 0, quote = '', escaped = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (quote) {
        if (escaped) escaped = false;
        else if (c === '\\') escaped = true;
        else if (c === quote) quote = '';
        continue;
      }
      if (c === '"') quote = c;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) return text.slice(start, i + 1);
    }
    return null;
  }

   
  function repairJson(raw) {
    return raw.replace(/[“”„″]/g, '"').replace(/[‘’]/g, "'")
      .replace(/\\_/g, '_').replace(/\\\*/g, '*').replace(/,\s*([}\]])/g, '$1');
  }
  function tryParse(raw) {
    for (const candidate of [raw, repairJson(raw)]) {
      try { const v = JSON.parse(candidate); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch {   }
    }
    return null;
  }
   
  function looseFields(raw) {
    const text = repairJson(raw), out = {};
    for (const key of ['job', 'state', 'step', 'error']) {
      const m = new RegExp(`["']?${key}["']?\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'i').exec(text) ||
        new RegExp(`["']?${key}["']?\\s*:\\s*'([^']*)'`, 'i').exec(text);
      if (m) out[key] = m[1].replace(/\\(.)/g, '$1');
    }
    const lines = /["']?lines["']?\s*:\s*(\d+)/i.exec(text);
    if (lines) out.lines = Number(lines[1]);
    for (const key of ['changed', 'files']) {
      const m = new RegExp(`["']?${key}["']?\\s*:\\s*\\[([^\\]]*)\\]`, 'i').exec(text);
      if (m) out[key] = (m[1].match(/"(?:[^"\\]|\\.)*"|'[^']*'|-?\d+(?:\.\d+)?/g) || [])
        .map(v => /^["']/.test(v) ? v.slice(1, -1) : Number(v));
    }
    return Object.keys(out).length ? out : null;
  }

  const text300 = v => typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  function normalize(found) {
    const r = EMPTY();
    const state = String(found.state || '').trim().toLowerCase();
    r.state = STATES.includes(state) ? state : 'working';
    r.step = text300(found.step).slice(0, 120);
    r.job = String(found.job == null ? '' : found.job).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
    const n = Number(found.lines);
    r.lines = found.lines !== '' && found.lines != null && Number.isInteger(n) && n >= 0 ? n : null;
     
    r.changed = (Array.isArray(found.changed) ? found.changed : []).map(v => {
      if (typeof v === 'number' || (typeof v === 'string' && /^\s*\d+\s*$/.test(v))) {
        const n = Number(v);
        return Number.isInteger(n) && n > 0 ? n : null;
      }
      return text300(v).slice(0, 80) || null;
    }).filter(v => v !== null).slice(0, 500);
     
    r.files = [...new Set((Array.isArray(found.files) ? found.files : [])
      .map(f => String(f == null ? '' : f).replace(/[`*]/g, '').trim().split(/[\\/]/).pop())
      .filter(f => f && f.length <= 200))].slice(0, 10);
    r.error = text300(found.error);
    if (r.state === 'error' && !r.error) r.error = 'Muse could not finish the dub.';
    if (r.state !== 'error') r.error = '';
    return r;
  }

   
   
  function parseReply(text, opts = {}) {
    const source = String(text == null ? '' : text);
    const wanted = opts.jobId ? String(opts.jobId).replace(/[^A-Za-z0-9_-]/g, '') : '';
    const re = /DUBME[\s\\_-]*STATUS\W{0,6}?\s*[:=]?/gi;    
    const hits = [];
    for (let m; (m = re.exec(source));) hits.push(m.index + m[0].length);
    for (let h = hits.length - 1; h >= 0; h--) {
      const brace = source.indexOf('{', hits[h]);
      if (brace < 0 || brace - hits[h] > 12) continue;
      const raw = objectAt(source, brace) || source.slice(brace, source.indexOf('\n', brace) >= 0 ? source.indexOf('\n', brace) : undefined);
      const found = tryParse(raw) || looseFields(raw);
      if (!found) continue;
      const status = normalize(found);
      if (/^<.*>$/.test(String(found.state || '').trim())) continue;    
      if (wanted && status.job && status.job !== wanted) continue;
      return status;
    }
    return EMPTY();
  }

  g.OxDubmePrompt = Object.freeze({SKILL_VERSION, LANGUAGES, MARKER, STATES: Object.freeze([...STATES]),
    findLanguage, outputNames, jobMessage, nudgeMessage, parseReply});
})(typeof globalThis !== 'undefined' ? globalThis : this);
