import { useEffect, useRef, useState, type RefObject } from 'react';

interface FocusAfterGone {
  readonly table: RefObject<HTMLDivElement | null>;
  readonly emptyState: RefObject<HTMLDivElement | null>;
  readonly rowGone: () => void;
}

// After a row is gone: the focus goes to the table region, or to the empty state when the list is empty. Only after the
// dialog is closed (its own focus return points at a button that no longer exists), hence the effect and the frame.
export function useFocusAfterGone(empty: boolean): FocusAfterGone {
  const table = useRef<HTMLDivElement>(null);
  const emptyState = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!pending) return;
    setPending(false);
    requestAnimationFrame(() => {
      const region = table.current?.querySelector<HTMLElement>('[role="region"]');
      (empty ? emptyState.current : region)?.focus();
    });
  }, [pending, empty]);
  return {
    table,
    emptyState,
    rowGone: () => {
      setPending(true);
    },
  };
}
