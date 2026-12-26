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
