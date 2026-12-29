---
status: approved
namespace: customers
---

# Customers

Route: **ultra** (new table, permissions, RLS and routes). Approval: the owner's assignment for "manage customers"; what it
left open is under "Open questions" as decided.

## Goal

A signed-in user manages their own customers (name, email address, note), so that the app has its first real data of its own.

## Roles and who sees what

| Role | `customers:read` | `customers:write` | Rows |
|---|---|---|---|
| `user` | yes | yes | only their own |
| `admin` (MFA session required, as for every permission of a `beheer` role) | yes | yes | only their own, no extra rights |
| no role, no session | no | no | none |

Two rules hold for everyone who reads or writes this data (route, exporter, screen):

- The owner is always `ctx.actor`, in the database `app.current_user_id()`; `owner_id` is never input and never output.
- A customer of someone else does not exist for the user: `NOT_FOUND`, the same answer as for an unknown id, never `FORBIDDEN`.

## Data changes (with grants)

One new migration, `db/migrations/<timestamp>_customers.sql`, from `pnpm new:resource`. Table `public.customers`:

| Column | Type | Rule | Source of the value |
|---|---|---|---|
| `id` | `uuid` | primary key, `default gen_random_uuid()` | database |
| `owner_id` | `text not null` | `default app.current_user_id()`, references `better_auth."user" (id) on delete cascade` | database, from the session |
| `name` | `text not null` | `customers_name_length`: `char_length(name) >= 1 and char_length(name) <= 200`; `customers_name_no_control`: `name !~ '[\u0001-\u001f\u007f-\u009f]'` | user |
| `email` | `text` | `customers_email_length`: null, or 1 to 254 characters | user |
| `note` | `text` | `customers_note_length`: null, or 1 to 2000 characters | user |
| `created_at` | `timestamptz not null` | `default now()` | database |

- The email format is checked by the contract only. The database does not repeat it.
- Index `customers_owner_created_idx` on `(owner_id, created_at desc, id desc)`, in place of the generated index on `owner_id`.
- RLS enabled and forced. Policies, all to `app_authenticated`, with `owner_id = (select app.current_user_id())`:
  `customers_select_own`, `customers_insert_own` (with check), `customers_update_own` (using and with check),
  `customers_delete_own`.
- Grants to `app_authenticated`: `select, delete` on the table, `insert (name, email, note)`, `update (name, email, note)`.
  No grant to any other role. No `app_definer` policy, function, trigger, queue or eraser: the cascade removes the rows.
- `app.retention`: `('public.customers', null, null, 'app', 'verdwijnt met het account (owner_id, on delete cascade)')`, as
  the generator writes it.
- `db/ids.json`: `public.customers.id` → `CustomersId`.

Limits in `src/shared/limits.ts`: `MAX_CUSTOMER_NAME_LENGTH = 200`, `MAX_CUSTOMER_NOTE_LENGTH = 2000`,
`CUSTOMERS_PAGE_SIZE = 25` (generated), and the existing `MAX_EMAIL_LENGTH` (254). Only `CUSTOMERS_PAGE_SIZE` goes in
`APP_LIMITS`, which holds values up to `MAX_PAGE_SIZE`.

The contract counts UTF-16 units and Postgres counts code points. A code point is one or two units, so the database never
refuses a length that the contract accepts.

## Routes and error codes

| Method | Path | Permission | Error codes |
|---|---|---|---|
| GET | `/customers` | `customers:read` | `UNAUTHENTICATED`, `RATE_LIMITED`, `VALIDATION`, `FORBIDDEN`, `MFA_REQUIRED` |
| POST | `/customers` | `customers:write` | the same |
| PATCH | `/customers/:id` | `customers:write` | the same, and `NOT_FOUND` |
| DELETE | `/customers/:id` | `customers:write` | the same, and `NOT_FOUND` |

The paths are under `/api`. No new error code. Rate limit: the default category per method (`lezen` for GET, else `schrijven`).

**Input** (`src/shared/contracts/customers.ts`, all objects `.strict()`):

| Field | Rule, in this order | POST | PATCH |
|---|---|---|---|
| `name` | string, trimmed, 1 to 200, no control character (`hasControlCharacter`: C0, DEL, C1) | required | required |
| `email` | string, trimmed, at most 254, `''` or valid for `z.email()`; `''` becomes `null` | optional | required |
| `note` | string, trimmed, at most 2000, no NUL (`hasNul`); `''` becomes `null` | optional | required |

- The conversion of `''` to `null` lives in the contract, as a transform on the string. The handler gets `string | null`
  (POST also `undefined`, stored as `null`). It works around the kit's security suite (OV-3), so the comment
  `kit-lesson: to-file` stands above it.
- JSON `null` for `email` or `note` is `VALIDATION`; `''` is the only way to say "empty". Reason: OV-3.
- An omitted field on PATCH is `VALIDATION`, so a forgotten field never clears data.

**Output**: the list gives `{ items, nextCursor }` with items `{ id, name, email, note, createdAt }`, where `email` and `note`
are `string | null` and `createdAt` is ISO 8601 with microseconds. POST gives `{ id }`. PATCH and DELETE give `null`.

