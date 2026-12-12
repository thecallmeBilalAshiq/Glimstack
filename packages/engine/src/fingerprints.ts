// The pinned fingerprint data, bundled (GS-03 → GS-06). Static JSON imports keep the engine pure:
// bundlers (WXT, Next.js) inline them, and Node 26 loads them natively. Nothing reads files at runtime.
//
// Import from `@glimstack/engine/fingerprints` only where the data is needed (extension popup,
// scanner). The main entry stays small for code that only needs types or helpers.

import custom from '../fingerprints/custom/technologies.json' with { type: 'json' };
import categories from '../fingerprints/upstream/categories.json' with { type: 'json' };
import t_ from '../fingerprints/upstream/technologies/_.json' with { type: 'json' };
import ta from '../fingerprints/upstream/technologies/a.json' with { type: 'json' };
import tb from '../fingerprints/upstream/technologies/b.json' with { type: 'json' };
import tc from '../fingerprints/upstream/technologies/c.json' with { type: 'json' };
import td from '../fingerprints/upstream/technologies/d.json' with { type: 'json' };
import te from '../fingerprints/upstream/technologies/e.json' with { type: 'json' };
import tf from '../fingerprints/upstream/technologies/f.json' with { type: 'json' };
import tg from '../fingerprints/upstream/technologies/g.json' with { type: 'json' };
import th from '../fingerprints/upstream/technologies/h.json' with { type: 'json' };
import ti from '../fingerprints/upstream/technologies/i.json' with { type: 'json' };
import tj from '../fingerprints/upstream/technologies/j.json' with { type: 'json' };
import tk from '../fingerprints/upstream/technologies/k.json' with { type: 'json' };
import tl from '../fingerprints/upstream/technologies/l.json' with { type: 'json' };
import tm from '../fingerprints/upstream/technologies/m.json' with { type: 'json' };
import tn from '../fingerprints/upstream/technologies/n.json' with { type: 'json' };
import to from '../fingerprints/upstream/technologies/o.json' with { type: 'json' };
import tp from '../fingerprints/upstream/technologies/p.json' with { type: 'json' };
import tq from '../fingerprints/upstream/technologies/q.json' with { type: 'json' };
import tr from '../fingerprints/upstream/technologies/r.json' with { type: 'json' };
import ts from '../fingerprints/upstream/technologies/s.json' with { type: 'json' };
import tt from '../fingerprints/upstream/technologies/t.json' with { type: 'json' };
import tu from '../fingerprints/upstream/technologies/u.json' with { type: 'json' };
import tv from '../fingerprints/upstream/technologies/v.json' with { type: 'json' };
import tw from '../fingerprints/upstream/technologies/w.json' with { type: 'json' };
import tx from '../fingerprints/upstream/technologies/x.json' with { type: 'json' };
import ty from '../fingerprints/upstream/technologies/y.json' with { type: 'json' };
import tz from '../fingerprints/upstream/technologies/z.json' with { type: 'json' };
import { loadDb } from './db.ts';
import type { FingerprintDb, RawCategories, RawFingerprints, RawTechnologies } from './types.ts';

/** The raw upstream + custom JSON, in upstream file order. */
export const rawFingerprints: RawFingerprints = {
  technologies: [
    t_,
    ta,
    tb,
    tc,
    td,
    te,
    tf,
    tg,
    th,
    ti,
    tj,
    tk,
    tl,
    tm,
    tn,
    to,
    tp,
    tq,
    tr,
    ts,
    tt,
    tu,
    tv,
    tw,
    tx,
    ty,
    tz,
  ] as RawTechnologies[],
  categories: categories as RawCategories,
  custom: custom as RawTechnologies,
};

let cached: FingerprintDb | undefined;

/** The compiled database for the pinned fingerprints. Built on first call (~50 ms), then reused. */
export function defaultDb(): FingerprintDb {
  cached ??= loadDb(rawFingerprints);
  return cached;
}
