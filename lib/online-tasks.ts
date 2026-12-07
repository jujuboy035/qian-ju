import {checkinNames, type CheckinName} from '../models/checkins';

export const TASKS_PER_WISH = 5;
export const TASK_RECORD_KEY = 'online-missions:v1';
export type OnlineTaskStatus = 'open' | 'submitted' | 'done' | 'cancelled';
export type OnlineTask = {
  id:string; title:string; detail:string; creator:CheckinName; assignee:CheckinName;
  status:OnlineTaskStatus; createdAt:string; updatedAt:string;
  submission?:string; submittedAt?:string; completedAt?:string; feedback?:string;
};
export type LittleWish = {
  id:string; text:string; owner:CheckinName; recipient:CheckinName;
  status:'pending'|'accepted'|'fulfilled'|'declined'; createdAt:string; updatedAt:string;
};
export type TaskState = {version:1; tasks:OnlineTask[]; wishes:LittleWish[]};
export type TaskBalance = {completed:number; earned:number; used:number; available:number; progress:number; remaining:number};
export type TaskView = {tasks:OnlineTask[]; wishes:LittleWish[]; balances:Record<CheckinName,TaskBalance>};
export function otherAccount(name:CheckinName):CheckinName {return checkinNames.find(n=>n!==name)!}
export function taskBalance(state:TaskState,name:CheckinName):TaskBalance {
  const completed=state.tasks.filter(t=>t.assignee===name&&t.status==='done').length;
  const earned=Math.floor(completed/TASKS_PER_WISH);
  const used=state.wishes.filter(w=>w.owner===name&&w.status!=='declined').length;
  return {completed,earned,used,available:Math.max(0,earned-used),progress:completed%TASKS_PER_WISH,remaining:TASKS_PER_WISH-completed%TASKS_PER_WISH};
}
export function taskView(state:TaskState):TaskView {
  return {tasks:[...state.tasks].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),wishes:[...state.wishes].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),balances:Object.fromEntries(checkinNames.map(name=>[name,taskBalance(state,name)])) as Record<CheckinName,TaskBalance>};
}
export const onlineTaskTemplates = [
  {icon:'♫',title:'分享一首今天的歌',detail:'写下歌名或歌曲链接，再说说为什么想分享给我。'},
  {icon:'✿',title:'夸我三个小优点',detail:'写下三个你观察到的小优点，具体一点会更开心。'},
  {icon:'☾',title:'写一封迷你晚安信',detail:'用几句话，写下今天睡前想对我说的话。'},
  {icon:'☺',title:'用三个表情形容今天',detail:'选三个表情，再加一句今天的小故事。'},
  {icon:'▷',title:'推荐一部想一起看的电影',detail:'告诉我片名和推荐理由，也可以附上预告片链接。'},
  {icon:'⌖',title:'为下次见面选个地方',detail:'分享一个地点或店铺链接，说说想一起在那里做什么。'},
  {icon:'✎',title:'分享一个童年小故事',detail:'讲一个你至今还记得的童年小故事。'},
  {icon:'☆',title:'为我列一份开心清单',detail:'写下三件你觉得能让我开心的小事。'},
] as const;
