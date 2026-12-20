CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'STUDENT',
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'STUDENT';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

CREATE TABLE IF NOT EXISTS public.student_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tutor_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  bio TEXT,
  subjects TEXT[] NOT NULL DEFAULT '{}',
  hourly_rate NUMERIC(12, 2),
  location TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.tutor_profiles ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.tutor_profiles ADD COLUMN IF NOT EXISTS languages TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.tutor_profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
UPDATE public.tutor_profiles tp
SET name = p.name
FROM public.profiles p
WHERE tp.user_id = p.id AND tp.name IS NULL;

CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES public.tutor_profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT,
  price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  currency TEXT NOT NULL DEFAULT 'AOA',
  thumbnail_url TEXT,
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.courses ALTER COLUMN currency SET DEFAULT 'AOA';
ALTER TABLE public.courses ALTER COLUMN price SET DEFAULT 0;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'mobile_courses_nonnegative_price'
      AND conrelid = 'public.courses'::regclass
  ) THEN
    ALTER TABLE public.courses
      ADD CONSTRAINT mobile_courses_nonnegative_price CHECK (price >= 0) NOT VALID;
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'text'
    CHECK (content_type IN ('video', 'text', 'document', 'quiz')),
  content_body TEXT,
  video_url TEXT,
  attachment_url TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  duration_minutes INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.student_profiles(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'dropped')),
  UNIQUE (student_id, course_id)
);

