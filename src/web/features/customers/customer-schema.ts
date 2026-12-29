import { z } from 'zod';
import type { CustomerItem } from '#shared/contracts/customers.ts';
import { MAX_CUSTOMER_NAME_LENGTH, MAX_CUSTOMER_NOTE_LENGTH, MAX_EMAIL_LENGTH } from '#shared/limits.ts';
import { hasControlCharacter, hasNul } from '#shared/text-characters.ts';
import { copy } from '#web/copy/ui.ts';

const texts = copy.customers.form;

// Lengths count UTF-16 units, as in the contract; `.max()` of zod counts code points.
const atMostUnits = (max: number) => (text: string) => text.length <= max;

// The form schema of a customer (spec customers): three strings in and out, with the Dutch messages. The same rules as the
// contract (customer-schema.test.ts holds them together); the contract turns '' into null, the form keeps the string.
export const customerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, texts.nameRequired)
    .refine(atMostUnits(MAX_CUSTOMER_NAME_LENGTH), texts.tooLong(MAX_CUSTOMER_NAME_LENGTH))
    .refine((name) => !hasControlCharacter(name), texts.nameControl),
  email: z
    .string()
    .trim()
    .max(MAX_EMAIL_LENGTH, texts.tooLong(MAX_EMAIL_LENGTH))
    .refine((email) => email === '' || z.email().safeParse(email).success, texts.emailInvalid),
  note: z
    .string()
    .trim()
    .refine(atMostUnits(MAX_CUSTOMER_NOTE_LENGTH), texts.tooLong(MAX_CUSTOMER_NOTE_LENGTH))
    .refine((note) => !hasNul(note), texts.noteInvalid),
});

export type CustomerValues = z.output<typeof customerSchema>;

// The starting values of the form: empty for a new customer, `null` becomes ''.
export function toFormValues(customer: CustomerItem | null): CustomerValues {
  return { name: customer?.name ?? '', email: customer?.email ?? '', note: customer?.note ?? '' };
}
