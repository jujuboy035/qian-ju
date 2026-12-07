import type {D1Database} from '@cloudflare/workers-types';
export const READ_NOTICE_TTL=24*60*60*1000;
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
type Notice={id:string;recipient:string;body:string;tab:string;read:boolean;createdAt:string;readAt?:string;expiresAt?:number};
export async function handleNotices(req:Request,db:D1Database,name:string,now=Date.now()){
 if(req.method!=='GET'&&req.method!=='POST')return json({error:'不支持此操作。'},405);
 // Legacy read notices have no known read time: give them a full day from adoption.
 await db.batch([
  db.prepare("UPDATE records SET value=json_set(value,'$.readAt',?,'$.expiresAt',?) WHERE id>= 'notice:' AND id<'notice;' AND json_extract(value,'$.recipient')=? AND json_extract(value,'$.read')=1 AND json_type(value,'$.readAt') IS NULL").bind(new Date(now).toISOString(),now+READ_NOTICE_TTL,name),
  db.prepare("DELETE FROM records WHERE id>='notice:' AND id<'notice;' AND json_extract(value,'$.recipient')=? AND json_extract(value,'$.read')=1 AND json_type(value,'$.expiresAt') IN ('integer','real') AND json_extract(value,'$.expiresAt')>0 AND json_extract(value,'$.expiresAt')<=?").bind(name,now)
 ]);
 if(req.method==='GET'){
  const rows=await db.prepare("SELECT value FROM records WHERE id>='notice:' AND id<'notice;' AND json_extract(value,'$.recipient')=?").bind(name).all<{value:string}>();
  const notices=rows.results.map(row=>JSON.parse(row.value) as Notice).filter(n=>!(n.tab==='home'&&/^(AccountA|AccountB) 戳了戳你 ✨$/.test(n.body))).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  return json({notices,unread:notices.filter(n=>!n.read).length});
 }
 let body:{id?:unknown};try{body=await req.json()}catch{return json({error:'消息无效。'},400)}
 if(!body||typeof body.id!=='string'||!/^[a-f0-9-]{36}$/.test(body.id))return json({error:'消息无效。'},400);
 const key='notice:'+body.id,row=await db.prepare('SELECT value FROM records WHERE id=?').bind(key).first<{value:string}>();
 if(!row)return json({error:'消息不存在。'},404);
 const notice=JSON.parse(row.value) as Notice;if(notice.recipient!==name)return json({error:'无权查看这条消息。'},403);
 if(!notice.read)await db.prepare("UPDATE records SET value=json_set(value,'$.read',json('true'),'$.readAt',?,'$.expiresAt',?) WHERE id=? AND json_extract(value,'$.recipient')=? AND coalesce(json_extract(value,'$.read'),0)=0").bind(new Date(now).toISOString(),now+READ_NOTICE_TTL,key,name).run();
 return json({ok:true});
}
