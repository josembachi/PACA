-- Harden profile creation for every new Supabase Auth user.
-- A client may edit raw_user_meta_data, so it must never grant ADMIN/AGENCY privileges.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  requested_role TEXT;
  safe_role public."UserRole";
  safe_name TEXT;
BEGIN
  requested_role := upper(COALESCE(NEW.raw_user_meta_data ->> 'role', 'STUDENT'));
  safe_role := CASE
    WHEN requested_role IN ('STUDENT', 'PARENT', 'TUTOR')
      THEN requested_role::public."UserRole"
    ELSE 'STUDENT'::public."UserRole"
  END;

  safe_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'Utilizador PACA'
  );

  INSERT INTO public.profiles (id, email, name, role)
  VALUES (NEW.id, COALESCE(NEW.email, ''), safe_name, safe_role)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;\nREVOKE ALL ON FUNCTION public.handle_new_user() FROM anon, authenticated;\n\nCOMMENT ON FUNCTION public.handle_new_user() IS
  'Creates a least-privilege PACA profile; client metadata cannot grant ADMIN or AGENCY roles.';
