-- AuditNova: full database setup for a NEW, EMPTY Supabase project.
-- Supabase dashboard > SQL Editor > New query > paste this whole file > Run.
-- Generated from supabase/migrations (45 files). Run it once only.

-- ===== 20260606173954_a8bdf257-4ad1-48b3-870b-bd7ad29fae0d.sql =====

-- ENUMS
CREATE TYPE public.app_role AS ENUM ('admin', 'user');
CREATE TYPE public.account_type AS ENUM ('enterprise', 'professional', 'academic', 'investor');
CREATE TYPE public.subscription_plan AS ENUM ('free', 'monthly', 'annual');
CREATE TYPE public.subscription_status AS ENUM ('trialing', 'active', 'past_due', 'canceled');

-- WILAYAS
CREATE TABLE public.wilayas (
  code INT PRIMARY KEY,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  name_en TEXT NOT NULL
);
GRANT SELECT ON public.wilayas TO anon, authenticated;
GRANT ALL ON public.wilayas TO service_role;
ALTER TABLE public.wilayas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Wilayas are publicly readable" ON public.wilayas FOR SELECT USING (true);

INSERT INTO public.wilayas (code, name_ar, name_fr, name_en) VALUES
(1,'أدرار','Adrar','Adrar'),(2,'الشلف','Chlef','Chlef'),(3,'الأغواط','Laghouat','Laghouat'),
(4,'أم البواقي','Oum El Bouaghi','Oum El Bouaghi'),(5,'باتنة','Batna','Batna'),(6,'بجاية','Béjaïa','Bejaia'),
(7,'بسكرة','Biskra','Biskra'),(8,'بشار','Béchar','Bechar'),(9,'البليدة','Blida','Blida'),
(10,'البويرة','Bouira','Bouira'),(11,'تمنراست','Tamanrasset','Tamanrasset'),(12,'تبسة','Tébessa','Tebessa'),
(13,'تلمسان','Tlemcen','Tlemcen'),(14,'تيارت','Tiaret','Tiaret'),(15,'تيزي وزو','Tizi Ouzou','Tizi Ouzou'),
(16,'الجزائر','Alger','Algiers'),(17,'الجلفة','Djelfa','Djelfa'),(18,'جيجل','Jijel','Jijel'),
(19,'سطيف','Sétif','Setif'),(20,'سعيدة','Saïda','Saida'),(21,'سكيكدة','Skikda','Skikda'),
(22,'سيدي بلعباس','Sidi Bel Abbès','Sidi Bel Abbes'),(23,'عنابة','Annaba','Annaba'),(24,'قالمة','Guelma','Guelma'),
(25,'قسنطينة','Constantine','Constantine'),(26,'المدية','Médéa','Medea'),(27,'مستغانم','Mostaganem','Mostaganem'),
(28,'المسيلة','M''Sila','MSila'),(29,'معسكر','Mascara','Mascara'),(30,'ورقلة','Ouargla','Ouargla'),
(31,'وهران','Oran','Oran'),(32,'البيض','El Bayadh','El Bayadh'),(33,'إليزي','Illizi','Illizi'),
(34,'برج بوعريريج','Bordj Bou Arréridj','Bordj Bou Arreridj'),(35,'بومرداس','Boumerdès','Boumerdes'),
(36,'الطارف','El Tarf','El Tarf'),(37,'تندوف','Tindouf','Tindouf'),(38,'تيسمسيلت','Tissemsilt','Tissemsilt'),
(39,'الوادي','El Oued','El Oued'),(40,'خنشلة','Khenchela','Khenchela'),(41,'سوق أهراس','Souk Ahras','Souk Ahras'),
(42,'تيبازة','Tipaza','Tipaza'),(43,'ميلة','Mila','Mila'),(44,'عين الدفلى','Aïn Defla','Ain Defla'),
(45,'النعامة','Naâma','Naama'),(46,'عين تموشنت','Aïn Témouchent','Ain Temouchent'),(47,'غرداية','Ghardaïa','Ghardaia'),
(48,'غليزان','Relizane','Relizane'),(49,'تيميمون','Timimoun','Timimoun'),(50,'برج باجي مختار','Bordj Badji Mokhtar','Bordj Badji Mokhtar'),
(51,'أولاد جلال','Ouled Djellal','Ouled Djellal'),(52,'بني عباس','Béni Abbès','Beni Abbes'),(53,'عين صالح','In Salah','In Salah'),
(54,'عين قزام','In Guezzam','In Guezzam'),(55,'تقرت','Touggourt','Touggourt'),(56,'جانت','Djanet','Djanet'),
(57,'المغير','El M''Ghair','El MGhair'),(58,'المنيعة','El Meniaa','El Meniaa');

-- PROFILES
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  first_name TEXT,
  last_name TEXT,
  email TEXT,
  phone TEXT,
  wilaya_code INT REFERENCES public.wilayas(code),
  account_type public.account_type NOT NULL DEFAULT 'enterprise',
  account_subtype TEXT,
  locale TEXT NOT NULL DEFAULT 'ar',
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- USER ROLES
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE POLICY "Admins manage roles" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- SUBSCRIPTIONS
CREATE TABLE public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  plan public.subscription_plan NOT NULL DEFAULT 'free',
  status public.subscription_status NOT NULL DEFAULT 'trialing',
  trial_ends_at TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  discount_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own subscription" ON public.subscriptions FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- updated_at helper
CREATE OR REPLACE FUNCTION public.tg_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
CREATE TRIGGER subscriptions_updated_at BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- HANDLE NEW USER
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _acct public.account_type;
  _subtype TEXT;
  _wilaya INT;
BEGIN
  BEGIN
    _acct := COALESCE((NEW.raw_user_meta_data->>'account_type')::public.account_type, 'enterprise');
  EXCEPTION WHEN OTHERS THEN _acct := 'enterprise';
  END;
  _subtype := NEW.raw_user_meta_data->>'account_subtype';
  BEGIN
    _wilaya := NULLIF(NEW.raw_user_meta_data->>'wilaya_code','')::INT;
  EXCEPTION WHEN OTHERS THEN _wilaya := NULL;
  END;

  INSERT INTO public.profiles (id, first_name, last_name, email, phone, wilaya_code, account_type, account_subtype, locale)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'first_name',
    NEW.raw_user_meta_data->>'last_name',
    NEW.email,
    NEW.raw_user_meta_data->>'phone',
    _wilaya,
    _acct,
    NEW.raw_user_meta_data->>'account_subtype',
    COALESCE(NEW.raw_user_meta_data->>'locale','ar')
  );

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');

  INSERT INTO public.subscriptions (user_id, plan, status, trial_ends_at)
  VALUES (NEW.id, 'free', 'trialing', now() + INTERVAL '14 days');

  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
commit;

-- ===== 20260606174008_164869f5-9461-4e18-9cf4-59ded02c8954.sql =====

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_set_updated_at() FROM PUBLIC, anon, authenticated;
commit;

-- ===== 20260608120651_email_infra.sql =====
-- Email infrastructure
-- Creates the queue system, send log, send state, suppression, and unsubscribe
-- tables used by both auth and transactional emails.

-- Extensions required for queue processing
CREATE EXTENSION IF NOT EXISTS pg_net SCHEMA extensions;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    CREATE EXTENSION pg_cron;
  END IF;
END $$;
CREATE EXTENSION IF NOT EXISTS supabase_vault;
CREATE EXTENSION IF NOT EXISTS pgmq;

-- Create email queues (auth = high priority, transactional = normal)
-- Wrapped in DO blocks to handle "queue already exists" errors idempotently.
DO $$ BEGIN PERFORM pgmq.create('auth_emails'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN PERFORM pgmq.create('transactional_emails'); EXCEPTION WHEN OTHERS THEN NULL; END $$;

-- Dead-letter queues for messages that exceed max retries
DO $$ BEGIN PERFORM pgmq.create('auth_emails_dlq'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN PERFORM pgmq.create('transactional_emails_dlq'); EXCEPTION WHEN OTHERS THEN NULL; END $$;

-- Email send log table (audit trail for all send attempts)
-- UPDATE is allowed for the service role so the suppression edge function
-- can update a log record's status when a bounce/complaint/unsubscribe occurs.
CREATE TABLE IF NOT EXISTS public.email_send_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id TEXT,
  template_name TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'suppressed', 'failed', 'bounced', 'complained', 'dlq')),
  error_message TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Supabase no longer grants public-schema access to service_role by default;
-- emit the grant explicitly so edge functions can reach the table via PostgREST.
GRANT ALL ON public.email_send_log TO service_role;

