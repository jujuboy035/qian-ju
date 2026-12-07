import {Miniflare} from 'miniflare';import {build} from 'esbuild';import assert from 'node:assert/strict';
const bundle=await build({entryPoints:['lib/activity-events-server.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {handleActivityEvents}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const runtime=new Miniflare({modules:true,script:'export default {fetch(){return new Response("test")}}',d1Databases:['DB'],compatibilityDate:'2026-05-15'});
try{
 const db=await runtime.getD1Database('DB');await db.exec('CREATE TABLE records (id TEXT PRIMARY KEY NOT NULL,value TEXT NOT NULL) WITHOUT ROWID');
 await assert.rejects(()=>db.prepare('SELECT value FROM records ORDER BY rowid').all(),/rowid/);
 await db.prepare('INSERT INTO records(id,value) VALUES(?,?)').bind('fixture','{}').run();
 await assert.rejects(()=>db.prepare('SELECT value FROM records WHERE id LIKE ?').bind('activity-comment:00000000-0000-0000-0000-000000000001:%').all(),/pattern too complex/);
 async function call(comments,method,body,name='AccountA'){const url=new URL('https://example.test/api/'+(comments?'activity-comments':'activity-events'));if(method==='GET'){url.searchParams.set('category',body?.category||'games');if(body?.eventId)url.searchParams.set('eventId',body.eventId)}const response=await handleActivityEvents(new Request(url,{method,...(method==='GET'?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}),db,name,comments);assert(response.ok,await response.clone().text());return response.json()}
 const {event}=await call(false,'POST',{action:'create',category:'games',title:'D1 回归测试'});
 assert.deepEqual((await call(true,'GET',{eventId:event.id})).comments,[]);
 const first=await call(true,'POST',{category:'games',eventId:event.id,text:'测试评论'});const {comment}=first;assert.equal(comment.sequence,1);assert.deepEqual(first.event.commentedBy,['AccountA']);
 const next=await call(true,'POST',{category:'games',eventId:event.id,text:'第二条评论'});assert.equal(next.comment.sequence,2);assert.deepEqual(next.event.commentedBy,['AccountA']);
 assert.deepEqual((await call(true,'GET',{eventId:event.id})).comments.map(c=>c.text),['测试评论','第二条评论']);
 const list=await call(false,'GET');assert.equal(list.events[0].commentCount,2);assert.equal(list.events[0].lastCommentOrder,2);assert.deepEqual(list.events[0].commentedBy,['AccountA']);
 for(const category of ['games','music','books','cooking']){
 const data={category,title:'四分类测试',...(category==='music'?{link:'https://music.163.com/song?id=123',author:'歌手'}:{author:'作者',externalId:'123',cover:'https://example.com/cover.jpg'})};
 const {event:item}=await call(false,'POST',{action:'create',...data});
 await call(true,'POST',{category,eventId:item.id,text:'AccountA 感想'});
 let response=await call(true,'POST',{category,eventId:item.id,text:'AccountB 感想'},'AccountB');assert.equal(response.event.completed,category!=='cooking');if(category==='games')assert.deepEqual(response.event.commentedBy,['AccountA','AccountB']);
 const edited=await call(false,'POST',{...data,action:'edit',id:item.id,revision:0,title:'编辑后'});assert.equal(edited.event.completed,category!=='cooking');if(category==='games')assert.deepEqual(edited.event.commentedBy,['AccountA','AccountB']);
 if(category==='cooking'){
 const photoBundle=await build({entryPoints:['lib/activity-photo-server.ts'],bundle:true,platform:'node',format:'esm',write:false});const {activityPhoto}=await import('data:text/javascript;base64,'+Buffer.from(photoBundle.outputFiles[0].text).toString('base64'));
 const storage=new Map();const env={DB:db,BUCKET:{put:async(k,v)=>storage.set(k,v),delete:async(k)=>storage.delete(k)}};
 let form=new FormData();form.set('id',item.id);form.set('file',new File([new Uint8Array([255,216,255,217])],'food.jpg',{type:'image/jpeg'}));let r=await activityPhoto(new Request('https://example.test',{method:'POST',body:form}),env,'AccountA');let d=await r.json();assert(r.ok);assert(d.event.completed);assert.equal(storage.size,1);
 form=new FormData();form.set('id',item.id);form.set('remove',d.event.photoIds[0]);r=await activityPhoto(new Request('https://example.test',{method:'POST',body:form}),env,'AccountB');d=await r.json();assert(r.ok);assert.equal(d.event.completed,false);assert.equal(storage.size,0);
 }
 }
 console.log('PASS: local D1 CRUD, four-category dual-comment completion, metadata edit retention, cooking photo upload/deletion state, and ordering.');
}finally{await runtime.dispose()}
