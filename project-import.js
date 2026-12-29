 
let projectImportBusy = false;
let dramaImport=null;

function clearDramaImport(){
  dramaImport=null;
  if($('dramaImport'))$('dramaImport').hidden=true;
}

 
 
async function dramaFolder(root){
  if(!root.getFileHandle)return null;
  async function manifest(folder){
    try{return await folder.getFileHandle('0xflow.json');}
    catch(e){if(e.name!=='NotFoundError')throw e;}
  }
  if(await manifest(root))return root;
  try{
    const nested=await root.getDirectoryHandle('0xFlow');
    if(await manifest(nested))return nested;
  }catch(e){if(!['NotFoundError','TypeMismatchError'].includes(e.name))throw e;}
  return null;
}

 
function dramaProfile(plan){
  const seconds=Number(plan.seconds);
  const aspect=({'9:16':'portrait','16:9':'landscape','1:1':'square','4:3':'4:3','3:4':'3:4','21:9':'21:9'})[plan.aspect];
  const id=plan.video_model===undefined?'happywan':plan.video_model;
  const profiles=new Map([
    ['happywan',['HappyWan','happywan',2,45,50]],
    ['happywan-prime',['HappyWan Prime','happywan',2,45,50]],
    ['oxlabs-happywan',['0xLabs HappyWan','oxlabs',8,45,25]],
    ['oxlabs-happywan-prime',['0xLabs HappyWan Prime','oxlabs',8,45,25]],
    ['flow-omni-1.2',['Flow Omni 1.2 Flash','flow',3,15,3]],
    ['flow-veo-lite',['Flow Veo 3.1 Lite','flow',8,8,3]],
    ['grok',['Grok','grok',4,15,3]],
    ['muse-2',['Muse 2','muse',1,30,3]]
  ]);
  if(!profiles.has(id))throw Error('Unknown drama video model. Export again with a supported model.');
  const [label,platform,min,max,limit]=profiles.get(id);
  const supports=n=>Number.isInteger(n)&&n>=min&&n<=max&&(platform!=='grok'||[4,6,8,10,15].includes(n));
  if(!supports(seconds)||typeof aspect!=='string'||(platform!=='happywan'&&!['portrait','landscape'].includes(aspect)))
    throw Error(label+' cannot use the selected duration or aspect ratio.');
  const config={platform,mode:'ingredients-to-video'};
  if(platform==='happywan'){
    Object.assign(config,{happywanDuration:seconds,happywanAspectRatio:aspect,happywanAudio:plan.audio==='on'});
    if(plan.video_model!==undefined)config.happywanTier=id.endsWith('-prime')?'prime':'standard';
  }else if(platform==='oxlabs'){
    Object.assign(config,{oxlabsVideoModel:id.slice(7),oxlabsHappywanDuration:seconds,oxlabsAspectRatio:aspect});
  }else{
    config.aspectRatio=aspect;
    if(platform==='muse')config.museDuration=seconds;
    else config.flowDurationSeconds=seconds;
    if(platform==='flow')config.flowModel=id==='flow-omni-1.2'?'Omni 1.2 Flash':'Veo 3.1 - Lite';
  }
  return {label,config,limit,supports,seconds};
}