ALTER TABLE public.email_send_log ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can read send log"
    ON public.email_send_log FOR SELECT
    USING (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can insert send log"
    ON public.email_send_log FOR INSERT
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can update send log"
    ON public.email_send_log FOR UPDATE
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_email_send_log_created ON public.email_send_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_send_log_recipient ON public.email_send_log(recipient_email);

-- Backfill: add message_id column to existing tables that predate this migration
DO $$ BEGIN
  ALTER TABLE public.email_send_log ADD COLUMN message_id TEXT;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_email_send_log_message ON public.email_send_log(message_id);

-- Prevent duplicate sends: only one 'sent' row per message_id.
-- If VT expires and another worker picks up the same message, the pre-send
-- check catches it. This index is a DB-level safety net for race conditions.
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_send_log_message_sent_unique
  ON public.email_send_log(message_id) WHERE status = 'sent';

-- Backfill: update status CHECK constraint for existing tables that predate new statuses
DO $$ BEGIN
  ALTER TABLE public.email_send_log DROP CONSTRAINT IF EXISTS email_send_log_status_check;
  ALTER TABLE public.email_send_log ADD CONSTRAINT email_send_log_status_check
    CHECK (status IN ('pending', 'sent', 'suppressed', 'failed', 'bounced', 'complained', 'dlq'));
END $$;

-- Rate-limit state and queue config (single row, tracks Retry-After cooldown + throughput settings)
CREATE TABLE IF NOT EXISTS public.email_send_state (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  retry_after_until TIMESTAMPTZ,
  batch_size INTEGER NOT NULL DEFAULT 10,
  send_delay_ms INTEGER NOT NULL DEFAULT 200,
  auth_email_ttl_minutes INTEGER NOT NULL DEFAULT 15,
  transactional_email_ttl_minutes INTEGER NOT NULL DEFAULT 60,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.email_send_state (id) VALUES (1) ON CONFLICT DO NOTHING;

-- Backfill: add config columns to existing tables that predate this migration
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN batch_size INTEGER NOT NULL DEFAULT 10;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN send_delay_ms INTEGER NOT NULL DEFAULT 200;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN auth_email_ttl_minutes INTEGER NOT NULL DEFAULT 15;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN transactional_email_ttl_minutes INTEGER NOT NULL DEFAULT 60;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

GRANT ALL ON public.email_send_state TO service_role;

ALTER TABLE public.email_send_state ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can manage send state"
    ON public.email_send_state FOR ALL
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- RPC wrappers so Edge Functions can interact with pgmq via supabase.rpc()
-- (PostgREST only exposes functions in the public schema; pgmq functions are in the pgmq schema)
-- All wrappers auto-create the queue on undefined_table (42P01) so emails
-- are never lost if the queue was dropped (extension upgrade, restore, etc.).
CREATE OR REPLACE FUNCTION public.enqueue_email(queue_name TEXT, payload JSONB)
RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  RETURN pgmq.send(queue_name, payload);
EXCEPTION WHEN undefined_table THEN
  PERFORM pgmq.create(queue_name);
  RETURN pgmq.send(queue_name, payload);
END;
$$;

CREATE OR REPLACE FUNCTION public.read_email_batch(queue_name TEXT, batch_size INT, vt INT)
RETURNS TABLE(msg_id BIGINT, read_ct INT, message JSONB)
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY SELECT r.msg_id, r.read_ct, r.message FROM pgmq.read(queue_name, vt, batch_size) r;
EXCEPTION WHEN undefined_table THEN
  PERFORM pgmq.create(queue_name);
  RETURN;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_email(queue_name TEXT, message_id BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  RETURN pgmq.delete(queue_name, message_id);
EXCEPTION WHEN undefined_table THEN
  RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION public.move_to_dlq(
  source_queue TEXT, dlq_name TEXT, message_id BIGINT, payload JSONB
)
RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE new_id BIGINT;
BEGIN
  SELECT pgmq.send(dlq_name, payload) INTO new_id;
  PERFORM pgmq.delete(source_queue, message_id);
  RETURN new_id;
EXCEPTION WHEN undefined_table THEN
  BEGIN
    PERFORM pgmq.create(dlq_name);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT pgmq.send(dlq_name, payload) INTO new_id;
  BEGIN
    PERFORM pgmq.delete(source_queue, message_id);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;
  RETURN new_id;
END;
$$;

-- Restrict queue RPC wrappers to service_role only (SECURITY DEFINER runs as owner,
-- so without this any authenticated user could manipulate the email queues)
REVOKE EXECUTE ON FUNCTION public.enqueue_email(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enqueue_email(TEXT, JSONB) TO service_role;

REVOKE EXECUTE ON FUNCTION public.read_email_batch(TEXT, INT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_email_batch(TEXT, INT, INT) TO service_role;

REVOKE EXECUTE ON FUNCTION public.delete_email(TEXT, BIGINT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_email(TEXT, BIGINT) TO service_role;

REVOKE EXECUTE ON FUNCTION public.move_to_dlq(TEXT, TEXT, BIGINT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.move_to_dlq(TEXT, TEXT, BIGINT, JSONB) TO service_role;

-- Suppressed emails table (tracks unsubscribes, bounces, complaints)
-- Append-only: no DELETE or UPDATE policies to prevent bypassing suppression.
CREATE TABLE IF NOT EXISTS public.suppressed_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('unsubscribe', 'bounce', 'complaint')),
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(email)
);

GRANT ALL ON public.suppressed_emails TO service_role;

ALTER TABLE public.suppressed_emails ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can read suppressed emails"
    ON public.suppressed_emails FOR SELECT
    USING (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can insert suppressed emails"
    ON public.suppressed_emails FOR INSERT
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_suppressed_emails_email ON public.suppressed_emails(email);

-- Email unsubscribe tokens table (one token per email address for unsubscribe links)
-- No DELETE policy to prevent removing tokens. UPDATE allowed only to mark tokens as used.
CREATE TABLE IF NOT EXISTS public.email_unsubscribe_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at TIMESTAMPTZ
);

GRANT ALL ON public.email_unsubscribe_tokens TO service_role;

ALTER TABLE public.email_unsubscribe_tokens ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can read tokens"
    ON public.email_unsubscribe_tokens FOR SELECT
    USING (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can insert tokens"
    ON public.email_unsubscribe_tokens FOR INSERT
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can mark tokens as used"
    ON public.email_unsubscribe_tokens FOR UPDATE
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_unsubscribe_tokens_token ON public.email_unsubscribe_tokens(token);

-- ============================================================
-- POST-MIGRATION STEPS (applied dynamically by setup_email_infra)
-- These steps contain project-specific secrets and URLs and
-- cannot be expressed as static SQL. They are applied via the
-- Supabase Management API (ExecuteSQL) each time the tool runs.
-- ============================================================
--
-- 1. VAULT SECRET
--    Stores (or updates) the Supabase service_role key in
--    vault as 'email_queue_service_role_key'.
--    Uses vault.create_secret / vault.update_secret (upsert).
--    To revert: DELETE FROM vault.secrets WHERE name = 'email_queue_service_role_key';
--
-- 2. CRON JOB (pg_cron)
--    Creates job 'process-email-queue' with a 5-second interval.
--    The job checks:
--      a) rate-limit cooldown (email_send_state.retry_after_until)
--      b) whether auth_emails or transactional_emails queues have messages
--    If conditions are met, it calls the process-email-queue Edge Function
--    via net.http_post using the vault-stored service_role key.
--    To revert: SELECT cron.unschedule('process-email-queue');
commit;

-- ===== 20260608121434_email_infra.sql =====
-- Email infrastructure
-- Creates the queue system, send log, send state, suppression, and unsubscribe
-- tables used by both auth and transactional emails.

-- Extensions required for queue processing
CREATE EXTENSION IF NOT EXISTS pg_net SCHEMA extensions;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    CREATE EXTENSION pg_cron;
  END IF;
END $$;
CREATE EXTENSION IF NOT EXISTS supabase_vault;
CREATE EXTENSION IF NOT EXISTS pgmq;

-- Create email queues (auth = high priority, transactional = normal)
-- Wrapped in DO blocks to handle "queue already exists" errors idempotently.
DO $$ BEGIN PERFORM pgmq.create('auth_emails'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN PERFORM pgmq.create('transactional_emails'); EXCEPTION WHEN OTHERS THEN NULL; END $$;

-- Dead-letter queues for messages that exceed max retries
DO $$ BEGIN PERFORM pgmq.create('auth_emails_dlq'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN PERFORM pgmq.create('transactional_emails_dlq'); EXCEPTION WHEN OTHERS THEN NULL; END $$;

-- Email send log table (audit trail for all send attempts)
-- UPDATE is allowed for the service role so the suppression edge function
-- can update a log record's status when a bounce/complaint/unsubscribe occurs.
CREATE TABLE IF NOT EXISTS public.email_send_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id TEXT,
  template_name TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'suppressed', 'failed', 'bounced', 'complained', 'dlq')),
  error_message TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Supabase no longer grants public-schema access to service_role by default;
-- emit the grant explicitly so edge functions can reach the table via PostgREST.
GRANT ALL ON public.email_send_log TO service_role;

ALTER TABLE public.email_send_log ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can read send log"
    ON public.email_send_log FOR SELECT
    USING (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can insert send log"
    ON public.email_send_log FOR INSERT
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can update send log"
    ON public.email_send_log FOR UPDATE
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_email_send_log_created ON public.email_send_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_send_log_recipient ON public.email_send_log(recipient_email);

-- Backfill: add message_id column to existing tables that predate this migration
DO $$ BEGIN
  ALTER TABLE public.email_send_log ADD COLUMN message_id TEXT;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_email_send_log_message ON public.email_send_log(message_id);

-- Prevent duplicate sends: only one 'sent' row per message_id.
-- If VT expires and another worker picks up the same message, the pre-send
-- check catches it. This index is a DB-level safety net for race conditions.
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_send_log_message_sent_unique
  ON public.email_send_log(message_id) WHERE status = 'sent';

-- Backfill: update status CHECK constraint for existing tables that predate new statuses
DO $$ BEGIN
  ALTER TABLE public.email_send_log DROP CONSTRAINT IF EXISTS email_send_log_status_check;
  ALTER TABLE public.email_send_log ADD CONSTRAINT email_send_log_status_check
    CHECK (status IN ('pending', 'sent', 'suppressed', 'failed', 'bounced', 'complained', 'dlq'));
END $$;

-- Rate-limit state and queue config (single row, tracks Retry-After cooldown + throughput settings)
CREATE TABLE IF NOT EXISTS public.email_send_state (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  retry_after_until TIMESTAMPTZ,
  batch_size INTEGER NOT NULL DEFAULT 10,
  send_delay_ms INTEGER NOT NULL DEFAULT 200,
  auth_email_ttl_minutes INTEGER NOT NULL DEFAULT 15,
  transactional_email_ttl_minutes INTEGER NOT NULL DEFAULT 60,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.email_send_state (id) VALUES (1) ON CONFLICT DO NOTHING;

-- Backfill: add config columns to existing tables that predate this migration
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN batch_size INTEGER NOT NULL DEFAULT 10;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN send_delay_ms INTEGER NOT NULL DEFAULT 200;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN auth_email_ttl_minutes INTEGER NOT NULL DEFAULT 15;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN transactional_email_ttl_minutes INTEGER NOT NULL DEFAULT 60;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

GRANT ALL ON public.email_send_state TO service_role;

ALTER TABLE public.email_send_state ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can manage send state"
    ON public.email_send_state FOR ALL
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- RPC wrappers so Edge Functions can interact with pgmq via supabase.rpc()
-- (PostgREST only exposes functions in the public schema; pgmq functions are in the pgmq schema)
-- All wrappers auto-create the queue on undefined_table (42P01) so emails
-- are never lost if the queue was dropped (extension upgrade, restore, etc.).
CREATE OR REPLACE FUNCTION public.enqueue_email(queue_name TEXT, payload JSONB)
RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  RETURN pgmq.send(queue_name, payload);
EXCEPTION WHEN undefined_table THEN
  PERFORM pgmq.create(queue_name);
  RETURN pgmq.send(queue_name, payload);
END;
$$;

CREATE OR REPLACE FUNCTION public.read_email_batch(queue_name TEXT, batch_size INT, vt INT)
RETURNS TABLE(msg_id BIGINT, read_ct INT, message JSONB)
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY SELECT r.msg_id, r.read_ct, r.message FROM pgmq.read(queue_name, vt, batch_size) r;
EXCEPTION WHEN undefined_table THEN
  PERFORM pgmq.create(queue_name);
  RETURN;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_email(queue_name TEXT, message_id BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  RETURN pgmq.delete(queue_name, message_id);
EXCEPTION WHEN undefined_table THEN
  RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION public.move_to_dlq(
  source_queue TEXT, dlq_name TEXT, message_id BIGINT, payload JSONB
)
RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE new_id BIGINT;
BEGIN
  SELECT pgmq.send(dlq_name, payload) INTO new_id;
  PERFORM pgmq.delete(source_queue, message_id);
  RETURN new_id;
EXCEPTION WHEN undefined_table THEN
  BEGIN
    PERFORM pgmq.create(dlq_name);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT pgmq.send(dlq_name, payload) INTO new_id;
  BEGIN
    PERFORM pgmq.delete(source_queue, message_id);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;
  RETURN new_id;
END;
$$;

-- Restrict queue RPC wrappers to service_role only (SECURITY DEFINER runs as owner,
-- so without this any authenticated user could manipulate the email queues)
REVOKE EXECUTE ON FUNCTION public.enqueue_email(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enqueue_email(TEXT, JSONB) TO service_role;

REVOKE EXECUTE ON FUNCTION public.read_email_batch(TEXT, INT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_email_batch(TEXT, INT, INT) TO service_role;

REVOKE EXECUTE ON FUNCTION public.delete_email(TEXT, BIGINT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_email(TEXT, BIGINT) TO service_role;

REVOKE EXECUTE ON FUNCTION public.move_to_dlq(TEXT, TEXT, BIGINT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.move_to_dlq(TEXT, TEXT, BIGINT, JSONB) TO service_role;

-- Suppressed emails table (tracks unsubscribes, bounces, complaints)
-- Append-only: no DELETE or UPDATE policies to prevent bypassing suppression.
CREATE TABLE IF NOT EXISTS public.suppressed_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('unsubscribe', 'bounce', 'complaint')),
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(email)
);

GRANT ALL ON public.suppressed_emails TO service_role;

ALTER TABLE public.suppressed_emails ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can read suppressed emails"
    ON public.suppressed_emails FOR SELECT
    USING (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can insert suppressed emails"
    ON public.suppressed_emails FOR INSERT
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_suppressed_emails_email ON public.suppressed_emails(email);

-- Email unsubscribe tokens table (one token per email address for unsubscribe links)
-- No DELETE policy to prevent removing tokens. UPDATE allowed only to mark tokens as used.
CREATE TABLE IF NOT EXISTS public.email_unsubscribe_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at TIMESTAMPTZ
);

GRANT ALL ON public.email_unsubscribe_tokens TO service_role;

ALTER TABLE public.email_unsubscribe_tokens ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can read tokens"
    ON public.email_unsubscribe_tokens FOR SELECT
    USING (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can insert tokens"
    ON public.email_unsubscribe_tokens FOR INSERT
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can mark tokens as used"
    ON public.email_unsubscribe_tokens FOR UPDATE
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_unsubscribe_tokens_token ON public.email_unsubscribe_tokens(token);

-- ============================================================
-- POST-MIGRATION STEPS (applied dynamically by setup_email_infra)
-- These steps contain project-specific secrets and URLs and
-- cannot be expressed as static SQL. They are applied via the
-- Supabase Management API (ExecuteSQL) each time the tool runs.
-- ============================================================
--
-- 1. VAULT SECRET
--    Stores (or updates) the Supabase service_role key in
--    vault as 'email_queue_service_role_key'.
--    Uses vault.create_secret / vault.update_secret (upsert).
--    To revert: DELETE FROM vault.secrets WHERE name = 'email_queue_service_role_key';
--
-- 2. CRON JOB (pg_cron)
--    Creates job 'process-email-queue' with a 5-second interval.
--    The job checks:
--      a) rate-limit cooldown (email_send_state.retry_after_until)
--      b) whether auth_emails or transactional_emails queues have messages
--    If conditions are met, it calls the process-email-queue Edge Function
--    via net.http_post using the vault-stored service_role key.
--    To revert: SELECT cron.unschedule('process-email-queue');
commit;

-- ===== 20260609223339_ac43bde5-d2ee-4d4a-8e7f-4244bebd0f23.sql =====

CREATE TABLE public.chat_threads (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'محادثة جديدة',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_threads TO authenticated;
GRANT ALL ON public.chat_threads TO service_role;
ALTER TABLE public.chat_threads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users manage own threads" ON public.chat_threads
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX chat_threads_user_idx ON public.chat_threads(user_id, updated_at DESC);
CREATE TRIGGER chat_threads_updated_at BEFORE UPDATE ON public.chat_threads
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE public.chat_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  thread_id UUID NOT NULL REFERENCES public.chat_threads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  parts JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users manage own messages" ON public.chat_messages
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX chat_messages_thread_idx ON public.chat_messages(thread_id, created_at);
commit;

-- ===== 20260610184344_5e183d8e-991c-442c-835f-22804387b33f.sql =====

CREATE TABLE public.message_feedback (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  message_id UUID NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating IN (-1, 1)),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (message_id, user_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_feedback TO authenticated;
GRANT ALL ON public.message_feedback TO service_role;

ALTER TABLE public.message_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own feedback"
ON public.message_feedback
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER trg_message_feedback_updated_at
BEFORE UPDATE ON public.message_feedback
FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE INDEX idx_message_feedback_message ON public.message_feedback(message_id);
commit;

-- ===== 20260610191215_44864d9c-ea34-462e-bd07-8352476b7b2f.sql =====

-- Enums
CREATE TYPE public.opportunity_recommendation AS ENUM ('go','hold','no_go','pending');
CREATE TYPE public.opportunity_status AS ENUM ('screening','due_diligence','negotiation','closed','passed');

-- Table
CREATE TABLE public.investment_opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  sector TEXT,
  stage TEXT,
  wilaya_code INT,
  ticket_size_dzd NUMERIC,
  valuation_dzd NUMERIC,
  revenue_dzd NUMERIC,
  ebitda_dzd NUMERIC,
  description TEXT,
  notes TEXT,
  score_financial INT CHECK (score_financial BETWEEN 0 AND 100),
  score_legal INT CHECK (score_legal BETWEEN 0 AND 100),
  score_market INT CHECK (score_market BETWEEN 0 AND 100),
  score_risk INT CHECK (score_risk BETWEEN 0 AND 100),
  score_team INT CHECK (score_team BETWEEN 0 AND 100),
  score_overall NUMERIC,
  recommendation public.opportunity_recommendation NOT NULL DEFAULT 'pending',
  status public.opportunity_status NOT NULL DEFAULT 'screening',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_invopps_user ON public.investment_opportunities(user_id);
CREATE INDEX idx_invopps_status ON public.investment_opportunities(user_id, status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.investment_opportunities TO authenticated;
GRANT ALL ON public.investment_opportunities TO service_role;

ALTER TABLE public.investment_opportunities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users manage own opportunities"
ON public.investment_opportunities
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Trigger: updated_at + auto compute score_overall
CREATE OR REPLACE FUNCTION public.tg_invopps_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  vals NUMERIC[];
  s NUMERIC := 0;
  c INT := 0;
  v NUMERIC;
BEGIN
  NEW.updated_at := now();
  vals := ARRAY[NEW.score_financial, NEW.score_legal, NEW.score_market, NEW.score_risk, NEW.score_team]::NUMERIC[];
  FOREACH v IN ARRAY vals LOOP
    IF v IS NOT NULL THEN s := s + v; c := c + 1; END IF;
  END LOOP;
  IF c > 0 THEN NEW.score_overall := ROUND(s / c, 2); ELSE NEW.score_overall := NULL; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER invopps_before_write
BEFORE INSERT OR UPDATE ON public.investment_opportunities
FOR EACH ROW EXECUTE FUNCTION public.tg_invopps_before_write();
commit;

-- ===== 20260610194123_98de3168-8639-4477-8a21-8dd177e90fe5.sql =====

-- Catalog of companies seeking investment (visible to investors)
CREATE TABLE public.company_listings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  sector TEXT,
  stage TEXT,
  wilaya_code INT REFERENCES public.wilayas(code),
  ticket_size_dzd NUMERIC,
  valuation_dzd NUMERIC,
  revenue_dzd NUMERIC,
  employees_count INT,
  founded_year INT,
  website TEXT,
  contact_email TEXT,
  description TEXT,
  tags TEXT[],
  logo_url TEXT,
  is_published BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_listings TO authenticated;
GRANT ALL ON public.company_listings TO service_role;

ALTER TABLE public.company_listings ENABLE ROW LEVEL SECURITY;

-- Owners can fully manage their own listings
CREATE POLICY "Owners manage their listings" ON public.company_listings
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Any authenticated user can browse PUBLISHED listings
CREATE POLICY "Authenticated read published listings" ON public.company_listings
  FOR SELECT TO authenticated
  USING (is_published = true);

CREATE TRIGGER company_listings_updated_at
  BEFORE UPDATE ON public.company_listings
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE INDEX company_listings_published_idx ON public.company_listings (is_published, updated_at DESC);
CREATE INDEX company_listings_sector_idx ON public.company_listings (sector);
CREATE INDEX company_listings_wilaya_idx ON public.company_listings (wilaya_code);
commit;

-- ===== 20260610195624_d691d92f-0ce8-4a23-bc93-d35751ff3e4b.sql =====
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  type TEXT NOT NULL DEFAULT 'info',
  link TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_created_idx ON public.notifications(user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own notifications" ON public.notifications FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
commit;

-- ===== 20260610202044_d2a340fb-12ab-4878-bd64-c4707a5e1003.sql =====

CREATE TABLE public.direct_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_dm_pair ON public.direct_messages (sender_id, recipient_id, created_at DESC);
CREATE INDEX idx_dm_recipient ON public.direct_messages (recipient_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.direct_messages TO authenticated;
GRANT ALL ON public.direct_messages TO service_role;

ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users see their messages"
  ON public.direct_messages FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

CREATE POLICY "users send as themselves"
  ON public.direct_messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id);

CREATE POLICY "recipient marks read"
  ON public.direct_messages FOR UPDATE TO authenticated
  USING (auth.uid() = recipient_id)
  WITH CHECK (auth.uid() = recipient_id);

CREATE POLICY "sender deletes own"
  ON public.direct_messages FOR DELETE TO authenticated
  USING (auth.uid() = sender_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.direct_messages;
commit;

-- ===== 20260610202456_759dfb99-f687-4358-90f7-34feaef3623c.sql =====

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

DROP POLICY IF EXISTS "authenticated can view profile basics" ON public.profiles;
CREATE POLICY "authenticated can view profile basics"
  ON public.profiles FOR SELECT TO authenticated
  USING (true);
commit;

-- ===== 20260610203310_4c8abd1c-b4db-4e07-bc45-d7c9f2dbf989.sql =====

-- Enterprise companies primary profile
CREATE TABLE public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  legal_name TEXT NOT NULL,
  trade_name TEXT,
  nif TEXT, nis TEXT, rc TEXT,
  sector TEXT, stage TEXT,
  wilaya_code INT REFERENCES public.wilayas(code),
  address TEXT,
  founded_year INT,
  employees_count INT,
  website TEXT, contact_email TEXT, contact_phone TEXT,
  logo_url TEXT,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.companies TO authenticated;
GRANT ALL ON public.companies TO service_role;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owners manage own company" ON public.companies FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER companies_updated_at BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Financial periods (for health, kpi, investment, reports)
CREATE TABLE public.financial_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_label TEXT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  revenue_dzd NUMERIC DEFAULT 0,
  cogs_dzd NUMERIC DEFAULT 0,
  opex_dzd NUMERIC DEFAULT 0,
  ebitda_dzd NUMERIC DEFAULT 0,
  net_income_dzd NUMERIC DEFAULT 0,
  cash_dzd NUMERIC DEFAULT 0,
  assets_dzd NUMERIC DEFAULT 0,
  liabilities_dzd NUMERIC DEFAULT 0,
  equity_dzd NUMERIC DEFAULT 0,
  customers_count INT DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_periods TO authenticated;
GRANT ALL ON public.financial_periods TO service_role;
ALTER TABLE public.financial_periods ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owners manage own periods" ON public.financial_periods FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX fp_user_idx ON public.financial_periods(user_id, period_end DESC);
CREATE TRIGGER fp_updated_at BEFORE UPDATE ON public.financial_periods FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Risk register
CREATE TYPE public.risk_level AS ENUM ('low','medium','high','critical');
CREATE TYPE public.risk_status AS ENUM ('open','mitigating','closed');
CREATE TABLE public.risk_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT,
  likelihood public.risk_level NOT NULL DEFAULT 'medium',
  impact public.risk_level NOT NULL DEFAULT 'medium',
  status public.risk_status NOT NULL DEFAULT 'open',
  mitigation TEXT,
  owner TEXT,
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.risk_items TO authenticated;
GRANT ALL ON public.risk_items TO service_role;
ALTER TABLE public.risk_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owners manage own risks" ON public.risk_items FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER risk_updated_at BEFORE UPDATE ON public.risk_items FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Audit reports
CREATE TABLE public.audit_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  period_label TEXT,
  summary TEXT,
  findings JSONB DEFAULT '[]'::jsonb,
  score INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.audit_reports TO authenticated;
GRANT ALL ON public.audit_reports TO service_role;
ALTER TABLE public.audit_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owners manage own audit" ON public.audit_reports FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER audit_updated_at BEFORE UPDATE ON public.audit_reports FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Investment rounds (fundraising tracker)
CREATE TABLE public.investment_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  round_name TEXT NOT NULL,
  target_amount_dzd NUMERIC,
  raised_amount_dzd NUMERIC DEFAULT 0,
  pre_money_dzd NUMERIC,
  status TEXT NOT NULL DEFAULT 'open',
  open_date DATE,
  close_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.investment_rounds TO authenticated;
GRANT ALL ON public.investment_rounds TO service_role;
ALTER TABLE public.investment_rounds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owners manage own rounds" ON public.investment_rounds FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER rounds_updated_at BEFORE UPDATE ON public.investment_rounds FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
commit;

-- ===== 20260610205356_50e4c9f0-d50e-4634-a780-a8e1165bb0be.sql =====

-- pro_clients
CREATE TABLE public.pro_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  company TEXT,
  email TEXT,
  phone TEXT,
  sector TEXT,
  wilaya_code INT,
  status TEXT NOT NULL DEFAULT 'active',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pro_clients TO authenticated;
GRANT ALL ON public.pro_clients TO service_role;
ALTER TABLE public.pro_clients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own pro_clients" ON public.pro_clients FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER set_updated_at_pro_clients BEFORE UPDATE ON public.pro_clients FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
CREATE INDEX idx_pro_clients_user ON public.pro_clients(user_id);

-- pro_engagements
CREATE TABLE public.pro_engagements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id UUID REFERENCES public.pro_clients(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  engagement_type TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  start_date DATE,
  end_date DATE,
  fee_dzd NUMERIC,
  progress INT NOT NULL DEFAULT 0,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pro_engagements TO authenticated;
GRANT ALL ON public.pro_engagements TO service_role;
ALTER TABLE public.pro_engagements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own pro_engagements" ON public.pro_engagements FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER set_updated_at_pro_engagements BEFORE UPDATE ON public.pro_engagements FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
CREATE INDEX idx_pro_engagements_user ON public.pro_engagements(user_id);

-- pro_analyses
CREATE TABLE public.pro_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id UUID REFERENCES public.pro_clients(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  analysis_type TEXT,
  score NUMERIC,
  summary TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pro_analyses TO authenticated;
GRANT ALL ON public.pro_analyses TO service_role;
ALTER TABLE public.pro_analyses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own pro_analyses" ON public.pro_analyses FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER set_updated_at_pro_analyses BEFORE UPDATE ON public.pro_analyses FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- pro_compliance_checks
CREATE TABLE public.pro_compliance_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id UUID REFERENCES public.pro_clients(id) ON DELETE SET NULL,
  framework TEXT NOT NULL,
  item TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  severity TEXT NOT NULL DEFAULT 'medium',
  notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pro_compliance_checks TO authenticated;
GRANT ALL ON public.pro_compliance_checks TO service_role;
ALTER TABLE public.pro_compliance_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own pro_compliance" ON public.pro_compliance_checks FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER set_updated_at_pro_compliance BEFORE UPDATE ON public.pro_compliance_checks FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- pro_appointments
CREATE TABLE public.pro_appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id UUID REFERENCES public.pro_clients(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 60,
  location TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pro_appointments TO authenticated;
GRANT ALL ON public.pro_appointments TO service_role;
ALTER TABLE public.pro_appointments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own pro_appointments" ON public.pro_appointments FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER set_updated_at_pro_appointments BEFORE UPDATE ON public.pro_appointments FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
CREATE INDEX idx_pro_appointments_user_time ON public.pro_appointments(user_id, scheduled_at);
commit;

-- ===== 20260610225515_70040413-19bd-4d19-b951-efce86804b2f.sql =====

-- 1) Tighten profiles SELECT
DROP POLICY IF EXISTS "authenticated can view profile basics" ON public.profiles;

CREATE POLICY "View profiles of DM peers"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.direct_messages dm
    WHERE (dm.sender_id = auth.uid() AND dm.recipient_id = profiles.id)
       OR (dm.recipient_id = auth.uid() AND dm.sender_id = profiles.id)
  )
);

-- 2) Hide contact_email column on company_listings from authenticated readers
REVOKE SELECT (contact_email) ON public.company_listings FROM authenticated;
REVOKE SELECT (contact_email) ON public.company_listings FROM anon;

-- 3) Lock down SECURITY DEFINER queue helpers + add fixed search_path
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public, pgmq;
ALTER FUNCTION public.enqueue_email(text, jsonb)               SET search_path = public, pgmq;
ALTER FUNCTION public.delete_email(text, bigint)               SET search_path = public, pgmq;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb)   SET search_path = public, pgmq;

REVOKE ALL ON FUNCTION public.read_email_batch(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enqueue_email(text, jsonb)               FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.delete_email(text, bigint)               FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb)   FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.enqueue_email(text, jsonb)               TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_email(text, bigint)               TO service_role;
GRANT EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb)   TO service_role;

-- Also lock down has_role: only callable by signed-in users (it leaks role membership otherwise)
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

-- 4) Default-deny on Realtime broadcast/presence channels
-- realtime.messages belongs to supabase_realtime_admin. On a standard Supabase
-- project the migration role (postgres) cannot alter it, so this only runs when
-- it can; there RLS is already on with no policies, which already denies access.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'realtime' AND c.relname = 'messages'
      AND pg_has_role(c.relowner, 'USAGE')
  ) THEN
    EXECUTE 'ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "deny all broadcast/presence by default" ON realtime.messages';
    EXECUTE $p$CREATE POLICY "deny all broadcast/presence by default"
      ON realtime.messages FOR SELECT TO authenticated, anon USING (false)$p$;
  END IF;
END $$;
commit;

-- ===== 20260612210730_91867cef-a03f-4b94-a1f9-d9914999ea81.sql =====
INSERT INTO public.wilayas (code, name_ar, name_fr, name_en) VALUES
  (1, 'أدرار', 'Adrar', 'Adrar'),
  (2, 'الشلف', 'Chlef', 'Chlef'),
  (3, 'الأغواط', 'Laghouat', 'Laghouat'),
  (4, 'أم البواقي', 'Oum El Bouaghi', 'Oum El Bouaghi'),
  (5, 'باتنة', 'Batna', 'Batna'),
  (6, 'بجاية', 'Béjaïa', 'Bejaia'),
  (7, 'بسكرة', 'Biskra', 'Biskra'),
  (8, 'بشار', 'Béchar', 'Bechar'),
  (9, 'البليدة', 'Blida', 'Blida'),
  (10, 'البويرة', 'Bouira', 'Bouira'),
  (11, 'تمنراست', 'Tamanrasset', 'Tamanrasset'),
  (12, 'تبسة', 'Tébessa', 'Tebessa'),
  (13, 'تلمسان', 'Tlemcen', 'Tlemcen'),
  (14, 'تيارت', 'Tiaret', 'Tiaret'),
  (15, 'تيزي وزو', 'Tizi Ouzou', 'Tizi Ouzou'),
  (16, 'الجزائر', 'Alger', 'Algiers'),
  (17, 'الجلفة', 'Djelfa', 'Djelfa'),
  (18, 'جيجل', 'Jijel', 'Jijel'),
  (19, 'سطيف', 'Sétif', 'Setif'),
  (20, 'سعيدة', 'Saïda', 'Saida'),
  (21, 'سكيكدة', 'Skikda', 'Skikda'),
  (22, 'سيدي بلعباس', 'Sidi Bel Abbès', 'Sidi Bel Abbes'),
  (23, 'عنابة', 'Annaba', 'Annaba'),
  (24, 'قالمة', 'Guelma', 'Guelma'),
  (25, 'قسنطينة', 'Constantine', 'Constantine'),
  (26, 'المدية', 'Médéa', 'Medea'),
  (27, 'مستغانم', 'Mostaganem', 'Mostaganem'),
  (28, 'المسيلة', 'M''Sila', 'MSila'),
  (29, 'معسكر', 'Mascara', 'Mascara'),
  (30, 'ورقلة', 'Ouargla', 'Ouargla'),
  (31, 'وهران', 'Oran', 'Oran'),
  (32, 'البيض', 'El Bayadh', 'El Bayadh'),
  (33, 'إليزي', 'Illizi', 'Illizi'),
  (34, 'برج بوعريريج', 'Bordj Bou Arréridj', 'Bordj Bou Arreridj'),
  (35, 'بومرداس', 'Boumerdès', 'Boumerdes'),
  (36, 'الطارف', 'El Tarf', 'El Tarf'),
  (37, 'تندوف', 'Tindouf', 'Tindouf'),
  (38, 'تيسمسيلت', 'Tissemsilt', 'Tissemsilt'),
  (39, 'الوادي', 'El Oued', 'El Oued'),
  (40, 'خنشلة', 'Khenchela', 'Khenchela'),
  (41, 'سوق أهراس', 'Souk Ahras', 'Souk Ahras'),
  (42, 'تيبازة', 'Tipaza', 'Tipaza'),
  (43, 'ميلة', 'Mila', 'Mila'),
  (44, 'عين الدفلى', 'Aïn Defla', 'Ain Defla'),
  (45, 'النعامة', 'Naâma', 'Naama'),
  (46, 'عين تموشنت', 'Aïn Témouchent', 'Ain Temouchent'),
  (47, 'غرداية', 'Ghardaïa', 'Ghardaia'),
  (48, 'غليزان', 'Relizane', 'Relizane'),
  (49, 'تيميمون', 'Timimoun', 'Timimoun'),
  (50, 'برج باجي مختار', 'Bordj Badji Mokhtar', 'Bordj Badji Mokhtar'),
  (51, 'أولاد جلال', 'Ouled Djellal', 'Ouled Djellal'),
  (52, 'بني عباس', 'Béni Abbès', 'Beni Abbes'),
  (53, 'عين صالح', 'In Salah', 'In Salah'),
  (54, 'عين قزام', 'In Guezzam', 'In Guezzam'),
  (55, 'تقرت', 'Touggourt', 'Touggourt'),
  (56, 'جانت', 'Djanet', 'Djanet'),
  (57, 'المغير', 'El M''Ghair', 'El MGhair'),
  (58, 'المنيعة', 'El Meniaa', 'El Meniaa')
ON CONFLICT (code) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  name_fr = EXCLUDED.name_fr,
  name_en = EXCLUDED.name_en;
commit;

-- ===== 20260612211314_1ca5f097-8009-4c61-9d55-d958a271fd48.sql =====
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'instructor';
commit;

-- ===== 20260612211410_3c5f3a1c-4fea-43ba-9817-44b305de6d7d.sql =====
-- Helper: updated_at trigger
CREATE OR REPLACE FUNCTION public.lms_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- ============ COURSES ============
CREATE TABLE public.lms_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT,
  cover_url TEXT,
  language TEXT NOT NULL DEFAULT 'ar' CHECK (language IN ('ar','fr','en')),
  level TEXT NOT NULL DEFAULT 'beginner' CHECK (level IN ('beginner','intermediate','advanced')),
  category TEXT,
  duration_minutes INTEGER DEFAULT 0,
  price_dzd INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT false,
  instructor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.lms_courses TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.lms_courses TO authenticated;
GRANT ALL ON public.lms_courses TO service_role;
ALTER TABLE public.lms_courses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "courses_select" ON public.lms_courses FOR SELECT
  USING (is_published = true OR public.has_role(auth.uid(),'admin') OR auth.uid() = instructor_id);
CREATE POLICY "courses_admin_all" ON public.lms_courses FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "courses_instructor_own" ON public.lms_courses FOR ALL TO authenticated
  USING (auth.uid() = instructor_id AND public.has_role(auth.uid(),'instructor'))
  WITH CHECK (auth.uid() = instructor_id AND public.has_role(auth.uid(),'instructor'));
CREATE TRIGGER trg_lms_courses_upd BEFORE UPDATE ON public.lms_courses
  FOR EACH ROW EXECUTE FUNCTION public.lms_set_updated_at();

-- ============ MODULES ============
CREATE TABLE public.lms_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.lms_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_lms_modules_course ON public.lms_modules(course_id, position);
GRANT SELECT ON public.lms_modules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.lms_modules TO authenticated;
GRANT ALL ON public.lms_modules TO service_role;
ALTER TABLE public.lms_modules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "modules_select" ON public.lms_modules FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.lms_courses c WHERE c.id = course_id
    AND (c.is_published OR public.has_role(auth.uid(),'admin') OR auth.uid() = c.instructor_id)));
CREATE POLICY "modules_manage" ON public.lms_modules FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.lms_courses c WHERE c.id = course_id
    AND (public.has_role(auth.uid(),'admin') OR auth.uid() = c.instructor_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.lms_courses c WHERE c.id = course_id
    AND (public.has_role(auth.uid(),'admin') OR auth.uid() = c.instructor_id)));

-- ============ LESSONS ============
CREATE TABLE public.lms_lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES public.lms_modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content_md TEXT,
  video_url TEXT,
  duration_minutes INTEGER DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0,
  is_free_preview BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_lms_lessons_module ON public.lms_lessons(module_id, position);
GRANT SELECT ON public.lms_lessons TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.lms_lessons TO authenticated;
GRANT ALL ON public.lms_lessons TO service_role;
ALTER TABLE public.lms_lessons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "lessons_select" ON public.lms_lessons FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.lms_modules m
    JOIN public.lms_courses c ON c.id = m.course_id
    WHERE m.id = module_id
    AND (c.is_published OR public.has_role(auth.uid(),'admin') OR auth.uid() = c.instructor_id)));
CREATE POLICY "lessons_manage" ON public.lms_lessons FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.lms_modules m
    JOIN public.lms_courses c ON c.id = m.course_id
    WHERE m.id = module_id
    AND (public.has_role(auth.uid(),'admin') OR auth.uid() = c.instructor_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.lms_modules m
    JOIN public.lms_courses c ON c.id = m.course_id
    WHERE m.id = module_id
    AND (public.has_role(auth.uid(),'admin') OR auth.uid() = c.instructor_id)));

-- ============ QUIZZES ============
CREATE TABLE public.lms_quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id UUID REFERENCES public.lms_lessons(id) ON DELETE CASCADE,
  course_id UUID REFERENCES public.lms_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  pass_score INTEGER NOT NULL DEFAULT 70,
  time_limit_minutes INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (lesson_id IS NOT NULL OR course_id IS NOT NULL)
);
GRANT SELECT ON public.lms_quizzes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.lms_quizzes TO authenticated;
GRANT ALL ON public.lms_quizzes TO service_role;
ALTER TABLE public.lms_quizzes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "quizzes_select" ON public.lms_quizzes FOR SELECT USING (true);
CREATE POLICY "quizzes_manage" ON public.lms_quizzes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'instructor'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'instructor'));

