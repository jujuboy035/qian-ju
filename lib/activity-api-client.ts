// Safari reports opaque SyntaxErrors when response.json() receives an HTML error page.
export async function readActivityResponse<T>(response:Response):Promise<T>{
 let value:unknown;
 try{value=await response.json()}catch{throw Error(`服务返回异常（HTTP ${response.status}），请稍后重试。`)}
 if(!response.ok){const error=value&&typeof value==='object'&&'error' in value?value.error:undefined;throw Error(typeof error==='string'?error:`请求失败（HTTP ${response.status}），请稍后重试。`)}
 if(!value||typeof value!=='object')throw Error('服务返回的数据不完整，请稍后重试。');
 return value as T;
}
