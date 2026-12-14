begin;
create table public.spark_rooms (
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(trim(title)) between 2 and 60),
 region text not null default '' check(length(region)<=60),
 closed boolean not null default false,
 unique(title,region)
);
create table public.spark_room_members (
 room_id uuid references public.spark_rooms on delete cascade,
 user_id uuid references public.spark_profiles(id) on delete cascade,
 banned boolean not null default false,
 primary key(room_id,user_id)
);
create index spark_room_user on public.spark_room_members(user_id);
create table public.spark_room_posts (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.spark_rooms on delete cascade,
 sender_id uuid not null references public.spark_profiles(id) on delete cascade,
 body text not null check(length(trim(body)) between 1 and 1000),
 created_at timestamptz not null default now()
);
create index spark_room_recent on public.spark_room_posts(room_id,created_at desc);
create index spark_room_author on public.spark_room_posts(sender_id);
alter table public.spark_rooms enable row level security;
alter table public.spark_room_members enable row level security;
alter table public.spark_room_posts enable row level security;
revoke all on public.spark_rooms,public.spark_room_members,public.spark_room_posts from public,anon,authenticated;
grant select,insert(title,region),update(closed) on public.spark_rooms to authenticated;
grant select,insert(room_id,user_id),update(banned),delete on public.spark_room_members to authenticated;
grant select,insert(room_id,sender_id,body),delete on public.spark_room_posts to authenticated;
create policy browse on public.spark_rooms for select to authenticated using (exists(select 1 from public.spark_profiles where id=auth.uid()) and not exists(select 1 from public.spark_suspended_profiles where user_id=auth.uid()) and (not closed or exists(select 1 from public.spark_moderators where user_id=auth.uid())));
create policy create_room on public.spark_rooms for insert to authenticated with check (exists(select 1 from public.spark_profiles where id=auth.uid()) and not exists(select 1 from public.spark_suspended_profiles where user_id=auth.uid()) and exists(select 1 from public.spark_moderators where user_id=auth.uid()));
create policy manage_room on public.spark_rooms for update to authenticated using (exists(select 1 from public.spark_profiles where id=auth.uid()) and not exists(select 1 from public.spark_suspended_profiles where user_id=auth.uid()) and exists(select 1 from public.spark_moderators where user_id=auth.uid())) with check (exists(select 1 from public.spark_moderators where user_id=auth.uid()));
create policy membership on public.spark_room_members for select to authenticated using (user_id=auth.uid() or (exists(select 1 from public.spark_profiles where id=auth.uid()) and not exists(select 1 from public.spark_suspended_profiles where user_id=auth.uid()) and exists(select 1 from public.spark_moderators where user_id=auth.uid())));
create policy join_room on public.spark_room_members for insert to authenticated with check (user_id=auth.uid() and not banned and exists(select 1 from public.spark_rooms r where r.id=room_id and not r.closed));
create policy leave_room on public.spark_room_members for delete to authenticated using (user_id=auth.uid() and not banned);
create policy remove_member on public.spark_room_members for update to authenticated using (exists(select 1 from public.spark_profiles where id=auth.uid()) and not exists(select 1 from public.spark_suspended_profiles where user_id=auth.uid()) and exists(select 1 from public.spark_moderators where user_id=auth.uid())) with check (exists(select 1 from public.spark_moderators where user_id=auth.uid()));
create policy read_posts on public.spark_room_posts for select to authenticated using (
 exists(select 1 from public.spark_room_members m where m.room_id=spark_room_posts.room_id and m.user_id=auth.uid() and not m.banned) and exists(select 1 from public.spark_rooms r where r.id=spark_room_posts.room_id and not r.closed) and exists(select 1 from public.spark_profiles p where p.id=sender_id)
 and not exists(select 1 from public.spark_blocks b where (b.blocker_id=auth.uid() and b.blocked_id=sender_id) or (b.blocked_id=auth.uid() and b.blocker_id=sender_id))
);
create policy write_posts on public.spark_room_posts for insert to authenticated with check (sender_id=auth.uid() and exists(select 1 from public.spark_room_members m where m.room_id=spark_room_posts.room_id and m.user_id=auth.uid() and not m.banned) and exists(select 1 from public.spark_rooms r where r.id=spark_room_posts.room_id and not r.closed));
create policy moderate_posts on public.spark_room_posts for delete to authenticated using (exists(select 1 from public.spark_profiles where id=auth.uid()) and not exists(select 1 from public.spark_suspended_profiles where user_id=auth.uid()) and exists(select 1 from public.spark_moderators where user_id=auth.uid()));
insert into public.spark_rooms(title,region) values
('Just Talk About Life',''),
('In the News',''),
('Movie Night',''),
('On Repeat',''),
('Local Food Finds',''),
('Weekend Plans',''),
('Northeast Connect','Northeast India'),
('Heart to Heart',''),
('Dreams & Ambitions',''),
('Late Night Talks','');
commit;