**List**: `customersSearch = defineListSearch(…)` with the single sort `nieuwste` (`created_at desc, id desc`), no filters,
`cursorKeys: { nieuwste: [MAX_TIMESTAMP_LENGTH, MAX_ID_LENGTH] }` and `pageSize: CUSTOMERS_PAGE_SIZE`. `limit` runs from 1 to
25. `q` searches the name through `containsPattern`. A `q` with a NUL is `VALIDATION`, thrown in the handler before the query:
the kit's `q` accepts a NUL (`src/core/shared/list-search.ts:75`), Postgres refuses it, and that error is not translated
(`src/core/api/errors.ts:91`), so it would be a 500. That check carries `kit-lesson: to-file`.

**Cursor**: decoded in the handler with `decodeListCursor`. The schema for its timestamp is `z.iso.datetime({ offset: true })`
that also refuses year 0000, an offset hour above 15 (either sign) and a text longer than `MAX_TIMESTAMP_LENGTH` (zod accepts
any number of fraction digits): Postgres does not take those, so without it a forged cursor gives a 500. The schema for the id is `z.uuid()`. Everything these refuse is `VALIDATION`.

**Path parameter `:id`**: shape UUID, schema `z.uuid().pipe(CustomersId)` in the contract, otherwise `VALIDATION`, before the
handler. A value such as `abc` or `..%2F..%2Fx` never reaches Postgres. There is no external call.

**Error order**: the order of the kit (session, rate limit, validation, role, permission, MFA, handler). This spec adds no step.
The NUL check on `q` and the cursor check run in the handler, so their `VALIDATION` comes after role, permission and MFA; all
other input is checked by the contract, before those.
`NOT_FOUND` comes from the handler: one `update` or `delete` with `.returning()`, 0 rows is `NOT_FOUND`, no `select` before it.

**Sent twice**: two equal creates make two customers. Two simultaneous updates both succeed and the last write wins, always
with all three fields of one request. Of two simultaneous deletes one succeeds and the other is `NOT_FOUND`.

**Create** is written as SQL (`insert into public.customers (name, email, note) … returning id`), as `src/api/routes/files.ts:82`:
Drizzle's `insert` names `owner_id` too and the database refuses that.

## Integration

n/a — no external service. The email address is stored text; the app sends nothing to it.

## Copy the shape of

- `src/shared/contracts/files.ts` — list contract with one sort, strict inputs, output item.
- `src/api/routes/files.ts` — `filesListRoute` (cursor, `q`, `limit + 1`), the SQL insert of `startFileRoute`, `deleteFileRoute`.
- `db/migrations/20261127120000_files.sql` — column grants, the four `*_own` policies, the owner index. Not its definer policies,
  trigger or queue.
- `src/api/privacy.ts` — `filesExporter`: filter on `userId`, order, Dutch keys.
- `src/web/features/files/files-page.tsx` — page, table, delete dialog, focus after delete.
- `src/web/features/files/upload-dialog.tsx` — form in a dialog, what happens when it closes while saving, same-user check.
- `src/web/features/files/queries.ts` — key factory, infinite query, `onSettled` invalidation.
- `src/web/routes/_app/bestanden.tsx` — route with guard.
- `db/tests/files.sql`, `test/api/files.int.test.ts`, `test/api/files-export.int.test.ts`,
  `test/datapad/files-limits.int.test.ts`, `e2e/files.spec.ts` — the shape of the tests.

New modules and their final signatures. The first build step makes them as stubs, so that tests fail on an assertion:

- `src/shared/text-characters.ts`: `hasControlCharacter(text: string): boolean` (moved from `src/shared/contracts/files.ts`, which
  imports it from here) and `hasNul(text: string): boolean`.
- `src/web/features/customers/customer-schema.ts`: `customerSchema` (form schema with the Dutch messages; input and output are
  three strings) and `toFormValues(customer: CustomerItem | null)`, which turns `null` into `''`.
- `src/web/features/customers/customer-dialog.tsx`: `CustomerDialog({ open, customer, onClose })`; `customer: null` creates.
- `src/web/features/customers/use-mounted.ts`: `useMounted()`, an own small version of the hook in `upload-dialog.tsx`.
- `src/web/features/customers/use-focus-after-gone.ts`: `useFocusAfterGone(empty: boolean)`, which gives
  `{ table, emptyState, rowGone }`. An own version of the hook in `files-page.tsx`: the page calls `rowGone()` after a delete, and
  also when a dialog closes while its customer is no longer in the list (deleted elsewhere).
- `src/api/privacy.ts`: `customersExporter`.

## Reuse and UX

- Existing components: `PageHeader`, `Button`, `AsyncView`, `EmptyState`, `DataTable` with `loadMore` and `rowActions`, `Inline`,
  `Dialog`, `Form`, `FormField` with `Input` and `Textarea`, `ConfirmDialog`, `useToast`, `useErrorText`, `useFormat`. No new
  component.
- Screen `/klanten`, menu item last in the list, icon `Users` from `lucide-react`. Columns: name, email address, note, date
  added (`format.date`), and per row `Wijzigen` and `Verwijderen`. An empty email address or note is an empty cell.
