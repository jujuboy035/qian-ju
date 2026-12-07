'use client';

import { useState } from 'react';
import ModalFrame from '@/components/modal-frame';

export default function AddTodoDialog({onClose,onAdded}:{onClose:()=>void,onAdded:(result:any)=>void}) {
  const [title,setTitle]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  return <ModalFrame><section className="modal" role="dialog" aria-modal="true" aria-labelledby="add-todo-title">
    <button type="button" className="close" disabled={busy} aria-label="关闭" onClick={onClose}>×</button>
    <span className="eyebrow">再添一个小心愿</span>
    <h2 id="add-todo-title">添加想一起做的事</h2>
    <p>想去的地方，想一起做的事，都写下来吧。</p>
    <form onSubmit={async e=>{
      e.preventDefault();if(!title.trim())return;setBusy(true);setError('');
      try{
        const response=await fetch('/api/todos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:title.trim()})});
        const result:any=await response.json();
        if(!response.ok)throw Error(result.error||'添加失败，请再试一次。');
        onAdded(result);onClose();
      }catch(e:any){setError(e.message)}finally{setBusy(false)}
    }}>
      <label>想一起做什么？<input required maxLength={80} disabled={busy} value={title} onChange={e=>setTitle(e.target.value)} placeholder="例如：一起去山顶看日出"/></label>
      <small>{title.length} / 80字</small>
      {error&&<p role="alert" className="error">{error}</p>}
      <button className="primary" disabled={busy||!title.trim()}>{busy?'正在添加…':'添加到清单 ✿'}</button>
    </form>
  </section></ModalFrame>;
}
