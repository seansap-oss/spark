(()=>{
 const $=s=>document.querySelector(s),menu=$('#navMenu'),search=$('#navSearch'),bar=$('.topbar');
 if(!menu||!search)return;
 const list=document.createElement('nav');
 list.className='quick-menu';list.hidden=true;
 list.innerHTML='<button data-view="discover">Discover</button><button data-view="likes">Likes</button><button data-view="groups">Groups</button><button data-view="chats">Chats</button><button data-view="profile">Profile</button><button data-view="premium">Packages</button><button data-live="launch-location">Edit my city</button>';
 bar.append(list);
 const show=open=>{list.hidden=!open;menu.setAttribute('aria-expanded',String(open))};
 menu.onclick=()=>show(list.hidden);
 const go=view=>$('.mobile-nav [data-view="'+view+'"]')?.click();
 let last=0,view='',nameSearch=false;
 function find(){
  const filter=$('#meetFilters');
  if(!filter)return;
  nameSearch=false;
  if($('#meetOptions').hidden)filter.click();
  const input=$('#liveDiscoverySearch [name=name]');
  input?.focus();input?.scrollIntoView({block:'center'})
 }
 search.onclick=()=>{
  const chats=$('#liveChatSearch');
  if(chats){chats.focus();chats.scrollIntoView({block:'center'});return}
  if($('#meetFilters'))find();else{nameSearch=true;go('discover')}
 };
 window.mobileUI={sync(next,member){
  view=next;last=0;show(false);
  document.body.classList.toggle('member-ui',member);
  document.body.dataset.screen=next;
  $('.mobile-brand b').textContent=member&&next==='chats'?'Chats':'Vibely';
  search.setAttribute('aria-label',$('#liveChatSearch')?'Search chats':'Search people');
  if(nameSearch&&next==='discover')requestAnimationFrame(find);
  if($('.live-chat-inbox')){
   const practice=$('.live-chat-inbox').previousElementSibling;
   if(practice?.tagName==='DETAILS')$('.live-chat-inbox').after(practice)
  }
 }};
 const dismiss=()=>{last=0;$('#exitHint')?.remove()};
 document.addEventListener('pointerdown',dismiss,true);
 document.addEventListener('click',e=>{
  if(!menu.contains(e.target))show(false);
  const options=$('.thread-menu');
  if(options&&!options.contains(e.target.closest('summary')))options.open=false;
  const wing=$('.live-wingman');
  if(e.target.closest('#showWing')&&wing){wing.open=!wing.open;return}
  if(wing&&!wing.contains(e.target))wing.open=false;
  const emoji=$('#liveEmojiPicker');
  if(emoji&&!e.target.closest('[data-live="emoji-picker"],#liveEmojiPicker'))emoji.hidden=true
 },true);
 document.addEventListener('visibilitychange',dismiss);
 window.vibelyBack=()=>{
  const dialog=$('dialog[open]');
  if(dialog){dialog.close();return 'handled'}
  const cancel=$('#liveCancel,#liveDeleteCancel,#liveReportCancel,#liveDialogCancel');
  if(cancel){cancel.click();return 'handled'}
  if($('#modalRoot [role=dialog],#ownerDialog,.owner-console'))return 'handled';
  if(!list.hidden){show(false);return 'handled'}
  const emoji=$('#liveEmojiPicker:not([hidden])');if(emoji){emoji.hidden=true;return 'handled'}
  const panel=$('.thread-menu[open],.live-wingman[open]');
  if(panel){panel.open=false;return 'handled'}
  const back=$('.thread-back,[data-room=back],#meetBack,#meetFilters[aria-expanded=true]');
  if(back){back.click();return 'handled'}
  if(document.body.classList.contains('member-ui')&&($('#liveProfileForm')||['premium','safety','moderation'].includes(view))){go('profile');return 'handled'}
  const now=Date.now();
  if(last&&now-last<2000){dismiss();return 'exit'}
  dismiss();last=now;
  const hint=document.createElement('div');hint.id='exitHint';hint.role='status';
  hint.textContent='Press back again to exit';document.body.append(hint);
  setTimeout(()=>hint.remove(),2000);return 'handled'
 };
 const viewport=window.visualViewport;
 function size(){
  const box=$('#liveMessages,#posts');
  const follow=box&&box.scrollHeight-box.clientHeight-box.scrollTop<90;
  const root=document.documentElement.style;
  root.setProperty('--visible-height',(viewport?.height||window.innerHeight)+'px');
  root.setProperty('--visible-top',(viewport?.offsetTop||0)+'px');
  if(box&&(follow||document.activeElement?.matches('#liveMessageForm input,.room-compose input')))requestAnimationFrame(()=>box.scrollTop=box.scrollHeight)
 }
 viewport?.addEventListener('resize',size);viewport?.addEventListener('scroll',size);
 window.addEventListener('resize',size);size()
})();
