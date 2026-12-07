import type {D1Database} from '@cloudflare/workers-types';
import {CITY_DATA_VERSION,cityAt} from './city-boundaries';
import {getOutings} from '../models/outings';
export type PlaceCity={city:string;cityKey?:string;prefecture?:string;status:'matched'|'unmatched';sourceVersion:string;resolvedAt:string};
export async function savePlaceCity(db:D1Database,id:string,lat:number,lng:number){
 const key='place-city:'+id;
 const existing=await db.prepare('SELECT value FROM records WHERE id=?').bind(key).first<{value:string}>();
 if(existing){const value=JSON.parse(existing.value) as PlaceCity;if(value.sourceVersion===CITY_DATA_VERSION)return {changed:false,record:value}}
 const match=cityAt(lat,lng),record:PlaceCity={city:match?.name||'',...(match?{cityKey:match.key,prefecture:match.prefecture}:{}),status:match?'matched':'unmatched',sourceVersion:CITY_DATA_VERSION,resolvedAt:new Date().toISOString()};
 const result=await db.prepare("INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value WHERE json_extract(records.value,'$.sourceVersion') IS NOT ?").bind(key,JSON.stringify(record),CITY_DATA_VERSION).run();
 return {changed:!!result.meta.changes,record};
}
export async function backfillPlaceCities(db:D1Database){
 const rows=await db.prepare("SELECT id,value FROM records WHERE id LIKE 'place:%' OR id LIKE 'place-city:%' OR id LIKE 'place-cache:%' OR id LIKE 'outing:%'").all<{id:string;value:string}>();
 const data:Record<string,any>=Object.fromEntries(rows.results.map(row=>[row.id,JSON.parse(row.value)]));
 const ids=new Set(Object.keys(data).filter(key=>key.startsWith('place:')).map(key=>key.slice(6)));
 for(const outing of getOutings(data))for(const id of outing.placeIds?.length?outing.placeIds:outing.placeId?[outing.placeId]:[])ids.add(id);
 let changed=0,pending=0;const resolved:Record<string,PlaceCity>={};
 for(const id of ids){
  const previous=data['place-city:'+id];if(previous?.sourceVersion===CITY_DATA_VERSION)continue;
  let lat:number,lng:number;
  if(id.startsWith('coord_')){const parts=id.split('_');lat=Number(parts[1]);lng=Number(parts[2])}
  else{const cached=data['place-cache:'+id];if(!cached||cached.expiresAt<=Date.now()){pending++;continue}lat=cached.lat;lng=cached.lng}
  if(!Number.isFinite(lat)||!Number.isFinite(lng)){pending++;continue}
  const result=await savePlaceCity(db,id,lat,lng);if(result.changed)changed++;resolved['place-city:'+id]=result.record;
 }
 return {changed,pending,resolved};
}
