import {getDateDay,isDateDay} from '../models/dates';
import {isOutingId} from '../models/outings';
import {tokyoDay} from '../models/checkins';
import {digest,notifyOther} from './push-server';
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const imageTypes=['image/jpeg','image/png','image/webp','image/gif'];
export async function handleOutings(req:Request,e:any,name:string){
 let body:any,files:File[]=[];
 try{
  if(req.headers.get('content-type')?.includes('multipart/form-data')){
   const form=await req.formData();body=JSON.parse(String(form.get('data')||'null'));
   for(const value of form.getAll('photos')){if(!(value instanceof File))return json({error:'照片格式无效。'},400);if(!value.size)return json({error:'照片为空，请重新选择。'},400);files.push(value)}
  }else body=await req.json();
 }catch{return json({error:'请检查记录内容。'},400)}
 if(!body||typeof body!=='object')return json({error:'请检查记录内容。'},400);
 const title=typeof body.title==='string'?body.title.trim():'',place=typeof body.place==='string'?body.place.trim():'',note=typeof body.note==='string'?body.note.trim():'';
 const endDay=body.endDay??body.day,kind=body.kind??'date';
 if(!isDateDay(body.day)||!isDateDay(endDay)||body.day>endDay||endDay>tokyoDay()||Date.parse(endDay)-Date.parse(body.day)>366*86400000||!['date','trip'].includes(kind)||!title||title.length>80||place.length>100||note.length>600)return json({error:'请填写有效的起止日期（不晚于今天）、名称及备注。'},400);
 if((body.place!==undefined&&typeof body.place!=='string')||(body.note!==undefined&&typeof body.note!=='string'))return json({error:'请检查地点和备注。'},400);
 if(files.length>(body.photoPlaceIds!==undefined?30:6)||files.some(f=>f.size>10*1024*1024||!imageTypes.includes(f.type))||files.reduce((n,f)=>n+f.size,0)>40*1024*1024)return json({error:'最多 30 张照片，每张不超过 10MB、合计不超过 40MB；支持 JPEG、PNG、WebP、GIF。'},400);
 const db=e.DB;
 const placeIds=body.placeIds===undefined?(body.placeId?[body.placeId]:[]):body.placeIds;
 if(!Array.isArray(placeIds)||placeIds.length>100||new Set(placeIds).size!==placeIds.length||placeIds.some((id:unknown)=>typeof id!=='string'||!id))return json({error:'请从已种草的地点选择。'},400);
 for(const placeId of placeIds){if(!await db.prepare('SELECT value FROM records WHERE id=?').bind('place:'+placeId).first())return json({error:'请从已种草的地点选择。'},400);}

 let id:string,previous:any=null,rawPrevious:string|null=null,planValue:string|null=null,planKey='date';
 if(body.id!==undefined){
  if(!isOutingId(body.id)||body.archivePlan)return json({error:'请检查记录内容。'},400);
  id=body.id;const row=await db.prepare('SELECT value FROM records WHERE id=?').bind(id).first();
  if(!row)return json({error:'找不到这条记录。'},404);
  rawPrevious=row.value;previous=JSON.parse(row.value);
  if(body.previous!==undefined&&JSON.stringify(body.previous)!==JSON.stringify(previous))return json({error:'记录已更新，请重新打开后再编辑。'},409);
 }else if(body.archivePlan===true){
  planKey=body.sourcePlanId||'date';
  if(planKey!=='date'&&!/^plan:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(planKey)||!getDateDay(body.sourcePlan))return json({error:'请检查要完成的计划。'},400);
  const sourceEnd=body.sourcePlan.endDay||getDateDay(body.sourcePlan);
  if(sourceEnd>tokyoDay())return json({error:'计划结束后再记录完成吧。'},400);
  id='outing:plan:'+await digest(planKey==='date'?JSON.stringify(body.sourcePlan):JSON.stringify([planKey,body.sourcePlan]));
  const existing=await db.prepare('SELECT value FROM records WHERE id=?').bind(id).first();
  if(existing)return json({id,record:JSON.parse(existing.value),clearedPlan:false,sourcePlanId:planKey});
  const row=await db.prepare('SELECT value FROM records WHERE id=?').bind(planKey).first();
  if(!row||JSON.stringify(JSON.parse(row.value))!==JSON.stringify(body.sourcePlan))return json({error:'计划已更新，请重新打开后再试。'},409);
  planValue=row.value;
 }else id='outing:'+crypto.randomUUID();
 if(placeIds.length>1){const legacy=previous||(planValue!==null?body.sourcePlan:null);if(!legacy||!Array.isArray(legacy.placeIds)||JSON.stringify(legacy.placeIds)!==JSON.stringify(placeIds))return json({error:'每个事件只能选择一个地点；同一天可以添加多个事件。'},400)}
 const previousPhotos:string[]=Array.isArray(previous?.photoIds)?previous.photoIds:[];
 const retained=body.keepPhotoIds===undefined?previousPhotos:body.keepPhotoIds;
 if(!Array.isArray(retained)||retained.some((p:unknown)=>typeof p!=='string'||!previousPhotos.includes(p))||new Set(retained).size!==retained.length||retained.length+files.length>(body.placePhotos!==undefined?30:6))return json({error:'照片信息已变化，请重新打开记录；每次出行最多保留 30 张。'},400);
 const modern=body.placePhotos!==undefined||body.photoPlaceIds!==undefined;
 const placePhotos:Record<string,string[]>=Object.create(null);
 const requested=body.placePhotos===undefined?(previous?.placePhotos||{}):body.placePhotos;
 const filePlaces=body.photoPlaceIds===undefined?files.map(()=>null):body.photoPlaceIds;
 if(!requested||typeof requested!=='object'||Array.isArray(requested)||!Array.isArray(filePlaces)||filePlaces.length!==files.length)return json({error:'照片地点信息无效，请重新选择。'},400);
 const assigned=new Set<string>();
 for(const [placeId,photos] of Object.entries(requested)){
  if(!placeIds.includes(placeId)){if(body.placePhotos!==undefined)return json({error:'照片地点已变化，请重新选择。'},400);continue}
  if(!Array.isArray(photos)||photos.some((photo:unknown)=>typeof photo!=='string'||!retained.includes(photo)||assigned.has(photo)))return json({error:'照片信息已变化，请重新打开记录。'},400);
  placePhotos[placeId]=photos as string[];for(const photo of photos)assigned.add(photo);
 }
 for(const placeId of filePlaces){if(placeId!==null&&(typeof placeId!=='string'||!placeIds.includes(placeId)))return json({error:'照片地点已变化，请重新选择。'},400)}
 for(const placeId of placeIds){if((placePhotos[placeId]?.length||0)+filePlaces.filter((p:unknown)=>p===placeId).length>6)return json({error:'每个地点最多 6 张照片。'},400)}
 const uploaded:string[]=[];let committed=false;
 try{
  for(const [index,file] of files.entries()){const photoId='outing-'+crypto.randomUUID();uploaded.push(photoId);const photoPlace=filePlaces[index];if(photoPlace)(placePhotos[photoPlace]||(placePhotos[photoPlace]=[])).push(photoId);await e.BUCKET.put(photoId,await file.arrayBuffer(),{httpMetadata:{contentType:file.type}})}
  const now=new Date().toISOString(),record={...(placeIds.length?{placeId:placeIds[0],placeIds}:{}),day:body.day,endDay,kind,title,place,note,photoIds:[...retained,...uploaded],...(Object.keys(placePhotos).length?{placePhotos}:{}),by:previous?.by||name,createdAt:previous?.createdAt||now,...(previous?{updatedAt:now,updatedBy:name}:{})};
  const serialized=JSON.stringify(record);let result:any,clearedPlan=false;
  if(planValue!==null){
   const results=await db.batch([
    db.prepare('INSERT INTO records(id,value) SELECT ?,? WHERE EXISTS (SELECT 1 FROM records WHERE id=? AND value=?) ON CONFLICT(id) DO NOTHING').bind(id,serialized,planKey,planValue),
    db.prepare('DELETE FROM records WHERE id=? AND value=? AND EXISTS (SELECT 1 FROM records WHERE id=? AND value=?)').bind(planKey,planValue,id,serialized)
   ]);result=results[0];clearedPlan=results[1].meta.changes>0;
  }else if(rawPrevious!==null)result=await db.prepare('UPDATE records SET value=? WHERE id=? AND value=?').bind(serialized,id,rawPrevious).run();
  else result=await db.prepare('INSERT INTO records(id,value) VALUES(?,?)').bind(id,serialized).run();
  if(!result.meta.changes)return json({error:'记录或计划已更新，请刷新后再试。'},409);
  committed=true;
  if(retained.length+uploaded.length){for(const placeId of placeIds){if(modern&&!placePhotos[placeId]?.length)continue;for(let n=0;n<5;n++){const k='place:'+placeId,row=await db.prepare('SELECT value FROM records WHERE id=?').bind(k).first();if(!row)break;const v=JSON.parse(row.value);if(v.visited)break;v.visited=true;v.visitedAt=new Date().toISOString();v.updatedAt=v.visitedAt;const updated=await db.prepare('UPDATE records SET value=? WHERE id=? AND value=?').bind(JSON.stringify(v),k,row.value).run();if(updated.meta.changes)break}}}
  await Promise.all(previousPhotos.filter(p=>!retained.includes(p)).map(p=>e.BUCKET.delete(p).catch(()=>{})));
  await notifyOther(e,name,{body:name+' 更新了一段约会回忆，打开日历看看吧。',tab:'home'});
  return json({id,record,clearedPlan,sourcePlanId:planKey,sourcePlan:body.sourcePlan});
 }catch{return json({error:'照片或记录保存失败，请稍后重试。'},500)}
 finally{if(!committed)await Promise.all(uploaded.map(p=>e.BUCKET.delete(p).catch(()=>{})))}
}
