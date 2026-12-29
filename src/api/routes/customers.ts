import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AppError } from '#core/api/errors.ts';
import { containsPattern, decodeListCursor } from '#core/api/route/list-query.ts';
import { MAX_TIMESTAMP_LENGTH } from '#core/shared/limits.ts';
import {
  customersCreateContract,
  customersDeleteContract,
  customersListContract,
  customersSearch,
  customersUpdateContract,
} from '#shared/contracts/customers.ts';
import { CustomersId } from '#shared/ids.ts';
import { hasNul } from '#shared/text-characters.ts';
import { customers } from '../db/schema.ts';
import { defineRoute } from '../kit.ts';

// Customers (spec docs/specs/customers.md). RLS limits everything to the own rows; a row of someone else is NOT_FOUND,
// never FORBIDDEN.

// A forged cursor must not reach Postgres with a timestamp it cannot hold: year 0000, an offset hour above 15, or a text
// longer than MAX_TIMESTAMP_LENGTH (zod takes any number of fraction digits).
const cursorTimestamp = z.iso
  .datetime({ offset: true })
  .max(MAX_TIMESTAMP_LENGTH)
  .refine((value) => !value.startsWith('0000') && !/[+-](1[6-9]|2\d):\d\d$/.test(value));

// Own customers, newest first; `q` searches the name only.
export const customersListRoute = defineRoute(customersListContract, async ({ input, actor, tx }) => {
  // The `q` of the kit accepts a NUL, Postgres refuses it and that error would come out as a 500.
  // kit-lesson: to-file
  if (input.q !== undefined && hasNul(input.q)) throw new AppError('VALIDATION');
  const from = decodeListCursor(customersSearch, input, [cursorTimestamp, z.uuid()]);
  const rows = await tx
    .select({
      id: customers.id,
      name: customers.name,
      email: customers.email,
      note: customers.note,
      // ISO 8601 with microseconds: the same value goes back unchanged into the cursor.
      createdAt: sql<string>`to_json(${customers.createdAt}) #>> '{}'`,
    })
    .from(customers)
    .where(
      and(
        eq(customers.ownerId, actor.userId),
        input.q === undefined ? undefined : sql`${customers.name} ilike ${containsPattern(input.q)}`,
        from === null
          ? undefined
          : sql`(${customers.createdAt}, ${customers.id}) < (${from[0]}::timestamptz, ${from[1]}::uuid)`,
      ),
    )
    .orderBy(desc(customers.createdAt), desc(customers.id))
    .limit(input.limit + 1);
  const items = rows.slice(0, input.limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      rows.length > input.limit && last !== undefined
        ? customersSearch.encodeCursor(input.sort, [last.createdAt, last.id])
        : null,
  };
});

// SQL, not Drizzle's insert: that names owner_id too and the database refuses it.
export const customersCreateRoute = defineRoute(customersCreateContract, async ({ input, tx }) => {
  const result = await tx.execute(sql`
    insert into public.customers (name, email, note)
    values (${input.name}, ${input.email ?? null}, ${input.note ?? null})
    returning id::text as id`);
  const [inserted] = z.tuple([z.object({ id: CustomersId })]).parse(result.rows);
  return { id: inserted.id };
});

// One statement, no select beforehand: of two updates the last one wins, with all three fields of one request.
export const customersUpdateRoute = defineRoute(customersUpdateContract, async ({ input, tx }) => {
  const updated = await tx
    .update(customers)
    .set({ name: input.name, email: input.email, note: input.note })
    .where(eq(customers.id, input.id))
    .returning({ id: customers.id });
  if (updated.length === 0) throw new AppError('NOT_FOUND');
  return null;
});

export const customersDeleteRoute = defineRoute(customersDeleteContract, async ({ input, tx }) => {
  const deleted = await tx.delete(customers).where(eq(customers.id, input.id)).returning({ id: customers.id });
  if (deleted.length === 0) throw new AppError('NOT_FOUND');
  return null;
});
