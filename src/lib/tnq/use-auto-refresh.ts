import { useCallback, useEffect, useRef } from "react";

export type RefreshGuard = {
  // False once a newer refresh has started or `invalidate()` was called
  // after this one began - i.e. this response is stale and must not be
  // applied over fresher state.
  isCurrent: () => boolean;
};

// Keeps pages showing shared/team data current without a manual refresh:
// re-runs `refetch` on an interval and whenever the tab regains focus or
// becomes visible again, so edits made elsewhere (or by teammates) show up.
//
// Overlap protection, shared by every page that uses this hook:
// - Only one refresh runs at a time. Returning to a tab fires both "focus"
//   and "visibilitychange" (often alongside an interval tick); without this
//   guard each started its own load and a slower, older response could land
//   after a newer one and overwrite it.
// - Every refresh gets a sequence number. `refetch` receives
//   `guard.isCurrent()`, which loaders that set several pieces of state can
//   check before applying results, so only the latest response is applied.
// - `invalidate()` marks any in-flight refresh stale - e.g. call it when a
//   realtime event has just updated state, so a load that started before
//   that event can't put the older rows back.
//
// Returns `refresh` (the same guarded runner, for a page's initial load)
// and `invalidate`. Existing callers that ignore the return value keep
// working unchanged.
export function useAutoRefresh(refetch: (guard: RefreshGuard) => unknown, intervalMs = 8000) {
  const refetchRef = useRef(refetch);
  refetchRef.current = refetch;
  const inFlightRef = useRef(false);
  const seqRef = useRef(0);

  const refresh = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    const mySeq = ++seqRef.current;
    try {
      await refetchRef.current({ isCurrent: () => mySeq === seqRef.current });
    } catch (err) {
      // A loader that throws must not wedge the guard or surface as an
      // unhandled rejection - the next tick simply tries again.
      console.error("[auto-refresh] refresh failed:", err);
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  const invalidate = useCallback(() => {
    seqRef.current++;
  }, []);

  useEffect(() => {
    const id = window.setInterval(refresh, intervalMs);
    const onFocus = () => refresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs, refresh]);

  return { refresh, invalidate };
}