async function scanDrama(root){
  async function read(dir,name){
    const text=(await (await (await dir.getFileHandle(name)).getFile()).text()).trim();
    if(!text)throw Error('Empty file: '+name);
    return text;
  }
  const plan=JSON.parse(await read(root,'0xflow.json'));
  if(!['0xflow-drama-v1','0xflow-drama-v2'].includes(plan.format)||!Array.isArray(plan.assets)||!plan.assets.length||
     !Array.isArray(plan.scenes)||!plan.scenes.length||!['on','off'].includes(plan.audio))throw Error('Unsupported 0xFlow drama.');
  if(plan.format==='0xflow-drama-v2'&&(!plan.video_model||plan.scenes.some(s=>!Number.isInteger(s?.seconds))))
    throw Error('Incomplete model or duration settings. Re-export this drama.');
  const {config,seconds,limit,supports,label}=dramaProfile(plan);
  const assets=new Map(),used=new Set(),scenes=[],seen=new Set();
  const prompts=await root.getDirectoryHandle('01_image_prompts');
  const videos=await root.getDirectoryHandle('02_video_prompts');
  for(const {id,kind} of plan.assets){
    if(typeof id!=='string'||!/^\d{2,}_[A-Za-z][A-Za-z0-9_]*$/.test(id)||assets.has(id.toLowerCase())||
       !['cast','location','prop'].includes(kind))throw Error('Invalid or duplicate asset: '+id);
    assets.set(id.toLowerCase(),{id,kind});
  }
  for(const [index,scene] of plan.scenes.entries()){
    const {id,refs,seconds:clip=seconds}=scene;
    const match=typeof id==='string'&&/^E(\d{2,})S\d{2,}$/.exec(id);
    if(!match||seen.has(id)||!Array.isArray(refs)||!refs.length||refs.length>limit||new Set(refs).size!==refs.length)
      throw Error('Invalid scene or references: '+id+'. '+label+' allows up to '+limit+' images per scene.');
    const final=!plan.scenes[index+1]?.id?.startsWith('E'+match[1]+'S');
    if(!supports(clip)||clip>seconds||(!final&&clip!==seconds))throw Error(id+' has an unsupported '+label+' scene length.');
    seen.add(id);
    if(config.platform==='grok'&&refs.length<2)throw Error(id+' needs at least two Grok Ingredients references.');
    for(const key of refs){
      if(typeof key!=='string'||assets.get(key.toLowerCase())?.id!==key)throw Error(id+' has an unknown reference: '+key);
      used.add(key);
    }
    const text=await read(await videos.getDirectoryHandle('EP'+match[1]),id+'.txt');
    const tags=Array.from(text.matchAll(/@([\p{L}\p{N}_-]+)/gu),m=>m[1]);
    if(tags.join(';')!==refs.join(';'))throw Error(id+' reference order differs from the video prompt.');
    if(plan.video_model!==undefined&&(!text.includes('OUTPUT — '+clip+' seconds, '+plan.aspect+', native audio '+plan.audio+'.')||
        !text.split('\n')[1]?.startsWith(label.toUpperCase()+' VIDEO PROMPT — ')))
      throw Error(id+' prompt differs from the selected video model or timing. Re-export the project.');
    const videoMode=config.platform==='happywan'?clip+'s':['flow','grok'].includes(config.platform)?String(clip):'default';
    const entry={text,dramaStem:id,plannedOutputName:id+'.mp4',refs,videoMode,dramaVideo:{config,clip,label}};
    if(config.platform==='oxlabs'&&window.OxLabsEngine.videoSpec(entry,config).duration!==clip)
      throw Error(id+' prompt changes the 0xLabs duration. Check the timing before importing.');
    scenes.push(entry);
  }
  const dir=await root.getDirectoryHandle('00_assets',{create:true});
  for await(const [name,handle] of dir.entries()){
    const match=/^(.+)\.(png|jpe?g|webp)$/i.exec(name);
    const asset=match&&assets.get(match[1].toLowerCase());
    if(!asset||!used.has(asset.id)||handle.kind!=='file')continue;
    if(asset.file)throw Error('Keep just one image for '+asset.id+' in 00_assets.');
    const file=await handle.getFile();
    if(config.platform==='happywan'&&file.size>8*1024*1024)throw Error('Reduce this reference to 8 MB or less for HappyWan: '+name);
    let bitmap;
    try{bitmap=await createImageBitmap(file);}
    catch{throw Error('Replace or remove the unreadable image in 00_assets: '+name);}
    bitmap.close();
    asset.file=file;
    asset.name=asset.id+'.'+match[2].toLowerCase();
  }
  const missing=[],loaded=[];
  for(const asset of assets.values()){
    if(!used.has(asset.id)||asset.file)continue;
    missing.push({dramaStem:asset.id,dramaShape:asset.kind==='cast'?'16:9':plan.aspect,
      text:await read(prompts,asset.id+'.txt'),referenceNames:[]});
  }
  const common={root,title:String(plan.title||root.name),seconds,label,config,count:used.size,total:scenes.length,
    lengths:[...new Set(scenes.map(s=>s.dramaVideo.clip))].map(n=>n+'s').join(' / ')};
  if(missing.length)return {...common,stage:'images',imported:missing,loaded,destination:dir};
  for(const {file,name} of assets.values()){
    if(!file)continue;
    const dataUrl=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);
    });
    loaded.push({name,type:file.type,size:file.size,dataUrl});
  }
  const imported=scenes.map(({refs,...scene})=>({...scene,referenceNames:refs.map(key=>assets.get(key.toLowerCase()).name)}));
  return {...common,stage:'videos',imported,loaded,destination:await root.getDirectoryHandle('03_video_outputs',{create:true})};
}

