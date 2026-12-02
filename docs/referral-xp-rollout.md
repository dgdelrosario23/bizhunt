# Referral feedback and Explorer XP rollout

1. Apply `supabase/migrations/20261202_referral_xp.sql` in Supabase SQL Editor after the existing referral and Explorer XP tables are installed. The transaction backfills 50 XP per existing recorded referral and installs a trigger for future referrals. The unique event key makes reruns idempotent. No reward vouchers or stamps are created.
2. Merge the app PR after the migration succeeds. Refresh the customer app to pick up the new shell cache.
3. Use a test referrer and a separate new test account (created within the past seven days). Copy the invite link, register or sign in, and open Profile > Invite friends. The friend's code should be prefilled. Submit once; the success indicator should remain after refresh. Also verify an invalid code shows inline feedback.
4. Return to the referrer's Profile and refresh. Friends invited should increase by one, referral XP by 50, and Explorer XP History should show a referral event. Retrying a submitted code should not create a second referral or XP event. Self-referral and accounts older than seven days must be rejected.

Read-only aggregate verification after applying the migration:

```sql
select count(*) as referrals,
       count(x.id) as awarded_referrals,
       coalesce(sum(x.xp),0) as referral_xp
from public.bizhunt_referrals r
left join public.bizhunt_xp_events x
  on x.user_id=r.referrer_user_id
 and x.event_key='referral:'||r.referred_user_id::text
 and x.event_type='referral';
```

`referrals` and `awarded_referrals` should match, and `referral_xp` should equal `50 * referrals`.
