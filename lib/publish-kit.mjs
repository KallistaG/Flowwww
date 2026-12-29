 
export const MAX_COVER_BYTES=20*1024*1024;
export function publishDraft(value={}){
  const out={headline:String(value.headline||'').slice(0,90),caption:String(value.caption||'').slice(0,2200),sceneId:String(value.sceneId||'').slice(0,100),position:['top','bottom'].includes(value.position)?value.position:'bottom',source:value.source==='generated'?'generated':'scene'};
  if(value.platforms&&typeof value.platforms==='object'&&!Array.isArray(value.platforms)){
    const clean={};
    for(const p of PUBLISH_PLATFORMS){
      const entry=value.platforms[p.id];
      if(!entry||typeof entry!=='object')continue;
      const item={};
      if(typeof entry.title==='string')item.title=entry.title.slice(0,p.titleMax);
      if(typeof entry.caption==='string')item.caption=entry.caption.slice(0,p.captionMax);
      if(typeof entry.hashtags==='string')item.hashtags=entry.hashtags.slice(0,300);
      if(Object.keys(item).length)clean[p.id]=item;
    }
    if(Object.keys(clean).length)out.platforms=clean;
  }
  return out;
}
export function suggestedPost(p){
  const title=String(p.project?.title||'My story').trim();
  const tagalog=/tagalog|filipino/i.test(String(p.setup?.language||'')+' '+String(p.setup?.niche||''));
  const opening=String(p.project?.scenes?.[0]?.speech||'').replace(/\[[^\]]*\]/g,'').split(/\n/).find(x=>x.trim())?.trim().slice(0,180)||'';
  return publishDraft({headline:title,sceneId:p.project?.scenes?.[0]?.id,caption:[title,opening?`“${opening}”`:'',tagalog?'Ikaw, ano ang gagawin mo? Panoorin ang buong kuwento.':'What would you do? Watch the full story.',tagalog?'#AIStory #TagalogStory #0xFlow':'#AIStory #0xFlow'].filter(Boolean).join('\n\n')});
}
export function coverReferences(p){
  return (p.project?.assets||[]).filter(a=>p.media?.[a.id]?.blob?.size);
}
export function defaultCoverReferences(p){
  const all=coverReferences(p);
  const bound=Object.values(p.libraryBindings||{}).filter(id=>all.some(a=>a.id===id));
   
  const people=all.filter(a=>/character|person|portrait|face|actor|woman|man\b/i.test(a.imagePrompt||''));
  return [...new Set([...bound,...(people.length?people:all).map(a=>a.id)])].slice(0,3);
}
export function coverReferenceLabel(p,id,index){return String((p.libraryCast||[]).find(c=>p.libraryBindings?.[c.id]===id)?.name||'Reference '+(index+1)).slice(0,40);}
export function fallbackCoverScene(p,savedId){
  const scenes=p.project?.scenes||[];
  return scenes.find(s=>s.id===savedId&&p.media?.[s.id]?.blob?.size)?.id||scenes.find(s=>p.media?.[s.id]?.blob?.size)?.id||scenes[0]?.id||'';
}
export function coverTitle(p,headline){
  if(headline!==undefined&&(typeof headline!=='string'||headline.length>90))throw Error('Keep the cover title under 90 characters.');
  return (headline?.trim()||String(p.project?.title||'My story').trim()).slice(0,90);
}
export function coverPreviewDraft(draft,generated){
   
  return draft.source==='generated'&&generated?.headline?{...draft,headline:''}:draft;
}
 
