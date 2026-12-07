export type MapCalendarRecord={id:string;placeId?:string;title:string;day:string;complete:boolean};
export function recordsForPlace(records:MapCalendarRecord[],placeId:string){
 return records.filter(record=>record.placeId===placeId).sort((a,b)=>a.day.localeCompare(b.day)||a.title.localeCompare(b.title));
}
export function shouldUseCompactMarker(zoom:number|undefined){return (zoom??0)<10}

// Evaluate full card bounds together so layout does not alternate between cards and icons.
export function overlappingCards(rects:ReadonlyArray<{left:number;right:number;top:number;bottom:number}>,gap=6){
 const crowded=new Set<number>();
 for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
  const a=rects[i],b=rects[j];
  if(a.left<b.right+gap&&a.right+gap>b.left&&a.top<b.bottom+gap&&a.bottom+gap>b.top){crowded.add(i);crowded.add(j)}
 }
 return crowded;
}
