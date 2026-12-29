-- public.customers (spec docs/specs/customers.md: customers/AC-1 to AC-9): table, columns, key and index, grants,
-- every policy by name, isolation between two users, the CHECK limits, the cascade from better_auth."user" and the
-- retention row. test/datapad/customers-limits.int.test.ts proves the equality with src/shared/limits.ts; here the
-- limits are literal (200, 254 and 2000). All in one rolled-back transaction. The helpers switch role per call (like
-- the test kit); pgTAP itself is never called as app_authenticated or app_definer. Everything touching the new objects
-- is text in an assert, so a missing migration shows up as a failing assert.
begin;
set search_path = tap, public;
select plan(77);

-- As app_authenticated with an actor as withUser sets it. Gives the row count of the statement, or 'ERROR <sqlstate>'.
create function pg_temp.rows_as(p_user text, p_sql text) returns text language plpgsql as $$
declare v_rows bigint; v_result text;
begin
  set local role app_authenticated;
  perform set_config('app.user_id', p_user, true);
  perform set_config('app.session_strength', 'password', true);
  begin
    execute p_sql;
    get diagnostics v_rows = row_count;
    v_result := v_rows::text;
  exception when others then
    v_result := 'ERROR ' || sqlstate;
  end;
  reset role;
  perform set_config('app.user_id', '', true);
  perform set_config('app.session_strength', '', true);
  return v_result;
end $$;

-- Same for a query with one value (as text).
create function pg_temp.scalar_as(p_user text, p_sql text) returns text language plpgsql as $$
declare v_result text;
begin
  set local role app_authenticated;
  perform set_config('app.user_id', p_user, true);
  perform set_config('app.session_strength', 'password', true);
  begin
    execute p_sql into v_result;
  exception when others then
    v_result := 'ERROR ' || sqlstate;
  end;
  reset role;
  perform set_config('app.user_id', '', true);
  perform set_config('app.session_strength', '', true);
  return v_result;
end $$;

-- A query with one value as another role (app_definer reads app.retention).
create function pg_temp.scalar_role(p_role text, p_sql text) returns text language plpgsql as $$
declare v_result text;
begin
  execute format('set local role %I', p_role);
  begin
    execute p_sql into v_result;
  exception when others then
    v_result := 'ERROR ' || sqlstate;
  end;
  reset role;
  return v_result;
end $$;

-- An insert of one row with its own column values, for the CHECK probes.
create function pg_temp.insert_sql(p_columns text, p_values text) returns text language sql as $$
  select format('insert into public.customers (%s) values (%s)', p_columns, p_values)
$$;

-- Test users (better_auth has no RLS; app_migrator is owner). c-k is only for the CHECK probes.
insert into better_auth."user" (id, name, email, "emailVerified") values
  ('c-a', 'User A', 'customers-a@test.local', true),
  ('c-b', 'User B', 'customers-b@test.local', true),
  ('c-c', 'User C', 'customers-c@test.local', true),
  ('c-k', 'User K', 'customers-k@test.local', true);

