import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { createQueryClient } from '#core/web/lib/query.ts';
import { ErrorTextsProvider } from '#core/web/ui/error-texts.tsx';
import { ToastProvider } from '#core/web/ui/toast.tsx';
import { errorTexts } from '#web/copy/errors.ts';
import { createAppRouter } from '#web/lib/router.ts';

// Spec customers, AC-68 to AC-71 and AC-78: the form dialog on /klanten with a mocked API (the real flow is in e2e).
// jsdom does not know showModal and close; the stubs only open and close.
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

type Mode = 'create' | 'edit';

const ID = '00000000-0000-4000-8000-00000000000a';
const EXISTING = {
  id: ID,
  name: 'Jansen Bouw',
  email: 'info@jansen.example',
  note: 'Oude notitie',
  createdAt: '2026-12-01T10:00:00.000000Z',
};
const ANNA = { id: 'u1', name: 'Anna', email: 'a@x.test', role: 'user', twoFactor: false };
const TITLE = { create: 'Klant toevoegen', edit: 'Klant wijzigen' } as const;
const SUBMIT = { create: 'Toevoegen', edit: 'Opslaan' } as const;
const SAVED = { create: 'Klant toegevoegd.', edit: 'Klant gewijzigd.' } as const;
const FAILED = `Opslaan van "Jansen Bouw" is niet gelukt. ${errorTexts.INTERNAL_ERROR}`;

const json = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));