- Table cells do not wrap (`src/core/web/ui/table.tsx:51`), so name, email address and note each sit in a `max-w-xs truncate` element: one line,
  cut off with an ellipsis. The full text is in the edit dialog. The table scrolls inside its own region.
- One dialog for create and edit. Create starts empty at every opening; edit starts with the values of the row in the list.
- States per screen:
  - loading: `Laden…` (kit);
  - empty: `Je hebt nog geen klanten.`;
  - error: the text of the code with `Opnieuw proberen`. A failed "Meer laden" keeps the rows, with the notice below the table
    (`AsyncView` without `refresh`, as files). A failed refresh keeps the rows on a network error, a 5xx or a 429; on any other
    4xx the error view replaces them (`src/core/web/ui/async-view.tsx:110`);
  - busy: the submit and confirm buttons show `Bezig…` and do not send again;
  - busy, delete dialog: it cannot be closed while the delete runs (`src/core/web/ui/confirm-dialog.tsx:126`);
  - success: the dialog closes after the list is fetched again, with a toast;
  - stale: after every create, edit and delete, also a failed one, the list is fetched again (`onSettled`).
- A failed save keeps the dialog open with everything the user typed. Closing the dialog drops the input without a question, as
  the upload dialog does. Closing it while a save runs does not stop the save: the outcome then comes as a toast, and only if the
  same user is still signed in. The same holds for a delete when the user leaves the page while it runs.
  The success toast of a delete needs the same user on the open page too.
- All visible text verbatim (`src/web/copy/ui.ts`):

| Key | Text |
|---|---|
| `nav.customers` | `Klanten` |
| `customers.title` | `Klanten` |
| `customers.add` | `Klant toevoegen` |
| `customers.name` | `Naam` |
| `customers.email` | `E-mailadres` |
| `customers.note` | `Notitie` |
| `customers.createdAt` | `Toegevoegd op` |
| `customers.actions` | `Acties` |
| `customers.empty` | `Je hebt nog geen klanten.` |
| `customers.edit` | `Wijzigen` |
| `customers.delete` | `Verwijderen` |
| `customers.more` | `Meer laden` |
| `customers.loadingMore` | `Meer klanten laden…` |
| `customers.created` | `Klant toegevoegd.` |
| `customers.updated` | `Klant gewijzigd.` |
| `customers.deleted` | `Klant verwijderd.` |
| `customers.saveFailed(naam, fout)` | `Opslaan van "<naam>" is niet gelukt. <fout>` |
| `customers.deleteFailed(naam, fout)` | `Verwijderen van "<naam>" is niet gelukt. <fout>` |
| `customers.deleteDialog.title` | `Klant verwijderen?` |
| `customers.deleteDialog.description(naam)` | `"<naam>" wordt definitief verwijderd. Dit kan niet ongedaan worden gemaakt.` |
| `customers.form.createTitle` | `Klant toevoegen` |
| `customers.form.editTitle` | `Klant wijzigen` |
| `customers.form.createSubmit` | `Toevoegen` |
| `customers.form.editSubmit` | `Opslaan` |
| `customers.form.cancel` | `Annuleren` |
| `customers.form.optional` (help text below email address and note) | `Niet verplicht.` |
| `customers.form.nameRequired` | `Vul een naam in.` |
| `customers.form.nameControl` | `Gebruik geen tabs of andere stuurtekens.` |
| `customers.form.emailInvalid` | `Vul een geldig e-mailadres in.` |
| `customers.form.noteInvalid` | `De notitie bevat een teken dat niet kan worden opgeslagen.` |
| `customers.form.tooLong(max)` | `Hooguit <max> tekens.` |

- Existing texts that show here: `NOT_FOUND` `Deze pagina of dit item bestaat niet (meer).`, `INTERNAL_ERROR`
  `Er ging iets mis. Probeer het later opnieuw.`, `VALIDATION` `Controleer de ingevulde gegevens.`
- Focus order and keyboard: `Klant toevoegen`, the table region, per row `Wijzigen` and `Verwijderen`, `Meer laden`. The form
  dialog opens on `Naam`, then `E-mailadres`, `Notitie`, and the two buttons; Enter in a single-line field submits, Enter in the
  note is a line break, Esc closes. The delete dialog opens on `Annuleren`. After closing, the focus returns to the button that
  opened the dialog. When that row is gone (deleted here or elsewhere), it goes to the table region, or to the empty state.
  Two rare cases are left out, and the focus is then on the page itself: the row turns out to be gone only after the dialog was
  closed during its save, and the error view has replaced the table.

## Acceptance criteria

Database:

