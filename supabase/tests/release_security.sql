-- Integration attack suite for the hosted Supabase project.
-- Prerequisites: install pgTAP and supply an 18+ participant UUID plus live full treasure,
-- live creative, and pending quest UUIDs through psql variables shown below.
-- Run: psql "$DATABASE_URL" -v player_id=... -v full_live_quest_id=... -v pending_quest_id=... -v treasure_live_quest_id=... -v creative_live_quest_id=... -f supabase/tests/release_security.sql
begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(23);

select lives_ok('select id,lat,lng from public.challenge_feed limit 1','safe quest feed is readable');
select throws_ok('select id,exact_location,hunt_code_hash from public.challenges limit 1','42501',null,'private challenge table is not readable');
select throws_ok('select * from public.participants limit 1','42501',null,'participant table is not readable');

set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub',:'player_id',true);

select throws_ok('update public.users set blocked=false where id=auth.uid()','42501',null,'user cannot clear own blocked flag');
select throws_ok('update public.users set birth_date=date ''2000-01-01'' where id=auth.uid()','42501',null,'user cannot rewrite birth date');
select throws_ok('select public.complete_profile(''Test'',(current_date - interval ''17 years'')::date)','P0001',null,'underage profile is rejected on the server');
select throws_ok(format('insert into public.participants(challenge_id,user_id) values (%L,auth.uid())',:'full_live_quest_id'::uuid),'42501',null,'direct join insert is denied');
select throws_ok(format('select public.join_challenge(%L)',:'full_live_quest_id'::uuid),'P0001',null,'server rejects a third player when quest is full');
select throws_ok(format('insert into public.check_ins(challenge_id,user_id,location) values(%L,auth.uid(),extensions.st_setsrid(extensions.st_makepoint(0,0),4326)::extensions.geography)',:'full_live_quest_id'::uuid),'42501',null,'direct arbitrary check-in insert is denied');
select throws_ok(format('select public.check_in(%L,0,0)',:'full_live_quest_id'::uuid),'P0001',null,'server rejects distant check-in');
select throws_ok(format('select * from public.get_joined_location(%L)',:'full_live_quest_id'::uuid),'P0001',null,'nonparticipant cannot read exact quest coordinates');
select throws_ok(format('insert into public.submissions(challenge_id,user_id,object_path) values(%L,auth.uid(),''fake/path'')',:'creative_live_quest_id'::uuid),'42501',null,'direct upload metadata insert is denied');
select throws_ok(format('insert into public.winners(challenge_id,user_id) values(%L,auth.uid())',:'pending_quest_id'::uuid),'42501',null,'direct winner selection is denied');
select throws_ok(format('select public.approve_challenge(%L,true)',:'pending_quest_id'::uuid),'P0001',null,'non-admin approval is rejected');
select throws_ok(format('select public.select_winner(%L,%L,%L)',:'creative_live_quest_id'::uuid,:'player_id'::uuid,'not host'),'P0001',null,'non-host winner selection is rejected');
select throws_ok(format('select public.admin_select_winner(%L,%L,%L)',:'creative_live_quest_id'::uuid,:'player_id'::uuid,'not admin'),'P0001',null,'non-admin cannot decide overdue winners');
select throws_ok(format('select public.register_submission(%L,%L)',:'creative_live_quest_id'::uuid,:'creative_live_quest_id'::text||'/'||:'player_id'::text||'/fake.jpg'),'P0001',null,'server rejects unregistered or unchecked uploads');
select extensions.is((select public.submit_hunt_code(:'treasure_live_quest_id'::uuid,'WRONG-1')->>'winner'),'false','wrong clue is rejected');
select extensions.is((select public.submit_hunt_code(:'treasure_live_quest_id'::uuid,'WRONG-2')->>'winner'),'false','second wrong clue is rejected');
select extensions.is((select public.submit_hunt_code(:'treasure_live_quest_id'::uuid,'WRONG-3')->>'winner'),'false','third wrong clue is rejected');
select extensions.is((select public.submit_hunt_code(:'treasure_live_quest_id'::uuid,'WRONG-4')->>'winner'),'false','fourth wrong clue is rejected');
select extensions.is((select public.submit_hunt_code(:'treasure_live_quest_id'::uuid,'WRONG-5')->>'winner'),'false','fifth wrong clue is rejected');
select throws_ok(format('select public.submit_hunt_code(%L,''WRONG-6'')',:'treasure_live_quest_id'::uuid),'P0001',null,'sixth clue attempt is rate limited');

select * from extensions.finish();
rollback;