-- ============ QUIZ QUESTIONS ============
CREATE TABLE public.lms_quiz_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES public.lms_quizzes(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  question_type TEXT NOT NULL DEFAULT 'single' CHECK (question_type IN ('single','multiple','true_false')),
  points INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_lms_qq_quiz ON public.lms_quiz_questions(quiz_id, position);
GRANT SELECT ON public.lms_quiz_questions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.lms_quiz_questions TO authenticated;
GRANT ALL ON public.lms_quiz_questions TO service_role;
ALTER TABLE public.lms_quiz_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qq_select" ON public.lms_quiz_questions FOR SELECT USING (true);
CREATE POLICY "qq_manage" ON public.lms_quiz_questions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'instructor'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'instructor'));

-- ============ QUIZ CHOICES ============
CREATE TABLE public.lms_quiz_choices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.lms_quiz_questions(id) ON DELETE CASCADE,
  choice_text TEXT NOT NULL,
  is_correct BOOLEAN NOT NULL DEFAULT false,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_lms_qc_q ON public.lms_quiz_choices(question_id, position);
GRANT SELECT ON public.lms_quiz_choices TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.lms_quiz_choices TO authenticated;
GRANT ALL ON public.lms_quiz_choices TO service_role;
ALTER TABLE public.lms_quiz_choices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qc_select" ON public.lms_quiz_choices FOR SELECT USING (true);
CREATE POLICY "qc_manage" ON public.lms_quiz_choices FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'instructor'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'instructor'));

-- ============ ENROLLMENTS ============
CREATE TABLE public.lms_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.lms_courses(id) ON DELETE CASCADE,
  progress_pct INTEGER NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  UNIQUE (user_id, course_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lms_enrollments TO authenticated;
GRANT ALL ON public.lms_enrollments TO service_role;
ALTER TABLE public.lms_enrollments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "enr_select" ON public.lms_enrollments FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "enr_insert" ON public.lms_enrollments FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "enr_update" ON public.lms_enrollments FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "enr_delete" ON public.lms_enrollments FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(),'admin'));

-- ============ LESSON PROGRESS ============
CREATE TABLE public.lms_lesson_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lesson_id UUID NOT NULL REFERENCES public.lms_lessons(id) ON DELETE CASCADE,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  UNIQUE (user_id, lesson_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lms_lesson_progress TO authenticated;
GRANT ALL ON public.lms_lesson_progress TO service_role;
ALTER TABLE public.lms_lesson_progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY "lp_all" ON public.lms_lesson_progress FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ QUIZ ATTEMPTS ============
CREATE TABLE public.lms_quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  quiz_id UUID NOT NULL REFERENCES public.lms_quizzes(id) ON DELETE CASCADE,
  score INTEGER NOT NULL DEFAULT 0,
  max_score INTEGER NOT NULL DEFAULT 0,
  passed BOOLEAN NOT NULL DEFAULT false,
  answers JSONB,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.lms_quiz_attempts TO authenticated;
GRANT ALL ON public.lms_quiz_attempts TO service_role;
ALTER TABLE public.lms_quiz_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qa_select" ON public.lms_quiz_attempts FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "qa_insert" ON public.lms_quiz_attempts FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- ============ CERTIFICATES ============
CREATE TABLE public.lms_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.lms_courses(id) ON DELETE CASCADE,
  verification_code TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(12),'hex'),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, course_id)
);
GRANT SELECT ON public.lms_certificates TO anon, authenticated;
GRANT INSERT ON public.lms_certificates TO authenticated;
GRANT ALL ON public.lms_certificates TO service_role;
ALTER TABLE public.lms_certificates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cert_select_public_verify" ON public.lms_certificates FOR SELECT USING (true);
CREATE POLICY "cert_insert_own" ON public.lms_certificates FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
commit;

-- ===== 20260613013001_8a8f650d-36e9-472b-a28c-afeab4aaae6d.sql =====

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_at text := COALESCE(NEW.raw_user_meta_data->>'account_type', 'enterprise');
  v_wc text := NEW.raw_user_meta_data->>'wilaya_code';
BEGIN
  INSERT INTO public.profiles (id, first_name, last_name, email, phone, wilaya_code, account_type, account_subtype, locale)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'first_name',
    NEW.raw_user_meta_data->>'last_name',
    NEW.email,
    NEW.raw_user_meta_data->>'phone',
    CASE WHEN v_wc ~ '^\d+$' THEN v_wc::int ELSE NULL END,
    v_at::account_type,
    NEW.raw_user_meta_data->>'account_subtype',
    COALESCE(NEW.raw_user_meta_data->>'locale', 'ar')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill missing profiles for existing users
INSERT INTO public.profiles (id, first_name, last_name, email, phone, wilaya_code, account_type, account_subtype, locale)
SELECT
  u.id,
  u.raw_user_meta_data->>'first_name',
  u.raw_user_meta_data->>'last_name',
  u.email,
  u.raw_user_meta_data->>'phone',
  CASE WHEN (u.raw_user_meta_data->>'wilaya_code') ~ '^\d+$' THEN (u.raw_user_meta_data->>'wilaya_code')::int ELSE NULL END,
  COALESCE(u.raw_user_meta_data->>'account_type', 'enterprise')::account_type,
  u.raw_user_meta_data->>'account_subtype',
  COALESCE(u.raw_user_meta_data->>'locale', 'ar')
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL;
commit;

-- ===== 20260615000001_tax_mvp.sql =====

ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS ai TEXT;

CREATE TABLE public.g50_declarations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_year INT NOT NULL CHECK (period_year BETWEEN 2000 AND 2100),
  period_month INT NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','validated','submitted','paid')),
  input_data JSONB NOT NULL DEFAULT '{}',
  computed_data JSONB NOT NULL DEFAULT '{}',
  total_due NUMERIC NOT NULL DEFAULT 0,
  deadline_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, period_year, period_month)
);
CREATE INDEX idx_g50_user_period ON public.g50_declarations(user_id, period_year DESC, period_month DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.g50_declarations TO authenticated;
GRANT ALL ON public.g50_declarations TO service_role;
ALTER TABLE public.g50_declarations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "g50_own" ON public.g50_declarations FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_g50_upd BEFORE UPDATE ON public.g50_declarations
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE public.tax_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  invoice_type TEXT NOT NULL DEFAULT 'sale' CHECK (invoice_type IN ('sale','purchase')),
  seller_name TEXT NOT NULL,
  seller_nif TEXT,
  seller_nis TEXT,
  seller_rc TEXT,
  seller_ai TEXT,
  seller_address TEXT,
  buyer_name TEXT NOT NULL,
  buyer_nif TEXT,
  buyer_address TEXT,
  lines JSONB NOT NULL DEFAULT '[]',
  totals JSONB NOT NULL DEFAULT '{}',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tax_invoices_user ON public.tax_invoices(user_id, invoice_date DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tax_invoices TO authenticated;
GRANT ALL ON public.tax_invoices TO service_role;
ALTER TABLE public.tax_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tax_invoices_own" ON public.tax_invoices FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_tax_invoices_upd BEFORE UPDATE ON public.tax_invoices
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE public.payroll_slips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_year INT NOT NULL CHECK (period_year BETWEEN 2000 AND 2100),
  period_month INT NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  employee_name TEXT NOT NULL,
  matricule TEXT,
  job_title TEXT,
  hire_date DATE,
  days_worked INT DEFAULT 26,
  gross_salary NUMERIC NOT NULL DEFAULT 0,
  cnas_employee NUMERIC NOT NULL DEFAULT 0,
  cnas_employer NUMERIC NOT NULL DEFAULT 0,
  irg NUMERIC NOT NULL DEFAULT 0,
  net_salary NUMERIC NOT NULL DEFAULT 0,
  employer_name TEXT,
  employer_nif TEXT,
  employer_address TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payroll_user ON public.payroll_slips(user_id, period_year DESC, period_month DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payroll_slips TO authenticated;
GRANT ALL ON public.payroll_slips TO service_role;
ALTER TABLE public.payroll_slips ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payroll_own" ON public.payroll_slips FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_payroll_upd BEFORE UPDATE ON public.payroll_slips
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE public.scf_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  class_num INT NOT NULL CHECK (class_num BETWEEN 1 AND 7),
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, code)
);
CREATE INDEX idx_scf_accounts_user ON public.scf_accounts(user_id, class_num, code);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scf_accounts TO authenticated;
GRANT ALL ON public.scf_accounts TO service_role;
ALTER TABLE public.scf_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "scf_accounts_own" ON public.scf_accounts FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.scf_journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reference TEXT,
  description TEXT NOT NULL,
  source_type TEXT,
  source_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_scf_journal_user ON public.scf_journal_entries(user_id, entry_date DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scf_journal_entries TO authenticated;
GRANT ALL ON public.scf_journal_entries TO service_role;
ALTER TABLE public.scf_journal_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "scf_journal_own" ON public.scf_journal_entries FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_scf_journal_upd BEFORE UPDATE ON public.scf_journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE public.scf_journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id UUID NOT NULL REFERENCES public.scf_journal_entries(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL,
  label TEXT,
  debit NUMERIC NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit NUMERIC NOT NULL DEFAULT 0 CHECK (credit >= 0),
  position INT NOT NULL DEFAULT 0
);
CREATE INDEX idx_scf_lines_entry ON public.scf_journal_lines(entry_id, position);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scf_journal_lines TO authenticated;
GRANT ALL ON public.scf_journal_lines TO service_role;
ALTER TABLE public.scf_journal_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "scf_lines_own" ON public.scf_journal_lines FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.scf_journal_entries e WHERE e.id = entry_id AND e.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.scf_journal_entries e WHERE e.id = entry_id AND e.user_id = auth.uid()));

CREATE TABLE public.tax_legal_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  year INT,
  content TEXT NOT NULL,
  keywords TEXT[],
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.tax_legal_documents TO anon, authenticated;
GRANT ALL ON public.tax_legal_documents TO service_role;
ALTER TABLE public.tax_legal_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tax_legal_public_read" ON public.tax_legal_documents FOR SELECT USING (is_published = true);
CREATE POLICY "tax_legal_admin" ON public.tax_legal_documents FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.opportunity_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.investment_opportunities(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  shared_with UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  permission TEXT NOT NULL DEFAULT 'view' CHECK (permission IN ('view','edit')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (opportunity_id, shared_with)
);
GRANT SELECT, INSERT, DELETE ON public.opportunity_shares TO authenticated;
GRANT ALL ON public.opportunity_shares TO service_role;
ALTER TABLE public.opportunity_shares ENABLE ROW LEVEL SECURITY;
CREATE POLICY "opp_share_owner" ON public.opportunity_shares FOR ALL TO authenticated
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "opp_share_recipient_read" ON public.opportunity_shares FOR SELECT TO authenticated
  USING (auth.uid() = shared_with);

INSERT INTO public.tax_legal_documents (title, category, year, content, keywords) VALUES
  ('TVA — Loi de finances 2024', 'TVA', 2024, 'Taux normal 19%, réduit 9%, exonéré 0%. TVA nette = collectée − déductible. G50 avant le 20.', ARRAY['tva','g50','19%']),
  ('IRG salaires — Barème 2024', 'IRG', 2024, 'CNAS salarié 9%. Abattement 40% plafonné. Barème: 0%, 20%, 30%, 35%.', ARRAY['irg','salaire','cnas']),
  ('IBS — Taux sociétés', 'IBS', 2024, '26% taux normal, 19% production. Acomptes mensuels via G50.', ARRAY['ibs','société']),
  ('TAP — Taxe activité professionnelle', 'TAP', 2024, '1,5% production, 2% services.', ARRAY['tap']),
  ('CNAS — Cotisations', 'CNAS', 2024, 'Patronale 26%, salariale 9%. DAS avant 31 janvier.', ARRAY['cnas','das']),
  ('Code de commerce — Dispositions générales', 'Juridique', NULL, 'Référence pour facturation, registre commerce, obligations comptables des commerçants.', ARRAY['commerce','rc']),
  ('SCF — Plan comptable', 'SCF', NULL, '7 classes: capitaux, passif, actif, tiers, financiers, charges, produits.', ARRAY['scf','comptabilité'])
;
commit;

-- ===== 20260615000002_lms_academic_flow.sql =====
ALTER TABLE public.lms_enrollments
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
  CHECK (status IN ('pending', 'approved', 'rejected'));

ALTER TABLE public.lms_quizzes
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'professor'
  CHECK (source IN ('professor', 'ai'));

ALTER TABLE public.lms_quizzes
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

UPDATE public.lms_enrollments SET status = 'approved' WHERE status IS NULL;

DROP POLICY IF EXISTS "enr_select" ON public.lms_enrollments;
CREATE POLICY "enr_select" ON public.lms_enrollments FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.lms_courses c
      WHERE c.id = course_id AND c.instructor_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "enr_update" ON public.lms_enrollments;
CREATE POLICY "enr_update" ON public.lms_enrollments FOR UPDATE TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.lms_courses c
      WHERE c.id = course_id AND c.instructor_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.lms_courses c
      WHERE c.id = course_id AND c.instructor_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "courses_instructor_own" ON public.lms_courses;
CREATE POLICY "courses_instructor_own" ON public.lms_courses FOR ALL TO authenticated
  USING (
    auth.uid() = instructor_id
    AND (
      public.has_role(auth.uid(), 'instructor')
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.account_subtype = 'Professor'
      )
    )
  )
  WITH CHECK (
    auth.uid() = instructor_id
    AND (
      public.has_role(auth.uid(), 'instructor')
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.account_subtype = 'Professor'
      )
    )
  );

