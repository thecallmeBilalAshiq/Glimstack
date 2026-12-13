import { Worker } from 'node:worker_threads';
import type { Detection, Signals } from '@glimstack/engine';

export const DETECT_TIMEOUT_MS = 3_000;

export type DetectOptions = {
  timeoutMs?: number;
  /** Tests swap in a script that never answers. */
  script?: URL;
  /** Tests: called with the exit code once the thread is gone. */
  onExit?: (code: number) => void;
};

/**
 * detect() in a worker thread with a hard time limit; on timeout the thread is terminated.
 * shortcut: a fresh thread per scan reloads the fingerprint database (~0.3 s); keep one warm thread
 * (and replace it after a timeout) when scan throughput matters.
 */
export function detectInWorker(signals: Signals, opts: DetectOptions = {}): Promise<Detection[]> {
  const { timeoutMs = DETECT_TIMEOUT_MS, script = new URL('./detect-worker.ts', import.meta.url) } =
    opts;
  const worker = new Worker(script);
  if (opts.onExit) worker.once('exit', opts.onExit);
  return new Promise<Detection[]>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`detection timed out after ${timeoutMs} ms`)),
      timeoutMs,
    );
    worker.once('message', (d: Detection[]) => {
      clearTimeout(timer);
      resolve(d);
    });
    worker.once('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    worker.postMessage(signals);
  }).finally(() => void worker.terminate());
}
