import { expect, it } from 'vitest';
import { reduceSession, type SessionState } from './session-state';

const run = (...events: Parameters<typeof reduceSession>[1][]) =>
  events.reduce<SessionState>((state, event) => reduceSession(state, event), { kind: 'checking' });

it('asks for a login when there is no session', () => {
  expect(run({ type: 'checked', authenticated: false })).toEqual({ kind: 'out' });
  expect(run({ type: 'check-failed' })).toEqual({ kind: 'failed' });
});

it('keeps the page mounted when the session expires, and tells pages to load again after the next login', () => {
  const working = run({ type: 'checked', authenticated: true });
  expect(working).toEqual({ kind: 'in', expired: false, round: 0 });
  const expired = reduceSession(working, { type: 'refused' });
  expect(expired).toEqual({ kind: 'in', expired: true, round: 0 });
  expect(reduceSession(expired, { type: 'logged-in' })).toEqual({ kind: 'in', expired: false, round: 1 });
});

it('asks again on the next refused request after the prompt was dismissed', () => {
  const dismissed = run({ type: 'logged-in' }, { type: 'refused' }, { type: 'dismissed' });
  expect(dismissed).toMatchObject({ kind: 'in', expired: false });
  expect(reduceSession(dismissed, { type: 'refused' })).toMatchObject({ expired: true });
});

it('a late refusal after logout changes nothing', () => {
  expect(run({ type: 'logged-in' }, { type: 'logged-out' }, { type: 'refused' })).toEqual({ kind: 'out' });
});
