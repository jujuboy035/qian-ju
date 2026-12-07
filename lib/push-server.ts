import {buildPushPayload,type PushSubscription} from '@block65/webcrypto-web-push';
import {checkinNames,type CheckinName} from '../models/checkins';
import {otherAccount} from './online-tasks';
import {notificationUrl,type ActivityTarget} from './notification-target';
import type {ActivityEvent,ActivityComment} from './activity-events';
type PushEnv={DB:D1Database;VAPID_PUBLIC_KEY?:string;VAPID_PRIVATE_KEY?:string};
type Device={owner:CheckinName;sessionHash:string;expires:number;subscription:PushSubscription};
export type Notice={body:string;tab:'home'|'tasks'|'questions'|'list'|'love'|'map'|'memories';tag?:string;ttl?:number;target?:ActivityTarget};
const prefix='push:sub:';
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
export async function digest(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(x=>x.toString(16).padStart(2,'0')).join('')}
function allowedEndpoint(value:unknown):value is string {
 if(typeof value!=='string'||value.length>2048)return false;
 try {const u=new URL(value),h=u.hostname;return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&(h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h.endsWith('.notify.windows.com'))}catch{return false}
}
function keyBytes(value:unknown,size:number){if(typeof value!=='string'||!/^[A-Za-z0-9_-]+$/.test(value))throw Error();const bytes=Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0));if(bytes.length!==size)throw Error();return bytes}
async function validSubscription(value:any):Promise<PushSubscription>{
 if(!value||!allowedEndpoint(value.endpoint))throw Error();
 const publicKey=keyBytes(value.keys?.p256dh,65);keyBytes(value.keys?.auth,16);
 await crypto.subtle.importKey('raw',publicKey,{name:'ECDH',namedCurve:'P-256'},false,[]);
 return {endpoint:value.endpoint,expirationTime:null,keys:{p256dh:value.keys.p256dh,auth:value.keys.auth}};
}
async function devices(db:D1Database){return (await db.prepare("SELECT id,value FROM records WHERE id LIKE 'push:sub:%'").all<{id:string;value:string}>()).results}
export async function clearSessionPush(db:D1Database,token:string){
 const hash=await digest(token);
 for(const row of await devices(db)){const d:Device=JSON.parse(row.value);if(d.sessionHash===hash)await db.prepare('DELETE FROM records WHERE id=? AND value=?').bind(row.id,row.value).run()}
}
async function deliver(e:PushEnv,row:{id:string;value:string},notice:Notice,diagnostic?:{error?:string}):Promise<boolean>{
 const device:Device=JSON.parse(row.value);
 if(device.expires<=Date.now()){await e.DB.prepare('DELETE FROM records WHERE id=? AND value=?').bind(row.id,row.value).run();return false}
 if(!e.VAPID_PUBLIC_KEY||!e.VAPID_PRIVATE_KEY||!allowedEndpoint(device.subscription.endpoint))return false;
 let stage="加密签名";
 try {
  const payload=await buildPushPayload({data:{title:'朝夕小记',body:notice.body,url:notificationUrl(notice),tag:notice.tag||crypto.randomUUID()},options:{ttl:notice.ttl??86400,urgency:notice.ttl?'high':'normal'}},device.subscription,{subject:'https://ju-jiangshan-note.wavypond9.chatgpt.site',publicKey:e.VAPID_PUBLIC_KEY,privateKey:e.VAPID_PRIVATE_KEY});
  delete (payload.headers as Record<string,string>)['content-length'];
  stage='网络发送';
  const response=await fetch(device.subscription.endpoint,{...payload,redirect:'manual',signal:AbortSignal.timeout(5000)});
  if(response.status===404||response.status===410)await e.DB.prepare('DELETE FROM records WHERE id=? AND value=?').bind(row.id,row.value).run();
  if(!response.ok){let reason='';try{const body:any=await response.json();if(typeof body.reason==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(body.reason))reason=body.reason}catch{}if(diagnostic)diagnostic.error=`推送服务拒绝请求（HTTP ${response.status}${reason?' · '+reason:''}）。`;console.error('push_delivery_rejected',{status:response.status,reason})}
  return response.ok;
 }catch(error){const kind=error instanceof Error?error.name:'Error';const detail=(error instanceof Error?error.message:'').replace(/https?:\/\/[^\s]+/g,'[推送地址]').replace(/[A-Za-z0-9_+\/=-]{40,}/g,'[已隐藏]').slice(0,240);if(diagnostic)diagnostic.error=`推送${stage}失败（${kind}）：${detail}`;console.error('push_delivery_exception',{kind,stage,detail});return false}
}
export async function notifyOther(e:PushEnv,name:string,notice:Notice,options:{record?:boolean}={}){
 if(!checkinNames.includes(name as CheckinName))return;
 try{const recipient=otherAccount(name as CheckinName);const event={id:crypto.randomUUID(),recipient,body:notice.body,tab:notice.tab,...(notice.target?{target:notice.target}:{}),createdAt:new Date().toISOString(),read:false};if(options.record!==false)await e.DB.prepare('INSERT INTO records(id,value) VALUES(?,?)').bind('notice:'+event.id,JSON.stringify(event)).run();if(!e.VAPID_PRIVATE_KEY)return;const rows=(await devices(e.DB)).filter(r=>JSON.parse(r.value).owner===recipient);await Promise.all(rows.map(row=>deliver(e,row,notice)))}catch{/* A push failure must never roll back the saved interaction. */}
}
export async function handlePush(req:Request,e:PushEnv,name:string,token:string,expires:number){
 if(!checkinNames.includes(name as CheckinName))return json({error:'请先登录。'},403);
 if(req.method==='GET')return json({configured:!!(e.VAPID_PUBLIC_KEY&&e.VAPID_PRIVATE_KEY),publicKey:e.VAPID_PUBLIC_KEY||null});
 if(req.method!=='POST')return json({error:'不支持此操作。'},405);
 let body:any;try{body=await req.json()}catch{return json({error:'请求内容无效。'},400)}
 if(!body||typeof body!=='object')return json({error:'请求内容无效。'},400);
 if(!allowedEndpoint(body.endpoint||body.subscription?.endpoint))return json({error:'这台设备的推送地址无效或暂不支持。'},400);
 const endpoint=body.endpoint||body.subscription.endpoint,id=prefix+await digest(endpoint);
 const row=await e.DB.prepare('SELECT value FROM records WHERE id=?').bind(id).first<{value:string}>();
 const device:Device|null=row?JSON.parse(row.value):null;
 if(body.action==='status')return json({subscribed:!!device&&device.owner===name&&device.expires>Date.now()});
 if(body.action==='unsubscribe'){
  if(device?.owner===name)await e.DB.prepare('DELETE FROM records WHERE id=? AND value=?').bind(id,row!.value).run();
  return json({ok:true});
 }
 if(!e.VAPID_PUBLIC_KEY||!e.VAPID_PRIVATE_KEY)return json({error:'推送服务尚未配置。'},503);
 if(body.action==='subscribe'){
  let subscription:PushSubscription;try{subscription=await validSubscription(body.subscription)}catch{return json({error:'订阅信息无效，请重新开启通知。'},400)}
  // Do not accept an endpoint different from the validated subscription.
  if(subscription.endpoint!==endpoint)return json({error:'订阅地址不一致。'},400);
  const active=(await devices(e.DB)).filter(r=>{const d=JSON.parse(r.value);return d.owner===name&&d.expires>Date.now()&&r.id!==id});
  if(active.length>=10)return json({error:'已开启通知的设备过多，请先关闭其他设备的通知。'},409);
  const record:Device={owner:name as CheckinName,subscription,sessionHash:await digest(token),expires};
  await e.DB.prepare('INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value').bind(id,JSON.stringify(record)).run();
  return json({ok:true});
 }
 if(body.action==='test'){
  if(!device||device.owner!==name||device.expires<=Date.now())return json({error:'请先在这台设备开启通知。'},409);
  const key='push:test:'+await digest(endpoint),now=Date.now();
  const result=await e.DB.prepare('INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value WHERE CAST(records.value AS INTEGER) < ?').bind(key,String(now),now-30000).run();
  if(result.meta.changes===0)return json({error:'请等 30 秒后再测试。'},429);
  const diagnostic:{error?:string}={};
  const ok=await deliver(e,{id,value:row!.value},{body:'通知已连接，之后可以在这里收到对方的新动态。',tab:'home',tag:'push-test'},diagnostic);
  return ok?json({ok:true}):json({error:diagnostic.error||'订阅已失效，请重新开启通知。'},502);
 }
 return json({error:'不支持此操作。'},400);
}

export function notifyActivityEvent(e:PushEnv,name:string,event:ActivityEvent,comment?:ActivityComment){return notifyOther(e,name,{body:comment?name+' 在“'+event.title+'”中留言了。':name+' 新建了“'+event.title+'”事件。',tab:'list',target:{category:event.category,eventId:event.id,...(comment?{commentId:comment.id}:{})}})}
