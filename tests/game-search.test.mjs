import {build} from 'esbuild';import assert from 'node:assert/strict';
async function load(entry){const b=await build({entryPoints:[entry],bundle:true,platform:'node',format:'esm',write:false});return import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'))}
const {gameSearchTerm,relevantGames}=await load('lib/game-search.ts');
assert.equal(gameSearchTerm('星露谷'),'Stardew Valley');assert.equal(gameSearchTerm('星露谷物語'),'Stardew Valley');assert.equal(gameSearchTerm('饥荒联机版'),"Don't Starve Together");assert.equal(gameSearchTerm('未知中文'),'未知中文');
const wrong=[{id:1,name:'論遊星記錄'},{id:2,name:'侠隐行录：困境疑云'},{id:3,name:'Sun Wukong VS Robot'}];assert.deepEqual(relevantGames(wrong,'Stardew Valley'),[]);
assert.deepEqual(relevantGames([...wrong,{id:88,name:'Stardew Valley Soundtrack'},{id:44,name:'Stardew Valley'}],'Stardew Valley').map(g=>g.id),[44,88]);
console.log('PASS: explicit known aliases and unrelated-title rejection helpers.');
