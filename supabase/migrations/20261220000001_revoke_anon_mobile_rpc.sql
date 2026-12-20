-- These RPCs are SECURITY DEFINER and perform their own auth.uid() checks.
-- Explicitly revoke anon access as well as PUBLIC; keep authenticated access for the app.
REVOKE EXECUTE ON FUNCTION public.archive_mobile_conversation(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_course_conversation(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_free_course(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.deactivate_mobile_tutor_profile() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.enroll_in_free_course(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.ensure_mobile_profile() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.mark_mobile_conversation_read(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.upsert_mobile_tutor_profile(TEXT, TEXT[], TEXT[], NUMERIC, TEXT) FROM PUBLIC, anon;

-- This read-only function intentionally serves published free learning content to guests.
GRANT EXECUTE ON FUNCTION public.search_free_explanations(TEXT, INTEGER) TO anon, authenticated;
