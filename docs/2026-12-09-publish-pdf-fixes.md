# First term 2026/2027 publication and PDF fixes

Implementation: `02ec020e3959a4963eedeb04109fe83c1402f4ba`.

The live `school_result_api` delegates publication to
`school_result_publish_update`. Its session-aware insert conflicted with
`published_subjects_unique_idx`, an older unique index on class, term and
subject alone. Previous-year rows existed for exactly JSS1 indexes 0, 2, 7
and JSS2 indexes 2, 6. No active setting freezes existed. Authorization scope
denials have distinct codes and were not the cause of these failures.

Migration `20261209070000` removes only the obsolete index after checking
the session-aware unique index exists. No publication rows or authorization
policies were deleted or changed.

The PDF grade and general-remark lookup now floors the mark before matching
whole-number bands. Missing or blank configured remarks fall back to the
default remark for the mark. The displayed decimal percentage is preserved.
PDF cells no longer supply a height too short for their text line. Subject
column widths now total 100% instead of 110%, and zero marks stay visible.

## Live verification

- Applied the committed migration through the Supabase management query API
  for WTS project `wuftzyeajmsxdrbwaawl` and recorded its migration version.
- Called `POST /api/result-data`, action `results.publish`, for each of the
  five subject combinations with `academic_session=2026/2027`,
  `term=1st Term`, `published=true`. All returned `RESULT_PUBLISH_UPDATED`.
- Called `read.published_subjects` for JSS1 and JSS2: each returned all 12
  subjects. The five corresponding previous-year rows remain intact.
- Downloaded a live JSS1 student's PDF through `GET /api/report-card-pdf`.
  Without changing any scores, confirmed 49.5%, Pass, the matching general
  remark, and summary values in a one-page A4 PDF. Parsed text coordinates
  start within the page bounds.
- Downloaded the live JSS1 bulk PDF: page count equals the class roster;
  every page contains its summary and general remark.
- `git diff --check` passed. GitHub's Vercel status for `02ec020` is success:
  https://vercel.com/alabykhan-6803s-projects/wts-result-system/6qKHDXUaBz7QLTAwJd3GQhXFvUnw

No emulator, browser app test, or on-machine app test was run. PDF checks
were server downloads and document parsing; visual phone acceptance remains
with Mubarak. No private student details are included in this record.
