begin;
create table public.spark_launch_claims(
 user_id uuid references public.spark_profiles(id) on delete cascade,
 item text not null check(item in ('Plus','Gold','Signature','Wingman Assist','Private Activity','Gifts','Verification','Spotlight','EARLY')),
 claimed_at timestamptz not null default now(),primary key(user_id,item));
alter table public.spark_launch_claims enable row level security;
revoke all on public.spark_launch_claims from public,anon,authenticated;
grant select,insert(user_id,item) on public.spark_launch_claims to authenticated;
create policy launch_read on public.spark_launch_claims for select to authenticated using(user_id=auth.uid() or public.spark_owner_unlocked());
create policy launch_join on public.spark_launch_claims for insert to authenticated with check(user_id=auth.uid() and not exists(select 1 from public.spark_suspended_profiles where user_id=auth.uid()));
create table public.spark_assists(
 connection_id uuid primary key references public.spark_connections(id) on delete cascade,
 pitch text not null check(length(trim(pitch)) between 2 and 250),
 reply text check(length(trim(reply)) between 2 and 400),
 created_at timestamptz not null default now());
alter table public.spark_assists enable row level security;
revoke all on public.spark_assists from public,anon,authenticated;
grant select,insert(connection_id,pitch),update(reply) on public.spark_assists to authenticated;
create policy request_assist on public.spark_assists for insert to authenticated with check(exists(select 1 from public.spark_connections c where c.id=connection_id and c.status='pending' and c.requester_id=auth.uid()));
create policy see_assist on public.spark_assists for select to authenticated using(public.spark_owner_unlocked() or exists(select 1 from public.spark_connections c where c.id=connection_id and c.status='pending' and (c.requester_id=auth.uid() or (c.recipient_id=auth.uid() and reply is not null))));
create policy team_reply on public.spark_assists for update to authenticated using(public.spark_owner_unlocked() and reply is null) with check(public.spark_owner_unlocked() and reply is not null);
create or replace function public.spark_discovery_weights() returns table(profile_id uuid,boost smallint)
language sql stable security definer set search_path=''
as $$ select p.id,
  (case when exists(select 1 from public.spark_launch_claims l where l.user_id=p.id and l.item='Spotlight' and l.claimed_at>now()-interval '24 hours') or exists(select 1 from public.spark_admin_packages a where a.user_id=p.id and a.package='Spotlight' and a.expires_at>now()) then 4 when mp.expires_at>now() then case mp.tier when 'Signature' then 3 when 'Gold' then 2 when 'Plus' then 1 else 0 end else 0 end)::smallint
  from public.spark_profiles p left join public.spark_member_plans mp on mp.user_id=p.id
  where auth.uid() is not null and p.id<>auth.uid()
    and not exists(select 1 from public.spark_suspended_profiles s where s.user_id=p.id)
    and not exists(select 1 from public.spark_discovery_pauses d where d.user_id=p.id)
    and not exists(select 1 from public.spark_blocks b where
      (b.blocker_id=auth.uid() and b.blocked_id=p.id) or (b.blocker_id=p.id and b.blocked_id=auth.uid()))
$$;
revoke all on function public.spark_discovery_weights() from public,anon;
grant execute on function public.spark_discovery_weights() to authenticated;


commit;
select count(*) as ranking_function_ok from public.spark_discovery_weights();
