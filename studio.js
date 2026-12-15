window.studio=(()=>{
const people=[
['Mira',27,'Imphal','A garden walk and a cup of chai. What’s your Sunday ritual?'],
['Kabir',30,'Delhi','I’m hunting for the best cold brew in town.'],
['Leela',35,'Goa','Beach mornings, jazz records and a sketchbook.'],
['Riya',21,'Pune','Street photography and a weakness for old cinemas.'],
['Anita',40,'Guwahati','Tell me about a recipe that reminds you of home.'],
['Aren',24,'Kohima','Making a playlist for my next road trip. Any requests?'],
['Dev',54,'Jaipur','My balcony garden is taking over. Happy to swap tips!'],
['Jade',46,'London','I travel for murals and live music.'],
['Arun',38,'Shillong','I know a great trail. What’s your favourite view?'],
['Thoibi',26,'Imphal','I spend Sunday mornings at Ima Market. What would you bring home?'],
['Karthik',32,'Chennai','Filter coffee by the sea. What’s your morning ritual?'],
['Zuri',29,'Nairobi','I’m learning to DJ. What song always gets you dancing?'],
['Tashi',24,'Gangtok','Sunrise runs are better with a friend. Hills or flat roads?'],
['Rumi',41,'Jorhat','My family grows tea. How do you brew yours?'],
['Caio',37,'Rio de Janeiro','One more swim before sunset. What’s your favourite beach?'],
['Yui',30,'Osaka','Testing a new milk bread recipe. Sweet or savoury?'],
['Jas',46,'Amritsar','I collect old records. Which album takes you home?'],
['Noor',34,'Amman','My first pottery mug leans left. What have you made lately?'],
['Finn',48,'Dublin','Always reading two books at once. Recommend a third?'],
['Diya',23,'Lucknow','I sketch old buildings. Show me your favourite street.'],
['Ato',36,'Kohima','Acoustic evenings on the balcony. What should I play next?']
];
const prompts=['What made you smile today?','Which local story deserves more attention?','What movie would you watch twice?','Which track is on repeat?','Where do you take friends for lunch?','What would you do with a free Saturday?','Which Northeast festival do you love?','What makes a great friend?','What are you learning this year?','What keeps you up late?'];
const signs=['☀','◉','▶','♫','♨','✦','⛰','♡','↗','☾'];
let user,topics,dialog,offset=0,choice='Everyone';
const safe=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const face=i=>i>=9?`<i class="face global-face" style="background-position:${(i-9)%4*100/3}% ${Math.floor((i-9)/4)*50}%"></i>`:`<i class="face" style="background-position:${i%3*50}% ${Math.floor(i/3)*50}%"></i>`;
const btn=(key,label)=>`<button type="button" data-tour="${key}">${label}</button>`;

function worldGrid(){
 const ids=people.map((_,i)=>i).filter(i=>i>=9&&(choice==='Everyone'||(i%2?'Women':'Men')===choice));
 const begin=Math.floor(Date.now()/900000)%ids.length;
 return `<section class="world-section"><h2>Browse the world</h2><p>12 fictional profiles · Tap a photo to practise a hello.</p><div class="world-grid">${ids.slice(begin).concat(ids.slice(0,begin)).map(i=>btn('p'+i,face(i)+`<span><strong>${people[i][0]}, ${people[i][1]}</strong>${people[i][2]}</span>`)).join('')}</div></section>`
}
function globe(){
 const map=window.vibelyLanding?.markup?.match(/<svg class="atlas"[\s\S]*?<\/svg>/)?.[0]||'';
 return `<div class="world-banner">${map}<small>FREE AT LAUNCH　✦　18+</small><h1>Chat around<br>the <em>world.</em></h1><p>From a gig in Kohima to a café in Rio, see where a hello takes you.</p><i aria-hidden="true">•••</i></div>`
}
function stories(member){
 return `<div class="world-stories"><article><small>✦　VIBE VERIFIED · COMING SOON</small><h2>Put a face to the hello.</h2><p>AI portraits can look convincing. We’re planning checks with Vibely Support so you can see who’s completed a review. A badge can help break the ice. Take your time getting to know each other.</p>
 ${member?'<button data-live="launch-interest" data-id="Verification">Register for verification ↗</button>':btn('signup','Join free ↗')}</article>
 <article><small>◎　GROUP CHATS</small><h2>What’s playing in your city?</h2><p>Swap a song in On Repeat, plan a weekend with Northeast Connect or suggest a topic to Vibely Support.</p>
 ${member?'<button data-view="groups">Join a group chat ↗</button> <button data-live="community-topic">Suggest a topic</button>':btn('login','Sign in for groups ↗')}</article></div>`
}
function cards(){
 const all=people.map((_,i)=>i).filter(i=>choice==='Everyone'||(([0,2,3,4,7].includes(i)||i>=9&&i%2)?'Women':'Men')===choice);
 return `<div class="try-tabs">${['Everyone','Women','Men'].map(v=>btn(v,v===choice?'✓ '+v:v)).join('')}</div><div class="try-grid">${[0,1,2].map(j=>{
 const i=all[((offset+j)%all.length+all.length)%all.length],[name,age,city]=people[i];
 return btn('p'+i,face(i)+`<span><b>${name}, ${age}</b>${city}</span>`)
 }).join('')}</div><div class="try-foot">${btn('prev','← Back')}<small>Fictional profiles</small>${btn('next','More →')}</div>`
}
let swipe;
document.addEventListener('pointerdown',e=>{
 const grid=e.target.closest('#deck .try-grid');
 if(grid&&e.isPrimary&&e.button===0)swipe={grid,id:e.pointerId,x:e.clientX,y:e.clientY}
});
document.addEventListener('pointermove',e=>{
 if(swipe?.id===e.pointerId)swipe.grid.style.translate=Math.max(-70,Math.min(70,(e.clientX-swipe.x)*.5))+'px'
});
function finishSwipe(e){
 if(!swipe||swipe.id!==e.pointerId)return;
 const {grid,x,y}=swipe;swipe=null;grid.style.translate='';
 const dx=e.clientX-x;
 if(grid.isConnected&&e.type==='pointerup'&&Math.abs(dx)>36&&Math.abs(dx)>Math.abs(e.clientY-y))show(dx<0?'next':'prev')
}
document.addEventListener('pointerup',finishSwipe);
document.addEventListener('pointercancel',finishSwipe);
function tour(){
 return `<section class="try"><div class="try-head"><b>Explore example profiles</b>${btn('tips','How to join')}</div><div id="deck">${cards()}</div></section>`
}
function landing(){
 return `<div class="world-public">${globe()}<div class="world-links">${btn("signup","Join free ↗")} ${btn("login","Sign in")}</div>${tour()}${stories(false)}<div id="worldSamples">${worldGrid()}</div><button data-tour="signup">Create your profile ↗</button></div>`
}
function rooms(offline=true){
 return `<div class="try"><b>Practice rooms</b><p>${offline?'Shared rooms are unavailable.':''} Try a conversation here. Only you can see your replies on this device.</p><div class="try-rooms">${topics.map((t,i)=>btn('r'+i,`<i>${signs[i]}</i><span><b>${t}</b>${prompts[i]}</span>›`)).join('')}</div>${offline?'<button data-view="groups">Retry live groups</button>':''}</div>`
}
const get=()=>{try{return JSON.parse(localStorage.getItem('practice-'+user)||'{}')}catch{return {}}};
function examples(chat=false){
 const liked=get().likes||[];
 return `<section class="try"><b>${chat?'Practice chats':'Example likes'}</b><p>${chat?'Try a private conversation with a fictional profile.':'Like an example back to practise matching. Saved on this device.'}</p>${[...new Set([...liked,0,1])].map(i=>btn((chat?'c':'p')+i,face(i)+`<span><b>${people[i][0]}, ${people[i][1]}</b>${chat?'Open practice chat':liked.includes(i)?'Liked · Try chat':'Like back'}</span>›`)).join('')}</section>`
}
function show(key){
 const i=Number(key.slice(1)),person=people[i],room=key.startsWith('r'),data=get();
 if(key==='next'||key==='prev'||['Everyone','Women','Men'].includes(key)){
  if(key==='next')offset++;else if(key==='prev')offset--;else {choice=key;offset=0;try{localStorage.setItem('example-filter-'+user,key)}catch{}}
  document.querySelector('#deck').innerHTML=cards();const grid=document.querySelector('#worldSamples');if(grid)grid.innerHTML=worldGrid();return
 }
 if(key==='signup'||key==='login'){
  dialog?.close();document.querySelector('[data-entry="'+key+'"]').click();return
 }
 if(!dialog){dialog=document.createElement('dialog');dialog.className='try walkthrough';document.body.append(dialog)}
 if(key.startsWith('l')){
  data.likes=[...new Set([i,...(data.likes||[])])];
  localStorage.setItem('practice-'+user,JSON.stringify(data));key='c'+i
 }
 let body;
 if(key==='tips')body=`<h2>Make it easy to say hello</h2><p>1. Join free with your email and confirm it.</p><p>2. Pick a bright photo in soft daylight. Face the window and keep the background simple.</p><p>3. Add a topic and a specific question. Try “Which café has the best chai in Imphal?”</p><p>4. Like each other to unlock private chat.</p>${user?'<button data-view="profile">My profile</button>':btn('signup','Create my profile')}`;
 else if(key.startsWith('p'))body=`<div class="try-photo">${face(i)}</div><h2>${person[0]}, ${person[1]} · ${person[2]}</h2><p>${person[3]}</p>${btn('l'+i,data.likes?.includes(i)?'♥ Liked · Chat':'♡ Like back')} ${btn('c'+i,'Say hello')} ${btn('tips','Profile tips')}`;
 else {
 const sender=room?i%9:i;
 body=`<h2>${room?topics[i]:person[0]}</h2><small>Practice only · Replies stay on this device</small><div class="try-log">${face(sender)}<b>${people[sender][0]}</b><p>${room?prompts[i]:person[3]}</p>${(data[key]||[]).map(m=>`<p class="mine">${safe(m)}</p>`).join('')}</div><form><input required maxlength="500" aria-label="Practice reply" placeholder="Write a reply"><button>Send</button></form>${btn('clear'+key,'Clear conversation')}`
 }
 dialog.innerHTML=`<div class="try-head"><b>FICTIONAL EXAMPLE</b>${btn('exit','Close ×')}</div>${body}`;
 dialog.classList.toggle('conversation',!!dialog.querySelector('.try-log'));if(!dialog.open)dialog.showModal();
 const form=dialog.querySelector('form');
 if(form){
 const log=dialog.querySelector('.try-log');log.scrollTop=log.scrollHeight;
 form.onsubmit=e=>{e.preventDefault();const value=form.elements[0].value.trim();if(!value)return;data[key]=[...(data[key]||[]),value].slice(-40);localStorage.setItem('practice-'+user,JSON.stringify(data));show(key);dialog.querySelector('input').focus()}
 }
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-view]'))dialog?.close();
 const key=e.target.closest('[data-tour]')?.dataset.tour;if(!key)return;
 if(key==='exit')return dialog.close();
 try{
 if(key.startsWith('clear')){const d=get();delete d[key.slice(5)];localStorage.setItem('practice-'+user,JSON.stringify(d));return show(key.slice(5))}
 show(key)
 }catch{if(dialog)dialog.textContent='Practice storage unavailable. Enable browser storage and retry.'}
},true);
return {globe,stories,worldGrid,starter:i=>i>=0?signs[i]+"  "+prompts[i]:"",tour,landing,rooms,examples,init(id,t){if(user!==id)dialog?.close();user=id;topics=t;try{choice=localStorage.getItem('example-filter-'+id)||'Everyone'}catch{}}}
})();
