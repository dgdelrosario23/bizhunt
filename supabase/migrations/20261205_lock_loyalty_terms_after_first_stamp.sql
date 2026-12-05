-- Apply in staging first. Lock Loyalty reward terms permanently after activity.
BEGIN;

ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS loyalty_terms_locked boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.guard_campaign_loyalty_terms()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.loyalty_terms_locked THEN
    IF NEW.reward IS DISTINCT FROM OLD.reward
       OR NEW.stamp_goal IS DISTINCT FROM OLD.stamp_goal THEN
      RAISE EXCEPTION 'Loyalty terms are locked after customer activity.';
    END IF;
    -- Do not permit any subsequent update to reset the historical lock.
    NEW.loyalty_terms_locked := true;
  END IF;

  IF NEW.reward IS DISTINCT FROM OLD.reward
     AND (NEW.reward IS NULL OR char_length(btrim(NEW.reward)) NOT BETWEEN 1 AND 200) THEN
    RAISE EXCEPTION 'Enter a reward between 1 and 200 characters.' USING ERRCODE = '23514';
  END IF;

  IF NEW.stamp_goal IS DISTINCT FROM OLD.stamp_goal
     AND (NEW.stamp_goal IS NULL OR NEW.stamp_goal NOT BETWEEN 2 AND 20) THEN
    RAISE EXCEPTION 'Enter a stamp goal between 2 and 20.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.lock_campaign_loyalty_terms_on_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- This update and edits to reward/goal serialize on the same campaign row.
  -- The stamp/redemption and its lock commit (or roll back) together.
  UPDATE public.campaigns
  SET loyalty_terms_locked = true
  WHERE id = NEW.campaign_id AND NOT loyalty_terms_locked;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_campaign_loyalty_terms() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lock_campaign_loyalty_terms_on_activity() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS guard_campaign_loyalty_terms ON public.campaigns;
CREATE TRIGGER guard_campaign_loyalty_terms
BEFORE UPDATE OF reward, stamp_goal, loyalty_terms_locked ON public.campaigns
FOR EACH ROW EXECUTE FUNCTION public.guard_campaign_loyalty_terms();

DROP TRIGGER IF EXISTS lock_campaign_terms_on_stamp ON public.stamp_events;
CREATE TRIGGER lock_campaign_terms_on_stamp
AFTER INSERT OR UPDATE OF campaign_id ON public.stamp_events
FOR EACH ROW EXECUTE FUNCTION public.lock_campaign_loyalty_terms_on_activity();

DROP TRIGGER IF EXISTS lock_campaign_terms_on_reward ON public.reward_redemptions;
CREATE TRIGGER lock_campaign_terms_on_reward
AFTER INSERT OR UPDATE OF campaign_id ON public.reward_redemptions
FOR EACH ROW EXECUTE FUNCTION public.lock_campaign_loyalty_terms_on_activity();

UPDATE public.campaigns AS c
SET loyalty_terms_locked = true
WHERE NOT c.loyalty_terms_locked
  AND (EXISTS (SELECT 1 FROM public.stamp_events AS s WHERE s.campaign_id = c.id)
    OR EXISTS (SELECT 1 FROM public.reward_redemptions AS r WHERE r.campaign_id = c.id));

NOTIFY pgrst, 'reload schema';

COMMIT;
