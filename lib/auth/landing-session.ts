// Client-only, shared by the two components on the public home page.
// Deduplicate concurrent requests without persisting a session across visits.
type LandingSession = {
  id?: string;
  role?: string;
  fullName?: string;
  user?: { id?: string; role?: string; fullName?: string } | null;
};

let pending: Promise<LandingSession | null> | undefined;

export function readLandingSession() {
  pending ??= fetch("/api/user/me", { cache: "no-store" })
    .then((response) => response.ok ? response.json() as Promise<LandingSession> : null)
    .catch(() => null)
    .finally(() => { pending = undefined; });
  return pending;
}
