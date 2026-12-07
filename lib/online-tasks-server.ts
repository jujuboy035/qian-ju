import type {Notice} from './push-server';
import {checkinNames,type CheckinName} from '../models/checkins';
import {TASK_RECORD_KEY,otherAccount,taskBalance,taskView,type TaskState} from './online-tasks';

class TaskError extends Error {constructor(message:string,readonly status=400){super(message)}}
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const emptyState=():TaskState=>({version:1,tasks:[],wishes:[]});
function text(value:unknown,max:number,label:string,required=true):string {
  if(typeof value!=='string') {if(!required&&value===undefined)return '';throw new TaskError(`请填写${label}。`)}
  const result=value.trim();
  if((required&&!result)||result.length>max)throw new TaskError(`${label}请填写${required?'1–':''}${max}字以内。`);
  return result;
}
function validId(value:unknown):string {
  if(typeof value!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value))throw new TaskError('操作信息无效，请重新打开后再试。');
  return value;
}
function applyAction(state:TaskState,viewer:CheckinName,body:Record<string,unknown>,now:string):void {
  const id=validId(body.id);
  if(body.action==='create') {
    const title=text(body.title,80,'任务名称'),detail=text(body.detail,500,'任务说明',false);
    const existing=state.tasks.find(t=>t.id===id);
    if(existing){if(existing.creator!==viewer||existing.title!==title||existing.detail!==detail)throw new TaskError('这次任务已提交，请刷新后查看。',409);return}
    if(state.tasks.filter(t=>t.creator===viewer&&(t.status==='open'||t.status==='submitted')).length>=100)throw new TaskError('先完成一些已有任务，再发布新的小任务吧。');
    state.tasks.push({id,title,detail,creator:viewer,assignee:otherAccount(viewer),status:'open',createdAt:now,updatedAt:now});
    return;
  }
  if(body.action==='wish-create') {
    const wishText=text(body.text,300,'小要求');
    const existing=state.wishes.find(w=>w.id===id);
    if(existing){if(existing.owner!==viewer||existing.text!==wishText)throw new TaskError('这个小要求已提交，请刷新后查看。',409);return}
    if(taskBalance(state,viewer).available<1)throw new TaskError('还没有可用的机会，每完成 5 个任务可提 1 个小要求。',409);
    state.wishes.push({id,text:wishText,owner:viewer,recipient:otherAccount(viewer),status:'pending',createdAt:now,updatedAt:now});
    return;
  }
  if(typeof body.action==='string'&&body.action.startsWith('wish-')) {
    const wish=state.wishes.find(w=>w.id===id);
    if(!wish)throw new TaskError('找不到这个小要求。',404);
    if(wish.recipient!==viewer)throw new TaskError('只有收到小要求的人可以回应。',403);
    if(body.action==='wish-accept') {if(wish.status!=='pending')throw new TaskError('小要求的状态已更新，请刷新查看。',409);wish.status='accepted'}
    else if(body.action==='wish-complete') {if(wish.status!=='accepted')throw new TaskError('请先答应这个小要求。',409);wish.status='fulfilled'}
    else if(body.action==='wish-decline') {if(wish.status!=='pending'&&wish.status!=='accepted')throw new TaskError('小要求的状态已更新，请刷新查看。',409);wish.status='declined'}
    else throw new TaskError('不支持此操作。');
    wish.updatedAt=now;return;
  }
  const task=state.tasks.find(t=>t.id===id);
  if(!task)throw new TaskError('找不到这个任务。',404);
  if(body.action==='submit') {
    if(task.assignee!==viewer)throw new TaskError('只有收到任务的人可以提交完成。',403);
    if(task.status!=='open')throw new TaskError('任务状态已更新，请刷新查看。',409);
    task.submission=text(body.submission,1000,'完成说明');task.submittedAt=now;task.status='submitted';delete task.feedback;
  } else {
    if(task.creator!==viewer)throw new TaskError('只有任务发布者可以确认或撤回。',403);
    if(body.action==='confirm') {
      if(task.status!=='submitted')throw new TaskError('只有待确认的任务可以计入完成。',409);
      task.status='done';task.completedAt=now;
    } else if(body.action==='return') {
      if(task.status!=='submitted')throw new TaskError('只有待确认的任务可以退回补充。',409);
      task.status='open';task.feedback=text(body.feedback,200,'补充提示',false)||'再补充一下完成说明吧。';
    } else if(body.action==='cancel') {
      if(task.status!=='open')throw new TaskError('只能撤回尚未提交完成的任务。',409);
      task.status='cancelled';
    } else throw new TaskError('不支持此操作。');
  }
  task.updatedAt=now;
}

export async function handleOnlineTasks(req:Request,db:D1Database,name:string,notify?:(notice:Notice)=>Promise<void>):Promise<Response> {
  if(!checkinNames.includes(name as CheckinName))return json({error:'请确认当前账号。'},403);
  if(req.method!=='GET'&&req.method!=='POST')return json({error:'不支持此操作。'},405);
  const viewer=name as CheckinName;
  try {
    if(req.method==='GET') {
      const row=await db.prepare('SELECT value FROM records WHERE id=?').bind(TASK_RECORD_KEY).first<{value:string}>();
      return json(taskView(row?JSON.parse(row.value):emptyState()));
    }
    let body:Record<string,unknown>;
    try {const parsed=await req.json();if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error();body=parsed as Record<string,unknown>}catch{return json({error:'请求内容无效，请重新提交。'},400)}
    // One conditional write keeps task approval and reward spending atomic, even
    // when both accounts act together or two tabs redeem the last opportunity.
    for(let attempt=0;attempt<5;attempt++) {
      const row=await db.prepare('SELECT value FROM records WHERE id=?').bind(TASK_RECORD_KEY).first<{value:string}>();
      const state:TaskState=row?JSON.parse(row.value):emptyState();
      applyAction(state,viewer,body,new Date().toISOString());
      const value=JSON.stringify(state);
      if(row&&row.value===value)return json(taskView(state));
      const result=row
        ?await db.prepare('UPDATE records SET value=? WHERE id=? AND value=?').bind(value,TASK_RECORD_KEY,row.value).run()
        :await db.prepare('INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO NOTHING').bind(TASK_RECORD_KEY,value).run();
      if(result.meta.changes>0){
        const messages:Record<string,string>={create:'给你发布了一个小任务。',submit:'提交了任务完成说明，等你确认。',confirm:'确认了你的任务完成，奖励进度已更新。',return:'希望你补充一下任务说明。',cancel:'撤回了一个小任务。','wish-create':'提出了一个小要求，来看看吧。','wish-accept':'答应了你的小要求。','wish-complete':'完成了你的小要求。','wish-decline':'想和你商量换一个小要求。'};
        if(notify&&messages[String(body.action)])try{await notify({body:viewer+' '+messages[String(body.action)],tab:'tasks'})}catch{}
        return json(taskView(state));
      }
    }
    return json({error:'对方也在更新，刷新后再试一次吧。'},409);
  } catch(error) {
    if(error instanceof TaskError)return json({error:error.message},error.status);
    return json({error:'暂时保存失败，请稍后重试。'},500);
  }
}
