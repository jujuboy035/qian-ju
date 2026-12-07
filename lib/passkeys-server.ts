import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import type {D1Database} from '@cloudflare/workers-types';
const reply=(v:unknown,status=200,headers:Record<string,string>={})=>Response.json(v,{status,headers:{'Cache-Control':'no-store',...headers}});
export const SESSION_VERSION='passkey-v2.';
export const sessionCookie=(id:string)=>`futari_session=${id}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000`;
const cookie=(purpose:string,id:string,age=300)=>`passkey_${purpose}=${id}; HttpOnly; Secure; SameSite=Strict; Path=/api/passkeys; Max-Age=${age}`;
export const encode=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
export const decode=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
export async function initPasskeys(db:D1Database){await db.batch([
 db.prepare('CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY,name TEXT NOT NULL,public_key TEXT NOT NULL,counter INTEGER NOT NULL,transports TEXT NOT NULL,created INTEGER NOT NULL,last_used INTEGER, user_handle TEXT NOT NULL)'),
 db.prepare('CREATE TABLE IF NOT EXISTS passkey_challenges (id TEXT PRIMARY KEY,purpose TEXT NOT NULL,challenge TEXT NOT NULL,name TEXT,session TEXT,expires INTEGER NOT NULL)'),
 db.prepare('CREATE TABLE IF NOT EXISTS auth_limits (id TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL)')]);}
