import * as React from "react";

const MOBILE_BREAKPOINT = 768;
const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(MOBILE_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function getSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getServerSnapshot() {
  // No viewport on the server; render the desktop layout first.
  return false;
}

/**
 * True when the viewport is narrower than the mobile breakpoint.
 *
 * Modified from the shadcn/ui generated version, which called setState
 * synchronously inside useEffect (flagged by react-hooks/set-state-in-effect).
 * useSyncExternalStore is React's intended API for subscribing to browser
 * state such as media queries.
 */
export function useIsMobile() {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
