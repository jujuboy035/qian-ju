import {saveGame} from './game-events-server';
import {mediaFields} from './activity-catalog';
import type {D1Database} from '@cloudflare/workers-types';
import {isActivityCategory,activityComplete,gameCommentProgress,sortGameEvents,sortActivityComments,type ActivityEvent,type ActivityComment} from './activity-events';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
export async function handleActivityEvents(req:Request,db:D1Database,name:string,comments=false,onNotify?:(event:ActivityEvent,comment?:ActivityComment)=>Promise<void>):Promise<Response>{
 if(!['AccountA','AccountB'].includes(name))return json({error:'请先登录。'},401);
 const url=new URL(req.url);let body:Record<string,unknown>={};
 if(req.method!=='GET'){try{const value:unknown=await req.json();if(!value||typeof value!=='object'||Array.isArray(value))throw Error();body=value as Record<string,unknown>}catch{return json({error:'请求内容无效。'},400)}}
 const category=req.method==='GET'?url.searchParams.get('category'):body.category;
 if(!isActivityCategory(category))return json({error:'请选择有效分类。'},400);
 if(!comments&&req.method==='GET'){
  const rows=await db.prepare('SELECT value FROM records WHERE id>=? AND id<?').bind('activity-event:'+category+':','activity-event:'+category+':\uffff').all<{value:string}>();
  const all=await db.prepare("SELECT value FROM records WHERE id>='activity-comment:' AND id<'activity-comment;'").all<{value:string}>();const comments=all.results.map(r=>JSON.parse(r.value) as ActivityComment);return json({events:sortGameEvents(rows.results.map(row=>JSON.parse(row.value) as ActivityEvent).filter(event=>!event.deletedAt).map(event=>({...event,completed:activityComplete(event,comments),...gameCommentProgress(event,comments)})))});
 }
 if(!comments&&category==='games'&&req.method==='POST')return saveGame(body,db,name,onNotify);
 if(!comments&&req.method==='POST'&&body.action==='create'){
  const title=typeof body.title==='string'?body.title.trim():'',description=typeof body.description==='string'?body.description.trim():'';
  if(category==='music'&&!mediaFields(body).link)return json({error:'请填写有效的网易云音乐分享链接。'},400);
  if(!title||title.length>80||description.length>600||body.description!==undefined&&typeof body.description!=='string')return json({error:'标题限 1–80 字，描述最多 600 字。'},400);
  const now=new Date().toISOString(),event:ActivityEvent={id:crypto.randomUUID(),category,title,description,...mediaFields(body),by:name,createdAt:now,updatedAt:now,revision:0,commentCount:0};
  await db.prepare('INSERT INTO records(id,value) VALUES(?,?)').bind('activity-event:'+category+':'+event.id,JSON.stringify(event)).run();if(onNotify)await onNotify(event).catch(()=>{});return json({event},201);
 }
 const id=comments?(req.method==='GET'?url.searchParams.get('eventId'):body.eventId):body.id;
 if(!validId(id))return json({error:'事件无效。'},400);
 const key='activity-event:'+category+':'+id;
 const row=await db.prepare('SELECT value FROM records WHERE id=?').bind(key).first<{value:string}>();
 if(!row)return json({error:'事件不存在。'},404);const event=JSON.parse(row.value) as ActivityEvent;
 if(event.deletedAt)return json({error:'事件已删除。'},404);
 if(comments){
  if(req.method==='GET'){
   const rows=await db.prepare('SELECT value FROM records WHERE id>=? AND id<?').bind('activity-comment:'+id+':','activity-comment:'+id+':\uffff').all<{value:string}>();
   return json({comments:sortActivityComments(rows.results.map(row=>JSON.parse(row.value) as ActivityComment))});
  }
  if(req.method!=='POST')return json({error:'不支持此操作。'},405);
  const text=typeof body.text==='string'?body.text.trim():'';
  if(!text||text.length>1000)return json({error:'评论限 1–1000 字。'},400);
  const comment:ActivityComment={id:crypto.randomUUID(),eventId:id,category,by:name,text,createdAt:new Date().toISOString()},commentKey='activity-comment:'+id+':'+comment.id;
  // D1 batch is atomic: a comment and its ordering/count update commit together.
  // An explicit transactional counter works with both ordinary and WITHOUT ROWID tables.
  const results=await db.batch([
   db.prepare("INSERT INTO records(id,value) SELECT 'activity-counter:comments','{\"value\":1}' WHERE EXISTS (SELECT 1 FROM records WHERE id=? AND json_extract(value,'$.deletedAt') IS NULL) ON CONFLICT(id) DO UPDATE SET value=json_set(records.value,'$.value',coalesce(json_extract(records.value,'$.value'),0)+1)").bind(key),
   db.prepare("INSERT INTO records(id,value) SELECT ?,json_set(?,'$.sequence',(SELECT json_extract(value,'$.value') FROM records WHERE id='activity-counter:comments')) WHERE EXISTS (SELECT 1 FROM records WHERE id=? AND json_extract(value,'$.deletedAt') IS NULL)").bind(commentKey,JSON.stringify(comment),key),
   db.prepare("UPDATE records SET value=json_set(value,'$.commentCount',coalesce(json_extract(value,'$.commentCount'),0)+1,'$.lastCommentAt',?,'$.lastCommentOrder',(SELECT json_extract(value,'$.sequence') FROM records WHERE id=?),'$.commentOrderVersion',1) WHERE id=? AND json_extract(value,'$.deletedAt') IS NULL AND EXISTS (SELECT 1 FROM records WHERE id=?)").bind(comment.createdAt,commentKey,key,commentKey)
  ]);
  if(!results[1].meta.changes)return json({error:'事件已删除，评论未发送。'},404);
  const current=await db.prepare('SELECT value FROM records WHERE id=?').bind(key).first<{value:string}>();
  const savedComment=await db.prepare('SELECT value FROM records WHERE id=?').bind(commentKey).first<{value:string}>();
  const storedComment=JSON.parse(savedComment!.value) as ActivityComment;
  const updated=JSON.parse(current!.value) as ActivityEvent;const history=await db.prepare('SELECT value FROM records WHERE id>=? AND id<?').bind('activity-comment:'+id+':','activity-comment:'+id+':\uffff').all<{value:string}>();updated.completed=activityComplete(updated,history.results.map(r=>JSON.parse(r.value) as ActivityComment));Object.assign(updated,gameCommentProgress(updated,history.results.map(r=>JSON.parse(r.value) as ActivityComment)));if(onNotify)await onNotify(updated,storedComment).catch(()=>{});return json({comment:storedComment,event:updated},201);
 }
 if(req.method!=='POST'&&req.method!=='DELETE')return json({error:'不支持此操作。'},405);
 if(!Number.isInteger(body.revision)||body.revision!==event.revision)return json({error:'事件已被更新，请重新打开后编辑。'},409);
 const now=new Date().toISOString();let result;
 if(req.method==='DELETE'){
  // Retain the record and all comment history; only hide the event from its list.
  result=await db.prepare("UPDATE records SET value=json_set(value,'$.deletedAt',?,'$.deletedBy',?,'$.revision',json_extract(value,'$.revision')+1) WHERE id=? AND json_extract(value,'$.revision')=? AND json_extract(value,'$.deletedAt') IS NULL").bind(now,name,key,body.revision as number).run();
 }else{
  if(body.action!=='edit')return json({error:'操作无效。'},400);
  const title=typeof body.title==='string'?body.title.trim():'',description=typeof body.description==='string'?body.description.trim():'';
  if(category==='music'&&!mediaFields(body).link)return json({error:'请填写有效的网易云音乐分享链接。'},400);
  if(!title||title.length>80||description.length>600||body.description!==undefined&&typeof body.description!=='string')return json({error:'标题限 1–80 字，描述最多 600 字。'},400);
  result=await db.prepare("UPDATE records SET value=json_set(value,'$.title',?,'$.description',?,'$.externalId',?,'$.author',?,'$.publication',?,'$.cover',?,'$.link',?,'$.updatedAt',?,'$.updatedBy',?,'$.revision',json_extract(value,'$.revision')+1) WHERE id=? AND json_extract(value,'$.revision')=? AND json_extract(value,'$.deletedAt') IS NULL").bind(title,description,...Object.values(mediaFields(body)),now,name,key,body.revision as number).run();
 }
 if(!result.meta.changes)return json({error:'事件已被更新，请刷新后重试。'},409);
 if(req.method==='DELETE')return json({deleted:true,id});
 const current=await db.prepare('SELECT value FROM records WHERE id=?').bind(key).first<{value:string}>();const updated=JSON.parse(current!.value) as ActivityEvent;const history=await db.prepare('SELECT value FROM records WHERE id>=? AND id<?').bind('activity-comment:'+id+':','activity-comment:'+id+':\uffff').all<{value:string}>();updated.completed=activityComplete(updated,history.results.map(r=>JSON.parse(r.value) as ActivityComment));Object.assign(updated,gameCommentProgress(updated,history.results.map(r=>JSON.parse(r.value) as ActivityComment)));return json({event:updated});
}
