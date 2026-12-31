import type { OrderError } from './errors';
import type { SubmitStage } from './submit-photo';

export type SubmissionState = { phase: 'idle' } | SubmitStage | { phase: 'added' } | { phase: 'error'; error: OrderError };

export type SubmissionEvent =
  | { type: 'start' }
  | { type: 'stage'; stage: SubmitStage }
  | { type: 'added' }
  | { type: 'failed'; error: OrderError }
  | { type: 'reset' };

export const IDLE: SubmissionState = { phase: 'idle' };

export const isBusy = (state: SubmissionState): state is SubmitStage =>
  state.phase === 'preparing' || state.phase === 'uploading';

/** Events that do not fit the current phase, such as a second tap or a late reply, change nothing. */
export function submissionReducer(state: SubmissionState, event: SubmissionEvent): SubmissionState {
  if (event.type === 'reset') return IDLE;
  if (event.type === 'start') return isBusy(state) ? state : { phase: 'preparing' };
  if (!isBusy(state)) return state;
  switch (event.type) {
    case 'stage':
      return event.stage;
    case 'added':
      return { phase: 'added' };
    case 'failed':
      return { phase: 'error', error: event.error };
  }
}
