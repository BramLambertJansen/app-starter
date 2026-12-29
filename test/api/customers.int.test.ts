import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, test } from 'vitest';
import { z } from 'zod';
import { buildApp } from '../../src/api/app.ts';
import { createServices } from '../../src/api/services.ts';
import { authGateway } from '../../src/core/api/auth/index.ts';
import { UserId } from '../../src/core/shared/ids.ts';
import { APP_ORIGIN, Browser } from '../auth/harness.ts';
import { createSecurityFixtures } from '../security/fixtures.ts';

// Customers (spec docs/specs/customers.md, customers/AC-13 to AC-47 and AC-76): the four routes against the real stack
// (Postgres with RLS, Better Auth, Mailpit), no mocks. Real accounts with real sessions; what a test commits belongs to
// its own account. Rows that only set a scene go in directly as the user themselves, so a test fails on the route it is
// about. Responses are read with local zod schemas (no import of the contract): the test checks the behaviour.
const LANG = 120_000;
const t = createSecurityFixtures();
afterAll(async () => {
  await t.close();
});

const UUID = '6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b';

interface Account {
  readonly userId: string;
  readonly browser: Browser;
}

const itemSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    email: z.string().nullable(),
    note: z.string().nullable(),
    createdAt: z.string(),
  })
  .strict();
const listSchema = z.object({ items: z.array(itemSchema), nextCursor: z.string().nullable() }).strict();
const createdSchema = z.object({ id: z.uuid() }).strict();
const errorBody = z.object({ code: z.string(), requestId: z.string() }).strict();

const newUser = (): Promise<Account> => t.account('user');

const once = <T>(make: () => Promise<T>) => {
  let promise: Promise<T> | undefined;
  return () => (promise ??= make());
};
const adminMfa = once(async () => {
  const admin = await t.account('admin');
  await t.enableTotp(admin.browser);
  return admin;
});
const adminZonderMfa = once((): Promise<Account> => t.account('admin'));
const zonderRol = once((): Promise<Account> => t.actor('zonderRol', 'lezen'));
const geenSessie = once((): Promise<Account> => t.actor('geenSessie', 'lezen'));

const call = (who: Account, route: string, body?: unknown) =>
  t.callWith(who.browser, route, body === undefined ? {} : { body });

// The error of a response: status and code, and the shape is exactly { code, requestId }. A 200 gives its own text.
async function failure(response: Response): Promise<{ status: number; code: string }> {
  const text = await response.text();
  const body = errorBody.safeParse(JSON.parse(text));
  return { status: response.status, code: body.success ? body.data.code : text };
}

const VALIDATION = { status: 400, code: 'VALIDATION' };
const UNAUTHENTICATED = { status: 401, code: 'UNAUTHENTICATED' };
const FORBIDDEN = { status: 403, code: 'FORBIDDEN' };
const MFA_REQUIRED = { status: 403, code: 'MFA_REQUIRED' };
const NOT_FOUND = { status: 404, code: 'NOT_FOUND' };
const RATE_LIMITED = { status: 429, code: 'RATE_LIMITED' };

async function ok(response: Response): Promise<unknown> {
  expect(response.status, await response.clone().text()).toBe(200);
  return response.json();
}

async function create(who: Account, body: Record<string, unknown>): Promise<string> {
  return createdSchema.parse(await ok(await call(who, 'POST /api/customers', body))).id;
}

async function list(who: Account, query = ''): Promise<z.infer<typeof listSchema>> {
  return listSchema.parse(await ok(await call(who, `GET /api/customers${query}`)));
}

const names = async (who: Account, query = ''): Promise<string[]> =>
  (await list(who, query)).items.map((item) => item.name);

const actorOf = (userId: string) => ({ userId: UserId.parse(userId), sessionStrength: 'password' as const });

interface Seed {
  readonly name: string;
  readonly email?: string | null;
  readonly note?: string | null;
}

// One row, in its own transaction (so each row gets a later created_at than the one before).
async function seed(who: Account, row: Seed): Promise<string> {
  const result = await t.withUser(actorOf(who.userId), (tx) =>
    tx.execute(
      sql`insert into public.customers (name, email, note)
          values (${row.name}, ${row.email ?? null}, ${row.note ?? null}) returning id::text as id`,
    ),
  );
  return createdSchema.parse(result.rows[0]).id;
}

// Several rows in one statement, so one transaction: they all get the same created_at.
async function seedTogether(who: Account, count: number): Promise<void> {
  await t.withUser(actorOf(who.userId), (tx) =>
    tx.execute(sql`insert into public.customers (name) select 'row ' || g from generate_series(1, ${count}::int) g`),
  );
}

