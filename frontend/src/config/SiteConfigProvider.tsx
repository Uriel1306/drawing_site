import type { SiteConfig } from '@shira/shared';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fetchSiteConfig } from '../api';

interface SiteConfigValue {
  /** Null while loading, or after a failure with nothing to show. */
  config: SiteConfig | null;
  failed: boolean;
  /** Loads the current prices; the previous ones stay visible meanwhile. */
  refresh: () => void;
}

const SiteConfigContext = createContext<SiteConfigValue | null>(null);

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Pick<SiteConfigValue, 'config' | 'failed'>>({ config: null, failed: false });
  const loading = useRef(false);

  const refresh = useCallback(() => {
    if (loading.current) return;
    loading.current = true;
    setState((previous) => ({ ...previous, failed: false }));
    fetchSiteConfig()
      .then(
        (config) => setState({ config, failed: false }),
        (error: unknown) => {
          console.error(error);
          setState((previous) => ({ config: previous.config, failed: previous.config === null }));
        },
      )
      .finally(() => {
        loading.current = false;
      });
  }, []);

  useEffect(refresh, [refresh]);

  const value = useMemo(() => ({ ...state, refresh }), [state, refresh]);
  return <SiteConfigContext value={value}>{children}</SiteConfigContext>;
}

export function useSiteConfig(): SiteConfigValue {
  const value = use(SiteConfigContext);
  if (!value) throw new Error('useSiteConfig needs a SiteConfigProvider');
  return value;
}
