-- Add KG1 PHE without changing existing indexes 0-10.
insert into public.result_subject_catalog
  (class_key, subject_index, subject_name, aliases, active)
values
  ('kg1', 11, 'Physical and Health Education', array['PHE', 'P.H.E', 'Physical & Health Education']::text[], true)
on conflict (class_key, subject_index) do update
  set subject_name = excluded.subject_name,
      aliases = excluded.aliases,
      active = excluded.active,
      updated_at = now();
