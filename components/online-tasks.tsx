'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import CharacterAvatar from '@/components/character-avatar';
import ModalFrame from '@/components/modal-frame';
import Pagination from '@/components/pagination';
import {paginate} from '@/lib/pagination';
import type {CheckinName} from '@/models/checkins';
import {onlineTaskTemplates,otherAccount,TASKS_PER_WISH,type OnlineTask,type TaskView} from '@/lib/online-tasks';

type Dialog = {kind:'create'|'wish';id:string}|{kind:'submit'|'return';id:string}|null;
const taskLabels={open:'待完成',submitted:'等发布者确认',done:'已完成',cancelled:'已撤回'};
const wishLabels={pending:'等待回应',accepted:'已经答应啦',fulfilled:'已经实现',declined:'这次先换一个'};
const shortDate=(value:string)=>new Date(value).toLocaleDateString('zh-CN',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric'});

export default function OnlineTasks({user,initialData=null}:{user:CheckinName;initialData?:TaskView|null}) {
  const [data,setData]=useState<TaskView|null>(initialData),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [section,setSection]=useState<'mine'|'sent'|'wishes'>('mine'),[filter,setFilter]=useState<'open'|'submitted'|'done'>('open'),[page,setPage]=useState(1);
  const [dialog,setDialog]=useState<Dialog>(null),[title,setTitle]=useState(''),[detail,setDetail]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false);
  const sequence=useRef(0),mutating=useRef(false),alive=useRef(true),heading=useRef<HTMLDivElement>(null);
  const partner=otherAccount(user);
  const refresh=useCallback(async()=>{
    if(mutating.current)return;
    const current=++sequence.current;
    const response=await fetch('/api/online-tasks',{cache:'no-store'}),result=await response.json() as TaskView&{error?:string};
    if(!response.ok)throw Error(result.error||'加载失败，请稍后重试。');
    if(alive.current&&current===sequence.current)setData(result);
  },[]);
  useEffect(()=>{
    alive.current=true;
    const load=()=>{void refresh().catch(e=>{if(alive.current)setError(e.message)})};
    load();const timer=setInterval(load,15000);window.addEventListener('focus',load);
    return()=>{alive.current=false;++sequence.current;clearInterval(timer);window.removeEventListener('focus',load)};
  },[refresh]);
  async function act(body:Record<string,unknown>,message:string):Promise<boolean> {
    if(mutating.current)return false;
    mutating.current=true;++sequence.current;setBusy(true);setError('');setNotice('');
    try {
      const response=await fetch('/api/online-tasks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),result=await response.json() as TaskView&{error?:string};
      if(!response.ok)throw Error(result.error||'保存失败，请稍后重试。');
      if(alive.current){setData(result);setNotice(message)}return true;
    } catch(e) {
      if(alive.current)setError(e instanceof Error?e.message:'保存失败，请稍后重试。');return false;
    } finally {
      mutating.current=false;
      if(alive.current){setBusy(false);void refresh().catch(()=>{})}
    }
  }
  function open(kind:'create'|'wish'|'submit'|'return',task?:OnlineTask) {
    setError('');setNotice('');setTitle('');setDetail('');setNote(kind==='submit'?task?.submission||'':'');
    setDialog({kind,id:task?.id||crypto.randomUUID()});
  }
  function changeSection(value:'mine'|'sent'|'wishes') {setSection(value);setPage(1);setFilter('open');setError('')}
  const mine=data?.balances[user],selectedTask=data?.tasks.find(t=>t.id===dialog?.id);
  const owned=(data?.tasks||[]).filter(t=>section==='sent'?t.creator===user:t.assignee===user);
  const visible=owned.filter(t=>t.status===filter),paging=paginate(visible,page,6);
  const wishes=paginate(data?.wishes||[],page,6);
  const pendingMine=data?.tasks.filter(t=>t.assignee===user&&t.status==='open').length||0;
  const toReview=data?.tasks.filter(t=>t.creator===user&&t.status==='submitted').length||0;
  const wishReplies=data?.wishes.filter(w=>w.recipient===user&&w.status==='pending').length||0;

  return <section className="page-section tasks-page">
    <span className="eyebrow">一点小互动，一点小期待</span>
    <h1>给你的小任务</h1>
    <p className="tasks-lead">隔着屏幕，也能一起攒点开心。<br/>完成 5 个小任务，就能提 1 个小要求。</p>
    {data&&mine&&<>
      <div className="task-reward-card">
        <div className="task-reward-top"><span>✿ {user} 的小心愿存折</span><span className="task-available">可用 <b>{mine.available}</b> 次</span></div>
        <h2>{mine.available>0?'攒到的小期待，可以兑现啦':'把小小的完成，攒成一个心愿'}</h2>
        <div className="task-stamps" role="img" aria-label={`本轮完成 ${mine.progress} 个，共 ${TASKS_PER_WISH} 个`}>
          {Array.from({length:TASKS_PER_WISH},(_,i)=><span key={i} className={i<mine.progress?'is-earned':''} aria-hidden="true">{i<mine.progress?'✿':i+1}</span>)}
        </div>
        <p>再完成 <strong>{mine.remaining}</strong> 个，获得下一次机会</p>
        <div className="task-reward-meta"><span>累计完成 {mine.completed} 个</span><span>已获得 {mine.earned} 次 · 已使用 {mine.used} 次</span></div>
        <button type="button" className="primary" disabled={busy||mine.available<1} onClick={()=>open('wish')}>{mine.available>0?'用 1 次机会，提个小要求 ✧':'小要求等待解锁 ✧'}</button>
        <small>任务由发布者确认后计数；两个人各自累计，机会可以攒着用。</small>
      </div>
      <div className="task-partner-progress"><span><CharacterAvatar name={partner}/> {partner} 已完成 {data.balances[partner].completed} 个</span><span>可用 {data.balances[partner].available} 次小要求</span></div>
    </>}
    <button type="button" className="primary task-create-button" disabled={busy||!data} onClick={()=>open('create')}>＋ 给 {partner} 发个小任务</button>
    <p className="task-rule">写下任务 → 对方提交完成说明 → 你来确认 → 对方攒 1 个完成</p>
    {notice&&<p className="task-notice" role="status">{notice}</p>}
    {error&&!dialog&&<p role="alert" className="error">{error} <button type="button" className="task-retry" onClick={()=>{setError('');void refresh().catch(e=>setError(e.message))}}>重试</button></p>}
    {!data&&!error&&<p role="status" className="task-loading">正在翻开任务手账…</p>}
    {data&&<>
      <div ref={heading} className="task-sections" role="group" aria-label="任务分类">
        {([['mine','我来做',pendingMine],['sent','我发布的',toReview],['wishes','小要求',wishReplies]] as const).map(([key,label,count])=><button type="button" key={key} className={section===key?'active':''} aria-pressed={section===key} onClick={()=>changeSection(key)}>{label}{count>0&&<b>{count}</b>}</button>)}
      </div>
      {section!=='wishes'?<>
        <div className="task-filters" role="group" aria-label="任务进度">{([['open','待完成'],['submitted','待确认'],['done','已完成']] as const).map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} className={filter===key?'active':''} onClick={()=>{setFilter(key);setPage(1)}}>{label} <span>{owned.filter(t=>t.status===key).length}</span></button>)}</div>
        {visible.length===0?<div className="task-empty"><span aria-hidden="true">{filter==='done'?'✿':'✉'}</span><h2>{filter==='done'?'每一个完成，都会记在这里':filter==='submitted'?'暂时没有等待确认的任务':section==='mine'?'等一份专属于你的小任务':'给对方一点小小的惊喜'}</h2><p>{filter==='done'?'从一件轻松的小事开始，慢慢攒。':filter==='submitted'?'提交完成后，由发布者来盖章确认。':section==='mine'?`收到 ${partner} 的任务后，就会出现在这里。`:'分享歌曲、写句晚安，在线就能完成。'}</p>{section==='sent'&&filter==='open'&&<button type="button" className="task-soft-button" onClick={()=>open('create')}>挑一个任务模板 →</button>}</div>:<div className="task-list">{paging.items.map(task=><article className={'online-task-card task-'+task.status} key={task.id}>
          <div className="online-task-top"><span>{task.assignee===user?`来自 ${task.creator}`:`交给 ${task.assignee}`}</span><span className="task-status">{task.status==='done'?'✿ ':''}{taskLabels[task.status]}</span></div>
          <h2>{task.title}</h2>{task.detail&&<p className="task-detail">{task.detail}</p>}
          {task.feedback&&task.status==='open'&&<p className="task-feedback">✎ 发布者的小提示：{task.feedback}</p>}
          {task.submission&&<div className="task-submission"><small>{task.status==='open'?'上一次的完成说明':'完成说明'}</small><p>{task.submission}</p></div>}
          <div className="task-card-footer"><time dateTime={task.createdAt}>{shortDate(task.createdAt)} 发布</time>{task.status==='done'&&<b>+1 个完成</b>}</div>
          {task.assignee===user&&task.status==='open'&&<button type="button" className="task-solid-button" disabled={busy} onClick={()=>open('submit',task)}>我完成了，提交给对方 →</button>}
          {task.creator===user&&task.status==='submitted'&&<div className="task-actions"><button type="button" className="task-solid-button" disabled={busy} onClick={async()=>{if(await act({action:'confirm',id:task.id},`确认成功，${task.assignee} 的完成数 +1。`)){setFilter('done');setPage(1)}}}>确认完成 ✿</button><button type="button" className="task-soft-button" disabled={busy} onClick={()=>open('return',task)}>请再补充</button></div>}
          {task.creator===user&&task.status==='open'&&<button type="button" className="task-cancel" disabled={busy} onClick={()=>{if(confirm('撤回这件尚未完成的小任务吗？'))void act({action:'cancel',id:task.id},'任务已撤回，不计入完成数。')}}>撤回任务</button>}
        </article>)}</div>}
        <Pagination {...paging} disabled={busy} onChange={p=>{setPage(p);heading.current?.scrollIntoView({block:'start'})}}/>
      </>:<>
        <p className="task-wish-explainer">每个小要求消耗 1 次机会。对方可以答应，也可以商量换一个；换一个时，机会会退回。</p>
        {data.wishes.length===0?<div className="task-empty"><span aria-hidden="true">✧</span><h2>把完成，换成一点偏爱</h2><p>可以是一起听歌、聊一会儿天，<br/>或让下一次电影由你来选。</p></div>:<div className="task-list">{wishes.items.map(wish=><article className={'online-task-card wish-card wish-'+wish.status} key={wish.id}>
          <div className="online-task-top"><span>{wish.owner} → {wish.recipient}</span><span className="task-status">{wishLabels[wish.status]}</span></div>
          <p className="wish-text">{wish.text}</p>
          <div className="task-card-footer"><time dateTime={wish.createdAt}>{shortDate(wish.createdAt)} 提出</time><small>{wish.status==='declined'?'1 次机会已退回':'已使用 1 次机会'}</small></div>
          {wish.recipient===user&&(wish.status==='pending'||wish.status==='accepted')&&<div className="task-actions"><button type="button" className="task-solid-button" disabled={busy} onClick={()=>void act({action:wish.status==='pending'?'wish-accept':'wish-complete',id:wish.id},wish.status==='pending'?'已经答应这个小要求。':'又一个小心愿实现啦。')}>{wish.status==='pending'?'好呀，答应你 ♡':'已经完成啦 ✓'}</button><button type="button" className="task-soft-button" disabled={busy} onClick={()=>{if(confirm('请对方换一个小要求，并退回这 1 次机会吗？'))void act({action:'wish-decline',id:wish.id},'已经请对方换一个，机会已退回。')}}>商量换一个</button></div>}
        </article>)}</div>}
        <Pagination {...wishes} disabled={busy} onChange={p=>{setPage(p);heading.current?.scrollIntoView({block:'start'})}}/>
      </>}
    </>}

    {dialog&&<ModalFrame><section className="modal task-dialog" role="dialog" aria-modal="true" aria-labelledby="task-dialog-title">
      <button type="button" className="close" aria-label="关闭" disabled={busy} onClick={()=>{setDialog(null);setError('')}}>×</button>
      <span className="eyebrow">{dialog.kind==='create'?`一封寄给 ${partner} 的小任务`:dialog.kind==='wish'?'攒好的小期待':'给这件小事，留个回应'}</span>
      <h2 id="task-dialog-title">{dialog.kind==='create'?'今天，想让你做点什么？':dialog.kind==='wish'?'向对方提一个小要求':dialog.kind==='submit'?'我完成啦':'再补充一点点'}</h2>
      {dialog.kind==='create'&&<div className="task-template-grid" aria-label="线上任务模板">{onlineTaskTemplates.map(item=><button type="button" key={item.title} disabled={busy} className={title===item.title?'selected':''} onClick={()=>{setTitle(item.title);setDetail(item.detail)}}><span aria-hidden="true">{item.icon}</span>{item.title}</button>)}</div>}
      {selectedTask&&<p className="task-dialog-subject">{selectedTask.title}</p>}
      {dialog.kind==='wish'&&<p>提出后使用 1 次机会，还可用 {Math.max(0,(mine?.available||0)-1)} 次。小小的、对方也愿意的，就很好。</p>}
      <form onSubmit={async e=>{
        e.preventDefault();
        const kind=dialog.kind;
        const body=kind==='create'?{action:'create',id:dialog.id,title,detail}:kind==='wish'?{action:'wish-create',id:dialog.id,text:note}:kind==='submit'?{action:'submit',id:dialog.id,submission:note}:{action:'return',id:dialog.id,feedback:note};
        const message=kind==='create'?`小任务已交给 ${partner}。`:kind==='wish'?'小要求已提出，使用了 1 次机会。':kind==='submit'?'完成说明已提交，等发布者确认后就能计数。':'任务已退回，等对方补充完成。';
        if(await act(body,message)){setDialog(null);setPage(1);if(kind==='create'){setSection('sent');setFilter('open')}else if(kind==='wish'){setSection('wishes')}else setFilter(kind==='submit'?'submitted':'open')}
      }}>
        {dialog.kind==='create'?<>
          <label>小任务名称<input autoComplete="off" required maxLength={80} disabled={busy} value={title} onChange={e=>setTitle(e.target.value)} placeholder="也可以自己写一个小任务"/></label>
          <label>任务说明 <small>（选填）</small><textarea rows={3} maxLength={500} disabled={busy} value={detail} onChange={e=>setDetail(e.target.value)} placeholder="写清楚想让对方做什么，在线就能完成。"/></label>
          <small>自动交给 {partner}，每个任务完成并确认后计 1 个。</small>
        </>:<label>{dialog.kind==='wish'?'我的小要求':dialog.kind==='submit'?'完成说明':'想请对方补充什么'}<textarea required={dialog.kind!=='return'} rows={4} maxLength={dialog.kind==='wish'?300:dialog.kind==='submit'?1000:200} disabled={busy} value={note} onChange={e=>setNote(e.target.value)} placeholder={dialog.kind==='wish'?'例如：下次视频时，唱一小段歌给我听。':dialog.kind==='submit'?'在这里写下答案、分享链接，或说明你在哪里完成了任务。':'写一句具体的小提示（选填）。'}/><small>{note.length} / {dialog.kind==='wish'?300:dialog.kind==='submit'?1000:200}</small></label>}
        {error&&<p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy||(dialog.kind==='create'?!title.trim():dialog.kind!=='return'&&!note.trim())}>{busy?'正在保存…':dialog.kind==='create'?'发送小任务 →':dialog.kind==='wish'?'使用 1 次机会，提出小要求 →':dialog.kind==='submit'?'提交完成说明 →':'请对方再补充 →'}</button>
      </form>
    </section></ModalFrame>}
  </section>;
}
