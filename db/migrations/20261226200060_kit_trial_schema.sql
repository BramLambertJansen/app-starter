-- migrate:up
alter table public.files add column kit_trial_note text;

-- migrate:down
