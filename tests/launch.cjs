const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const storage=new Map();
const context=vm.createContext({window:{SPARK_CONFIG:{url:'https://test.invalid',publishableKey:'test'},addEventListener(){}},document:{querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}},navigator:{onLine:true},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},setInterval(){},URL,URLSearchParams,Date,console});

const writes=[],host={isConnected:true},root={};
context.document.querySelector=s=>s==='#viewRoot'?root:s==='#launchOffers'?host:null;
context.mockApi=async(path,method,body)=>{
 if(method==='POST')writes.push(body);
 return path.includes('launch_claims?')?writes.map(w=>({...w,claimed_at:new Date().toISOString()})):[];
};
const source=fs.readFileSync('live.js','utf8').replace('  window.sparkLive=',"  api=globalThis.mockApi;askText=async()=>globalThis.code;askConfirm=async()=>true;notify=()=>{};globalThis.ui={state,launchAction,launchScreen,assistBox};window.sparkLive=");
vm.runInContext(source,context);
const {state,launchAction,launchScreen,assistBox}=context.ui;
state.user={id:'me'};state.profile={city:'Imphal'};
(async()=>{
 await launchScreen();
 assert.match(host.innerHTML,/Start boost/);
 context.code='wrong';await launchAction('launch-code');assert.equal(writes.length,0);
 context.code='early';await launchAction('launch-code');assert.match(host.innerHTML,/EARLY saved/);
 await launchAction('launch-boost');assert.match(host.innerHTML,/Active until/);
 assert.deepEqual(writes.map(x=>x.item),['EARLY','Spotlight']);
 await launchAction('launch-ask','stale');assert.equal(writes.length,2);
 state.assists=[{connection_id:'a',reply:'<tag>'}];
 assert.match(assistBox({id:'a'},false),/&lt;tag&gt;/);
 assert.equal(assistBox({id:'b'},false),'');
 console.log('PASS launch coupon, boost, stale assist guard and escaped team notes');
})().catch(e=>{console.error(e);process.exitCode=1});
