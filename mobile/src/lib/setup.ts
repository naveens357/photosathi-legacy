/**
 * Remembers, for this app session, which signed-in professional has just
 * finished setup (D-045), so the tabs don't send them back to the
 * checklist from a stale answer before the next check comes in.
 */
let listedUserId: number | null = null;

/** Call when the setup screen sees the profile is complete. */
export function markListed(userId: number): void {
  listedUserId = userId;
}

/** True if `userId` finished setup during this session. */
export function isMarkedListed(userId: number): boolean {
  return listedUserId === userId;
}