- **customers/AC-1** — Given the migrated database, `public.customers` has exactly the columns, types, primary key, cascade foreign key and index from "Data changes", with RLS enabled and forced and owner `app_migrator`. Test: `db/tests/customers.sql`
- **customers/AC-2** — `customers_select_own`: A sees only rows of A, B sees none of them, and without an actor there are no rows. Test: `db/tests/customers.sql`
- **customers/AC-3** — `customers_insert_own`: a user inserts an own row; an insert that names `owner_id` (own or foreign), `id` or `created_at` fails with 42501. Test: `db/tests/customers.sql`
- **customers/AC-4** — `customers_update_own`: a user changes `name`, `email` and `note` of an own row; B changes 0 rows of A; changing `owner_id`, `id` or `created_at` fails with 42501. Test: `db/tests/customers.sql`
- **customers/AC-5** — `customers_delete_own`: a user deletes an own row and B deletes 0 rows of A. Test: `db/tests/customers.sql`
- **customers/AC-6** — `app_authenticated` has exactly the grants from "Data changes"; `api_user`, `auth_service`, `app_jobs` and `app_definer` have none; exactly the four policies exist. Test: `db/tests/customers.sql`
- **customers/AC-7** — The CHECKs refuse with 23514 an empty name, a name of 201, a name with a tab, line break, DEL or C1 character, an empty email, an email of 255, an empty note and a note of 2001 characters; they accept 1 and 200, 254, 2000, a note with line breaks and tabs, and null for email and note. Test: `db/tests/customers.sql`
- **customers/AC-8** — When a row leaves `better_auth."user"`, all customers of that user go with it and those of another stay. Test: `db/tests/customers.sql`
- **customers/AC-9** — `app.retention` holds one row for `public.customers`: no time column, no period, purger `app`. Test: `db/tests/customers.sql`
- **customers/AC-10** — The CHECK values equal `MAX_CUSTOMER_NAME_LENGTH`, `MAX_EMAIL_LENGTH` and `MAX_CUSTOMER_NOTE_LENGTH`. Test: `test/datapad/customers-limits.int.test.ts`
- **customers/AC-11** — For generated text (each code point U+0000 to U+00A0, U+2028, a lone surrogate, an emoji) `hasNul` is true exactly when Postgres refuses the value as `text`, and every name and note that the contract accepts is accepted by the table. Test: `test/datapad/customers-limits.int.test.ts`

Permissions:

- **customers/AC-12** — `customers:read` and `customers:write` are for `user` and for `admin` with MFA; an admin without MFA gets `MFA_REQUIRED` and no actor gets `UNAUTHENTICATED`. Test: `src/shared/permissions.test.ts`
- **customers/AC-13** — Without a session each of the four routes gives 401 `UNAUTHENTICATED`. Test: `test/api/customers.int.test.ts`
- **customers/AC-14** — An account without a role gets 403 `FORBIDDEN` on each of the four routes. Test: `test/api/customers.int.test.ts`
- **customers/AC-15** — An admin without MFA gets 403 `MFA_REQUIRED` on each of the four routes, and nothing is stored or changed. Test: `test/api/customers.int.test.ts`

API, create and input:

- **customers/AC-16** — Given valid input, POST gives 200 with exactly `{ id }` and the list then holds the customer with name, email, note and `createdAt`. Test: `test/api/customers.int.test.ts`
- **customers/AC-17** — An `email` or `note` that is omitted, `''` or only spaces is stored and returned as `null`. Test: `test/api/customers.int.test.ts`
- **customers/AC-18** — Spaces around name, email and note are removed before the limits are checked and before storing. Test: `test/api/customers.int.test.ts`
- **customers/AC-19** — A name that is missing, empty, only spaces or 201 characters gives `VALIDATION`; 1 and 200 characters succeed. Test: `test/api/customers.int.test.ts`
- **customers/AC-20** — A name with any control character (C0 including NUL, tab and line break; DEL; C1) between other characters gives `VALIDATION`. Test: `test/api/customers.int.test.ts`
- **customers/AC-21** — An email that is no valid address, or a valid one of 255 characters, gives `VALIDATION`; a valid one of 254 succeeds. Test: `test/api/customers.int.test.ts`
- **customers/AC-22** — A note of 2001 characters gives `VALIDATION`; one of 2000 with line breaks and tabs succeeds and comes back unchanged. Test: `test/api/customers.int.test.ts`
- **customers/AC-23** — A note with a NUL gives `VALIDATION`, not 500, on POST and on PATCH. Test: `test/api/customers.int.test.ts`
- **customers/AC-24** — A name of 100 emoji (200 UTF-16 units) succeeds and one of 101 gives `VALIDATION`. Test: `test/api/customers.int.test.ts`
- **customers/AC-25** — An unknown field (such as `ownerId` or `createdAt`), a wrong type, or `null` for `email` or `note` gives `VALIDATION`, and nothing is stored. Test: `test/api/customers.int.test.ts`

API, edit and delete:

- **customers/AC-26** — PATCH on an own customer gives 200 `null`, stores the three fields, and leaves `id`, `createdAt` and the place in the list unchanged. Test: `test/api/customers.int.test.ts`
- **customers/AC-27** — PATCH with `''` for `email` and `note` sets both to `null`. Test: `test/api/customers.int.test.ts`
- **customers/AC-28** — PATCH without `name`, without `email` or without `note` gives `VALIDATION` and changes nothing. Test: `test/api/customers.int.test.ts`
- **customers/AC-29** — DELETE on an own customer gives 200 `null` and it is gone from the list; a second DELETE and a PATCH then give 404 `NOT_FOUND`. Test: `test/api/customers.int.test.ts`
- **customers/AC-30** — For PATCH and DELETE an id of `abc`, `..%2F..%2Fx`, `%00` or a UUID with an extra character gives `VALIDATION`. Test: `test/api/customers.int.test.ts`
- **customers/AC-31** — PATCH and DELETE by B on a customer of A give 404 `NOT_FOUND`, the same as for an unknown id, and the row of A is unchanged. Test: `test/api/customers.int.test.ts`
- **customers/AC-32** — An admin with MFA gets that same `NOT_FOUND` on a customer of a user, does not see it in the list, and can manage own customers. Test: `test/api/customers.int.test.ts`
- **customers/AC-33** — Two equal POSTs at the same time give two customers with different ids. Test: `test/api/customers.int.test.ts`
- **customers/AC-34** — Two different PATCHes at the same time both give 200, and the row then holds all three fields of one of them, never a mix. Test: `test/api/customers.int.test.ts`
- **customers/AC-35** — Of two DELETEs of one customer at the same time one gives 200 and the other `NOT_FOUND`. Test: `test/api/customers.int.test.ts`

API, list:

- **customers/AC-36** — The list of A holds only customers of A, newest first. Test: `test/api/customers.int.test.ts`
- **customers/AC-37** — Following `nextCursor` with a small `limit` gives every customer once, in order, and `null` at the end. Test: `test/api/customers.int.test.ts`
- **customers/AC-38** — AC-37 also holds for customers with an equal `created_at`: the order is then `id` descending. Test: `test/api/customers.int.test.ts`
- **customers/AC-39** — A cursor that is no cursor, has another sort, holds something else than a timestamp and a UUID, or holds a timestamp with year 0000 or with an offset hour above 15 (`+16:00`, `-16:00`) or longer than `MAX_TIMESTAMP_LENGTH` gives `VALIDATION`, not 500; an offset of `+15:59` and a timestamp of exactly that length succeed. Test: `test/api/customers.int.test.ts`
- **customers/AC-40** — `limit` 0 and 26, an unknown `sort` and an unknown query field give `VALIDATION`; without `limit` a page has 25 items. Test: `test/api/customers.int.test.ts`
- **customers/AC-41** — `q` finds a part of the name regardless of case, in own customers only, and does not search email or note. Test: `test/api/customers.int.test.ts`
- **customers/AC-42** — `%`, `_` and `\` in `q` match only those characters themselves. Test: `test/api/customers.int.test.ts`
- **customers/AC-43** — `q` with a NUL (`%00`) gives `VALIDATION`, not 500. Test: `test/api/customers.int.test.ts`

API, combined errors:

- **customers/AC-44** — No session and an invalid id: `UNAUTHENTICATED`. Test: `test/api/customers.int.test.ts`
- **customers/AC-45** — Rate limit exceeded and an invalid id: `RATE_LIMITED`. Test: `test/api/customers.int.test.ts`
- **customers/AC-46** — An invalid id or body from an account without a role, and from an admin without MFA: `VALIDATION`. Test: `test/api/customers.int.test.ts`
- **customers/AC-47** — Valid input with an unknown id from an admin without MFA: `MFA_REQUIRED`, not `NOT_FOUND`. Test: `test/api/customers.int.test.ts`
- **customers/AC-76** — An account without a role that lists with a NUL in `q`: `FORBIDDEN`, not `VALIDATION`. Test: `test/api/customers.int.test.ts`

Own data:

- **customers/AC-48** — `GET /api/me/export` holds under `app.klanten` each own customer as exactly `{ naam, email, notitie, aangemaakt }`, oldest first, with `null` for an empty email or note. Test: `test/api/customers-privacy.int.test.ts`
- **customers/AC-49** — Without customers `app.klanten` is an empty list. Test: `test/api/customers-privacy.int.test.ts`
- **customers/AC-50** — With two users, the export of A holds no customer of B, also when A is an admin with MFA. Test: `test/api/customers-privacy.int.test.ts`
- **customers/AC-51** — `DELETE /api/accounts/:id` by an admin with MFA removes every customer of that account, and those of another account stay. Test: `test/api/customers-privacy.int.test.ts`

Screen, route and menu:

- **customers/AC-52** — For `user` and `admin` the menu has `Klanten` last, linking to `/klanten`, and that page has the heading `Klanten`. Test: `src/web/routes.test.tsx`
- **customers/AC-53** — Without a session `/klanten` goes to sign-in with a redirect back to `/klanten`. Test: `src/web/routes.test.tsx`
- **customers/AC-54** — An admin without an MFA session on `/klanten` goes to sign-in. Test: `src/web/routes.test.tsx`

Screen, flows on the real stack:

- **customers/AC-55** — A user without customers sees `Je hebt nog geen klanten.`; after `Klant toevoegen` with all fields the row shows name, email address, note and today's date, with the toast `Klant toegevoegd.`, and it is still there after a reload. Test: `e2e/customers.spec.ts`
- **customers/AC-56** — `Wijzigen` opens with the current values, line breaks in the note included; after changing the name and emptying the email address the row shows that, with the toast `Klant gewijzigd.` Test: `e2e/customers.spec.ts`
- **customers/AC-57** — `Verwijderen` asks for confirmation with the name in the text; after confirming the row is gone, with the toast `Klant verwijderd.`, and the focus is on the table, or on the empty state after the last one. Test: `e2e/customers.spec.ts`
- **customers/AC-58** — `Annuleren` in the delete dialog keeps the customer, and the focus returns to the `Verwijderen` button of that row. Test: `e2e/customers.spec.ts`
- **customers/AC-59** — `Annuleren`, Esc and `Sluiten` in the form dialog store nothing; opening it again shows an empty create form or the stored values. Test: `e2e/customers.spec.ts`
- **customers/AC-60** — Submitting without a name and with an invalid email address shows `Vul een naam in.` and `Vul een geldig e-mailadres in.` at those fields, puts the focus on `Naam`, and sends no request. Test: `e2e/customers.spec.ts`
- **customers/AC-61** — When the customer was deleted elsewhere while the edit dialog was open, saving shows the `NOT_FOUND` text in the dialog with the input kept, the row leaves the list, and after closing the focus is on the table or the empty state. Test: `e2e/customers.spec.ts`
- **customers/AC-62** — When the customer was deleted elsewhere while the delete dialog was open, confirming shows the `NOT_FOUND` text in the dialog, the row leaves the list, and after closing the focus is on the table or the empty state. Test: `e2e/customers.spec.ts`
- **customers/AC-63** — With 26 customers the newest 25 show; `Meer laden` adds the last one and the button is gone. Test: `e2e/customers.spec.ts`
- **customers/AC-64** — With a name of 200 characters without spaces and a note of 2000 characters the page does not scroll horizontally at 375 and 1280 px, and the edit dialog holds both in full. Test: `e2e/customers.spec.ts`
- **customers/AC-65** — Creating works with the keyboard alone (Enter on the button, type, Tab, Enter), and the focus returns to `Klant toevoegen`. Test: `e2e/customers.spec.ts`
- **customers/AC-66** — Axe finds nothing at 375 and 1280 px on the empty state, the filled list, the form dialog, the form dialog with field errors, and the delete dialog, and there is no CSP violation. Test: `e2e/customers.spec.ts`

Screen, states with a controlled answer:

- **customers/AC-67** — The form schema and the contract give the same verdict on the same input for every limit in AC-17 to AC-24, and each refusal has the text from the table. An omitted field is not part of this: the form always has three strings. Test: `src/web/features/customers/customer-schema.test.ts` and `src/web/features/customers/customer-schema-units.test.ts`
- **customers/AC-68** — When saving fails with a 500, the error text stands in the dialog with the focus on it, and every field keeps what was typed; saving again then succeeds. Test: `src/web/features/customers/customer-dialog.test.tsx`
- **customers/AC-69** — While a save runs the submit button shows `Bezig…` and a second click or Enter sends no second request. Test: `src/web/features/customers/customer-dialog.test.tsx`
- **customers/AC-70** — When the dialog is closed while a create runs, success gives the toast `Klant toegevoegd.` and failure the toast `Opslaan van "<naam>" is niet gelukt. <fout>`; a dialog opened again meanwhile stays open. Test: `src/web/features/customers/customer-dialog.test.tsx`
- **customers/AC-71** — When another user has signed in before the save finishes, there is no toast. Test: `src/web/features/customers/customer-dialog.test.tsx`
- **customers/AC-72** — When the first load fails, the page shows the error text with `Opnieuw proberen`, and that button loads the list. Test: `src/web/features/customers/customers-page.test.tsx`
- **customers/AC-73** — When `Meer laden` fails with a 500, the rows stay, `Meer laden is niet gelukt.` shows, and `Opnieuw proberen` fetches only that page. Test: `src/web/features/customers/customers-page.test.tsx`
- **customers/AC-74** — When a refresh fails with a 500 or 429, the rows stay with `Verversen is niet gelukt.` Test: `src/web/features/customers/customers-page.test.tsx`
- **customers/AC-75** — When a delete fails with a 500, the error stands in the delete dialog, the row stays, and the error is gone when the dialog opens for another customer. Test: `src/web/features/customers/customers-page.test.tsx`
- **customers/AC-77** — While a delete runs the confirm button shows `Bezig…` and a second click on it sends no second request. Test: `src/web/features/customers/customers-page.test.tsx`
- **customers/AC-78** — When the dialog is closed while an edit runs, success gives the toast `Klant gewijzigd.` and failure the toast `Opslaan van "<naam>" is niet gelukt. <fout>`. Test: `src/web/features/customers/customer-dialog.test.tsx`
- **customers/AC-79** — When the user leaves the page while a delete runs, success gives the toast `Klant verwijderd.` and failure the toast `Verwijderen van "<naam>" is niet gelukt. <fout>`; no toast when another user has signed in before it finishes, and on the open page no success toast then either. Test: `src/web/features/customers/customers-page.test.tsx`

## Edge cases

| Situation | Behaviour | Error code |
|---|---|---|
| Two customers with the same name or email address | Allowed | none |
| A tab in a pasted name (from a spreadsheet) | Refused with a text that names it; AC-20, AC-67 | `VALIDATION` |
| A note with other control characters than NUL | Stored as typed; it is only shown as text | none |
| An email address with characters outside ASCII | Refused, as for accounts (`z.email()`) | `VALIDATION` |
| Upper case in an email address | Kept as typed | none |
| A lone surrogate in a text | The driver stores it as U+FFFD; AC-11 | none |
| HTML or `../x` in a name or note | Shown as plain text; never part of a path, query or link | none |
| A new customer is added elsewhere between two pages | No row twice or skipped: the cursor is a place, not a number; the new one shows after the next refresh | none |
| The values in the edit dialog are older than the stored ones (edited in another tab) | Last write wins | none |
| A 200-character name without spaces in the delete dialog | The dialog scrolls inside itself, as for files | none |
| A forged cursor with a well-formed timestamp that Postgres cannot hold (year 0000, offset above 15:59, endless fraction) | Refused by the cursor schema in the handler; AC-39 | `VALIDATION` |

## Also affects

Searched: `files:read`, `FileId`, `'Bestanden'`, `public.files`, `filesExporter`, `bestanden`, `app.retention`, `privacyregister`,
`customers`, `klant` in `src`, `test`, `e2e`, `db`, `docs`, `scripts`.

What `pnpm new:resource customers --roles user,admin` makes, and what changes in it:

| Generated | Change |
|---|---|
| `db/migrations/<timestamp>_customers.sql` | add the three columns, the CHECKs and the column grants; the index becomes `customers_owner_created_idx` |
| `src/shared/contracts/customers.ts` | sorts only `nieuwste`; `aangemaakt` becomes `createdAt`; add `name`, `email`, `note` to item, create and update; the comments that explain the generator go |
| `src/shared/limits.ts` | add `MAX_CUSTOMER_NAME_LENGTH` and `MAX_CUSTOMER_NOTE_LENGTH`, outside `APP_LIMITS` |
| `src/api/routes/customers.ts` | the four handlers in place of 501 |
| `src/web/routes/_app/customers.tsx` | becomes `src/web/routes/_app/klanten.tsx` with route `/_app/klanten`, without `validateSearch` |
| `src/web/features/customers/customers-page.tsx` | no `ListToolbar`, `useListSearch`, `useSearch`, count line, `isPlaceholderData` or `refresh`; add the columns, row actions and dialogs |
| `src/web/features/customers/queries.ts` | no search in the key and no `placeholderData`; `onSuccess` becomes `onSettled` |
| `src/web/copy/ui.ts` | the generated texts are replaced by the table above, plus `nav.customers` |
| `src/web/lib/nav.ts` | label `copy.nav.customers`, `href: '/klanten'`, icon `Users` in place of `List` |
| `docs/operations/privacyregister.md` | the reason in the row for `public.customers` becomes `customers of a user: name, email address and note` |
| `src/web/routeTree.gen.ts` | generated again after the rename with `pnpm exec vite build` (golden path, "Merge conflicts"), never by hand |
| `src/shared/contracts/index.ts`, `src/shared/ids.ts`, `db/ids.json`, `src/shared/permissions.ts`, `src/api/app.ts` | as generated |

Existing tests that change, each with this spec as the reason in the PR. The main session applies the changes that the generator
prints to `src/shared/permissions.test.ts`, `src/web/routes.test.tsx` and `test/security/app/oracle.ts`. The tester fills
`test/security/app/resources.ts`, changes `e2e/start-screens.spec.ts`, and writes the tests for the ACs.

- `src/shared/permissions.test.ts`: the two permissions in `own`, and AC-12.
- `src/web/routes.test.tsx`: the menu lists become `['Home', 'Bestanden', 'Klanten']` and
  `['Home', 'Dashboard', 'Bestanden', 'Klanten']` (the generator prints `'customers'`), and AC-52 to AC-54.
- `e2e/start-screens.spec.ts`: the menu list becomes `['Home', 'Bestanden', 'Klanten']`. The generator does not print this one.
- `test/security/app/oracle.ts`: the two permissions in `APP_ORACLE`, as printed.
- `test/security/app/resources.ts`: the four routes and the row for `customers`. Samples: `create`, `createTweede` (name with `%`
  and `_`), `spoof` and `update`, each with `name` first and a valid, non-empty `email` and `note`. `APP_SAMPLES` gets
  `PATCH /customers/:id` with a UUID and the three fields, because the derived `email` is not a valid address.

Other files:

- `src/api/privacy.ts`: `customersExporter` with name `klanten` in `exporters`; the comment about `bestanden` in `src/api/app.ts`.
- `src/shared/contracts/files.ts`: imports the moved `hasControlCharacter`. No change in behaviour; its tests stay as they are.
  `files-page.tsx` and `upload-dialog.tsx` stay untouched.
- `docs/operations/privacyregister.md`: in "Categories of personal data" the placeholder for the app's own data becomes
  `customers of a user (name, email address, note)`. The other placeholders are legal content for the owner.
- `docs/app.md`, "Terms": `Klant` (`customer` in code): a contact that a user keeps, visible to that user only.
- `db/schema.snapshot.sql` and `src/api/db/schema.ts`: generated.
- No rows in `db/tests/app/`: no function, no definer delete, no period, no security exception.
- `test/api/me-export.int.test.ts` and `test/api/account-delete.int.test.ts` hold no exact list of exporters or tables: unchanged.

Checks touched: `check:migrations`, `check:snapshot`, `check:layers`, `check:catalogus`, `test:db` (pgTAP, the invariants, the
security suite), `ui:check`, the word list, and the bundle budget (`src/web/bundle-budget.ts`: a new screen is its own chunk).

## Out of scope

- Searching, sorting or filtering on the screen; import, CSV export, bulk actions, sharing a customer, a detail page.
- A warning about unsaved input or about an edit made elsewhere; undo after delete.
- Linking files to a customer; sending mail to a customer.
- A maximum number of customers per user.
- The same two 500s in the files list, reported to the owner and not repaired here: a forged cursor, whose schema sits in the
  app's own handler (`src/api/routes/files.ts:142`), and a NUL in `q`, which the kit's list search accepts.

## Test plan

- Order: the main session runs the generator; the stubs from "Copy the shape of"; the tester writes the tests; the developer builds.
- pgTAP: `db/tests/customers.sql`, with the name of the policy first in each description about a policy.
- Integration: `test/api/customers.int.test.ts`, `test/api/customers-privacy.int.test.ts`,
  `test/datapad/customers-limits.int.test.ts`. The tests for AC-33 to AC-35 use real parallel requests, not `beginTestDb` (one
  transaction). Rows with an equal `created_at` come from one transaction. At most 60 writes per user per minute, so the
  generated input of AC-11 goes to the contract and the database directly.
- Unit and screen: the files named in the criteria. The word list `src/web/copy/woordenlijst.test.ts` covers the new texts.
- E2E: `e2e/customers.spec.ts`, a new account per test; "deleted elsewhere" is a real DELETE through `page.request`. Screenshots
  for the reviewer with `uxScreenshot` at both widths.
- The security suite (`test/security/`) runs on the declaration in `test/security/app/`; its proof is the CI result.
- Where it runs: this environment has no Docker. `pnpm test:db`, `pnpm ui:check` and `pnpm db:generate` run only in CI. The
  generated schema comes from CI: commit and push the migration, open the draft PR, wait for a red `check:snapshot`, then
  `pnpm schema:from-ci` (golden path, step 3). Locally: `pnpm lint`, `pnpm typecheck`, `pnpm check:migrations`,
  `pnpm check:secdef`, `pnpm check:layers`, `pnpm check:catalogus` and the unit tests that belong to the change.
- The skill `security-review` next to the reviewer.

## Open questions

None open. Decided from the assignment and the files feature:

- **OV-1 ✅ decided** — Names: API `/customers`, screen `/klanten`, menu `Klanten`, export `klanten`; fields in English. As files:
  `/files`, `/bestanden`, `bestanden`.
- **OV-2 ✅ decided** — One sort, `q` in the API, no search or sort on the screen. The assignment asks only newest first with
  paging, and the files list has the same.
- **OV-3 ✅ decided** — `''` means empty and JSON `null` is refused. The kit's security suite derives invalid input from the
  contract and stops on a nullable field (`test/security/fixtures.ts:209`, `:245` and `:289`), without a way for an app to
  declare it. A string with a transform passes it, and a form sends a string anyway. The transform is a workaround for the kit
  and carries `kit-lesson: to-file`.
- **OV-4 ✅ decided** — On edit all three fields are required, so an omitted field cannot clear data. The last write wins: one
  user edits their own rows, and the assignment asks for no conflict warning.
- **OV-5 ✅ decided** — A name refuses every control character, as a file name does. This also stops a harmless tab from a
  spreadsheet; the text at the field names it. A note refuses only NUL, the one character Postgres cannot store, so pasted text
  is not refused for a character the user cannot see.
- **OV-6 ✅ decided** — No maximum number of customers and no check on duplicates: not asked, and equal customers cost nothing.
  The rate limit holds the speed down. The export has no limit either, because it must be complete.
- **OV-7 ✅ decided** — No audit rows. The files routes write none and the app registers no action (`src/shared/audit.ts:4`). These
  are a user's actions on their own data; audit rows would outlive the account, while the assignment keeps customer data only as
  long as the account exists. The skill `security-review`, point 10, says that an app route registers its action; the owner
  named the files feature as the example where the assignment is silent, so the security review reads this as a choice.
- **OV-8 ✅ decided** — `AsyncView` without `refresh`, as the files page (`src/web/features/files/files-page.tsx:145`). The golden
  path names `refresh` (`docs/gouden-pad.md:63`), but its example does not use it. It would not keep more rows: with or without it
  a failed refresh keeps them only on a network error, a 5xx or a 429 (`src/core/web/ui/async-view.tsx:110`). Without it the notice
  for a failed next page stands below the table (`:150`).
- **OV-9 ✅ decided** — Only `hasControlCharacter` moves to a shared place: a second copy of that rule could drift from the first.
  `.kit/classes.json` marks every existing file that this work changes by hand as `seed`, `src/shared/contracts/files.ts`
  included, so the app may change them. The two small screen hooks are not moved: customers has its own in its feature folder,
  because its focus hook also covers a row deleted elsewhere, and the files screen stays untouched.
- **OV-10 ✅ decided** — The list shows the note on one cut-off line. The assignment asks for no detail page, and a full note of
  2,000 characters would push the other columns out of view.
