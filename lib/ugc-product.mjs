export const PRODUCT_ASSET_ID='asset_001';
export const MAX_PRODUCT_BYTES=15*1024*1024;
export const FORMATS=[['Presenter + product','Character host and B-roll'],['Hands-only demo','Hands-only process'],['Product showcase','B-roll with narration']];
export function defaults(a={}){
 return {...a,niche:'56',topicMode:'Creative brief',topic:a.topic||'Create an ad from the supplied product brief.',language:a.language||'English',sceneDuration:a.sceneDuration||'10',sceneCount:a.sceneCount||'3',format:FORMATS.some(([,v])=>v===a.format)?a.format:FORMATS[0][1],style:'Photorealistic cinematic',imageMode:'Extension image queue',exportProfile:'Scene image + video',imageWorkflow:'Reference images first',destination:'Save in extension',ugcVoice:a.ugcVoice||'Male',ugcTheme:a.ugcTheme||'Problem → solution',ugcLocation:a.ugcLocation||'Auto'};
}
export function validateProductImage(file){
 if(!(file instanceof Blob)||!file.size||file.size>MAX_PRODUCT_BYTES||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Upload a PNG, JPG or WEBP product image under 15 MB.');
 return file;
}
export async function productMedia(file){
 validateProductImage(file);
 const bytes=await file.arrayBuffer(),digest=await crypto.subtle.digest('SHA-256',bytes);
 return {blob:file,name:'p01_asset_001.'+({'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[file.type]),sha256:Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join(''),source:'uploaded-product'};
}
 
 
 
export const SHOP_MAX_PHOTOS=4;
export const SHOP_PACK_SCENES='3',SHOP_PACK_SECONDS='8';    
 
export const SHOP_ORIGINS=['https://shopee.ph/*','https://*.shopee.ph/*','https://shop.tiktok.com/*','https://www.tiktok.com/*'];
export function shopKind(url){
 let u;try{u=new URL(String(url||''));}catch{return '';}
 if(u.protocol!=='https:')return '';
 if(u.hostname==='shopee.ph'||u.hostname.endsWith('.shopee.ph'))return 'shopee';
 if(u.hostname==='shop.tiktok.com')return 'tiktok';
 if(u.hostname==='www.tiktok.com'&&/^\/(?:view\/product|shop)\//.test(u.pathname))return 'tiktok';
 return '';
}
 
export function parseBullets(text,max=12){
 const seen=new Set(),out=[];
 for(let line of String(text||'').split(/\r?\n|•|\u2022/)){
  for(let i=0;i<3;i++)line=line.replace(/^\s*(?:[\-*–—·▪●○✓✔✅☑️➤►>#]+|\d{1,2}[.)](?!\d))\s*/u,'');line=line.replace(/\s+/g,' ').trim();
  if(line.length<3||/https?:\/\/|www\./i.test(line))continue;
  const key=line.toLowerCase();if(seen.has(key))continue;seen.add(key);
  out.push(line.slice(0,200));if(out.length>=max)break;
 }
 return out;
}
export function bulletText(lines){return lines.map(l=>'- '+l).join('\n').slice(0,4000);}
 
 
const PAGE_NOISE=/₱|\bphp\s?\d|\bsold\b|\bnabenta\b|\bratings?\b|\breviews?\b|\bshipping\b|\bvoucher\b|\bfollowers?\b|\bchat now\b|\badd to cart\b|\bbuy now\b|\bguarantee\b|\breturn\b|\bfree\b|%\s*off|\bstocks? left\b/i;
export function cleanProductText({title='',lines=[]}={}){
 const name=String(title||'').replace(/\s*[|–-]\s*(?:Shopee(?: Philippines)?|TikTok(?: Shop)?)\s*$/i,'').replace(/\s+/g,' ').trim().slice(0,120);
 return {name,bullets:parseBullets(lines.filter(l=>!PAGE_NOISE.test(l)).join('\n'))};
}
 
export function pageReadProduct(){
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
 const meta=n=>document.querySelector('meta[property="'+n+'"],meta[name="'+n+'"]')?.content||'';
 const h1=[...document.querySelectorAll('h1')].find(visible)?.innerText||'';
 const title=(h1||meta('og:title')||document.title||'').trim();
 let lines=[];
 const heads=[...document.querySelectorAll('h1,h2,h3,h4,div,span,section')].filter(e=>e.childElementCount===0&&/^(?:product description|description|product details|paglalarawan(?: ng produkto)?|about this (?:product|item))$/i.test((e.textContent||'').trim())&&visible(e));
 for(const head of heads){
  let box=head.parentElement;for(let i=0;i<4&&box&&(box.innerText||'').length<80;i++)box=box.parentElement;
  if(box&&visible(box))lines.push(...(box.innerText||'').split('\n'));
  if(lines.length>6)break;
 }
 if(!lines.length)lines=[...document.querySelectorAll('li')].filter(visible).map(e=>e.innerText||'').filter(t=>t.length>8&&t.length<220).slice(0,30);
 return {title:title.slice(0,300),lines:lines.map(l=>l.trim()).filter(Boolean).slice(0,60).map(l=>l.slice(0,300))};
}
 
 
export function sheetLayout(sizes,width=1536,gap=24){
 const n=sizes.length;if(n<1||n>SHOP_MAX_PHOTOS)throw Error('Use 1 to 4 product photos.');
 const cols=n===1?1:2,rows=Math.ceil(n/cols),cell=Math.floor((width-gap*(cols+1))/cols),height=rows*cell+gap*(rows+1);
 const cells=sizes.map(({width:w,height:h},i)=>{
  const scale=Math.min(cell/w,cell/h),dw=Math.round(w*scale),dh=Math.round(h*scale),col=i%cols,row=Math.floor(i/cols);
   
  const left=n===3&&i===2?Math.floor((width-cell)/2):gap+col*(cell+gap);
  return {x:left+Math.floor((cell-dw)/2),y:gap+row*(cell+gap)+Math.floor((cell-dh)/2),w:dw,h:dh};
 });
 return {width,height,cells};
}
export async function productSheet(files){
 const list=[...files];if(list.length<1||list.length>SHOP_MAX_PHOTOS)throw Error('Add 2 to 4 product photos (1 also works).');
 list.forEach(validateProductImage);
 if(list.length===1)return productMedia(list[0]);
 const bitmaps=await Promise.all(list.map(f=>createImageBitmap(f)));
 try{
  const {width,height,cells}=sheetLayout(bitmaps.map(b=>({width:b.width,height:b.height})));
  const canvas=new OffscreenCanvas(width,height),ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,width,height);
  bitmaps.forEach((b,i)=>ctx.drawImage(b,cells[i].x,cells[i].y,cells[i].w,cells[i].h));
  const blob=await canvas.convertToBlob({type:'image/jpeg',quality:0.92});
  return productMedia(blob);
 }finally{bitmaps.forEach(b=>b.close());}
}
 
export function shopPackSetups(base,angles){
 if(!angles.length)throw Error('Pick at least one video angle.');
 const name=String(base.ugcProductName||'').trim();
 return angles.map(angle=>{
  const a=defaults({...base,sceneCount:SHOP_PACK_SCENES,sceneDuration:SHOP_PACK_SECONDS});
  return {...a,sceneCount:SHOP_PACK_SCENES,sceneDuration:SHOP_PACK_SECONDS,ugcAngle:angle.id,ugcTheme:angle.theme,topic:'Shop video: '+(name||'your product')+' · '+angle.label};
 });
}
