/* Spark's authenticated experience. No backend secret is shipped to the browser. */
(() => {
  const cfg = window.SPARK_CONFIG;
  if (!cfg?.url || !cfg?.publishableKey) return;
  const $ = (selector) => document.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const state = {view:'discover', authMode:'login', pendingEmail:'', resendAvailableAt:0, session:null, user:null, profile:null, profiles:[], discoveryWeights:{}, connections:[], passes:[], chatHistory:[], historyTab:'timeline', links:[], photos:[], blocks:[], galleryIndex:{}, isModerator:false, suspensions:[], reports:[], preferences:null, pausedIds:[], photoUrls:{}, photoLoading:new Set(), photoFailed:new Set(), messages:[], reactions:[], chatPrefs:[], chatSearch:'', unread:{}, latestMessages:{}, activeChat:null, selected:0, busy:false, sendingIntro:false, sendingMessage:false, activityPrivacy:null, privateEntitlement:null, pendingAttachment:null, mediaUrls:{}, mediaLoading:new Set(), recorder:null, recordingStream:null, recordChunks:[], recordStarted:0, notice:'', timer:null};
  const drafts = new Map(); // Tab-memory only; never persist private drafts on disk.
  let messageConnection = null, hasOlderMessages = false, olderInFlight = null;
  let editingProfile = false;
  let syncFailed = false;
  const platforms=['Instagram','Facebook','YouTube','Snapchat','TikTok','Threads','X','Other'];
  const hosts={Instagram:['instagram.com','www.instagram.com'],Facebook:['facebook.com','www.facebook.com','m.facebook.com','fb.com','www.fb.com'],YouTube:['youtube.com','www.youtube.com','m.youtube.com','youtu.be'],Snapchat:['snapchat.com','www.snapchat.com'],TikTok:['tiktok.com','www.tiktok.com','m.tiktok.com'],Threads:['threads.net','www.threads.net'],X:['x.com','www.x.com','twitter.com','www.twitter.com']};
  const visibilityLabels={hidden:'Hidden',matches:'Matches only',members:'All signed-in members'};
  const interestOptions=['Music','Travel','Food','Books','Films','Fitness','Art','Gaming','Nature','Pets','Dancing','Coffee'];
  const promptOptions=['A perfect weekend looks like…','The quickest way to make me laugh…','A small thing I love…','Let’s talk about…'];
  function personalityHtml(p){const interests=Array.isArray(p.interests)?p.interests.filter(v=>interestOptions.includes(v)):[];return `${interests.length?`<div class="live-interest-tags" aria-label="Interests">${interests.map(v=>`<span>${esc(v)}</span>`).join('')}</div>`:''}${p.prompt_question&&p.prompt_answer?`<div class="live-prompt"><strong>${esc(p.prompt_question)}</strong><p>${esc(p.prompt_answer)}</p></div>`:''}`}

  function validatedSocialUrl(platform,raw){let url;try{url=new URL(String(raw).trim())}catch{throw new Error('Enter a complete HTTPS profile link.')}if(url.protocol!=='https:'||url.username||url.password||url.port||!(/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(url.hostname)))throw new Error('Use a valid HTTPS profile link without a login or port.');if(hosts[platform]&&!hosts[platform].includes(url.hostname.toLowerCase()))throw new Error(`Use a ${platform} profile link for ${platform}.`);return url.href}
  function socialLinksFor(owner){return state.links.filter(link=>link.owner_id===owner)}
  function socialLinksHtml(owner){const links=socialLinksFor(owner).filter(link=>owner!==state.user.id||link.visibility!=='hidden');return links.length?`<div class="live-social-links" aria-label="Social profiles">${links.map(link=>`<a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer" title="Opens ${esc(link.platform)} outside Vibely"><span>${esc(link.platform)}</span><small>↗</small></a>`).join('')}</div><p class="live-social-disclaimer">Social links are added by members and are not identity verified.</p>`:''}
  const photoKey = p => p?.photo_path ? `${p.id}:${p.photo_path}` : null;
  const storagePath = path => path.split('/').map(encodeURIComponent).join('/');
  async function storageRequest(path,method='GET',body=null,contentType=null){
    if(window.pilot)return window.pilot.storage(path,method,body,contentType);
    if(state.session && Date.now()>((state.session.expires_at||0)-60)*1000)await renewSession();
    const response=await fetch(`${cfg.url}/storage/v1/object/${path}`,{method,headers:{apikey:cfg.publishableKey,Authorization:`Bearer ${state.session.access_token}`,...(contentType?{'Content-Type':contentType}:{})},body});
    if(!response.ok){let data;try{data=await response.json()}catch{}throw Error(data?.message||data?.error||`Media request failed (${response.status})`)}
    return response;
  }
  function forgetPhoto(p){const key=photoKey(p);if(key&&state.photoUrls[key]){URL.revokeObjectURL(state.photoUrls[key]);delete state.photoUrls[key]}if(key)state.photoFailed.delete(key)}
  function ensurePhoto(p){const key=photoKey(p);if(!key||state.photoUrls[key]||state.photoLoading.has(key)||state.photoFailed.has(key)||!state.session)return;
    const userId=state.user.id;state.photoLoading.add(key);storageRequest(`authenticated/spark-profile-photos/${storagePath(p.photo_path)}`).then(r=>r.blob()).then(blob=>{if(state.user?.id!==userId)return;state.photoUrls[key]=URL.createObjectURL(blob);if(state.user&&state.profile){document.querySelectorAll('[data-photo-key]').forEach(el=>{if(el.dataset.photoKey===key)el.outerHTML=photoMarkup(p)});document.querySelectorAll('[data-photo-thumb]').forEach(el=>{if(el.dataset.photoThumb===key)el.innerHTML=`<img src="${esc(state.photoUrls[key])}" alt="">`})}}).catch(()=>state.photoFailed.add(key)).finally(()=>state.photoLoading.delete(key));
  }
  function photoMarkup(p){const key=photoKey(p);if(key&&!state.photoUrls[key])ensurePhoto(p);return key&&state.photoUrls[key]?`<img class="live-photo" src="${esc(state.photoUrls[key])}" alt="Profile photo of ${esc(p.name)}">`:`<span class="live-initial" data-photo-key="${esc(key||'')}">${esc(p.name.slice(0,1).toUpperCase())}</span>`}
  async function photoBlob(file){
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>12*1024*1024)throw Error('Choose a non-empty JPG, PNG, or WebP image no larger than 12 MB.');
    let image;
    try{image=await createImageBitmap(file)}catch{throw Error('This image could not be opened. Try another JPG, PNG, or WebP photo.')}
    try{
      if(!image.width||!image.height)throw Error('This image has invalid dimensions. Please choose another photo.');
      const scale=Math.min(1,1600/Math.max(image.width,image.height));
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
      const context=canvas.getContext('2d');if(!context)throw Error('Your browser could not prepare this photo. Try another browser.');
      context.drawImage(image,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82));
      if(!blob||blob.type!=='image/webp')throw Error('Your browser cannot prepare WebP photos. Try another browser.');
      if(blob.size>5*1024*1024)throw Error('This photo could not be compressed under 5 MB. Try a smaller image.');return blob;
    }finally{image.close?.()}
  }
  function galleryFor(owner){return state.photos.filter(photo=>photo.owner_id===owner).sort((a,b)=>a.slot-b.slot)}
  function chosenPhoto(p){const gallery=galleryFor(p.id);return gallery.find(photo=>photo.id===state.galleryIndex[p.id])?.path||p.photo_path||gallery[0]?.path||null}
  function galleryThumbsHtml(p){const gallery=galleryFor(p.id);if(gallery.length<2)return '';const selected=chosenPhoto(p);return `<div class="live-gallery-thumbs" aria-label="Photos of ${esc(p.name)}">${gallery.map((photo,i)=>{const key=photoKey({id:p.id,photo_path:photo.path});if(!state.photoUrls[key])ensurePhoto({...p,photo_path:photo.path});return `<button type="button" data-live="view-photo" data-id="${esc(photo.id)}" class="${photo.path===selected?'active':''}" aria-label="View photo ${i+1}"><span data-photo-thumb="${esc(key)}">${state.photoUrls[key]?`<img src="${esc(state.photoUrls[key])}" alt="">`:i+1}</span></button>`}).join('')}</div>`}
  function photoGalleryHtml(p){const gallery=galleryFor(p.id);return `<section class="live-photo-editor"><span class="live-kicker">YOUR FIRST IMPRESSION</span><h2>Your photos <small>${gallery.length}/4</small></h2><p>Choose a cover photo and add up to four. Signed-in members can see your gallery unless you block them.</p><div class="live-gallery-grid">${gallery.map((photo,i)=>`<div class="live-gallery-tile"><div class="live-gallery-photo">${photoMarkup({...p,photo_path:photo.path})}</div><strong>${photo.path===p.photo_path?'Cover photo':`Photo ${i+1}`}</strong><div class="live-row">${photo.path===p.photo_path?'':`<button class="live-outline" data-live="cover-photo" data-id="${esc(photo.id)}">Make cover</button>`}<button class="live-outline" data-live="remove-photo" data-id="${esc(photo.id)}">Remove</button></div></div>`).join('')||'<p class="live-muted">Add your first photo to show more of yourself.</p>'}</div>${gallery.length<4?`<form id="livePhotoForm"><label for="livePhotoFile">Choose JPG, PNG or WebP</label><input id="livePhotoFile" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required><button class="live-primary" type="submit" ${state.busy?'disabled':''}>${state.busy?'Saving…':'Add photo →'}</button></form>`:''}<small>Photos are resized to WebP before upload. Only add photos you have permission to use.</small></section>`}
  const saveSession = value => { state.session=value; if(window.pilot)return; if(value) localStorage.setItem('spark-live-session',JSON.stringify(value)); else localStorage.removeItem('spark-live-session'); };
  let refreshInFlight = null;
  let chatRequest = 0;
  let chatPollInFlight = false;
  let lastRenderedMessages = new WeakMap();
  function notify(message){
    state.notice=message;
    const alert=$('#liveNotice');
    const authAlert=$('#liveAuthNotice');if(authAlert){authAlert.textContent=message;authAlert.hidden=!message;if(message){authAlert.scrollIntoView?.({block:'center',behavior:'smooth'});authAlert.focus?.({preventScroll:true})}}if(alert){alert.textContent=authAlert?'':message;alert.hidden=!!authAlert||!message;if(message&&!authAlert)alert.scrollIntoView?.({block:'nearest',behavior:'smooth'})}
    else render();
  }
  function setBusyForm(formId,busy){
    const form=document.getElementById(formId);
    form?.querySelectorAll('button[type=submit]').forEach(button=>{
      if(busy){button.dataset.idleLabel=button.textContent;button.textContent='Please wait…'}
      else if(button.dataset.idleLabel)button.textContent=button.dataset.idleLabel;
      button.disabled=busy;
    });
  }
  const draftKey=id=>`${state.user?.id||''}:${id}`;
  function saveDraft(){
    const form=$('#liveMessageForm'),input=form?.querySelector('input[name=body]');
    if(!form||!input||!state.user)return;
    drafts.set(draftKey(form.dataset.connection),input.value);
  }
  function connectionStatus(){
    const el=$('#liveConnectionStatus');if(!el)return;
    const offline=navigator.onLine===false;
    el.hidden=!offline&&!syncFailed;
    el.textContent=offline?'You’re offline. Keep this tab open to keep your draft. Reconnect before sending.':syncFailed?'Updates are delayed. We’ll retry automatically; your draft stays in this tab.':'';
  }
  function mergeMessages(previous,incoming){
    const items=new Map(previous.map(m=>[m.id,m]));incoming.forEach(m=>items.set(m.id,m));
    return [...items.values()].sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))||String(a.id).localeCompare(String(b.id)));
  }
  function historyControl(){
    return hasOlderMessages?`<button class="live-outline live-load-history" data-live="older-messages" ${olderInFlight?'disabled':''}>${olderInFlight?'Loading…':'Load earlier messages'}</button>`:'';
  }
  async function loadOlderMessages(){
    if(olderInFlight||!hasOlderMessages||!state.messages.length)return;
    const id=state.activeChat,userId=state.user?.id,first=state.messages[0];
    const token={};olderInFlight=token;refreshMessageView();
    try{
      const cursor=`(created_at.lt.${first.created_at},and(created_at.eq.${first.created_at},id.lt.${first.id}))`;
      const rows=await api(`/rest/v1/spark_messages?select=id,connection_id,sender_id,body,attachment_path,attachment_kind,attachment_mime,created_at,read_at&connection_id=eq.${encodeURIComponent(id)}&or=${encodeURIComponent(cursor)}&order=created_at.desc,id.desc&limit=200`);
      if(olderInFlight!==token||state.user?.id!==userId||state.activeChat!==id||messageConnection!==id||state.view!=='chats')return;
      const box=$('#liveMessages'),height=box?.scrollHeight||0,top=box?.scrollTop||0;
      state.messages=mergeMessages(state.messages,rows);hasOlderMessages=rows.length===200;
      olderInFlight=null;refreshMessageView();
      if(box)box.scrollTop=top+box.scrollHeight-height;
    }catch(error){if(state.user?.id===userId&&state.activeChat===id)notify('Could not load earlier messages. Try again.');}
    finally{if(olderInFlight===token)olderInFlight=null;refreshMessageView()}
  }
  function askText(title,description,maxlength=300){return new Promise(resolve=>{const host=$('#modalRoot');host.innerHTML=`<div class="modal-backdrop"><form class="modal live-dialog" id="liveTextModal" role="dialog" aria-modal="true"><div class="modal-icon">✦</div><h2>${esc(title)}</h2><p class="modal-sub">${esc(description)}</p><label class="form-label" for="liveDialogText">Your note</label><textarea id="liveDialogText" class="form-control" maxlength="${maxlength}" rows="4" required></textarea><div class="live-row"><button class="live-primary" type="submit">Submit →</button><button class="live-outline" type="button" id="liveDialogCancel">Cancel</button></div></form></div>`;document.body.style.overflow='hidden';const finish=value=>{host.innerHTML='';document.body.style.overflow='';resolve(value)};host.querySelector('form').addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();finish($('#liveDialogText').value.trim())});$('#liveDialogCancel').addEventListener('click',()=>finish(null));$('#liveDialogText').focus()})}
  function askReport(name,message=null){return new Promise(resolve=>{const host=$('#modalRoot');host.innerHTML=`<div class="modal-backdrop"><form class="modal live-dialog" role="dialog" aria-modal="true"><div class="modal-icon">⚑</div><h2>Report ${esc(name)}</h2><p class="modal-sub">A moderator can review this report. If you feel unsafe, you can also block this member.</p>${message?`<blockquote class="live-report-preview">${esc(message.slice(0,300))}</blockquote>`:''}<label class="form-label" for="liveReportCategory">Reason</label><select class="form-control" id="liveReportCategory" required>${['Harassment','Scam or spam','Fake profile','Underage concern','Other'].map(v=>`<option>${esc(v)}</option>`).join('')}</select><label class="form-label" for="liveReportReason">What happened?</label><textarea class="form-control" id="liveReportReason" minlength="3" maxlength="500" rows="4" required></textarea><div class="live-row"><button class="live-primary" type="submit">Submit report →</button><button class="live-outline" type="button" id="liveReportCancel">Cancel</button></div></form></div>`;document.body.style.overflow='hidden';const finish=value=>{host.innerHTML='';document.body.style.overflow='';resolve(value)};host.querySelector('form').addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();const reason=$('#liveReportReason').value.trim();if(reason.length<3)return;finish({category:$('#liveReportCategory').value,reason})});$('#liveReportCancel').addEventListener('click',()=>finish(null));$('#liveReportReason').focus()})}
  function askConfirm(title,description,buttonLabel='Confirm'){return new Promise(resolve=>{const host=$('#modalRoot');host.innerHTML=`<div class="modal-backdrop"><div class="modal live-dialog" role="dialog" aria-modal="true"><div class="modal-icon">⊘</div><h2>${esc(title)}</h2><p class="modal-sub">${esc(description)}</p><div class="live-row"><button class="live-primary" id="liveConfirm">${esc(buttonLabel)}</button><button class="live-outline" id="liveCancel">Cancel</button></div></div></div>`;document.body.style.overflow='hidden';const finish=value=>{host.innerHTML='';document.body.style.overflow='';resolve(value)};$('#liveConfirm').addEventListener('click',()=>finish(true));$('#liveCancel').addEventListener('click',()=>finish(false));$('#liveCancel').focus()})}
  function askDelete(){return new Promise(resolve=>{const host=$('#modalRoot');host.innerHTML=`<div class="modal-backdrop"><form class="modal live-dialog" id="liveDeleteModal" role="dialog" aria-modal="true"><div class="modal-icon">⊘</div><h2>Delete your account?</h2><p class="modal-sub">This permanently removes your profile, photos, links, intros and messages. You cannot undo it.</p><label class="form-label" for="liveDeletePhrase">Type DELETE MY ACCOUNT to confirm</label><input class="form-control" id="liveDeletePhrase" required autocomplete="off"/><div class="live-row"><button class="live-danger" type="submit">Delete account permanently</button><button class="live-outline" type="button" id="liveDeleteCancel">Cancel</button></div></form></div>`;document.body.style.overflow='hidden';const finish=value=>{host.innerHTML='';document.body.style.overflow='';resolve(value)};host.querySelector('form').addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();if($('#liveDeletePhrase').value.trim()==='DELETE MY ACCOUNT')finish(true);else $('#liveDeletePhrase').setCustomValidity('Type DELETE MY ACCOUNT exactly.');});$('#liveDeletePhrase').addEventListener('input',e=>e.target.setCustomValidity(''));$('#liveDeleteCancel').addEventListener('click',()=>finish(false));$('#liveDeletePhrase').focus()})}
  async function deleteAccount(){if(!state.user||!state.session||!await askDelete())return;if(window.pilot)return window.pilot.remove();if(Date.now()>((state.session.expires_at||0)-60)*1000)await renewSession();const result=await fetch(`${cfg.url}/functions/v1/spark-delete-account`,{method:'POST',headers:{apikey:cfg.publishableKey,Authorization:`Bearer ${state.session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({confirmation:'DELETE MY ACCOUNT'})});let data;try{data=await result.json()}catch{}if(!result.ok||!data?.deleted)throw Error(data?.error||`Deletion failed (${result.status})`);drafts.clear();messageConnection=null;editingProfile=false;saveSession(null);state.user=null;state.profile=null;state.profiles=[];state.connections=[];state.passes=[];state.chatHistory=[];state.unread={};state.latestMessages={};state.messages=[];state.reactions=[];state.chatPrefs=[];state.chatSearch='';state.links=[];state.photos=[];state.blocks=[];state.reports=[];state.suspensions=[];state.preferences=null;state.activityPrivacy=null;state.privateEntitlement=null;state.pausedIds=[];state.isModerator=false;Object.values(state.photoUrls).forEach(url=>URL.revokeObjectURL(url));Object.values(state.mediaUrls).forEach(url=>URL.revokeObjectURL(url));state.mediaUrls={};clearAttachment();state.photoUrls={};state.photoFailed.clear();state.notice='Your account has been deleted.';render()}
  const headers = () => ({apikey:cfg.publishableKey,...(state.session?.access_token?{Authorization:`Bearer ${state.session.access_token}`}:{}),'Content-Type':'application/json'});
  async function renewSession(){
    const session = state.session;
    if(!session?.refresh_token)return;
    if(refreshInFlight?.session===session)return refreshInFlight.promise;
    const promise = (async()=>{
      const response=await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`,{
        method:'POST',
        headers:{apikey:cfg.publishableKey,'Content-Type':'application/json'},
        body:JSON.stringify({refresh_token:session.refresh_token})
      });
      const data=await response.json();
      if(!response.ok){
        const error=new Error(data?.msg||data?.message||'Could not refresh your session.');
        error.status=response.status;
        throw error;
      }
      if(state.session!==session)throw Error('Your session changed. Please try again.');
      saveSession({...data,expires_at:Math.floor(Date.now()/1000)+data.expires_in});
    })();
    refreshInFlight={session,promise};
    try{await promise}finally{if(refreshInFlight?.promise===promise)refreshInFlight=null}
  }
  async function api(path,method='GET',body=null,extra={}) {
    if(window.pilot)return window.pilot.api(path,method,body,extra);
    if(state.session && !path.startsWith('/auth/v1/') && Date.now()>((state.session.expires_at||0)-60)*1000)await renewSession();
    const response=await fetch(`${cfg.url}${path}`,{method,headers:{...headers(),...extra},body:body===null?undefined:JSON.stringify(body)});
    const text=await response.text();let data;try{data=text?JSON.parse(text):null}catch{data=text}
    if(!response.ok){const error=new Error(data?.msg||data?.message||data?.error_description||data?.error||`Request failed (${response.status})`);error.status=response.status;error.code=data?.error_code||data?.code;throw error}
    return data;
  }
  function refreshMessageView({scrollToEnd=false}={}){
    const box=$('#liveMessages');
    if(!box||state.view!=='chats'||box.dataset.connection!==state.activeChat)return;
    const nearEnd=box.scrollHeight-box.scrollTop-box.clientHeight<80;
    const html=messagesHtml();
    if(lastRenderedMessages.get(box)!==html){
      // Wait until playback stops before replacing any playing voice note.
      const playing=[...box.querySelectorAll('audio')].some(audio=>!audio.paused&&!audio.ended);
      if(!playing){
        box.innerHTML=html;
        lastRenderedMessages.set(box,html);
      }
    }
    if(scrollToEnd||nearEnd)box.scrollTop=box.scrollHeight;
  }
  function requireSignedIn(){if(!state.user || !state.profile)throw new Error('Complete your profile to continue.');}
  function otherId(c){return c.requester_id===state.user?.id?c.recipient_id:c.requester_id}
  function person(id){return state.profiles.find(p=>p.id===id)||{id,name:'Member',age:'',city:'',bio:''}}
  function setNav(){window.mobileUI?.sync(state.view,!!state.profile);document.querySelectorAll('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view===state.view));const incoming=state.profile?state.connections.filter(c=>c.recipient_id===state.user.id&&c.status==='pending').length:0;document.querySelectorAll('[data-likes-count]').forEach(el=>{el.textContent=String(incoming);el.hidden=!incoming;el.style.display=incoming?'':'none'});document.querySelectorAll('[data-chat-count]').forEach(el=>{const count=Object.entries(state.unread).reduce((total,[id,n])=>total+(state.chatPrefs.some(p=>p.connection_id===id&&p.muted)?0:n),0);el.textContent=count>99?'99+':String(count);el.hidden=!count;el.style.display=count?'':'none'});document.querySelectorAll('[data-profile-initial]').forEach(el=>el.textContent=state.profile?.name?.[0]?.toUpperCase()||'◉');document.querySelectorAll('[data-profile-name]').forEach(el=>el.textContent=state.profile?`${state.profile.name}, ${state.profile.age}`:'My profile');document.querySelectorAll('[data-profile-city]').forEach(el=>el.textContent=state.profile?.city||'Your city')}
  function shell(content){window.studio?.init(state.user?.id,topics);saveDraft();$('#viewRoot').innerHTML=`<div class="live-wrap"><p id="liveConnectionStatus" class="live-connection-status" role="status" hidden></p><p id="liveNotice" class="live-alert" role="status" ${state.notice?'':'hidden'}>${esc(state.notice)}</p>${content}<footer class="app-footer">Vibely <button type="button" id="sparkCopyright" aria-label="Copyright">©</button> 2026 · v0.45.0 · ${window.pilot?"Private pilot":"Spark online beta"}</footer></div>`;if(content.includes('class="vibely-landing'))window.vibelyLanding?.mount();setNav();connectionStatus();window.sparkAdmin?.onRender();window.vibeTools?.mount()}
  function authScreen(){
    if(window.pilot)return window.pilot.signIn(shell);
    const signup=state.authMode==='signup',request=state.authMode==='recovery-request',reset=state.authMode==='recovery-update',confirm=state.authMode==='confirm';
    const title=reset?'Choose a new password':request?'Reset your password':confirm?'Check your inbox':signup?'Create your account':'Welcome back';
    const description=reset?'Use a new password with at least 8 characters.':request?'Enter your account email and we’ll send a reset link.':confirm?'Open the confirmation link in your email. Check spam if it does not arrive.':signup?'Start with an honest hello. You must be 18 or older.':'Sign in to see real people and conversations.';
    const fields=confirm?`<form id="liveResendForm"><label for="liveEmail">Email address</label><input id="liveEmail" type="email" autocomplete="email" value="${esc(state.pendingEmail)}" placeholder="you@example.com" maxlength="254" required/><button class="live-primary" type="submit" ${state.busy?'disabled':''}>${state.busy?'Sending…':'Resend confirmation →'}</button></form>`:reset?`<form id="liveResetForm"><label for="liveNewPassword">New password</label><div class="live-password-row"><input id="liveNewPassword" type="password" autocomplete="new-password" minlength="8" required/><button type="button" class="live-password-toggle" aria-controls="liveNewPassword" aria-label="Show password"><span aria-hidden="true">🔒</span></button></div><label for="liveConfirmPassword">Confirm new password</label><div class="live-password-row"><input id="liveConfirmPassword" type="password" autocomplete="new-password" minlength="8" required/><button type="button" class="live-password-toggle" aria-controls="liveConfirmPassword" aria-label="Show password"><span aria-hidden="true">🔒</span></button></div><button class="live-primary" type="submit" ${state.busy?'disabled':''}>${state.busy?'Saving…':'Save new password →'}</button></form>`:request?`<form id="liveRecoveryForm"><label for="liveEmail">Email address</label><input id="liveEmail" type="email" autocomplete="email" placeholder="you@example.com" required maxlength="254"/><button class="live-primary" type="submit" ${state.busy?'disabled':''}>${state.busy?'Sending…':'Send reset link →'}</button></form>`:`<form id="liveAuthForm"><label for="liveEmail">Email address</label><input id="liveEmail" type="email" autocomplete="email" placeholder="you@example.com" required maxlength="254"/><label for="livePassword">Password</label><div class="live-password-row"><input id="livePassword" type="password" autocomplete="${signup?'new-password':'current-password'}" placeholder="At least 8 characters" required minlength="8"/><button type="button" class="live-password-toggle" aria-controls="livePassword" aria-label="Show password"><span aria-hidden="true">🔒</span></button></div><button class="live-primary" type="submit" ${state.busy?'disabled':''}>${state.busy?'Please wait…':signup?'Create account':'Sign in'} <span>→</span></button></form>`;
    shell(`${(!reset&&!request&&!confirm)?(window.studio?.landing()||window.vibelyLanding.markup):""}<div class="live-auth"><div class="live-auth-art"><div class="live-auth-mark">♥</div><div class="live-auth-copy"><span>FREE TO JOIN · OPEN TO EVERYONE</span><h1>Chat with a vibe. See what happens.</h1><p>Make friends locally and around the world. Share photos, swap stories, and explore the topics you love.</p><div class="live-auth-dots"><i></i><i></i><i></i></div></div></div><div class="live-auth-form" id="vibely-auth"><button hidden type="button" data-live="entry-login" data-entry="login"></button><button hidden type="button" data-live="entry-signup" data-entry="signup"></button><span class="live-kicker">WELCOME TO VIBELY</span><h2>${title}</h2><p>${description}</p><p class="live-launch-note"><strong>Vibely is free during our launch.</strong> Join early and be part of our founding community. Use one account and an email you can keep accessing. Use EARLY in Profile → Packages &amp; coupons to register for future launch discounts. Terms will be announced before billing begins.</p><p id="liveAuthNotice" class="live-alert" role="alert" tabindex="-1" ${state.notice?'':'hidden'}>${esc(state.notice)}</p>${fields}${reset?'<button class="live-switch" data-live="cancel-reset">Back to sign in</button>':confirm?'<button class="live-switch" data-live="back-to-login">I confirmed my email · Sign in</button>':request?'<button class="live-switch" data-live="back-to-login">Back to sign in</button>':`<button class="live-switch" data-live="toggle-auth">${signup?'Already have an account? Sign in':'New here? Create an account'}</button>${signup?'':'<button class="live-switch live-forgot" data-live="forgot-password">Forgot password?</button><button class="live-switch live-forgot" data-live="confirm-email">Need a new confirmation link?</button>'}`}<small>${confirm?'Confirmation emails can take a few minutes.':request?'If that email has an account, a reset link will arrive.':reset?'The link is valid for a limited time.':'Never share your password or sign-in links.'}</small></div></div>`);
  }
  function setupScreen(){const p=state.profile||{};shell(`<div class="live-page"><div class="live-header"><span class="live-kicker">YOUR PROFILE</span><h1>${state.profile?'Edit your profile':'Let’s get to know you'}</h1><p>For adults aged 18 and over. Tell people about your interests and whether you want friends or a relationship. You choose who appears in Discover using its filters.</p></div><form id="liveProfileForm" class="live-form-card"><div class="live-form-grid"><label>Name<input name="name" value="${esc(p.name)}" required minlength="2" maxlength="40" placeholder="Your first name"/></label><label>Age<input name="age" type="number" min="18" max="100" value="${esc(p.age||'')}" required/></label><label>Gender<select name="gender" required>${['Woman','Man','Nonbinary','Prefer not to say'].map(g=>`<option ${p.gender===g?'selected':''}>${g}</option>`).join('')}</select></label><label>City<input name="city" value="${esc(p.city?.replace(/, [^,]+$/,s=>regions.includes(s.slice(2))?'':s)||'Imphal')}" required maxlength="80"/></label>${regionField(p.city?.includes(", ")?regionOf(p.city):"",true)}</div><label>About you<textarea name="bio" maxlength="500" rows="4" placeholder="A little about your interests and what brings you here">${esc(p.bio)}</textarea></label><label>What are you hoping for?<select name="goal">${['Friends first','Open to a serious relationship','Getting to know people'].map(g=>`<option ${p.goal===g?'selected':''}>${g}</option>`).join('')}</select></label><fieldset class="live-interests"><legend>Pick up to five interests <small>Optional</small></legend><div>${interestOptions.map(v=>`<label><input type="checkbox" name="interest" value="${esc(v)}" ${(p.interests||[]).includes(v)?'checked':''}>${esc(v)}</label>`).join('')}</div></fieldset><label>A conversation starter <small>Optional</small><select name="prompt_question"><option value="">Choose a prompt</option>${promptOptions.map(q=>`<option value="${esc(q)}" ${p.prompt_question===q?'selected':''}>${esc(q)}</option>`).join('')}</select></label><label>Your answer<textarea name="prompt_answer" maxlength="180" rows="2" placeholder="A little something someone can ask you about">${esc(p.prompt_answer||'')}</textarea></label><button class="live-primary" type="submit" ${state.busy?'disabled':''}>${state.busy?'Saving…':'Save profile'} →</button>${state.profile?'<button class="live-outline" type="button" data-live="cancel-profile">Cancel editing</button>':''}<p class="live-hint">Age is self-declared in this beta. Verification is not available yet.</p></form><button class="live-switch" data-live="sign-out">Sign out</button><button class="live-switch" data-live="delete-account">Delete account</button></div>`)}
  const defaultPreferences={min_age:18,max_age:100,gender_filter:'All',city_only:false,goal_filter:'All'};
  function discoveryCandidates(){if(state.pausedIds.includes(state.user.id))return [];const f=state.preferences||defaultPreferences;const eligible=state.profiles.filter(p=>p.id!==state.user.id&&!state.pausedIds.includes(p.id)&&!state.connections.some(c=>otherId(c)===p.id)&&!state.passes.some(x=>x.target_id===p.id)&&p.age>=f.min_age&&p.age<=f.max_age&&(f.gender_filter==='All'||p.gender===f.gender_filter)&&(!f.city_only||cityPart(p.city)===cityPart(state.profile.city))&&(f.goal_filter==='All'||p.goal===f.goal_filter));const slot=Math.floor(Date.now()/900000),rotation=p=>Array.from(slot+state.user.id+p.id).reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);const order=eligible.sort((a,b)=>rotation(a)-rotation(b));const options=discoveryOptions();const filtered=order.filter(p=>matchesRegion(options.region,regionOf(p.city))&&(!options.interest||(p.interests||[]).includes(options.interest))&&(!options.city||String(p.city||'').toLocaleLowerCase().includes(options.city.toLocaleLowerCase()))&&(!options.name||String(p.name||'').toLocaleLowerCase().includes(options.name.toLocaleLowerCase())));if(options.mode==='new'){const cutoff=Date.now()-14*86400000;return filtered.filter(p=>p.created_at&&Date.parse(p.created_at)>=cutoff).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))}const priority=p=>state.discoveryWeights[p.id]||0;const fresh=p=>Date.parse(p.created_at)>Date.now()-86400000?Date.parse(p.created_at):0;return filtered.sort((a,b)=>priority(b)-priority(a)||fresh(b)-fresh(a)||(options.mode==='today'?sharedInterests(b).length-sharedInterests(a).length:0))}
  function filtersHtml(){const f=state.preferences||defaultPreferences;return `<details class="live-filters"><summary>Adjust discovery <span>Age ${esc(f.min_age)}–${esc(f.max_age)} · ${esc(f.gender_filter==='All'?'Any gender':f.gender_filter)}</span></summary><form id="liveFiltersForm"><div class="live-form-grid"><label>Minimum age<input type="number" name="min_age" min="18" max="100" value="${esc(f.min_age)}" required></label><label>Maximum age<input type="number" name="max_age" min="18" max="100" value="${esc(f.max_age)}" required></label><label>Show me<select name="gender_filter">${['All','Woman','Man','Nonbinary','Prefer not to say'].map(v=>`<option value="${esc(v)}" ${f.gender_filter===v?'selected':''}>${esc(v==='All'?'Everyone':v)}</option>`).join('')}</select></label><label>Looking for<select name="goal_filter">${['All','Friends first','Open to a serious relationship','Getting to know people'].map(v=>`<option value="${esc(v)}" ${f.goal_filter===v?'selected':''}>${esc(v==='All'?'Any goal':v)}</option>`).join('')}</select></label></div><label class="live-check"><input type="checkbox" name="city_only" ${f.city_only?'checked':''}> Show only people in ${esc(state.profile.city)}</label><button class="live-primary" type="submit">Save preferences →</button></form></details>`}
  function gettingStartedHtml(){return '<details class="live-getting-started"><summary>New to Vibely? Start here <span>Profile → Discover → Request → Chat</span></summary><div class="live-journey-grid"><article><strong>1 · Be yourself</strong><p>Create one account with an email you can keep using. Add your profile, interests and photos. Choose Friends first if you want new friends.</p><button class="live-outline" data-live="profile">My profile</button></article><article><strong>2 · Find your people</strong><p>Open Adjust discovery below. Choose an adult age range, women, men or everyone, and a friendship goal. Turn the city filter on for local friends or off to explore people from other places.</p></article><article><strong>3 · Say a friendly hello</strong><p>Open a profile and send a thoughtful intro. In Likes & intros, Sent shows requests awaiting a reply. Received lets you accept, pass or block.</p><button class="live-outline" data-live="likes">Likes & intros</button></article><article><strong>4 · See where it goes</strong><p>Once your intro is accepted, chat and share photos. Wingman can suggest a starter for you to edit. Everyone decides who they want to talk to.</p><button class="live-outline" data-live="chats">Open chats</button></article></div><p class="live-hint">A profile appearing in Discover does not mean the person is online now. Live online status is not available yet. A pending intro stays in Sent while you wait for a reply.</p></details>'}
  let focusedUser=null; function discoveryOptions(){
    try {const value=JSON.parse(localStorage.getItem('vibely-discovery-'+state.user.id)||'{}');return {region:String(value.region||''),mode:focusedUser===state.user.id?'focus':['today','browse','new'].includes(value.mode)?value.mode:'today',interest:interestOptions.includes(value.interest)?value.interest:'',city:String(value.city||'').slice(0,80),name:String(value.name||'').slice(0,40)}} catch {return {mode:'today',interest:'',city:'',name:''}}
  }
  function saveDiscoveryOptions(next){if(next.mode==='focus'){focusedUser=state.user.id;return}focusedUser=null;try{localStorage.setItem('vibely-discovery-'+state.user.id,JSON.stringify({...discoveryOptions(),...next}))}catch{state.notice='Browser storage is unavailable. These extra filters could not be saved.'}}
  function sharedInterests(p){return (p.interests||[]).filter(v=>(state.profile.interests||[]).includes(v))}
  function extraDiscoveryFilters(){const f=discoveryOptions();return `<form id="liveDiscoverySearch" class="live-discovery-search">${regionField(f.region)}<label>City<input name="city" maxlength="80" value="${esc(f.city)}" placeholder="Any city"></label><label>Shared topic<select name="interest"><option value="">Any interest</option>${interestOptions.map(v=>`<option ${f.interest===v?'selected':''}>${esc(v)}</option>`).join('')}</select></label><label>First name<input name="name" maxlength="40" value="${esc(f.name)}" placeholder="Search first name"></label><button class="live-primary" type="submit">Save &amp; apply</button></form>`}

  const northeast=['Arunachal Pradesh','Assam','Manipur','Meghalaya','Mizoram','Nagaland','Sikkim','Tripura'];
  const regions=[...northeast,...'Andhra Pradesh|Bihar|Chhattisgarh|Goa|Gujarat|Haryana|Himachal Pradesh|Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Odisha|Punjab|Rajasthan|Tamil Nadu|Telangana|Uttar Pradesh|Uttarakhand|West Bengal|Andaman and Nicobar Islands|Chandigarh|Dadra and Nagar Haveli and Daman and Diu|Delhi|Jammu and Kashmir|Ladakh|Lakshadweep|Puducherry'.split('|')].sort();
  const legacyCities={imphal:'Manipur',aizawl:'Mizoram',guwahati:'Assam',dispur:'Assam',kohima:'Nagaland',dimapur:'Nagaland',shillong:'Meghalaya',itanagar:'Arunachal Pradesh',gangtok:'Sikkim',agartala:'Tripura',delhi:'Delhi',mumbai:'Maharashtra',bengaluru:'Karnataka',kolkata:'West Bengal',chennai:'Tamil Nadu'};
  function cityPart(city=''){return city.split(',')[0].trim().toLowerCase()}
  function regionOf(city=''){const part=city.split(',').pop().trim().toLowerCase();return regions.find(r=>r.toLowerCase()===part)||legacyCities[part]||''}
  function matchesRegion(filter,region){return !filter||filter===region||(filter==='Northeast India'&&northeast.includes(region))}
  function regionField(value='',profile=false){
    return `<label>State or territory<select name="region"><option value="">${profile?'Unspecified / outside India':'Anywhere'}</option>${(profile?regions:['Northeast India',...regions]).map(r=>`<option ${value===r?'selected':''}>${r}</option>`).join('')}</select></label>`
  }
  function groupLink(){return '<button class="room-link" data-view="groups"><b>Find a group chat</b><span>Explore topics →</span></button>'}
  function memberActions(p){
    return `<div class="meet-actions">${[['skip','×','Pass'],['like','♥','Like'],['intro','☺','Say hello'],['gift','🎁','Gift']].map(([action,icon,label])=>`<button data-live="${action}" data-id="${esc(p.id)}"><span aria-hidden="true">${icon}</span>${label}</button>`).join('')}</div>`
  }
  function memberDetails(p,full){
    return `<h2>${esc(p.name)}, ${p.age}</h2><p>${esc(p.city)} · ${esc(p.goal)}</p><p>${esc(p.bio)}</p>${personalityHtml(p)}
      ${full?galleryThumbsHtml(p)+socialLinksHtml(p.id):`<button class="live-text" data-live="open-discovery-profile" data-id="${esc(p.id)}">View full profile →</button>`}
      ${memberActions(p)}<button class="live-text" data-live="block" data-id="${esc(p.id)}">Block</button> <button class="live-text" data-live="report" data-id="${esc(p.id)}">Report</button>`
  }
  function memberPhoto(p){return photoMarkup({...p,photo_path:chosenPhoto(p)})}
  function previewMember(p){
    const dialog=$('#memberPeek');
    dialog.innerHTML=`<form method="dialog"><button aria-label="Close preview">×</button></form><div class="peek-art">${memberPhoto(p)}</div>${memberDetails(p,false)}`;
    dialog.showModal();
    dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  }

  function communityActions(){
    return `<section class="community-box"><small>VIBELY SUPPORT</small><h2>Make room for your people.</h2><p>What’s missing? Suggest a conversation you’d love to join.</p><button class="live-outline" data-live="community-topic">Suggest a topic</button><h3>Become a moderator</h3><p>Welcome newcomers and help keep conversations respectful. Verification and team approval will be required. We’re considering points and rewards as the community grows. No points accrue yet.</p><button class="live-primary" data-live="community-moderator">Become a moderator</button></section>`
  }
  async function communityRequest(action){
    const uid=state.user?.id,kind=action==='community-topic'?'Topic':'Moderator';
    if(!uid||!state.profile)return;
    const note=await askText(kind==='Topic'?'Suggest a group topic':'Moderator interest', (kind==='Topic'?'Which topic and region would you like?':'Which room would you help with, and why? Verification will be required.')+' Your latest note replaces your previous request of this type. Do not include ID documents.',180);
    if(!note||uid!==state.user?.id)return;
    if(note.trim().length<3)return notify('Please add a little more detail.');
    await api('/rest/v1/spark_community_requests?on_conflict=user_id,kind','POST',{user_id:uid,kind,note:note.trim()},{Prefer:'resolution=merge-duplicates,return=minimal'});
    notify('Saved for review by Vibely Support.')
  }
  function browseRows(list){
    if(!list.length)return '';
    return `<section class="world-section"><h2>Browse people</h2><div class="world-grid">${list.map(q=>`<button data-person="${esc(q.id)}">${memberPhoto(q)}<span><strong>${esc(q.name)}, ${q.age}</strong>${esc(q.city)}</span></button>`).join('')}</div></section>`
  }

  let feedObserver;
  function mountFeed(){
    feedObserver?.disconnect();
    const more=$('#morePeople'),grid=$('#memberRows'),uid=state.user.id;
    if(!more||!grid)return;
    let busy=false;
    const seen=new Set(Array.from(grid.querySelectorAll('[data-person]'),el=>el.dataset.person));
    async function append(){
      if(busy||!more.isConnected||uid!==state.user?.id)return;
      busy=true;
      try{
        let next=discoveryCandidates().filter(q=>!seen.has(q.id));
        if(!next.length&&state.moreProfiles){
          const rows=await api('/rest/v1/spark_profiles?select=id,name,age,gender,city,bio,goal,photo_path,interests,prompt_question,prompt_answer,created_at&order=created_at.desc,id.asc&limit=200&offset='+state.profileOffset);
          if(!more.isConnected||uid!==state.user?.id)return;
          state.profileOffset+=rows.length;state.moreProfiles=rows.length===200;
          const existing=new Set(state.profiles.map(p=>p.id));
          state.profiles.push(...rows.filter(p=>!existing.has(p.id)));
          next=discoveryCandidates().filter(q=>!seen.has(q.id))
        }
        const batch=next.slice(0,12);
        batch.forEach(q=>seen.add(q.id));
        if(batch.length){
          const temp=document.createElement('div');temp.innerHTML=browseRows(batch);
          const target=grid.querySelector('.world-grid');
          if(target)target.append(...temp.querySelectorAll('[data-person]'));else grid.append(...temp.children);
          grid.querySelectorAll('[data-person]').forEach(el=>el.onclick=()=>previewMember(state.profiles.find(q=>q.id===el.dataset.person)))
        }
        if(next.length<=12&&!state.moreProfiles){feedObserver?.disconnect();more.remove()}
        else if(batch.length&&feedObserver){feedObserver.unobserve(more);feedObserver.observe(more)}
        else more.textContent='Search more profiles'
      }catch{more.textContent='Retry loading profiles'}finally{busy=false}
    }
    more.onclick=append;
    if(typeof IntersectionObserver!=='undefined'){
      feedObserver=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))append()},{rootMargin:'180px'});
      feedObserver.observe(more)
    }
  }
  function discoverScreen(){
    const list=discoveryCandidates(),mode=discoveryOptions().mode,full=mode==='focus',browse=mode==='browse';
    const start=Math.max(0,state.selected||0)%Math.max(1,list.length),p=list[start];
    const cards=list.slice(start).concat(list.slice(0,start)).slice(0,browse||full?1:3);

    const tabs=[['today','For you'],['browse','Browse all'],['new','New']];
    const empty=state.pausedIds.includes(state.user.id)?'<button class="live-primary" data-live="toggle-discovery">Resume discovery</button>':window.studio?.tour()||'<h2>No profiles here yet</h2><p>Try a wider area, change your filters or join a conversation below.</p>';
    shell(`<section class="live-page meet">
      ${full?"":window.studio?.globe()||'<h1>Chat with a vibe.</h1>'}
      <div class="meet-tabs">${tabs.map(([key,label])=>`<button data-live="discovery-mode" data-id="${key}" aria-pressed="${mode===key}">${label}</button>`).join('')}<button id="meetFilters" aria-label="Filters" aria-expanded="false"><span>Filters </span><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 7h20M2 17h20M8 3v8M16 13v8"/></svg></button></div>
      <div id="meetOptions" hidden>${filtersHtml().replace('<details','<details open')+extraDiscoveryFilters()}</div>
      ${p?`${full?'<button class="live-text" id="meetBack">← Back to people</button>':''}
      <div class="people-grid size-${cards.length}">${cards.map((q,i)=>`<button class="meet-card" data-index="${i}">${memberPhoto(q)}<span><strong>${esc(q.name)}, ${q.age}</strong>${esc(q.city)}</span></button>`).join('')}</div>
      ${!full&&!browse?'<button class="group-shortcut" data-view="groups">💬　Join a group chat <span>→</span></button>':''}
      ${full?memberDetails(p,true):`<div class="meet-caption"><button id="previousMember" aria-label="Previous person">‹</button><div><b>${esc(p.name)}</b> · ${esc(p.prompt_answer||p.bio||p.goal)}</div><button id="nextMember" aria-label="Next person">›</button></div>
      ${memberActions(p)}<small>${browse?'Left to pass · Right to like · Up for profile · Down to return':'Tap to preview · Hold for profile · Swipe for more'}</small>`}`:`<div class="try-empty">${empty}</div>`}
      ${full?'':`<button class="free-tip" data-view="premium">Free at launch · Explore offers ↗</button>${window.studio?.stories(true)||groupLink()}<div id="memberRows">${browseRows(list.slice(0,12))}</div>${list.length>12||state.moreProfiles?'<button id="morePeople" class="live-outline">More people ↓</button>':''}<div id="worldSamples">${window.studio?.worldGrid()||''}</div>`}<dialog id="memberPeek" aria-label="Profile preview"></dialog>
    </section>`);
    mountFeed();
    const filter=$('#meetFilters');
    document.querySelectorAll('[data-person]').forEach(el=>{
      const q=list.find(x=>x.id===el.dataset.person);
      if(q)el.onclick=()=>previewMember(q)
    });
    if(!filter)return;
    const prefs=$('#liveFiltersForm');if(prefs){prefs.querySelector('button[type=submit]').hidden=true;prefs.closest('details').open=true}filter.onclick=()=>{const box=$('#meetOptions');box.hidden=!box.hidden;filter.setAttribute('aria-expanded',String(!box.hidden))};
    if(!p)return;
    const rotate=step=>{state.selected=(start+list.length+step)%list.length;render()};
    const back=()=>{saveDiscoveryOptions({mode:state.previousMode||'today'});state.selected=Math.max(0,discoveryCandidates().findIndex(q=>q.id===p.id));render()};
    if(full)$('#meetBack').onclick=back;
    else {$('#previousMember').onclick=()=>rotate(-1);$('#nextMember').onclick=()=>rotate(1)}
    document.querySelectorAll('.meet-card').forEach(el=>{
      const q=cards[Number(el.dataset.index)];
      let point,timer,handled=false;
      const open=()=>{handled=true;if(el.isConnected&&!full)act('open-discovery-profile',q.id)};
      el.oncontextmenu=e=>e.preventDefault();
      el.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0)return;
        point=[e.clientX,e.clientY];handled=false;el.setPointerCapture(e.pointerId);
        timer=setTimeout(open,500)
      };
      el.onpointermove=e=>{if(point&&!full&&!browse)el.parentElement.style.translate=Math.max(-72,Math.min(72,(e.clientX-point[0])*.48))+"px";if(point&&Math.hypot(e.clientX-point[0],e.clientY-point[1])>10){clearTimeout(timer);handled=true}};
      el.onpointercancel=()=>{el.parentElement.style.translate="";clearTimeout(timer);point=null;handled=true};
      el.onpointerup=e=>{el.parentElement.style.translate="";
        clearTimeout(timer);if(!point)return;
        const x=e.clientX-point[0],y=e.clientY-point[1];point=null;
        if(Math.max(Math.abs(x),Math.abs(y))<(browse?65:36))return;
        handled=true;
        if(Math.abs(x)>Math.abs(y)){
          if(browse)act(x>0?'like':'skip',q.id);
          else if(!full)rotate(x>0?-1:1)
        }else if(browse){if(y<0)open();else act('discovery-mode','today')}
      };
      el.onclick=e=>{if(!handled||!e.detail){if(full)$('#meetBack').scrollIntoView();else previewMember(q)}};
    });
  }

  const topics=["Just Talk About Life","In the News","Movie Night","On Repeat","Local Food Finds","Weekend Plans","Northeast Connect","Heart to Heart","Dreams & Ambitions","Late Night Talks"];
  async function groupsScreen(){
    const uid=state.user.id,mod=state.isModerator;
    shell(`<section class="live-page meet"><div id="rooms" aria-live="polite">Loading groups…</div></section>`);
    const host=$('#rooms'),active=()=>host?.isConnected&&state.user?.id===uid;
    const request=(table,...args)=>api('/rest/v1/spark_room'+table,...args);
    const button=(key,label)=>`<button type="button" class="live-outline" data-room="${key}">${label}</button>`;
    const heading='<div class="meet-title"><h1>Group chats</h1></div><p>Join a free conversation. Everyone in the room can read your messages.</p>';
    let rooms,members,current,version=0,busy=false;
    try{
      [rooms,members]=await Promise.all([request('s?select=*&order=title'),request('_members?select=*&user_id=eq.'+uid)]);
    }catch(error){
      if(active())host.innerHTML=heading+(window.studio?.rooms()||`<p role="alert">${error.status===404||error.code==='PGRST205'?'Group chat is awaiting database setup. Planned topics':'Groups are unavailable. Please retry. Planned topics'}</p><ul>${topics.map(t=>`<li>${t}</li>`).join('')}</ul><button data-view="groups" class="live-outline">Retry</button>`);
      return
    }
    if(!active())return;
    function lobby(){
      current=null;version++;
      host.innerHTML=heading+`<div class="live-form-grid"><label>Find a topic<input type="search" placeholder="Music, movies, life…"></label>${regionField()}</div><div id="roomList"></div>${communityActions()}<details><summary>Try a practice room privately</summary>${window.studio?.rooms(false)||''}</details>
        ${mod?`<form class="live-form-card"><h2>Start a group</h2><label>Topic<input name="title" required minlength="2" maxlength="60"></label>${regionField()}<button class="live-primary">Create group</button></form>`:''}`;
      function draw(){
        const term=host.querySelector('input').value.trim().toLowerCase(),region=host.querySelector('select').value;
        $('#roomList').innerHTML=rooms.filter(r=>matchesRegion(region,r.region)&&[r.title,r.region,r.title==='On Repeat'?'music':'',r.title==='In the News'?'current affairs':''].join(' ').toLowerCase().includes(term)).map(r=>{
          const m=members.find(x=>x.room_id===r.id);
          return `<article class="room-row"><div><b>${esc(r.title)}</b><small>${window.studio?.starter(topics.indexOf(r.title))||''}</small><small>${esc(r.region||'Everywhere')}${r.closed?' · Closed':''}</small></div>
            ${m?.banned?'Removed':r.closed?'':button(r.id,m?'Open':'Join')}
            ${mod?button('toggle'+r.id,r.closed?'Reopen':'Close'):''}</article>`
        }).join('')||'<p>No groups match. Try Anywhere.</p>';
      }
      host.oninput=draw;draw();
    }
    function openRoom(r){
      current=r;host.oninput=null;
      host.innerHTML=`<header class="room-head"><button data-room="back" aria-label="Back to groups">←</button><div><strong>${esc(r.title)}</strong><small>Group chat · Latest 60 messages</small></div>${button('leave','Leave')}</header><div id="posts"></div><form class="room-compose"><input name="body" required maxlength="1000" aria-label="Message" placeholder="Share a thought…"><button class="live-primary">Send</button></form>`;
      refresh(++version)
    }
    async function refresh(ticket){
      const r=current,box=$('#posts');
      if(!active()||!r||ticket!==version)return;
      try{
        const rows=await request('_posts?select=*,spark_profiles(name)&room_id=eq.'+r.id+'&order=created_at.desc,id.desc&limit=60');
        if(!active()||ticket!==version)return;
        const end=box.scrollHeight-box.scrollTop-box.clientHeight<50;
        const html=rows.reverse().map(x=>`<article class="${x.sender_id===uid?'sent':'received'}"><b>${esc(x.spark_profiles?.name||'Member')}</b> <small>${new Date(x.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</small><p>${esc(x.body)}</p>
          ${x.sender_id!==uid?`<button class="live-text" data-live="report" data-id="${x.sender_id}">Report</button><button class="live-text" data-live="block" data-id="${x.sender_id}">Block</button>`:''}
          ${mod?button('delete'+x.id,'Delete')+(x.sender_id===uid?'':button('ban'+x.sender_id,'Remove member')):''}</article>`).join('')||`<p>${window.studio?.starter(topics.indexOf(r.title))||'Be the first to say hello.'}</p>`;
        if(box.innerHTML!==html){box.innerHTML=html;if(end)box.scrollTop=box.scrollHeight}
      }catch{if(active()&&ticket===version)box.textContent='Unable to refresh. Retrying…'}
      if(active()&&ticket===version)setTimeout(()=>refresh(ticket),6000)
    }
    async function run(fn){
      if(busy||!active())return;
      busy=true;
      try{await fn()}catch(error){if(active())notify(error.message)}finally{busy=false}
    }
    host.onsubmit=e=>{
      e.preventDefault();
      const form=e.target,data=new FormData(form);
      run(async()=>{
        if(current){
          const body=data.get('body').trim();if(!body)return;
          await request('_posts','POST',{sender_id:uid,room_id:current.id,body});
          if(active()){if(form.elements.body.value===data.get('body'))form.reset();refresh(++version)}
        }else if(mod){
          await request('s','POST',{title:data.get('title').trim(),region:data.get('region')});
          if(active())groupsScreen()
        }
      })
    };
    host.onclick=e=>{
      const key=e.target.closest('[data-room]')?.dataset.room;if(!key)return;
      run(async()=>{
        if(key==='back')return lobby();
        const r=rooms.find(x=>x.id===key);
        if(r){
          if(!members.some(m=>m.room_id===key)){
            await request('_members','POST',{room_id:key,user_id:uid});members.push({room_id:key})
          }
          if(active())openRoom(r);return
        }
        if(!await askConfirm('Confirm group action',e.target.textContent+'?',e.target.textContent)||!active())return;
        if(key==='leave')await request('_members?room_id=eq.'+current.id+'&user_id=eq.'+uid,'DELETE');
        else if(mod&&key.startsWith('toggle')){
          const target=rooms.find(x=>x.id===key.slice(6));
          await request('s?id=eq.'+target.id,'PATCH',{closed:!target.closed})
        }else if(mod&&key.startsWith('delete'))await request('_posts?id=eq.'+key.slice(6),'DELETE');
        else if(mod&&key.startsWith('ban'))await request('_members?room_id=eq.'+current.id+'&user_id=eq.'+key.slice(3),'PATCH',{banned:true});
        if(active()){if(current&&key!=='leave')refresh(++version);else groupsScreen()}
      })
    };
    lobby()
  }

  function likesScreen(){const incoming=state.connections.filter(c=>c.recipient_id===state.user.id&&c.status==='pending');const sent=state.connections.filter(c=>c.requester_id===state.user.id&&c.status==='pending');shell(`<div class="live-page"><div class="live-header"><span class="live-kicker">A LITTLE SPARK</span><h1>Likes & intros</h1><p>Received shows people who want to meet you. Sent shows your pending requests. Chat opens after acceptance; a request does not require a reply.</p></div>${groupLink()}${window.studio?.examples()||''}<div class="live-columns"><section class="live-list"><h2>Received <span>${incoming.length}</span></h2>${incoming.length?incoming.map(c=>`<article class="live-item"><span class="live-item-avatar">${esc(person(c.requester_id).name[0])}</span><div><h3>${esc(person(c.requester_id).name)}</h3><p>${esc(c.intro)}</p>${assistBox(c,false)}<div class="live-row"><button data-live="accept" data-id="${esc(c.id)}">Like back & chat</button><button data-live="decline" data-id="${esc(c.id)}">Pass</button><button data-live="block" data-id="${esc(c.requester_id)}">Block</button></div></div></article>`).join(''):'<p class="live-muted">No new intros yet.</p>'}</section><section class="live-list" id="wingRequests"><h3>Wingman Assist</h3><p>Send a Like first. You can then request one team introduction here. For writing prompts, open a matched chat.</p><button class="live-outline" data-view="chats">Open chats</button><h2>Sent <span>${sent.length}</span></h2>${sent.length?sent.map(c=>`<article class="live-item"><span class="live-item-avatar">${esc(person(c.recipient_id).name[0])}</span><div><h3>${esc(person(c.recipient_id).name)}</h3><p>${esc(c.intro)}</p><small>Waiting for their reply</small>${assistBox(c,true)}</div></article>`).join(''):'<p class="live-muted">You haven’t sent an intro yet.</p>'}</section></div></div>`)}
  function messageText(value){
    return String(value||'').split(/(https:\/\/[^\s<>]+)/g).map(part=>{
      if(!part.startsWith('https://'))return esc(part);
      try{const url=new URL(part);return url.protocol==='https:'?`<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(part)}</a>`:esc(part)}catch{return esc(part)}
    }).join('');
  }
  function attachmentMarkup(m){
    const url=state.mediaUrls[m.attachment_path];
    if(!url){ensureAttachment(m);return '<span class="live-media-loading">Loading attachment…</span>'}
    return m.attachment_kind==='image'
      ?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="Open image"><img src="${esc(url)}" alt="Photo attachment" loading="lazy" class="live-chat-image"></a>`
      :`<audio controls preload="metadata" src="${esc(url)}" aria-label="Voice note"></audio>`;
  }
  function ensureAttachment(m){
    if(!m.attachment_path||state.mediaUrls[m.attachment_path]||state.mediaLoading.has(m.attachment_path))return;
    state.mediaLoading.add(m.attachment_path);
    storageRequest(`authenticated/spark-chat-media/${storagePath(m.attachment_path)}`).then(r=>r.blob()).then(blob=>{
      state.mediaUrls[m.attachment_path]=URL.createObjectURL(blob);
      const el=document.getElementById(`liveMedia-${m.id}`);
      if(el)el.innerHTML=attachmentMarkup(m);
    }).catch(()=>{const el=document.getElementById(`liveMedia-${m.id}`);if(el)el.textContent='Attachment unavailable.'}).finally(()=>state.mediaLoading.delete(m.attachment_path));
  }
  function messagesHtml(){if(messageConnection!==state.activeChat)return '<p class="live-muted">Loading conversation…</p>';if(!state.messages.length)return '<div class="live-chat-welcome"><strong>Your conversation starts here.</strong><p>Ask about something on their profile.</p></div>';let previousDay='';return historyControl()+state.messages.map(m=>{const day=new Date(m.created_at).toLocaleDateString([],{weekday:'short',day:'numeric',month:'short',year:'numeric'});const divider=day!==previousDay?`<div class="live-chat-date">${esc(day)}</div>`:'';previousDay=day;
    const mine=m.sender_id===state.user.id;
    return `${divider}<div class="live-message-row ${mine?'mine':'theirs'}"><span class="live-message-avatar" aria-hidden="true">${mine?'You':esc(person(m.sender_id).name[0])}</span><div class="live-message ${mine?'mine':'theirs'}"><span class="live-message-owner">${mine?'You':esc(person(m.sender_id).name)}</span>${m.attachment_path?`<div class="live-media" id="liveMedia-${esc(m.id)}">${attachmentMarkup(m)}</div>`:''}${m.body&&!m.attachment_path?`<p>${messageText(m.body)}</p>`:m.attachment_path&&m.body&&!['Photo','Voice note'].includes(m.body)?`<p>${messageText(m.body)}</p>`:''}<small>${esc(new Date(m.created_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))}${mine?(m.read_at?' · ✓✓ Seen':' · ✓ Sent'):''}</small><div class="live-reactions">${state.reactions.filter(r=>r.message_id===m.id).map(r=>`<span title="${r.user_id===state.user.id?'Your reaction':'Their reaction'}">${esc(r.emoji)}</span>`).join('')}<button data-live="reaction-picker" data-id="${esc(m.id)}" aria-label="React to message" title="React">♡</button></div>${!mine?`<button class="live-message-report" data-live="report-message" data-id="${esc(m.id)}" aria-label="Report this message">Report</button>`:''}</div></div>`
  }).join('')}
  function chatPref(id){return state.chatPrefs.find(p=>p.connection_id===id)||{pinned:false,muted:false}}
  function sortedChats(){return state.connections.filter(c=>c.status==='accepted').sort((a,b)=>Number(chatPref(b.id).pinned)-Number(chatPref(a.id).pinned)||new Date(state.latestMessages[b.id]?.created_at||b.created_at||0)-new Date(state.latestMessages[a.id]?.created_at||a.created_at||0))}
  function chatListHtml(accepted,activeId){return accepted.filter(c=>!state.chatSearch||person(otherId(c)).name.toLocaleLowerCase().includes(state.chatSearch)||String(state.latestMessages[c.id]?.body||'').toLocaleLowerCase().includes(state.chatSearch)).map(c=>{const p=person(otherId(c)),latest=state.latestMessages[c.id],preview=latest?`${latest.sender_id===state.user.id?'You: ':''}${latest.body}`:`Intro: ${c.intro||'Say hello first'}`,time=latest?.created_at||c.created_at,when=time?new Date(time):null,shortTime=when&&!Number.isNaN(when.valueOf())?(when.toDateString()===new Date().toDateString()?when.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):when.toLocaleDateString([],{month:'short',day:'numeric'})):'';return `<button data-live="select-chat" data-id="${esc(c.id)}" class="${c.id===activeId?'active':''}" aria-label="Chat with ${esc(p.name)}${state.unread[c.id]?`, ${state.unread[c.id]} unread`:''}"><span class="live-item-avatar chat-face">${memberPhoto(p)}</span><span class="live-chat-meta"><strong>${chatPref(c.id).pinned?'📌 ':''}${esc(p.name)}${chatPref(c.id).muted?' · Muted':''}</strong><small>${esc(preview)}</small></span><span class="live-chat-trailing"><time>${esc(shortTime)}</time>${state.unread[c.id]?`<span class="live-chat-unread" aria-label="${state.unread[c.id]} unread messages">${state.unread[c.id]>99?'99+':state.unread[c.id]}</span>`:''}</span></button>`}).join('')}
  function updateChatList(){const list=$('#liveChatList');if(list){const html=chatListHtml(sortedChats(),state.activeChat);if(list.innerHTML!==html)list.innerHTML=html}}
  function pendingMarkup(){const p=state.pendingAttachment;return p?`<div class="live-attachment-preview"><span>${p.kind==='image'?'📷 Photo':'🎙 Voice note'} · ${esc((p.blob.size/1048576).toFixed(2))} MB</span>${p.previewUrl?(p.kind==='audio'?`<audio controls src="${esc(p.previewUrl)}"></audio>`:`<img src="${esc(p.previewUrl)}" alt="Selected photo preview">`):''}<button type="button" data-live="remove-attachment" aria-label="Remove attachment">×</button></div>`:''}
  function wingmanMarkup(p,connection){return '<details class="live-wingman" data-connection="'+esc(connection)+'"><summary>✦ Wingman · free</summary><p>Pick a conversation starter, edit it, then send when ready. These suggestions use profile interests, not an AI service.</p><div>'+window.VibelyWingman.suggestions(p,state.profile).map((text,index)=>'<button type="button" class="live-outline" data-live="wingman-suggestion" data-id="'+index+'">'+esc(text)+'</button>').join('')+'</div><button class="live-outline" data-live="draft-gift">💐 Add a gift</button><button class="live-outline" data-live="draft-video">Add video link</button><small id="liveWingmanStatus" role="status"></small></details>'}
  function insertWingmanSuggestion(id){
const form=$('#liveMessageForm'),panel=$('.live-wingman');
const match=state.connections.find(c=>c.id===state.activeChat&&c.status==='accepted');
if(!form||!panel||!match||form.dataset.connection!==match.id||panel.dataset.connection!==match.id)return;
if(!/^[0-2]$/.test(String(id)))return;
const input=form.querySelector('input[name=body]');if(!input)return;
const choices=window.VibelyWingman.suggestions(person(otherId(match)),state.profile);
const next=window.VibelyWingman.appendDraft(input.value,choices[Number(id)]),status=$('#liveWingmanStatus');
if(next===null){status.textContent='Your draft is too long to add this suggestion. Shorten it first.';return;}
input.value=next;saveDraft();status.textContent='Added to your draft. Review it before sending.';input.focus();
  }
  function chatsScreen(){saveDraft();const accepted=sortedChats();if(!accepted.length){shell(`<div class="live-page"><div class="live-header"><span class="live-kicker">CONVERSATIONS</span><h1>Chats</h1><p>When you both say hello, your conversation begins here.</p></div>${window.studio?.examples(true)||''}<div><h2>Meet someone new</h2><button class="live-primary" data-live="discover">Discover people →</button></div></div>`);return}let c=accepted.find(x=>x.id===state.activeChat);if(!c){shell(`<div class="live-page"><div class="live-header"><h1>Chats</h1></div><details><summary>Try a practice chat</summary>${window.studio?.examples(true)||''}</details><div class="live-chat live-chat-inbox"><aside class="live-chat-sidebar"><label class="live-chat-search" for="liveChatSearch">Search chats<input id="liveChatSearch" type="search" value="${esc(state.chatSearch)}" placeholder="Name or recent message"></label><div class="live-chat-list" id="liveChatList" aria-label="Conversations">${chatListHtml(accepted,null)}</div></aside></div></div>`);return}state.activeChat=c.id;const p=person(otherId(c));shell(`<div class="live-page"><div class="live-header"><span class="live-kicker">ONE MESSAGE AT A TIME</span><h1>Chats</h1></div><div class="live-chat"><aside class="live-chat-sidebar"><label class="live-chat-search" for="liveChatSearch">Search chats<input id="liveChatSearch" type="search" value="${esc(state.chatSearch)}" placeholder="Name or recent message"></label><div class="live-chat-list" id="liveChatList" aria-label="Conversations">${chatListHtml(accepted,c.id)}</div></aside><section class="live-chat-room"><button class="thread-back" aria-label="All chats" data-view="chats">←</button><header><span class="live-item-avatar chat-face">${memberPhoto(p)}</span><div><strong>${esc(p.name)}</strong><span data-activity="${esc(otherId(c))}"></span><small>Private matched conversation · You are ${esc(state.profile.name)}</small></div><details class="thread-menu"><summary aria-label="Conversation options">⋮</summary><div class="thread-options"><button class="live-text" data-live="pin-chat" data-id="${esc(c.id)}">${chatPref(c.id).pinned?'Unpin':'Pin'}</button><button class="live-text" data-live="mute-chat" data-id="${esc(c.id)}">${chatPref(c.id).muted?'Unmute':'Mute'}</button><button class="live-text" data-live="block" data-id="${esc(p.id)}">Block</button><button class="live-text" data-live="report" data-id="${esc(p.id)}">Report</button>${socialLinksHtml(p.id)}</div></details></header><div class="live-chat-messages" id="liveMessages" data-connection="${esc(c.id)}" role="log" aria-label="Conversation with ${esc(p.name)}">${messagesHtml()}</div>${wingmanMarkup(p,c.id)}<form id="liveMessageForm" data-connection="${esc(c.id)}"><div id="liveComposerPreview">${pendingMarkup()}</div><div class="live-composer-row"><button class="live-tool" type="button" data-live="pick-photo" aria-label="Attach a photo" title="Attach a photo">＋</button><button class="live-tool" type="button" data-live="take-photo" aria-label="Take a photo" title="Take a photo">📷</button><input id="livePhotoAttachment" type="file" accept="image/jpeg,image/png,image/webp" hidden><input id="liveCameraAttachment" type="file" accept="image/*" capture="environment" hidden><div class="live-composer-input"><input name="body" value="${esc(drafts.get(draftKey(c.id))||'')}" maxlength="1000" autocomplete="off" placeholder="Message" aria-label="Message"><button class="live-tool" type="button" data-live="emoji-picker" aria-label="Choose emoji" title="Emoji">😊</button><div class="live-emoji-picker" id="liveEmojiPicker" hidden>${['😊','❤️','😂','🥰','👍','✨','🎉','👋','🌷','☕','🙏','😍','😄','💜','🔥','🌻'].map(e=>`<button type="button" data-live="insert-emoji" data-id="${e}" aria-label="Insert ${e}">${e}</button>`).join('')}</div></div><button type="button" class="live-tool composer-gift" data-live="draft-gift" aria-label="Draft a virtual gift">🎁</button><button type="button" class="live-tool composer-wing" id="showWing" aria-label="Wingman suggestions">✨</button><button class="live-tool live-mic" type="button" data-live="record-audio" aria-label="Record voice note" title="Record voice note">🎙</button><button class="live-primary" type="submit" aria-label="Send message">➤</button></div><small class="live-composer-hint" id="liveRecordStatus">Photos and voice notes up to 5 MB. Tap mic to record, tap again to preview.</small></form></section></div></div>`);const composer=$('#liveMessageForm input[name=body]');if(composer)composer.value=drafts.get(draftKey(c.id))||'';const box=$('#liveMessages');lastRenderedMessages.set(box,box.innerHTML);box.scrollTop=box.scrollHeight}
  function stopRecording(){
    if(state.recorder?.state==='recording')state.recorder.stop();
    state.recordingStream?.getTracks().forEach(track=>track.stop());
  }
  function clearAttachment(){if(state.pendingAttachment?.previewUrl)URL.revokeObjectURL(state.pendingAttachment.previewUrl);state.pendingAttachment=null;const preview=$('#liveComposerPreview');if(preview)preview.innerHTML=''}
  async function chooseAttachment(file,connectionId=state.activeChat){if(!file)return;const userId=state.user?.id;try{
    let kind,blob,mime,ext;
    if(['image/jpeg','image/png','image/webp'].includes(file.type)){kind='image';blob=await photoBlob(file);mime='image/webp';ext='webp'}
    else if(['audio/webm','audio/ogg','audio/mp4','audio/mpeg'].includes(file.type)){kind='audio';blob=file;mime=file.type;ext=({'audio/webm':'webm','audio/ogg':'ogg','audio/mp4':'m4a','audio/mpeg':'mp3'})[mime]}
    else throw Error('Choose a JPG, PNG, WebP or supported audio file.');
    if(blob.size>5242880)throw Error('The attachment must be 5 MB or smaller.');
    if(!connectionId||state.view!=='chats'||state.activeChat!==connectionId||state.user?.id!==userId||!$('#liveComposerPreview'))return;
    clearAttachment();state.pendingAttachment={kind,blob,mime,ext,connectionId,previewUrl:URL.createObjectURL(blob)};
    $('#liveComposerPreview').innerHTML=pendingMarkup();
  }catch(error){notify(error.message)}}
  async function recordAudio(){if(state.recorder){if(state.recorder.state==='recording')state.recorder.stop();return}
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return notify('Voice recording is not available in this browser.');
    const connectionId=state.activeChat,userId=state.user?.id;
    try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(state.user?.id!==userId||state.view!=='chats'||state.activeChat!==connectionId||!$('.live-mic')||state.recorder){stream.getTracks().forEach(track=>track.stop());return}
      const mime=['audio/webm','audio/mp4','audio/ogg'].find(type=>MediaRecorder.isTypeSupported(type));if(!mime){stream.getTracks().forEach(t=>t.stop());throw Error('This browser cannot encode a supported voice note.')}
      const recorder=new MediaRecorder(stream,{mimeType:mime});state.recordingStream=stream;state.recorder=recorder;state.recordChunks=[];state.recordStarted=Date.now();
      recorder.ondataavailable=e=>{if(e.data.size)state.recordChunks.push(e.data);if(recorder.state==='recording'&&state.recordChunks.reduce((n,b)=>n+b.size,0)>5242880)recorder.stop()};
      recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());state.recorder=null;state.recordingStream=null;const blob=new Blob(state.recordChunks,{type:mime});state.recordChunks=[];const status=$('#liveRecordStatus');if(status)status.textContent='Photos and voice notes up to 5 MB. Tap mic to record, tap again to preview.';const mic=$('.live-mic');mic?.classList.remove('recording');if(blob.size>5242880)return notify('Voice note exceeded 5 MB. Record a shorter note.');if(blob.size&&state.user?.id===userId)chooseAttachment(new File([blob],'voice-note',{type:mime}),connectionId)};
      recorder.start(1000);$('#liveRecordStatus').textContent='Recording… tap mic again to stop and preview.';$('.live-mic').classList.add('recording');
    }catch(error){notify(error.message||'Microphone access was denied.')}}
  async function sendMessage(form){const input=form.querySelector('input[name=body]'),body=input.value.trim(),attachment=state.pendingAttachment;
    if(state.sendingMessage||(!body&&!attachment))return;
    saveDraft();
    if(navigator.onLine===false)return notify('You’re offline. Your message has not been sent. Reconnect and press Send.');
    if(attachment&&attachment.connectionId!==state.activeChat)return notify('Choose the attachment again for this conversation.');
    const conversationId=state.activeChat,userId=state.user.id;
    state.sendingMessage=true;const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Sending…';let path=null,saved=false;
    try{const payload={connection_id:conversationId,sender_id:userId,body:body||(attachment?.kind==='image'?'Photo':'Voice note')};
      if(attachment){path=`${userId}/${conversationId}/${crypto.randomUUID()}.${attachment.ext}`;await storageRequest(`spark-chat-media/${storagePath(path)}`,'POST',attachment.blob,attachment.mime);Object.assign(payload,{attachment_path:path,attachment_kind:attachment.kind,attachment_mime:attachment.mime})}
      if(state.user?.id!==userId)throw Error('Your session changed before sending.');
      await api('/rest/v1/spark_messages','POST',payload);
      saved=true;
      if(state.user?.id!==userId)return;
      if(state.pendingAttachment===attachment)clearAttachment();
      if(input.value.trim()===body)input.value='';
      if((drafts.get(draftKey(conversationId))||'').trim()===body)drafts.delete(draftKey(conversationId));
      const current=$('#liveMessageForm');if(current?.dataset.connection===conversationId){const field=current.querySelector('input[name=body]');if(field.value.trim()===body)field.value=''}
      await loadChatSummaries();
      if(state.view==='chats'&&state.activeChat===conversationId){
        await loadMessages();
        if(state.activeChat===conversationId)refreshMessageView({scrollToEnd:true});
      }
    }catch(error){
      // Only delete uploads when the server explicitly rejected the message.
      if(path&&!saved&&error.status>=400&&error.status<500&&state.user?.id===userId){
        storageRequest('spark-chat-media','DELETE',JSON.stringify({prefixes:[path]}),'application/json').catch(()=>{});
      }
      if(state.user?.id===userId){
        const status=$('#liveRecordStatus');
        if(status&&form.isConnected)status.textContent=saved?'Message sent. Chat will refresh shortly.':error.message;
      }
    }finally{state.sendingMessage=false;if(button.isConnected){button.disabled=false;button.textContent='Send →'}}
  }

  function socialEditorHtml(){const own=socialLinksFor(state.user.id);return `<section class="live-social-editor"><div class="live-social-heading"><span class="live-kicker">YOUR CONTROL</span><h2>Social profiles</h2><p>Add a link if you want people to learn more about you. Each link starts hidden. You can change or remove it anytime.</p></div><form id="liveSocialForm" class="live-social-form"><label>Platform<select name="platform" id="liveSocialPlatform">${platforms.map(platform=>`<option>${platform}</option>`).join('')}</select></label><label>Profile link<input name="url" type="url" id="liveSocialUrl" placeholder="https://instagram.com/yourname" maxlength="500" required autocomplete="url"/></label><label>Who can see it?<select name="visibility" id="liveSocialVisibility"><option value="hidden">Hidden (only me)</option><option value="matches">Matches only</option><option value="members">All signed-in members</option></select></label><button class="live-primary" type="submit">Save link →</button></form><p class="live-social-disclaimer">A link you enter is self-added, not proof of identity. Someone who has seen it may keep a copy after you hide it.</p>${own.length?`<div class="live-social-list">${own.map(link=>`<div class="live-social-item"><div><strong>${esc(link.platform)}</strong><span>${esc(visibilityLabels[link.visibility]||'Hidden')}</span><small>${esc(link.url)}</small></div><div class="live-row"><button class="live-outline" data-live="edit-social" data-id="${esc(link.id)}">Edit</button><button class="live-outline" data-live="remove-social" data-id="${esc(link.id)}">Remove</button></div></div>`).join('')}</div>`:'<p class="live-muted">No social links saved yet.</p>'}</section>`}
  function privateActivityActive(){return Boolean(state.activityPrivacy?.hide_activity&&state.privateEntitlement&&new Date(state.privateEntitlement.expires_at).getTime()>Date.now())}
  function privateActivityCard(){const entitled=Boolean(state.privateEntitlement&&new Date(state.privateEntitlement.expires_at).getTime()>Date.now()),active=privateActivityActive();return `<section class="live-private-card"><span class="live-private-badge">✦ TOP ADD-ON</span><h3>Private Activity</h3><p>Read messages without sharing a new Seen receipt. Your own unread badges still clear. You can still see receipts from people who share them.</p><div class="live-private-state"><span>${active?'On · Future reads stay private':entitled?'Off · Read receipts are shared':'Locked · Purchase coming soon'}</span>${entitled?`<button class="live-outline" data-live="toggle-private-activity" aria-pressed="${active}">${active?'Turn off':'Turn on'}</button>`:`<button class="live-outline" data-live="premium">Explore add-on</button>`}</div><small>Earlier Seen receipts remain visible. Online status and last seen are not shown in this beta. Billing is not active yet.</small></section>`}
  async function togglePrivateActivity(){if(!state.privateEntitlement||new Date(state.privateEntitlement.expires_at).getTime()<=Date.now()){state.view='premium';return render()}
    const hide_activity=!privateActivityActive(),path='/rest/v1/spark_activity_preferences';
    try{const rows=state.activityPrivacy?await api(`${path}?owner_id=eq.${state.user.id}`,'PATCH',{hide_activity},{Prefer:'return=representation'}):await api(path,'POST',{owner_id:state.user.id,hide_activity},{Prefer:'return=representation'});
      if(!rows?.length)throw Error('Setting was not saved.');state.activityPrivacy=rows[0];state.notice=hide_activity?'Private Activity is on for future reads.':'Read receipts are on for new messages.';render()
    }catch(error){notify(error.message)}}
  function activityEvents(){const own=state.user.id,events=[];
    state.connections.forEach(c=>{const name=person(otherId(c)).name;
      if(c.requester_id===own)events.push({type:'sent',date:c.created_at,label:`Intro sent to ${name}`,detail:c.status==='pending'?'Waiting for a reply':`Status: ${c.status}`});
      else events.push({type:'received',date:c.created_at,label:`Intro received from ${name}`,detail:c.status==='pending'?'Awaiting your decision':`Status: ${c.status}`});
      if(c.accepted_at)events.push({type:'match',date:c.accepted_at,label:`Matched with ${name}`,detail:'You can chat now.'});
      if(c.declined_at)events.push({type:'passed',date:c.declined_at,label:`Intro declined · ${name}`,detail:'No conversation was started.'});
    });
    state.passes.forEach(p=>events.push({type:'passed',date:p.created_at,label:`Passed ${person(p.target_id).name}`,detail:'You chose to move on.'}));
    state.chatHistory.forEach(c=>events.push({type:'chats',date:c.first_message_at,label:`Chat started with ${person(otherId(state.connections.find(x=>x.id===c.connection_id)||{})).name}`,detail:`${c.message_count} messages in this conversation`}));
    state.blocks.filter(b=>b.blocker_id===own).forEach(b=>events.push({type:'blocked',date:b.created_at,label:`Blocked ${b.blocked_name||'member'}`,detail:'They cannot contact you.'}));
    return events.filter(e=>e.date).sort((a,b)=>new Date(b.date)-new Date(a.date));
  }
  function activityHistoryHtml(){const events=activityEvents(),own=state.user.id,tabs=[['timeline','Timeline'],['sent','Sent'],['received','Received'],['passed','Passed'],['chats','Chats'],['blocked','Blocked'],['gifts','Gifts']];const visible=state.historyTab==='timeline'?events:events.filter(e=>e.type===state.historyTab);return `<section class="live-history"><div class="live-history-heading"><span class="live-kicker">YOUR STORY</span><h2>Activity history</h2><p>Only you can see this history. New actions receive a date when they happen.</p></div><div class="live-history-stats"><div><strong>${state.connections.filter(c=>c.requester_id===own).length}</strong><span>Intros sent</span></div><div><strong>${state.connections.filter(c=>c.status==='accepted').length}</strong><span>Matches</span></div><div><strong>${state.chatHistory.length}</strong><span>Chats</span></div><div><strong>${state.passes.length}</strong><span>Passed</span></div></div><div class="live-history-tabs" role="tablist">${tabs.map(([id,label])=>`<button role="tab" aria-selected="${state.historyTab===id}" data-live="history-tab" data-id="${id}" class="${state.historyTab===id?'active':''}">${label}</button>`).join('')}</div>${state.historyTab==='gifts'?'<div class="live-history-empty"><strong>No gifts yet</strong><p>Gifts will appear here after payment and recipient controls are ready. Nothing is being charged.</p></div>':visible.length?`<div class="live-history-list">${visible.map(e=>`<article><time>${esc(new Date(e.date).toLocaleDateString([],{day:'numeric',month:'short',year:'numeric'}))}</time><div><strong>${esc(e.label)}</strong><p>${esc(e.detail)}</p></div></article>`).join('')}</div>`:`<div class="live-history-empty"><strong>No ${esc(state.historyTab)} activity yet</strong><p>New activity will appear with its date here.</p></div>`}<small>Older accepted matches predate acceptance tracking and show their intro date only.</small></section>`}
  function profileScreen(){const p=state.profile;shell(`<div class="live-page"><div class="live-header"><span class="live-kicker">YOUR SPACE</span><h1 id="profileTitle">My profile</h1><p>Choose what you share with the people you meet.</p></div><details class="pilot-panel"><summary>☰ Appearance & privacy</summary><label>Theme <select id="colorMode"><option value="system">Device</option><option value="light">Light</option><option value="dark">Dark</option></select></label><label><input id="shareActivity" type="checkbox"> Share online and last seen with matches who also share theirs</label></details>${launchPanel()}<button class="free-tip" data-tour="tips">Profile workshop · Photos, prompts &amp; first impressions ↗</button><div class="live-profile"><div class="live-profile-banner">${photoMarkup(p)}</div><h2>${esc(p.name)}, ${esc(p.age)}</h2><p>⌖ ${esc(p.city)} · ${esc(p.goal)}</p><blockquote>${esc(p.bio||'Tell people a little about yourself.')}</blockquote>${personalityHtml(p)}<div class="live-row"><button class="live-primary" data-live="edit-profile">Edit profile</button><button class="live-outline" data-live="safety">Safety & privacy</button>${state.isModerator?'<button class="live-outline" data-live="moderation">Review reports</button>':''}<button class="live-outline" data-view="premium">Vibely Plus</button><button class="live-outline" data-live="sign-out">Sign out</button></div>${privateActivityCard()}${activityHistoryHtml()}<section id="ownerMemberNotices" class="live-private-card" aria-label="Spark updates"></section><small>Verification and payments are not active in this beta.</small></div>${photoGalleryHtml(p)}${socialEditorHtml()}</div>`)}
  function safetyScreen(){const matches=state.connections.filter(c=>c.status==='accepted');shell(`<div class="live-page"><div class="live-header"><span class="live-kicker">STAY IN CONTROL</span><h1>Safety & privacy</h1><p>Manage who can contact you. A blocked member cannot see your profile or photos.</p></div><div class="live-columns"><section class="live-list"><h2>Blocked members <span>${state.blocks.filter(b=>b.blocker_id===state.user.id).length}</span></h2>${state.blocks.filter(b=>b.blocker_id===state.user.id).map(b=>`<article class="live-item"><span class="live-item-avatar">⊘</span><div><h3>${esc(b.blocked_name)}</h3><p>Blocked from your profile and messages.</p><button class="live-outline" data-live="unblock" data-id="${esc(b.blocked_id)}">Unblock</button></div></article>`).join('')||'<p class="live-muted">You have not blocked anyone.</p>'}</section><section class="live-list"><h2>Matches <span>${matches.length}</span></h2>${matches.map(c=>`<article class="live-item"><span class="live-item-avatar">♡</span><div><h3>${esc(person(otherId(c)).name)}</h3><p>You can end this match at any time.</p><button class="live-outline" data-live="end-match" data-id="${esc(c.id)}">End match</button></div></article>`).join('')||'<p class="live-muted">No active matches yet.</p>'}</section></div><section class="live-visibility-zone"><h2>Discovery visibility</h2><p>${state.pausedIds.includes(state.user.id)?'Your profile is hidden from new people. Existing matches can still chat.':'Your profile can appear to other signed-in members.'}</p><button class="live-outline" data-live="toggle-discovery">${state.pausedIds.includes(state.user.id)?'Resume discovery':'Pause discovery'}</button></section><section class="live-delete-zone"><h2>Delete your account</h2><p>Remove your Spark account and its data permanently.</p><button class="live-danger" data-live="delete-account">Delete account</button></section><button class="live-switch" data-live="profile">← Back to profile</button></div>`)}
  function pausedScreen(){shell(`<div class="live-page"><div class="live-header"><span class="live-kicker">ACCOUNT REVIEW</span><h1>Your profile is paused</h1><p>Your profile and photos are hidden while the Spark team reviews your account. Matching and chat are unavailable during this review.</p></div><div class="live-empty">⊘<h2>Account under review</h2><p>Sign out and contact the Spark team if you believe this is a mistake.</p><button class="live-outline" data-live="sign-out">Sign out</button></div></div>`)}
  function moderationScreen(){if(!state.isModerator){state.view='profile';return profileScreen()}const reports=[...state.reports].sort((a,b)=>(a.status==='pending'?0:1)-(b.status==='pending'?0:1)||new Date(b.created_at)-new Date(a.created_at));shell(`<div class="live-page"><div class="live-header"><span class="live-kicker">SPARK SAFETY</span><h1>Review reports</h1><p>Investigate reports before acting. Pausing a profile hides it and stops its chats until restored.</p></div><div class="live-moderation">${reports.map(report=>{const paused=state.suspensions.includes(report.reported_id),p=person(report.reported_id);return `<article class="live-report"><div class="live-report-top"><strong>${esc(p.name)}</strong><span class="live-status ${esc(report.status)}">${esc(report.status)}</span><span class="live-status">${esc(report.category||'Other')}</span>${paused?'<span class="live-status paused">Profile paused</span>':''}</div><small>Reported ${esc(new Date(report.created_at).toLocaleString())} · Account ${esc(report.reported_id.slice(0,8))}</small><p>${esc(report.reason)}</p>${report.message_excerpt?`<blockquote class="live-report-preview"><strong>Reported message</strong><br>${esc(report.message_excerpt)}</blockquote>`:''}${report.media_path?`<div class="live-report-media"><strong>Reported ${esc(report.media_kind||'media')}</strong><div class="live-media" id="liveMedia-${esc(report.id)}">${attachmentMarkup({id:report.id,attachment_path:report.media_path,attachment_kind:report.media_kind})}</div></div>`:''}<div class="live-row">${report.status==='pending'?`<button class="live-outline" data-live="review-report" data-id="${esc(report.id)}">Mark reviewed</button><button class="live-outline" data-live="dismiss-report" data-id="${esc(report.id)}">Dismiss report</button>`:''}${paused?`<button class="live-outline" data-live="restore-member" data-id="${esc(report.reported_id)}">Restore profile</button>`:`<button class="live-danger" data-live="pause-member" data-id="${esc(report.reported_id)}">Pause profile</button>`}</div></article>`}).join('')||'<div class="live-empty">✓<h2>No reports yet</h2><p>New member reports will appear here.</p></div>'}</div><button class="live-switch" data-live="profile">← Back to profile</button></div>`)}
  async function triageReport(id,status){if(!state.isModerator)return;const report=state.reports.find(r=>r.id===id);if(!report||report.status!=='pending')return;const rows=await api(`/rest/v1/spark_reports?id=eq.${encodeURIComponent(id)}&status=eq.pending`,'PATCH',{status,reviewed_by:state.user.id,reviewed_at:new Date().toISOString()},{Prefer:'return=representation'});if(!rows.length)throw Error('Report was already updated.');state.notice=status==='dismissed'?'Report dismissed.':'Report marked reviewed.';await load()}
  async function pauseMember(id){if(!state.isModerator||id===state.user.id||state.suspensions.includes(id))return;if(!await askConfirm('Pause this profile?','The member will disappear from discovery and chats will stop for both people. Review the report before proceeding.','Pause profile'))return;await api('/rest/v1/spark_suspended_profiles','POST',{user_id:id,moderator_id:state.user.id});state.notice='Profile paused. Review and resolve the related report.';await load()}
  async function restoreMember(id){if(!state.isModerator||!state.suspensions.includes(id))return;if(!await askConfirm('Restore this profile?','The member will be visible again and previous matches can chat.','Restore profile'))return;await api(`/rest/v1/spark_suspended_profiles?user_id=eq.${encodeURIComponent(id)}`,'DELETE');state.notice='Profile restored.';await load()}

  const offers={
    Spotlight:'Boost your position in eligible Discover results for 24 hours, once during launch. Filters and blocks still apply.',
    'Wingman Assist':'Ask the Vibely team for one optional introduction per pending Like. Matched chat also includes free writing prompts.',
    Gifts:'Send a virtual bouquet with an intro or add a free gift to a matched chat.',
    Plus:'First level of discovery priority.',
    Gold:'Higher priority than Plus in eligible results.',
    Signature:'Top membership priority in discovery.',
    'Private Activity':'Control when others see your recent activity. Requires activation.',
    Verification:'Register interest in a future identity review. Signing up does not grant a badge.'
  };
  function launchPanel(){
    return `<section class="launch-panel"><small>FREE DURING LAUNCH</small><h2>Wingman &amp; Boost</h2>
      <p>Chat live after you match. Get help with a first hello or give your profile a little more visibility.</p>
      <div class="live-row"><button class="live-primary" data-live="launch-wing">Wingman Assist</button><button class="live-outline" data-live="launch-boost">Boost my profile</button><button class="live-outline" data-view="premium">Packages &amp; coupons</button></div></section>`
  }
  function assistBox(c,sent){
    const a=state.assists?.find(x=>x.connection_id===c.id);
    if(a?.reply)return `<details class="team-note"><summary>Read Vibely Wingman’s introduction</summary><p>${esc(a.reply)}</p></details>`;
    return !sent?'':a?'<small>With the Vibely team for review</small>':`<button class="live-outline" data-live="launch-ask" data-id="${c.id}">Ask Wingman</button>`
  }
  async function launchScreen(){
    const uid=state.user.id;
    shell(`<div class="live-page"><div class="live-header"><span class="live-kicker">FREE LAUNCH</span><h1>Packages &amp; rewards</h1><p>No card, charges or automatic renewal. Join early with one email for a chance at substantial discounts. Rates and eligibility will be announced before paid plans begin.</p></div><div id="launchOffers">Checking your access…</div><button class="live-outline" data-view="profile">Back to profile</button></div>`);
    const host=$('#launchOffers');
    try{
      const [claims,assignments,plans]=await Promise.all(['spark_launch_claims?select=item,claimed_at','spark_admin_packages?select=package,expires_at','spark_member_plans?select=tier,expires_at'].map(path=>api('/rest/v1/'+path+'&user_id=eq.'+uid)));
      if(!host?.isConnected||state.user?.id!==uid)return;
      const claim=item=>claims.find(c=>c.item===item);
      host.innerHTML=`<section class="launch-panel"><h2>Founding member offer</h2>${claim('EARLY')?'EARLY saved · Your interest is registered. No discount amount is guaranteed.':'<p>Use coupon EARLY to register for launch offers.</p><button class="live-primary" data-live="launch-code">Enter coupon</button>'}</section>
        <div class="offer-grid">${Object.entries(offers).map(([item,description])=>{
          const trial=claim(item),boost=item==='Spotlight',plan=['Plus','Gold','Signature'].includes(item);
          const active=plan?plans.find(x=>x.tier===item):item==='Private Activity'?state.privateEntitlement:assignments.find(x=>x.package===item);
          const until=Math.max(Date.parse(active?.expires_at)||0,boost&&trial?Date.parse(trial.claimed_at)+86400000:0);
          const free=['Wingman Assist','Gifts'].includes(item);
          const status=until>Date.now()?'Active until '+new Date(until).toLocaleString():free?'Free to use':trial?boost?'Trial used':'Interest saved':boost?'Free trial':'Early access list';
          const action=boost?'boost':item==='Wingman Assist'?'wing':item==='Gifts'?'gifts':'interest';
          return `<article><small>${esc(status)}</small><h2>${item}</h2><p>${description}</p>${free||(!trial&&until<=Date.now())?`<button class="live-outline" data-live="launch-${action}" data-id="${item}">${boost?'Start boost':free?'Open':'Register interest'}</button>`:''}</article>`
        }).join('')}</div>`;
    }catch{if(host?.isConnected)host.innerHTML='<p>Unable to check your packages.</p><button class="live-outline" data-view="premium">Retry</button>'}
  }
  async function launchAction(action,id){
    const uid=state.user?.id;
    if(!uid||!state.profile){if(!uid)notify('Sign in to choose your city.');else $('#liveProfileForm input[name=city]')?.focus();return}
    if(action==='launch-location'){
      if(editingProfile)return $('#liveProfileForm input[name=city]')?.focus();
      if(await askConfirm('Your city · '+state.profile.city,'Edit the city and state shown on your profile. To search another area, open Discover → Filters.','Edit city')){
        await act('edit-profile');const field=$('#liveProfileForm input[name=city]');field?.focus();field?.select()
      }return
    }
    if(action==='launch-wing'){
      state.view='likes';await load();$('#wingRequests')?.scrollIntoView({block:'center'});return
    }
    if(action==='launch-gifts'){state.view='chats';state.activeChat=null;await load();return}
    if(action==='launch-ask'){
      if(!state.connections.some(c=>c.id===id&&c.status==='pending'&&c.requester_id===uid))return;
      const pitch=await askText('Ask Vibely Wingman','Share a hobby or a detail about yourself. The team can write one labelled note on this pending Like. Your note may be visible to the recipient. Leave out contact details.',250);
      if(!pitch||state.user?.id!==uid)return;
      if(pitch.trim().length<2)return notify('Please add a little more detail.');
      await api('/rest/v1/spark_assists','POST',{connection_id:id,pitch});
      state.notice='Wingman request saved for review.';return await load()
    }
    let item=id;
    if(action==='launch-code'){
      const code=await askText('Launch coupon','Enter your early member code.',32);
      if(!code)return;
      if(code.trim().toUpperCase()!=='EARLY')return notify('Unknown coupon. Check your code.');
      item='EARLY'
    }else if(action==='launch-boost'){
      if(state.pausedIds.includes(uid))return notify('Resume discovery before starting a boost.');
      if(!await askConfirm('Start your free Spotlight?',offers.Spotlight,'Start 24 hours'))return;
      item='Spotlight'
    }else if(action!=='launch-interest'||!Object.hasOwn(offers,item))return;
    if(state.user?.id!==uid)return;
    try{await api('/rest/v1/spark_launch_claims','POST',{user_id:uid,item});state.notice=item==='Spotlight'?'Your free boost has started.':'Saved to your account.'}
    catch(e){if(e.code!=='23505'&&e.status!==409)throw e;state.notice='Already registered. Check your package status below.'}
    state.view='premium';return launchScreen()
  }

  function premiumScreen(){return launchScreen()}
  function render(){if(!$('#viewRoot'))return;if(state.authMode==='recovery-update'||!state.user)return authScreen();if(!state.profile||editingProfile)return setupScreen();if(state.suspensions.includes(state.user.id)&&state.view!=='moderation')return pausedScreen();({discover:discoverScreen,groups:groupsScreen,likes:likesScreen,chats:chatsScreen,profile:profileScreen,safety:safetyScreen,moderation:moderationScreen,premium:premiumScreen}[state.view]||discoverScreen)()}
  async function load(){requireSignedIn();const [profiles,connections,links,photos,blocks,moderators,suspensions,preferences,pauses]=await Promise.all([api('/rest/v1/spark_profiles?select=id,name,age,gender,city,bio,goal,photo_path,interests,prompt_question,prompt_answer,created_at&order=created_at.desc,id.asc&limit=200'),api('/rest/v1/spark_connections?select=*&order=created_at.desc&limit=200'),api('/rest/v1/spark_social_links?select=id,owner_id,platform,url,visibility&order=platform.asc&limit=500'),api('/rest/v1/spark_profile_photos?select=id,owner_id,path,slot&order=slot.asc&limit=800'),api('/rest/v1/spark_blocks?select=blocker_id,blocked_id,blocked_name,created_at&limit=500'),api(`/rest/v1/spark_moderators?select=user_id&user_id=eq.${state.user.id}`),api('/rest/v1/spark_suspended_profiles?select=user_id&limit=1000'),api(`/rest/v1/spark_discovery_preferences?select=owner_id,min_age,max_age,gender_filter,city_only,goal_filter&owner_id=eq.${state.user.id}`),api('/rest/v1/spark_discovery_pauses?select=user_id&limit=1000')]);const [activityRows,entitlementRows]=await Promise.all([api(`/rest/v1/spark_activity_preferences?select=owner_id,hide_activity,changed_at&owner_id=eq.${state.user.id}`),api(`/rest/v1/spark_private_activity_entitlements?select=user_id,expires_at&user_id=eq.${state.user.id}`)]);state.activityPrivacy=activityRows[0]||null;state.privateEntitlement=entitlementRows[0]||null;state.preferences=preferences[0]||{...defaultPreferences};state.pausedIds=pauses.map(p=>p.user_id);state.profiles=profiles;state.profileOffset=profiles.length;state.moreProfiles=profiles.length===200;const weights=await api('/rest/v1/rpc/spark_discovery_weights','POST',{});state.discoveryWeights=Object.fromEntries(weights.map(w=>[w.profile_id,w.boost]));state.connections=connections;state.assists=[];if(connections.some(c=>c.status==='pending'))state.assists=await api('/rest/v1/spark_assists?select=connection_id,reply&connection_id=in.('+connections.filter(c=>c.status==='pending').map(c=>c.id).join(',')+')').catch(()=>[]);state.chatPrefs=await api(`/rest/v1/spark_chat_preferences?select=owner_id,connection_id,pinned,muted&owner_id=eq.${state.user.id}`);[state.passes,state.chatHistory]=await Promise.all([api(`/rest/v1/spark_profile_passes?select=owner_id,target_id,created_at&owner_id=eq.${state.user.id}&order=created_at.desc&limit=500`),api('/rest/v1/rpc/spark_my_chat_history','POST',{})]); state.links=links;state.photos=photos;state.blocks=blocks;state.isModerator=moderators.some(m=>m.user_id===state.user.id);state.suspensions=suspensions.map(s=>s.user_id);state.reports=state.isModerator?await api('/rest/v1/spark_reports?select=id,reporter_id,reported_id,reason,category,message_excerpt,media_path,media_kind,created_at,status&order=created_at.desc&limit=200'):[];await loadUnread();if(state.view==='chats'){await loadChatSummaries();await loadMessages()}render()}
  async function loadUnread(){if(!state.user||!state.profile)return;const userId=state.user.id;
    const [rows,views]=await Promise.all([api(`/rest/v1/spark_messages?select=id,connection_id&sender_id=neq.${state.user.id}&read_at=is.null&limit=1000`),api(`/rest/v1/spark_message_views?select=message_id&viewer_id=eq.${state.user.id}&limit=1000`)]);
    if(state.user?.id!==userId)return;const seen=new Set(views.map(v=>v.message_id));state.unread={};rows.forEach(m=>{if(!seen.has(m.id))state.unread[m.connection_id]=(state.unread[m.connection_id]||0)+1});setNav();updateChatList()
  }
  async function loadChatSummaries(){const userId=state.user?.id;const rows=await api('/rest/v1/spark_messages?select=connection_id,sender_id,body,created_at&order=created_at.desc&limit=500');if(state.user?.id!==userId)return;state.latestMessages={};rows.forEach(m=>{if(!state.latestMessages[m.connection_id])state.latestMessages[m.connection_id]=m});updateChatList()}
  async function loadMessages(){const request=++chatRequest,userId=state.user?.id;const accepted=sortedChats();const id=accepted.find(c=>c.id===state.activeChat)?.id;if(!id){state.activeChat=null;state.messages=[];messageConnection=null;hasOlderMessages=false;state.reactions=[];return}state.activeChat=id;
    const [messages,views,reactions]=await Promise.all([api(`/rest/v1/spark_messages?select=id,connection_id,sender_id,body,attachment_path,attachment_kind,attachment_mime,created_at,read_at&connection_id=eq.${encodeURIComponent(id)}&order=created_at.desc,id.desc&limit=200`),api(`/rest/v1/spark_message_views?select=message_id&viewer_id=eq.${state.user.id}&connection_id=eq.${encodeURIComponent(id)}&limit=1000`),api(`/rest/v1/spark_message_reactions?select=message_id,connection_id,user_id,emoji&connection_id=eq.${encodeURIComponent(id)}&limit=1000`)]);
    if(request!==chatRequest||state.user?.id!==userId||state.activeChat!==id||state.view!=='chats')return;
    const sameConversation=messageConnection===id;
    if(!sameConversation){hasOlderMessages=messages.length===200;olderInFlight=null;}
    state.messages=sameConversation?mergeMessages(state.messages,messages):messages.reverse();messageConnection=id;state.reactions=reactions;if(document.hidden)return;
    const seen=new Set(views.map(v=>v.message_id));const fresh=messages.filter(m=>m.sender_id!==state.user.id&&!m.read_at&&!seen.has(m.id));
    if(!fresh.length)return;
    if(!privateActivityActive()){
      const ids=fresh.map(m=>m.id).join(',');
      try{await api(`/rest/v1/spark_messages?id=in.(${ids})&connection_id=eq.${encodeURIComponent(id)}&sender_id=neq.${state.user.id}&read_at=is.null`,'PATCH',{read_at:new Date().toISOString()});fresh.forEach(m=>m.read_at=new Date().toISOString())}
      catch(error){if(!/read receipts are hidden/i.test(error.message))throw error}
    }
    await api('/rest/v1/spark_message_views','POST',fresh.map(m=>({message_id:m.id,connection_id:id,viewer_id:state.user.id})),{Prefer:'resolution=ignore-duplicates'});
    await loadUnread()
  }

  async function restore(){
    const fragment=new URLSearchParams(location.hash.slice(1));
    if(window.pilot)state.session=window.pilot.session();
    else if(fragment.has('access_token')||fragment.has('error')||fragment.has('error_description')){
      history.replaceState(null,'',location.pathname+location.search);
      if(fragment.has('error')){state.authMode='login';state.notice=fragment.get('error_description')||'This email link has expired. Request another link.';return render()}
      const access_token=fragment.get('access_token'),refresh_token=fragment.get('refresh_token'),expires_in=Number(fragment.get('expires_in'));
      if(!access_token||!refresh_token||!Number.isFinite(expires_in)||expires_in<=0){state.notice='This email link is invalid. Request another link.';return render()}
      saveSession(null);
      state.session={access_token,refresh_token,expires_in,expires_at:Math.floor(Date.now()/1000)+expires_in};
      if(fragment.get('type')==='recovery'){
        state.authMode='recovery-update';
        try{state.user=await api('/auth/v1/user');return render()}catch{state.session=null;state.user=null;state.authMode='login';state.notice='This reset link has expired. Request another link.';return render()}
      }
      saveSession(state.session);state.notice='Your email is confirmed. Complete your profile or continue exploring.';
    }else{try{state.session=JSON.parse(localStorage.getItem('spark-live-session')||'null')}catch{saveSession(null)}}
    if(!state.session)return render();
    try{
      if(Date.now()>((state.session.expires_at||0)-60)*1000)await renewSession();
      state.user=await api('/auth/v1/user');
    }catch(error){
      if([400,401,403].includes(error.status)){
        saveSession(null);
        state.user=null;
        state.profile=null;
        return notify('Your session expired. Sign in again.');
      }
      return showStartupRetry();
    }
    try{
      const profiles=await api(`/rest/v1/spark_profiles?select=*&id=eq.${state.user.id}`);
      state.profile=profiles[0]||null;
      if(state.profile)await load();
      else render();
    }catch{showStartupRetry()}
  }
  function showStartupRetry(){
    shell('<div class="live-empty"><h1>Vibely couldn’t load</h1><p>Check your connection and try again.</p><button class="live-primary" data-live="retry-startup">Try again</button></div>');
  }
  const authReturnUrl=()=>location.origin+location.pathname;
  async function requestRecovery(email){if(state.busy)return;state.busy=true;notify('');setBusyForm('liveAuthForm',true);setBusyForm('liveRecoveryForm',true);setBusyForm('liveResetForm',true);try{await api(`/auth/v1/recover?redirect_to=${encodeURIComponent(authReturnUrl())}`,'POST',{email});state.busy=false;setBusyForm('liveRecoveryForm',false);notify('If that email has an account, a reset link is on its way. Check your inbox.')}catch(error){state.busy=false;setBusyForm('liveAuthForm',false);setBusyForm('liveRecoveryForm',false);setBusyForm('liveResetForm',false);setBusyForm('liveProfileForm',false);setBusyForm('liveResendForm',false);notify(error.message)}}
  async function updatePassword(password,confirmation){if(password!==confirmation)return notify('Passwords do not match.');if(password.length<8)return notify('Use at least 8 characters.');if(state.busy)return;state.busy=true;notify('');setBusyForm('liveAuthForm',true);setBusyForm('liveRecoveryForm',true);setBusyForm('liveResetForm',true);try{await api('/auth/v1/user','PUT',{password});try{await api('/auth/v1/logout?scope=local','POST',{})}catch{}saveSession(null);state.user=null;state.profile=null;state.authMode='login';state.busy=false;render();notify('Password changed. Sign in with your new password.')}catch(error){state.busy=false;setBusyForm('liveAuthForm',false);setBusyForm('liveRecoveryForm',false);setBusyForm('liveResetForm',false);setBusyForm('liveProfileForm',false);setBusyForm('liveResendForm',false);notify(error.message)}}

  async function resendConfirmation(email){if(state.busy)return;if(Date.now()<state.resendAvailableAt)return notify('Please wait about a minute before requesting another email.');state.busy=true;state.pendingEmail=email;notify('');setBusyForm('liveResendForm',true);try{await api(`/auth/v1/resend?redirect_to=${encodeURIComponent(authReturnUrl())}`,'POST',{email,type:'signup'});state.resendAvailableAt=Date.now()+60000;state.busy=false;setBusyForm('liveResendForm',false);notify('If this account needs confirmation, a new link is on its way. Check your inbox and spam folder.')}catch(error){state.busy=false;setBusyForm('liveAuthForm',false);setBusyForm('liveRecoveryForm',false);setBusyForm('liveResetForm',false);setBusyForm('liveProfileForm',false);setBusyForm('liveResendForm',false);notify(error.message)}}
  async function submitAuth(form){if(state.busy)return;const email=form.email.value.trim(),password=form.password.value,signup=state.authMode==='signup';state.busy=true;notify('');setBusyForm('liveAuthForm',true);setBusyForm('liveRecoveryForm',true);setBusyForm('liveResetForm',true);try{const result=await api(signup?`/auth/v1/signup?redirect_to=${encodeURIComponent(authReturnUrl())}`:'/auth/v1/token?grant_type=password','POST',{email,password});if(!result.access_token){state.busy=false;state.pendingEmail=email;state.authMode='confirm';render();return notify('We sent a confirmation link if this email needs one.')}saveSession({...result,expires_at:Math.floor(Date.now()/1000)+result.expires_in});state.user=result.user;const profiles=await api(`/rest/v1/spark_profiles?select=*&id=eq.${state.user.id}`);state.profile=profiles[0]||null;state.busy=false;if(state.profile)await load();else render()}catch(error){state.busy=false;setBusyForm('liveAuthForm',false);if(state.user)return showStartupRetry();if(/email not confirmed/i.test(error.message)){state.pendingEmail=email;state.authMode='confirm';render();return notify('Confirm your email before signing in.')}notify(error.code==='invalid_credentials'?'The email or password was not accepted. Check both, or use Forgot password below to reset your password.':error.message)}}

  async function submitProfile(form){if(state.busy)return;const data=new FormData(form),age=Number(data.get('age')),interests=data.getAll('interest').map(String),prompt_question=String(data.get('prompt_question')||''),prompt_answer=prompt_question?String(data.get('prompt_answer')||'').trim():'';if(!Number.isInteger(age)||age<18||age>100)return notify('You must be 18 or older to use Vibely.');if(interests.length>5||new Set(interests).size!==interests.length||interests.some(v=>!interestOptions.includes(v)))return notify('Choose up to five different interests.');if(prompt_question&&!promptOptions.includes(prompt_question))return notify('Choose a listed conversation prompt.');if(prompt_answer.length>180||(prompt_answer&&!prompt_question))return notify('Choose a prompt and keep your answer under 180 characters.');if(String(data.get('city')).trim().length<2||[String(data.get('city')).trim(),data.get('region')].filter(Boolean).join(', ').length>80)return notify('Enter a city and keep the city and state within 80 characters.');state.busy=true;setBusyForm('liveProfileForm',true);try{const rows=await api('/rest/v1/spark_profiles','POST',{id:state.user.id,name:String(data.get('name')).trim(),age,gender:String(data.get('gender')),city:[String(data.get('city')).trim(),data.get('region')].filter(Boolean).join(', '),bio:String(data.get('bio')).trim(),goal:String(data.get('goal')),interests,prompt_question,prompt_answer},{Prefer:'resolution=merge-duplicates,return=representation'});if(!rows?.length)throw Error('Profile was not saved. Please try again.');state.profile=rows[0];editingProfile=false;state.busy=false;state.view='discover';state.notice='';await load()}catch(error){state.busy=false;setBusyForm('liveAuthForm',false);setBusyForm('liveRecoveryForm',false);setBusyForm('liveResetForm',false);setBusyForm('liveProfileForm',false);setBusyForm('liveResendForm',false);notify(error.message)}}

  async function submitPhoto(form){const file=form.querySelector('input[name="photo"]').files[0];if(!file)return notify('Choose a photo first.');if(state.busy)return;if(navigator.onLine===false)return notify('You are offline. Reconnect and try uploading your photo again.');
    const own=galleryFor(state.user.id),slot=[0,1,2,3].find(i=>!own.some(photo=>photo.slot===i));if(slot===undefined)return notify('You can add up to four photos.');
    state.busy=true;let path=null,record=null,saved=false;setBusyForm('livePhotoForm',true);notify('Preparing your photo…');try{const blob=await photoBlob(file);path=`${state.user.id}/${crypto.randomUUID()}.webp`;
      await storageRequest(`spark-profile-photos/${storagePath(path)}`,'POST',blob,'image/webp');
      const rows=await api('/rest/v1/spark_profile_photos','POST',{owner_id:state.user.id,path,slot},{Prefer:'return=representation'});record=rows[0];if(!record)throw Error('Could not save gallery photo.');
      state.photos.push(record);
      saved=true;
      state.notice='Photo added to your gallery.';
      if (!state.profile.photo_path) {
        try {
          const updated = await api('/rest/v1/spark_profiles?id=eq.' + state.user.id, 'PATCH', {photo_path:path}, {Prefer:'return=representation'});
          if (!updated.length) throw Error('Cover update was not confirmed.');
          state.profile=updated[0];
          state.profiles=state.profiles.map(profile => profile.id === state.user.id ? state.profile : profile);
        } catch {
          state.notice='Photo saved. Refresh to check your cover, or choose Make cover in your gallery.';
        }
      }
    } catch(error) {
      if(path && !record && error.status >= 400 && error.status < 500) {
        await storageRequest('spark-profile-photos','DELETE',JSON.stringify({prefixes:[path]}),'application/json').catch(()=>{});
      }
      notify(error.message||'Photo upload failed. Please try again.');
    }finally{state.busy=false;if(saved)render();else setBusyForm('livePhotoForm',false)}
  }
  async function removePhoto(id){const photo=state.photos.find(p=>p.id===id&&p.owner_id===state.user.id);if(!photo||!await askConfirm('Remove this photo?','This removes it from your profile gallery.','Remove photo'))return;
    if(state.profile.photo_path===photo.path){const next=galleryFor(state.user.id).find(p=>p.id!==id);const updated=await api(`/rest/v1/spark_profiles?id=eq.${state.user.id}`,'PATCH',{photo_path:next?.path||null},{Prefer:'return=representation'});if(!updated.length)throw Error('Could not change the cover photo.');state.profile=updated[0];state.profiles=state.profiles.map(p=>p.id===state.user.id?state.profile:p)}
    await api(`/rest/v1/spark_profile_photos?id=eq.${id}&owner_id=eq.${state.user.id}`,'DELETE');state.photos=state.photos.filter(p=>p.id!==id);forgetPhoto({id:state.user.id,photo_path:photo.path});
    await storageRequest('spark-profile-photos','DELETE',JSON.stringify({prefixes:[photo.path]}),'application/json');state.notice='Photo removed.';render();
  }
  async function setCover(id){const photo=state.photos.find(p=>p.id===id&&p.owner_id===state.user.id);if(!photo)return;const rows=await api(`/rest/v1/spark_profiles?id=eq.${state.user.id}`,'PATCH',{photo_path:photo.path},{Prefer:'return=representation'});if(!rows.length)throw Error('Could not set cover photo.');state.profile=rows[0];state.profiles=state.profiles.map(p=>p.id===state.user.id?state.profile:p);state.notice='Cover photo updated.';render()}
  async function submitFilters(form){const data=new FormData(form),min=Number(data.get('min_age')),max=Number(data.get('max_age')),gender=String(data.get('gender_filter')),goal=String(data.get('goal_filter'));if(!Number.isInteger(min)||!Number.isInteger(max)||min<18||max>100||min>max)return notify('Choose a valid age range from 18 to 100.');if(!['All','Woman','Man','Nonbinary','Prefer not to say'].includes(gender)||!['All','Friends first','Open to a serious relationship','Getting to know people'].includes(goal))return notify('Choose a valid preference.');try{const rows=await api('/rest/v1/spark_discovery_preferences?on_conflict=owner_id','POST',{owner_id:state.user.id,min_age:min,max_age:max,gender_filter:gender,city_only:data.has('city_only'),goal_filter:goal},{Prefer:'resolution=merge-duplicates,return=representation'});state.preferences=rows[0];state.selected=0;state.notice='Discovery preferences saved.';const search=$('#liveDiscoverySearch');if(search){const d=new FormData(search);saveDiscoveryOptions(Object.fromEntries(['region','city','name','interest'].map(k=>[k,String(d.get(k)||'').trim()]))) }render()}catch(error){notify(error.message)}}
  async function toggleDiscovery(){const paused=state.pausedIds.includes(state.user.id);if(paused)await api(`/rest/v1/spark_discovery_pauses?user_id=eq.${state.user.id}`,'DELETE');else await api('/rest/v1/spark_discovery_pauses','POST',{user_id:state.user.id});state.notice=paused?'Discovery resumed.':'Discovery paused. Existing matches can still chat.';await load()}
  async function submitSocial(form){const data=new FormData(form),platform=String(data.get('platform')),visibility=String(data.get('visibility'));if(!platforms.includes(platform)||!Object.hasOwn(visibilityLabels,visibility))return notify('Choose a platform and visibility.');let url;try{url=validatedSocialUrl(platform,data.get('url'))}catch(error){return notify(error.message)}try{await api('/rest/v1/spark_social_links?on_conflict=owner_id,platform','POST',{owner_id:state.user.id,platform,url,visibility},{Prefer:'resolution=merge-duplicates,return=representation'});state.notice='Social link saved with your chosen visibility.';await load()}catch(error){notify(error.message)}}
  async function act(action,id){try{state.notice='';if(action.startsWith('community-'))return await communityRequest(action);if(action.startsWith('launch-'))return await launchAction(action,id);
    if(action==='draft-gift'||action==='draft-video'){
      const match=state.activeChat,input=$('#liveMessageForm input[name=body]');
      if(!input||!state.connections.some(c=>c.id===match&&c.status==='accepted'))return;
      let value='💐 A virtual bouquet for you!';
      if(action==='draft-video'){
        value=await askText('Add a video link','Paste an HTTPS link to a video you have permission to share.',500);
        if(!value)return;
        if(!/^https:\/\/[^\s]+$/.test(value)||!URL.canParse(value))return notify('Enter a valid HTTPS video link.')
      }
      if(!input.isConnected||match!==state.activeChat)return;
      const draft=window.VibelyWingman.appendDraft(input.value,value);
      if(draft===null)return notify('Shorten your message first.');
      input.value=draft;saveDraft();input.focus();return
    }
    if(['skip','like','intro','gift','open-discovery-profile','block','report'].includes(action))$('#memberPeek')?.close?.();if(action==='discovery-mode'){if(!['today','browse','new','focus'].includes(id))return;saveDiscoveryOptions({mode:id});state.selected=0;return render()}if(action==='open-discovery-profile'){const list=discoveryCandidates();const index=list.findIndex(p=>p.id===id);if(index<0)return;const target=list[index].id;state.previousMode=discoveryOptions().mode;saveDiscoveryOptions({mode:'focus'});state.selected=discoveryCandidates().findIndex(p=>p.id===target);return render()}if(action==='retry-startup'){const button=$('[data-live=retry-startup]');if(button)button.disabled=true;return restore()}if(action==='confirm-email'){state.authMode='confirm';return render()}if(action==='forgot-password'){state.authMode='recovery-request';return render()}if(action==='back-to-login'||action==='cancel-reset'){if(action==='cancel-reset'){state.session=null;state.user=null}state.authMode='login';return render()}if(action.startsWith('entry-')){state.authMode=action.slice(6);render();$('#vibely-auth')?.scrollIntoView();return}if(action==='toggle-auth'){state.authMode=state.authMode==='signup'?'login':'signup';render();return}if(action==='sign-out'){drafts.clear();messageConnection=null;editingProfile=false;stopRecording();try{await api('/auth/v1/logout','POST',{})}catch{}saveSession(null);state.user=null;state.profile=null;state.connections=[];state.passes=[];state.chatHistory=[];state.profiles=[];state.unread={};state.latestMessages={};state.messages=[];state.reactions=[];state.chatPrefs=[];state.chatSearch='';state.photos=[];state.blocks=[];state.reports=[];state.suspensions=[];state.preferences=null;state.activityPrivacy=null;state.privateEntitlement=null;state.pausedIds=[];state.isModerator=false;Object.values(state.photoUrls).forEach(url=>URL.revokeObjectURL(url));Object.values(state.mediaUrls).forEach(url=>URL.revokeObjectURL(url));state.mediaUrls={};clearAttachment();state.photoUrls={};state.photoFailed.clear();render();return}if(action==='pick-photo'){return $('#livePhotoAttachment')?.click()}if(action==='take-photo'){return $('#liveCameraAttachment')?.click()}if(action==='emoji-picker'){const picker=$('#liveEmojiPicker');if(picker)picker.hidden=!picker.hidden;return}if(action==='insert-emoji'){const input=$('#liveMessageForm input[name=body]');if(input){input.value=(input.value+id).slice(0,1000);saveDraft();input.focus();$('#liveEmojiPicker').hidden=true}return}if(action==='wingman-suggestion'){requireSignedIn();return insertWingmanSuggestion(id)}if(action==='record-audio'){return recordAudio()}if(action==='remove-attachment'){clearAttachment();return}if(action==='older-messages')return loadOlderMessages();if(action==='cancel-profile'){editingProfile=false;return render()}if(action==='edit-profile'){editingProfile=true;return setupScreen()}if(action==='discover'){state.view='discover';return render()}if(action==='delete-account')return deleteAccount();requireSignedIn();if(action==='profile'){state.view='profile';return render()}if(action==='premium'){state.view='premium';return render()}if(action==='toggle-private-activity')return togglePrivateActivity();if(action==='safety'){state.view='safety';return load()}if(action==='toggle-discovery')return toggleDiscovery();if(action==='moderation'){if(!state.isModerator)return;state.view='moderation';return load()}if(action==='review-report')return triageReport(id,'reviewed');if(action==='dismiss-report')return triageReport(id,'dismissed');if(action==='pause-member')return pauseMember(id);if(action==='restore-member')return restoreMember(id);if(action==='remove-photo')return removePhoto(id);if(action==='cover-photo')return setCover(id);if(action==='view-photo'){const photo=state.photos.find(p=>p.id===id);if(photo){state.galleryIndex[photo.owner_id]=id;render()}return}if(action==='edit-social'){const link=state.links.find(x=>x.id===id&&x.owner_id===state.user.id);if(!link)return;$('#liveSocialPlatform').value=link.platform;$('#liveSocialUrl').value=link.url;$('#liveSocialVisibility').value=link.visibility;$('#liveSocialForm').scrollIntoView({behavior:'smooth',block:'center'});$('#liveSocialUrl').focus();return}if(action==='remove-social'){const link=state.links.find(x=>x.id===id&&x.owner_id===state.user.id);if(!link||!await askConfirm(`Remove ${link.platform}?`,'This removes the link from your profile. You can add it again later.','Remove link'))return;await api(`/rest/v1/spark_social_links?id=eq.${encodeURIComponent(id)}&owner_id=eq.${state.user.id}`,'DELETE',null,{Prefer:'return=representation'});state.notice='Social link removed.';return load()}if(action==='skip'){const list=discoveryCandidates(),p=list.find(q=>q.id===id);if(!p)return;await api('/rest/v1/spark_profile_passes','POST',{owner_id:state.user.id,target_id:p.id});state.passes.unshift({owner_id:state.user.id,target_id:p.id,created_at:new Date().toISOString()});state.selected=0;return render()}if(action==='history-tab'){if(!['timeline','sent','received','passed','chats','blocked','gifts'].includes(id))return;state.historyTab=id;return render()}if(['intro','like','gift'].includes(action)){if(state.sendingIntro)return;state.sendingIntro=true;try{const list=discoveryCandidates();const p=list.find(q=>q.id===id);if(!p)return;const intro=action==='like'?'♥ Liked your profile':action==='gift'?(await askConfirm('Send a virtual gift to '+p.name+'?', 'A free virtual bouquet will arrive in Likes & intros. Chat starts if they accept.','Send flowers')?'💐 Sent you a virtual bouquet':''):await askText(`Say hello to ${p.name}`,p.prompt_answer?('Reply to their thought: '+p.prompt_answer):'A thoughtful note makes it easier to start a conversation.',300);if(!intro)return;await api('/rest/v1/spark_connections','POST',{requester_id:state.user.id,recipient_id:p.id,intro,status:'pending'});state.selected=0;state.notice='Sent. See your request in Likes.';state.view='likes';return await load()}finally{state.sendingIntro=false}}if(action==='accept'||action==='decline'){const status=action==='accept'?'accepted':'declined';const rows=await api(`/rest/v1/spark_connections?id=eq.${encodeURIComponent(id)}&status=eq.pending`,'PATCH',{status},{Prefer:'return=representation'});if(!rows.length)throw Error('That request is no longer pending.');if(action==='accept'){state.view='chats';state.activeChat=id}return await load()}if(action==='pin-chat'||action==='mute-chat'){const field=action==='pin-chat'?'pinned':'muted',old=state.chatPrefs.find(p=>p.connection_id===id),next=!old?.[field];const rows=old?await api(`/rest/v1/spark_chat_preferences?owner_id=eq.${state.user.id}&connection_id=eq.${encodeURIComponent(id)}`,'PATCH',{[field]:next},{Prefer:'return=representation'}):await api('/rest/v1/spark_chat_preferences','POST',{owner_id:state.user.id,connection_id:id,[field]:true},{Prefer:'return=representation'});if(!rows?.length)throw Error('Conversation setting was not saved.');state.chatPrefs=state.chatPrefs.filter(p=>p.connection_id!==id).concat(rows[0]);state.notice=field==='pinned'?(next?'Conversation pinned.':'Conversation unpinned.'):(next?'Conversation muted. Unread messages remain in its chat.':'Conversation unmuted.');return render()}if(action==='reaction-picker'){const m=state.messages.find(m=>m.id===id);if(!m)return;const host=$('#modalRoot');host.innerHTML=`<div class="modal-backdrop"><div class="modal live-dialog live-reaction-dialog" role="dialog" aria-modal="true"><h2>React to message</h2><div class="live-reaction-options">${['❤️','😂','👍','🥰','🔥','👏'].map(e=>`<button data-live="react-message" data-id="${esc(id)}|${e}" aria-label="React ${e}">${e}</button>`).join('')}</div><button class="live-outline" data-live="close-reactions">Cancel</button></div></div>`;return}if(action==='close-reactions'){$('#modalRoot').innerHTML='';return}if(action==='react-message'){const [messageId,emoji]=String(id||'').split('|');$('#modalRoot').innerHTML='';const m=state.messages.find(m=>m.id===messageId),old=state.reactions.find(r=>r.message_id===messageId&&r.user_id===state.user.id);if(!m||!['❤️','😂','👍','🥰','🔥','👏'].includes(emoji))return;if(old?.emoji===emoji)await api(`/rest/v1/spark_message_reactions?message_id=eq.${messageId}&user_id=eq.${state.user.id}`,'DELETE');else if(old)await api(`/rest/v1/spark_message_reactions?message_id=eq.${messageId}&user_id=eq.${state.user.id}`,'PATCH',{emoji});else await api('/rest/v1/spark_message_reactions','POST',{message_id:messageId,connection_id:m.connection_id,user_id:state.user.id,emoji});await loadMessages();refreshMessageView();return}if(action==='select-chat'){if(state.activeChat===id)return;saveDraft();messageConnection=null;olderInFlight=null;stopRecording();clearAttachment();state.activeChat=id;state.messages=[];state.reactions=[];render();await loadMessages();return refreshMessageView({scrollToEnd:true})}if(action==='block'){if(!await askConfirm('Block this member?','You will no longer see each other or exchange messages.','Block member'))return;await api('/rest/v1/spark_blocks','POST',{blocker_id:state.user.id,blocked_id:id,blocked_name:person(id).name.slice(0,40)});state.activeChat=null;state.selected=0;state.notice='Member blocked.';return load()}if(action==='unblock'){if(!await askConfirm('Unblock this member?','You may see each other again in discovery.','Unblock'))return;await api(`/rest/v1/spark_blocks?blocker_id=eq.${state.user.id}&blocked_id=eq.${encodeURIComponent(id)}`,'DELETE');state.notice='Member unblocked.';return load()}if(action==='end-match'){if(!await askConfirm('End this match?','This closes the conversation for both people.','End match'))return;const rows=await api(`/rest/v1/spark_connections?id=eq.${encodeURIComponent(id)}&status=eq.accepted`,'PATCH',{status:'blocked'},{Prefer:'return=representation'});if(!rows.length)throw Error('This match is no longer active.');state.activeChat=null;state.notice='Match ended.';return load()}if(action==='report-message'){const message=state.messages.find(m=>m.id===id&&m.sender_id!==state.user.id),match=state.connections.find(c=>c.id===state.activeChat&&c.status==='accepted');if(!message||!match||message.sender_id!==otherId(match))return;const report=await askReport(person(message.sender_id).name,message.body);if(!report)return;await api('/rest/v1/spark_reports','POST',{reporter_id:state.user.id,reported_id:message.sender_id,message_id:message.id,...report});return notify('Message reported. A moderator can review the saved context.')}if(action==='report'){const report=await askReport(person(id).name);if(!report)return;await api('/rest/v1/spark_reports','POST',{reporter_id:state.user.id,reported_id:id,...report});return notify('Report submitted. Thank you for helping keep Vibely safe.')}}catch(error){notify(error.message)}}
  document.addEventListener('click',event=>{const nav=event.target.closest('[data-view]'),button=event.target.closest('[data-live]');if(!nav&&!button)return;event.preventDefault();event.stopImmediatePropagation();if(nav){if(nav.hasAttribute('data-home')){window.scrollTo(0,0);if(!state.profile){if(!state.user&&state.authMode!=='recovery-update'){state.authMode='login';render()}return}state.selected=0;if(discoveryOptions().mode==='focus')saveDiscoveryOptions({mode:state.previousMode||'today'})}if(!state.profile){$('#vibely-auth')?.scrollIntoView();return}saveDraft();editingProfile=false;if(nav.dataset.view!=='chats')stopRecording();state.view=nav.dataset.view;state.notice='';if(state.view==='chats'){state.activeChat=null;stopRecording();clearAttachment();const userId=state.user.id;shell('<div class="live-empty" role="status"><h1>Opening your chats…</h1><p>Please wait while your conversations load.</p></div>');loadChatSummaries().then(()=>{if(state.user?.id===userId&&state.view==='chats')return loadMessages()}).then(()=>{if(state.user?.id===userId&&state.view==='chats')render()}).catch(()=>{if(state.user?.id===userId&&state.view==='chats')shell('<div class="live-empty" role="alert"><h1>Couldn’t load chats</h1><p>Check your connection and try again.</p><button class="live-primary" data-view="chats">Try again</button></div>')})}else if(state.view==='likes')load().catch(error=>notify(error.message));else render();return}act(button.dataset.live,button.dataset.id)},true);
  document.addEventListener('click', event => {
    const button = event.target.closest('.live-password-toggle');
    if (!button) return;
    const field = document.getElementById(button.getAttribute('aria-controls'));
    if (!field || field.form !== button.form) return;
    const reveal = field.type === 'password';
    field.type = reveal ? 'text' : 'password';
    button.firstElementChild.textContent = reveal ? '🔓' : '🔒';
    button.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
  });
  document.addEventListener('submit',event=>{const form=event.target;if(!['liveAuthForm','liveResendForm','liveRecoveryForm','liveResetForm','liveProfileForm','liveMessageForm','liveSocialForm','livePhotoForm','liveFiltersForm','liveDiscoverySearch'].includes(form.id))return;event.preventDefault();event.stopImmediatePropagation();if(form.id==='liveDiscoverySearch'&&$('#liveFiltersForm')){const prefs=$('#liveFiltersForm');if(prefs.reportValidity())submitFilters(prefs);return}if(form.id==='liveDiscoverySearch'){const data=new FormData(form);saveDiscoveryOptions({region:String(data.get('region')||''),city:String(data.get('city')||'').trim(),interest:String(data.get('interest')||''),name:String(data.get('name')||'').trim()});state.selected=0;return render()}if(form.id==='liveResendForm'){resendConfirmation(form.querySelector('#liveEmail').value.trim());return}if(form.id==='liveRecoveryForm'){requestRecovery(form.querySelector('#liveEmail').value.trim());return}if(form.id==='liveResetForm'){updatePassword(form.querySelector('#liveNewPassword').value,form.querySelector('#liveConfirmPassword').value);return}if(form.id==='liveAuthForm'){const email=form.querySelector('#liveEmail').value,password=form.querySelector('#livePassword').value;submitAuth({email:{value:email},password:{value:password}});return}if(form.id==='liveProfileForm'){submitProfile(form);return}if(form.id==='liveSocialForm'){submitSocial(form);return}if(form.id==='livePhotoForm'){submitPhoto(form);return}if(form.id==='liveFiltersForm'){submitFilters(form);return}sendMessage(form)},true);
  document.addEventListener('input',event=>{if(event.target.matches?.('#liveMessageForm input[name=body]'))saveDraft();if(event.target.id==='liveChatSearch'){state.chatSearch=event.target.value.trim().toLocaleLowerCase();updateChatList()}},true);
  document.addEventListener('change',event=>{if(['livePhotoAttachment','liveCameraAttachment'].includes(event.target.id)){chooseAttachment(event.target.files?.[0]);event.target.value=''}},true);
  async function pollConversation(){
    if(!state.user||!state.profile||document.hidden||navigator.onLine===false||chatPollInFlight)return;
    chatPollInFlight=true;
    try{
      if(state.view==='chats'){
        await loadMessages();
        refreshMessageView();
      }else if(state.view==='likes'){
        const userId=state.user.id;
        const data=await api('/rest/v1/spark_connections?select=*&order=created_at.desc&limit=200');
        if(state.user?.id===userId&&state.view==='likes'&&JSON.stringify(data)!==JSON.stringify(state.connections)){
          state.connections=data;
          render();
        }
      }
    syncFailed=false;connectionStatus();}catch{syncFailed=true;connectionStatus()}finally{chatPollInFlight=false}
  }
  let inboxPollInFlight=false;
  async function pollInbox(){
    if(!state.user||!state.profile||document.hidden||navigator.onLine===false||inboxPollInFlight)return;
    inboxPollInFlight=true;
    try{
      await loadUnread();
      if(state.view==='chats')await loadChatSummaries();
    }catch{}finally{inboxPollInFlight=false}
  }
  window.addEventListener('offline',connectionStatus);
  window.addEventListener('online',()=>{connectionStatus();pollConversation();pollInbox()});
  setInterval(pollConversation,5000);
  setInterval(pollInbox,15000);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){pollConversation();pollInbox()}
  });
  window.sparkLive={enabled:true,render,start:restore,getAuth:()=>({user:state.user,session:state.session,profile:state.profile})};
})();
