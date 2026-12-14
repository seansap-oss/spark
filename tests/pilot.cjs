// Run with jsdom 26 available on NODE_PATH.
const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const {window:w}=new JSDOM(fs.readFileSync('pilot.html','utf8'),{url:'https://example.test/',runScripts:'outside-only'});
const $=s=>w.document.querySelector(s);
const wait=()=>new Promise(r=>setTimeout(r,20));
const calls=[];
w.matchMedia=()=>({matches:false});
w.AbortSignal=AbortSignal;
w.SPARK_CONFIG={url:'https://example.test',publishableKey:'fake'};
w.confirm=()=>true;
w.fetch=async(url,r)=>{
 const {op,args}=JSON.parse(r.body);calls.push([op,args]);
 return {ok:true,json:async()=>url.endsWith('control')?op==='copy'?{}:{mode:'open',copy:{},seats:[{handle:'vibe01',id:'one',enabled:true}]}:op==='login'?{token:'test'}:{me:'one',sharing:false,people:[{name:'vibe01',id:'one'},{name:'vibe02',id:'two'}],posts:[{sender:'two',body:'<img src=x>',sent:0}]}};
};
(async()=>{
w.eval(fs.readFileSync('pilot.js','utf8'));
$('#login input').value='vibe01';$('#login [type=password]').value='test';$('#login button').click();await wait();
assert.equal($('#contacts').children.length,2);
$('#contacts button:last-child').click();await wait();
assert.equal($('nav strong').textContent,'vibe02');assert.equal($('article img'),null);
$('#send input').value='Hi';$('#send button').click();await wait();
assert.equal(calls.at(-1)[1].peer,'two');assert.equal(calls.at(-1)[0],'send');
$('#back').click();await wait();$('#contacts button').click();await wait();assert.equal(calls.at(-1)[1].peer,null);
$('#theme').click();assert.equal(w.localStorage.pilotTheme,'dark');
$('main').innerHTML='<div id="pilotPanel"></div>';
w.eval(fs.readFileSync('console.js','utf8'));
await w.vibeTools.panel('pilot');
$('article button').click();assert.equal($('form input').value,'vibe01');
$('form button').click();await wait();assert.equal(calls.at(-1)[0],'save');assert.equal(calls.at(-1)[1].id,'one');
await w.vibeTools.panel('editor');$('textarea').value='New title';$('form button').click();await wait();
assert.equal(calls.at(-1)[1].headline,'New title');
console.log('PASS pilot inbox, private and group routing, escaping, theme, owner edit and publish with mock RPC');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
