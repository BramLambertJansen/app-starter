import { z } from 'zod';
import { pageSchema } from '#core/shared/cursor.ts';
import { MAX_ID_LENGTH, MAX_TIMESTAMP_LENGTH } from '#core/shared/limits.ts';
import { defineListSearch } from '#core/shared/list-search.ts';
import { CustomersId } from '../ids.ts';
import { CUSTOMERS_PAGE_SIZE } from '../limits.ts';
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

// The optional text fields: the handler gets a string or null.
const optionalText = z.string().transform((text): string | null => text);

export const customersCreateInput = z
  .object({ name: z.string(), email: optionalText.optional(), note: optionalText.optional() })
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
  .object({ id: customersIdParam, name: z.string(), email: optionalText, note: optionalText })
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
