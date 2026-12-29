 
 
 
 
(() => {
  'use strict';
  const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" ${extra}>${d}</svg>`;
  let sparkId = 0;
  const ICON = {
    image: svg('<path fill="currentColor" d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9v-2H5V5h14v9h2V5a2 2 0 0 0-2-2Zm-4.5 9-3 3.9-2.1-2.6L6.5 17h8.6l-.1-.1V12.5ZM8.5 10A1.5 1.5 0 1 0 8.5 7a1.5 1.5 0 0 0 0 3Zm11.5 7v-2h-2v2h-2v2h2v2h2v-2h2v-2h-2Z"/>'),
    video: svg('<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 6.5h10.5a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 16V8A1.5 1.5 0 0 1 4 6.5Zm12 4 5-3v9l-5-3"/>'),
    chevron: svg('<path fill="currentColor" d="M7.4 9.3 12 13.9l4.6-4.6L18 10.7l-6 6-6-6z"/>', 'class="fbar-chev" width="18" height="18"'),
    get spark() { const id = `fbarSpark${++sparkId}`; return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c5a6ff"/><stop offset=".55" stop-color="#b497fa"/><stop offset="1" stop-color="#91e5e1"/></linearGradient></defs><path fill="url(#' + id + ')" d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10Z"/></svg>'; },
    tune: svg('<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4M4 12h3M11 12h9"/>', 'width="22" height="22"'),
    check: svg('<path fill="currentColor" d="m9.5 16.2-4.2-4.2-1.4 1.4 5.6 5.6 12-12-1.4-1.4z"/>', 'width="18" height="18"'),
  };
  const shapeIcon = ratio => {
    const [w, h] = String(ratio || '9:16').split(':').map(Number);
    const s = 14 / Math.max(w || 1, h || 1), rw = Math.max(3, (w || 1) * s), rh = Math.max(3, (h || 1) * s);
    return `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><rect x="${(10 - rw / 2).toFixed(1)}" y="${(10 - rh / 2).toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;
  };

  const CSS = `
.fbar{display:flex;flex-wrap:wrap;align-items:center;gap:3px 1px;padding:5px 6px;border:1px solid #b798ff1f;border-radius:12px;background:#ffffff05;color:#eef2f7;font-family:inherit;font-size:13px;box-shadow:inset 0 1px #ffffff08;line-height:1;margin:8px 0 2px;user-select:none}
.fbar[hidden]{display:none!important}
.fbar[aria-disabled="true"]{opacity:.55;pointer-events:none}
.fbar button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:6px;color:inherit;font:inherit;border-radius:999px;-webkit-tap-highlight-color:transparent}
.fbar button:focus-visible{outline:2px solid #b497fa;outline-offset:1px}
.fbar .fbar-kinds{display:inline-flex;gap:2px;margin-right:2px}
.fbar svg{width:17px;height:17px;flex:none}.fbar .fbar-chev{width:15px;height:15px}
.fbar .fbar-kind{width:30px;height:30px;justify-content:center;color:#94a0b2;border:1px solid transparent}
.fbar .fbar-kind:hover{background:#ffffff0d;color:#eef2f7}
.fbar .fbar-kind[aria-pressed="true"]{border-color:#b28af266;background:linear-gradient(110deg,#c5a6ff38,#91e5e124);color:#fff;box-shadow:0 0 14px #b28bff26}
.fbar .fbar-chip{height:30px;gap:4px;border:1px solid transparent;padding:0 4px 0 7px;white-space:nowrap}
.fbar .fbar-chip:hover{background:#ffffff0d}.fbar .fbar-chip[aria-expanded="true"]{background:#b28aff1a;border-color:#b28af244}
.fbar .fbar-chip.is-model{font-weight:600}
.fbar .fbar-chip .fbar-chev{color:#94a0b2;margin-left:-2px}
.fbar .fbar-chip.is-static{cursor:default;color:#c9c2da}.fbar .fbar-chip.is-static:hover{background:none}
.fbar .fbar-step{display:inline-flex;align-items:center;height:30px;padding:0 2px;border-radius:999px;background:#ffffff08;border:1px solid #b798ff1f}
.fbar .fbar-step button{width:24px;height:24px;justify-content:center;color:#c9c2da;font-size:16px}
.fbar .fbar-step button:hover{background:#b28aff26;color:#fff}
.fbar .fbar-step button[disabled]{opacity:.35;pointer-events:none}
.fbar .fbar-step output{min-width:16px;text-align:center;font-size:13px;font-weight:600;color:#fff}
.fbar .fbar-spacer{flex:1 1 0;min-width:4px}
.fbar .fbar-tune{width:30px;height:30px;justify-content:center;color:#c9c2da}
.fbar .fbar-tune:hover{background:#b28aff1a;color:#fff}
.fbar-menu{position:fixed;z-index:2147483000;min-width:170px;max-width:280px;max-height:min(420px,70vh);overflow:auto;padding:6px;border:1px solid #b28af240;border-radius:12px;background:#15121f;color:#eef2f7;box-shadow:0 14px 34px #000c,0 0 18px #b28bff1a;font-family:Inter,Segoe UI,Arial,sans-serif;font-size:13px}
.fbar-menu svg{width:16px;height:16px;flex:none}
.fbar-menu button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;padding:6px 10px;border-radius:10px;cursor:pointer}
.fbar-menu button:hover,.fbar-menu button:focus-visible{background:#ffffff0d}
.fbar-menu button[aria-checked="true"]{background:linear-gradient(110deg,#c5a6ff2e,#91e5e11a);color:#fff}
.fbar-menu .fbar-mi-label{flex:1}
.fbar-menu .fbar-mi-sub{display:block;margin-top:2px;color:#94a0b2;font-size:11px}
.fbar-menu .fbar-mi-check{width:18px;color:#c5a6ff}
`;
  const injectCss = () => { if (document.getElementById('fbarCss')) return; const s = document.createElement('style'); s.id = 'fbarCss'; s.textContent = CSS; document.head.append(s); };

  let openMenu = null;
  const closeMenu = () => { if (!openMenu) return; openMenu.anchor.setAttribute('aria-expanded', 'false'); openMenu.el.remove(); const a = openMenu.anchor; openMenu = null; return a; };
  document.addEventListener('pointerdown', e => { if (openMenu && !openMenu.el.contains(e.target) && !openMenu.anchor.contains(e.target)) closeMenu(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && openMenu) { const a = closeMenu(); a?.focus(); } }, true);
  window.addEventListener('resize', () => closeMenu());

  function showMenu(anchor, chip, rerender) {
    if (openMenu?.anchor === anchor) { closeMenu(); return; }
    closeMenu();
    const el = document.createElement('div'); el.className = 'fbar-menu'; el.setAttribute('role', 'menu');
    const current = String(chip.value());
    for (const opt of chip.options()) {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitemradio');
      const on = String(opt.value) === current; b.setAttribute('aria-checked', String(on));
      b.innerHTML = `${opt.icon || ''}<span class="fbar-mi-label"></span><span class="fbar-mi-check">${on ? ICON.check : ''}</span>`;
      const label = b.querySelector('.fbar-mi-label'); label.textContent = opt.label;
      if (opt.sub) { const sub = document.createElement('span'); sub.className = 'fbar-mi-sub'; sub.textContent = opt.sub; label.append(sub); }
      b.addEventListener('click', () => { closeMenu(); Promise.resolve(chip.pick(opt.value)).catch(err => console.warn('Flow bar:', err)).finally(rerender); anchor.focus(); });
      el.append(b);
    }
    document.body.append(el);
    const r = anchor.getBoundingClientRect(), mh = el.offsetHeight, mw = el.offsetWidth;
    const below = window.innerHeight - r.bottom >= mh + 8 || r.top < mh + 8;
    el.style.top = `${below ? r.bottom + 6 : r.top - mh - 6}px`;
    el.style.left = `${Math.max(6, Math.min(r.left, window.innerWidth - mw - 6))}px`;
    anchor.setAttribute('aria-expanded', 'true'); openMenu = { el, anchor };
    (el.querySelector('[aria-checked="true"]') || el.querySelector('button'))?.focus();
  }

   
  function create(spec) {
    injectCss();
    const root = document.createElement('div'); root.className = 'fbar'; root.setAttribute('role', 'group'); root.setAttribute('aria-label', spec.label || 'Flow settings');
    let sig = '';
    const render = () => {
      const keep = openMenu && root.contains(openMenu.anchor) ? openMenu.anchor.dataset.key : '';
      if (keep) closeMenu();
      root.textContent = '';
      root.setAttribute('aria-disabled', String(!!spec.disabled?.()));
      for (const item of spec.items) {
        if (item.hidden?.()) continue;
        if (item.type === 'kinds') {
          const wrap = document.createElement('span'); wrap.className = 'fbar-kinds';
          for (const [v, label] of [['image', 'Image'], ['video', 'Video']]) {
            const b = document.createElement('button'); b.type = 'button'; b.className = 'fbar-kind'; b.title = label; b.setAttribute('aria-label', label);
            b.setAttribute('aria-pressed', String(item.value() === v)); b.innerHTML = ICON[v];
            b.addEventListener('click', () => { if (item.value() !== v) Promise.resolve(item.pick(v)).finally(render); });
            wrap.append(b);
          }
          root.append(wrap);
        } else if (item.type === 'menu' || item.type === 'static') {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'fbar-chip' + (item.model ? ' is-model' : '') + (item.type === 'static' ? ' is-static' : '');
          b.dataset.key = item.key || '';
          const text = String(item.label());
          b.innerHTML = `${item.icon ? item.icon() : ''}<span></span>${item.type === 'menu' ? ICON.chevron : ''}`;
          b.querySelector('span').textContent = text;
          if (item.title) b.title = typeof item.title === 'function' ? item.title() : item.title;
          if (item.type === 'menu') { b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', `${item.name || item.key}: ${text}`); b.addEventListener('click', () => showMenu(b, item, render)); }
          else b.setAttribute('aria-disabled', 'true');
          root.append(b);
        } else if (item.type === 'stepper') {
          const box = document.createElement('span'); box.className = 'fbar-step'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', item.label || 'Outputs');
          const n = Number(item.value()) || item.min;
          const minus = document.createElement('button'); minus.type = 'button'; minus.textContent = '−'; minus.setAttribute('aria-label', 'Fewer'); minus.disabled = n <= item.min;
          const out = document.createElement('output'); out.textContent = String(n); out.setAttribute('aria-live', 'polite');
          const plus = document.createElement('button'); plus.type = 'button'; plus.textContent = '+'; plus.setAttribute('aria-label', 'More'); plus.disabled = n >= item.max;
          minus.addEventListener('click', () => Promise.resolve(item.pick(n - 1)).finally(render));
          plus.addEventListener('click', () => Promise.resolve(item.pick(n + 1)).finally(render));
          box.append(minus, out, plus); root.append(box);
        } else if (item.type === 'spacer') {
          const s = document.createElement('span'); s.className = 'fbar-spacer'; root.append(s);
        } else if (item.type === 'tune') {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'fbar-tune'; b.title = item.title || 'More settings'; b.setAttribute('aria-label', b.title); b.innerHTML = ICON.tune;
          b.addEventListener('click', () => item.onClick()); root.append(b);
        }
      }
      sig = signature();
      if (keep) root.querySelector(`[data-key="${keep}"]`)?.focus();
    };
    const signature = () => JSON.stringify([spec.disabled?.(), spec.items.map(i => i.hidden?.() ? '-' : [i.value?.(), i.label && typeof i.label === 'function' ? i.label() : '', i.options ? i.options().map(o => o.value).join() : ''])]);
    root.refresh = () => { try { if (signature() !== sig) render(); } catch (e) { console.warn('Flow bar:', e); } };
    render();
    return root;
  }

   
  const $ = id => document.getElementById(id);
  const VIDEO_MODES = [['ingredients-to-video', 'Ingredients', 'Characters, places and objects from your images'], ['frame-to-video', 'Frames', 'Start (and end) frame from your images'], ['text-to-video', 'Text', 'Prompt only'], ['agent', 'Agent', 'Agent Automation']];
  const IMAGE_MODES = [['text-to-image', 'Text to Image', 'Prompt only'], ['image-to-image', 'Image to Image', 'Use your uploaded images']];
  const ASPECTS = [['portrait', '9:16', 'Portrait'], ['landscape', '16:9', 'Landscape'], ['square', '1:1', 'Square']];
  const ASPECT_OF_SHAPE = { '9:16': 'portrait', '16:9': 'landscape', '1:1': 'square' };
  const g = () => (typeof settings === 'object' && settings) || {};
  const isRunning = () => { try { return !!running; } catch { return false; } };
  const visibleOptions = id => [...($(id)?.options || [])].filter(o => !o.hidden && !o.disabled);
  const optionText = (id, value) => [...($(id)?.options || [])].find(o => o.value === value)?.textContent || value;
  const imageMode = () => ['text-to-image', 'image-to-image'].includes(g().mode);
  const lastMode = { video: 'ingredients-to-video', image: 'text-to-image' };

  function applyField(id, value) {
    if (isRunning() || !$(id)) return;
    $(id).value = String(value);
    if (typeof collectSettingsFromForm === 'function') collectSettingsFromForm();
    if (typeof renderMode === 'function') renderMode();
    if (typeof renderImages === 'function') renderImages();
    if (typeof schedulePersist === 'function') schedulePersist();
  }
  const pickMode = mode => { const b = document.querySelector(`.mode-btn[data-mode="${mode}"]`); if (b && !b.hidden) b.click(); };
  const openSettings = () => { $('settingsTabBtn')?.click(); setTimeout(() => $('engineSettingsHeading')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60); };
  const resLabel = v => v === 'default' ? 'Auto' : optionText('videoGenerationResolution', v).replace(/\s*\(.*\)$/, '');
  const modelLabel = (id, v) => v ? optionText(id, v) : 'Flow default';

  function controlSpec() {
    const video = () => !imageMode();
    const agent = () => g().mode === 'agent';
    return {
      label: 'Flow settings',
      disabled: isRunning,
      items: [
        { type: 'kinds', value: () => (imageMode() ? 'image' : 'video'), pick: v => { lastMode[imageMode() ? 'image' : 'video'] = g().mode; pickMode(lastMode[v]); } },
         
        { type: 'menu', key: 'vmodel', name: 'Video model', model: true, hidden: () => !video(), icon: () => ICON.spark, label: () => modelLabel('flowModel', $('flowModel')?.value), value: () => $('flowModel')?.value ?? '',
          options: () => [...($('flowModel')?.options || [])].filter(o => !o.hidden).map(o => ({ value: o.value, label: o.value ? o.textContent : 'Flow default', sub: o.value ? '' : 'Keep the model Flow has now', icon: ICON.spark })), pick: v => applyField('flowModel', v) },
        { type: 'menu', key: 'vmode', name: 'Video mode', hidden: () => !video(), label: () => (VIDEO_MODES.find(m => m[0] === g().mode) || VIDEO_MODES[0])[1], value: () => g().mode,
          options: () => VIDEO_MODES.filter(m => { const b = document.querySelector(`.mode-btn[data-mode="${m[0]}"]`); return b && !b.hidden; }).map(([value, label, sub]) => ({ value, label, sub })), pick: pickMode },
        { type: 'menu', key: 'vdur', name: 'Length', hidden: () => !video() || agent() || $('flowDurationSeconds')?.closest('.field')?.classList.contains('hidden'), label: () => `${$('flowDurationSeconds')?.value || 8}s`, value: () => $('flowDurationSeconds')?.value,
          options: () => visibleOptions('flowDurationSeconds').map(o => ({ value: o.value, label: o.textContent })), pick: v => applyField('flowDurationSeconds', v) },
        { type: 'menu', key: 'vres', name: 'Resolution', hidden: () => !video() || agent() || $('videoGenerationResolution')?.closest('.field')?.classList.contains('hidden'), label: () => resLabel($('videoGenerationResolution')?.value), value: () => $('videoGenerationResolution')?.value,
          options: () => visibleOptions('videoGenerationResolution').map(o => ({ value: o.value, label: o.value === 'default' ? 'Auto' : o.textContent, sub: o.value === 'default' ? 'Keep Flow\'s resolution' : o.value === '360p' ? 'Cheap draft, about 1/3 of the credits' : '' })), pick: v => applyField('videoGenerationResolution', v) },
        { type: 'menu', key: 'vaspect', name: 'Aspect ratio', hidden: () => !video(), icon: () => shapeIcon((ASPECTS.find(a => a[0] === g().aspectRatio) || ASPECTS[0])[1]), label: () => (ASPECTS.find(a => a[0] === g().aspectRatio) || ASPECTS[0])[1], value: () => g().aspectRatio,
          options: () => ASPECTS.map(([value, ratio, sub]) => ({ value, label: ratio, sub, icon: shapeIcon(ratio) })), pick: v => applyField('aspectRatio', v) },
         
        { type: 'menu', key: 'imodel', name: 'Image model', model: true, hidden: video, icon: () => ICON.spark, label: () => modelLabel('flowImageModel', $('flowImageModel')?.value), value: () => $('flowImageModel')?.value ?? '',
          options: () => [...($('flowImageModel')?.options || [])].map(o => ({ value: o.value, label: o.value ? o.textContent : 'Flow default', sub: o.value ? '' : 'Keep the model Flow has now', icon: ICON.spark })), pick: v => applyField('flowImageModel', v) },
        { type: 'menu', key: 'imode', name: 'Image mode', hidden: video, label: () => (IMAGE_MODES.find(m => m[0] === g().mode) || IMAGE_MODES[0])[1], value: () => g().mode, options: () => IMAGE_MODES.map(([value, label, sub]) => ({ value, label, sub })), pick: pickMode },
        { type: 'menu', key: 'ishape', name: 'Image shape', hidden: video, icon: () => shapeIcon(imageShape()), label: imageShape, value: imageShape,
          options: () => [...($('flowImageShape')?.options || [])].filter(o => o.value).map(o => ({ value: o.value, label: o.value, sub: o.textContent.replace(o.value, '').trim(), icon: shapeIcon(o.value) })),
          pick: v => { if (ASPECT_OF_SHAPE[v] && $('aspectRatio')) $('aspectRatio').value = ASPECT_OF_SHAPE[v]; applyField('flowImageShape', v); } },
        { type: 'stepper', label: 'Outputs per prompt', value: () => $('flowOutputCount')?.value || 1, min: 1, max: 4, pick: v => applyField('flowOutputCount', Math.max(1, Math.min(4, v))) },
        { type: 'spacer' },
        { type: 'tune', title: 'More Flow settings', onClick: openSettings },
      ],
    };
  }
  const imageShape = () => $('flowImageShape')?.value || (ASPECTS.find(a => a[0] === g().aspectRatio) || ASPECTS[0])[1];

  function mountControl() {
    const grid = document.querySelector('#controlTabPanel .mode-grid') || document.querySelector('.mode-grid');
    if (!grid || $('flowSettingsBar')) return;
    const bar = create(controlSpec()); bar.id = 'flowSettingsBar';
    grid.after(bar);
    const sync = () => {
      const flow = g().platform === 'flow';
      bar.hidden = !flow; grid.classList.toggle('fbar-replaced', flow);
      grid.style.display = flow ? 'none' : '';
      if (flow) bar.refresh();
    };
    sync();
     
    const mo = new MutationObserver(() => queueMicrotask(sync));
    for (const id of ['flowModel', 'flowImageModel', 'flowImageShape', 'flowDurationSeconds', 'videoGenerationResolution', 'aspectRatio', 'flowOutputCount', 'platformSelect']) if ($(id)) mo.observe($(id), { attributes: true, childList: true, subtree: true });
    for (const b of document.querySelectorAll('.mode-btn')) mo.observe(b, { attributes: true, attributeFilter: ['aria-pressed', 'hidden', 'class'] });
    if ($('platformTabs')) mo.observe($('platformTabs'), { attributes: true, subtree: true, attributeFilter: ['aria-checked'] });
    document.addEventListener('change', () => setTimeout(sync, 0));
    setInterval(() => { if (!document.hidden) sync(); }, 800);
  }

  globalThis.FlowBar = { create, icons: ICON, shapeIcon, mountControl, applyField, openSettings, visibleOptions, resLabel, modelLabel };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountControl); else setTimeout(mountControl, 0);
})();