const rowSchema = z.object({
  id: z.string(),
  owner_id: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  note: z.string().nullable(),
  created_at: z.string(),
});

// The rows that this user owns (via RLS as themselves), time as text so "unchanged" is a comparison.
async function rowsOf(who: Account): Promise<z.infer<typeof rowSchema>[]> {
  const result = await t.withUser(actorOf(who.userId), (tx) =>
    tx.execute(
      sql`select id::text as id, owner_id, name, email, note, created_at::text as created_at
          from public.customers order by created_at, id`,
    ),
  );
  return rowSchema.array().parse(result.rows);
}

const fieldsOf = async (who: Account) => (await rowsOf(who)).map(({ name, email, note }) => ({ name, email, note }));

const emptyFields = { email: '', note: '' };
const patchBody = (name: string, extra: Record<string, unknown> = {}) => ({ name, ...emptyFields, ...extra });

// A valid email address of exactly this length (at least 202).
const emailOfLength = (length: number) =>
  `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(length - 197)}.com`;

const routesOn = (id: string) =>
  [
    ['GET /api/customers', undefined],
    ['POST /api/customers', { name: 'New' }],
    [`PATCH /api/customers/${id}`, patchBody('Changed')],
    [`DELETE /api/customers/${id}`, undefined],
  ] as const;

// ---------------------------------------------------------------------------------------------------------------------
describe('customers: who may call the routes (AC-13 to AC-15)', { timeout: LANG }, () => {
  test('customers/AC-13: without a session each of the four routes gives 401 UNAUTHENTICATED', async () => {
    const anonymous = await geenSessie();
    for (const [route, body] of routesOn(UUID)) {
      expect(await failure(await call(anonymous, route, body)), route).toStrictEqual(UNAUTHENTICATED);
    }
  });

  test.each([
    ['customers/AC-14: an account without a role', zonderRol, FORBIDDEN],
    ['customers/AC-15: an admin without MFA', adminZonderMfa, MFA_REQUIRED],
  ] as const)(
    '%s gets the fixed code on each of the four routes, and nothing is stored or changed',
    async (_naam, wie, expected) => {
      const account = await wie();
      // An own row, so that a route that does run would change or delete something.
      const id = await seed(account, { name: 'Kept', email: 'kept@example.test', note: 'kept' });
      const before = await rowsOf(account);
      expect(before.map((row) => row.id)).toContain(id);

      for (const [route, body] of routesOn(id)) {
        expect(await failure(await call(account, route, body)), route).toStrictEqual(expected);
      }
      expect(await rowsOf(account)).toStrictEqual(before);
    },
  );
});

