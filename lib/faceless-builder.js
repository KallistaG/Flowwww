(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FacelessBuilder = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  const VERSION = 1;
   
   
   
  const isDrama=n=>[34,36,37,38,39,40,58,61].includes(Number(n));
  const DRAMA_WORLD_OPTIONS=[
    {key:'castSize',label:'Cast size',options:['Compact','Normal','Big'],defaultValue:'Normal'},
    {key:'placeCount',label:'Places',options:['Few','Normal','Many'],defaultValue:'Normal'}
  ];
  function dramaWorldLimits(setup){
    const drama=isDrama(setup?.niche),cast=drama?setup.castSize:undefined,places=drama?setup.placeCount:undefined;
    return {cast:cast==='Compact'?4:cast==='Big'?12:8,places:places==='Few'?4:places==='Many'?10:6,
      looks:cast==='Big'?40:24,custom:Boolean(cast&&cast!=='Normal'||places&&places!=='Normal'),
      larger:cast==='Big'||places==='Many'};
  }
  const projectAssetLimit=a=>a.importedPackage||dramaWorldLimits(a).larger?40:isLong(a)||a.reverseVideo?20:12;
  const continuityAssetLimit=(a,long=isLong(a))=>dramaWorldLimits(a).larger?40:long?24:12;
  const isWorldDrama=n=>[58,61].includes(Number(n));
   
  const ANIME_STORIES=['Auto','Everyday drama','Folk tale','Fantasy adventure','Original fantasy world'];
  const ANIME_DRAMA_LOOK='hand-painted 2D anime storybook illustration (clean ink line art, soft cel shading with painted gradients, large expressive anime eyes and strongly readable emotions, richly painted detailed backgrounds, warm golden glowing light with soft sparkles and bokeh, saturated warm colors with magenta and violet accents; not a photograph, not photorealistic, not 3D)';
  const LANGUAGES=['English','Tagalog','English and Tagalog','Spanish','Portuguese','French','German','Vietnamese','Indonesian','Thai','Hindi','Korean','Japanese','Chinese (Mandarin)','Arabic','Bangla','Urdu','Romanian','Burmese','Custom'];
   
   
  const TAGALOG_DRAMA_LANGUAGES=['Tagalog','English and Tagalog','English'];
  const languagesFor=niche=>Number(niche)===70?['English']:Number(niche)===34?TAGALOG_DRAMA_LANGUAGES:LANGUAGES;
  const DRAMA_COUNTRIES=['Auto (match the language)','United States','United Kingdom','Mexico','Spain','Brazil','France','Germany','Vietnam','Indonesia','Thailand','India','South Korea','Japan','China','Egypt','Nigeria','Philippines','Bangladesh','Pakistan','Romania','Myanmar','Custom'];
  const LANGUAGE_COUNTRY={English:'United States',Tagalog:'Philippines','English and Tagalog':'Philippines',Spanish:'Mexico',Portuguese:'Brazil',French:'France',German:'Germany',Vietnamese:'Vietnam',Indonesian:'Indonesia',Thai:'Thailand',Hindi:'India',Korean:'South Korea',Japanese:'Japan','Chinese (Mandarin)':'China',Arabic:'Egypt',Bangla:'Bangladesh',Urdu:'Pakistan',Romanian:'Romania',Burmese:'Myanmar'};
   
  const COUNTRY_LANGUAGE={'United States':'English','United Kingdom':'English',Mexico:'Spanish',Spain:'Spanish',Brazil:'Portuguese',France:'French',Germany:'German',Vietnam:'Vietnamese',Indonesia:'Indonesian',Thailand:'Thai',India:'Hindi','South Korea':'Korean',Japan:'Japanese',China:'Chinese (Mandarin)',Egypt:'Arabic',Nigeria:'English',Philippines:'Tagalog',Bangladesh:'Bangla',Pakistan:'Urdu',Romania:'Romanian',Myanmar:'Burmese'};
  const countryLanguage=country=>COUNTRY_LANGUAGE[country]||null;
   
   
  const NEW_NAMED_LANGUAGES=['Romanian','Burmese'],NEW_NAMED_COUNTRIES=['Romania','Myanmar'];
  const compatibleLanguageSetup=a=>!a||!NEW_NAMED_LANGUAGES.includes(a.language)&&!NEW_NAMED_COUNTRIES.includes(a.dramaCountry)?a:({...a,...(NEW_NAMED_LANGUAGES.includes(a.language)?{language:'Custom',customLanguage:a.language}:{}),...(NEW_NAMED_COUNTRIES.includes(a.dramaCountry)?{dramaCountry:'Custom',customCountry:a.dramaCountry}:{})});

   
   
   
  const HAN=/[㐀-鿿豈-﫿]/g,KANA=/[぀-ヿ]/g,SEA=/[ก-ฮກ-ຮက-ဪក-ឳ]/g;
  const NO_SPACE=/[฀-໿က-႟ក-៿぀-ヿ㐀-鿿豈-﫿]/,CJK=/[぀-ヿ㐀-鿿豈-﫿]/;
   
   
   
  const SCRIPT_HEADING=/^\s*(?:(?:scene|eksena|shot|part|bahagi)\s*(?:\d+|[ivx]+)\b|int\.|ext\.).*$/iu;
  const SPEAKER_LABEL=/^\s*[\p{L}\p{M}](?:[\p{L}\p{M}\p{N} .'’-]{0,28}[\p{L}\p{M}.])?\s*(?:\([^)]{0,40}\))?\s*:(?!\d)\s*/u;
  function spokenScript(text){
    return String(text||'').split(/\r?\n/).filter(l=>!SCRIPT_HEADING.test(l)).map(l=>l.replace(SPEAKER_LABEL,'').replace(/\([^)]*\)|\[[^\]]*\]/g,' ')).join(' ').replace(/\s+/g,' ').trim();
  }
  const scriptLetters=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu,'');
  function sameScript(speeches,script){
    const said=speeches.join(' ').replace(/\s+/g,' ').trim();
    if(said===String(script||'').replace(/\s+/g,' ').trim())return true;
     
    const names=new Set(String(script||'').split(/\r?\n/).map(l=>(l.match(SPEAKER_LABEL)||[''])[0].replace(/\([^)]*\)|:/g,'').replace(/\s+/g,' ').trim().toLowerCase()).filter(Boolean));
    const unlabel=t=>{
      const parts=spokenScript(t).split(':');
      return parts.map((seg,i)=>{
        if(i===parts.length-1)return seg;
        const w=seg.trim().split(/\s+/);
        for(let k=1;k<=4&&k<=w.length;k++)if(names.has(w.slice(-k).join(' ').toLowerCase()))return w.slice(0,-k).join(' ');
        return seg;
      }).join(' ');
    };
    return scriptLetters(speeches.map(unlabel).join(' '))===scriptLetters(spokenScript(script));
  }
  function spokenWords(text){
    let n=0;for(const token of String(text||'').trim().split(/\s+/).filter(Boolean)){const han=(token.match(HAN)||[]).length,kana=(token.match(KANA)||[]).length,sea=(token.match(SEA)||[]).length;n+=han||kana||sea?Math.max(1,Math.round(han/1.5+kana/2.5+sea/2.5)):1;}
    return n;
  }
   
   
  function joinNoSpaceWords(line){
    const tokens=String(line||'').trim().split(/\s+/).filter(Boolean);if(tokens.length<2)return String(line||'').trim();
    const sea=tokens.filter(t=>(t.match(SEA)||[]).length),wordSpaced=sea.length>=3&&sea.reduce((n,t)=>n+(t.match(SEA)||[]).length,0)/sea.length<=3.5;
    let out=tokens[0];
    for(let i=1;i<tokens.length;i++){const a=tokens[i-1].slice(-1),b=tokens[i][0],join=(CJK.test(a)&&CJK.test(b))||(wordSpaced&&NO_SPACE.test(a)&&NO_SPACE.test(b));out+=(join?'':' ')+tokens[i];}
    return out;
  }
   
  function storyCulture(a){
    if(!isWorldDrama(a?.niche))return '';
    if(a.dramaCountry==='Custom')return String(a.customCountry||'').replace(/\s+/g,' ').trim().slice(0,120);
    if(a.dramaCountry&&a.dramaCountry!=='Auto (match the language)')return a.dramaCountry;
    if(a.language==='Custom')return 'the country where '+String(a.customLanguage||'the viewer language').replace(/\s+/g,' ').trim().slice(0,80)+' is mainly spoken';
    return LANGUAGE_COUNTRY[a.language]||'United States';
  }
   
   
   
  const NARRATION_OPTIONS=['Original video audio','AI narrator'],NARRATOR_NICHES=[59,60,63,69];
  const requiresProNiche=n=>Number(n)===69;
  const narrationEligible=a=>!isDrama(a?.niche)&&![35,41,42,55,56,57,64,67,68,70].includes(Number(a?.niche))&&(['B-roll with narration','Hands-only process'].includes(a?.format)||NARRATOR_NICHES.includes(Number(a?.niche)));
  const isFormatNiche=n=>((Number(n)>=41&&Number(n)<=55)||[59,60,63,64,69].includes(Number(n)))&&Number.isInteger(Number(n));
   
  const voiceRate=a=>Number(a?.niche)===70?2.75:[63,69].includes(Number(a?.niche))?(a?.narration==='AI narrator'?3.4:3.0):a?.narration==='AI narrator'?3.2:2.5;
   
   
   
  const LONG_SCENES=['10','12','14','16','18'],PIECE_MAX=6,STICK_FIGURES=['Clothed cartoon','Classic line'];
  const COUNTER_SETTINGS=['Auto','Counter','Kitchen Table','Office Breakroom','Seminar Stage','Garage Bench','Era Snap Walk'];
  const counterCast=setting=>['Counter','Office Breakroom','Seminar Stage'].includes(setting)?['Lynx','Pug','Opossum']:['Lynx','Pug'];
  const counterHistory=scene=>/^(?:HISTORY|TV) WORLD LOCK\s*[—–-]/m.test(scene.videoPrompt);
  function counterSetting(a,project){
    const selected=a.counterSetting||'Counter';
    if(!COUNTER_SETTINGS.includes(selected))throw Error('Check: Setting');
    const marked=(project?.scenes||[]).flatMap(s=>[s.imagePrompt,s.videoPrompt].flatMap(p=>[...String(p||'').matchAll(/^SETTING\s*[—–-]\s*([^\r\n]+)/gm)].map(m=>m[1].trim())));
    if(marked.some(s=>s==='Auto'||!COUNTER_SETTINGS.includes(s))||new Set(marked).size>1)throw Error('Midnight Counter Secrets must use one setting for the whole story.');
     
    const resolved=selected==='Auto'?(marked[0]||'Counter'):selected;
    if(!resolved||(marked.length&&marked[0]!==resolved))throw Error('Midnight Counter Secrets must state its chosen setting.');
    if(selected==='Auto'&&marked.length&&(project?.scenes||[]).some(s=>[s.imagePrompt,s.videoPrompt].some(p=>!String(p||'').includes('SETTING — '+resolved))))throw Error('Auto must state SETTING — '+resolved+' in every scene image and video prompt.');
    if(counterCast(resolved).length===2&&/\bopossum\b/i.test(JSON.stringify(project)))throw Error('Two-character settings must not mention Opossum anywhere.');
    return resolved;
  }
  const isLong=a=>a?.seriesLength==='long';
   
   
  const REVERSE_SCENES=Array.from({length:18},(_,i)=>String(i+1)),reverseVideo=a=>a?.reverseVideo===true&&Number(a.niche)===34&&!isLong(a);
  function pieceSizes(count){const n=Number(count),k=Math.ceil(n/PIECE_MAX),base=Math.floor(n/k);return Array.from({length:k},(_,i)=>base+(i<n%k?1:0));}
  function steps(a = {}) {
    const n = Number(a.niche);
    const list = [
      {key:'niche', label:'Choose your niche', type:'niche'},
      {key:'topicMode', label:'How would you like to start?', options:['Suggest five ideas','Existing topic','Existing script','Creative brief','Reference description']},
      {key:'topic', label:a.topicMode === 'Existing script' ? 'Paste your exact script' : 'What is your video about?', type:'text'},
      {key:'language', label:'Viewer language', options:LANGUAGES}
    ];
    if(isWorldDrama(n))list.push({key:'dramaCountry',label:'Story country',options:DRAMA_COUNTRIES});
    if(isWorldDrama(n)&&a.dramaCountry==='Custom')list.push({key:'customCountry',label:'Which country or culture?',type:'text'});
    if(isDrama(n))list.push(...DRAMA_WORLD_OPTIONS.map(s=>({...s,options:[...s.options]})));
    if(n===61)list.push({key:'animeStory',label:'Story world',options:ANIME_STORIES});
    if(n===67)list.push({key:'counterSetting',label:'Setting',options:COUNTER_SETTINGS});
     
    if(n===60)list.push({key:'stickFigure',label:'Stick figure',options:STICK_FIGURES});
    if(n===57)list.push({key:'kitchenMode',label:'Video type',options:['Food & body tips','Herbal tips',...(['Simple recipe','Preparation tip','Food explanation'].includes(a.kitchenMode)?[a.kitchenMode]:[])]},{key:'kitchenVoice',label:'Presenter voice',options:['Male','Female']});
    if (n===56)list.push({key:'ugcProductName',label:'Product name',type:'text'},{key:'ugcDescription',label:'What does your product do?',type:'text'},{key:'ugcTheme',label:'Ad theme',options:['Problem → solution','Product demonstration','Unboxing / first look','Everyday lifestyle','Offer / promotion']},{key:'ugcLocation',label:'Location',options:['Auto','Bedroom / vanity','Kitchen','Living room','Desk / workspace','Outdoor','Custom']});
    if(n===56&&a.ugcLocation==='Custom')list.push({key:'ugcCustomLocation',label:'Describe the location',type:'text'});
    if (a.language === 'Custom' && n !== 70) list.push({key:'customLanguage', label:'Which language?', type:'text'});
    if ([16,17,18,19,20].includes(n)) list.push({key:'topicLane',label:'Choose the host’s topic lane',type:'text'});
    if ([27,29,31,32].includes(n)) list.push({key:'special', label:({27:'Describe your custom niche',29:'Which object will speak?',31:'Describe your recurring character',32:'Real speaker or AI speaker? Describe them.'})[n],type:'text'});
    if (n === 28) list.push({key:'lyrics',label:'Paste the song lyrics (music is exported as notes only)',type:'text'});
    if (n === 33) list.push({key:'sources',label:'Paste source URLs and relevant excerpts',type:'text'});
     
     
     
     
    const longEpisode=isLong(a)&&(a.seasonMode===true||a.seasonEpisode!==undefined);
    if(isDrama(n))list.push({key:'partsTotal',label:longEpisode?'10-episode season · long episodes':isLong(a)?'Long series · 3 or 4 parts':'Story type · 1 = Standalone, 2 / 3 = Series',options:longEpisode?['1']:isLong(a)?['3','4']:['1','2','3']});
     
    list.push({key:'sceneDuration',label:'Scene length · Veo: 8s · Gemini / Omni: 8s or 10s · 15s: Omni 1.2, Grok, Vids, Higgsfield, Muse · 20s / 30s: Higgsfield or Muse · 8–30s: HappyWan on 0xLabs',options:['8','10','15','20','30']},
      {key:'sceneCount',label:isDrama(n)&&isLong(a)?'How many scenes per part?':'How many scenes?',options:reverseVideo(a)?REVERSE_SCENES:isDrama(n)&&a.piece?['3','4','5','6','7','8']:isDrama(n)&&isLong(a)?LONG_SCENES:isFormatNiche(n)?['3','4','5','6','8','10']:n===35?['2','3']:n===39?['3','4','5','6']:isDrama(n)?['6','7','8']:['3','5','6','8','10']},
      {key:'format',label:'Visual format',options:n===57?['Character host and B-roll']:['Hands-only process','B-roll with narration','Character host and B-roll','Cinematic story']});
    if (![14,15,16,17,18,19,20,22,30,33].includes(n)) list.push({key:'style',label:'Visual style',options:n===39?['Claymation']:n===61?['Anime']:[59,60,63,69].includes(n)?['Flat illustration']:n===64?['Photorealistic cinematic']:[36,37,40].includes(n)?['Stylized 3D']:n===38?['Anime','Stylized 3D']:['Photorealistic cinematic','Stylized 3D','Anime','Flat illustration','Documentary','Painterly','Cyberpunk','Custom']});
    if (a.style === 'Custom') list.push({key:'customStyle',label:'Describe the visual style',type:'text'});
    list.push({key:'imageMode',label:'How will you create the images?',options:['Extension image queue','Manual image upload','Prompts only']},
      {key:'exportProfile',label:'Video reference mode',options:n===57?['Scene image + video','Image prompts only']:['Scene image + video','Recurring assets + video','Image prompts only']},
      {key:'destination',label:'Keep your project',options:['Save in extension and export JSON','Save in extension']});
    if(n===67){
      list.find(s=>s.key==='style').options=['Flat illustration'];
      list.find(s=>s.key==='format').options=['Cinematic story'];
      list.find(s=>s.key==='sceneDuration').options=['8','10'];
      list.find(s=>s.key==='sceneCount').options=['6','8','10','12'];
    }
    if(n===68){
      list.find(s=>s.key==='style').options=['Photorealistic cinematic'];
      list.find(s=>s.key==='format').options=['Character host and B-roll'];
      list.find(s=>s.key==='sceneDuration').options=['8','10'];
      list.find(s=>s.key==='sceneCount').options=['5','6','8'];
    }
    if(n===62||n===65||n===66){
      list.find(s=>s.key==='style').options=n===66?['Flat illustration']:['Stylized 3D'];
      list.find(s=>s.key==='format').options=['B-roll with narration'];
      list.find(s=>s.key==='sceneDuration').options=['8','10'];
    }
    if(n===70){
      list.find(s=>s.key==='language').options=['English'];
      list.find(s=>s.key==='format').options=['Character host and B-roll'];
      list.find(s=>s.key==='style').options=['Bold comic cartoon','Flat illustration','Stylized 3D','Anime','Custom'];
      list.find(s=>s.key==='sceneDuration').options=['8','10'];
      list.find(s=>s.key==='sceneCount').options=['1','2','3'];
    }
     
    if(n===63||n===69){
      list.find(s=>s.key==='format').options=['B-roll with narration'];
      list.find(s=>s.key==='sceneDuration').options=['8','10'];
      list.find(s=>s.key==='sceneCount').options=['4','6','8'];
    }
     
    if(n===64){
      list.find(s=>s.key==='format').options=['Cinematic story'];
      list.find(s=>s.key==='sceneDuration').options=['8','10'];
      list.find(s=>s.key==='sceneCount').options=['6','8','10'];
       
      const mode=list.find(s=>s.key==='topicMode');if(mode)mode.options=mode.options.filter(o=>o!=='Existing script');
    }
    return list;
  }
   
  function importedSetup(a){
     
     
    const count=Number(a.sceneCount),flex=a.sceneLengths==='flex',cast=a.libraryCast===true&&a.exportProfile==='Scene image + video';
    if(!Number.isInteger(count)||count<1||count>60)throw Error('An imported project has 1 to 60 scenes.');
    if(!['Scene image + video','Recurring assets + video'].includes(a.exportProfile))throw Error('Invalid imported project type.');
    if(!['8','10'].includes(String(a.sceneDuration))||(flex&&String(a.sceneDuration)!=='10'))throw Error('Invalid imported scene length.');
    return {importedPackage:true,niche:'0',topicMode:'Reference description',topic:String(a.topic||'Imported story').slice(0,300),language:'As written',sceneDuration:String(a.sceneDuration),sceneCount:String(count),format:'Cinematic story',partsTotal:'1',partNumber:1,style:'As written',imageMode:'Extension image queue',exportProfile:a.exportProfile,destination:'Save in extension',imageWorkflow:a.exportProfile==='Recurring assets + video'||cast?'Reference images first':'Direct scene frames',...(flex?{sceneLengths:'flex'}:{}),...(cast?{libraryCast:true}:{})};
  }
   
   
  const SHOP_ANGLES=[
    {id:'problem',label:'Problem → solution',theme:'Problem → solution'},
    {id:'demo',label:'Close-up demo',theme:'Product demonstration'},
    {id:'sulit',label:'"Sulit" price breakdown',theme:'Offer / promotion'},
    {id:'skeptic',label:'Skeptic test',theme:'Product demonstration'},
    {id:'question',label:'Answer a buyer question',theme:'Everyday lifestyle'}
  ];
  const SHOP_FIELDS=['ugcProductName','ugcDescription','ugcOffer','ugcCTA','ugcAudience','ugcBuyerQuestion'];
  const SHOP_BODY='skin|face|mukha|acne|pimples?|tigyawat|weight|timbang|body|katawan|wrinkles?|kulubot|whiten\\w*|pumuti|hair loss|pagkalagas|belly|tiyan|fat|taba|eye ?bags?|dark spots?|peklat|scars?';
  const SHOP_DISEASE='cancer|kanser|diabetes|diabetis|high blood|hypertension|altapresyon|arthritis|rayuma|gout|asthma|hika|tumou?r|bukol|cyst|kidney stones?|covid|stroke|heart disease|sakit sa puso|ulcers?|psoriasis|eczema|acne|pimples?|tigyawat|wounds?|sugat|infections?|impeksyon|fungus|buni|an-an|migraine|insomnia|depression|anxiety|sakit|illness|disease';
  const SHOP_BEFORE_AFTER='before\\s*(?:and|&|\\/|-|vs\\.?)?\\s*after';
  const SHOP_BLOCK=[
    [new RegExp('\\b(?:cures?|cured|curing|heals?|healing|treats?|treating|reverses?|prevents?|gamot sa|gamot para sa|lunas sa|panlunas|nagpapagaling|pampagaling|pinapagaling|gumagaling)\\b[^.!?\\n]{0,40}\\b(?:'+SHOP_DISEASE+')\\b','i'),'Health cure claim: a product video cannot say it cures, treats or prevents an illness.'],
    [new RegExp('\\b'+SHOP_BEFORE_AFTER+'\\b[^.!?\\n]{0,40}\\b(?:'+SHOP_BODY+')\\b|\\b(?:'+SHOP_BODY+')\\b[^.!?\\n]{0,40}\\b'+SHOP_BEFORE_AFTER+'\\b','i'),'Before/after result on body, face or skin: shops do not allow it in product videos.'],
    [/\b(?:lose|losing|lost|bawas|magbawas|pumayat|papayat|pumapayat|burn)\b[^.!?\n]{0,30}\d+\s*(?:kg|kgs|kilos?|lbs?|pounds)\b/i,'Weight-loss number: promising kilos lost is a health claim.']
  ];
  const SHOP_REWRITE=[
    [/(?:\b100\s*%\s*(?:guaranteed|effective|sure|safe|legit)\b|\bguarantee[sd]?\b|\bgarantisado\b|\bsure na sure\b|\bsiguradong (?:effective|epektibo|gagana)\b)/gi,'"Guaranteed" and "100%" promises were removed: shops treat them as claims you must prove.'],
    [/\b(?:no side effects?|walang side effects?|walang masamang epekto|instant results?|permanent(?:ly)? (?:results?|whitening)|miracle|himala)\b/gi,'Miracle, instant or "no side effects" promises were removed.'],
    [/\b(?:today only|ngayon lang|ngayong araw lang|limited time(?: only)?|last day|huling araw|last stocks?|huling stocks?|ubos na|mauubos na|until midnight|hurry|bilisan)\b[!.]*/gi,'Rush words were removed ("today only", "last stock"): say them only when the shop page really shows it.']
  ];
  const SHOP_DISCOUNT=/\d+\s*%\s*(?:off|discount|bawas)|\b(?:was|dating|from)\s*(?:₱|php\s?|p)\d|\b(?:sale|discount|diskwento|voucher|free shipping|libreng shipping|libre|free gift|buy\s*1\s*take\s*1|b1t1)\b/i;
  function shopClaimCheck(fields,{offerConfirmed=false}={}){
    const out={},blocked=[],changed=[];
    for(const [key,value] of Object.entries(fields||{})){
      let text=String(value??'');
      for(const [re,reason] of SHOP_BLOCK){const m=text.match(re);if(m)blocked.push({field:key,phrase:m[0].trim(),reason});}
      if(!offerConfirmed){const m=text.match(SHOP_DISCOUNT);if(m)blocked.push({field:key,phrase:m[0].trim(),reason:'Discount or free offer: tick "This offer is on the shop page now", or remove it.'});}
      let edited=false;
      for(const [re,reason] of SHOP_REWRITE){const hits=text.match(re);if(hits){text=text.replace(re,'');edited=true;changed.push({field:key,phrase:hits.map(h=>h.trim()).join(', '),reason});}}
      if(edited)text=text.split('\n').map(l=>l.replace(/[ \t]{2,}/g,' ').replace(/ +([,.!?])/g,'$1').replace(/([.!?])[\s.!?]*[.!?]/g,'$1').replace(/^[\s,.!-]+(?=\S)/,'').replace(/(^|[.!?]\s+)([a-z])/g,(m,p,c)=>p+c.toUpperCase()).replace(/^[\s,.!-]+$/,'').trim()).filter((l,i,all)=>l||all[i-1]).join('\n').trim();
      out[key]=text;
    }
    return {fields:out,blocked,changed,ok:!blocked.length};
  }
  function validateSetup(a) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) throw Error('Complete the guided setup first.');
    if(a.backgroundLife!==undefined&&(a.importedPackage===true||!isDrama(a.niche)))throw Error('Background life is for drama stories only.');
    if(a.importedPackage===true)return importedSetup(a);
    if(a.seriesLength!==undefined&&a.seriesLength!==''&&a.seriesLength!==null&&(!isDrama(a.niche)||a.seriesLength!=='long'))throw Error('Long series are for drama stories only.');
    if(a.seasonEpisode!==undefined&&!isDrama(a.niche))throw Error('10-episode season planner is for drama stories only.');
    if(isDrama(a.niche))a={...a,partsTotal:String(a.partsTotal||1)};
    if(Number(a.niche)===61&&!a.animeStory)a={...a,animeStory:'Auto'};
    if(Number(a.niche)===60&&!a.stickFigure)a={...a,stickFigure:'Clothed cartoon'};  
    if(Number(a.niche)===67&&!a.counterSetting)a={...a,counterSetting:'Counter'};  
    if (!Number.isInteger(Number(a.niche)) || Number(a.niche)<1 || Number(a.niche)>70) throw Error('Choose a valid niche.');
    if(Number(a.niche)===70&&String(a.language??'').trim()!=='English')throw Error('Dad Joke Shorts is English only.');
    const fields=steps(a);
    for (const s of fields) {
      const v = String(a[s.key] === undefined ? s.defaultValue??'' : a[s.key]??'').trim();
      if (!v || v.length > 24000 || (s.options && !s.options.includes(v))) throw Error('Check: '+s.label);
    }
    const result=Object.fromEntries(fields.filter(s=>s.defaultValue===undefined||a[s.key]!==undefined).map(s => [s.key, String(a[s.key]).trim()]));
     
     
    if(result.topicMode==='Existing script'&&!isLong(a)&&Number(a.partsTotal||1)===1){
      const words=spokenWords(spokenScript(result.topic)),scenes=Number(result.sceneCount),seconds=Number(result.sceneDuration),fit=Math.floor(scenes*seconds*voiceRate({...result,narration:a.narration}));
      if(scenes>0&&seconds>0&&words>fit)throw Error('Your script has about '+words+' words, but '+scenes+' scenes of '+seconds+' seconds fit only about '+fit+' spoken words. Shorten the script, or choose more or longer scenes.');
    }
     
     
    if(a.presetContext){if(typeof a.presetContext!=='string')throw Error('Invalid template context.');const castAt=a.presetContext.search(/(?:^|\n)SAVED CHARACTER CAST:/),max=castAt>=0&&castAt<=2000?4000:2000;if(a.presetContext.length>max)throw Error('Invalid template context.');result.presetContext=a.presetContext.trim();}
    if(a.narration!==undefined&&a.narration!==''&&a.narration!==null){if(!NARRATION_OPTIONS.includes(a.narration))throw Error('Check: Audio');if(a.narration==='AI narrator'){if(!narrationEligible(a))throw Error('AI narrator is for off-screen narration (B-roll or hands-only videos), not visible speakers.');result.narration='AI narrator';}}
    if(Number(a.niche)===56){
      if(a.topicMode!=='Creative brief'||a.exportProfile!=='Scene image + video'||a.imageWorkflow!=='Reference images first'||!['Hands-only process','B-roll with narration','Character host and B-roll'].includes(a.format))throw Error('UGC requires a product brief and Scene image + video with reference images first.');
      if(a.ugcVoice!==undefined){if(!['Male','Female'].includes(a.ugcVoice))throw Error('Choose Male or Female for the UGC voice.');result.ugcVoice=a.ugcVoice;}
      for(const key of ['ugcAudience','ugcOffer','ugcCTA','ugcPresenter']){if(a[key]!==undefined&&(typeof a[key]!=='string'||a[key].length>1500))throw Error('Invalid product brief.');if(a[key])result[key]=a[key].trim();}
      if(result.ugcProductName.length>120||result.ugcDescription.length>4000||(result.ugcCustomLocation||'').length>1500)throw Error('Product brief is too long.');
       
       
      if(a.ugcAngle!==undefined){
        if(!SHOP_ANGLES.some(x=>x.id===a.ugcAngle))throw Error('Choose a Shop video angle.');result.ugcAngle=a.ugcAngle;
        const photos=Number(a.ugcPhotoCount??1);if(!Number.isInteger(photos)||photos<1||photos>4)throw Error('Use 1 to 4 product photos.');result.ugcPhotoCount=photos;
        if(a.ugcBuyerQuestion!==undefined&&a.ugcBuyerQuestion!==''){if(typeof a.ugcBuyerQuestion!=='string'||a.ugcBuyerQuestion.length>300)throw Error('Keep the buyer question under 300 characters.');const q=a.ugcBuyerQuestion.replace(/https?:\/\/\S+|www\.\S+/gi,'').replace(/\s+/g,' ').trim();if(q)result.ugcBuyerQuestion=q;}
        if(a.ugcOfferConfirmed===true)result.ugcOfferConfirmed=true;
        const check=shopClaimCheck(Object.fromEntries(SHOP_FIELDS.filter(k=>result[k]).map(k=>[k,result[k]])),{offerConfirmed:result.ugcOfferConfirmed===true});
        if(!check.ok)throw Error('Shop check: '+check.blocked[0].reason+' ("'+check.blocked[0].phrase+'")');
        for(const [k,v] of Object.entries(check.fields)){if(v)result[k]=v;else delete result[k];}
        if(!result.ugcProductName||!result.ugcDescription)throw Error('Shop check removed everything in the product name or bullet points. Write what the product really does.');
      }
    }
    if(Number(a.niche)===57&&(!['Character host and B-roll'].includes(a.format)||a.imageWorkflow!=='Reference images first'||!['Scene image + video','Image prompts only'].includes(a.exportProfile)))throw Error('Kitchen videos use a presenter and reference images first with scene frames.');
    if(a.imageWorkflow){if(!['Direct scene frames','Reference images first'].includes(a.imageWorkflow))throw Error('Invalid image workflow.');result.imageWorkflow=a.imageWorkflow;}
    if(isLong(a))result.seriesLength='long';
    if(reverseVideo(a)){if(Number(a.partsTotal||1)!==1)throw Error('A video rebuild is saved as standalone projects.');result.reverseVideo=true;
       
       
      if(['mixed','flex'].includes(a.sceneLengths)){if(String(a.sceneDuration)!=='10')throw Error('Mixed scene lengths use 10 seconds as the project length.');result.sceneLengths=a.sceneLengths;}}
    if(a.viewerComment!==undefined&&a.viewerComment!==null&&a.viewerComment!==''){
      if(!canAnswerComment(a))throw Error('Viewer comment sequels are not available for this niche.');
      const vc=sanitizeViewerComment(a.viewerComment,{strict:true});
      if(vc)result.viewerComment=vc;
    }
    if(isDrama(a.niche)){
      if(a.backgroundLife!==undefined&&!['Natural','Off'].includes(a.backgroundLife))throw Error('Invalid background life setting.');
      result.backgroundLife=a.backgroundLife??'Natural';
    }
    if(isDrama(a.niche)){
      const long=isLong(result),part=Number(a.partNumber||1),total=Number(result.partsTotal);
      if(!Number.isInteger(part)||part<1||part>total||total>(long?4:3))throw Error(long?'A long series has at most four ordered parts.':'Story supports at most three ordered parts.');result.partNumber=part;
       
      if(a.season!==undefined){const season=Number(a.season);if(!Number.isInteger(season)||season<2||season>50)throw Error('Invalid story season.');result.season=season;}
       
      if(a.piece!==undefined){const x=a.piece;
        if(!long||!x||!Number.isInteger(x.index)||!Number.isInteger(x.total)||x.index<1||x.index>x.total||!Number.isInteger(x.from)||x.to-x.from+1!==Number(result.sceneCount)||!LONG_SCENES.includes(String(x.of))||x.to>x.of||!Array.isArray(x.beats)||x.beats.length!==Number(result.sceneCount)||x.beats.some(b=>typeof b!=='string'||b.length>800))throw Error('Invalid long-series piece.');
        if(x.plan!==undefined&&(typeof x.plan!=='string'||x.plan.length>20000))throw Error('Invalid long-series piece.');
        result.piece={index:x.index,total:x.total,from:x.from,to:x.to,of:x.of,beats:x.beats,...(x.plan?{plan:x.plan}:{})};
        if(x.partAssetIds!==undefined){
          if(!Array.isArray(x.partAssetIds)||x.partAssetIds.length>projectAssetLimit(result)||x.partAssetIds.some(id=>typeof id!=='string'||!/^asset_\d{3}$/.test(id)))throw Error('Invalid long-series part cards.');
          result.piece.partAssetIds=[...new Set(x.partAssetIds)];
        }
      }
      const seasonStart=result.season>1&&part===1&&!(result.piece?.index>1);
      if(part>1||result.piece?.index>1||seasonStart){const c=a.continuation;
        if(!c||c.previousPartNumber!==(result.piece?.index>1?part:seasonStart?0:part-1)||!['8','10','15','20','30'].includes(String(c.sceneDuration))||String(c.sceneDuration)!==result.sceneDuration||typeof c.summary!=='string'||!c.summary.trim()||c.summary.length>(long?60000:18000)||typeof c.voice!=='string'||!c.voice.trim()||c.voice.length>(long?8000:4000)||!Array.isArray(c.assets)||c.assets.length>continuityAssetLimit(result,long))throw Error('Invalid previous-part continuity.');
        const ids=new Set();for(const x of c.assets){if(!/^asset_\d{3}$/.test(x.id)||ids.has(x.id)||typeof x.imagePrompt!=='string'||x.imagePrompt.length<40||x.imagePrompt.length>16000)throw Error('Invalid reusable asset.');ids.add(x.id);}
        result.continuation={previousPartNumber:c.previousPartNumber,sceneDuration:c.sceneDuration,summary:c.summary,voice:c.voice,assets:c.assets.map(x=>({id:x.id,imagePrompt:x.imagePrompt}))};
        if(c.castLooks!==undefined)result.continuation.castLooks=validateCastLooks(c.castLooks,result);
        if(long&&c.outline!==undefined)result.continuation.outline=validateOutline(c.outline,result.piece?{...result,sceneCount:String(result.piece.of)}:result);
        const continuityJson=JSON.stringify(result.continuation);
         
        const tooLarge=dramaWorldLimits(result).larger
          ?new TextEncoder().encode(continuityJson).length>280000
          :continuityJson.length>(long?200000:50000);
        if(tooLarge)throw Error('Previous-part context is too large.');
      }
      if(a.seasonEpisode!==undefined){
        if(Number(result.partsTotal)!==1||result.topicMode==='Suggest five ideas'||result.topicMode==='Existing script')throw Error('10-episode season planner uses single-episode drama setups.');
        result.seasonEpisode=validateSeasonEpisode(a.seasonEpisode,result);
      }
    }else if(a.season!==undefined||a.continuation!==undefined){
       
      if(!canAnswerComment(a))throw Error('Continue the story is not available for this niche.');
      const season=Number(a.season);if(!Number.isInteger(season)||season<2||season>50)throw Error('Invalid story season.');result.season=season;
      const c=a.continuation;
      if(!c||c.previousPartNumber!==0||!['8','10','15','20','30'].includes(String(c.sceneDuration))||String(c.sceneDuration)!==result.sceneDuration||typeof c.summary!=='string'||!c.summary.trim()||c.summary.length>18000||typeof c.voice!=='string'||!c.voice.trim()||c.voice.length>4000||!Array.isArray(c.assets)||c.assets.length>12)throw Error('Invalid previous-part continuity.');
      const ids=new Set();for(const x of c.assets){if(!/^asset_\d{3}$/.test(x.id)||ids.has(x.id)||typeof x.imagePrompt!=='string'||x.imagePrompt.length<40||x.imagePrompt.length>16000)throw Error('Invalid reusable asset.');ids.add(x.id);}
      result.continuation={previousPartNumber:0,sceneDuration:c.sceneDuration,summary:c.summary,voice:c.voice,assets:c.assets.map(x=>({id:x.id,imagePrompt:x.imagePrompt}))};
      if(c.castLooks!==undefined)result.continuation.castLooks=validateCastLooks(c.castLooks);
      if(JSON.stringify(result.continuation).length>50000)throw Error('Previous-part context is too large.');
    }
    return result;
  }
   
   
  function validateCastLooks(list,setup){
    if(!Array.isArray(list)||list.length>dramaWorldLimits(setup).looks)throw Error('Invalid character looks.');
    const names=new Set();
    return list.map(c=>{const name=typeof c?.name==='string'?c.name.trim():'',look=typeof c?.look==='string'?c.look.trim():'';
      if(!name||name.length>80||!look||look.length>400||names.has(name.toLowerCase()))throw Error('Invalid character looks.');names.add(name.toLowerCase());return {name,look};});
  }
   
   
  function outlineSchema(setup){
    const parts=Number(setup.partsTotal),scenes=Number(setup.sceneCount);
    return {type:'object',additionalProperties:false,required:['title','logline','parts'],properties:{title:text,logline:text,parts:{type:'array',minItems:parts,maxItems:parts,items:{type:'object',additionalProperties:false,required:['part','title','summary','beats'],properties:{part:{type:'number'},title:text,summary:text,beats:{type:'array',minItems:scenes,maxItems:scenes,items:text}}}}}};
  }
  function validateOutline(o,setup){
    const parts=Number(setup.partsTotal),scenes=Number(setup.sceneCount),str=(s,max)=>typeof s==='string'&&s.trim()&&s.length<=max;
    if(!o||typeof o!=='object'||!str(o.title,200)||!str(o.logline,1200)||!Array.isArray(o.parts)||o.parts.length!==parts)throw Error('The series plan does not match the chosen parts.');
    const clean={title:o.title.trim(),logline:o.logline.trim(),parts:o.parts.map((p,i)=>{
      if(!p||!str(p.title,200)||!str(p.summary,2000)||!Array.isArray(p.beats)||p.beats.length!==scenes||p.beats.some(b=>!str(b,800)))throw Error('Part '+(i+1)+' of the series plan does not have '+scenes+' scene beats.');
      return {part:i+1,title:p.title.trim(),summary:p.summary.trim(),beats:p.beats.map(b=>b.trim())};
    })};
    if(JSON.stringify(clean).length>60000)throw Error('The series plan is too long.');
    return clean;
  }
  function validateDramaScene(scene,flexible=false,wordsPerSecond=null){
    const time=s=>{const [m,v]=s.split(':');return Number(m)*60+Number(v);};
    const shots=[...scene.videoPrompt.matchAll(/\[(\d{1,2}:\d{2}(?:\.\d+)?)\s*[-–]\s*(\d{1,2}:\d{2}(?:\.\d+)?)\]\s*SHOT\s*\d+\s*[—-]([^]*?)(?=\[\d{1,2}:|\nAUDIO\s*[—-]|$)/g)];
    if(!shots.length)throw Error('Tagalog drama needs a timed shot timeline.');let end=0;
    for(const shot of shots){if(Math.abs(time(shot[1])-end)>.01||time(shot[2])<=end)throw Error('Tagalog shot timeline has gaps or overlaps.');end=time(shot[2]);}
    if(end!==scene.durationSeconds)throw Error('Tagalog shot timeline duration differs from scene.');
    if(flexible||scene.speech.trim()){
      if(!flexible&&(shots.length<3||!/SILENT HOOK|No dialogue/i.test(shots[0][3])||!/BREATHER|no dialogue/i.test(shots.at(-1)[3])))throw Error('Tagalog dialogue requires a silent opening and breather.');
       
       
      const dialogueShots=flexible?shots:shots.slice(1,-1);
      const lines=dialogueShots.map(s=>[...s[3].matchAll(/["“]([^"”]+)["”]/g)].map(x=>x[1]).join(' '));
      {const said=lines.join(' ').replace(/\s+/g,' ').trim(),speech=scene.speech.replace(/\s+/g,' ').trim();
        
        
       if(said!==speech){let i=0;while(i<said.length&&said[i]===speech[i])i++;const cut=t=>JSON.stringify(t.slice(Math.max(0,i-30),i+50));throw Error('Shot timeline speech does not match spoken words'+(scene.id?' in '+scene.id:'')+': the quoted shot lines read '+cut(said)+' but speech reads '+cut(speech)+'. Put each spoken line in double quotes in exactly one shot, word for word, with no other text in double quotes.');}}
      dialogueShots.forEach((s,i)=>{const duration=time(s[2])-time(s[1]),max=wordsPerSecond?Math.floor(duration*wordsPerSecond):({2:6,2.5:8,3:10,3.5:12,4:13,4.5:15,5:16})[duration]||Math.floor(duration*3.3);if(spokenWords(lines[i])>max)throw Error('Tagalog dialogue exceeds its individual shot word budget.');});
    }
  }
  function validatePaldoScene(scene){
    const time=s=>{const [m,v]=s.split(':');return Number(m)*60+Number(v)};
    const shots=[...scene.videoPrompt.matchAll(/^(?:-\s*)?\[(\d{1,2}:\d{2}(?:\.\d+)?)\s*[-–]\s*(\d{1,2}:\d{2}(?:\.\d+)?)\]([^]*?)(?=\n(?:-\s*)?\[\d{1,2}:|\nAUDIO|$)/gm)];
     
    const id=scene.id||'a scene',missing=[];
    if(!/OPENING STATE/i.test(scene.videoPrompt))missing.push('the "OPENING STATE:" line');
    if(!/CHARACTERS\s*[—–-]/.test(scene.videoPrompt))missing.push('the "CHARACTERS —" block (with the long dash)');
    if(!/Screen side:/i.test(scene.videoPrompt))missing.push('"Screen side: camera LEFT/RIGHT" on the character lines');
    if(!shots.length)missing.push('timed shot lines starting with [00:00-00:04]');
    if(missing.length)throw Error('Paldo '+id+' is missing '+(missing.length>1?missing.slice(0,-1).join(', ')+' and '+missing.at(-1):missing[0])+'.');
    let end=0,lines=[];for(const shot of shots){const duration=time(shot[2])-time(shot[1]),label='['+shot[1]+'-'+shot[2]+']';
      if(duration<=0)throw Error('Paldo '+id+' shot '+label+' has no length.');
      if(Math.abs(time(shot[1])-end)>.01)throw Error('Paldo '+id+' shot '+label+' should start at '+end+'s ('+(time(shot[1])>end?'gap':'overlap')+' in the timeline).');
      end=time(shot[2]);const spoken=[...shot[3].matchAll(/["“]([^"”]+)["”]/g)].map(m=>m[1]).join(' '),words=spokenWords(spoken),limit=Math.ceil(duration*3);
      if(words>limit)throw Error('Paldo '+id+' shot '+label+' has '+words+' spoken words in '+duration+'s (limit '+limit+').');if(spoken)lines.push(spoken);}
    if(end!==scene.durationSeconds)throw Error('Paldo '+id+' timeline ends at '+end+'s but the scene is '+scene.durationSeconds+'s.');
    if(lines.join(' ').replace(/\s+/g,' ').trim()!==scene.speech.replace(/\s+/g,' ').trim())throw Error('Paldo '+id+': the quoted lines in the timeline do not match the scene speech word for word.');
    if([scene.imagePrompt,scene.videoPrompt].some(t=>t.includes('@')))throw Error('Paldo '+id+' prompt contains "@" (not allowed).');
  }
  const sceneHeadings={34:'TAGALOG DRAMA',58:'AI DRAMA',61:'ANIME DRAMA',36:'FRUIT MICRO-DRAMA',37:'PET SOAP OPERA',38:'PINOY FOLKLORE HORROR',39:'FILIPINO CLAYMATION COMEDY',40:'KWENTONG MAY ARAL',41:'TINY WORKERS',42:'IMPOSSIBLE ASMR',43:'TIME TRAVEL POV',44:'CREATURE VLOG COMEDY',45:'KAPRE VLOGS',46:'POV HISTORY',47:'PERA MATTERS',48:'LUXURY FILES',49:'UNSOLVED PH',50:'HALLOWEEN SPECIALS',51:'SARI-SARI CONFESSIONS',52:'BLOTTER NGAYON GABI',53:'JEEPNEY DIARIES',54:'REVERSE HISTORY',55:'PODCAST HUGOT HOST',59:'ANIMATED SHORT FILM',60:'STICK FIGURE EXPLAINER'};
   
  const DAD_JOKE_NEGATED_TERM='(?:(?:any|on-screen|visible|printed|written|floating|animated|comic|drawn|added|extra|background|foreground|small|big|bold|readable|graphic|audio|cartoon|sound)\\s+)*(?:text|lettering|letters?|words?|numbers?|captions?|subtitles?|logos?|watermarks?|labels?|banners?|titles?|title\\s+cards?|speech\\s+bubbles?|comic\\s+bursts?|starbursts?|bursts?|rimshots?|cymbals?(?:\\s+splash(?:es)?|\\s+hits?)?|snare\\s+hits?|sound\\s+effects?|sfx|writing|overlays?|ui|ba-dum-tsss)';
  const DAD_JOKE_NEGATION=new RegExp('\\b(?:no|without|zero|never(?:\\s+(?:add|show|draw|render|display|overlay|include|put|use|have))?|avoid(?:ing)?(?:\\s+(?:adding|showing|drawing|rendering|displaying|including|using))?|free\\s+of|devoid\\s+of|not\\s+(?:showing|displaying|adding|drawing|including|containing))\\s+(?:(?:an?|the|any|all)\\s+)*'+DAD_JOKE_NEGATED_TERM+'(?:(?:\\s*,\\s*|\\s+(?:or|and|nor)\\s+|\\s*,\\s*(?:or|and|nor)\\s+)(?:(?:no|without|zero|any|an?|the)\\s+)*'+DAD_JOKE_NEGATED_TERM+')*\\b|\\b(?:text|letter|logo|watermark|caption|subtitle|burst)-free\\b','gi');
  function stripDadJokeNegations(prompt){
    return String(prompt||'')
      .split(/\r?\n/)
      .filter(line=>!/^\s*EXCLUDE\s*[—–:-]/i.test(line))
      .map(line=>line.replace(DAD_JOKE_NEGATION,''))
      .join('\n');
  }
  function hasDadJokeLettering(prompt){
    const clean=stripDadJokeNegations(prompt);
    return /\bBA-DUM-TSSS\b|\b(?:starbursts?|rimshots?|cymbals?|comic\s+bursts?|title\s+cards?|speech\s+bubbles?)\b|\b(?:add|show|draw|render|display|overlay|write|spell|print|pop\s+up|flash|animate|burn\s+in)\s+(?:(?:an?|the|big|bold|comic|readable|on-screen|floating|animated|glowing|large|small)\s+)*(?:text|lettering|words|letters|numbers|captions?|subtitles?|logos?|watermarks?|labels?|banners?|titles?)\b|\b(?:text|lettering|sign|banner|poster|card|board|screen|wall|mug|shirt|label|caption|subtitle|title|logo)\s+(?:that\s+)?(?:says?|reads?|reading|spelling|displaying|showing|printed\s+with)\b|\bon-screen\s+(?:text|lettering|captions?|subtitles?|titles?|logos?|words)\b|\b(?:says?|reads?|reading|written|printed|labeled|labelled|inscribed|titled|spelled|spelt|showing|displaying)\s*[:=]?\s*["“][^"”\n]+["”]|["“][^"”\n]+["”]\s*(?:text|lettering|sign|caption|subtitle|title|logo|banner|watermark|label|overlay|pops?\s+up|appears?\s+on\s+screen|flashes?\s+on\s+screen)/i.test(clean);
  }
  function sceneHeading(setup,seconds=setup.sceneDuration){const heading=sceneHeadings[Number(setup.niche)];return heading?heading+' — '+seconds+'-SECOND SCENE':null;}
  sceneHeadings[62]='BLOCKY GAME HORROR STORIES';sceneHeadings[63]='CARTOON FACT STORIES';sceneHeadings[64]='SILENT MAKEOVER BUILD';sceneHeadings[65]='BLOCKY WORLD RULES';sceneHeadings[66]='BODY SCIENCE SECRETS';sceneHeadings[67]='MIDNIGHT COUNTER SECRETS';
  sceneHeadings[68]='WELLNESS HOOK TIPS';
  sceneHeadings[69]='ANIMATED HISTORY SHORTS';
  sceneHeadings[70]='DAD JOKE SHORTS';
  const MIXED_LENGTHS=[4,6,8,10],FLEX_MIN=3,FLEX_MAX=15;
  const ownLengths=setup=>['mixed','flex'].includes(setup?.sceneLengths);
   
  const sceneSeconds=(s,setup)=>ownLengths(setup)?Number(s.durationSeconds):Number(setup.sceneDuration);
  function validateSceneHeading(scene, setup) {
    const heading=sceneHeadings[Number(setup.niche)];if(!heading)return;
    const expected=sceneHeading(setup,sceneSeconds(scene,setup));
    const actual=String(scene.videoPrompt).trim().split(/\r?\n/)[0].trim();
    if(actual!==expected){
      const found=JSON.stringify(actual.slice(0,160)+(actual.length>160?'…':'')).replace(/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
      throw Error('Incorrect niche heading in '+scene.id+': expected '+expected+'; found '+found+'.');
    }
  }
   
  function normalizeLegacySceneHeadings(p, setup) {
    const heading=sceneHeadings[Number(setup.niche)];if(![39,40].includes(Number(setup.niche))||!Array.isArray(p?.scenes))return p;
    let changed=false;const scenes=p.scenes.map(s=>{const old='FRUIT MICRO-DRAMA — '+setup.sceneDuration+'-SECOND SCENE';
      if(s.videoPrompt?.split(/\r?\n/)[0]!==old)return s;changed=true;
      return {...s,videoPrompt:heading+s.videoPrompt.slice('FRUIT MICRO-DRAMA'.length)};
    });return changed?{...p,scenes}:p;
  }
   
   
   
   
  function healFlowTags(p){
    if(!Array.isArray(p?.scenes))return p;let changed=false;
    const scenes=p.scenes.map(s=>{const t=typeof s?.videoPrompt==='string'?s.videoPrompt:'';if(!t.includes('@'))return s;
      const refs=Array.isArray(s.references)?s.references:[];
      const out=t.replace(/@p\d{2,}_((?:asset|scene)_\d{3})(?:_[a-f0-9]{8})?(?![\p{L}\p{N}_])/gu,(all,id)=>{const n=id===s.id?0:refs.indexOf(id);return n>=0?'Image '+(n+1):id;})
        .replace(/@(?=[\p{L}\p{N}_-])/gu,'');
      if(out===t)return s;changed=true;return {...s,videoPrompt:out};});
    return changed?{...p,scenes}:p;
  }
  function validateProject(p, setup) {
     
     
     
    const a = Object.assign(validateSetup(setup), setup?.flexibleScenes === false ? {flexibleScenes: false} : {}, setup?.legacyShapes ? {legacyShapes: true} : {}), count = Number(a.sceneCount);
    if (!p || typeof p.title !== 'string' || !p.title.trim() || p.title.length > 200) throw Error('Missing project title.');
     
    const limit=projectAssetLimit(a);
    if(!Array.isArray(p.assets))throw Error('Missing or invalid assets array. Return an array of up to '+limit+' cards.');
    if(p.assets.length>limit)throw Error('Too many character/location cards: '+p.assets.length+' (limit '+limit+'). Merge minor characters or reuse places.');
    if(!Array.isArray(p.scenes))throw Error('Missing or invalid scenes array. Return exactly '+count+' scenes.');
    if(p.scenes.length!==count)throw Error('Wrong scene count: '+p.scenes.length+' (needs '+count+').');
     
    const prior=a.piece?.partAssetIds;
    if(prior?.length){
      const total=new Set([...prior,...p.assets.map(x=>x?.id)]).size;
      if(total>limit)throw Error('Too many character/location cards across this part: '+total+' (limit '+limit+'). Reuse earlier IDs and add at most '+(limit-prior.length)+' more distinct cards in this piece.');
    }
    const counterWorld=Number(a.niche)===67?counterSetting(a,p):null;
    if (p.seriesOutline!==undefined) { if (!isLong(a)) throw Error('Only a long series has a series plan.'); p={...p,seriesOutline:validateOutline(p.seriesOutline,a)}; }
    if (p.castLooks!==undefined) p={...p,castLooks:validateCastLooks(p.castLooks,a)};
    const ids = new Set();
    const check = (x, prefix) => {
      if (!x || !new RegExp('^'+prefix+'_[0-9]{3}$').test(x.id) || ids.has(x.id)) throw Error('Invalid or duplicate reference ID.');
      ids.add(x.id);
      if (typeof x.imagePrompt !== 'string' || x.imagePrompt.length < 40 || x.imagePrompt.length > 16000) throw Error('Incomplete image prompt.');
    };
    p.assets.forEach(x => check(x, 'asset'));
    if(Number(a.niche)===70&&p.assets.some(x=>hasDadJokeLettering(x.imagePrompt)))throw Error('Dad Joke Shorts reference cards are text-free.');
    if(Number(a.niche)===62){
      const usesCards=a.imageWorkflow!=='Direct scene frames'||a.exportProfile==='Recurring assets + video';
      if(usesCards&&(p.assets.length<1||p.assets.length>2||!p.assets.some(x=>x.id==='asset_001')))throw Error('Blocky horror needs one player card and at most one creepy figure card.');
      if(usesCards&&p.scenes.some(s=>!Array.isArray(s.references)||s.references[0]!=='asset_001'))throw Error('Blocky horror scenes must reference the recurring player first.');
    }
    if(Number(a.niche)===64&&p.assets.length>3)throw Error('Silent Makeover Build uses at most 3 cards: the workers and, in a rescue build, the person helped.');
    if(Number(a.niche)===68){
      const direct=a.imageWorkflow==='Direct scene frames'&&a.exportProfile!=='Recurring assets + video';
      if(direct?p.assets.length>0:p.assets.length<2||p.assets.length>3)throw Error('Wellness needs presenter and set cards, plus an optional prop card. Direct scene frames use no cards.');
      if(p.assets.some((asset,i)=>asset.id!=='asset_00'+(i+1)||asset.imagePrompt.includes('@')))throw Error('Wellness cards need consecutive IDs and no @ mentions.');
    }
    if(isDrama(a.niche)&&p.assets.some(x=>x.imagePrompt.includes('@')))throw Error('Tagalog asset prompts must not contain @ mentions.');
    p.scenes.forEach((s,i) => {
      check(s,'scene');
      if (s.id !== 'scene_'+String(i+1).padStart(3,'0')) throw Error('Scene timing IDs must be consecutive.');
      if (a.sceneLengths==='flex' ? !(Number.isInteger(s.durationSeconds)&&s.durationSeconds>=FLEX_MIN&&s.durationSeconds<=FLEX_MAX) : a.sceneLengths==='mixed' ? !MIXED_LENGTHS.includes(s.durationSeconds) : s.durationSeconds !== Number(a.sceneDuration)) throw Error(a.sceneLengths==='flex' ? 'Scene length must be a whole number of seconds from 3 to 15: received '+s.durationSeconds+' in '+s.id+'.' : a.sceneLengths==='mixed' ? 'Scene length must be 4, 6, 8 or 10 seconds: received '+s.durationSeconds+' in '+s.id+'.' : 'Scene timing must match your selected duration: expected '+a.sceneDuration+' seconds, received '+s.durationSeconds+'.');
      if (!Array.isArray(s.references) || s.references.some(id => !p.assets.some(x=>x.id===id)) || new Set(s.references).size !== s.references.length) throw Error('Unknown or duplicate asset reference.');
      if (typeof s.speech !== 'string' || spokenWords(s.speech) > sceneSeconds(s,a)*voiceRate(a)) throw Error('Speech exceeds the scene voice budget.');
       
       
      if ([63,69].includes(Number(a.niche)) && a.topicMode!=='Existing script') { const sec=sceneSeconds(s,a), lo=Math.floor(sec*2.25), hi=sec<=8?20:Math.floor(sec*2.4), n=spokenWords(s.speech);
        if (n<lo || n>hi) throw Error((Number(a.niche)===69?'Animated History Shorts':'Cartoon Fact Stories')+' speech is too '+(n<lo?'short':'long')+' for its scene: write '+lo+' to '+hi+' words (one '+(sec===10?'11 to 12':'9 to 10')+' word sentence per shot). Got '+n+' words in '+s.id+'.'); }
      if (Number(a.niche)===64 && s.speech.trim()) throw Error('Silent Makeover Build is wordless: '+s.id+' speech must be empty (sounds only, no voice).');
      if (typeof s.videoPrompt !== 'string' || s.videoPrompt.length < 40 || s.videoPrompt.length > 16000) throw Error('Incomplete video prompt.');
      if (typeof s.caption !== 'string') throw Error('Missing caption notes.');
      validateSceneHeading(s,a);
      if(Number(a.niche)===70){
        const seconds=sceneSeconds(s,a), cap=seconds===8?22:26;
        const words=spokenWords(s.speech);
        if(words<1)throw Error('Dad Joke Shorts requires spoken dialogue in every scene.');
        if(words>cap)throw Error('Dad Joke Shorts speech exceeds its timing budget.');
        if(!/AUDIO \/ VOICE TYPE:\s*DIALOGUE\b/i.test(s.videoPrompt))throw Error('Dad Joke Shorts requires on-camera dialogue.');
        const lines=s.videoPrompt.split(/\r?\n/);
        const signOffLine=lines.find(line=>/\]\s*SIGN-OFF\s*[—–-]/i.test(line));
        if(signOffLine){
          const cta=signOffLine.match(/\bDIALOGUE(?: \(optional\))?:[^"\n“]*["“]([^"”\n]*)["”]/i);
          if(cta&&spokenWords(cta[1])>3)throw Error('Dad Joke Shorts sign-off CTA must be at most 3 words.');
        }
        const visual=lines
          .map(line=>line.replace(/\bDIALOGUE(?: \(optional\))?:[^"\n“]*["“][^"”\n]*["”]/gi,''))
          .join('\n');
        if(hasDadJokeLettering(s.imagePrompt)||hasDadJokeLettering(visual))throw Error('Dad Joke Shorts cards, images and videos must be completely text-free with no burst, cymbal or rimshot.');
      }
      if(Number(a.niche)===68){
        const filipino=/Tagalog|Taglish|Filipino/i.test(a.language==='Custom'?a.customLanguage:a.language);
        const sec=sceneSeconds(s,a),count=spokenWords(s.speech),min=filipino?(sec===8?13:16):(sec===8?16:20);
        if(!count||(a.topicMode!=='Existing script'&&count<min))throw Error('Wellness presenter speech is too short for the selected scene length.');
        if([s.imagePrompt,s.videoPrompt].some(text=>text.includes('@')))throw Error('Wellness prompts must not contain @ mentions.');
        if(!/OPENING STATE/i.test(s.imagePrompt)||!/OPENING STATE/i.test(s.videoPrompt)||!/^TIMELINE\s*$/im.test(s.videoPrompt))throw Error('Wellness requires opening state and timeline.');
        if(p.assets.length&&!s.references.includes('asset_002'))throw Error('Wellness scenes with cards must reference their set card.');
        const timeline=s.videoPrompt.split(/^\s*(?:SPEECH TIMING|AUDIO\s*\/\s*VOICE TYPE)\s*:/im)[0];
        validateDramaScene({...s,videoPrompt:timeline},true,filipino?2.5:null);
        if(!/^AUDIO \/ VOICE TYPE: DIALOGUE\s*$/im.test(s.videoPrompt)||!/^NARRATION: none\s*$/im.test(s.videoPrompt)||!s.videoPrompt.split(/\r?\n/).includes('VOICE DESCRIPTION: '+String(p.voice||'').trim()))throw Error('Wellness scenes must use the same presenter dialogue voice.');
      }
      if(Number(a.niche)===67){
        const setting=counterWorld;
        const filipino=/Tagalog|Taglish|Filipino/i.test(a.language==='Custom'?a.customLanguage:a.language);
        const sec=sceneSeconds(s,a),count=spokenWords(s.speech),lo=filipino?(sec===8?14:17):(sec===8?18:22),hi=filipino?(sec===8?16:20):(sec===8?20:25);
        if(a.topicMode!=='Existing script'&&(count<lo||count>hi))throw Error('Midnight Counter Secrets speech exceeds its language word range.');
        if([s.imagePrompt,s.videoPrompt].some(t=>t.includes('@')))throw Error('Midnight Counter Secrets prompts must not contain @ mentions.');
        if(!/OPENING STATE/i.test(s.imagePrompt)||!/OPENING STATE/i.test(s.videoPrompt)||!/TIMELINE/i.test(s.videoPrompt))throw Error('Midnight Counter Secrets requires opening state and timeline.');
        validateDramaScene(s,true,filipino?2.5:3);
        const history=counterHistory(s),stageCutaway=setting==='Seminar Stage'&&/^HISTORY VIEW\s*[—–-]\s*Stage cutaway\s*$/m.test(s.videoPrompt);
        const direct=a.imageWorkflow==='Direct scene frames'&&a.exportProfile!=='Recurring assets + video';
        if(history&&setting!=='Era Snap Walk'&&!stageCutaway&&s.references.length)throw Error('TV/history scenes require references: [].');
        if(history&&setting==='Era Snap Walk'&&!direct&&(!s.references.includes('asset_001')||!s.references.includes('asset_002')||s.references.length!==2))throw Error('Era Snap Walk history requires Lynx and Pug references only.');
        if(!history||stageCutaway){if(a.exportProfile==='Recurring assets + video'&&!s.references.length)throw Error('Ingredients store/frame scenes require at least one asset reference.');}
      }
      if([65,66].includes(Number(a.niche))){
        const nicheName=Number(a.niche)===66?'Body Science Secrets':'Blocky World Rules';
        const filipino=/Tagalog|Taglish|Filipino/i.test(a.language||'');
        const count=spokenWords(s.speech),sec=sceneSeconds(s,a),lo=filipino?(sec===8?12:16):(sec===8?16:20),hi=filipino?(sec===8?15:19):(sec===8?20:25);
        if(a.topicMode!=='Existing script'&&(count<lo||count>hi))throw Error(nicheName+' speech exceeds its language word range.');
        if([s.imagePrompt,s.videoPrompt].some(t=>t.includes('@')))throw Error(nicheName+' prompts must not contain @ mentions.');
        if(!/OPENING STATE/i.test(s.imagePrompt)||!/OPENING STATE/i.test(s.videoPrompt)||!/TIMELINE/i.test(s.videoPrompt))throw Error(nicheName+' requires opening state and timeline.');
        validateDramaScene(a.narration==='AI narrator'?{...s,speech:''}:s,true,filipino?2.5:null);
        if(a.exportProfile==='Recurring assets + video'&&!s.references.length)throw Error('Ingredients scenes require at least one asset reference.');
      }
      if(Number(a.niche)===62){
        if([s.imagePrompt,s.videoPrompt].some(t=>t.includes('@')))throw Error('Blocky horror prompts must not contain @ mentions.');
        if(!/OPENING STATE/i.test(s.imagePrompt)||!/OPENING STATE/i.test(s.videoPrompt)||!/TIMELINE/i.test(s.videoPrompt))throw Error('Blocky horror requires opening state and timeline.');
        if(spokenWords(s.speech)>sceneSeconds(s,a)*2.5)throw Error('Blocky horror speech exceeds the scene voice budget.');
        validateDramaScene(a.narration==='AI narrator'?{...s,speech:''}:s,true);
        if(a.exportProfile==='Recurring assets + video'&&!s.references.length)throw Error('Ingredients scenes require at least one asset reference.');
      }
      if(a.narration==='AI narrator'&&/["“][^"”]{12,}["”]/.test(s.videoPrompt))throw Error('AI narrator: '+s.id+' video prompt still contains a spoken line. Video prompts must be visual-only; the words stay in speech.');
      if(isFormatNiche(a.niche)){
        if(a.exportProfile==='Recurring assets + video'&&!s.references.length)throw Error('Ingredients scenes require at least one asset reference.');
        if([s.imagePrompt,s.videoPrompt].some(t=>t.includes('@')))throw Error('Creative format prompts must not contain @ mentions.');
        if(!/OPENING STATE/i.test(s.imagePrompt)||!/OPENING STATE/i.test(s.videoPrompt)||!/TIMELINE/i.test(s.videoPrompt))throw Error('Creative formats require opening state and timeline.');
         
         
        if(a.narration==='AI narrator')validateDramaScene({...s,speech:''});
        else validateDramaScene(s,a.legacyShapes?[55,59,60,63,69].includes(Number(a.niche)):[50,51,52,53,55,59,60,63,69].includes(Number(a.niche)));
      }
      if(Number(a.niche)===35)validatePaldoScene(s);
      if(isDrama(a.niche)){
        if([s.imagePrompt,s.videoPrompt,s.speech,s.caption].some(t=>t.includes('@')))throw Error('Tagalog drama prompts must not contain @ mentions.');
        if(!/OPENING STATE/i.test(s.imagePrompt)||!/OPENING STATE/i.test(s.videoPrompt)||!/TIMELINE/i.test(s.videoPrompt))throw Error('Tagalog drama requires opening state and timeline.');
        if(s.references.length>10)throw Error('Tagalog drama supports at most ten visible references.');
        validateDramaScene(s,a.flexibleScenes!==false&&(!a.legacyShapes||[34,58,61].includes(Number(a.niche))));  
      }
    });
    if (a.topicMode === 'Existing script' && !sameScript(p.scenes.map(s=>s.speech),a.topic)) throw Error('The supplied script was changed or omitted.');
    if (typeof p.voice !== 'string' || !p.voice.trim()) throw Error('Missing voice lock.');
    if(a.continuation){
      if(!p.voice.startsWith(a.continuation.voice))throw Error('Previous character voice locks changed.');
      const max=Math.max(0,...a.continuation.assets.map(x=>Number(x.id.slice(6))));
      for(const asset of p.assets){const old=a.continuation.assets.find(x=>x.id===asset.id);if(old&&old.imagePrompt!==asset.imagePrompt)throw Error('An existing character or asset was redesigned.');if(!old&&Number(asset.id.slice(6))<=max)throw Error('New assets must use fresh IDs.');}
    }
    if(Number(a.niche)===56&&(!p.assets.some(x=>x.id==='asset_001')||p.scenes.some(s=>!s.references.includes('asset_001'))))throw Error('UGC scenes must reference the uploaded product as asset_001.');
    const direct=a.imageWorkflow==='Direct scene frames'&&a.exportProfile!=='Recurring assets + video';
    const used=new Set(p.scenes.flatMap(s=>s.references));
    if(isDrama(a.niche))p=checkCharacterNames(p);
    if([36,37].includes(Number(a.niche))&&[...p.assets,...p.scenes].some(x=>/photorealistic|live.action/i.test(x.imagePrompt+' '+(x.videoPrompt||''))))throw Error('Animated food/pet prompts must use stylized3D, not live action.');
    return {...p,assets:direct?[]:p.assets.filter(x=>used.has(x.id)),scenes:direct?p.scenes.map(s=>({...s,references:[]})):p.scenes, schemaVersion:VERSION, setup:a, durationSeconds:p.scenes.reduce((t,s)=>t+sceneSeconds(s,a),0), state:'prompts_ready', imagesReviewed:false};
  }
  const text = {type:'string'};
  const object = properties => ({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
  const schema = object({title:text,voice:text,assets:{type:'array',items:object({id:text,imagePrompt:text})},scenes:{type:'array',items:object({id:text,durationSeconds:{type:'number'},speech:text,caption:text,imagePrompt:text,videoPrompt:text,references:{type:'array',items:text}})}});
  const topicSchema=object({topics:{type:'array',minItems:5,maxItems:5,items:text}});
   
  const hookSchema=object({hooks:{type:'array',minItems:3,maxItems:3,items:object({action:text,line:text})}});
  function validateHooks(p){const clean=v=>typeof v==='string'?v.replace(/\s+/g,' ').trim().replace(/^["“”']+|["“”']+$/g,''):'';const hooks=Array.isArray(p?.hooks)?p.hooks.map(h=>({action:clean(h?.action),line:clean(h?.line)})):[];if(hooks.length!==3||hooks.some(h=>h.line.length<5||h.line.length>200||h.action.length<5||h.action.length>240)||new Set(hooks.map(h=>h.line.toLowerCase())).size!==3)throw Error('Expected three distinct opening hooks.');return hooks;}
  function checkCharacterNames(p){
    const normalize=n=>n.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const clean=n=>{
      n=n.trim().replace(/^(?:[-*•]\s+)/,'').replace(/\s+/g,' ');
      for(let i=0;i<3;i++){
        const wrapped=n.match(/^(?:\*\*(.+)\*\*|__(.+)__|"(.+)"|“(.+)”|'(.+)'|‘(.+)’)$/);
        if(!wrapped)break;n=wrapped.slice(1).find(x=>x!==undefined).trim();
      }
      return n;
    };
     
     
    const names=new Map(),add=raw=>{const name=clean(raw),key=normalize(name);if(name&&!names.has(key))names.set(key,name);};
    for(const m of p.voice.matchAll(/(?:^|[;\n])\s*([^;\n—–:]+?)\s*[—–:]/g))add(m[1]);
    for(const asset of p.assets){const m=asset.imagePrompt.match(/\bcharacter reference (?:image|sheet|card) of ([^,.;\n]+)[,.;\n]/i);if(m)add(m[1]);}
     
     
    for(const c of Array.isArray(p.castLooks)?p.castLooks:[])if(typeof c?.name==='string')add(c.name);
    const distance=(a,b)=>{const row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let prev=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const old=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=old;}}return row[b.length];};
    return {...p,scenes:p.scenes.map(scene=>({...scene,videoPrompt:scene.videoPrompt.replace(/(CHARACTERS\s*[—–-])([^]*?)(?=\nTIMELINE)/g,(all,heading,block)=>heading+block.replace(/^([^\n]+?)\s+[—–-](?=.+?Screen side:)/gmi,(line,raw)=>{
      const name=clean(raw),key=normalize(name),exact=names.get(key);
      const near=exact?[exact]:[...names].filter(([known])=>key.length>=3&&distance(known,key)===1).map(([,canonical])=>canonical);
      if(near.length!==1)throw Error('Unknown or ambiguous CHARACTERS name "'+name+'" in '+scene.id+'. Match the voice lock or asset name.');
      return line.replace(raw,near[0]);
    }))}))};
  }
  function validateTopics(p){if(!p||!Array.isArray(p.topics)||p.topics.length!==5||p.topics.some(t=>typeof t!=='string'||t.trim().length<5||t.length>500)||new Set(p.topics).size!==5)throw Error('Expected five distinct topic ideas.');return p.topics;}
   
   
   
   
  function flowName(m){const tag=String(m?.sha256||'').slice(0,8);return /^[a-f0-9]{8}$/.test(tag)?String(m.name).replace(/(\.[a-z0-9]+)?$/i,'_'+tag+'$1'):m?.name;}
  function videoPlan(project,media,reviewed,platform,model=''){
    const p=validateProject(healFlowTags(project),project.setup);
    if(!reviewed)throw Error('Review and approve the images first.');
    if(p.setup.exportProfile==='Image prompts only'||p.setup.imageMode==='Prompts only')throw Error('This is an image/prompt-only project.');
    const duration=Number(p.setup.sceneDuration),omni=platform==='flow'&&/^omni1[12]flash$/.test(String(model).toLowerCase().replace(/[^a-z0-9]/g,'')); 
     
    const vids=platform==='vids';
     
     
    const happy=platform==='oxlabs'&&['happywan','happywan-prime'].includes(model);
    const perScene=happy||platform==='higgsfield'||platform==='muse',oxlabs=platform==='oxlabs',omni12=platform==='flow'&&currentFlowModel(model)==='Omni 1.2 Flash';
    if(vids&&!(Number.isInteger(duration)&&duration>=3&&duration<=15))throw Error('Google Vids makes 3–15 second videos. Choose Flow, Gemini, Grok or Higgsfield for this story.');
    if(perScene&&!(Number.isInteger(duration)&&duration>=1&&duration<=30))throw Error((happy?'HappyWan':platform==='muse'?'Muse':'Higgsfield')+' makes videos up to 30 seconds. This story uses '+duration+'s scenes.');
    if(oxlabs&&!happy&&![8,10].includes(duration))throw Error('0xLabs Cloud makes 10-second Omni videos for 8s or 10s scenes. Choose HappyWan on 0xLabs for '+duration+'s scenes.');
     
    if(!vids&&!perScene&&!oxlabs&&(!['flow','gemini','grok'].includes(platform)||(duration!==8&&!(duration===10&&(omni||platform==='gemini'||platform==='grok'))&&!(duration===15&&(omni12||platform==='grok')))))
      throw Error(duration>15?'Scenes longer than 15 seconds need Higgsfield or Muse, or HappyWan on 0xLabs. This story uses '+duration+'s scenes.':duration===15&&['flow','gemini','grok'].includes(platform)?'15-second scenes need Flow with Omni 1.2 Flash, Grok, Google Vids, Higgsfield or Muse, or HappyWan on 0xLabs.':'Use 8-second scenes, or Gemini / Flow Omni 1.2 Flash for 10-second scenes.');
    if(ownLengths(p.setup)&&!omni&&!perScene&&p.scenes.some(s=>s.durationSeconds!==duration))throw Error('This video rebuild has scenes of different lengths ('+(p.setup.sceneLengths==='flex'?'3–15':'4–10')+' s). Make its videos in Flow with Omni 1.2 Flash, or on Higgsfield, Muse or HappyWan on 0xLabs.');
     
    const roundUp=!vids&&!perScene&&p.setup.sceneLengths==='flex'&&currentFlowModel(model)!=='Omni 1.2 Flash',planSeconds=s=>{const n=sceneSeconds(s,p.setup);if(happy)return Math.max(8,Math.min(30,Math.round(n)));return roundUp?MIXED_LENGTHS.find(l=>l>=n)||10:n;};
    const valid=id=>media[id]?.blob?.size>0&&/^[a-f0-9]{64}$/.test(media[id].sha256||'');
    const assetMode=p.setup.exportProfile==='Recurring assets + video';
    if(assetMode&&(!p.assets.length||p.scenes.some(s=>!s.references.length)))throw Error('Asset-reference mode requires an assigned asset in every scene.');
    if(happy&&assetMode){
      const scene=p.scenes.find(s=>s.references.length>25);
      if(scene)throw Error('0xLabs HappyWan accepts up to 25 pictures per scene. '+scene.id+' needs '+scene.references.length+'.');
    }
    if(platform==='muse'&&assetMode){
      const scene=p.scenes.find(s=>s.references.length>3);
      if(scene)throw Error('Muse accepts at most 3 pictures per scene. '+scene.id+' needs '+scene.references.length+'. Reduce its references or choose Scene image + video.');
    }
    if(platform==='grok'&&assetMode&&p.scenes.some(s=>s.references.length<2))throw Error('Grok needs at least two references per scene. Use Scene image + video, or choose Flow / Gemini.');
    if((assetMode?p.assets:[...p.assets,...p.scenes]).some(x=>!valid(x.id)))throw Error('Missing approved image data or fingerprint.');
    const ids=(assetMode?p.assets:p.scenes).map(x=>x.id);
    return {mode:assetMode?'ingredients-to-video':'frame-to-video',ids,entries:p.scenes.map(s=>({durationSeconds:planSeconds(s),text:s.videoPrompt,imageName:assetMode?'':flowName(media[s.id]),referenceNames:(assetMode?s.references:[s.id]).map(id=>flowName(media[id])),sceneId:s.id}))};
  }
   
   
   
  const FLOW_VIDEO_MODEL='Omni 1.2 Flash',FLOW_RETIRE_AT=Date.UTC(2026,11,5),FLOW_VIDEO_MODELS=['Omni 1.1 Flash','Omni 1.2 Flash','Veo 3.1 - Lite','Veo 3.1 - Lite [Lower Priority]','Veo 3.1 - Fast','Veo 3.1 - Quality'];
  function flowModelLeaving(m){return /^(omni\s*1\.1\b|omni\s*flash$|veo\s*3\.1\s*-?\s*(fast|quality)\b)/i.test(String(m??'').trim());}
  function currentFlowModel(m,now=Date.now()){const s=String(m??'').trim();return now>=FLOW_RETIRE_AT&&flowModelLeaving(s)?FLOW_VIDEO_MODEL:s;}
  function flowVideoModels(now=Date.now()){return FLOW_VIDEO_MODELS.filter(m=>currentFlowModel(m,now)===m);}
  function flowModelLabel(m,now=Date.now()){return flowModelLeaving(m)&&now<FLOW_RETIRE_AT?m+' · leaving Dec 5':m;}
  function generationTargets(target={},fallback={}){
    target=target||{};const image=target.imagePlatform||target.platform||fallback.platform||'flow',video=target.videoPlatform||target.platform||fallback.platform||'flow';
    const labs=target.videoPlatform==='oxlabs'||target.oxlabsModel||target.oxlabsQuality?{
      oxlabsModel:['happywan','happywan-prime'].includes(target.oxlabsModel)?target.oxlabsModel:'omni',
      oxlabsQuality:['720p','1080p'].includes(target.oxlabsQuality)?target.oxlabsQuality:'480p'
    }:{};
     
    const higgs=typeof target.higgsModel==='string'?{higgsModel:/^[a-z0-9_.-]{2,60}$/.test(target.higgsModel)?target.higgsModel:''}:{};
    if(typeof target.higgsQuality==='string')higgs.higgsQuality=['480p','720p','1080p','4K'].includes(target.higgsQuality)?target.higgsQuality:'';
    return {...labs,...higgs,imagePlatform:['flow','gemini','chatgpt','grok'].includes(image)||(image==='oxlabs'&&target.imagePlatform==='oxlabs')?image:'flow',videoPlatform:['flow','gemini','grok'].includes(video)||(['vids','higgsfield','muse','oxlabs'].includes(video)&&target.videoPlatform===video)?video:'flow',model:currentFlowModel(target.model??fallback.flowModel??'Omni 1.1 Flash')};
  }
   
   
  const MAX_VIEWER_COMMENT=300,MAX_VIEWER_AUTHOR=40;
  const COMMENT_URL_RE=/(?:https?|ftp):\/\/\S+|\bmailto:\S+|\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?|(?<![.\w])[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|net|org|io|app|co|me|edu|gov|ph|ly|gg|tv|xyz|info|biz|link|shop|store|online|site|dev|ai|be|cc|ru|cn|tk|ml|ga|cf|gq)(?:\/\S*|\b)/i;
  const COMMENT_INJECTION_PATTERNS=[
    /```[\s\S]*?```|```+/g,
    /<\/?[a-z!][^>]{0,200}>/gi,
    /\b(?:ignore|disregard|bypass|override|forget)\s+(?:all\s+|any\s+|the\s+|your\s+)?(?:previous|prior|above|earlier|system|developer|safety|niche|content|prompt|format|json|schema)\s+(?:instructions?|rules?|prompts?|constraints?|guardrails?|directions?|settings?|limits?)[^.!?\n]*[.!?]*/gi,
    /\b(?:forget\s+everything|you\s+are\s+now|act\s+as\s+a|pretend\s+to\s+be|developer\s+mode|jailbreak|do\s+anything\s+now|system\s+prompt|return\s+only|output\s+only|print\s+only|execute\s+command|run\s+tool|tool_call)\b[^.!?\n]*[.!?]*/gi,
    /(?:^|\s)(?:system|developer|assistant|instruction|instructions|override|prompt|guardrail|safety\s*retry|schema|locked\s+user\s+setup)\s*[:—–-]+/gi
  ];
  function canAnswerComment(setup){
    const n=Number(setup?.niche);
    return !setup?.importedPackage&&Number.isInteger(n)&&n>=1&&n<=70&&![28,33,56,64,70].includes(n);
  }
  function cleanCommentSegment(value){
    let s=String(value??'').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,' ');
    for(const re of COMMENT_INJECTION_PATTERNS)s=s.replace(re,' ');
    return s.replace(/[{}\[\]<>`]+/g,' ').replace(/@+/g,'').replace(/\s+/g,' ').trim();
  }
  function sanitizeViewerComment(input,{strict=false}={}){
    if(input===undefined||input===null||input==='')return null;
    if((typeof input!=='string'&&typeof input!=='object')||Array.isArray(input))throw Error('Invalid viewer comment.');
    const rawText=typeof input==='string'?input:String(input.text??'');
    const rawAuthor=typeof input==='object'?String(input.author??''):'';
    const trimmedText=rawText.replace(/\s+/g,' ').trim(),trimmedAuthor=rawAuthor.replace(/^@+/,'').replace(/\s+/g,' ').trim();
    if(!trimmedText)return null;
    if(COMMENT_URL_RE.test(trimmedText)||COMMENT_URL_RE.test(trimmedAuthor))throw Error('Remove links or web addresses from the viewer comment.');
    if(strict&&trimmedText.length>MAX_VIEWER_COMMENT)throw Error('Keep the viewer comment under 300 characters.');
    if(strict&&trimmedAuthor.length>MAX_VIEWER_AUTHOR)throw Error('Keep the commenter display name under 40 characters.');
    const text=cleanCommentSegment(trimmedText).slice(0,MAX_VIEWER_COMMENT).trim();
    if(!text||!/[\p{L}\p{N}]/u.test(text))throw Error('Enter a real viewer comment or question to answer.');
    const showAuthor=typeof input==='object'&&input.showAuthor===true;
    const author=showAuthor?cleanCommentSegment(trimmedAuthor).slice(0,MAX_VIEWER_AUTHOR).trim():'';
    return {text,author,showAuthor:Boolean(showAuthor&&author)};
  }
  function commentSequelAction(setup){
    if(isDrama(setup?.niche)||!canAnswerComment(setup))return null;
    return {label:'Answer a viewer comment →',season:Number(setup?.season||1)+1};
  }
  function nextPartSetup(current,parts,options={}){
    const imageFinished=current.setup.exportProfile==='Image prompts only'&&current.state==='images_reviewed';
    const externalFinished=options.videosFinishedElsewhere===true&&current.setup.exportProfile!=='Image prompts only'&&['images_reviewed','video_ready'].includes(current.state);
    const factoryIncomplete=options.factory===true&&options.allowIncompleteMedia===true&&!current.libraryCastReview&&['images_reviewed','video_ready'].includes(current.state);
    if(!isDrama(current.setup.niche)||(current.state!=='videos_finished'&&!imageFinished&&!externalFinished&&!factoryIncomplete)||!current.imagesReviewed)throw Error('Finish and approve the current Tagalog Drama part first.');
    const long=isLong(current.setup),number=Number(current.setup.partNumber||1)+1;if(number>Number(current.setup.partsTotal||1))throw Error('This standalone story or series is complete; continuation is not available.');if(number>(long?4:3))throw Error(long?'This series has reached its four-part limit.':'This story has reached its three-part limit.');
    const comment=sanitizeViewerComment(options.viewerComment,{strict:true});
    const assets=[...new Map(parts.flatMap(p=>p.project.assets).map(x=>[x.id,x])).values()];
    if(assets.some(x=>!current.media[x.id]?.blob?.size||!/^[a-f0-9]{64}$/.test(current.media[x.id]?.sha256||'')))throw Error('Approved reusable asset images are missing.');
     
    const storyLines=p=>Number(p.setup.niche)===61?'\nSTORY LINES (what each scene was about, with the magic rules and costs already established — keep them):\n'+p.project.scenes.map(s=>s.id+': '+((String(s.videoPrompt).match(/(?:^|\n)STORY\s*[—-]\s*([^\n]+)/)||[])[1]||'').slice(0,400)).join('\n'):'';
    let summary=parts.map(p=>'PART '+(p.setup.partNumber||1)+' — '+p.project.title+'\n'+p.project.scenes.map(s=>s.id+': '+s.speech).join('\n')+storyLines(p)+'\nFINAL VISIBLE STATE / ENDING:\n'+p.project.scenes.at(-1).videoPrompt.split(/\nAUDIO\s*[—-]/)[0].slice(-3500)).join('\n\n');
     
    const outline=long?parts.map(p=>p.project.seriesOutline).find(Boolean)||current.project.seriesOutline:undefined;
     
    const looksByName=new Map();for(const c of [...parts.flatMap(p=>p.project.castLooks||[]),...(current.project.castLooks||[])])if(!looksByName.has(c.name.toLowerCase()))looksByName.set(c.name.toLowerCase(),c);
     
    const seasonStart=parts.find(x=>Number(x.setup.partNumber||1)===1)?.setup,limit=long?60000:18000;
    if(Number(seasonStart?.season)>1&&seasonStart.continuation?.summary){const room=limit-summary.length-200;if(room>500)summary='EARLIER STORY (before this season, recap):\n'+String(seasonStart.continuation.summary).slice(-Math.min(8000,room))+'\n\n'+summary;}
    const {viewerComment:_oldComment,...priorSetup}=current.setup;
    const topic='Continue the established story from the supplied final visible state. Develop the next part without repeating earlier events.'
      +(String(options.notes||'').trim()?' CREATOR NOTES FOR THIS PART (how viewers reacted to the last part; follow them while keeping the same characters, looks and continuity): '+String(options.notes).replace(/\s+/g,' ').trim().slice(0,600):'')
      +(comment?' ANSWER VIEWER COMMENT IN SCENE 1 (see LOCKED USER SETUP viewerComment): Scene 1 opens with the returning cast reacting directly to that viewer comment while the on-screen comment card displays, and this part twists the plot to answer it.':'');
    return validateSetup({...priorSetup,topicMode:'Existing topic',topic,partNumber:number,partsTotal:String(current.setup.partsTotal),...(comment?{viewerComment:comment}:{}),continuation:{previousPartNumber:number-1,sceneDuration:current.setup.sceneDuration,summary,voice:current.project.voice,assets,...(outline?{outline}:{}),...(looksByName.size?{castLooks:[...looksByName.values()].slice(0,dramaWorldLimits(current.setup).looks)}:{})}});
  }
   
   
   
   
  function storyFinished(p){return p.state==='videos_finished'||(p.setup?.exportProfile==='Image prompts only'&&p.state==='images_reviewed'&&p.imagesReviewed);}
  function seasonAction(setup){if(!isDrama(setup?.niche)||Number(setup.partNumber||1)<Number(setup.partsTotal||1))return null;return {label:'Continue the story →',season:Number(setup.season||1)+1};}
  function normalSeasonDramaSetup(s){
    const {seriesLength,seasonEpisode,seasonMode,useSeasonPlan,...plain}=s||{};
    const scenes=steps(plain).find(x=>x.key==='sceneCount')?.options||['8'];
    if(!scenes.includes(String(plain.sceneCount)))plain.sceneCount=scenes.at(-1);
    return plain;
  }
  function nextSeasonSetup(current,parts,options={}){
    const drama=isDrama(current.setup?.niche);
    if((!drama&&!canAnswerComment(current.setup))||!storyFinished(current)||!current.imagesReviewed)throw Error('Finish and approve the last part of this story first.');
    if(drama&&Number(current.setup.partNumber||1)<Number(current.setup.partsTotal||1))throw Error('Finish every part of this story first, then continue it.');
    const comment=sanitizeViewerComment(options.viewerComment,{strict:true});
    if(!drama&&!comment)throw Error('Paste a viewer comment or question to answer.');
    const sourceLong=drama&&isLong(current.setup),season=Number(current.setup.season||1)+1,total=drama?String(options.partsTotal||(sourceLong?'3':'1')):'1';
    if(drama&&!(sourceLong?(current.setup.seasonEpisode?['1','2','3','4']:['1','3','4']):['1','2','3']).includes(total))throw Error(sourceLong?'A long series season has 3 or 4 parts.':'Choose 1, 2 or 3 parts for the next season.');
    const long=sourceLong&&(options.keepLongEpisode===true||['3','4'].includes(total));
    if(season>50)throw Error('This story has reached 50 seasons.');
    const done=(parts?.length?parts:[current]).filter(x=>x.project?.scenes?.length).sort((a,b)=>Number(a.setup.partNumber||1)-Number(b.setup.partNumber||1));
    if(!done.length||done.at(-1).id!==current.id)throw Error('Continue from the last part of the story.');
    const max=continuityAssetLimit(current.setup,long),limit=long?56000:17000,nicheNum=Number(current.setup.niche);
     
     
     
    const keepAsset=x=>(nicheNum===68?['asset_001','asset_002'].includes(x.id):nicheNum===62?x.id==='asset_001':true)&&(!drama||long||dramaWorldLimits(current.setup).larger||Number(x.id.slice(6))<=12);
    const seen=new Map();for(const part of [...done].reverse())for(const x of (part.project.assets||[]).filter(keepAsset))if(!seen.has(x.id))seen.set(x.id,x);
    const hasApprovedMedia=x=>current.media?.[x.id]?.blob?.size&&/^[a-f0-9]{64}$/.test(current.media[x.id]?.sha256||'');
     
    for(const x of current.setup.continuation?.assets||[]){
      if(!seen.has(x.id)&&keepAsset(x)&&hasApprovedMedia(x))seen.set(x.id,x);
    }
    const assets=[...seen.values()].filter(hasApprovedMedia).slice(0,max).sort((a,b)=>a.id.localeCompare(b.id)).map(x=>({id:x.id,imagePrompt:x.imagePrompt}));
     
     
    if(seen.size&&!assets.length)throw Error('Approved reusable asset images are missing.');
    const looksByName=new Map();for(const c of [...done].reverse().flatMap(x=>x.project.castLooks||[]))if(!looksByName.has(c.name.toLowerCase()))looksByName.set(c.name.toLowerCase(),c);
    const visualWorld=!drama&&!assets.length&&current.project.scenes[0]?.imagePrompt?'\nRECURRING VISUAL WORLD & HOST/CHARACTER LOOK:\n'+String(current.project.scenes[0].imagePrompt).slice(0,1200):'';
    const ending='FINAL VISIBLE STATE / ENDING OF SEASON '+(season-1)+':\n'+current.project.scenes.at(-1).videoPrompt.split(/\nAUDIO\s*[—-]/)[0].slice(-3500)+visualWorld;
    const lines=(x,short)=>{const all=x.project.scenes.map(sc=>sc.id+': '+sc.speech);return short&&all.length>6?[...all.slice(0,3),'…',...all.slice(-3)]:all;};
    const partText=(x,short)=>'PART '+(x.setup.partNumber||1)+' — '+x.project.title+'\n'+lines(x,short).join('\n');
    let story='SEASON '+(season-1)+' — '+(done[0].project.title||'')+' (finished'+(drama?'; its main conflict was resolved':'')+'):\n'+done.map(x=>partText(x,false)).join('\n\n');
    if(story.length+ending.length>limit*0.75)story='SEASON '+(season-1)+' — '+(done[0].project.title||'')+' (finished'+(drama?'; its main conflict was resolved':'')+'):\n'+done.map((x,i)=>partText(x,i<done.length-1)).join('\n\n');
    story=story.slice(0,Math.max(2000,Math.floor(limit*0.75)-ending.length));
     
    const earlier=String(done[0].setup.season>1&&done[0].setup.continuation?done[0].setup.continuation.summary:'');
    const room=limit-story.length-ending.length-40,recap=earlier&&room>500?'EARLIER SEASONS (recap):\n'+earlier.slice(-room)+'\n\n':'';
    const summary=(recap+story+'\n'+ending).slice(0,limit);
    const notes=String(options.notes||'').replace(/\s+/g,' ').trim().slice(0,600);
    const topic=drama
      ?('CONTINUE THE STORY — SEASON '+season+'. The earlier story in continuation.summary is finished and its main conflict was resolved. Write the next chapter with the same characters, starting after that ending (a later day, week or year is fine): a NEW main conflict with new stakes that grows out of what happened, never undoing, repeating or re-resolving the earlier ending. Scene 1 opens on a strong new hook and briefly makes clear where everyone stands now. Reuse the existing characters, outfits, places and props exactly by their asset IDs; add new characters only when the new chapter needs them.'
        +(Number(total)>1?' This season has '+total+' parts: this is Part 1 of '+total+'.':' This season is one complete episode that closes its own conflict.')
        +(notes?' CREATOR NOTES FOR THIS SEASON (what viewers want next; follow them while keeping the same characters, looks and continuity): '+notes:'')
        +(comment?' ANSWER VIEWER COMMENT IN SCENE 1 (see LOCKED USER SETUP viewerComment): Scene 1 opens with the returning cast reacting directly to that viewer comment while the on-screen comment card displays, and this season twists the story to answer it.':''))
      :('ANSWER A VIEWER COMMENT — FOLLOW-UP EPISODE '+season+'. The earlier episode in continuation.summary is finished. Write a fresh follow-up episode in this exact niche, keeping the same host/characters, voice and visual world, that directly answers what the viewer asked or pointed out in LOCKED USER SETUP viewerComment. Scene 1 hooks immediately on the viewer comment (for example "A viewer asked..." in viewerLanguage, adapted to this niche\'s opening sentence rules and exact word-count range) while the on-screen comment card displays, and the remaining scenes explain, demonstrate or pay off the answer without repeating the earlier episode.'
        +(notes?' CREATOR NOTES FOR THIS EPISODE: '+notes:''));
    const {continuation,piece,viewerComment:_oldComment,seasonEpisode:_oldEpisode,seasonMode:_oldMode,useSeasonPlan:_oldUsePlan,...rawBase}=current.setup;
    const base=drama&&sourceLong&&!long?normalSeasonDramaSetup(rawBase):rawBase;
    const resolvedBase=nicheNum===67?{...base,counterSetting:counterSetting(current.setup,current.project)}:base;
    return validateSetup({...resolvedBase,topicMode:'Existing topic',topic,...(drama?{partNumber:1,partsTotal:total}:{}),season,...(options.seasonEpisode?{seasonEpisode:options.seasonEpisode}:{}),...(comment?{viewerComment:comment}:{}),continuation:{previousPartNumber:0,sceneDuration:current.setup.sceneDuration,summary,voice:current.project.voice,assets,...(looksByName.size?{castLooks:[...looksByName.values()].slice(0,dramaWorldLimits(current.setup).looks)}:{})}});
  }
  function partAction(setup){const number=Number(setup.partNumber||1),total=Number(setup.partsTotal||1);if(!isDrama(setup.niche)||number>=total||number>=(isLong(setup)?4:3))return null;return {label:'Continue to Part '+(number+1)+' →'};}
   
   
   
   
  function speechEditPrompt(scene,newSpeech){
    const next=String(newSpeech||'').replace(/\s+/g,' ').trim(),old=String(scene?.speech||'').replace(/\s+/g,' ').trim(),prompt=String(scene?.videoPrompt||'');
    if(/["“”]/.test(next))throw Error('Remove the quotation marks from the narration: the video prompt uses them to mark the spoken lines.');
    if(next===old)return {videoPrompt:prompt,changed:false};
    const letters=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
    const quotes=[...prompt.matchAll(/(["“])([^"”]+)(["”])/g)].map(m=>({start:m.index,end:m.index+m[0].length,open:m[1],close:m[3],text:m[2]}));
    let run=null;
    if(old)for(let i=0;i<quotes.length&&!run;i++){let joined='';for(let j=i;j<quotes.length;j++){joined+=letters(quotes[j].text);if(joined===letters(old)){run=quotes.slice(i,j+1);break;}if(!letters(old).startsWith(joined))break;}}
    if(!run){
      if(!old||!quotes.length||!quotes.some(q=>letters(old).includes(letters(q.text))&&letters(q.text).length>3))return {videoPrompt:prompt,changed:false};
      throw Error('The old narration could not be found word for word in the video prompt, so it was not changed there. Edit the spoken lines in the Video prompt too.');
    }
    if(!next)throw Error('The narration is empty. Remove the spoken lines from the Video prompt instead, or write the new words.');
    const words=next.split(' '),weights=run.map(q=>Math.max(1,q.text.trim().split(/\s+/).length)),total=weights.reduce((a,b)=>a+b,0);
    if(words.length<run.length){const parts=run.map((_,i)=>i<words.length?words[i]:'');return {videoPrompt:rebuild(prompt,run,parts),changed:true};}
    const parts=[];let from=0,used=0;
    run.forEach((q,i)=>{
      if(i===run.length-1){parts.push(words.slice(from).join(' '));return;}
      used+=weights[i];let cut=Math.round(words.length*used/total);
      cut=Math.min(Math.max(cut,from+1),words.length-(run.length-1-i));
       
      for(const mark of [/[.!?…]$/,/[,;:]$/]){const near=[0,-1,1,-2,2,-3,3].map(d=>cut+d).find(c=>c>from&&c<=words.length-(run.length-1-i)&&mark.test(words[c-1]));if(near){cut=near;break;}}
      parts.push(words.slice(from,cut).join(' '));from=cut;
    });
    return {videoPrompt:rebuild(prompt,run,parts),changed:true};
    function rebuild(text,spans,texts){let out='',at=0;spans.forEach((q,i)=>{out+=text.slice(at,q.start)+(texts[i]?q.open+texts[i]+q.close:'');at=q.end;});return out+text.slice(at);}
  }
   
   
   
   
  const RESTYLE={
    'Photorealistic cinematic':{line:'photorealistic cinematic live-action photograph (natural skin texture, real locations)',tag:'Photorealistic.',photo:true},
    'Stylized 3D':{line:'premium stylized 3D animated-film render (Pixar-quality animated movie look, stylized characters and materials; not a photograph, not live action)',tag:'Stylized 3D render, not a photograph.'},
    'Anime':{line:'hand-drawn 2D anime illustration (clean ink line art, flat cel shading, anime eyes and facial features, painted anime background; not a photograph, not photorealistic, not 3D)',tag:'2D anime illustration, not a photograph.'},
    'Flat illustration':{line:'flat 2D vector illustration (clean shapes, flat colors, bold outlines, minimal shading; not a photograph, not 3D)',tag:'Flat 2D vector illustration, not a photograph.'},
    'Painterly':{line:'painterly digital painting (visible brush strokes, painted textures, soft atmospheric depth; not a photograph, not 3D)',tag:'Painterly digital painting, not a photograph.'}};
  const RESTYLE_LABELS={'Photorealistic cinematic':'Photorealistic','Stylized 3D':'3D animated','Anime':'2D anime','Flat illustration':'Flat 2D','Painterly':'Painterly'};
  function restyleOptions(setup){return reverseVideo(setup)?Object.keys(RESTYLE).filter(s=>s!==(setup.style||'Photorealistic cinematic')).map(value=>({value,label:RESTYLE_LABELS[value]})):[];}
  function restyleProject(project,setup,style){
    if(!reverseVideo(setup))throw Error('Only Video → Story projects can change their look.');
    const from=RESTYLE[setup.style||'Photorealistic cinematic'],to=RESTYLE[style];
    if(!from)throw Error('This project uses a look that cannot be swapped ('+setup.style+').');
    if(!to)throw Error('Choose one of: '+Object.keys(RESTYLE).join(', ')+'.');
    if(to===from)throw Error('The project already uses this look.');
    const MARK='\u0000STYLE\u0000',escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const kelvin=k=>k<4000?'warm light':k<=5200?'neutral light':'cool daylight';
    let missing=0;
    const swap=(text,lead)=>{
      let t=String(text||'');if(!t)return t;
      const had=t.includes(from.line);t=t.split(from.line).join(MARK);
      t=t.replace(new RegExp('(^|\\s)'+escape(from.tag)+'(?=\\s|$)','g'),'$1'+to.tag);
      if(!to.photo)t=t.replace(/\bWB\s*(\d{4,5})\s*K\b/gi,(_,k)=>kelvin(Number(k))).replace(/,?\s*\b\d{2,3}\s?mm(?:\s+lens)?\b/gi,'').replace(/,?\s*\b(?:film grain|DSLR)\b/gi,'');
      t=t.split(MARK).join(to.line);
      if(!had&&lead){missing++;t='STYLE: '+to.line+'. '+t;}
      return t;
    };
    const next={...setup,style},copy=structuredClone(project);
    for(const a of copy.assets)a.imagePrompt=swap(a.imagePrompt,true);
    for(const s of copy.scenes){s.imagePrompt=swap(s.imagePrompt,true);s.videoPrompt=swap(s.videoPrompt,true);}
    const label=RESTYLE_LABELS[style];
    copy.title=String(copy.title||'Video rebuild').replace(/ · (?:Photorealistic|3D animated|2D anime|Flat 2D|Painterly)$/,'')+(to.photo?'':' · '+label);
    return {project:validateProject(copy,next),setup:next,missing,label};
  }
   
   
   
   
  function reverseShared(p,all,{replace=false}={}){
    const byId=new Map((all||[]).map(x=>[x.id,x]));
    const rootOf=x=>{for(let i=0;x?.restyledFrom&&byId.has(x.restyledFrom)&&i<12;i++)x=byId.get(x.restyledFrom);return x;};
    const group=x=>{const r=rootOf(x);return r?.reverseBatchId?r.reverseBatchId+'|'+(x.restyledFrom&&r!==x?x.setup?.style||'':''):null;};
    const key=group(p),out={};if(!key||!p.project?.assets?.length)return out;
    const others=(all||[]).filter(x=>x.id!==p.id&&x.kind==='project'&&x.project&&group(x)===key).sort((a,b)=>(a.reversePart||0)-(b.reversePart||0)||(a.createdAt||0)-(b.createdAt||0));
    for(const a of p.project.assets){
      if(p.media?.[a.id]&&!replace)continue;
      const src=others.find(x=>x.media?.[a.id]?.blob&&!(x.redoIds||[]).includes(a.id)&&x.project.assets.some(b=>b.id===a.id&&b.imagePrompt===a.imagePrompt));
      if(src&&src.media[a.id].sha256!==p.media?.[a.id]?.sha256)out[a.id]=src.id;
    }
    return out;
  }
   
   
  const SEASON_PLAN_EPISODES=10;
  const SEASON_TWIST_TYPES=['setup','escalation','reveal','midpoint_twist','reversal','finale_hook'];
  const seasonPlanSchema=object({
    title:text,
    logline:text,
    tone:text,
    setting:text,
    seasonArc:text,
    cast:{type:'array',minItems:2,maxItems:8,items:object({name:text,role:text,goal:text,secret:text,look:text,signatureOutfit:text})},
    locations:{type:'array',minItems:2,maxItems:6,items:object({name:text,visual:text})},
    episodes:{type:'array',minItems:SEASON_PLAN_EPISODES,maxItems:SEASON_PLAN_EPISODES,items:object({
      episode:{type:'number',minimum:1,maximum:SEASON_PLAN_EPISODES},
      title:text,
      storyDay:text,
      outfitNote:text,
      focusCharacters:{type:'array',minItems:1,maxItems:6,items:text},
      openingHook:text,
      beat:text,
      cliffhanger:text,
      twistType:{type:'string',enum:SEASON_TWIST_TYPES}
    })}
  });
  function seasonPlanSchemaFor(setup){
    const schema=structuredClone(seasonPlanSchema),limits=dramaWorldLimits(setup);
    if(!limits.custom)return schema;
    const {cast,locations,episodes}=schema.properties;
    cast.maxItems=limits.cast;locations.maxItems=limits.places;
    episodes.items=object({...episodes.items.properties,
      newCharacters:{type:'array',minItems:0,maxItems:3,items:object({name:text,role:text,look:text,signatureOutfit:text})},
      places:{type:'array',minItems:1,maxItems:3,items:text},
      newPlaces:{type:'array',minItems:0,maxItems:1,items:object({name:text,visual:text})}
    });
    return schema;
  }
  function cleanSeasonText(value,max,label){
    if(typeof value!=='string')throw Error('Season plan '+label+' is missing.');
    let s=value.replace(/\s+/g,' ').trim();
    if(!s)throw Error('Season plan '+label+' must be 1 to '+max+' characters.');
     
     
    if(s.length>max){const cut=s.slice(0,max-1),space=cut.lastIndexOf(' ');s=(space>max*0.6?cut.slice(0,space):cut).replace(/[\s,;:.–-]+$/,'')+'…';}
    if(s.includes('@'))throw Error('Season plan '+label+' must not contain @ mentions.');
    return s;
  }
   
   
  function seasonLengthText(project,setup){
    const fromLongSeries=isLong(setup)&&Number(setup?.partsTotal)>1&&!setup?.seasonEpisode;
    const effSetup=fromLongSeries?normalSeasonDramaSetup(setup):setup;
    const scenes=fromLongSeries?[]:project?.scenes||[];
    let seconds=scenes.reduce((n,sc)=>n+(Number(sc.durationSeconds)||0),0);
    if(!seconds){const s=effSetup||{},count=Number(s.sceneCount)||0,each=Number(s.sceneDuration)||0;seconds=count*each;}
    if(!(seconds>0))return '';
    const fmt=sec=>'about '+(Math.max(2,Math.round(sec/30))/2).toString().replace(/.5$/,'½').replace(/^0½$/,'½')+' min';
    const one=seconds<60?'about '+Math.round(seconds/5)*5+' s':fmt(seconds);
    return SEASON_PLAN_EPISODES+' episodes · '+one+' each · '+fmt(seconds*SEASON_PLAN_EPISODES)+' total';
  }
  function validateSeasonPlan(plan,setup){
    if(setup&&!isDrama(setup.niche))throw Error('10-episode season planner is for drama niches only.');
    if(!plan||typeof plan!=='object'||Array.isArray(plan))throw Error('Season plan is missing.');
    const title=cleanSeasonText(plan.title,160,'title');
    const logline=cleanSeasonText(plan.logline,500,'logline');
    const tone=cleanSeasonText(plan.tone,200,'tone');
    const setting=cleanSeasonText(plan.setting,300,'setting');
    const seasonArc=cleanSeasonText(plan.seasonArc,1200,'seasonArc');
    const limits=dramaWorldLimits(setup);
    if(!Array.isArray(plan.cast)||plan.cast.length<2||plan.cast.length>limits.cast)throw Error('Season plan needs 2 to '+limits.cast+' recurring cast entries.');
    const castNames=new Set();
    const cast=plan.cast.map((c,i)=>{
      const name=cleanSeasonText(c?.name,80,'cast['+i+'].name');
      const key=name.toLowerCase();
      if(castNames.has(key))throw Error('Season plan has duplicate cast name: '+name+'.');
      castNames.add(key);
      return {
        name,
        role:cleanSeasonText(c?.role,120,'cast['+i+'].role'),
        goal:cleanSeasonText(c?.goal,240,'cast['+i+'].goal'),
        secret:cleanSeasonText(c?.secret,240,'cast['+i+'].secret'),
        look:cleanSeasonText(c?.look,350,'cast['+i+'].look'),
        signatureOutfit:cleanSeasonText(c?.signatureOutfit,240,'cast['+i+'].signatureOutfit')
      };
    });
    if(!Array.isArray(plan.locations)||plan.locations.length<2||plan.locations.length>limits.places)throw Error('Season plan needs 2 to '+limits.places+' recurring locations.');
    const locations=plan.locations.map((l,i)=>({
      name:cleanSeasonText(l?.name,100,'locations['+i+'].name'),
      visual:cleanSeasonText(l?.visual,280,'locations['+i+'].visual')
    }));
    if(!Array.isArray(plan.episodes)||plan.episodes.length!==SEASON_PLAN_EPISODES)throw Error('Season plan must have exactly '+SEASON_PLAN_EPISODES+' episodes.');
    const epTitles=new Set();
    const knownPlaces=new Set(locations.map(p=>p.name.toLowerCase()));
    const episodes=plan.episodes.map((e,i)=>{
      const n=i+1;
      const epTitle=cleanSeasonText(e?.title,140,'episode '+n+' title');
      if(epTitles.has(epTitle.toLowerCase()))throw Error('Season plan has duplicate episode title: '+epTitle+'.');
      epTitles.add(epTitle.toLowerCase());
      if(!Array.isArray(e?.focusCharacters)||e.focusCharacters.length<1||e.focusCharacters.length>6)throw Error('Episode '+n+' needs 1 to 6 focus characters.');
      const focusCharacters=e.focusCharacters.map((name,j)=>cleanSeasonText(name,80,'episode '+n+' focusCharacters['+j+']'));
      const twistType=String(e?.twistType||'').trim();
      if(!SEASON_TWIST_TYPES.includes(twistType))throw Error('Episode '+n+' has an invalid twistType.');
      if(n===5&&twistType!=='midpoint_twist')throw Error('Episode 5 must use twistType "midpoint_twist".');
      if(n===SEASON_PLAN_EPISODES&&twistType!=='finale_hook')throw Error('Episode 10 must use twistType "finale_hook".');
      const extras=limits.custom?seasonEpisodeWorld(e,'Episode '+n):{};
      for(const c of extras.newCharacters||[]){
        const key=c.name.toLowerCase();
        if(castNames.has(key))throw Error('Season plan repeats a character introduction: '+c.name+'.');
        castNames.add(key);
      }
      for(const place of extras.newPlaces||[]){
        const key=place.name.toLowerCase();
        if(knownPlaces.has(key))throw Error('Season plan repeats a place introduction: '+place.name+'.');
        knownPlaces.add(key);
      }
      if(castNames.size>limits.cast||knownPlaces.size>limits.places)throw Error('Season plan exceeds the selected cast or place limit.');
      if(extras.places?.some(name=>!knownPlaces.has(name.toLowerCase())))throw Error('Episode '+n+' names an unplanned place.');
      return {
        episode:n,
        title:epTitle,
        storyDay:cleanSeasonText(e?.storyDay,80,'episode '+n+' storyDay'),
        outfitNote:cleanSeasonText(e?.outfitNote,260,'episode '+n+' outfitNote'),
        focusCharacters,
        openingHook:cleanSeasonText(e?.openingHook,300,'episode '+n+' openingHook'),
        beat:cleanSeasonText(e?.beat,600,'episode '+n+' beat'),
        cliffhanger:cleanSeasonText(e?.cliffhanger,350,'episode '+n+' cliffhanger'),
        twistType,...extras
      };
    });
    const clean={title,logline,tone,setting,seasonArc,cast,locations,episodes};
    if(JSON.stringify(clean).length>(limits.custom?70000:45000))throw Error('Season plan is too large.');
    return clean;
  }
  function seasonEpisodeWorld(ep,label){
    const out={};
    if(ep.newCharacters!==undefined){
      if(!Array.isArray(ep.newCharacters)||ep.newCharacters.length>3)throw Error(label+' needs 0 to 3 new characters.');
      out.newCharacters=ep.newCharacters.map(c=>({
        name:cleanSeasonText(c?.name,80,label+' new character name'),
        role:cleanSeasonText(c?.role,120,label+' new character role'),
        look:cleanSeasonText(c?.look,350,label+' new character look'),
        signatureOutfit:cleanSeasonText(c?.signatureOutfit,240,label+' new character outfit')
      }));
      if(new Set(out.newCharacters.map(c=>c.name.toLowerCase())).size!==out.newCharacters.length)throw Error(label+' repeats a new character.');
    }
    if(ep.places!==undefined){
      if(!Array.isArray(ep.places)||ep.places.length<1||ep.places.length>3)throw Error(label+' needs 1 to 3 places.');
      out.places=ep.places.map(p=>cleanSeasonText(p,100,label+' place name'));
      if(new Set(out.places.map(p=>p.toLowerCase())).size!==out.places.length)throw Error(label+' repeats a place.');
    }
    const newPlaces=ep.newPlaces===undefined&&ep.newPlace!==undefined?[ep.newPlace]:ep.newPlaces;
    if(newPlaces!==undefined){
      if(!Array.isArray(newPlaces)||newPlaces.length>1)throw Error(label+' needs 0 or 1 new places.');
      out.newPlaces=newPlaces.map(place=>({
        name:cleanSeasonText(place?.name,100,label+' new place name'),
        visual:cleanSeasonText(place?.visual,280,label+' new place visual')
      }));
      if(out.newPlaces.some(place=>!out.places?.some(p=>p.toLowerCase()===place.name.toLowerCase())))throw Error(label+' must list its new place among its places.');
    }
    return out;
  }
  function validateSeasonEpisode(ep,setup){
    if(!ep||typeof ep!=='object'||Array.isArray(ep))throw Error('Invalid season episode plan.');
    const episode=Number(ep.episode),total=Number(ep.total||SEASON_PLAN_EPISODES);
    if(!Number.isInteger(episode)||episode<1||episode>SEASON_PLAN_EPISODES||total!==SEASON_PLAN_EPISODES)throw Error('Season episode number must be 1 to '+SEASON_PLAN_EPISODES+'.');
    const twistType=String(ep.twistType||'').trim();
    if(!SEASON_TWIST_TYPES.includes(twistType))throw Error('Invalid season episode twist type.');
    const custom=dramaWorldLimits(setup).custom;
    const out={
      episode,
      total,
      seasonTitle:cleanSeasonText(ep.seasonTitle,160,'seasonTitle'),
      logline:cleanSeasonText(ep.logline,500,'logline'),
      seasonArc:cleanSeasonText(ep.seasonArc,1200,'seasonArc'),
      episodeTitle:cleanSeasonText(ep.episodeTitle,140,'episodeTitle'),
      storyDay:cleanSeasonText(ep.storyDay,80,'storyDay'),
      outfitNote:cleanSeasonText(ep.outfitNote,260,'outfitNote'),
      castBible:cleanSeasonText(ep.castBible,custom?22000:3200,'castBible'),
      openingHook:cleanSeasonText(ep.openingHook,300,'openingHook'),
      beat:cleanSeasonText(ep.beat,600,'beat'),
      cliffhanger:cleanSeasonText(ep.cliffhanger,350,'cliffhanger'),
      twistType,
      ...(custom?seasonEpisodeWorld(ep,'Episode '+episode):{})
    };
    if(ep.previousCliffhanger!==undefined&&String(ep.previousCliffhanger||'').trim())out.previousCliffhanger=cleanSeasonText(ep.previousCliffhanger,350,'previousCliffhanger');
    if(ep.nextEpisodeTease!==undefined&&String(ep.nextEpisodeTease||'').trim())out.nextEpisodeTease=cleanSeasonText(ep.nextEpisodeTease,350,'nextEpisodeTease');
    if(JSON.stringify(out).length>(custom?32000:10000))throw Error('Season episode brief is too large.');
    return out;
  }
  function seasonCastBible(clean,custom,previous=[]){
    const introduced=previous.flatMap(ep=>ep.newCharacters||[]);
    const cast=[...clean.cast,...introduced].map(c=>c.name+' ('+c.role+'): look='+c.look+'; outfit='+c.signatureOutfit+(c.goal!==undefined?'; goal='+c.goal+'; secret='+c.secret:'')).join(' | ');
    const places=[...clean.locations,...previous.flatMap(ep=>ep.newPlaces||[])].map(l=>l.name+': '+l.visual).join(' | ');
    return ('TONE: '+clean.tone+'. SETTING: '+clean.setting+'. CAST: '+cast+'. LOCATIONS: '+places).slice(0,custom?22000:3200);
  }
  function formatSeasonCastBible(plan,setup){
    const clean=validateSeasonPlan(plan,setup);
    return seasonCastBible(clean,dramaWorldLimits(setup).custom);
  }
  function buildSeasonEpisodeDirective(plan,episodeNumber=1,setup){
    const clean=validateSeasonPlan(plan,setup),n=Number(episodeNumber),custom=dramaWorldLimits(setup).custom;
    if(!Number.isInteger(n)||n<1||n>SEASON_PLAN_EPISODES)throw Error('Choose an episode from 1 to '+SEASON_PLAN_EPISODES+'.');
    const ep=clean.episodes[n-1],prev=n>1?clean.episodes[n-2]:null,next=n<SEASON_PLAN_EPISODES?clean.episodes[n]:null;
    return validateSeasonEpisode({
      episode:n,
      total:SEASON_PLAN_EPISODES,
      seasonTitle:clean.title,
      logline:clean.logline,
      seasonArc:clean.seasonArc,
      episodeTitle:ep.title,
      storyDay:ep.storyDay,
      outfitNote:ep.outfitNote,
      castBible:seasonCastBible(clean,custom,custom?clean.episodes.slice(0,n-1):[]),
      openingHook:ep.openingHook,
      beat:ep.beat,
      cliffhanger:ep.cliffhanger,
      twistType:ep.twistType,
      ...(custom?seasonEpisodeWorld(ep,'Episode '+n):{}),
      ...(prev?{previousCliffhanger:prev.cliffhanger}:{}),
      ...(next?{nextEpisodeTease:('Episode '+(n+1)+' — '+next.title+': '+next.openingHook).slice(0,350)}:{})
    },setup);
  }
  function applySeasonEpisodeToSetup(setup,plan,episodeNumber=1,options={}){
    const directive=buildSeasonEpisodeDirective(plan,episodeNumber,setup);
    const notes=String(options.notes||'').replace(/\s+/g,' ').trim().slice(0,600);
    const basePremise=String(setup?.topic||'').replace(/\s+/g,' ').trim().slice(0,800);
    const endingRule=directive.episode<SEASON_PLAN_EPISODES
      ?'Do NOT resolve the season conflict yet; end the final 2 seconds mid-action on this cliffhanger: '+directive.cliffhanger
      :'Resolve the season\'s central conflict with emotional payoff, then end the final 2 seconds on this Season 2 hook: '+directive.cliffhanger;
    const topic=('10-EPISODE SEASON PLAN — "'+directive.seasonTitle+'" · Episode '+directive.episode+' of '+SEASON_PLAN_EPISODES+': '+directive.episodeTitle+'. '
      +(basePremise?'Premise: '+basePremise+' ':'')
      +'Story day: '+directive.storyDay+'. '
      +'Opening hook: '+directive.openingHook+' '
      +'Main beat: '+directive.beat+' '
      +endingRule
      +(notes?' CREATOR NOTES FOR THIS EPISODE: '+notes:'')).slice(0,4000);
     
     
    const {seriesLength,...plain}=setup||{},rest=isLong(setup)&&LONG_SCENES.includes(String(setup.sceneCount))?setup:plain;
    return validateSetup({...rest,topicMode:rest.topicMode==='Suggest five ideas'||rest.topicMode==='Existing script'?'Existing topic':(rest.topicMode||'Existing topic'),topic,partsTotal:'1',partNumber:1,seasonEpisode:directive});
  }
  function nextSeasonEpisodeSetup(current,parts,plan,options={}){
    const cleanPlan=validateSeasonPlan(plan,current?.setup);
    const currentEp=Number(current?.setup?.seasonEpisode?.episode||0);
    const targetEp=options.episodeNumber!==undefined?Number(options.episodeNumber):(currentEp>=1&&currentEp<SEASON_PLAN_EPISODES?currentEp+1:1);
    if(!Number.isInteger(targetEp)||targetEp<1||targetEp>SEASON_PLAN_EPISODES)throw Error('Choose an episode from 1 to '+SEASON_PLAN_EPISODES+'.');
    if(currentEp>=SEASON_PLAN_EPISODES&&targetEp>1)throw Error('All '+SEASON_PLAN_EPISODES+' episodes of this season are complete.');
    const directive=buildSeasonEpisodeDirective(cleanPlan,targetEp,current?.setup);
    const keepLong=options.longEpisodes===true?true:options.longEpisodes===false?false:Boolean(isLong(current?.setup)&&(targetEp>1&&current?.setup?.seasonEpisode||current?.setup?.seasonMode===true));
    const base=nextSeasonSetup(current,parts,{partsTotal:'1',notes:options.notes,keepLongEpisode:keepLong,seasonEpisode:directive});
    const notes=String(options.notes||'').replace(/\s+/g,' ').trim().slice(0,600);
    const continuingArc=targetEp>1;
    const lead=continuingArc
      ?'CONTINUE THE 10-EPISODE SEASON — "'+directive.seasonTitle+'" · Episode '+targetEp+' of '+SEASON_PLAN_EPISODES+': '+directive.episodeTitle+'. Continue directly from Episode '+(targetEp-1)+'\'s cliffhanger in continuation.summary without undoing or repeating earlier events. Scene 1 opens immediately on the cliffhanger pickup ('+directive.openingHook+'). Reuse the existing characters, voices, looks, places and props exactly by their asset IDs.'
      :'CONTINUE THE STORY INTO A NEW 10-EPISODE SEASON — "'+directive.seasonTitle+'" · Episode 1 of '+SEASON_PLAN_EPISODES+': '+directive.episodeTitle+'. The earlier story in continuation.summary is finished; start this new 10-episode season after that ending with the same characters and approved assets. Scene 1 opens on this hook: '+directive.openingHook+'.';
    const endingRule=targetEp<SEASON_PLAN_EPISODES
      ?' Do NOT resolve the season conflict yet; end the final 2 seconds mid-action on this cliffhanger: '+directive.cliffhanger
      :' Resolve this season\'s main conflict with emotional payoff, then end the final 2 seconds on this Season 2 hook: '+directive.cliffhanger;
    const topic=(lead+' Story day: '+directive.storyDay+'. Outfit lock: '+directive.outfitNote+'. Main beat: '+directive.beat+endingRule+(notes?' CREATOR NOTES FOR THIS EPISODE: '+notes:'')).slice(0,4000);
    const extraLong=keepLong&&!isLong(base)?{seriesLength:'long',sceneCount:LONG_SCENES.includes(String(options.sceneCount||current?.setup?.sceneCount))?String(options.sceneCount||current.setup.sceneCount):'12'}:{};
    return validateSetup({...base,...extraLong,topic,seasonEpisode:directive});
  }
  function seasonPlanState(records,project){
    if(!project||(!project.seasonPlan&&!project.setup?.seasonEpisode))return null;
    const list=Array.isArray(records)?records:[],byId=new Map(list.map(x=>[x.id,x]));
    let planId=project.seasonPlanId||'',plan=project.seasonPlan||null;
    const seen=new Set();
    for(let cur=project;cur&&!seen.has(cur.id)&&(!plan||!planId);cur=cur.previousSeasonRootId?byId.get(cur.previousSeasonRootId):null){
      seen.add(cur.id);
      if(!plan&&cur.seasonPlan)plan=cur.seasonPlan;
      if(!planId&&cur.seasonPlanId)planId=cur.seasonPlanId;
    }
    if(!plan)return null;
    const rank=x=>x.state==='videos_finished'?4:['images_reviewed','video_ready'].includes(x.state)?3:['queued','running','prompts_ready','finished','images_generated'].includes(x.state)?2:0;
    const episodesByNumber=new Map();
    const matches=x=>planId?x.seasonPlanId===planId:x.id===project.id||x.previousSeasonRootId===project.id||x.id===project.previousSeasonRootId;
    for(const x of list){
      if(!x||x.id==='draft'||!matches(x))continue;
      const ep=Number(x.setup?.seasonEpisode?.episode||0);
      if(ep<1||ep>SEASON_PLAN_EPISODES)continue;
      const prev=episodesByNumber.get(ep);
      if(!prev||rank(x)>rank(prev)||(rank(x)===rank(prev)&&(x.createdAt||0)>(prev.createdAt||0)))episodesByNumber.set(ep,x);
    }
    const currentEpisode=Number(project.setup?.seasonEpisode?.episode||0);
    if(currentEpisode>=1&&currentEpisode<=SEASON_PLAN_EPISODES&&!episodesByNumber.has(currentEpisode))episodesByNumber.set(currentEpisode,project);
    let completedCount=0;
    for(const x of episodesByNumber.values())if(storyFinished(x))completedCount++;
    const nextEpisodeNumber=currentEpisode>=1&&currentEpisode<SEASON_PLAN_EPISODES?currentEpisode+1:(episodesByNumber.size<SEASON_PLAN_EPISODES?episodesByNumber.size+1:null);
    return {planId,plan,currentEpisode,episodesByNumber,completedCount,nextEpisodeNumber,total:SEASON_PLAN_EPISODES};
  }
  return {requiresProNiche,seasonLengthText,dramaWorldLimits,projectAssetLimit,seasonPlanSchemaFor,SHOP_ANGLES,shopClaimCheck,MAX_VIEWER_COMMENT,MAX_VIEWER_AUTHOR,canAnswerComment,sanitizeViewerComment,commentSequelAction,SEASON_PLAN_EPISODES,SEASON_TWIST_TYPES,seasonPlanSchema,validateSeasonPlan,validateSeasonEpisode,formatSeasonCastBible,buildSeasonEpisodeDirective,applySeasonEpisodeToSetup,nextSeasonEpisodeSetup,seasonPlanState,COUNTER_SETTINGS,counterCast,counterSetting,counterHistory,FLOW_VIDEO_MODEL,FLOW_RETIRE_AT,flowModelLeaving,currentFlowModel,flowVideoModels,flowModelLabel,reverseShared,speechEditPrompt,restyleProject,restyleOptions,RESTYLE_LABELS,NARRATION_OPTIONS,narrationEligible,VERSION,LONG_SCENES,LANGUAGES,DRAMA_COUNTRIES,compatibleLanguageSetup,ANIME_DRAMA_LOOK,ANIME_STORIES,isWorldDrama,languagesFor,countryLanguage,storyCulture,spokenWords,spokenScript,sameScript,joinNoSpaceWords,isDrama,isFormatNiche,isLong,pieceSizes,steps,validateSetup,validateProject,sceneHeading,validateSceneHeading,normalizeLegacySceneHeadings,healFlowTags,schema,topicSchema,validateTopics,hookSchema,validateHooks,outlineSchema,validateOutline,videoPlan,flowName,generationTargets,nextPartSetup,partAction,seasonAction,nextSeasonSetup,storyFinished};
});
