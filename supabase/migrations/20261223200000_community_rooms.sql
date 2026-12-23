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
