'use client';
import ActionIcon from './action-icon';

import { useState, useEffect } from 'react';
import OutingDialog,{type OutingDraft} from './outing-dialog';
import { getDateDay } from '@/models/dates';
import { tokyoDay } from '@/models/checkins';
import { getOutings } from '@/models/outings';
import type {OutingEntry} from '@/models/outings';

type Comment={id:string;text:string;by:string;createdAt:string};
function OutingComments({outingId}:{outingId:string}){
 const [open,setOpen]=useState(false),[comments,setComments]=useState<Comment[]>([]),[text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function refresh(){const r=await fetch('/api/outing-comments?outingId='+encodeURIComponent(outingId));if(!r.ok)throw Error('评论加载失败，请重试。');const data:any=await r.json();setComments(data.comments)}
 useEffect(()=>{void refresh().catch(()=>setError('评论加载失败，请重试。'))},[outingId]);
 async function submit(e:React.FormEvent){e.preventDefault();if(!text.trim()||busy)return;setBusy(true);setError('');try{const r=await fetch('/api/outing-comments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({outingId,text})});const data:any=await r.json();if(!r.ok)throw Error(data.error||'评论发送失败');setComments(c=>[...c,data.comment]);setText('')}catch(e:any){setError(e.message)}finally{setBusy(false)}}
 return <div className="outing-comments"><button type="button" className="comment-toggle" onClick={()=>{setOpen(!open);if(!open)void refresh().catch(()=>setError('评论加载失败，请重试。'))}} aria-expanded={open}>♡ 评论 {comments.length||''} {open?'⌃':'⌄'}</button>{open&&<div className="comment-body">{comments.map(c=><div className="comment-item" key={c.id}><b>{c.by}</b><time>{new Date(c.createdAt).toLocaleDateString('zh-CN',{timeZone:'Asia/Tokyo',month:'short',day:'numeric'})}</time><p>{c.text}</p></div>)}{!comments.length&&!error&&<p className="comment-empty">留下你想说的话吧。</p>}<form onSubmit={submit}><label className="sr-only" htmlFor={'comment-'+outingId}>写评论</label><input id={'comment-'+outingId} value={text} onChange={e=>setText(e.target.value)} placeholder="写一句话…" maxLength={500}/><button type="submit" disabled={busy||!text.trim()}><ActionIcon kind={busy?'busy':'send'} label={busy?'正在发送评论':'发送评论'}/></button></form>{error&&<p role="alert">{error}</p>}</div>}</div>
}

type Draft=OutingDraft;

export default function OutingHistory({data,onSaved}:{data:Record<string,any>;onSaved:(result:any)=>void}) {
  const [draft,setDraft]=useState<Draft|null>(null),[limit,setLimit]=useState(3);
  const entries=getOutings(data),plan=data.date,planDay=getDateDay(plan),today=tokyoDay();
  function add(){setDraft({day:today,title:'',place:'',note:''})}
  function fromPlan(){setDraft({day:planDay,title:plan.title||'',place:plan.place||'',placeId:plan.placeId,placeIds:plan.placeIds,endDay:plan.endDay||planDay,kind:plan.kind||'date',note:plan.note||'',sourcePlan:plan,sourcePlanId:'date'})}
  function edit(entry:OutingEntry){setDraft({...entry,previous:data[entry.id]})}
  return <section className="outing-history" aria-labelledby="outing-history-title">
    {planDay&&planDay<=today&&<button type="button" className="outing-finish-plan" onClick={fromPlan}>✎ 把这次出行记下来</button>}
    <div className="section-heading"><div><span className="eyebrow">出行手账</span><h2 id="outing-history-title">出行记录</h2></div><button type="button" onClick={add}><ActionIcon kind="add" label="添加记录"/></button></div>
    {entries.length===0?<button type="button" className="outing-empty" onClick={add}><span aria-hidden="true">✎</span><b>把开心的日子，一天一天记下来。</b><small>写下日期、去过的地方，还有想记住的小事。</small></button>:<>
      <p className="outing-count">一起留下的出行记录。</p>
      <div className="outing-timeline">{entries.slice(0,limit).map(entry=><article className="outing-entry" key={entry.id}>
        <div className="outing-entry-top"><time dateTime={entry.day}>{new Date(entry.day+'T00:00:00+09:00').toLocaleDateString('zh-CN',{timeZone:'Asia/Tokyo',year:'numeric',month:'short',day:'numeric',weekday:'short'})}</time><button type="button" aria-label={entry.title+'的记录：编辑'} onClick={()=>edit(entry)}><ActionIcon kind="edit" label="编辑记录"/></button></div>
        <div className={"outing-entry-body"+(entry.photoIds?.length?" has-photos":"")}><div className="outing-entry-copy"><h3>{entry.title}</h3>{entry.place&&<p className="outing-place">⌖ {entry.place}</p>}{entry.note&&<p className="outing-note">{entry.note}</p>}</div>{!!entry.photoIds?.length&&<div className="outing-photo-strip">{entry.photoIds.map(id=><button type="button" key={id} aria-label="查看约会照片" onClick={()=>edit(entry)}><img src={'/api/image/'+id} alt={entry.title+'的回忆照片'} loading="lazy"/></button>)}</div>}</div><small className="outing-by">{entry.by} 记录</small><OutingComments outingId={entry.id}/>
      </article>)}</div>
      {entries.length>limit&&<button type="button" className="outing-more" onClick={()=>setLimit(limit+10)}><ActionIcon kind="more" label="查看更早的记录"/></button>}
    </>}
    {draft&&<OutingDialog draft={draft} onClose={()=>setDraft(null)} onSaved={onSaved}/>}
  </section>;
}