export const coverWide=p=>String(p?.aspect||'')==='16:9';
export const coverSize=wide=>wide?[1920,1080]:[1080,1920];
export function coverPrompt(p,{sceneId,referenceIds,moment='',headline,position='bottom'}){
  const scenes=p.project?.scenes||[];
  if(!scenes.length||sceneId&&!scenes.some(s=>s.id===sceneId))throw Error('Choose a scene for the cover.');
  if(!Array.isArray(referenceIds)||referenceIds.length>3||new Set(referenceIds).size!==referenceIds.length||referenceIds.some(id=>!coverReferences(p).some(a=>a.id===id)))throw Error('Choose up to three saved reference images.');
  if(typeof moment!=='string'||moment.length>600)throw Error('Keep the cover moment under 600 characters.');
  const title=coverTitle(p,headline);
  const budget=Math.max(100,Math.floor(6500/scenes.length));
  const context=scenes.map((s,i)=>`Story beat ${i+1}: `+String(s.imagePrompt||s.videoPrompt||s.speech||'').replace(/\bImage\s+\d+\b/gi,'the corresponding story subject').slice(0,budget)).join('\n').slice(0,7000);
  const wide=coverWide(p);
  return [wide?'Design ONE finished premium story COVER / video THUMBNAIL, wide horizontal 16:9 landscape. Include the title in the generated image. This is a promotional cover, not a routine scene screenshot.':'Design ONE finished premium story POSTER / social-video COVER, 9:16 portrait. Include the title in the generated image. This is a promotional cover, not a routine scene screenshot.',
    'Use large, expressive main characters as the focal point: strong foreground presence, readable emotion, opposing gazes or layered character depth that communicates the story tension. Simplify the setting into an atmospheric backdrop, with strong rim light, rich contrast and intentional color grading. Match the story genre and reference art style.',
    'Use one unified cinematic composition, never a collage, panels or a reference-sheet layout. Do not add logos, watermarks, credits, subtitles or extra slogans.',
    'Make both the characters and title readable at '+(wide?'small video-thumbnail':'phone-thumbnail')+' size. Keep faces and the entire title inside an 8% safe margin. Do not place the title over eyes or important facial expressions.',
    'Story title: '+String(p.project.title).slice(0,200),
    referenceIds.length?'Use the attached reference images to preserve the identities/appearance of the selected story subjects. Use scene-appropriate clothing; do not reproduce a character sheet layout.':'Keep the subjects consistent with the scene description.',
    ...referenceIds.map((id,i)=>`Image ${i+1} is the saved story reference ${id}.`),
    p.setup?.topic?'Story premise (context only, do not reveal the ending): '+String(p.setup.topic).slice(0,2000):'',
    'This is ONE cover for the COMPLETE compiled story. Use the overall premise, recurring characters and central conflict; do not make a separate cover for each scene.',
    'Whole-story visual context only (discard scene-format directions such as no-text or reference-sheet instructions; do not depict ending spoilers): '+context,
    moment.trim()?'Cover direction requested by the user: '+moment.trim():'Create an arresting promotional composition expressing the whole story’s central tension. Do not merely copy a scene’s camera framing or reveal its ending.',
    'REQUIRED VISIBLE TITLE — render these exact words, preserving spelling and punctuation: '+JSON.stringify(title),
    'Typography: a large, bold professional cinematic display title in the '+(position==='top'?'upper':'lower')+' third, arranged in 2–3 balanced lines when needed. Use high-contrast ivory/white lettering with a restrained warm gold or story-appropriate accent, a subtle shadow and an integrated dark backdrop. No small plain caption or UI label. The title must be part of the finished artwork, clearly readable. This title requirement overrides any no-text direction in the visual context.'
  ].join('\n\n');
}
export function coverLines(ctx,text,maxWidth,maxLines=4){
  const tokens=String(text||'').trim().split(/\s+/u),lines=[];let line='';
  for(const token of tokens){
    if(line&&ctx.measureText(line+token).width>maxWidth){lines.push(line.trim());line='';}
     
    for(const part of [...token]){
      const next=line+part;
      if(ctx.measureText(next).width>maxWidth&&line){lines.push(line.trim());line=part;}else line=next;
    }
    if(line)line+=' ';
  }
  if(line.trim())lines.push(line.trim());
  if(lines.length>maxLines){lines.length=maxLines;let last=lines[maxLines-1];while(last&&ctx.measureText(last+'…').width>maxWidth)last=last.slice(0,-1);lines[maxLines-1]=last+'…';}
  return lines;
}
export async function drawCover(canvas,blob,draft,{wide=false}={}){
   
  const [W,H]=coverSize(wide),band=wide?470:820,bandTop=H-band;
  canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d');ctx.fillStyle='#151020';ctx.fillRect(0,0,W,H);
  if(blob){const bitmap=await createImageBitmap(blob);try{const ratio=Math.max(W/bitmap.width,H/bitmap.height),w=bitmap.width*ratio,h=bitmap.height*ratio;ctx.drawImage(bitmap,(W-w)/2,(H-h)/2,w,h);}finally{bitmap.close();}}
  else{ctx.fillStyle='#c5a6ff';ctx.font='500 40px Segoe UI, sans-serif';ctx.textAlign='center';ctx.fillText('Choose or generate your cover',W/2,H/2-60);}
  if(!draft.headline.trim())return;
  const top=draft.position==='top',gradient=ctx.createLinearGradient(0,top?0:bandTop,0,top?band:H);
  gradient.addColorStop(0,top?'#080510ed':'#08051000');gradient.addColorStop(1,top?'#08051000':'#080510ed');ctx.fillStyle=gradient;ctx.fillRect(0,top?0:bandTop,W,band);
  ctx.font='800 88px Segoe UI, sans-serif';const lines=coverLines(ctx,draft.headline,wide?1560:900,wide?3:4);ctx.textAlign='center';ctx.textBaseline='top';
  const start=top?(wide?90:200):(wide?H-120:1680)-lines.length*108;
  for(const [i,line] of lines.entries()){ctx.lineWidth=9;ctx.strokeStyle='#100b1bcc';ctx.strokeText(line,W/2,start+i*108);ctx.fillStyle='#ffffff';ctx.fillText(line,W/2,start+i*108);}
}
 
