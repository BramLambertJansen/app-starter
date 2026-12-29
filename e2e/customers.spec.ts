import { z } from 'zod';
import { expect, test, type Locator, type Page, type Request } from '@playwright/test';
import { format } from '../src/core/web/lib/format.ts';
import { clientIpHeaders, createAccount } from './support/accounts.ts';
import { collectCspViolations } from './support/axe.ts';
import { axeAtBothWidths, signIn } from './support/eigen-account.ts';
import { uxScreenshot } from './support/ux.ts';

// Customers (spec customers, AC-55 to AC-66): /klanten on the real stack, CSP on. A new account per test.
const EMPTY = 'Je hebt nog geen klanten.';
const NOT_FOUND = 'Deze pagina of dit item bestaat niet (meer).';

test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders(clientIpHeaders());
});

// To /klanten via the menu; a new account starts with the empty state.
async function openCustomers(page: Page): Promise<void> {
  await signIn(page, await createAccount('user'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('navigation', { name: 'Hoofdmenu' }).getByRole('link', { name: 'Klanten' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Klanten' })).toBeVisible();
  await expect(page.getByText(EMPTY)).toBeVisible();
}

const addButton = (page: Page) => page.getByRole('button', { name: 'Klant toevoegen', exact: true });
const createDialog = (page: Page) => page.getByRole('dialog', { name: 'Klant toevoegen' });
const editDialog = (page: Page) => page.getByRole('dialog', { name: 'Klant wijzigen' });
const deleteDialog = (page: Page) => page.getByRole('alertdialog', { name: 'Klant verwijderen?' });
const tableRegion = (page: Page) => page.getByRole('region', { name: 'Klanten' });
// By element, not by role: the rows behind an open modal dialog must stay observable.
const rows = (page: Page) => page.locator('tbody tr');
const row = (page: Page, name: string) => rows(page).filter({ hasText: name });
const rowButton = (page: Page, name: string, action: 'Wijzigen' | 'Verwijderen') =>
  row(page, name).getByRole('button', { name: action, exact: true });
const field = (dialog: Locator, label: 'Naam' | 'E-mailadres' | 'Notitie') =>
  dialog.getByRole('textbox', { name: label, exact: true });
const button = (dialog: Locator, name: string) => dialog.getByRole('button', { name, exact: true });
const toast = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });

interface Input {
  readonly name: string;
  readonly email: string;
  readonly note: string;
}

// The API refuses a write without the headers of the app's own origin (CSRF).
const writeHeaders = (page: Page) => ({ origin: new URL(page.url()).origin, 'content-type': 'application/json' });

async function seed(page: Page, customer: Input): Promise<string> {
  const response = await page.request.post('/api/customers', { headers: writeHeaders(page), data: customer });
  expect(response.status(), 'seed a customer through the API').toBe(200);
  return z.object({ id: z.string() }).parse(await response.json()).id;
}

async function deleteElsewhere(page: Page, id: string): Promise<void> {
  const response = await page.request.delete(`/api/customers/${id}`, { headers: writeHeaders(page) });
  expect(response.status(), 'delete the customer elsewhere').toBe(200);
}

const listAnswer = z.object({
  items: z.array(z.object({ name: z.string(), email: z.string().nullable(), note: z.string().nullable() })),
});

async function stored(page: Page): Promise<z.output<typeof listAnswer>['items']> {
  const response = await page.request.get('/api/customers');
  expect(response.status()).toBe(200);
  return listAnswer.parse(await response.json()).items;
}

function collectWrites(page: Page): Request[] {
  const writes: Request[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' && request.url().includes('/api/customers')) writes.push(request);
  });
  return writes;
}

const overflow = (page: Page) => page.evaluate<number>('document.documentElement.scrollWidth - window.innerWidth');

test('customers/AC-55: from the empty state a user adds a customer with all fields; the row, the toast and a reload show it', async ({
  page,
}) => {
  const csp = collectCspViolations(page);
  await openCustomers(page);

  await addButton(page).click();
  const dialog = createDialog(page);
  await field(dialog, 'Naam').fill('Jansen Bouw');
  await field(dialog, 'E-mailadres').fill('info@jansenbouw.example');
  await field(dialog, 'Notitie').fill('Belt liever in de ochtend');
  await button(dialog, 'Toevoegen').click();

  await expect(toast(page, 'Klant toegevoegd.')).toBeVisible();
  await expect(dialog).toBeHidden();
  const added = row(page, 'Jansen Bouw');
  await expect(added).toContainText('info@jansenbouw.example');
  await expect(added).toContainText('Belt liever in de ochtend');
  await expect(added).toContainText(format.date(new Date().toISOString()));
  await expect(page.getByRole('columnheader')).toHaveText([
    'Naam',
    'E-mailadres',
    'Notitie',
    'Toegevoegd op',
    'Acties',
  ]);
  await expect(page.getByText(EMPTY)).toHaveCount(0);

  await page.reload();
  await expect(row(page, 'Jansen Bouw')).toContainText('info@jansenbouw.example');
  expect(csp).toStrictEqual([]);
});

test('customers/AC-56: "Wijzigen" opens with the stored values; a new name and an emptied email address show in the row', async ({
  page,
}) => {
  await openCustomers(page);
  const note = 'Eerste regel\nTweede regel';
  await seed(page, { name: 'Jansen BV', email: 'jan@jansen.example', note });
  await page.reload();
  const emailCell = rows(page).first().getByRole('cell').nth(1);
  await expect(emailCell).toHaveText('jan@jansen.example');

  await rowButton(page, 'Jansen BV', 'Wijzigen').click();
  const dialog = editDialog(page);
  await expect(field(dialog, 'Naam')).toHaveValue('Jansen BV');
  await expect(field(dialog, 'E-mailadres')).toHaveValue('jan@jansen.example');
  await expect(field(dialog, 'Notitie')).toHaveValue(note);
  await field(dialog, 'Naam').fill('Pietersen BV');
  await field(dialog, 'E-mailadres').fill('');
  await button(dialog, 'Opslaan').click();

  await expect(toast(page, 'Klant gewijzigd.')).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(row(page, 'Pietersen BV')).toBeVisible();
  await expect(row(page, 'Jansen BV')).toHaveCount(0);
  await expect(emailCell).toHaveText('');
  await expect(rowButton(page, 'Pietersen BV', 'Wijzigen')).toBeFocused();
  expect(await stored(page)).toMatchObject([{ name: 'Pietersen BV', email: null, note }]);
});

test('customers/AC-57: deleting asks with the name; the row goes and the focus is on the table, after the last one on the empty state', async ({
  page,
}) => {
  await openCustomers(page);
  await seed(page, { name: 'Eerste Klant', email: '', note: '' });
  await seed(page, { name: 'Tweede Klant', email: '', note: '' });
  await page.reload();
  await expect(row(page, 'Eerste Klant')).toBeVisible();

  await rowButton(page, 'Eerste Klant', 'Verwijderen').click();
  const dialog = deleteDialog(page);
  await expect(dialog).toContainText(
    '"Eerste Klant" wordt definitief verwijderd. Dit kan niet ongedaan worden gemaakt.',
  );
  await button(dialog, 'Verwijderen').click();

  await expect(toast(page, 'Klant verwijderd.')).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(row(page, 'Eerste Klant')).toHaveCount(0);
  await expect(row(page, 'Tweede Klant')).toBeVisible();
  await expect(tableRegion(page)).toBeFocused();

  await rowButton(page, 'Tweede Klant', 'Verwijderen').click();
  await button(dialog, 'Verwijderen').click();

  await expect(page.getByText(EMPTY)).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await expect(page.locator(':focus')).toHaveText(EMPTY);
  expect(await stored(page)).toStrictEqual([]);
});

test('customers/AC-58: "Annuleren" in the delete dialog keeps the customer and returns the focus to that row', async ({
  page,
}) => {
  await openCustomers(page);
  await seed(page, { name: 'Blijft Een', email: '', note: '' });
  await seed(page, { name: 'Blijft Twee', email: '', note: '' });
  await page.reload();
  const writes = collectWrites(page);

  await rowButton(page, 'Blijft Een', 'Verwijderen').click();
  const dialog = deleteDialog(page);
  await expect(button(dialog, 'Annuleren')).toBeFocused();
  await button(dialog, 'Annuleren').click();

  await expect(dialog).toBeHidden();
  await expect(rowButton(page, 'Blijft Een', 'Verwijderen')).toBeFocused();
  await expect(rows(page)).toHaveCount(2);
  expect(await stored(page)).toMatchObject([{ name: 'Blijft Twee' }, { name: 'Blijft Een' }]);
  expect(writes).toStrictEqual([]);
});

type CloseWay = 'Annuleren' | 'Escape' | 'Sluiten';
const CLOSE_WAYS: readonly CloseWay[] = ['Annuleren', 'Escape', 'Sluiten'];

async function closeForm(page: Page, dialog: Locator, way: CloseWay): Promise<void> {
  if (way === 'Escape') await page.keyboard.press('Escape');
  else await button(dialog, way).click();
  await expect(dialog).toBeHidden();
}

test('customers/AC-59: "Annuleren", Esc and "Sluiten" in the form dialog store nothing and a new opening starts afresh', async ({
  page,
}) => {
  await openCustomers(page);
  const values = { name: 'Vaste Klant', email: 'vast@klant.example', note: 'Blijft zo' };
  await seed(page, values);
  await page.reload();
  const writes = collectWrites(page);

  for (const way of CLOSE_WAYS) {
    await addButton(page).click();
    const create = createDialog(page);
    await expect(field(create, 'Naam')).toHaveValue('');
    await expect(field(create, 'E-mailadres')).toHaveValue('');
    await expect(field(create, 'Notitie')).toHaveValue('');
    await field(create, 'Naam').fill('Niet Bewaren');
    await field(create, 'E-mailadres').fill('niet@bewaren.example');
    await field(create, 'Notitie').fill('weg ermee');
    await closeForm(page, create, way);
    await expect(addButton(page)).toBeFocused();

    await rowButton(page, 'Vaste Klant', 'Wijzigen').click();
    const edit = editDialog(page);
    await expect(field(edit, 'Naam')).toHaveValue(values.name);
    await expect(field(edit, 'E-mailadres')).toHaveValue(values.email);
    await expect(field(edit, 'Notitie')).toHaveValue(values.note);
    await field(edit, 'Naam').fill('Andere Naam');
    await field(edit, 'Notitie').fill('anders');
    await closeForm(page, edit, way);
    await expect(rowButton(page, 'Vaste Klant', 'Wijzigen')).toBeFocused();
  }

  await expect(rows(page)).toHaveCount(1);
  expect(await stored(page)).toStrictEqual([values]);
  expect(writes).toStrictEqual([]);
});

test('customers/AC-60: no name and an invalid email address show at their fields, focus "Naam" and send no request', async ({
  page,
}) => {
  await openCustomers(page);
  const writes = collectWrites(page);
  await addButton(page).click();
  const dialog = createDialog(page);
  await field(dialog, 'E-mailadres').fill('geen-adres');
  await button(dialog, 'Toevoegen').click();

  await expect(field(dialog, 'Naam')).toHaveAccessibleDescription(/Vul een naam in\./);
  await expect(field(dialog, 'E-mailadres')).toHaveAccessibleDescription(/Vul een geldig e-mailadres in\./);
  await expect(field(dialog, 'Naam')).toHaveAttribute('aria-invalid', 'true');
  await expect(field(dialog, 'E-mailadres')).toHaveAttribute('aria-invalid', 'true');
  await expect(field(dialog, 'Naam')).toBeFocused();
  expect(writes).toStrictEqual([]);

  // The same listener does see the request once the input is valid.
  await field(dialog, 'Naam').fill('Geldige Klant');
  await field(dialog, 'E-mailadres').fill('geldig@klant.example');
  await button(dialog, 'Toevoegen').click();
  await expect(row(page, 'Geldige Klant')).toBeVisible();
  expect(writes.map((request) => request.method())).toStrictEqual(['POST']);
});

async function seedTwo(page: Page): Promise<{ first: string; second: string }> {
  const first = await seed(page, { name: 'Elders Een', email: '', note: '' });
  const second = await seed(page, { name: 'Elders Twee', email: '', note: '' });
  await page.reload();
  await expect(rows(page)).toHaveCount(2);
  return { first, second };
}

// Opens the edit dialog, deletes the customer elsewhere and saves: NOT_FOUND, the input stays and the row goes.
async function saveDeletedCustomer(page: Page, name: string, id: string): Promise<Locator> {
  await rowButton(page, name, 'Wijzigen').click();
  const dialog = editDialog(page);
  await expect(field(dialog, 'Naam')).toHaveValue(name);
  await expect(row(page, name)).toHaveCount(1);
  await deleteElsewhere(page, id);
  await field(dialog, 'Notitie').fill('mijn invoer');
  await button(dialog, 'Opslaan').click();

  await expect(dialog.getByRole('alert')).toHaveText(NOT_FOUND);
  await expect(row(page, name)).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(field(dialog, 'Naam')).toHaveValue(name);
  await expect(field(dialog, 'Notitie')).toHaveValue('mijn invoer');
  return dialog;
}

test('customers/AC-61: saving a customer deleted elsewhere shows NOT_FOUND with the input kept; closing moves the focus on', async ({
  page,
}) => {
  await openCustomers(page);
  const ids = await seedTwo(page);

  const withRowsLeft = await saveDeletedCustomer(page, 'Elders Een', ids.first);
  await button(withRowsLeft, 'Annuleren').click();
  await expect(withRowsLeft).toBeHidden();
  await expect(tableRegion(page)).toBeFocused();

  const last = await saveDeletedCustomer(page, 'Elders Twee', ids.second);
  await page.keyboard.press('Escape');
  await expect(last).toBeHidden();
  await expect(page.getByText(EMPTY)).toBeVisible();
  await expect(page.locator(':focus')).toHaveText(EMPTY);
});

// Opens the delete dialog, deletes the customer elsewhere and confirms: NOT_FOUND in the dialog and the row goes.
async function confirmDeletedCustomer(page: Page, name: string, id: string): Promise<Locator> {
  await rowButton(page, name, 'Verwijderen').click();
  const dialog = deleteDialog(page);
  await expect(dialog).toBeVisible();
  await expect(row(page, name)).toHaveCount(1);
  await deleteElsewhere(page, id);
  await button(dialog, 'Verwijderen').click();

  await expect(dialog.getByRole('alert')).toHaveText(NOT_FOUND);
  await expect(row(page, name)).toHaveCount(0);
  await expect(dialog).toBeVisible();
  return dialog;
}

test('customers/AC-62: confirming the delete of a customer deleted elsewhere shows NOT_FOUND; closing moves the focus on', async ({
  page,
}) => {
  await openCustomers(page);
  const ids = await seedTwo(page);

  const withRowsLeft = await confirmDeletedCustomer(page, 'Elders Een', ids.first);
  await button(withRowsLeft, 'Annuleren').click();
  await expect(withRowsLeft).toBeHidden();
  await expect(tableRegion(page)).toBeFocused();

  const last = await confirmDeletedCustomer(page, 'Elders Twee', ids.second);
  await button(last, 'Annuleren').click();
  await expect(last).toBeHidden();
  await expect(page.getByText(EMPTY)).toBeVisible();
  await expect(page.locator(':focus')).toHaveText(EMPTY);
});

test('customers/AC-63: with 26 customers the newest 25 show; "Meer laden" adds the last one and goes', async ({
  page,
}) => {
  await openCustomers(page);
  // One after another, so the order of creation is the order of the list.
  for (let number = 1; number <= 26; number += 1)
    await seed(page, { name: `Reeks ${String(number).padStart(2, '0')}`, email: '', note: '' });
  await page.reload();

  const more = page.getByRole('button', { name: 'Meer laden', exact: true });
  await expect(rows(page)).toHaveCount(25);
  await expect(rows(page).first()).toContainText('Reeks 26');
  await expect(rows(page).last()).toContainText('Reeks 02');
  await expect(row(page, 'Reeks 01')).toHaveCount(0);
  await expect(more).toBeVisible();
  await more.click();

  await expect(rows(page)).toHaveCount(26);
  await expect(rows(page).last()).toContainText('Reeks 01');
  await expect(more).toHaveCount(0);
});

test('customers/AC-64: a name of 200 and a note of 2000 characters do not widen the page, and the edit dialog holds both', async ({
  page,
}, testInfo) => {
  await openCustomers(page);
  const name = 'N'.repeat(200);
  const note = 'n'.repeat(2000);
  await seed(page, { name, email: '', note });
  await page.reload();
  await expect(row(page, name)).toBeVisible();

  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await overflow(page), `horizontal scroll at ${String(width)} px`).toBeLessThanOrEqual(0);
  }
  await uxScreenshot(page, testInfo, 'klanten-lang');

  await rowButton(page, name, 'Wijzigen').click();
  const dialog = editDialog(page);
  await expect(field(dialog, 'Naam')).toHaveValue(name);
  await expect(field(dialog, 'Notitie')).toHaveValue(note);
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await overflow(page), `horizontal scroll with the dialog at ${String(width)} px`).toBeLessThanOrEqual(0);
  }
});

