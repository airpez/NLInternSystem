# Applicant documents

Documents live on the applicant, in the private `applicant-documents` bucket. The bucket is not public. The app serves a file with a short-lived signed URL after an admin is signed in.

Run the SQL in `supabase/migrations/20261215210000_applicant_documents.sql` in the Supabase SQL editor before uploading or backfilling. Supabase does not apply it on merge.

## Backfill resumes from the shared folder

The folder looks like this:

```text
applicants/
  documents.csv
  documents/<name-slug>/resume.pdf
  documents/<name-slug>/resume.txt
```

`documents.csv` has `name,doc_type,file_path,source`. `file_path` is relative to the applicants folder, for example `documents/ada-lovelace/resume.pdf`.

From the repo, with `.env.local` already filled in (`DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`):

```bash
npm run import:documents -- --dir /workspace/nl-intern-prog/internal/applicants --dry-run
npm run import:documents -- --dir /workspace/nl-intern-prog/internal/applicants
```

The script matches `lower(trim(name))` to an existing applicant. It does not create applicants. A name that matches nobody is reported and skipped. A name that matches more than one applicant is reported as ambiguous and skipped. `source` defaults to `email_import` when the cell is empty. `resume.txt` beside the file is stored as the extracted text. If that file is missing, PDF and DOCX text is extracted, and a failed extraction still keeps the file.

Running it again skips a file when that applicant already has a document with the same file name and size. `--dry-run` prints the plan and does not upload.
