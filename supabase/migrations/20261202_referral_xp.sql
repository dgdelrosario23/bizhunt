-- Award 50 Explorer XP to the referring user for each accepted referral.
-- Existing eligibility, one-code-per-account, and self-referral checks remain
-- enforced by bizhunt_use_referral and the table constraints.
begin;

create or replace function public.bizhunt_award_referral_xp()
returns trigger language plpgsql security definer set search_path='' as $referral_xp$
begin
  insert into public.bizhunt_xp_events(user_id,event_key,event_type,xp)
  values(new.referrer_user_id,'referral:'||new.referred_user_id::text,'referral',50)
  on conflict(user_id,event_key) do nothing;
  return new;
end;
$referral_xp$;

revoke all on function public.bizhunt_award_referral_xp() from public,anon,authenticated;
drop trigger if exists bizhunt_referral_xp on public.bizhunt_referrals;
create trigger bizhunt_referral_xp after insert on public.bizhunt_referrals
for each row execute function public.bizhunt_award_referral_xp();

-- Preserve and reward existing valid referral attributions exactly once.
insert into public.bizhunt_xp_events(user_id,event_key,event_type,xp,created_at)
select referrer_user_id,'referral:'||referred_user_id::text,'referral',50,created_at
from public.bizhunt_referrals
on conflict(user_id,event_key) do nothing;

create or replace function public.bizhunt_use_referral(p_code text)
returns text language plpgsql security definer set search_path='' as $use_referral$
declare v_referrer uuid; v_created timestamptz; v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Sign in required'; end if;
  select created_at into v_created from auth.users where id=v_user;
  if v_created is null or v_created<now()-interval '7 days' then
    raise exception 'Referral codes are for new accounts only';
  end if;
  select user_id into v_referrer from public.bizhunt_referral_codes where code=upper(trim(p_code));
  if v_referrer is null then raise exception 'Referral code not found'; end if;
  if v_referrer=v_user then raise exception 'Cannot refer yourself'; end if;
  insert into public.bizhunt_referrals(referred_user_id,referrer_user_id) values(v_user,v_referrer);
  return 'Referral code applied successfully.';
exception when unique_violation then raise exception 'Referral already recorded for this account';
end;
$use_referral$;
revoke all on function public.bizhunt_use_referral(text) from public,anon;
grant execute on function public.bizhunt_use_referral(text) to authenticated;
commit;
