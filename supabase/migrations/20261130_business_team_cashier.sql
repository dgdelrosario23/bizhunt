-- Phase 1: delegated cashier access. Apply only after staging verification.
BEGIN;
CREATE TABLE public.business_team_members (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
 invited_by uuid NOT NULL REFERENCES auth.users(id),
 email text NOT NULL CHECK (email=lower(trim(email)) AND length(email) BETWEEN 3 AND 254),
 member_id uuid REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 accepted_at timestamptz,
 UNIQUE(business_id,email),
 CHECK ((member_id IS NULL) = (accepted_at IS NULL))
);
CREATE UNIQUE INDEX business_team_unique_member ON public.business_team_members(business_id, member_id) WHERE member_id IS NOT NULL;
ALTER TABLE public.business_team_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_team_members FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.business_team_members TO authenticated;
CREATE POLICY team_owner_read ON public.business_team_members FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.owner_id=auth.uid())
 OR (member_id=auth.uid() AND EXISTS(SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.owner_id=invited_by)));
CREATE POLICY team_owner_invite ON public.business_team_members FOR INSERT TO authenticated WITH CHECK (
 invited_by=auth.uid() AND member_id IS NULL AND accepted_at IS NULL
 AND EXISTS(SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.owner_id=auth.uid()));
CREATE POLICY team_owner_revoke ON public.business_team_members FOR DELETE TO authenticated USING (
 EXISTS(SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.owner_id=auth.uid()));

CREATE FUNCTION public.accept_business_team_invites() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 UPDATE public.business_team_members m SET member_id=auth.uid(), accepted_at=now()
 FROM auth.users u, public.businesses b
 WHERE u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL AND lower(u.email)=m.email
 AND m.member_id IS NULL AND b.id=m.business_id AND b.owner_id=m.invited_by AND b.owner_id<>auth.uid()
 AND NOT EXISTS(SELECT 1 FROM public.business_team_members existing WHERE existing.business_id=m.business_id AND existing.member_id=auth.uid());
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.accept_business_team_invites() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_business_team_invites() TO authenticated;

CREATE FUNCTION public.can_scan_business(p_business uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(
 SELECT 1 FROM public.businesses b WHERE b.id=p_business AND (b.owner_id=auth.uid() OR EXISTS(
 SELECT 1 FROM public.business_team_members m WHERE m.business_id=b.id AND m.invited_by=b.owner_id AND m.member_id=auth.uid() AND m.accepted_at IS NOT NULL)));
$$;
REVOKE ALL ON FUNCTION public.can_scan_business(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_scan_business(uuid) TO authenticated;

-- Preserve deployed QR definitions and all existing transaction safeguards.
-- Fail closed if either deployed owner check differs from the reviewed source.
DO $$
DECLARE signature regprocedure; definition text; changed text;
BEGIN
 FOREACH signature IN ARRAY ARRAY['public.inspect_visit_token(text,uuid)'::regprocedure,'public.process_visit_token(text,uuid,text)'::regprocedure] LOOP
  definition := pg_get_functiondef(signature);
  changed := replace(definition, 'b.owner_id=auth.uid()', 'public.can_scan_business(b.id)');
  IF changed=definition THEN RAISE EXCEPTION 'Unexpected QR function definition: %',signature; END IF;
  EXECUTE changed;
 END LOOP;
END $$;
COMMIT;
