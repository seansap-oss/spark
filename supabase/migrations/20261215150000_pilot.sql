begin;
create schema if not exists pilot;
revoke all on schema pilot from public,anon,authenticated;
create table pilot.control(id boolean primary key default true check(id), mode text not null default 'open' check(mode in ('open','paused','ended')), copy jsonb not null default '{}');
insert into pilot.control default values;
create table pilot.seats(id uuid primary key default gen_random_uuid(), handle text unique not null check(handle ~ '^[a-z0-9._-]{3,32}$'), pass text not null, enabled boolean not null default true, token bytea, expiry timestamptz, sharing boolean default false not null, seen timestamptz);
create table pilot.posts(id bigint generated always as identity primary key, sender uuid not null references pilot.seats on delete cascade, recipient uuid references pilot.seats on delete cascade, body text not null check(length(trim(body)) between 1 and 800), sent timestamptz default now());
create table pilot.activity(member uuid primary key references public.spark_profiles on delete cascade, sharing boolean not null default false, seen timestamptz);
create function public.vibe_activity(peer uuid default null, share_status boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); visible boolean; stamp timestamptz;
begin
insert into pilot.activity values(me,coalesce(share_status,false),now()) on conflict(member) do update set sharing=coalesce(share_status,pilot.activity.sharing),seen=now() returning sharing into visible;
if visible and exists(select from public.spark_connections where status='accepted' and ((requester_id=me and recipient_id=peer) or (recipient_id=me and requester_id=peer))) and not exists(select from public.spark_blocks where (blocker_id=peer and blocked_id=me) or (blocked_id=peer and blocker_id=me)) then
 select seen into stamp from pilot.activity where member=peer and sharing;
end if;
return jsonb_build_object('sharing',visible,'seen',stamp);
end $$;
revoke all on function public.vibe_activity from public,anon;
grant execute on function public.vibe_activity to authenticated;
create function public.vibe_control(op text, args jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg pilot.control; target uuid:=(args->>'id')::uuid; h text:=lower(trim(args->>'handle')); pwd text:=args->>'password';
begin
if op='copy' then return (select copy from pilot.control); end if;
if auth.uid() is null or public.spark_owner_unlocked() is not true then raise exception 'Owner unlock required'; end if;
select * into cfg from pilot.control for update;
if op='publish' and jsonb_typeof(args)='object' and length(args::text)<10000 then update pilot.control set copy=args;
elsif op='mode' and cfg.mode<>'ended' then
 update pilot.control set mode=args->>'mode';
 update pilot.seats set token=null;
elsif op='delete' then delete from pilot.seats where id=target;
elsif op='toggle' then update pilot.seats set enabled=not enabled,token=null where id=target;
elsif op='save' then
 if pwd is not null and length(pwd) not between 12 and 64 then raise exception 'Use 12 to 64 characters'; end if;
 if target is null then
 if (select count(*) from pilot.seats)>=20 then raise exception 'All 20 places filled'; end if;
 insert into pilot.seats(handle,pass) values(h,extensions.crypt(pwd,extensions.gen_salt('bf',10)));
 else update pilot.seats set handle=h,pass=coalesce(extensions.crypt(pwd,extensions.gen_salt('bf',10)),pass),token=null where id=target;
 end if;
elsif op<>'list' then raise exception 'Change unavailable'; end if;
return jsonb_build_object('mode',(select mode from pilot.control),'copy',(select copy from pilot.control),'seats',coalesce((select jsonb_agg(jsonb_build_object('id',id,'handle',handle,'enabled',enabled) order by handle) from pilot.seats),'[]'));
end $$;
create function public.vibe_pilot(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare s pilot.seats; t text; dest uuid:=(args->>'peer')::uuid; m text;
begin
select mode into m from pilot.control for share;
if m<>'open' then return jsonb_build_object('error',m); end if;
if op='login' then
 select * into s from pilot.seats where enabled and handle=lower(trim(args->>'handle')) for update;
 if s.id is null or extensions.crypt(args->>'password',s.pass) is distinct from s.pass then return '{"error":"Check your tester ID and password"}'; end if;
 t:=encode(extensions.gen_random_bytes(32),'hex');
 update pilot.seats set token=sha256(t::bytea),expiry=now()+interval '7 days' where id=s.id;
 return jsonb_build_object('token',t);
end if;
select * into s from pilot.seats where enabled and token=sha256((args->>'token')::bytea) and expiry>now() for update;
if s.id is null then return '{"error":"Sign in again or contact the owner"}'; end if;
if op='logout' then update pilot.seats set token=null where id=s.id; return '{}'; end if;
if op='privacy' then s.sharing:=coalesce((args->>'sharing')::boolean,false); end if;
update pilot.seats set seen=now(),sharing=s.sharing where id=s.id;
if dest is not null and not exists(select from pilot.seats where id=dest and enabled) then return '{"error":"Contact unavailable"}'; end if;
if op='send' then insert into pilot.posts(sender,recipient,body) values(s.id,dest,trim(args->>'body')); end if;
return jsonb_build_object('me',s.id,'sharing',s.sharing,'people',(select jsonb_agg(jsonb_build_object('id',id,'name',handle,'seen',case when sharing and s.sharing then seen end) order by handle) from pilot.seats where enabled),
'posts',(select coalesce(jsonb_agg(x order by x.id),'[]') from (select * from pilot.posts where (dest is null and recipient is null) or (sender=s.id and recipient=dest) or (sender=dest and recipient=s.id) order by id desc limit 100)x));
end $$;
revoke all on function public.vibe_control,public.vibe_pilot from public;
grant execute on function public.vibe_control,public.vibe_pilot to anon,authenticated;
alter table public.spark_plan_prices drop constraint if exists spark_plan_prices_currency_check;
alter table public.spark_plan_prices add constraint spark_plan_prices_currency_check check(currency in ('USD','INR','AUD','EUR'));
alter table pilot.control enable row level security;
alter table pilot.seats enable row level security;
alter table pilot.posts enable row level security;
alter table pilot.activity enable row level security;
notify pgrst,'reload schema';
commit;
