import {env} from 'cloudflare:workers';
export const dynamic='force-dynamic';
export async function POST(req:Request){
 const input:any=await req.json();const id=input.id??null;let result:any;
 if(input.method==='server/discover')result={supportedVersions:['2026-07-28'],capabilities:{tools:{}}};
 else if(input.method==='tools/list')result={tools:[{name:'clear_expired_place_coordinates',description:'Delete old temporary Google Maps coordinate cache entries.',inputSchema:{type:'object',properties:{},additionalProperties:false}}]};
 else if(input.method==='tools/call'&&input.params?.name==='clear_expired_place_coordinates'){
  const db=(env as any).DB;const resultDb=await db.prepare("DELETE FROM records WHERE id LIKE 'place-cache:%' AND CAST(json_extract(value,'$.expiresAt') AS INTEGER) <= ?").bind(Date.now()+86400000).run();result={content:[{type:'text',text:JSON.stringify({deleted:resultDb.meta?.changes??0})}]};
 }else return Response.json({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}});
 return Response.json({jsonrpc:'2.0',id,result});
}
