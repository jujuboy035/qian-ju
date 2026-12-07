'use client';
import ActionIcon from './action-icon';
export default function Pagination({page,pageCount,total,start,end,onChange,disabled=false}:{page:number;pageCount:number;total:number;start:number;end:number;onChange:(page:number)=>void;disabled?:boolean}){
 if(pageCount<=1)return null;
 return <div className="pagination" role="group" aria-label="翻页"><p aria-live="polite">第 {start+1}–{end} 条，共 {total} 条</p><div><button disabled={disabled||page===1} onClick={()=>onChange(page-1)}><ActionIcon kind="previous" label="上一页"/></button><span aria-live="polite">{page} / {pageCount}</span><button disabled={disabled||page===pageCount} onClick={()=>onChange(page+1)}><ActionIcon kind="next" label="下一页"/></button></div></div>
}