-- ===== AC-1: the table: existence, RLS, columns, defaults, key, foreign key, index =====
select ok(to_regclass('public.customers') is not null, 'public.customers: the table exists');
select results_eq(
  $$select c.relrowsecurity, c.relforcerowsecurity, c.relowner::regrole::text
    from pg_catalog.pg_class c where c.oid = to_regclass('public.customers')$$,
  $$values (true, true, 'app_migrator')$$,
  'public.customers: RLS on and forced, owner app_migrator'
);
select results_eq(
  $$select a.attname::text collate "default", pg_catalog.format_type(a.atttypid, a.atttypmod)
    from pg_catalog.pg_attribute a
    where a.attrelid = to_regclass('public.customers') and a.attnum > 0 and not a.attisdropped order by 1$$,
  $$values ('created_at', 'timestamp with time zone'), ('email', 'text'), ('id', 'uuid'), ('name', 'text'),
           ('note', 'text'), ('owner_id', 'text')$$,
  'public.customers: exactly these columns and types'
);
select results_eq(
  $$select a.attname::text collate "default"
    from pg_catalog.pg_attribute a
    where a.attrelid = to_regclass('public.customers') and a.attnum > 0 and not a.attisdropped and a.attnotnull order by 1$$,
  $$values ('created_at'), ('id'), ('name'), ('owner_id')$$,
  'public.customers: mandatory are id, owner_id, name and created_at; email and note are not'
);
select results_eq(
  $$select a.attname::text collate "default", pg_catalog.pg_get_expr(d.adbin, d.adrelid) collate "default"
    from pg_catalog.pg_attrdef d join pg_catalog.pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
    where d.adrelid = to_regclass('public.customers') order by 1$$,
  $$values ('created_at', 'now()'), ('id', 'gen_random_uuid()'), ('owner_id', 'app.current_user_id()')$$,
  'public.customers: defaults for id, owner_id (the actor) and created_at'
);
select results_eq(
  $$select a.attname::text collate "default"
    from pg_catalog.pg_constraint k
    join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey)
    where k.conrelid = to_regclass('public.customers') and k.contype = 'p'$$,
  $$values ('id')$$,
  'public.customers: id is the primary key'
);
select results_eq(
  $$select a.attname::text collate "default", k.confrelid::regclass::text, f.attname::text collate "default",
           k.confdeltype::text
    from pg_catalog.pg_constraint k
    join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey)
    join pg_catalog.pg_attribute f on f.attrelid = k.confrelid and f.attnum = any (k.confkey)
    where k.conrelid = to_regclass('public.customers') and k.contype = 'f'$$,
  $$values ('owner_id', 'better_auth."user"', 'id', 'c')$$,
  'public.customers: owner_id references better_auth."user" (id) with on delete cascade'
);
select results_eq(
  $$select indexname::text collate "default" from pg_catalog.pg_indexes
    where schemaname = 'public' and tablename = 'customers' order by 1$$,
  $$values ('customers_owner_created_idx'), ('customers_pkey')$$,
  'public.customers: exactly the primary key index and customers_owner_created_idx (no separate index on owner_id)'
);
select is(
  (select count(*)::integer from pg_catalog.pg_indexes
   where schemaname = 'public' and indexname = 'customers_owner_created_idx'
     and indexdef ~ '\(owner_id, created_at DESC, id DESC\)$'),
  1,
  'public.customers: customers_owner_created_idx is on (owner_id, created_at desc, id desc)'
);

