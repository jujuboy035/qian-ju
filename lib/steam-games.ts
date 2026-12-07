import type {ActivityEvent} from './activity-events';
export type SteamGame={source:'steam';steamAppId:string;title:string;description:string;officialCover:string;headerImage:string;releaseDate:string;link:string};
export function steamAppId(value:unknown):value is string{return typeof value==='string'&&/^[1-9]\d{0,9}$/.test(value)}
export function steamLink(id:string){return steamAppId(id)?'https://store.steampowered.com/app/'+id+'/':''}
export function gameSource(event:ActivityEvent){return event.source||(event.externalId?'steamgriddb':'manual')}
export function gameCover(event:ActivityEvent){return event.customCover||event.officialCover||event.cover||''}
export function steamImage(value:unknown,id:string){
 if(typeof value!=='string'||value.length>2000||!steamAppId(id))return '';
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['shared.fastly.steamstatic.com','shared.akamai.steamstatic.com','cdn.akamai.steamstatic.com','cdn.cloudflare.steamstatic.com','steamcdn-a.akamaihd.net'].includes(u.hostname)&&new RegExp('^/(?:store_item_assets/)?steam/apps/'+id+'/').test(u.pathname)?u.href:''}catch{return ''}
}
