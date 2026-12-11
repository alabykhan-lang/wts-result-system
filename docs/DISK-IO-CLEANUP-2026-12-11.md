# WTS disk I/O cleanup — 11 December 2026

Project: `wts-result-system` (`wuftzyeajmsxdrbwaawl`), Account 1 only.
Owner-approved cleanup. No plan upgrade. No emulator or local app execution.

Removed exactly **95,261 audit rows** older than seven days. Truncated disposable
cron history; the last pre-cleanup observation counted **82,766 rows**. Cron was
active between measurement and truncation, so the exact truncated count was not
captured. At the post-cleanup observation, three new successful executions existed.

| Table | Rows before | Rows after | Audit rows removed | Bytes before | Bytes after VACUUM |
|---|---:|---:|---:|---:|---:|
| public.school_result_score_audit | 88,297 | 25,456 | 62,841 | 77,029,376 | 77,053,952 |
| public.school_registry_audit | 46,192 | 16,358 | 29,834 | 39,174,144 | 38,969,344 |
| public.command_audit_log | 1,483 | 0 | 1,483 | 1,409,024 | 393,216 |
| public.attendance_admin_audit | 263 | 0 | 263 | 327,680 | 221,184 |
| public.cbt_student_pin_audit | 742 | 0 | 742 | 221,184 | 188,416 |
| public.ai_audit_logs | 15 | 0 | 15 | 163,840 | 139,264 |
| public.ai_usage_logs | 0 | 0 | 0 | 65,536 | 65,536 |
| public.ssfp_audit_log | 83 | 0 | 83 | 65,536 | 40,960 |
| auth.audit_log_entries (untouched) | 0 | 0 | 0 | 24,576 | 24,576 |
| cron.job_run_details | 82,766 | 3 | see above | 15,212,544 | 65,536 |

Sizes include indexes and TOAST. Standard VACUUM makes deleted space reusable;
it does not compact retained audit rows. No blocking VACUUM FULL was used.
Post-cleanup measurement: 12:57 UTC (13:57 WAT).

## Logging and retention

- Job 2, `wts-central-registry-outbox`, runs every two minutes (30/hour).
- Job 14, `assistant_notification_tick`, runs every minute (60/hour).
- Both job commands and schedules remain unchanged. Both completed successfully
  after the database restart.
- Current measured execution-log rate is 90 rows/hour, not the previously reported
  1,000/hour. Each run also updates its diagnostic status multiple times.
- Set `cron.log_statement=false` through the supported management API and applied
  the required restart. Live `pg_settings` confirms `off`. This suppresses routine
  cron statement messages in PostgreSQL logs.
- `cron.log_run` remains **on**: per-run table writes have NOT been stopped.
  Supabase does not expose that setting through its supported configuration API.
  An attempt to make disposable history unlogged failed because Supabase owns
  the table; the entire first migration attempt rolled back.
- Installed `wts_internal.prune_audit_and_cron_history()` with an explicit audit
  table allowlist. Public execution is revoked; no auth policies changed.
- Job 15, `wts-audit-log-retention`, runs daily at 01:17 UTC / 02:17 WAT.
  Audits expire after seven days; completed successful cron history after one day;
  other completed cron history after seven days. In-flight rows are preserved.
- Daily retention allows up to one day's scheduling delay beyond seven days.
  The initial cleanup left zero expired rows in the two large audit tables.

This is a partial reduction of ongoing logging, not elimination of execution
history writes. Remaining per-run logging requires a Supabase-supported way to
disable `cron.log_run`; no unsupported owner or extension changes were made.
Disk I/O burst-budget recovery was not measurable through these checks.

## Protected data and live verification

Before/after whole-table fingerprints match for scores, students, classes,
staff attendance profiles and school settings. No school-record mutation was
issued by this cleanup. Result audit snapshots were pruned; result records were
not modified.

Live checks passed:

- https://wts-result-system.vercel.app/ returned HTTP 200 with portal HTML.
- Live result data API returned HTTP 200; a result read matched its database row,
  including all four score components, after normalizing numeric JSON encoding.
- Database, authentication and REST health checks all report healthy.
- VACUUM (ANALYZE) completed on all eight changed tables; dead-row counts are zero.
- Migration `20261211130000` is recorded in live migration history.

No logged-in browser or phone interaction was performed. Mubarak's phone check
remains the check of the full signed-in screen flow.

Left untouched: `daily_movement_logs` (pupil operational records),
`school_registry_outbox`, `school_registry_request_outcomes`,
`attendance_operation_runs`, `attendance_roster_sync_runs`,
`school_academic_transition_runs`, `wts_internal.assistant_jobs`,
`wts_internal.assistant_event_batches`, and `wts_internal.assistant_notifications`.
These hold operational state or have dependencies; they are not safely disposable
audit history. Also left `net._http_response` and `net.http_request_queue` to their
extension-managed lifecycle. No changes to score-audit insertion triggers.

## Exact action commands

Helpers read the existing Account 1 token in memory without printing it.

```bash
python3 /tmp/opencode/wts-db-request.py /database/query /tmp/opencode/wts-io-baseline.sql
python3 /tmp/opencode/wts-db-request.py /database/query /tmp/opencode/wts-io-detail.sql
python3 /tmp/opencode/wts-db-request.py /database/query /tmp/opencode/wts-io-safe-audits.sql
python3 /tmp/opencode/wts-io-apply.py
python3 /tmp/opencode/wts-io-cron-logging.py
python3 /tmp/opencode/wts-io-vacuum.py
python3 /tmp/opencode/wts-db-request.py /database/query /tmp/opencode/wts-io-verify.sql
python3 /tmp/opencode/wts-db-request.py /database/query /tmp/opencode/wts-io-config-status.sql
python3 /tmp/opencode/wts-db-request.py '/health?services=db,auth,rest'
python3 /tmp/opencode/wts-io-live-read.py
```

Applied migration:
`supabase/migrations/20261211130000_audit_and_cron_retention.sql`.
The apply helper records this migration and deletion counts in the same transaction.
VACUUM was issued separately for each table, outside a transaction block.

Management API configuration request:

```text
PUT https://api.supabase.com/v1/projects/wuftzyeajmsxdrbwaawl/config/database/postgres
{"cron.log_statement":false,"restart_database":true}
HTTP 200; live pg_settings subsequently showed cron.log_statement=off.
```
