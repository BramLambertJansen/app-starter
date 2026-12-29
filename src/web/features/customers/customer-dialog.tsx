import type { ReactNode } from 'react';
import { useSameUser } from '#core/web/account/queries.ts';
import type { CustomerItem } from '#shared/contracts/customers.ts';
import { copy } from '#web/copy/ui.ts';
import { Button, Dialog, Form, FormField, Input, Textarea, useErrorText, useToast, useZodForm } from '#web/ui/index.ts';
import { customerSchema, toFormValues, type CustomerValues } from './customer-schema.ts';
import { useCreateCustomers, useUpdateCustomers } from './queries.ts';
import { useMounted } from './use-mounted.ts';

const texts = copy.customers.form;

interface CustomerFormProps {
  // `null` creates a new customer.
  readonly customer: CustomerItem | null;
  readonly onDone: () => void;
}

// The save goes on when the dialog is closed meanwhile; its outcome then only shows as a toast.
function useSaveCustomer({ customer, onDone }: CustomerFormProps) {
  const create = useCreateCustomers();
  const update = useUpdateCustomers();
  const toast = useToast();
  const errorText = useErrorText();
  const mounted = useMounted();
  const sameUser = useSameUser();
  return async (values: CustomerValues) => {
    // The toasts below are only for the user who started the save (another tab may sign in meanwhile).
    const stillSignedIn = sameUser();
    try {
      if (customer === null) await create.mutateAsync(values);
      else await update.mutateAsync({ id: customer.id, ...values });
    } catch (error) {
      // The form shows the error; once it is closed, only a toast can.
      if (mounted.current) throw error;
      if (stillSignedIn()) toast.error(copy.customers.saveFailed(values.name, errorText(error)));
      return;
    }
    if (stillSignedIn()) toast.success(customer === null ? copy.customers.created : copy.customers.updated);
    // Never close a dialog that was opened again in the meantime.
    if (mounted.current) onDone();
  };
}

function CustomerForm({ customer, onDone }: CustomerFormProps) {
  const form = useZodForm(customerSchema, toFormValues(customer));
  const submit = useSaveCustomer({ customer, onDone });
  return (
    <Form
      form={form}
      onSubmit={submit}
      submitLabel={customer === null ? texts.createSubmit : texts.editSubmit}
      secondaryAction={
        <Button variant="outline" onClick={onDone}>
          {texts.cancel}
        </Button>
      }
    >
      <FormField form={form} name="name" label={copy.customers.name}>
        {(field) => <Input {...field} autoComplete="off" />}
      </FormField>
      <FormField form={form} name="email" label={copy.customers.email} description={texts.optional}>
        {(field) => <Input {...field} type="email" autoComplete="off" />}
      </FormField>
      <FormField form={form} name="note" label={copy.customers.note} description={texts.optional}>
        {(field) => <Textarea {...field} />}
      </FormField>
    </Form>
  );
}

interface CustomerDialogProps {
  readonly open: boolean;
  // `null` creates a new customer.
  readonly customer: CustomerItem | null;
  readonly onClose: () => void;
}

// One dialog for create and edit: the focus on "Naam" and back to the opener on closing (native <dialog>); at every
// opening the form starts from `customer`.
export function CustomerDialog({ open, customer, onClose }: CustomerDialogProps): ReactNode {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={customer === null ? texts.createTitle : texts.editTitle}
    >
      {open ? <CustomerForm key={customer?.id ?? 'new'} customer={customer} onDone={onClose} /> : null}
    </Dialog>
  );
}
