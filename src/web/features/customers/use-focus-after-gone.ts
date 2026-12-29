import type { RefObject } from 'react';

interface FocusAfterGone {
  readonly table: RefObject<HTMLDivElement | null>;
  readonly emptyState: RefObject<HTMLDivElement | null>;
  readonly rowGone: () => void;
}

// After a row is gone: the focus goes to the table region, or to the empty state when the list is empty.
export function useFocusAfterGone(empty: boolean): FocusAfterGone {
  throw new Error(`not implemented: useFocusAfterGone (${String(empty)})`);
}
