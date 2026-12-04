-- Owner-style cashier read-only display fields. Apply after 20261130_integrated_cashier.sql in staging first.
BEGIN;
-- Extend the existing staff snapshot with campaign-level counts only.
-- Keep the existing can_scan_business authorization and grants unchanged.
CREATE OR REPLACE FUNCTION public.cashier_business_snapshot(p_business uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT public.can_scan_business(p_business) THEN RAISE EXCEPTION 'Not authorized for business'; END IF;
 SELECT jsonb_build_object('business',jsonb_build_object('id',b.id,'name',b.name,'category',b.category,'location',b.location,'description',b.description,'phone',b.phone,'website',b.website,'instagram',b.instagram,'weekly_hours',b.weekly_hours,'verification_status',b.verification_status,'brand_color',b.brand_color,'service_area',b.service_area,'photo_count',(SELECT count(*) FROM public.business_gallery g WHERE g.business_id=b.id),'menu_count',(SELECT count(*) FROM public.business_menu_files m WHERE m.business_id=b.id)),
 'campaigns',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'reward',c.reward,'stamp_goal',c.stamp_goal,'active',c.active,'card_color',c.card_color,'stamps',(SELECT count(*) FROM public.stamp_events s WHERE s.campaign_id=c.id),'rewards',(SELECT count(*) FROM public.reward_redemptions r WHERE r.campaign_id=c.id),'customers_with_stamps',audience.customers,'customers_with_multiple_stamps',audience.repeat_customers))
 FROM public.campaigns c
 CROSS JOIN LATERAL (
   SELECT count(*) AS customers, count(*) FILTER (WHERE customer_stamps >= 2) AS repeat_customers
   FROM (SELECT count(*) AS customer_stamps FROM public.stamp_events s
         WHERE s.campaign_id=c.id AND s.customer_id IS NOT NULL GROUP BY s.customer_id) grouped_stamps
 ) audience
 WHERE c.business_id=b.id),'[]'::jsonb),
 'promos',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'description',p.description,'terms',p.terms,'active',p.active,'starts_at',p.starts_at,'ends_at',p.ends_at,'distribution_mode',p.distribution_mode,'redeems',(SELECT count(*) FROM public.promo_vouchers v WHERE v.promo_id=p.id AND v.redeemed_at IS NOT NULL))) FROM public.business_promos p WHERE p.business_id=b.id),'[]'::jsonb),
 'overview',jsonb_build_object('stamps',(SELECT count(*) FROM public.stamp_events s JOIN public.campaigns c ON c.id=s.campaign_id WHERE c.business_id=b.id),'rewards',(SELECT count(*) FROM public.reward_redemptions r JOIN public.campaigns c ON c.id=r.campaign_id WHERE c.business_id=b.id),'promo_redemptions',(SELECT count(*) FROM public.promo_vouchers v JOIN public.business_promos p ON p.id=v.promo_id WHERE p.business_id=b.id AND v.redeemed_at IS NOT NULL)),
 'history',coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.occurred_at DESC) FROM (SELECT * FROM (SELECT 'Stamp' AS action,c.name AS label,s.created_at AS occurred_at FROM public.stamp_events s JOIN public.campaigns c ON c.id=s.campaign_id WHERE c.business_id=b.id AND s.merchant_id=auth.uid() UNION ALL SELECT 'Reward',c.name,r.created_at FROM public.reward_redemptions r JOIN public.campaigns c ON c.id=r.campaign_id WHERE c.business_id=b.id AND r.merchant_id=auth.uid() UNION ALL SELECT 'Promo',p.title,v.redeemed_at FROM public.promo_vouchers v JOIN public.business_promos p ON p.id=v.promo_id WHERE p.business_id=b.id AND v.redeemed_by=auth.uid() AND v.redeemed_at IS NOT NULL) events ORDER BY occurred_at DESC LIMIT 50) h),'[]'::jsonb)) INTO result FROM public.businesses b WHERE b.id=p_business;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.cashier_business_snapshot(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cashier_business_snapshot(uuid) TO authenticated;

COMMIT;
