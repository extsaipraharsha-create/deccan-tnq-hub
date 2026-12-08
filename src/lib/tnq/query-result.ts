// Shared "only replace state on success" rule for page loaders.
//
// A Supabase query that fails (expired token mid-refresh, timeout, network
// blip) resolves with `data: null` and an `error`. The old pattern
// `setX(data ?? [])` turned that into an empty list, so a single failed
// background refresh blanked the page until the next poll refilled it.
// `okData` logs the failure and returns null instead, so callers write
//   const rows = okData(res, "profiles");
//   if (rows) setProfiles(rows);
// and keep whatever they were already showing when a refresh fails.
export function okData<T>(
  res: { data: T | null; error: { message: string } | null },
  label: string,
): T | null {
  if (res.error) {
    console.error(`[load] ${label} failed - keeping previous data:`, res.error.message);
    return null;
  }
  return res.data;
}

// For loaders that combine several queries into one piece of state (e.g. a
// row of stat counts, where a failed count would otherwise read as 0):
// logs every failure and returns true if any failed, so the caller can skip
// that refresh and keep the numbers already on screen.
export function anyFailed(
  label: string,
  ...errors: ({ message: string } | null | undefined)[]
): boolean {
  const failed = errors.filter((e): e is { message: string } => !!e);
  for (const e of failed) {
    console.error(`[load] ${label} failed - keeping previous data:`, e.message);
  }
  return failed.length > 0;
}

// Same rule for promise-returning loaders that throw on error (e.g. the
// paginated fetchAllPages): resolves to null and logs instead of rejecting,
// so one failed piece doesn't abort every other piece of the same load.
export async function okOrNull<T>(p: PromiseLike<T>, label: string): Promise<T | null> {
  try {
    return await p;
  } catch (err) {
    console.error(
      `[load] ${label} failed - keeping previous data:`,
      err instanceof Error ? err.message : err,
    );
    return null;
  }
}