CREATE OR REPLACE FUNCTION public.grant_instructor_role_for_professor()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.account_subtype = 'Professor' AND NEW.account_type = 'academic' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'instructor')
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_grant_instructor_on_profile ON public.profiles;
CREATE TRIGGER trg_grant_instructor_on_profile
  AFTER INSERT OR UPDATE OF account_subtype, account_type ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.grant_instructor_role_for_professor();

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'instructor'::public.app_role
FROM public.profiles
WHERE account_type = 'academic' AND account_subtype = 'Professor'
ON CONFLICT DO NOTHING;
commit;

-- ===== 20260616000001_lms_pdf_storage.sql =====
ALTER TABLE public.lms_lessons
  ADD COLUMN IF NOT EXISTS pdf_url TEXT;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('lms-lessons', 'lms-lessons', true, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "lms_lessons_upload" ON storage.objects;
CREATE POLICY "lms_lessons_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'lms-lessons');

DROP POLICY IF EXISTS "lms_lessons_update" ON storage.objects;
CREATE POLICY "lms_lessons_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'lms-lessons');

DROP POLICY IF EXISTS "lms_lessons_read" ON storage.objects;
CREATE POLICY "lms_lessons_read" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'lms-lessons');
commit;

-- ===== 20260617000001_lms_quiz_assignments.sql =====
CREATE TABLE IF NOT EXISTS public.lms_quiz_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES public.lms_quizzes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.lms_courses(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'assigned'
    CHECK (status IN ('assigned', 'in_progress', 'completed', 'expired')),
  UNIQUE (quiz_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_lms_quiz_assignments_student ON public.lms_quiz_assignments(student_id, status);
CREATE INDEX IF NOT EXISTS idx_lms_quiz_assignments_course ON public.lms_quiz_assignments(course_id);

GRANT SELECT, INSERT, UPDATE ON public.lms_quiz_assignments TO authenticated;
GRANT ALL ON public.lms_quiz_assignments TO service_role;
ALTER TABLE public.lms_quiz_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "qa_assign_select" ON public.lms_quiz_assignments;
CREATE POLICY "qa_assign_select" ON public.lms_quiz_assignments FOR SELECT TO authenticated
  USING (
    auth.uid() = student_id
    OR auth.uid() = assigned_by
    OR public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.lms_courses c
      WHERE c.id = course_id AND c.instructor_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "qa_assign_insert" ON public.lms_quiz_assignments;
CREATE POLICY "qa_assign_insert" ON public.lms_quiz_assignments FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = assigned_by
    AND EXISTS (
      SELECT 1 FROM public.lms_courses c
      WHERE c.id = course_id AND c.instructor_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "qa_assign_update" ON public.lms_quiz_assignments;
CREATE POLICY "qa_assign_update" ON public.lms_quiz_assignments FOR UPDATE TO authenticated
  USING (
    auth.uid() = student_id
    OR auth.uid() = assigned_by
    OR EXISTS (
      SELECT 1 FROM public.lms_courses c
      WHERE c.id = course_id AND c.instructor_id = auth.uid()
    )
  );
commit;

-- ===== 20260618000001_lms_exam_request_quiz_rls.sql =====
ALTER TABLE public.lms_enrollments
  ADD COLUMN IF NOT EXISTS exam_requested_at TIMESTAMPTZ;

DROP POLICY IF EXISTS "quizzes_manage" ON public.lms_quizzes;
CREATE POLICY "quizzes_manage" ON public.lms_quizzes FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'instructor')
    OR EXISTS (
      SELECT 1 FROM public.lms_courses c
      WHERE c.id = course_id AND c.instructor_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.account_subtype = 'Professor'
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'instructor')
    OR EXISTS (
      SELECT 1 FROM public.lms_courses c
      WHERE c.id = course_id AND c.instructor_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.account_subtype = 'Professor'
    )
  );

DROP POLICY IF EXISTS "qq_manage" ON public.lms_quiz_questions;
CREATE POLICY "qq_manage" ON public.lms_quiz_questions FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'instructor')
    OR EXISTS (
      SELECT 1 FROM public.lms_quizzes q
      JOIN public.lms_courses c ON c.id = q.course_id
      WHERE q.id = quiz_id AND c.instructor_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.account_subtype = 'Professor'
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'instructor')
    OR EXISTS (
      SELECT 1 FROM public.lms_quizzes q
      JOIN public.lms_courses c ON c.id = q.course_id
      WHERE q.id = quiz_id AND c.instructor_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.account_subtype = 'Professor'
    )
  );

DROP POLICY IF EXISTS "qc_manage" ON public.lms_quiz_choices;
CREATE POLICY "qc_manage" ON public.lms_quiz_choices FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'instructor')
    OR EXISTS (
      SELECT 1 FROM public.lms_quiz_questions qq
      JOIN public.lms_quizzes q ON q.id = qq.quiz_id
      JOIN public.lms_courses c ON c.id = q.course_id
      WHERE qq.id = question_id AND c.instructor_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.account_subtype = 'Professor'
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'instructor')
    OR EXISTS (
      SELECT 1 FROM public.lms_quiz_questions qq
      JOIN public.lms_quizzes q ON q.id = qq.quiz_id
      JOIN public.lms_courses c ON c.id = q.course_id
      WHERE qq.id = question_id AND c.instructor_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.account_subtype = 'Professor'
    )
  );
commit;

-- ===== 20260618000002_notify_user_rpc.sql =====
CREATE OR REPLACE FUNCTION public.notify_user(
  p_user_id UUID,
  p_title TEXT,
  p_body TEXT DEFAULT NULL,
  p_link TEXT DEFAULT NULL,
  p_type TEXT DEFAULT 'info'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  nid UUID;
BEGIN
  INSERT INTO public.notifications (user_id, title, body, link, type)
  VALUES (p_user_id, p_title, p_body, p_link, COALESCE(NULLIF(p_type, ''), 'info'))
  RETURNING id INTO nid;
  RETURN nid;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_user(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.notify_user(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.notify_user(UUID, TEXT, TEXT, TEXT, TEXT) TO service_role;
commit;

-- ===== 20260619000001_startup_services.sql =====
CREATE TABLE IF NOT EXISTS public.startup_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('readiness', 'investor', 'label1275', 'governance')),
  score INTEGER CHECK (score >= 0 AND score <= 100),
  payload JSONB NOT NULL DEFAULT '{}',
  report JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_startup_assessments_user ON public.startup_assessments(user_id, kind, created_at DESC);

CREATE TABLE IF NOT EXISTS public.startup_compliance_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'dismissed')),
  due_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_startup_compliance_user ON public.startup_compliance_alerts(user_id, status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.startup_assessments TO authenticated;
GRANT ALL ON public.startup_assessments TO service_role;
ALTER TABLE public.startup_assessments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "startup_assessments_own" ON public.startup_assessments;
CREATE POLICY "startup_assessments_own" ON public.startup_assessments FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.startup_compliance_alerts TO authenticated;
GRANT ALL ON public.startup_compliance_alerts TO service_role;
ALTER TABLE public.startup_compliance_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "startup_compliance_own" ON public.startup_compliance_alerts;
CREATE POLICY "startup_compliance_own" ON public.startup_compliance_alerts FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
commit;

-- ===== 20260620000001_cde_works.sql =====
CREATE TABLE IF NOT EXISTS public.cde_works (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  module TEXT NOT NULL CHECK (module IN ('market', 'swot', 'bmc', 'technical', 'costs', 'financial')),
  project_title TEXT NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}',
  report JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, module)
);

CREATE INDEX IF NOT EXISTS idx_cde_works_user ON public.cde_works(user_id, module);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cde_works TO authenticated;
GRANT ALL ON public.cde_works TO service_role;
ALTER TABLE public.cde_works ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cde_works_own" ON public.cde_works;
CREATE POLICY "cde_works_own" ON public.cde_works FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
commit;

-- ===== 20260621000001_startup_works.sql =====
CREATE TABLE IF NOT EXISTS public.startup_works (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  module TEXT NOT NULL CHECK (module IN ('bmc', 'financial')),
  project_title TEXT NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}',
  report JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, module)
);

CREATE INDEX IF NOT EXISTS idx_startup_works_user ON public.startup_works(user_id, module);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.startup_works TO authenticated;
GRANT ALL ON public.startup_works TO service_role;
ALTER TABLE public.startup_works ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "startup_works_own" ON public.startup_works;
CREATE POLICY "startup_works_own" ON public.startup_works FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
commit;

-- ===== 20260622000001_financial_plans.sql =====
CREATE TABLE IF NOT EXISTS public.financial_plans (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL DEFAULT '{}',
  report JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_plans TO authenticated;
GRANT ALL ON public.financial_plans TO service_role;
ALTER TABLE public.financial_plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "financial_plans_own" ON public.financial_plans;
CREATE POLICY "financial_plans_own" ON public.financial_plans FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
commit;

-- ===== 20260623000001_sme_services.sql =====
CREATE TABLE IF NOT EXISTS public.sme_compliance_obligations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'tax',
  frequency TEXT NOT NULL DEFAULT 'monthly',
  due_day INTEGER CHECK (due_day >= 1 AND due_day <= 31),
  next_due_date DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'overdue')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sme_obligations_user ON public.sme_compliance_obligations(user_id, next_due_date);

