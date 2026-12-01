const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('live.js', 'utf8');
const store = new Map();
const context = vm.createContext({
  navigator: {onLine:true},
  window: {addEventListener(){}, SPARK_CONFIG: {url: 'https://test.invalid', publishableKey: 'test'}},
  document: {hidden: true, querySelector: () => null, getElementById:()=>null, addEventListener() {}},
  setInterval() {},
  localStorage: {setItem: (key,value) => store.set(key,value), removeItem: key => store.delete(key)},
  crypto: require('node:crypto').webcrypto,
  URL, URLSearchParams, Date, console
});
vm.runInContext(source.replace('  window.sparkLive=', '  globalThis.test={state,renewSession,loadMessages,sendMessage};\n  window.sparkLive='),context);
const {state,renewSession,loadMessages,sendMessage}=context.test;
const result = (data, status=200) => ({
  ok:status<400,status,json:async()=>data,text:async()=>JSON.stringify(data)
});
const tick = () => new Promise(resolve=>setImmediate(resolve));
async function checkWorker() {
  const scope = 'http://localhost:5173/';
  const listeners = {};
  const removed = [];
  const stored = new Map();
  const cache = {
    addAll: async paths => paths.forEach(path=>stored.set(new URL(path,scope).href,new Response(path))),
    match: async key => stored.get(key),
    put: async (key,value) => stored.set(key,value)
  };
  const worker = {
    self: {registration:{scope},location:{origin:new URL(scope).origin},
      addEventListener:(event,handler)=>listeners[event]=handler,skipWaiting(){},clients:{claim(){}}},
    caches: {open:async()=>cache,keys:async()=>['vibely-v0.23.0','vibely-v0.34.0','unrelated'],delete:async key=>removed.push(key)},
    URL,Response,fetch:async()=>{throw Error('offline')}
  };
  vm.runInNewContext(fs.readFileSync('sw.js','utf8'),worker);
  const run = (event,extra={}) => new Promise(resolve=>listeners[event]({...extra,waitUntil:resolve,respondWith:resolve}));
  await run('install');
  await run('activate');
  assert.deepEqual(removed,['vibely-v0.23.0']);
  const script = scope+'live.js?v=0.34.0';
  assert.equal(await (await run('fetch',{request:{method:'GET',url:script}})).text(),'./live.js?v=0.34.0');
  assert.equal(await (await run('fetch',{request:{method:'GET',url:scope+'index.html',mode:'navigate'}})).text(),'./');
  let intercepted=false;
  listeners.fetch({request:{method:'GET',url:scope+'missing.js'},respondWith:()=>intercepted=true});
  assert.equal(intercepted,false);
  console.log('PASS versioned offline assets, index fallback, unrelated caches and requests left alone.');
}
async function main() {
  state.session={refresh_token:'old'};
  let count=0, release;
  context.fetch=()=>{count++;return new Promise(resolve=>{release=resolve})};
  const a=renewSession(), b=renewSession();
  assert.equal(count,1);
  release(result({refresh_token:'new',expires_in:3600}));
  await Promise.all([a,b]);
  assert.equal(state.session.refresh_token,'new');

  state.user={id:'member'};
  state.profile={id:'member'};
  state.view='chats';
  state.connections=['a','b'].map(id=>({id,status:'accepted'}));
  state.activeChat='a';
  let releaseA;
  const msg=id=>({id,sender_id:'other',created_at:id==='old'?'2026-11-01':'2026-11-02'});
  context.fetch=async url=>{
    if(!url.includes('/spark_messages?'))return result([]);
    assert.match(url,/order=created_at.desc,id.desc&limit=200/);
    if(url.includes('connection_id=eq.a'))return new Promise(resolve=>{releaseA=resolve});
    return result([msg('new'),msg('old')]);
  };
  const old=loadMessages();
  await tick();
  state.activeChat='b';
  await loadMessages();
  releaseA(result([msg('from-other-chat')]));
  await old;
  assert.equal(JSON.stringify(state.messages.map(m=>m.id)),'["old","new"]');

  const calls=[];
  state.pendingAttachment={connectionId:'b',ext:'webp',kind:'image',mime:'image/webp',blob:'test'};
  context.fetch=async (url,opts)=>{
    calls.push([url,opts.method]);
    return opts.method==='POST'?result(null,201):result({message:'Temporarily unavailable'},503);
  };
  const input={value:'hello'}, button={isConnected:true};
  await sendMessage({isConnected:true,querySelector:selector=>selector.startsWith('input')?input:button});
  assert.equal(calls.filter(([url,method])=>url.endsWith('/spark_messages')&&method==='POST').length,1);
  assert.equal(calls.some(([,method])=>method==='DELETE'),false);
  assert.equal(input.value,'');
  assert.equal(button.disabled,false);
  console.log('PASS shared refresh, latest-first API with chronological display, conversation switch race, attachment retained after send.');
  await checkWorker();
}
main().catch(error=>{console.error(error);process.exitCode=1});
