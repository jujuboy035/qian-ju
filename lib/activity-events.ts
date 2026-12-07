export const activityCategories=[{id:'games',icon:'🎮',label:'游戏'},{id:'music',icon:'🎵',label:'音乐'},{id:'cooking',icon:'🍳',label:'做饭'},{id:'books',icon:'📚',label:'读书'},{id:'movies',icon:'🎬',label:'电影'},{id:'sports',icon:'🏃',label:'运动'}] as const;
export type ActivityCategory=typeof activityCategories[number]['id'];
export type ActivityEvent={id:string;category:ActivityCategory;title:string;description:string;by:string;createdAt:string;updatedAt:string;revision:number;commentCount:number;lastCommentAt?:string;lastCommentOrder?:number;commentOrderVersion?:1;interactedAt?:string;source?:'steam'|'manual'|'steamgriddb';steamAppId?:string;officialCover?:string;headerImage?:string;customCover?:string;releaseDate?:string;legacyExternalId?:string;externalId?:string;author?:string;publication?:string;cover?:string;link?:string;photoIds?:string[];completed?:boolean;completedAt?:string;commentedBy?:string[];deletedAt?:string};
export type ActivityComment={id:string;eventId:string;category:ActivityCategory;by:string;text:string;createdAt:string;sequence?:number};
export function isActivityCategory(value:unknown):value is ActivityCategory{return activityCategories.some(category=>category.id===value)}
export function sortActivityEvents(events:ActivityEvent[]){return [...events].sort((a,b)=>{const at=[a.interactedAt,a.lastCommentAt].filter(Boolean).sort().at(-1)||'',bt=[b.interactedAt,b.lastCommentAt].filter(Boolean).sort().at(-1)||'';return Number(!!bt)-Number(!!at)||bt.localeCompare(at)||Number(b.commentOrderVersion===1)-Number(a.commentOrderVersion===1)||(b.lastCommentOrder||0)-(a.lastCommentOrder||0)||b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id)})}

export function sortActivityComments(comments:ActivityComment[]){return [...comments].sort((a,b)=>Number(a.sequence!==undefined)-Number(b.sequence!==undefined)||(a.sequence||0)-(b.sequence||0)||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id))}

export function activityComplete(event:ActivityEvent,comments:ActivityComment[]){return event.category==='cooking'?!!event.photoIds?.length:['AccountA','AccountB'].every(name=>comments.some(c=>c.eventId===event.id&&c.by===name))}

// Derived from complete history, never from the most recent author or comment count.
export function activityCommenters(event:ActivityEvent,comments:ActivityComment[]){return ['AccountA','AccountB'].filter(name=>comments.some(comment=>comment.eventId===event.id&&comment.category===event.category&&comment.by===name))}

// Completion happens when the second person first comments; later comments do not reset it.
export function gameCommentProgress(event:ActivityEvent,comments:ActivityComment[]){
 const commentedBy=activityCommenters(event,comments);
 const first=['AccountA','AccountB'].map(name=>comments.filter(c=>c.eventId===event.id&&c.category===event.category&&c.by===name&&Number.isFinite(Date.parse(c.createdAt))).map(c=>new Date(c.createdAt).toISOString()).sort()[0]);
 return {commentedBy,completedAt:first.every(Boolean)?first.sort().at(-1):undefined};
}
export function sortGameEvents(events:ActivityEvent[]){return sortActivityEvents(events).sort((a,b)=>Number(!!b.completed)-Number(!!a.completed)||(a.completed&&b.completed?(b.completedAt||b.lastCommentAt||b.createdAt).localeCompare(a.completedAt||a.lastCommentAt||a.createdAt):0))}
