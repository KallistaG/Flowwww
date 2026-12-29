 
(function(root){
  'use strict';
  const KEY='firstProjectGuideV1';
  const TEMPLATES=['animal-rescue','claymation-pinoy-comedy','tiny-workers-miniature-world','stick-figure-explainer'];
  function stage(record,snapshot){
    const p=snapshot.project;
    if(p?.finished)return 'done';
    if(p?.running)return 'generating';
    if(p&&!p.ready)return 'writing';
    if(p)return p.next==='videos'&&!p.reviewed?'images':'review';
    return record.templateId?'access':'templates';
  }
  function visible(record,snapshot){return snapshot.ready&&!snapshot.hasFinished&&!record.dismissed&&!record.completed;}
  const core={KEY,TEMPLATES,stage,visible};
  if(typeof module==='object'&&module.exports){module.exports=core;return;}
  if(!root.document||root.FirstProject)return;
  let record={},snapshot={ready:false},loaded=false,pending=false,refreshing=null,access=null,opener=null;
  const $=id=>document.getElementById(id),builder=()=>root.FlowBuilderUI?.firstProject;
  const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
  const card=node('section',null,'first-project-card');card.id='firstProjectCard';card.hidden=true;
  const openButton=node('button','Create my first video','first-project-title');openButton.type='button';openButton.id='firstProjectOpen';
  const hint=node('small','Choose a template, review three scenes, then generate.');
  const closeButton=node('button','×','first-project-close');closeButton.type='button';closeButton.setAttribute('aria-label','Hide first video guide');
   
  const icon=node('span',null,'first-project-icon');icon.setAttribute('aria-hidden','true');
  icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="9" width="15" height="11" rx="2"/><path d="M3 9l1.6-4.2 13.6 0L18 9"/><path d="M8 5l-1.5 4M13 5l-1.5 4"/><path d="M9.5 12.5v4l3.5-2z" fill="currentColor"/><path d="M20.5 3v3M19 4.5h3"/></svg>';
  const start=node('button','Start','first-project-start');start.type='button';
  const copy=node('div',null,'first-project-copy');copy.append(openButton,hint);card.append(icon,copy,start,closeButton);
  const dialog=node('dialog',null,'first-project-dialog');dialog.id='firstProjectDialog';dialog.setAttribute('aria-labelledby','firstProjectTitle');
  const head=node('div',null,'first-project-actions'),title=node('h2','Create my first video');title.id='firstProjectTitle';
  const close=node('button','Close');close.type='button';head.append(title,close);
  const body=node('div',null,'first-project-body'),status=node('p');status.id='firstProjectStatus';status.setAttribute('role','status');
  dialog.append(head,body,status);document.body.append(dialog);
  const progress=node('button','First video guide','first-project-return');progress.type='button';progress.hidden=true;
  let mountTimer;
  function mount(){
    if(!card.isConnected){const anchor=$('tutorialCard')||$('runCard');if(anchor)anchor.before(card);}
    const menu=$('headerAccountMenu');
    if(menu&&!$('firstProjectMenu')){const b=node('button','Create my first video');b.id='firstProjectMenu';b.type='button';b.setAttribute('role','menuitem');b.dataset.headerAction='first-project';b.addEventListener('click',open);menu.append(b);}
    const panel=$('builderTabPanel');if(panel&&!progress.isConnected)panel.prepend(progress);
    if(card.isConnected&&progress.isConnected&&$('firstProjectMenu'))clearInterval(mountTimer);
  }
  async function save(next){record={...record,...next};await chrome.storage.local.set({[KEY]:record});}
  async function identity(){
    const account=root.FlowGoogleSignIn?.current?.();if(!account?.signedIn||!account.email)return null;
     
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(account.via||'')+':'+account.email));
    return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
  }
  async function authorize(owner,checkFlow=true){
    await root.FlowGoogleSignIn?.refresh?.();
    const current=await identity();
    if(!current)throw Error('Sign in to 0xFlow to continue.');
    if(owner&&owner!==current)throw Error('This guide belongs to another account. Sign in to that account or choose another template.');
    if(checkFlow){const checked=await root.FirstProjectFlow.check();if(!checked.ready)throw Error(checked.reason);}
    return current;
  }
  function action(label,fn){
    const b=node('button',label);b.type='button';b.disabled=pending;b.dataset.guideAction=label;
    b.addEventListener('click',()=>perform(fn));body.append(b);return b;
  }
  async function perform(fn){
    if(pending)return;pending=true;status.textContent='';body.querySelectorAll('button').forEach(b=>{b.disabled=true;});
    try{await fn();}catch(e){status.textContent=e.message||'Please try again.';if(/Daily builder limit|Hourly limit|Builder capacity/i.test(e.message||''))builder()?.notice(e);}
    finally{pending=false;await refresh(false);if(dialog.open)draw(false);}
  }
  async function dismiss(){await save({dismissed:true});builder()?.leave();dialog.close();await refresh();}
  async function refresh(redraw=true){
    if(refreshing)return refreshing;
    refreshing=(async()=>{
      try{
        if(!loaded){record=(await chrome.storage.local.get(KEY))[KEY]||{};loaded=true;}
        if(!builder())return;
        snapshot=await builder().snapshot(record.session);
        if(snapshot.project?.finished&&!record.completed)await save({completed:true});
         
        if(snapshot.hasFinished&&!record.completed)await save({completed:true});
        mount();card.hidden=!visible(record,snapshot);
        progress.hidden=!record.session||record.dismissed||record.completed;
        hint.textContent=snapshot.project?'Your saved project is ready to continue.':'Choose a template, review three scenes, then generate.';
        start.textContent=snapshot.project?'Continue':'Start';
        if(redraw&&dialog.open&&!pending)draw(false);
      }catch{card.hidden=true;}
      finally{refreshing=null;}
    })();return refreshing;
  }
  async function open(event){
    opener=event?.currentTarget||document.activeElement;access=null;await refresh(false);if(!snapshot.ready)return;
    status.textContent='';draw();if(!dialog.open)dialog.showModal();
  }
  async function reset(){
    builder().leave();access=null;await save({session:crypto.randomUUID(),templateId:null,owner:null,dismissed:false});snapshot=await builder().snapshot(record.session);
  }
  function paragraph(text){body.append(node('p',text));}
  function draw(clearStatus=true){
    const focused=body.contains(document.activeElement)?document.activeElement.dataset.guideAction:null;
    if(clearStatus)status.textContent='';body.replaceChildren();
    const at=stage(record,snapshot),p=snapshot.project;
    const labels={templates:'1 · Choose a template',access:'2 · Check access',writing:'3 · Writing your scenes',review:'3 · Review and generate',images:'4 · Review your images',generating:'4 · Generation in progress',done:'5 · Find your videos'};
    body.append(node('strong',labels[at]));
    if(at==='templates'){
      paragraph('Start small: three scenes, using your own Flow account.');
      const grid=node('div',null,'first-project-templates');body.append(grid);
      for(const t of snapshot.templates){const b=action(t.title,async()=>{await reset();await save({templateId:t.id});});grid.append(b);}
      action('See all templates',async()=>{await dismiss();await builder().all();});
    }else if(at==='access'){
      paragraph('AI platform credits and subscriptions are separate. Access checks do not confirm available credits.');
      if(!root.FlowGoogleSignIn?.current?.()?.signedIn){
        paragraph('Sign in to 0xFlow to continue.');action('Sign in to 0xFlow',async()=>{dialog.close();await root.FlowGoogleSignIn.showSignInPopup();await open();});
      }else{
        paragraph(access?.ready?'Flow is ready.':access?.reason||'Check that your signed-in Flow project is open.');
        action('Check access',async()=>{await root.FlowGoogleSignIn.refresh();access=await root.FirstProjectFlow.check();});
        if(access&&!access.ready)action('Open Flow',()=>root.FirstProjectFlow.open());
        if(access?.ready)action('Continue to setup',async()=>{
          const owner=await authorize(record.owner);await save({owner,dismissed:false});
          await builder().choose(record.templateId,owner,record.session);dialog.close();
        });
      }
    }else if(at==='writing'){
      paragraph(p.state==='failed'?'Writing needs attention. Open the project to review the error and retry.':'Your scenes are being written. You can close this guide and return later.');
      action('Open project',async()=>{await builder().view(p.id,record.owner);dialog.close();});
    }else if(at==='generating'){
      paragraph('Follow progress in Control. Keep the panel open. Use Stop in Control to pause the run.');
      action('View progress',()=>{dialog.close();document.getElementById('controlTabBtn')?.click();});
    }else if(at==='done'){
      paragraph('Your video clips are saved. Open the project to review them or assemble an MP4 in Story Workspace.');
      if(p.savedFolders.length){paragraph('Saved to:');for(const folder of p.savedFolders){const text=node('p',folder,'first-project-folder');text.setAttribute('data-no-i18n','');body.append(text);}}
      else paragraph('Open your project or Chrome Downloads to find your saved clips.');
      action('Open project',async()=>{await builder().view(p.id,record.owner);dialog.close();});
      action('Make another',async()=>{await dismiss();await builder().all();});
    }else{
      paragraph(at==='images'?'Review the generated images in your project and approve them before making videos.':'Open your project to review or edit the scenes. Generate each stage when you are ready.');
      if(p.failed)paragraph('Some items need attention. Saved results are kept.');
      action('Review / Edit',async()=>{await builder().view(p.id,record.owner);dialog.close();});
      if(at!=='images'&&p.next&&!p.blocked){
        const label=p.next==='assets'?'Generate reference images':p.next==='scenes'?'Generate scene images':'Generate videos';
        action(label,async()=>{await builder().generate(p.id,record.owner);dialog.close();});
      }
      if(p.blocked)paragraph(p.blocked);
    }
    if(at!=='templates'&&at!=='generating'&&at!=='done')action('Choose another template',reset);
    if(focused)Array.from(body.querySelectorAll('button')).find(b=>b.dataset.guideAction===focused)?.focus();
  }
  root.FirstProject={...core,authorize,refresh,open};
  openButton.addEventListener('click',open);start.addEventListener('click',open);progress.addEventListener('click',open);
   
  card.addEventListener('click',e=>{if(!e.target.closest('button'))void open(e);});
  closeButton.addEventListener('click',()=>perform(dismiss));close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',e=>{e.preventDefault();dialog.close();});
  dialog.addEventListener('close',()=>{if(opener?.isConnected)opener.focus();});
  window.addEventListener('first-project-change',()=>{void refresh();});
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    if(changes[KEY]){record=changes[KEY].newValue||{};loaded=true;}
    if(changes[KEY]||changes.studioAccountRevision||changes.googleAccountRevision)void refresh();
  });
  mount();mountTimer=setInterval(mount,1000);void refresh();
   
  setInterval(()=>{if(!document.hidden&&(dialog.open||record.session&&!record.completed&&!record.dismissed))void refresh();},3000);
})(globalThis);
