-- Read-only operational aggregates. Apply after integrated cashier migration.
BEGIN;
CREATE FUNCTION public.cashier_overview_stats(p_business uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
 result jsonb; local_today date := (now() AT TIME ZONE 'Asia/Manila')::date;
 period_start timestamptz := ((local_today-6)::timestamp AT TIME ZONE 'Asia/Manila');
 period_end timestamptz := ((local_today+1)::timestamp AT TIME ZONE 'Asia/Manila');
BEGIN
 IF NOT public.can_scan_business(p_business) THEN RAISE EXCEPTION 'Not authorized for business'; END IF;
 WITH events AS (
  SELECT 'stamps' AS kind,s.created_at AS occurred,s.merchant_id AS actor FROM public.stamp_events s JOIN public.campaigns c ON c.id=s.campaign_id WHERE c.business_id=p_business AND s.created_at>=period_start AND s.created_at<period_end
  UNION ALL SELECT 'rewards',r.created_at,r.merchant_id FROM public.reward_redemptions r JOIN public.campaigns c ON c.id=r.campaign_id WHERE c.business_id=p_business AND r.created_at>=period_start AND r.created_at<period_end
  UNION ALL SELECT 'promos',v.redeemed_at,v.redeemed_by FROM public.promo_vouchers v JOIN public.business_promos p ON p.id=v.promo_id WHERE p.business_id=p_business AND v.redeemed_at>=period_start AND v.redeemed_at<period_end
 ), daily AS (
  SELECT dates.day::date AS day,count(e.kind) FILTER(WHERE e.kind='stamps') AS stamps,count(e.kind) FILTER(WHERE e.kind='rewards') AS rewards,count(e.kind) FILTER(WHERE e.kind='promos') AS promos,
  count(e.kind) FILTER(WHERE e.kind='stamps' AND e.actor=auth.uid()) AS my_stamps,count(e.kind) FILTER(WHERE e.kind='rewards' AND e.actor=auth.uid()) AS my_rewards,count(e.kind) FILTER(WHERE e.kind='promos' AND e.actor=auth.uid()) AS my_promos
  FROM generate_series((local_today-6)::timestamp,local_today::timestamp,interval '1 day') dates(day)
  LEFT JOIN events e ON (e.occurred AT TIME ZONE 'Asia/Manila')::date=dates.day::date GROUP BY dates.day
 )
 SELECT jsonb_build_object('date',local_today,'timezone','Asia/Manila',
  'today',(SELECT jsonb_build_object('stamps',stamps,'rewards',rewards,'promos',promos,'my_stamps',my_stamps,'my_rewards',my_rewards,'my_promos',my_promos) FROM daily WHERE day=local_today),
  'week',(SELECT jsonb_build_object('stamps',sum(stamps),'rewards',sum(rewards),'promos',sum(promos),'my_stamps',sum(my_stamps),'my_rewards',sum(my_rewards),'my_promos',sum(my_promos)) FROM daily),
  'days',(SELECT jsonb_agg(jsonb_build_object('date',day,'stamps',stamps,'rewards',rewards,'promos',promos) ORDER BY day) FROM daily),
  'active_campaigns',(SELECT count(*) FROM public.campaigns c WHERE c.business_id=p_business AND c.active),
  'live_promos',(SELECT count(*) FROM public.business_promos p WHERE p.business_id=p_business AND p.active AND p.starts_at<=now() AND p.ends_at>now() AND (p.distribution_mode IS DISTINCT FROM 'first_come' OR p.max_redemptions IS NULL OR (SELECT count(*) FROM public.promo_vouchers v WHERE v.promo_id=p.id AND v.redeemed_at IS NOT NULL)<p.max_redemptions))) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.cashier_overview_stats(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cashier_overview_stats(uuid) TO authenticated;
COMMIT;
