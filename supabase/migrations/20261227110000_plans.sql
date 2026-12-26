-- Plans: the settings typed by the admin (prices, payment details, first day of
-- the limits), the subscription requests with their receipt, and a daily count
-- of the questions asked to the assistant. The kind of an account can no longer
-- be changed from the browser. No existing row is changed.

-- 1. Settings ------------------------------------------------------------------
-- No policy on purpose: read and written by the server only.
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY CHECK (key ~ '^[a-z_]{2,40}$'),
  value JSONB NOT NULL CHECK (octet_length(value::text) <= 20000),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.platform_settings TO service_role;

-- 2. Subscription requests -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscription_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL CHECK (plan IN ('project', 'business', 'office')),
  months INTEGER NOT NULL CHECK (months IN (1, 3, 6, 12)),
  -- Worked out by the server on the day of the request.
  amount_dzd INTEGER NOT NULL CHECK (amount_dzd >= 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'refused', 'canceled')),
  receipt_path TEXT,
  note TEXT CHECK (char_length(note) <= 1000),
  -- What the admin answers.
  answer TEXT CHECK (char_length(answer) <= 1000),
  decided_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- One request at a time.
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscription_requests_open
  ON public.subscription_requests(user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_subscription_requests_created
  ON public.subscription_requests(created_at DESC);

ALTER TABLE public.subscription_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.subscription_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.subscription_requests TO authenticated;
GRANT ALL ON public.subscription_requests TO service_role;
CREATE POLICY "subscription_requests_own" ON public.subscription_requests FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- A member never writes their own subscription.
REVOKE INSERT, UPDATE, DELETE ON public.subscriptions FROM anon, authenticated;

-- 3. Receipts ------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('receipts', 'receipts', false, 5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS "receipts own folder insert" ON storage.objects;
CREATE POLICY "receipts own folder insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] = auth.uid()::text
    -- Only while a request waits for one.
    AND EXISTS (
      SELECT 1 FROM public.subscription_requests r
      WHERE r.user_id = auth.uid() AND r.status = 'pending'
    )
  );
DROP POLICY IF EXISTS "receipts own folder read" ON storage.objects;
CREATE POLICY "receipts own folder read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 4. The assistant, counted by day ---------------------------------------------
CREATE TABLE IF NOT EXISTS public.assistant_usage (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- The day in Algeria.
  day DATE NOT NULL,
  used INTEGER NOT NULL DEFAULT 0 CHECK (used >= 0),
  PRIMARY KEY (user_id, day)
);
ALTER TABLE public.assistant_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assistant_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.assistant_usage TO authenticated;
GRANT ALL ON public.assistant_usage TO service_role;
CREATE POLICY "assistant_usage_own" ON public.assistant_usage FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Takes one question from today's count. False when the day's limit is reached.
CREATE OR REPLACE FUNCTION public.take_assistant_use(_user UUID, _limit INTEGER)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _today DATE := (now() AT TIME ZONE 'Africa/Algiers')::date;
  _ok BOOLEAN;
BEGIN
  IF _limit < 1 THEN RETURN false; END IF;
  INSERT INTO public.assistant_usage AS u (user_id, day, used) VALUES (_user, _today, 1)
  ON CONFLICT (user_id, day) DO UPDATE SET used = u.used + 1 WHERE u.used < _limit
  RETURNING true INTO _ok;
  DELETE FROM public.assistant_usage WHERE user_id = _user AND day < _today - 60;
  RETURN COALESCE(_ok, false);
END;
$$;

-- Gives it back when the assistant did not answer.
CREATE OR REPLACE FUNCTION public.return_assistant_use(_user UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.assistant_usage SET used = GREATEST(0, used - 1)
  WHERE user_id = _user AND day = (now() AT TIME ZONE 'Africa/Algiers')::date;
$$;
REVOKE EXECUTE ON FUNCTION public.take_assistant_use(UUID, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.return_assistant_use(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_assistant_use(UUID, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.return_assistant_use(UUID) TO service_role;

-- 5. The kind of account -------------------------------------------------------
-- Plans, rights and the instructor role follow it, so only the server changes it.
CREATE OR REPLACE FUNCTION public.tg_lock_account_kind()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon')
     AND (NEW.account_type, NEW.account_subtype)
       IS DISTINCT FROM (OLD.account_type, OLD.account_subtype) THEN
    RAISE EXCEPTION 'The kind of account is changed by the platform only';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.tg_lock_account_kind() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_lock_account_kind ON public.profiles;
CREATE TRIGGER trg_lock_account_kind BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.tg_lock_account_kind();
