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
