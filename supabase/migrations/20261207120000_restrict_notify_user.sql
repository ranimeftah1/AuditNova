-- Security: signed-in users could call notify_user through the API
-- (/rest/v1/rpc/notify_user) and send any user a notification with any title
-- and link. Notifications are now created only by the server (service role).
REVOKE EXECUTE ON FUNCTION public.notify_user(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_user(UUID, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- Trigger function: it runs from its trigger, so nobody needs to call it directly.
REVOKE EXECUTE ON FUNCTION public.grant_instructor_role_for_professor() FROM PUBLIC, anon, authenticated;
