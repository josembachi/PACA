-- Restore the core marketplace's missing RLS policies without exposing financial writes.
-- Financial records are read-only to contract participants; server-side payment code owns writes.

ALTER TABLE public.job_posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS paca_job_posts_read ON public.job_posts;
DROP POLICY IF EXISTS paca_job_posts_insert_own ON public.job_posts;
DROP POLICY IF EXISTS paca_job_posts_update_own ON public.job_posts;
DROP POLICY IF EXISTS paca_job_posts_delete_own ON public.job_posts;

CREATE POLICY paca_job_posts_read ON public.job_posts
  FOR SELECT TO anon, authenticated
  USING (status = 'OPEN' OR parent_id = (SELECT auth.uid()));
CREATE POLICY paca_job_posts_insert_own ON public.job_posts
  FOR INSERT TO authenticated
  WITH CHECK (parent_id = (SELECT auth.uid()));
CREATE POLICY paca_job_posts_update_own ON public.job_posts
  FOR UPDATE TO authenticated
  USING (parent_id = (SELECT auth.uid()))
  WITH CHECK (parent_id = (SELECT auth.uid()));
CREATE POLICY paca_job_posts_delete_own ON public.job_posts
  FOR DELETE TO authenticated
  USING (parent_id = (SELECT auth.uid()));

ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS paca_proposals_read_involved ON public.proposals;
DROP POLICY IF EXISTS paca_proposals_insert_tutor ON public.proposals;
CREATE POLICY paca_proposals_read_involved ON public.proposals
  FOR SELECT TO authenticated
  USING (
    tutor_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.job_posts jp
      WHERE jp.id = job_post_id AND jp.parent_id = (SELECT auth.uid())
    )
  );
CREATE POLICY paca_proposals_insert_tutor ON public.proposals
  FOR INSERT TO authenticated
  WITH CHECK (
    tutor_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role::text = 'TUTOR'
    )
    AND EXISTS (
      SELECT 1 FROM public.job_posts jp
      WHERE jp.id = job_post_id AND jp.status = 'OPEN'
    )
  );

ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS paca_contracts_read_participants ON public.contracts;
CREATE POLICY paca_contracts_read_participants ON public.contracts
  FOR SELECT TO authenticated
  USING (parent_id = (SELECT auth.uid()) OR tutor_id = (SELECT auth.uid()));

ALTER TABLE public.contract_milestones ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS paca_milestones_read_contract_participants ON public.contract_milestones;
CREATE POLICY paca_milestones_read_contract_participants ON public.contract_milestones
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.contracts c
      WHERE c.id = contract_id
        AND (c.parent_id = (SELECT auth.uid()) OR c.tutor_id = (SELECT auth.uid()))
    )
  );

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS paca_payments_read_contract_participants ON public.payments;
CREATE POLICY paca_payments_read_contract_participants ON public.payments
  FOR SELECT TO authenticated
  USING (
    created_by_user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.contracts c
      WHERE c.id = contract_id
        AND (c.parent_id = (SELECT auth.uid()) OR c.tutor_id = (SELECT auth.uid()))
    )
  );

ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS paca_ledger_read_contract_participants ON public.ledger_entries;
CREATE POLICY paca_ledger_read_contract_participants ON public.ledger_entries
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.contracts c
      WHERE c.id = contract_id
        AND (c.parent_id = (SELECT auth.uid()) OR c.tutor_id = (SELECT auth.uid()))
    )
  );

ALTER TABLE public.lesson_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS paca_lesson_requests_read_involved ON public.lesson_requests;
DROP POLICY IF EXISTS paca_lesson_requests_insert_requester ON public.lesson_requests;
DROP POLICY IF EXISTS paca_lesson_requests_tutor_update ON public.lesson_requests;
CREATE POLICY paca_lesson_requests_read_involved ON public.lesson_requests
  FOR SELECT TO authenticated
  USING (tutor_id = (SELECT auth.uid()) OR requester_id = (SELECT auth.uid()));
CREATE POLICY paca_lesson_requests_insert_requester ON public.lesson_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    requester_id = (SELECT auth.uid())
    AND tutor_id <> (SELECT auth.uid())
  );
CREATE POLICY paca_lesson_requests_tutor_update ON public.lesson_requests
  FOR UPDATE TO authenticated
  USING (tutor_id = (SELECT auth.uid()))
  WITH CHECK (tutor_id = (SELECT auth.uid()));
