'use client';
import {useLayoutEffect,useRef} from 'react';
import type {ActivityEvent} from '@/lib/activity-events';
import {gameCover} from '@/lib/steam-games';
import GameCover from './game-cover';
export default function GameCard({event,onOpen}:{event:ActivityEvent;onOpen:()=>void}){
 const titleRef=useRef<HTMLElement>(null);
 useLayoutEffect(()=>{
  const el=titleRef.current;if(!el)return;
  let active=true;
  const fit=()=>{
   if(!active||!el.clientWidth)return;
   el.style.fontSize='12px';
   const available=el.clientWidth-4;
   if(el.scrollWidth>el.clientWidth){
    el.style.fontSize=(12*available/(el.scrollWidth-4))+'px';
    // Account for fractional glyph widths after the first measurement.
    while(el.scrollWidth>el.clientWidth){const size=parseFloat(el.style.fontSize);if(size<=0.5)break;el.style.fontSize=(size-0.1)+'px'}
   }
  };
  fit();const observer=new ResizeObserver(fit);observer.observe(el);
  void document.fonts.ready.then(fit);
  return()=>{active=false;observer.disconnect()};
 },[event.title]);
 const cover=event.category==='games'?gameCover(event):event.category==='cooking'&&event.photoIds?.length?'/api/image/'+event.photoIds[0]:event.cover;
 return <article id={'activity-'+event.id} className="activity-event game-card"><button type="button" className="game-card-button" title={event.title} aria-haspopup="dialog" aria-controls={'activity-comments-'+event.id} aria-label={event.title} onClick={onOpen}>{cover&&<GameCover cover={cover} fallback={event.category==='games'?(event.customCover?event.officialCover:event.headerImage):undefined} title={event.title} className="activity-cover"/>}<b ref={titleRef} className="compact-card-title">{event.title}</b></button></article>;
}
