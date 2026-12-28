/**
 * Lets the current test log console.error / console.warn without failing.
 * Use only where the output is the behaviour under test (e.g. React reporting
 * a caught error), and assert on it.
 */
export function allowConsole() {
  (globalThis as { __allowConsole?: () => void }).__allowConsole?.();
}