CREATE TABLE IF NOT EXISTS public.sme_control_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scores JSONB NOT NULL DEFAULT '{}',
  report JSONB NOT NULL DEFAULT '{}',
  total_score INTEGER CHECK (total_score >= 0 AND total_score <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sme_control_user ON public.sme_control_assessments(user_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sme_compliance_obligations TO authenticated;
GRANT ALL ON public.sme_compliance_obligations TO service_role;
ALTER TABLE public.sme_compliance_obligations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sme_obligations_own" ON public.sme_compliance_obligations;
CREATE POLICY "sme_obligations_own" ON public.sme_compliance_obligations FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sme_control_assessments TO authenticated;
GRANT ALL ON public.sme_control_assessments TO service_role;
ALTER TABLE public.sme_control_assessments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sme_control_own" ON public.sme_control_assessments;
CREATE POLICY "sme_control_own" ON public.sme_control_assessments FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
commit;

-- ===== 20261207120000_restrict_notify_user.sql =====
-- Security: signed-in users could call notify_user through the API
-- (/rest/v1/rpc/notify_user) and send any user a notification with any title
-- and link. Notifications are now created only by the server (service role).
REVOKE EXECUTE ON FUNCTION public.notify_user(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_user(UUID, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- Trigger function: it runs from its trigger, so nobody needs to call it directly.
REVOKE EXECUTE ON FUNCTION public.grant_instructor_role_for_professor() FROM PUBLIC, anon, authenticated;
commit;

-- ===== 20261211200000_documents_diligence_portfolio.sql =====
-- Documents vault, investor due diligence and investor portfolio.
--
-- 1. documents + document_shares: each user keeps files in a private bucket
--    (folder = their user id) and can share a file with another user, then
--    revoke it. Shared files are downloaded through a server function that
--    checks the share and returns a short-lived signed link.
-- 2. investment_opportunities gains the listing it came from and its owner,
--    so an investor can ask the startup for documents.
-- 3. dd_items: one due-diligence checklist row per opportunity and item.
-- 4. portfolio_investments + portfolio_updates: investments and their
--    periodic follow-up figures.

-- ---------------------------------------------------------------- documents

CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  category text NOT NULL DEFAULT 'other'
    CHECK (category IN ('legal', 'tax', 'social', 'financial', 'contract', 'ip', 'other')),
  file_path text NOT NULL UNIQUE,
  file_name text NOT NULL,
  mime_type text,
  size_bytes bigint CHECK (size_bytes >= 0),
  expires_on date,
  notes text CHECK (char_length(notes) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS documents_owner_idx ON public.documents (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.document_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  shared_with uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, shared_with),
  CHECK (owner_id <> shared_with)
);
CREATE INDEX IF NOT EXISTS document_shares_with_idx ON public.document_shares (shared_with);

-- Policies on documents and document_shares look at each other. These helpers
-- run without RLS (security definer) so the two policies cannot recurse.
CREATE OR REPLACE FUNCTION public.is_document_owner(_doc uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.documents WHERE id = _doc AND owner_id = auth.uid())
$$;

CREATE OR REPLACE FUNCTION public.is_document_shared_with_me(_doc uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.document_shares WHERE document_id = _doc AND shared_with = auth.uid()
  )
$$;

REVOKE ALL ON FUNCTION public.is_document_owner(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_document_shared_with_me(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_document_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_document_shared_with_me(uuid) TO authenticated;

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "documents owner manages" ON public.documents;
CREATE POLICY "documents owner manages" ON public.documents
  FOR ALL TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "documents readable when shared" ON public.documents;
CREATE POLICY "documents readable when shared" ON public.documents
  FOR SELECT TO authenticated
  USING (public.is_document_shared_with_me(id));

DROP POLICY IF EXISTS "shares owner manages" ON public.document_shares;
CREATE POLICY "shares owner manages" ON public.document_shares
  FOR ALL TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid() AND public.is_document_owner(document_id));

DROP POLICY IF EXISTS "shares visible to recipient" ON public.document_shares;
CREATE POLICY "shares visible to recipient" ON public.document_shares
  FOR SELECT TO authenticated
  USING (shared_with = auth.uid());

DROP TRIGGER IF EXISTS documents_updated_at ON public.documents;
CREATE TRIGGER documents_updated_at BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Private bucket: 10 MB per file; PDF, images, Word and Excel.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents', 'documents', false, 10485760,
  ARRAY[
    'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Each user reads and writes only inside the folder named after their id.
DROP POLICY IF EXISTS "documents own folder read" ON storage.objects;
CREATE POLICY "documents own folder read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "documents own folder insert" ON storage.objects;
CREATE POLICY "documents own folder insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "documents own folder delete" ON storage.objects;
CREATE POLICY "documents own folder delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ------------------------------------------------------- opportunity source

ALTER TABLE public.investment_opportunities
  ADD COLUMN IF NOT EXISTS listing_id uuid REFERENCES public.company_listings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS listing_owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- ---------------------------------------------------------- due diligence

CREATE TABLE IF NOT EXISTS public.dd_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  investor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  opportunity_id uuid NOT NULL REFERENCES public.investment_opportunities(id) ON DELETE CASCADE,
  item_key text NOT NULL CHECK (char_length(item_key) BETWEEN 1 AND 60),
  status text NOT NULL DEFAULT 'todo'
    CHECK (status IN ('todo', 'requested', 'received', 'verified', 'issue', 'na')),
  note text CHECK (char_length(note) <= 2000),
  requested_from uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  requested_at timestamptz,
  document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (opportunity_id, item_key)
);
CREATE INDEX IF NOT EXISTS dd_items_requested_from_idx ON public.dd_items (requested_from)
  WHERE requested_from IS NOT NULL;

ALTER TABLE public.dd_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dd investor manages" ON public.dd_items;
CREATE POLICY "dd investor manages" ON public.dd_items
  FOR ALL TO authenticated
  USING (investor_id = auth.uid())
  WITH CHECK (
    investor_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.investment_opportunities o
      WHERE o.id = opportunity_id AND o.user_id = auth.uid()
    )
  );

-- The startup sees what was asked of it; it answers through a server function.
DROP POLICY IF EXISTS "dd visible to requested company" ON public.dd_items;
CREATE POLICY "dd visible to requested company" ON public.dd_items
  FOR SELECT TO authenticated
  USING (requested_from = auth.uid());

DROP TRIGGER IF EXISTS dd_items_updated_at ON public.dd_items;
CREATE TRIGGER dd_items_updated_at BEFORE UPDATE ON public.dd_items
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- -------------------------------------------------------------- portfolio

CREATE TABLE IF NOT EXISTS public.portfolio_investments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  investor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  opportunity_id uuid REFERENCES public.investment_opportunities(id) ON DELETE SET NULL,
  company_name text NOT NULL CHECK (char_length(company_name) BETWEEN 1 AND 200),
  sector text,
  invested_on date NOT NULL,
  amount_dzd numeric NOT NULL CHECK (amount_dzd > 0),
  equity_pct numeric CHECK (equity_pct > 0 AND equity_pct <= 100),
  entry_valuation_dzd numeric CHECK (entry_valuation_dzd >= 0),
  current_valuation_dzd numeric CHECK (current_valuation_dzd >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'exited', 'written_off')),
  exit_amount_dzd numeric CHECK (exit_amount_dzd >= 0),
  notes text CHECK (char_length(notes) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS portfolio_investments_investor_idx
  ON public.portfolio_investments (investor_id, invested_on DESC);

CREATE TABLE IF NOT EXISTS public.portfolio_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  investment_id uuid NOT NULL REFERENCES public.portfolio_investments(id) ON DELETE CASCADE,
  investor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_end date NOT NULL,
  revenue_dzd numeric,
  ebitda_dzd numeric,
  cash_dzd numeric,
  employees integer CHECK (employees >= 0),
  health text NOT NULL DEFAULT 'green' CHECK (health IN ('green', 'amber', 'red')),
  note text CHECK (char_length(note) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (investment_id, period_end)
);

ALTER TABLE public.portfolio_investments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "portfolio investor manages" ON public.portfolio_investments;
CREATE POLICY "portfolio investor manages" ON public.portfolio_investments
  FOR ALL TO authenticated
  USING (investor_id = auth.uid()) WITH CHECK (investor_id = auth.uid());

DROP POLICY IF EXISTS "portfolio updates investor manages" ON public.portfolio_updates;
CREATE POLICY "portfolio updates investor manages" ON public.portfolio_updates
  FOR ALL TO authenticated
  USING (investor_id = auth.uid())
  WITH CHECK (
    investor_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.portfolio_investments p
      WHERE p.id = investment_id AND p.investor_id = auth.uid()
    )
  );

DROP TRIGGER IF EXISTS portfolio_investments_updated_at ON public.portfolio_investments;
CREATE TRIGGER portfolio_investments_updated_at BEFORE UPDATE ON public.portfolio_investments
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- This project does not grant new tables automatically, so access is spelled out.
-- Row-level security above decides which rows each signed-in user reaches; the
-- server's service role (admin panel, document links, demo accounts) needs
-- table rights too.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.documents, public.document_shares, public.dd_items,
  public.portfolio_investments, public.portfolio_updates
TO authenticated, service_role;
commit;

-- ===== 20261212090000_tap_abolished_tls.sql =====
-- TAP (taxe sur l'activité professionnelle) was abolished for all taxpayers from
-- 1 January 2024 (Loi de finances 2024, art. 14). Replace the legal-library entry
-- with the taxe locale de solidarité (LF 2024, art. 15), which only applies to
-- pipeline transport of hydrocarbons and mining activities.
UPDATE public.tax_legal_documents
SET title = 'TAP supprimée — Taxe locale de solidarité',
    category = 'TLS',
    content = 'TAP supprimée pour tous les contribuables depuis le 1er janvier 2024 (LF 2024, art. 14). Taxe locale de solidarité (LF 2024, art. 15) : 3% transport par canalisation des hydrocarbures, 1,5% activités minières, sur le CA HT.',
    keywords = ARRAY['tap','tls','taxe locale de solidarité','mines','canalisation']
WHERE category = 'TAP';
commit;

-- ===== 20261212110000_irg_bareme_ibs_rates.sql =====
-- Legal library: current IRG salary barème (CIDTA art. 104, in force since
-- January 2022, unchanged by LF 2026) and the three IBS rates (CIDTA art. 150).
UPDATE public.tax_legal_documents
SET title = 'IRG salaires — Barème (art. 104 CIDTA)',
    year = 2026,
    content = 'Revenu imposable = brut − CNAS salarié 9%. Barème annuel : 0% jusqu''à 240 000 DA, 23% jusqu''à 480 000, 27% jusqu''à 960 000, 30% jusqu''à 1 920 000, 33% jusqu''à 3 840 000, 35% au-delà (mensuel : ÷ 12). Abattement 40% sur l''IRG, entre 1 000 et 1 500 DA/mois. Exonération jusqu''à 30 000 DA imposables/mois ; de 30 001 à 35 000 DA : IRG × 137/51 − 27 925/8.',
    keywords = ARRAY['irg','salaire','cnas','barème','abattement']
WHERE category = 'IRG';

UPDATE public.tax_legal_documents
SET year = 2026,
    content = '19% production de biens ; 23% BTPH (bâtiment, travaux publics, hydraulique), tourisme et thermalisme (hors agences de voyages) ; 26% autres activités. Acomptes mensuels via G50.',
    keywords = ARRAY['ibs','société','19%','23%','26%']
WHERE category = 'IBS';
commit;

-- ===== 20261212190000_lms_lessons_own_folder.sql =====
-- lms-lessons: a signed-in user could upload into, or overwrite, any path of the
-- bucket (including other teachers' lesson PDFs). Restrict writes to the user's
-- own folder "<auth.uid()>/…" — the path the teaching page already uses — and let
-- teachers delete their own files. Public read is unchanged (lessons are public).
ALTER POLICY "lms_lessons_upload" ON storage.objects
  TO authenticated
  WITH CHECK (
    bucket_id = 'lms-lessons'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  );

ALTER POLICY "lms_lessons_update" ON storage.objects
  TO authenticated
  USING (
    bucket_id = 'lms-lessons'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'lms-lessons'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  );

CREATE POLICY "lms_lessons_delete_own" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'lms-lessons'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  );
commit;

-- ===== 20261213120000_terms_consent.sql =====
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
commit;

-- ===== 20261213140000_client_access.sql =====
-- Accountant delegation: a company invites its accountant by email; once the
-- accountant accepts, they work on the company's tax and accounting records
-- (G50, invoices, payroll, SCF) under the company's own user_id. They prepare,
-- the company approves, and every change is logged with who made it.

-- 1. Who may work on whose records ------------------------------------------
CREATE TABLE IF NOT EXISTS public.client_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enterprise_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  professional_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  invite_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'declined', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  UNIQUE (enterprise_id, invite_email)
);
CREATE INDEX IF NOT EXISTS idx_client_access_professional ON public.client_access(professional_id);
CREATE INDEX IF NOT EXISTS idx_client_access_email ON public.client_access(lower(invite_email));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_access TO authenticated;
GRANT ALL ON public.client_access TO service_role;
ALTER TABLE public.client_access ENABLE ROW LEVEL SECURITY;

-- The company manages the accesses it grants.
CREATE POLICY "client_access_enterprise" ON public.client_access FOR ALL TO authenticated
  USING (auth.uid() = enterprise_id) WITH CHECK (auth.uid() = enterprise_id);
-- The accountant sees the accesses granted to them (accepting goes through the server).
CREATE POLICY "client_access_professional_read" ON public.client_access FOR SELECT TO authenticated
  USING (professional_id = auth.uid() OR lower(invite_email) = lower(auth.jwt() ->> 'email'));

-- True when the signed-in user is an active accountant of this company.
CREATE OR REPLACE FUNCTION public.has_client_access(_owner UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.client_access
    WHERE enterprise_id = _owner AND professional_id = auth.uid() AND status = 'active'
  );
$$;
REVOKE EXECUTE ON FUNCTION public.has_client_access(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_client_access(UUID) TO authenticated, service_role;

-- 2. Delegated access to the company's records -------------------------------
CREATE POLICY "g50_delegated" ON public.g50_declarations FOR ALL TO authenticated
  USING (public.has_client_access(user_id)) WITH CHECK (public.has_client_access(user_id));
CREATE POLICY "tax_invoices_delegated" ON public.tax_invoices FOR ALL TO authenticated
  USING (public.has_client_access(user_id)) WITH CHECK (public.has_client_access(user_id));
CREATE POLICY "payroll_delegated" ON public.payroll_slips FOR ALL TO authenticated
  USING (public.has_client_access(user_id)) WITH CHECK (public.has_client_access(user_id));
CREATE POLICY "scf_accounts_delegated" ON public.scf_accounts FOR ALL TO authenticated
  USING (public.has_client_access(user_id)) WITH CHECK (public.has_client_access(user_id));
CREATE POLICY "scf_journal_delegated" ON public.scf_journal_entries FOR ALL TO authenticated
  USING (public.has_client_access(user_id)) WITH CHECK (public.has_client_access(user_id));
CREATE POLICY "scf_lines_delegated" ON public.scf_journal_lines FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.scf_journal_entries e WHERE e.id = entry_id AND public.has_client_access(e.user_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.scf_journal_entries e WHERE e.id = entry_id AND public.has_client_access(e.user_id)));
CREATE POLICY "companies_delegated_read" ON public.companies FOR SELECT TO authenticated
  USING (public.has_client_access(user_id));

-- 3. Prepare / approve on G50 -----------------------------------------------
ALTER TABLE public.g50_declarations
  ADD COLUMN IF NOT EXISTS prepared_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'none'
    CHECK (approval_status IN ('none', 'requested', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS approval_note TEXT;

-- An accountant prepares drafts and asks for approval; only the company
-- validates or approves. Editing an approved declaration sends it back to draft.
CREATE OR REPLACE FUNCTION public.g50_delegate_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() = NEW.user_id THEN
    RETURN NEW;
  END IF;
  NEW.prepared_by := auth.uid();
  IF NEW.approval_status IN ('approved', 'rejected')
     AND (TG_OP = 'INSERT' OR NEW.approval_status IS DISTINCT FROM OLD.approval_status) THEN
    RAISE EXCEPTION 'Only the company can approve or reject a declaration';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.approval_status = 'approved' AND NEW.approval_status = 'approved' THEN
    NEW.approval_status := 'none';
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
  END IF;
  NEW.status := 'draft';
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_g50_delegate_guard BEFORE INSERT OR UPDATE ON public.g50_declarations
  FOR EACH ROW EXECUTE FUNCTION public.g50_delegate_guard();

-- 4. Who changed what ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  entity TEXT NOT NULL,
  entity_id UUID,
  action TEXT NOT NULL CHECK (action IN ('insert', 'update', 'delete', 'request', 'approve', 'reject')),
  summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_activity_owner ON public.activity_log(owner_id, created_at DESC);
GRANT SELECT ON public.activity_log TO authenticated;
GRANT ALL ON public.activity_log TO service_role;
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "activity_owner_or_accountant" ON public.activity_log FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.has_client_access(owner_id));

CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r JSONB := to_jsonb(COALESCE(NEW, OLD));
  v_action TEXT := lower(TG_OP);
  v_summary TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  v_summary := CASE TG_TABLE_NAME
    WHEN 'g50_declarations' THEN 'G50 ' || (r ->> 'period_year') || '-' || lpad(r ->> 'period_month', 2, '0')
    WHEN 'tax_invoices' THEN coalesce(r ->> 'invoice_number', '') || ' ' ||
      coalesce(CASE r ->> 'invoice_type' WHEN 'sale' THEN r ->> 'buyer_name' ELSE r ->> 'seller_name' END, '')
    WHEN 'payroll_slips' THEN coalesce(r ->> 'employee_name', '') || ' ' || (r ->> 'period_year') || '-' || lpad(r ->> 'period_month', 2, '0')
    WHEN 'scf_journal_entries' THEN coalesce(r ->> 'description', '')
    ELSE NULL
  END;
  -- Fields are read through JSON: this function serves several tables.
  IF TG_TABLE_NAME = 'g50_declarations' AND TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) ->> 'approval_status') IS DISTINCT FROM (to_jsonb(OLD) ->> 'approval_status') THEN
      v_action := CASE to_jsonb(NEW) ->> 'approval_status'
        WHEN 'requested' THEN 'request'
        WHEN 'approved' THEN 'approve'
        WHEN 'rejected' THEN 'reject'
        ELSE v_action
      END;
    END IF;
  END IF;
  INSERT INTO public.activity_log (owner_id, actor_id, entity, entity_id, action, summary)
  VALUES ((r ->> 'user_id')::uuid, auth.uid(), TG_TABLE_NAME, (r ->> 'id')::uuid, v_action, trim(v_summary));
  RETURN COALESCE(NEW, OLD);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.log_activity() FROM PUBLIC, anon;
CREATE TRIGGER trg_g50_activity AFTER INSERT OR UPDATE OR DELETE ON public.g50_declarations
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();
CREATE TRIGGER trg_tax_invoices_activity AFTER INSERT OR UPDATE OR DELETE ON public.tax_invoices
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();
CREATE TRIGGER trg_payroll_activity AFTER INSERT OR UPDATE OR DELETE ON public.payroll_slips
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();
CREATE TRIGGER trg_scf_journal_activity AFTER INSERT OR UPDATE OR DELETE ON public.scf_journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();
commit;

-- ===== 20261213160000_single_source.sql =====
-- Phase 2b: one source of data. Invoices, payslips and validated G50 declarations
-- write their own journal entries, keyed by their source so a change replaces them.

-- What an invoice is about (decides its SCF revenue / purchase account).
ALTER TABLE public.tax_invoices
  ADD COLUMN IF NOT EXISTS nature TEXT NOT NULL DEFAULT 'goods'
    CHECK (nature IN ('goods', 'products', 'services'));

-- Key of the source of an automatic entry: invoice id, or YYYY-MM for payroll and G50.
ALTER TABLE public.scf_journal_entries ADD COLUMN IF NOT EXISTS source_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_scf_journal_source
  ON public.scf_journal_entries(user_id, source_type, source_key)
  WHERE source_key IS NOT NULL;

-- Replaces the automatic entry of one source in a single transaction. Runs with the
-- caller's rights, so the row rules decide who may write (owner or active accountant).
-- An empty p_lines only removes the entry.
CREATE OR REPLACE FUNCTION public.replace_source_entry(
  p_owner UUID,
  p_source_type TEXT,
  p_source_key TEXT,
  p_source_id UUID,
  p_entry JSONB,
  p_lines JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_debit NUMERIC;
  v_credit NUMERIC;
BEGIN
  IF p_source_type NOT IN ('invoice', 'payroll', 'g50') OR coalesce(p_source_key, '') = '' THEN
    RAISE EXCEPTION 'Invalid entry source';
  END IF;

  DELETE FROM public.scf_journal_entries
  WHERE user_id = p_owner AND source_type = p_source_type AND source_key = p_source_key;

  IF p_lines IS NULL OR jsonb_array_length(p_lines) = 0 THEN
    RETURN NULL;
  END IF;

  SELECT coalesce(sum((l ->> 'debit')::numeric), 0), coalesce(sum((l ->> 'credit')::numeric), 0)
  INTO v_debit, v_credit
  FROM jsonb_array_elements(p_lines) AS l;
  IF abs(v_debit - v_credit) > 0.01 THEN
    RAISE EXCEPTION 'Unbalanced entry: debit % / credit %', v_debit, v_credit;
  END IF;

  INSERT INTO public.scf_journal_entries
    (user_id, entry_date, reference, description, source_type, source_id, source_key)
  VALUES (
    p_owner,
    (p_entry ->> 'entry_date')::date,
    p_entry ->> 'reference',
    coalesce(p_entry ->> 'description', ''),
    p_source_type,
    p_source_id,
    p_source_key
  )
  RETURNING id INTO v_id;

  INSERT INTO public.scf_journal_lines (entry_id, account_code, label, debit, credit, position)
  SELECT v_id, l.value ->> 'account_code', l.value ->> 'label',
         (l.value ->> 'debit')::numeric, (l.value ->> 'credit')::numeric, (l.ordinality - 1)::int
  FROM jsonb_array_elements(p_lines) WITH ORDINALITY AS l;

  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.replace_source_entry(UUID, TEXT, TEXT, UUID, JSONB, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_source_entry(UUID, TEXT, TEXT, UUID, JSONB, JSONB) TO authenticated, service_role;

-- Accounts the platform now writes to, added to every chart that already exists.
-- Old accounts and old manual entries are left as they are.
INSERT INTO public.scf_accounts (user_id, code, label, class_num, is_system)
SELECT u.user_id, a.code, a.label, a.class_num, true
FROM (SELECT DISTINCT user_id FROM public.scf_accounts) u
CROSS JOIN (VALUES
  ('380', 'Achats de marchandises', 3),
  ('381', 'Achats de matières premières', 3),
  ('442', 'État, impôts et taxes recouvrables sur des tiers (IRG)', 4),
  ('4456', 'TVA récupérable', 4),
  ('4457', 'TVA collectée', 4),
  ('44551', 'TVA à décaisser', 4),
  ('44567', 'Crédit de TVA à reporter', 4),
  ('53', 'Caisse', 5),
  ('604', 'Achats d''études et de prestations de services', 6),
  ('631', 'Rémunérations du personnel', 6),
  ('635', 'Cotisations aux organismes sociaux', 6),
  ('700', 'Ventes de marchandises', 7),
  ('706', 'Prestations de services', 7)
) AS a(code, label, class_num)
ON CONFLICT (user_id, code) DO NOTHING;

-- The change log skips automatic entries: their source is logged already.
CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r JSONB := to_jsonb(COALESCE(NEW, OLD));
  v_action TEXT := lower(TG_OP);
  v_summary TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  -- Automatic entries follow their invoice, payslip or G50, which is logged already.
  IF TG_TABLE_NAME = 'scf_journal_entries' AND (r ->> 'source_key') IS NOT NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  v_summary := CASE TG_TABLE_NAME
    WHEN 'g50_declarations' THEN 'G50 ' || (r ->> 'period_year') || '-' || lpad(r ->> 'period_month', 2, '0')
    WHEN 'tax_invoices' THEN coalesce(r ->> 'invoice_number', '') || ' ' ||
      coalesce(CASE r ->> 'invoice_type' WHEN 'sale' THEN r ->> 'buyer_name' ELSE r ->> 'seller_name' END, '')
    WHEN 'payroll_slips' THEN coalesce(r ->> 'employee_name', '') || ' ' || (r ->> 'period_year') || '-' || lpad(r ->> 'period_month', 2, '0')
    WHEN 'scf_journal_entries' THEN coalesce(r ->> 'description', '')
    ELSE NULL
  END;
  -- Fields are read through JSON: this function serves several tables.
  IF TG_TABLE_NAME = 'g50_declarations' AND TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) ->> 'approval_status') IS DISTINCT FROM (to_jsonb(OLD) ->> 'approval_status') THEN
      v_action := CASE to_jsonb(NEW) ->> 'approval_status'
        WHEN 'requested' THEN 'request'
        WHEN 'approved' THEN 'approve'
        WHEN 'rejected' THEN 'reject'
        ELSE v_action
      END;
    END IF;
  END IF;
  INSERT INTO public.activity_log (owner_id, actor_id, entity, entity_id, action, summary)
  VALUES ((r ->> 'user_id')::uuid, auth.uid(), TG_TABLE_NAME, (r ->> 'id')::uuid, v_action, trim(v_summary));
  RETURN COALESCE(NEW, OLD);
END;
$$;
commit;

-- ===== 20261223200000_community_rooms.sql =====
-- AuditNova community (announcements, posts, replies, polls) and work rooms
-- (chat, decisions, minutes) that can be opened on one month of a company's G50.
-- Only adds tables and functions; no existing row is changed.

-- 1. Announcements in the platform's name -----------------------------------
CREATE TABLE IF NOT EXISTS public.community_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tag TEXT NOT NULL CHECK (tag IN ('new', 'exclusive', 'update')),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  body TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 2000),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_community_announcements_date
  ON public.community_announcements(created_at DESC);
REVOKE ALL ON public.community_announcements FROM anon, authenticated;
GRANT SELECT ON public.community_announcements TO authenticated;
GRANT ALL ON public.community_announcements TO service_role;
ALTER TABLE public.community_announcements ENABLE ROW LEVEL SECURITY;
-- Written by the server for administrators only.
CREATE POLICY "announcements_read" ON public.community_announcements FOR SELECT TO authenticated
  USING (true);

-- 2. Posts --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.community_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('news', 'question', 'opportunity', 'poll')),
  body TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  poll_options TEXT[],
  -- Account type of the author, copied by the database for the page's filters.
  author_type TEXT NOT NULL DEFAULT 'enterprise',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((kind = 'poll') = (poll_options IS NOT NULL)),
  CHECK (poll_options IS NULL OR cardinality(poll_options) BETWEEN 2 AND 4)
);
CREATE INDEX IF NOT EXISTS idx_community_posts_date ON public.community_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_posts_author ON public.community_posts(author_id, created_at DESC);
REVOKE ALL ON public.community_posts FROM anon, authenticated;
-- Only these columns come from the browser: the id and the date are the database's.
GRANT SELECT, DELETE ON public.community_posts TO authenticated;
GRANT INSERT (author_id, kind, body, poll_options) ON public.community_posts TO authenticated;
GRANT ALL ON public.community_posts TO service_role;
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "posts_read" ON public.community_posts FOR SELECT TO authenticated USING (true);
CREATE POLICY "posts_write_own" ON public.community_posts FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid());
CREATE POLICY "posts_delete_own_or_admin" ON public.community_posts FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.community_post_author_type()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.author_type := coalesce(
    (SELECT account_type::text FROM public.profiles WHERE id = NEW.author_id), 'enterprise');
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.community_post_author_type() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_community_posts_author_type BEFORE INSERT ON public.community_posts
  FOR EACH ROW EXECUTE FUNCTION public.community_post_author_type();

CREATE TABLE IF NOT EXISTS public.community_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_community_replies_post ON public.community_replies(post_id, created_at);
CREATE INDEX IF NOT EXISTS idx_community_replies_author ON public.community_replies(author_id, created_at DESC);
REVOKE ALL ON public.community_replies FROM anon, authenticated;
GRANT SELECT, DELETE ON public.community_replies TO authenticated;
GRANT INSERT (post_id, author_id, body) ON public.community_replies TO authenticated;
GRANT ALL ON public.community_replies TO service_role;
ALTER TABLE public.community_replies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "replies_read" ON public.community_replies FOR SELECT TO authenticated USING (true);
CREATE POLICY "replies_write_own" ON public.community_replies FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid());
CREATE POLICY "replies_delete_own_or_admin" ON public.community_replies FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.community_likes (
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_community_likes_user ON public.community_likes(user_id);
REVOKE ALL ON public.community_likes FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.community_likes TO authenticated;
GRANT ALL ON public.community_likes TO service_role;
ALTER TABLE public.community_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "likes_own" ON public.community_likes FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- A vote is readable only by its author; everyone sees the counts (community_stats).
CREATE TABLE IF NOT EXISTS public.community_votes (
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  option_index SMALLINT NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_community_votes_user ON public.community_votes(user_id);
REVOKE ALL ON public.community_votes FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_votes TO authenticated;
GRANT ALL ON public.community_votes TO service_role;
ALTER TABLE public.community_votes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "votes_own" ON public.community_votes FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.community_posts p
      WHERE p.id = post_id AND p.poll_options IS NOT NULL
        AND option_index BETWEEN 0 AND cardinality(p.poll_options) - 1
    )
  );