CREATE TABLE IF NOT EXISTS public.lesson_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES public.enrollments(id) ON DELETE CASCADE,
  lesson_id UUID NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (enrollment_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS public.free_explanations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  keywords TEXT[] NOT NULL DEFAULT '{}',
  language TEXT NOT NULL DEFAULT 'pt',
  content TEXT NOT NULL,
  source_label TEXT NOT NULL DEFAULT 'Conteúdo educativo PACA',
  published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.free_explanations (slug, title, subject, keywords, content)
VALUES
  (
    'equacao-segundo-grau',
    'Como resolver uma equação do segundo grau',
    'Matemática',
    ARRAY['álgebra', 'equação', 'fórmula resolvente', 'raízes'],
    E'Uma equação do segundo grau tem a forma ax² + bx + c = 0, com a diferente de zero.\
\
1. Identifica a, b e c.\
2. Calcula o discriminante: Δ = b² − 4ac.\
3. Usa x = (−b ± √Δ) / (2a).\
\
Exemplo: x² − 5x + 6 = 0. Aqui a=1, b=−5 e c=6. Δ=25−24=1. As soluções são (5+1)/2=3 e (5−1)/2=2. Confirma substituindo cada valor na equação.'
  ),
  (
    'leis-de-newton',
    'As três leis de Newton explicadas',
    'Física',
    ARRAY['movimento', 'força', 'inércia', 'aceleração'],
    E'1. Lei da inércia: sem força resultante, um corpo mantém o repouso ou o movimento rectilíneo uniforme.\
2. Lei fundamental: a força resultante é massa vezes aceleração, F = m·a. Uma força maior produz maior aceleração para a mesma massa.\
3. Acção e reacção: quando um corpo exerce uma força sobre outro, recebe uma força de igual intensidade e direcção oposta.\
\
Exemplo: uma força resultante de 10 N num objecto de 2 kg produz a = F/m = 5 m/s².'
  ),
  (
    'fraccoes-equivalentes',
    'Fracções equivalentes e simplificação',
    'Matemática',
    ARRAY['fracções', 'numerador', 'denominador', 'divisão'],
    E'Fracções equivalentes representam a mesma quantidade. Multiplica ou divide o numerador e o denominador pelo mesmo número diferente de zero.\
\
Exemplo: 2/3 = 4/6, porque multiplicámos ambos por 2. Para simplificar 12/18, divide ambos pelo máximo divisor comum, 6: 12/18 = 2/3.\
\
Para somar fracções com denominadores diferentes, encontra primeiro um denominador comum. Por exemplo, 1/2 + 1/3 = 3/6 + 2/6 = 5/6.'
  ),
  (
    'fotossintese',
    'Fotossíntese: como as plantas produzem alimento',
    'Biologia',
    ARRAY['plantas', 'clorofila', 'luz', 'glicose', 'oxigénio'],
    E'A fotossíntese é o processo pelo qual plantas, algas e algumas bactérias usam energia luminosa para produzir glicose. Nas plantas, ocorre sobretudo nos cloroplastos, onde a clorofila capta a luz.\
\
De forma simplificada: dióxido de carbono + água + luz → glicose + oxigénio.\
\
As raízes absorvem água, as folhas recebem dióxido de carbono pelos estomas e a luz fornece energia. A glicose armazena energia química; o oxigénio é libertado para o ambiente.'
  ),
  (
    'lei-de-ohm',
    'Lei de Ohm e circuitos eléctricos básicos',
    'Física',
    ARRAY['electricidade', 'tensão', 'corrente', 'resistência'],
    E'A lei de Ohm relaciona tensão (V), corrente (I) e resistência (R): V = R·I. A tensão mede-se em volts, a corrente em ampères e a resistência em ohms.\
\
Se uma resistência de 4 Ω está ligada a uma tensão de 12 V, a corrente é I = V/R = 12/4 = 3 A.\
\
Num circuito em série, a corrente é igual em todos os componentes e as resistências somam-se. Num circuito em paralelo, a tensão é igual em cada ramo.'
  ),
  (
    'regra-de-tres',
    'Regra de três simples com proporcionalidade',
    'Matemática',
    ARRAY['proporção', 'percentagem', 'razão', 'proporcionalidade'],
    E'A regra de três simples encontra um valor desconhecido quando duas grandezas são proporcionais.\
\
Exemplo directo: se 3 cadernos custam 900 Kz, 5 custam x. Como o preço aumenta com a quantidade, x = 900 × 5 ÷ 3 = 1.500 Kz.\
\
Na proporcionalidade inversa, quando uma grandeza aumenta, a outra diminui. Verifica sempre se a relação é directa ou inversa antes de montar o cálculo.'
  )
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  subject = EXCLUDED.subject,
  keywords = EXCLUDED.keywords,
  content = EXCLUDED.content,
  published = true,
  updated_at = now();

CREATE TABLE IF NOT EXISTS public.study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  notes TEXT,
  starts_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'SCHEDULED'
    CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tutor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED', 'BLOCKED')),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (parent_id, tutor_id, course_id),
  CHECK (parent_id <> tutor_id)
);

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS mobile_conversations_course_unique_idx
  ON public.conversations (parent_id, tutor_id, course_id);

CREATE TABLE IF NOT EXISTS public.conversation_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ,
  unread_count INTEGER NOT NULL DEFAULT 0,
  is_muted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (length(trim(content)) > 0),
  file_url TEXT,
  file_name TEXT,
  file_size INTEGER,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS free_explanations_search_idx
  ON public.free_explanations USING GIN (to_tsvector('simple', title || ' ' || subject || ' ' || content));
CREATE INDEX IF NOT EXISTS courses_published_free_idx
  ON public.courses (created_at DESC) WHERE is_published = true AND price = 0;
CREATE INDEX IF NOT EXISTS study_sessions_user_starts_idx
  ON public.study_sessions (user_id, starts_at);
