window.managePilot=async function(host,rpc){
 const el=document.createElement('details');el.className='pilot-panel';host.insertBefore(el,host.querySelector('h3'));
 let busy=false;
 const name=id=>data.profiles?.find(p=>p.id===id)?.name||id;
 let data;
 const make=(parent,tag,label='')=>{const n=document.createElement(tag);n.textContent=label;parent.append(n);return n};
 async function run(op='list',args={}){
  if(busy)return;
  busy=true;
  try{data=await rpc('beta_manage',{op,args});draw()}
  catch(e){make(el,'p',e.message)}
  finally{busy=false}
 }
 function draw(){
  el.replaceChildren();
  const waiting=(data.assists||[]).filter(a=>!a.reply);
  make(el,'summary','Wingman ('+waiting.length+') · Packages · Groups · Reports');
  make(el,'h3','Wingman requests');
  if(!waiting.length)make(el,'p','No introductions waiting.');
  for(const a of data.assists||[]){
   make(el,'strong',name(a.from)+' → '+name(a.to));make(el,'p',a.pitch);
   if(a.reply){make(el,'p','Sent · '+a.reply);continue}
   const f=make(el,'form');f.className='owner-form';
   const t=make(f,'textarea');t.required=true;t.minLength=2;t.maxLength=400;t.placeholder='One labelled introduction from Vibely';
   make(f,'button','Send introduction');
   f.onsubmit=e=>{e.preventDefault();if(confirm('Send this Wingman note to '+name(a.to)+'?'))run('reply',{id:a.id,reply:t.value})}
  }
  make(el,'h3','Tester packages');
  if(data.profiles?.length){
   const f=make(el,'form');f.className='owner-form';
   const user=make(f,'select'),pack=make(f,'select');
   for(const p of data.profiles)make(user,'option',p.name+' · '+p.id.slice(0,6)).value=p.id;
   for(const p of ['Spotlight','Wingman Assist','Plus','Gold','Signature','Private Activity','Gifts'])make(pack,'option',p);
   const days=make(make(f,'label','Days'),'input');Object.assign(days,{type:'number',required:true,min:1,max:365,value:7});
   make(f,'button','Assign free access');f.onsubmit=e=>{e.preventDefault();run('grant',{id:user.value,package:pack.value,days:days.value})}
  }else make(el,'p','Testers appear here after completing their profile.');
  for(const a of data.packages||[]){
   const row=make(el,'article',name(a.user_id)+' · '+a.package+' · '+new Date(a.expires_at).toLocaleDateString());
   make(row,'button','Revoke').onclick=()=>run('revoke',{id:a.user_id,package:a.package})
  }
  make(el,'h3','Reports and requests');
  for(const r of data.reports||[])make(el,'p',name(r.reporter_id)+' reported '+name(r.reported_id)+' · '+r.reason);
  for(const r of data.requests||[])make(el,'p',name(r.user_id)+' · '+r.kind+' · '+r.note);
  make(el,'h3','Group rooms');
  const f=make(el,'form'),title=make(f,'input');Object.assign(title,{required:true,minLength:2,maxLength:60,placeholder:'New room topic'});
  make(f,'button','Create room');f.onsubmit=e=>{e.preventDefault();run('room',{title:title.value})};
  for(const r of data.rooms||[])make(make(el,'article',r.title),'button',r.closed?'Reopen':'Close').onclick=()=>run('close',{id:r.id})
 }
 await run()
}