CREATE TABLE IF NOT EXISTS public.community_reports (
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_community_reports_user ON public.community_reports(user_id);
REVOKE ALL ON public.community_reports FROM anon, authenticated;
GRANT SELECT ON public.community_reports TO authenticated;
GRANT INSERT (post_id, user_id) ON public.community_reports TO authenticated;
GRANT ALL ON public.community_reports TO service_role;
ALTER TABLE public.community_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "reports_read_own_or_admin" ON public.community_reports FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "reports_write_own" ON public.community_reports FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Counts only, never who liked or voted.
CREATE OR REPLACE FUNCTION public.community_stats(_posts UUID[])
RETURNS TABLE (post_id UUID, likes INT, replies INT, votes INT[])
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id,
         (SELECT count(*)::int FROM public.community_likes l WHERE l.post_id = p.id),
         (SELECT count(*)::int FROM public.community_replies r WHERE r.post_id = p.id),
         CASE WHEN p.poll_options IS NULL THEN NULL ELSE ARRAY(
           SELECT (SELECT count(*)::int FROM public.community_votes v
                   WHERE v.post_id = p.id AND v.option_index = i)
           FROM generate_series(0, cardinality(p.poll_options) - 1) AS i ORDER BY i
         ) END
  FROM public.community_posts p
  WHERE p.id = ANY(_posts);
$$;
REVOKE EXECUTE ON FUNCTION public.community_stats(UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.community_stats(UUID[]) TO authenticated, service_role;

-- One account cannot flood the page: 20 posts and 100 replies in 24 hours.
CREATE OR REPLACE FUNCTION public.community_daily_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT;
BEGIN
  EXECUTE format(
    'SELECT count(*) FROM public.%I WHERE author_id = $1 AND created_at > now() - interval ''24 hours''',
    TG_TABLE_NAME
  ) INTO v_count USING NEW.author_id;
  IF v_count >= TG_ARGV[0]::int THEN
    RAISE EXCEPTION 'community_daily_limit';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.community_daily_limit() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_community_posts_limit BEFORE INSERT ON public.community_posts
  FOR EACH ROW EXECUTE FUNCTION public.community_daily_limit('20');
CREATE TRIGGER trg_community_replies_limit BEFORE INSERT ON public.community_replies
  FOR EACH ROW EXECUTE FUNCTION public.community_daily_limit('100');

-- 3. Rooms ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 120),
  kind TEXT NOT NULL DEFAULT 'meeting' CHECK (kind IN ('office', 'meeting')),
  -- The company whose G50 of one month is on the table (or nothing).
  file_owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  period_year INT CHECK (period_year BETWEEN 2000 AND 2100),
  period_month INT CHECK (period_month BETWEEN 1 AND 12),
  starts_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opening_total NUMERIC,
  minutes JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ,
  closed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  CHECK (
    (file_owner_id IS NULL AND period_year IS NULL AND period_month IS NULL)
    OR (file_owner_id IS NOT NULL AND period_year IS NOT NULL AND period_month IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_rooms_file_owner ON public.rooms(file_owner_id);
CREATE INDEX IF NOT EXISTS idx_rooms_created_by ON public.rooms(created_by);

CREATE TABLE IF NOT EXISTS public.room_members (
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('host', 'member')),
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'joined', 'declined')),
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  invited_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ,
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_room_members_user ON public.room_members(user_id);

CREATE TABLE IF NOT EXISTS public.room_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- 'event' lines (invoice added, G50 sent…) are written by the server only.
  kind TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'event')),
  body TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_room_messages_room ON public.room_messages(room_id, created_at);

CREATE TABLE IF NOT EXISTS public.room_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 500),
  assignee_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  due_date DATE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  done_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_room_decisions_room ON public.room_decisions(room_id, created_at);
CREATE INDEX IF NOT EXISTS idx_room_decisions_assignee ON public.room_decisions(assignee_id);

-- May this person see the room? On a company's file: the company, its active
-- accountant, or someone the company itself invited.
CREATE OR REPLACE FUNCTION public.room_allows(_room UUID, _user UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.room_members m
    JOIN public.rooms r ON r.id = m.room_id
    WHERE m.room_id = _room AND m.user_id = _user AND m.status <> 'declined'
      AND (
        r.file_owner_id IS NULL
        OR r.file_owner_id = _user
        OR m.invited_by = r.file_owner_id
        OR EXISTS (
          SELECT 1 FROM public.client_access c
          WHERE c.enterprise_id = r.file_owner_id AND c.professional_id = _user
            AND c.status = 'active'
        )
      )
  );
$$;
REVOKE EXECUTE ON FUNCTION public.room_allows(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.room_allows(UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.is_room_member(_room UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.room_allows(_room, auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.is_room_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_room_member(UUID) TO authenticated, service_role;

-- May the signed-in person write in the room: joined, and the room is open.
CREATE OR REPLACE FUNCTION public.can_write_room(_room UUID, _assignee UUID DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.room_allows(_room, auth.uid())
    AND EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = _room AND r.status = 'open')
    AND EXISTS (SELECT 1 FROM public.room_members m
                WHERE m.room_id = _room AND m.user_id = auth.uid() AND m.status = 'joined')
    AND (_assignee IS NULL OR public.room_allows(_room, _assignee));
$$;
REVOKE EXECUTE ON FUNCTION public.can_write_room(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_write_room(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON public.rooms, public.room_members, public.room_messages, public.room_decisions
  FROM anon, authenticated;
GRANT ALL ON public.rooms, public.room_members, public.room_messages, public.room_decisions
  TO service_role;
-- Rooms and invitations are written by the server after its checks.
GRANT SELECT ON public.rooms, public.room_members, public.room_messages, public.room_decisions
  TO authenticated;
GRANT UPDATE (status, last_seen_at) ON public.room_members TO authenticated;
GRANT INSERT (room_id, author_id, body) ON public.room_messages TO authenticated;
GRANT INSERT (room_id, body, assignee_id, due_date, created_by) ON public.room_decisions TO authenticated;
GRANT UPDATE (done_at) ON public.room_decisions TO authenticated;
GRANT DELETE ON public.room_decisions TO authenticated;

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_decisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rooms_read" ON public.rooms FOR SELECT TO authenticated
  USING (public.is_room_member(id));
CREATE POLICY "room_members_read" ON public.room_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_room_member(room_id));
-- Joining, declining and presence: my own row.
CREATE POLICY "room_members_own" ON public.room_members FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "room_messages_read" ON public.room_messages FOR SELECT TO authenticated
  USING (public.is_room_member(room_id));
CREATE POLICY "room_messages_write" ON public.room_messages FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND kind = 'text' AND public.can_write_room(room_id));
CREATE POLICY "room_decisions_read" ON public.room_decisions FOR SELECT TO authenticated
  USING (public.is_room_member(room_id));
CREATE POLICY "room_decisions_write" ON public.room_decisions FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.can_write_room(room_id, assignee_id));
-- A task is ticked by the person in charge or by whoever wrote it, also after closing.
CREATE POLICY "room_decisions_tick" ON public.room_decisions FOR UPDATE TO authenticated
  USING (public.is_room_member(room_id) AND (assignee_id = auth.uid() OR created_by = auth.uid()))
  WITH CHECK (public.is_room_member(room_id) AND (assignee_id = auth.uid() OR created_by = auth.uid()));
CREATE POLICY "room_decisions_remove" ON public.room_decisions FOR DELETE TO authenticated
  USING (created_by = auth.uid() AND public.can_write_room(room_id));

-- An office seats 3, a meeting 8 (people who declined do not count).
CREATE OR REPLACE FUNCTION public.room_seat_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kind TEXT;
  v_count INT;
BEGIN
  IF NEW.status = 'declined' OR (TG_OP = 'UPDATE' AND OLD.status <> 'declined') THEN
    RETURN NEW;
  END IF;
  SELECT kind INTO v_kind FROM public.rooms WHERE id = NEW.room_id FOR UPDATE;
  SELECT count(*) INTO v_count FROM public.room_members
  WHERE room_id = NEW.room_id AND status <> 'declined' AND user_id <> NEW.user_id;
  IF v_count >= (CASE v_kind WHEN 'office' THEN 3 ELSE 8 END) THEN
    RAISE EXCEPTION 'room_full';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.room_seat_limit() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_room_seat_limit BEFORE INSERT OR UPDATE OF status ON public.room_members
  FOR EACH ROW EXECUTE FUNCTION public.room_seat_limit();

-- When a company withdraws an accountant's access, they also leave its rooms.
CREATE OR REPLACE FUNCTION public.leave_rooms_on_revoke()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.professional_id IS NOT NULL AND OLD.status = 'active'
     AND (TG_OP = 'DELETE' OR NEW.status <> 'active') THEN
    DELETE FROM public.room_members m USING public.rooms r
    WHERE r.id = m.room_id AND r.file_owner_id = OLD.enterprise_id
      AND m.user_id = OLD.professional_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.leave_rooms_on_revoke() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_leave_rooms_on_revoke AFTER UPDATE OR DELETE ON public.client_access
  FOR EACH ROW EXECUTE FUNCTION public.leave_rooms_on_revoke();

-- A room and its first members, in one transaction. Called by the server only.
CREATE OR REPLACE FUNCTION public.create_room(p_room JSONB, p_invitees UUID[])
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_host UUID := (p_room ->> 'created_by')::uuid;
BEGIN
  INSERT INTO public.rooms
    (created_by, title, kind, file_owner_id, period_year, period_month, starts_at, opening_total)
  VALUES (
    v_host, p_room ->> 'title', p_room ->> 'kind', (p_room ->> 'file_owner_id')::uuid,
    (p_room ->> 'period_year')::int, (p_room ->> 'period_month')::int,
    (p_room ->> 'starts_at')::timestamptz, (p_room ->> 'opening_total')::numeric
  )
  RETURNING id INTO v_id;
  INSERT INTO public.room_members (room_id, user_id, role, status)
  VALUES (v_id, v_host, 'host', 'joined');
  INSERT INTO public.room_members (room_id, user_id, invited_by)
  SELECT v_id, u, v_host FROM (SELECT DISTINCT unnest(p_invitees) AS u) x WHERE u <> v_host;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_room(JSONB, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_room(JSONB, UUID[]) TO service_role;

-- Presence (room_members) is polled: publishing it would wake every member at each heartbeat.
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_messages, public.room_decisions, public.rooms;
commit;

-- ===== 20261224210000_room_voice.sql =====
-- Voice in the work rooms. The sound itself never touches the database: browsers
-- talk to each other directly (WebRTC, encrypted end to end). The database only
-- knows who is on voice and carries the short connection messages between them.
-- Only adds tables and functions; no existing row is changed.

CREATE TABLE IF NOT EXISTS public.room_voice (
  room_id UUID NOT NULL,
  user_id UUID NOT NULL,
  -- One browser tab per person: joining from another tab replaces this value.
  session_id UUID NOT NULL UNIQUE,
  muted BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  seen_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (room_id, user_id),
  -- Someone taken out of the room is off the voice at the same moment.
  FOREIGN KEY (room_id, user_id) REFERENCES public.room_members(room_id, user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.room_voice_signals (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  from_session UUID NOT NULL REFERENCES public.room_voice(session_id) ON DELETE CASCADE,
  to_session UUID NOT NULL REFERENCES public.room_voice(session_id) ON DELETE CASCADE,
  payload JSONB NOT NULL CHECK (octet_length(payload::text) <= 20000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_room_voice_signals_to ON public.room_voice_signals(to_session, id);
CREATE INDEX IF NOT EXISTS idx_room_voice_signals_from ON public.room_voice_signals(from_session);

-- Nobody reads or writes these tables from the browser: only the functions below do.
REVOKE ALL ON public.room_voice, public.room_voice_signals FROM anon, authenticated;
GRANT ALL ON public.room_voice, public.room_voice_signals TO service_role;
ALTER TABLE public.room_voice ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_voice_signals ENABLE ROW LEVEL SECURITY;

-- A call keeps going for 45 seconds without news (a phone in the background), while
-- someone removed from the room disappears at once: their row is deleted.
-- Join (or keep) my place on voice; returns who is there and the messages for me.
-- {"gone": true}: this tab is no longer the one on voice.
CREATE OR REPLACE FUNCTION public.voice_sync(
  _room UUID, _session UUID, _muted BOOLEAN, _join BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me UUID := auth.uid();
  v_signals JSONB;
BEGIN
  -- Joined this room, still allowed in it, and the room is open.
  IF v_me IS NULL OR NOT public.can_write_room(_room) THEN
    RAISE EXCEPTION 'voice_not_allowed';
  END IF;
  IF _join THEN
    -- Not an update of the old row: messages of the previous tab go with it.
    DELETE FROM public.room_voice WHERE room_id = _room AND user_id = v_me;
    INSERT INTO public.room_voice (room_id, user_id, session_id, muted)
    VALUES (_room, v_me, _session, _muted);
  ELSE
    UPDATE public.room_voice SET muted = _muted, seen_at = clock_timestamp()
    WHERE room_id = _room AND user_id = v_me AND session_id = _session;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('gone', true);
    END IF;
  END IF;

  WITH taken AS (
    DELETE FROM public.room_voice_signals WHERE to_session = _session
    RETURNING id, from_session, payload, created_at
  )
  SELECT coalesce(
    jsonb_agg(jsonb_build_object('from', from_session, 'payload', payload) ORDER BY id), '[]')
  INTO v_signals
  FROM taken WHERE created_at > now() - interval '1 minute';

  RETURN jsonb_build_object(
    'signals', v_signals,
    'peers', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'user', v.user_id, 'session', v.session_id, 'muted', v.muted, 'joined_at', v.joined_at
      ) ORDER BY v.joined_at, v.session_id), '[]')
      FROM public.room_voice v
      WHERE v.room_id = _room AND v.seen_at > clock_timestamp() - interval '45 seconds'
        -- An accountant whose access ended stops being offered to the others too.
        AND public.room_allows(_room, v.user_id)
    )
  );
END;
$$;

-- Hand a connection message to another person on voice in the same room.
CREATE OR REPLACE FUNCTION public.voice_send(
  _room UUID, _session UUID, _to UUID, _payload JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.can_write_room(_room) OR NOT EXISTS (
    SELECT 1 FROM public.room_voice
    WHERE room_id = _room AND user_id = auth.uid() AND session_id = _session
  ) THEN
    RAISE EXCEPTION 'voice_not_allowed';
  END IF;
  -- The other person may have just left: nothing to deliver, nothing to report.
  IF NOT EXISTS (SELECT 1 FROM public.room_voice WHERE room_id = _room AND session_id = _to) THEN
    RETURN false;
  END IF;
  IF (SELECT count(*) FROM public.room_voice_signals
      WHERE from_session = _session AND to_session = _to) >= 10 THEN
    RETURN false;
  END IF;
  INSERT INTO public.room_voice_signals (from_session, to_session, payload)
  VALUES (_session, _to, _payload);
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.voice_leave(_session UUID)
RETURNS VOID
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.room_voice WHERE session_id = _session AND user_id = auth.uid();
$$;

-- Who is on voice, for members who are not: shown in the room before joining it.
CREATE OR REPLACE FUNCTION public.voice_present(_room UUID)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT v.user_id FROM public.room_voice v
  WHERE v.room_id = _room AND public.is_room_member(_room)
    AND v.seen_at > now() - interval '45 seconds';
$$;

REVOKE EXECUTE ON FUNCTION public.voice_sync(UUID, UUID, BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.voice_send(UUID, UUID, UUID, JSONB) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.voice_leave(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.voice_present(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.voice_sync(UUID, UUID, BOOLEAN, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.voice_send(UUID, UUID, UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.voice_leave(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.voice_present(UUID) TO authenticated;
commit;

-- ===== 20261226190000_contact_messages.sql =====
-- Messages written on the public contact page. Until now the page said "sent"
-- and threw the text away. Only the server writes and reads this table.
-- Only adds a table; no existing row is changed.

CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  email TEXT NOT NULL CHECK (char_length(email) BETWEEN 3 AND 255),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 10 AND 2000),
  -- The language of the page, so the answer is written in the same one.
  locale TEXT NOT NULL DEFAULT 'ar' CHECK (locale IN ('ar', 'fr', 'en')),
  handled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_contact_messages_created ON public.contact_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_messages_email ON public.contact_messages(email, created_at DESC);

-- No policy on purpose: nobody reaches this table from the browser.
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contact_messages TO service_role;
commit;

-- ===== 20261227090000_student_path.sql =====
-- The student's way to graduation: the path chosen (research, micro-enterprise,
-- startup, patent), what is written along it, the supervisor who reads it and
-- leaves comments, and the practice scores.
-- Only adds tables, functions and read rights; no existing row is changed.

-- 1. The path and the work -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_journeys (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  path TEXT CHECK (path IN ('academic', 'micro', 'startup', 'patent')),
  -- University, field, level, team and supervisor as they go on the cover.
  info JSONB NOT NULL DEFAULT '{}' CHECK (octet_length(info::text) <= 8000),
  steps_done TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(steps_done) <= 200),
  register_by DATE,
  defense_on DATE,
  -- Set when the project became a company account.
  graduated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.student_works (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  module TEXT NOT NULL
    CHECK (module IN ('research', 'references', 'innovation', 'prototype', 'patent', 'defense')),
  content JSONB NOT NULL DEFAULT '{}' CHECK (octet_length(content::text) <= 600000),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, module)
);

-- 2. The supervisor ------------------------------------------------------------
-- The owner of a memo (student or micro-enterprise) invites by e-mail; only the
-- server writes here, after checking who asks.
CREATE TABLE IF NOT EXISTS public.memo_supervisors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  supervisor_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  invite_email TEXT NOT NULL CHECK (char_length(invite_email) BETWEEN 3 AND 255),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'declined', 'ended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  UNIQUE (owner_id, invite_email),
  CHECK (owner_id IS DISTINCT FROM supervisor_id)
);
CREATE INDEX IF NOT EXISTS idx_memo_supervisors_supervisor ON public.memo_supervisors(supervisor_id);
CREATE INDEX IF NOT EXISTS idx_memo_supervisors_email ON public.memo_supervisors(lower(invite_email));

-- True when the signed-in member supervises the memo of this person.
CREATE OR REPLACE FUNCTION public.supervises(_owner UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.memo_supervisors
    WHERE owner_id = _owner AND supervisor_id = auth.uid() AND status = 'active'
  );
$$;
REVOKE EXECUTE ON FUNCTION public.supervises(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.supervises(UUID) TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.memo_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- The chapter or tool the comment is about.
  chapter TEXT NOT NULL CHECK (chapter ~ '^[a-z]{2,20}$'),
  body TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 3000),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_memo_comments_owner ON public.memo_comments(owner_id, chapter, created_at);

-- 3. Practice scores -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.practice_scores (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  topic TEXT NOT NULL CHECK (topic ~ '^[a-z_]{2,30}$'),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  correct INTEGER NOT NULL DEFAULT 0 CHECK (correct >= 0 AND correct <= attempts),
  streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, topic)
);

-- 4. Who sees what -------------------------------------------------------------
ALTER TABLE public.student_journeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_works ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memo_supervisors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memo_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_scores ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.student_journeys, public.student_works, public.memo_supervisors,
  public.memo_comments, public.practice_scores FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.student_journeys, public.student_works TO authenticated;
GRANT SELECT ON public.memo_supervisors, public.practice_scores TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.memo_comments TO authenticated;
GRANT UPDATE (resolved_at) ON public.memo_comments TO authenticated;
GRANT ALL ON public.student_journeys, public.student_works, public.memo_supervisors,
  public.memo_comments, public.practice_scores TO service_role;

CREATE POLICY "student_journeys_own" ON public.student_journeys FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "student_journeys_supervisor" ON public.student_journeys FOR SELECT TO authenticated
  USING (public.supervises(user_id));
CREATE POLICY "student_works_own" ON public.student_works FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "student_works_supervisor" ON public.student_works FOR SELECT TO authenticated
  USING (public.supervises(user_id));

-- The invited person sees the invitation sent to their address.
CREATE POLICY "memo_supervisors_read" ON public.memo_supervisors FOR SELECT TO authenticated
  USING (
    owner_id = auth.uid()
    OR supervisor_id = auth.uid()
    OR (status = 'pending' AND lower(invite_email) = lower(auth.jwt() ->> 'email'))
  );

CREATE POLICY "memo_comments_read" ON public.memo_comments FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.supervises(owner_id));
CREATE POLICY "memo_comments_write" ON public.memo_comments FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND (owner_id = auth.uid() OR public.supervises(owner_id)));
CREATE POLICY "memo_comments_resolve" ON public.memo_comments FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.supervises(owner_id))
  WITH CHECK (owner_id = auth.uid() OR public.supervises(owner_id));
CREATE POLICY "memo_comments_delete" ON public.memo_comments FOR DELETE TO authenticated
  USING (author_id = auth.uid());

CREATE POLICY "practice_scores_own" ON public.practice_scores FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- The six chapters and the financial plan are read by the supervisor too.
CREATE POLICY "cde_works_supervisor" ON public.cde_works FOR SELECT TO authenticated
  USING (public.supervises(user_id));
CREATE POLICY "financial_plans_supervisor" ON public.financial_plans FOR SELECT TO authenticated
  USING (public.supervises(user_id));

-- 5. One result of an exercise, counted in one step ----------------------------
CREATE OR REPLACE FUNCTION public.record_practice(_topic TEXT, _correct BOOLEAN)
RETURNS public.practice_scores
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.practice_scores AS s (user_id, topic, attempts, correct, streak, best_streak)
  VALUES (auth.uid(), _topic, 1, _correct::int, _correct::int, _correct::int)
  ON CONFLICT (user_id, topic) DO UPDATE SET
    attempts = s.attempts + 1,
    correct = s.correct + _correct::int,
    streak = CASE WHEN _correct THEN s.streak + 1 ELSE 0 END,
    best_streak = GREATEST(s.best_streak, CASE WHEN _correct THEN s.streak + 1 ELSE 0 END),
    updated_at = now()
  RETURNING *;
$$;
REVOKE EXECUTE ON FUNCTION public.record_practice(TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_practice(TEXT, BOOLEAN) TO authenticated, service_role;
commit;

-- ===== 20261227110000_plans.sql =====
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
commit;

-- ===== 20261227130000_tax_depth.sql =====
-- Tax and accounting, deeper: invoice payments, closing a month, the calendar of
-- deadlines and the flat-rate tax (IFU). Existing rows keep their values; only
-- empty columns are added to existing tables.

-- 1. What an invoice and the calendar need to know about the company -------------
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS legal_form TEXT
    CHECK (legal_form IN ('person', 'eurl', 'sarl', 'spa', 'spas', 'snc', 'other')),
  ADD COLUMN IF NOT EXISTS tax_regime TEXT
    CHECK (tax_regime IN ('real', 'simplified', 'ifu', 'auto')),
  ADD COLUMN IF NOT EXISTS capital_dzd NUMERIC(16, 2) CHECK (capital_dzd >= 0),
  ADD COLUMN IF NOT EXISTS activity TEXT CHECK (char_length(activity) <= 200);

ALTER TABLE public.tax_invoices
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS payment_method TEXT
    CHECK (payment_method IN ('cash', 'cheque', 'transfer', 'card')),
  ADD COLUMN IF NOT EXISTS buyer_rc TEXT CHECK (char_length(buyer_rc) <= 50),
  ADD COLUMN IF NOT EXISTS buyer_nis TEXT CHECK (char_length(buyer_nis) <= 50);

-- 2. Payments of an invoice ------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.invoice_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES public.tax_invoices(id) ON DELETE CASCADE,
  paid_on DATE NOT NULL,
  amount_dzd NUMERIC(14, 2) NOT NULL CHECK (amount_dzd > 0),
  method TEXT NOT NULL CHECK (method IN ('cash', 'cheque', 'transfer', 'card')),
  note TEXT CHECK (char_length(note) <= 300),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice ON public.invoice_payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_payments_owner ON public.invoice_payments(user_id, paid_on);
ALTER TABLE public.invoice_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.invoice_payments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.invoice_payments TO authenticated;
GRANT ALL ON public.invoice_payments TO service_role;
-- The invoice must belong to the same file: nobody pays into another company's invoice.
CREATE POLICY "invoice_payments_own" ON public.invoice_payments FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.has_client_access(user_id))
  WITH CHECK (
    (auth.uid() = user_id OR public.has_client_access(user_id))
    AND EXISTS (
      SELECT 1 FROM public.tax_invoices i
      WHERE i.id = invoice_id AND i.user_id = invoice_payments.user_id
    )
  );

-- 3. Closed months ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.month_closings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_year INTEGER NOT NULL CHECK (period_year BETWEEN 2000 AND 2100),
  period_month INTEGER NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  -- Value of the stock counted on the last day, used for the cost of sales.
  stock_goods NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (stock_goods >= 0),
  stock_materials NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (stock_materials >= 0),
  -- Totals of the trial balance on the day it was closed.
  totals JSONB NOT NULL DEFAULT '{}' CHECK (octet_length(totals::text) <= 4000),
  closed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  closed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, period_year, period_month)
);
ALTER TABLE public.month_closings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.month_closings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.month_closings TO authenticated;
GRANT ALL ON public.month_closings TO service_role;
CREATE POLICY "month_closings_read" ON public.month_closings FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_client_access(user_id));
CREATE POLICY "month_closings_close" ON public.month_closings FOR INSERT TO authenticated
  WITH CHECK (
    closed_by = auth.uid() AND (auth.uid() = user_id OR public.has_client_access(user_id))
  );
-- Only the company opens a month again. The change log keeps who did it.
CREATE POLICY "month_closings_reopen" ON public.month_closings FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Nothing dated in a closed month is added, changed or removed, by anybody. Two
-- cases pass: lines that go with an entry already allowed to go, and the
-- deletion of the whole account.
CREATE OR REPLACE FUNCTION public.guard_closed_month()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r JSONB;
  v_owner UUID;
  v_day DATE;
BEGIN
  FOREACH r IN ARRAY ARRAY[
    CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
    CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END
  ] LOOP
    CONTINUE WHEN r IS NULL;
    IF TG_TABLE_NAME = 'scf_journal_lines' THEN
      SELECT e.user_id, e.entry_date INTO v_owner, v_day
      FROM public.scf_journal_entries e WHERE e.id = (r ->> 'entry_id')::uuid;
      CONTINUE WHEN v_owner IS NULL;
    ELSE
      v_owner := (r ->> 'user_id')::uuid;
      v_day := CASE TG_TABLE_NAME
        WHEN 'tax_invoices' THEN (r ->> 'invoice_date')::date
        WHEN 'scf_journal_entries' THEN (r ->> 'entry_date')::date
        WHEN 'invoice_payments' THEN (r ->> 'paid_on')::date
        ELSE make_date((r ->> 'period_year')::int, (r ->> 'period_month')::int, 1)
      END;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.month_closings c
      WHERE c.user_id = v_owner
        AND c.period_year = EXTRACT(YEAR FROM v_day)::int
        AND c.period_month = EXTRACT(MONTH FROM v_day)::int
    ) AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_owner) THEN
      RAISE EXCEPTION 'month_closed:%', to_char(v_day, 'YYYY-MM');
    END IF;
  END LOOP;
  RETURN COALESCE(NEW, OLD);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_closed_month() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_closed_month ON public.tax_invoices;
