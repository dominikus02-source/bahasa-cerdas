// Compatibility for legacy view parameters. These values never grant access:
// the request must first establish an authorized classroom audience on the server.
export type KaryaFeedScope = "global" | "school" | "students";
export const KARYA_FEED_SCOPES: KaryaFeedScope[] = ["global", "school", "students"];
export function isKaryaFeedScope(value: string): value is KaryaFeedScope {
  return KARYA_FEED_SCOPES.includes(value as KaryaFeedScope);
}
export function resolveKaryaFeedScope(raw: string | null | undefined, role?: string | null): KaryaFeedScope {
  if (raw && isKaryaFeedScope(raw)) return raw === "students" && role !== "GURU" ? "global" : raw;
  return role === "GURU" ? "students" : "global";
}
// Authorization IDs are supplied by the server; an empty list NEVER widens scope.
export function buildKaryaScopeWhere(_scope: KaryaFeedScope, memberIds: string[], _viewerSchool?: string | null) {
  return memberIds.length ? { userId: { in: memberIds } } : "EMPTY" as const;
}
