import { useCallback, useState } from 'react';

const PREFIX = 'igchecker-dismiss-';

export function useDismissibleBanner(key) {
  const storageKey = `${PREFIX}${key}`;

  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      sessionStorage.setItem(storageKey, '1');
    } catch {
      /* ignore */
    }
  }, [storageKey]);

  return { dismissed, dismiss };
}