CREATE INDEX IF NOT EXISTS conversations_parent_last_message_idx
  ON public.conversations (parent_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS conversations_tutor_last_message_idx
  ON public.conversations (tutor_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS messages_conversation_created_idx
  ON public.messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON public.notifications (user_id, created_at DESC);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutor_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.free_explanations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mobile_profile_select_own ON public.profiles;
DROP POLICY IF EXISTS "Public profiles are viewable by everyone." ON public.profiles;
CREATE POLICY mobile_profile_select_public ON public.profiles
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS mobile_profile_update_own ON public.profiles;
CREATE POLICY mobile_profile_update_own ON public.profiles
  FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "Student profiles are viewable by everyone" ON public.student_profiles;
DROP POLICY IF EXISTS mobile_student_profile_own ON public.student_profiles;
CREATE POLICY mobile_student_profile_own ON public.student_profiles
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS mobile_tutor_profile_public_read ON public.tutor_profiles;
CREATE POLICY mobile_tutor_profile_public_read ON public.tutor_profiles
  FOR SELECT TO anon, authenticated USING (
    is_active AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_id AND p.role::text = 'TUTOR' AND p.is_verified
    )
  );
DROP POLICY IF EXISTS mobile_tutor_profile_own_write ON public.tutor_profiles;
CREATE POLICY mobile_tutor_profile_own_write ON public.tutor_profiles
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (
    user_id = auth.uid() AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role::text = 'TUTOR'
    )
  );

DROP POLICY IF EXISTS mobile_courses_read_published ON public.courses;
DROP POLICY IF EXISTS "Published courses are viewable by everyone" ON public.courses;
DROP POLICY IF EXISTS "Teachers can manage their own courses" ON public.courses;
CREATE POLICY mobile_courses_read_published ON public.courses
  FOR SELECT TO anon, authenticated USING (
    (is_published AND EXISTS (
      SELECT 1 FROM public.tutor_profiles tp
      JOIN public.profiles p ON p.id = tp.user_id
      WHERE tp.id = teacher_id AND tp.is_active AND p.role::text = 'TUTOR' AND p.is_verified
    )) OR EXISTS (
      SELECT 1 FROM public.tutor_profiles tp
      WHERE tp.id = teacher_id AND tp.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS mobile_courses_tutor_insert ON public.courses;
CREATE POLICY mobile_courses_tutor_insert ON public.courses
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tutor_profiles tp
      JOIN public.profiles p ON p.id = tp.user_id
      WHERE tp.id = teacher_id AND tp.user_id = auth.uid()
        AND p.role::text = 'TUTOR' AND p.is_verified AND tp.is_active
    )
  );
DROP POLICY IF EXISTS mobile_courses_tutor_update ON public.courses;
CREATE POLICY mobile_courses_tutor_update ON public.courses
  FOR UPDATE TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.tutor_profiles tp JOIN public.profiles p ON p.id = tp.user_id
      WHERE tp.id = teacher_id AND tp.user_id = auth.uid()
        AND p.role::text = 'TUTOR' AND p.is_verified AND tp.is_active
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tutor_profiles tp JOIN public.profiles p ON p.id = tp.user_id
      WHERE tp.id = teacher_id AND tp.user_id = auth.uid()
        AND p.role::text = 'TUTOR' AND p.is_verified AND tp.is_active
    )
  );

DROP POLICY IF EXISTS mobile_modules_read_published ON public.modules;
DROP POLICY IF EXISTS "Modules are viewable if course is published" ON public.modules;
CREATE POLICY mobile_modules_read_published ON public.modules
  FOR SELECT TO anon, authenticated USING (
    EXISTS (
      SELECT 1 FROM public.courses c
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      JOIN public.profiles p ON p.id = tp.user_id
      WHERE c.id = course_id AND c.is_published AND tp.is_active
        AND p.role::text = 'TUTOR' AND p.is_verified
    )
  );
DROP POLICY IF EXISTS mobile_modules_tutor_write ON public.modules;
CREATE POLICY mobile_modules_tutor_write ON public.modules
  FOR ALL TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.courses c JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE c.id = course_id AND tp.user_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.courses c JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE c.id = course_id AND tp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS mobile_lessons_read_allowed_content ON public.lessons;
