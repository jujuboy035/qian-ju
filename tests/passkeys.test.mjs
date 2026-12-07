import {build} from 'esbuild';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';import {encodeCBOR} from '@levischuck/tiny-cbor';
const bundle=await build({entryPoints:['lib/passkeys-server.ts'],bundle:true,platform:'node',format:'esm',packages:'external',write:false});
const {writeFileSync,unlinkSync}=await import('node:fs');const tmp=new URL('./.passkeys-test.mjs',import.meta.url);writeFileSync(tmp,bundle.outputFiles[0].text);
const {handlePasskeys:nodeHandle,encode,decode}=await import(tmp.href);const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE sessions(id TEXT PRIMARY KEY,name TEXT,expires INTEGER)');
const db={prepare(q){let args=[];return {bind(...a){args=a;return this},async run(){return{meta:{changes:sql.prepare(q).run(...args).changes}}},async first(){return sql.prepare(q).get(...args)||null},async all(){return{results:sql.prepare(q).all(...args)}}}},async batch(s){sql.exec('BEGIN');try{const r=[];for(const x of s)r.push(await x.run());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
let runtime;
let handlePasskeys=nodeHandle;
if(process.env.PASSKEY_WORKER==='1'){
 const {Miniflare}=await import('miniflare');
 const source=`import {handlePasskeys} from './lib/passkeys-server';export default {async fetch(req,env){await env.DB.prepare('CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,name TEXT,expires INTEGER)').run();return handlePasskeys(req,env.DB,{SESSION_EPOCH:'test',PASSKEY_ORIGIN:'https://journal.example.com',ACCOUNT_A_PIN:'12345678',ACCOUNT_B_PIN:'87654321'},req.headers.get('x-test-user')?{name:req.headers.get('x-test-user'),expires:Number(req.headers.get('x-test-expires'))}:null,req.headers.get('x-test-session')||undefined)}}`;
 const built=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'ts'},bundle:true,format:'esm',platform:'browser',external:['node:crypto'],write:false});
 runtime=new Miniflare({modules:true,script:built.outputFiles[0].text,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB']});
 handlePasskeys=async(req,db,e,user,token)=>{const headers=new Headers(req.headers);if(user){headers.set('x-test-user',user.name);headers.set('x-test-expires',String(user.expires))};if(token)headers.set('x-test-session',token);return runtime.dispatchFetch(req.url,{method:req.method,headers:Object.fromEntries(headers),...(req.method==='GET'?{}:{body:await req.text()})})};
}
const origin='https://journal.example.com',rp=new URL(origin).hostname,e={SESSION_EPOCH:'test',PASSKEY_ORIGIN:'https://journal.example.com',ACCOUNT_A_PIN:'12345678',ACCOUNT_B_PIN:'87654321'};
let ip=0;async function call(op,body={},user=null,token='session-a',cookies='',override={}){if(user&&user.expires===undefined)user={...user,expires:Date.now()+2592000000};const r=await handlePasskeys(new Request(origin+'/api/passkeys/'+op,{method:['list','setup'].includes(op)?'GET':'POST',headers:{origin,'content-type':'application/json','cookie':cookies,'cf-connecting-ip':String(++ip),...override},...(['list','setup'].includes(op)?{}:{body:JSON.stringify(body)})}),db,e,user,token);return {status:r.status,data:await r.json(),cookies:r.headers.getSetCookie()}}
const cat=(...arrays)=>Uint8Array.from(arrays.flatMap(a=>[...a]));const hash=async a=>new Uint8Array(await crypto.subtle.digest('SHA-256',a));const text=s=>new TextEncoder().encode(s);let credentialID,privateKey,handle;
async function register(options,name='AccountA'){
 const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);privateKey=keys.privateKey;const jwk=await crypto.subtle.exportKey('jwk',keys.publicKey);credentialID=crypto.getRandomValues(new Uint8Array(32));handle=options.user.id;
 const cose=encodeCBOR(new Map([[1,2],[3,-7],[-1,1],[-2,decode(jwk.x)],[-3,decode(jwk.y)]]));
 const authData=cat(await hash(text(rp)),[0x45,0,0,0,0],new Uint8Array(16),[0,32],credentialID,cose);
 return {id:encode(credentialID),rawId:encode(credentialID),type:'public-key',clientExtensionResults:{},response:{clientDataJSON:encode(text(JSON.stringify({type:'webauthn.create',challenge:options.challenge,origin}))),attestationObject:encode(encodeCBOR(new Map([['fmt','none'],['attStmt',new Map()],['authData',authData]]))),transports:['internal']}};
}
async function assertion(options,changes={},flags=0x05){
 const client=text(JSON.stringify({type:'webauthn.get',challenge:options.challenge,origin,...changes})),auth=cat(await hash(text(rp)),[flags,0,0,0,1]);
 const raw=new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},privateKey,cat(auth,await hash(client))));
 const int=bytes=>{let a=[...bytes];while(a[0]===0&&a.length>1)a.shift();if(a[0]&128)a.unshift(0);return [2,a.length,...a]};const parts=[...int(raw.slice(0,32)),...int(raw.slice(32))],signature=Uint8Array.from([48,parts.length,...parts]);
 return {id:encode(credentialID),rawId:encode(credentialID),type:'public-key',clientExtensionResults:{},response:{clientDataJSON:encode(client),authenticatorData:encode(auth),signature:encode(signature),userHandle:handle}};
}
try{
 const ext={'oai-authenticated-user-id':'trusted-visitor'},other={'oai-authenticated-user-id':'other-visitor'};
 assert.equal((await call('register-options',{name:'AccountA'})).status,401);
 assert.equal((await call('register-options',{name:'AccountA'},null,'','',{...ext,origin:'https://evil.test'})).status,403);
 assert.equal((await call('setup')).data.canEnroll,false);
 const start=await call('register-options',{name:'AccountA'},null,'','',ext);assert.equal(start.status,200);
 const response=await register(start.data.options),cookie=start.cookies[0].split(';')[0];
 assert.equal((await call('register-verify',{response},null,'',cookie,other)).status,400);
 const good=await call('register-options',{name:'AccountA'},null,'','',ext),registration=await register(good.data.options);
 const registered=await call('register-verify',{response:registration},null,'',good.cookies[0].split(';')[0],ext);assert.equal(registered.status,200);assert.equal(registered.data.name,'AccountA');assert(registered.cookies.some(c=>c.includes('futari_session=passkey-v2.')));
 assert.equal((await call('register-options',{name:'AccountA'},null,'','',ext)).status,409);
 const login=await call('login-options'),signed=await assertion(login.data.options),loginCookie=login.cookies[0].split(';')[0];
 const result=await call('login-verify',{response:signed},null,'',loginCookie);assert.equal(result.status,200);assert.equal(result.data.name,'AccountA');
 assert.equal((await call('login-verify',{response:signed},null,'',loginCookie)).status,400);
 assert.equal((await call('register-options',{}, {name:'AccountA',expires:0})).status,403);
 assert.equal((await call('delete',{id:registration.id},{name:'AccountA'})).status,400);
 assert.equal((await call('list',{}, {name:'AccountA'})).data.keys.length,1);assert.equal((await call('list',{}, {name:'AccountB'})).data.keys.length,0);
 const noUV=await call('login-options');assert.equal((await call('login-verify',{response:await assertion(noUV.data.options,{},1)},null,'',noUV.cookies[0].split(';')[0])).status,400);
 const bad=await call('login-options');assert.equal((await call('login-verify',{response:await assertion(bad.data.options,{origin:'https://evil.test'})},null,'',bad.cookies[0].split(';')[0])).status,400);
 // Both callers get options before first enrollment; only the first verified credential wins.
 const a=await call('register-options',{name:'AccountB'},null,'','',ext),b=await call('register-options',{name:'AccountB'},null,'','',ext);
 const ra=await register(a.data.options),rb=await register(b.data.options);
 assert.equal((await call('register-verify',{response:ra},null,'',a.cookies[0].split(';')[0],ext)).status,200);
 assert.equal((await call('register-verify',{response:rb},null,'',b.cookies[0].split(';')[0],ext)).status,409);
 const add=await call('register-options',{}, {name:'AccountB'}),extra=await register(add.data.options);
 assert.equal((await call('register-verify',{response:extra},{name:'AccountB'},'session-a',add.cookies[0].split(';')[0])).status,200);
 const jiangLogin=await call('login-options');assert.equal((await call('login-verify',{response:await assertion(jiangLogin.data.options)},null,'',jiangLogin.cookies[0].split(';')[0])).data.name,'AccountB');
 assert.equal((await call('delete',{id:extra.id},{name:'AccountA'})).status,400);
 assert.equal((await call('delete',{id:extra.id},{name:'AccountB'})).status,200);
 const revoked=await call('login-options');assert.equal((await call('login-verify',{response:await assertion(revoked.data.options)},null,'',revoked.cookies[0].split(';')[0])).status,400);
 for(let i=0;i<20;i++)assert.equal((await call('login-options',{},null,'','',{'cf-connecting-ip':'fixed'})).status,200);assert.equal((await call('login-options',{},null,'','',{'cf-connecting-ip':'fixed'})).status,429);
 const route=await import('node:fs');const source=route.readFileSync('controllers/server/api.ts','utf8').replace(/\s+/g,'');assert(source.includes("SESSION_VERSION+sessionEpoch+'.'"));assert(!source.includes('ACCOUNT_A_PIN'));assert(source.includes("密码登录已停用"));
 console.log('PASS: external-gated first enrollment; identity-bound challenge; atomic first-key claim; both accounts; passkey-only versioned sessions; no password endpoint; signature/origin/UV/replay checks; fresh verification for management; last-key protection; revocation and throttling.');
}finally{if(runtime)await runtime.dispose();sql.close();unlinkSync(tmp)}
