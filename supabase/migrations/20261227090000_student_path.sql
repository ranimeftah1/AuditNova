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