DROP POLICY IF EXISTS "Lessons are viewable if course is published" ON public.lessons;
DROP POLICY IF EXISTS "Students can view enrolled lessons" ON public.lessons;
CREATE POLICY mobile_lessons_read_allowed_content ON public.lessons
  FOR SELECT TO anon, authenticated USING (
    EXISTS (
      SELECT 1
      FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      JOIN public.profiles p ON p.id = tp.user_id
      WHERE m.id = module_id AND c.is_published AND c.price = 0
        AND tp.is_active AND p.role::text = 'TUTOR' AND p.is_verified
    )
    OR EXISTS (
      SELECT 1
      FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE m.id = module_id AND tp.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.modules m
      JOIN public.enrollments e ON e.course_id = m.course_id
      JOIN public.student_profiles sp ON sp.id = e.student_id
      WHERE m.id = module_id AND sp.user_id = auth.uid() AND e.status = 'active'
    )
  );
DROP POLICY IF EXISTS mobile_lessons_tutor_write ON public.lessons;
CREATE POLICY mobile_lessons_tutor_write ON public.lessons
  FOR ALL TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE m.id = module_id AND tp.user_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE m.id = module_id AND tp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS mobile_enrollments_student_read ON public.enrollments;
DROP POLICY IF EXISTS "Users can view own enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Teachers can view their course enrollments" ON public.enrollments;
CREATE POLICY mobile_enrollments_student_read ON public.enrollments
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.student_profiles sp WHERE sp.id = student_id AND sp.user_id = auth.uid())
  );
DROP POLICY IF EXISTS mobile_enrollments_teacher_read ON public.enrollments;
CREATE POLICY mobile_enrollments_teacher_read ON public.enrollments
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.courses c JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE c.id = course_id AND tp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS mobile_lesson_progress_own ON public.lesson_progress;
CREATE POLICY mobile_lesson_progress_own ON public.lesson_progress
  FOR ALL TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.enrollments e
      JOIN public.student_profiles sp ON sp.id = e.student_id
      WHERE e.id = enrollment_id AND sp.user_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.enrollments e
      JOIN public.student_profiles sp ON sp.id = e.student_id
      WHERE e.id = enrollment_id AND sp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS mobile_free_explanations_read ON public.free_explanations;
CREATE POLICY mobile_free_explanations_read ON public.free_explanations
  FOR SELECT TO anon, authenticated USING (published);
DROP POLICY IF EXISTS mobile_study_sessions_own ON public.study_sessions;
CREATE POLICY mobile_study_sessions_own ON public.study_sessions
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS mobile_conversations_participant_read ON public.conversations;
DROP POLICY IF EXISTS "Users can view their own conversations" ON public.conversations;
DROP POLICY IF EXISTS "Participants can view conversations" ON public.conversations;
DROP POLICY IF EXISTS "Users can create conversations" ON public.conversations;
DROP POLICY IF EXISTS "Users can update their own conversations" ON public.conversations;
CREATE POLICY mobile_conversations_participant_read ON public.conversations
  FOR SELECT TO authenticated USING (parent_id = auth.uid() OR tutor_id = auth.uid());
DROP POLICY IF EXISTS mobile_participants_own_read ON public.conversation_participants;
DROP POLICY IF EXISTS "Users can view their participant records" ON public.conversation_participants;
CREATE POLICY mobile_participants_own_read ON public.conversation_participants
  FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS mobile_participants_own_update ON public.conversation_participants;
DROP POLICY IF EXISTS "Users can update their participant records" ON public.conversation_participants;
CREATE POLICY mobile_participants_own_update ON public.conversation_participants
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS mobile_messages_participant_read ON public.messages;
DROP POLICY IF EXISTS "Users can view messages in their conversations" ON public.messages;
DROP POLICY IF EXISTS "Users can send messages to their conversations" ON public.messages;
DROP POLICY IF EXISTS "Users can update read status" ON public.messages;
CREATE POLICY mobile_messages_participant_read ON public.messages
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND (c.parent_id = auth.uid() OR c.tutor_id = auth.uid())
    )
  );
DROP POLICY IF EXISTS mobile_messages_sender_insert ON public.messages;
CREATE POLICY mobile_messages_sender_insert ON public.messages
  FOR INSERT TO authenticated WITH CHECK (
    sender_id = auth.uid() AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.status = 'ACTIVE'
        AND (c.parent_id = auth.uid() OR c.tutor_id = auth.uid())
    )
  );
