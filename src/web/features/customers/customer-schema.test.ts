import { describe, expect, test } from 'vitest';
import { customersCreateInput, customersUpdateInput } from '#shared/contracts/customers.ts';
import { CustomersId } from '#shared/ids.ts';
import { customerSchema, toFormValues } from './customer-schema.ts';

// Spec customers, AC-67: the form schema and the contract agree on every limit; the texts are those of the spec table.
const ID = '00000000-0000-4000-8000-00000000000a';
const valid = { name: 'Jansen Bouw', email: 'info@jansen.example', note: 'Belt liever' };
// 12 characters follow the local part: 242 gives 254 in all, 243 gives 255.
const email254 = `${'a'.repeat(242)}@example.com`;
const email255 = `${'a'.repeat(243)}@example.com`;

const REQUIRED = 'Vul een naam in.';
const CONTROL = 'Gebruik geen tabs of andere stuurtekens.';
const EMAIL = 'Vul een geldig e-mailadres in.';
const NOTE = 'De notitie bevat een teken dat niet kan worden opgeslagen.';

const refused: readonly (readonly [string, 'name' | 'email' | 'note', string, string])[] = [
  ['an empty name', 'name', '', REQUIRED],
  ['a name of only spaces', 'name', '   ', REQUIRED],
  ['a name of 201', 'name', 'a'.repeat(201), 'Hooguit 200 tekens.'],
  ['a name of 101 emoji', 'name', '😀'.repeat(101), 'Hooguit 200 tekens.'],
  ['a name with NUL', 'name', 'a\u0000b', CONTROL],
  ['a name with a tab', 'name', 'a\tb', CONTROL],
  ['a name with a line break', 'name', 'a\nb', CONTROL],
  ['a name with DEL', 'name', 'a\u007fb', CONTROL],
  ['a name with a C1 character', 'name', 'a\u0085b', CONTROL],
  ['an invalid email address', 'email', 'geen-adres', EMAIL],
  ['an email address of 255', 'email', email255, 'Hooguit 254 tekens.'],
  ['a note of 2001', 'note', 'n'.repeat(2001), 'Hooguit 2000 tekens.'],
  ['a note with NUL', 'note', 'a\u0000b', NOTE],
];

const accepted: readonly (readonly [string, 'name' | 'email' | 'note', string])[] = [
  ['a name of 1', 'name', 'a'],
  ['a name of 200', 'name', 'a'.repeat(200)],
  ['a name of 200 between spaces', 'name', `  ${'a'.repeat(200)}  `],
  ['a name of 100 emoji', 'name', '😀'.repeat(100)],
  ['an empty email address', 'email', ''],
  ['an email address of only spaces', 'email', '   '],
  ['an email address of 254', 'email', email254],
  ['an email address of 254 between spaces', 'email', `  ${email254}  `],
  ['an empty note', 'note', ''],
  ['a note of only spaces', 'note', '   '],
  ['a note of 2000 with line breaks and tabs', 'note', `a\n\tb${'n'.repeat(1996)}`],
  ['a note of 2000 between spaces', 'note', `  ${'n'.repeat(2000)}  `],
];

function verdicts(input: typeof valid) {
  return {
    form: customerSchema.safeParse(input).success,
    create: customersCreateInput.safeParse(input).success,
    update: customersUpdateInput.safeParse({ id: CustomersId.parse(ID), ...input }).success,
  };
}

// The first issue is the one the form shows.
function shown(input: typeof valid): readonly string[] {
  const result = customerSchema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.slice(0, 1).flatMap((issue) => [issue.path.join('.'), issue.message]);
}

describe('customerSchema and the contract', () => {
  test.each(refused)('customers/AC-67: %s is refused by both, with its text', (_case, ...[field, value, message]) => {
    const input = { ...valid, [field]: value };

    expect(verdicts(input)).toStrictEqual({ form: false, create: false, update: false });
    expect(shown(input)).toStrictEqual([field, message]);
  });

  test.each(accepted)('customers/AC-67: %s is accepted by both', (_case, field, value) => {
    expect(verdicts({ ...valid, [field]: value })).toStrictEqual({ form: true, create: true, update: true });
  });

  test('customers/AC-67: the form starts with three strings, also for a new customer and for null fields', () => {
    const customer = {
      id: CustomersId.parse(ID),
      name: 'Jansen Bouw',
      email: null,
      note: null,
      createdAt: '2026-12-01T10:00:00.000000Z',
    };

    expect(() => toFormValues(null)).not.toThrow();
    expect(toFormValues(null)).toStrictEqual({ name: '', email: '', note: '' });
    expect(toFormValues(customer)).toStrictEqual({ name: 'Jansen Bouw', email: '', note: '' });
  });
});
