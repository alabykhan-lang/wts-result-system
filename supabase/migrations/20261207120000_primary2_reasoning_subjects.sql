-- Add Primary 2 reasoning subjects without changing existing indexes 0-10.
insert into public.result_subject_catalog
  (class_key, subject_index, subject_name, aliases, active)
values
  ('primary2', 11, 'Quantitative Reasoning', array['Q/R']::text[], true),
  ('primary2', 12, 'Verbal Reasoning', array['V/R']::text[], true)
on conflict (class_key, subject_index) do update
  set subject_name = excluded.subject_name,
      aliases = excluded.aliases,
      active = excluded.active,
      updated_at = now();