describe('customers: create and its input (AC-16 to AC-25)', { timeout: LANG }, () => {
  test('customers/AC-16: POST gives exactly { id } and the list then holds name, email, note and createdAt', async () => {
    const user = await newUser();
    const body = { name: 'Ada Lovelace', email: 'ada@example.test', note: 'First customer' };
    const start = Date.now();

    const id = await create(user, body);

    const { items } = await list(user);
    expect(items).toStrictEqual([{ id, ...body, createdAt: items[0]?.createdAt }]);
    const createdAt = items[0]?.createdAt ?? '';
    expect(createdAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,6})?(Z|[+-]\d\d:\d\d)$/);
    // A margin for the clock of the database against that of the test.
    expect(Date.parse(createdAt)).toBeGreaterThan(start - 60_000);
    expect(Date.parse(createdAt)).toBeLessThan(Date.now() + 60_000);
    expect((await rowsOf(user)).map((row) => row.owner_id)).toStrictEqual([user.userId]);
  });

  test.each([
    ['omitted', {}],
    ['empty', { email: '', note: '' }],
    ['only spaces', { email: '   ', note: '   ' }],
  ])('customers/AC-17: email and note that are %s are stored and returned as null', async (_label, extra) => {
    const user = await newUser();

    await create(user, { name: 'No details', ...extra });

    expect(await fieldsOf(user)).toStrictEqual([{ name: 'No details', email: null, note: null }]);
    expect((await list(user)).items[0]).toMatchObject({ email: null, note: null });
  });

  test('customers/AC-18: spaces around name, email and note are removed before storing', async () => {
    const user = await newUser();

    await create(user, { name: '  Ada  ', email: ' ada@example.test ', note: '  two  words  ' });

    expect(await fieldsOf(user)).toStrictEqual([{ name: 'Ada', email: 'ada@example.test', note: 'two  words' }]);
  });

  test('customers/AC-18: the limits are checked after the spaces are removed, on POST and on PATCH', async () => {
    const user = await newUser();
    const full = { name: 'n'.repeat(200), email: emailOfLength(254), note: 'o'.repeat(2000) };
    const padded = { name: `  ${full.name}  `, email: `  ${full.email}  `, note: `  ${full.note}  ` };

    const id = await create(user, padded);
    expect(await fieldsOf(user)).toStrictEqual([full]);

    // Other stored values first, so that "stored" and "unchanged" differ.
    const other = { name: 'Before', email: 'before@example.test', note: 'before' };
    await ok(await call(user, `PATCH /api/customers/${id}`, other));
    expect(await fieldsOf(user)).toStrictEqual([other]);

    await ok(await call(user, `PATCH /api/customers/${id}`, padded));
    expect(await fieldsOf(user)).toStrictEqual([full]);
  });

  test('customers/AC-19: a name that is missing, empty, only spaces or 201 characters gives VALIDATION; 1 and 200 succeed', async () => {
    const user = await newUser();
    for (const body of [{}, { name: '' }, { name: '   ' }, { name: 'x'.repeat(201) }]) {
      expect(await failure(await call(user, 'POST /api/customers', body)), JSON.stringify(body)).toStrictEqual(
        VALIDATION,
      );
    }
    expect(await rowsOf(user)).toStrictEqual([]);

    await create(user, { name: 'x' });
    await create(user, { name: 'y'.repeat(200) });
    expect((await rowsOf(user)).map((row) => row.name)).toStrictEqual(['x', 'y'.repeat(200)]);
  });

  test('customers/AC-20: every control character between other characters gives VALIDATION (C0, DEL, C1)', async () => {
    const codes = [...Array.from({ length: 32 }, (_, code) => code), ...Array.from({ length: 33 }, (_, i) => 127 + i)];
    // Two accounts: at most 60 writes per user per minute.
    const users = [await newUser(), await newUser()] as const;
    for (const [index, code] of codes.entries()) {
      const who = index < 40 ? users[0] : users[1];
      const response = await call(who, 'POST /api/customers', { name: `a${String.fromCharCode(code)}b` });
      expect(await failure(response), `U+${code.toString(16)}`).toStrictEqual(VALIDATION);
    }
    expect(await rowsOf(users[0])).toStrictEqual([]);

    // Beside the ranges: a space and a no-break space are ordinary characters.
    await create(users[1], { name: 'a b\u00a0c~' });
    expect((await rowsOf(users[1])).map((row) => row.name)).toStrictEqual(['a b\u00a0c~']);
  });

  test('customers/AC-20: a control character in the name gives VALIDATION on PATCH too and changes nothing', async () => {
    const user = await newUser();
    const id = await seed(user, { name: 'Before' });

    for (const name of ['a\tb', 'a\u0000b', 'a\u0085b']) {
      expect(await failure(await call(user, `PATCH /api/customers/${id}`, patchBody(name)))).toStrictEqual(VALIDATION);
    }
    expect((await rowsOf(user)).map((row) => row.name)).toStrictEqual(['Before']);
    await ok(await call(user, `PATCH /api/customers/${id}`, patchBody('a b')));
  });

  test('customers/AC-21: an invalid address or a valid one of 255 characters gives VALIDATION; 254 succeeds', async () => {
    const user = await newUser();
    expect(emailOfLength(254)).toHaveLength(254);
    const refused = [
      'ada',
      'ada@',
      '@example.test',
      'ada@@example.test',
      'a da@example.test',
      'ád@example.test',
      emailOfLength(255),
    ];
    for (const email of refused) {
      const response = await call(user, 'POST /api/customers', { name: 'x', email });
      expect(await failure(response), email).toStrictEqual(VALIDATION);
    }
    expect(await rowsOf(user)).toStrictEqual([]);

    await create(user, { name: 'long', email: emailOfLength(254) });
    await create(user, { name: 'upper', email: 'Ada.Lovelace@Example.TEST' });
    expect((await rowsOf(user)).map((row) => row.email)).toStrictEqual([
      emailOfLength(254),
      'Ada.Lovelace@Example.TEST',
    ]);
  });

  test('customers/AC-21: an invalid or too long email address gives VALIDATION on PATCH too and changes nothing', async () => {
    const user = await newUser();
    const id = await seed(user, { name: 'Before', email: 'before@example.test' });

    for (const email of ['ada@', emailOfLength(255)]) {
      const response = await call(user, `PATCH /api/customers/${id}`, patchBody('After', { email }));
      expect(await failure(response), email).toStrictEqual(VALIDATION);
    }
    expect((await rowsOf(user)).map((row) => row.email)).toStrictEqual(['before@example.test']);
    await ok(await call(user, `PATCH /api/customers/${id}`, patchBody('After', { email: emailOfLength(254) })));
  });

  test('customers/AC-22: a note of 2001 characters gives VALIDATION; 2000 with line breaks and tabs comes back unchanged', async () => {
    const user = await newUser();
    const note = `${'first line\r\n\tsecond\n'.padEnd(1999, 'x')}z`;
    expect(note).toHaveLength(2000);

    expect(await failure(await call(user, 'POST /api/customers', { name: 'x', note: `${note}z` }))).toStrictEqual(
      VALIDATION,
    );
    expect(await rowsOf(user)).toStrictEqual([]);

    const id = await create(user, { name: 'x', note });
    expect((await list(user)).items[0]?.note).toBe(note);

    const tooLong = await call(user, `PATCH /api/customers/${id}`, patchBody('x', { note: `${note}z` }));
    expect(await failure(tooLong)).toStrictEqual(VALIDATION);
    expect((await rowsOf(user))[0]?.note).toBe(note);
  });

  test('customers/AC-23: a note with a NUL gives VALIDATION, not 500, on POST and on PATCH', async () => {
    const user = await newUser();
    const id = await seed(user, { name: 'x', note: 'before' });

    expect(await failure(await call(user, 'POST /api/customers', { name: 'y', note: 'a\u0000b' }))).toStrictEqual(
      VALIDATION,
    );
    const patched = await call(user, `PATCH /api/customers/${id}`, patchBody('x', { note: 'a\u0000b' }));
    expect(await failure(patched)).toStrictEqual(VALIDATION);
    expect(await fieldsOf(user)).toStrictEqual([{ name: 'x', email: null, note: 'before' }]);

    await create(user, { name: 'y', note: 'a\u0001b' });
    expect((await rowsOf(user)).map((row) => row.note)).toStrictEqual(['before', 'a\u0001b']);
  });

  test('customers/AC-24: a name of 100 emoji succeeds and one of 101 gives VALIDATION', async () => {
    const user = await newUser();
    const emoji = '\u{1f600}';

    expect(await failure(await call(user, 'POST /api/customers', { name: emoji.repeat(101) }))).toStrictEqual(
      VALIDATION,
    );
    await create(user, { name: emoji.repeat(100) });
    expect((await rowsOf(user)).map((row) => row.name)).toStrictEqual([emoji.repeat(100)]);
  });

  // Each of these differs in one field from the valid body { name: 'x', email: '', note: '' }.
  const refusedFields: [string, Record<string, unknown>][] = [
    ['ownerId', { ownerId: 'x' }],
    ['owner_id', { owner_id: 'x' }],
    ['createdAt', { createdAt: '2020-01-01T00:00:00Z' }],
    ['an unknown field', { extra: 1 }],
    ['a name that is a number', { name: 1 }],
    ['a name that is null', { name: null }],
    ['an email that is a number', { email: 1 }],
    ['a note that is a boolean', { note: true }],
    ['an email that is null', { email: null }],
    ['a note that is null', { note: null }],
  ];

  test.each(refusedFields)('customers/AC-25: %s gives VALIDATION and nothing is stored', async (_label, extra) => {
    const user = await newUser();
    const id = await seed(user, { name: 'Before', email: 'before@example.test', note: 'before' });
    const before = await rowsOf(user);

    const posted = await call(user, 'POST /api/customers', { ...patchBody('x'), ...extra });
    expect(await failure(posted)).toStrictEqual(VALIDATION);
    const patched = await call(user, `PATCH /api/customers/${id}`, { ...patchBody('x'), ...extra });
    expect(await failure(patched)).toStrictEqual(VALIDATION);
    expect(await rowsOf(user)).toStrictEqual(before);

    await create(user, patchBody('x'));
    expect(await rowsOf(user)).toHaveLength(2);
  });
});

