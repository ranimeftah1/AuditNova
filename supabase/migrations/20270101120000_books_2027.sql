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
