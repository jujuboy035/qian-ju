import {steamCatalog} from './steam-catalog-server';
import type {D1Database} from '@cloudflare/workers-types';
import {safeCover,neteaseLink} from './activity-catalog';
class CatalogFailure extends Error{constructor(public code:string,public status:number,message:string){super(message)}}
export async function remote(url:string,headers:Record<string,string>={},timeout=10000){
 let r:Response;const original=new URL(url),signal=AbortSignal.timeout(timeout);let current=original;
 try{for(let hop=0;;hop++){
  r=await fetch(current.href,{headers,signal,redirect:'manual'});
  if(![301,302,303,307,308].includes(r.status))break;
  const location=r.headers.get('location');await r.body?.cancel();
  if(!location||hop>=3)throw new CatalogFailure('UPSTREAM_REDIRECT',r.status,'外部服务重定向异常，请稍后重试。');
  const next=new URL(location,current);const steamHosts=['www.steamgriddb.com','steamgriddb.com'];
  const approved=next.origin===original.origin||(steamHosts.includes(original.hostname)&&steamHosts.includes(next.hostname));
  if(!approved||next.protocol!=='https:'||next.username||next.password||next.port)throw new CatalogFailure('UPSTREAM_REDIRECT',r.status,'外部服务跳转地址未获允许，已停止请求。');
  current=next;
 }}catch(error){if(error instanceof CatalogFailure)throw error;const timed=error instanceof Error&&['TimeoutError','AbortError'].includes(error.name);throw new CatalogFailure(timed?'UPSTREAM_TIMEOUT':'UPSTREAM_NETWORK',0,timed?'外部资料服务请求超时，请稍后重试。':'无法连接外部资料服务，请稍后重试。')}
 if(!r.ok){const messages:Record<number,string>={401:'外部服务密钥无效或已失效，请检查服务端密钥配置。',403:'外部服务拒绝了请求，请检查 API 授权或服务访问限制。',429:'外部服务请求过多或配额不足，请稍后重试。'};throw new CatalogFailure('UPSTREAM_'+r.status,r.status,messages[r.status]||'外部服务暂不可用（HTTP '+r.status+'）。')}
 try{return await r.json() as any}catch{throw new CatalogFailure('UPSTREAM_FORMAT',r.status,'外部服务未返回有效资料。')}
}
export async function catalog(req:Request,env:{STEAMGRIDDB_API_KEY?:string;GOOGLE_BOOKS_API_KEY?:string;DB?:D1Database}={},user='shared'){
 const p=new URL(req.url).searchParams,q=(p.get('q')||'').trim().slice(0,150),type=p.get('category');
 try{
 if(type==='music'){const link=neteaseLink(p.get('link'));if(!link)return Response.json({error:'请粘贴网易云音乐歌曲分享链接。'},{status:400});const u=new URL(link),id=u.searchParams.get('id')||u.hash.match(/[?&]id=(\d+)/)?.[1]||u.pathname.match(/song\/(\d+)/)?.[1];if(!id||!/^\d+$/.test(id))return Response.json({items:[],link,message:'未能解析歌曲，请手动填写。'});const d=await remote('https://music.163.com/api/song/detail/?id='+id+'&ids=['+id+']');const s=d.songs?.[0];return Response.json({items:s?[{title:s.name,author:(s.artists||[]).map((x:any)=>x.name).join(' / '),cover:safeCover(s.album?.picUrl?.replace('http:','https:')),externalId:id,link}]:[],link})}
 if(type==='games')return steamCatalog(req,env.DB,user);
 if(!q)return Response.json({items:[]});
 if(type==='books'){const u=new URL('https://www.googleapis.com/books/v1/volumes');u.searchParams.set('q',q);u.searchParams.set('maxResults','12');if(env.GOOGLE_BOOKS_API_KEY)u.searchParams.set('key',env.GOOGLE_BOOKS_API_KEY);const d=await remote(u.href);return Response.json({items:(d.items||[]).map((b:any)=>{const v=b.volumeInfo||{};return {externalId:b.id,title:v.title,author:(v.authors||[]).join(' / '),cover:safeCover((v.imageLinks?.thumbnail||'').replace('http:','https:')),description:(v.description||'').replace(/<[^>]*>/g,'').slice(0,600),publication:[v.publisher,v.publishedDate].filter(Boolean).join(' · ')}})})}
 return Response.json({error:'分类无效。'},{status:400});
 }catch(error){const failure=error instanceof CatalogFailure?error:new CatalogFailure('UPSTREAM_UNKNOWN',0,'内容获取失败，可以重试或手动填写。');console.warn('activity-catalog-upstream',{provider:type,code:failure.code,status:failure.status});return Response.json({error:failure.message,code:failure.code,provider:type,upstreamStatus:failure.status||undefined},{status:failure.code==='UPSTREAM_TIMEOUT'?504:502})}
}
