# Batch 1: fresh sign-in and startup covers

## Source findings and changes

- `portalIntroNavigate` previously waited for an animated cover. A tap set its `done` flag without navigating, suppressing both fallback redirect timers and the removal observer. Returning signed-in users bypassed this path. Navigation now immediately follows the server-issued authorization URL; decorative intro markup/scripts were removed from both Results entry documents.
- The separate `wts-booting` pseudo-element startup cover was removed. The actual authentication screen remains enforced, including the existing HttpOnly session validation and permissions.
- Both authentication and SSO requests now have a 30-second deadline covering response-body reading, with abort where supported and stale-response suppression. Transaction creation retries once automatically for transport/timeouts/service failures. One-use authorization-code exchange is never automatically replayed. Failure offers an explicit secure-sign-in retry without a manual reload.
- No operational data routes, pupil records, scoring, allocations, settings, session authorization policy or database schema were changed.

## Verification boundary

Only static source inspection, JavaScript syntax parsing and `git diff --check` are permitted for this change. No app/browser/emulator was run, and no operational API was called. Static checks do **not** establish successful fresh sign-in or actual screen appearance.

## Owner real-phone acceptance (pending)

1. Use a fresh/private browser session, open Results and complete the official School Portal sign-in. Reach Results without reloading. Repeat on a slow connection; there must be no animation gate. An unavailable network must show recovery instead of an indefinite spinner (requests have a deadline; retries cannot restore an offline service).
2. Open Results again while already signed in; confirm normal access is unchanged.
3. Check that no branded startup cover hides loaded Results content. Action-specific loading indicators and authentication restrictions remain intact.
4. Cross-system: in Central Registry inspect both button labels; open Carry forward confirmation then **Cancel**, never confirm. Open Print subject teachers confirmation and cancel. Check staff portal and Registry loaded-page covers. The real-phone confirmation/cancellation and unchanged-state checks are not yet performed.
