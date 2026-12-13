-- Consent to the terms of use and privacy policy (Law 18-07 / 25-11).
-- Signup sends the accepted version in the user metadata; Google sign-ups and
-- accounts created before this change accept it once from the dashboard.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS terms_version TEXT,
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_at text := COALESCE(NEW.raw_user_meta_data->>'account_type', 'enterprise');
  v_wc text := NEW.raw_user_meta_data->>'wilaya_code';
  v_tv text := NULLIF(NEW.raw_user_meta_data->>'terms_version', '');
BEGIN
  INSERT INTO public.profiles (id, first_name, last_name, email, phone, wilaya_code, account_type, account_subtype, locale, terms_version, terms_accepted_at)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'first_name',
    NEW.raw_user_meta_data->>'last_name',
    NEW.email,
    NEW.raw_user_meta_data->>'phone',
    CASE WHEN v_wc ~ '^\d+$' THEN v_wc::int ELSE NULL END,
    v_at::account_type,
    NEW.raw_user_meta_data->>'account_subtype',
    COALESCE(NEW.raw_user_meta_data->>'locale', 'ar'),
    v_tv,
    CASE WHEN v_tv IS NOT NULL THEN now() ELSE NULL END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
