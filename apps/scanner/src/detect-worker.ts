// Runs detect() off the main thread, so a pathological page (a regex blowing up on huge input) can
// be killed without taking the worker loop down with it.
import { parentPort } from 'node:worker_threads';
import { detect, type Signals } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';

const db = defaultDb();
parentPort?.on('message', (signals: Signals) => parentPort?.postMessage(detect(signals, db)));
