// Only the invitation entry point imports this transport. All member screens use live.js.
window.pilot=(()=>{
 const cfg=window.SPARK_CONFIG;
 let token=localStorage.pilotSession,checking=false;
 function exit(reason){
  delete localStorage.pilotSession;token=null;sessionStorage.pilotNotice=reason;location.replace('/pilot.html')
 }
 async function send(path,method='GET',body=null,extra={}){
  const r=await fetch(cfg.url+'/rest/v1/'+path,{method,headers:{apikey:cfg.publishableKey,'Content-Type':'application/json',...(token?{'x-pilot':token}:{}),...extra},body:body===null?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
  const text=await r.text(),v=text?JSON.parse(text):null;
  if(!r.ok){if(v?.message?.includes('Pilot access expired')&&token)exit('Access expired or disabled. Please contact the pilot owner.');throw Object.assign(Error(v?.message||'Request failed'),{status:r.status,code:v?.code})}
  return v
 }
 const rpc=(name,args={})=>send('rpc/'+name,'POST',args);
 async function api(path,method='GET',body=null,extra={}){
  if(path==='/auth/v1/user')return rpc('beta_session');
  if(path==='/auth/v1/logout'){try{await rpc('vibe_pilot',{op:'logout',args:{token}})}finally{exit('Signed out.')}return}
  if(!path.startsWith('/rest/v1/'))throw Error('Use your pilot ID to sign in.');
  let route=path.slice(9).replace(/^(rpc\/)?spark_/,(_,p)=>(p||'')+'beta_');
  const table=route.split('?')[0];
  if(['beta_moderators','beta_suspended_profiles'].includes(table))return [];
  if(table==='beta_assists'&&method==='GET')return rpc('beta_assist_list');
  if(['beta_private_activity_entitlements','beta_member_plans'].includes(table)){
   const rows=await send('beta_admin_packages?select=package,expires_at');
   return rows.filter(a=>Date.parse(a.expires_at)>Date.now()&&(table==='beta_member_plans'?['Plus','Gold','Signature'].includes(a.package):a.package==='Private Activity')).map(a=>({...a,tier:a.package}))
  }
  return send(route.replace('spark_profiles(name)','spark_profiles:beta_profiles(name)'),method,body,extra)
 }
 async function storage(path,method='GET',body=null,contentType=''){
  const key=decodeURIComponent(path.replace(/^authenticated\//,'').split('/').slice(1).join('/'));
  if(method==='POST'){
   const payload=await new Promise((ok,no)=>{const r=new FileReader();r.onerror=no;r.onload=()=>ok(r.result.split(',')[1]);r.readAsDataURL(body)});
   return send('beta_media','POST',{path:key,owner_id:key.split('/')[0],mime:contentType.split(';')[0],payload})
  }
  if(method==='DELETE')return send('beta_media?path=eq.'+encodeURIComponent(JSON.parse(body).prefixes[0]),'DELETE');
  const [file]=await send('beta_media?select=payload,mime&path=eq.'+encodeURIComponent(key));
  if(!file)throw Error('Media unavailable');
  return new Response(Uint8Array.from(atob(file.payload),x=>x.charCodeAt(0)),{headers:{'Content-Type':file.mime}})
 }
 function signIn(shell){
  shell(`<section class="live-page meet">${window.studio.globe()}<form id="testerLogin" class="live-form-card live-auth-form" style="display:grid;gap:16px;padding:24px"><small>PRIVATE PILOT · 18+</small><h1>Welcome back</h1><p role="status"></p><label>Tester ID<input name="handle" placeholder="vibe01" required autocapitalize="none" autocomplete="username"></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button class="live-primary">Sign in →</button></form></section>`);
  const f=document.querySelector('#testerLogin'),msg=f.querySelector('p');
  msg.textContent=sessionStorage.pilotNotice||'Use your invitation details. On your first visit, set up your profile to appear in Discover.';
  f.onsubmit=async e=>{
   e.preventDefault();f.querySelector('button').disabled=true;
   try{
    const result=await rpc('vibe_pilot',{op:'login',args:Object.fromEntries(new FormData(f))});
    if(!result.token)throw Error(({paused:'Testing is paused.',ended:'Testing has ended.'})[result.error]||result.error||'Check your ID and password.');
    localStorage.pilotSession=result.token;delete sessionStorage.pilotNotice;location.replace('/pilot.html')
   }catch(error){msg.textContent=error.message;f.querySelector('button').disabled=false}
  }
 }
 async function verify(){
  if(!token||checking||document.hidden)return;checking=true;
  try{await rpc('beta_session')}catch{if(token)exit('Connection lost. Please sign in again.')}finally{checking=false}
 }
 setInterval(verify,15000);document.addEventListener('visibilitychange',verify);
 return {api,storage,signIn,session:()=>token?{expires_at:4102444800}:null,activity:args=>rpc('beta_session',args),remove:async()=>{await rpc('beta_delete_self');exit('Tester account deleted.')}}
})();