describe('customers: edit and delete (AC-26 to AC-32)', { timeout: LANG }, () => {
  test('customers/AC-26: PATCH stores the three fields and leaves id, createdAt and the place in the list unchanged', async () => {
    const user = await newUser();
    await seed(user, { name: 'first' });
    const id = await seed(user, { name: 'second', email: 'old@example.test', note: 'old' });
    await seed(user, { name: 'third' });
    const before = (await rowsOf(user)).find((row) => row.id === id);
    const listedBefore = (await list(user)).items;

    const body = { name: 'second changed', email: 'new@example.test', note: 'new' };
    expect(await ok(await call(user, `PATCH /api/customers/${id}`, body))).toBeNull();

    expect((await rowsOf(user)).find((row) => row.id === id)).toStrictEqual({ ...before, ...body });
    expect((await list(user)).items).toStrictEqual(
      listedBefore.map((item) => (item.id === id ? { ...item, ...body } : item)),
    );
    expect(listedBefore.map((item) => item.name)).toStrictEqual(['third', 'second', 'first']);
  });

  test.each([
    ['empty strings', ''],
    ['only spaces', '   '],
  ])('customers/AC-27: PATCH with %s for email and note sets both to null', async (_label, value) => {
    const user = await newUser();
    const id = await seed(user, { name: 'x', email: 'x@example.test', note: 'a note' });

    await ok(await call(user, `PATCH /api/customers/${id}`, { name: 'x', email: value, note: value }));

    expect(await fieldsOf(user)).toStrictEqual([{ name: 'x', email: null, note: null }]);
  });

  test('customers/AC-28: PATCH without name, without email or without note gives VALIDATION and changes nothing', async () => {
    const user = await newUser();
    const id = await seed(user, { name: 'Before', email: 'before@example.test', note: 'before' });
    const before = await rowsOf(user);
    const full = { name: 'After', email: 'after@example.test', note: 'after' };

    for (const body of [
      { email: full.email, note: full.note },
      { name: full.name, note: full.note },
      { name: full.name, email: full.email },
    ]) {
      const response = await call(user, `PATCH /api/customers/${id}`, body);
      expect(await failure(response), Object.keys(body).join()).toStrictEqual(VALIDATION);
    }
    expect(await rowsOf(user)).toStrictEqual(before);

    await ok(await call(user, `PATCH /api/customers/${id}`, full));
    expect(await fieldsOf(user)).toStrictEqual([full]);
  });

  test('customers/AC-29: DELETE takes the customer out of the list; a second DELETE and a PATCH then give NOT_FOUND', async () => {
    const user = await newUser();
    await seed(user, { name: 'stays' });
    const id = await seed(user, { name: 'goes' });
    expect(await names(user)).toStrictEqual(['goes', 'stays']);

    expect(await ok(await call(user, `DELETE /api/customers/${id}`))).toBeNull();

    expect(await names(user)).toStrictEqual(['stays']);
    expect(await failure(await call(user, `DELETE /api/customers/${id}`))).toStrictEqual(NOT_FOUND);
    expect(await failure(await call(user, `PATCH /api/customers/${id}`, patchBody('back')))).toStrictEqual(NOT_FOUND);
    expect((await rowsOf(user)).map((row) => row.name)).toStrictEqual(['stays']);
  });

  test.each(['abc', '..%2F..%2Fx', '%00', `${UUID}x`])(
    'customers/AC-30: PATCH and DELETE with id %s give VALIDATION',
    async (id) => {
      const user = await newUser();

      expect(await failure(await call(user, `PATCH /api/customers/${id}`, patchBody('x')))).toStrictEqual(VALIDATION);
      expect(await failure(await call(user, `DELETE /api/customers/${id}`))).toStrictEqual(VALIDATION);
      // The nearest valid id is unknown, not refused.
      expect(await failure(await call(user, `DELETE /api/customers/${UUID}`))).toStrictEqual(NOT_FOUND);
    },
  );

  test('customers/AC-31: PATCH and DELETE by B on a customer of A give the same NOT_FOUND as an unknown id and change nothing', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const id = await seed(a, { name: 'of A', email: 'a@example.test', note: 'secret' });
    const before = await rowsOf(a);
    expect(before.map((row) => row.id)).toStrictEqual([id]);

    for (const target of [id, UUID]) {
      const patched = await call(b, `PATCH /api/customers/${target}`, patchBody('taken'));
      expect(await failure(patched), target).toStrictEqual(NOT_FOUND);
      expect(await failure(await call(b, `DELETE /api/customers/${target}`)), target).toStrictEqual(NOT_FOUND);
    }
    expect(await rowsOf(a)).toStrictEqual(before);
  });

  test('customers/AC-32: an admin with MFA gets NOT_FOUND on a customer of a user, does not list it, and manages own ones', async () => {
    const user = await newUser();
    const admin = await adminMfa();
    const id = await seed(user, { name: 'of the user' });
    const before = await rowsOf(user);

    const patched = await call(admin, `PATCH /api/customers/${id}`, patchBody('taken'));
    expect(await failure(patched)).toStrictEqual(NOT_FOUND);
    expect(await failure(await call(admin, `DELETE /api/customers/${id}`))).toStrictEqual(NOT_FOUND);
    expect(await rowsOf(user)).toStrictEqual(before);

    const own = await create(admin, { name: 'of the admin' });
    const listed = (await list(admin)).items.map((item) => item.id);
    expect(listed).toContain(own);
    expect(listed).not.toContain(id);
    await ok(await call(admin, `PATCH /api/customers/${own}`, patchBody('renamed')));
    await ok(await call(admin, `DELETE /api/customers/${own}`));
    expect((await rowsOf(admin)).map((row) => row.id)).not.toContain(own);
  });
});

