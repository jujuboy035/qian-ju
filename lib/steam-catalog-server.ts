import type {D1Database} from '@cloudflare/workers-types';
import {gameSearchTerm} from './game-search';
import {steamAppId,steamImage,steamLink,type SteamGame} from './steam-games';
export class SteamFailure extends Error{constructor(message:string,public status=502){super(message)}}
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
// Only fixed Steam endpoints and validated AppID-bound CDN URLs are fetched.
async function steamFetch(url:string,timeout=8000){
 try{const r=await fetch(url,{signal:AbortSignal.timeout(timeout),redirect:'manual',headers:{Accept:'application/json,image/*'}});if(!r.ok){await r.body?.cancel();throw new SteamFailure(r.status===429?'Steam 请求过于频繁，请稍后重试。':r.status===403?'Steam 暂不允许访问此资料，可能受地区限制。':'Steam 服务暂不可用（HTTP '+r.status+'），可手动添加游戏。',r.status===429?429:502)}return r}catch(e){if(e instanceof SteamFailure)throw e;throw new SteamFailure(e instanceof Error&&['AbortError','TimeoutError'].includes(e.name)?'Steam 请求超时，请重试或手动添加游戏。':'无法连接 Steam 商店，请重试或手动添加游戏。',504)}
}
async function boundedJson(r:Response){
 const reader=r.body?.getReader();if(!reader)throw new SteamFailure('Steam 返回空资料。');const decoder=new TextDecoder();let text='',size=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>2*1024*1024)throw new SteamFailure('Steam 返回资料过大，请稍后重试。');text+=decoder.decode(value,{stream:true})}text+=decoder.decode();return JSON.parse(text)}catch(e){if(e instanceof SteamFailure)throw e;throw new SteamFailure('Steam 返回了无效资料，请稍后重试。')}finally{await reader.cancel().catch(()=>{})}
}
async function imageExists(url:string){
 if(!url)return false;try{const r=await steamFetch(url,10000);const type=r.headers.get('Content-Type')||'',reader=r.body?.getReader();if(!reader)return false;try{const first=await reader.read(),b=first.value;return type.startsWith('image/')&&!!b&&b.length>=3&&(b[0]===255&&b[1]===216||b[0]===137&&b[1]===80&&b[2]===78||b[0]===82&&b[1]===73&&b[2]===70)}finally{await reader.cancel().catch(()=>{})}}catch{return false}
}
async function cached<T>(db:D1Database|undefined,key:string,ttl:number,load:()=>Promise<T>):Promise<T>{
 const id='steam-cache:'+key,now=Date.now();if(db){const row=await db.prepare('SELECT value FROM records WHERE id=?').bind(id).first<{value:string}>();if(row){try{const cache=JSON.parse(row.value);if(cache.expiresAt>now)return cache.data}catch{}}}
 const data=await load();if(db)await db.batch([db.prepare('INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value').bind(id,JSON.stringify({expiresAt:now+(data&&typeof data==='object'&&'officialCover' in data&&!data.officialCover?60000:ttl),data})),db.prepare("DELETE FROM records WHERE id>='steam-cache:' AND id<'steam-cache;' AND json_extract(value,'$.expiresAt')<?").bind(now)]);return data;
}
export async function steamRateLimit(db:D1Database|undefined,user:string){
 if(!db)return;const bucket=Math.floor(Date.now()/60000),row=await db.prepare("INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=json_object('bucket',?,'count',CASE WHEN json_extract(records.value,'$.bucket')=? THEN json_extract(records.value,'$.count')+1 ELSE 1 END) RETURNING value").bind('steam-rate:'+user,JSON.stringify({bucket,count:1}),bucket,bucket).first<{value:string}>();if(row&&JSON.parse(row.value).count>40)throw new SteamFailure('搜索过于频繁，请稍候一分钟再试。',429);
}
export async function steamSearch(q:string,db?:D1Database){
 return cached(db,'search:'+encodeURIComponent(q.toLowerCase()),5*60000,async()=>{
  const u=new URL('https://store.steampowered.com/api/storesearch/');u.search=new URLSearchParams({term:q,l:'schinese',cc:'JP'}).toString();const d=await boundedJson(await steamFetch(u.href));if(!Array.isArray(d.items))throw new SteamFailure('Steam 搜索返回无效资料，请重试或手动添加。');
  const seen=new Set<string>();return d.items.flatMap((item:{id?:number;name?:string;tiny_image?:string})=>{const id=String(item.id);if(!steamAppId(id)||typeof item.name!=='string'||!item.name.trim()||seen.has(id))return [];seen.add(id);return [{steamAppId:id,title:item.name,thumbnail:steamImage(item.tiny_image,id)}]});
 });
}
export async function steamDetails(id:string,db?:D1Database):Promise<SteamGame>{
 if(!steamAppId(id))throw new SteamFailure('Steam AppID 无效。',400);return cached(db,'detail:'+id,6*3600000,async()=>{
  const d=await boundedJson(await steamFetch('https://store.steampowered.com/api/appdetails?'+new URLSearchParams({appids:id,l:'schinese',cc:'JP'}))),v=d[id]?.data;
  if(d[id]?.success!==true||!v||String(v.steam_appid)!==id||typeof v.name!=='string'||!v.name.trim())throw new SteamFailure('该 Steam 游戏资料不可用，可能受地区限制；请重试或手动添加。',404);
  const portrait='https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'+id+'/library_600x900.jpg',header=steamImage(v.header_image,id);
  const [portraitOK,headerOK]=await Promise.all([imageExists(portrait),imageExists(header)]),officialCover=portraitOK?portrait:headerOK?header:'';
  return {source:'steam',steamAppId:id,title:v.name.slice(0,80),description:typeof v.short_description==='string'?v.short_description.replace(/<[^>]*>/g,'').slice(0,600):'',officialCover,headerImage:headerOK?header:'',releaseDate:typeof v.release_date?.date==='string'?v.release_date.date.slice(0,100):'',link:steamLink(id)};
 });
}
export async function steamCatalog(req:Request,db?:D1Database,user='shared'){
 try{await steamRateLimit(db,user);const p=new URL(req.url).searchParams,id=p.get('appid');if(id!==null)return json({game:await steamDetails(id,db)});const q=(p.get('q')||'').trim();if(!q)return json({items:[]});if(q.length>150)return json({error:'搜索关键词最多 150 字。'},400);let items=await steamSearch(q,db);const alias=gameSearchTerm(q);if(!items.length&&alias!==q){items=await steamSearch(alias,db);return json({items,searchedFor:alias,message:items.length?'Steam 未返回原关键词结果，已按已知名称 '+alias+' 搜索，请确认游戏和版本。':'Steam 未找到此名称，可以尝试英文名或手动添加。'})}return json({items,message:items.length?'':'没有找到游戏，可以更换关键词或手动添加。'})}catch(e){return steamError(e)}
}
export function steamError(e:unknown){return json({error:e instanceof SteamFailure?e.message:'Steam 资料服务暂不可用，可手动添加游戏。',provider:'steam'},e instanceof SteamFailure?e.status:502)}
