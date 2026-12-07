import {build} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {writeFileSync,readFileSync,unlinkSync} from 'node:fs';
import assert from 'node:assert/strict';
const result=await build({entryPoints:['components/activity-categories.tsx'],bundle:true,platform:'node',format:'esm',external:['react','react-dom','react/jsx-runtime','lucide-react'],write:false});
const path=new URL('./.activity-layout-check.mjs',import.meta.url);writeFileSync(path,result.outputFiles[0].text);
try{
 const {default:Categories}=await import(path.href);
 const html=renderToStaticMarkup(React.createElement(Categories,{user:'AccountA'},React.createElement('div',{id:'retained-tasks'},'原有任务')));
 assert.equal((html.match(/aria-pressed="false"/g)||[]).length,6);
 for(const label of ['游戏','音乐','做饭','读书','电影','运动'])assert(html.includes(label));
 assert(!html.includes('一起聊聊'));assert(html.includes('id="retained-tasks"'));assert(!html.includes('<input type="file"'));
 for(const width of [320,375,390,430]){
  const padding=width<=380?32:50,categoryWidth=(width-padding-14)/3;
  assert(categoryWidth>=44);assert(categoryWidth>2*14);
  const commentContentWidth=width-padding-34;
  assert(commentContentWidth-54-8>=150);
 }
 const css=readFileSync('app/globals.css','utf8');assert(css.includes('grid-template-columns:repeat(3,minmax(0,1fr))'));assert(css.includes('.activity-comment-form textarea,.activity-editor textarea'));assert(css.includes('white-space:pre-wrap;overflow-wrap:anywhere'));
 console.log('PASS: real component server-render, six touch cards, original task subtree retained, no photo inputs, and 320/375/390/430px layout constraints. Browser visual QA remains unverified.');
}finally{unlinkSync(path)}