DROP POLICY IF EXISTS mobile_notifications_own_read ON public.notifications;
CREATE POLICY mobile_notifications_own_read ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS mobile_notifications_own_update ON public.notifications;
CREATE POLICY mobile_notifications_own_update ON public.notifications
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_mobile_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  display_name TEXT;
  account_role public."UserRole";
BEGIN
  -- user_metadata is client-editable: only self-service roles are accepted.
  -- ADMIN and AGENCY must be assigned through a trusted administrative process.
  account_role := CASE upper(COALESCE(NEW.raw_user_meta_data->>'role', 'STUDENT'))
    WHEN 'PARENT' THEN 'PARENT'::public."UserRole"
    WHEN 'TUTOR' THEN 'TUTOR'::public."UserRole"
    ELSE 'STUDENT'::public."UserRole"
  END;
  display_name := COALESCE(
    NULLIF(NEW.raw_user_meta_data->>'name', ''),
    NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
    split_part(COALESCE(NEW.email, ''), '@', 1),
    'PACA User'
  );

  INSERT INTO public.profiles (id, email, name, role)
  VALUES (NEW.id, NEW.email, display_name, account_role)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        name = COALESCE(NULLIF(public.profiles.name, ''), EXCLUDED.name);

  INSERT INTO public.student_profiles (user_id, name)
  VALUES (NEW.id, display_name)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_mobile_auth_user();

INSERT INTO public.profiles (id, email, name)
SELECT u.id, u.email,
       COALESCE(NULLIF(u.raw_user_meta_data->>'name', ''),
                NULLIF(u.raw_user_meta_data->>'full_name', ''),
                split_part(COALESCE(u.email, ''), '@', 1),
                'PACA User')
FROM auth.users u
WHERE u.email IS NOT NULL
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.student_profiles (user_id, name)
SELECT p.id, p.name FROM public.profiles p
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.search_free_explanations(p_search TEXT DEFAULT '', p_limit INTEGER DEFAULT 20)
RETURNS TABLE (
  id UUID,
  slug TEXT,
  title TEXT,
  subject TEXT,
  keywords TEXT[],
  language TEXT,
  content TEXT,
  source_label TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT catalog.id, catalog.slug, catalog.title, catalog.subject,
         catalog.keywords, catalog.language, catalog.content,
         catalog.source_label, catalog.created_at
  FROM (
    SELECT e.id, e.slug, e.title, e.subject, e.keywords, e.language,
           e.content, e.source_label, e.created_at
    FROM public.free_explanations e
    WHERE e.published AND e.language = 'pt'
    UNION ALL
    SELECT l.id,
           'course-' || c.id::text || '-' || l.id::text,
           l.title,
           COALESCE(c.category, 'Geral'),
           CASE WHEN c.category IS NULL THEN ARRAY[]::TEXT[] ELSE ARRAY[c.category] END,
           'pt',
           l.content_body,
           COALESCE(tp.name, 'Professor PACA'),
           c.created_at
    FROM public.courses c
    JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
    JOIN public.modules m ON m.course_id = c.id
    JOIN public.lessons l ON l.module_id = m.id
    JOIN public.profiles p ON p.id = tp.user_id
    WHERE c.is_published AND c.price = 0 AND tp.is_active
    AND p.role::text = 'TUTOR' AND p.is_verified
      AND l.content_type = 'text' AND l.content_body IS NOT NULL
  ) AS catalog
  WHERE
    (
      NULLIF(trim(p_search), '') IS NULL
      OR catalog.title ILIKE '%' || trim(p_search) || '%'
      OR catalog.subject ILIKE '%' || trim(p_search) || '%'
      OR catalog.content ILIKE '%' || trim(p_search) || '%'
      OR EXISTS (
        SELECT 1 FROM unnest(catalog.keywords) AS keyword
        WHERE keyword ILIKE '%' || trim(p_search) || '%'
      )
    )
  ORDER BY
    CASE WHEN NULLIF(trim(p_search), '') IS NOT NULL AND catalog.title ILIKE trim(p_search) || '%' THEN 0 ELSE 1 END,
    catalog.subject, catalog.title
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 50);
$$;

