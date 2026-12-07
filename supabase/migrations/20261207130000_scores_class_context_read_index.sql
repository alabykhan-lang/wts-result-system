-- Score writes synchronously refresh subject/class staff analyses. Those
-- queries and report-card reads filter by class, session and term; the existing
-- unique score index starts with student_id and cannot serve those scans well.
-- No score values, triggers, permissions or ranking calculations are changed.
create index if not exists scores_class_context_read_idx
  on public.scores (class_key, academic_session, term, subject_index, student_id);
