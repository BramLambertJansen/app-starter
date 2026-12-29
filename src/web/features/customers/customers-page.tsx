import { useState } from 'react';
import { useSameUser } from '#core/web/account/queries.ts';
import type { CustomerItem } from '#shared/contracts/customers.ts';
import { copy } from '#web/copy/ui.ts';
import {
  AsyncView,
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Inline,
  PageHeader,
  useErrorText,
  useFormat,
  useToast,
  type DataTableColumn,
} from '#web/ui/index.ts';
import { CustomerDialog } from './customer-dialog.tsx';
import { useCustomers, useDeleteCustomers } from './queries.ts';
import { useFocusAfterGone } from './use-focus-after-gone.ts';
import { useMounted } from './use-mounted.ts';

// One line per cell, cut off with an ellipsis; the full text is in the edit dialog.
function cut(text: string | null) {
  return <div className="max-w-xs truncate">{text}</div>;
}

function useColumns(): readonly DataTableColumn<CustomerItem>[] {
  const format = useFormat();
  return [
    { id: 'naam', header: copy.customers.name, cell: (customer) => cut(customer.name) },
    { id: 'email', header: copy.customers.email, cell: (customer) => cut(customer.email) },
    { id: 'notitie', header: copy.customers.note, cell: (customer) => cut(customer.note) },
    { id: 'toegevoegd', header: copy.customers.createdAt, cell: (customer) => format.date(customer.createdAt) },
  ];
}

function RowActions({ onEdit, onDelete }: { readonly onEdit: () => void; readonly onDelete: () => void }) {
  return (
    <Inline gap="sm">
      <Button variant="ghost" onClick={onEdit}>
        {copy.customers.edit}
      </Button>
      <Button variant="ghost" onClick={onDelete}>
        {copy.customers.delete}
      </Button>
    </Inline>
  );
}

interface DeleteDialogProps {
  readonly customer: CustomerItem | null;
  readonly onClose: () => void;
  readonly onDeleted: () => void;
}

// The delete goes on when the user leaves the page meanwhile; its outcome then only shows as a toast.
function useDeleteCustomer(onDeleted: () => void) {
  const remove = useDeleteCustomers();
  const toast = useToast();
  const errorText = useErrorText();
  const mounted = useMounted();
  const sameUser = useSameUser();
  const run = async ({ id, name }: CustomerItem) => {
    // The toasts below are only for the user who started the delete (another tab may sign in meanwhile).
    const stillSignedIn = sameUser();
    try {
      await remove.mutateAsync(id);
    } catch (error) {
      // While the page is open the dialog shows the error (remove.error).
      if (!mounted.current && stillSignedIn()) toast.error(copy.customers.deleteFailed(name, errorText(error)));
      return;
    }
    if (stillSignedIn()) toast.success(copy.customers.deleted);
    if (mounted.current) onDeleted();
  };
  return { remove, run };
}

function DeleteDialog({ customer, onClose, onDeleted }: DeleteDialogProps) {
  const { remove, run } = useDeleteCustomer(onDeleted);
  return (
    <ConfirmDialog
      open={customer !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={copy.customers.deleteDialog.title}
      description={copy.customers.deleteDialog.description(customer?.name ?? '')}
      confirmLabel={copy.customers.delete}
      busy={remove.isPending}
      error={remove.error}
      onConfirm={() => {
        if (customer !== null) void run(customer);
      }}
    />
  );
}

function useCustomerList() {
  const query = useCustomers();
  const rows = query.data?.pages.flatMap((page) => page.items) ?? [];
  const focus = useFocusAfterGone(query.data !== undefined && rows.length === 0);
  // A dialog that closes on a customer that is no longer in the list (deleted elsewhere) has no button to return to.
  const closedOn = (customer: CustomerItem | null) => {
    if (customer !== null && !rows.some((row) => row.id === customer.id)) focus.rowGone();
  };
  return { query, rows, focus, closedOn };
}

type CustomerList = ReturnType<typeof useCustomerList>;

interface CustomerTableProps {
  readonly list: CustomerList;
  readonly onEdit: (customer: CustomerItem) => void;
  readonly onDelete: (customer: CustomerItem) => void;
}

function CustomerTable({ list: { query, rows, focus }, onEdit, onDelete }: CustomerTableProps) {
  const columns = useColumns();
  return (
    <AsyncView
      query={query}
      isEmpty={(data) => data.pages.every((page) => page.items.length === 0)}
      emptyContent={
        <div ref={focus.emptyState} tabIndex={-1}>
          <EmptyState title={copy.customers.empty} />
        </div>
      }
    >
      {() => (
        <div ref={focus.table} className="flex min-w-0 flex-col">
          <DataTable
            label={copy.customers.title}
            rows={rows}
            getRowId={(customer) => customer.id}
            columns={columns}
            actionsLabel={copy.customers.actions}
            rowActions={(customer) => (
              <RowActions
                onEdit={() => {
                  onEdit(customer);
                }}
                onDelete={() => {
                  onDelete(customer);
                }}
              />
            )}
            loadMore={{
              hasMore: query.hasNextPage,
              loading: query.isFetchingNextPage,
              onLoadMore: () => void query.fetchNextPage(),
              label: copy.customers.more,
              loadingLabel: copy.customers.loadingMore,
            }}
          />
        </div>
      )}
    </AsyncView>
  );
}

// /klanten (spec customers): own customers with loading, empty and error through AsyncView; create, edit and delete in a
// dialog.
export function CustomersPage() {
  const list = useCustomerList();
  // `null`: closed; `customer: null` creates. The values are those of the row at the moment of opening.
  const [form, setForm] = useState<{ readonly customer: CustomerItem | null } | null>(null);
  const [deleting, setDeleting] = useState<CustomerItem | null>(null);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={copy.customers.title}
        actions={
          <Button
            onClick={() => {
              setForm({ customer: null });
            }}
          >
            {copy.customers.add}
          </Button>
        }
      />
      <CustomerTable
        list={list}
        onEdit={(customer) => {
          setForm({ customer });
        }}
        onDelete={setDeleting}
      />
      <CustomerDialog
        open={form !== null}
        customer={form?.customer ?? null}
        onClose={() => {
          setForm(null);
          list.closedOn(form?.customer ?? null);
        }}
      />
      <DeleteDialog
        customer={deleting}
        onClose={() => {
          setDeleting(null);
          list.closedOn(deleting);
        }}
        onDeleted={() => {
          setDeleting(null);
          list.focus.rowGone();
        }}
      />
    </div>
  );
}