CREATE OR REPLACE FUNCTION public.enroll_in_free_course(p_course_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  current_user_id UUID := auth.uid();
  student_profile_id UUID;
  enrollment_id UUID;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.courses c
    JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
    JOIN public.profiles p ON p.id = tp.user_id
    WHERE c.id = p_course_id AND c.is_published AND c.price = 0
      AND tp.is_active AND p.role::text = 'TUTOR' AND p.is_verified
  ) THEN
    RAISE EXCEPTION 'Only published free courses can be enrolled without payment'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.student_profiles (user_id, name)
  SELECT current_user_id, p.name
  FROM public.profiles p WHERE p.id = current_user_id
  ON CONFLICT (user_id) DO UPDATE SET name = COALESCE(
    public.student_profiles.name, EXCLUDED.name
  )
  RETURNING id INTO student_profile_id;

  IF student_profile_id IS NULL THEN
    RAISE EXCEPTION 'Student profile is not available' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.enrollments (course_id, student_id, status)
  VALUES (p_course_id, student_profile_id, 'active')
  ON CONFLICT (student_id, course_id) DO UPDATE SET status = 'active'
  RETURNING id INTO enrollment_id;

  RETURN enrollment_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.ensure_mobile_profile()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  current_user_id UUID := auth.uid();
  user_record RECORD;
  profile_rows INTEGER;
  display_name TEXT;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT u.id, u.email, u.raw_user_meta_data
  INTO user_record
  FROM auth.users u
  WHERE u.id = current_user_id;

  IF user_record.id IS NULL OR user_record.email IS NULL THEN
    RAISE EXCEPTION 'An email-authenticated user is required' USING ERRCODE = 'P0002';
  END IF;

  display_name := COALESCE(
    NULLIF(user_record.raw_user_meta_data->>'name', ''),
    NULLIF(user_record.raw_user_meta_data->>'full_name', ''),
    split_part(user_record.email, '@', 1)
  );

  INSERT INTO public.profiles (id, email, name)
  VALUES (current_user_id, user_record.email, display_name)
  ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS profile_rows = ROW_COUNT;

  INSERT INTO public.student_profiles (user_id, name)
  VALUES (current_user_id, display_name)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN profile_rows > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_course_conversation(p_course_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  current_user_id UUID := auth.uid();
  teacher_user_id UUID;
  conversation_id UUID;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT tp.user_id INTO teacher_user_id
  FROM public.courses c
  JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
  JOIN public.profiles p ON p.id = tp.user_id
  WHERE c.id = p_course_id AND c.is_published
    AND tp.is_active AND p.role::text = 'TUTOR' AND p.is_verified;

  IF teacher_user_id IS NULL OR teacher_user_id = current_user_id THEN
    RAISE EXCEPTION 'Course teacher is unavailable' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.conversations (parent_id, tutor_id, course_id)
  VALUES (current_user_id, teacher_user_id, p_course_id)
  ON CONFLICT (parent_id, tutor_id, course_id) DO UPDATE
    SET status = 'ACTIVE', updated_at = now()
  RETURNING id INTO conversation_id;

  INSERT INTO public.conversation_participants (conversation_id, user_id)
  VALUES (conversation_id, current_user_id), (conversation_id, teacher_user_id)
  ON CONFLICT (conversation_id, user_id) DO NOTHING;

  RETURN conversation_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_free_course(
  p_title TEXT,
  p_description TEXT,
  p_subject TEXT,
  p_content TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  current_user_id UUID := auth.uid();
  tutor_profile_id UUID;
  course_id UUID;
  module_id UUID;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;
  IF length(trim(COALESCE(p_title, ''))) NOT BETWEEN 3 AND 120
    OR length(trim(COALESCE(p_subject, ''))) NOT BETWEEN 2 AND 80
    OR length(trim(COALESCE(p_content, ''))) NOT BETWEEN 20 AND 20000 THEN
    RAISE EXCEPTION 'Title, subject or explanation length is invalid'
      USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = current_user_id AND p.role::text = 'TUTOR' AND p.is_verified
  ) THEN
    RAISE EXCEPTION 'An approved tutor profile is required to publish'
      USING ERRCODE = '42501';
  END IF;

  SELECT tp.id INTO tutor_profile_id
  FROM public.tutor_profiles tp
  WHERE tp.user_id = current_user_id;
  IF tutor_profile_id IS NULL THEN
    RAISE EXCEPTION 'Tutor profile is not available' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.courses (teacher_id, title, description, category, price, currency, is_published)
  VALUES (
    tutor_profile_id, trim(p_title), NULLIF(trim(p_description), ''),
    trim(p_subject), 0, 'AOA', true
  )
  RETURNING id INTO course_id;

  INSERT INTO public.modules (course_id, title, order_index)
  VALUES (course_id, trim(p_subject), 0)
  RETURNING id INTO module_id;

  INSERT INTO public.lessons (module_id, title, content_type, content_body, order_index)
  VALUES (module_id, trim(p_title), 'text', trim(p_content), 0);

  RETURN course_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.upsert_mobile_tutor_profile(
  p_bio TEXT DEFAULT NULL,
  p_subjects TEXT[] DEFAULT '{}',
  p_languages TEXT[] DEFAULT '{}',
  p_hourly_rate NUMERIC DEFAULT NULL,
  p_location TEXT DEFAULT NULL
)
RETURNS public.tutor_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  current_user_id UUID := auth.uid();
  current_name TEXT;
  tutor_profile public.tutor_profiles;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = current_user_id AND role::text = 'TUTOR'
  ) THEN
    RAISE EXCEPTION 'A tutor account is required to manage a tutor profile'
      USING ERRCODE = '42501';
  END IF;
  IF p_hourly_rate IS NOT NULL AND p_hourly_rate < 0 THEN
    RAISE EXCEPTION 'Hourly rate cannot be negative' USING ERRCODE = '22023';
  END IF;

  SELECT name INTO current_name FROM public.profiles WHERE id = current_user_id;

  INSERT INTO public.tutor_profiles (
    user_id, name, bio, subjects, languages, hourly_rate, location, is_active
  )
  VALUES (
    current_user_id, current_name, p_bio, COALESCE(p_subjects, '{}'),
    COALESCE(p_languages, '{}'), p_hourly_rate, p_location, true
  )
  ON CONFLICT (user_id) DO UPDATE SET
    name = EXCLUDED.name,
    bio = EXCLUDED.bio,
    subjects = EXCLUDED.subjects,
    languages = EXCLUDED.languages,
    hourly_rate = EXCLUDED.hourly_rate,
    location = EXCLUDED.location,
    is_active = true,
    updated_at = now()
  RETURNING * INTO tutor_profile;

  RETURN tutor_profile;
