# Sample Formbricks form

There is no custom form builder in this app. Build one form per position in Formbricks (Cloud or self-hosted) using `internship-application.json` as the question list.

1. Create a link survey.
2. Add the questions in that file. Set each question's **question code** to the `id` (`q_name`, `q_email`, …). Formbricks may generate its own internal id; the intake route accepts either that id or the question code as the field-map key.
3. Add a hidden field with id `position_slug`. Put the position slug in the public link, for example `?position_slug=software-factory-intern`.
4. Allow PDF and DOCX on the resume upload.
5. Create a webhook for trigger `responseFinished`, aimed at `https://<your-app>/api/intake/formbricks`.
6. Copy the `whsec_…` signing secret into `FORMBRICKS_WEBHOOK_SECRET`.
7. On the position in this app, save the Formbricks survey id, the public URL, and the field map from the sample JSON (`id` → `mapsTo`).

`sample-response-finished.json` is a payload you can sign and POST locally. See the root README for the curl shape. The route ignores every event except `responseFinished`, is idempotent on `data.id`, and does not send email.

If Formbricks stores the resume as a relative `/storage/…` path, set `FORMBRICKS_BASE_URL` to the Formbricks origin so the app can copy the file into the private `resumes` bucket.
