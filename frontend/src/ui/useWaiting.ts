import { useEffect, useState } from 'react';

/** True until the unix second `at`, then renders once more. */
export function useWaiting(at: number | undefined) {
  const [, rerender] = useState(0);
  useEffect(() => {
    if (at === undefined) return;
    const timer = setTimeout(() => rerender((count) => count + 1), Math.max(0, at * 1000 - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [at]);
  return at !== undefined && at * 1000 > Date.now();
}
