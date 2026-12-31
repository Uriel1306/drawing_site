import { createContext, use, useCallback, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { ApiRequestError } from '../api';
import { fetchSession, logout } from './api';
import { reduceSession, type SessionState } from './session-state';

interface SessionValue {
  state: SessionState;
  /** Wraps every admin request: when the server refuses it for lack of a session, the login prompt opens. */
  guard: <T>(request: Promise<T>) => Promise<T>;
  loggedIn: () => void;
  dismiss: () => void;
  retry: () => void;
  leave: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduceSession, { kind: 'checking' });

  useEffect(() => {
    if (state.kind !== 'checking') return;
    let current = true;
    fetchSession().then(
      ({ authenticated }) => current && dispatch({ type: 'checked', authenticated }),
      (error: unknown) => {
        console.error(error);
        if (current) dispatch({ type: 'check-failed' });
      },
    );
    return () => {
      current = false;
    };
  }, [state.kind]);

  const guard = useCallback(async <T,>(request: Promise<T>): Promise<T> => {
    try {
      return await request;
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === 'UNAUTHORIZED') dispatch({ type: 'refused' });
      throw error;
    }
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      state,
      guard,
      loggedIn: () => dispatch({ type: 'logged-in' }),
      dismiss: () => dispatch({ type: 'dismissed' }),
      retry: () => dispatch({ type: 'retry' }),
      leave: async () => {
        await logout();
        dispatch({ type: 'logged-out' });
      },
    }),
    [state, guard],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionValue {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession needs a SessionProvider');
  return value;
}

/** Changes after every new login, so a page can load again what an expired session refused. */
export function useLoginRound(): number {
  const { state } = useSession();
  return state.kind === 'in' ? state.round : 0;
}
