// Stands in for detect() stuck on a pathological page: blocks this thread forever.
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
