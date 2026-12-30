import { afterEach } from 'vitest';

// Between tests the runner only waits for promises, which gives news from its main thread no turn. A file that works for a minute without a break, as on
// the machines of GitHub, then counts as lost, though all its tests pass.
afterEach(() => new Promise<void>((done) => setTimeout(done)));
