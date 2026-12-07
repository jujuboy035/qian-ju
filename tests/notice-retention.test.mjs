import {build} from 'esbuild';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';
const bundle=await build({entryPoints:['lib/notice-retention-server.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {handleNotices,READ_NOTICE_TTL:day}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE records(id TEXT PRIMARY KEY,value TEXT NOT NULL) WITHOUT ROWID');
const db={prepare(query){let args=[];return{bind(...a){args=a;return this},async first(){return sql.prepare(query).get(...args)},async all(){return{results:sql.prepare(query).all(...args)}},async run(){return{meta:{changes:sql.prepare(query).run(...args).changes}}}}},async batch(statements){sql.exec('BEGIN');try{const r=[];for(const s of statements)r.push(await s.run());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
const now=Date.parse('2026-11-05T01:00:00Z'),id='00000000-0000-0000-0000-000000000001',legacy='00000000-0000-0000-0000-000000000002';
const insert=(key,value)=>sql.prepare('INSERT INTO records VALUES(?,?)').run(key,JSON.stringify(value));
insert('notice:'+id,{id,recipient:'AccountA',read:false,body:'新评论',tab:'list',createdAt:new Date(now-10*day).toISOString()});
insert('notice:'+legacy,{id:legacy,recipient:'AccountA',read:true,body:'旧消息',tab:'list',createdAt:new Date(now-10*day).toISOString()});
insert('notice:other',{id:'other',recipient:'AccountB',read:true,readAt:new Date(now-2*day).toISOString(),expiresAt:now-day,createdAt:''});insert('outing:keep',{read:true,expiresAt:now-day});
async function call(method,time,name='AccountA'){const r=await handleNotices(new Request('https://example.test/api/notifications',{method,...(method==='POST'?{body:JSON.stringify({id})}:{})}),db,name,time);return{status:r.status,...await r.json()}}
let result=await call('GET',now);assert.equal(result.notices.length,2);assert.equal(result.unread,1);assert.equal(result.notices.find(n=>n.id===legacy).expiresAt,now+day);
assert.equal((await call('POST',now,'AccountB')).status,403);
await call('POST',now);await call('POST',now+1000);assert.equal(JSON.parse(sql.prepare('SELECT value FROM records WHERE id=?').get('notice:'+id).value).expiresAt,now+day);
assert.equal((await call('GET',now+day-1)).notices.length,2);
assert.equal((await call('GET',now+day)).notices.length,0);
assert(sql.prepare('SELECT id FROM records WHERE id=?').get('outing:keep'));
insert('notice:unread',{id:'unread',recipient:'AccountA',read:false,expiresAt:now-day,createdAt:'',body:'未读',tab:'list'});assert.equal((await call('GET',now+10*day)).unread,1);
console.log('PASS: 24h boundary, first-read clock, no extension on repeat read, unread preservation, legacy grace period, recipient authorization, and unrelated records retained.');sql.close();
