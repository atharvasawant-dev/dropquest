-- DropQuest hosted schema. Apply in a new Supabase project before enabling live accounts.
-- All quest mutations go through SECURITY DEFINER RPCs. Clients never read challenges,
-- participant rows, exact coordinates, or clue hashes directly.
create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 40),
  birth_date date not null,
  blocked boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.users(id),
  title text not null check (length(trim(title)) between 4 and 100),
  kind text not null check (kind in ('treasure','photo','creative')),
  reward_label text not null default 'No reward',
  reward_kind text not null default 'none' check (reward_kind in ('none','badge','voucher','money')),
  currency char(3), reward_amount numeric(12,2), country_code char(2), place_label text not null default 'Public place',
  reward_status text not null default 'not_applicable' check(reward_status in ('not_applicable','promised','winner_declared','host_marked_paid','winner_confirmed','disputed')),
  public_location extensions.geography(point,4326) not null,
  exact_location extensions.geography(point,4326) not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  min_players int not null check (min_players between 2 and 100),
  max_players int not null check (max_players between min_players and 500),
  rules text not null check (length(trim(rules)) between 10 and 3000),
  winner_rule text not null check(length(trim(winner_rule)) between 8 and 1000),
  hunt_code_hash text,
  status text not null default 'pending' check(status in ('pending','open','live','ended','cancelled','rejected')),
  approved_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  constraint money_reward_shape check (reward_kind <> 'money' or (reward_amount > 0 and currency is not null and country_code is not null))
);
alter table public.challenges add column if not exists reward_kind text not null default 'none';
alter table public.challenges add column if not exists reward_amount numeric(12,2);
alter table public.challenges add column if not exists reward_status text not null default 'not_applicable';
alter table public.challenges add column if not exists country_code char(2);
alter table public.challenges add column if not exists place_label text not null default 'Public place';
create table if not exists public.participants (
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(challenge_id,user_id)
);
create table if not exists public.check_ins (
  id uuid primary key default gen_random_uuid(), challenge_id uuid not null, user_id uuid not null,
  location extensions.geography(point,4326) not null, checked_at timestamptz not null default now(),
  unique(challenge_id,user_id), foreign key(challenge_id,user_id) references public.participants(challenge_id,user_id) on delete cascade
);
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(), challenge_id uuid not null, user_id uuid not null,
  object_path text not null unique, created_at timestamptz not null default now(),
  foreign key(challenge_id,user_id) references public.participants(challenge_id,user_id) on delete cascade
);
create table if not exists public.ratings (
  challenge_id uuid not null references public.challenges(id), rater_id uuid not null references public.users(id),
  host_id uuid not null references public.users(id), score int not null check(score between 1 and 5), note text,
  created_at timestamptz not null default now(), primary key(challenge_id,rater_id)
);
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(), reporter_id uuid not null references public.users(id),
  challenge_id uuid references public.challenges(id), target_user_id uuid references public.users(id),
  reason text not null check(length(trim(reason)) between 8 and 1000), created_at timestamptz not null default now(), resolved_at timestamptz
);
create table if not exists public.blocks (
  blocker_id uuid not null references public.users(id), blocked_id uuid not null references public.users(id),
  created_at timestamptz not null default now(), primary key(blocker_id,blocked_id), check(blocker_id<>blocked_id)
);
create table if not exists public.host_payment_flags (
  challenge_id uuid primary key references public.challenges(id) on delete cascade,
  host_id uuid not null references public.users(id), winner_id uuid not null references public.users(id),
  reason text not null, created_at timestamptz not null default now(), resolved_at timestamptz
);
create table if not exists public.winners (
  challenge_id uuid primary key references public.challenges(id), user_id uuid not null references public.users(id), reason text not null check(length(trim(reason)) between 8 and 300), selected_at timestamptz not null default now()
);
alter table public.challenges add column if not exists ends_at timestamptz;
update public.challenges set ends_at=starts_at + interval '2 hours' where ends_at is null;
alter table public.challenges alter column ends_at set not null;
alter table public.winners add column if not exists reason text not null default 'Selected using the announced quest criteria';
create table if not exists public.code_attempts (
  challenge_id uuid not null references public.challenges(id) on delete cascade, user_id uuid not null references public.users(id) on delete cascade,
  attempted_at timestamptz not null default now(), primary key(challenge_id,user_id,attempted_at)
);
create table if not exists public.host_follows (
  follower_id uuid not null references public.users(id) on delete cascade, host_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(follower_id,host_id), check(follower_id<>host_id)
);
create table if not exists public.in_app_alerts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.users(id) on delete cascade,
  challenge_id uuid references public.challenges(id) on delete cascade, kind text not null, created_at timestamptz not null default now(), read_at timestamptz
);
create table if not exists public.notification_preferences (
  user_id uuid primary key references public.users(id) on delete cascade,
  home_location extensions.geography(point,4326), radius_km numeric not null default 10 check(radius_km between 1 and 100),
  updated_at timestamptz not null default now()
);
create table if not exists public.xp_ledger (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.users(id) on delete cascade,
  challenge_id uuid not null references public.challenges(id) on delete cascade, event text not null check(event in ('verified_completion')),
  points int not null check(points between 1 and 100), created_at timestamptz not null default now(), unique(user_id,challenge_id,event)
);
create table if not exists public.passport_badges (
  user_id uuid not null references public.users(id) on delete cascade, city_key text not null,
  badge text not null default 'city_scout', awarded_at timestamptz not null default now(), primary key(user_id,city_key,badge)
);
create index if not exists participants_challenge_idx on public.participants(challenge_id);
create index if not exists checkins_challenge_user_idx on public.check_ins(challenge_id,user_id);
create index if not exists code_attempts_recent_idx on public.code_attempts(challenge_id,user_id,attempted_at desc);
create index if not exists xp_weekly_city_idx on public.xp_ledger(created_at,user_id,challenge_id);
create index if not exists challenge_status_start_idx on public.challenges(status,starts_at);
create index if not exists challenge_public_location_idx on public.challenges using gist(public_location);
create table if not exists public.feature_flags (
  key text primary key, enabled boolean not null default false, updated_at timestamptz not null default now()
);
create table if not exists public.money_reward_countries (
  country_code char(2) primary key, enabled boolean not null default false, reviewed_at timestamptz, reviewed_by text
);
insert into public.feature_flags(key,enabled) values ('money_rewards',false) on conflict(key) do nothing;

alter table public.users enable row level security;
alter table public.admin_users enable row level security;
alter table public.challenges enable row level security;
alter table public.participants enable row level security;
alter table public.check_ins enable row level security;
alter table public.submissions enable row level security;
alter table public.ratings enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;
alter table public.host_payment_flags enable row level security;
alter table public.winners enable row level security;
alter table public.code_attempts enable row level security;
alter table public.host_follows enable row level security;
alter table public.in_app_alerts enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.xp_ledger enable row level security;
alter table public.passport_badges enable row level security;
alter table public.feature_flags enable row level security;
alter table public.money_reward_countries enable row level security;

drop policy if exists "own profile" on public.users;
drop policy if exists "insert own profile" on public.users;
drop policy if exists "update own profile" on public.users;
create policy "read own profile" on public.users for select to authenticated using (id=auth.uid());
create policy "insert own profile through rpc only" on public.users for all to authenticated using (false) with check (false);
create policy "read own alerts" on public.in_app_alerts for select to authenticated using (user_id=auth.uid());
create policy "mark own alerts read" on public.in_app_alerts for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "read own follows" on public.host_follows for select to authenticated using (follower_id=auth.uid());
create policy "read own xp" on public.xp_ledger for select to authenticated using (user_id=auth.uid());
create policy "read own passport" on public.passport_badges for select to authenticated using (user_id=auth.uid());
create policy "read reports by reporter" on public.reports for select to authenticated using (reporter_id=auth.uid());
create policy "read own ratings" on public.ratings for select to authenticated using (rater_id=auth.uid() or host_id=auth.uid());

revoke all on public.users,public.admin_users,public.challenges,public.participants,public.check_ins,public.submissions,public.ratings,public.reports,public.blocks,public.host_payment_flags,public.winners,public.code_attempts,public.host_follows,public.in_app_alerts,public.notification_preferences,public.xp_ledger,public.passport_badges,public.feature_flags,public.money_reward_countries from anon,authenticated;
grant select on public.users,public.in_app_alerts,public.host_follows,public.xp_ledger,public.passport_badges,public.ratings,public.reports to authenticated;
grant update(read_at) on public.in_app_alerts to authenticated;
grant usage on schema public to anon,authenticated;

drop view if exists public.challenge_feed;
create view public.challenge_feed with (security_invoker=false) as
 select c.id,c.host_id,u.display_name as host_name,c.title,c.kind,c.reward_label,c.reward_kind,c.currency,c.reward_amount,
   c.country_code,c.reward_status,extensions.st_y(c.public_location::extensions.geometry) as lat,extensions.st_x(c.public_location::extensions.geometry) as lng,c.starts_at,c.ends_at,
   c.min_players,c.max_players,c.rules,c.winner_rule,c.status,c.created_at,
   (select count(*)::int from public.participants p where p.challenge_id=c.id) as player_count,
   exists(select 1 from public.participants p where p.challenge_id=c.id and p.user_id=auth.uid()) as is_joined,
   exists(select 1 from public.winners w where w.challenge_id=c.id and w.user_id=auth.uid()) as is_winner,
   exists(select 1 from public.winners w where w.challenge_id=c.id) as has_winner,
   winner.display_name as winner_name,w.reason as winner_reason
 from public.challenges c join public.users u on u.id=c.host_id
 left join public.winners w on w.challenge_id=c.id left join public.users winner on winner.id=w.user_id
 where c.status in ('open','live','ended','cancelled') and not exists(select 1 from public.blocks b where
   (b.blocker_id=auth.uid() and b.blocked_id=c.host_id) or (b.blocker_id=c.host_id and b.blocked_id=auth.uid()));
revoke all on public.challenge_feed from anon,authenticated;
grant select on public.challenge_feed to anon,authenticated;

create or replace function public.complete_profile(p_display_name text,p_birth_date date)
returns void language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Sign in required'; end if;
 if p_birth_date is null or p_birth_date > (current_date - interval '18 years')::date then raise exception 'You must be at least 18'; end if;
 if length(trim(p_display_name)) not between 1 and 40 then raise exception 'Choose a name from 1 to 40 characters'; end if;
 insert into public.users(id,display_name,birth_date) values(uid,trim(p_display_name),p_birth_date)
 on conflict(id) do update set display_name=excluded.display_name;
end $$;

create or replace function public.assert_eligible_user()
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Sign in required'; end if;
 if not exists(select 1 from public.users u where u.id=uid and not u.blocked and u.birth_date <= (current_date - interval '18 years')::date) then raise exception 'Account is not eligible'; end if;
 return uid;
end $$;

drop function if exists public.create_challenge(text,text,text,text,text,numeric,char,char,double precision,double precision,timestamptz,int,int,text,text,text);
create or replace function public.create_challenge(p_title text,p_kind text,p_reward_label text,p_reward_kind text,p_place_label text,
 p_reward_amount numeric,p_currency char(3),p_country_code char(2),p_lat double precision,p_lng double precision,
 p_starts_at timestamptz,p_min_players int,p_max_players int,p_rules text,p_winner_rule text,p_ends_at timestamptz,p_hunt_code text default null)
