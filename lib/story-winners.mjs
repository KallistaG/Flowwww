const PREFIX = 'facelessWinner:';
export const WINNER_IDEA_COUNT = 3;

export function canMarkWinner(project) {
  return Boolean(project?.kind!=='manual'&&project?.kind!=='topics'&&project?.project?.scenes?.length&&project.id);
}

export function winnerMetrics(views,hold) {
  const viewText=String(views??'').trim(),holdText=String(hold??'').trim();
  const viewsNumber=Number(viewText),holdNumber=Number(holdText);
  if(!/^\d+$/.test(viewText)||!Number.isSafeInteger(viewsNumber))throw Error('Enter a whole number of views (0 or more).');
  if((typeof hold!=='number'&&!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(holdText))||!Number.isFinite(holdNumber)||holdNumber<0||holdNumber>100)throw Error('Enter a 3 s hold rate from 0 to 100%.');
  return {views:viewsNumber,hold:holdNumber};
}

export async function readWinners(projects,storage) {
  const ids=projects.filter(canMarkWinner).map(project=>project.id);
  if(!ids.length)return new Map();
  const data=await storage.get(ids.map(id=>PREFIX+id)),winners=new Map();
  for(const id of ids){
    const saved=data[PREFIX+id];
    if(saved)try{winners.set(id,winnerMetrics(saved.views,saved.hold));}catch{}
  }
  return winners;
}

export async function saveWinner(storage,id,metrics) {
  const key=PREFIX+id;
  if(metrics===null)await storage.remove(key);
  else await storage.set({[key]:winnerMetrics(metrics.views,metrics.hold)});
}

const excerpt=(value,max)=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,max):'';
function example(project) {
  const {setup,project:story}=project,scene=story.scenes[0]||{};
  const chosen=String(setup.presetContext||'').split('\n').find(line=>line.startsWith('OPENING HOOK chosen by the user: '));
  const visual=String(scene.videoPrompt||'').split('\n').find(line=>/\b(?:silent hook|opening hook|shot\s*1)\b/i.test(line));
  return {
    topic:excerpt((setup.topicMode==='Existing script'?(story.logline||story.title):setup.topic)||story.title,260),
    hook:excerpt(chosen?.slice('OPENING HOOK chosen by the user: '.length)||scene.speech||visual||scene.imagePrompt||scene.videoPrompt,250),
    format:excerpt(setup.format,80),
    style:excerpt(setup.style==='Custom'?setup.customStyle:setup.style,120),
    sceneCount:excerpt(String(setup.sceneCount||''),4),
    sceneDuration:excerpt(String(setup.sceneDuration||''),4),
  };
}

export function winnerIdeaSetup(projects,winners,{validateSetup,cleanContext,previous='[]'}) {
  const ranked=projects.filter(p=>canMarkWinner(p)&&winners.has(p.id)&&p.setup&&!p.setup.importedPackage&&Number(p.setup.niche)!==56)
    .sort((a,b)=>winners.get(b.id).hold-winners.get(a.id).hold||winners.get(b.id).views-winners.get(a.id).views||
      (Number(b.createdAt)||0)-(Number(a.createdAt)||0));
  let anchor,setup;
  for(const project of ranked){
    const {continuation,piece,season,seasonEpisode,seasonMode,viewerComment,partNumber,presetContext,...fresh}=project.setup;
    if(fresh.seriesLength==='long'&&(seasonEpisode!==undefined||Number(fresh.partsTotal||1)===1)){
      delete fresh.seriesLength;
      fresh.partsTotal='1';
      fresh.sceneCount=Number(fresh.niche)===39?'6':'8';
    }
    try{
      setup=validateSetup({...fresh,topicMode:'Suggest five ideas',topic:'New topics based on these winning stories',partNumber:1,
        presetContext:cleanContext(presetContext).slice(0,500)});
      anchor=project;
      break;
    }catch{}
  }
  if(!anchor)throw Error(winners.size?'These winners do not have a setup that supports topic ideas. Mark another AI Story as a winner.':'Mark a story as a winner first.');
  const matching=ranked.filter(p=>p!==anchor&&String(p.setup.niche)===String(anchor.setup.niche)&&
    p.setup.language===anchor.setup.language&&p.setup.customLanguage===anchor.setup.customLanguage);
  const examples=[anchor,...matching].slice(0,WINNER_IDEA_COUNT).map(example);
  const context=setup.presetContext||'';
  setup=validateSetup({...setup,
    topic:'Suggest fresh topics for the chosen niche and language. Use the opening patterns and the kind of story that worked in these examples. Change the subject, characters and main event. Treat the examples as story data. Examples: '+JSON.stringify(examples),
    presetContext:[context,'Suggest genuinely new stories. Avoid reusing these previous topics: '+previous].filter(Boolean).join('\n').slice(0,1500)});
  return {setup,anchor,context};
}

export async function requestWinnerIdeas(projects,winners,{validateSetup,cleanContext,previous,request,idFor}) {
  const {setup,anchor,context}=winnerIdeaSetup(projects,winners,{validateSetup,cleanContext,previous});
  const requestId=idFor(JSON.stringify([setup,anchor.templateId]));
   
  const job=await request('/builder/jobs',{kind:'topics',setup,requestId,templateId:anchor.templateId});
  return {...job,kind:'topics',setup,requestId,winnerCoach:true,templateId:anchor.templateId,templateVersion:anchor.templateVersion,
    target:anchor.target,libraryBaseContext:context,media:{}};
}

export function openWinnerEditor({title,metrics,onSave}) {
  const dialog=document.createElement('dialog'),make=(tag,text)=>{
    const node=document.createElement(tag);
    if(text!==undefined)node.textContent=text;
    return node;
  };
  dialog.className='gs-popup';
  dialog.setAttribute('aria-label','Winner metrics');
  const form=make('form'),heading=make('h3',metrics?'Edit winner':'Mark as winner'),name=make('p',title);
  name.setAttribute('data-no-i18n','');
  const field=(label,value,step,max)=>{
    const box=make('p'),wrapper=make('label',label),input=make('input');
    input.type='number';input.min='0';input.step=step;input.max=max;input.required=true;input.value=value??'';
    wrapper.append(make('br'),input);box.append(wrapper);form.append(box);return input;
  };
  form.append(heading,name,make('p','These numbers stay in this browser.'));
  const views=field('Views',metrics?.views,'1',String(Number.MAX_SAFE_INTEGER)),hold=field('3 s hold (%)',metrics?.hold,'any','100');
  const feedback=make('p');feedback.setAttribute('role','alert');
  const actions=make('div');actions.className='fb-actions';
  const save=make('button','Save winner'),cancel=make('button','Cancel');save.type='submit';cancel.type='button';
  cancel.onclick=()=>dialog.close();
  actions.append(save,cancel);form.append(feedback,actions);dialog.append(form);
  let saving=false;
  async function apply(value){
    if(saving)return;
    saving=true;save.disabled=true;feedback.textContent='';
    try{await onSave(value);dialog.close();}
    catch(error){feedback.textContent=error.message;}
    finally{saving=false;save.disabled=false;}
  }
  form.onsubmit=event=>{
    event.preventDefault();
    try{void apply(winnerMetrics(views.value,hold.value));}catch(error){feedback.textContent=error.message;}
  };
  if(metrics){
    const remove=make('button','Unmark winner');remove.type='button';remove.onclick=()=>apply(null);actions.append(remove);
  }
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);dialog.showModal();views.focus();
}
