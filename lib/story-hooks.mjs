export const HOOK_TYPES = {
  question: 'Shock question',
  flashforward: 'Flash-forward',
  statement: 'Bold statement',
};
export const HOOK_IDS = ['A', 'B'];
export const MAX_HOOK_PROMPT = 1600;

function beat(scene) {
  return [scene?.title, scene?.action, scene?.speech].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
    || String(scene?.videoPrompt || '').replace(/\s+/g, ' ').trim();
}

export function hookDraft(type, scenes, title) {
  const opening = beat(scenes[0]).slice(0, 260) || String(title || 'this story').slice(0, 160);
  if (type === 'flashforward') {
    const stakes = /\b(?:reveal|truth|betray\w*|confront\w*|secret|confess\w*|rescue\w*|explode\w*|takot|lihim|sikreto|totoo|umamin|sumigaw)\b/gi;
    const later = scenes.slice(1).map(scene => beat(scene)).filter(Boolean);
    const score = text => (text.match(stakes) || []).length;
    const dramatic = later.reduce((best, next) => score(next) >= score(best) ? next : best, '');
    if (dramatic) return 'Open with a two-second glimpse of this later moment: '+dramatic.slice(0, 320)+
      '. Show the reaction or action without revealing the outcome, then cut back to the original opening.';
  }
  if (type === 'question') return 'Open with “What if that was you?” in the story’s language, over the first decisive action: '+opening+
    '. Continue the original opening before giving the answer.';
  return 'Open with the bold line “This changes everything” in the story’s language. Immediately show what makes that true: '+opening+
    '. Continue the original opening from there.';
}

export function validateHook(hook) {
  if (!HOOK_IDS.includes(hook?.id) || !Object.hasOwn(HOOK_TYPES, hook?.type)) throw Error('Choose a valid hook.');
  const text = typeof hook.text === 'string' ? hook.text.trim() : '';
  if (!text || text.length > MAX_HOOK_PROMPT) throw Error('Enter a hook prompt up to '+MAX_HOOK_PROMPT+' characters.');
  if (typeof hook.requestId !== 'string' || !/^[a-z0-9-]{10,80}$/i.test(hook.requestId)) throw Error('Invalid hook request.');
  return {id:hook.id,type:hook.type,text,requestId:hook.requestId};
}

export function withHookOpening(prompt, hook) {
  return prompt+'\n\nHOOK LAB — change only the first two seconds of this scene:\n'+hook.text+
    '\nUse the same cast, references, style, language and scene duration. Keep the original scene’s essential action and ending so it still leads into the next scene.';
}

export function hookNarration(narration, originalDuration, hookDuration) {
  if (!narration || originalDuration === hookDuration) return narration;
  const slices = [];
  for (const slice of narration.slices) {
    const end = slice.at + slice.length;
    if (slice.at < originalDuration) {
      const length = Math.min(end, originalDuration, hookDuration) - slice.at;
      if (length > 0) slices.push({...slice,length});
    }
    if (end > originalDuration) {
      const start = Math.max(slice.at, originalDuration);
      slices.push({at:start+hookDuration-originalDuration,from:slice.from+start-slice.at,length:end-start});
    }
  }
  return {...narration,slices};
}
