# Applicant CSV template

`applicants-template.csv` is the header row for the real 47-row file. Import it from CSV import. The headers map like this:

| CSV header | Stored as |
| --- | --- |
| `score` | `hand_score` (1–5). Historical only. Not the computed auto, reviewer, or total score. |
| `name` | existing `name` |
| `school` | existing `school` |
| `phone` | existing `phone` |
| `year_or_grad` | `year_or_grad` |
| `major` | `major` |
| `based_in` | `based_in`, and city/state when those are empty. The Applicants list shows that as Location. |
| `us_based` | existing `us_based` flag. `yes` is US-based, `no` is non-US, `unknown` is unknown (null). A blank cell is filled from `based_in`. An explicit `unknown` clears a previously stored yes. Non-US and unknown applicants stay in the list. |
| `key_skills` | `key_skills` |
| `notable_work` | `notable_work` |
| `resume_attached` | the original text, such as `Yes (opened)` or `No (offered to send)` |
| `why_this_score` | `why_this_score` |
| `applied_date` | `YYYY-MM-DD` or `M/D/YYYY` |
| `emails` | `emails` text array. Several addresses may be separated by comma, semicolon, or space. The first address fills the primary `email` when that field is empty. An empty cell is allowed. |
| `url_1`, `url_2`, `url_3` | those columns |
| `email_text` | full original email body. Quote the cell if it contains commas or line breaks. |

Re-import the same file after this change to fill Location and to correct any US-based value that was stored as yes. An explicit `unknown` clears that yes. Rows with the same email collapse into one applicant. A row with no email is matched on `lower(trim(name))` plus `applied_date` (a missing date matches other missing dates). Re-importing the same file updates those people instead of creating duplicates. A row with no name is skipped.

Blank cells are left empty, except a blank `us_based` cell, which is derived from `based_in`. A score outside 1–5 is a row error and that row is not imported. CSV import does not send email and does not change an existing stage. If a matched rule would send mail to someone with no email, the send is skipped and logged.
