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
