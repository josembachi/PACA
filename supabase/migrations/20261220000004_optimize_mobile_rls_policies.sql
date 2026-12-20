-- Consolidate permissive policies and evaluate auth.uid() once per statement.
-- These policies preserve the ownership and publication rules introduced by the mobile schema.

DROP POLICY IF EXISTS "Users can update own profile." ON public.profiles;
DROP POLICY IF EXISTS mobile_profile_update_own ON public.profiles;
CREATE POLICY mobile_profile_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS mobile_student_profile_own ON public.student_profiles;
CREATE POLICY mobile_student_profile_own ON public.student_profiles
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS mobile_tutor_profile_public_read ON public.tutor_profiles;
DROP POLICY IF EXISTS mobile_tutor_profile_own_write ON public.tutor_profiles;
CREATE POLICY mobile_tutor_profile_read ON public.tutor_profiles
  FOR SELECT TO anon, authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (
      is_active AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = tutor_profiles.user_id
          AND p.role::text = 'TUTOR' AND p.is_verified
      )
    )
  );
CREATE POLICY mobile_tutor_profile_insert ON public.tutor_profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role::text = 'TUTOR'
    )
  );
CREATE POLICY mobile_tutor_profile_update ON public.tutor_profiles
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role::text = 'TUTOR'
    )
  );
CREATE POLICY mobile_tutor_profile_delete ON public.tutor_profiles
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS mobile_courses_read_published ON public.courses;
CREATE POLICY mobile_courses_read_published ON public.courses
  FOR SELECT TO anon, authenticated
  USING (
    (
      is_published AND EXISTS (
        SELECT 1
        FROM public.tutor_profiles tp
        JOIN public.profiles p ON p.id = tp.user_id
        WHERE tp.id = courses.teacher_id AND tp.is_active
          AND p.role::text = 'TUTOR' AND p.is_verified
      )
    )
    OR EXISTS (
      SELECT 1 FROM public.tutor_profiles tp
      WHERE tp.id = courses.teacher_id AND tp.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS mobile_courses_tutor_insert ON public.courses;
CREATE POLICY mobile_courses_tutor_insert ON public.courses
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.tutor_profiles tp
      JOIN public.profiles p ON p.id = tp.user_id
      WHERE tp.id = courses.teacher_id AND tp.user_id = (SELECT auth.uid())
        AND p.role::text = 'TUTOR' AND p.is_verified AND tp.is_active
    )
  );

DROP POLICY IF EXISTS mobile_courses_tutor_update ON public.courses;
CREATE POLICY mobile_courses_tutor_update ON public.courses
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.tutor_profiles tp
      JOIN public.profiles p ON p.id = tp.user_id
      WHERE tp.id = courses.teacher_id AND tp.user_id = (SELECT auth.uid())
        AND p.role::text = 'TUTOR' AND p.is_verified AND tp.is_active
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.tutor_profiles tp
      JOIN public.profiles p ON p.id = tp.user_id
      WHERE tp.id = courses.teacher_id AND tp.user_id = (SELECT auth.uid())
        AND p.role::text = 'TUTOR' AND p.is_verified AND tp.is_active
    )
  );

DROP POLICY IF EXISTS mobile_modules_read_published ON public.modules;
CREATE POLICY mobile_modules_read_published ON public.modules
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.courses c
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      JOIN public.profiles p ON p.id = tp.user_id
      WHERE c.id = modules.course_id AND c.is_published AND tp.is_active
        AND p.role::text = 'TUTOR' AND p.is_verified
    )
  );

DROP POLICY IF EXISTS mobile_modules_tutor_write ON public.modules;
CREATE POLICY mobile_modules_tutor_insert ON public.modules
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.courses c
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE c.id = modules.course_id AND tp.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY mobile_modules_tutor_update ON public.modules
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.courses c
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE c.id = modules.course_id AND tp.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.courses c
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE c.id = modules.course_id AND tp.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY mobile_modules_tutor_delete ON public.modules
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.courses c
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE c.id = modules.course_id AND tp.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS mobile_lessons_read_allowed_content ON public.lessons;
CREATE POLICY mobile_lessons_read_allowed_content ON public.lessons
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      JOIN public.profiles p ON p.id = tp.user_id
      WHERE m.id = lessons.module_id AND c.is_published AND c.price = 0
        AND tp.is_active AND p.role::text = 'TUTOR' AND p.is_verified
    )
    OR EXISTS (
      SELECT 1
      FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE m.id = lessons.module_id AND tp.user_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.modules m
      JOIN public.enrollments e ON e.course_id = m.course_id
      JOIN public.student_profiles sp ON sp.id = e.student_id
      WHERE m.id = lessons.module_id
        AND sp.user_id = (SELECT auth.uid()) AND e.status = 'active'
    )
  );

DROP POLICY IF EXISTS mobile_lessons_tutor_write ON public.lessons;
CREATE POLICY mobile_lessons_tutor_insert ON public.lessons
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE m.id = lessons.module_id AND tp.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY mobile_lessons_tutor_update ON public.lessons
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE m.id = lessons.module_id AND tp.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE m.id = lessons.module_id AND tp.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY mobile_lessons_tutor_delete ON public.lessons
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE m.id = lessons.module_id AND tp.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS mobile_enrollments_student_read ON public.enrollments;
DROP POLICY IF EXISTS mobile_enrollments_teacher_read ON public.enrollments;
CREATE POLICY mobile_enrollments_participant_read ON public.enrollments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.student_profiles sp
      WHERE sp.id = enrollments.student_id AND sp.user_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.courses c
      JOIN public.tutor_profiles tp ON tp.id = c.teacher_id
      WHERE c.id = enrollments.course_id AND tp.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS mobile_lesson_progress_own ON public.lesson_progress;
CREATE POLICY mobile_lesson_progress_own ON public.lesson_progress
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.enrollments e
      JOIN public.student_profiles sp ON sp.id = e.student_id
      WHERE e.id = lesson_progress.enrollment_id AND sp.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.enrollments e
      JOIN public.student_profiles sp ON sp.id = e.student_id
      WHERE e.id = lesson_progress.enrollment_id AND sp.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS mobile_study_sessions_own ON public.study_sessions;
CREATE POLICY mobile_study_sessions_own ON public.study_sessions
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS mobile_conversations_participant_read ON public.conversations;
CREATE POLICY mobile_conversations_participant_read ON public.conversations
  FOR SELECT TO authenticated
  USING (parent_id = (SELECT auth.uid()) OR tutor_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS mobile_participants_own_read ON public.conversation_participants;
CREATE POLICY mobile_participants_own_read ON public.conversation_participants
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS mobile_participants_own_update ON public.conversation_participants;
CREATE POLICY mobile_participants_own_update ON public.conversation_participants
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS mobile_messages_participant_read ON public.messages;
CREATE POLICY mobile_messages_participant_read ON public.messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND (c.parent_id = (SELECT auth.uid()) OR c.tutor_id = (SELECT auth.uid()))
    )
  );
DROP POLICY IF EXISTS mobile_messages_sender_insert ON public.messages;
CREATE POLICY mobile_messages_sender_insert ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id AND c.status = 'ACTIVE'
        AND (c.parent_id = (SELECT auth.uid()) OR c.tutor_id = (SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS mobile_notifications_own_read ON public.notifications;
CREATE POLICY mobile_notifications_own_read ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS mobile_notifications_own_update ON public.notifications;
CREATE POLICY mobile_notifications_own_update ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
