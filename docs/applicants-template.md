# Applicant CSV template

`applicants-template.csv` is the header row for David's table. Import it from CSV import. The headers map like this:

| CSV header | Stored as |
| --- | --- |
| `score` | `hand_score` (1–5). Historical only. Not the computed auto, reviewer, or total score. |
| `name` | existing `name` |
| `school` | existing `school` |
| `phone` | existing `phone` |
| `year_or_grad` | `year_or_grad` |
| `major` | `major` |
| `based_in` | `based_in` (free text). It does not change the US-based flag. |
| `key_skills` | `key_skills` |
| `notable_work` | `notable_work` |
| `resume_attached` | `yes`, `no`, or `opened` |
| `why_this_score` | `why_this_score` |
| `applied_date` | `YYYY-MM-DD` or `M/D/YYYY` |
| `emails` | `emails` text array. Several addresses may be separated by comma, semicolon, or space. The first address fills the existing primary `email` when that field is empty. |
| `url_1`, `url_2`, `url_3` | those columns |
| `email_text` | full original email body. Quote the cell if it contains commas or line breaks. |

Blank cells are left empty. A score outside 1–5 is reported as a row error and that row is not imported. CSV import does not send email and does not change stage.
