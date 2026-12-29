 
 
 
 
 

function updateNoticeVersion() { return (globalThis.chrome?.runtime?.getManifest?.().version) || ''; }
 
function updateNoticeNewer(a, b) {
  const pa = String(a || '').split('.').map(Number), pb = String(b || '').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d > 0; }
  return false;
}

function renderUpdateNotice(state) {
  const box = document.getElementById('updateBanner');
  if (!box) return;
  const current = updateNoticeVersion();
  const pending = state.pendingUpdate && updateNoticeNewer(state.pendingUpdate.version, current) ? state.pendingUpdate : null;
   
  const icon = document.getElementById('headerUpdateBtn');
  if (icon) {
    icon.classList.toggle('has-update', !!pending);
    const tip = pending ? `New version available v${pending.version}` : 'Update extension';
    icon.dataset.tip = tip; icon.setAttribute('aria-label', tip);
  }
  box.replaceChildren();
  box.hidden = !pending;
  box.classList.toggle('update-ready', !!pending);
  if (pending) {
    const busy = typeof running !== 'undefined' && running;
    const text = document.createElement('span');
    text.textContent = `Version ${pending.version} is ready to install.`;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'primary'; button.id = 'updateReloadBtn';
    button.disabled = busy;
    button.textContent = busy ? 'Reload after the queue finishes' : 'Reload to update';
    button.title = 'Reloads the extension and closes this panel; open it again from the toolbar. The prompt list is not kept.';
    button.addEventListener('click', async () => {
      if (typeof running !== 'undefined' && running) return;
      button.disabled = true; button.textContent = 'Updating…';
      try { if (typeof persistState === 'function') await persistState(); } catch {}
      chrome.runtime.reload();
    });
    box.append(text, button);
  }
}

let updateNoticeState = {};
async function refreshUpdateNotice() {
  try { updateNoticeState = await chrome.storage.local.get(['pendingUpdate']); } catch { updateNoticeState = {}; }
  renderUpdateNotice(updateNoticeState);
}

async function checkForUpdates() {
  const status = document.getElementById('updateCheckStatus');
  if (status) status.textContent = 'Checking…';
  try {
    const result = await chrome.runtime.requestUpdateCheck();
    const text = result.status === 'update_available' ? `Version ${result.version} found. Chrome is downloading it; a banner appears at the top when it is ready.`
      : result.status === 'throttled' ? 'Checked recently. Chrome allows a new check in a few minutes.'
      : `You have the latest version (v${updateNoticeVersion()}).`;
    if (status) status.textContent = text;
  } catch (error) {
     
    if (status) status.textContent = `Update check is not available here (${error?.message || error}). Store installs update automatically.`;
  }
}

