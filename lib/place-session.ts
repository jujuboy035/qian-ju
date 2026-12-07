'use client';
// Page-memory only: deliberately no Web Storage or persistent Google names.
const places=new Map<string,any>(),pending=new Map<string,Promise<any>>(),searches=new Map<string,Promise<any>>(),listeners=new Set<()=>void>();
let revision=0;
export const subscribePlaces=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn)}};
export const placeRevision=()=>revision;
function changed(){revision++;listeners.forEach(fn=>fn())}
export function rememberPlace(p:any){if(!p?.id)return;const previous=places.get(p.id)||{};const next={...previous,id:p.id};for(const field of ['displayName','formattedAddress','location'])if(p[field]!=null)next[field]=p[field];if(['displayName','formattedAddress','location'].some(f=>next[f]!==previous[f])){places.set(p.id,next);changed()}return next}
export const sessionPlace=(id:string)=>places.get(id);
export function clearPlaceSession(){places.clear();pending.clear();searches.clear();changed()}
export function findSessionPlace(Place:any,id:string,details=false){const known=places.get(id);if(known?.location&&(!details||(known.displayName&&known.formattedAddress)))return Promise.resolve(known);const key=id+(details?':details':':location');if(pending.has(key))return pending.get(key)!;const request=(async()=>{const p=new Place({id});await p.fetchFields({fields:details?['displayName','formattedAddress','location']:['location']});return rememberPlace(p)})();pending.set(key,request);request.catch(()=>{setTimeout(()=>{if(pending.get(key)===request)pending.delete(key)},5*60*1000)});return request}
export function searchSessionPlaces(Place:any,query:string){const text=query.trim(),key=text.toLocaleLowerCase();if(searches.has(key))return searches.get(key)!;const request=(async()=>{const r=await Place.searchByText({textQuery:text,fields:['id','displayName','formattedAddress','location'],maxResultCount:8,region:'jp'});return {places:(r.places||[]).map((p:any)=>rememberPlace(p)).filter(Boolean)}})();searches.set(key,request);request.catch(()=>{if(searches.get(key)===request)searches.delete(key)});return request}
