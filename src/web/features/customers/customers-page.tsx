import { copy } from '#web/copy/ui.ts';
import { PageHeader } from '#web/ui/index.ts';

// /klanten (spec customers): skeleton, the list and the dialogs follow.
export function CustomersPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={copy.customers.title} />
    </div>
  );
}
