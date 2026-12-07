'use client';
import ActionIcon from './action-icon';

import {moods,getMood} from '@/models/moods';
import Weather from '@/components/weather';
import CharacterAvatar from '@/components/character-avatar';
import { useEffect, useState } from 'react';
import { checkinKey, checkinNames, getCheckins, tokyoDay } from '@/models/checkins';

export default function LoveCheckin({user,data,onSaved}:{user:string,data:Record<string,any>,onSaved:(result:any)=>void}) {
  const [now,setNow]=useState(()=>new Date());
  const [moodDraft,setMoodDraft]=useState<string|null>(null);
  const [note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[limit,setLimit]=useState(14);
  useEffect(()=>{const id=setInterval(()=>setNow(new Date()),30000);return()=>clearInterval(id)},[]);
  const today=tokyoDay(now),history=getCheckins(data),mine=history.find(x=>x.date===today&&x.name===user);
  const todayRecords=history.filter(x=>x.date===today),bothToday=todayRecords.length===2;
  const days=[...new Set(history.map(x=>x.date))];
  const mineCount=history.filter(x=>x.name===user).length;
  const togetherCount=days.filter(date=>history.filter(x=>x.date===date).length===2).length;

  const selectedMood=moodDraft??mine?.mood??'';
  async function checkIn(action?:'mood') {
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/checkin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({note:note.trim(),...(selectedMood?{mood:selectedMood}:{}),action})});
      const result:any=await response.json();
      if(!response.ok)throw Error(result.error||'保存失败，请再试一次。');
      onSaved(result);setNow(new Date());setNote('');setMoodDraft(null);
    }catch(e:any){setError(e.message)}finally{setBusy(false)}
  }

  return <section className="page-section love-page">
    <span className="eyebrow">今天也想到你</span>
    <h1>今天，也有<br/>想到你的瞬间。</h1>
    <p>有想分享的小事，就来留一句话。</p>
    <div className="love-postcard">
      <time className="love-today" dateTime={today}>{now.toLocaleDateString('zh-CN',{timeZone:'Asia/Tokyo',month:'long',day:'numeric',weekday:'long'})}</time>
      <div className={'love-illustration'+(mine?' is-stamped':'')} aria-hidden="true"><CharacterAvatar name="AccountA"/><span className="love-big-heart"><Weather/></span><CharacterAvatar name="AccountB"/></div>
      <h2>{bothToday?'今天，我们都来过。':mine?'今天的心情，已经记下了。':'想到对方的时候，就来打个卡。'}</h2>
      <p>{bothToday?'真巧，我们都想起了彼此。':mine?'有趣的小事，或最近的生活都可以。':'不写字也没关系，轻轻点一下就好。'}</p>
      <fieldset className="mood-picker" disabled={busy}><legend>今天的心情 <small>（选填）</small></legend><div>{moods.map(m=><button type="button" key={m.id} className={selectedMood===m.id?'selected':''} aria-pressed={selectedMood===m.id} onClick={()=>setMoodDraft(m.id)}><span aria-hidden="true">{m.emoji}</span><small>{m.label}</small></button>)}</div></fieldset>
      {mine&&selectedMood&&selectedMood!==mine.mood&&<button type="button" className="mood-save" disabled={busy} onClick={()=>void checkIn('mood')}>保存今天的心情</button>}
      {!mine&&<label className="love-note-label">留一句话 <small>（选填）</small><textarea rows={2} maxLength={120} disabled={busy} value={note} onChange={e=>setNote(e.target.value)} placeholder="看到一家小店，觉得你应该会喜欢。"/></label>}
      <button type="button" className={'primary love-checkin-button'+(mine?' is-checked':'')} disabled={busy||!!mine} onClick={()=>{void checkIn()}}>{busy?'正在记录…':mine?'✓ 今天已打卡':'☀ 今天，我想你了'}</button>
      <small className="love-once">按日本时间计算，每人每天可打卡一次。</small>
      {error&&<p role="alert" className="error">{error}</p>}
      <p role="status" className="sr-only">{mine?'已记录今天的打卡。':''}</p>
    </div>

    <div className="section-heading"><div><span className="eyebrow">今天的问候</span><h2>今天打卡</h2></div></div>
    <div className="love-today-grid">{checkinNames.map((name,i)=>{
      const record=data[checkinKey(today,name)];
      return <article key={name} className={'love-person'+(record?' has-heart':'')}><span className="love-avatar" aria-hidden="true"><CharacterAvatar name={name}/></span><h3>{name}</h3><span className="love-person-status">{record?'☀ 已打卡':'○ 还没打卡'}</span>{getMood(record?.mood)&&<span className="mood-chip">{getMood(record.mood)!.emoji} {getMood(record.mood)!.label}</span>}{record?.note&&<p className="love-person-note">{record.note}</p>}</article>
    })}</div>

    <div className="love-stats"><div><strong>{mineCount}</strong><span>我的打卡天数</span></div><span className="love-stats-heart" aria-hidden="true">✿</span><div><strong>{togetherCount}</strong><span>共同打卡天数</span></div></div>
    <div className="section-heading"><div><span className="eyebrow">日常碎片</span><h2>留下的小日常</h2></div></div>
    {days.length===0?<div className="love-history-empty"><span aria-hidden="true">✿</span><p>看到什么，忽然想起对方时。<br/>就来这里，轻轻留下一句话。</p></div>:<div className="love-history">{days.slice(0,limit).map(date=><article key={date} className="love-history-day"><time dateTime={date}>{date.replaceAll('-','.')} {date===today&&<small>今天</small>}</time><div>{checkinNames.map((name,i)=>{
      const record=data[checkinKey(date,name)];
      return <div key={name} className={'love-history-person'+(record?' recorded':'')}><span aria-hidden="true"><CharacterAvatar name={name}/></span><div><b>{name}</b>{getMood(record?.mood)&&<span className="mood-chip">{getMood(record.mood)!.emoji} {getMood(record.mood)!.label}</span>}<p>{record?(record.note||'今天，也有想到你。'):'这一天还没有打卡记录'}</p></div><span className="history-heart" aria-label={record?'已打卡':'暂无记录'}>{record?'☀':'○'}</span></div>
    })}</div></article>)}</div>}
    {days.length>limit&&<button className="love-load-more" onClick={()=>setLimit(limit+14)}><ActionIcon kind="more" label="查看更早的记录"/></button>}
  </section>;
}