export async function allowAuth(db:D1Database,req:Request,scope:string,max=20){
 const now=Date.now(),bucket=Math.floor(now/60000),ip=req.headers.get('cf-connecting-ip')||'unknown';
 const hash=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ip))));
 await db.prepare('DELETE FROM auth_limits WHERE expires<?').bind(now).run();
 const row=await db.prepare('INSERT INTO auth_limits(id,count,expires) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count').bind(scope+':'+hash+':'+bucket,now+120000).first<{count:number}>();return !!row&&row.count<=max;
}
export async function handlePasskeys(req:Request,db:D1Database,e:any,user:{name:string;expires?:number}|null,token?:string){
 // RP 来源由部署环境明确配置，所有校验沿用同一来源。
 const ORIGIN=typeof e.PASSKEY_ORIGIN==='string'?e.PASSKEY_ORIGIN:'';
 if(!ORIGIN||new URL(req.url).origin!==ORIGIN)return reply({error:'请在正式网站中使用通行密钥。'},403);
 if(req.method!=='GET'&&req.headers.get('origin')!==ORIGIN)return reply({error:'请求来源无效。'},403);
 await initPasskeys(db);
 const op=new URL(req.url).pathname.split('/').at(-1)!;
 const external=req.headers.get('oai-authenticated-user-id');
 const recent=!!user&&typeof user.expires==='number'&&user.expires-2592000000>Date.now()-300000;
 if(op==='setup'&&req.method==='GET'){
  const rows=await db.prepare('SELECT DISTINCT name FROM passkeys').all<{name:string}>();
  return reply({accounts:['AccountA','AccountB'].map(name=>({name,registered:rows.results.some(r=>r.name===name)})),canEnroll:!!external});
 }
 if(op==='list'&&req.method==='GET'){
  if(!user)return reply({error:'请先登录。'},401);
  const rows=await db.prepare('SELECT id,created,last_used FROM passkeys WHERE name=? ORDER BY created DESC').bind(user.name).all();return reply({keys:rows.results});
 }
 if(req.method!=='POST')return reply({error:'不支持此操作。'},405);
 if(!await allowAuth(db,req,'passkeys'))return reply({error:'操作过于频繁，请一分钟后重试。'},429);
 let b:any;try{if(Number(req.headers.get('content-length'))>32768)throw Error();const text=await req.text();if(text.length>32768)throw Error();b=JSON.parse(text)}catch{return reply({error:'请求内容无效。'},400)}
 if(op==='delete'){
  if(!user)return reply({error:'请先使用通行密钥登录。'},401);
  if(!recent)return reply({error:'请先重新使用通行密钥验证，再管理密钥。'},403);
  if(typeof b.id!=='string')return reply({error:'通行密钥无效。'},400);
  const result=await db.prepare('DELETE FROM passkeys WHERE id=? AND name=? AND (SELECT count(*) FROM passkeys WHERE name=?)>1').bind(b.id,user.name,user.name).run();
  if(!result.meta.changes)return reply({error:'至少保留一个通行密钥，或此密钥不属于当前账号。'},400);
  return reply({ok:true});
 }
 const purpose=op.startsWith('register-')?'register':'login';
 if(op==='register-options'||op==='login-options'){
  const name=user?.name||b.name;
  if(purpose==='register'){
   if(!['AccountA','AccountB'].includes(name))return reply({error:'请选择你的账号。'},400);
   if(user&&!recent)return reply({error:'请先重新使用通行密钥验证，再添加密钥。'},403);
   if(!user){
    if(!external)return reply({error:'首次设置需要通过外部访问验证。'},401);
    if(await db.prepare('SELECT id FROM passkeys WHERE name=? LIMIT 1').bind(name).first())return reply({error:'该账号已设置通行密钥，请直接验证登录。'},409);
   }
  }
  const now=Date.now();await db.prepare('DELETE FROM passkey_challenges WHERE expires<?').bind(now).run();
  const handle=purpose==='register'?encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ORIGIN+':'+name)))):'';
  const existing=purpose==='register'?await db.prepare('SELECT id FROM passkeys WHERE name=?').bind(name).all<{id:string}>():{results:[]};
  if(existing.results.length>=10)return reply({error:'最多绑定 10 个通行密钥，请先删除不再使用的密钥。'},400);
  const options=purpose==='register'?await generateRegistrationOptions({rpName:'朝夕小记',rpID:new URL(ORIGIN).hostname,userName:name,userID:decode(handle),attestationType:'none',excludeCredentials:existing.results.map(k=>({id:k.id})),authenticatorSelection:{residentKey:'required',userVerification:'required'},supportedAlgorithmIDs:[-7,-257]}):await generateAuthenticationOptions({rpID:new URL(ORIGIN).hostname,userVerification:'required'});
  const id=crypto.randomUUID();await db.prepare('INSERT INTO passkey_challenges(id,purpose,challenge,name,session,expires) VALUES(?,?,?,?,?,?)').bind(id,purpose,options.challenge,purpose==='register'?name:null,purpose==='register'?(user?token!:'external:'+external):null,now+300000).run();
  return reply({options},200,{'Set-Cookie':cookie(purpose,id)});
 }
 if(op!=='register-verify'&&op!=='login-verify')return reply({error:'不支持此操作。'},404);
 const id=(req.headers.get('cookie')||'').match(new RegExp('(?:^|;\\s*)passkey_'+purpose+'=([a-f0-9-]{36})(?:;|$)'))?.[1];
 if(!id)return reply({error:'验证已过期，请重新开始。'},400);
 const challenge=await db.prepare('DELETE FROM passkey_challenges WHERE id=? AND purpose=? RETURNING *').bind(id,purpose).first<any>();
 const headers={'Set-Cookie':cookie(purpose,'',0)};
 if(!challenge||challenge.expires<Date.now()||purpose==='register'&&(user?(challenge.name!==user.name||challenge.session!==token||!recent):(!external||challenge.session!=='external:'+external)))return reply({error:'验证已过期，请重新开始。'},400,headers);
 try{
  if(purpose==='register'){
   const result=await verifyRegistrationResponse({response:b.response,expectedChallenge:challenge.challenge,expectedOrigin:ORIGIN,expectedRPID:new URL(ORIGIN).hostname,requireUserVerification:true});
   if(!result.verified||!result.registrationInfo)throw Error();
   const name=challenge.name,c=result.registrationInfo.credential,handle=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ORIGIN+':'+name))));
   const session=SESSION_VERSION+e.SESSION_EPOCH+'.'+crypto.randomUUID()+crypto.randomUUID();
   if(!e.SESSION_EPOCH)throw Error();
   // First enrollment is a single atomic claim; two simultaneous setups cannot take the same account.
   const inserted=await db.batch([
    db.prepare('INSERT INTO passkeys(id,name,public_key,counter,transports,created,user_handle) SELECT ?,?,?,?,?,?,? WHERE ?=1 OR NOT EXISTS (SELECT 1 FROM passkeys WHERE name=?)').bind(c.id,name,encode(c.publicKey),c.counter,JSON.stringify(c.transports||[]),Date.now(),handle,user?1:0,name),
    db.prepare('INSERT INTO sessions(id,name,expires) SELECT ?,name,? FROM passkeys WHERE id=?').bind(session,Date.now()+2592000000,c.id)
   ]);
   if(!inserted[0].meta.changes)return reply({error:'该账号已经绑定，请使用已有通行密钥登录。'},409,headers);
   const response=reply({ok:true,name},200,headers);response.headers.append('Set-Cookie',sessionCookie(session));return response;
  }
  const c=await db.prepare('SELECT * FROM passkeys WHERE id=?').bind(typeof b.response?.id==='string'?b.response.id:'').first<any>();
  if(!c||!['AccountA','AccountB'].includes(c.name)||b.response?.response?.userHandle!==c.user_handle)throw Error();
  const result=await verifyAuthenticationResponse({response:b.response,expectedChallenge:challenge.challenge,expectedOrigin:ORIGIN,expectedRPID:new URL(ORIGIN).hostname,credential:{id:c.id,publicKey:decode(c.public_key),counter:c.counter,transports:JSON.parse(c.transports)},requireUserVerification:true});
  if(!result.verified)throw Error();
  if(!e.SESSION_EPOCH)return reply({error:'登录服务暂不可用。'},503,headers);
  const session=SESSION_VERSION+e.SESSION_EPOCH+'.'+crypto.randomUUID()+crypto.randomUUID(),now=Date.now();
  const results=await db.batch([
   db.prepare('INSERT INTO sessions(id,name,expires) SELECT ?,name,? FROM passkeys WHERE id=? AND counter=?').bind(session,now+2592000000,c.id,c.counter),
   db.prepare('UPDATE passkeys SET counter=?,last_used=? WHERE id=? AND counter=?').bind(result.authenticationInfo.newCounter,now,c.id,c.counter)
  ]);
  if(!results[0].meta.changes)throw Error();
  const response=reply({name:c.name},200,headers);response.headers.append('Set-Cookie',sessionCookie(session));return response;
 }catch{return reply({error:'通行密钥验证失败，请重试或选择其他已绑定的通行密钥。'},400,headers)}
}
