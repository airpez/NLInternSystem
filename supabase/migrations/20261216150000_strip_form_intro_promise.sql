-- Strip a promise from public form intros. Safe to paste into the Supabase SQL editor more than once.

update public.forms
set intro = nullif(btrim(replace(intro, ' We read every application.', '')), '')
where intro like '% We read every application.%';

update public.forms
set intro = nullif(btrim(replace(intro, 'We read every application.', '')), '')
where intro like '%We read every application.%';
