-- migrate:up
-- Resource customers (spec docs/specs/customers.md): a user's own customers. Table pattern: the migration step in
-- docs/gouden-pad.md, a user sees and changes only their own rows.

-- The limits 200, 254 and 2000 are MAX_CUSTOMER_NAME_LENGTH, MAX_EMAIL_LENGTH and MAX_CUSTOMER_NOTE_LENGTH
-- (src/shared/limits.ts). The email format is checked by the contract only.
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default app.current_user_id() references better_auth."user" (id) on delete cascade,
  name text not null,
  email text,
  note text,
  created_at timestamptz not null default now(),
  constraint customers_name_length check (char_length(name) >= 1 and char_length(name) <= 200),
  -- No control characters (C0, DEL and C1); the same rule is hasControlCharacter in src/shared/text-characters.ts.
  constraint customers_name_no_control check (name !~ '[\u0001-\u001f\u007f-\u009f]'),
  constraint customers_email_length check (char_length(email) >= 1 and char_length(email) <= 254),
  constraint customers_note_length check (char_length(note) >= 1 and char_length(note) <= 2000)
);
create index customers_owner_created_idx on public.customers (owner_id, created_at desc, id desc);
alter table public.customers enable row level security;
alter table public.customers force row level security;

-- Insert and update only on the fields from the spec, never on id, owner_id or created_at.
grant select, delete on public.customers to app_authenticated;
grant insert (name, email, note) on public.customers to app_authenticated;
grant update (name, email, note) on public.customers to app_authenticated;

create policy customers_select_own on public.customers
  for select to app_authenticated using (owner_id = (select app.current_user_id()));
create policy customers_insert_own on public.customers
  for insert to app_authenticated with check (owner_id = (select app.current_user_id()));
create policy customers_update_own on public.customers
  for update to app_authenticated
  using (owner_id = (select app.current_user_id())) with check (owner_id = (select app.current_user_id()));
create policy customers_delete_own on public.customers
  for delete to app_authenticated using (owner_id = (select app.current_user_id()));

-- Retention catalogue (spec achtergrondtaken, OV-A5; invariant in db/tests/invarianten.sql): the table goes with the account.
-- app.retention is under FORCE RLS without an insert policy; FORCE is off only within this migration transaction.
alter table app.retention no force row level security;
insert into app.retention values (
  'public.customers', null, null, 'app', 'verdwijnt met het account (owner_id, on delete cascade)'
);
alter table app.retention force row level security;

-- migrate:down
-- Append-only: no down migrations (docs/framework.md §10).
