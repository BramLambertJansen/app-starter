import { expect, test } from 'vitest';
import { customersCreateInput } from '#shared/contracts/customers.ts';
import { customerSchema } from './customer-schema.ts';

// Spec customers, AC-67: the note counts UTF-16 units, as the contract does (the name has this in
// customer-schema.test.ts). An emoji is two units.
test.each([
  [1000, true, []],
  [1001, false, ['Hooguit 2000 tekens.']],
])('customers/AC-67: form and contract agree on a note of %i emoji (accepted: %s)', (count, success, messages) => {
  const input = { name: 'Jansen Bouw', email: '', note: '😀'.repeat(count) };
  const form = customerSchema.safeParse(input);

  expect(form.success).toBe(success);
  expect(customersCreateInput.safeParse(input).success).toBe(success);
  expect(form.success ? [] : form.error.issues.map((issue) => issue.message)).toStrictEqual(messages);
});