test('customers/AC-65: creating works with the keyboard alone and the focus returns to "Klant toevoegen"', async ({
  page,
}) => {
  await openCustomers(page);

  // Enter in a single-line field submits.
  await addButton(page).focus();
  await page.keyboard.press('Enter');
  const dialog = createDialog(page);
  await expect(field(dialog, 'Naam')).toBeFocused();
  await page.keyboard.type('Toets Een');
  await page.keyboard.press('Tab');
  await expect(field(dialog, 'E-mailadres')).toBeFocused();
  await page.keyboard.type('toets@klant.example');
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(row(page, 'Toets Een')).toBeVisible();
  await expect(addButton(page)).toBeFocused();

  // Enter in the note is a line break; Tab goes on to "Annuleren" and the submit button.
  await page.keyboard.press('Enter');
  await expect(field(dialog, 'Naam')).toBeFocused();
  await page.keyboard.type('Toets Twee');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(field(dialog, 'Notitie')).toBeFocused();
  await page.keyboard.type('regel een');
  await page.keyboard.press('Enter');
  await page.keyboard.type('regel twee');
  await expect(field(dialog, 'Notitie')).toHaveValue('regel een\nregel twee');
  await page.keyboard.press('Tab');
  await expect(button(dialog, 'Annuleren')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(dialog, 'Toevoegen')).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(dialog).toBeHidden();
  await expect(row(page, 'Toets Twee')).toBeVisible();
  await expect(addButton(page)).toBeFocused();
  expect(await stored(page)).toMatchObject([
    { name: 'Toets Twee', note: 'regel een\nregel twee' },
    { name: 'Toets Een', email: 'toets@klant.example' },
  ]);
});

