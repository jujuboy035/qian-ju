import {build} from 'esbuild';import assert from 'node:assert/strict';
async function load(entry){const bundle=await build({entryPoints:[entry],bundle:true,platform:'node',format:'esm',write:false});return import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))}
const {readActivityResponse}=await load('lib/activity-api-client.ts');
assert.deepEqual(await readActivityResponse(Response.json({comments:[]})),{comments:[]});
await assert.rejects(()=>readActivityResponse(new Response('<html>Internal Server Error</html>',{status:500})),/服务返回异常（HTTP 500）/);
await assert.rejects(()=>readActivityResponse(Response.json({error:'请先登录。'},{status:401})),/请先登录/);
await assert.rejects(()=>readActivityResponse(new Response('not JSON',{status:200})),/服务返回异常/);
const {sortActivityComments,sortActivityEvents}=await load('lib/activity-events.ts');
const comments=[{id:'old2',createdAt:'2026-11-04T02:00:00Z'},{id:'new2',sequence:2,createdAt:'2026-11-03T00:00:00Z'},{id:'old1',createdAt:'2026-11-04T01:00:00Z'},{id:'new1',sequence:1,createdAt:'2026-11-04T03:00:00Z'}];
assert.deepEqual(sortActivityComments(comments).map(c=>c.id),['old1','old2','new1','new2']);
assert.equal(sortActivityEvents([{id:'legacy',commentCount:1,lastCommentOrder:999,createdAt:''},{id:'new',commentCount:1,lastCommentOrder:1,commentOrderVersion:1,createdAt:''}])[0].id,'new');
console.log('PASS: Safari-safe JSON/HTML error handling and legacy-to-explicit-sequence ordering compatibility.');
