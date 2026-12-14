begin;
create table public.spark_community_requests(user_id uuid references public.spark_profiles(id) on delete cascade,kind text check(kind in ('Topic','Moderator')),note text not null check(length(trim(note)) between 3 and 180),created_at timestamptz not null default now(),primary key(user_id,kind));
alter table public.spark_community_requests enable row level security;
revoke all on public.spark_community_requests from public,anon,authenticated;
grant select,insert(user_id,kind,note),update(note) on public.spark_community_requests to authenticated;
create policy read_requests on public.spark_community_requests for select to authenticated using(user_id=auth.uid() or public.spark_owner_unlocked());
create policy write_requests on public.spark_community_requests for insert to authenticated with check(user_id=auth.uid() and not exists(select 1 from public.spark_suspended_profiles where user_id=auth.uid()));
create policy revise_requests on public.spark_community_requests for update to authenticated using(user_id=auth.uid() and not exists(select 1 from public.spark_suspended_profiles where user_id=auth.uid()));
commit;