if (typeof document !== 'undefined' && globalThis.chrome?.runtime?.id) {
   
   
  const connectPanelPort = () => { try { chrome.runtime.connect({name: 'flow-studio-panel'}).onDisconnect.addListener(() => { void chrome.runtime.lastError; setTimeout(connectPanelPort, 1000); }); } catch {} };
  connectPanelPort();
  refreshUpdateNotice();
  chrome.storage.onChanged?.addListener((changes, area) => { if (area === 'local' && changes.pendingUpdate) refreshUpdateNotice(); });
   
  let lastBusy = null;
  setInterval(() => { const busy = typeof running !== 'undefined' && running; if (busy !== lastBusy) { lastBusy = busy; renderUpdateNotice(updateNoticeState); } }, 1500);
  document.getElementById('checkUpdateBtn')?.addEventListener('click', checkForUpdates);
}


 
if (typeof document !== 'undefined') (() => {
  const trigger=document.getElementById('headerSettingsBtn'),menu=document.getElementById('headerAccountMenu');
  if(!trigger||!menu)return;
  const status=document.getElementById('headerMenuStatus'),logout=menu.querySelector('[data-header-action="logout"]'),affiliates=menu.querySelector('[data-header-action="affiliates"]');
  let affiliateCheckVersion=0;
  async function refreshAffiliateItem(){
    if(!affiliates)return;
    const version=++affiliateCheckVersion;
     
    affiliates.hidden=false;affiliates.disabled=true;affiliates.title='Checking affiliate availability…';
    let enabled=false;
    try{enabled=(await window.FlowGoogleSignIn?.affiliateAvailable?.())===true;}catch{ }
    if(version!==affiliateCheckVersion)return;
    affiliates.hidden=!enabled;affiliates.disabled=!enabled;affiliates.title='';
  }
   
  void refreshAffiliateItem();
  globalThis.chrome?.storage?.onChanged?.addListener((changes,area)=>{
    if(area==='local'&&(changes.remoteRepairUrl||changes.remoteRepairToken))void refreshAffiliateItem();
  });
  const busy=()=>typeof running!=='undefined'&&running;
  const items=()=>[...menu.querySelectorAll('[role="menuitem"]')].filter(button=>!button.disabled);
  const close=(focus=false)=>{menu.hidden=true;trigger.setAttribute('aria-expanded','false');if(focus)trigger.focus();};
  function open(){
    const signed=!!window.FlowGoogleSignIn?.current()?.signedIn;
    logout.hidden=!signed;logout.disabled=!signed||busy();

    logout.title=busy()?'Stop the running queue before logging out.':'';
    status.textContent=busy()?'Stop the running queue before logging out.':'';status.hidden=!busy();
    menu.hidden=false;trigger.setAttribute('aria-expanded','true');
    const rect=trigger.getBoundingClientRect();menu.style.top=Math.max(8,rect.bottom+8)+'px';
    menu.style.right=Math.max(12,window.innerWidth-rect.right)+'px';
    items().find(button=>!button.hidden)?.focus();
  }
  trigger.addEventListener('click',()=>menu.hidden?open():close(true));
  trigger.addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();open();}});
  document.addEventListener('click',event=>{if(!menu.hidden&&!menu.contains(event.target)&&!trigger.contains(event.target))close();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!menu.hidden){event.preventDefault();close(true);}});
  window.addEventListener('resize',()=>close());
  menu.addEventListener('keydown',event=>{
    if(event.key==='Tab'){close();return;}
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    event.preventDefault();const buttons=items().filter(button=>!button.hidden),index=buttons.indexOf(document.activeElement);
    buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length]?.focus();
  });
  const tour=document.getElementById('quickTourDialog');let step=0;
  const steps=[
    ['Choose your platform','In Control, choose Flow, ChatGPT, Gemini or Grok, then select a generation mode. Open the platform and sign in to the account you want to use.'],
    ['Add your prompts and images','Paste or import your prompts. For image-based modes, add the reference images and check their order or @names before starting.'],
    ['Let AI Story prepare a project','Open AI Story to choose a template and build a scene package. Review your references and scene images before generating videos.'],
    ['Run and follow progress','Press Start generation in Control. Follow the queue and Debug log. If credits run out or login is needed, resolve that on the platform before resuming unfinished work.'],
    ['Finish in Story Workspace','Open an AI Story project—or a saved manual video project—to review clips, add subtitles in Finish and export your story. Settings and Contact Support are always in this menu.']
  ];
  function drawTour(){
    document.getElementById('quickTourCount').textContent='Step '+(step+1)+' of '+steps.length;
    document.getElementById('quickTourHeading').textContent=steps[step][0];document.getElementById('quickTourText').textContent=steps[step][1];
    document.getElementById('quickTourBack').disabled=step===0;document.getElementById('quickTourNext').textContent=step===steps.length-1?'Done':'Next';
    document.getElementById('quickTourDots').replaceChildren(...steps.map((_,i)=>{const dot=document.createElement('span');dot.className=i===step?'active':'';return dot;}));
  }
  document.getElementById('quickTourBack').addEventListener('click',()=>{if(step>0){step--;drawTour();}});
  document.getElementById('quickTourNext').addEventListener('click',()=>{if(step===steps.length-1)tour.close();else{step++;drawTour();}});
  document.getElementById('quickTourClose').addEventListener('click',()=>tour.close());
  tour.addEventListener('close',()=>trigger.focus());
  menu.addEventListener('click',async event=>{
    const button=event.target.closest?.('[data-header-action]');if(!button||button.disabled)return;
    const action=button.dataset.headerAction;close();
    try{
      if(action==='settings'){
        try{const reply=await chrome.runtime.sendMessage({type:'studio-open-settings'});if(reply?.ok===false)throw Error(reply.error||'Settings could not open.');}
        catch(error){const fallback=document.getElementById('settingsTabBtn');if(fallback)fallback.click();else throw error;}
      }else if(action==='support'){
        const url='https://discord.gg/D2RBEuGg5t';if(globalThis.chrome?.tabs?.create)await chrome.tabs.create({url});else window.open(url,'_blank','noopener');
      }else if(action==='affiliates'){
        if(!window.FlowGoogleSignIn?.openAffiliates)throw Error('Affiliates is not available. Reload the extension and try again.');
        await window.FlowGoogleSignIn.openAffiliates();
      }else if(action==='tour'){step=0;drawTour();if(!tour.open)tour.showModal();}
      else if(action==='upgrade'){
        if(typeof usageUpgrade!=='function')throw Error('Upgrade is not available. Reopen the extension and try again.');
        await usageUpgrade(button);
        const text=document.getElementById('usageLineStatus')?.textContent||'';
        if(/connect cloud|could not|not available/i.test(text))throw Error(text);
      }else if(action==='logout'){
        if(busy())throw Error('Stop the running queue before logging out.');
        if(!window.FlowGoogleSignIn?.current()?.signedIn)return;
        await window.FlowGoogleSignIn.signOut();await chrome.storage.local.set({studioAccountRevision:Date.now()});
      }
    }catch(error){open();status.hidden=false;status.textContent=error.message||String(error);}
  });
})();

 
if (typeof document !== 'undefined') {
  const dialog = document.getElementById('headerUtilityDialog');
  const title = document.getElementById('utilityTitle');
  const body = document.getElementById('utilityBody');
  const openUtility = (heading) => { if (!dialog) return false; title.textContent = heading; body.replaceChildren(); if (!dialog.open) dialog.showModal(); return true; };
  const paragraph = (text) => { const p = document.createElement('p'); p.textContent = text; body.append(p); return p; };
  document.getElementById('utilityClose')?.addEventListener('click', () => dialog.close());
   
   
  document.getElementById('guideIconBtn')?.addEventListener('click', () => {
    const url = 'https://0xflow.app/guide';
    if (globalThis.chrome?.tabs?.create) chrome.tabs.create({url}); else window.open(url, '_blank', 'noopener');
  });
   
  document.getElementById('coffeeIconBtn')?.addEventListener('click', () => {
    const url = 'https://0xflow.app/coffee';
    if (globalThis.chrome?.tabs?.create) chrome.tabs.create({url}); else window.open(url, '_blank', 'noopener');
  });
   
  const WHATS_NEW_ITEMS = [
    ["Fixed", "Gemini: images and videos work with Google's new Gemini page. The panel finds the aspect ratio button again, turns on Create video in its new place, and uses the new Download menu on finished pictures."],
    ["Fixed", "Video → Story (Reverse): big videos up to 200 MB now upload to Gemini without closing the page. Slow internet gets more time, and the panel warns when a video is too long for a free Gemini account."],
    ["Changed", "Gemini models have new names: Helium (was Flash), Neon (was Pro) and Carbon (was Argon). You can also choose Auto. Your saved choice keeps working."],
    ["Changed", "HappyWan: the Open Field provider is now called OPENF. Your saved key keeps working, so you do not need to do anything."],
    ["New", "Higgsfield: choose the video quality (480p, 720p, 1080p or 4K) on Control and in AI Story. The menu shows what each model offers, and the panel checks it on Higgsfield before sending. A lower quality uses fewer credits."],
    ["Fixed", "Higgsfield: sometimes a video shows as finished before its file is ready to download. The panel now waits up to a minute for it, then tells you clearly. Press Retry later to save it: it is not generated again."],
    ["New", "0xLabs HappyWan: the panel shows the price per second and the estimated cost of your queue before you start."],
    ["Fixed", "HappyWan with your OPENF key: when OPENF refuses a video, the panel now shows the reason it gives."],
    ["Changed", "AI assistant: a run you start from your AI chat now begins right away, without the OK box in the panel. Your AI chat should ask you first, because runs use credits."],
    ["Fixed", "Higgsfield: photos now get more time on a slow connection. If a wrong or extra photo shows up, all photos are taken off and uploaded again before anything is sent."],
    ["Fixed", "Higgsfield: finished videos and images download again. Before, they could stop with \"Failed to fetch\". If that happened to you, press Retry on those prompts: they are saved without being generated again."],
    ["Fixed", "Higgsfield: photos left from an earlier prompt are now cleared in more cases. Before, prompts could stop with \"kept earlier photos attached\"."],
    ["Fixed", "Higgsfield: finished videos are found and saved again. Before, prompts could stop with \"did not show a new card\" even though the video was made. The panel now opens My generations in List view by itself."],
    ["New", "Higgsfield: if a result is really not there, press Send again on that prompt. It asks you first, because it can use credits again. The queue also stops when Higgsfield asks for more credits."],
    ["New", "Higgsfield: choose the model in the panel before you generate, on Control and in AI Story. If the Higgsfield page shows a different model, nothing is sent."],
    ["Fixed", "Higgsfield: prompts with photos work again. Before, they stopped with \"Not allowed\" or \"photo picker did not open\"."],
    ["New", "Control: a queue of 5 or more videos on HappyWan, 0xLabs, Muse, Higgsfield or Google Vids is now saved as a project in Story Workspace, so you can play the clips, put them in order and export one video."],
    ["New", "Import a finished drama folder made for 0xFlow: the panel uses the pictures you already have, makes the missing ones, then loads every scene with its own model, shape, sound and length."],
    ["Fixed", "0xLabs HappyWan: a prompt with its own length, such as 30s, now starts. Before, Start stopped with \"combined duration 30s is unsupported\"."],
    ["Fixed", "Settings: the HappyWan sound switch no longer stretches past the edge of the panel."],
    ["New", "HappyWan, Ingredients to Video: type @ and the picture's full file name (for example @CELIA_REF) in your prompt, and the panel tells HappyWan which picture is which. Prompts that already number their pictures are sent as written."],
    ["Fixed", "Story Factory: Flow's welcome tour no longer blocks opening a new project. The panel closes it for you."],
    ["New", "AI Story: make your story videos with HappyWan or HappyWan Prime on 0xLabs. Choose 0xLabs under Videos, then the model and quality. Scenes can be 8 to 30 seconds with up to 25 pictures each, and the panel asks you before every run."],
    ["New", "0xLabs Cloud: pick HappyWan or HappyWan Prime as the video model. 8 to 45 seconds per video, 480p to 1080p, up to 25 reference pictures and up to 14 videos at once. It uses your HappyWan USD balance on 0xLabs, and the panel asks you before every run."],
    ["New", "AI assistant: your AI chat can now put named pictures into the Images card (add_images), from a link or a file, so a story's cast and places are ready before the prompts load."],
    ["Fixed", "HappyWan and Muse: a video queue of 5 or more prompts now starts. Before, Start stopped quietly and every prompt stayed pending."],
    ["Changed", "Store: cards are more compact and line up in the grid, and free items say Free once."],
    ["New", "Muse in AI Story: pick Muse in the Videos row and every scene is made as one Muse 2 video of 15, 20 or 30 seconds. Muse opens and comes to the front by itself, and a finished video is saved as soon as Muse shows it."],
    ["New", "HappyWan with your own OPENF key: paste your key in HappyWan settings and pay OPENF directly. Your fal.ai key still works too."],
    ["Fixed", "Muse: when your Muse plan reaches its weekly video limit, the queue now stops with a clear message instead of skipping scene after scene."],
    ["Fixed", "Flow: when Flow puts a command chip in the prompt box, Flow Studio now removes it and makes sure Frames or Ingredients is really picked before it runs. Before, a run could stop with \"Flow Start frame selector not found\"."],
    ["Fixed", "Flow: each reference photo is uploaded once again. Before, some photos went into Flow twice before a video was made."],
    ["Changed", "Beast mode and the Flow Buddy mascot are now off by default. You can switch either one on again."],
    ["Fixed", "The popup asking you to turn on \"Allow access to file URLs\" is gone. Store installs do not have that switch, and photos upload fine without it."],
    ["Fixed", "Google Flow changed its home page. Flow Studio now opens the Projects tab and makes a new project again, so a run no longer stops with \"Flow composer did not become ready\"."],
    ["Fixed", "Flow Frame to Video works again with any length Flow offers (3 to 10 seconds in Frames). Before, the queue paused with \"has no 8s option in this mode\"."],
    ["New", "AI assistant (MCP): your AI chat can now see which saved file belongs to each prompt or scene, and put finished pictures into the Images card for the next step, so you no longer upload them by hand."],
    ["Fixed", "Grok Ingredients to Video and Image to Image work again. Flow Studio now waits for Grok to finish uploading your pictures before it names them with @."],
    ["New", "Flow: a new settings bar like Flow's own. Pick the model, Ingredients or Frames, length, resolution, shape and how many outputs right on the Control tab. The ⚙ button opens the rest of the settings."],
    ["New", "Dad Joke Shorts: a cheerful dad tells a quick joke at a studio desk, with a bold punchline card and a wave at the end."],
    ["New", "Flow: Nano Banana 3 is supported. Choose Image resolution (1k or 2k) and Thinking level (Low, Medium or High) for image runs. A saved Nano Banana Pro choice moves to Nano Banana 3."],
    ["New", "Flow image runs: a new Image shape setting with all 14 Flow shapes, such as 4:5 for social posts or 21:9 for cinematic. Same as Aspect ratio stays the default."],
    ["Fixed", "Flow Image to Image with reference images no longer stops with \"attached references do not match this item\"."],
    ["Fixed", "Dramas: Background life is on by default, so busy places like offices, streets and markets show people in the background."],
    ["Fixed", "A story that finished its videos could get stuck instead of moving on. It now continues."],
    ['New', "Animated History Shorts (Pro): true history stories told by one narrator, with cartoon people in a 3D world."],
    ['Fixed', "Up to 6 saved characters now fit in a drama part next to your story notes, instead of stopping with \"Cast notes exceed the story setup space\"."],
    ['Fixed', "Drama episodes: each scene picture now uses that scene's own people and place, night scenes stay at night, and Episode 2 gets its own folder instead of saving into Episode 1."],
    ['Fixed', "Video → Story: a clear sign-in or Retry message when the Gemini tab is not ready, instead of Chrome's \"Cannot access contents of the page\"."],
    ['New', "Dramas: choose Cast size (Compact, Normal or Big) and Places (Few, Normal or Many) in Story settings. Big adds supporting characters around your leads, such as a sibling, best friend or boss, and Many moves the story between more places, so it feels more like a real movie."],
    ['New', "10-episode seasons with a Big cast or Many places bring in new characters and new places episode by episode, each with its own fixed look and picture."],
    ['Fixed', "10-episode seasons: a character or place that skips an episode comes back later with the same approved picture, instead of a new face."],
    ['New', "Hook Lab in Story Workspace: try 2 new openings for scene 1 and export one video per opening, so you can test which hook keeps viewers."],
    ['New', "Shop studio (UGC Product Ad): one product, up to 5 short Taglish shop videos, each with a different selling angle. A shop check removes claims shops do not allow."],
    ['New', "Continue the story: answer a viewer comment. The next part opens with the comment on screen and the story answers it. Works for cartoon facts and tips too."],
    ['New', "10-episode season planner for dramas (Pro): plan a whole season with cliffhangers, then make the episodes one by one."],
    ['New', "Own voice → Shorts (the new My voice link on the AI Story home): upload your own recording, and we pick the best 45–60 s parts and make an illustrated short for each, with your real voice."],
    ['New', "Retention checklist before export: finds still scenes, the same cut rhythm in every scene and long silences, and reminds you to add the AI-content label."],
    ['New', "Winners: star your best stories with their views and 3 s hold, then tap \"Make 3 more like my winners\" for fresh ideas."],
    ['New', "Publish pack: see where TikTok, Shorts, Reels and Shopee buttons cover your video, and save a caption + hashtag file for each platform."],
    ['New', "Sound effects in the Story Workspace (Music & audio): Subtle, Cinematic or Teleserye adds footsteps, doors, rain, thunder, hits, glass, phone chimes, whooshes, reveal stings and heartbeats where the scene calls for them, quieter under voices."],
    ['Better', "Video → Story copies the original video's camera: selfie and close-up videos stay close and talk into the lens, instead of becoming wide drama shots."],
    ['Fixed', "Parallel Flow runs in big projects: each prompt finds its own finished video again, so the next prompt no longer waits 45 s and videos save without refreshing Flow."],
    ['Fixed', "Flow's \"The video failed to load\" message no longer sends the prompt again, so a finished video is not paid for twice."],
    ['Better', "Story Workspace keeps up to 6 GB of clips per story (was 1 GB), enough for 150 or more scenes."],
    ['New', "Export story MP4 now makes stories up to 60 minutes long (was 10)."],
    ['New', "Beast mode Ingredients to Video: 10 s at 720p 16:9 and 360p 9:16, and up to 10 pictures (was 3)."],
    ['Better', "Store: partner items open the partner's own page when you tap Buy."],
    ['Fixed', "Video → Story keeps going when Gemini reloads its page in the middle of a run, instead of stopping with \"Frame with ID 0 was removed\"."],
    ['New', "Grok: choose where your scene image goes in the video: First frame (default), Intermediate frame, Last frame or Loop. For Intermediate you can also pick the second it appears, like 3 s in a 10 s video."],
    ['Fixed', "Grok Frame to Video no longer puts your start image in the middle of the video by mistake: the image position is checked before every Send."],
    ['New', "AI Story: new niche Wellness Hook & Prop Tips, with honest everyday tips shown on screen."],
    ['Better', "Big manual video queues start right away and show how far saving has got."],
    ['Better', "Every export now saves in the story's own folder, next to its clips."],
    ['New', "Beast mode now works for Flow Ingredients to Video too (Omni 1.2 Flash, 8 s at 360p 9:16 or 720p 9:16 and 16:9, 10 s at 720p 9:16, 1 to 3 pictures, @ names in the prompt OK)."],
    ['Fixed', "AI Story: Beast mode now also makes the square character and place pictures, instead of falling back to the slower way."],
    ['Fixed', "Flow: image runs no longer stop with \"Nano Banana 2 could not be confirmed\", and images get the right shape again after Flow's new aspect ratio menu."],
    ['Better', "Story Workspace: clips you add mark their scenes done, and the project is marked complete when every scene has a clip."],
    ['Fixed', "Story exports no longer land in Downloads under a random name when another download extension is installed."],
    ['New', "Video → Story Series mode (Pro): drop 2 to 12 clips of one long video. They run one by one and keep the same names, faces, voices and places in every part."],
    ['New', "Video → Story now shows a 0xFlow Studio over the Gemini tab while it works: storyboard, scene details and live activity. Stop also deletes that run's Gemini chat."],
    ['Better', "AI Story → Projects shows a Video → Story series as one row; open it to see Part 1, Part 2 and so on."],
    ['New', "AI assistant (Claude, Gemini and others): saved projects can use your Character Library cast, and prompts can load as Image to Image with your cast pictures."],
    ['Fixed', "Store downloads no longer stop after 2 minutes on a slow connection, and show their progress."],
    ['New', "Store: some products now have a preview video. Tap the play button on the card to watch it."],
    ['Better', "Tablets: the Full screen button now shows on Android tablets too, so the panel can open in a full tab instead of a small sheet."],
    ['Better', "Ready for Flow's Dec 5 change: Omni 1.1 Flash and Veo 3.1 Fast / Quality switch to Omni 1.2 Flash by themselves, also on phones, in Beast mode and in runs that are already going."],
    ['New', "Narration with your own key (Pro): use any voice. Paste an ElevenLabs voice ID (My Voices or the Voice Library) or pick any Gemini voice; your picks are saved on this computer."],
    ['New', "Video → Story: choose Keep the story, New story (same style) or My changes to get a new story from the video you reverse."],
    ['New', "Phones: tap the new Full screen button at the top of the panel to open 0xFlow in a full tab."],
    ['Better', "Safer sign-in: Google sign-in is now tied to this browser, and Affiliates opens only from your signed-in panel."],
    ['Better', "Storyboard sheets are now planned by the 0xFlow server, so your monthly sheet count is the same on every device."],
    ['Better', "If 0xFlow cannot reach its server for more than a day, the queue pauses with a Retry button instead of running unchecked."],
    ['Fixed', "Backup and restore now work with many stories: they save and read one story at a time and show progress, instead of crashing the panel. Older backup files still restore."],
    ['New', "0xLabs: Sign in with Discord. If you made your 0xLabs account with Discord, you can now sign in to it from the panel too."],
    ['Better', "DUBME and Muse: if no Muse tab is open, muse.ai now opens by itself in the background and the dub carries on."],
    ['Better', "A blocked account now sees a clear \"This account is blocked\" message instead of the daily-limit notice."],
    ['Fixed', "AI Story: \"This run makes…\" now counts the clips already saved in Story Workspace, so it no longer lists them as videos to make."],
    ['New', "0xLabs Cloud (Max Speed): generate up to 14 videos and images at the same time with your 0xLabs account, no Google tab. Results show live in the new Live Results Grid."],
    ['New', "DUBME: dub any video into another language with Muse, free for everyone."],
    ['New', "Store tab: ready-made master prompts and skills inside the panel, with a free Autodub skill."],
    ['Better', "Cleaner panel on small screens: shorter platform names (Higgs, GVids), no sideways scrolling, and a cleaner Store and 0xLabs sign-in."],
    ['New', "Flow: Beast mode (Beta, Control tab, on by default). Flow sends each prompt itself, with no typing, no clicks and no debugging bar, and a live board shows every prompt."],
    ['New', "Create my first video: a short guided first project for new members."],
    ['New', "Store: courses. Tell us the email where you want your access, and the teacher sends it after your payment is approved."],
    ['Fixed', "Flow: \"Upload media\" works again for store installs, and Flow's new Agent switch is turned off before a run."],
    ['Fixed', "Google Vids: pictures attach through the new Add image menu, and Create turns on after the prompt is pasted."],
    ['Fixed', "Gemini: a refused picture is now handed to Auto-Fix right away instead of waiting until the timeout."],
    ['Better', "AI Story: when a step does not finish, the reason now opens in a popup so you cannot miss it (phone and computer)."],
    ['Fixed', "Phone: AI Story no longer stops with \"Mobile reference could not be confirmed\" (for example in Blocky World Rules)."],
    ['Fixed', "Phone: picture scenes now switch Flow back to Image mode after a video run."],
    ['Fixed', "Phone: the Background queue card now shows when the worker has paused, and why, after you come back from Flow."],
    ['Fixed', "AI Story: the limit notice only offers Upgrade to Pro when upgrading would actually help."],
    ['New', "AI Story: Midnight Counter Secrets, a cartoon lynx, pug and opossum at a late-night store reveal the real story behind everyday products."],
    ['New', "AI Story: Body Science Secrets, narrated cartoon stories about what really happens inside your body."],
    ['New', "AI Story: Blocky World Rules, narrated stories about the strange rules of a blocky game world."],
    ['New', "Story Workspace: 42 new background music tracks made for every story type (drama, horror, comedy, kids, cooking, facts and more)."],
    ['New', "Story Workspace → 🎙 Narration: each scene gets its own AI narration that fits its clip, and \"Make lines fit\" shortens a line that is too long for its scene."],
    ['Fixed', "ChatGPT images:\"reference attachments are no longer ready; prompt was not sent\": it now waits up to 15 seconds for the pictures to finish attaching before it sends."],
    ['New', "AI Story: Cartoon Fact Stories, true \"did you know\" stories told by a cartoon host with a narrator."],
    ['New', "AI Story: Silent Makeover Build, a wordless before-and-after build of a small place, with real tool sounds and no talking."],
    ['New', "Video → Story: give the people new faces and looks, and translate the dialogue into another language (for example an English video told in Tagalog)."],
    ['Fixed', "Video → Story: fast-talking videos no longer stop with \"Speech exceeds the scene voice budget\"."],
    ['Fixed', "Flow 2K images: Flow's own download no longer stays in your Downloads folder."],
    ['New', "AI Story: Blocky Game Horror Stories, a new template for short horror myths in a blocky game world."],
    ['New', "AI Story: a series can keep up to 12 saved characters, with up to 6 in each part, and you can pick only some of your saved cast."],
    ['New', "Motion Studio: Keep products from the video. The person changes to your character, the products they show stay the same."],
    ['Fixed', "AI Story: after Flow fixed a scene's spoken lines, the next part could stop with \"prompts must not contain @ mentions\". Stories that already show it are repaired when you open them."],
    ['Fixed', "AI Story: drama stories with your saved characters build again (it said \"Your selected cast could not be applied: Incorrect niche heading\")."],
    ['Fixed', "AI Story: \"Continue the story\" works again for stories made with Direct scene frames (it said \"Approved reusable asset images are missing\")."],
    ['Fixed', "Chrome in another language (Thai, Spanish and others): the AI sites now open in English, so the automation no longer stops. The panel keeps your language."],
    ['New', "AI Story: 15-second scenes, and Higgsfield can make your story videos (each scene up to 30 seconds there). It asks before using your credits."],
  ];
  document.getElementById('newsIconBtn')?.addEventListener('click', () => {
    if (!openUtility("What's new")) return;
    paragraph(`Version ${updateNoticeVersion()}`).className = 'whats-new-version';
    const list = document.createElement('ul'); list.className = 'whats-new-list';
    for (const [kind, text] of WHATS_NEW_ITEMS) {
      const item = document.createElement('li');
      const tag = document.createElement('span'); tag.className = 'whats-new-tag ' + kind.toLowerCase(); tag.textContent = kind;
      item.append(tag, document.createTextNode(text));
      list.append(item);
    }
    body.append(list);
  });
  document.getElementById('headerUpdateBtn')?.addEventListener('click', async () => {
    if (!openUtility('Update Extension')) return;
    paragraph(`Installed: v${updateNoticeVersion()}`);
    const pending = updateNoticeState?.pendingUpdate;
    if (pending && updateNoticeNewer(pending.version, updateNoticeVersion())) paragraph(`Version ${pending.version} is ready. Close this dialog and use Reload to update in the header banner. Updates are blocked while your queue runs.`);
    else paragraph('Chrome installs Web Store updates automatically. Check here for an available update. Unpacked copies need their files updated manually, then Reload on the extensions page.');
    const steps = document.createElement('ol'); steps.className = 'update-manual-steps';
    const openStep = document.createElement('li'); openStep.textContent = 'Open the extensions page:';
    const link = document.createElement('a'); link.href = 'chrome://extensions/'; link.className = 'extensions-step-link'; link.textContent = '↓  chrome://extensions/';
    link.addEventListener('click', (event) => { event.preventDefault(); chrome.tabs.create({url:'chrome://extensions/'}); });
    openStep.append(link);
    const developerStep = document.createElement('li');
    const toggleIcon = document.createElement('span'); toggleIcon.className = 'developer-mode-illustration'; toggleIcon.setAttribute('aria-hidden','true');
    developerStep.append(toggleIcon, document.createTextNode('Enable Developer mode in the top-right corner.'));
    const updateStep = document.createElement('li'); updateStep.textContent = 'Click Update to update your Web Store extensions.';
    steps.append(openStep, developerStep, updateStep);
    body.append(steps);
    const status = paragraph(''); status.setAttribute('role','status');
    const actions = document.createElement('div'); actions.className = 'utility-actions';
    const extensions = document.createElement('button'); extensions.type='button'; extensions.textContent='Extensions page';
    extensions.addEventListener('click', () => chrome.tabs.create({url:'chrome://extensions/'}));
    const check = document.createElement('button'); check.type='button'; check.className='primary'; check.textContent='Check for updates';
    check.addEventListener('click', async () => { check.disabled=true; status.textContent='Checking…'; await checkForUpdates(); status.textContent=document.getElementById('updateCheckStatus')?.textContent || 'Check finished.'; await refreshUpdateNotice(); check.disabled=false; });
    actions.append(extensions,check);body.append(actions);
  });
}
