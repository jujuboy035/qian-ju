import {isDateDay} from '../models/dates';
import {notifyOther} from './push-server';
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
export async function handlePlans(req:Request,e:any,name:string){
 if(req.method!=='POST'&&req.method!=='DELETE')return json({error:'不支持此操作。'},405);
 let b:any;try{b=await req.json()}catch{return json({error:'请检查计划内容。'},400)}
 if(!b||typeof b!=='object'||!/^plan:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(b.id)&&b.id!=='date')return json({error:'计划信息无效。'},400);
 const row=await e.DB.prepare('SELECT value FROM records WHERE id=?').bind(b.id).first();
 if(b.previous!==undefined&&(!row||JSON.stringify(JSON.parse(row.value))!==JSON.stringify(b.previous)))return json({error:'计划已被更新，请刷新后再编辑。'},409);
 if(req.method==='DELETE'){
  if(!row)return json({ok:true,id:b.id,deleted:true});
  if(b.previous===undefined)return json({error:'请重新打开计划后再操作。'},409);
  const result=await e.DB.prepare('DELETE FROM records WHERE id=? AND value=?').bind(b.id,row.value).run();
  if(!result.meta.changes)return json({error:'计划已更新，请刷新后重试。'},409);
  await notifyOther(e,name,{body:name+' 取消了一项见面计划，打开日历查看。',tab:'home'});
  return json({id:b.id,deleted:true});
 }
 const title=typeof b.title==='string'?b.title.trim():'',place=typeof b.place==='string'?b.place.trim():'',note=typeof b.note==='string'?b.note.trim():'',time=typeof b.time==='string'?b.time:'';
 if(!title||title.length>80||place.length>100||note.length>600||!isDateDay(b.day)||!isDateDay(b.endDay)||b.endDay<b.day||Date.parse(b.endDay)-Date.parse(b.day)>366*86400000||!['date','trip'].includes(b.kind)||time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return json({error:'请检查名称、起止日期和时间。一次计划最长支持 366 天。'},400);
 const placeIds=b.placeIds===undefined?(b.placeId?[b.placeId]:[]):b.placeIds;
 if(!Array.isArray(placeIds)||placeIds.length>100||new Set(placeIds).size!==placeIds.length||placeIds.some((id:unknown)=>typeof id!=='string'||!id))return json({error:'请从已种草的地点选择。'},400);
 if(placeIds.length>1){const old=row?JSON.parse(row.value):null;if(!old||!Array.isArray(old.placeIds)||JSON.stringify(old.placeIds)!==JSON.stringify(placeIds))return json({error:'每个事件只能选择一个地点；同一天可以添加多个事件。'},400)}
 for(const id of placeIds){if(!await e.DB.prepare('SELECT value FROM records WHERE id=?').bind('place:'+id).first())return json({error:'请从已种草的地点选择。'},400)}
 const fields={...(placeIds.length?{placeId:placeIds[0],...(b.placeIds!==undefined?{placeIds}:{})}:{}),day:b.day,endDay:b.endDay,kind:b.kind,title,place,note,time};
 if(row&&b.previous===undefined){const old=JSON.parse(row.value);if(Object.entries(fields).every(([k,v])=>JSON.stringify(old[k])===JSON.stringify(v)))return json({id:b.id,record:old});return json({error:'计划已存在，请重新打开后编辑。'},409)}
 const record={...fields,by:row?JSON.parse(row.value).by||name:name,updatedBy:name,updatedAt:new Date().toISOString()};
 const result=row?await e.DB.prepare('UPDATE records SET value=? WHERE id=? AND value=?').bind(JSON.stringify(record),b.id,row.value).run():await e.DB.prepare('INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO NOTHING').bind(b.id,JSON.stringify(record)).run();
 if(!result.meta.changes)return json({error:'计划已更新，请刷新后重试。'},409);
 await notifyOther(e,name,{body:name+(row?' 更新了见面计划，打开日历查看。':' 添加了新的约会或旅行计划，打开日历查看。'),tab:'home'});
 return json({id:b.id,record},row?200:201);
}
