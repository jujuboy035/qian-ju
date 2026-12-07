'use client';

import { useEffect, useState } from 'react';
import type { TodoId } from '@/models/todo-items';
import ModalFrame from '@/components/modal-frame';

type Props = {
  id: TodoId;
  title: string;
  record: any;
  onClose: () => void;
  onSaved: (result: any) => void;
  onUndo: () => Promise<void>;
  onDelete: () => Promise<void>;
};

export default function TodoCompletionDialog({ id, title, record, onClose, onSaved, onUndo, onDelete }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const complete = !!record?.done && !!record?.photoId;
  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);


  return <ModalFrame><section className="modal" role="dialog" aria-modal="true" aria-labelledby="todo-dialog-title">
    <button type="button" className="close" aria-label="关闭" disabled={busy} onClick={onClose}>×</button>
    <span className="eyebrow">{complete ? '我们的美好回忆' : '留下一段新回忆'}</span>
    <h2 id="todo-dialog-title">{title}</h2>
    {complete ? <>
      <img className="full-photo" src={'/api/image/' + record.photoId} alt={title + '的回忆'}/>
      <p>{record.date}　✿ 完成啦！</p>
      <p className="todo-undo-note">撤销完成后，这张卡片中的照片也将不再显示。</p>
      <button type="button" className="delete" disabled={busy} onClick={async () => {
        setBusy(true); setError('');
        try { await onUndo(); onClose(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
      }}>撤销完成</button>
    </> : <form onSubmit={async e => {
      e.preventDefault();
      if (!file) { setError('请选择一张照片，留下这次回忆。'); return; }
      const body = new FormData(e.currentTarget);
      body.set('file', file); body.set('id', String(id)); body.set('title', title);
      setBusy(true); setError('');
      try {
        const response = await fetch('/api/complete-todo', { method: 'POST', body });
        const result: any = await response.json();
        if (!response.ok) throw Error(result.error || '保存失败，请再试一次。');
        onSaved(result); onClose();
      } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    }}>
      <p>附上一张照片，记住这份小小的快乐。<br/>以后随时可以打开这张卡片，重温照片。</p>
      <label>回忆照片（必填）<input required disabled={busy} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => {
        const selected = e.target.files?.[0] ?? null;
        if (selected && (selected.size > 10 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(selected.type))) {
          setFile(null); e.target.value = ''; setError('请选择不超过 10MB 的 JPEG、PNG、WebP 或 GIF 图片。');
        } else { setFile(selected); setError(''); }
      }}/></label>
      <small>JPEG / PNG / WebP / GIF，最大 10MB</small>
      {preview && <img className="completion-preview" src={preview} alt="已选择的回忆照片"/>}
      <label>完成日期<input required disabled={busy} name="date" type="date" defaultValue={record?.date || new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' })}/></label>
      <button className="primary" disabled={busy || !file}>{busy ? '正在保存照片和回忆…' : '附上照片，记录完成 ✿'}</button>
    </form>}
    {!record?.done && <button type="button" className="delete todo-delete-button" disabled={busy} onClick={async()=>{
      setBusy(true);setError('');
      try{await onDelete();onClose()}catch(e:any){setError(e.message)}finally{setBusy(false)}
    }}>从清单中删除这件事</button>}
    {error && <p role="alert" className="error">{error}</p>}
  </section></ModalFrame>;
}
