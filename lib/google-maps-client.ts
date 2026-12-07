'use client';
export async function loadGoogleMaps():Promise<void>{
 if(window.google?.maps?.importLibrary)return;
 if(window.__mapsLoader)return window.__mapsLoader;
 const pending=(async()=>{
  const response=await fetch('/api/maps-config');if(!response.ok)throw Error('地图配置加载失败。');
  const config:any=await response.json();if(!config.key)throw Error('地图尚未配置。');
  await new Promise<void>((resolve,reject)=>{
   const script=document.createElement('script');
   window.__mapsReady=()=>resolve();window.gm_authFailure=()=>reject(Error('Google 地图授权失败，请检查密钥限制和计费。'));
   script.src='https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(config.key)+'&language=ja&region=JP&loading=async&callback=__mapsReady';
   script.async=true;script.onerror=()=>{script.remove();reject(Error('地图加载失败，请检查网络或密钥。'))};document.head.appendChild(script);
  });
 })();
 window.__mapsLoader=pending;
 try{await pending}catch(error){if(window.__mapsLoader===pending)window.__mapsLoader=undefined;throw error}
}
