-- Add Nursery 2 Yoruba without changing existing indexes 0-10.
insert into public.result_subject_catalog
  (class_key, subject_index, subject_name, aliases, active)
values
  ('nursery2', 11, 'Yoruba', array[]::text[], true)
on conflict (class_key, subject_index) do update
  set subject_name = excluded.subject_name,
      aliases = excluded.aliases,
      active = excluded.active,
      updated_at = now();