END;
$$;

CREATE OR REPLACE FUNCTION public.deactivate_mobile_tutor_profile()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  current_user_id UUID := auth.uid();
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  UPDATE public.tutor_profiles SET is_active = false, updated_at = now()
  WHERE user_id = current_user_id;
  UPDATE public.courses c SET is_published = false, updated_at = now()
  FROM public.tutor_profiles tp
  WHERE tp.user_id = current_user_id AND c.teacher_id = tp.id;
  -- Keep the account role unchanged. Deactivating a tutor profile only
  -- hides the tutor's listings; it must not convert the account to STUDENT.
END;
$$;

CREATE OR REPLACE FUNCTION public.archive_mobile_conversation(p_conversation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  current_user_id UUID := auth.uid();
BEGIN
  UPDATE public.conversations
  SET status = 'ARCHIVED', updated_at = now()
  WHERE id = p_conversation_id
    AND status = 'ACTIVE'
    AND (parent_id = current_user_id OR tutor_id = current_user_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active conversation is not available to this user'
      USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_mobile_new_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recipient_id UUID;
BEGIN
  UPDATE public.conversations
  SET last_message_at = NEW.created_at, updated_at = NEW.created_at
  WHERE id = NEW.conversation_id
  RETURNING CASE WHEN parent_id = NEW.sender_id THEN tutor_id ELSE parent_id END
  INTO recipient_id;

  UPDATE public.conversation_participants
  SET unread_count = unread_count + 1
  WHERE conversation_id = NEW.conversation_id AND user_id = recipient_id;

  IF recipient_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, title, body, data)
    VALUES (
      recipient_id,
      'Nova mensagem',
      left(NEW.content, 180),
      jsonb_build_object('conversation_id', NEW.conversation_id, 'message_id', NEW.id)
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_mobile_message_created ON public.messages;
DROP TRIGGER IF EXISTS on_message_created ON public.messages;
CREATE TRIGGER on_mobile_message_created
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.handle_mobile_new_message();

CREATE OR REPLACE FUNCTION public.mark_mobile_conversation_read(p_conversation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  current_user_id UUID := auth.uid();
BEGIN
  IF current_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = p_conversation_id
      AND (c.parent_id = current_user_id OR c.tutor_id = current_user_id)
  ) THEN
    RAISE EXCEPTION 'Conversation is not available to this user'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.messages
  SET is_read = true, read_at = now()
  WHERE conversation_id = p_conversation_id
    AND sender_id <> current_user_id
    AND NOT is_read;

  UPDATE public.conversation_participants
  SET unread_count = 0, last_read_at = now()
  WHERE conversation_id = p_conversation_id AND user_id = current_user_id;

  UPDATE public.notifications
  SET read_at = now()
  WHERE user_id = current_user_id
    AND data->>'conversation_id' = p_conversation_id::text
    AND read_at IS NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_mobile_auth_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_mobile_auth_user() FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_mobile_new_message() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_mobile_new_message() FROM anon, authenticated;

REVOKE ALL ON FUNCTION public.search_free_explanations(TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_free_explanations(TEXT, INTEGER) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.enroll_in_free_course(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enroll_in_free_course(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.ensure_mobile_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_mobile_profile() TO authenticated;
REVOKE ALL ON FUNCTION public.create_course_conversation(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_course_conversation(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.create_free_course(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_free_course(TEXT, TEXT, TEXT, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.upsert_mobile_tutor_profile(TEXT, TEXT[], TEXT[], NUMERIC, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_mobile_tutor_profile(TEXT, TEXT[], TEXT[], NUMERIC, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.deactivate_mobile_tutor_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.deactivate_mobile_tutor_profile() TO authenticated;
REVOKE ALL ON FUNCTION public.archive_mobile_conversation(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.archive_mobile_conversation(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.mark_mobile_conversation_read(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_mobile_conversation_read(UUID) TO authenticated;

REVOKE ALL ON public.free_explanations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.free_explanations TO anon, authenticated;
REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, name, role, avatar_url, is_verified, created_at, updated_at) ON public.profiles TO anon, authenticated;
GRANT UPDATE (name, avatar_url) ON public.profiles TO authenticated;
REVOKE ALL ON public.tutor_profiles, public.courses, public.modules, public.lessons,
  public.student_profiles, public.enrollments, public.lesson_progress, public.study_sessions,
  public.conversations, public.conversation_participants, public.messages, public.notifications
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.tutor_profiles, public.courses, public.modules, public.lessons TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.student_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.study_sessions TO authenticated;
GRANT SELECT ON public.conversations, public.conversation_participants, public.enrollments,
  public.lesson_progress, public.messages, public.notifications TO authenticated;
GRANT UPDATE (is_muted) ON public.conversation_participants TO authenticated;
GRANT INSERT ON public.messages TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.courses, public.modules, public.lessons TO authenticated;
REVOKE UPDATE ON public.conversations FROM authenticated;
GRANT INSERT, UPDATE ON public.lesson_progress TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'messages'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
  END IF;
END;
$$;
