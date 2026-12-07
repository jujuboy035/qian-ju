import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const bundle=await build({entryPoints:['lib/activity-events-server.ts'],bundle:true,platform:'node',format:'esm',write:false});
const notificationBundle=await build({entryPoints:['lib/push-server.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {notifyActivityEvent}=await import('data:text/javascript;base64,'+Buffer.from(notificationBundle.outputFiles[0].text).toString('base64'));
const {handleActivityEvents}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const directory=mkdtempSync(join(tmpdir(),'chaoxi-activities-')),filename=join(directory,'records.sqlite');
let sqlite=new DatabaseSync(filename),queue=Promise.resolve();
sqlite.exec('CREATE TABLE records (id TEXT PRIMARY KEY NOT NULL,value TEXT NOT NULL)'+(process.env.ACTIVITY_TEST_WITHOUT_ROWID==='1'?' WITHOUT ROWID':''));
const db={prepare(sql){let args=[];return {bind(...values){args=values;return this},async first(){return sqlite.prepare(sql).get(...args)||null},async all(){return {results:sqlite.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}}}},batch(statements){const result=queue.then(async()=>{sqlite.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());sqlite.exec('COMMIT');return results}catch(error){sqlite.exec('ROLLBACK');throw error}});queue=result.catch(()=>{});return result}};
const original={'todo:0':{done:true,photoId:'retained'},'todo-order':['4','0'],'outing:existing':{title:'untouched'}};
for(const [id,value] of Object.entries(original))sqlite.prepare('INSERT INTO records VALUES(?,?)').run(id,JSON.stringify(value));
async function call(user,path,{method='GET',body,category='games',eventId}={}){const url=new URL('https://example.test/api/'+path);url.searchParams.set('category',category);if(eventId)url.searchParams.set('eventId',eventId);const response=await handleActivityEvents(new Request(url,{method,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})}),db,user,path==='activity-comments',(event,comment)=>notifyActivityEvent({DB:db},user,event,comment));return {status:response.status,...await response.json()}}
async function create(category,title,description=''){const r=await call('AccountA','activity-events',{method:'POST',body:{action:'create',category,title,description,...(category==='music'?{link:'https://music.163.com/song?id=123'}:{}),by:'spoof'}});assert.equal(r.status,201);assert.equal(r.event.by,'AccountA');return r.event}
try{
 const first=await create('games','游戏 A','描述'),second=await create('games','游戏 B'),music=await create('music','音乐 A'),cooking=await create('cooking','做饭 A');
 let notices=sqlite.prepare("SELECT value FROM records WHERE id LIKE 'notice:%' ORDER BY id").all().map(row=>JSON.parse(row.value));assert.equal(notices.length,4);assert(notices.every(n=>n.recipient==='AccountB'));assert(notices.some(n=>n.target.category==='games'&&n.target.eventId===first.id));
 let list=await call('AccountA','activity-events');assert.equal(list.events.length,2);assert.equal(list.events[0].id,second.id);
 assert.deepEqual((await call('AccountA','activity-events',{category:'music'})).events.map(e=>e.id),[music.id]);
 assert.deepEqual((await call('AccountB','activity-events',{category:'cooking'})).events.map(e=>e.id),[cooking.id]);
 const post=(event,text,user='AccountA')=>call(user,'activity-comments',{method:'POST',body:{category:event.category,eventId:event.id,text,by:'spoof'}});
 assert.equal((await call('intruder','activity-events')).status,401);
 assert.equal((await call('AccountA','activity-events',{category:'invalid'})).status,400);
 assert.equal((await call('AccountA','activity-events',{method:'POST',body:{action:'create',category:'games',title:'   '}})).status,400);
 assert.equal((await post(first,'   ')).status,400);assert.equal((await post(first,'x'.repeat(1001))).status,400);
 let comment=await post(first,'AccountA 的评论');assert.equal(comment.status,201);assert.equal(comment.comment.by,'AccountA');assert(comment.comment.createdAt);
 const commentNotice=sqlite.prepare("SELECT value FROM records WHERE id LIKE 'notice:%'").all().map(r=>JSON.parse(r.value)).find(n=>n.target?.commentId===comment.comment.id);assert.deepEqual(commentNotice.target,{category:'games',eventId:first.id,commentId:comment.comment.id});assert.equal(commentNotice.recipient,'AccountB');
 assert.equal((await call('AccountA','activity-events')).events[0].id,first.id);
 const simultaneous=await Promise.all([post(first,'编辑同时发表的评论','AccountB'),call('AccountA','activity-events',{method:'POST',body:{action:'edit',category:'games',id:first.id,revision:0,title:'并发编辑后的标题',description:'保留评论'}})]);
 assert(simultaneous.every(r=>r.status<300));
 const afterConcurrent=(await call('AccountA','activity-events')).events.find(e=>e.id===first.id);assert.equal(afterConcurrent.title,'并发编辑后的标题');assert.equal(afterConcurrent.commentCount,2);

 const responses=await Promise.all([post(second,'AccountB 的评论','AccountB'),post(second,'另一条评论','AccountA')]);
 assert(responses.every(r=>r.status===201));assert.equal((await call('AccountA','activity-events')).events[0].id,second.id);
 let history=await call('AccountA','activity-comments',{eventId:second.id});assert.equal(history.comments.length,2);assert.deepEqual(new Set(history.comments.map(c=>c.by)),new Set(['AccountA','AccountB']));
 assert.equal((await call('AccountA','activity-comments',{category:'music',eventId:second.id})).status,404);
 list=await call('AccountA','activity-events');assert.equal(list.events.find(e=>e.id===second.id).commentCount,2);
 assert.deepEqual((await call('AccountA','activity-events',{category:'music'})).events.map(e=>e.id),[music.id]);
 // Editing retains comment metadata and order; stale edits are rejected.
 const edited=await call('AccountB','activity-events',{method:'POST',body:{action:'edit',category:'games',id:second.id,revision:0,title:'改后的标题',description:'更新描述'}});
 assert.equal(edited.status,200);assert.equal(edited.event.commentCount,2);assert.equal(edited.event.title,'改后的标题');
 assert.equal((await call('AccountA','activity-events',{method:'POST',body:{action:'edit',category:'games',id:second.id,revision:0,title:'过期编辑'}})).status,409);
 const staleDelete=await call('AccountA','activity-events',{method:'DELETE',body:{category:'games',id:second.id,revision:0}});assert.equal(staleDelete.status,409);
 // Newer uncommented events stay below commented events.
 const third=await create('games','新建但未评论');assert.equal((await call('AccountA','activity-events')).events.at(-1).id,third.id);
 // Force equal timestamps: insertion order still promotes the most recent comment.
 const RealDate=globalThis.Date;globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:['2026-11-04T08:00:00.000Z']))}};
 await post(first,'同一时刻 A');await post(second,'同一时刻 B','AccountB');globalThis.Date=RealDate;
 assert.equal((await call('AccountA','activity-events')).events[0].id,second.id);
 sqlite.close();sqlite=new DatabaseSync(filename);
 history=await call('AccountB','activity-comments',{eventId:second.id});assert.equal(history.comments.length,3);
 assert.equal((await call('AccountA','activity-events')).events.find(e=>e.id===second.id).title,'改后的标题');
 const deleted=await call('AccountA','activity-events',{method:'DELETE',body:{category:'games',id:second.id,revision:1}});assert.equal(deleted.status,200);
 assert(!(await call('AccountA','activity-events')).events.some(e=>e.id===second.id));assert.equal((await post(second,'删除后不能评论')).status,404);
 assert.equal(sqlite.prepare("SELECT count(*) AS n FROM records WHERE id LIKE ?").get('activity-comment:'+second.id+':%').n,3);
 for(const category of ['movies','sports','books']){
 const event=await create(category,'新分类测试');assert.equal(event.category,category);
 await post(event,'我的评论');let response=await post(event,'另一位的评论','AccountB');assert.equal(response.event.completed,true);assert(response.event.completedAt);
 const list=await call('AccountA','activity-events',{category});assert.equal(list.events[0].id,event.id);assert.equal(list.events[0].completed,true);
 response=await call('AccountA','activity-events',{method:'POST',body:{category,action:'edit',id:event.id,revision:0,title:'已编辑',description:''}});assert.equal(response.status,200);assert.equal(response.event.commentCount,2);
 assert.equal((await call('AccountA','activity-events',{method:'DELETE',body:{category,id:event.id,revision:1}})).status,200);
 assert.equal((await call('AccountA','activity-events',{category})).events.length,0);
 }
 for(const [id,value] of Object.entries(original))assert.deepEqual(JSON.parse(sqlite.prepare('SELECT value FROM records WHERE id=?').get(id).value),value);
 // Both dedicated namespaces must reject bypass writes through the general records API.
 const route=readFileSync('controllers/server/records.ts','utf8').replace(/\s+/g,'');assert(route.includes("b.id.startsWith('activity-counter:')||b.id.startsWith('activity-event:')||b.id.startsWith('activity-comment:')"));
 const page=readFileSync('views/journal-page.tsx','utf8');assert(/\<ActivityCategories\s+user=\{user\}/.test(page));assert(page.includes('onReorder={saveTodoOrder}'));
 console.log('PASS: three isolated categories; create/edit/delete; two-user identity and comment history; concurrent comments; latest-comment order including equal timestamps; uncommented order; stale edit/delete rejection; SQLite reopen persistence; deleted-event history retention; existing task/order/memory records unchanged.');
}finally{sqlite.close();rmSync(directory,{recursive:true,force:true})}
