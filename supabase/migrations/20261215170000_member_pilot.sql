begin;
create function pilot.uid() returns uuid language sql stable security definer set search_path='' as $$
select id from pilot.seats where token=sha256(convert_to(current_setting('request.headers',true)::jsonb->>'x-pilot','UTF8')) and enabled and expiry>now() and (select mode from pilot.control)='open'
$$;
create table public.beta_profiles (like public.spark_profiles including defaults including constraints including indexes);
alter table public.beta_profiles enable row level security;
revoke all on public.beta_profiles from public,anon,authenticated;
grant select on public.beta_profiles to anon;
alter table public.beta_profiles add foreign key(id) references pilot.seats(id) on delete cascade;
create table public.beta_blocks (like public.spark_blocks including defaults including constraints including indexes);
alter table public.beta_blocks enable row level security;
revoke all on public.beta_blocks from public,anon,authenticated;
grant select on public.beta_blocks to anon;
alter table public.beta_blocks add foreign key(blocker_id) references public.beta_profiles(id) on delete cascade;
alter table public.beta_blocks add foreign key(blocked_id) references public.beta_profiles(id) on delete cascade;
create table public.beta_connections (like public.spark_connections including defaults including constraints including indexes);
alter table public.beta_connections enable row level security;
revoke all on public.beta_connections from public,anon,authenticated;
grant select on public.beta_connections to anon;
alter table public.beta_connections add foreign key(requester_id) references public.beta_profiles(id) on delete cascade;
alter table public.beta_connections add foreign key(recipient_id) references public.beta_profiles(id) on delete cascade;
create table public.beta_social_links (like public.spark_social_links including defaults including constraints including indexes);
alter table public.beta_social_links enable row level security;
revoke all on public.beta_social_links from public,anon,authenticated;
grant select on public.beta_social_links to anon;
alter table public.beta_social_links add foreign key(owner_id) references public.beta_profiles(id) on delete cascade;
create table public.beta_profile_photos (like public.spark_profile_photos including defaults including constraints including indexes);
alter table public.beta_profile_photos enable row level security;
revoke all on public.beta_profile_photos from public,anon,authenticated;
grant select on public.beta_profile_photos to anon;
alter table public.beta_profile_photos add foreign key(owner_id) references public.beta_profiles(id) on delete cascade;
create table public.beta_discovery_preferences (like public.spark_discovery_preferences including defaults including constraints including indexes);
alter table public.beta_discovery_preferences enable row level security;
revoke all on public.beta_discovery_preferences from public,anon,authenticated;
grant select on public.beta_discovery_preferences to anon;
alter table public.beta_discovery_preferences add foreign key(owner_id) references public.beta_profiles(id) on delete cascade;
create table public.beta_discovery_pauses (like public.spark_discovery_pauses including defaults including constraints including indexes);
alter table public.beta_discovery_pauses enable row level security;
revoke all on public.beta_discovery_pauses from public,anon,authenticated;
grant select on public.beta_discovery_pauses to anon;
alter table public.beta_discovery_pauses add foreign key(user_id) references public.beta_profiles(id) on delete cascade;
create table public.beta_activity_preferences (like public.spark_activity_preferences including defaults including constraints including indexes);
alter table public.beta_activity_preferences enable row level security;
revoke all on public.beta_activity_preferences from public,anon,authenticated;
grant select on public.beta_activity_preferences to anon;
alter table public.beta_activity_preferences add foreign key(owner_id) references public.beta_profiles(id) on delete cascade;
create table public.beta_chat_preferences (like public.spark_chat_preferences including defaults including constraints including indexes);
alter table public.beta_chat_preferences enable row level security;
revoke all on public.beta_chat_preferences from public,anon,authenticated;
grant select on public.beta_chat_preferences to anon;
alter table public.beta_chat_preferences add foreign key(owner_id) references public.beta_profiles(id) on delete cascade;
alter table public.beta_chat_preferences add foreign key(connection_id) references public.beta_connections(id) on delete cascade;
create table public.beta_profile_passes (like public.spark_profile_passes including defaults including constraints including indexes);
alter table public.beta_profile_passes enable row level security;
revoke all on public.beta_profile_passes from public,anon,authenticated;
grant select on public.beta_profile_passes to anon;
alter table public.beta_profile_passes add foreign key(owner_id) references public.beta_profiles(id) on delete cascade;
alter table public.beta_profile_passes add foreign key(target_id) references public.beta_profiles(id) on delete cascade;
create table public.beta_messages (like public.spark_messages including defaults including constraints including indexes);
alter table public.beta_messages enable row level security;
revoke all on public.beta_messages from public,anon,authenticated;
grant select on public.beta_messages to anon;
alter table public.beta_messages add foreign key(sender_id) references public.beta_profiles(id) on delete cascade;
alter table public.beta_messages add foreign key(connection_id) references public.beta_connections(id) on delete cascade;
create table public.beta_message_views (like public.spark_message_views including defaults including constraints including indexes);
alter table public.beta_message_views enable row level security;
revoke all on public.beta_message_views from public,anon,authenticated;
grant select on public.beta_message_views to anon;
alter table public.beta_message_views add foreign key(viewer_id) references public.beta_profiles(id) on delete cascade;
alter table public.beta_message_views add foreign key(connection_id) references public.beta_connections(id) on delete cascade;
alter table public.beta_message_views add foreign key(message_id) references public.beta_messages(id) on delete cascade;
create table public.beta_message_reactions (like public.spark_message_reactions including defaults including constraints including indexes);
alter table public.beta_message_reactions enable row level security;
revoke all on public.beta_message_reactions from public,anon,authenticated;
grant select on public.beta_message_reactions to anon;
alter table public.beta_message_reactions add foreign key(user_id) references public.beta_profiles(id) on delete cascade;
alter table public.beta_message_reactions add foreign key(connection_id) references public.beta_connections(id) on delete cascade;
alter table public.beta_message_reactions add foreign key(message_id) references public.beta_messages(id) on delete cascade;
create table public.beta_reports (like public.spark_reports including defaults including constraints including indexes);
alter table public.beta_reports enable row level security;
revoke all on public.beta_reports from public,anon,authenticated;
grant select on public.beta_reports to anon;
alter table public.beta_reports add foreign key(reporter_id) references public.beta_profiles(id) on delete cascade;
alter table public.beta_reports add foreign key(reported_id) references public.beta_profiles(id) on delete cascade;
create table public.beta_rooms (like public.spark_rooms including defaults including constraints including indexes);
alter table public.beta_rooms enable row level security;
revoke all on public.beta_rooms from public,anon,authenticated;
grant select on public.beta_rooms to anon;
create table public.beta_room_members (like public.spark_room_members including defaults including constraints including indexes);
alter table public.beta_room_members enable row level security;
revoke all on public.beta_room_members from public,anon,authenticated;
grant select on public.beta_room_members to anon;
alter table public.beta_room_members add foreign key(user_id) references public.beta_profiles(id) on delete cascade;
alter table public.beta_room_members add foreign key(room_id) references public.beta_rooms(id) on delete cascade;
create table public.beta_room_posts (like public.spark_room_posts including defaults including constraints including indexes);
alter table public.beta_room_posts enable row level security;
revoke all on public.beta_room_posts from public,anon,authenticated;
grant select on public.beta_room_posts to anon;
alter table public.beta_room_posts add foreign key(sender_id) references public.beta_profiles(id) on delete cascade;
alter table public.beta_room_posts add foreign key(room_id) references public.beta_rooms(id) on delete cascade;
create table public.beta_launch_claims (like public.spark_launch_claims including defaults including constraints including indexes);
alter table public.beta_launch_claims enable row level security;
revoke all on public.beta_launch_claims from public,anon,authenticated;
grant select on public.beta_launch_claims to anon;
alter table public.beta_launch_claims add foreign key(user_id) references public.beta_profiles(id) on delete cascade;
create table public.beta_assists (like public.spark_assists including defaults including constraints including indexes);
alter table public.beta_assists enable row level security;
revoke all on public.beta_assists from public,anon,authenticated;
grant select on public.beta_assists to anon;
alter table public.beta_assists add foreign key(connection_id) references public.beta_connections(id) on delete cascade;
create table public.beta_community_requests (like public.spark_community_requests including defaults including constraints including indexes);
alter table public.beta_community_requests enable row level security;
revoke all on public.beta_community_requests from public,anon,authenticated;
grant select on public.beta_community_requests to anon;
alter table public.beta_community_requests add foreign key(user_id) references public.beta_profiles(id) on delete cascade;
create table public.beta_admin_packages (like public.spark_admin_packages including defaults including constraints including indexes);
alter table public.beta_admin_packages enable row level security;
revoke all on public.beta_admin_packages from public,anon,authenticated;
grant select on public.beta_admin_packages to anon;
alter table public.beta_admin_packages add foreign key(user_id) references public.beta_profiles(id) on delete cascade;
insert into public.beta_rooms(title,region) select title,region from public.spark_rooms where not closed;
insert into public.beta_rooms(title) values ('Tester lounge') on conflict do nothing;
create function pilot.visible(person uuid) returns boolean language sql stable security definer set search_path='' as $$
select pilot.uid() is not null and exists(select from pilot.seats where id=person and enabled) and not exists(select from public.beta_blocks where (blocker_id=person and blocked_id=pilot.uid()) or (blocked_id=person and blocker_id=pilot.uid()))
$$;
create function pilot.chat(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
select exists(select from public.beta_connections where id=cid and status='accepted' and pilot.uid() in(requester_id,recipient_id) and pilot.visible(requester_id) and pilot.visible(recipient_id))
$$;
create policy members on public.beta_profiles for select to anon using(pilot.visible(id));
grant insert(id,name,age,gender,city,bio,goal,interests,prompt_question,prompt_answer),update(id,name,age,gender,city,bio,goal,interests,prompt_question,prompt_answer,photo_path) on public.beta_profiles to anon;
create policy setup on public.beta_profiles for insert to anon with check(id=pilot.uid());
create policy edit on public.beta_profiles for update to anon using(id=pilot.uid()) with check(id=pilot.uid() and (photo_path is null or split_part(photo_path,'/',1)=id::text));
create policy see on public.beta_connections for select to anon using(pilot.uid() in(requester_id,recipient_id) and pilot.visible(requester_id) and pilot.visible(recipient_id));
create policy ask on public.beta_connections for insert to anon with check(requester_id=pilot.uid() and status='pending' and pilot.visible(recipient_id));
create policy answer on public.beta_connections for update to anon using((recipient_id=pilot.uid() and status='pending') or (status='accepted' and pilot.uid() in(requester_id,recipient_id))) with check(status in ('accepted','declined','blocked'));
grant insert(requester_id,recipient_id,intro,status),update(status) on public.beta_connections to anon;
create policy inbox on public.beta_messages for select to anon using(pilot.chat(connection_id));
create policy send on public.beta_messages for insert to anon with check(sender_id=pilot.uid() and pilot.chat(connection_id) and (attachment_path is null or attachment_path like sender_id::text||'/'||connection_id::text||'/%'));
create policy receipt on public.beta_messages for update to anon using(pilot.chat(connection_id) and sender_id<>pilot.uid()) with check(read_at is not null);
grant insert(connection_id,sender_id,body,attachment_path,attachment_kind,attachment_mime),update(read_at) on public.beta_messages to anon;
create policy assist on public.beta_assists for insert to anon with check(exists(select from public.beta_connections c where c.id=connection_id and c.status='pending' and c.requester_id=pilot.uid()));
create policy see on public.beta_assists for select to anon using(exists(select from public.beta_connections c where c.id=connection_id and c.status='pending' and c.requester_id=pilot.uid()));
grant insert(connection_id,pitch) on public.beta_assists to anon;
create policy list on public.beta_rooms for select to anon using(pilot.uid() is not null);
create policy members on public.beta_room_posts for all to anon using(pilot.visible(sender_id) and exists(select from public.beta_room_members m join public.beta_rooms r on r.id=m.room_id where m.room_id=beta_room_posts.room_id and not m.banned and not r.closed)) with check(sender_id=pilot.uid() and exists(select from public.beta_room_members m join public.beta_rooms r on r.id=m.room_id where m.room_id=beta_room_posts.room_id and not m.banned and not r.closed));
grant insert(room_id,sender_id,body) on public.beta_room_posts to anon;
create policy see on public.beta_profile_photos for select to anon using(pilot.visible(owner_id));
create policy see on public.beta_social_links for select to anon using(pilot.visible(owner_id) and (visibility='members' or (visibility='matches' and exists(select from public.beta_connections c where c.status='accepted' and owner_id in (c.requester_id,c.recipient_id)))));
create policy see on public.beta_message_reactions for select to anon using(pilot.chat(connection_id));
create policy see on public.beta_discovery_pauses for select to anon using(pilot.visible(user_id));
create policy see on public.beta_admin_packages for select to anon using(user_id=pilot.uid());
grant insert(user_id,item) on public.beta_launch_claims to anon;
create policy claim on public.beta_launch_claims for all to anon using(user_id=pilot.uid());
grant insert,update,delete on public.beta_social_links to anon;
create policy own on public.beta_social_links for all to anon using(owner_id=pilot.uid()) with check(owner_id=pilot.uid());
grant insert,delete on public.beta_profile_photos to anon;
create policy own on public.beta_profile_photos for all to anon using(owner_id=pilot.uid()) with check(owner_id=pilot.uid());
grant insert,update,delete on public.beta_discovery_preferences to anon;
create policy own on public.beta_discovery_preferences for all to anon using(owner_id=pilot.uid()) with check(owner_id=pilot.uid());
grant insert,update,delete on public.beta_discovery_pauses to anon;
create policy own on public.beta_discovery_pauses for all to anon using(user_id=pilot.uid()) with check(user_id=pilot.uid());
grant insert,delete on public.beta_blocks to anon;
create policy own on public.beta_blocks for all to anon using(blocker_id=pilot.uid()) with check(blocker_id=pilot.uid());
grant insert,update,delete on public.beta_activity_preferences to anon;
create policy own on public.beta_activity_preferences for all to anon using(owner_id=pilot.uid()) with check(owner_id=pilot.uid());
grant insert,update,delete on public.beta_profile_passes to anon;
create policy own on public.beta_profile_passes for all to anon using(owner_id=pilot.uid()) with check(owner_id=pilot.uid());
grant insert,update,delete on public.beta_chat_preferences to anon;
create policy own on public.beta_chat_preferences for all to anon using(owner_id=pilot.uid() and pilot.chat(connection_id)) with check(owner_id=pilot.uid() and pilot.chat(connection_id));
grant insert on public.beta_message_views to anon;
create policy own on public.beta_message_views for all to anon using(viewer_id=pilot.uid() and pilot.chat(connection_id)) with check(viewer_id=pilot.uid() and pilot.chat(connection_id));
grant insert,update,delete on public.beta_message_reactions to anon;
create policy own on public.beta_message_reactions for all to anon using(user_id=pilot.uid() and pilot.chat(connection_id)) with check(user_id=pilot.uid() and pilot.chat(connection_id));
grant insert(room_id,user_id),delete on public.beta_room_members to anon;
create policy own on public.beta_room_members for all to anon using(user_id=pilot.uid() and not banned) with check(user_id=pilot.uid() and not banned);
grant insert,update,delete on public.beta_community_requests to anon;
create policy own on public.beta_community_requests for all to anon using(user_id=pilot.uid()) with check(user_id=pilot.uid());
grant insert on public.beta_reports to anon;
create policy own on public.beta_reports for all to anon using(reporter_id=pilot.uid()) with check(reporter_id=pilot.uid());

create table public.beta_media(path text primary key,owner_id uuid references public.beta_profiles on delete cascade, payload text not null check(length(payload)<16000000),mime text not null check(mime in ('image/webp','image/jpeg','image/png','image/gif','audio/webm','audio/mp4','audio/ogg','video/mp4','video/webm')),check(split_part(path,'/',1)=owner_id::text));
alter table public.beta_media enable row level security;
revoke all on public.beta_media from public,anon,authenticated;
grant select,insert,delete on public.beta_media to anon;
create policy own on public.beta_media for all to anon using(owner_id=pilot.uid());
create policy see on public.beta_media for select to anon using(pilot.visible(owner_id) and (exists(select from public.beta_profile_photos p where p.path=beta_media.path and p.owner_id=beta_media.owner_id) or exists(select from public.beta_messages m where m.attachment_path=beta_media.path and m.sender_id=beta_media.owner_id)));
create function public.beta_assist_list() returns table(connection_id uuid,reply text) language sql stable security definer set search_path='' as $$
 select a.connection_id,a.reply from public.beta_assists a join public.beta_connections c on c.id=a.connection_id where c.status='pending' and pilot.visible(c.requester_id) and pilot.visible(c.recipient_id) and (c.requester_id=pilot.uid() or (c.recipient_id=pilot.uid() and a.reply is not null))
$$;
create function public.beta_discovery_weights() returns table(profile_id uuid,boost int) language sql stable security definer set search_path='' as $$
 select p.id,greatest(coalesce((select max(case package when 'Spotlight' then 4 when 'Signature' then 3 when 'Gold' then 2 when 'Plus' then 1 else 0 end) from public.beta_admin_packages where user_id=p.id and expires_at>now()),0),case when exists(select from public.beta_launch_claims where user_id=p.id and item='Spotlight' and claimed_at>now()-interval '24 hours') then 4 else 0 end) from public.beta_profiles p where pilot.visible(p.id)
$$;
create function public.beta_my_chat_history() returns table(connection_id uuid,first_message_at timestamptz,message_count bigint) language sql stable set search_path='' as $$select connection_id,min(created_at),count(*) from public.beta_messages group by connection_id$$;
create function public.beta_session(peer uuid default null,share_status boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=pilot.uid(); s pilot.seats; stamp timestamptz;
begin
if me is null then raise exception 'Pilot access expired or disabled';end if;
update pilot.seats set seen=now(),sharing=coalesce(share_status,sharing) where id=me returning * into s;
if s.sharing and exists(select from public.beta_connections c where peer in(c.requester_id,c.recipient_id) and pilot.chat(c.id)) then
 select seen into stamp from pilot.seats where id=peer and sharing;
end if;
return jsonb_build_object('id',me,'email',s.handle,'sharing',s.sharing,'seen',stamp);
end $$;
create function public.beta_delete_self() returns void language sql security definer set search_path='' as $$delete from pilot.seats where id=pilot.uid()$$;
create function public.beta_manage(op text,args jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare target uuid:=(args->>'id')::uuid;
begin
if auth.uid() is null or public.spark_owner_unlocked() is not true then raise exception 'Owner unlock required';end if;
if op='reply' then
 update public.beta_assists set reply=trim(args->>'reply') where connection_id=target and reply is null and exists(select from public.beta_connections where id=target and status='pending' and not exists(select from public.beta_blocks where (blocker_id=requester_id and blocked_id=recipient_id) or (blocker_id=recipient_id and blocked_id=requester_id)));
 if not found then raise exception 'Request no longer available';end if;
elsif op='grant' then
 insert into public.beta_admin_packages(user_id,package,expires_at,assigned_by) values(target,args->>'package',now()+make_interval(days=>least(365,greatest(1,(args->>'days')::int))),auth.uid()) on conflict(user_id,package) do update set expires_at=excluded.expires_at;
elsif op='revoke' then delete from public.beta_admin_packages where user_id=target and package=args->>'package';
elsif op='room' then insert into public.beta_rooms(title) values(trim(args->>'title'));
elsif op='close' then update public.beta_rooms set closed=not closed where id=target;
end if;
return jsonb_build_object('profiles',(select jsonb_agg(jsonb_build_object('id',id,'name',name)) from public.beta_profiles),
'requests',(select jsonb_agg(a) from public.beta_community_requests a),
'reports',(select jsonb_agg(a) from public.beta_reports a),
'rooms',(select jsonb_agg(a order by title) from public.beta_rooms a),
'packages',(select jsonb_agg(a) from public.beta_admin_packages a where expires_at>now()),
'assists',(select jsonb_agg(jsonb_build_object('id',c.id,'from',c.requester_id,'to',c.recipient_id,'pitch',a.pitch,'reply',a.reply)) from public.beta_assists a join public.beta_connections c on c.id=a.connection_id where c.status='pending'));
end $$;
revoke all on function public.beta_manage from public,anon;
grant execute on function public.beta_manage to authenticated;
grant execute on function public.beta_session,public.beta_discovery_weights,public.beta_my_chat_history,public.beta_assist_list,public.beta_delete_self to anon;
alter function public.vibe_pilot(text,jsonb) set schema pilot;
create function public.vibe_pilot(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if op in ('login','logout') then return pilot.vibe_pilot(op,args); end if;
 return '{"error":"Update Vibely to use Discover and matching."}';
end $$;
grant execute on function public.vibe_pilot to anon;
notify pgrst,'reload schema';
commit;