returns uuid language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare uid uuid:=auth.uid(); cid uuid; exact extensions.geography(point,4326);
begin
 perform public.assert_eligible_user();
 if not exists(select 1 from public.admin_users a where a.user_id=uid)
    and not exists(select 1 from public.business_members m join public.businesses b on b.id=m.business_id where m.user_id=uid and b.status='active')
 then raise exception 'Only partner businesses can create quests'; end if;
 if p_lat is null or p_lng is null or abs(p_lat)>90 or abs(p_lng)>180 then raise exception 'Invalid location'; end if;
 if p_starts_at<=now() or p_ends_at<=p_starts_at or p_min_players<2 or p_max_players<p_min_players or p_max_players>500 then raise exception 'Invalid quest schedule or capacity'; end if;
 if p_kind not in ('treasure','photo','creative') then raise exception 'Invalid quest type'; end if;
 if p_kind='treasure' and length(trim(coalesce(p_hunt_code,'')))<4 then raise exception 'Treasure quests need a clue code of at least four characters'; end if;
 if p_kind in ('photo','creative') and length(trim(coalesce(p_winner_rule,''))) not between 8 and 1000 then raise exception 'Photo and creative quests need judging criteria (8-1000 characters)'; end if;
 if p_reward_kind='money' and (not coalesce((select enabled from public.feature_flags where key='money_rewards'),false) or not coalesce((select enabled from public.money_reward_countries where country_code=p_country_code),false) or p_reward_amount is null or p_reward_amount<=0 or p_currency is null or p_country_code is null) then raise exception 'Money rewards are not enabled for this country'; end if;
 if p_reward_kind not in ('none','badge','voucher','money') then raise exception 'Invalid reward type'; end if;
 if p_reward_kind='none' then p_reward_label:='No reward'; end if;
 if p_reward_kind='badge' then p_reward_label:='Scout badge'; end if;
 if p_reward_kind='voucher' and length(trim(coalesce(p_reward_label,''))) not between 3 and 60 then raise exception 'Describe the voucher in 3 to 60 characters'; end if;
 if p_reward_kind<>'money' then p_reward_amount:=null; p_currency:=null; end if;
 exact:=extensions.st_setsrid(extensions.st_makepoint(p_lng,p_lat),4326)::extensions.geography;
 insert into public.challenges(host_id,title,kind,reward_label,reward_kind,reward_amount,currency,country_code,place_label,reward_status,public_location,exact_location,starts_at,ends_at,min_players,max_players,rules,winner_rule,hunt_code_hash)
 values(uid,trim(p_title),p_kind,p_reward_label,p_reward_kind,p_reward_amount,p_currency,p_country_code,trim(p_place_label),
   case when p_reward_kind='money' then 'promised' else 'not_applicable' end,exact,exact,p_starts_at,p_ends_at,p_min_players,p_max_players,trim(p_rules),trim(p_winner_rule),
   case when p_hunt_code is null or trim(p_hunt_code)='' then null else encode(extensions.digest(lower(trim(p_hunt_code)),'sha256'),'hex') end)
 returning id into cid;
 return cid;
end $$;

create or replace function public.approve_challenge(p_challenge_id uuid,p_approve boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); host uuid;
begin
 if not exists(select 1 from public.admin_users where user_id=uid) then raise exception 'Admin access required'; end if;
 if p_approve and not exists(select 1 from public.quest_perks q where q.challenge_id=p_challenge_id and q.tier='winner') then raise exception 'Add a winner coupon before approval'; end if;
 update public.challenges set status=case when p_approve then 'open' else 'rejected' end,approved_by=uid
 where id=p_challenge_id and status='pending' returning host_id into host;
 if not found then raise exception 'Pending quest not found'; end if;
 if p_approve then
   insert into public.in_app_alerts(user_id,challenge_id,kind)
   select follower_id,p_challenge_id,'new_host_quest' from public.host_follows where host_id=host;
   insert into public.in_app_alerts(user_id,challenge_id,kind)
   select np.user_id,p_challenge_id,'nearby_quest' from public.notification_preferences np join public.challenges c on c.id=p_challenge_id
   where np.home_location is not null and extensions.st_dwithin(np.home_location,c.public_location,np.radius_km*1000)
   on conflict do nothing;
 end if;
end $$;

create or replace function public.pending_challenges()
returns table(id uuid,host_id uuid,host_name text,title text,kind text,reward_label text,place_label text,lat double precision,lng double precision,starts_at timestamptz,min_players int,max_players int,rules text,created_at timestamptz)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.admin_users where user_id=uid) then raise exception 'Admin access required'; end if;
 return query select c.id,c.host_id,u.display_name,c.title,c.kind,c.reward_label,c.place_label,
   extensions.st_y(c.public_location::extensions.geometry),extensions.st_x(c.public_location::extensions.geometry),c.starts_at,c.min_players,c.max_players,c.rules,c.created_at
 from public.challenges c join public.users u on u.id=c.host_id where c.status='pending' order by c.created_at;
end $$;

create or replace function public.pending_reports()
returns table(id uuid,reporter_name text,challenge_title text,target_name text,reason text,created_at timestamptz)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.admin_users where user_id=uid) then raise exception 'Admin access required'; end if;
 return query select r.id,reporter.display_name,c.title,target.display_name,r.reason,r.created_at
 from public.reports r join public.users reporter on reporter.id=r.reporter_id
 left join public.challenges c on c.id=r.challenge_id left join public.users target on target.id=r.target_user_id
 where r.resolved_at is null order by r.created_at;
end $$;

create or replace function public.moderate_report(p_report_id uuid,p_block_target boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); target uuid;
begin
 if not exists(select 1 from public.admin_users where user_id=uid) then raise exception 'Admin access required'; end if;
 update public.reports set resolved_at=now() where id=p_report_id and resolved_at is null returning target_user_id into target;
 if not found then raise exception 'Open report not found'; end if;
 if p_block_target and target is not null then update public.users set blocked=true where id=target; end if;
end $$;

create or replace function public.join_challenge(p_challenge_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype; n int;
begin
 select * into c from public.challenges where id=p_challenge_id for update;
 if not found or c.status<>'open' or c.starts_at<=now() then raise exception 'Quest is not open for joining'; end if;
 if c.host_id=uid then raise exception 'Hosts cannot join their own quest'; end if;
 if exists(select 1 from public.blocks b where (b.blocker_id=uid and b.blocked_id=c.host_id) or (b.blocker_id=c.host_id and b.blocked_id=uid)) then raise exception 'This quest is unavailable'; end if;
 select count(*) into n from public.participants where challenge_id=p_challenge_id;
 if n>=c.max_players then raise exception 'Quest is full'; end if;
 insert into public.participants(challenge_id,user_id) values(p_challenge_id,uid);
 return jsonb_build_object('joined',true,'player_count',n+1,'max_players',c.max_players);
end $$;

create or replace function public.check_in(p_challenge_id uuid,p_lat double precision,p_lng double precision)
returns void language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype; point extensions.geography(point,4326);
begin
 if p_lat is null or p_lng is null or abs(p_lat)>90 or abs(p_lng)>180 then raise exception 'Invalid check-in location'; end if;
 select * into c from public.challenges where id=p_challenge_id for update;
 if not found or c.status<>'live' or c.starts_at>now() or c.ends_at<=now() then raise exception 'Quest is not live'; end if;
 if not exists(select 1 from public.participants where challenge_id=p_challenge_id and user_id=uid) then raise exception 'Join this quest first'; end if;
 point:=extensions.st_setsrid(extensions.st_makepoint(p_lng,p_lat),4326)::extensions.geography;
 if not extensions.st_dwithin(point,c.exact_location,100) then raise exception 'Move within 100 metres of the quest'; end if;
 insert into public.check_ins(challenge_id,user_id,location) values(p_challenge_id,uid,point) on conflict(challenge_id,user_id) do nothing;
end $$;

create or replace function public.get_joined_location(p_challenge_id uuid)
returns table(lat double precision,lng double precision) language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.participants where challenge_id=p_challenge_id and user_id=uid) then raise exception 'Join this quest to view its exact location'; end if;
 return query select extensions.st_y(c.exact_location::extensions.geometry),extensions.st_x(c.exact_location::extensions.geometry) from public.challenges c where c.id=p_challenge_id;
end $$;

create or replace function public.submit_hunt_code(p_challenge_id uuid,p_code text)
returns jsonb language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype; tries int;
begin
 select * into c from public.challenges where id=p_challenge_id for update;
 if not found or c.kind<>'treasure' or c.status<>'live' or c.ends_at<=now() then raise exception 'Hunt is not accepting codes'; end if;
 if c.host_id=uid then raise exception 'Hosts cannot win their own quest'; end if;
 if not exists(select 1 from public.check_ins where challenge_id=p_challenge_id and user_id=uid) then raise exception 'Complete location check-in first'; end if;
 select count(*) into tries from public.code_attempts where challenge_id=p_challenge_id and user_id=uid and attempted_at>now()-interval '10 minutes';
 if tries>=5 then raise exception 'Too many attempts. Try again later'; end if;
 insert into public.code_attempts(challenge_id,user_id,attempted_at) values(p_challenge_id,uid,clock_timestamp());
 if c.hunt_code_hash is null or c.hunt_code_hash<>encode(extensions.digest(lower(trim(coalesce(p_code,''))),'sha256'),'hex') then
   return jsonb_build_object('winner',false,'remaining_attempts',greatest(0,4-tries));
 end if;
 insert into public.winners(challenge_id,user_id,reason) values(p_challenge_id,uid,'First checked-in participant to submit the correct clue code') on conflict(challenge_id) do nothing;
 update public.challenges set status='ended' where id=p_challenge_id;
 update public.challenges set reward_status='winner_declared' where id=p_challenge_id and reward_kind='money';
 insert into public.in_app_alerts(user_id,challenge_id,kind) values(uid,p_challenge_id,'quest_won');
 insert into public.xp_ledger(user_id,challenge_id,event,points) values(uid,p_challenge_id,'verified_completion',50) on conflict do nothing;
 insert into public.passport_badges(user_id,city_key,badge)
 select uid,regexp_replace(lower(pc.place_label),'[^a-z0-9]+','-','g'),'city_scout'
 from public.challenges pc where pc.id=p_challenge_id and (select count(*) from public.xp_ledger x join public.challenges xq on xq.id=x.challenge_id
   where x.user_id=uid and regexp_replace(lower(xq.place_label),'[^a-z0-9]+','-','g')=regexp_replace(lower(pc.place_label),'[^a-z0-9]+','-','g'))>=3
 on conflict do nothing;
 return (select jsonb_build_object('winner',true,'winner_name',u.display_name,'winner_reason',w.reason) from public.winners w join public.users u on u.id=w.user_id where w.challenge_id=p_challenge_id and w.user_id=uid);
end $$;

create or replace function public.register_submission(p_challenge_id uuid,p_object_path text)
returns uuid language plpgsql security definer set search_path=public,storage,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); sid uuid;
begin
 if split_part(p_object_path,'/',1)<>p_challenge_id::text or split_part(p_object_path,'/',2)<>uid::text then raise exception 'Invalid submission path'; end if;
 if not exists(select 1 from public.challenges c join public.participants p on p.challenge_id=c.id join public.check_ins ci on ci.challenge_id=p.challenge_id and ci.user_id=p.user_id where c.id=p_challenge_id and c.kind in ('photo','creative') and c.status='live' and c.ends_at>now() and p.user_id=uid)
 then raise exception 'Quest is not accepting submissions'; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='quest-submissions' and o.name=p_object_path and o.owner_id=uid::text) then raise exception 'Upload not found'; end if;
 insert into public.submissions(challenge_id,user_id,object_path) values(p_challenge_id,uid,p_object_path) returning id into sid;
 return sid;
end $$;

create or replace function public.can_upload_submission(p_object_path text)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.participants p join public.challenges c on c.id=p.challenge_id
   join public.check_ins ci on ci.challenge_id=p.challenge_id and ci.user_id=p.user_id
   where p.user_id=auth.uid() and c.id::text=split_part(p_object_path,'/',1) and c.kind in ('photo','creative') and c.status='live' and c.ends_at>now()
   and split_part(p_object_path,'/',2)=auth.uid()::text and auth.uid() is not null)
$$;

