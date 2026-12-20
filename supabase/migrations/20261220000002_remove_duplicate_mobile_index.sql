-- The conversations table already has a UNIQUE constraint over these columns.
-- Keep its backing index and remove the duplicate index created by the mobile migration.
DROP INDEX IF EXISTS public.mobile_conversations_course_unique_idx;
