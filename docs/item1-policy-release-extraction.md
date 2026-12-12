# Item 1 clean policy release candidate

Base: `origin/main` / `b13d81e6bed90856d6278eb1aa8246b3ed361ca0`.
Source reviewed target: `1b72978`, including necessary Item 1 hunks from `819c7e9`.
No commit, push, deployment, application execution, browser, build, emulator or SQL operation.

## Extracted scope

- `api/result-data.js`: normalize action and enforce teacher/output permissions before generic dispatch, including history/read output wrappers and export.
- `api/report-card-pdf.js`: credential-bound identity context and teacher/permission gate before all PDF reads/output paths; no catalog fetch or PDF label changes.
- `portal_core.html`: report/export entrypoint guards, teacher restriction/display-role payload fields, report-output visibility; default/override staff write scope wiring; selected class/subject server entry capability, invalidation and stale-response fences; independent publication/fee permissions; class traits/remarks remain server-authorized rather than requiring a score-sheet grant, with trait UI updating only after authorization.
- `tests/item1_policy_release_source_contract.py`: filesystem-only policy and extraction-boundary checks.

## Explicitly excluded

`api/_lib.js`, `api/result-auth.js`, `api/result-sso-token.js` remain byte-for-byte production baseline. No account-wide revoke RPC caller is introduced. Portal sign-in/auth request, logout, SSO callback, startup restore and auth-screen functions remain baseline. No held auth epoch, 401 clearing, BFCache restore, logout retry/all-devices behavior or transient-state clearing is included.

Policy-only async fences compare a captured `CURRENT_USER` object with the current object, plus the selected capability generation where appropriate. This substitutes for the held `RESULT_AUTH_EPOCH` mechanism without modifying authentication/session lifecycle. Login only adds policy initialization/output visibility/display-role presentation; its SSO/startup/settings-loading flow remains baseline.

The entire static `DEPTS`/catalog region, active membership, historical labels, presentation routing, original Step 1 documentation and test file are retained. No class-catalog loader, startup class fetch or PDF catalog label fetch. No held SQL migration is copied: the owner reports the seven-function SQL prerequisite already applied and verified; this extraction does not independently reverify the live database.

## Verification and limitations

Initial extraction contracts observed failing against the clean baseline, then passing after extraction and removal of an inadvertently selected held 401-clearing line. The three reviewer-blocker contracts below each observed RED against the pre-fix release candidate and GREEN after its own slice. Seven release source-contract tests pass. Both changed handlers and all four nonempty inline JS script blocks pass `node --check`; `git diff --check` passes. These checks do not execute application code or establish runtime/security acceptance.

### Three reviewer blockers — Item 1 async ownership only

- OCR apply stages only matched rows in `SCORE_DRAFTS`, retaining unconfirmed edits; persisted cache promotion goes through `confirmedScoreResponse` and requires `ok`, `persisted` and a score. Failure no longer claims “Scores applied”, closes the modal or opens a sheet. Per-row and aggregate completion/error callbacks fence captured user, class/session/term/subject key, capability generation and selected sheet; aggregate callbacks also fence the OCR subject.
- Profile trait and profile-save rejection callbacks now check the captured capability generation, matching their existing success fences. A late rejection after a generation change cannot toast, hide a later loader or close the later profile.
- Score debounce captures ownership before its timer. Write queue entries capture user object, class/session/term/subject key, capability generation and selected sheet before serialization. Delayed queue start, same-row waiting continuation, urgent start, retry and readback dispatch reject stale ownership before sending. Write/readback completions and rejections recheck ownership, pending deduplication cannot reuse a stale origin, and `confirmedScoreResponse` fences before cache/draft/UI mutation or requeue. Autosave, flush, Save Draft and OCR pass the captured origin through confirmation; late autosave/Save Draft status callbacks cannot affect a later selection.

Stale cases source-contracted: changed user object; changed class, academic session, term or subject context key; changed capability generation (including away-and-back); changed selected sheet; timer/serialized-queue/urgent/same-row wait; retry delay; readback dispatch/response/rejection; old pending identical-payload deduplication; and late cache/UI confirmation. This is source structure coverage, not an exercised race matrix. Requests already dispatched are not cancelled; no held auth/session lifecycle mechanism is introduced. No signout/auth API changes, app/runtime/browser/build/emulator/DB calls, commit or push.