-- ===== AC-6: grants and policies =====
select results_eq(
  $$select p.recht from (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p (recht)
    where pg_catalog.has_table_privilege('app_authenticated', 'public.customers', p.recht) order by 1$$,
  $$values ('DELETE'), ('SELECT')$$,
  'public.customers: app_authenticated has table privilege select and delete only'
);
select results_eq(
  $$select a.attname::text collate "default"
    from pg_catalog.pg_attribute a
    where a.attrelid = to_regclass('public.customers') and a.attnum > 0 and not a.attisdropped
      and pg_catalog.has_column_privilege('app_authenticated', a.attrelid, a.attnum, 'INSERT') order by 1$$,
  $$values ('email'), ('name'), ('note')$$,
  'public.customers: app_authenticated may insert only name, email and note'
);
select results_eq(
  $$select a.attname::text collate "default"
    from pg_catalog.pg_attribute a
    where a.attrelid = to_regclass('public.customers') and a.attnum > 0 and not a.attisdropped
      and pg_catalog.has_column_privilege('app_authenticated', a.attrelid, a.attnum, 'UPDATE') order by 1$$,
  $$values ('email'), ('name'), ('note')$$,
  'public.customers: app_authenticated may change only name, email and note'
);
select is(
  (select count(*)::integer
   from (values ('api_user'), ('auth_service'), ('app_jobs'), ('app_definer')) r (rolname)
   cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p (recht)
   where pg_catalog.has_table_privilege(r.rolname, 'public.customers', p.recht)
      or (p.recht in ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES')
          and pg_catalog.has_any_column_privilege(r.rolname, 'public.customers', p.recht))),
  0,
  'public.customers: api_user, auth_service, app_jobs and app_definer have no privilege, not per column either'
);
select results_eq(
  $$select distinct case when x.grantee = 0 then 'public' else x.grantee::regrole::text end collate "default"
    from (
      select (pg_catalog.aclexplode(c.relacl)).grantee from pg_catalog.pg_class c where c.oid = to_regclass('public.customers')
      union all
      select (pg_catalog.aclexplode(a.attacl)).grantee from pg_catalog.pg_attribute a where a.attrelid = to_regclass('public.customers')
    ) x order by 1$$,
  $$values ('app_authenticated'), ('app_migrator')$$,
  'public.customers: no grant to any role but app_authenticated (next to the owner)'
);
select policies_are(
  'public', 'customers',
  array['customers_select_own', 'customers_insert_own', 'customers_update_own', 'customers_delete_own'],
  'public.customers has exactly these four policies'
);
select results_eq(
  $$select p.policyname::text collate "default", p.cmd::text collate "default", p.roles::text collate "default",
           p.permissive::text collate "default"
    from pg_catalog.pg_policies p where p.schemaname = 'public' and p.tablename = 'customers' order by 1$$,
  $$values ('customers_delete_own', 'DELETE', '{app_authenticated}', 'PERMISSIVE'),
           ('customers_insert_own', 'INSERT', '{app_authenticated}', 'PERMISSIVE'),
           ('customers_select_own', 'SELECT', '{app_authenticated}', 'PERMISSIVE'),
           ('customers_update_own', 'UPDATE', '{app_authenticated}', 'PERMISSIVE')$$,
  'customers_select_own, customers_insert_own, customers_update_own and customers_delete_own: each one command, to app_authenticated'
);
select is(
  (select count(*)::integer from pg_catalog.pg_policies p
   where p.schemaname = 'public' and p.tablename = 'customers'
     and p.policyname in ('customers_select_own', 'customers_update_own', 'customers_delete_own')
     and p.qual ~ '^\(owner_id = \(\s*SELECT app\.current_user_id\(\)'),
  3,
  'customers_select_own: the using of select, update and delete is owner_id = (select app.current_user_id())'
);
select is(
  (select count(*)::integer from pg_catalog.pg_policies p
   where p.schemaname = 'public' and p.tablename = 'customers'
     and p.policyname in ('customers_insert_own', 'customers_update_own')
     and p.with_check ~ '^\(owner_id = \(\s*SELECT app\.current_user_id\(\)'),
  2,
  'customers_insert_own: the with check of insert and update is owner_id = (select app.current_user_id())'
);

-- ===== Setup: rows of A and B (as the user itself) =====
select is(pg_temp.rows_as('c-a', pg_temp.insert_sql('name, email, note', $$'pgtap-a-1', 'a1@test.local', 'note one'$$)), '1',
  'customers_insert_own: a user inserts an own row with name, email and note');
select is(pg_temp.rows_as('c-a', pg_temp.insert_sql('name', $$'pgtap-a-2'$$)), '1',
  'customers_insert_own: a user inserts an own row with only a name');
select is(pg_temp.rows_as('c-a', pg_temp.insert_sql('name', $$'pgtap-a-delete'$$)), '1',
  'customers_insert_own: a third own row, to delete');
select is(pg_temp.rows_as('c-b', pg_temp.insert_sql('name', $$'pgtap-b-1'$$)), '1',
  'customers_insert_own: user B inserts an own row too');
select is(
  pg_temp.scalar_as('c-a', $$select count(*)::text from public.customers where owner_id = 'c-a' and id is not null and created_at is not null$$),
  '3',
  'customers_insert_own: owner_id is the actor, id and created_at come from the database'
);

-- ===== AC-2: customers_select_own =====
select is(
  pg_temp.scalar_as('c-a', $$select string_agg(name, ',' order by name) from public.customers$$),
  'pgtap-a-1,pgtap-a-2,pgtap-a-delete',
  'customers_select_own: A sees only the rows of A'
);
select is(pg_temp.scalar_as('c-b', $$select string_agg(name, ',' order by name) from public.customers$$), 'pgtap-b-1',
  'customers_select_own: B sees none of the rows of A');
select is(pg_temp.rows_as('c-b', $$select * from public.customers where name = 'pgtap-a-1'$$), '0',
  'customers_select_own: B does not find a row of A by name either');
select is(pg_temp.scalar_as('', $$select count(*)::text from public.customers$$), '0',
  'customers_select_own: without an actor there are no rows');

-- ===== AC-3: customers_insert_own, no privilege on owner_id, id and created_at =====
select is(pg_temp.rows_as('c-a', pg_temp.insert_sql('owner_id, name', $$'c-b', 'pgtap-foreign-owner'$$)), 'ERROR 42501',
  'customers_insert_own: an insert that names the owner_id of another fails with 42501');
select is(pg_temp.rows_as('c-a', pg_temp.insert_sql('owner_id, name', $$'c-a', 'pgtap-own-owner'$$)), 'ERROR 42501',
  'customers_insert_own: an insert that names the own owner_id fails with 42501');
select is(pg_temp.rows_as('c-a', pg_temp.insert_sql('id, name', $$gen_random_uuid(), 'pgtap-own-id'$$)), 'ERROR 42501',
  'customers_insert_own: a self-chosen id fails with 42501');
select is(pg_temp.rows_as('c-a', pg_temp.insert_sql('created_at, name', $$now() - interval '10 years', 'pgtap-own-time'$$)),
  'ERROR 42501', 'customers_insert_own: a self-chosen created_at fails with 42501');

-- ===== AC-4: customers_update_own =====
select is(pg_temp.rows_as('c-a', $$update public.customers set name = 'pgtap-a-1-new', email = 'new@test.local', note = 'new note'
  where name = 'pgtap-a-1'$$), '1',
  'customers_update_own: a user changes name, email and note of an own row');
select is(
  pg_temp.scalar_as('c-a', $$select email || '|' || note from public.customers where name = 'pgtap-a-1-new'$$),
  'new@test.local|new note',
  'customers_update_own: the three new values are stored'
);
select is(pg_temp.rows_as('c-b', $$update public.customers set name = 'pgtap-taken' where name like 'pgtap-a-%'$$), '0',
  'customers_update_own: B changes 0 rows of A');
-- No where and no column read: the select policy does not apply, so the using of the update policy stands alone.
select is(pg_temp.rows_as('c-b', $$update public.customers set name = 'pgtap-taken'$$), '1',
  'customers_update_own: an update of B without a where touches only the one row of B');
select is(
  pg_temp.scalar_as('c-a', $$select string_agg(name, ',' order by name) from public.customers$$),
  'pgtap-a-1-new,pgtap-a-2,pgtap-a-delete',
  'customers_update_own: the rows of A are unchanged after the attempt of B'
);
select is(pg_temp.rows_as('c-a', $$update public.customers set owner_id = 'c-b' where name = 'pgtap-a-2'$$), 'ERROR 42501',
  'customers_update_own: changing owner_id fails with 42501');
select is(pg_temp.rows_as('c-a', $$update public.customers set id = gen_random_uuid() where name = 'pgtap-a-2'$$), 'ERROR 42501',
  'customers_update_own: changing id fails with 42501');
select is(pg_temp.rows_as('c-a', $$update public.customers set created_at = now() - interval '1 year' where name = 'pgtap-a-2'$$),
  'ERROR 42501', 'customers_update_own: changing created_at fails with 42501');

-- ===== AC-5: customers_delete_own =====
select is(pg_temp.rows_as('c-b', $$delete from public.customers where name like 'pgtap-a-%'$$), '0',
  'customers_delete_own: B deletes 0 rows of A');
-- No where and no column read: the using of the delete policy stands alone.
select is(pg_temp.rows_as('c-b', $$delete from public.customers$$), '1',
  'customers_delete_own: a delete of B without a where removes only the one row of B');
select is(pg_temp.scalar_as('c-a', $$select count(*)::text from public.customers$$), '3',
  'customers_delete_own: the three rows of A are still there after the attempt of B');
select is(pg_temp.rows_as('c-a', $$delete from public.customers where name = 'pgtap-a-delete'$$), '1',
  'customers_delete_own: a user deletes an own row');
select is(pg_temp.scalar_as('c-a', $$select string_agg(name, ',' order by name) from public.customers$$),
  'pgtap-a-1-new,pgtap-a-2', 'customers_delete_own: only that row is gone');

-- ===== AC-7: the CHECKs (equal to src/shared/limits.ts: 200, 254 and 2000) =====
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$''$$)), 'ERROR 23514',
  'public.customers: an empty name fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$'a'$$)), '1',
  'public.customers: a name of 1 character succeeds');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$repeat('a', 200)$$)), '1',
  'public.customers: a name of exactly 200 characters succeeds');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$repeat('a', 201)$$)), 'ERROR 23514',
  'public.customers: a name of 201 characters fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$'a' || chr(9) || 'b'$$)), 'ERROR 23514',
  'public.customers: a name with a tab fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$'a' || chr(10) || 'b'$$)), 'ERROR 23514',
  'public.customers: a name with a line break fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$'a' || chr(1) || 'b'$$)), 'ERROR 23514',
  'public.customers: a name with U+0001 fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$'a' || chr(31) || 'b'$$)), 'ERROR 23514',
  'public.customers: a name with U+001F fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$'a' || chr(127) || 'b'$$)), 'ERROR 23514',
  'public.customers: a name with DEL fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$'a' || chr(128) || 'b'$$)), 'ERROR 23514',
  'public.customers: a name with the first C1 character fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$'a' || chr(159) || 'b'$$)), 'ERROR 23514',
  'public.customers: a name with the last C1 character fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name', $$'a ~' || chr(160) || 'b'$$)), '1',
  'public.customers: a name with space, tilde and a no-break space (next to the control ranges) succeeds');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name, email', $$'k', ''$$)), 'ERROR 23514',
  'public.customers: an empty email fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name, email', $$'k', 'a'$$)), '1',
  'public.customers: an email of 1 character succeeds (the format is checked by the contract only)');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name, email', $$'k', repeat('a', 254)$$)), '1',
  'public.customers: an email of exactly 254 characters succeeds');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name, email', $$'k', repeat('a', 255)$$)), 'ERROR 23514',
  'public.customers: an email of 255 characters fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name, note', $$'k', ''$$)), 'ERROR 23514',
  'public.customers: an empty note fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name, note', $$'k', repeat('a', 2000)$$)), '1',
  'public.customers: a note of exactly 2000 characters succeeds');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name, note', $$'k', repeat('a', 2001)$$)), 'ERROR 23514',
  'public.customers: a note of 2001 characters fails with 23514');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name, note', $$'k', 'a' || chr(13) || chr(10) || chr(9) || 'b'$$)), '1',
  'public.customers: a note with line breaks and tabs succeeds');