CREATE TRIGGER trg_closed_month BEFORE INSERT OR UPDATE OR DELETE ON public.tax_invoices
  FOR EACH ROW EXECUTE FUNCTION public.guard_closed_month();
DROP TRIGGER IF EXISTS trg_closed_month ON public.payroll_slips;
CREATE TRIGGER trg_closed_month BEFORE INSERT OR UPDATE OR DELETE ON public.payroll_slips
  FOR EACH ROW EXECUTE FUNCTION public.guard_closed_month();
DROP TRIGGER IF EXISTS trg_closed_month ON public.g50_declarations;
CREATE TRIGGER trg_closed_month BEFORE INSERT OR UPDATE OR DELETE ON public.g50_declarations
  FOR EACH ROW EXECUTE FUNCTION public.guard_closed_month();
DROP TRIGGER IF EXISTS trg_closed_month ON public.invoice_payments;
CREATE TRIGGER trg_closed_month BEFORE INSERT OR UPDATE OR DELETE ON public.invoice_payments
  FOR EACH ROW EXECUTE FUNCTION public.guard_closed_month();
DROP TRIGGER IF EXISTS trg_closed_month ON public.scf_journal_entries;
CREATE TRIGGER trg_closed_month BEFORE INSERT OR UPDATE OR DELETE ON public.scf_journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_closed_month();
DROP TRIGGER IF EXISTS trg_closed_month ON public.scf_journal_lines;
CREATE TRIGGER trg_closed_month BEFORE INSERT OR UPDATE OR DELETE ON public.scf_journal_lines
  FOR EACH ROW EXECUTE FUNCTION public.guard_closed_month();

-- 4. Deadlines already dealt with ------------------------------------------------
-- The dates are computed; only what the member ticks is kept.
CREATE TABLE IF NOT EXISTS public.deadline_marks (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  key TEXT NOT NULL CHECK (key ~ '^[a-z0-9-]{3,40}$'),
  done_on DATE NOT NULL,
  done_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
ALTER TABLE public.deadline_marks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.deadline_marks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.deadline_marks TO authenticated;
GRANT ALL ON public.deadline_marks TO service_role;
CREATE POLICY "deadline_marks_own" ON public.deadline_marks FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.has_client_access(user_id))
  WITH CHECK (
    done_by = auth.uid() AND (auth.uid() = user_id OR public.has_client_access(user_id))
  );

-- 5. The flat-rate tax, year by year ---------------------------------------------
CREATE TABLE IF NOT EXISTS public.ifu_years (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  year INTEGER NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  -- Turnover expected (G12), then the one really made (G12 bis).
  goods_expected NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (goods_expected >= 0),
  services_expected NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (services_expected >= 0),
  goods_made NUMERIC(14, 2) CHECK (goods_made >= 0),
  services_made NUMERIC(14, 2) CHECK (services_made >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, year)
);
ALTER TABLE public.ifu_years ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ifu_years FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.ifu_years TO authenticated;
GRANT ALL ON public.ifu_years TO service_role;
CREATE POLICY "ifu_years_own" ON public.ifu_years FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.has_client_access(user_id))
  WITH CHECK (auth.uid() = user_id OR public.has_client_access(user_id));

-- 6. Two more sources of automatic entries ---------------------------------------
-- Same function as before; only the list of sources grows (payments, stock count).
CREATE OR REPLACE FUNCTION public.replace_source_entry(
  p_owner UUID,
  p_source_type TEXT,
  p_source_key TEXT,
  p_source_id UUID,
  p_entry JSONB,
  p_lines JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_debit NUMERIC;
  v_credit NUMERIC;
BEGIN
  IF p_source_type NOT IN ('invoice', 'payroll', 'g50', 'payment', 'stock')
     OR coalesce(p_source_key, '') = '' THEN
    RAISE EXCEPTION 'Invalid entry source';
  END IF;

  DELETE FROM public.scf_journal_entries
  WHERE user_id = p_owner AND source_type = p_source_type AND source_key = p_source_key;

  IF p_lines IS NULL OR jsonb_array_length(p_lines) = 0 THEN
    RETURN NULL;
  END IF;

  SELECT coalesce(sum((l ->> 'debit')::numeric), 0), coalesce(sum((l ->> 'credit')::numeric), 0)
  INTO v_debit, v_credit
  FROM jsonb_array_elements(p_lines) AS l;
  IF abs(v_debit - v_credit) > 0.01 THEN
    RAISE EXCEPTION 'Unbalanced entry: debit % / credit %', v_debit, v_credit;
  END IF;

  INSERT INTO public.scf_journal_entries
    (user_id, entry_date, reference, description, source_type, source_id, source_key)
  VALUES (
    p_owner,
    (p_entry ->> 'entry_date')::date,
    p_entry ->> 'reference',
    coalesce(p_entry ->> 'description', ''),
    p_source_type,
    p_source_id,
    p_source_key
  )
  RETURNING id INTO v_id;

  INSERT INTO public.scf_journal_lines (entry_id, account_code, label, debit, credit, position)
  SELECT v_id, l.value ->> 'account_code', l.value ->> 'label',
         (l.value ->> 'debit')::numeric, (l.value ->> 'credit')::numeric, (l.ordinality - 1)::int
  FROM jsonb_array_elements(p_lines) WITH ORDINALITY AS l;

  RETURN v_id;
END;
$$;

-- An invoice takes its own entry and those of its payments with it.
CREATE OR REPLACE FUNCTION public.drop_payment_entry()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.scf_journal_entries
  WHERE user_id = OLD.user_id AND source_type = 'payment' AND source_key = OLD.id::text;
  RETURN OLD;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.drop_payment_entry() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_drop_payment_entry ON public.invoice_payments;
CREATE TRIGGER trg_drop_payment_entry AFTER DELETE ON public.invoice_payments
  FOR EACH ROW EXECUTE FUNCTION public.drop_payment_entry();

-- Accounts the platform now writes to, added to every chart that already exists.
INSERT INTO public.scf_accounts (user_id, code, label, class_num, is_system)
SELECT u.user_id, a.code, a.label, a.class_num, true
FROM (SELECT DISTINCT user_id FROM public.scf_accounts) u
CROSS JOIN (VALUES
  ('30', 'Stocks de marchandises', 3),
  ('31', 'Matières premières et fournitures', 3),
  ('447', 'Autres impôts, taxes et versements assimilés', 4),
  ('600', 'Achats de marchandises vendues', 6),
  ('601', 'Matières premières consommées', 6),
  ('645', 'Autres impôts et taxes (hors impôts sur les résultats)', 6)
) AS a(code, label, class_num)
ON CONFLICT (user_id, code) DO NOTHING;

-- 7. The change log also keeps payments and closings ------------------------------
CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r JSONB := to_jsonb(COALESCE(NEW, OLD));
  v_action TEXT := lower(TG_OP);
  v_summary TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  -- Automatic entries follow their invoice, payslip or G50, which is logged already.
  IF TG_TABLE_NAME = 'scf_journal_entries' AND (r ->> 'source_key') IS NOT NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  v_summary := CASE TG_TABLE_NAME
    WHEN 'g50_declarations' THEN 'G50 ' || (r ->> 'period_year') || '-' || lpad(r ->> 'period_month', 2, '0')
    WHEN 'tax_invoices' THEN coalesce(r ->> 'invoice_number', '') || ' ' ||
      coalesce(CASE r ->> 'invoice_type' WHEN 'sale' THEN r ->> 'buyer_name' ELSE r ->> 'seller_name' END, '')
    WHEN 'payroll_slips' THEN coalesce(r ->> 'employee_name', '') || ' ' || (r ->> 'period_year') || '-' || lpad(r ->> 'period_month', 2, '0')
    WHEN 'scf_journal_entries' THEN coalesce(r ->> 'description', '')
    WHEN 'invoice_payments' THEN (r ->> 'amount_dzd') || ' DA ' || (r ->> 'paid_on')
    WHEN 'month_closings' THEN (r ->> 'period_year') || '-' || lpad(r ->> 'period_month', 2, '0')
    ELSE NULL
  END;
  -- Fields are read through JSON: this function serves several tables.
  IF TG_TABLE_NAME = 'g50_declarations' AND TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) ->> 'approval_status') IS DISTINCT FROM (to_jsonb(OLD) ->> 'approval_status') THEN
      v_action := CASE to_jsonb(NEW) ->> 'approval_status'
        WHEN 'requested' THEN 'request'
        WHEN 'approved' THEN 'approve'
        WHEN 'rejected' THEN 'reject'
        ELSE v_action
      END;
    END IF;
  END IF;
  INSERT INTO public.activity_log (owner_id, actor_id, entity, entity_id, action, summary)
  VALUES ((r ->> 'user_id')::uuid, auth.uid(), TG_TABLE_NAME, (r ->> 'id')::uuid, v_action, trim(v_summary));
  RETURN COALESCE(NEW, OLD);
END;
$$;
DROP TRIGGER IF EXISTS trg_invoice_payments_activity ON public.invoice_payments;
CREATE TRIGGER trg_invoice_payments_activity AFTER INSERT OR DELETE ON public.invoice_payments
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();
DROP TRIGGER IF EXISTS trg_month_closings_activity ON public.month_closings;
CREATE TRIGGER trg_month_closings_activity AFTER INSERT OR DELETE ON public.month_closings
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();

-- 8. Reading the books -------------------------------------------------------------
-- Sums are made here: a client library reads at most a thousand lines at a time,
-- and a company passes that in a few months. Both run with the reader's rights.
CREATE OR REPLACE FUNCTION public.account_totals(p_owner UUID, p_from DATE, p_to DATE)
RETURNS TABLE (account_code TEXT, debit NUMERIC, credit NUMERIC)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT l.account_code, sum(l.debit), sum(l.credit)
  FROM public.scf_journal_lines l
  JOIN public.scf_journal_entries e ON e.id = l.entry_id
  WHERE e.user_id = p_owner
    AND (p_from IS NULL OR e.entry_date >= p_from)
    AND e.entry_date <= p_to
  GROUP BY l.account_code
  ORDER BY l.account_code;
$$;

-- Months that hold something and are not closed, up to a day.
CREATE OR REPLACE FUNCTION public.open_months(p_owner UUID, p_to DATE)
RETURNS TABLE (period_year INTEGER, period_month INTEGER)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT DISTINCT EXTRACT(YEAR FROM m.day)::int, EXTRACT(MONTH FROM m.day)::int
  FROM (
    SELECT invoice_date AS day FROM public.tax_invoices WHERE user_id = p_owner
    UNION SELECT paid_on FROM public.invoice_payments WHERE user_id = p_owner
    UNION SELECT entry_date FROM public.scf_journal_entries WHERE user_id = p_owner
    UNION SELECT make_date(s.period_year, s.period_month, 1) FROM public.payroll_slips s
      WHERE s.user_id = p_owner
    UNION SELECT make_date(g.period_year, g.period_month, 1) FROM public.g50_declarations g
      WHERE g.user_id = p_owner
  ) m
  WHERE m.day <= p_to
    AND NOT EXISTS (
      SELECT 1 FROM public.month_closings c
      WHERE c.user_id = p_owner
        AND c.period_year = EXTRACT(YEAR FROM m.day)::int
        AND c.period_month = EXTRACT(MONTH FROM m.day)::int
    )
  ORDER BY 1, 2;
$$;
REVOKE EXECUTE ON FUNCTION public.account_totals(UUID, DATE, DATE) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.open_months(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.account_totals(UUID, DATE, DATE) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.open_months(UUID, DATE) TO authenticated, service_role;

-- 9. The eleven new wilayas ----------------------------------------------------------
-- Law 26-06 of 4 April 2026; numbers set in the Journal officiel no 40 of 2026.
INSERT INTO public.wilayas (code, name_ar, name_fr, name_en) VALUES
  (59, 'أفلو', 'Aflou', 'Aflou'),
  (60, 'بريكة', 'Barika', 'Barika'),
  (61, 'القنطرة', 'El Kantara', 'El Kantara'),
  (62, 'بئر العاتر', 'Bir El Ater', 'Bir El Ater'),
  (63, 'العريشة', 'El Aricha', 'El Aricha'),
  (64, 'قصر الشلالة', 'Ksar Chellala', 'Ksar Chellala'),
  (65, 'عين وسارة', 'Aïn Oussera', 'Ain Oussera'),
  (66, 'مسعد', 'Messaad', 'Messaad'),
  (67, 'قصر البخاري', 'Ksar El Boukhari', 'Ksar El Boukhari'),
  (68, 'بوسعادة', 'Bou Saâda', 'Bou Saada'),
  (69, 'الأبيض سيدي الشيخ', 'El Abiodh Sidi Cheikh', 'El Abiodh Sidi Cheikh')
ON CONFLICT (code) DO NOTHING;

-- 10. Texts replaced by the rules written in the application -------------------------
-- Seven short sample texts from the first version, three of them wrong (monthly IBS
-- instalments, old IRG brackets, wrong classes of the SCF). Kept, no longer shown.
UPDATE public.tax_legal_documents SET is_published = false
WHERE title IN (
  'TVA — Loi de finances 2024',
  'IRG salaires — Barème 2024',
  'IRG salaires — Barème (art. 104 CIDTA)',
  'IBS — Taux sociétés',
  'TAP — Taxe activité professionnelle',
  'TAP supprimée — Taxe locale de solidarité',
  'CNAS — Cotisations',
  'Code de commerce — Dispositions générales',
  'SCF — Plan comptable'
);
commit;

-- ===== 20270101090000_purchase_kinds.sql =====
-- What a purchase is about decides its account: electricity, rent, telephone, a
-- lawyer's fee, a machine... Until now every purchase was goods, raw materials or services.
ALTER TABLE public.tax_invoices DROP CONSTRAINT IF EXISTS tax_invoices_nature_check;
ALTER TABLE public.tax_invoices ADD CONSTRAINT tax_invoices_nature_check CHECK (
  nature IN ('goods', 'products', 'services')
  OR (
    invoice_type = 'purchase'
    AND nature IN (
      'supplies', 'rent', 'repair', 'insurance', 'fees', 'ads', 'transport', 'travel',
      'telecom', 'equipment', 'assets'
    )
  )
);
commit;

-- ===== 20270101120000_books_2027.sql =====
-- Books kept on software from 1 January 2027 (code des procédures fiscales, art. 20 ter):
-- entries that do not change without a trace, months that are sealed when they are closed,
-- credit notes instead of rewritten invoices, the register of assets, and the commitment
-- the publisher of the software signs.

-- 1. Credit notes -------------------------------------------------------------------
-- A credit note (facture d'avoir) is an invoice that takes away: its amounts are kept
-- positive, and the link to the invoice it corrects says which way they count.
ALTER TABLE public.tax_invoices
  ADD COLUMN IF NOT EXISTS credit_of UUID REFERENCES public.tax_invoices(id);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_credit_of ON public.tax_invoices(credit_of)
  WHERE credit_of IS NOT NULL;

-- Same file, same direction, never the correction of a correction.
CREATE OR REPLACE FUNCTION public.check_credit_note()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NEW.credit_of IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.tax_invoices i
    WHERE i.id = NEW.credit_of AND i.id <> NEW.id AND i.user_id = NEW.user_id
      AND i.invoice_type = NEW.invoice_type AND i.credit_of IS NULL
  ) THEN
    RAISE EXCEPTION 'credit_note: wrong invoice';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.check_credit_note() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_credit_note ON public.tax_invoices;
CREATE TRIGGER trg_credit_note BEFORE INSERT OR UPDATE OF credit_of, user_id, invoice_type
  ON public.tax_invoices FOR EACH ROW EXECUTE FUNCTION public.check_credit_note();

-- 2. Assets and their depreciation ----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 200),
  account TEXT NOT NULL CHECK (account IN ('204', '205', '211', '213', '215', '218')),
  in_service DATE NOT NULL,
  cost_dzd NUMERIC(16, 2) NOT NULL CHECK (cost_dzd > 0),
  -- Land does not wear out.
  years NUMERIC(4, 1) CHECK (years BETWEEN 1 AND 50),
  invoice_id UUID REFERENCES public.tax_invoices(id) ON DELETE SET NULL,
  out_on DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((account = '211') = (years IS NULL)),
  CHECK (out_on IS NULL OR out_on >= in_service)
);
CREATE INDEX IF NOT EXISTS idx_company_assets_owner ON public.company_assets(user_id, in_service);
ALTER TABLE public.company_assets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.company_assets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_assets TO authenticated;
GRANT ALL ON public.company_assets TO service_role;
CREATE POLICY "company_assets_own" ON public.company_assets FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.has_client_access(user_id))
  WITH CHECK (
    (auth.uid() = user_id OR public.has_client_access(user_id))
    AND (invoice_id IS NULL OR EXISTS (
      SELECT 1 FROM public.tax_invoices i
      WHERE i.id = invoice_id AND i.user_id = company_assets.user_id
    ))
  );