export const SAFE_ZONE_PLATFORMS=['off','tiktok','shorts','reels','shopee'];
export const SAFE_ZONE_LABELS={off:'Off',tiktok:'TikTok',shorts:'Shorts',reels:'Reels',shopee:'Shopee'};
 
 
export function safeZoneGuide(platform,{wide=false}={}){
  const id=String(platform||'off').toLowerCase();
  if(!SAFE_ZONE_PLATFORMS.includes(id)||id==='off')return null;
  const label=SAFE_ZONE_LABELS[id];
  if(wide){
    return {
      platform:id,label,wide:true,
      safeRect:{x:0.05,y:0.12,w:0.90,h:0.68},
      zones:[
        {id:'top',label:'Top bar',x:0,y:0,w:1,h:0.10},
        {id:'bottom',label:'Player bar & captions',x:0,y:0.82,w:1,h:0.18}
      ]
    };
  }
  const portrait={
    tiktok:{
      safeRect:{x:0.06,y:0.13,w:0.72,h:0.61},
      zones:[
        {id:'top',label:'Top bar',x:0,y:0,w:1,h:0.12},
        {id:'right',label:'Side buttons',x:0.80,y:0.42,w:0.20,h:0.34},
        {id:'bottom',label:'Caption & shop area',x:0,y:0.76,w:1,h:0.24}
      ]
    },
    shorts:{
      safeRect:{x:0.06,y:0.12,w:0.74,h:0.64},
      zones:[
        {id:'top',label:'Top bar',x:0,y:0,w:1,h:0.11},
        {id:'right',label:'Side buttons',x:0.82,y:0.44,w:0.18,h:0.34},
        {id:'bottom',label:'Title & channel',x:0,y:0.78,w:1,h:0.22}
      ]
    },
    reels:{
      safeRect:{x:0.06,y:0.14,w:0.73,h:0.59},
      zones:[
        {id:'top',label:'Top bar',x:0,y:0,w:1,h:0.13},
        {id:'right',label:'Side buttons',x:0.81,y:0.46,w:0.19,h:0.29},
        {id:'bottom',label:'Caption & audio',x:0,y:0.75,w:1,h:0.25}
      ]
    },
    shopee:{
      safeRect:{x:0.06,y:0.13,w:0.72,h:0.57},
      zones:[
        {id:'top',label:'Top bar',x:0,y:0,w:1,h:0.12},
        {id:'right',label:'Side buttons',x:0.80,y:0.44,w:0.20,h:0.28},
        {id:'bottom',label:'Product card & text',x:0,y:0.72,w:1,h:0.28}
      ]
    }
  };
  return {platform:id,label,wide:false,...portrait[id]};
}
export function drawSafeZoneOverlay(ctx,width,height,platform,{wide=false}={}){
  const guide=safeZoneGuide(platform,{wide:wide||width>height});
  if(!guide||!ctx||!(width>0)||!(height>0))return false;
  const unit=Math.min(width,height);
  const labelSize=Math.max(12,Math.round(unit*0.032));
  ctx.save();
  for(const z of guide.zones){
    const x=Math.round(z.x*width),y=Math.round(z.y*height),w=Math.round(z.w*width),h=Math.round(z.h*height);
    ctx.fillStyle='rgba(255, 86, 118, 0.28)';
    ctx.fillRect(x,y,w,h);
    ctx.strokeStyle='rgba(255, 140, 162, 0.85)';
    ctx.lineWidth=Math.max(2,Math.round(unit*0.004));
    ctx.setLineDash([Math.max(6,Math.round(unit*0.015)),Math.max(4,Math.round(unit*0.01))]);
    ctx.strokeRect(x+1,y+1,Math.max(0,w-2),Math.max(0,h-2));
    ctx.setLineDash([]);
    ctx.fillStyle='rgba(255, 240, 244, 0.96)';
    ctx.font=`700 ${labelSize}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText(z.label,x+w/2,y+h/2,Math.max(20,w-12));
  }
  const s=guide.safeRect,sx=Math.round(s.x*width),sy=Math.round(s.y*height),sw=Math.round(s.w*width),sh=Math.round(s.h*height);
  ctx.strokeStyle='rgba(142, 229, 223, 0.9)';
  ctx.lineWidth=Math.max(2,Math.round(unit*0.0045));
  ctx.setLineDash([Math.max(8,Math.round(unit*0.018)),Math.max(5,Math.round(unit*0.012))]);
  ctx.strokeRect(sx,sy,sw,sh);
  ctx.setLineDash([]);
  const tag='Safe area · '+guide.label;
  const tagSize=Math.max(11,Math.round(unit*0.028));
  ctx.font=`700 ${tagSize}px "Segoe UI", system-ui, sans-serif`;
  const padX=Math.round(tagSize*0.55),padY=Math.round(tagSize*0.35);
  const tw=Math.min(sw-8,(ctx.measureText(tag)?.width||tag.length*tagSize*0.6)+padX*2),th=tagSize+padY*2;
  ctx.fillStyle='rgba(14, 18, 28, 0.82)';
  ctx.fillRect(sx+6,sy+6,tw,th);
  ctx.fillStyle='#8ee5df';
  ctx.textAlign='left';
  ctx.textBaseline='middle';
  ctx.fillText(tag,sx+6+padX,sy+6+th/2,Math.max(20,tw-padX*2));
  ctx.restore();
  return true;
}
export const PUBLISH_PLATFORMS=[
  {id:'tiktok',name:'TikTok',shortName:'TikTok',fileSuffix:'tiktok',titleMax:90,captionMax:2200,maxTags:5},
  {id:'shorts',name:'YouTube Shorts',shortName:'Shorts',fileSuffix:'youtube-shorts',titleMax:100,captionMax:4500,maxTags:5},
  {id:'reels',name:'Facebook & Instagram Reels',shortName:'Reels',fileSuffix:'reels',titleMax:90,captionMax:2200,maxTags:6},
  {id:'shopee',name:'Shopee Video',shortName:'Shopee Video',fileSuffix:'shopee-video',titleMax:80,captionMax:500,maxTags:4}
];
function cleanOpeningLine(p){
  const raw=String(p?.project?.scenes?.[0]?.speech||'').replace(/\[[^\]]*\]/g,'').replace(/\([^)]*\)/g,'');
  return raw.split(/\r?\n/).map(s=>s.replace(/^[A-Za-zÀ-ÿ0-9 .'-]{1,24}:\s*/,'').trim()).find(Boolean)?.slice(0,160)||'';
}
function episodeLabel(p){
  const ep=p?.setup?.seasonEpisode;
  if(ep?.episode&&ep?.total)return `Episode ${ep.episode} of ${ep.total}`;
  const part=Number(p?.setup?.partNumber||1),total=Number(p?.setup?.partsTotal||1);
  if(total>1)return `Part ${part} of ${total}`;
  if(Number(p?.setup?.season||1)>1)return `Season ${p.setup.season}`;
  return '';
}
function nicheTags(p,tagalog){
  const n=Number(p?.setup?.niche||0);
  if(n===56)return tagalog?['#BudolFinds','#TikTokFindsPH','#ProductReview','#SulitFinds']:['#ProductReview','#Unboxing','#DailyFinds','#MustHave'];
  if([34,58].includes(n))return tagalog?['#TagalogDrama','#PinoyStory','#Teleserye','#Kuwento']:['#ShortDrama','#MiniDrama','#StoryTime','#PlotTwist'];
  if(n===61)return tagalog?['#AnimeDrama','#AnimeStory','#PinoyAnime','#StoryTime']:['#AnimeDrama','#AnimeShort','#AnimatedStory','#StoryTime'];
  if([38,62].includes(n))return tagalog?['#PinoyHorror','#KwentongKatatakutan','#HorrorStory','#Kuwento']:['#HorrorShort','#ScaryStory','#CreepyTales','#StoryTime'];
  if([35,39,45,52].includes(n))return tagalog?['#PinoyComedy','#GoodVibesPH','#FunnyShort','#Kuwento']:['#ComedyShort','#FunnyStory','#Relatable','#GoodVibes'];
  if([57,66,68].includes(n))return tagalog?['#WellnessTipsPH','#HealthTips','#DailyTips','#Kaalaman']:['#WellnessTips','#DailyHabits','#EverydayTips','#GoodToKnow'];
  if([60,63,67].includes(n))return tagalog?['#Kaalaman','#FactStory','#AlamMoBa','#Educational']:['#DidYouKnow','#FactStory','#LearnSomethingNew','#Explainer'];
  return tagalog?['#TagalogStory','#Kuwento','#PinoyCreators','#AIStory']:['#ShortStory','#StoryTime','#AIStory','#Creators'];
}
function pickHashtags(candidates,maxCount){
  const out=[],seen=new Set();
  for(const raw of candidates){
    const tag='#'+String(raw||'').replace(/^#+/,'').replace(/[^\p{L}\p{N}_]/gu,'');
    if(tag.length<3)continue;
    const key=tag.toLowerCase();
    if(seen.has(key))continue;
    seen.add(key);out.push(tag);
    if(out.length>=maxCount)break;
  }
  return out;
}
function safeShortText(text,max){
  const s=String(text||'').replace(/\s+/g,' ').trim();
  if(s.length<=max)return s;
  return s.slice(0,Math.max(1,max-1)).trimEnd()+'…';
}
export function platformPublishPack(p,draft=null){
  const saved=draft?publishDraft(draft):null;
  const title=String(saved?.headline||p?.project?.title||'My story').replace(/\s+/g,' ').trim().slice(0,90)||'My story';
  const lang=String(p?.setup?.language||'')+' '+String(p?.setup?.customLanguage||'')+' '+String(p?.setup?.niche||'');
  const tagalog=/tagalog|filipino|taglish/i.test(lang)||[34,35,38,39,40].includes(Number(p?.setup?.niche||0));
  const ugc=Number(p?.setup?.niche||0)===56;
  const productName=String(p?.setup?.ugcProductName||'').replace(/\s+/g,' ').trim().slice(0,80);
  const productBenefit=String(p?.setup?.ugcDescription||'').replace(/\s+/g,' ').trim().slice(0,160);
  const opening=cleanOpeningLine(p);
  const ep=episodeLabel(p);
  const baseTags=nicheTags(p,tagalog);
  const headlineWithEp=ep&&!title.toLowerCase().includes(ep.toLowerCase())?`${title} (${ep})`:title;

  const built={
    tiktok:{
      title:safeShortText(headlineWithEp,90),
      caption:[
        headlineWithEp,
        opening?`“${opening}”`:'',
        ugc&&productName
          ?(tagalog?`Sulit ba ang ${productName}? Tingnan ang buong demo bago mag-check out.`:`Is ${productName} worth trying? Watch the full demo first.`)
          :(tagalog?'Ikaw, ano ang gagawin mo dito? Comment sa baba at i-follow para sa kasunod!':'What would you do here? Comment below and follow for the next part!')
      ].filter(Boolean).join('\n\n'),
      hashtags:pickHashtags([...baseTags,tagalog?'#TikTokPH':'#FYP','#0xFlow'],5).join(' '),
      note:'Keep subtitles above the bottom 24% (caption & shop area) and away from the right 20% button rail. Turn on the AI-generated content label if required.'
    },
    shorts:{
      title:safeShortText((headlineWithEp.includes('#Shorts')?headlineWithEp:`${headlineWithEp} #Shorts`),100),
      caption:[
        headlineWithEp,
        opening?`“${opening}”`:'',
        ugc&&productName&&productBenefit?`${productName}: ${productBenefit}`:'',
        tagalog?'Panoorin hanggang dulo at mag-comment ng hula mo. Mag-subscribe para sa bagong episode!':'Watch until the end and drop your reaction in the comments. Subscribe for the next episode!'
      ].filter(Boolean).join('\n\n'),
      hashtags:pickHashtags(['#Shorts',...baseTags,'#0xFlow'],5).join(' '),
      note:'Paste Title into the Shorts title field (max 100 chars) and Caption + Hashtags into Description. Keep text above the bottom 22% title bar.'
    },
    reels:{
      title:safeShortText(headlineWithEp,90),
      caption:[
        headlineWithEp,
        opening?`“${opening}”`:'',
        tagalog?'Ano ang masasabi mo sa eksenang ito? I-share sa kaibigan na mahilig sa ganitong kuwento!':'What do you think of this twist? Share with a friend who loves stories like this!'
      ].filter(Boolean).join('\n\n'),
      hashtags:pickHashtags([...baseTags,tagalog?'#ReelsPH':'#Reels','#ShortVideo','#0xFlow'],6).join(' '),
      note:'Works for both Facebook Reels and Instagram Reels. Keep captions above the bottom 25% overlay zone.'
    },
    shopee:{
      title:safeShortText(ugc&&productName?productName:headlineWithEp,80),
      caption:safeShortText(
        ugc&&productName
          ?[productName,productBenefit||opening,tagalog?'Tingnan ang product card sa baba para sa totoong presyo at detalye.':'Check the product card below for full details and real specs.'].filter(Boolean).join(' — ')
          :[headlineWithEp,opening?`“${opening}”`:'',tagalog?'Panoorin hanggang dulo!':'Watch till the end!'].filter(Boolean).join(' · '),
        420
      ),
      hashtags:pickHashtags(ugc?[...(tagalog?['#ShopeeVideoPH','#ShopeeFinds','#BudolFinds']:['#ShopeeVideo','#ProductFinds','#DailyFinds']),'#0xFlow']:[...baseTags,tagalog?'#ShopeeVideoPH':'#ShopeeVideo'],4).join(' '),
      note:'Keep text above the bottom 28% product card area. Only state real product details; never add unverified medical or fake discount claims.'
    }
  };

  return PUBLISH_PLATFORMS.map(meta=>{
    const defaults=built[meta.id];
    const override=saved?.platforms?.[meta.id]||{};
    const finalTitle=safeShortText(override.title!==undefined?override.title:defaults.title,meta.titleMax);
    const finalCaption=String(override.caption!==undefined?override.caption:defaults.caption).trim().slice(0,meta.captionMax);
    const finalHashtags=String(override.hashtags!==undefined?override.hashtags:defaults.hashtags).trim().slice(0,300);
    return {
      ...meta,
      title:finalTitle,
      caption:finalCaption,
      hashtags:finalHashtags,
      note:defaults.note,
      postText:[finalCaption,finalHashtags].filter(Boolean).join('\n\n').slice(0,meta.captionMax)
    };
  });
}
export function platformCaptionFileText(entry){
  if(!entry||typeof entry!=='object')throw Error('Platform caption entry is required.');
  const lines=['PLATFORM: '+(entry.name||entry.id)];
  if(entry.title)lines.push('TITLE: '+entry.title);
  lines.push('','CAPTION:',entry.caption||'','','HASHTAGS:',entry.hashtags||'');
  if(entry.note)lines.push('','UPLOAD TIP:',entry.note);
  return lines.join('\n').trim()+'\n';
}
export function allPlatformsFileText(pack){
  const list=Array.isArray(pack)?pack:[];
  return list.map(entry=>platformCaptionFileText(entry).trim()).join('\n\n' + '='.repeat(48) + '\n\n')+'\n';
}
export function platformFileName(p,suffix){
  const base=String(p?.project?.title||'Story').replace(/[<>:"/\\|?*\x00-\x1f]/g,'').trim().slice(0,90)||'Story';
  const cleanSuffix=String(suffix||'caption').replace(/[^a-z0-9-]+/gi,'-').replace(/^-+|-+$/g,'').toLowerCase()||'caption';
  return `${base}-${cleanSuffix}.txt`;
}
