const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const source=fs.readFileSync('live.js','utf8');
const elements=new Map(), events={};
const context=vm.createContext({
  window:{SPARK_CONFIG:{url:'https://test.invalid',publishableKey:'public-test'},addEventListener(){}},
  navigator:{onLine:true},document:{hidden:true,querySelector:s=>elements.get(s)||null,getElementById:id=>elements.get('#'+id)||null,querySelectorAll:()=>[],addEventListener:(name,fn)=>events[name]=fn},
  setInterval(){},localStorage:{setItem(){},removeItem(){}},URL,URLSearchParams,Date,console,
  FormData:class{constructor(form){this.data=form.data}get(k){return this.data[k]??null}getAll(k){return this.data[k]||[]}},
  crypto:require('node:crypto').webcrypto
});
vm.runInContext(source.replace('  window.sparkLive=',`  globalThis.test={state,drafts,saveDraft,draftKey,loadMessages,loadOlderMessages,sendMessage,submitProfile,submitAuth,notify,connectionStatus,loadUnread,loadChatSummaries,act,getHistory:()=>({messageConnection,hasOlderMessages,olderInFlight})};\n  window.sparkLive=`),context);
const t=context.test, s=t.state;
const result=(data,status=200)=>({ok:status<400,status,text:async()=>JSON.stringify(data),json:async()=>data});
const tick=()=>new Promise(r=>setImmediate(r));
const rows=Array.from({length:450},(_,i)=>({id:String(i).padStart(5,'0'),connection_id:'a',sender_id:'peer',body:'Hello '+i,created_at:'2026-11-30T10:00:00.000Z'}));
async function main(){
  Object.assign(s,{session:{access_token:'test',expires_at:Date.now()/1000+3600},user:{id:'u'},profile:{id:'u'},view:'chats',activeChat:'a',connections:[{id:'a',status:'accepted'},{id:'b',status:'accepted'}]});
  context.fetch=async url=>{
    if(!url.includes('/spark_messages?'))return result([]);
    const params=new URL(url).searchParams;
    const cursor=params.get('or');
    const before=cursor?cursor.match(/id.lt.(\d+)/)[1]:'99999';
    return result(rows.filter(r=>r.id<before).slice(-200).reverse());
  };
  await t.loadMessages();assert.equal(s.messages.length,200);assert.equal(s.messages[0].id,'00250');
  await t.loadOlderMessages();assert.equal(s.messages.length,400);assert.equal(s.messages[0].id,'00050');
  await t.loadOlderMessages();assert.equal(s.messages.length,450);assert.equal(t.getHistory().hasOlderMessages,false);
  await t.loadMessages();assert.equal(s.messages.length,450);assert.equal(new Set(s.messages.map(m=>m.id)).size,450);
  console.log('PASS 450-message pagination with identical timestamps, chronological order, no duplicates, and older history retained after polling.');
  // A delayed older-page response must not enter a different conversation.
  s.activeChat='b';await t.loadMessages();let finish;
  context.fetch=()=>new Promise(r=>finish=r);
  const pending=t.loadOlderMessages();await tick();s.activeChat='a';
  const before=JSON.stringify(s.messages);finish(result([{id:'foreign',created_at:'2020-01-01'}]));await pending;
  assert.equal(JSON.stringify(s.messages),before);
  console.log('PASS stale history response discarded after conversation change.');
  const input={value:'Draft for A'}, form={dataset:{connection:'a'},querySelector:()=>input};
  elements.set('#liveMessageForm',form);t.saveDraft();
  form.dataset.connection='b';input.value='Draft for B';t.saveDraft();
  assert.equal(t.drafts.get('u:a'),'Draft for A');assert.equal(t.drafts.get('u:b'),'Draft for B');
  s.user={id:'other'};assert.equal(t.drafts.get(t.draftKey('a')),undefined);s.user={id:'u'};
  const alert={textContent:'',hidden:true};elements.set('#liveNotice',alert);
  t.notify('Try again');assert.equal(input.value,'Draft for B');assert.equal(alert.textContent,'Try again');
  context.navigator.onLine=false;let requests=0;context.fetch=async()=>{requests++;return result([])};
  await t.sendMessage(form);assert.equal(requests,0);assert.equal(input.value,'Draft for B');context.navigator.onLine=true;
  console.log('PASS per-account/per-chat drafts, non-destructive notices and offline sends blocked without losing draft.');
  const button={textContent:'Sign in',dataset:{},disabled:false};elements.set('#liveAuthForm',{querySelectorAll:()=>[button]});
  s.user=null;s.profile=null;s.authMode='login';context.fetch=async()=>result({message:'Invalid login credentials'},400);
  await t.submitAuth({email:{value:'example@example.com'},password:{value:'test-password'}});
  assert.equal(s.busy,false);assert.equal(button.disabled,false);assert.equal(button.textContent,'Sign in');assert.equal(alert.textContent,'Invalid login credentials');
  const authAlert={textContent:'',hidden:true,scrollIntoView(){this.scrolled=true},focus(){this.focused=true}};elements.set('#liveAuthNotice',authAlert);
  context.fetch=async()=>result({error_code:'invalid_credentials',msg:'Invalid login credentials'},400);
  await t.submitAuth({email:{value:'example@example.com'},password:{value:'test-password'}});
  assert.match(authAlert.textContent,/Forgot password/);assert.equal(authAlert.hidden,false);assert.equal(authAlert.scrolled,true);assert.equal(authAlert.focused,true);assert.equal(alert.hidden,true);elements.delete('#liveAuthNotice');
  s.user={id:'u'};s.profile={id:'u'};elements.set('#liveProfileForm',{querySelectorAll:()=>[button]});
  const profileForm={data:{name:'Test',age:'25',gender:'Woman',city:'Imphal',bio:'Keep this text',goal:'Friends first',interest:[],prompt_question:'',prompt_answer:''}};
  context.fetch=async()=>result({message:'Temporary save failure'},503);
  await t.submitProfile(profileForm);assert.equal(button.disabled,false);assert.equal(profileForm.data.bio,'Keep this text');assert.equal(alert.textContent,'Temporary save failure');
  console.log('PASS failed login and profile save restore submit controls and retain entered fields.');
  let releases=[];context.fetch=()=>new Promise(r=>releases.push(r));
  s.unread={existing:2};const unread=t.loadUnread();s.user=null;releases.forEach(r=>r(result([])));await unread;assert.equal(s.unread.existing,2);
  s.user={id:'u'};const summaries=t.loadChatSummaries();s.user=null;releases.at(-1)(result([{connection_id:'secret'}]));await summaries;assert.equal(s.latestMessages.secret,undefined);
  console.log('PASS delayed inbox responses ignored after logout.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
