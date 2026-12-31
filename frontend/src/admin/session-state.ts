export type SessionState =
  | { kind: 'checking' | 'failed' | 'out' }
  /** `expired`: the login prompt is over the page, which stays as it is. `round` grows with every new login. */
  | { kind: 'in'; expired: boolean; round: number };

export type SessionEvent =
  | { type: 'checked'; authenticated: boolean }
  | { type: 'check-failed' | 'logged-in' | 'refused' | 'dismissed' | 'logged-out' | 'retry' };

export function reduceSession(state: SessionState, event: SessionEvent): SessionState {
  switch (event.type) {
    case 'checked':
      return event.authenticated ? { kind: 'in', expired: false, round: 0 } : { kind: 'out' };
    case 'check-failed':
      return { kind: 'failed' };
    case 'retry':
      return { kind: 'checking' };
    case 'logged-in':
      return { kind: 'in', expired: false, round: state.kind === 'in' ? state.round + 1 : 0 };
    case 'refused':
      return state.kind === 'in' ? { ...state, expired: true } : state;
    case 'dismissed':
      return state.kind === 'in' ? { ...state, expired: false } : state;
    case 'logged-out':
      return { kind: 'out' };
  }
}
