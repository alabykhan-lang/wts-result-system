# STEP1 Results presentation extraction

Source: held commit `819c7e9`; target baseline `41326b5`.

Only item3 catalog/actual-role badge and item5 presentation labels are extracted.
Active presentation: Creche; KG 1–2; Nursery 1–2; Primary 1–5; JSS 1–3; one SS1 (`ss1-general`); SS2 and SS3 Science/Arts/Business.

Home, senior picker, subject settings, promotion target choices and report class filter share this active membership. Stored keys, historical DEPTS entries, ALL_CLASSES and SECONDARY_CLASSES remain. The legacy ss1-commercial key displays Business without key migration. The actual access role is displayed via textContent; authorization remains permission-based and unchanged.

The static presentation catalog supplies active and historical labels. No class catalog loader or extra `read.classes` dependency is introduced; remote labels cannot overwrite DEPTS presentation labels. Historical `ss1-commercial` displays `SS1 Business`.

Deliberate exclusions from the held changes:
- All authentication, session, logout, read policy and output/export gating changes.
- Staff management scope selectors and write payloads (item1).
- Agent authorization class choices and registry scope selectors, to avoid narrowing historical authorization/scope choices.
- Report preload membership and broadsheet read membership, to preserve historical reads.
- All API and SQL file changes.

Verification: isolated filesystem/source contracts observed RED before each presentation slice, then GREEN (4 tests, including no-loader assertions). Protected function hashes preserve existing auth, management, navigation and read-membership source ranges. Four inline JavaScript scripts passed `node --check` parsing only. `git diff --check` passed.

No application imports/execution, browser, emulator, runtime suite, school API/database calls, migrations, data mutations, commit or push occurred. Source/syntax checks are not deployed/runtime acceptance.
