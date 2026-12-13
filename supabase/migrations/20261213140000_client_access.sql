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
