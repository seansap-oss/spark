(()=>{
const $=s=>document.querySelector(s),root=$('main'),cfg=window.SPARK_CONFIG;
let pending=false,token=localStorage.pilotSession||'',peer=null,room=false,revision=0;
function theme(dark){document.documentElement.classList.toggle('dark',dark)}
theme(localStorage.pilotTheme?localStorage.pilotTheme==='dark':matchMedia('(prefers-color-scheme: dark)').matches);
$('#theme').onclick=()=>theme((localStorage.pilotTheme=document.documentElement.classList.contains('dark')?'light':'dark')==='dark');
const status=s=>$('#status').textContent=s;
function login(message=''){
 revision++;room=false;peer=null;token='';delete localStorage.pilotSession;status(message);
 root.innerHTML='<section><small>INVITATION ONLY · 18+</small><h1>Meet the test crew.</h1><p>Use your private tester ID. Your chats stay inside this pilot. Please leave sensitive information out of test messages.</p><form id="login"><label>Tester ID<input required name="handle" autocapitalize="none" autocomplete="username"></label><label>Password<input required type="password" name="password" autocomplete="current-password"></label><button class="primary">Sign in →</button></form></section>';
 $('#login').onsubmit=e=>{e.preventDefault();request('login',Object.fromEntries(new FormData(e.target)))}
}
function open(id,inside=true){
 revision++;peer=id;room=inside;root.innerHTML=inside?'<nav><button id="back">← Chats</button><strong></strong></nav><div id="feed"></div><form id="send"><input required maxlength="800" aria-label="Message" placeholder="Write a message"><button class="primary">Send</button></form>':'<h1>Chats</h1><p id="who"></p><label><input style="width:auto" type="checkbox" id="share"> Share activity with other testers who share theirs</label><div id="contacts"></div><footer><button id="out">Sign out</button></footer>';
 if(inside){
 $('#back').onclick=()=>open(null,false);
 $('#send').onsubmit=e=>{e.preventDefault();let body=$('#send input').value.trim();if(body)request('send',{body})}
 }else{
 $('#share').onchange=e=>request('privacy',{sharing:e.target.checked});
 $('#out').onclick=()=>request('logout')
 }
 request('read')
}
function draw(v){
 const name=id=>v.people.find(p=>p.id===id)?.name||'Unavailable';
 if(!room){
 $('#who').textContent='Signed in as '+name(v.me);$('#share').checked=v.sharing;
 const contacts=$('#contacts');contacts.replaceChildren();
 for(const p of [{id:null,name:'✳ Tester lounge'},...v.people.filter(p=>p.id!==v.me)]){
 const b=document.createElement('button');b.textContent=p.name;
 const tag=document.createElement('small');tag.textContent=!p.id?'Group chat →':!p.seen?'→':Date.now()-Date.parse(p.seen)<30000?'Online':'Seen '+new Date(p.seen).toLocaleString();
 if(!p.id)b.className='primary';b.append(tag);b.onclick=()=>open(p.id);contacts.append(b)}
 return}
 $('nav strong').textContent=peer?name(peer):'Tester lounge · Everyone';
 const box=$('#feed'),bottom=box.scrollHeight-box.clientHeight-box.scrollTop<60;
 box.replaceChildren();for(const p of v.posts){
 const item=document.createElement('article'),meta=document.createElement('small');
 if(p.sender===v.me)item.className='mine';
 meta.textContent=name(p.sender)+' · '+new Date(p.sent).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
 item.append(meta,p.body);box.append(item)}
 if(bottom)box.scrollTop=box.scrollHeight
}
async function request(op,extra={}){
 pending=true;const rev=++revision,button=$('form button');if(button)button.disabled=true;
 try{
 const r=await fetch(cfg.url+'/rest/v1/rpc/vibe_pilot',{method:'POST',headers:{apikey:cfg.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({op,args:{token,peer,...extra}}),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error();const v=await r.json();if(rev!==revision)return;
 if(op==='logout')return login();
 if(v.error==='ended'){login('The pilot has ended.');root.replaceChildren();return}
 if(v.error)return login(({paused:'The pilot is paused.',ended:'The pilot has ended.'})[v.error]||v.error);
 status('');
 if(v.token){localStorage.pilotSession=token=v.token;return open(null,false)}
 if(op==='send')$('#send input').value='';
 draw(v)
 }catch{if(rev===revision)login('Connection lost. Check your network and sign in again.')}
 finally{if(rev===revision)pending=false;if(button)button.disabled=false}
}
if(token)open(null,false);else login();
function poll(){if(token&&!pending&&!document.hidden&&!$('form button:disabled'))request('read')}
setInterval(poll,5000);document.addEventListener('visibilitychange',()=>{root.hidden=document.hidden;if(!document.hidden)poll()})
})();
