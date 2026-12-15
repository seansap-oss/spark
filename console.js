window.vibeTools=(()=>{
 const $=s=>document.querySelector(s),cfg=window.SPARK_CONFIG;
 let copy={},busy=false;
 async function rpc(name,body){
 if(name==='activity'&&window.pilot)return window.pilot.activity(body);
 const token=window.sparkLive?.getAuth()?.session?.access_token;
 const r=await fetch(cfg.url+'/rest/v1/rpc/vibe_'+name,{method:'POST',headers:{apikey:cfg.publishableKey,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:JSON.stringify(body)});
 const v=await r.json();if(!r.ok)throw Error(v.message||'Unable to save');return v
 }
 const control=(op,args={})=>rpc('control',{op,args});
 const fields={headline:'Discover and landing headline',intro:'Welcome text',profile:'Profile heading',bio:'Profile introduction',offer:'Offer or prize',terms:'How to qualify',overlay:'Announcement overlay'};
 function paint(){
 const nodes={headline:'.world-banner h1',intro:'.world-banner p',profile:'#profileTitle',bio:'#profileTitle + p'};
 for(const k in nodes)if(copy[k])document.querySelectorAll(nodes[k]).forEach(n=>n.textContent=copy[k]);
 document.querySelectorAll('.custom-offer').forEach(n=>n.remove());
 const host=$('.world-banner')||$('#profileTitle')?.parentElement;
 if(!host)return;
 if(copy.offer){
 const box=document.createElement('aside');box.className='custom-offer';const title=document.createElement('b');title.textContent=copy.offer;box.append(title,document.createElement('br'),copy.terms||'');host.after(box)}
 if(copy.overlay&&copy.active&&sessionStorage.vibeDismissed!==copy.overlay&&!$('#announcement')){
 const d=document.createElement('dialog');d.id='announcement';d.className='pilot-panel';const b=document.createElement('button');b.textContent='Got it';b.onclick=()=>d.close();d.append(copy.overlay,document.createElement('hr'),b);
 d.onclose=()=>{sessionStorage.vibeDismissed=copy.overlay;d.remove()};document.body.append(d);d.showModal()}
 }
 async function panel(tab){
 const box=$('#pilotPanel');if(!box)return;
 try{
 let data=await control('list');if(!box.isConnected)return;
 const show=()=>{
 box.replaceChildren();
 const msg=document.createElement('p');msg.role='status';
 const act=async(op,args)=>{
 if(busy)return;busy=true;
 try{data=await control(op,args);copy=data.copy;show();box.firstChild.textContent='Saved.'}
 catch(e){msg.textContent=e.message}finally{busy=false}};
 box.append(msg);
 if(tab==='editor'){
 box.insertAdjacentHTML('beforeend','<h2>Page editor</h2><p>Leave a field empty to restore its original text. Offers appear on Discover and Profile.</p><form class="owner-form"></form>');
 const f=box.querySelector('form');
 for(const k in fields){const l=document.createElement('label');l.textContent=fields[k];const i=document.createElement('textarea');i.name=k;i.maxLength=k==='headline'||k==='profile'?60:300;i.value=data.copy[k]||'';l.append(i);f.append(l)}
 f.insertAdjacentHTML('beforeend','<label>Show overlay once per session<input type="checkbox" name="active"></label><button>Publish changes</button><aside class="owner-wide"></aside>');
 f.elements.active.checked=!!data.copy.active;
 f.oninput=()=>{f.querySelector('aside').textContent=Array.from(f.querySelectorAll('textarea')).map(i=>i.value).filter(Boolean).join(' • ')};
 f.oninput();f.onsubmit=e=>{e.preventDefault();act('publish',{...Object.fromEntries(new FormData(f)),active:f.elements.active.checked})};return}
 box.insertAdjacentHTML('beforeend',`<h2>Android pilot · ${data.seats.length}/20</h2><p>Status · ${data.mode} · v0.45.0</p><p>Pause signs out all testers. Ending the pilot is permanent. Account deletion separately removes that tester’s messages.</p><div id="modes"></div><h3>Tester access</h3><form class="owner-form"><label>Tester ID<input required name="handle" pattern="[a-z0-9._\\-]{3,32}"></label><label>New password<input name="password" required type="password" minlength="12" maxlength="64" autocomplete="new-password"></label><button>Create tester</button></form>`);
 window.managePilot?.(box,rpc);
 const btn=(el,title,fn)=>{let b=document.createElement('button');b.textContent=title;b.onclick=fn;el.append(b)};
 if(data.mode!=='ended')for(const mode of [data.mode==='open'?'paused':'open','ended'])btn($('#modes'),({paused:'Pause',open:'Resume',ended:'End permanently'})[mode],()=>{if(confirm('Set pilot to '+mode+'? All sessions will close.'))act('mode',{mode})});
 const f=box.querySelector('form');let id=null;
 f.onsubmit=e=>{e.preventDefault();const {handle,password}=Object.fromEntries(new FormData(f));act('save',{id,handle,...(password?{password}:{})})};
 for(const s of data.seats){
 const row=document.createElement('article');const b=document.createElement('strong');b.textContent=s.handle+(s.enabled?'':' · Disabled');row.append(b);
 btn(row,'Edit / reset',()=>{id=s.id;f.elements.handle.value=s.handle;f.elements.password.value='';f.elements.password.required=false;f.elements.password.placeholder='Blank keeps password';f.querySelector('button').textContent='Save & sign out';f.elements.handle.focus()});
 btn(row,s.enabled?'Disable':'Enable',()=>act('toggle',{id:s.id}));
 btn(row,'Delete',()=>{if(confirm('Permanently delete '+s.handle+' and their pilot messages?'))act('delete',{id:s.id})});box.append(row)}
 };show()
 }catch(e){box.textContent=e.message}
 }
 async function activity(value){
 const a=window.sparkLive?.getAuth();if(!a?.profile||document.hidden)return;
 const box=$('#shareActivity'),contact=$('[data-activity]'),peer=contact?.dataset.activity||null;
 try{const v=await rpc('activity',{peer,share_status:value??null});
 if(box){box.checked=v.sharing;box.disabled=false}
 if(contact)contact.textContent=v.seen?(Date.now()-Date.parse(v.seen)<65000?'Online':'Last seen '+new Date(v.seen).toLocaleString()):''}
 catch{if(contact)contact.textContent='';if(box){box.disabled=true;box.title="Activity unavailable. Reload to retry."}}
 }
 function applyTheme(mode){document.documentElement.classList.toggle('night',mode==='dark'||(mode==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))}
 applyTheme(localStorage.vibeTheme||'system');
 matchMedia('(prefers-color-scheme: dark)').onchange=()=>applyTheme(localStorage.vibeTheme||'system');
 function mount(){
 paint();const t=$('#colorMode');if(t){t.value=localStorage.vibeTheme||'system';t.onchange=()=>applyTheme(localStorage.vibeTheme=t.value)}
 const s=$('#shareActivity');if(s){s.disabled=true;s.onchange=()=>{s.disabled=true;activity(s.checked)}}
 activity()
 }
 setInterval(()=>activity(),30000);
 control('copy').then(v=>{copy=v;paint()}).catch(()=>{});
 return {mount,panel}
})();
