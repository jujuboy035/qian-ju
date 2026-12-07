'use client';
import {useEffect,useState} from 'react';
import {startAuthentication,startRegistration,browserSupportsWebAuthn} from '@simplewebauthn/browser';
async function request(path:string,body?:unknown){
 const r=await fetch('/api/passkeys/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 let data:any;try{data=await r.json()}catch{throw Error('通行密钥服务暂不可用，请稍后重试。')}
 if(!r.ok)throw Error(data.error||'操作失败，请重试。');return data;
}
function message(error:unknown){return error instanceof Error&&['NotAllowedError','AbortError'].includes(error.name)?'操作已取消或超时，请重新验证。':error instanceof Error&&error.name==='InvalidStateError'?'此设备已有该账号的通行密钥。':error instanceof Error?error.message:'操作失败，请重试。'}
export function PasskeyLogin({onLogin,setup=false,name='AccountA'}:{onLogin:(name:string)=>Promise<void>;setup?:boolean;name?:string}){
 const [supported,S]=useState(false),[busy,B]=useState(false),[error,E]=useState(''),[info,I]=useState<any>(null);
 useEffect(()=>{S(browserSupportsWebAuthn());if(setup)void request('setup').then(I).catch(e=>E(message(e)))},[setup]);
 const needsSetup=setup&&info?.accounts.find((a:any)=>a.name===name)?.registered===false;
 return <div className="passkey-login">{needsSetup&&<p>首次进入 {name} 的手账，请先设置通行密钥。</p>}<button type="button" className="primary" disabled={busy||!supported||(setup&&!info)||needsSetup&&!info.canEnroll} onClick={async()=>{B(true);E('');try{const {options}=await request(needsSetup?'register-options':'login-options',needsSetup?{name}:{});const response=needsSetup?await startRegistration({optionsJSON:options}):await startAuthentication({optionsJSON:options});const result=await request(needsSetup?'register-verify':'login-verify',{response});await onLogin(result.name)}catch(e){E(message(e))}finally{B(false)}}}>{busy?'正在验证…':needsSetup?'设置通行密钥并进入':'使用通行密钥登录'}</button>{!supported&&<p>请使用支持通行密钥的 Safari 等浏览器打开。</p>}{needsSetup&&!info.canEnroll&&<p>首次设置需通过外部访问验证，请联系管理者。</p>}{error&&<p role="alert" className="error">{error}</p>}<small>使用 Face ID、指纹或设备解锁验证</small></div>
}
type Key={id:string;created:number;last_used:number|null};
export default function PasskeySettings({user}:{user:string}){
 const [keys,K]=useState<Key[]>([]),[busy,B]=useState(false),[status,T]=useState(''),[error,E]=useState(''),[supported,S]=useState(false),[loaded,L]=useState(false);
 async function refresh(){const d=await request('list');K(d.keys);L(true)}
 useEffect(()=>{S(browserSupportsWebAuthn());void refresh().catch(e=>E(message(e)))},[user]);
 async function action(fn:()=>Promise<void>){B(true);E('');T('');try{await fn();await refresh()}catch(e){E(message(e))}finally{B(false)}}
 return <div className="passkey-settings"><p>{user} 的通行密钥。添加或删除前，请在五分钟内完成一次通行密钥验证；至少保留一个。</p><PasskeyLogin onLogin={async()=>{window.location.reload()}}/><button type="button" className="activity-new" disabled={busy||!supported||!loaded} onClick={()=>void action(async()=>{const {options}=await request('register-options',{});const response=await startRegistration({optionsJSON:options});await request('register-verify',{response});T('通行密钥已绑定。')})}>{busy?'正在处理…':'添加通行密钥'}</button><ul>{keys.map((key,index)=><li key={key.id}><span>通行密钥 {keys.length-index}<small>添加于 {new Date(key.created).toLocaleDateString('zh-CN')}</small></span><button type="button" disabled={busy||keys.length<=1} onClick={()=>{if(confirm('删除此通行密钥？请确认还有其他可用密钥。'))void action(async()=>{await request('delete',{id:key.id});T('通行密钥已删除。')})}}>删除</button></li>)}</ul>{status&&<p role="status">{status}</p>}{error&&<p role="alert" className="error">{error}</p>}</div>
}