select is(pg_temp.rows_as('c-k', pg_temp.insert_sql('name, email, note', $$'k', null, null$$)), '1',
  'public.customers: null for email and note succeeds');
select is(pg_temp.rows_as('c-k', $$update public.customers set name = 'a' || chr(9) || 'b' where name = 'a'$$), 'ERROR 23514',
  'public.customers: the CHECKs hold on update too');

-- ===== AC-8: the cascade from better_auth."user" =====
select is(pg_temp.rows_as('c-c', pg_temp.insert_sql('name', $$'pgtap-c-1'$$)), '1',
  'customers_insert_own: user C inserts a first row');
select is(pg_temp.rows_as('c-c', pg_temp.insert_sql('name', $$'pgtap-c-2'$$)), '1',
  'customers_insert_own: user C inserts a second row');
select is(pg_temp.scalar_as('c-c', $$select count(*)::text from public.customers$$), '2',
  'customers_select_own: C sees both rows before the account goes');
delete from better_auth."user" where id = 'c-c';
select is(pg_temp.scalar_as('c-c', $$select count(*)::text from public.customers$$), '0',
  'public.customers: all rows of a deleted account go with it (on delete cascade)');
select is(pg_temp.scalar_as('c-a', $$select count(*)::text from public.customers$$), '2',
  'public.customers: the rows of another account stay');

