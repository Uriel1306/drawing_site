import type { SiteConfig } from '@shira/shared';
import { useEffect, useState } from 'react';
import { fetchSiteConfig } from './api';

type State = { status: 'loading' } | { status: 'error' } | { status: 'loaded'; config: SiteConfig };

export function App() {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    fetchSiteConfig().then(
      (config) => setState({ status: 'loaded', config }),
      (error: unknown) => {
        console.error(error);
        setState({ status: 'error' });
      },
    );
  }, []);

  return (
    <main className="p-4 text-start">
      <h1 dir="ltr">SHIRA BLACK &amp; WHITE</h1>
      {state.status === 'loading' && <p>טוען…</p>}
      {state.status === 'error' && <p role="alert">לא הצלחנו לטעון את הנתונים. נסו לרענן את העמוד.</p>}
      {state.status === 'loaded' && (
        <>
          <ul>
            {state.config.pricing.sizes.map((size) => (
              <li key={size.id}>
                {size.label}{' '}
                <span dir="ltr" className="tabular-nums">
                  {size.dimensions}
                </span>{' '}
                <span dir="ltr" className="tabular-nums">
                  ₪{size.priceIls}
                </span>
              </li>
            ))}
          </ul>
          <p>
            <span dir="ltr" className="tabular-nums">
              {state.config.contact.phone}
            </span>
          </p>
        </>
      )}
    </main>
  );
}
