-- Apply after business team invitation experience; validate in staging first.
BEGIN;
CREATE FUNCTION public.cashier_business_snapshot(p_business uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT public.can_scan_business(p_business) THEN RAISE EXCEPTION 'Not authorized for business'; END IF;
 SELECT jsonb_build_object('business',jsonb_build_object('id',b.id,'name',b.name,'category',b.category,'location',b.location,'description',b.description,'phone',b.phone,'website',b.website,'instagram',b.instagram,'weekly_hours',b.weekly_hours,'verification_status',b.verification_status),
 'campaigns',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'reward',c.reward,'stamp_goal',c.stamp_goal,'active',c.active)) FROM public.campaigns c WHERE c.business_id=b.id),'[]'::jsonb),
 'promos',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'description',p.description,'terms',p.terms,'active',p.active,'starts_at',p.starts_at,'ends_at',p.ends_at)) FROM public.business_promos p WHERE p.business_id=b.id),'[]'::jsonb),
 'overview',jsonb_build_object('stamps',(SELECT count(*) FROM public.stamp_events s JOIN public.campaigns c ON c.id=s.campaign_id WHERE c.business_id=b.id),'rewards',(SELECT count(*) FROM public.reward_redemptions r JOIN public.campaigns c ON c.id=r.campaign_id WHERE c.business_id=b.id),'promo_redemptions',(SELECT count(*) FROM public.promo_vouchers v JOIN public.business_promos p ON p.id=v.promo_id WHERE p.business_id=b.id AND v.redeemed_at IS NOT NULL)),
 'history',coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.occurred_at DESC) FROM (SELECT * FROM (SELECT 'Stamp' AS action,c.name AS label,s.created_at AS occurred_at FROM public.stamp_events s JOIN public.campaigns c ON c.id=s.campaign_id WHERE c.business_id=b.id AND s.merchant_id=auth.uid() UNION ALL SELECT 'Reward',c.name,r.created_at FROM public.reward_redemptions r JOIN public.campaigns c ON c.id=r.campaign_id WHERE c.business_id=b.id AND r.merchant_id=auth.uid() UNION ALL SELECT 'Promo',p.title,v.redeemed_at FROM public.promo_vouchers v JOIN public.business_promos p ON p.id=v.promo_id WHERE p.business_id=b.id AND v.redeemed_by=auth.uid() AND v.redeemed_at IS NOT NULL) events ORDER BY occurred_at DESC LIMIT 50) h),'[]'::jsonb)) INTO result FROM public.businesses b WHERE b.id=p_business;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.cashier_business_snapshot(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cashier_business_snapshot(uuid) TO authenticated;

-- Keep the deployed promo locking, availability and cap checks intact.
DO $$
DECLARE definition text; changed text;
BEGIN
 definition:=pg_get_functiondef('public.redeem_business_promo(uuid)'::regprocedure);
 changed:=replace(definition,'b.owner_id=auth.uid()','public.can_scan_business(b.id)');
 IF changed=definition THEN RAISE EXCEPTION 'Unexpected promo authorization definition'; END IF;
 EXECUTE changed;
END $$;
-- Restrict redemption from the selected cashier business, including when the
-- same account works at multiple stores. The existing RPC still authorizes and locks.
CREATE FUNCTION public.cashier_redeem_promo(p_business uuid,p_voucher uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.can_scan_business(p_business) OR NOT EXISTS(SELECT 1 FROM public.promo_vouchers v JOIN public.business_promos p ON p.id=v.promo_id WHERE v.id=p_voucher AND p.business_id=p_business) THEN RAISE EXCEPTION 'Voucher unavailable for selected business'; END IF;
 RETURN public.redeem_business_promo(p_voucher);
END $$;
REVOKE ALL ON FUNCTION public.cashier_redeem_promo(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cashier_redeem_promo(uuid,uuid) TO authenticated;
COMMIT;
