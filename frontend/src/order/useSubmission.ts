import { useCallback, useEffect, useReducer, useRef } from 'react';
import { uploadFile } from '../api';
import { preparePhoto } from '../images';
import { toOrderError } from './errors';
import { createPhotoSession, submitPhoto, type PhotoSession, type SubmittedPhoto } from './submit-photo';
import { IDLE, submissionReducer } from './submission';

const now = () => Math.floor(Date.now() / 1000);

/** Runs one submission at a time and remembers finished uploads of the same file for a retry. */
export function useSubmission() {
  const [state, dispatch] = useReducer(submissionReducer, IDLE);
  // A ref, because two taps can arrive before React renders the busy state.
  const running = useRef<AbortController | null>(null);
  const session = useRef<PhotoSession | null>(null);

  useEffect(
    () => () => {
      running.current?.abort();
      running.current = null;
    },
    [],
  );

  /** Resolves to null when the submission failed, was cancelled, or was already running. */
  const submit = useCallback(async (file: File): Promise<SubmittedPhoto | null> => {
    if (running.current) return null;
    const controller = new AbortController();
    running.current = controller;
    if (session.current?.file !== file) session.current = createPhotoSession(file);

    dispatch({ type: 'start' });
    try {
      const photo = await submitPhoto(session.current, {
        prepare: preparePhoto,
        upload: uploadFile,
        signal: controller.signal,
        now,
        onStage: (stage) => dispatch({ type: 'stage', stage }),
      });
      if (controller.signal.aborted) return null;
      session.current = null;
      dispatch({ type: 'added' });
      return photo;
    } catch (error) {
      if (controller.signal.aborted) return null;
      console.error(error);
      dispatch({ type: 'failed', error: toOrderError(error, now()) });
      return null;
    } finally {
      if (running.current === controller) running.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    running.current?.abort();
    running.current = null;
    dispatch({ type: 'reset' });
  }, []);

  /** Forgets the finished uploads too; call when the photo changes. */
  const reset = useCallback(() => {
    session.current = null;
    dispatch({ type: 'reset' });
  }, []);

  return { state, submit, cancel, reset };
}
