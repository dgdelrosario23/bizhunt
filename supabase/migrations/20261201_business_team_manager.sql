-- Manager access: additive, owner-controlled roles and narrowly scoped operations.
BEGIN;
ALTER TABLE public.business_team_members ADD COLUMN role text NOT NULL DEFAULT 'cashier' CHECK (role IN ('cashier','manager'));

CREATE FUNCTION public.my_business_team_invites_v2() RETURNS TABLE(id uuid,business_id uuid,business_name text,expires_at timestamptz,role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT i.id,i.business_id,i.business_name,i.expires_at,m.role
 FROM public.my_business_team_invites() i JOIN public.business_team_members m ON m.id=i.id;
$$;
CREATE OR REPLACE FUNCTION public.notify_business_team_invite(p_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 INSERT INTO public.bizhunt_notifications(user_id,title,body,kind)
 SELECT u.id,'Business team invitation',left(b.name||' invited you to become a '||initcap(m.role)||'. Open Business Team to respond.',500),'business_team_invite'
 FROM public.business_team_members m JOIN public.businesses b ON b.id=m.business_id AND b.owner_id=m.invited_by
 JOIN auth.users u ON lower(u.email)=m.email AND u.email_confirmed_at IS NOT NULL AND u.id<>b.owner_id
 WHERE m.id=p_id AND m.member_id IS NULL AND m.declined_at IS NULL AND m.expires_at>now();
$$;

CREATE TABLE public.business_team_action_log (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL, action text NOT NULL, target_id uuid, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.business_team_action_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_team_action_log FROM PUBLIC,anon,authenticated;
CREATE INDEX business_team_action_log_business_date ON public.business_team_action_log(business_id,created_at DESC);

CREATE FUNCTION public.set_business_team_role(p_id uuid,p_role text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_business uuid; v_old text;
BEGIN
 IF p_role IS NULL OR p_role NOT IN ('cashier','manager') THEN RAISE EXCEPTION 'Invalid role'; END IF;
 SELECT m.business_id,m.role INTO v_business,v_old FROM public.business_team_members m
 JOIN public.businesses b ON b.id=m.business_id AND b.owner_id=m.invited_by
 WHERE m.id=p_id AND b.owner_id=auth.uid() AND m.accepted_at IS NOT NULL FOR UPDATE OF m,b;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active team member unavailable'; END IF;
 IF v_old=p_role THEN RETURN true; END IF;
 UPDATE public.business_team_members SET role=p_role WHERE id=p_id;
 INSERT INTO public.business_team_action_log(business_id,actor_id,action,target_id) VALUES(v_business,auth.uid(),'role: '||v_old||' → '||p_role,p_id);
 RETURN true;
END $$;

CREATE FUNCTION public.my_business_team_role(p_business uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT m.role FROM public.business_team_members m JOIN public.businesses b ON b.id=m.business_id AND b.owner_id=m.invited_by
 WHERE m.business_id=p_business AND m.member_id=auth.uid() AND m.accepted_at IS NOT NULL;
$$;

-- No owner policies are widened. Manager RPC validates each operation and writes only approved columns.
CREATE FUNCTION public.manager_business_action(p_business uuid,p_action text,p_target uuid,p_data jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer; v_name text; v_reward text; v_color text; v_goal integer; v_title text; v_start timestamptz; v_end timestamptz; v_mode text; v_cap integer; v_hours jsonb; v_day text; v_entry jsonb;
BEGIN
 PERFORM 1 FROM public.business_team_members m JOIN public.businesses b ON b.id=m.business_id AND b.owner_id=m.invited_by
 WHERE m.business_id=p_business AND m.member_id=auth.uid() AND m.accepted_at IS NOT NULL AND m.role='manager' FOR UPDATE OF m,b;
 IF NOT FOUND THEN RAISE EXCEPTION 'Manager access required'; END IF;
 IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid action data'; END IF;
 IF p_action IN ('campaign_create','campaign_appearance') THEN
  v_name:=trim(p_data->>'name'); v_color:=p_data->>'card_color';
  IF coalesce(length(v_name),0) NOT BETWEEN 1 AND 100 OR coalesce(v_color,'') !~ '^#[0-9a-fA-F]{6}$' THEN RAISE EXCEPTION 'Invalid campaign appearance'; END IF;
  IF p_action='campaign_create' THEN
   v_reward:=trim(p_data->>'reward'); v_goal:=(p_data->>'stamp_goal')::integer;
   IF coalesce(length(v_reward),0) NOT BETWEEN 1 AND 200 OR v_goal IS NULL OR v_goal NOT BETWEEN 2 AND 20 THEN RAISE EXCEPTION 'Invalid reward or stamp goal'; END IF;
   INSERT INTO public.campaigns(business_id,name,reward,stamp_goal,card_color) VALUES(p_business,v_name,v_reward,v_goal,v_color) RETURNING id INTO p_target;
  ELSE UPDATE public.campaigns SET name=v_name,card_color=v_color WHERE id=p_target AND business_id=p_business; END IF;
 ELSIF p_action='campaign_status' THEN
  IF jsonb_typeof(p_data->'active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid status'; END IF;
  UPDATE public.campaigns SET active=(p_data->>'active')::boolean WHERE id=p_target AND business_id=p_business;
 ELSIF p_action='promo_create' THEN
  v_title:=trim(p_data->>'title'); v_start:=(p_data->>'starts_at')::timestamptz; v_end:=(p_data->>'ends_at')::timestamptz; v_mode:=p_data->>'distribution_mode'; v_cap:=(p_data->>'cap')::integer;
  IF coalesce(length(v_title),0) NOT BETWEEN 3 AND 100 OR v_start IS NULL OR v_end IS NULL OR v_end<=v_start OR v_end<=now()
   OR v_mode IS NULL OR v_mode NOT IN ('guaranteed','first_come') OR (v_cap IS NOT NULL AND v_cap<1)
   OR length(coalesce(p_data->>'description',''))>1000 OR length(coalesce(p_data->>'terms',''))>1000 THEN RAISE EXCEPTION 'Invalid promotion'; END IF;
  INSERT INTO public.business_promos(business_id,title,description,terms,starts_at,ends_at,distribution_mode,max_claims,max_redemptions)
  VALUES(p_business,v_title,coalesce(p_data->>'description',''),coalesce(p_data->>'terms',''),v_start,v_end,v_mode,
   CASE WHEN v_mode='guaranteed' THEN v_cap END,CASE WHEN v_mode='first_come' THEN v_cap END) RETURNING id INTO p_target;
 ELSIF p_action='promo_status' THEN
  IF jsonb_typeof(p_data->'active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid status'; END IF;
  UPDATE public.business_promos SET active=(p_data->>'active')::boolean WHERE id=p_target AND business_id=p_business;
 ELSIF p_action='business_details' THEN
  IF length(coalesce(p_data->>'description',''))>350 OR length(coalesce(p_data->>'phone',''))>40 OR length(coalesce(p_data->>'website',''))>240 OR length(coalesce(p_data->>'instagram',''))>100 OR length(coalesce(p_data->>'service_area',''))>180 THEN RAISE EXCEPTION 'Business details too long'; END IF;
  UPDATE public.businesses SET description=coalesce(p_data->>'description',''),phone=coalesce(p_data->>'phone',''),website=coalesce(p_data->>'website',''),instagram=coalesce(p_data->>'instagram',''),service_area=coalesce(p_data->>'service_area','') WHERE id=p_business;
 ELSIF p_action='business_hours' THEN
  v_hours:=p_data->'weekly_hours';
  IF jsonb_typeof(v_hours) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(v_hours))<>7 THEN RAISE EXCEPTION 'Invalid weekly hours'; END IF;
  FOREACH v_day IN ARRAY ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday'] LOOP
   v_entry:=v_hours->v_day;
   IF jsonb_typeof(v_entry) IS DISTINCT FROM 'object' OR jsonb_typeof(v_entry->'closed') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid day'; END IF;
   IF NOT (v_entry->>'closed')::boolean AND (coalesce(v_entry->>'open','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(v_entry->>'close','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') THEN RAISE EXCEPTION 'Invalid hours'; END IF;
  END LOOP;
  UPDATE public.businesses SET weekly_hours=v_hours,opening_hours=(SELECT string_agg(initcap(d.key)||': '||CASE WHEN (d.value->>'closed')::boolean THEN 'Closed' ELSE d.value->>'open'||'–'||d.value->>'close' END,', ' ORDER BY array_position(ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday'],d.key)) FROM jsonb_each(v_hours) d) WHERE id=p_business;
 ELSE RAISE EXCEPTION 'Unsupported manager action'; END IF;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'Selected record unavailable'; END IF;
 INSERT INTO public.business_team_action_log(business_id,actor_id,action,target_id) VALUES(p_business,auth.uid(),p_action,p_target);
 RETURN true;
END $$;

CREATE FUNCTION public.owner_business_team_activity(p_business uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.businesses b WHERE b.id=p_business AND b.owner_id=auth.uid()) THEN RAISE EXCEPTION 'Owner access required'; END IF;
 RETURN jsonb_build_object('members',coalesce((SELECT jsonb_agg(jsonb_build_object('email',m.email,'role',m.role,
 'stamps',(SELECT count(*) FROM public.stamp_events s JOIN public.campaigns c ON c.id=s.campaign_id WHERE c.business_id=p_business AND s.merchant_id=m.member_id AND s.created_at>=(date_trunc('day',now() AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'Asia/Manila')),
 'rewards',(SELECT count(*) FROM public.reward_redemptions r JOIN public.campaigns c ON c.id=r.campaign_id WHERE c.business_id=p_business AND r.merchant_id=m.member_id AND r.created_at>=(date_trunc('day',now() AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'Asia/Manila')),
 'promos',(SELECT count(*) FROM public.promo_vouchers v JOIN public.business_promos p ON p.id=v.promo_id WHERE p.business_id=p_business AND v.redeemed_by=m.member_id AND v.redeemed_at>=(date_trunc('day',now() AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'Asia/Manila')))) FROM public.business_team_members m WHERE m.business_id=p_business AND m.invited_by=auth.uid() AND m.accepted_at IS NOT NULL),'[]'::jsonb),
 'recent',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC) FROM (SELECT l.action,l.created_at,coalesce(m.email, CASE WHEN l.actor_id=auth.uid() THEN 'Owner' ELSE 'Former team member' END) AS actor FROM public.business_team_action_log l LEFT JOIN public.business_team_members m ON m.business_id=l.business_id AND m.member_id=l.actor_id AND m.invited_by=auth.uid() WHERE l.business_id=p_business ORDER BY l.created_at DESC LIMIT 30) a),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.my_business_team_invites_v2(),public.my_business_team_role(uuid),public.set_business_team_role(uuid,text),public.manager_business_action(uuid,text,uuid,jsonb),public.owner_business_team_activity(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.my_business_team_invites_v2(),public.my_business_team_role(uuid),public.set_business_team_role(uuid,text),public.manager_business_action(uuid,text,uuid,jsonb),public.owner_business_team_activity(uuid) TO authenticated;
CREATE FUNCTION public.manager_business_analytics(p_business uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $manager_analytics$
BEGIN
 IF public.my_business_team_role(p_business) IS DISTINCT FROM 'manager' THEN RAISE EXCEPTION 'Manager access required'; END IF;
 RETURN jsonb_build_object(
  'customers',(SELECT count(*) FROM (SELECT s.customer_id FROM public.stamp_events s JOIN public.campaigns c ON c.id=s.campaign_id WHERE c.business_id=p_business UNION SELECT r.customer_id FROM public.reward_redemptions r JOIN public.campaigns c ON c.id=r.campaign_id WHERE c.business_id=p_business) customers WHERE customer_id IS NOT NULL),
  'repeat_stamp_customers',(SELECT count(*) FROM (SELECT s.customer_id FROM public.stamp_events s JOIN public.campaigns c ON c.id=s.campaign_id WHERE c.business_id=p_business AND s.customer_id IS NOT NULL GROUP BY s.customer_id HAVING count(*)>=2) repeaters),
  'promo_vouchers',(SELECT count(*) FROM public.promo_vouchers v JOIN public.business_promos p ON p.id=v.promo_id WHERE p.business_id=p_business),
  'reviews',(SELECT count(*) FROM public.business_reviews r WHERE r.business_id=p_business),
  'average_rating',(SELECT round(avg(r.rating)::numeric,1) FROM public.business_reviews r WHERE r.business_id=p_business)
 );
END $manager_analytics$;
REVOKE ALL ON FUNCTION public.manager_business_analytics(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.manager_business_analytics(uuid) TO authenticated;
COMMIT;
