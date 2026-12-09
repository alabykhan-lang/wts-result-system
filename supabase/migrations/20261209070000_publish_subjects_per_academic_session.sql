-- Publication belongs to a school year as well as a class, term and subject.
-- The pre-session index rejects valid publications whenever last year's row
-- still exists. Keep both years' rows and the existing context-aware index.
begin;
do $migration$
begin
  if not exists (
    select 1 from pg_index i
    where i.indexrelid = to_regclass('public.published_subjects_context_unique_idx')
      and i.indisunique and i.indisvalid
      and pg_get_indexdef(i.indexrelid) like '%(class_key, academic_session, term, subject_index)'
  ) then
    raise exception 'The session-aware publication index must exist first';
  end if;
end;
$migration$;
drop index if exists public.published_subjects_unique_idx;
commit;
