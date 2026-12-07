'use client';

import {useLayoutEffect,useRef} from 'react';
import type {ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {lockPageScroll} from '@/lib/modal-scroll-lock';

export default function ModalFrame({children}:{children:ReactNode}) {
  const overlay=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const previous=document.activeElement;
    const release=lockPageScroll();
    let frame=0;
    function updateViewport(){
      const view=window.visualViewport,node=overlay.current;
      if(!view||!node)return;
      node.style.setProperty('--modal-viewport-height',`${view.height}px`);
      node.style.setProperty('height',`${view.height}px`);
      node.style.setProperty('top',`${view.offsetTop}px`);
      node.style.setProperty('left',`${view.offsetLeft}px`);
      node.style.setProperty('width',`${view.width}px`);
    }
    function scheduleUpdate(){cancelAnimationFrame(frame);frame=requestAnimationFrame(updateViewport)}
    function onKeyDown(event:KeyboardEvent){
      const root=overlay.current;if(!root||root!==Array.from(document.querySelectorAll('.modal-frame')).at(-1))return;
      if(event.key==='Escape'){const close=root.querySelector<HTMLButtonElement>('.close:not(:disabled)');if(close){event.preventDefault();close.click()}return}
      if(event.key!=='Tab')return;
      const items=Array.from(root.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]')).filter(el=>el.getClientRects().length>0);
      if(!items.length)return;const first=items[0],last=items[items.length-1];
      if(event.shiftKey&&(document.activeElement===first||!root.contains(document.activeElement))){event.preventDefault();last.focus()}
      else if(!event.shiftKey&&(document.activeElement===last||!root.contains(document.activeElement))){event.preventDefault();first.focus()}
    }
    document.addEventListener('keydown',onKeyDown);
    updateViewport();
    // Start on the close control instead of triggering a mobile keyboard or file picker.
    overlay.current?.querySelector<HTMLButtonElement>('.close')?.focus({preventScroll:true});
    window.visualViewport?.addEventListener('resize',scheduleUpdate);
    window.visualViewport?.addEventListener('scroll',scheduleUpdate);
    window.addEventListener('resize',scheduleUpdate);
    return()=>{
      document.removeEventListener('keydown',onKeyDown);
      cancelAnimationFrame(frame);
      window.visualViewport?.removeEventListener('resize',scheduleUpdate);
      window.visualViewport?.removeEventListener('scroll',scheduleUpdate);
      window.removeEventListener('resize',scheduleUpdate);
      release();
      if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
    };
  },[]);
  if(typeof document==='undefined')return null;
  return createPortal(<div ref={overlay} className="overlay modal-frame">{children}</div>,document.body);
}