test('customers/AC-66: axe finds nothing at 375 and 1280 px on the list and the dialogs, and there is no CSP violation', async ({
  page,
}, testInfo) => {
  const csp = collectCspViolations(page);
  await openCustomers(page);
  await axeAtBothWidths(page);
  await uxScreenshot(page, testInfo, 'klanten-leeg');

  await addButton(page).click();
  const dialog = createDialog(page);
  await expect(field(dialog, 'Naam')).toBeVisible();
  await axeAtBothWidths(page);
  await uxScreenshot(page, testInfo, 'klanten-formulier');

  await field(dialog, 'E-mailadres').fill('geen-adres');
  await button(dialog, 'Toevoegen').click();
  await expect(dialog.getByText('Vul een naam in.')).toBeVisible();
  await expect(dialog.getByText('Vul een geldig e-mailadres in.')).toBeVisible();
  await axeAtBothWidths(page);
  await uxScreenshot(page, testInfo, 'klanten-formulier-fouten');

  await field(dialog, 'Naam').fill('Jansen Bouw');
  await field(dialog, 'E-mailadres').fill('info@jansenbouw.example');
  await field(dialog, 'Notitie').fill('Belt liever in de ochtend');
  await button(dialog, 'Toevoegen').click();
  await expect(dialog).toBeHidden();
  await expect(row(page, 'Jansen Bouw')).toBeVisible();
  await axeAtBothWidths(page);
  await uxScreenshot(page, testInfo, 'klanten-lijst');

  await rowButton(page, 'Jansen Bouw', 'Verwijderen').click();
  await expect(deleteDialog(page)).toBeVisible();
  await axeAtBothWidths(page);
  await uxScreenshot(page, testInfo, 'klanten-verwijderen');
  expect(csp).toStrictEqual([]);
});
