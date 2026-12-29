import type { ReactNode } from 'react';
import type { CustomerItem } from '#shared/contracts/customers.ts';

interface CustomerDialogProps {
  readonly open: boolean;
  // `null` creates a new customer.
  readonly customer: CustomerItem | null;
  readonly onClose: () => void;
}

// Skeleton: shows nothing yet.
export function CustomerDialog(props: CustomerDialogProps): ReactNode {
  return props.open ? null : null;
}
