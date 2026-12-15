-- Add Rejected without moving anyone off their current stage.
-- Safe to paste into the Supabase SQL editor more than once.
-- Existing stage ids stay. Applicants are not deleted.

insert into public.stages (key, label, sort_order, stale_after_days)
values ('rejected', 'Rejected', 75, null)
on conflict (key) do update
  set label = excluded.label
  where public.stages.label is distinct from excluded.label;

update public.stages set label = 'New' where key = 'new' and label is distinct from 'New';
update public.stages set label = 'Screening' where key = 'screening' and label is distinct from 'Screening';
update public.stages set label = 'Task sent' where key = 'task_sent' and label is distinct from 'Task sent';
update public.stages set label = 'Interview' where key = 'interview' and label is distinct from 'Interview';
update public.stages set label = 'Offer' where key = 'offer' and label is distinct from 'Offer';
update public.stages set label = 'Hired' where key = 'hired' and label is distinct from 'Hired';
update public.stages set label = 'Declined' where key = 'declined' and label is distinct from 'Declined';
update public.stages set label = 'Withdrawn' where key = 'withdrawn' and label is distinct from 'Withdrawn';
update public.stages set label = 'On hold' where key = 'on_hold' and label is distinct from 'On hold';
