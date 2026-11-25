"use client";

import { useSyncExternalStore } from "react";

const URL_CHANGE = "barman:urlchange";
let historyObserved = false;
let urlChangeQueued = false;

/**
 * Next/React may call history methods while committing router state.  Notifying
 * useSyncExternalStore subscribers synchronously from that call can schedule a
 * React update from useInsertionEffect.  Defer the notification to the next
 * microtask and coalesce multiple history writes in the same commit.
 */
function scheduleUrlChange(): void {
  if (urlChangeQueued) return;
  urlChangeQueued = true;
  queueMicrotask(() => {
    urlChangeQueued = false;
    window.dispatchEvent(new Event(URL_CHANGE));
  });
}

/** pushState/replaceState (including Next Link) do not emit hashchange. */
function observeHistory(): void {
  if (historyObserved) return;
  historyObserved = true;
  const push = window.history.pushState.bind(window.history);
  const replace = window.history.replaceState.bind(window.history);
  window.history.pushState = (...args: Parameters<History["pushState"]>) => {
    push(...args);
    scheduleUrlChange();
  };
  window.history.replaceState = (...args: Parameters<History["replaceState"]>) => {
    replace(...args);
    scheduleUrlChange();
  };
}

const subscribe = (onChange: () => void): (() => void) => {
  observeHistory();
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  window.addEventListener(URL_CHANGE, onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(URL_CHANGE, onChange);
  };
};
const snapshot = (): string => window.location.hash;
const serverSnapshot = (): string => "";
/** Hash tabs use a stable hydration snapshot and follow browser back/forward. */
export function useUrlHash(): string { return useSyncExternalStore(subscribe, snapshot, serverSnapshot); }
