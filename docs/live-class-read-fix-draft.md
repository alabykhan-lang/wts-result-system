# Live Results class-read repair draft

## Definitive live diagnosis

The live owner is resolved by the authorized staff identifier `WTS/STF/000038` (no personal details or session data returned). The active identity has an active Results grant with role `staff`, permission `result_entry.view`, institutional classification `ordinary_staff`, and active staff designation `Teacher` with active employment/registration. Its active class allocation is `primary1` for `2026/2027 · 1st Term`; it has no active allocation to the selected `Primary2/JSS2` context. The live school term is `2026/2027 · 1st Term · open`.

The exact gate is before the read API:

1. `portal_core.html:enterClass → applyClassContext` calls `setResultContext`.
2. `api/result-data.js` maps `context.set` to `public.school_result_context_set`.
3. Live `school_result_context_set` calls `school_result_authorize(..., 'results.view_assigned', target class, current session, term)` before storing context.
4. Live `school_result_authorize` sets `v_teacher` only from an active Results access grant whose `access_role` is `teacher` or `results_teacher`, except management/protected actors. The matched identity is an ordinary staff Results grant (`staff`), notwithstanding its active staff designation `Teacher` and class allocation.
5. Because `v_teacher` is false and the target class is unallocated, the authorizer reaches the exact class-allocation check and returns `RESULT_CLASS_SCOPE_DENIED`. `applyClassContext` displays `This class or subject is not assigned to the current Results account.` The request never reaches `school_result_read_api`.

The live `school_result_read_api(uuid,text,text,jsonb)` already uses `results.manage OR teacher_restricted` as `v_broad`, and permits a scores read without a `subject_index` to return all subjects. That reader is not the failing gate; changing it alone would not fix the UI because `context.set` is denied first.

The separate stale-config issue is also fixed as requested: active session now prefers authoritative server context over saved config except for an explicit historical selection. It is not the demonstrated root cause for this identifier: the live authoritative context matches the active allocation’s session/term; the denial is the target class allocation check and `v_teacher` role predicate.

## Narrow policy draft

The migration materializes complete replacements from the exact SELECT-only live definitions instead of reparsing/replacing substrings at apply time. It adds `teacher_read_export` only to the strict server `identity.context` response. Agent-key status is read only after successful existing session validation; an independently authenticated agent session is excluded from the new teacher read/export classification and report-card-only gate, while retaining the original permissions, class/subject scopes, and write checks. Generic exports are allowed for these designated teachers only when `results.view_assigned` is granted; they are authorized through `results.export` and the explicit `teacher_read_export` server flag. Report-card aliases remain denied to teachers, and the existing PDF route gate remains. Both portal login/context paths map the server flag to `CURRENT_USER`; `canExportResults()` now accepts the flag, never `teacher_restricted`.

## Files

- `portal_core.html`: authoritative session precedence; generic exports honor `results.export` or server `teacher_read_export`, while report cards remain separately restricted.
- `api/result-data.js`: teacher-wide exports follow server read designation; report-card actions remain denied; non-teacher exports still require `results.export` or `results.manage`.
- `supabase/migrations/20261212103000_teacher_reportcard_only_output_block.sql`: **draft only**, executes complete, offline-materialized function definitions after exact live definition/owner/ACL/overload guards; replacement hashes are pinned. No substring transformation occurs on the database.
- `docs/live-class-read-artifacts/`: complete parsed replacement definitions, replacement-hash manifest, and a schema-qualified SELECT-only pre-apply drift query. The query was run against the supplied project and returned exactly two matching baseline rows.
- `tests/materialize_live_class_read_draft.py`: deterministic offline SQL materializer from the captured SELECT response; it checks baseline hashes, requires unique replacement anchors, and parses complete SQL/PL/pgSQL before writing artifacts.
- `tests/live_class_read_source_contract.py` and updated `tests/item1_policy_release_source_contract.py`: filesystem-only source contracts, including server flag propagation, report-card fencing, and agent-session exception.
- `docs/live-class-read-fix-draft.md`: this diagnosis and evidence.

## Live baseline, SELECT-only

- `school_result_authorize(uuid,text,text,text,integer,text,text)`: owner `postgres`; ACL `{postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres}`; hash `c80d56fe720e93d9a058b3735f1744e1`.
- `school_result_context_set(uuid,text,text,text,text)`: owner `postgres`; ACL `{postgres=X/postgres,anon=X/postgres,service_role=X/postgres,authenticated=X/postgres}`; hash `b02900cf2d533aa85dd7f090834e1265`.
- `school_result_history_context_set(uuid,text,text,text,text)`: owner `postgres`; ACL `{=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}`; hash `0eaa7b6e73bc5e35e72d09b85f386fb7`.
- `school_result_read_api(uuid,text,text,jsonb)`: owner `postgres`; ACL `{postgres=X/postgres,service_role=X/postgres,anon=X/postgres}`; hash `647bd6faa076e33bd4c0515154f6367d`.
- `school_result_settings_read(uuid,text)`: owner `postgres`; ACL `{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}`; hash `105806f8cfb99cd06ab97cad730c97d0`; its deployed body derives `settings.academic_context` from `school_academic_current()`.
- `school_identity_session_validate(uuid,text,text)`: owner `postgres`; ACL `{postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres}`; hash `518b6e52027759051608d958bbe7c194`. Its definition was inspected only, never invoked.
- `school_result_identity_resolve(uuid,uuid)`: owner `postgres`; ACL `{postgres=X/postgres,service_role=X/postgres}`; hash `34d5f86ac91d75530bca608b724666c9`.

## Verification and boundaries

All database access for this draft remained SELECT-only; the SELECT-only baseline recheck returned the exact two target definitions with matching owner/ACL and no overload drift. Complete replacements and the guarded migration parsed with `pglast.parse_sql` and `pglast.parse_plpgsql`; the focused filesystem source contracts pass. No migration apply, session validation/RPC, application/runtime/browser/build/emulator test, account/allocation/settings/data change, commit, or push occurred. The repository-wide legacy `step1_presentation_source_contract.py` remains red because its pinned role-label/output-gate and auth-function expectations do not match the current portal source (including the intentionally extended `centralUserFromPayload` mapping); the focused fix contracts above pass. Reconcile those stale repository-wide expectations separately rather than weakening this fix's focused assertions. Independent SQL review and apply authorization remain required; after apply, readback/drift verification and the owner's phone acceptance remain pending.
