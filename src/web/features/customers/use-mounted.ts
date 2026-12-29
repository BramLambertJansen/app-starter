import type { RefObject } from 'react';

// False once the dialog is closed while a save runs.
export function useMounted(): RefObject<boolean> {
  throw new Error('not implemented: useMounted');
}
