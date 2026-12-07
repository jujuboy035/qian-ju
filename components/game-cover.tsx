'use client';
import {useEffect,useState} from 'react';
export default function GameCover({cover,fallback,title,className=''}:{cover?:string;fallback?:string;title:string;className?:string}){
 const [src,setSrc]=useState(cover||fallback||'');useEffect(()=>setSrc(cover||fallback||''),[cover,fallback]);return src?<img className={'game-cover '+className} src={src} alt={title} loading="lazy" onError={()=>setSrc(src!==fallback&&fallback?fallback:'')}/>:<span className={'game-cover game-cover-empty '+className} aria-label={title+'暂无封面'}>暂无封面</span>;
}
