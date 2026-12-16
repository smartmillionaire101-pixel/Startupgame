/**
 * Another screen (a Journey step) can ask the Capital app for a tab once:
 * `openCapitalTab('allocate')`. Player feedback (round 12): "Raise a fund"
 * opened a founder's cap table; it now lands on the Allocate tab.
 */
export type CapitalTab = 'exit' | 'markets' | 'allocate';

let pending: CapitalTab | null = null;
const listeners = new Set<(tab: CapitalTab) => void>();

export function openCapitalTab(tab: CapitalTab) {
  // A Capital app already open switches at once.
  if (listeners.size) {
    for (const l of listeners) l(tab);
    return;
  }
  pending = tab;
}

/** The tab asked for, once. */
export function takeCapitalTab(): CapitalTab | null {
  const tab = pending;
  pending = null;
  return tab;
}

export function onCapitalTab(l: (tab: CapitalTab) => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