-- ===== AC-9: retention catalogue (app.retention) =====
select is(
  pg_temp.scalar_role('app_definer', $$select count(*)::text from app.retention r where r.table_name = 'public.customers'::regclass$$),
  '1',
  'app.retention: one row for public.customers'
);
select is(
  pg_temp.scalar_role('app_definer', $$select coalesce(r.time_column::text, 'null') || '|' || coalesce(r.keep::text, 'null') || '|' || r.purger
    from app.retention r where r.table_name = 'public.customers'::regclass$$),
  'null|null|app',
  'app.retention: public.customers has no time column, no period and purger app'
);

-- ===== The with check of the policies on its own: with the column privilege granted (rolled back), only the policy is left =====
grant insert (owner_id), update (owner_id) on public.customers to app_authenticated;
select is(pg_temp.rows_as('c-a', pg_temp.insert_sql('owner_id, name', $$'c-a', 'pgtap-check-own'$$)), '1',
  'customers_insert_own: with the column privilege, a row with the own owner_id passes the with check');
select is(pg_temp.rows_as('c-a', pg_temp.insert_sql('owner_id, name', $$'c-b', 'pgtap-check-foreign'$$)), 'ERROR 42501',
  'customers_insert_own: with the column privilege, a row for another user is refused by the with check');
select is(pg_temp.rows_as('c-a', $$update public.customers set owner_id = 'c-a' where name = 'pgtap-a-2'$$), '1',
  'customers_update_own: with the column privilege, keeping the own owner_id passes the with check');
-- No where: a column read would bring in the select policy, which refuses the new row on its own.
select is(pg_temp.rows_as('c-a', $$update public.customers set owner_id = 'c-b'$$), 'ERROR 42501',
  'customers_update_own: with the column privilege, giving a row to another user is refused by the with check');

select * from finish();
rollback;
