// Step 12 N3: what would be lost if the page were left now. Forms with typed input and a read certificate that was
// not added register here while they hold something; App asks the browser's own question (`beforeunload`) then.
import { useEffect } from 'react';

const holders = new Set<object>();

/** Marks this component as holding unsaved work while `active`. */
export function useUnsaved(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const token = {};
    holders.add(token);
    return () => {
      holders.delete(token);
    };
  }, [active]);
}

export function hasUnsaved(): boolean {
  return holders.size > 0;
}