describe('customers: sent twice (AC-33 to AC-35)', { timeout: LANG }, () => {
  test('customers/AC-33: two equal POSTs at the same time give two customers with different ids', async () => {
    const user = await newUser();
    const body = { name: 'Twin', email: 'twin@example.test', note: 'same' };

    const [one, two] = await Promise.all([create(user, body), create(user, body)]);

    expect(one).not.toBe(two);
    expect((await list(user)).items.map((item) => item.id).sort()).toStrictEqual([one, two].sort());
  });

  test('customers/AC-34: two different PATCHes at the same time both succeed and the row holds the fields of one of them', async () => {
    const user = await newUser();
    const id = await seed(user, { name: 'start' });

    for (let round = 0; round < 5; round += 1) {
      const one = { name: `one ${String(round)}`, email: `one${String(round)}@example.test`, note: 'note of one' };
      const two = { name: `two ${String(round)}`, email: `two${String(round)}@example.test`, note: 'note of two' };
      const responses = await Promise.all([
        call(user, `PATCH /api/customers/${id}`, one),
        call(user, `PATCH /api/customers/${id}`, two),
      ]);

      expect(responses.map((response) => response.status)).toStrictEqual([200, 200]);
      expect([[one], [two]]).toContainEqual(await fieldsOf(user));
    }
  });

  test('customers/AC-35: of two DELETEs of one customer at the same time one succeeds and the other is NOT_FOUND', async () => {
    const user = await newUser();

    for (let round = 0; round < 5; round += 1) {
      const id = await seed(user, { name: 'once' });
      const responses = await Promise.all([
        call(user, `DELETE /api/customers/${id}`),
        call(user, `DELETE /api/customers/${id}`),
      ]);

      const [first, second] = responses.sort((x, y) => x.status - y.status);
      expect(first.status).toBe(200);
      expect(await failure(second)).toStrictEqual(NOT_FOUND);
      expect(await rowsOf(user)).toStrictEqual([]);
    }
  });
});

