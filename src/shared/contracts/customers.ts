import { z } from 'zod';
import { pageSchema } from '#core/shared/cursor.ts';
import { MAX_ID_LENGTH, MAX_TIMESTAMP_LENGTH } from '#core/shared/limits.ts';
import { defineListSearch } from '#core/shared/list-search.ts';
import { CustomersId } from '../ids.ts';
import {
  CUSTOMERS_PAGE_SIZE,
  MAX_CUSTOMER_NAME_LENGTH,
  MAX_CUSTOMER_NOTE_LENGTH,
  MAX_EMAIL_LENGTH,
} from '../limits.ts';
import { hasControlCharacter, hasNul } from '../text-characters.ts';
import { defineContract } from './kit.ts';

// Customers (spec docs/specs/customers.md): list, create, update and delete own customers.

// Newest first is the only sort and there are no filters; `q` searches the name. The cursor is
// [sort, createdAt, id] of the last row.
export const customersSearch = defineListSearch({
  sorts: ['nieuwste'],
  filters: {},
  cursorKeys: { nieuwste: [MAX_TIMESTAMP_LENGTH, MAX_ID_LENGTH] },
  pageSize: CUSTOMERS_PAGE_SIZE,
});

export const customersItem = z
  .object({
    id: CustomersId,
    name: z.string(),
    email: z.string().nullable(),
    note: z.string().nullable(),
    // ISO 8601 with time zone; display via format.date.
    createdAt: z.string(),
  })
  .strict();

export type CustomerItem = z.output<typeof customersItem>;

export const customersListContract = defineContract({
  method: 'GET',
  path: '/customers',
  input: customersSearch.api,
  output: pageSchema(customersItem),
  permission: 'customers:read',
});

// Path parameter `:id`: `z.uuid()` checks the shape, so that `abc` or `..%2F..%2Fx` gives VALIDATION before the handler;
// the pipe to CustomersId keeps the brand in the type.
export const customersIdParam = z.uuid().pipe(CustomersId);

// The same rules as the CHECKs on public.customers; the format of the email address is checked here only.
// Lengths count UTF-16 units; `.max()` of zod counts code points.
const atMostUnits = (max: number) => (text: string) => text.length <= max;

const customerName = z
  .string()
  .trim()
  .min(1)
  .refine(atMostUnits(MAX_CUSTOMER_NAME_LENGTH))
  .refine((name) => !hasControlCharacter(name));

// '' is the only way to say "empty": the security suite of the kit cannot derive input from a nullable field, so the
// contract takes a string and turns '' into null here.
// kit-lesson: to-file
const emptyToNull = (text: string): string | null => (text === '' ? null : text);

const customerEmail = z
  .string()
  .trim()
  .max(MAX_EMAIL_LENGTH)
  .refine((email) => email === '' || z.email().safeParse(email).success)
  .transform(emptyToNull);

const customerNote = z
  .string()
  .trim()
  .refine(atMostUnits(MAX_CUSTOMER_NOTE_LENGTH))
  .refine((note) => !hasNul(note))
  .transform(emptyToNull);

export const customersCreateInput = z
  .object({ name: customerName, email: customerEmail.optional(), note: customerNote.optional() })
  .strict();

export const customersCreateContract = defineContract({
  method: 'POST',
  path: '/customers',
  input: customersCreateInput,
  output: z.object({ id: CustomersId }).strict(),
  permission: 'customers:write',
});

// All three fields are required: a forgotten field never clears data.
export const customersUpdateInput = z
  .object({ id: customersIdParam, name: customerName, email: customerEmail, note: customerNote })
  .strict();

export const customersUpdateContract = defineContract({
  method: 'PATCH',
  path: '/customers/:id',
  input: customersUpdateInput,
  output: z.null(),
  permission: 'customers:write',
});

export const customersDeleteContract = defineContract({
  method: 'DELETE',
  path: '/customers/:id',
  input: z.object({ id: customersIdParam }).strict(),
  output: z.null(),
  permission: 'customers:write',
});
