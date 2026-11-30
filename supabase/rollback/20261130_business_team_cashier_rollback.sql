-- Disable cashier access while preserving team records for review.
BEGIN;
DO $$
DECLARE signature regprocedure; definition text; changed text;
BEGIN
 FOREACH signature IN ARRAY ARRAY['public.inspect_visit_token(text,uuid)'::regprocedure,'public.process_visit_token(text,uuid,text)'::regprocedure] LOOP
  definition := pg_get_functiondef(signature);
  changed := replace(definition, 'public.can_scan_business(b.id)', 'b.owner_id=auth.uid()');
  IF changed=definition THEN RAISE EXCEPTION 'Unexpected QR function definition: %',signature; END IF;
  EXECUTE changed;
 END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.accept_business_team_invites() FROM authenticated;
REVOKE INSERT ON public.business_team_members FROM authenticated;
COMMIT;