function dramaStartIssue(){
  const items=queue.filter(q=>q.dramaStem);
  if(!items.length)return '';
  const restored=items.every(q=>q.manualProjectId&&q.dramaVideo);
  if(items.length!==queue.length||(!restored&&(!dramaImport||outputDir!==dramaImport.destination)))
    return 'Import your 0xFlow folder again to restore the output folder and references.';
  if(!items[0].dramaVideo){
    if(settings.mode!=='text-to-image'||settings.manualSheets||settings.imageDownload==='none'||settings.flowOutputCount!==1)
      return 'Use Text to Image, one output, Save image and no storyboard sheets for the missing references.';
  }else{
    for(const item of items){
      const video=item.dramaVideo;
      if(!video||Object.entries(video.config).some(([key,value])=>settings[key]!==value))
        return 'Restore the imported '+items[0].dramaVideo.label+' settings or re-import the folder.';
      if(['flow','grok','happywan'].includes(settings.platform)&&parseInt(item.videoMode,10)!==video.clip)
        return 'Restore the imported scene lengths before starting.';
      if(settings.platform==='oxlabs'&&window.OxLabsEngine.videoSpec(item,settings).duration!==video.clip)
        return 'The 0xLabs request length differs from the imported scene. Review the prompt timing.';
    }
    if(settings.videoResolution==='none')return 'Enable video downloads to save this drama in 03_video_outputs.';
    if(items.some(q=>!q.referenceNames?.length||q.referenceNames.some(name=>!images.some(img=>img.name===name))))
      return 'A drama reference was removed. Import the folder again before starting.';
  }
  return '';
}

