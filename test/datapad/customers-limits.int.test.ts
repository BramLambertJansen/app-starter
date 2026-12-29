import pg from 'pg';
import { afterAll, afterEach, beforeEach, describe, expect, test } from 'vitest';
import { z } from 'zod';
import { customersCreateInput } from '../../src/shared/contracts/customers.ts';
import { MAX_CUSTOMER_NAME_LENGTH, MAX_CUSTOMER_NOTE_LENGTH, MAX_EMAIL_LENGTH } from '../../src/shared/limits.ts';
import { hasNul } from '../../src/shared/text-characters.ts';
import { required } from '../auth/harness.ts';

// The limits in src/shared/limits.ts equal the CHECK values of public.customers, and the contract accepts no text that
// the table refuses (spec docs/specs/customers.md, customers/AC-10 and AC-11; shape: files-limits.int.test.ts). The rows
// go in as the user themselves (SET LOCAL ROLE app_authenticated in a transaction that rolls back). `pnpm test:db`.
const LANG = 120_000;
const pool = new pg.Pool({ connectionString: required('MIGRATOR_DATABASE_URL'), max: 1 });
let client: pg.PoolClient;
beforeEach(async () => {
  client = await pool.connect();
  await client.query('begin');
  await client.query(
    `insert into better_auth."user" (id, name, email, "emailVerified") values ('customers-limits', 'Limits', 'customers-limits@test.local', true)`,
  );
});
afterEach(async () => {
  try {
    await client.query('rollback');
  } finally {
    client.release();
  }
});
afterAll(async () => {
  await pool.end();
});

const sqlstate = z.object({ code: z.string() });

// Runs a query in a savepoint that is always rolled back; returns 'ok' or the sqlstate.
async function stateOf(text: string, values: readonly (string | null)[]): Promise<string> {
  await client.query('savepoint attempt');
  try {
    await client.query(text, [...values]);
    return 'ok';
  } catch (error) {
    const parsed = sqlstate.safeParse(error);
    return parsed.success ? parsed.data.code : 'unknown';
  } finally {
    await client.query('rollback to savepoint attempt');
  }
}

async function asUser(): Promise<void> {
  await client.query('set local role app_authenticated');
  await client.query("select set_config('app.user_id', 'customers-limits', true)");
}

const insertState = (row: { name?: string; email?: string | null; note?: string | null }): Promise<string> =>
  stateOf('insert into public.customers (name, email, note) values ($1, $2, $3)', [
    row.name ?? 'a',
    row.email ?? null,
    row.note ?? null,
  ]);

describe('limits.ts and the CHECKs of public.customers (customers/AC-10)', () => {
  test('customers/AC-10: the length CHECKs name MAX_CUSTOMER_NAME_LENGTH, MAX_EMAIL_LENGTH and MAX_CUSTOMER_NOTE_LENGTH', async () => {
    const { rows } = await client.query<{ name: string; def: string }>(
      "select conname as name, pg_get_constraintdef(oid) as def from pg_constraint where conrelid = 'public.customers'::regclass and contype = 'c'",
    );
    const defs = new Map(rows.map((row) => [row.name, row.def]));

    expect(defs.get('customers_name_length')).toContain(`<= ${String(MAX_CUSTOMER_NAME_LENGTH)})`);
    expect(defs.get('customers_email_length')).toContain(`<= ${String(MAX_EMAIL_LENGTH)})`);
    expect(defs.get('customers_note_length')).toContain(`<= ${String(MAX_CUSTOMER_NOTE_LENGTH)})`);
  });

  test('customers/AC-10: a value of exactly the limit succeeds and one character more fails with 23514', async () => {
    await asUser();

    expect(await insertState({ name: 'a'.repeat(MAX_CUSTOMER_NAME_LENGTH) })).toBe('ok');
    expect(await insertState({ name: 'a'.repeat(MAX_CUSTOMER_NAME_LENGTH + 1) })).toBe('23514');
    expect(await insertState({ email: 'a'.repeat(MAX_EMAIL_LENGTH) })).toBe('ok');
    expect(await insertState({ email: 'a'.repeat(MAX_EMAIL_LENGTH + 1) })).toBe('23514');
    expect(await insertState({ note: 'a'.repeat(MAX_CUSTOMER_NOTE_LENGTH) })).toBe('ok');
    expect(await insertState({ note: 'a'.repeat(MAX_CUSTOMER_NOTE_LENGTH + 1) })).toBe('23514');
  });
});

// Each code point U+0000 to U+00A0, U+2028, a lone surrogate and an emoji; alone and between two letters (alone, the
// contract's trim removes white space).
const CHARACTERS = [
  ...Array.from({ length: 0xa1 }, (_, code) => String.fromCodePoint(code)),
  '\u2028',
  '\ud800',
  '\u{1f600}',
];
const TEXTS = CHARACTERS.flatMap((char) => [char, `a${char}b`]);

// The longest values on both sides of the limits, also in characters of two UTF-16 units.
const LONG_NAMES = ['a'.repeat(200), 'a'.repeat(201), '\u{1f600}'.repeat(100), '\u{1f600}'.repeat(101)];
const LONG_NOTES = ['a'.repeat(2000), 'a'.repeat(2001), '\u{1f600}'.repeat(1000), '\u{1f600}'.repeat(1001)];

describe('generated text against Postgres (customers/AC-11)', { timeout: LANG }, () => {
  test('customers/AC-11: hasNul is true exactly when Postgres refuses the value as text', async () => {
    const refused: string[] = [];
    for (const text of TEXTS) {
      if ((await stateOf('select $1::text', [text])) !== 'ok') refused.push(JSON.stringify(text));
    }
    // By hand: Postgres refuses only the two texts with a NUL (a lone surrogate arrives as U+FFFD).
    expect(refused).toStrictEqual(['"\\u0000"', '"a\\u0000b"']);

    expect(TEXTS.filter((text) => hasNul(text)).map((text) => JSON.stringify(text))).toStrictEqual(refused);
  });

  test('customers/AC-11: every name that the contract accepts is accepted by the table', async () => {
    await asUser();
    const refused: string[] = [];
    const accepted: string[] = [];
    for (const text of [...TEXTS, ...LONG_NAMES]) {
      const parsed = customersCreateInput.safeParse({ name: text });
      if (!parsed.success) continue;
      accepted.push(text);
      const state = await insertState({ name: parsed.data.name });
      if (state !== 'ok') refused.push(`${JSON.stringify(text)}: ${state}`);
    }

    expect(refused).toStrictEqual([]);
    // The check above proves something only when the contract accepts the ordinary texts.
    expect(accepted).toContain('a b');
    expect(accepted).toContain('a\u{1f600}b');
    expect(accepted).toContain('a'.repeat(200));
  });

  test('customers/AC-11: every note that the contract accepts is accepted by the table', async () => {
    await asUser();
    const refused: string[] = [];
    const accepted: string[] = [];
    for (const text of [...TEXTS, ...LONG_NOTES]) {
      const parsed = customersCreateInput.safeParse({ name: 'a', note: text });
      if (!parsed.success) continue;
      accepted.push(text);
      const state = await insertState({ note: parsed.data.note ?? null });
      if (state !== 'ok') refused.push(`${JSON.stringify(text).slice(0, 40)}: ${state}`);
    }

    expect(refused).toStrictEqual([]);
    expect(accepted).toContain('a\nb');
    expect(accepted).toContain('a\tb');
    expect(accepted).toContain('a'.repeat(2000));
  });
});
