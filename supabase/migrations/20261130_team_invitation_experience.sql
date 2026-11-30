-- Apply after 20261130_business_team_cashier.sql. Existing active memberships are preserved.
BEGIN;
ALTER TABLE public.business_team_members
 ADD COLUMN expires_at timestamptz NOT NULL DEFAULT (now()+interval '7 days'),
 ADD COLUMN declined_at timestamptz,
 ADD COLUMN last_reminded_at timestamptz;

-- Owners may create pending invitations, but never forge an accepted or declined state.
DROP POLICY team_owner_invite ON public.business_team_members;
CREATE POLICY team_owner_invite ON public.business_team_members FOR INSERT TO authenticated WITH CHECK (
 invited_by=auth.uid() AND member_id IS NULL AND accepted_at IS NULL AND declined_at IS NULL
 AND last_reminded_at IS NULL AND expires_at BETWEEN now() AND now()+interval '7 days'
 AND EXISTS(SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.owner_id=auth.uid()));

-- Return only invitations addressed to the signed-in, verified account.
CREATE FUNCTION public.my_business_team_invites() RETURNS TABLE(id uuid,business_id uuid,business_name text,expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT m.id,m.business_id,b.name,m.expires_at FROM public.business_team_members m
 JOIN public.businesses b ON b.id=m.business_id AND b.owner_id=m.invited_by
 JOIN auth.users u ON u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL AND lower(u.email)=m.email
 WHERE m.member_id IS NULL AND m.declined_at IS NULL AND m.expires_at>now() AND b.owner_id<>u.id
 ORDER BY m.created_at DESC;
$$;
CREATE FUNCTION public.respond_business_team_invite(p_id uuid,p_accept boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 IF auth.uid() IS NULL OR p_accept IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 UPDATE public.business_team_members m SET member_id=CASE WHEN p_accept THEN auth.uid() ELSE NULL END,
 accepted_at=CASE WHEN p_accept THEN now() ELSE NULL END, declined_at=CASE WHEN p_accept THEN NULL ELSE now() END
 FROM auth.users u, public.businesses b
 WHERE m.id=p_id AND u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL AND lower(u.email)=m.email
 AND m.member_id IS NULL AND m.declined_at IS NULL AND m.expires_at>now()
 AND b.id=m.business_id AND b.owner_id=m.invited_by AND b.owner_id<>u.id
 AND NOT EXISTS(SELECT 1 FROM public.business_team_members existing WHERE existing.business_id=m.business_id AND existing.member_id=auth.uid());
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n=1;
END $$;

-- Preserve compatibility with already-loaded pilot clients without bypassing expiry or decline.
CREATE OR REPLACE FUNCTION public.accept_business_team_invites() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE invitation record; n integer:=0;
BEGIN
 FOR invitation IN SELECT id FROM public.my_business_team_invites() LOOP
  IF public.respond_business_team_invite(invitation.id,true) THEN n:=n+1; END IF;
 END LOOP;
 RETURN n;
END $$;

CREATE FUNCTION public.notify_business_team_invite(p_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 INSERT INTO public.bizhunt_notifications(user_id,title,body,kind)
 SELECT u.id,'Business team invitation',left(b.name||' invited you to become a Cashier. Open Business Team to respond.',500),'business_team_invite'
 FROM public.business_team_members m JOIN public.businesses b ON b.id=m.business_id AND b.owner_id=m.invited_by
 JOIN auth.users u ON lower(u.email)=m.email AND u.email_confirmed_at IS NOT NULL AND u.id<>b.owner_id
 WHERE m.id=p_id AND m.member_id IS NULL AND m.declined_at IS NULL AND m.expires_at>now();
$$;
CREATE FUNCTION public.on_business_team_invite() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN PERFORM public.notify_business_team_invite(new.id); RETURN new; END $$;
CREATE TRIGGER business_team_invite_notification AFTER INSERT ON public.business_team_members
 FOR EACH ROW EXECUTE FUNCTION public.on_business_team_invite();

CREATE FUNCTION public.remind_business_team_invite(p_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 UPDATE public.business_team_members m SET expires_at=now()+interval '7 days',last_reminded_at=now()
 FROM public.businesses b WHERE m.id=p_id AND b.id=m.business_id AND b.owner_id=auth.uid() AND m.invited_by=b.owner_id
 AND m.member_id IS NULL AND m.declined_at IS NULL AND coalesce(m.last_reminded_at,m.created_at)<=now()-interval '5 minutes';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n=1 THEN PERFORM public.notify_business_team_invite(p_id); END IF;
 RETURN n=1;
END $$;
-- A separate delivery budget survives invitation removal/recreation. The mail
-- worker obtains the verified owner-scoped destination from this RPC only.
CREATE TABLE public.business_team_email_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL,
 invitation_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.business_team_email_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_team_email_attempts FROM PUBLIC,anon,authenticated;
CREATE INDEX business_team_email_attempts_owner_date ON public.business_team_email_attempts(owner_id,created_at DESC);
CREATE FUNCTION public.reserve_business_team_email(p_id uuid) RETURNS TABLE(recipient text,business_name text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_email text; v_name text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text,913));
 SELECT m.email,b.name INTO v_email,v_name FROM public.business_team_members m
 JOIN public.businesses b ON b.id=m.business_id AND b.owner_id=m.invited_by
 WHERE m.id=p_id AND b.owner_id=auth.uid() AND m.member_id IS NULL AND m.declined_at IS NULL AND m.expires_at>now();
 IF v_email IS NULL THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM public.business_team_email_attempts a WHERE a.owner_id=auth.uid() AND a.invitation_id=p_id AND a.created_at>now()-interval '5 minutes')
 OR (SELECT count(*) FROM public.business_team_email_attempts a WHERE a.owner_id=auth.uid() AND a.created_at>now()-interval '24 hours')>=20 THEN RETURN; END IF;
 INSERT INTO public.business_team_email_attempts(owner_id,invitation_id) VALUES(auth.uid(),p_id);
 RETURN QUERY SELECT v_email,v_name;
END $$;
REVOKE ALL ON FUNCTION public.reserve_business_team_email(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_business_team_email(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.my_business_team_invites(),public.respond_business_team_invite(uuid,boolean),public.remind_business_team_invite(uuid),public.notify_business_team_invite(uuid),public.on_business_team_invite() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.my_business_team_invites(),public.respond_business_team_invite(uuid,boolean),public.remind_business_team_invite(uuid) TO authenticated;
-- Notify existing verified recipients of invitations already pending before rollout.
SELECT public.notify_business_team_invite(id) FROM public.business_team_members WHERE member_id IS NULL AND declined_at IS NULL;
COMMIT;