async function loadDrama(root){
  if(queue.some(q=>q.happywanRequest||q.oxlabsJobId||q.oxlabsSubmission))
    throw Error('Check the pending provider request in Control before replacing the queue.');
  const data=await scanDrama(root);
  const pictures=data.stage==='images';
  const completed=pictures?[]:await existingProjectOutputs(data.destination,data.imported);
  const next=sanitizeSettings({...settings,manualSheets:false,chainLastFrame:false,flowOutputCount:1,
    ...(pictures?{platform:'flow',mode:'text-to-image',imageDownload:'save',flowParallel:1,flowImageShape:''}
      :{...data.config,videoResolution:'default',autoMatchIngredientImages:true})});
  if(running)throw Error('Stop the active queue before importing.');
  settings=next;images=data.loaded;sheetPrompts=[];
  outputDir=data.destination;outputDirName=root.name+'/'+outputDir.name;
  dramaImport={root,destination:outputDir,stage:data.stage};
  $('promptText').value=data.imported.map(q=>q.text).join('\n\n');
  applyPromptsToQueue(data.imported);
  queue.forEach((q,i)=>Object.assign(q,data.imported[i]));
  for(const {item,name} of completed){
    const q=queue[data.imported.indexOf(item)];
    Object.assign(q,{status:'done',outputName:name,detail:'Already saved in project folder — generation skipped'});
  }
  const message=pictures
    ? (data.count-queue.length)+' of '+data.count+' images found · '+queue.length+' to generate. Press Start, then Check images to prepare '+data.total+' videos.'
    : data.count+' images ready · '+(queue.length-completed.length)+' of '+queue.length+' videos to generate';
  $('dramaTitle').textContent=data.title;
  $('dramaStatus').textContent=data.label+' · '+data.lengths+' · '+message;
  $('checkDramaBtn').hidden=!pictures;
  $('dramaImport').hidden=false;
  $('projectImportStatus').textContent=message;
  loadSettingsIntoForm();renderQueue();schedulePersist();
  $('controlTabBtn').click();
  log('Drama loaded: '+message);
}
document.getElementById('clearProjectBtn').addEventListener('click', () => {
  if (running || projectImportBusy) return;
  resetPanelSession();
  $('projectImportStatus').textContent = 'Project cleared. Select a folder to load another project.';
});
async function scanProjectFolder(root) {
  const files = [];
  async function walk(dir, prefix = '') {
    for await (const [name, handle] of dir.entries()) {
      const path = prefix + name;
      if (handle.kind === 'directory') {
        if (!/^(03_video_outputs|node_modules|\.git|backups)$/i.test(name)) await walk(handle, path + '/');
      } else files.push({path, name, handle});
    }
  }
  await walk(root);
  const normalize = path => String(path || '').replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
  function resolve(path, image = false) {
    const key = normalize(path);
    const candidates = files.filter(f => image ? /\.(png|jpe?g|webp)$/i.test(f.name) : /\.txt$/i.test(f.name));
    let found = candidates.filter(f => normalize(f.path) === key || normalize(f.path).endsWith('/' + key));
    if (!found.length) found = candidates.filter(f => normalize(f.name) === key.split('/').pop());
    if (!found.length && image) {
      const tag = key.match(/(?:char|loc|prop|outfit)_\d+/)?.[0];
      if (tag) found = candidates.filter(f => normalize(f.name).startsWith(tag + '_') || normalize(f.name).startsWith(tag + '.'));
    }
    if (found.length !== 1) throw new Error(`${found.length ? 'Ambiguous' : 'Missing'} project file: ${path}`);
    return found[0];
  }
  const manifests = files.filter(f => /(^|\/)automation_manifest\.csv$/i.test(f.path));
  const plans = files.filter(f => /reference_upload_plan\.csv$/i.test(f.name));
  const entries = [];
  for (const table of manifests.length ? manifests : plans) {
    const rows = P().parseDelimited(await (await table.handle.getFile()).text());
    if (!rows.length) throw new Error(`Empty project manifest: ${table.path}`);
    const headers = rows.shift().map(h => h.trim().toLowerCase());
    for (const cells of rows) {
      const row = Object.fromEntries(headers.map((h,i)=>[h,cells[i] || '']));
      if (manifests.length && String(row.type || '').toLowerCase() !== 'video') continue;
      if (!row.prompt_file && !String(row.scene || '').trim()) throw new Error(`Manifest row needs a prompt_file or scene column: ${table.path}`);
      const part = table.name.match(/part(\d+)/i)?.[1];
      const id = `p${String(row.part || part || 1).padStart(2,'0')}_s${String(row.scene).padStart(2,'0')}`;
      const prompt = row.prompt_file ? resolve(row.prompt_file) : files.find(f => f.name.toLowerCase().startsWith(id + '_') && /\.txt$/i.test(f.name));
      if (!prompt) throw new Error(`Missing prompt for ${id}`);
      entries.push({prompt, refs:(row.reference_order || [row.reference_image,row.character_images].filter(Boolean).join(';')).split(';').map(v=>v.includes('=')?v.slice(v.indexOf('=')+1):v).filter(Boolean), plannedOutputName:row.save_as || row.output_file || ''});
    }
  }
  if (!entries.length) {
    const folder = files.some(f=>f.path.startsWith('02_video_prompts_veo/')) ? '02_video_prompts_veo/' : '02_video_prompts/';
    for (const prompt of files.filter(f => f.path.startsWith(folder) && /\.txt$/i.test(f.name)).sort((a,b)=>a.path.localeCompare(b.path,undefined,{numeric:true}))) entries.push({prompt,refs:[]});
  }
  if (!entries.length) throw new Error('No video prompts found. Use 02_video_prompts, 02_video_prompts_veo, or an automation manifest.');
  const library = new Map(); const imported = [];
  for (const entry of entries) {
    const text = (await (await entry.prompt.handle.getFile()).text()).trim();
    if (!text) throw new Error(`Empty prompt: ${entry.prompt.path}`);
    const refs = new Map();
    for (const reference of entry.refs) { const file = resolve(reference,true); refs.set(file.path,{file,name:file.name}); }
    for (const match of text.matchAll(/@([\p{L}\p{N}_-]+)/gu)) {
       
       
      let file = null;
      for (const ext of ['png', 'jpg', 'jpeg', 'webp']) {
        try { file = resolve(`${match[1]}.${ext}`, true); break; }
        catch (error) { if (/^Ambiguous/.test(error.message)) throw error; }
      }
      if (!file) throw new Error(`Missing project file: ${match[1]}.png/.jpg/.jpeg/.webp (referenced as @${match[1]} in ${entry.prompt.path})`);
      const ext = file.name.match(/\.[^.]+$/)?.[0].toLowerCase() || '.png';
      refs.set(file.path,{file,name:match[1]+ext});
    }
    for (const {file,name} of refs.values()) {
      if (library.has(name) && library.get(name).path !== file.path) throw new Error(`Duplicate image name: ${name}`);
      library.set(name,{...file, name});
    }
    imported.push({text,referenceNames:[...refs.values()].map(r=>r.name),plannedOutputName:entry.plannedOutputName});
  }
  const loaded = [];
  for (const file of library.values()) {
    const blob = await file.handle.getFile();
    const dataUrl = await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
    loaded.push({name:file.name,type:blob.type,size:blob.size,dataUrl});
  }
  return {imported,loaded};
}
async function existingProjectOutputs(destination, items) {
  const completed = [];
  for (const item of items) {
    const current = outputNameForItem(item, 'mp4');
    const legacy = item.plannedOutputName ? item.plannedOutputName.split(/[\\/]/).pop().replace(/[<>:"|?*\x00-\x1f]/g,'_').replace(/\.[^.]+$/, '')+'.mp4' : '';
    for (const name of [...new Set([current,legacy].filter(Boolean))]) {
      let file;
      try { file = await (await destination.getFileHandle(name)).getFile(); }
      catch (error) { if (error.name === 'NotFoundError') continue; throw error; }
       
      if (file.size < 100 * 1024) continue;
      const header = await file.slice(0,512).arrayBuffer();
      if (!P().bufferHasMp4Signature(header)) continue;
      completed.push({item,name});break;
    }
  }
  return completed;
}
document.getElementById('loadProjectBtn').addEventListener('click', async () => {
  if (running||projectImportBusy||startQueue.starting) return;
  const button = document.getElementById('loadProjectBtn'); button.disabled = true;
  projectImportBusy = true;
  $('clearProjectBtn').disabled = true;
  try {
    const root = await window.showDirectoryPicker({mode:'readwrite'});
    $('projectImportStatus').textContent = 'Scanning project…';
    const drama=await dramaFolder(root);
    if(drama){await loadDrama(drama);return;}
    const result = await scanProjectFolder(root);
    const destination = await root.getDirectoryHandle('03_video_outputs',{create:true});
    clearDramaImport();
    images = result.loaded;
    $('promptText').value = result.imported.map(item=>item.text).join('\n\n');
    applyPromptsToQueue(result.imported);
    queue.forEach((item,i)=>Object.assign(item,{referenceNames:result.imported[i].referenceNames,plannedOutputName:result.imported[i].plannedOutputName}));
    outputDir=destination;outputDirName=root.name+'/03_video_outputs';
    const completed = await existingProjectOutputs(destination,queue);
    for (const {item,name} of completed) {
      item.status='done';item.outputName=name;item.detail='Already saved in project folder — generation skipped';
    }
    sheetPrompts=[];renderImages();renderQueue();loadSettingsIntoForm();
    $('projectImportStatus').textContent = `${root.name} · ${queue.length} prompts · ${images.length} reference images · ${completed.length} already saved`;
    log(`Project loaded: ${root.name}; outputs: ${outputDirName}`);
  } catch(error) { if(error.name!=='AbortError') {$('projectImportStatus').textContent=error.message;log(`Project import failed: ${error.message}`);} }
  finally { projectImportBusy=false;button.disabled=running;$('clearProjectBtn').disabled=running;renderQueue(); }
});
document.getElementById('checkDramaBtn').addEventListener('click',async()=>{
  if(!dramaImport||running||projectImportBusy||startQueue.starting)return;
  projectImportBusy=true;
  $('dramaStatus').textContent='Checking saved images…';
  try{await loadDrama(dramaImport.root);}
  catch(error){$('dramaStatus').textContent=error.message;}
  finally{projectImportBusy=false;renderQueue();}
});