-- Same function as before; the yearly depreciation is one more source of entries.
CREATE OR REPLACE FUNCTION public.replace_source_entry(
  p_owner UUID,
  p_source_type TEXT,
  p_source_key TEXT,
  p_source_id UUID,
  p_entry JSONB,
  p_lines JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_debit NUMERIC;
  v_credit NUMERIC;
BEGIN
  IF p_source_type NOT IN ('invoice', 'payroll', 'g50', 'payment', 'stock', 'assets')
     OR coalesce(p_source_key, '') = '' THEN
    RAISE EXCEPTION 'Invalid entry source';
  END IF;

  DELETE FROM public.scf_journal_entries
  WHERE user_id = p_owner AND source_type = p_source_type AND source_key = p_source_key;

  IF p_lines IS NULL OR jsonb_array_length(p_lines) = 0 THEN
    RETURN NULL;
  END IF;

  SELECT coalesce(sum((l ->> 'debit')::numeric), 0), coalesce(sum((l ->> 'credit')::numeric), 0)
  INTO v_debit, v_credit
  FROM jsonb_array_elements(p_lines) AS l;
  IF abs(v_debit - v_credit) > 0.01 THEN
    RAISE EXCEPTION 'Unbalanced entry: debit % / credit %', v_debit, v_credit;
  END IF;

  INSERT INTO public.scf_journal_entries
    (user_id, entry_date, reference, description, source_type, source_id, source_key)
  VALUES (
    p_owner,
    (p_entry ->> 'entry_date')::date,
    p_entry ->> 'reference',
    coalesce(p_entry ->> 'description', ''),
    p_source_type,
    p_source_id,
    p_source_key
  )
  RETURNING id INTO v_id;

  INSERT INTO public.scf_journal_lines (entry_id, account_code, label, debit, credit, position)
  SELECT v_id, l.value ->> 'account_code', l.value ->> 'label',
         (l.value ->> 'debit')::numeric, (l.value ->> 'credit')::numeric, (l.ordinality - 1)::int
  FROM jsonb_array_elements(p_lines) WITH ORDINALITY AS l;

  RETURN v_id;
END;
$$;

-- 3. The change log says what changed, and each line holds the one before -------------
CREATE SEQUENCE IF NOT EXISTS public.activity_log_seq;
REVOKE ALL ON SEQUENCE public.activity_log_seq FROM PUBLIC, anon, authenticated;
ALTER TABLE public.activity_log
  ADD COLUMN IF NOT EXISTS seq BIGINT,
  ADD COLUMN IF NOT EXISTS changes JSONB,
  ADD COLUMN IF NOT EXISTS hash TEXT;
CREATE INDEX IF NOT EXISTS idx_activity_owner_seq ON public.activity_log(owner_id, seq DESC);

CREATE OR REPLACE FUNCTION public.activity_line(a public.activity_log)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT jsonb_build_array(a.owner_id, a.entity, a.entity_id, a.action, a.summary, a.changes,
    to_char(a.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'))::text;
$$;
REVOKE EXECUTE ON FUNCTION public.activity_line(public.activity_log) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.chain_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before TEXT;
BEGIN
  -- One line at a time for a file, so that two of them never hold the same one before.
  PERFORM pg_advisory_xact_lock(hashtextextended('activity' || NEW.owner_id::text, 0));
  NEW.seq := nextval('public.activity_log_seq');
  NEW.created_at := clock_timestamp();
  SELECT hash INTO v_before FROM public.activity_log
  WHERE owner_id = NEW.owner_id AND hash IS NOT NULL ORDER BY seq DESC LIMIT 1;
  NEW.hash := encode(
    sha256(convert_to(coalesce(v_before, '') || '|' || public.activity_line(NEW), 'UTF8')), 'hex'
  );
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.chain_activity() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_chain_activity ON public.activity_log;
CREATE TRIGGER trg_chain_activity BEFORE INSERT ON public.activity_log
  FOR EACH ROW EXECUTE FUNCTION public.chain_activity();

CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r JSONB := to_jsonb(COALESCE(NEW, OLD));
  v_old JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) ELSE '{}' END;
  v_new JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) ELSE '{}' END;
  v_changes JSONB;
  v_action TEXT := lower(TG_OP);
  v_summary TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  -- Automatic entries follow their invoice, payslip or G50, which is logged already.
  IF TG_TABLE_NAME = 'scf_journal_entries' AND (r ->> 'source_key') IS NOT NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  v_summary := CASE TG_TABLE_NAME
    WHEN 'g50_declarations' THEN 'G50 ' || (r ->> 'period_year') || '-' || lpad(r ->> 'period_month', 2, '0')
    WHEN 'tax_invoices' THEN coalesce(r ->> 'invoice_number', '') || ' ' ||
      coalesce(CASE r ->> 'invoice_type' WHEN 'sale' THEN r ->> 'buyer_name' ELSE r ->> 'seller_name' END, '')
    WHEN 'payroll_slips' THEN coalesce(r ->> 'employee_name', '') || ' ' || (r ->> 'period_year') || '-' || lpad(r ->> 'period_month', 2, '0')
    WHEN 'scf_journal_entries' THEN coalesce(r ->> 'description', '')
    WHEN 'invoice_payments' THEN (r ->> 'amount_dzd') || ' DA ' || (r ->> 'paid_on')
    WHEN 'month_closings' THEN (r ->> 'period_year') || '-' || lpad(r ->> 'period_month', 2, '0')
    WHEN 'company_assets' THEN coalesce(r ->> 'name', '')
    WHEN 'companies' THEN coalesce(r ->> 'legal_name', '')
    ELSE NULL
  END;
  -- What changed: the value before and after, field by field. A new line needs none, it is
  -- in its table; a removed one is kept whole, with its lines when it is an entry.
  SELECT jsonb_object_agg(k.key, jsonb_build_array(v_old -> k.key, v_new -> k.key)) INTO v_changes
  FROM jsonb_object_keys(v_old || v_new) AS k(key)
  WHERE TG_OP <> 'INSERT'
    AND k.key NOT IN ('id', 'user_id', 'created_at', 'updated_at', 'totals', 'computed_data')
    AND coalesce(v_old -> k.key, 'null') <> coalesce(v_new -> k.key, 'null');
  IF TG_OP = 'UPDATE' AND v_changes IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'scf_journal_entries' AND TG_OP = 'DELETE' THEN
    v_changes := coalesce(v_changes, '{}') || jsonb_build_object('lines', jsonb_build_array((
      SELECT jsonb_agg(jsonb_build_object('account_code', l.account_code, 'label', l.label,
                                          'debit', l.debit, 'credit', l.credit) ORDER BY l.position)
      FROM public.scf_journal_lines l WHERE l.entry_id = (r ->> 'id')::uuid
    ), NULL));
  END IF;
  IF octet_length(v_changes::text) > 20000 THEN
    SELECT jsonb_object_agg(k, '[null, null]'::jsonb) INTO v_changes
    FROM jsonb_object_keys(v_changes) AS k;
  END IF;
  v_changes := coalesce(v_changes, '{}') || jsonb_build_object('_by', auth.uid());
  -- Fields are read through JSON: this function serves several tables.
  IF TG_TABLE_NAME = 'g50_declarations' AND TG_OP = 'UPDATE' THEN
    IF (v_new ->> 'approval_status') IS DISTINCT FROM (v_old ->> 'approval_status') THEN
      v_action := CASE v_new ->> 'approval_status'
        WHEN 'requested' THEN 'request'
        WHEN 'approved' THEN 'approve'
        WHEN 'rejected' THEN 'reject'
        ELSE v_action
      END;
    END IF;
  END IF;
  INSERT INTO public.activity_log (owner_id, actor_id, entity, entity_id, action, summary, changes)
  VALUES ((r ->> 'user_id')::uuid, auth.uid(), TG_TABLE_NAME, (r ->> 'id')::uuid, v_action,
          trim(v_summary), v_changes);
  RETURN COALESCE(NEW, OLD);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.log_activity() FROM PUBLIC, anon, authenticated;

-- An entry written by hand is read before it goes, while its lines are still there.
DROP TRIGGER IF EXISTS trg_scf_journal_activity ON public.scf_journal_entries;
CREATE TRIGGER trg_scf_journal_activity AFTER INSERT OR UPDATE ON public.scf_journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();
DROP TRIGGER IF EXISTS trg_scf_journal_removed ON public.scf_journal_entries;
CREATE TRIGGER trg_scf_journal_removed BEFORE DELETE ON public.scf_journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();
DROP TRIGGER IF EXISTS trg_company_assets_activity ON public.company_assets;
CREATE TRIGGER trg_company_assets_activity AFTER INSERT OR UPDATE OR DELETE ON public.company_assets
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();
DROP TRIGGER IF EXISTS trg_companies_activity ON public.companies;
CREATE TRIGGER trg_companies_activity AFTER UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();

-- The first line that does not hold the one before it; nothing when the log is whole.
CREATE OR REPLACE FUNCTION public.check_activity(p_owner UUID)
RETURNS TABLE (lines BIGINT, broken_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH chain AS (
    SELECT a.created_at, a.seq, a.hash,
           encode(sha256(convert_to(
             coalesce(lag(a.hash) OVER (ORDER BY a.seq), '') || '|' || public.activity_line(a), 'UTF8'
           )), 'hex') AS expected
    FROM public.activity_log a
    WHERE a.owner_id = p_owner AND a.hash IS NOT NULL
  )
  SELECT count(*), (array_agg(created_at ORDER BY seq) FILTER (WHERE hash <> expected))[1]
  FROM chain;
$$;

-- 4. Sealed months -----------------------------------------------------------------------
-- The seal of a month is the fingerprint of all its entries and of the seal before it:
-- one amount changed behind the application's back, and it does not match any more.
ALTER TABLE public.month_closings ADD COLUMN IF NOT EXISTS seal TEXT;

-- A month without any paper is not listed when a later one is closed, and stayed open
-- behind it. Everything up to the last closed month is closed.
CREATE OR REPLACE FUNCTION public.guard_closed_month()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r JSONB;
  v_owner UUID;
  v_day DATE;
BEGIN
  FOREACH r IN ARRAY ARRAY[
    CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
    CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END
  ] LOOP
    CONTINUE WHEN r IS NULL;
    IF TG_TABLE_NAME = 'scf_journal_lines' THEN
      SELECT e.user_id, e.entry_date INTO v_owner, v_day
      FROM public.scf_journal_entries e WHERE e.id = (r ->> 'entry_id')::uuid;
      CONTINUE WHEN v_owner IS NULL;
    ELSE
      v_owner := (r ->> 'user_id')::uuid;
      v_day := CASE TG_TABLE_NAME
        WHEN 'tax_invoices' THEN (r ->> 'invoice_date')::date
        WHEN 'scf_journal_entries' THEN (r ->> 'entry_date')::date
        WHEN 'invoice_payments' THEN (r ->> 'paid_on')::date
        ELSE make_date((r ->> 'period_year')::int, (r ->> 'period_month')::int, 1)
      END;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.month_closings c
      WHERE c.user_id = v_owner
        AND (c.period_year, c.period_month)
          >= (EXTRACT(YEAR FROM v_day)::int, EXTRACT(MONTH FROM v_day)::int)
    ) AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_owner) THEN
      RAISE EXCEPTION 'month_closed:%', to_char(v_day, 'YYYY-MM');
    END IF;
  END LOOP;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION public.month_seal(p_owner UUID, p_year INTEGER, p_month INTEGER, p_before TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT encode(sha256(convert_to(
    coalesce(p_before, '') || E'\n' || p_year || '-' || p_month || E'\n' || coalesce(string_agg(
      jsonb_build_array(e.entry_date, e.reference, e.description, l.account_code, l.label,
                        l.debit, l.credit)::text,
      E'\n' ORDER BY e.entry_date, e.created_at, e.id, l.position
    ), ''), 'UTF8'
  )), 'hex')
  FROM public.scf_journal_entries e
  JOIN public.scf_journal_lines l ON l.entry_id = e.id
  WHERE e.user_id = p_owner
    AND e.entry_date >= make_date(p_year, p_month, 1)
    AND e.entry_date < make_date(p_year, p_month, 1) + INTERVAL '1 month';
$$;

CREATE OR REPLACE FUNCTION public.seal_month()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before TEXT;
BEGIN
  SELECT c.seal INTO v_before FROM public.month_closings c
  WHERE c.user_id = NEW.user_id
    AND (c.period_year, c.period_month) < (NEW.period_year, NEW.period_month)
  ORDER BY c.period_year DESC, c.period_month DESC LIMIT 1;
  NEW.seal := public.month_seal(NEW.user_id, NEW.period_year, NEW.period_month, v_before);
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.seal_month() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_seal_month ON public.month_closings;
CREATE TRIGGER trg_seal_month BEFORE INSERT ON public.month_closings
  FOR EACH ROW EXECUTE FUNCTION public.seal_month();

-- Every closed month with its seal, worked out again from the entries of today.
CREATE OR REPLACE FUNCTION public.check_seals(p_owner UUID)
RETURNS TABLE (period_year INTEGER, period_month INTEGER, seal TEXT, intact BOOLEAN)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT c.period_year, c.period_month, c.seal,
         c.seal = public.month_seal(p_owner, c.period_year, c.period_month,
           lag(c.seal) OVER (ORDER BY c.period_year, c.period_month))
  FROM public.month_closings c
  WHERE c.user_id = p_owner AND c.seal IS NOT NULL
  ORDER BY c.period_year, c.period_month;
$$;
REVOKE EXECUTE ON FUNCTION public.check_activity(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.check_seals(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.month_seal(UUID, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activity_line(public.activity_log) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_activity(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_seals(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.month_seal(UUID, INTEGER, INTEGER, TEXT) TO authenticated, service_role;

-- 5. Accounts the platform now writes to, added to every chart that already exists ------
INSERT INTO public.scf_accounts (user_id, code, label, class_num, is_system)
SELECT u.user_id, a.code, a.label, a.class_num, true
FROM (SELECT DISTINCT user_id FROM public.scf_accounts) u
CROSS JOIN (VALUES
  ('404', 'Fournisseurs d''immobilisations', 4),
  ('281', 'Amortissement des immobilisations corporelles', 2),
  ('280', 'Amortissement des immobilisations incorporelles', 2),
  ('681', 'Dotations aux amortissements, actifs non courants', 6)
) AS a(code, label, class_num)
ON CONFLICT (user_id, code) DO NOTHING;

-- 6. The publisher's signed commitment, which every member can download -----------------
-- Its details are in platform_settings; this is the signed paper.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('platform', 'platform', false, 5242880, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS "platform admin insert" ON storage.objects;
CREATE POLICY "platform admin insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'platform' AND public.has_role(auth.uid(), 'admin'));
commit;

-- ===== Migration history (lets `supabase db push` know these are applied) =====
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name) values
  ('20260606173954', 'a8bdf257-4ad1-48b3-870b-bd7ad29fae0d'),
  ('20260606174008', '164869f5-9461-4e18-9cf4-59ded02c8954'),
  ('20260608120651', 'email_infra'),
  ('20260608121434', 'email_infra'),
  ('20260609223339', 'ac43bde5-d2ee-4d4a-8e7f-4244bebd0f23'),
  ('20260610184344', '5e183d8e-991c-442c-835f-22804387b33f'),
  ('20260610191215', '44864d9c-ea34-462e-bd07-8352476b7b2f'),
  ('20260610194123', '98de3168-8639-4477-8a21-8dd177e90fe5'),
  ('20260610195624', 'd691d92f-0ce8-4a23-bc93-d35751ff3e4b'),
  ('20260610202044', 'd2a340fb-12ab-4878-bd64-c4707a5e1003'),
  ('20260610202456', '759dfb99-f687-4358-90f7-34feaef3623c'),
  ('20260610203310', '4c8abd1c-b4db-4e07-bc45-d7c9f2dbf989'),
  ('20260610205356', '50e4c9f0-d50e-4634-a780-a8e1165bb0be'),
  ('20260610225515', '70040413-19bd-4d19-b951-efce86804b2f'),
  ('20260612210730', '91867cef-a03f-4b94-a1f9-d9914999ea81'),
  ('20260612211314', '1ca5f097-8009-4c61-9d55-d958a271fd48'),
  ('20260612211410', '3c5f3a1c-4fea-43ba-9817-44b305de6d7d'),
  ('20260613013001', '8a8f650d-36e9-472b-a28c-afeab4aaae6d'),
  ('20260615000001', 'tax_mvp'),
  ('20260615000002', 'lms_academic_flow'),
  ('20260616000001', 'lms_pdf_storage'),
  ('20260617000001', 'lms_quiz_assignments'),
  ('20260618000001', 'lms_exam_request_quiz_rls'),
  ('20260618000002', 'notify_user_rpc'),
  ('20260619000001', 'startup_services'),
  ('20260620000001', 'cde_works'),
  ('20260621000001', 'startup_works'),
  ('20260622000001', 'financial_plans'),
  ('20260623000001', 'sme_services'),
  ('20261207120000', 'restrict_notify_user'),
  ('20261211200000', 'documents_diligence_portfolio'),
  ('20261212090000', 'tap_abolished_tls'),
  ('20261212110000', 'irg_bareme_ibs_rates'),
  ('20261212190000', 'lms_lessons_own_folder'),
  ('20261213120000', 'terms_consent'),
  ('20261213140000', 'client_access'),
  ('20261213160000', 'single_source'),
  ('20261223200000', 'community_rooms'),
  ('20261224210000', 'room_voice'),
  ('20261226190000', 'contact_messages'),
  ('20261227090000', 'student_path'),
  ('20261227110000', 'plans'),
  ('20261227130000', 'tax_depth'),
  ('20270101090000', 'purchase_kinds'),
  ('20270101120000', 'books_2027')
on conflict (version) do nothing;
