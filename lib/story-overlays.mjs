 
export const MAX_MUSIC_BYTES=30*1024*1024;
export function captionSettings(value){
  const rawText=String(value?.text||'').trim();
  if(value?.style==='comment'){
    if(rawText.length>300)throw Error('Keep viewer comment cards under 300 characters.');
    const showAuthor=value?.showAuthor===true;
    const author=showAuthor?String(value?.author||'').replace(/^@+/,'').replace(/\s+/g,' ').trim().slice(0,40):'';
    return {enabled:!!value?.enabled&&!!rawText,text:rawText,style:'comment',author,showAuthor:Boolean(showAuthor&&author)};
  }
  if(rawText.length>240)throw Error('Keep each scene caption under 240 characters.');
  return {enabled:!!value?.enabled&&!!rawText,text:rawText,style:value?.style==='bold'?'bold':'clean'};
}
export function commentCardCaption(viewerComment){
  const text=String(viewerComment?.text||'').replace(/\s+/g,' ').trim().slice(0,300);
  if(!text)return {enabled:false,text:'',style:'clean'};
  const showAuthor=viewerComment?.showAuthor===true;
  const author=showAuthor?String(viewerComment?.author||'').replace(/^@+/,'').replace(/\s+/g,' ').trim().slice(0,40):'';
  return captionSettings({enabled:true,style:'comment',text,author,showAuthor:Boolean(showAuthor&&author)});
}
export function trimCaptionDraft({enabled,text,style},existing=null){
  if(style==='comment'){
    const base=existing?.style==='comment'?existing:null;
    return captionSettings({enabled,text,style:'comment',author:base?.author,showAuthor:base?.showAuthor===true});
  }
  return captionSettings({enabled,text,style});
}
export function audioSettings(value={}){
  const level=(x,fallback)=>{const n=x===undefined?fallback:Number(x);if(!Number.isFinite(n)||n<0||n>1)throw Error('Audio volume must be between 0 and 100%.');return n;};
   
  return {originalVolume:level(value.originalVolume,1),musicVolume:level(value.musicVolume,.35),duck:value.duck===true};
}
export function musicFade(time,total){return Math.max(0,Math.min(1,time/.5,(total-time)/.5));}
function wrapBubbleLines(ctx,text,maxWidth){
  const lines=[];
  for(const rawWord of String(text||'').split(/\s+/).filter(Boolean)){
    let word=rawWord;
    while(ctx.measureText(word).width>maxWidth&&word.length>1){
      let cut=word.length-1;
      while(cut>1&&ctx.measureText(word.slice(0,cut)).width>maxWidth)cut--;
      lines.push(word.slice(0,cut));word=word.slice(cut);
    }
    const last=lines.length-1;
    if(last>=0&&ctx.measureText(lines[last]+' '+word).width<=maxWidth)lines[last]+=' '+word;
    else lines.push(word);
  }
  return lines;
}
function drawBubblePath(ctx,x,y,w,h,r,tailX,tailW,tailH){
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);
  ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  ctx.lineTo(tailX+tailW,y+h);
  ctx.lineTo(tailX+tailW*.25,y+h+tailH);
  ctx.lineTo(tailX,y+h);
  ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);
  ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);
  ctx.closePath();
}
function drawCommentCard(ctx,width,height,c){
  ctx.save();
  const base=width>height?height*.9:width,maxCardWidth=Math.round(width*(width>height?.68:.84));
  const padX=Math.round(base*.038),padY=Math.round(base*.028),barW=Math.max(4,Math.round(base*.008)),gapX=Math.round(base*.02);
  const maxTextWidth=maxCardWidth-padX*2-barW-gapX;
  let size=Math.max(15,Math.round(base*.038)),lines=[];
  for(;size>=13;size-=2){
    ctx.font=`600 ${size}px Arial, sans-serif`;
    lines=wrapBubbleLines(ctx,'“'+c.text+'”',maxTextWidth);
    if(lines.length<=6)break;
  }
  if(lines.length>6)lines=[...lines.slice(0,5),lines[5].replace(/\s*\S*$/,'…')];
  const labelSize=Math.max(11,Math.round(size*.72)),header=c.showAuthor&&c.author?'Viewer comment · '+c.author:'Viewer comment';
  ctx.font=`700 ${labelSize}px Arial, sans-serif`;
  const headerWidth=ctx.measureText(header).width;
  ctx.font=`600 ${size}px Arial, sans-serif`;
  const widest=Math.max(headerWidth,...lines.map(l=>ctx.measureText(l).width));
  const cardWidth=Math.min(maxCardWidth,Math.max(Math.round(width*.46),Math.ceil(widest+padX*2+barW+gapX)));
  const lineHeight=Math.round(size*1.32),headerGap=Math.round(labelSize*1.55);
  const cardHeight=padY*2+headerGap+lines.length*lineHeight;
  const x=Math.round((width-cardWidth)/2),y=Math.round(height*(width>height?.10:.12));
  const radius=Math.max(12,Math.round(base*.026)),tailH=Math.max(10,Math.round(base*.018)),tailW=Math.max(16,Math.round(base*.028));
  if(typeof ctx.beginPath==='function'&&typeof ctx.quadraticCurveTo==='function'&&typeof ctx.fill==='function'){
    drawBubblePath(ctx,x,y,cardWidth,cardHeight,radius,x+Math.round(radius*1.4),tailW,tailH);
    ctx.fillStyle='rgba(16,13,27,.92)';ctx.fill();
    if(typeof ctx.stroke==='function'){ctx.lineWidth=Math.max(1.5,base*.003);ctx.strokeStyle='rgba(176,148,255,.65)';ctx.stroke();}
  }else{
    ctx.fillStyle='rgba(16,13,27,.92)';ctx.fillRect(x,y,cardWidth,cardHeight);
  }
  const textX=x+padX+barW+gapX,innerWidth=cardWidth-padX*2-barW-gapX;
  ctx.fillStyle='#a98bff';ctx.fillRect(x+padX,y+padY,barW,cardHeight-padY*2);
  ctx.textAlign='left';ctx.textBaseline='top';
  ctx.font=`700 ${labelSize}px Arial, sans-serif`;ctx.fillStyle='#cbb6ff';
  ctx.fillText(header,textX,y+padY,innerWidth);
  ctx.font=`600 ${size}px Arial, sans-serif`;ctx.fillStyle='#ffffff';
  lines.forEach((line,i)=>ctx.fillText(line,textX,y+padY+headerGap+i*lineHeight,innerWidth));
  ctx.restore();
}
export function drawCaption(ctx,width,height,value){
  const c=captionSettings(value);if(!c.enabled)return;
  if(c.style==='comment')return drawCommentCard(ctx,width,height,c);
  ctx.save();let size=Math.round((width>height?height*.9:width)*(c.style==='bold'?.06:.048)),lines=[];
  const text=c.style==='bold'?c.text.toUpperCase():c.text;
  for(;size>=14;size-=2){
    ctx.font=`${c.style==='bold'?800:650} ${size}px Arial, sans-serif`;lines=[];
    for(const word of text.split(/\s+/)){const last=lines.length-1;if(last>=0&&ctx.measureText(lines[last]+' '+word).width<width*.84)lines[last]+=' '+word;else lines.push(word);}
    if(lines.length<=4&&lines.every(line=>ctx.measureText(line).width<width*.88))break;
  }
   
  const lineHeight=size*1.25,padding=size*.45,boxHeight=lines.length*lineHeight+padding*2,y=height*.83-boxHeight;
  ctx.fillStyle='rgba(9,7,16,.78)';ctx.fillRect(width*.06,y,width*.88,boxHeight);
  ctx.textAlign='center';ctx.textBaseline='top';ctx.fillStyle=c.style==='bold'?'#f8df86':'#ffffff';
  lines.forEach((line,i)=>ctx.fillText(line,width/2,y+padding+i*lineHeight,width*.84));ctx.restore();
}