// Every write (POST or PATCH) stays pending until finish() answers the oldest one.
function mockApi() {
  const writes: { readonly call: string; readonly body: unknown }[] = [];
  const pending: ((status: number) => void)[] = [];
  const session = { me: ANNA };
  vi.stubGlobal('fetch', (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    if (url.startsWith('/api/me')) return json(200, session.me);
    if (method === 'GET') return json(200, { items: [EXISTING], nextCursor: null });
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    writes.push({ call: `${method} ${url}`, body });
    return new Promise<Response>((resolve) => {
      pending.push((status) => {
        const success = method === 'POST' ? { id: '00000000-0000-4000-8000-00000000000b' } : null;
        const answer = status === 200 ? success : { code: 'INTERNAL_ERROR', requestId: 'req-save' };
        resolve(new Response(JSON.stringify(answer), { status }));
      });
    });
  });
  const finish = (status: number) =>
    act(async () => {
      pending.shift()?.(status);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  return { writes, session, finish };
}

async function show() {
  const server = mockApi();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, createMemoryHistory({ initialEntries: ['/klanten'] }));
  render(
    <StrictMode>
      <ErrorTextsProvider texts={errorTexts}>
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </QueryClientProvider>
      </ErrorTextsProvider>
    </StrictMode>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Klanten' });
  const switchUser = async () => {
    server.session.me = { ...ANNA, id: 'u2', name: 'Bert' };
    await act(() => queryClient.refetchQueries({ queryKey: ['me'], exact: true }));
    await screen.findByRole('button', { name: 'Profielmenu B' });
  };
  return { ...server, switchUser };
}

async function openDialog(mode: Mode): Promise<HTMLElement> {
  const [opener] = await screen.findAllByRole('button', { name: mode === 'create' ? 'Klant toevoegen' : 'Wijzigen' });
  if (opener === undefined) throw new Error('no button that opens the dialog');
  fireEvent.click(opener);
  return screen.findByRole('dialog', { name: TITLE[mode] });
}

const field = (dialog: HTMLElement, label: 'Naam' | 'E-mailadres' | 'Notitie') => within(dialog).getByLabelText(label);
const fill = (dialog: HTMLElement, label: 'Naam' | 'E-mailadres' | 'Notitie', value: string) => {
  fireEvent.change(field(dialog, label), { target: { value } });
};
const click = (dialog: HTMLElement, name: string) => {
  fireEvent.click(within(dialog).getByRole('button', { name }));
};

// Fills and submits; in edit mode only the note changes, so the name in the texts is the same before and after.
async function startSave(mode: Mode): Promise<HTMLElement> {
  const dialog = await openDialog(mode);
  if (mode === 'create') {
    fill(dialog, 'Naam', 'Jansen Bouw');
    fill(dialog, 'E-mailadres', 'info@jansen.example');
  }
  fill(dialog, 'Notitie', 'Nieuwe notitie');
  click(dialog, SUBMIT[mode]);
  await within(dialog).findByRole('button', { name: 'Bezig…' });
  return dialog;
}

function toaster(): Element {
  const found = document.querySelector('[data-toaster]');
  if (found === null) throw new Error('no toaster');
  return found;
}

test.each(['create', 'edit'] as const)(
  'customers/AC-68: a 500 on %s stands in the dialog with the focus, keeps the input, and saving again succeeds',
  async (mode) => {
    const server = await show();
    const dialog = await startSave(mode);
    await server.finish(500);

    // findByText throws on a second match. The error reference adds an empty alert, so only alerts with a text count.
    const alert = await within(dialog).findByText(errorTexts.INTERNAL_ERROR);
    const spoken = within(dialog)
      .getAllByRole('alert')
      .filter((element) => element.textContent !== '');
    expect(spoken).toHaveLength(1);
    expect(spoken[0]).toBe(alert);
    await waitFor(() => {
      expect(document.activeElement).toBe(alert);
    });
    expect(field(dialog, 'Naam')).toHaveProperty('value', 'Jansen Bouw');
    expect(field(dialog, 'E-mailadres')).toHaveProperty('value', 'info@jansen.example');
    expect(field(dialog, 'Notitie')).toHaveProperty('value', 'Nieuwe notitie');

    click(dialog, SUBMIT[mode]);
    await within(dialog).findByRole('button', { name: 'Bezig…' });
    await server.finish(200);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(toaster().textContent).toContain(SAVED[mode]);
    expect(server.writes).toHaveLength(2);
    expect(server.writes[1]).toStrictEqual(server.writes[0]);
  },
);

test.each(['create', 'edit'] as const)(
  'customers/AC-69: while saving (%s) the button shows "Bezig…" and nothing sends a second request',
  async (mode) => {
    const server = await show();
    const dialog = await startSave(mode);

    const busy = within(dialog).getByRole('button', { name: 'Bezig…' });
    // A disabled default button is also what stops Enter in a field from submitting in a browser.
    expect(busy).toHaveProperty('type', 'submit');
    expect(busy).toHaveProperty('disabled', true);
    fireEvent.click(busy);
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    expect(server.writes.map((write) => write.call)).toStrictEqual([
      mode === 'create' ? 'POST /api/customers' : `PATCH /api/customers/${ID}`,
    ]);
  },
);

test.each([
  [200, 'Klant toegevoegd.'],
  [500, FAILED],
])(
  'customers/AC-70: a create closed while it runs gives its toast (%i) and leaves a new dialog open',
  async (status, text) => {
    const server = await show();
    click(await startSave('create'), 'Annuleren');
    const again = await openDialog('create');
    fill(again, 'Naam', 'Volgende klant');
    expect(toaster().textContent).toBe('');

    await server.finish(status);

    expect(toaster().textContent).toContain(text);
    expect(screen.getByRole('dialog', { name: 'Klant toevoegen' })).toBe(again);
    expect(field(again, 'Naam')).toHaveProperty('value', 'Volgende klant');
    expect(within(again).queryByRole('alert')).toBeNull();
  },
);

test.each([
  ['closed', 200, 'Klant toegevoegd.'],
  ['closed', 500, FAILED],
  ['open', 200, 'Klant toegevoegd.'],
])(
  'customers/AC-71: no toast when another user signed in before the save ends (dialog %s, %i)',
  async (state, status, text) => {
    const save = async (switched: boolean) => {
      const server = await show();
      const dialog = await startSave('create');
      if (state === 'closed') click(dialog, 'Annuleren');
      if (switched) await server.switchUser();
      await server.finish(status);
    };
    // The same flow without the switch does show the toast.
    await save(false);
    expect(toaster().textContent).toContain(text);
    cleanup();

    await save(true);
    expect(toaster().textContent).toBe('');
  },
);

test.each([
  [200, 'Klant gewijzigd.'],
  [500, FAILED],
])('customers/AC-78: an edit closed while it runs gives its toast (%i)', async (status, text) => {
  const server = await show();
  click(await startSave('edit'), 'Annuleren');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(toaster().textContent).toBe('');

  await server.finish(status);

  expect(toaster().textContent).toContain(text);
});
