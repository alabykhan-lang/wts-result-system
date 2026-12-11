-- WTS only. Owner-approved seven-day audit retention, 11 December 2026.
-- No school records, settings, job schedules or business functions are changed.
set lock_timeout = '5s';
set statement_timeout = '30s';

-- These are disposable execution diagnostics, not the cron job definitions.
-- Supabase owns this table; leave its storage type and ownership unchanged.
truncate table cron.job_run_details;

create or replace function wts_internal.prune_audit_and_cron_history()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
set lock_timeout = '3s'
set statement_timeout = '30s'
as $retention$
declare
  cutoff timestamptz := clock_timestamp() - interval '7 days';
  relation_name text;
  removed bigint;
  totals jsonb := '{}'::jsonb;
begin
  -- Explicit allowlist: never discover deletion targets from naming patterns.
  foreach relation_name in array array[
    'school_result_score_audit','school_registry_audit','command_audit_log',
    'attendance_admin_audit','cbt_student_pin_audit','ai_audit_logs','ai_usage_logs'
  ] loop
    execute format('delete from public.%I where created_at < $1', relation_name)
      using cutoff;
    get diagnostics removed = row_count;
    totals := totals || jsonb_build_object(relation_name, removed);
  end loop;

  -- Legacy finance audit timestamps are Unix milliseconds; financial records
  -- themselves are excluded from this maintenance function.
  delete from public.ssfp_audit_log
    where time < floor(extract(epoch from cutoff) * 1000)::bigint;
  get diagnostics removed = row_count;
  totals := totals || jsonb_build_object('ssfp_audit_log', removed);

  -- Preserve in-flight executions. Keep failure diagnostics for seven days,
  -- successful executions for one day. No job or queue records are deleted.
  delete from cron.job_run_details
    where end_time is not null
      and (end_time < cutoff or
           (status = 'succeeded' and end_time < clock_timestamp() - interval '1 day'));
  get diagnostics removed = row_count;
  return totals || jsonb_build_object('cron.job_run_details', removed);
end;
$retention$;

revoke all on function wts_internal.prune_audit_and_cron_history() from public;
select wts_internal.prune_audit_and_cron_history();
select cron.schedule('wts-audit-log-retention', '17 1 * * *',
  'select wts_internal.prune_audit_and_cron_history();');