// Follows nextCursor to the end (at most 10 pages).
async function pages(who: Account, limit: number): Promise<z.infer<typeof itemSchema>[][]> {
  const result: z.infer<typeof itemSchema>[][] = [];
  let cursor: string | null = null;
  do {
    const next: string = cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`;
    const page = await list(who, `?limit=${String(limit)}${next}`);
    result.push(page.items);
    cursor = page.nextCursor;
  } while (cursor !== null && result.length < 10);
  return result;
}

// A cursor as a client could forge it: base64url JSON.
const forged = (key: unknown) => Buffer.from(JSON.stringify(key)).toString('base64url');

describe('customers: the list (AC-36 to AC-43)', { timeout: LANG }, () => {
  test('customers/AC-36: the list of A holds only customers of A, newest first', async () => {
    const [a, b] = [await newUser(), await newUser()];
    await seed(a, { name: 'a oldest' });
    await seed(b, { name: 'b only' });
    await seed(a, { name: 'a middle' });
    await seed(a, { name: 'a newest' });

    expect(await names(a)).toStrictEqual(['a newest', 'a middle', 'a oldest']);
    expect(await names(b)).toStrictEqual(['b only']);
  });

  test.each([
    [5, [['5', '4'], ['3', '2'], ['1']]],
    [
      4,
      [
        ['4', '3'],
        ['2', '1'],
      ],
    ],
  ])(
    'customers/AC-37: with %i customers and limit 2, nextCursor gives every one once, in order, then null',
    async (count, expected) => {
      const user = await newUser();
      for (let index = 1; index <= count; index += 1) await seed(user, { name: String(index) });

      const result = await pages(user, 2);

      expect(result.map((page) => page.map((item) => item.name))).toStrictEqual(expected);
    },
  );

  test('customers/AC-38: customers with an equal created_at come once each, by id descending, across pages', async () => {
    const user = await newUser();
    await seedTogether(user, 5);
    const rows = await rowsOf(user);
    expect(new Set(rows.map((row) => row.created_at)).size).toBe(1);
    const ids = rows.map((row) => row.id).sort((x, y) => (x < y ? 1 : -1));

    const result = await pages(user, 2);

    expect(result.map((page) => page.length)).toStrictEqual([2, 2, 1]);
    expect(result.flat().map((item) => item.id)).toStrictEqual(ids);
  });

  const AT = '2026-01-01T00:00:00Z';
  // 20 characters up to the point and 1 for the Z: with 27 digits exactly MAX_TIMESTAMP_LENGTH (48).
  const fraction = (year: string, digits: number) => `${year}-01-01T00:00:00.${'1'.repeat(digits)}Z`;
  const badCursors: [string, string][] = [
    ['text that is no cursor', 'broken'],
    ['base64 of no JSON', Buffer.from('not json').toString('base64url')],
    ['an object', forged({ sort: 'nieuwste' })],
    ['another sort', forged(['oudste', AT, UUID])],
    ['too few parts', forged(['nieuwste', AT])],
    ['too many parts', forged(['nieuwste', AT, UUID, 'x'])],
    ['no timestamp', forged(['nieuwste', 'yesterday', UUID])],
    ['a timestamp without offset', forged(['nieuwste', '2026-01-01T00:00:00', UUID])],
    ['no UUID', forged(['nieuwste', AT, 'abc'])],
    ['year 0000', forged(['nieuwste', '0000-01-01T00:00:00Z', UUID])],
    ['offset +16:00', forged(['nieuwste', '2026-01-01T00:00:00+16:00', UUID])],
    ['offset -16:00', forged(['nieuwste', '2026-01-01T00:00:00-16:00', UUID])],
    ['a timestamp of 49 characters', forged(['nieuwste', fraction('2026', 28), UUID])],
    ['a timestamp with an endless fraction', forged(['nieuwste', fraction('2026', 200), UUID])],
  ];

  test.each(badCursors)('customers/AC-39: a cursor with %s gives VALIDATION, not 500', async (_label, cursor) => {
    const user = await newUser();

    const response = await call(user, `GET /api/customers?cursor=${encodeURIComponent(cursor)}`);

    expect(await failure(response)).toStrictEqual(VALIDATION);
  });

  test.each([
    ['offset +15:59', '2999-01-01T00:00:00+15:59', ['seen']],
    ['offset -15:59', '2999-01-01T00:00:00-15:59', ['seen']],
    ['year 0001', '0001-01-01T00:00:00Z', []],
    ['a timestamp of exactly 48 characters', fraction('2999', 27), ['seen']],
  ])('customers/AC-39: a cursor with %s succeeds', async (_label, at, expected) => {
    const user = await newUser();
    await seed(user, { name: 'seen' });

    expect(await names(user, `?cursor=${forged(['nieuwste', at, UUID])}`)).toStrictEqual(expected);
  });

  test('customers/AC-40: limit 0 and 26, an unknown sort and an unknown query field give VALIDATION', async () => {
    const user = await newUser();
    for (const query of ['limit=0', 'limit=26', 'sort=oudste', 'extra=1', 'ownerId=x']) {
      expect(await failure(await call(user, `GET /api/customers?${query}`)), query).toStrictEqual(VALIDATION);
    }
    for (const query of ['', '?limit=1', '?limit=25', '?sort=nieuwste']) {
      expect((await list(user, query)).items, query).toStrictEqual([]);
    }
  });

  test('customers/AC-40: without limit a page has 25 items and the next page the rest', async () => {
    const user = await newUser();
    await seedTogether(user, 26);

    const first = await list(user);
    const second = await list(user, `?cursor=${encodeURIComponent(first.nextCursor ?? '')}`);

    expect(first.items).toHaveLength(25);
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
  });

  test('customers/AC-41: q finds a part of the name regardless of case, in own customers only, not in email or note', async () => {
    const [a, b] = [await newUser(), await newUser()];
    await seed(a, { name: 'Jansen Bakkerij' });
    await seed(a, { name: 'PIETERSEN', email: 'zoekmail@example.test', note: 'zoeknotitie' });
    await seed(b, { name: 'Jansen of B' });

    expect(await names(a, '?q=ansen%20b')).toStrictEqual(['Jansen Bakkerij']);
    expect(await names(a, '?q=JANSEN')).toStrictEqual(['Jansen Bakkerij']);
    expect(await names(a, '?q=pieter')).toStrictEqual(['PIETERSEN']);
    expect(await names(a, '?q=zoekmail')).toStrictEqual([]);
    expect(await names(a, '?q=zoeknotitie')).toStrictEqual([]);
    expect(await names(a)).toStrictEqual(['PIETERSEN', 'Jansen Bakkerij']);
  });

  test('customers/AC-42: %, _ and \\ in q match only those characters themselves', async () => {
    const user = await newUser();
    for (const name of ['a%b', 'a_b', 'a\\b', 'aXb']) await seed(user, { name });

    for (const [q, expected] of [
      ['%', 'a%b'],
      ['_', 'a_b'],
      ['\\', 'a\\b'],
      ['a%b', 'a%b'],
      ['a_b', 'a_b'],
    ] as const) {
      expect(await names(user, `?q=${encodeURIComponent(q)}`), q).toStrictEqual([expected]);
    }
  });

  test('customers/AC-43: q with a NUL gives VALIDATION, not 500', async () => {
    const user = await newUser();
    await seed(user, { name: 'a b' });

    for (const q of ['%00', 'a%00b']) {
      expect(await failure(await call(user, `GET /api/customers?q=${q}`)), q).toStrictEqual(VALIDATION);
    }
    expect(await names(user, '?q=a%20b')).toStrictEqual(['a b']);
  });
});

describe('customers: combined errors (AC-44 to AC-47 and AC-76)', { timeout: LANG }, () => {
  test('customers/AC-44: without a session and with an invalid id: UNAUTHENTICATED', async () => {
    const anonymous = await geenSessie();

    const patched = await call(anonymous, 'PATCH /api/customers/abc', patchBody('x'));
    expect(await failure(patched)).toStrictEqual(UNAUTHENTICATED);
    expect(await failure(await call(anonymous, 'DELETE /api/customers/abc'))).toStrictEqual(UNAUTHENTICATED);
  });

  test('customers/AC-45: over the rate limit and with an invalid id: RATE_LIMITED', async () => {
    const user = await newUser();
    // The same app with a write limit of 1, on the same database.
    const app = buildApp({
      appOrigin: APP_ORIGIN,
      auth: authGateway(t.auth),
      withUser: t.withUser,
      services: createServices(t.auth),
      rateLimits: { lezen: 300, schrijven: 1, duur: 10 },
    });
    const send = () => t.callWith(user.browser, 'DELETE /api/customers/abc', { app });

    // Under the limit this request is refused for its id only.
    expect(await failure(await send())).toStrictEqual(VALIDATION);
    expect(await failure(await send())).toStrictEqual(RATE_LIMITED);
  });

  test.each([
    ['an account without a role', zonderRol, FORBIDDEN],
    ['an admin without MFA', adminZonderMfa, MFA_REQUIRED],
  ] as const)('customers/AC-46: an invalid id or body from %s: VALIDATION', async (_naam, wie, withValidInput) => {
    const account = await wie();
    const invalid: readonly (readonly [string, unknown])[] = [
      ['PATCH /api/customers/abc', patchBody('x')],
      ['DELETE /api/customers/abc', undefined],
      ['POST /api/customers', { name: '' }],
      [`PATCH /api/customers/${UUID}`, patchBody('')],
    ];
    for (const [route, body] of invalid) {
      expect(await failure(await call(account, route, body)), route).toStrictEqual(VALIDATION);
    }
    for (const [route, body] of routesOn(UUID)) {
      expect(await failure(await call(account, route, body)), route).toStrictEqual(withValidInput);
    }
  });

  test('customers/AC-47: valid input with an unknown id from an admin without MFA: MFA_REQUIRED, not NOT_FOUND', async () => {
    const admin = await adminZonderMfa();

    const patched = await call(admin, `PATCH /api/customers/${UUID}`, patchBody('x'));
    expect(await failure(patched)).toStrictEqual(MFA_REQUIRED);
    expect(await failure(await call(admin, `DELETE /api/customers/${UUID}`))).toStrictEqual(MFA_REQUIRED);
  });

  test('customers/AC-76: an account without a role that lists with a NUL in q: FORBIDDEN, not VALIDATION', async () => {
    const [account, user] = [await zonderRol(), await newUser()];

    expect(await failure(await call(account, 'GET /api/customers?q=%00'))).toStrictEqual(FORBIDDEN);
    // For who may list, the same query is refused for the NUL.
    expect(await failure(await call(user, 'GET /api/customers?q=%00'))).toStrictEqual(VALIDATION);
  });
});
