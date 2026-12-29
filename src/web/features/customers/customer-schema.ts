import { z } from 'zod';
import type { CustomerItem } from '#shared/contracts/customers.ts';

// The form schema of a customer (spec customers): three strings in and out, with the Dutch messages.
export const customerSchema = z.object({ name: z.string(), email: z.string(), note: z.string() }).strict();

export type CustomerValues = z.output<typeof customerSchema>;

// The starting values of the form: empty for a new customer, `null` becomes ''.
export function toFormValues(customer: CustomerItem | null): CustomerValues {
  throw new Error(`not implemented: toFormValues (${customer?.id ?? 'new'})`);
}