The original Step 1 presentation-only suite is preserved unchanged. Its catalog membership/backing-key and no-loader tests pass, but its old role-badge assertion and strict prohibition/hash snapshots of all Item 1 policy changes fail as expected for this policy release (nine assertion/subtest failures across two test methods). Do not describe that historical suite as green or weaken it silently. The new release contracts separately prove auth lifecycle equality and full catalog equality against the production base.

### Current-request denial follow-up

The capability epoch and callback ownership generation are now separate. A protected mutation rejection still increments `RESULT_CAPABILITY_EPOCH`, clears the selected capability key, disables writes and applies the disabled body class immediately; only that denial passes `false` to invalidation, preserving `RESULT_OWNERSHIP_EPOCH`. Login policy initialization, context selection, sheet refresh and sheet close still advance both generations. Error ownership additionally checks the captured user object, class/session/term/subject key and sheet, with profile pupil/OCR subject checks retained.

The score queue preserves the owning denial instead of replacing it with a context-change error, and cannot retry or read back under revoked authority. Autosave can show its failed-row status/message; Save Draft, OCR and profile save can release the owning loader and show failure; trait autosave can show its rejection. Dispatch, capability refresh, successful profile/trait updates, OCR success and confirmed-score cache promotion retain strict capability-epoch guards. Save Draft checks owned failure results before its strict success guard.

`tests/item1_denial_ownership_source_contract.py` observed three expected assertion failures before the fix, then three passing tests. Together with the seven release contracts, all ten source-only tests pass, including production-baseline auth and complete catalog equality. Both API handlers and all four nonempty inline scripts pass syntax-only `node --check`; `git diff --check` passes. This contracts source dataflow/order, not runtime races. No application/runtime/browser/build/emulator/database execution, commit or push occurred.

### Actual navigation and profile-instance review blockers

- `navTo` now invalidates capability and operation ownership before page switching. This covers sidebar links, View All, `mobileNav`/bottom navigation, `goHome`, login/restored-page routing, class-context completion and `window.openSmartSheetGenerator` in `smart-recording.js`. The separate `popstate` page-switch implementation invalidates too, including non-score destinations. Both actual `.page` deactivation sites were traced; browser Back does not call `navTo`.
- `renderScoreGrid` now invalidates both generations, clears `currentSheetIdx` to `-1` and resets edit unlocks before hiding the sheet, including the empty-roster return. This covers page navigation, browser Back, `renderCurrentPageAfterSync`, sheet close and publication redraws. Reopening the same subject still refreshes capability through `openSheet`; its capability-ready continuation remains generation-fenced. No equality check can revive an earlier operation after away-and-back.
- `PROFILE_INSTANCE_GENERATION` advances on each accepted `openProfile` and on generic `closeModal('modal-profile')`, which also clears the selected pupil. Both profile close buttons and successful save use that generic close path. The roster row handler is the only user-opening path. The initial read callback and portfolio completion capture instance, user, context, capability and sheet ownership; `loadStudentData` checks the supplied owner before any cache promotion or rejection callback. The other `renderProfile` caller is the synchronous refresh of an already-visible, selected profile, not a new open.
- Trait handlers capture the rendered instance and reject detached old-instance clicks. Trait success/failure and profile-save success/failure require the captured instance as well as their existing fences. An old same-pupil response cannot mutate the new modal, toast/hide its loader or close it. The current-denial split is unchanged: failure uses operation ownership, while success/cache promotion still require capability validity. No class traits/remarks or management fees/publication capability is replaced with a selected-subject write grant.

New `tests/item1_navigation_profile_source_contract.py` observed RED for the missing actual-navigation fence, then GREEN; its profile-instance contract separately observed RED for the missing generation, then GREEN. These are filesystem-only assertions, not an executed race matrix.

Exact final checks:

- `python -m unittest discover -s tests -p 'item1_*source_contract.py' -v` — **12 tests, OK** (3 denial + 2 navigation/profile + 7 release).
- `node --check api/result-data.js` and `node --check api/report-card-pdf.js` — exit 0 each.
- Extracted the four nonempty inline script bodies to temporary scratch files and ran `node --check` on each — exit 0 each; scratch files removed.
- `git diff --check` — exit 0, no output.
- Production-baseline auth lifecycle and complete catalog equality remain covered by the passing release contract. Existing historical Step 1 suite was not changed or rerun; its previously documented policy-snapshot mismatch remains.

This follow-up changes only `portal_core.html`, this document and the new navigation/profile contract. Previously staged-in-worktree API changes and other source contracts are retained untouched. No app/runtime/browser/build/emulator/database operations, commit or push.

Independent review of the complete release diff remains required before commit/push; no independent review verdict is claimed here.
