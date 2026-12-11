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
