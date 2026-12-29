import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { createQueryClient } from '#core/web/lib/query.ts';
import { ErrorTextsProvider } from '#core/web/ui/error-texts.tsx';
import { ToastProvider } from '#core/web/ui/toast.tsx';
import { errorTexts } from '#web/copy/errors.ts';
import { createAppRouter } from '#web/lib/router.ts';

// Spec customers, AC-72 to AC-75, AC-77 and AC-79: /klanten with a mocked API (the real flows are in e2e). jsdom does not know
// showModal and close; the stubs only open and close.
const original = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});
afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  if (original === undefined) Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  else Object.defineProperty(HTMLDialogElement.prototype, 'showModal', original);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const customer = (id: string, name: string) => ({
  id,
  name,
  email: null,
  note: null,
  createdAt: '2026-12-01T10:00:00.000000Z',
});
const A = customer('00000000-0000-4000-8000-00000000000a', 'Jansen Bouw');
const B = customer('00000000-0000-4000-8000-00000000000b', 'Pietersen BV');
const C = customer('00000000-0000-4000-8000-00000000000c', 'De Vries');

interface Failure {
  readonly status: number;
  readonly code: string;
}
const SERVER_ERROR: Failure = { status: 500, code: 'INTERNAL_ERROR' };

// `failing` is read at every list request, so a test switches a failure on and off. A DELETE answers 500, or stays
// pending with `holdDelete` until finishDelete() answers it.
async function show(options: { readonly fail?: 'first' | 'next'; readonly holdDelete?: boolean } = {}) {
  const calls: string[] = [];
  const failing: { list: Failure | null; next: Failure | null } = {
    list: options.fail === 'first' ? SERVER_ERROR : null,
    next: options.fail === 'next' ? SERVER_ERROR : null,
  };
  const json = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));
  const failed = ({ status, code }: Failure) => json(status, { code, requestId: 'req-list' });
  const session = { me: { id: 'u1', name: 'Anna de Vries', email: 'a@x.test', role: 'user' } };
  const pending: ((status: number) => void)[] = [];
  const held = () =>
    new Promise<Response>((resolve) => {
      pending.push((status) => {
        const answer = status === 200 ? null : { code: 'INTERNAL_ERROR', requestId: 'req-del' };
        resolve(new Response(JSON.stringify(answer), { status }));
      });
    });
  vi.stubGlobal('fetch', (input: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    if (input.startsWith('/api/me')) return json(200, session.me);
    calls.push(`${method} ${input}`);
    if (method === 'DELETE') {
      if (options.holdDelete === true) return held();
      return json(500, { code: 'INTERNAL_ERROR', requestId: 'req-del' });
    }
    if (failing.list !== null) return failed(failing.list);
    if (!input.includes('cursor=')) return json(200, { items: [A, B], nextCursor: 'c2' });
    return failing.next === null ? json(200, { items: [C], nextCursor: null }) : failed(failing.next);
  });
  const queryClient = createQueryClient();
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retryDelay: 0 } });
  const router = createAppRouter(queryClient, createMemoryHistory({ initialEntries: ['/klanten'] }));
  render(
    <ErrorTextsProvider texts={errorTexts}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>
    </ErrorTextsProvider>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Klanten' });
  const refresh = () => act(() => queryClient.refetchQueries({ queryKey: ['customers'] }));
  const finishDelete = (status: number) =>
    act(async () => {
      pending.shift()?.(status);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  const leave = async () => {
    await act(() => router.navigate({ to: '/' }));
    await screen.findByRole('heading', { level: 1, name: 'Home' });
  };
  const switchUser = async () => {
    session.me = { ...session.me, id: 'u2', name: 'Bert' };
    await act(() => queryClient.refetchQueries({ queryKey: ['me'], exact: true }));
    await screen.findByRole('button', { name: 'Profielmenu B' });
  };
  return { calls, failing, refresh, finishDelete, leave, switchUser };
}

function toaster(): Element {
  const found = document.querySelector('[data-toaster]');
  if (found === null) throw new Error('no toaster');
  return found;
}

async function rowOf(name: string) {
  const cell = await screen.findByText(name);
  const row = cell.closest('tr');
  if (row === null) throw new Error(`no row for ${name}`);
  return within(row);
}

async function openDelete(name: string): Promise<HTMLElement> {
  fireEvent.click((await rowOf(name)).getByRole('button', { name: 'Verwijderen' }));
  return screen.findByRole('alertdialog', { name: 'Klant verwijderen?' });
}

const confirmDelete = (dialog: HTMLElement) => {
  fireEvent.click(within(dialog).getByRole('button', { name: 'Verwijderen' }));
};

test('customers/AC-72: a failed first load shows the error with "Opnieuw proberen", and that button loads the list', async () => {
  const page = await show({ fail: 'first' });

  expect(await screen.findByText(errorTexts.INTERNAL_ERROR)).toBeTruthy();
  expect(screen.queryByText('Jansen Bouw')).toBeNull();
  page.failing.list = null;
  fireEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));

  expect(await screen.findByText('Jansen Bouw')).toBeTruthy();
  expect(screen.queryByText(errorTexts.INTERNAL_ERROR)).toBeNull();
});

