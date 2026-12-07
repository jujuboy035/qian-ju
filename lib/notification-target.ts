import {isActivityCategory,type ActivityCategory} from './activity-events';
export type ActivityTarget={category:ActivityCategory;eventId:string;commentId?:string;requestKey?:number};
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
export function activityTarget(value:unknown):ActivityTarget|undefined{
 if(!value||typeof value!=='object')return;
 const v=value as Record<string,unknown>;
 if(!isActivityCategory(v.category)||!uuid(v.eventId))return;
 return {category:v.category,eventId:v.eventId,...(uuid(v.commentId)?{commentId:v.commentId}:{})};
}
export function activityTargetFromParams(params:URLSearchParams){return params.get('tab')==='list'?activityTarget({category:params.get('category'),eventId:params.get('event'),commentId:params.get('comment')}):undefined}
export function notificationUrl(notice:{tab:string;target?:ActivityTarget}){
 const target=activityTarget(notice.target),params=new URLSearchParams({tab:target?'list':notice.tab});
 if(target){params.set('category',target.category);params.set('event',target.eventId);if(target.commentId)params.set('comment',target.commentId)}
 return '/?'+params.toString();
}
