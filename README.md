# Next Layer Applicant Manager

Internal tracker for internship applicants. People apply through a Formbricks form, submissions land here, and Next Layer admins sort and move them. The app does not reject anyone and it does not send decision email.

This repository covers the foundation, the CRM table and detail pages, CSV import, and the Formbricks intake webhook. Scoring settings, automatic email, the board, and bulk actions come later. `sendEmail()` is a no-op until `EMAIL_PROVIDER` is set, and every template ships turned off.

## Local development

Node 22 (`nvm use` reads `.nvmrc`).

```bash
npm install
supabase start
supabase db reset
```

Copy `.env.example` to `.env.local`. For local Supabase, set:

- `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` from `supabase status`
- `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres`
- `ALLOW_DEV_LOGIN=true`
- `FORMBRICKS_WEBHOOK_SECRET` to any `whsec_…` value you use while signing test payloads

`supabase db reset` applies `supabase/migrations` and then `supabase/seed.sql`. The seed is fake: four `sample.*@nextlayer.us` admins, two open positions, and eight sample applicants. Sign in locally as `sample.one@nextlayer.us` (through `sample.four@nextlayer.us`). That form appears only when the Supabase URL is localhost. Magic-link messages from local Supabase show up in Inbucket at http://127.0.0.1:54324.

```bash
npm run dev
npm test
npm run lint
npm run build
```

Import `sample/applicants.csv` from the CSV import screen (47 fake people). The real-file headers, including blank emails, are in `docs/applicants-template.csv` (see `docs/applicants-template.md`). A sample Formbricks payload is in `docs/formbricks/`.

## Setup steps for David

The Supabase project is `ydmslwqghbquqrmsigye` (`https://ydmslwqghbquqrmsigye.supabase.co`). It was empty when this app was added, so the tables live in `public`. Do not commit API keys. Paste them into `.env.local` and into Vercel yourself.

1. **Let the merge deploy the schema.** This repo is connected to that Supabase project through the GitHub integration. The working directory is the repository root (`.`), because `supabase/` sits there. Merging this pull request to `main` applies `supabase/migrations` to production when **Deploy to production** is enabled. Confirm the two migrations in the Supabase dashboard under Database → Migrations. Preview branches may also run `supabase/seed.sql` (fake admins and fake applicants only). Production does not run the seed. If you need the schema before the merge, from a machine with the CLI logged in: `supabase link --project-ref ydmslwqghbquqrmsigye` then `supabase db push`. Do not add a `[remotes]` block for production in `config.toml`; that can apply the seed file there.

2. **Copy the API keys and database URL.** In the [project dashboard](https://supabase.com/dashboard/project/ydmslwqghbquqrmsigye/settings/api), copy the project URL (it is `https://ydmslwqghbquqrmsigye.supabase.co`), the anon key, and the service role key. In Database → Connection string, copy the session pooler URI. Put them in `.env.local` and in Vercel as `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `DATABASE_URL`. Leave the values out of git.

3. **Sign-in.** The Email provider is already on in Supabase. Authentication → URL Configuration: set the site URL to the Vercel origin, and add these redirect URLs: `http://localhost:3000/auth/callback` and `https://<your-vercel-domain>/auth/callback`. Magic links and Google both return there with a PKCE `code`, which `/auth/callback` exchanges. Open the link in the same browser that requested it. The built-in mailer has a low hourly send limit; custom SMTP (Authentication → Emails → SMTP) raises it. Google is separate: in Google Cloud Console, create an OAuth client (Web application) with authorized redirect URI `https://ydmslwqghbquqrmsigye.supabase.co/auth/v1/callback`, then enable the Google provider in Supabase and paste the client id and secret. The Google block in `supabase/config.toml` is for local `supabase start` only. The GitHub integration does not push Auth settings to production.

4. **Seed the admin allowlist.** After the migration is on production, run this in the SQL editor. Use the real Google addresses. The in-app Admins page can add more people only after the first admin exists, because signing in requires a row here. Every admin has full access. There are no other roles.

   ```sql
   insert into public.admins (email, name, active) values
     ('david@nextlayer.us', 'David Pezzoli', true),
     ('lee@nextlayer.us', 'Lee', true)
   on conflict (email) do update
     set name = excluded.name, active = excluded.active;
   ```

   Add the rest of the team the same way, or from Settings → Admins once you can sign in. `supabase/seed.sql` is not applied to production. It may run on preview branches, and it only contains fake `sample.*@nextlayer.us` accounts and `@example.com` applicants.

5. **Formbricks.** Use Formbricks Cloud or a self-hosted instance. There is no form builder in this app. Create one form per position from `docs/formbricks/internship-application.json`: the starter questions, stable question codes (`q_name`, `q_email`, …), and a hidden field `position_slug`. Webhook URL: `https://<your-vercel-domain>/api/intake/formbricks`. Trigger: `responseFinished`. Copy the `whsec_…` signing secret into `FORMBRICKS_WEBHOOK_SECRET`. On the position, save the survey id, the public form URL, and the field map (question id or question code → applicant field). If resume answers arrive as `/storage/…` paths, set `FORMBRICKS_BASE_URL` to the Formbricks origin. A self-hosted Formbricks that calls this app over a private URL needs `DANGEROUSLY_ALLOW_WEBHOOK_INTERNAL_URLS=1` on the Formbricks side.

6. **Vercel environment variables.** Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` (the Vercel origin), and `FORMBRICKS_WEBHOOK_SECRET`. Leave `ALLOW_DEV_LOGIN` unset. Do not set `EMAIL_PROVIDER` yet.

7. **Email provider, later.** Leave `EMAIL_PROVIDER`, `RESEND_API_KEY`, `POSTMARK_SERVER_TOKEN`, and `SMTP_URL` empty. `sendEmail()` records an EmailLog row with status `skipped` and does not send. Templates exist and are inactive. Decision email is never sent automatically.

The private `resumes` bucket is declared in `supabase/config.toml` (the integration deploys that on production) and inserted by the second migration if it is not already there. Resumes are not public. Admins download them through a short-lived signed URL. Applicant documents use a second private bucket, `applicant-documents`. Paste `supabase/migrations/20261215210000_applicant_documents.sql` into the SQL editor before use. To load the shared resume folder after that, see `docs/applicant-documents.md`:

```bash
npm run import:documents -- --dir /workspace/nl-intern-prog/internal/applicants --dry-run
npm run import:documents -- --dir /workspace/nl-intern-prog/internal/applicants
```

## Assumptions

- Project `ydmslwqghbquqrmsigye` was empty, so these tables, the `is_allowlisted_admin()` function, and the storage policies are created in the default `public` schema and `storage`. The migrations do not alter `auth` or drop existing objects.
- The Next.js server uses `DATABASE_URL` (the database owner, which bypasses RLS) only after it has checked the signed-in email against `@nextlayer.us` and `admins`. Row Level Security is what protects the Data API: `anon` has no grants, and `authenticated` can read or write only when the JWT email is an active allowlisted admin. There is no public insert policy. Intake is the signed webhook, not the Data API.
- An empty `scoring_config` means “flag applicants who are not confirmed US-based.” The badge says “Doesn't meet requirements,” those rows sort to the bottom, and nothing is deleted or hidden. The scoring settings screen is not in this version.
- `npm run build` does not deploy the app. Do not publish from this repo until the keys and Google provider above are in place.

## Webhook check

Sign the raw body the way Formbricks does (`webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64 hmac>` of `{id}.{timestamp}.{body}` with the base64 secret after `whsec_`). POST it to `/api/intake/formbricks`. The same `data.id` a second time returns the existing application and does not create another one.
