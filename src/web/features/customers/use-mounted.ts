import { useEffect, useRef, type RefObject } from 'react';

// False once the dialog is closed while a save runs. Set in the effect: StrictMode runs effects twice.
export function useMounted(): RefObject<boolean> {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
}
