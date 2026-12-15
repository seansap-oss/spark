// Run with jsdom 26 available on NODE_PATH.
const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('pilot.html','utf8');
const {window:w}=new JSDOM(html,{url:'https://spark-plum-beta.vercel.app/pilot.html',runScripts:'outside-only',pretendToBeVisual:true});
const $=s=>w.document.querySelector(s);
w.matchMedia=()=>({matches:false});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
w.AbortSignal=AbortSignal;w.confirm=()=>true;
const calls=[];
const member={id:'a',name:'Tester A',age:28,gender:'Woman',city:'Imphal',bio:'Hello',goal:'Friends first',interests:[],created_at:new Date().toISOString()};
w.fetch=async(url,r={})=>{
 const table=new URL(url).pathname.split('/').pop(),body=JSON.parse(r.body||'{}');calls.push(table);
 let v=[];
 if(table==='beta_session')v={id:'a',email:'tester'};
 if(table==='beta_profiles')v=[member,{...member,id:'b',name:'Tester B'},{...member,id:'c',name:'Tester C'}];
 if(table==='beta_connections')v=[{id:'match',requester_id:'a',recipient_id:'b',status:'accepted',created_at:member.created_at}];
 if(table==='beta_rooms')v=[{id:'room',title:'Movie Night',region:''}];
 if(table==='vibe_control')v={};
 if(table.startsWith('beta_'))assert.equal(r.headers['x-pilot'],'isolated');
 if(table.startsWith('spark_'))assert.equal(table,'spark_offer_ticker');
 return new Response(JSON.stringify(v))
};
const pause=()=>new Promise(r=>setTimeout(r,100));
(async()=>{
 for(const s of w.document.querySelectorAll('script[src]'))w.eval(fs.readFileSync(s.getAttribute('src').split('?')[0],'utf8'));
 await w.sparkLive.start();
 assert($('#testerLogin'));
 w.localStorage.setItem('spark-live-session','unrelated');
 w.localStorage.pilotSession='isolated';
 w.eval(fs.readFileSync('pilot.js','utf8'));
 await w.sparkLive.start();await pause();
 assert($('.meet-card'),$('#viewRoot').textContent.slice(0,200));
 for(const [page,target] of Object.entries({likes:'#wingRequests',groups:'#rooms',chats:'.live-header',profile:'#profileTitle',premium:'#launchOffers'})){
 const btn=$('[data-view="'+page+'"]');assert(btn,page);btn.click();await pause();assert($(target),page+' '+$('#viewRoot').textContent.slice(0,120));
 if(page==='groups'){
  assert($(target).textContent.includes('Movie Night'));
  $('[data-room="room"]').click();await pause();
  assert($('#posts'));assert($('.room-compose input'));
  assert.equal(w.vibelyBack(),'handled');await pause();assert($('#roomList'));
 }
 if(page==='chats'){
  assert(!$('.live-chat-room'));
  $('[data-live="select-chat"]').click();await pause();
  assert($('.thread-back'),$('#viewRoot').textContent.slice(0,300));
  assert.equal(w.vibelyBack(),'handled');await pause();
  assert($('.live-chat-inbox'));assert(!$('.live-chat-room'));
  assert.equal(w.vibelyBack(),'handled');assert($('#exitHint'));
  assert.equal(w.vibelyBack(),'exit');
 }
 if(page==='profile')assert($('[data-live="launch-boost"]'));
 if(page==='premium')assert($(target).textContent.includes('Spotlight'));
 }
 assert.equal(w.localStorage.getItem('spark-live-session'),'unrelated');
 const panel=w.document.createElement('div');panel.innerHTML='<h3>Tester access</h3>';w.document.body.append(panel);
 w.eval(fs.readFileSync('pilot-owner.js','utf8'));
 const actions=[];
 await w.managePilot(panel,async(name,body)=>{actions.push(body);return {profiles:[member],assists:[{id:'intro',from:'a',to:'b',pitch:'Music'}],rooms:[]}});
 panel.querySelector('textarea').value='Both of you love jazz.';
 panel.querySelector('form button').click();await pause();assert.equal(actions.at(-1).op,'reply');
 panel.querySelectorAll('form')[1].querySelector('button').click();await pause();assert.equal(actions.at(-1).op,'grant');
  console.log('PASS shared pilot login, Discover, Likes, Wingman, Groups, Chats, Profile and Boost with simulated members')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
