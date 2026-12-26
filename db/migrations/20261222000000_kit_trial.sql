-- migrate:up
-- Trial only, never released: a migration of the kit that is older than the newest one of the app (spec kit-migrations).
create function app.kit_trial() returns integer
  language sql immutable set search_path = ''
  as $$ select 1 $$;

revoke all on function app.kit_trial() from public;

-- migrate:down