create or replace function public.can_read_submission(p_object_path text)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.submissions s join public.challenges c on c.id=s.challenge_id
   where s.object_path=p_object_path and (s.user_id=auth.uid() or c.host_id=auth.uid()
     or (c.status='ended' and c.ends_at+interval '24 hours'<=now() and exists(select 1 from public.admin_users a where a.user_id=auth.uid()))))
$$;

drop function if exists public.select_winner(uuid,uuid);
create or replace function public.record_creative_winner(p_challenge_id uuid,p_winner_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.challenges%rowtype;
begin
 if length(trim(coalesce(p_reason,''))) not between 8 and 300 then raise exception 'Add a short winner reason (8-300 characters)'; end if;
 select * into c from public.challenges where id=p_challenge_id for update;
 if not found or c.kind not in ('photo','creative') then raise exception 'Creative quest not found'; end if;
 if p_winner_id=c.host_id then raise exception 'A host cannot win their own quest'; end if;
 if c.status<>'ended' or c.ends_at>now() then raise exception 'The quest must end before a winner is selected'; end if;
 if not exists(select 1 from public.submissions s join public.check_ins ci on ci.challenge_id=s.challenge_id and ci.user_id=s.user_id where s.challenge_id=p_challenge_id and s.user_id=p_winner_id) then raise exception 'Winner must be a checked-in participant with a submission'; end if;
 insert into public.winners(challenge_id,user_id,reason) values(p_challenge_id,p_winner_id,trim(p_reason)) on conflict(challenge_id) do nothing;
 if not found then raise exception 'Winner already selected'; end if;
 update public.challenges set reward_status=case when reward_kind='money' then 'winner_declared' else 'not_applicable' end where id=p_challenge_id;
 insert into public.in_app_alerts(user_id,challenge_id,kind) values(p_winner_id,p_challenge_id,'quest_won');
 insert into public.xp_ledger(user_id,challenge_id,event,points)
 select p.user_id,p_challenge_id,'verified_completion',case when p.user_id=p_winner_id then 50 else 20 end
 from public.participants p join public.check_ins ci on ci.challenge_id=p.challenge_id and ci.user_id=p.user_id
 where p.challenge_id=p_challenge_id on conflict do nothing;
 insert into public.passport_badges(user_id,city_key,badge)
 select x.user_id,regexp_replace(lower(pc.place_label),'[^a-z0-9]+','-','g'),'city_scout'
 from public.xp_ledger x join public.challenges pc on pc.id=x.challenge_id
 where x.user_id in(select p.user_id from public.participants p where p.challenge_id=p_challenge_id)
 group by x.user_id,regexp_replace(lower(pc.place_label),'[^a-z0-9]+','-','g')
 having count(distinct x.challenge_id)>=3 on conflict do nothing;
 return (select jsonb_build_object('winner_name',u.display_name,'winner_reason',w.reason) from public.winners w join public.users u on u.id=w.user_id where w.challenge_id=p_challenge_id);
end $$;

create or replace function public.select_winner(p_challenge_id uuid,p_winner_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype;
begin
 select * into c from public.challenges where id=p_challenge_id for update;
 if not found or c.host_id<>uid or c.kind not in ('photo','creative') then raise exception 'Only this quest host can select its winner'; end if;
 if now()>c.ends_at+interval '24 hours' then raise exception 'Host judging period ended; Scout HQ must decide'; end if;
 if c.status='live' and c.ends_at<=now() then update public.challenges set status='ended' where id=p_challenge_id; end if;
 return public.record_creative_winner(p_challenge_id,p_winner_id,p_reason);
end $$;

create or replace function public.admin_winner_decisions()
returns table(id uuid,title text,place_label text,ends_at timestamptz,winner_rule text,submission_count int)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.admin_users where user_id=uid) then raise exception 'Admin access required'; end if;
 return query select c.id,c.title,c.place_label,c.ends_at,c.winner_rule,count(s.id)::int
 from public.challenges c join public.submissions s on s.challenge_id=c.id
 where c.kind in ('photo','creative') and c.status='ended' and c.ends_at+interval '24 hours'<=now()
 and not exists(select 1 from public.winners w where w.challenge_id=c.id)
 group by c.id order by c.ends_at;
end $$;

create or replace function public.admin_select_winner(p_challenge_id uuid,p_winner_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype;
begin
 if not exists(select 1 from public.admin_users where user_id=uid) then raise exception 'Admin access required'; end if;
 select * into c from public.challenges where id=p_challenge_id;
 if not found or c.kind not in ('photo','creative') or c.status<>'ended' or c.ends_at+interval '24 hours'>now() then raise exception 'No overdue winner decision is available'; end if;
 return public.record_creative_winner(p_challenge_id,p_winner_id,p_reason);
end $$;

create or replace function public.get_quest_submissions(p_challenge_id uuid)
returns table(id uuid,user_id uuid,display_name text,object_path text,created_at timestamptz)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.challenges c where c.id=p_challenge_id and c.kind in ('photo','creative') and (((c.host_id=uid and c.status='ended') or (c.host_id=uid and c.status='live' and c.ends_at<=now())) and c.ends_at+interval '24 hours'>=now() or (exists(select 1 from public.admin_users a where a.user_id=uid) and c.status='ended' and c.ends_at+interval '24 hours'<=now()))) then raise exception 'Host or overdue admin decision access required'; end if;
 return query select s.id,s.user_id,u.display_name,s.object_path,s.created_at from public.submissions s join public.users u on u.id=s.user_id
 where s.challenge_id=p_challenge_id order by s.created_at;
end $$;

create or replace function public.create_report(p_challenge_id uuid,p_target_user_id uuid,p_reason text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); rid uuid;
begin
 if length(trim(p_reason))<8 then raise exception 'Please describe the concern'; end if;
 insert into public.reports(reporter_id,challenge_id,target_user_id,reason) values(uid,p_challenge_id,p_target_user_id,trim(p_reason)) returning id into rid;
 return rid;
end $$;

create or replace function public.follow_host(p_host_id uuid,p_follow boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if p_host_id=uid then raise exception 'You cannot follow yourself'; end if;
 if p_follow then insert into public.host_follows(follower_id,host_id) values(uid,p_host_id) on conflict do nothing;
 else delete from public.host_follows where follower_id=uid and host_id=p_host_id; end if;
end $$;

create or replace function public.set_nearby_alert_area(p_lat double precision,p_lng double precision,p_radius_km numeric)
returns void language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if p_lat is null or p_lng is null or abs(p_lat)>90 or abs(p_lng)>180 or p_radius_km not between 1 and 100 then raise exception 'Invalid alert area'; end if;
 insert into public.notification_preferences(user_id,home_location,radius_km) values(uid,extensions.st_setsrid(extensions.st_makepoint(p_lng,p_lat),4326)::extensions.geography,p_radius_km)
 on conflict(user_id) do update set home_location=excluded.home_location,radius_km=excluded.radius_km,updated_at=now();
end $$;

create or replace function public.clear_nearby_alert_area()
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin delete from public.notification_preferences where user_id=uid; end $$;

create or replace function public.nearby_alerts_enabled()
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select auth.uid() is not null and exists(select 1 from public.notification_preferences where user_id=auth.uid() and home_location is not null)
$$;

create or replace function public.weekly_city_leaderboard(p_city_key text)
returns table(display_name text,xp int,verified_quests int)
language sql stable security definer set search_path=public,pg_temp as $$
 select u.display_name,sum(x.points)::int,count(distinct x.challenge_id)::int
 from public.xp_ledger x join public.users u on u.id=x.user_id join public.challenges c on c.id=x.challenge_id
 where x.created_at>=date_trunc('week',now()) and lower(c.place_label) like '%'||lower(trim(p_city_key))||'%'
 group by u.id,u.display_name order by sum(x.points) desc,count(distinct x.challenge_id) desc limit 10
$$;

create or replace function public.city_activity_counts(p_city_key text)
returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 with city_quests as (select id from public.challenges where status in ('open','live','ended','cancelled') and lower(place_label) like '%'||lower(trim(p_city_key))||'%'),
 joins as (select count(*)::int n,count(distinct user_id)::int people from public.participants where challenge_id in(select id from city_quests)),
 completes as (select count(*)::int n,count(distinct user_id)::int people from public.xp_ledger where challenge_id in(select id from city_quests)),
 returning_players as (select count(*)::int n from (select x.user_id from public.xp_ledger x where x.challenge_id in(select id from city_quests) group by x.user_id having count(distinct x.challenge_id)>1) s)
 select case when joins.people<10 then jsonb_build_object('suppressed',true) else jsonb_build_object('suppressed',false,'joins',joins.n,'completions',completes.n,'returning_players',returning_players.n) end
 from joins,completes,returning_players
$$;

create or replace function public.mark_reward_paid(p_challenge_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 update public.challenges set reward_status='host_marked_paid' where id=p_challenge_id and host_id=uid and reward_kind='money' and status='ended' and reward_status in ('winner_declared','disputed');
 if not found then raise exception 'Reward cannot be marked paid'; end if;
end $$;

create or replace function public.confirm_reward(p_challenge_id uuid,p_received boolean,p_note text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); winner uuid;
begin
 select user_id into winner from public.winners where challenge_id=p_challenge_id;
 if winner is distinct from uid then raise exception 'Winner access required'; end if;
 if not p_received then
   update public.challenges set reward_status='disputed' where id=p_challenge_id and reward_kind='money' and reward_status in ('winner_declared','host_marked_paid');
   if not found then raise exception 'There is no unpaid money reward to dispute'; end if;
   insert into public.reports(reporter_id,challenge_id,target_user_id,reason) values(uid,p_challenge_id,(select host_id from public.challenges where id=p_challenge_id),left(coalesce(nullif(trim(p_note),''),'Host has not paid the promised reward'),1000));
   insert into public.host_payment_flags(challenge_id,host_id,winner_id,reason) values(p_challenge_id,(select host_id from public.challenges where id=p_challenge_id),uid,left(coalesce(nullif(trim(p_note),''),'Host has not paid the promised reward'),1000)) on conflict(challenge_id) do nothing;
 else
   update public.challenges set reward_status='winner_confirmed' where id=p_challenge_id and reward_kind='money' and reward_status='host_marked_paid';
   if not found then raise exception 'Host has not marked this reward paid'; end if;
 end if;
end $$;

create or replace function public.block_user(p_target_id uuid,p_block boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if uid=p_target_id then raise exception 'You cannot block yourself'; end if;
 if p_block then insert into public.blocks(blocker_id,blocked_id) values(uid,p_target_id) on conflict do nothing;
 else delete from public.blocks where blocker_id=uid and blocked_id=p_target_id; end if;
end $$;

create or replace function public.admin_set_blocked(p_target_id uuid,p_blocked boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.admin_users where user_id=uid) then raise exception 'Admin access required'; end if;
 update public.users set blocked=p_blocked where id=p_target_id;
 if not found then raise exception 'User not found'; end if;
end $$;

create or replace function public.rate_host(p_challenge_id uuid,p_score int,p_note text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); host uuid;
begin
 select c.host_id into host from public.challenges c join public.winners w on w.challenge_id=c.id where c.id=p_challenge_id and c.status='ended';
 if host is null or not exists(select 1 from public.participants where challenge_id=p_challenge_id and user_id=uid) then raise exception 'Finished participant access required'; end if;
 insert into public.ratings(challenge_id,rater_id,host_id,score,note) values(p_challenge_id,uid,host,p_score,left(p_note,500));
end $$;

create or replace function public.finish_due_challenges()
returns int language plpgsql security definer set search_path=public,pg_temp as $$
declare changed int:=0; ended_ids uuid[];
begin
 with due as (select c.id from public.challenges c where c.status='open' and c.starts_at<=now() for update skip locked),
 updated as (update public.challenges c set status=case when (select count(*) from public.participants p where p.challenge_id=c.id)>=c.min_players then 'live' else 'cancelled' end
   from due where c.id=due.id returning c.id,c.status)
 insert into public.in_app_alerts(user_id,challenge_id,kind)
 select p.user_id,u.id,case when u.status='live' then 'quest_live' else 'quest_cancelled' end
 from updated u join public.participants p on p.challenge_id=u.id;
 get diagnostics changed=row_count;
 with due as (select c.id from public.challenges c where c.status='live' and c.ends_at<=now() for update skip locked),
 updated as (update public.challenges c set status='ended' from due where c.id=due.id returning c.id,c.kind,c.host_id,c.ends_at)
 select array_agg(id) filter(where kind in ('photo','creative')) into ended_ids from updated;
 if coalesce(array_length(ended_ids,1),0)>0 then
   insert into public.in_app_alerts(user_id,challenge_id,kind)
   select host_id,id,'quest_ended' from public.challenges where id=any(ended_ids);
 end if;
 insert into public.in_app_alerts(user_id,challenge_id,kind)
 select a.user_id,c.id,'winner_decision_due'
 from public.challenges c join public.admin_users a on true
 where c.kind in ('photo','creative') and c.status='ended' and c.ends_at+interval '24 hours'<=now()
   and exists(select 1 from public.submissions s where s.challenge_id=c.id)
   and not exists(select 1 from public.winners w where w.challenge_id=c.id)
   and not exists(select 1 from public.in_app_alerts old where old.user_id=a.user_id and old.challenge_id=c.id and old.kind='winner_decision_due');
 return changed+coalesce(array_length(ended_ids,1),0);
end $$;

-- Users may only call named operations. Sensitive tables remain inaccessible to table REST routes.
revoke all on function public.complete_profile(text,date) from public,anon;
revoke all on function public.assert_eligible_user() from public,anon;
revoke all on function public.create_challenge(text,text,text,text,text,numeric,char,char,double precision,double precision,timestamptz,int,int,text,text,timestamptz,text) from public,anon;
revoke all on function public.approve_challenge(uuid,boolean) from public,anon;
revoke all on function public.pending_challenges() from public,anon;
revoke all on function public.pending_reports() from public,anon;
revoke all on function public.moderate_report(uuid,boolean) from public,anon;
revoke all on function public.join_challenge(uuid) from public,anon;
revoke all on function public.check_in(uuid,double precision,double precision) from public,anon;
revoke all on function public.get_joined_location(uuid) from public,anon;
revoke all on function public.submit_hunt_code(uuid,text) from public,anon;
revoke all on function public.register_submission(uuid,text) from public,anon;
revoke all on function public.can_upload_submission(text) from public,anon;
revoke all on function public.can_read_submission(text) from public,anon;
revoke all on function public.record_creative_winner(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.select_winner(uuid,uuid,text) from public,anon;
revoke all on function public.admin_winner_decisions() from public,anon;
revoke all on function public.admin_select_winner(uuid,uuid,text) from public,anon;
revoke all on function public.get_quest_submissions(uuid) from public,anon;
revoke all on function public.create_report(uuid,uuid,text) from public,anon;
revoke all on function public.follow_host(uuid,boolean) from public,anon;
revoke all on function public.set_nearby_alert_area(double precision,double precision,numeric) from public,anon;
revoke all on function public.clear_nearby_alert_area() from public,anon;
revoke all on function public.nearby_alerts_enabled() from public,anon;
revoke all on function public.weekly_city_leaderboard(text) from public,anon;
revoke all on function public.city_activity_counts(text) from public,anon;
revoke all on function public.mark_reward_paid(uuid) from public,anon;
revoke all on function public.confirm_reward(uuid,boolean,text) from public,anon;
revoke all on function public.block_user(uuid,boolean) from public,anon;
revoke all on function public.admin_set_blocked(uuid,boolean) from public,anon;
revoke all on function public.rate_host(uuid,int,text) from public,anon;
revoke all on function public.finish_due_challenges() from public,anon,authenticated;
grant execute on function public.complete_profile(text,date),public.create_challenge(text,text,text,text,text,numeric,char,char,double precision,double precision,timestamptz,int,int,text,text,timestamptz,text),public.approve_challenge(uuid,boolean),public.pending_challenges(),public.pending_reports(),public.moderate_report(uuid,boolean),public.join_challenge(uuid),public.check_in(uuid,double precision,double precision),public.get_joined_location(uuid),public.submit_hunt_code(uuid,text),public.register_submission(uuid,text),public.select_winner(uuid,uuid,text),public.admin_winner_decisions(),public.admin_select_winner(uuid,uuid,text),public.get_quest_submissions(uuid),public.create_report(uuid,uuid,text),public.follow_host(uuid,boolean),public.set_nearby_alert_area(double precision,double precision,numeric),public.clear_nearby_alert_area(),public.nearby_alerts_enabled(),public.weekly_city_leaderboard(text),public.city_activity_counts(text),public.mark_reward_paid(uuid),public.confirm_reward(uuid,boolean,text),public.block_user(uuid,boolean),public.admin_set_blocked(uuid,boolean),public.rate_host(uuid,int,text),public.can_upload_submission(text),public.can_read_submission(text) to authenticated;
grant execute on function public.finish_due_challenges() to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('quest-submissions','quest-submissions',false,20971520,array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "participant upload to own live quest" on storage.objects;
create policy "participant upload to own live quest" on storage.objects for insert to authenticated
with check(bucket_id='quest-submissions' and public.can_upload_submission(name));
drop policy if exists "participants read own quest uploads" on storage.objects;
create policy "participants read own quest uploads" on storage.objects for select to authenticated
using(bucket_id='quest-submissions' and public.can_read_submission(name));

-- Operators must insert trusted administrator UUIDs using the SQL editor, never from the client.
-- Schedule `select public.finish_due_challenges();` using Supabase Cron before real quests go live.

-- Start, cancel and end quests automatically, checked every minute.
create extension if not exists pg_cron;
select cron.schedule('dropquest-finish-due','* * * * *','select public.finish_due_challenges();');

-- ===== Quest Perks: partner businesses, coupons, redemption =====
-- Players never pay. A partner business attaches perks to a quest and redeems one-time codes.

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 80),
  category text not null default 'shop' check (length(category) between 2 and 40),
  address text not null default '' check (length(address) <= 200),
  contact text not null default '' check (length(contact) <= 120),
  status text not null default 'active' check (status in ('active','paused')),
  created_at timestamptz not null default now()
);
create table if not exists public.business_members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (business_id,user_id)
);
create table if not exists public.quest_perks (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  business_id uuid not null references public.businesses(id),
  tier text not null check (tier in ('checkin','winner')),
  title text not null check (length(trim(title)) between 3 and 80),
  terms text not null default '' check (length(terms) <= 500),
  max_claims int not null check (max_claims between 1 and 1000),
  valid_days int not null default 7 check (valid_days between 1 and 90),
  created_at timestamptz not null default now(),
  unique (challenge_id,tier)
);
create table if not exists public.perk_coupons (
  id uuid primary key default gen_random_uuid(),
  perk_id uuid not null references public.quest_perks(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  code text not null unique,
  status text not null default 'issued' check (status in ('issued','redeemed')),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  redeemed_by uuid references public.users(id) on delete set null,
  unique (perk_id,user_id)
);
create table if not exists public.partner_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  business_name text not null check (length(trim(business_name)) between 2 and 80),
  contact_name text not null check (length(trim(contact_name)) between 2 and 60),
  contact text not null check (length(trim(contact)) between 6 and 120),
  city text not null check (length(trim(city)) between 2 and 60),
  message text not null default '' check (length(message) <= 500),
  status text not null default 'new' check (status in ('new','closed')),
  created_at timestamptz not null default now()
);
create unique index if not exists partner_requests_one_open on public.partner_requests(user_id) where status='new';

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.quest_perks enable row level security;
alter table public.perk_coupons enable row level security;
alter table public.partner_requests enable row level security;
revoke all on public.businesses,public.business_members,public.quest_perks,public.perk_coupons,public.partner_requests from anon,authenticated;

create or replace function public.assert_admin()
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.admin_users a where a.user_id=uid) then raise exception 'Admin access required'; end if;
 return uid;
end $$;

create or replace function public.new_coupon_code()
returns text language sql volatile set search_path=public,extensions,pg_temp as $$
 select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',1+(get_byte(b.bytes,i)%31),1),'')
 from (select extensions.gen_random_bytes(8) as bytes) b, generate_series(0,7) i
$$;

-- Coupons are created by the database when a check-in or a winner is recorded.
create or replace function public.issue_coupons()
returns trigger language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare p public.quest_perks%rowtype; n int;
begin
 for p in select * from public.quest_perks q where q.challenge_id=new.challenge_id and q.tier=tg_argv[0] for update loop
   if exists(select 1 from public.business_members m where m.business_id=p.business_id and m.user_id=new.user_id) then continue; end if;
   if not exists(select 1 from public.businesses b where b.id=p.business_id and b.status='active') then continue; end if;
   select count(*) into n from public.perk_coupons k where k.perk_id=p.id;
   if n>=p.max_claims then continue; end if;
   insert into public.perk_coupons(perk_id,user_id,code,expires_at)
   values(p.id,new.user_id,public.new_coupon_code(),now()+make_interval(days=>p.valid_days))
   on conflict(perk_id,user_id) do nothing;
 end loop;
 return new;
end $$;
drop trigger if exists issue_checkin_coupon on public.check_ins;
create trigger issue_checkin_coupon after insert on public.check_ins for each row execute function public.issue_coupons('checkin');
drop trigger if exists issue_winner_coupon on public.winners;
create trigger issue_winner_coupon after insert on public.winners for each row execute function public.issue_coupons('winner');

create or replace function public.admin_create_business(p_name text,p_category text,p_address text,p_contact text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare new_id uuid;
begin
 perform public.assert_admin();
 insert into public.businesses(name,category,address,contact)
 values(trim(p_name),coalesce(nullif(trim(p_category),''),'shop'),coalesce(trim(p_address),''),coalesce(trim(p_contact),'')) returning id into new_id;
 return new_id;
end $$;

create or replace function public.admin_set_business_member(p_business_id uuid,p_email text,p_member boolean)
returns void language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare target uuid;
begin
 perform public.assert_admin();
 select u.id into target from auth.users au join public.users u on u.id=au.id where lower(au.email)=lower(trim(p_email));
 if target is null then raise exception 'No completed profile uses that email. Ask them to sign in once first'; end if;
 if p_member then
   insert into public.business_members(business_id,user_id) values(p_business_id,target) on conflict do nothing;
 else
   delete from public.business_members m where m.business_id=p_business_id and m.user_id=target;
 end if;
end $$;

create or replace function public.admin_set_business_status(p_business_id uuid,p_status text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.assert_admin();
 update public.businesses b set status=p_status where b.id=p_business_id;
 if not found then raise exception 'Business not found'; end if;
end $$;

create or replace function public.admin_list_businesses()
returns table(id uuid,name text,category text,address text,contact text,status text,member_emails text[],redeemed_total int)
language plpgsql security definer set search_path=public,auth,pg_temp as $$
begin
 perform public.assert_admin();
 return query select b.id,b.name,b.category,b.address,b.contact,b.status,
   array(select au.email::text from public.business_members m join auth.users au on au.id=m.user_id where m.business_id=b.id order by au.email),
   (select count(*)::int from public.perk_coupons k join public.quest_perks q on q.id=k.perk_id where q.business_id=b.id and k.status='redeemed')
 from public.businesses b order by b.name;
end $$;

create or replace function public.my_businesses()
returns table(id uuid,name text,address text,status text)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 return query select b.id,b.name,b.address,b.status from public.businesses b
 join public.business_members m on m.business_id=b.id where m.user_id=uid order by b.name;
end $$;

-- Perks can only be set while the quest is pending, so admin approval covers them.
create or replace function public.set_quest_perk(p_challenge_id uuid,p_business_id uuid,p_tier text,p_title text,p_terms text,p_max_claims int,p_valid_days int)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype; perk uuid;
begin
 select * into c from public.challenges x where x.id=p_challenge_id for update;
 if not found then raise exception 'Quest not found'; end if;
 if not exists(select 1 from public.admin_users a where a.user_id=uid)
    and not (c.host_id=uid and exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=uid))
 then raise exception 'Only the partner hosting this quest can add perks'; end if;
 if c.status<>'pending' then raise exception 'Perks can only be changed before the quest is approved'; end if;
 if not exists(select 1 from public.businesses b where b.id=p_business_id and b.status='active') then raise exception 'Partner account is not active'; end if;
 insert into public.quest_perks(challenge_id,business_id,tier,title,terms,max_claims,valid_days)
 values(p_challenge_id,p_business_id,p_tier,trim(p_title),coalesce(trim(p_terms),''),p_max_claims,coalesce(p_valid_days,7))
 on conflict(challenge_id,tier) do update set business_id=excluded.business_id,title=excluded.title,terms=excluded.terms,max_claims=excluded.max_claims,valid_days=excluded.valid_days
 returning id into perk;
 return perk;
end $$;

create or replace function public.get_quest_perks(p_challenge_ids uuid[])
returns table(challenge_id uuid,business_name text,business_address text,tier text,title text,terms text,max_claims int,claimed int,valid_days int)
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 return query select q.challenge_id,b.name,b.address,q.tier,q.title,q.terms,q.max_claims,
   (select count(*)::int from public.perk_coupons k where k.perk_id=q.id),q.valid_days
 from public.quest_perks q join public.businesses b on b.id=q.business_id join public.challenges c on c.id=q.challenge_id
 where q.challenge_id=any(p_challenge_ids)
   and ((b.status='active' and c.status in ('open','live','ended','cancelled')) or c.host_id=auth.uid()
     or exists(select 1 from public.admin_users a where a.user_id=auth.uid()))
 order by q.challenge_id,q.tier;
end $$;

create or replace function public.my_coupons()
returns table(code text,status text,tier text,title text,terms text,business_name text,business_address text,quest_title text,issued_at timestamptz,expires_at timestamptz,redeemed_at timestamptz)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 return query select k.code,case when k.status='issued' and k.expires_at<=now() then 'expired' else k.status end,
   q.tier,q.title,q.terms,b.name,b.address,c.title,k.issued_at,k.expires_at,k.redeemed_at
 from public.perk_coupons k join public.quest_perks q on q.id=k.perk_id
 join public.businesses b on b.id=q.business_id join public.challenges c on c.id=q.challenge_id
 where k.user_id=uid order by k.issued_at desc;
end $$;

create or replace function public.redeem_coupon(p_code text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); r record;
begin
 select k.id,k.status,k.expires_at,q.tier,q.title,q.terms,b.name as business_name,b.status as business_status,c.title as quest_title
 into r from public.perk_coupons k join public.quest_perks q on q.id=k.perk_id
 join public.businesses b on b.id=q.business_id join public.challenges c on c.id=q.challenge_id
 where k.code=upper(regexp_replace(coalesce(p_code,''),'[^A-Za-z0-9]','','g'))
   and exists(select 1 from public.business_members m where m.business_id=b.id and m.user_id=uid)
 for update of k;
 if not found then raise exception 'Code not found for your business'; end if;
 if r.business_status<>'active' then raise exception 'Partner account is paused'; end if;
 if r.status='redeemed' then raise exception 'Code already used'; end if;
 if r.expires_at<=now() then raise exception 'Code expired'; end if;
 update public.perk_coupons k set status='redeemed',redeemed_at=now(),redeemed_by=uid where k.id=r.id;
 return jsonb_build_object('title',r.title,'terms',r.terms,'tier',r.tier,'business_name',r.business_name,'quest_title',r.quest_title);
end $$;

-- A visit is one customer redeeming at least one code for one quest. No player identities are returned.
create or replace function public.business_report(p_business_id uuid,p_from timestamptz,p_to timestamptz)
returns table(challenge_id uuid,quest_title text,issued int,redeemed int,visits int)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=uid)
    and not exists(select 1 from public.admin_users a where a.user_id=uid) then raise exception 'Partner access required'; end if;
 return query select c.id,c.title,
   (count(k.id) filter(where k.issued_at>=p_from and k.issued_at<p_to))::int,
   (count(k.id) filter(where k.redeemed_at>=p_from and k.redeemed_at<p_to))::int,
   (count(distinct k.user_id) filter(where k.redeemed_at>=p_from and k.redeemed_at<p_to))::int
 from public.quest_perks q join public.challenges c on c.id=q.challenge_id left join public.perk_coupons k on k.perk_id=q.id
 where q.business_id=p_business_id group by c.id,c.title,c.starts_at order by c.starts_at desc;
end $$;

create or replace function public.admin_billing_report(p_from timestamptz,p_to timestamptz)
returns table(business_id uuid,business_name text,redeemed int,visits int)
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.assert_admin();
 return query select b.id,b.name,count(k.id)::int,(count(distinct (q.challenge_id,k.user_id)) filter(where k.id is not null))::int
 from public.businesses b left join public.quest_perks q on q.business_id=b.id
 left join public.perk_coupons k on k.perk_id=q.id and k.redeemed_at>=p_from and k.redeemed_at<p_to
 group by b.id,b.name order by b.name;
end $$;

create or replace function public.submit_partner_request(p_business_name text,p_contact_name text,p_contact text,p_city text,p_message text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if exists(select 1 from public.partner_requests r where r.user_id=uid and r.status='new') then raise exception 'Your request is already with us'; end if;
 insert into public.partner_requests(user_id,business_name,contact_name,contact,city,message)
 values(uid,trim(p_business_name),trim(p_contact_name),trim(p_contact),trim(p_city),coalesce(trim(p_message),''));
end $$;

create or replace function public.admin_partner_requests()
returns table(id uuid,business_name text,contact_name text,contact text,city text,message text,account_email text,created_at timestamptz)
language plpgsql security definer set search_path=public,auth,pg_temp as $$
begin
 perform public.assert_admin();
 return query select r.id,r.business_name,r.contact_name,r.contact,r.city,r.message,au.email::text,r.created_at
 from public.partner_requests r join auth.users au on au.id=r.user_id where r.status='new' order by r.created_at;
end $$;

create or replace function public.admin_close_partner_request(p_request_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.assert_admin();
 update public.partner_requests r set status='closed' where r.id=p_request_id and r.status='new';
 if not found then raise exception 'Open request not found'; end if;
end $$;

create or replace function public.my_hosted_quests()
returns table(id uuid,title text,kind text,status text,place_label text,starts_at timestamptz,ends_at timestamptz,min_players int,player_count int,has_perks boolean)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 return query select c.id,c.title,c.kind,c.status,c.place_label,c.starts_at,c.ends_at,c.min_players,
   (select count(*)::int from public.participants p where p.challenge_id=c.id),
   exists(select 1 from public.quest_perks q where q.challenge_id=c.id)
 from public.challenges c where c.host_id=uid order by c.created_at desc;
end $$;

-- The next three replace earlier versions: quests with perks accept walk-ins and are never cancelled for low turnout.
create or replace function public.join_challenge(p_challenge_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype; n int; walk_in boolean;
begin
 select * into c from public.challenges where id=p_challenge_id for update;
 walk_in:=exists(select 1 from public.quest_perks q where q.challenge_id=p_challenge_id);
 if not found or not coalesce((c.status='open' and c.starts_at>now()) or (walk_in and c.status in ('open','live','ended') and c.ends_at>now()),false)
 then raise exception 'Quest is not open for joining'; end if;
 if c.host_id=uid then raise exception 'Hosts cannot join their own quest'; end if;
 if exists(select 1 from public.blocks b where (b.blocker_id=uid and b.blocked_id=c.host_id) or (b.blocker_id=c.host_id and b.blocked_id=uid)) then raise exception 'This quest is unavailable'; end if;
 if exists(select 1 from public.participants p where p.challenge_id=p_challenge_id and p.user_id=uid) then raise exception 'You already joined this quest'; end if;
 select count(*) into n from public.participants where challenge_id=p_challenge_id;
 if n>=c.max_players then raise exception 'Quest is full'; end if;
 insert into public.participants(challenge_id,user_id) values(p_challenge_id,uid);
 return jsonb_build_object('joined',true,'player_count',n+1,'max_players',c.max_players);
end $$;

create or replace function public.check_in(p_challenge_id uuid,p_lat double precision,p_lng double precision)
returns void language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype; point extensions.geography(point,4326); walk_in boolean;
begin
 if p_lat is null or p_lng is null or abs(p_lat)>90 or abs(p_lng)>180 then raise exception 'Invalid check-in location'; end if;
 select * into c from public.challenges where id=p_challenge_id for update;
 walk_in:=exists(select 1 from public.quest_perks q where q.challenge_id=p_challenge_id);
 if not found or not coalesce(c.status='live' or (walk_in and c.status='ended'),false) or c.starts_at>now() or c.ends_at<=now() then raise exception 'Quest is not live'; end if;
 if not exists(select 1 from public.participants where challenge_id=p_challenge_id and user_id=uid) then raise exception 'Join this quest first'; end if;
 point:=extensions.st_setsrid(extensions.st_makepoint(p_lng,p_lat),4326)::extensions.geography;
 if not extensions.st_dwithin(point,c.exact_location,100) then raise exception 'Move within 100 metres of the quest'; end if;
 insert into public.check_ins(challenge_id,user_id,location) values(p_challenge_id,uid,point) on conflict(challenge_id,user_id) do nothing;
end $$;

create or replace function public.finish_due_challenges()
returns int language plpgsql security definer set search_path=public,pg_temp as $$
declare changed int:=0; ended_ids uuid[];
begin
 with due as (select c.id from public.challenges c where c.status='open' and c.starts_at<=now() for update skip locked),
 updated as (update public.challenges c set status=case when (select count(*) from public.participants p where p.challenge_id=c.id)>=c.min_players
     or exists(select 1 from public.quest_perks q where q.challenge_id=c.id) then 'live' else 'cancelled' end
   from due where c.id=due.id returning c.id,c.status)
 insert into public.in_app_alerts(user_id,challenge_id,kind)
 select p.user_id,u.id,case when u.status='live' then 'quest_live' else 'quest_cancelled' end
 from updated u join public.participants p on p.challenge_id=u.id;
 get diagnostics changed=row_count;
 with due as (select c.id from public.challenges c where c.status='live' and c.ends_at<=now() for update skip locked),
 updated as (update public.challenges c set status='ended' from due where c.id=due.id returning c.id,c.kind,c.host_id,c.ends_at)
 select array_agg(id) filter(where kind in ('photo','creative')) into ended_ids from updated;
 if coalesce(array_length(ended_ids,1),0)>0 then
   insert into public.in_app_alerts(user_id,challenge_id,kind)
   select host_id,id,'quest_ended' from public.challenges where id=any(ended_ids);
 end if;
 insert into public.in_app_alerts(user_id,challenge_id,kind)
 select a.user_id,c.id,'winner_decision_due'
 from public.challenges c join public.admin_users a on true
 where c.kind in ('photo','creative') and c.status='ended' and c.ends_at+interval '24 hours'<=now()
   and exists(select 1 from public.submissions s where s.challenge_id=c.id)
   and not exists(select 1 from public.winners w where w.challenge_id=c.id)
   and not exists(select 1 from public.in_app_alerts old where old.user_id=a.user_id and old.challenge_id=c.id and old.kind='winner_decision_due');
 return changed+coalesce(array_length(ended_ids,1),0);
end $$;

revoke all on function public.assert_admin(),public.new_coupon_code(),public.issue_coupons(),
 public.admin_create_business(text,text,text,text),public.admin_set_business_member(uuid,text,boolean),public.admin_set_business_status(uuid,text),public.admin_list_businesses(),
 public.my_businesses(),public.set_quest_perk(uuid,uuid,text,text,text,int,int),public.get_quest_perks(uuid[]),public.my_coupons(),public.redeem_coupon(text),
 public.business_report(uuid,timestamptz,timestamptz),public.admin_billing_report(timestamptz,timestamptz),public.submit_partner_request(text,text,text,text,text),
 public.admin_partner_requests(),public.admin_close_partner_request(uuid),public.my_hosted_quests() from public,anon,authenticated;
grant execute on function
 public.admin_create_business(text,text,text,text),public.admin_set_business_member(uuid,text,boolean),public.admin_set_business_status(uuid,text),public.admin_list_businesses(),
 public.my_businesses(),public.set_quest_perk(uuid,uuid,text,text,text,int,int),public.get_quest_perks(uuid[]),public.my_coupons(),public.redeem_coupon(text),
 public.business_report(uuid,timestamptz,timestamptz),public.admin_billing_report(timestamptz,timestamptz),public.submit_partner_request(text,text,text,text,text),
 public.admin_partner_requests(),public.admin_close_partner_request(uuid),public.my_hosted_quests() to authenticated;
grant execute on function public.get_quest_perks(uuid[]) to anon;

-- ===== Top-N winners, discount for everyone else =====
-- The number of winners is the winner perk's max_claims (1 to 20).
alter table public.winners drop constraint winners_pkey;
alter table public.winners add constraint winners_pkey primary key (challenge_id,user_id);

create or replace function public.winner_limit(p_challenge_id uuid)
returns int language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce((select least(q.max_claims,20) from public.quest_perks q where q.challenge_id=p_challenge_id and q.tier='winner'),1)
$$;
revoke all on function public.winner_limit(uuid) from public,anon,authenticated;

create or replace function public.submit_hunt_code(p_challenge_id uuid,p_code text)
returns jsonb language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype; tries int; found_count int; lim int;
begin
 select * into c from public.challenges where id=p_challenge_id for update;
 if exists(select 1 from public.winners w where w.challenge_id=p_challenge_id and w.user_id=uid) then raise exception 'You already won this quest'; end if;
 if c.id is null or c.kind<>'treasure' or c.status<>'live' or c.ends_at<=now() then raise exception 'Hunt is not accepting codes'; end if;
 if c.host_id=uid then raise exception 'Hosts cannot win their own quest'; end if;
 if not exists(select 1 from public.check_ins ci where ci.challenge_id=p_challenge_id and ci.user_id=uid) then raise exception 'Complete location check-in first'; end if;
 select count(*) into tries from public.code_attempts a where a.challenge_id=p_challenge_id and a.user_id=uid and a.attempted_at>now()-interval '10 minutes';
 if tries>=5 then raise exception 'Too many attempts. Try again later'; end if;
 insert into public.code_attempts(challenge_id,user_id,attempted_at) values(p_challenge_id,uid,clock_timestamp());
 if c.hunt_code_hash is null or c.hunt_code_hash<>encode(extensions.digest(lower(trim(coalesce(p_code,''))),'sha256'),'hex') then
   return jsonb_build_object('winner',false,'remaining_attempts',greatest(0,4-tries));
 end if;
 lim:=public.winner_limit(p_challenge_id);
 select count(*) into found_count from public.winners w where w.challenge_id=p_challenge_id;
 if found_count>=lim then raise exception 'Hunt is not accepting codes'; end if;
 insert into public.winners(challenge_id,user_id,reason,selected_at) values(p_challenge_id,uid,'Checked in and submitted the correct clue code',clock_timestamp());
 found_count:=found_count+1;
 if found_count>=lim then update public.challenges set status='ended' where id=p_challenge_id; end if;
 insert into public.in_app_alerts(user_id,challenge_id,kind) values(uid,p_challenge_id,'quest_won');
 insert into public.xp_ledger(user_id,challenge_id,event,points) values(uid,p_challenge_id,'verified_completion',50) on conflict do nothing;
 return (select jsonb_build_object('winner',true,'winner_name',u.display_name,'position',found_count,'winner_limit',lim) from public.users u where u.id=uid);
end $$;

create or replace function public.record_creative_winner(p_challenge_id uuid,p_winner_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.challenges%rowtype; found_count int; lim int;
begin
 if length(trim(coalesce(p_reason,''))) not between 8 and 300 then raise exception 'Add a short winner reason (8-300 characters)'; end if;
 select * into c from public.challenges where id=p_challenge_id for update;
 if not found or c.kind not in ('photo','creative') then raise exception 'Creative quest not found'; end if;
 if p_winner_id=c.host_id then raise exception 'A host cannot win their own quest'; end if;
 if c.status<>'ended' or c.ends_at>now() then raise exception 'The quest must end before a winner is selected'; end if;
 if not exists(select 1 from public.submissions s join public.check_ins ci on ci.challenge_id=s.challenge_id and ci.user_id=s.user_id where s.challenge_id=p_challenge_id and s.user_id=p_winner_id) then raise exception 'Winner must be a checked-in participant with a submission'; end if;
 if exists(select 1 from public.winners w where w.challenge_id=p_challenge_id and w.user_id=p_winner_id) then raise exception 'Player already selected'; end if;
 lim:=public.winner_limit(p_challenge_id);
 select count(*) into found_count from public.winners w where w.challenge_id=p_challenge_id;
 if found_count>=lim then raise exception 'All winners are already selected'; end if;
 insert into public.winners(challenge_id,user_id,reason,selected_at) values(p_challenge_id,p_winner_id,trim(p_reason),clock_timestamp());
 insert into public.in_app_alerts(user_id,challenge_id,kind) values(p_winner_id,p_challenge_id,'quest_won');
 return (select jsonb_build_object('winner_name',u.display_name,'winner_reason',trim(p_reason),'position',found_count+1,'winner_limit',lim) from public.users u where u.id=p_winner_id);
end $$;

create or replace function public.confirm_reward(p_challenge_id uuid,p_received boolean,p_note text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.winners w where w.challenge_id=p_challenge_id and w.user_id=uid) then raise exception 'Winner access required'; end if;
 if not p_received then
   update public.challenges set reward_status='disputed' where id=p_challenge_id and reward_kind='money' and reward_status in ('winner_declared','host_marked_paid');
   if not found then raise exception 'There is no unpaid money reward to dispute'; end if;
   insert into public.reports(reporter_id,challenge_id,target_user_id,reason) values(uid,p_challenge_id,(select host_id from public.challenges where id=p_challenge_id),left(coalesce(nullif(trim(p_note),''),'Host has not paid the promised reward'),1000));
   insert into public.host_payment_flags(challenge_id,host_id,winner_id,reason) values(p_challenge_id,(select host_id from public.challenges where id=p_challenge_id),uid,left(coalesce(nullif(trim(p_note),''),'Host has not paid the promised reward'),1000)) on conflict(challenge_id) do nothing;
 else
   update public.challenges set reward_status='winner_confirmed' where id=p_challenge_id and reward_kind='money' and reward_status='host_marked_paid';
   if not found then raise exception 'Host has not marked this reward paid'; end if;
 end if;
end $$;

create or replace function public.approve_challenge(p_challenge_id uuid,p_approve boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); host uuid;
begin
 if not exists(select 1 from public.admin_users where user_id=uid) then raise exception 'Admin access required'; end if;
 if p_approve and (select count(*) from public.quest_perks q where q.challenge_id=p_challenge_id)<2 then raise exception 'Add both a winner coupon and a discount for other players before approval'; end if;
 update public.challenges set status=case when p_approve then 'open' else 'rejected' end,approved_by=uid
 where id=p_challenge_id and status='pending' returning host_id into host;
 if not found then raise exception 'Pending quest not found'; end if;
 if p_approve then
   insert into public.in_app_alerts(user_id,challenge_id,kind)
   select follower_id,p_challenge_id,'new_host_quest' from public.host_follows where host_id=host;
   insert into public.in_app_alerts(user_id,challenge_id,kind)
   select np.user_id,p_challenge_id,'nearby_quest' from public.notification_preferences np join public.challenges c on c.id=p_challenge_id
   where np.home_location is not null and np.user_id<>host and extensions.st_dwithin(np.home_location,c.public_location,np.radius_km*1000)
   on conflict do nothing;
 end if;
end $$;

create or replace function public.set_quest_perk(p_challenge_id uuid,p_business_id uuid,p_tier text,p_title text,p_terms text,p_max_claims int,p_valid_days int)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype; perk uuid;
begin
 select * into c from public.challenges x where x.id=p_challenge_id for update;
 if not found then raise exception 'Quest not found'; end if;
 if not exists(select 1 from public.admin_users a where a.user_id=uid)
    and not (c.host_id=uid and exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=uid))
 then raise exception 'Only the partner hosting this quest can add perks'; end if;
 if c.status<>'pending' then raise exception 'Perks can only be changed before the quest is approved'; end if;
 if not exists(select 1 from public.businesses b where b.id=p_business_id and b.status='active') then raise exception 'Partner account is not active'; end if;
 if p_tier='winner' and coalesce(p_max_claims,0) not between 1 and 20 then raise exception 'Choose between 1 and 20 winners'; end if;
 insert into public.quest_perks(challenge_id,business_id,tier,title,terms,max_claims,valid_days)
 values(p_challenge_id,p_business_id,p_tier,trim(p_title),coalesce(trim(p_terms),''),p_max_claims,coalesce(p_valid_days,7))
 on conflict(challenge_id,tier) do update set business_id=excluded.business_id,title=excluded.title,terms=excluded.terms,max_claims=excluded.max_claims,valid_days=excluded.valid_days
 returning id into perk;
 return perk;
end $$;

-- A winner gets the winner coupon instead of the unused discount.
create or replace function public.issue_coupons()
returns trigger language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare p public.quest_perks%rowtype; n int;
begin
 for p in select * from public.quest_perks q where q.challenge_id=new.challenge_id and q.tier=tg_argv[0] for update loop
   if exists(select 1 from public.business_members m where m.business_id=p.business_id and m.user_id=new.user_id) then continue; end if;
   if not exists(select 1 from public.businesses b where b.id=p.business_id and b.status='active') then continue; end if;
   select count(*) into n from public.perk_coupons k where k.perk_id=p.id;
   if n>=p.max_claims then continue; end if;
   insert into public.perk_coupons(perk_id,user_id,code,expires_at)
   values(p.id,new.user_id,public.new_coupon_code(),now()+make_interval(days=>p.valid_days))
   on conflict(perk_id,user_id) do nothing;
   if found and tg_argv[0]='winner' then
     delete from public.perk_coupons k using public.quest_perks q
     where k.perk_id=q.id and q.challenge_id=new.challenge_id and q.tier='checkin' and k.user_id=new.user_id and k.status='issued';
   end if;
 end loop;
 return new;
end $$;

create or replace view public.challenge_feed with (security_invoker=false) as
 select c.id,c.host_id,u.display_name as host_name,c.title,c.kind,c.reward_label,c.reward_kind,c.currency,c.reward_amount,
   c.country_code,c.reward_status,extensions.st_y(c.public_location::extensions.geometry) as lat,extensions.st_x(c.public_location::extensions.geometry) as lng,c.starts_at,c.ends_at,
   c.min_players,c.max_players,c.rules,c.winner_rule,c.status,c.created_at,
   (select count(*)::int from public.participants p where p.challenge_id=c.id) as player_count,
   exists(select 1 from public.participants p where p.challenge_id=c.id and p.user_id=auth.uid()) as is_joined,
   exists(select 1 from public.winners w where w.challenge_id=c.id and w.user_id=auth.uid()) as is_winner,
   exists(select 1 from public.winners w where w.challenge_id=c.id) as has_winner,
   (select string_agg(wu.display_name,', ' order by w.selected_at) from public.winners w join public.users wu on wu.id=w.user_id where w.challenge_id=c.id) as winner_name,
   (select w.reason from public.winners w where w.challenge_id=c.id order by w.selected_at limit 1) as winner_reason,
   coalesce((select q.max_claims from public.quest_perks q where q.challenge_id=c.id and q.tier='winner'),1) as winner_limit,
   (select count(*)::int from public.winners w where w.challenge_id=c.id) as winners_found
 from public.challenges c join public.users u on u.id=c.host_id
 where c.status in ('open','live','ended','cancelled') and not exists(select 1 from public.blocks b where
   (b.blocker_id=auth.uid() and b.blocked_id=c.host_id) or (b.blocker_id=c.host_id and b.blocked_id=auth.uid()));

-- Shops name their own quest type; 'custom' = shop picks winners from checked-in players.
alter table public.challenges add column if not exists type_label text check (type_label is null or length(trim(type_label)) between 3 and 40);
alter table public.challenges drop constraint if exists challenges_kind_check;
alter table public.challenges add constraint challenges_kind_check check (kind in ('treasure','photo','creative','custom'));

drop function if exists public.create_challenge(text,text,text,text,text,numeric,char,char,double precision,double precision,timestamptz,int,int,text,text,timestamptz,text);
create or replace function public.create_challenge(p_title text,p_kind text,p_reward_label text,p_reward_kind text,p_place_label text,
 p_reward_amount numeric,p_currency char(3),p_country_code char(2),p_lat double precision,p_lng double precision,
 p_starts_at timestamptz,p_min_players int,p_max_players int,p_rules text,p_winner_rule text,p_ends_at timestamptz,p_hunt_code text default null,p_type_label text default null)
returns uuid language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare uid uuid:=auth.uid(); cid uuid; exact extensions.geography(point,4326);
begin
 perform public.assert_eligible_user();
 if not exists(select 1 from public.admin_users a where a.user_id=uid)
    and not exists(select 1 from public.business_members m join public.businesses b on b.id=m.business_id where m.user_id=uid and b.status='active')
 then raise exception 'Only partner businesses can create quests'; end if;
 if p_lat is null or p_lng is null or abs(p_lat)>90 or abs(p_lng)>180 then raise exception 'Invalid location'; end if;
 if p_starts_at<=now() or p_ends_at<=p_starts_at or p_min_players<2 or p_max_players<p_min_players or p_max_players>500 then raise exception 'Invalid quest schedule or capacity'; end if;
 if p_kind not in ('treasure','photo','creative','custom') then raise exception 'Invalid quest type'; end if;
 if p_kind='custom' and length(trim(coalesce(p_type_label,''))) not between 3 and 40 then raise exception 'Name your quest type in 3 to 40 characters'; end if;
 if p_kind='treasure' and length(trim(coalesce(p_hunt_code,'')))<4 then raise exception 'Treasure quests need a clue code of at least four characters'; end if;
 if p_kind<>'treasure' and length(trim(coalesce(p_winner_rule,''))) not between 8 and 1000 then raise exception 'Say how winners are chosen (8-1000 characters)'; end if;
 if p_reward_kind='money' and (not coalesce((select enabled from public.feature_flags where key='money_rewards'),false) or not coalesce((select enabled from public.money_reward_countries where country_code=p_country_code),false) or p_reward_amount is null or p_reward_amount<=0 or p_currency is null or p_country_code is null) then raise exception 'Money rewards are not enabled for this country'; end if;
 if p_reward_kind not in ('none','badge','voucher','money') then raise exception 'Invalid reward type'; end if;
 if p_reward_kind='none' then p_reward_label:='No reward'; end if;
 if p_reward_kind='badge' then p_reward_label:='Scout badge'; end if;
 if p_reward_kind='voucher' and length(trim(coalesce(p_reward_label,''))) not between 3 and 60 then raise exception 'Describe the voucher in 3 to 60 characters'; end if;
 if p_reward_kind<>'money' then p_reward_amount:=null; p_currency:=null; end if;
 exact:=extensions.st_setsrid(extensions.st_makepoint(p_lng,p_lat),4326)::extensions.geography;
 insert into public.challenges(host_id,title,kind,reward_label,reward_kind,reward_amount,currency,country_code,place_label,reward_status,public_location,exact_location,starts_at,ends_at,min_players,max_players,rules,winner_rule,hunt_code_hash,type_label)
 values(uid,trim(p_title),p_kind,p_reward_label,p_reward_kind,p_reward_amount,p_currency,p_country_code,trim(p_place_label),
   case when p_reward_kind='money' then 'promised' else 'not_applicable' end,exact,exact,p_starts_at,p_ends_at,p_min_players,p_max_players,trim(p_rules),trim(p_winner_rule),
   case when p_kind<>'treasure' or p_hunt_code is null or trim(p_hunt_code)='' then null else encode(extensions.digest(lower(trim(p_hunt_code)),'sha256'),'hex') end,
   nullif(trim(coalesce(p_type_label,'')),''))
 returning id into cid;
 return cid;
end $$;
revoke all on function public.create_challenge(text,text,text,text,text,numeric,char,char,double precision,double precision,timestamptz,int,int,text,text,timestamptz,text,text) from public,anon;
grant execute on function public.create_challenge(text,text,text,text,text,numeric,char,char,double precision,double precision,timestamptz,int,int,text,text,timestamptz,text,text) to authenticated;

create or replace view public.challenge_feed as
 select c.id,c.host_id,u.display_name as host_name,c.title,c.kind,c.reward_label,c.reward_kind,c.currency,c.reward_amount,c.country_code,c.reward_status,
  extensions.st_y(c.public_location::extensions.geometry) as lat,extensions.st_x(c.public_location::extensions.geometry) as lng,
  c.starts_at,c.ends_at,c.min_players,c.max_players,c.rules,c.winner_rule,c.status,c.created_at,
  (select count(*)::int from public.participants p where p.challenge_id=c.id) as player_count,
  exists(select 1 from public.participants p where p.challenge_id=c.id and p.user_id=auth.uid()) as is_joined,
  exists(select 1 from public.winners w where w.challenge_id=c.id and w.user_id=auth.uid()) as is_winner,
  exists(select 1 from public.winners w where w.challenge_id=c.id) as has_winner,
  (select string_agg(wu.display_name,', ' order by w.selected_at) from public.winners w join public.users wu on wu.id=w.user_id where w.challenge_id=c.id) as winner_name,
  (select w.reason from public.winners w where w.challenge_id=c.id order by w.selected_at limit 1) as winner_reason,
  coalesce((select q.max_claims from public.quest_perks q where q.challenge_id=c.id and q.tier='winner'),1) as winner_limit,
  (select count(*)::int from public.winners w where w.challenge_id=c.id) as winners_found,
  c.type_label
 from public.challenges c join public.users u on u.id=c.host_id
 where c.status in ('open','live','ended','cancelled')
  and not exists(select 1 from public.blocks b where (b.blocker_id=auth.uid() and b.blocked_id=c.host_id) or (b.blocker_id=c.host_id and b.blocked_id=auth.uid()));

drop function if exists public.pending_challenges();
create function public.pending_challenges()
returns table(id uuid,host_id uuid,host_name text,title text,kind text,reward_label text,place_label text,lat double precision,lng double precision,starts_at timestamptz,min_players int,max_players int,rules text,created_at timestamptz,type_label text,winner_rule text,ends_at timestamptz)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.admin_users a where a.user_id=uid) then raise exception 'Admin access required'; end if;
 return query select c.id,c.host_id,u.display_name,c.title,c.kind,c.reward_label,c.place_label,
   extensions.st_y(c.public_location::extensions.geometry),extensions.st_x(c.public_location::extensions.geometry),c.starts_at,c.min_players,c.max_players,c.rules,c.created_at,c.type_label,c.winner_rule,c.ends_at
 from public.challenges c join public.users u on u.id=c.host_id where c.status='pending' order by c.created_at;
end $$;
revoke all on function public.pending_challenges() from public,anon;
grant execute on function public.pending_challenges() to authenticated;

drop function if exists public.my_hosted_quests();
create function public.my_hosted_quests()
returns table(id uuid,title text,kind text,status text,place_label text,starts_at timestamptz,ends_at timestamptz,min_players int,player_count int,has_perks boolean,type_label text,winner_limit int,winners_found int)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 return query select c.id,c.title,c.kind,c.status,c.place_label,c.starts_at,c.ends_at,c.min_players,
   (select count(*)::int from public.participants p where p.challenge_id=c.id),
   exists(select 1 from public.quest_perks q where q.challenge_id=c.id),
   c.type_label,public.winner_limit(c.id),(select count(*)::int from public.winners w where w.challenge_id=c.id)
 from public.challenges c where c.host_id=uid order by c.created_at desc;
end $$;
revoke all on function public.my_hosted_quests() from public,anon;
grant execute on function public.my_hosted_quests() to authenticated;

-- Up to 100 winners per quest.
create or replace function public.winner_limit(p_challenge_id uuid)
returns int language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce((select least(q.max_claims,100) from public.quest_perks q where q.challenge_id=p_challenge_id and q.tier='winner'),1)
$$;

create or replace function public.set_quest_perk(p_challenge_id uuid,p_business_id uuid,p_tier text,p_title text,p_terms text,p_max_claims int,p_valid_days int)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype; perk uuid;
begin
 select * into c from public.challenges x where x.id=p_challenge_id for update;
 if not found then raise exception 'Quest not found'; end if;
 if not exists(select 1 from public.admin_users a where a.user_id=uid)
    and not (c.host_id=uid and exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=uid))
 then raise exception 'Only the partner hosting this quest can add perks'; end if;
 if c.status<>'pending' then raise exception 'Perks can only be changed before the quest is approved'; end if;
 if not exists(select 1 from public.businesses b where b.id=p_business_id and b.status='active') then raise exception 'Partner account is not active'; end if;
 if p_tier='winner' and coalesce(p_max_claims,0) not between 1 and 100 then raise exception 'Choose between 1 and 100 winners'; end if;
 insert into public.quest_perks(challenge_id,business_id,tier,title,terms,max_claims,valid_days)
 values(p_challenge_id,p_business_id,p_tier,trim(p_title),coalesce(trim(p_terms),''),p_max_claims,coalesce(p_valid_days,7))
 on conflict(challenge_id,tier) do update set business_id=excluded.business_id,title=excluded.title,terms=excluded.terms,max_claims=excluded.max_claims,valid_days=excluded.valid_days
 returning id into perk;
 return perk;
end $$;

create or replace function public.record_creative_winner(p_challenge_id uuid,p_winner_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.challenges%rowtype; found_count int; lim int;
begin
 if length(trim(coalesce(p_reason,''))) not between 8 and 300 then raise exception 'Add a short winner reason (8-300 characters)'; end if;
 select * into c from public.challenges where id=p_challenge_id for update;
 if not found or c.kind not in ('photo','creative','custom') then raise exception 'Creative quest not found'; end if;
 if p_winner_id=c.host_id then raise exception 'A host cannot win their own quest'; end if;
 if c.kind='custom' then
   if c.status not in ('live','ended') or c.starts_at>now() then raise exception 'The quest has not started'; end if;
   if not exists(select 1 from public.check_ins ci where ci.challenge_id=p_challenge_id and ci.user_id=p_winner_id) then raise exception 'Winner must be a checked-in participant'; end if;
 else
   if c.status<>'ended' or c.ends_at>now() then raise exception 'The quest must end before a winner is selected'; end if;
   if not exists(select 1 from public.submissions s join public.check_ins ci on ci.challenge_id=s.challenge_id and ci.user_id=s.user_id where s.challenge_id=p_challenge_id and s.user_id=p_winner_id) then raise exception 'Winner must be a checked-in participant with a submission'; end if;
 end if;
 if exists(select 1 from public.winners w where w.challenge_id=p_challenge_id and w.user_id=p_winner_id) then raise exception 'Player already selected'; end if;
 lim:=public.winner_limit(p_challenge_id);
 select count(*) into found_count from public.winners w where w.challenge_id=p_challenge_id;
 if found_count>=lim then raise exception 'All winners are already selected'; end if;
 insert into public.winners(challenge_id,user_id,reason,selected_at) values(p_challenge_id,p_winner_id,trim(p_reason),clock_timestamp());
 insert into public.in_app_alerts(user_id,challenge_id,kind) values(p_winner_id,p_challenge_id,'quest_won');
 return (select jsonb_build_object('winner_name',u.display_name,'winner_reason',trim(p_reason),'position',found_count+1,'winner_limit',lim) from public.users u where u.id=p_winner_id);
end $$;

create or replace function public.select_winner(p_challenge_id uuid,p_winner_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype;
begin
 select * into c from public.challenges where id=p_challenge_id for update;
 if not found or c.host_id<>uid or c.kind not in ('photo','creative','custom') then raise exception 'Only this quest host can select its winner'; end if;
 if now()>c.ends_at+interval '24 hours' then raise exception 'Host judging period ended; Scout HQ must decide'; end if;
 if c.status='live' and c.ends_at<=now() then update public.challenges set status='ended' where id=p_challenge_id; end if;
 return public.record_creative_winner(p_challenge_id,p_winner_id,p_reason);
end $$;

create or replace function public.admin_winner_decisions()
returns table(id uuid,title text,place_label text,ends_at timestamptz,winner_rule text,submission_count int)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.admin_users a where a.user_id=uid) then raise exception 'Admin access required'; end if;
 return query select c.id,c.title,c.place_label,c.ends_at,c.winner_rule,
   case when c.kind='custom' then (select count(*)::int from public.check_ins ci where ci.challenge_id=c.id)
        else (select count(*)::int from public.submissions s where s.challenge_id=c.id) end
 from public.challenges c
 where c.kind in ('photo','creative','custom') and c.status='ended' and c.ends_at+interval '24 hours'<=now()
 and (exists(select 1 from public.submissions s where s.challenge_id=c.id)
      or (c.kind='custom' and exists(select 1 from public.check_ins ci where ci.challenge_id=c.id)))
 and not exists(select 1 from public.winners w where w.challenge_id=c.id)
 order by c.ends_at;
end $$;

create or replace function public.admin_select_winner(p_challenge_id uuid,p_winner_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype;
begin
 if not exists(select 1 from public.admin_users a where a.user_id=uid) then raise exception 'Admin access required'; end if;
 select * into c from public.challenges where id=p_challenge_id;
 if not found or c.kind not in ('photo','creative','custom') or c.status<>'ended' or c.ends_at+interval '24 hours'>now() then raise exception 'No overdue winner decision is available'; end if;
 return public.record_creative_winner(p_challenge_id,p_winner_id,p_reason);
end $$;

create or replace function public.finish_due_challenges()
returns int language plpgsql security definer set search_path=public,pg_temp as $$
declare changed int:=0; ended_ids uuid[];
begin
 with due as (select c.id from public.challenges c where c.status='open' and c.starts_at<=now() for update skip locked),
 updated as (update public.challenges c set status=case when (select count(*) from public.participants p where p.challenge_id=c.id)>=c.min_players
     or exists(select 1 from public.quest_perks q where q.challenge_id=c.id) then 'live' else 'cancelled' end
   from due where c.id=due.id returning c.id,c.status)
 insert into public.in_app_alerts(user_id,challenge_id,kind)
 select p.user_id,u.id,case when u.status='live' then 'quest_live' else 'quest_cancelled' end
 from updated u join public.participants p on p.challenge_id=u.id;
 get diagnostics changed=row_count;
 with due as (select c.id from public.challenges c where c.status='live' and c.ends_at<=now() for update skip locked),
 updated as (update public.challenges c set status='ended' from due where c.id=due.id returning c.id,c.kind,c.host_id,c.ends_at)
 select array_agg(id) filter(where kind in ('photo','creative','custom')) into ended_ids from updated;
 if coalesce(array_length(ended_ids,1),0)>0 then
   insert into public.in_app_alerts(user_id,challenge_id,kind)
   select host_id,id,'quest_ended' from public.challenges where id=any(ended_ids);
 end if;
 insert into public.in_app_alerts(user_id,challenge_id,kind)
 select a.user_id,c.id,'winner_decision_due'
 from public.challenges c join public.admin_users a on true
 where c.kind in ('photo','creative','custom') and c.status='ended' and c.ends_at+interval '24 hours'<=now()
   and (exists(select 1 from public.submissions s where s.challenge_id=c.id)
        or (c.kind='custom' and exists(select 1 from public.check_ins ci where ci.challenge_id=c.id)))
   and not exists(select 1 from public.winners w where w.challenge_id=c.id)
   and not exists(select 1 from public.in_app_alerts old where old.user_id=a.user_id and old.challenge_id=c.id and old.kind='winner_decision_due');
 return changed+coalesce(array_length(ended_ids,1),0);
end $$;

-- Who reached the shop, so the shop (or an admin) can pick winners.
create or replace function public.get_quest_checkins(p_challenge_id uuid)
returns table(user_id uuid,display_name text,checked_in_order int,is_winner boolean)
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user();
begin
 if not exists(select 1 from public.challenges c where c.id=p_challenge_id and c.host_id=uid)
    and not exists(select 1 from public.admin_users a where a.user_id=uid)
 then raise exception 'Only this quest host can see its players'; end if;
 return query select ci.user_id,u.display_name,(row_number() over (order by ci.ctid))::int,
   exists(select 1 from public.winners w where w.challenge_id=p_challenge_id and w.user_id=ci.user_id)
 from public.check_ins ci join public.users u on u.id=ci.user_id where ci.challenge_id=p_challenge_id order by 3;
end $$;
revoke all on function public.get_quest_checkins(uuid) from public,anon;
grant execute on function public.get_quest_checkins(uuid) to authenticated;

-- Short-lived redeem codes: only the coupon owner can make one, so a screenshot is useless.
create table if not exists public.coupon_live_codes (
  coupon_id uuid primary key references public.perk_coupons(id) on delete cascade,
  code text not null unique,
  expires_at timestamptz not null
);
alter table public.coupon_live_codes enable row level security;
revoke all on table public.coupon_live_codes from public,anon,authenticated;

create or replace function public.get_redeem_code(p_code text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); k public.perk_coupons%rowtype; live public.coupon_live_codes%rowtype;
begin
 select * into k from public.perk_coupons x
 where x.code=upper(regexp_replace(coalesce(p_code,''),'[^A-Za-z0-9]','','g')) and x.user_id=uid for update;
 if not found then raise exception 'Coupon not found'; end if;
 if k.status='redeemed' then raise exception 'Code already used'; end if;
 if k.expires_at<=now() then raise exception 'Code expired'; end if;
 select * into live from public.coupon_live_codes l where l.coupon_id=k.id;
 if not found or live.expires_at<=now()+interval '60 seconds' then
   delete from public.coupon_live_codes l where l.coupon_id=k.id or l.expires_at<=now();
   insert into public.coupon_live_codes(coupon_id,code,expires_at)
   values(k.id,substr(public.new_coupon_code(),1,6),least(now()+interval '3 minutes',k.expires_at))
   returning * into live;
 end if;
 return jsonb_build_object('redeem_code',live.code,'expires_at',live.expires_at);
end $$;
revoke all on function public.get_redeem_code(text) from public,anon;
grant execute on function public.get_redeem_code(text) to authenticated;

create or replace function public.check_coupon(p_code text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); r record;
begin
 select u.display_name as player_name,q.tier,q.title,q.terms,b.name as business_name,c.title as quest_title
 into r from public.coupon_live_codes l join public.perk_coupons k on k.id=l.coupon_id join public.users u on u.id=k.user_id
 join public.quest_perks q on q.id=k.perk_id join public.businesses b on b.id=q.business_id join public.challenges c on c.id=q.challenge_id
 where l.code=upper(regexp_replace(coalesce(p_code,''),'[^A-Za-z0-9]','','g')) and l.expires_at>now()
   and k.status='issued' and k.expires_at>now() and b.status='active'
   and exists(select 1 from public.business_members m where m.business_id=b.id and m.user_id=uid);
 if not found then raise exception 'Code not found or expired. Ask the customer to refresh it'; end if;
 return jsonb_build_object('player_name',r.player_name,'title',r.title,'terms',r.terms,'tier',r.tier,'business_name',r.business_name,'quest_title',r.quest_title);
end $$;
revoke all on function public.check_coupon(text) from public,anon;
grant execute on function public.check_coupon(text) to authenticated;

create or replace function public.redeem_coupon(p_code text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); r record;
begin
 select k.id,u.display_name as player_name,q.tier,q.title,q.terms,b.name as business_name,c.title as quest_title
 into r from public.coupon_live_codes l join public.perk_coupons k on k.id=l.coupon_id join public.users u on u.id=k.user_id
 join public.quest_perks q on q.id=k.perk_id join public.businesses b on b.id=q.business_id join public.challenges c on c.id=q.challenge_id
 where l.code=upper(regexp_replace(coalesce(p_code,''),'[^A-Za-z0-9]','','g')) and l.expires_at>now()
   and k.status='issued' and k.expires_at>now() and b.status='active'
   and exists(select 1 from public.business_members m where m.business_id=b.id and m.user_id=uid)
 for update of k;
 if not found then raise exception 'Code not found or expired. Ask the customer to refresh it'; end if;
 update public.perk_coupons k set status='redeemed',redeemed_at=now(),redeemed_by=uid where k.id=r.id;
 delete from public.coupon_live_codes l where l.coupon_id=r.id;
 return jsonb_build_object('player_name',r.player_name,'title',r.title,'terms',r.terms,'tier',r.tier,'business_name',r.business_name,'quest_title',r.quest_title);
end $$;

-- A partner quest goes live on the map as soon as it has both coupons. No admin approval step.
create or replace function public.set_quest_perk(p_challenge_id uuid,p_business_id uuid,p_tier text,p_title text,p_terms text,p_max_claims int,p_valid_days int)
returns uuid language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare uid uuid:=public.assert_eligible_user(); c public.challenges%rowtype; perk uuid;
begin
 select * into c from public.challenges x where x.id=p_challenge_id for update;
 if not found then raise exception 'Quest not found'; end if;
 if not exists(select 1 from public.admin_users a where a.user_id=uid)
    and not (c.host_id=uid and exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=uid))
 then raise exception 'Only the partner hosting this quest can add perks'; end if;
 if c.status<>'pending' then raise exception 'Coupons cannot be changed after the quest is published'; end if;
 if not exists(select 1 from public.businesses b where b.id=p_business_id and b.status='active') then raise exception 'Partner account is not active'; end if;
 if p_tier='winner' and coalesce(p_max_claims,0) not between 1 and 100 then raise exception 'Choose between 1 and 100 winners'; end if;
 insert into public.quest_perks(challenge_id,business_id,tier,title,terms,max_claims,valid_days)
 values(p_challenge_id,p_business_id,p_tier,trim(p_title),coalesce(trim(p_terms),''),p_max_claims,coalesce(p_valid_days,7))
 on conflict(challenge_id,tier) do update set business_id=excluded.business_id,title=excluded.title,terms=excluded.terms,max_claims=excluded.max_claims,valid_days=excluded.valid_days
 returning id into perk;
 if c.ends_at>now() and (select count(*) from public.quest_perks q where q.challenge_id=p_challenge_id)=2 then
   update public.challenges set status='open' where id=p_challenge_id;
   insert into public.in_app_alerts(user_id,challenge_id,kind)
   select np.user_id,p_challenge_id,'nearby_quest' from public.notification_preferences np
   where np.home_location is not null and np.user_id<>c.host_id and extensions.st_dwithin(np.home_location,c.public_location,np.radius_km*1000)
   on conflict do nothing;
 end if;
 return perk;
end $$;
