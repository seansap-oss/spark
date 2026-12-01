-- Owner-managed access. No payment is taken or inferred from an assignment.
create table if not exists public.spark_admin_packages (
  user_id uuid not null references public.spark_profiles(id) on delete cascade,
  package text not null check (package in ('Plus','Gold','Signature','Private Activity','Wingman Assist','Spotlight','Gifts')),
  expires_at timestamptz not null,
  assigned_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key (user_id,package)
);
create index if not exists spark_admin_packages_expiry on public.spark_admin_packages(expires_at);
alter table public.spark_admin_packages enable row level security;
revoke all on public.spark_admin_packages from public,anon,authenticated;
grant select(user_id,package,expires_at) on public.spark_admin_packages to authenticated;
create policy "member or unlocked owner reads packages" on public.spark_admin_packages for select to authenticated
  using(user_id=(select auth.uid()) or (select public.spark_owner_unlocked()));

create table if not exists public.spark_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id),
  subject_id uuid references public.spark_profiles(id) on delete set null,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists spark_admin_audit_recent on public.spark_admin_audit(created_at desc);
alter table public.spark_admin_audit enable row level security;
revoke all on public.spark_admin_audit from public,anon,authenticated;
grant select on public.spark_admin_audit to authenticated;
create policy "unlocked owner reads audit" on public.spark_admin_audit for select to authenticated
  using((select public.spark_owner_unlocked()));

create or replace function public.spark_assign_package(target_user uuid, package_name text, duration_days integer)
returns void language plpgsql security definer set search_path='' as $$
declare expiry timestamptz;
begin
  if not public.spark_owner_unlocked() then raise exception 'Owner session required'; end if;
  if target_user is null or not exists(select 1 from public.spark_profiles where id=target_user) then raise exception 'Member not found'; end if;
  if package_name not in ('Plus','Gold','Signature','Private Activity','Wingman Assist','Spotlight','Gifts') then raise exception 'Unknown package'; end if;
  if duration_days not between 1 and 366 then raise exception 'Choose 1 to 366 days'; end if;
  select greatest(now(),coalesce(expires_at,now())) + make_interval(days=>duration_days) into expiry
    from public.spark_admin_packages where user_id=target_user and package=package_name;
  expiry:=coalesce(expiry,now()+make_interval(days=>duration_days));
  insert into public.spark_admin_packages(user_id,package,expires_at,assigned_by)
    values(target_user,package_name,expiry,auth.uid())
    on conflict(user_id,package) do update set expires_at=excluded.expires_at,assigned_by=excluded.assigned_by,updated_at=now();
  if package_name in ('Plus','Gold','Signature') then
    insert into public.spark_member_plans(user_id,tier,expires_at) values(target_user,package_name,expiry)
      on conflict(user_id) do update set tier=excluded.tier,expires_at=excluded.expires_at;
  elsif package_name='Private Activity' then
    insert into public.spark_private_activity_entitlements(user_id,expires_at) values(target_user,expiry)
      on conflict(user_id) do update set expires_at=excluded.expires_at;
  end if;
  insert into public.spark_admin_audit(actor_id,subject_id,action,detail)
    values(auth.uid(),target_user,'package_assigned',jsonb_build_object('package',package_name,'expires_at',expiry));
end $$;
revoke all on function public.spark_assign_package(uuid,text,integer) from public,anon;
grant execute on function public.spark_assign_package(uuid,text,integer) to authenticated;

create or replace function public.spark_revoke_package(target_user uuid, package_name text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.spark_owner_unlocked() then raise exception 'Owner session required'; end if;
  delete from public.spark_admin_packages where user_id=target_user and package=package_name;
  if package_name in ('Plus','Gold','Signature') then
    delete from public.spark_member_plans where user_id=target_user and tier=package_name;
  elsif package_name='Private Activity' then
    delete from public.spark_private_activity_entitlements where user_id=target_user;
    update public.spark_activity_preferences set hide_activity=false where owner_id=target_user;
  end if;
  insert into public.spark_admin_audit(actor_id,subject_id,action,detail)
    values(auth.uid(),target_user,'package_revoked',jsonb_build_object('package',package_name));
end $$;
revoke all on function public.spark_revoke_package(uuid,text) from public,anon;
grant execute on function public.spark_revoke_package(uuid,text) to authenticated;

create table if not exists public.spark_offer_ticker (
  id boolean primary key default true check(id),
  message text not null check(char_length(message) between 1 and 180),
  background_color text not null default '#8654d6' check(background_color ~ '^#[0-9A-Fa-f]{6}$'),
  text_color text not null default '#ffffff' check(text_color ~ '^#[0-9A-Fa-f]{6}$'),
  speed text not null default 'medium' check(speed in ('slow','medium','fast')),
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.spark_offer_ticker(id,message) values(true,'Join Vibely free. Early-member offers are coming soon.') on conflict do nothing;
alter table public.spark_offer_ticker enable row level security;
revoke all on public.spark_offer_ticker from public,anon,authenticated;
grant select on public.spark_offer_ticker to anon,authenticated;
grant insert(id,message,background_color,text_color,speed,enabled),update(message,background_color,text_color,speed,enabled,updated_at) on public.spark_offer_ticker to authenticated;
create policy "read published ticker" on public.spark_offer_ticker for select to anon,authenticated
  using(enabled);
create policy "unlocked owner previews ticker" on public.spark_offer_ticker for select to authenticated
  using((select public.spark_owner_unlocked()));
create policy "owner adds ticker" on public.spark_offer_ticker for insert to authenticated
  with check((select public.spark_owner_unlocked()));
create policy "owner updates ticker" on public.spark_offer_ticker for update to authenticated
  using((select public.spark_owner_unlocked())) with check((select public.spark_owner_unlocked()));
