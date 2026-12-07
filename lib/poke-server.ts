import {checkinNames,tokyoDay,type CheckinName} from '../models/checkins';
import {notifyOther} from './push-server';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const validName=(name:unknown):name is CheckinName=>checkinNames.includes(name as CheckinName);
const other=(name:CheckinName):CheckinName=>name==='AccountA'?'AccountB':'AccountA';
async function count(db:D1Database,day:string,name:CheckinName){const row=await db.prepare('SELECT value FROM records WHERE id=?').bind(`poke:day:${day}:${name}`).first<{value:string}>();return Math.max(0,Number(row?.value)||0)}
export async function poke(req:Request,e:any,name:string){
 if(!validName(name))return json({error:'请先登录。'},401);
 const day=tokyoDay();
 if(req.method==='GET'&&new URL(req.url).searchParams.has('month')){const month=new URL(req.url).searchParams.get('month')!;if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return json({error:'月份无效。'},400);const rows=await e.DB.prepare("SELECT id,value FROM records WHERE id LIKE ?").bind('poke:day:'+month+'-%').all();const days:Record<string,Record<string,number>>={};for(const row of rows.results){const match=/^poke:day:(\d{4}-\d{2}-\d{2}):(AccountA|AccountB)$/.exec(row.id);if(!match)continue;const count=Math.max(0,Number(row.value)||0);(days[match[1]]??={AccountA:0,AccountB:0})[match[2]]=count}return json({days})}
 if(req.method==='GET')return json({day,sent:await count(e.DB,day,name),received:await count(e.DB,day,other(name))});
 if(req.method!=='POST')return json({error:'不支持此操作。'},405);
 const rateKey='poke:rate:'+name,now=Date.now();
 const result=await e.DB.prepare('INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value WHERE CAST(records.value AS INTEGER) < ?').bind(rateKey,String(now),now-1500).run();
 if(!result.meta.changes)return json({error:'戳得太快啦，稍等一下再试。'},429);
 await e.DB.prepare('INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=CAST(records.value AS INTEGER)+1').bind(`poke:day:${day}:${name}`,'1').run();
 await notifyOther(e,name,{body:name+' 戳了戳你 ✨',tab:'home',ttl:60},{record:false});
 return json({ok:true,day,sent:await count(e.DB,day,name),received:await count(e.DB,day,other(name))});
}
