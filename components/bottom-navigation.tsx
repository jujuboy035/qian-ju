'use client';
import Weather from './weather';
const items=[['love','weather','想你打卡'],['list','✿','一起做事'],['home','⌂','首页'],['memories','memory','回忆'],['questions','✉','想更了解你'],['map','globe','探索蓝星']];
export default function BottomNavigation({tab,onNavigate}:{tab:string;onNavigate:(tab:string)=>void}){
 return <nav className="bottom-navigation" aria-label="主导航">{items.map(([value,icon,label])=>{
  const active=tab===value||(value==='home'&&tab==='letters');
  return <button type="button" key={value} aria-label={label} aria-current={active?'page':undefined} className={active?'active':''} onClick={()=>onNavigate(value)}><span aria-hidden="true">{icon==='weather'?<Weather/>:icon==='globe'?<svg className="nav-globe" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.4 2.4 3.4 5.4 3.4 9S14.4 18.6 12 21M12 3C9.6 5.4 8.6 8.4 8.6 12s1 6.6 3.4 9"/></svg>:icon==='memory'?<svg className="nav-memory" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 3v18M11 15l2-2 2 2 3-4M11 7h5"/></svg>:icon}</span><span className="nav-label">{label}</span></button>
 })}</nav>
}
