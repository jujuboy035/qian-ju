import {build} from 'esbuild';import assert from 'node:assert/strict';
const b=await build({entryPoints:['lib/activity-events.ts'],bundle:true,platform:'node',format:'esm',write:false}),{gameCommentProgress,sortGameEvents}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const event={id:'a',category:'games',createdAt:'2026-01-01T00:00:00Z'};
const comment=(by,createdAt)=>({eventId:'a',category:'games',by,createdAt});const history=[comment('AccountA','2026-01-02T00:00:00Z'),comment('AccountB','2026-01-03T00:00:00Z'),comment('AccountA','2026-01-06T00:00:00Z')];
assert.equal(gameCommentProgress(event,history).completedAt,'2026-01-03T00:00:00.000Z');assert.equal(gameCommentProgress(event,history.filter(c=>c.by==='AccountA')).completedAt,undefined);
const older={...event,completed:true,...gameCommentProgress(event,history),lastCommentAt:'2026-01-06T00:00:00Z'},newer={...event,id:'b',completed:true,completedAt:'2026-01-04T00:00:00.000Z'},unfinished={...event,id:'c',completed:false,lastCommentAt:'2026-01-09T00:00:00Z'};
assert.deepEqual(sortGameEvents([older,unfinished,newer]).map(e=>e.id),['b','a','c']);assert.equal(sortGameEvents([older,unfinished,newer])[1].completedAt,older.completedAt);console.log('PASS: newest completed games first; unfinished games follow; later comments do not change original completion time.');
