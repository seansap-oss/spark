/* Local template suggestions; no external AI requests. */
(function(root){
'use strict';
function suggestions(profile, own){
const allowed=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.trim().length&&x.length<=60):[];
const interests=allowed(profile?.interests),mine=allowed(own?.interests);
const shared=interests.find(x=>mine.includes(x)),topic=shared||interests[0];
return [topic?(shared?'We both enjoy '+topic+'. What got you into it?':'I noticed you enjoy '+topic+'. What do you like most about it?'):'What is something you have enjoyed doing lately?','What would your ideal relaxed weekend look like?','What is one small thing that made you smile this week?'];
}
function appendDraft(draft,suggestion){const current=String(draft||''),next=current.trim()?current+' '+suggestion:suggestion;return next.length<=1000?next:null;}
root.VibelyWingman=Object.freeze({suggestions,appendDraft});
})(typeof window==='undefined'?globalThis:window);
