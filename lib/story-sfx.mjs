import {duckCurve} from './story-finish.mjs';

const RULES = [
  ['footsteps', /\b(?:footsteps?|walks?\s+(?:away|across|down|in|out|toward\w*|over)|naglakad|humakbang|yabag|mga hakbang)\b/giu],
  ['door', /\b(?:door\s+(?:slams?|creaks?|opens?|shuts?|closes?)|(?:opens?|shuts?|slams?|closes?)\s+(?:the\s+)?door|knocks?\s+(?:on|at)\s+(?:the\s+)?door|kumakatok|kumatok|bumukas ang pinto|sumara ang pinto)\b/giu],
  ['rain', /\b(?:pouring rain|heavy rain|rain pours?|raining|raindrops?|umuulan|bumuhos ang ulan|malakas na ulan|patak ng ulan)\b/giu],
  ['thunder', /\b(?:thunder(?:clap|storm)?|rumbling thunder|kulog|kumukulog)\b/giu],
  ['impact', /\b(?:heavy impact|(?:loud|heavy)\s+thud|(?:falls?|crashes?)\s+to the (?:floor|ground)|bumagsak|kalabog)\b/giu],
  ['glass', /\b(?:glass\s+(?:breaks?|shatters?)|shattering glass|basag na salamin|nabasag ang (?:baso|salamin))\b/giu],
  ['notification', /\b(?:phone\s+(?:rings?|buzzes?|chimes?)|notification (?:chime|sound)|tumunog ang (?:selpon|telepono)|nag-ring ang (?:selpon|telepono))\b/giu],
  ['whoosh', /\b(?:sudden whoosh|whip pan|whip-pan|whips? past|mabilis na pagdaan)\b/giu],
  ['sting', /\b(?:sudden reveal|shocking reveal|secret is revealed|dramatic reveal|sikretong nabunyag|nabunyag ang lihim)\b/giu],
  ['heartbeat', /\b(?:heart(?:beat| pounding)|pounding heart|mabilis na tibok|kumakabog ang dibdib)\b/giu],
];
const PRESETS = {
  subtle: {count:1,volume:.12,first:['footsteps','door','rain','notification','glass']},
  cinematic: {count:3,volume:.20,first:['thunder','impact','glass','whoosh']},
  teleserye: {count:2,volume:.23,first:['sting','heartbeat','door','notification']},
};
const PACK_URL = new URL('../assets/story-sfx/pack.json', import.meta.url);

export function sfxPreset(value) {
  return typeof value==='string'&&Object.hasOwn(PRESETS,value) ? value : 'off';
}

export function planSoundEffects(prompt,preset,available) {
  const style=PRESETS[sfxPreset(preset)];
  if(!style||!available.size)return [];
  const text=String(prompt||'').replace(/["“][^"”\n]*["”]/g,' ').normalize('NFKC');
  if(/\b(?:no|without)\s+(?:added\s+)?(?:sound effects|sfx)\b/i.test(text))return [];
  const hits=[];
  for(const [id,pattern] of RULES){
    if(!available.has(id))continue;
    for(const match of text.matchAll(pattern)){
      const lead=text.slice(Math.max(0,match.index-70),match.index).split(/[.!?;,\n]/).at(-1);
      if(/\b(?:no|not|never|without|walang|hindi)\s+(?:[\p{L}-]+\s+){0,2}$/iu.test(lead))continue;
      const priority=style.first.indexOf(id);
      hits.push({id,index:match.index,priority:priority<0?style.first.length:priority});
      break;
    }
  }
  const chosen=hits.sort((a,b)=>a.priority-b.priority||a.index-b.index).slice(0,style.count).sort((a,b)=>a.index-b.index);
  return chosen.map(({id},index)=>({id,at:chosen.length===1?.25:.16+index*.57/(chosen.length-1),volume:style.volume}));
}

export function createStorySoundPack({url=PACK_URL,fetchFile=globalThis.fetch,decode}={}) {
  let manifest;
  const buffers=new Map();
  const readFiles=()=>manifest??=(async()=>{
    const response=await fetchFile(url);
    if(!response.ok)return new Map();
    const {sounds}=await response.json();
    return new Map(RULES.flatMap(([id])=>{
      const name=sounds?.[id];
      return typeof name==='string'&&/^[a-z0-9][a-z0-9_-]*\.(?:wav|mp3|ogg)$/i.test(name)?[[id,name]]:[];
    }));
  })().catch(()=>new Map());
  const load=name=>{
    if(!buffers.has(name))buffers.set(name,(async()=>{
      const response=await fetchFile(new URL(name,url));
      if(!response.ok)return null;
      const bytes=await response.arrayBuffer();
      if(!bytes.byteLength||bytes.byteLength>2*1024*1024)return null;
      const buffer=await (decode?decode(bytes):new OfflineAudioContext(2,1,48000).decodeAudioData(bytes));
      return buffer?.duration>0&&buffer.duration<=4?buffer:null;
    })().catch(()=>null));
    return buffers.get(name);
  };
  return {
    async available(){return (await readFiles()).size>0;},
    async plan(prompt,preset){
      if(sfxPreset(preset)==='off')return [];
      const files=await readFiles();
      const plans=await Promise.all(planSoundEffects(prompt,preset,files).map(async effect=>({...effect,buffer:await load(files.get(effect.id))})));
      return plans.filter(effect=>effect.buffer);
    },
  };
}
export const storySoundPack=createStorySoundPack();

 
export function soundEffectVoices(original,trimStart,storyOffset,narration) {
  const voices=original.map(v=>({start:v.start-trimStart,end:v.end-trimStart}));
  if(narration?.volume>0)for(const slice of narration.slices||[]){
    const length=Math.min(slice.length,(narration.duration??Infinity)-(slice.from??0));
    if(length>0)voices.push({start:slice.at-storyOffset,end:slice.at+length-storyOffset});
  }
  return voices;
}

 
export function scheduleSoundEffects(context,effects,sourceDuration,range,voice,{from=0,rate=1}={}) {
  const nodes=[];
  if(!effects.length||!Number.isFinite(sourceDuration)||!(range.duration>0))return nodes;
  const step=.02,curve=duckCurve(voice.filter(v=>v.end+.35>0&&v.start-.15<range.duration),range.duration,{step,duck:.20});
  for(const effect of effects){
    const position=Math.max(.08,sourceDuration*effect.at)-range.start;
    if(position<0||position>=range.duration)continue;
    const at=Math.max(position,from),skip=at-position,end=Math.min(position+effect.buffer.duration,range.duration);
    if(at>=end)continue;
    const length=end-at,fade=Math.min(.035,(end-position)/2);
    const gain=context.createGain(),sample=context.createBufferSource();
    const when=context.currentTime+(at-from)/rate;
    const values=new Float32Array(Math.max(2,Math.ceil(length/.01)+1));
    for(let i=0;i<values.length;i++){
      const t=at+i*length/(values.length-1),slot=Math.floor(t/step),frac=t/step-slot;
      const a=curve[Math.min(slot,curve.length-1)],b=curve[Math.min(slot+1,curve.length-1)];
      const envelope=Math.max(0,Math.min(1,(t-position)/fade,(end-t)/fade));
      values[i]=effect.volume*envelope*(a+(b-a)*frac);
    }
    gain.gain.setValueCurveAtTime(values,when,length/rate);
    sample.buffer=effect.buffer;sample.playbackRate.value=rate;
    sample.connect(gain);gain.connect(context.destination);
    sample.onended=()=>{sample.disconnect();gain.disconnect();};
    sample.start(when,skip,length);
    nodes.push(sample);
  }
  return nodes;
}