test('customers/AC-73: a failed "Meer laden" keeps the rows, and "Opnieuw proberen" fetches only that page', async () => {
  const page = await show({ fail: 'next' });
  await rowOf('Jansen Bouw');
  fireEvent.click(screen.getByRole('button', { name: 'Meer laden' }));

  expect(await screen.findByText(/Meer laden is niet gelukt\./)).toBeTruthy();
  expect(screen.getByText('Jansen Bouw')).toBeTruthy();
  expect(screen.getByText('Pietersen BV')).toBeTruthy();
  const before = page.calls.length;
  page.failing.next = null;
  fireEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));

  expect(await screen.findByText('De Vries')).toBeTruthy();
  expect(screen.getByText('Jansen Bouw')).toBeTruthy();
  expect(page.calls.slice(before)).toStrictEqual(['GET /api/customers?cursor=c2']);
});

test.each([
  [500, 'INTERNAL_ERROR'],
  [429, 'RATE_LIMITED'],
])('customers/AC-74: a refresh that fails with %i keeps the rows with a notice', async (status, code) => {
  const page = await show();
  await screen.findByText('Jansen Bouw');
  page.failing.list = { status, code };
  await page.refresh();

  expect(await screen.findByText(/Verversen is niet gelukt\./)).toBeTruthy();
  expect(screen.getByText('Jansen Bouw')).toBeTruthy();
  expect(screen.getByText('Pietersen BV')).toBeTruthy();
});

test('customers/AC-75: a failed delete stands in the dialog, keeps the row, and is gone for another customer', async () => {
  await show();
  const dialog = await openDelete('Jansen Bouw');
  confirmDelete(dialog);

  expect(await within(dialog).findByText('req-del')).toBeTruthy();
  // getByText throws on a second match. The error reference adds an empty alert, so only alerts with a text count.
  const error = within(dialog).getByText(errorTexts.INTERNAL_ERROR);
  const spoken = within(dialog)
    .getAllByRole('alert')
    .filter((element) => element.textContent !== '');
  expect(spoken).toHaveLength(1);
  expect(spoken[0]).toBe(error);
  expect(screen.getByRole('cell', { name: 'Jansen Bouw' })).toBeTruthy();

  fireEvent.click(within(dialog).getByRole('button', { name: 'Annuleren' }));
  const again = await openDelete('Pietersen BV');
  expect(again.textContent).toContain('"Pietersen BV" wordt definitief verwijderd.');
  expect(within(again).queryByText(errorTexts.INTERNAL_ERROR)).toBeNull();
  expect(within(again).queryByText('req-del')).toBeNull();
});

test('customers/AC-77: while a delete runs the button shows "Bezig…" and a second click sends nothing', async () => {
  const page = await show({ holdDelete: true });
  const dialog = await openDelete('Jansen Bouw');
  confirmDelete(dialog);

  const busy = await within(dialog).findByRole('button', { name: 'Bezig…' });
  fireEvent.click(busy);
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

  expect(page.calls.filter((call) => call.startsWith('DELETE '))).toStrictEqual([`DELETE /api/customers/${A.id}`]);
});

// Confirms a delete, leaves the page while it runs, optionally lets another user sign in, then answers it.
async function deleteAndLeave(status: number, switched: boolean): Promise<void> {
  const page = await show({ holdDelete: true });
  const dialog = await openDelete('Jansen Bouw');
  confirmDelete(dialog);
  await within(dialog).findByRole('button', { name: 'Bezig…' });
  await page.leave();
  expect(screen.queryByRole('alertdialog')).toBeNull();
  if (switched) await page.switchUser();
  expect(toaster().textContent).toBe('');
  await page.finishDelete(status);
}

const DELETE_ENDS: readonly (readonly [number, string])[] = [
  [200, 'Klant verwijderd.'],
  [500, `Verwijderen van "Jansen Bouw" is niet gelukt. ${errorTexts.INTERNAL_ERROR}`],
];

test.each(DELETE_ENDS)(
  'customers/AC-79: a delete that ends after the user left the page gives its toast (%i)',
  async (status, text) => {
    await deleteAndLeave(status, false);

    expect(toaster().textContent).toContain(text);
  },
);

test.each(DELETE_ENDS)(
  'customers/AC-79: no toast when another user signed in before the delete ends (%i)',
  async (status, text) => {
    // The same flow without the switch does show the toast.
    await deleteAndLeave(status, false);
    expect(toaster().textContent).toContain(text);
    cleanup();

    await deleteAndLeave(status, true);
    expect(toaster().textContent).toBe('');
  },
);

// The same delete on the page that stays open.
async function deleteOnOpenPage(switched: boolean): Promise<void> {
  const page = await show({ holdDelete: true });
  const dialog = await openDelete('Jansen Bouw');
  confirmDelete(dialog);
  await within(dialog).findByRole('button', { name: 'Bezig…' });
  if (switched) await page.switchUser();
  expect(screen.getByRole('heading', { level: 1, name: 'Klanten' })).toBeTruthy();
  expect(toaster().textContent).toBe('');
  await page.finishDelete(200);
}

test('customers/AC-79: no success toast on the open page when another user signed in before the delete ends', async () => {
  // The same flow without the switch does show the toast.
  await deleteOnOpenPage(false);
  expect(toaster().textContent).toContain('Klant verwijderd.');
  cleanup();

  await deleteOnOpenPage(true);
  expect(toaster().textContent).toBe('');
});
