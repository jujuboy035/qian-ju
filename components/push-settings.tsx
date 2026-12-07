'use client';
import {useEffect,useRef,useState} from 'react';
async function api(body?:unknown){const r=await fetch('/api/push',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});const v:any=await r.json();if(!r.ok)throw Error(v.error||'通知设置失败，请重试。');return v}
export default function PushSettings({user}:{user:string}){
 const [supported,setSupported]=useState(false),[install,setInstall]=useState(false),[ready,setReady]=useState(false),[enabled,setEnabled]=useState(false),[denied,setDenied]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const registration=useRef<ServiceWorkerRegistration|null>(null),key=useRef<string>('');
 useEffect(()=>{let alive=true;
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const standalone=window.matchMedia('(display-mode: standalone)').matches||(navigator as Navigator&{standalone?:boolean}).standalone;
 const needsInstall=ios&&!standalone;setInstall(needsInstall);
 const support='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window&&window.isSecureContext;
 setSupported(support);if(!support||needsInstall){setReady(true);return}
 setDenied(Notification.permission==='denied');
 (async()=>{const config=await api();if(!config.configured)throw Error('通知服务准备中，请稍后刷新。');key.current=config.publicKey;
 await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});const reg=await navigator.serviceWorker.ready;if(!alive)return;registration.current=reg;
 const sub=await reg.pushManager.getSubscription();if(sub){const status=await api({action:'status',endpoint:sub.endpoint});if(alive)setEnabled(status.subscribed)}
 })().catch(e=>{if(alive)setMessage(e.message)}).finally(()=>{if(alive)setReady(true)});
 return()=>{alive=false};},[user]);
 async function enable(){
  if(!registration.current||!key.current)return;
  setBusy(true);setMessage('');
  try{
   // Request permission immediately in the tap handler, before any network await.
   const permission=await Notification.requestPermission();setDenied(permission==='denied');if(permission!=='granted')throw Error('尚未允许通知，请在系统设置中允许「朝夕小记」发送通知。');
   let sub=await registration.current.pushManager.getSubscription();
   const bytes=Uint8Array.from(atob(key.current.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0));
   if(!sub)sub=await registration.current.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
   await api({action:'subscribe',subscription:sub.toJSON()});setEnabled(true);setMessage('这台设备已开启通知。');
  }catch(e:any){setMessage(e.message||'开启失败，请稍后再试。')}finally{setBusy(false)}
 }
 async function disable(){setBusy(true);setMessage('');try{const sub=await registration.current?.pushManager.getSubscription();if(sub){await api({action:'unsubscribe',endpoint:sub.endpoint});await sub.unsubscribe()}setEnabled(false);setMessage('已关闭这台设备的通知。')}catch(e:any){setMessage(e.message)}finally{setBusy(false)}}
 async function test(){setBusy(true);setMessage('');try{const sub=await registration.current?.pushManager.getSubscription();if(!sub)throw Error('请重新开启通知。');await api({action:'test',endpoint:sub.endpoint});setMessage('测试通知已提交，请查看通知中心。')}catch(e:any){setMessage(e.message)}finally{setBusy(false)}}
 return <section className="push-settings"><div className="section-heading"><div><span className="eyebrow">不错过对方的小心意</span><h2>通知提醒 <small>{enabled?'已开启':'未开启'}</small></h2></div><span aria-hidden="true">♧</span></div><p>新计划、问答和打卡有更新时，提醒你来看看。</p>{install?<p className="push-guide">iPhone 请用 Safari 打开，点「分享 → 添加到主屏幕」，再从桌面图标进入这里开启通知。</p>:!supported&&ready?<p>此浏览器暂不支持推送，请使用更新版本的 Safari、Chrome 或 Edge。</p>:<div className="push-actions">{enabled?<><button type="button" disabled={busy} onClick={test}>发送测试通知</button><button type="button" disabled={busy} onClick={disable}>关闭通知</button></>:<button type="button" className="primary" disabled={!ready||busy||!registration.current||denied} onClick={enable}>{busy?'正在开启…':ready?'开启这台设备的通知':'准备通知…'}</button>}</div>}{denied&&<p>通知权限已关闭，请到系统「设置 → 通知 → 朝夕小记」允许通知，再重新打开应用。</p>}{message&&<p role="status">{message}</p>}<small>每台设备分别开启；退出登录后，这次登录绑定的通知会关闭。</small></section>
}
