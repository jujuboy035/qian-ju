import {build} from 'esbuild';import assert from 'node:assert/strict';import fs from 'node:fs';
const bundle=await build({entryPoints:['lib/notification-target.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {notificationUrl,activityTargetFromParams,activityTarget}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const eventId='00000000-0000-0000-0000-000000000001',commentId='00000000-0000-0000-0000-000000000002';
for(const category of ['games','music','cooking']){
 const target={category,eventId,commentId};const url=notificationUrl({tab:'list',target});
 assert.deepEqual(activityTargetFromParams(new URL(url,'https://example.test').searchParams),target);
 assert.equal(new URL(url,'https://example.test').origin,'https://example.test');
 assert.deepEqual(activityTargetFromParams(new URL(notificationUrl({tab:'list',target:{category,eventId}}),'https://example.test').searchParams),{category,eventId});
}
assert.equal(notificationUrl({tab:'questions'}),'/?tab=questions');
assert.equal(activityTarget({category:'evil',eventId}),undefined);assert.equal(activityTarget({category:'games',eventId:'javascript:alert(1)'}),undefined);
assert.equal(activityTargetFromParams(new URLSearchParams({tab:'home',category:'games',event:eventId})),undefined);
const page=fs.readFileSync('views/journal-page.tsx','utf8'),controller=fs.readFileSync('controllers/client/use-journal-page.ts','utf8'),events=fs.readFileSync('components/activity-categories.tsx','utf8'),notices=fs.readFileSync('components/notifications.tsx','utf8'),sw=fs.readFileSync('public/sw.js','utf8');
assert(controller.includes('activityTargetFromParams(params)'));assert(page.includes('target={activityTarget}'));assert(notices.includes('onNavigate(n.tab,activityTarget(n.target))'));
assert(events.includes('useState<string|null>(target?.eventId||null)'));assert(events.includes('targetComment===comment.id'));assert(events.includes('事件已被删除或不存在'));assert(sw.includes('client.navigate(url.href)'));
console.log('PASS: all three category deep links, event/comment round-trip, legacy notices, invalid-target rejection, same-origin URLs, and page/notification/service-worker wiring.');
