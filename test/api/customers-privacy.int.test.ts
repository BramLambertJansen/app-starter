import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, test } from 'vitest';
import { z } from 'zod';
import { UserId } from '../../src/core/shared/ids.ts';
import type { Browser } from '../auth/harness.ts';
import { createAccountTestApp } from './account-harness.ts';

// The customers of a user as their own data (spec docs/specs/customers.md, customers/AC-48 to AC-51): the export of
// one's own data and the deletion of an account. Real stack; the rows go in as the user themselves.
const LANG = 120_000;
const t = createAccountTestApp();
afterAll(async () => {
  await t.close();
});

const actorOf = (userId: string) => ({ userId: UserId.parse(userId), sessionStrength: 'password' as const });

interface Seed {
  readonly name: string;
  readonly email: string | null;
  readonly note: string | null;
}

// One row per transaction, so each row gets a later created_at than the one before.
async function seed(userId: string, row: Seed): Promise<void> {
  await t.withUser(actorOf(userId), async (tx) => {
    await tx.execute(
      sql`insert into public.customers (name, email, note) values (${row.name}, ${row.email}, ${row.note})`,
    );
  });
}

// The names of the rows this id owns, as that user (RLS).
async function namesOf(userId: string): Promise<string[]> {
  const result = await t.withUser(actorOf(userId), (tx) =>
    tx.execute(sql`select name from public.customers order by created_at, id`),
  );
  return z
    .array(z.object({ name: z.string() }))
    .parse(result.rows)
    .map((row) => row.name);
}

async function withCustomer(role: 'user' | 'admin', name: string) {
  const account = await t.account(role, `Customers of ${name}`);
  await seed(account.userId, { name, email: null, note: null });
  return account;
}

const klantSchema = z
  .object({ naam: z.string(), email: z.string().nullable(), notitie: z.string().nullable(), aangemaakt: z.string() })
  .strict();

async function exportOf(browser: Browser) {
  const response = await t.call(browser, 'GET /api/me/export');
  expect(response.status).toBe(200);
  const text = await response.text();
  const body = z.looseObject({ app: z.record(z.string(), z.unknown()) }).parse(JSON.parse(text));
  return { text, klanten: body.app['klanten'] };
}

// The assertion first: without the exporter the test fails on the missing key, not in the parser.
function asKlanten(value: unknown): z.infer<typeof klantSchema>[] {
  expect(value, 'app.klanten in the export').toBeDefined();
  return klantSchema.array().parse(value);
}

describe('GET /api/me/export: the customers of the user', { timeout: LANG }, () => {
  test('customers/AC-48: app.klanten holds each own customer as { naam, email, notitie, aangemaakt }, oldest first', async () => {
    const user = await t.account('user', 'Exporter');
    const start = Date.now();
    await seed(user.userId, { name: 'Zed', email: 'zed@example.test', note: 'line one\nline two' });
    await seed(user.userId, { name: 'Amy', email: null, note: null });

    const klanten = asKlanten((await exportOf(user.browser)).klanten);

    expect(klanten.map(({ naam, email, notitie }) => ({ naam, email, notitie }))).toStrictEqual([
      { naam: 'Zed', email: 'zed@example.test', notitie: 'line one\nline two' },
      { naam: 'Amy', email: null, notitie: null },
    ]);
    const [first = Number.NaN, second = Number.NaN] = klanten.map((klant) => Date.parse(klant.aangemaakt));
    // A margin for the clock of the database against that of the test.
    expect(first).toBeGreaterThan(start - 60_000);
    expect(second).toBeGreaterThanOrEqual(first);
    expect(second).toBeLessThan(Date.now() + 60_000);
  });

  test('customers/AC-49: without customers app.klanten is an empty list', async () => {
    const user = await t.account('user', 'No Customers');

    expect((await exportOf(user.browser)).klanten).toStrictEqual([]);
  });

  test('customers/AC-50: the export of a user holds no customer of another user', async () => {
    const a = await withCustomer('user', 'customer-of-giraffe');
    const b = await withCustomer('user', 'customer-of-walrus');

    const exportA = await exportOf(a.browser);

    expect(asKlanten(exportA.klanten).map((klant) => klant.naam)).toStrictEqual(['customer-of-giraffe']);
    expect(exportA.text).not.toContain('customer-of-walrus');
    expect((await exportOf(b.browser)).text).toContain('customer-of-walrus');
  });

  test('customers/AC-50: the export of an admin with MFA holds no customer of a user either', async () => {
    const user = await withCustomer('user', 'customer-of-otter');
    const admin = await withCustomer('admin', 'customer-of-badger');
    await t.enableTotp(admin.browser);

    const exported = await exportOf(admin.browser);

    expect(asKlanten(exported.klanten).map((klant) => klant.naam)).toStrictEqual(['customer-of-badger']);
    expect(exported.text).not.toContain('customer-of-otter');
    expect(await namesOf(user.userId)).toStrictEqual(['customer-of-otter']);
  });
});

describe('DELETE /api/accounts/:id and customers', { timeout: LANG }, () => {
  test('customers/AC-51: deleting an account by an admin with MFA removes its customers and keeps those of another', async () => {
    const admin = await t.account('admin', 'Admin');
    await t.enableTotp(admin.browser);
    const target = await withCustomer('user', 'first of target');
    await seed(target.userId, { name: 'second of target', email: null, note: null });
    const other = await withCustomer('user', 'of the other');
    expect(await namesOf(target.userId)).toStrictEqual(['first of target', 'second of target']);

    const response = await t.call(admin.browser, `DELETE /api/accounts/${target.userId}`);

    expect([response.status, await response.json()]).toStrictEqual([200, null]);
    expect(await namesOf(target.userId)).toStrictEqual([]);
    expect(await namesOf(other.userId)).toStrictEqual(['of the other']);
  });
});
